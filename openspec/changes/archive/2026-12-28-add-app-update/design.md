# Design

## Context

应用为 Electron 42 + electron-builder 26 + electron-vite 5 三平台构建，发布走 `release.yml`：tag push → 三平台矩阵 `--publish never` 构建 → artifact 汇总 → softprops 创建草稿 → 手动 Publish（历史上用 artifact 汇总而非 electron-builder 直接 publish，是为规避多平台并发创建重复草稿的问题）。macOS 构建当前未签名（`CSC_IDENTITY_AUTO_DISCOVERY: false`），用户主要分布在网络受限的中文环境。主进程已有 settings / theme / polling 等「小模块 + ipcMain.handle + preload 受控 API + renderer 订阅」的成熟模式，更新功能沿用该模式。

关键现状缺口：CI 从未上传 `latest*.yml` 更新清单，mac target 无 zip——electron-updater 无法工作，这是本设计的硬前提（见 specs「发布产物包含更新元数据」）。

## Goals / Non-Goals

**Goals:**

- 打包环境下三平台「检查 → 确认 → 下载 → 重启安装」完整链路（macOS 签名就绪前按平台能力降级）
- 更新源可配置，镜像模式下零 `api.github.com` 依赖
- 与既有 settings / i18n / Toast 基建自然融合，不引入新的 UI 范式

**Non-Goals:**

- 不做差量更新配置（NSIS blockmap 为 electron-builder 默认行为，无需干预）
- 不做 beta / prerelease 更新通道（`releases/latest/download` 仅指向正式版；若未来需要，需改为按 tag 拼接并引入通道概念）
- 不做更新源的自动测速 / 自动切换
- 不自建镜像基础设施（预设公共镜像 + 自定义前缀已覆盖；将来可无代码变更地切换到自建 Cloudflare Worker 反代，仅为预设值变化）

## Decisions

### D1: 更新引擎用 electron-updater，发布元数据沿用现有 artifact 汇总流程

`electron-updater` 是 Electron 生态事实标准，NSIS / AppImage / mac zip 三通道内建，且 `setFeedURL` 支持运行时切换源——镜像需求的客户端机制零自研。

发布侧不在 CI 里改用 electron-builder 直接 publish（会回到多平台并发草稿冲突的老问题），仅给三平台矩阵的 artifact 追加清单文件与 mac zip，softprops 继续统一建草稿。electron-updater 的 GitHub provider 与「发布页资产齐全的正式 Release」完全兼容，无需感知上传方是谁。

### D2: 更新源抽象为「前缀拼接的 generic feed」

- **默认（GitHub provider）**：走 electron-updater 内建 GitHub provider（`app-update.yml` 由 electron-builder 生成，owner/repo 已在 publish 配置中）。
- **镜像（generic provider）**：feed URL 固定为 `{prefix}/https://github.com/Kisthanny/MagnetFinder/releases/latest/download`。利用 GitHub 免 tag 下载路径，`latest*.yml` 与资产同目录可预测；generic provider 会自动按平台追加正确的清单文件名，版本比较在本地完成，全程不碰 `api.github.com`。
- 预设镜像表内置在 shared 层（含 gh-proxy.com、ghproxy.net 两三个当前活跃的公共前缀），加「自定义」选项。设置项结构：`settings.update.source = 'github' | 'preset:<id>' | 'custom'`，`custom` 时另存 `settings.update.customPrefix`。
- 每次检查前按当前设置调用 `setFeedURL`（generic 模式）或还原默认（GitHub 模式），切换即时生效、无需重启。

替代方案：全部走 generic provider（默认前缀为空、直连 github.com）可统一代码路径，但丢失 GitHub provider 对 prerelease / 通道的语义且默认路径多一层拼接，收益不值；保留双模式。

### D3: macOS 未签名降级用「确定性签名探针 + 错误分类兜底」，不做配置开关

不做「未签名构建」的编译期标记。实现期修正（原设计为纯 try/catch）：签名校验失败发生在 ShipIt（进程外），JS 层不一定收到错误，靠错误文案判定降级不可靠。改为在 darwin 上以 `codesign --verify --strict` 主动探测宿主 .app 签名：未签名 → 版本检查照常（版本发现不依赖签名），发现新版本直接进入 manual 降级态（提供「前往下载页」入口），不发起注定失败的下载安装；electron-updater 流程中抛出的签名类错误仍由错误分类兜底转入 manual。证书配置完成、签名构建发布后，探针结果翻转，同一代码路径自动恢复完整更新，满足 spec「签名后自动恢复」场景，无需维护平台 × 签名状态的分支矩阵。

