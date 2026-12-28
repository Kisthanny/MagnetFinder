import { describe, expect, it } from 'vitest'
import {
  PRESET_MIRRORS,
  buildGenericFeedUrl,
  normalizeCustomPrefix,
  parseUpdateSourceSelection
} from './update-source'

describe('normalizeCustomPrefix', () => {
  it('接受合法 https 前缀并去掉末尾斜杠', () => {
    expect(normalizeCustomPrefix('https://mirror.example.com/')).toBe('https://mirror.example.com')
    expect(normalizeCustomPrefix('https://mirror.example.com///')).toBe(
      'https://mirror.example.com'
    )
    expect(normalizeCustomPrefix('  http://127.0.0.1:8000  ')).toBe('http://127.0.0.1:8000')
  })

  it('拒绝缺协议、非 http(s) 与空输入', () => {
    expect(normalizeCustomPrefix('mirror.example.com')).toBeNull()
    expect(normalizeCustomPrefix('ftp://mirror.example.com')).toBeNull()
    expect(normalizeCustomPrefix('')).toBeNull()
    expect(normalizeCustomPrefix('   ')).toBeNull()
  })
})

describe('parseUpdateSourceSelection', () => {
  it('缺省字段（旧设置文件）回退 GitHub 直连', () => {
    expect(parseUpdateSourceSelection(undefined, undefined)).toEqual({ kind: 'github' })
  })

  it('解析预设镜像', () => {
    const first = PRESET_MIRRORS[0]
    expect(parseUpdateSourceSelection(`preset:${first.id}`)).toEqual({
      kind: 'preset',
      preset: first
    })
  })

  it('未知预设 id 回退 GitHub 直连', () => {
    expect(parseUpdateSourceSelection('preset:nonexistent')).toEqual({ kind: 'github' })
  })

  it('custom 使用归一化后的前缀；前缀非法则回退 GitHub 直连', () => {
    expect(parseUpdateSourceSelection('custom', 'https://mirror.example.com/')).toEqual({
      kind: 'custom',
      prefix: 'https://mirror.example.com'
    })
    expect(parseUpdateSourceSelection('custom', 'mirror.example.com')).toEqual({ kind: 'github' })
    expect(parseUpdateSourceSelection('custom', undefined)).toEqual({ kind: 'github' })
  })
})

describe('buildGenericFeedUrl', () => {
  it('拼接免 tag 下载路径且不涉及 api.github.com', () => {
    const url = buildGenericFeedUrl('https://gh-proxy.com/')
    expect(url).toBe(
      'https://gh-proxy.com/https://github.com/Kisthanny/MagnetFinder/releases/latest/download'
    )
    expect(url).not.toContain('api.github.com')
  })

  it('非法前缀抛错', () => {
    expect(() => buildGenericFeedUrl('not-a-url')).toThrow()
  })
})
