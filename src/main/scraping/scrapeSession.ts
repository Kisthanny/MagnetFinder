import { app, BrowserWindow } from 'electron'
import { getCurrentMessages } from '../language'
import { devLog } from '../logger'
import { readSettings } from '../settings'

/**
 * 浏览器级抓取通道：隐藏 BrowserWindow 加载目标页并在页面上下文提取数据。
 *
 * 适用场景：站点被反爬保护（如 Cloudflare managed challenge）或需走系统代理，
 * Node fetch 无法直接访问。窗口使用专用持久 partition，质询通过后的会话凭证
 * （cookie）跨请求复用；遇到需人工完成的质询时临时向用户显示窗口。
 *
 * 所有请求经串行队列逐个执行；单页超时默认 15s，超时后放行队列。
 */

const PARTITION = 'persist:scraping'
/** cf_clearance 凭证生效的站点（当前仅 1337X 需要引导） */
const CF_CLEARANCE_URL = 'https://1337x.to'
/** 空闲多久后销毁隐藏窗口（cookie 保存在持久 partition 中不丢） */
const IDLE_DESTROY_MS = 5 * 60_000
/** 页面状态轮询间隔 */
const PROBE_INTERVAL_MS = 400
/** 质询持续存在多久后判定为需人工介入 */
const CHALLENGE_SHOW_AFTER_MS = 5_000
const DEFAULT_PAGE_TIMEOUT_MS = 15_000

const scrapeWindows = new WeakSet<BrowserWindow>()

/** 供应用生命周期逻辑识别抓取窗口（不计入"用户窗口"） */
export function isScrapeWindow(win: BrowserWindow): boolean {
  return scrapeWindows.has(win)
}

let scrapeWindow: BrowserWindow | null = null
let idleDestroyTimer: NodeJS.Timeout | null = null
let queue: Promise<unknown> = Promise.resolve()

export interface ScrapeOptions {
  /** 就绪判定：CSS 选择器，命中即认为页面就绪 */
  waitSelector?: string
  /** 就绪判定：页面内求值的 JS 表达式（truthy 即就绪），与 waitSelector 二选一 */
  readyExpression?: string
  /** 单页超时（含质询等待），默认 15s */
  timeoutMs?: number
}

function isDev(): boolean {
  return Boolean(process.env['ELECTRON_RENDERER_URL'])
}

async function ensureWindow(): Promise<BrowserWindow> {
  if (scrapeWindow && !scrapeWindow.isDestroyed()) return scrapeWindow
  const win = new BrowserWindow({
    show: false,
    width: 520,
    height: 380,
    useContentSize: true,
    webPreferences: {
      partition: PARTITION,
      nodeIntegration: false,
      contextIsolation: true
    }
  })
  scrapeWindows.add(win)
  // UA 策略：配置了 cf_clearance 凭证时必须使用凭证来源浏览器的 UA（CF 按 UA 绑定校验）；
  // 否则用默认 UA 去掉 Electron 尾巴，保持版本号与 TLS 指纹一致
  const { userAgent, cfClearance } = readSettings().scraping ?? {}
  win.webContents.setUserAgent(
    userAgent ?? win.webContents.getUserAgent().replace(/\s*Electron\/[\d.]+/g, '')
  )
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  if (cfClearance) {
    // 注入用户从日常浏览器复制的 cf_clearance：同出口 IP + 一致 UA 下免质询直取页面
    await win.webContents.session.cookies
      .set({
        url: CF_CLEARANCE_URL,
        name: 'cf_clearance',
        value: cfClearance,
        expirationDate: Math.floor(Date.now() / 1000) + 86400,
        httpOnly: true,
        secure: true,
        sameSite: 'no_restriction'
      })
      .catch(() => undefined)
  }
  scrapeWindow = win
  return win
}

function destroyWindow(): void {
  if (idleDestroyTimer) {
    clearTimeout(idleDestroyTimer)
    idleDestroyTimer = null
  }
  if (scrapeWindow && !scrapeWindow.isDestroyed()) scrapeWindow.destroy()
  scrapeWindow = null
}

function scheduleIdleDestroy(): void {
  if (idleDestroyTimer) clearTimeout(idleDestroyTimer)
  idleDestroyTimer = setTimeout(destroyWindow, IDLE_DESTROY_MS)
}

/** 入串行队列：请求逐个执行，任一失败不阻断后续请求 */
function enqueue<T>(task: () => Promise<T>): Promise<T> {
  const run = queue.then(task, task)
  queue = run.then(
    () => undefined,
    () => undefined
  )
  return run
}

