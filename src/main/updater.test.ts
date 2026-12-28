import { describe, expect, it, vi } from 'vitest'
import type { UpdateState } from '@shared/types'
import { createUpdaterCore, type AutoUpdaterLike, type UpdaterDeps } from './updater'

type FakeAutoUpdater = AutoUpdaterLike & {
  feedConfig: unknown
}

interface FakeEvents {
  'download-progress': ((p: { percent: number }) => void) | undefined
  'update-downloaded': ((i: { version: string }) => void) | undefined
  error: ((e: unknown) => void) | undefined
}

interface FakeOptions {
  checkResult?: { isUpdateAvailable: boolean; version: string }
  checkError?: Error
  downloadError?: Error
}

function createFakeAutoUpdater(opts?: FakeOptions) {
  const events: FakeEvents = {
    'download-progress': undefined,
    'update-downloaded': undefined,
    error: undefined
  }
  const quitInstall = vi.fn()
  const autoUpdater: FakeAutoUpdater = {
    feedConfig: null,
    setFeedURL(config: unknown): void {
      this.feedConfig = config
    },
    checkForUpdates: () =>
      opts?.checkError
        ? Promise.reject(opts.checkError)
        : Promise.resolve({
            isUpdateAvailable: opts?.checkResult?.isUpdateAvailable ?? true,
            updateInfo: { version: opts?.checkResult?.version ?? '9.9.9' }
          }),
    downloadUpdate: () =>
      opts?.downloadError ? Promise.reject(opts.downloadError) : Promise.resolve(undefined),
    quitAndInstall: quitInstall,
    on(event, listener): void {
      events[event] = listener as never
    }
  }
  return { autoUpdater, events, quitInstall }
}

interface Harness {
  deps: UpdaterDeps
  states: UpdateState[]
  events: FakeEvents
}

function createHarness(
  fake: ReturnType<typeof createFakeAutoUpdater>,
  overrides?: Partial<Omit<UpdaterDeps, 'autoUpdater'>>
): Harness {
  const states: UpdateState[] = []
  const deps: UpdaterDeps = {
    autoUpdater: fake.autoUpdater,
    platform: 'darwin',
    isPackaged: true,
    darwinCanAutoInstall: true,
    getSelection: () => ({ kind: 'github' }),
    onState: (s) => states.push(s),
    onBeforeInstall: vi.fn(),
    ...overrides
  }
  return { deps, states, events: fake.events }
}

