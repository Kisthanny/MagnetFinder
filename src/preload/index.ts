import { contextBridge, ipcRenderer } from 'electron'
import type {
  CopyResponse,
  MagnetResponse,
  NormalizedResult,
  PollingConfig,
  PollingUpdate,
  SearchRequest,
  SearchResponse,
  SourceInfo,
  UpdateCheckResult,
  UpdateSourceState,
  UpdateState
} from '@shared/types'
import type { Language, LanguageOption } from '@shared/i18n'
import type { Theme } from '@shared/theme'

const api = {
  getSources: (): Promise<SourceInfo[]> => ipcRenderer.invoke('sources:list'),
  search: (req: SearchRequest): Promise<SearchResponse> => ipcRenderer.invoke('search', req),
  buildMagnet: (result: NormalizedResult): Promise<MagnetResponse> =>
    ipcRenderer.invoke('magnet:build', result),
  copyMagnet: (result: NormalizedResult): Promise<CopyResponse> =>
    ipcRenderer.invoke('magnet:copy', result),
  startPolling: (config: PollingConfig): Promise<{ ok: boolean; error?: string }> =>
    ipcRenderer.invoke('polling:start', config),
  stopPolling: (): Promise<{ ok: boolean }> => ipcRenderer.invoke('polling:stop'),
  onPollingUpdate: (callback: (update: PollingUpdate) => void): (() => void) => {
    const listener = (_e: unknown, data: PollingUpdate): void => callback(data)
    ipcRenderer.on('polling:update', listener)
    return () => ipcRenderer.removeListener('polling:update', listener)
  },
  getLanguage: (): Promise<{ language: Language; supported: LanguageOption[] }> =>
    ipcRenderer.invoke('i18n:get'),
  setLanguage: (lang: Language): Promise<{ ok: boolean }> => ipcRenderer.invoke('i18n:set', lang),
  onLanguageChanged: (callback: (lang: Language) => void): (() => void) => {
    const listener = (_e: unknown, lang: Language): void => callback(lang)
    ipcRenderer.on('i18n:changed', listener)
    return () => ipcRenderer.removeListener('i18n:changed', listener)
  },
  onOpenSettings: (callback: () => void): (() => void) => {
    const listener = (): void => callback()
    ipcRenderer.on('settings:open', listener)
    return () => ipcRenderer.removeListener('settings:open', listener)
  },
  getTheme: (): Promise<{ theme: Theme; shouldUseDarkColors: boolean }> =>
    ipcRenderer.invoke('theme:get'),
  setTheme: (theme: Theme): Promise<{ ok: boolean }> => ipcRenderer.invoke('theme:set', theme),
  onThemeChanged: (
    callback: (state: { theme: Theme; shouldUseDarkColors: boolean }) => void
  ): (() => void) => {
    const listener = (
      _e: unknown,
      state: { theme: Theme; shouldUseDarkColors: boolean }
    ): void => callback(state)
    ipcRenderer.on('theme:changed', listener)
    return () => ipcRenderer.removeListener('theme:changed', listener)
  },
  checkForUpdates: (): Promise<UpdateCheckResult> => ipcRenderer.invoke('update:check'),
  downloadUpdate: (): Promise<{ ok: boolean; error?: string }> =>
    ipcRenderer.invoke('update:download'),
  installUpdate: (): Promise<{ ok: boolean }> => ipcRenderer.invoke('update:install'),
  getUpdateState: (): Promise<UpdateState> => ipcRenderer.invoke('update:get-state'),
  openReleasePage: (): Promise<{ ok: boolean }> => ipcRenderer.invoke('update:open-release'),
  onUpdateState: (callback: (state: UpdateState) => void): (() => void) => {
    const listener = (_e: unknown, state: UpdateState): void => callback(state)
    ipcRenderer.on('update:state', listener)
    return () => ipcRenderer.removeListener('update:state', listener)
  },
  onMenuCheckUpdate: (callback: () => void): (() => void) => {
    const listener = (): void => callback()
    ipcRenderer.on('update:menu-check', listener)
    return () => ipcRenderer.removeListener('update:menu-check', listener)
  },
  getUpdateSource: (): Promise<UpdateSourceState> => ipcRenderer.invoke('update:get-source'),
  setUpdateSource: (payload: UpdateSourceState): Promise<{ ok: boolean }> =>
    ipcRenderer.invoke('update:set-source', payload)
}

export type MagnetFinderApi = typeof api

contextBridge.exposeInMainWorld('api', api)
