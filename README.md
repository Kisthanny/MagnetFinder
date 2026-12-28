# 磁力搜索器 (MagnetFinder)

一个有 GUI 的磁力链接（种子）搜索器。基于 **Electron + React + Vite** 构建，即开即用：

- 按影视名称搜索磁力 / 种子资源
- 按 **清晰度（2160p / 1080p / 720p）/ 季 / 集** 筛选，结果按做种数排序
- 一键生成标准磁力链接并复制到系统剪贴板
- 针对单集查询的 **定时轮询**，发现新资源时提示
- 可扩展的 **多源适配器** 接口（内置 The Pirate Bay，预留 1337X 等）
- 通过 Electron 主进程代理第三方源请求，规避浏览器 CORS 限制
- **多语言**：系统菜单「设置」可切换语言，内置简体中文 / English / 日本語 / Français / Español，默认跟随系统语言
- **主题切换**：设置面板可选亮色 / 暗色 / 跟随系统，即时生效并持久化
- **应用内更新**：启动静默检查 + 菜单「检查更新」；更新源可切换（GitHub 直连 / 预设镜像 / 自定义前缀）

> 本工具仅生成与复制磁力链接，不内置下载功能。资源合法性与使用合规由使用者自行承担。

## 环境要求

- Node.js ≥ 18（推荐 22）
- npm

## 快速开始

```bash
# 安装依赖
npm install

# 开发模式（启动窗口，支持热更新）
npm run dev
```

## 构建即开即用产物

```bash
# 仅编译（产物输出到 out/）
npm run build

# 打包为可双击启动的桌面应用（产物输出到 release/）
npm run build:mac     # macOS (.dmg)
npm run build:win     # Windows (.nsis)
npm run build:linux   # Linux (.AppImage)
```

打包完成后，在 `release/` 目录得到对应平台的安装包 / 可执行文件，双击即可启动，无需每次从源码运行。

## macOS 首次打开提示「已损坏」

当前发布产物**未做代码签名与公证**。通过浏览器下载安装后，macOS Gatekeeper 会拦截并提示「“MagnetFinder”已损坏，无法打开，您应该将它移到废纸篓」。文件本身没有损坏，安装到 `/Applications` 后执行以下命令移除隔离属性即可：

```bash
xattr -cr /Applications/MagnetFinder.app
```

说明：

- 右键打开、系统设置「仍要打开」对未签名应用均无效，必须执行上述命令。
- 也可改用 `curl -L -O <下载地址>` 下载安装包（curl 下载不附加隔离属性），安装后可直接打开，无需执行命令。
- 待后续配置 Apple 开发者签名与公证后会移除本节说明。

## 应用内更新

基于 `electron-updater` 对接 GitHub Release，覆盖 Windows（NSIS）/ Linux（AppImage）/ macOS：

- **触发**：应用启动后约 10 秒静默检查一次（发现新版本才提示）；也可经应用菜单「检查更新」手动触发（结果以 Toast 反馈）。
- **流程**：发现新版本 → 横幅提示 → 用户确认后下载（横幅内显示进度）→ 下载完成提示重启安装。
- **更新源**（设置面板）：默认 **GitHub 直连**；可切换预设公共镜像（gh-proxy.com、ghproxy.net）或自定义镜像前缀。镜像模式基于 GitHub 免 tag 下载路径（`releases/latest/download/...`），版本元数据与安装包均经所选源获取，不访问 `api.github.com`。
  - 信任边界：镜像由第三方提供且可能变动，electron-updater 的哈希校验无法防御镜像同时篡改包与清单；默认直连、镜像需用户显式选择，完整性地基是后续的代码签名。
- **macOS 未签名期间的降级**：macOS 自动安装要求宿主与更新包签名一致，未签名构建会自动降级为「版本检查 + 前往发布页下载」，不会执行注定失败的安装流程；配置开发者证书后同一代码路径自动恢复完整更新。
  - 已知限制：现有未签名 macOS 装机无法自动更新到未来的签名版（Apple 机制），需最后手动安装一次签名版后进入自动更新轨道。

