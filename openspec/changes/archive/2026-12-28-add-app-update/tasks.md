# Tasks

## 1. 依赖与构建配置

- [x] 1.1 `package.json` dependencies 增加 `electron-updater@^6`，`npm install` 后 `npm run typecheck` 与 `npm run build` 通过
- [x] 1.2 `electron-builder.yml` mac target 由 `dmg` 改为 `[dmg, zip]`，本地 `npm run build:mac` 产物含 `latest-mac.yml` 与 `.zip`，验证 dmg 仍正常产出
- [x] 1.3 `.github/workflows/release.yml` 三平台 artifact 追加清单文件（win `latest.yml`、mac `latest-mac.yml` + `zip`、linux `latest-linux.yml`），确认各 glob 在对应 runner 上有匹配（`if-no-files-found: error` 不触发）

## 2. 更新源模型与设置

- [x] 2.1 `src/shared/` 新增更新源定义：预设镜像表（id / 名称 / 前缀，含 gh-proxy.com、ghproxy.net）与「github / preset / custom」三态设置类型，单测覆盖设置值与镜像前缀的解析
- [x] 2.2 `AppSettings` 增加 `update.source` / `update.customPrefix`，含自定义前缀的 http(s) 归一化与非法值拒绝，单测覆盖合法 / 缺协议 / 多余斜杠 / 旧设置文件无该字段四种输入
- [x] 2.3 实现设置值 → feed URL 的组装（generic 模式 `{prefix}/https://github.com/Kisthanny/MagnetFinder/releases/latest/download`），单测验证镜像模式 URL 拼接不含 `api.github.com`

## 3. 主进程 updater 模块

- [x] 3.1 新建 `src/main/updater.ts`：按当前设置选择 provider（GitHub 直连 / `setFeedURL` generic）、`app.isPackaged` 守卫、维护 idle→checking→available→downloading→downloaded 状态流，dev 模式调用为 no-op
- [x] 3.2 挂接检查 / 下载 / 安装动作与错误路径：手动检查的失败上报、静默检查失败静默吞掉、下载失败可重试、安装前 `pollingManager.stop()`，macOS 未签名错误捕获后转入「前往下载页」降级态（design D3），用 mock 的 autoUpdater 事件单测覆盖状态迁移与两条错误分支
- [x] 3.3 IPC：`update:check` / `update:download` / `update:install` invoke 与 `update:state` 推送接入 `src/main/ipc.ts` 与 `src/main/index.ts`（whenReady 延迟 ~10s 静默检查），`npm run dev` 下确认无更新网络请求发出

## 4. 渲染层 UI 与 IPC 面

- [x] 4.1 `src/preload/index.ts` 补三个 invoke 与 `onUpdateState` 订阅（对齐既有 removeListener 返回清理函数的模式），`src/shared/types.ts` 增加 UpdateState 类型，`npm run typecheck` 通过
- [x] 4.2 `App.tsx` 增加顶部更新横幅：新版本号、下载更新 / 前往下载页（按状态切换）、进度显示、可关闭；完成 / 失败 / 已是最新走既有 Toast，`npm run build` 通过
- [x] 4.3 `SettingsPanel.tsx` 增加「更新源」选择（GitHub 直连 / 预设镜像下拉 / 自定义前缀输入 + 信任说明文案），保存后立即生效（下次检查即用新源），设置持久化跨重启验证

## 5. 本地化

- [x] 5.1 `messages.ts` 类型与五个 locale 文件补齐更新相关文案（菜单项、横幅、进度、Toast、设置面板含镜像信任说明），`Messages` 缺 key 编译报错验证五语言齐全，切换语言后更新 UI 文案即时跟随

## 6. 菜单与端到端验证

- [x] 6.1 `menu.ts` 应用菜单增加「检查更新」项（mac 一级菜单、Win/Linux 应用菜单，位于设置下方），点击触发手动检查，五语言下菜单文案正确
- [x] 6.2 端到端冒烟（本地打包 `npm run build:mac` 安装运行）：对临时私有仓 / 测试 Release 验证完整「检查 → 提示 → 下载 → 重启安装」链路与镜像源切换；未签名 mac 验证降级跳转发布页；Win/Linux 逻辑以 mock autoUpdater 单测 + CI 产物清单齐全为准
- [x] 6.3 README 更新：应用内更新说明、更新源与镜像选择、macOS 未签名降级与已知限制（一次性手动安装签名版）；核对与既有「文件已损坏」章节口径一致

## Workflow follow-up

- 归档本变更（`openspec archive`）后由后续发布流程实际产出含 `latest*.yml` + mac zip 的正式版本，用真实 Release 验证线上更新链路
- Apple 开发者证书配置为独立后续变更（design D6 安全地基），完成后回归验证 macOS 完整更新链路与「签名后自动恢复」场景
