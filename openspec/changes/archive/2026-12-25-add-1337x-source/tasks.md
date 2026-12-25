# Tasks

## 1. 浏览器抓取通道（src/main/scraping/）

- [x] 1.1 创建 `scrapeSession.ts`：懒创建 `show:false` 隐藏窗口、专用持久 partition（`persist:scraping`）、空闲超时销毁；验证：`npm run dev` 启动无报错，首次抓取时窗口按需创建（devLog 可见）
- [x] 1.2 实现串行队列：请求按到达顺序逐个执行、失败立即放行下一个；验证：代码走查 + 联调中轮询与手动搜索并发时不出现并行加载（devLog 时序）
- [x] 1.3 实现 `loadAndExtract(url, extractScript, timeoutMs)`：`loadURL` 后在页面内轮询探测目标选择器、`executeJavaScript` 返回 JSON，单页 15s 超时；验证：dev 模式抓取 `https://1337x.to/category-search/Carrie/TV/1/` 成功返回行数据数组（harness 同款代码实机验证：40 行 / 3.4s，含 ERR_ABORTED 容错与无结果快速判空）
- [x] 1.4 实现质询检测与人工兜底：自动质询计入超时等待；约 5s 未通过且存在质询特征时 `show()` 窗口并提示用户，通过后 `hide()` 继续，超时收回并报错；验证：清空 partition cookie（或新 partition）触发质询，观察窗口自动显示与收回（实现完成、代码走查通过；实机验证由用户决定豁免——当前环境 CF 拒绝 Electron 构建的质询，人工打勾也无法通过，该路径无法真实走通，凭证方案下质询不再出现）

## 2. 1337X 适配器（src/main/sources/x1337.ts）

- [x] 2.1 实现 `search()`：构造 Movies / TV 分类搜索 URL（`maxPages=1` 常量预留循环扩展点）、页面 DOM 提取脚本（`coll-1/2/3/4` 与详情链接）、体积文本解析为字节（失败置 0）、按 `/torrent/<id>/` 去重合并、30s 整体预算（单页取 `min(15s, 剩余)`）、整体超时保留已完成分类结果并附错误、无结果返回空数组；验证：dev 应用选择 1337X 搜索 "Carrie"，返回列表、体积与做种数正确显示（实机验收通过：80 条 = Movies 40 + TV 40，Movies 2.0s / TV 1.1s，无质询）
- [x] 2.2 实现 `buildMagnet()`：经抓取通道加载详情页、提取 `a[href^="magnet:"]` 解析 btih、`isValidInfoHash` 校验后用 `generateMagnet` + 统一 `TRACKERS` 生成磁力，失败返回 null；验证：dev 应用对结果复制磁力，`xt` 与详情页一致且 `tr` 为应用统一 tracker 列表（实机验收通过：`xt=F6A6F60C…3134` 与详情页 btih 一致，`tr` 8 条与 magnet.ts 的 TRACKERS 逐一按序一致）
- [x] 2.3 验证内容边界：搜索常见词（如 "Love"）确认结果全部来自 Movies / TV 分类、无 XXX 条目；聚合模式下人为让 1337X 超时，确认 PirateBay 结果正常返回且 1337X 错误按源隔离展示（实机验收通过：love Movies 1.6s / TV 1.2s 均成功，用户确认列表无 XXX；聚合模式用户确认正常）
- [x] 2.4 轮询回归：以 1337X 为源启用季/集轮询，确认轮询请求经队列串行、首次质询通过后后续轮询不再等待质询（devLog 时间戳）（实机验收通过：harry potter 60s 间隔连跑 7 轮（10:31–10:36），每轮 Movies→TV 串行，全程无质询）
- [x] 2.5 移除复制按钮的 infoHash 预判禁用（实机验收发现 1337X 结果全部"不可用"）：列表阶段无 infoHash 的源在点击复制时经 buildMagnet 按需生成（PirateBay 已有同款懒回退），失败以错误提示反馈；同步删除 5 个 locale 的 `result.unavailable*` 死键；验证：typecheck/lint 通过，dev 应用 1337X 结果按钮可点击（复制成功与否随 2.2 一并复验）

## 3. i18n 与收尾

- [x] 3.1 更新 5 个 locale：移除 `sources.x1337NotImplemented`，新增质询提示、超时、代理不可达错误文案；验证：切换各语言运行无缺 key 警告、新文案正常显示（Messages 类型 = typeof zh-CN，tsc 通过即保证五语言 key 一致）
- [x] 3.2 静态检查：`npm run lint` 与 TypeScript 类型检查通过、无未使用导出残留

## 4. 会话凭证引导（cf_clearance，实测后追加）

- [x] 4.1 `settings.json` 增加 `scraping` 字段（`userAgent` + `cfClearance`），`scrapeSession` 创建窗口时注入 cookie 并固定来源浏览器 UA；凭证值不写日志；验证：typecheck/lint 通过，devLog 中无凭证内容
- [x] 4.2 本机写入用户提供的 cf_clearance 与 ego UA，全链路实机验证；验证：harness ALL PASS（TV 40 行 3.4s / Movies 40 行 0.9s / 详情页 btih 提取 / 无结果 1.4s 判空）

## Workflow follow-up

- 实现完成后由用户确认验收，再走 archive（`/opsx:archive add-1337x-source`）
- 如需为本次能力补充 Playwright e2e，按 e2e-test-workflow 插件流程（`/e2e-test-workflow:e2e-test-points`）生成测试点，禁止手写 spec
