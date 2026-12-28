/**
 * 应用内更新源模型：设置态、预设镜像表与 feed URL 组装。
 * 纯函数模块，供主进程 / 渲染层共享；不依赖 Electron。
 */

/** 预设公共镜像（域名轮换频繁，集中在此处维护；失效仅影响该预设，GitHub 直连不受影响） */
export interface PresetMirror {
  id: string
  /** 展示名（不带协议），用于设置面板下拉 */
  label: string
  /** 镜像前缀，形如 https://gh-proxy.com/ */
  prefix: string
}

export const PRESET_MIRRORS: readonly PresetMirror[] = [
  { id: 'gh-proxy', label: 'gh-proxy.com', prefix: 'https://gh-proxy.com/' },
  { id: 'ghproxy-net', label: 'ghproxy.net', prefix: 'https://ghproxy.net/' }
]

/** 设置文件中的更新源字符串：'github' | 'preset:<id>' | 'custom' */
export type UpdateSourceSetting = 'github' | `preset:${string}` | 'custom'

/** 解析后的更新源选择（三态，见 spec「更新源选择」） */
export type UpdateSourceSelection =
  | { kind: 'github' }
  | { kind: 'preset'; preset: PresetMirror }
  | { kind: 'custom'; prefix: string }

/** GitHub 免 tag 下载路径：latest*.yml 与安装包同目录，generic provider 可预测拼接 */
export const UPDATE_FEED_BASE = 'https://github.com/Kisthanny/MagnetFinder/releases/latest/download'

/**
 * 归一化自定义镜像前缀：必须是合法 http(s) URL，去掉末尾斜杠。
 * 非法输入（缺协议 / 非 http(s) / 空）返回 null。
 */
export function normalizeCustomPrefix(raw: string): string | null {
  const trimmed = raw.trim()
  if (!trimmed) return null
  let url: URL
  try {
    url = new URL(trimmed)
  } catch {
    return null
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
  return trimmed.replace(/\/+$/, '')
}

/**
 * 由设置文件字段解析更新源选择。非法 / 缺省一律回退 GitHub 直连（默认源不得静默替换为镜像）。
 */
export function parseUpdateSourceSelection(
  source?: string,
  customPrefix?: string
): UpdateSourceSelection {
  if (source === 'custom') {
    const normalized = customPrefix ? normalizeCustomPrefix(customPrefix) : null
    if (normalized) return { kind: 'custom', prefix: normalized }
    return { kind: 'github' }
  }
  if (typeof source === 'string' && source.startsWith('preset:')) {
    const preset = PRESET_MIRRORS.find((m) => m.id === source.slice('preset:'.length))
    if (preset) return { kind: 'preset', preset }
  }
  return { kind: 'github' }
}

/** 镜像前缀 → generic feed URL：`{prefix}/{UPDATE_FEED_BASE}`，全程不涉及 api.github.com */
export function buildGenericFeedUrl(prefix: string): string {
  const normalized = normalizeCustomPrefix(prefix)
  if (!normalized) throw new Error(`非法的镜像前缀: ${prefix}`)
  return `${normalized}/${UPDATE_FEED_BASE}`
}
