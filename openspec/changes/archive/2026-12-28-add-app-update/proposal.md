# Proposal

## Why

用户目前只能手动访问 GitHub Release 页获取新版本；对目标用户（中文环境为主）而言 GitHub 直连不稳定，且 macOS 未签名安装包还伴随「文件已损坏」的额外摩擦。应用内更新能消除这两个痛点，也是 ROADMAP「夯实核心」中已规划的事项。

## What Changes

- 集成 `electron-updater`，覆盖 Windows（NSIS）/ Linux（AppImage）/ macOS（zip）三平台的完整「检查 → 下载 → 安装」链路
- 主进程新增 updater 模块：启动后延迟静默检查 + 应用菜单「检查更新」手动触发
- 应用内更新提示 UI：有新版本时以横幅提示、用户确认后下载、下载完成后提示重启安装；全程经既有 Toast / 操作反馈模式展示状态
- macOS 未签名期间的降级路径：版本检查照常，安装不可用时自动降级为「前往 Release 页下载」；配置开发者证书后同一代码路径自动升级为完整自动更新，无需改动
- 更新源可配置：默认 GitHub 直连；设置面板可切换预设公共镜像（gh-proxy 等）或自定义前缀；基于 `setFeedURL` + generic provider + `releases/latest/download` 免 tag 路径实现，镜像模式下不访问 `api.github.com`
- 发布链路补齐自动更新元数据：CI 产物上传追加 `latest.yml` / `latest-mac.yml` / `latest-linux.yml` 与 macOS `zip` 包；`electron-builder.yml` mac target 增加 `zip`
- 五语言（zh-CN / en / ja / fr / es）更新相关文案
- 已知限制（随变更记录，非本次解决）：macOS 上 ShipIt 要求新旧版本签名一致，当前未签名装机（含 0.2.0）无法自动更新到未来签名版，需最后手动安装一次；未签名期间公共镜像是用户显式 opt-in 的信任扩展（sha512 校验依赖 latest.yml 本身的可信性）；`releases/latest/download` 仅指向最新正式版，不支持未来可能的 prerelease 通道

## Capabilities

### New Capabilities

- `app-update`: 应用自更新能力——版本发现、按平台能力降级（含 macOS 未签名降级）、更新下载与安装、更新提示 UI、更新源选择与镜像支持

### Modified Capabilities

（无——`localization` 仅新增文案属实现细节；`desktop-app-shell` 的界面布局要求不受影响，更新 UI 复用既有操作反馈区域。）

## Impact

- **依赖**：`package.json` dependencies 新增 `electron-updater`
- **主进程**：新增 `src/main/updater.ts`；`src/main/index.ts`（初始化挂载）、`src/main/menu.ts`（检查更新菜单项）
- **IPC / 类型**：`src/preload/index.ts` 新增更新 API 与事件订阅；`src/shared/types.ts` 新增更新状态类型
- **设置**：`src/main/settings.ts` 的 `AppSettings` 增加 `update.source`；`src/renderer/src/components/SettingsPanel.tsx` 增加更新源选择
- **渲染层**：`src/renderer/src/App.tsx` 更新横幅与状态接线
- **i18n**：`src/shared/i18n/locales/*.ts` ×5 新增文案，`messages.ts` 类型同步
- **构建 / 发布**：`electron-builder.yml` mac target `dmg` → `[dmg, zip]`；`.github/workflows/release.yml` 各平台 artifact 追加 `latest*.yml`（mac 追加 `zip`）
- **文档**：README 更新说明（应用内更新 + 镜像选择 + 已知限制）