describe('createUpdaterCore', () => {
  it('完整链路：检查 -> available -> 下载进度 -> downloaded -> 安装前清理并退出安装', async () => {
    const fake = createFakeAutoUpdater()
    const { deps, states, events } = createHarness(fake)
    const core = createUpdaterCore(deps)

    const check = await core.checkForUpdates()
    expect(check).toEqual({ status: 'available', version: '9.9.9' })
    expect(states.at(-1)).toEqual({ status: 'available', version: '9.9.9' })

    const download = await core.downloadUpdate()
    expect(download.ok).toBe(true)
    events['download-progress']?.({ percent: 42.7 })
    expect(states.at(-1)).toEqual({ status: 'downloading', progressPercent: 43 })
    events['update-downloaded']?.({ version: '9.9.9' })
    expect(states.at(-1)).toEqual({ status: 'downloaded', version: '9.9.9' })

    core.installUpdate()
    expect(deps.onBeforeInstall).toHaveBeenCalledOnce()
    expect(fake.quitInstall).toHaveBeenCalledOnce()
  })

  it('无更新时进入 up-to-date 终态', async () => {
    const fake = createFakeAutoUpdater({ checkResult: { isUpdateAvailable: false, version: '0.2.0' } })
    const { deps, states } = createHarness(fake)
    const core = createUpdaterCore(deps)

    const check = await core.checkForUpdates()
    expect(check.status).toBe('up-to-date')
    expect(states.at(-1)?.status).toBe('up-to-date')
  })

  it('dev 模式（未打包）完全不触达 autoUpdater', async () => {
    const fake = createFakeAutoUpdater()
    const { deps } = createHarness(fake, { isPackaged: false })
    const core = createUpdaterCore(deps)

    expect(await core.checkForUpdates()).toEqual({ status: 'disabled' })
    expect(await core.downloadUpdate()).toEqual({ ok: false, error: 'dev' })
    core.installUpdate()
    expect(fake.autoUpdater.feedConfig).toBeNull()
    expect(fake.quitInstall).not.toHaveBeenCalled()
  })

  it('检查的一般错误进入 error 状态且可再次检查', async () => {
    const fake = createFakeAutoUpdater({ checkError: new Error('network timeout') })
    const { deps, states } = createHarness(fake)
    const core = createUpdaterCore(deps)

    const check = await core.checkForUpdates()
    expect(check.status).toBe('error')
    expect(check.error).toBe('network timeout')
    expect(states.at(-1)?.status).toBe('error')

    const again = await core.checkForUpdates()
    expect(again.status).toBe('error')
  })

  it('macOS 签名类错误降级为 manual（design D3）', async () => {
    const fake = createFakeAutoUpdater({ checkError: new Error('Error: Code Signature Invalid') })
    const { deps, states } = createHarness(fake)
    const core = createUpdaterCore(deps)

    const check = await core.checkForUpdates()
    expect(check.status).toBe('manual')
    expect(states.at(-1)?.status).toBe('manual')
  })

  it('macOS 未签名宿主（探针失败）：检查照常发现新版本但降级 manual，不发起下载安装', async () => {
    const fake = createFakeAutoUpdater()
    const { deps, states } = createHarness(fake, { darwinCanAutoInstall: false })
    const core = createUpdaterCore(deps)

    const check = await core.checkForUpdates()
    expect(check).toEqual({ status: 'manual', version: '9.9.9' })
    expect(states.at(-1)).toEqual({ status: 'manual', version: '9.9.9' })

    const download = await core.downloadUpdate()
    expect(download.ok).toBe(false)
    core.installUpdate()
    expect(deps.onBeforeInstall).not.toHaveBeenCalled()
    expect(fake.quitInstall).not.toHaveBeenCalled()
  })

  it('下载阶段签名错误降级 manual，一般错误回到 available 供重试', async () => {
    const signFake = createFakeAutoUpdater({ downloadError: new Error('dlopen code signature not valid') })
    const sign = createHarness(signFake)
    const signCore = createUpdaterCore(sign.deps)
    await signCore.checkForUpdates()
    const signRes = await signCore.downloadUpdate()
    expect(signRes.ok).toBe(false)
    expect(sign.states.at(-1)?.status).toBe('manual')

    const netFake = createFakeAutoUpdater({ downloadError: new Error('ECONNRESET') })
    const net = createHarness(netFake)
    const netCore = createUpdaterCore(net.deps)
    await netCore.checkForUpdates()
    const netRes = await netCore.downloadUpdate()
    expect(netRes.ok).toBe(false)
    expect(netRes.error).toBe('ECONNRESET')
    expect(net.states.at(-1)?.status).toBe('available')
  })

  it('镜像设置走 generic feed 且不涉及 api.github.com', async () => {
    const fake = createFakeAutoUpdater()
    const { deps } = createHarness(fake, {
      getSelection: () => ({
        kind: 'preset',
        preset: { id: 'gh-proxy', label: 'gh-proxy.com', prefix: 'https://gh-proxy.com/' }
      })
    })
    const core = createUpdaterCore(deps)
    await core.checkForUpdates()
    const feed = fake.autoUpdater.feedConfig as { provider: string; url: string }
    expect(feed.provider).toBe('generic')
    expect(feed.url).toContain('https://gh-proxy.com/')
    expect(feed.url).not.toContain('api.github.com')
  })

  it('未到达 downloaded 时 installUpdate 不动作', async () => {
    const fake = createFakeAutoUpdater()
    const { deps } = createHarness(fake)
    const core = createUpdaterCore(deps)
    await core.checkForUpdates()
    core.installUpdate()
    expect(deps.onBeforeInstall).not.toHaveBeenCalled()
  })
})
