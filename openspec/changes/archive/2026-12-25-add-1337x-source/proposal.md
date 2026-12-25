# Proposal

## Why

目前应用只有 Pirate Bay 一个可用的搜索源，资源覆盖有限（尤其是新剧集）。1337X 是规范中预留的第二个源（`source-adapter` 中已多处引用），资源更全；但它没有官方 JSON API、被 Cloudflare managed challenge 保护、且本机必须走系统代理才能访问，现有的 Node fetch HTTP 通道无法复用，需要一条浏览器级抓取通道。

## What Changes

- 将 `x1337` 适配器从占位实现改为真实实现：通过 1337X 分类限定搜索抓取 Movies / TV 两个分类的结果并归一化返回
- 搜索范围结构性限定为电影与电视剧：由分类 URL 构造保证，XXX 等其他分类在请求层面即被排除，结果中禁止出现 NSFW 内容
- 新增隐藏 BrowserWindow 抓取通道：复用 Chromium 网络栈自动透传系统代理、自动通过 Cloudflare managed challenge；遇到需人工完成的交互式挑战时临时向用户显示窗口
- 磁力生成：从详情页 magnet 链接提取 infoHash，用统一 TRACKERS 列表重新生成磁力（与 Pirate Bay 行为一致）
- MVP 只抓取每个分类第 1 页（各 40 条）；`maxPages` 作为实现内部预留扩展点，适配器接口不变
- i18n：移除 `x1337NotImplemented` 占位文案，新增抓取相关错误提示

## Capabilities

### New Capabilities

- `browser-scraping`: 通过隐藏浏览器窗口抓取受反爬保护的页面 —— 系统代理透传、Cloudflare 挑战自动通过与人工兜底、请求排队串行化、单页与整体超时控制

### Modified Capabilities

- `source-adapter`: 新增「1337X 源的内置实现」需求 —— 分类限定搜索（仅 Movies / TV，结构性排除 XXX）、结果归一化、详情页提取 infoHash 并以统一 TRACKERS 生成磁力

## Impact

- `src/main/sources/x1337.ts`：占位实现替换为真实实现
- 新增主进程隐藏窗口抓取模块（`src/main/scraping/`）：窗口生命周期、挑战检测、超时、请求队列
- `src/main/sources/magnet.ts`、`registry.ts`、UI 组件：无改动（复用现有 `generateMagnet` / `TRACKERS` 与注册机制，UI 已能枚举该源）
- i18n 五个 locale 文件：移除占位文案、新增错误文案
- 无新增 npm 依赖（HTML 解析在页面 DOM 内完成）
- 轮询功能复用 `search()`，经抓取队列串行化，行为不受影响
