import { join } from 'path'
import { app, BrowserWindow, ipcMain, nativeTheme, shell } from 'electron'
import {
  getMessages,
  isSupported,
  resolveSystemLanguage,
  SUPPORTED_LANGUAGES,
  type Language
} from '@shared/i18n'
import { registerIpc } from './ipc'
import { pollingManager } from './polling'
import { initUpdaterService } from './updater-service'
import { readSettings, writeSettings } from './settings'
import { applyApplicationMenu } from './menu'
import { getCurrentLanguage, setCurrentLanguage } from './language'
import { getThemeState, initTheme, setTheme } from './theme'
import { isScrapeWindow } from './scraping/scrapeSession'
import { isValidTheme } from '@shared/theme'

let mainWindow: BrowserWindow | null = null

function initLanguage(): void {
  const saved = readSettings().language
  setCurrentLanguage(isSupported(saved) ? saved : resolveSystemLanguage(app.getLocale()))
}

/** 应用当前语言到原生菜单与窗口标题 */
function applyLanguageToShell(): void {
  const messages = getMessages(getCurrentLanguage())
  applyApplicationMenu(
    messages,
    () => mainWindow?.webContents.send('settings:open'),
    () => mainWindow?.webContents.send('update:menu-check')
  )
  mainWindow?.setTitle(messages.app.title)
}

function setLanguage(lang: Language): void {
  setCurrentLanguage(lang)
  writeSettings({ ...readSettings(), language: lang })
  applyLanguageToShell()
  mainWindow?.webContents.send('i18n:changed', lang)
}

function broadcastThemeChange(): void {
  mainWindow?.webContents.send('theme:changed', getThemeState())
}

function registerThemeIpc(): void {
  ipcMain.handle('theme:get', () => getThemeState())

  ipcMain.handle('theme:set', (_e, theme: string) => {
    if (!isValidTheme(theme)) {
      return { ok: false }
    }
    setTheme(theme)
    broadcastThemeChange()
    return { ok: true }
  })
}

function registerI18nIpc(): void {
  ipcMain.handle('i18n:get', () => ({
    language: getCurrentLanguage(),
    supported: SUPPORTED_LANGUAGES
  }))

  ipcMain.handle('i18n:set', (_e, lang: string) => {
    if (!isSupported(lang)) {
      return { ok: false }
    }
    setLanguage(lang)
    return { ok: true }
  })
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1100,
    height: 760,
    minWidth: 880,
    minHeight: 600,
    show: false,
    title: getMessages(getCurrentLanguage()).app.title,
    backgroundColor: '#0f1117',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow?.show()
  })

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url)
    return { action: 'deny' }
  })

  const devServerUrl = process.env['ELECTRON_RENDERER_URL']
  if (devServerUrl) {
    void mainWindow.loadURL(devServerUrl)
    mainWindow.webContents.openDevTools({ mode: 'detach' })
  } else {
    void mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }

  // 主窗口关闭后若只剩隐藏抓取窗口，视同所有用户窗口已关闭
  mainWindow.on('closed', () => {
    mainWindow = null
    if (BrowserWindow.getAllWindows().every(isScrapeWindow)) {
      pollingManager.stop()
      if (process.platform !== 'darwin') {
        app.quit()
      }
    }
  })
}

app.whenReady().then(() => {
  initLanguage()
  initTheme()
  registerIpc(() => mainWindow)
  registerI18nIpc()
  registerThemeIpc()
  initUpdaterService(() => mainWindow)
  nativeTheme.on('updated', () => broadcastThemeChange())
  createWindow()
  applyLanguageToShell()

  app.on('activate', () => {
    if (!mainWindow) {
      createWindow()
      applyLanguageToShell()
    }
  })
})

app.on('window-all-closed', () => {
  pollingManager.stop()
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
