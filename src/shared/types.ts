export interface SourceCapabilities {
  resolution: boolean
  season: boolean
  episode: boolean
}

export interface NormalizedResult {
  id: string
  source: string
  name: string
  seeders: number
  leechers: number
  sizeBytes: number
  infoHash?: string
  resolution?: string
  raw?: unknown
}

export interface SourceInfo {
  id: string
  displayName: string
  capabilities: SourceCapabilities
}

export interface SearchRequest {
  query: string
  sourceIds: string[]
}

export interface SourceError {
  source: string
  message: string
}

export interface SearchResponse {
  results: NormalizedResult[]
  errors: SourceError[]
}

export interface MagnetResponse {
  available: boolean
  magnet?: string
  error?: string
}

export interface CopyResponse {
  ok: boolean
  magnet?: string
  error?: string
}

export interface PollingConfig {
  query: string
  sourceIds: string[]
  season: number | null
  episodes: number[] | null
  resolution?: string | null
  intervalMs?: number
}

export interface PollingUpdate {
  timestamp: string
  firstRun: boolean
  newResults: NormalizedResult[]
  totalMatched: number
}

/** 更新流程状态（单向：主进程 → 渲染层只读订阅） */
export type UpdateStatus =
  | 'idle'
  | 'checking'
  | 'available'
  | 'downloading'
  | 'downloaded'
  | 'manual'
  | 'up-to-date'
  | 'error'
  | 'disabled'

export interface UpdateState {
  status: UpdateStatus
  version?: string
  /** 下载进度百分比 0-100 */
  progressPercent?: number
  errorMessage?: string
}

/** update:check 的返回（渲染层据此决定 Toast：仅手动检查时提示 up-to-date / error） */
export interface UpdateCheckResult {
  status: 'available' | 'manual' | 'up-to-date' | 'error' | 'disabled'
  version?: string
  error?: string
}

/** 更新源设置的读写载荷 */
export interface UpdateSourceState {
  source: string
  customPrefix?: string
}
