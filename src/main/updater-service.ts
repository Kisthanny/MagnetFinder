/**
 * 更新服务装配：把 electron-updater 的 autoUpdater、设置、轮询清理与渲染层广播
 * 接入 updater.ts 的状态机核心，并注册更新相关 IPC 通道。
 */
import { app, ipcMain, shell, type BrowserWindow } from 'electron'
import { autoUpdater } from 'electron-updater'
import { execFileSync } from 'child_process'
import { join, dirname } from 'path'
import type { UpdateCheckResult, UpdateSourceState, UpdateState } from '@shared/types'
import type { UpdateSourceSetting } from '@shared/update-source'
import { createUpdaterCore, type UpdaterCore } from './updater'
import { readUpdateSourceSelection, writeUpdateSourceSettings } from './settings'
import { pollingManager } from './polling'

const RELEASES_PAGE = 'https://github.com/Kisthanny/MagnetFinder/releases/latest'

let core: UpdaterCore | null = null

/**
 * 探测宿主 .app 是否具备有效代码签名（仅 darwin 调用）。
 * 签名校验失败发生在 ShipIt（进程外），JS 层拿不到可靠错误，故主动探测：
 * 未签名 → 版本检查照常、下载安装降级 manual；配证书后探针翻转自动恢复完整链路。
 */
function probeDarwinCodeSignature(): boolean {
  if (process.platform !== 'darwin') return true
  try {
    // process.execPath = <app>.app/Contents/MacOS/<name>，向上三级到 .app bundle
    const appBundle = join(dirname(dirname(dirname(process.execPath))))
    execFileSync('codesign', ['--verify', '--strict', appBundle], { stdio: 'ignore' })
    return true
  } catch {
    return false
  }
}

/** 广播更新状态到主窗口（无窗口 / 窗口已销毁时静默跳过） */
function broadcast(getWindow: () => BrowserWindow | null, state: UpdateState): void {
  getWindow()?.webContents.send('update:state', state)
}

/**
 * 初始化更新服务并注册 IPC 通道。whenReady 后调用一次。
 * silentCheckDelayMs 后触发一次静默检查（仅打包环境，spec「启动静默检查」）。
 */
export function initUpdaterService(getWindow: () => BrowserWindow | null): void {
  core = createUpdaterCore({
    autoUpdater,
    platform: process.platform,
    isPackaged: app.isPackaged,
    darwinCanAutoInstall: probeDarwinCodeSignature(),
    getSelection: readUpdateSourceSelection,
    onState: (state) => broadcast(getWindow, state),
    // 安装重启前停止轮询，避免与抓取窗口 / 定时器竞态
    onBeforeInstall: () => pollingManager.stop()
  })

  ipcMain.handle('update:check', (): Promise<UpdateCheckResult> => core!.checkForUpdates())
  ipcMain.handle('update:download', () => core!.downloadUpdate())
  ipcMain.handle('update:install', (): { ok: boolean } => {
    core!.installUpdate()
    return { ok: true }
  })
  ipcMain.handle('update:get-state', () => core!.getState())
  ipcMain.handle('update:open-release', (): { ok: boolean } => {
    void shell.openExternal(RELEASES_PAGE)
    return { ok: true }
  })

  ipcMain.handle('update:get-source', (): UpdateSourceState => {
    const settings = readUpdateSourceSelection()
    if (settings.kind === 'custom') {
      return { source: 'custom', customPrefix: settings.prefix }
    }
    if (settings.kind === 'preset') {
      return { source: `preset:${settings.preset.id}` }
    }
    return { source: 'github' }
  })

  ipcMain.handle(
    'update:set-source',
    (_e, payload: UpdateSourceState): { ok: boolean } => {
      const ok = writeUpdateSourceSettings(payload.source as UpdateSourceSetting, payload.customPrefix)
      return { ok }
    }
  )

  if (app.isPackaged) {
    // 静默检查：失败 / 无更新不打扰（spec「启动静默检查」），仅 available / manual 会经状态广播呈现
    setTimeout(() => {
      void core!.checkForUpdates()
    }, 10_000)
  }
}