function timeoutError(): Error {
  return new Error(getCurrentMessages().sources.scrapeTimeout)
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/** 临时显示窗口并把质询说明横幅注入页面（CSP 拦截时静默忽略） */
async function showWindowForChallenge(win: BrowserWindow): Promise<void> {
  const banner = getCurrentMessages().sources.scrapeChallengeBanner
  await win.webContents
    .executeJavaScript(
      `(() => {
        const el = document.createElement('div')
        el.textContent = ${JSON.stringify(banner)}
        el.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:2147483647;background:#1f2937;color:#fff;padding:10px 16px;font:14px system-ui,sans-serif;text-align:center'
        document.documentElement.appendChild(el)
        return true
      })()`,
      true
    )
    .catch(() => undefined)
  win.show()
  win.focus()
}

/**
 * 加载页面并在就绪后于页面上下文执行提取脚本。
 *
 * @param url 目标页面地址
 * @param extractScript 页面内执行的 IIFE 脚本，返回值必须可 JSON 序列化
 * @param options 就绪判定与超时；就绪 = waitSelector 命中或 readyExpression 为真
 */
export function loadAndExtract<T>(
  url: string,
  extractScript: string,
  options: ScrapeOptions
): Promise<T> {
  return enqueue(async () => {
    if (!app.isReady()) throw new Error('app not ready')
    if (!options.waitSelector && !options.readyExpression) {
      throw new Error('waitSelector 或 readyExpression 必须提供其一')
    }

    const timeoutMs = options.timeoutMs ?? DEFAULT_PAGE_TIMEOUT_MS
    const deadline = Date.now() + timeoutMs
    const startedAt = Date.now()
    const win = await ensureWindow()
    const wc = win.webContents
    const messages = getCurrentMessages()
    if (idleDestroyTimer) {
      clearTimeout(idleDestroyTimer)
      idleDestroyTimer = null
    }
    if (isDev()) devLog(`[scrape] → GET ${url}`)

    let shownForChallenge = false
    try {
      // loadURL 可能因网络/代理问题悬挂：超时后 stop() 中止导航并报错
      try {
        await Promise.race([
          wc.loadURL(url),
          sleep(timeoutMs).then(() => {
            wc.stop()
            throw timeoutError()
          })
        ])
      } catch (error) {
        // ERR_ABORTED(-3)：页面脚本自行发起跳转中止了本次导航，交由后续探针接管
        if (!/\(-3\)|ERR_ABORTED/i.test(error instanceof Error ? error.message : String(error))) {
          throw error
        }
      }

      const readyCheck = options.waitSelector
        ? `!!document.querySelector(${JSON.stringify(options.waitSelector)})`
        : `!!(${options.readyExpression})`
      const probeScript = `(() => {
        const ready = ${readyCheck}
        // 质询页按系统语言本地化（如中文 "请稍候…"），用语言无关特征检测
        const challenge = !!window._cf_chl_opt
          || /just a moment|请稍候|請稍候|un moment|un momento|しばらく|einen moment/i.test(document.title || '')
          || !!document.querySelector('#challenge-form, #challenge-stage, #challenge-error-text, .cf-turnstile, iframe[src*="challenges.cloudflare.com"]')
        return { ready, challenge }
      })()`

      let challengeSince: number | null = null
      // 轮询等待就绪：正常内容 / 自动质询通过 / 交互质询由用户完成
      for (;;) {
        if (Date.now() >= deadline) {
          // 超时诊断：记录最终停留在哪个页面，便于排查（dev 日志）
          try {
            const diag = await wc.executeJavaScript(
              'JSON.stringify({ url: location.href, title: document.title })',
              true
            )
            if (isDev()) devLog(`[scrape] 超时诊断: ${diag}`)
          } catch {
            // 页面正在跳转等场景无法读取，忽略
          }
          throw timeoutError()
        }
        let state = { ready: false, challenge: false }
        try {
          state = await wc.executeJavaScript(probeScript, true)
        } catch {
          // 页面跳转（如质询通过后重定向）瞬间无法执行脚本，视为未就绪继续等
        }
        if (state.ready) break
        if (state.challenge) {
          if (challengeSince === null) challengeSince = Date.now()
          if (
            !shownForChallenge &&
            Date.now() - challengeSince >= CHALLENGE_SHOW_AFTER_MS
          ) {
            shownForChallenge = true
            await showWindowForChallenge(win)
          }
        } else {
          challengeSince = null
        }
        await sleep(PROBE_INTERVAL_MS)
      }

      const data = (await wc.executeJavaScript(extractScript, true)) as T
      if (isDev()) devLog(`[scrape] ← ok ${url} (${Date.now() - startedAt}ms)`)
      return data
    } catch (error) {
      if (isDev()) {
        const reason = error instanceof Error ? error.message : String(error)
        devLog(`[scrape] ✗ ${url} (${Date.now() - startedAt}ms): ${reason}`)
      }
      throw error instanceof Error ? error : new Error(messages.sources.scrapeTimeout)
    } finally {
      if (shownForChallenge && !win.isDestroyed()) win.hide()
      scheduleIdleDestroy()
    }
  })
}

app.on('will-quit', () => {
  destroyWindow()
})