## 项目结构

```
src/
  main/                 # Electron 主进程
    index.ts            # 创建窗口、加载渲染层
    http.ts             # 统一 HTTP 封装（注入请求头 / 超时，规避 CORS）
    ipc.ts              # IPC 通道（搜索 / 磁力 / 复制 / 轮询）
    search.ts           # 多源并行搜索 + 磁力生成服务
    polling.ts          # 主进程定时轮询管理器
    updater.ts          # 应用内更新状态机（可注入依赖，纯核心）
    updater-service.ts  # 更新服务装配：electron-updater + 设置 + IPC + 静默检查
    sources/            # 搜索源适配器
      types.ts          # SourceAdapter 接口
      registry.ts       # 源注册表
      piratebay.ts      # The Pirate Bay 适配器
      x1337.ts          # 1337X 占位适配器（可扩展示例）
      magnet.ts         # tracker 列表 + 磁力链接生成
  preload/
    index.ts            # contextBridge 暴露受控的 window.api
  main/
    menu.ts             # 本地化应用菜单（含「设置」入口）
    settings.ts         # 语言偏好持久化（userData/settings.json）
  shared/               # 主进程与渲染层共享代码
    types.ts            # 归一化数据结构与 IPC 类型
    filter.ts           # 清晰度 / 季 / 集筛选、排序、info_hash 校验
    update-source.ts    # 更新源模型：预设镜像表 / 前缀归一化 / feed URL 组装
    i18n/               # 多语言资源与工具
      index.ts          # 受支持语言、默认语言、系统语言解析、消息目录
      messages.ts       # 以 zh-CN 为基准的 Messages 类型
      locales/          # zh-CN / en / ja / fr / es 消息文件
  renderer/             # React 渲染层
    index.html
    src/
      App.tsx           # 主界面与状态编排
      components/       # 搜索控件、结果列表、设置面板
      i18n/             # I18nProvider 与 useT()
      styles.css
```

## 多语言

- 通过系统菜单「设置 / Settings」（快捷键 `Cmd/Ctrl + ,`）打开设置面板切换语言，切换即时生效。
- 首次启动默认采用系统语言（`zh* / ja* / fr* / es*` 分别映射对应语言，其余回退英文）；之后沿用上次选择（持久化于 `userData/settings.json`）。
- 语言偏好由主进程作为权威源，原生菜单与窗口标题随语言本地化。

### 如何新增一种语言

1. 在 `src/shared/i18n/locales/` 下新增 `<code>.ts`，`import type { Messages }` 并实现同一结构（缺漏 key 编译期即报错）。
2. 在 `src/shared/i18n/index.ts` 的 `SUPPORTED_LANGUAGES`、`catalogs` 与 `Language` 类型中登记该语言；如需系统语言识别，在 `resolveSystemLanguage` 增加前缀映射。

## 主题切换

- 通过系统菜单「设置 / Settings」（快捷键 `Cmd/Ctrl + ,`）打开设置面板，在语言选项下方切换主题。
- 三个选项：**亮色 / 暗色 / 跟随系统**；切换即时生效，偏好持久化于 `userData/settings.json`。
- 首次启动默认「跟随系统」；主进程通过 Electron `nativeTheme` 解析系统外观，并在 OS 切换亮/暗时实时更新界面（macOS / Windows 支持较好；部分 Linux 桌面环境信号可能不完整，可手动选亮/暗）。
- 配色由 `styles.css` 中 `:root[data-theme='light'|'dark']` 的 CSS 变量驱动。

## 调试

开发模式（`npm run dev`）下内置了若干调试辅助，打包产物均不包含：

### 渲染进程（界面）

- 启动时会自动打开 Chrome DevTools（独立窗口）。
- 也可用快捷键切换：macOS `Cmd+Opt+I`，Windows/Linux `Ctrl+Shift+I` 或 `F12`（来自菜单栏的「视图 / View」）。
- 用途与浏览器一致：Console、Elements、Sources 断点等。

