# Design

## Context

`x1337.ts` 是占位适配器；现有唯一可用源 PirateBay 走 `http.ts` 的 Node `fetch`（JSON API）模式。实测约束（2026-12 验证）：

- `1337x.to` 被 Cloudflare managed challenge 保护：curl / Node fetch 即使走代理也返回 403 "Just a moment..."，纯 HTTP 通道不可行
- 本机需经系统代理（`127.0.0.1:7890`）访问该站；Node `fetch` 不读取系统代理设置
- 分类限定搜索 `/category-search/<q>/Movies/1/`、`/category-search/<q>/TV/1/` 可用：各 40 条/页、默认按做种数降序
- 列表行结构：`td.coll-1`（名称 + `/torrent/<id>/<slug>/` 详情链接）、`coll-2`（做种）、`coll-3`（下载）、`coll-4`（体积文本如 `6.0 GB`，无字节数）
- 详情页存在 `a[href^="magnet:"]`（含 btih 与站点自己的 tracker 列表）
- 真实 Chromium（ego 浏览器实测）加载即时通过质询，无需人工介入

## Goals / Non-Goals

**Goals:**

- 提供可复用的主进程浏览器抓取通道（代理透传、质询自动通过、人工兜底、排队、超时）
- 1337X 适配器完整实现 `SourceAdapter` 接口，注册表 / UI / 轮询零改动复用

**Non-Goals:**

- 多页抓取（仅预留 `maxPages` 扩展点）
- 轮询按日期排序追新集（单独的候选优化，见下）
- 代理手动配置 UI、其他反爬站点接入、镜像域名列表

## Decisions

### 1. 抓取通道：隐藏 BrowserWindow（持久 session partition）

新建主进程模块 `src/main/scraping/`，内部懒创建一个 `show: false` 的隐藏 `BrowserWindow`，使用专用持久 partition（如 `persist:scraping`），所有抓取复用同一窗口与 session。

- 为什么能过：Electron 即 Chromium——真实 TLS 指纹、自动走系统代理、能执行质询 JS；持久 partition 使 `cf_clearance` cookie 跨请求甚至跨重启复用
- 备选否决：`net.fetch`（Chromium 网络栈但不执行质询 JS，managed challenge 仍 403）；`undici` + 代理 Agent（不解决质询）；镜像站（域名常轮换、同样可能套 CF，脆弱）

### 2. 质询检测与人工兜底

加载后轮询页面状态（`executeJavaScript` 内探测 `tbody tr` 或质询特征如标题 "Just a moment..."）：

- 自动质询：等待其消失，计入单页 15s 超时
- 约 5s 仍未通过且检测到质询特征 → 判定为交互式：临时 `win.show()` 并提示用户，质询通过后 `win.hide()` 继续任务
- 到单页超时仍卡质询 → 按超时失败，窗口收回

### 3. 结构性分类限定（ Movies / TV ）

只请求 `/category-search/<q>/Movies/1/` 与 `/category-search/<q>/TV/1/`，两页结果按 `/torrent/<id>/` 去重合并。分类白名单由 URL 构造保证，XXX 类内容在请求层面即不存在。

- 备选否决：全分类 `/search/` + 逐行按 `/sub/<id>/` 过滤——需要维护 sub-id → 分类映射表，且 XXX 内容会进入解析层，不满足"结构性排除"

### 4. 磁力生成：提取 btih + 统一 TRACKERS 重新生成

`buildMagnet` 经抓取通道加载详情页 → 提取 `a[href^="magnet:"]` → 解析 `xt=urn:btih:` → `isValidInfoHash` 校验 → 复用 `generateMagnet(hash, name, TRACKERS)`。

- 与 PirateBay 行为一致，磁力链接结构统一、tracker 质量自控
- UI 适配（实机验收发现）：结果列表的复制按钮不再以"列表阶段是否已有 infoHash"预判禁用——1337X 的 infoHash 在点击复制时才从详情页懒加载（PirateBay 的 `buildMagnet` 本就有同款懒回退 `fetchInfoHash`）。按钮常可用，点击后按需生成（按钮显示进行中状态），失败按 magnet-clipboard 既有规约以错误提示反馈（其"复制不可用资源"场景本就是点击时判定）
- 备选否决：原样返回站点 magnet（与现有源行为不一致、含大量死 tracker）；合并去重（理论 peer 发现最优，但两源磁力形状不一致，收益感知不到）

### 5. 分页与轮询

