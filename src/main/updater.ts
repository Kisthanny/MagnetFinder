/**
 * 应用内更新状态机（纯核心，无 Electron / electron-updater 依赖，依赖全部注入以便单测）。
 * 状态流（design D5）：
 *   idle -> checking -> available --确认--> downloading(progress) -> downloaded --确认重启--> installing
 *               \-> up-to-date / error
 * macOS 未签名构建在检查 / 下载抛出签名类错误时降级为 manual（design D3，
 * 前往发布页由渲染层经 update:open-release 触发），签名恢复后同一链路自动复原。
 */
import type { UpdateCheckResult, UpdateState } from '@shared/types'
import { buildGenericFeedUrl, type UpdateSourceSelection } from '@shared/update-source'

/** electron-updater autoUpdater 的最小接口面（供注入与 mock） */
export interface AutoUpdaterLike {
  setFeedURL(options: unknown): void
  checkForUpdates(): Promise<{ isUpdateAvailable: boolean; updateInfo: { version: string } } | null>
  downloadUpdate(): Promise<unknown>
  quitAndInstall(isSilent?: boolean, isForceRunAfter?: boolean): void
  on(event: 'download-progress' | 'update-downloaded' | 'error', listener: (...args: never[]) => void): void
}

export interface UpdaterDeps {
  autoUpdater: AutoUpdaterLike
  platform: NodeJS.Platform
  /** 打包环境守卫：dev 模式不得发起更新网络请求 */
  isPackaged: boolean
  /**
   * macOS 自动安装能力（宿主已签名）：签名校验失败发生在 ShipIt（进程外），
   * JS 层不可靠，故用确定性探针（codesign --verify）而非错误文案判定。
   * 未签名 → 版本检查照常、下载安装降级为 manual；配置证书后探针翻转自动恢复。
   */
  darwinCanAutoInstall: boolean
  /** 读取当前更新源选择（每次检查前调用，设置切换即时生效） */
  getSelection: () => UpdateSourceSelection
  /** 状态广播（推送到渲染层） */
  onState: (state: UpdateState) => void
  /** 安装前清理（停止轮询，避免安装重启竞态） */
  onBeforeInstall: () => void
}

/** macOS 签名类错误的特征匹配（ShipIt / electron-updater 报错文案） */
const SIGNATURE_ERROR = /sign|notari/i

function errorText(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}

function isSignatureError(err: unknown): boolean {
  return SIGNATURE_ERROR.test(errorText(err))
}

/** GitHub provider 直连配置（electron-builder publish 配置的运行时镜像） */
export const GITHUB_FEED = { provider: 'github', owner: 'Kisthanny', repo: 'MagnetFinder' }

export function createUpdaterCore(deps: UpdaterDeps) {
  const { autoUpdater, onState } = deps
  let state: UpdateState = { status: 'idle' }

  /** macOS 未签名宿主：自动安装通道不可用，降级为前往发布页（design D3） */
  const manualOnly = deps.platform === 'darwin' && !deps.darwinCanAutoInstall

  const emit = (next: UpdateState): void => {
    state = next
    onState(next)
  }

  /** 按当前设置选择 provider：镜像模式走 generic feed，全程不涉及 api.github.com */
  function applyFeed(): void {
    const selection = deps.getSelection()
    if (selection.kind === 'github') {
      autoUpdater.setFeedURL({ ...GITHUB_FEED })
      return
    }
    const prefix = selection.kind === 'preset' ? selection.preset.prefix : selection.prefix
    autoUpdater.setFeedURL({ provider: 'generic', url: buildGenericFeedUrl(prefix) })
  }

  autoUpdater.on('download-progress', (_progress: { percent: number }) => {
    emit({ status: 'downloading', progressPercent: Math.round(_progress.percent) })
  })

  autoUpdater.on('update-downloaded', (info: { version: string }) => {
    emit({ status: 'downloaded', version: info.version })
  })

  autoUpdater.on('error', (err: unknown) => {
    // 事件渠道的异步错误仅广播状态；提示与否由渲染层按触发来源决定
    emit({ status: deps.platform === 'darwin' && isSignatureError(err) ? 'manual' : 'error', errorMessage: errorText(err) })
  })

  function checkForUpdates(): Promise<UpdateCheckResult> {
    if (!deps.isPackaged) {
      return Promise.resolve({ status: 'disabled' })
    }
    if (state.status === 'checking' || state.status === 'downloading') {
      // 已有检查 / 下载在途：静默让路，其结果会经状态广播呈现
      return Promise.resolve({ status: 'disabled' })
    }
    emit({ status: 'checking' })
    applyFeed()
    return autoUpdater
      .checkForUpdates()
      .then((result): UpdateCheckResult => {
        if (result?.isUpdateAvailable) {
          if (manualOnly) {
            emit({ status: 'manual', version: result.updateInfo.version })
            return { status: 'manual', version: result.updateInfo.version }
          }
          emit({ status: 'available', version: result.updateInfo.version })
          return { status: 'available', version: result.updateInfo.version }
        }
        emit({ status: 'up-to-date' })
        return { status: 'up-to-date' }
      })
      .catch((err: unknown): UpdateCheckResult => {
        if (deps.platform === 'darwin' && isSignatureError(err)) {
          emit({ status: 'manual', errorMessage: errorText(err) })
          return { status: 'manual' }
        }
        emit({ status: 'error', errorMessage: errorText(err) })
        return { status: 'error', error: errorText(err) }
      })
  }

  async function downloadUpdate(): Promise<{ ok: boolean; error?: string }> {
    if (!deps.isPackaged) {
      return { ok: false, error: 'dev' }
    }
    if (manualOnly) {
      // 自动安装通道不可用（macOS 未签名）：不发起注定失败的下载安装
      return { ok: false, error: 'manual' }
    }
    emit({ status: 'downloading', progressPercent: 0 })
    applyFeed()
    try {
      await autoUpdater.downloadUpdate()
      return { ok: true }
    } catch (err) {
      const text = errorText(err)
      if (deps.platform === 'darwin' && isSignatureError(err)) {
        // 降级：保留版本信息（若已知），渲染层提供前往发布页入口
        emit({ status: 'manual', version: state.version, errorMessage: text })
      } else {
        // 可重试：回到 available 横幅，错误经返回值提示
        emit({ status: 'available', version: state.version })
      }
      return { ok: false, error: text }
    }
  }

  function installUpdate(): void {
    if (!deps.isPackaged || manualOnly || state.status !== 'downloaded') {
      return
    }
    deps.onBeforeInstall()
    autoUpdater.quitAndInstall()
  }

  return {
    checkForUpdates,
    downloadUpdate,
    installUpdate,
    getState: (): UpdateState => state
  }
}

export type UpdaterCore = ReturnType<typeof createUpdaterCore>