### 主进程（Node：IPC / 搜索 / 轮询）

主进程不在 Chromium 内，DevTools 的「Network」面板**看不到**主进程发起的 HTTP 请求（源请求都在 Node 端 `fetch`，见“CORS 规避”）。为此提供两种方式：

- **HTTP 日志**：每次源请求都会记录。
  - 终端（运行 `npm run dev` 的窗口）打印简洁摘要：

    ```
    [http] → GET https://thepiratebay.org/q.php?q=xxx
    [http] ← 200 https://thepiratebay.org/q.php?q=xxx (412ms)
    ```

  - 完整的请求头 / 响应头 / 响应体写入工作区 `logs/dev.log`（已加入 `.gitignore`）。该文件采用环形缓冲，最多保留约 2000 行，不会无限增长。想实时跟随可用 `tail -f logs/dev.log`。
- **断点调试主进程**：

  ```bash
  npm run dev:debug      # 主进程监听调试端口 9229
  ```

  然后用 Chrome / Edge 打开 `chrome://inspect`（或 `edge://inspect`）→ 勾选 Discover network targets → Configure 确认含 `localhost:9229` → 在 Remote Target 下点 `inspect` 连接；或在 VS Code / Cursor 用 `attach` 配置连 `9229`。需在启动首行即断点时，把参数改为 `--inspect-brk=9229`。

## 代码规范与 PR 校验

### 代码规范（ESLint）

项目使用 ESLint（flat config，`eslint.config.mjs`）检查 TypeScript 与 React 代码：

```bash
npm run lint
```

主进程 / 预加载按 Node 环境、渲染层按浏览器环境 + React/Hooks 规则分别配置；`out/`、`release/`、`dist/`、`node_modules/` 已忽略。

### PR 校验（GitHub Actions）

`.github/workflows/pr-verify.yml` 会在**面向 `master` 的 Pull Request**（新建 / 追加提交 / 重开）上自动运行，依次执行：

```
npm ci → npm run lint → npm run typecheck → npm run build
```

任一步失败则校验失败。它只做静态检查与编译期验证，**不打包、不发布**。

> 与发布流程的区别：`pr-verify.yml` 由 **PR 触发**、只校验；`release.yml` 由 **`v*` tag 触发**、在三平台构建并发布安装包到 Release。两者互不触发。

该校验的 `verify` job 可在 `master` 分支的 ruleset 中被设为 **required status check**，从而阻止未通过校验的 PR 合并。

## 如何新增一个搜索源

1. 在 `src/main/sources/` 下新建适配器文件，实现 `SourceAdapter` 接口：

```ts
import type { SourceAdapter } from './types'

export const myAdapter: SourceAdapter = {
  id: 'mysource',
  displayName: '我的源',
  capabilities: { resolution: true, season: true, episode: true },
  async search(query) {
    // 请求源并返回归一化结果数组 NormalizedResult[]
  },
  async buildMagnet(result) {
    // 由结果生成磁力链接，无有效 info_hash 时返回 null
  }
}
```

2. 在 `src/main/sources/registry.ts` 中注册：

```ts
import { myAdapter } from './mysource'
register(myAdapter)
```

注册后，UI 会自动枚举到该源，可单选或与其它源聚合查询。无需改动 UI 或核心逻辑。

## 技术说明

- **CORS 规避**：渲染层不直接请求第三方源，所有源请求经 `preload` 暴露的 `window.api` → 主进程 IPC → Node 端 `fetch`（可自定义 `Origin` / `Referer` 等头）。
- **安全配置**：`contextIsolation: true`、`nodeIntegration: false`，渲染层仅能访问受控的 `window.api`。
- **轮询**：定时器位于主进程，不受渲染层页面状态影响；对比相邻两次结果（按 `info_hash` / `id` 去重）识别新增资源。

## 参考

实现参考了 `references/pollingTorrent.py`（CLI 版本）的搜索、筛选、磁力生成与 tracker 列表逻辑。该脚本保留为后备参考实现。