降级入口同时在更新提示横幅上常驻（macOS 未签名期间「前往下载页」与「下载更新」并存，后者失败即转降级提示），避免用户只看到报错。

### D4: 交互形态——应用内横幅 + Toast，不用原生 dialog

更新提示是持续状态（版本号 + 待确认动作 + 下载进度 + 待重启），原生 `dialog` 无法表达进度且与应用视觉/五语言体系割裂。实现上复用 `desktop-app-shell` 已确立的操作反馈区域模式：

- 顶部更新横幅（有新版本时出现）：新版本号 + 「下载更新」/「前往下载页」（按 D3）+ 关闭
- 下载进度：横幅内进度条（`update:state` 事件携带 bytes / percent）
- 完成/失败/已是最新：Toast
- 菜单项「检查更新」放入应用一级菜单（mac 第一菜单、Win/Linux 同）设置项下方，随现有 `applyApplicationMenu(messages)` 本地化

### D5: 状态机与 IPC 面

主进程 `src/main/updater.ts` 维护单向状态流，renderer 只读订阅：

```
idle -> checking -> available(version) --用户确认--> downloading(progress)
                \-> up-to-date / error(手动检查才上报)
downloading -> downloaded --用户确认重启--> installing(退出)
           \-> error(可重试)

IPC:
  update:check            (invoke, 手动触发)
  update:download         (invoke, 确认下载)
  update:install          (invoke, 确认重启安装)
  update:state  main->renderer  上述状态 + 版本号 + 进度
```

- 启动静默检查在 `whenReady` 后延迟（~10s）触发，`app.isPackaged` 守卫（spec「开发模式不检查」）；静默检查的 error/up-to-date 不推送提示，仅手动检查推送。
- `install` 前先 `pollingManager.stop()`，避免安装重启与轮询/抓取窗口竞态。
- 进度与状态类型入 `@shared/types`，preload 按既有模式补三个 invoke + 一个订阅。

### D6: 安全边界——默认直连、镜像显式 opt-in

sha512 清单校验在「清单本身经镜像传输」时对恶意镜像无效（镜像可同改包与清单），真正的完整性地基是代码签名（macOS 公证 / Windows 签名，均已列入后续计划）。因此：默认源必须保持 GitHub 直连，镜像仅由用户显式选择；设置面板镜像选项旁附一句信任说明（五语言）。README 记录同一口径。

## Risks / Trade-offs

- [macOS 未签名装机永远无法自动更新到签名版（ShipIt 要求新旧签名一致）] → 已在 proposal 记为已知限制；README 与发布说明引导 macOS 用户手动安装一次签名版后进入自动更新轨道。
- [公共镜像域名频繁轮换，预设可能失效] → 预设表集中在 shared 层一处，失效只影响该预设（GitHub 直连不受影响）；自定义前缀兜底；错误提示引导用户换源。不做自动探活。
- [`releases/latest/download` 指向最新非 prerelease 版本] → 当前无 prerelease 通道，无影响；Non-Goals 已声明未来引入通道时的改造点。
- [镜像前缀格式错误（缺协议 / 多斜杠）导致 feed 拼接坏 URL] → 保存自定义前缀时做基本归一化校验（必须是 http(s) URL），非法输入拒绝并提示。
- [更新检查/下载对 api.github.com / github.com 直连用户（墙内）失败率高] → 这正是更新源功能的存在理由；静默检查失败不打扰，手动检查失败提示换源，镜像模式下完全不触碰 GitHub API。
- [electron-updater 与 Electron 42 的兼容性] → 使用 electron-updater 当前主线版本（^6），其与 electron-builder 26 同源维护；任务中加入最小冒烟验证。

## Migration Plan

纯增量变更，无数据迁移。`settings.json` 增加 `update` 字段，旧文件缺失该字段时按默认（GitHub 直连）处理。回滚 = 回退代码；发布侧新增的清单资产对旧版本应用无感知（多出的资产不产生副作用）。

## Open Questions

（无——UI 形态、触发策略、确认下载、镜像范围均已在探索阶段与用户确认或按推荐落定；beta 通道、自建镜像、签名配置均属 Non-Goals / 后续变更。）
