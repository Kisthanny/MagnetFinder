import { type JSX, useCallback, useEffect, useMemo, useState } from 'react'
import type { NormalizedResult, PollingUpdate, SourceInfo, UpdateState } from '@shared/types'
import {
  filterByEpisodes,
  filterByResolution,
  filterBySeason,
  resultKey,
  sortBySeeders
} from '@shared/filter'
import { SearchControls } from './components/SearchControls'
import { ResultList } from './components/ResultList'
import { SettingsPanel } from './components/SettingsPanel'
import { useT } from './i18n/I18nProvider'
import { formatTime } from './format'

type Toast = { kind: 'success' | 'error' | 'info'; text: string } | null

function parseEpisodes(value: string): number[] {
  return value
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => Number(s))
    .filter((n) => Number.isInteger(n) && n > 0)
}

export default function App(): JSX.Element {
  const { t } = useT()
  const [sources, setSources] = useState<SourceInfo[]>([])
  const [selectedSourceIds, setSelectedSourceIds] = useState<string[]>([])
  const [query, setQuery] = useState('')
  const [resolution, setResolution] = useState('')
  const [season, setSeason] = useState('')
  const [episodes, setEpisodes] = useState('')

  const [rawResults, setRawResults] = useState<NormalizedResult[]>([])
  const [loading, setLoading] = useState(false)
  const [searched, setSearched] = useState(false)
  const [errorText, setErrorText] = useState<string | null>(null)
  const [toast, setToast] = useState<Toast>(null)
  const [copyingId, setCopyingId] = useState<string | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)

  const [polling, setPolling] = useState(false)
  const [intervalSec, setIntervalSec] = useState('60')
  const [newKeys, setNewKeys] = useState<Set<string>>(new Set())
  const [lastPollAt, setLastPollAt] = useState<string | null>(null)

  const [updateState, setUpdateState] = useState<UpdateState | null>(null)
  const [updateDismissed, setUpdateDismissed] = useState(false)

  useEffect(() => {
    void window.api.getSources().then((list) => {
      setSources(list)
      const defaults = list.filter((s) => s.id === 'piratebay').map((s) => s.id)
      setSelectedSourceIds(defaults.length ? defaults : list.slice(0, 1).map((s) => s.id))
    })
  }, [])

  useEffect(() => {
    return window.api.onOpenSettings(() => setSettingsOpen(true))
  }, [])

  // 更新状态：挂载时取当前值，之后订阅主进程广播
  useEffect(() => {
    void window.api.getUpdateState().then(setUpdateState)
    return window.api.onUpdateState((state) => {
      setUpdateState(state)
      if (state.status === 'available' || state.status === 'manual') {
        setUpdateDismissed(false)
      }
    })
  }, [])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 3000)
    return () => clearTimeout(t)
  }, [toast])

  const selectedSources = useMemo(
    () => sources.filter((s) => selectedSourceIds.includes(s.id)),
    [sources, selectedSourceIds]
  )

  const caps = useMemo(() => {
    if (selectedSources.length === 0) {
      return { resolution: false, season: false, episode: false }
    }
    return {
      resolution: selectedSources.some((s) => s.capabilities.resolution),
      season: selectedSources.some((s) => s.capabilities.season),
      episode: selectedSources.some((s) => s.capabilities.episode)
    }
  }, [selectedSources])

  const seasonNum = season.trim() ? Number(season) : null
  const episodeList = parseEpisodes(episodes)
  const episodeHint =
    episodeList.length > 0 && seasonNum == null ? t('search.episodeNeedSeason') : null

  const filteredResults = useMemo(() => {
    let list = rawResults
    list = filterBySeason(list, seasonNum)
    if (seasonNum != null) {
      list = filterByEpisodes(list, episodeList)
    }
    list = filterByResolution(list, resolution || null)
    return sortBySeeders(list)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rawResults, seasonNum, episodes, resolution])

  const toggleSource = useCallback((id: string) => {
    setSelectedSourceIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    )
  }, [])

  const doSearch = useCallback(async () => {
    if (!query.trim()) {
      setToast({ kind: 'error', text: t('toast.enterKeyword') })
      return
    }
    if (selectedSourceIds.length === 0) {
      setToast({ kind: 'error', text: t('toast.selectSource') })
      return
    }
    setLoading(true)
    setErrorText(null)
    setNewKeys(new Set())
    try {
      const res = await window.api.search({ query: query.trim(), sourceIds: selectedSourceIds })
      setRawResults(res.results)
      setSearched(true)
      if (res.errors.length > 0) {
        setErrorText(res.errors.map((e) => `[${e.source}] ${e.message}`).join('；'))
      }
    } catch (e) {
      setErrorText(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }, [query, selectedSourceIds, t])

  const doCopy = useCallback(
    async (result: NormalizedResult) => {
      setCopyingId(result.id)
      try {
        const res = await window.api.copyMagnet(result)
        if (res.ok) {
          setToast({ kind: 'success', text: t('toast.copied') })
        } else {
          setToast({ kind: 'error', text: res.error ?? t('toast.copyFailed') })
        }
      } catch (e) {
        setToast({ kind: 'error', text: e instanceof Error ? e.message : String(e) })
      } finally {
        setCopyingId(null)
      }
    },
    [t]
  )

  const togglePolling = useCallback(async () => {
    if (polling) {
      await window.api.stopPolling()
      setPolling(false)
      setToast({ kind: 'info', text: t('toast.pollStopped') })
      return
    }
    if (!query.trim()) {
      setToast({ kind: 'error', text: t('toast.enterKeyword') })
      return
    }
    const intervalMs = Math.max(5, Number(intervalSec) || 60) * 1000
    const res = await window.api.startPolling({
      query: query.trim(),
      sourceIds: selectedSourceIds,
      season: seasonNum,
      episodes: episodeList,
      resolution: resolution || null,
      intervalMs
    })
    if (res.ok) {
      setPolling(true)
      setToast({ kind: 'info', text: t('toast.pollStarted', { seconds: intervalMs / 1000 }) })
    } else {
      setToast({ kind: 'error', text: res.error ?? t('toast.pollCantStart') })
    }
  }, [polling, intervalSec, query, selectedSourceIds, seasonNum, episodeList, resolution, t])

  /** 菜单「检查更新」：手动来源，up-to-date / error 才 Toast（spec「手动检查失败报错」） */
  const handleManualCheck = useCallback(async () => {
    const res = await window.api.checkForUpdates()
    setUpdateDismissed(false)
    if (res.status === 'up-to-date') {
      setToast({ kind: 'info', text: t('update.upToDate') })
    } else if (res.status === 'error') {
      setToast({ kind: 'error', text: t('update.checkFailed') })
    } else if (res.status === 'disabled') {
      setToast({ kind: 'info', text: t('update.devDisabled') })
    }
  }, [t])

  const handleDownloadUpdate = useCallback(async () => {
    const res = await window.api.downloadUpdate()
    if (!res.ok) {
      setToast({ kind: 'error', text: t('update.downloadFailed') })
    }
  }, [t])

  const handleInstallUpdate = useCallback(async () => {
    await window.api.installUpdate()
  }, [])

  const handleOpenReleasePage = useCallback(async () => {
    await window.api.openReleasePage()
  }, [])

  // 菜单触发手动检查（主进程菜单事件转发到渲染层，Toast 归属渲染层）
  useEffect(() => {
    return window.api.onMenuCheckUpdate(() => void handleManualCheck())
  }, [handleManualCheck])

  useEffect(() => {
    const unsubscribe = window.api.onPollingUpdate((update: PollingUpdate) => {
      setLastPollAt(update.timestamp)
      if (update.firstRun) {
        return
      }
      if (update.newResults.length > 0) {
        setRawResults((prev) => {
          const existing = new Set(prev.map((r) => resultKey(r)))
          const additions = update.newResults.filter((r) => !existing.has(resultKey(r)))
          return [...additions, ...prev]
        })
        setNewKeys((prev) => {
          const next = new Set(prev)
          update.newResults.forEach((r) => next.add(resultKey(r)))
          return next
        })
        setToast({
          kind: 'success',
          text: t('toast.pollNewFound', { count: update.newResults.length })
        })
      }
    })
    return unsubscribe
  }, [t])

  const bannerVisible =
    updateState != null &&
    !updateDismissed &&
    ['available', 'downloading', 'downloaded', 'manual'].includes(updateState.status)

  const bannerText = (state: UpdateState): string => {
    switch (state.status) {
      case 'available':
      case 'manual':
        return state.version
          ? t('update.available', { version: state.version })
          : t('update.availableUnknown')
      case 'downloading':
        return t('update.downloading')
      case 'downloaded':
        return t('update.downloaded', { version: state.version ?? '' })
      default:
        return ''
    }
  }

  return (
    <div className="app">
      {bannerVisible && updateState && (
        <div className="update-banner" role="status">
          <span className="update-banner-text">{bannerText(updateState)}</span>
          {updateState.status === 'downloading' && (
            <span className="update-banner-progress">
              <span
                className="update-banner-progress-fill"
                style={{ width: `${updateState.progressPercent ?? 0}%` }}
              />
              <span className="update-banner-progress-label">
                {updateState.progressPercent ?? 0}%
              </span>
            </span>
          )}
          <span className="update-banner-actions">
            {updateState.status === 'available' && (
              <button type="button" className="btn-primary" onClick={() => void handleDownloadUpdate()}>
                {t('update.download')}
              </button>
            )}
            {updateState.status === 'downloaded' && (
              <button type="button" className="btn-primary" onClick={() => void handleInstallUpdate()}>
                {t('update.install')}
              </button>
            )}
            {(updateState.status === 'manual' || updateState.status === 'available') && (
              <button
                type="button"
                className="btn-ghost"
                onClick={() => void handleOpenReleasePage()}
              >
                {t('update.openPage')}
              </button>
            )}
          </span>
          <button
            type="button"
            className="update-banner-close"
            onClick={() => setUpdateDismissed(true)}
            aria-label={t('update.close')}
          >
            ×
          </button>
        </div>
      )}

      <header className="app-header">
        <h1>{t('app.title')}</h1>
        <p className="subtitle">{t('app.subtitle')}</p>
      </header>

      <SearchControls
        sources={sources}
        selectedSourceIds={selectedSourceIds}
        onToggleSource={toggleSource}
        query={query}
        onQueryChange={setQuery}
        resolution={resolution}
        onResolutionChange={setResolution}
        season={season}
        onSeasonChange={setSeason}
        episodes={episodes}
        onEpisodesChange={setEpisodes}
        loading={loading}
        onSearch={doSearch}
        supportsResolution={caps.resolution}
        supportsSeason={caps.season}
        supportsEpisode={caps.episode}
        episodeHint={episodeHint}
      />

      <section className="polling-bar">
        <label className="poll-toggle">
          <span>{t('poll.label')}</span>
          <button
            type="button"
            className={`btn-poll ${polling ? 'btn-poll-on' : ''}`}
            onClick={togglePolling}
          >
            {polling ? t('poll.stop') : t('poll.start')}
          </button>
        </label>
        <label className="poll-interval">
          {t('poll.intervalLabel')}
          <input
            type="number"
            min={5}
            value={intervalSec}
            onChange={(e) => setIntervalSec(e.target.value)}
            disabled={polling}
          />
        </label>
        {polling && (
          <span className="poll-status">
            <span className="dot-live" /> {t('poll.running')}
            {lastPollAt ? ` · ${t('poll.lastAt', { time: formatTime(lastPollAt) })}` : ''}
          </span>
        )}
      </section>

      <section className="results">
        {errorText && <p className="hint hint-error">{errorText}</p>}

        {loading && <div className="state-msg">{t('state.searching')}</div>}

        {!loading && searched && filteredResults.length === 0 && (
          <div className="state-msg">{t('state.noResults')}</div>
        )}

        {!loading && !searched && (
          <div className="state-msg state-empty">{t('state.empty')}</div>
        )}

        {filteredResults.length > 0 && (
          <>
            <div className="result-summary">
              {t('result.summary', { count: filteredResults.length })}
            </div>
            <ResultList
              results={filteredResults}
              newKeys={newKeys}
              copyingId={copyingId}
              onCopy={doCopy}
              keyOf={resultKey}
            />
          </>
        )}
      </section>

      {toast && <div className={`toast toast-${toast.kind}`}>{toast.text}</div>}

      <SettingsPanel open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>
  )
}
