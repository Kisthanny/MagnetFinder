import { join } from 'path'
import { readFileSync, writeFileSync } from 'fs'
import { app } from 'electron'

import type { Theme } from '@shared/theme'
import {
  normalizeCustomPrefix,
  parseUpdateSourceSelection,
  type UpdateSourceSelection,
  type UpdateSourceSetting
} from '@shared/update-source'

export interface AppSettings {
  language?: string
  theme?: Theme
  /** 浏览器抓取通道配置：会话凭证与其来源浏览器的 UA（cf_clearance 与 UA 绑定校验） */
  scraping?: {
    userAgent?: string
    cfClearance?: string
  }
  /** 应用内更新：更新源选择（'github' | 'preset:<id>' | 'custom'）与自定义镜像前缀 */
  update?: {
    source?: UpdateSourceSetting
    customPrefix?: string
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

/** 读取当前更新源选择（非法 / 缺省回退 GitHub 直连） */
export function readUpdateSourceSelection(): UpdateSourceSelection {
  const update = readSettings().update
  return parseUpdateSourceSelection(update?.source, update?.customPrefix)
}

/**
 * 写入更新源设置。custom 必须携带合法前缀（http(s)，保存时归一化），
 * 非法输入返回 false 且不落盘。
 */
export function writeUpdateSourceSettings(
  source: UpdateSourceSetting,
  customPrefix?: string
): boolean {
  if (source === 'custom') {
    const normalized = customPrefix ? normalizeCustomPrefix(customPrefix) : null
    if (!normalized) return false
    writeSettings({ ...readSettings(), update: { source, customPrefix: normalized } })
    return true
  }
  writeSettings({ ...readSettings(), update: { source } })
  return true
}
