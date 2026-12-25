import { join } from 'path'
import { readFileSync, writeFileSync } from 'fs'
import { app } from 'electron'

import type { Theme } from '@shared/theme'

export interface AppSettings {
  language?: string
  theme?: Theme
  /** 浏览器抓取通道配置：会话凭证与其来源浏览器的 UA（cf_clearance 与 UA 绑定校验） */
  scraping?: {
    userAgent?: string
    cfClearance?: string
  }
}

function settingsFile(): string {
  return join(app.getPath('userData'), 'settings.json')
}

export function readSettings(): AppSettings {
  try {
    return JSON.parse(readFileSync(settingsFile(), 'utf-8')) as AppSettings
  } catch {
    return {}
  }
}

export function writeSettings(settings: AppSettings): void {
  try {
    writeFileSync(settingsFile(), JSON.stringify(settings, null, 2), 'utf-8')
  } catch {
    // 持久化失败不应阻断应用运行（如目录不可写）
  }
}
