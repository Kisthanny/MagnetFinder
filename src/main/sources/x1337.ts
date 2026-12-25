import type { NormalizedResult } from '@shared/types'
import { detectResolution, isValidInfoHash } from '@shared/filter'
import { getCurrentMessages } from '../language'
import { loadAndExtract } from '../scraping/scrapeSession'
import { generateMagnet, TRACKERS } from './magnet'
import type { SourceAdapter } from './types'

/**
 * 1337X 适配器：无官方 API，经浏览器抓取通道解析 HTML 列表页 / 详情页。
 *
 * 搜索范围由 URL 构造结构性限定为 Movies / TV 两个分类（分类白名单），
 * XXX 等其他分类在请求层面即被排除。体积为列表页文本（如 "6.0 GB"），
 * 在主进程解析为字节数。MVP 仅抓取每个分类第 1 页（MAX_PAGES 扩展点）。
 */

const SITE = 'https://1337x.to'
/** 分类白名单：URL 构造层面结构性排除 XXX 等其他分类 */
const CATEGORIES = ['Movies', 'TV'] as const
/** MVP 仅抓取第 1 页；调大后 search 内循环自动翻页（需补"无更多结果"终止条件） */
const MAX_PAGES = 1
const PAGE_TIMEOUT_MS = 15_000
/** 一次搜索的整体预算：两个分类共享，单页取 min(15s, 剩余) */
const SEARCH_BUDGET_MS = 30_000

interface X1337Row {
  id: string
  name: string
  href: string
  seeders: number
  leechers: number
  sizeText: string
}

/** 列表页就绪：出现结果行，或页面明确提示无结果（避免空页等满超时） */
const LIST_READY_EXPRESSION =
  "!!document.querySelector('tbody tr') || (typeof document.body === 'object' && document.body !== null && document.body.textContent.includes('No results were returned'))"

const LIST_EXTRACT_SCRIPT = `(() => {
  const rows = [...document.querySelectorAll('tbody tr')]
  return rows.map((tr) => {
    const link = tr.querySelector("td.coll-1 a[href*='/torrent/']")
    if (!link) return null
    const href = link.getAttribute('href') || ''
    const id = (href.match(/\\/torrent\\/(\\d+)\\//) || [])[1] || ''
    return {
      id,
      name: link.textContent.trim(),
      href,
      seeders: Number(tr.querySelector('td.coll-2')?.textContent?.trim()) || 0,
      leechers: Number(tr.querySelector('td.coll-3')?.textContent?.trim()) || 0,
      sizeText: tr.querySelector('td.coll-4')?.childNodes?.[0]?.textContent?.trim() || ''
    }
  }).filter(Boolean)
})()`

const DETAIL_READY_EXPRESSION =
  '!!document.querySelector(\'a[href^="magnet:"]\') || /something went wrong/i.test(document.title || "")'

const DETAIL_EXTRACT_SCRIPT = `(() => ({
  magnet: document.querySelector('a[href^="magnet:"]')?.getAttribute('href') || null
}))()`

const SIZE_MULTIPLIERS: Record<string, number> = {
  KB: 1024,
  MB: 1024 ** 2,
  GB: 1024 ** 3,
  TB: 1024 ** 4
}

/** 体积文本解析为字节数（如 "6.0 GB"、"702.35 MB"）；无法解析时返回 0 */
function parseSizeToBytes(text: string): number {
  const match = text.match(/([\d.]+)\s*(KB|MB|GB|TB)/i)
  if (!match) return 0
  const value = Number(match[1])
  const multiplier = SIZE_MULTIPLIERS[match[2].toUpperCase()]
  if (!Number.isFinite(value) || !multiplier) return 0
  return Math.round(value * multiplier)
}

function normalizeRow(row: X1337Row): NormalizedResult {
  return {
    id: row.id,
    source: '1337x',
    name: row.name,
    seeders: row.seeders,
    leechers: row.leechers,
    sizeBytes: parseSizeToBytes(row.sizeText),
    resolution: detectResolution(row.name),
    raw: { href: row.href }
  }
}

/** 从站点 magnet 链接提取 infoHash（40 位 hex 或 32 位 base32） */
function extractInfoHash(magnet: string | null | undefined): string | undefined {
  if (!magnet) return undefined
  return magnet.match(/urn:btih:([A-Fa-f0-9]{40}|[A-Za-z2-7]{32})/)?.[1]
}

export const x1337Adapter: SourceAdapter = {
  id: '1337x',
  displayName: '1337X',
  capabilities: { resolution: true, season: true, episode: true },

  async search(query) {
    const startedAt = Date.now()
    const collected = new Map<string, NormalizedResult>()
    const failures: unknown[] = []

    for (const category of CATEGORIES) {
      for (let page = 1; page <= MAX_PAGES; page++) {
        const remaining = SEARCH_BUDGET_MS - (Date.now() - startedAt)
        if (remaining <= 0) {
          failures.push(new Error(getCurrentMessages().sources.scrapeTimeout))
          break
        }
        const url = `${SITE}/category-search/${encodeURIComponent(query)}/${category}/${page}/`
        try {
          const rows = await loadAndExtract<X1337Row[]>(url, LIST_EXTRACT_SCRIPT, {
            readyExpression: LIST_READY_EXPRESSION,
            timeoutMs: Math.min(PAGE_TIMEOUT_MS, remaining)
          })
          for (const row of rows ?? []) {
            if (row.id && !collected.has(row.id)) collected.set(row.id, normalizeRow(row))
          }
        } catch (error) {
          failures.push(error)
        }
      }
    }

    // 任一分类成功即返回结果（整体超时/失败保留已完成部分）；
    // 全部失败时按源级错误抛出，由聚合搜索按源隔离呈现
    if (collected.size > 0) return [...collected.values()]
    if (failures.length > 0) throw failures[0]
    return []
  },

  async buildMagnet(result) {
    const href = (result.raw as { href?: string } | undefined)?.href
    if (!href) return null
    const url = href.startsWith('http') ? href : `${SITE}${href}`
    try {
      const data = await loadAndExtract<{ magnet: string | null }>(url, DETAIL_EXTRACT_SCRIPT, {
        readyExpression: DETAIL_READY_EXPRESSION,
        timeoutMs: PAGE_TIMEOUT_MS
      })
      const infoHash = extractInfoHash(data?.magnet)
      if (!isValidInfoHash(infoHash)) return null
      return generateMagnet(infoHash, result.name, TRACKERS)
    } catch {
      return null
    }
  }
}