MVP 仅第 1 页；`search()` 内部以 `maxPages` 常量（默认 1）预留循环扩展点，接口不变。轮询经抓取队列串行化，复用 cookie 后单次轮询 = 2 个页面加载，负载可接受。

- 候选优化（另行立项，不绑架本次决策）：轮询场景改用按日期排序的第 1 页，新上传（做种数低、按做种排序会沉底）直接置顶

### 6. 超时预算

单页（含质询等待）15s；单次 `search()` 整体 30s，两类页面共享预算——整体超时时保留已成功页面的结果并附带超时错误（聚合搜索中按"该源部分成功 + 错误说明"呈现）。

### 7. HTML 解析：页面内 DOM 提取，零新依赖

行数据解析通过 `webContents.executeJavaScript` 在页面上下文用原生 DOM API 完成，返回 JSON。不引入 cheerio 等解析依赖；体积文本（`6.0 GB` / `702.35 MB`）在主进程解析为字节数，解析失败置 0 不中断。

### 8. 模块布局与 i18n

```
src/main/scraping/scrapeSession.ts   # 隐藏窗口生命周期 + 队列 + 超时 + 质询兜底 + 凭证注入
src/main/sources/x1337.ts            # 适配器实现（URL 构造、DOM 提取脚本、归一化、去重）
```

`registry.ts`、`magnet.ts`、UI 组件不动。i18n：删 `sources.x1337NotImplemented`，新增质询提示与超时/代理类错误文案（5 个 locale 同步）。

### 9. 会话凭证引导（cf_clearance 注入）——实测后追加的关键决策

实测（2026-12-25）：本机当前网络环境下 Cloudflare 拒绝 Electron 构建的质询（ego lite 同出口 IP 无痕可自动通过；Electron 在补齐 UA / Client Hints / userAgentData / webdriver / plugins / GPU / 可见性 / 真人交互后仍无限循环），残留差异在 TLS/HTTP2 层指纹，JS 与请求头不可修补。

解法：用户从日常浏览器复制 `cf_clearance` cookie 写入 `settings.json` 的 `scraping` 字段（`cfClearance` + 来源浏览器 `userAgent`，二者绑定校验必须同时配置）。`scrapeSession` 创建窗口时注入 cookie 并固定 UA，实测免质询直取（TV 40 行 3.4s / Movies 40 行 0.9s / 详情页 magnet 提取 / 无结果判空全部通过，且无需任何 stealth 补丁）。

- 凭证存于 `userData/settings.json`（仓库外），不写日志、不入库
- 凭证失效（典型 30 分钟～数月）时回退既有质询/超时降级，用户重新复制即可
- 另实测补齐两个容错：页面脚本自发起跳转导致的 `ERR_ABORTED(-3)` 不视为致命错误（详情页广告脚本常见）；`Sec-CH-UA` 等头未修改（凭证方案下不必要）
- 备选否决：stealth 深化（实测无效且军备竞赛）；外部浏览器引擎（耦合本机工具）；镜像站（同款质询或不可达）

## Risks / Trade-offs

- [CF 拒绝 Electron 构建（实测，TLS/HTTP2 层指纹）] → 决策 9 的凭证引导方案已解决当前环境；凭证失效时回退降级（明确超时错误、按源隔离），重新复制 cookie 即恢复
- [cf_clearance 有效期与出口 IP 绑定] → 换代理节点或凭证过期后需重新从浏览器复制；属用户侧维护动作，设置字段已预留
- [CF 升级风控、交互质询常态化] → 人工兜底窗口 + 明确错误提示；最坏情况该源不可用，不影响 PirateBay 与应用其他功能
- [1337x 域名或 HTML 结构变更] → CSS 选择器与 URL 模板集中在 `x1337.ts` 单处；结构变化表现为该源报错而非应用崩溃
- [系统代理未开启 / 网络变化] → 单页超时后返回可读错误，提示检查代理
- [隐藏窗口常驻的资源占用] → 懒创建 + 复用；空闲超时（如 5 分钟）后销毁，下次请求重建（cookie 在持久 partition 中不丢）
- [`loadURL` 后行数据渲染时序] → 以"页面内轮询探测目标选择器"为准，不依赖 `did-finish-load` 单一事件；页面脚本自发起跳转的 `ERR_ABORTED` 容错为致命错误判定的例外

## Migration Plan

纯增量变更：新模块 + 替换占位实现，无数据迁移。回滚 = revert 提交；1337X 报错在聚合搜索中按源级错误隔离呈现。

## Open Questions

- 交互质询的"5s 未自动通过即判交互式"阈值需实测调优——不影响结构与接口，实现期调整即可
