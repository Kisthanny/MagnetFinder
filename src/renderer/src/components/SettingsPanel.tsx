import { type JSX, useEffect, useState } from 'react'
import { SUPPORTED_LANGUAGES, type Language } from '@shared/i18n'
import { PRESET_MIRRORS } from '@shared/update-source'
import { THEMES, type Theme } from '@shared/theme'
import { useT } from '../i18n/I18nProvider'
import { useTheme } from '../theme/ThemeProvider'

export interface SettingsPanelProps {
  open: boolean
  onClose: () => void
}

export function SettingsPanel({ open, onClose }: SettingsPanelProps): JSX.Element | null {
  const { lang, t, setLanguage } = useT()
  const { theme, setTheme } = useTheme()

  const [updateSource, setUpdateSource] = useState('github')
  const [customPrefix, setCustomPrefix] = useState('')
  const [prefixError, setPrefixError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setPrefixError(null)
    void window.api.getUpdateSource().then((state) => {
      setUpdateSource(state.source)
      setCustomPrefix(state.customPrefix ?? '')
    })
  }, [open])

  /** 保存更新源；custom 前缀非法时主进程拒绝，面板内联提示 */
  const saveUpdateSource = async (source: string, prefix: string): Promise<void> => {
    setPrefixError(null)
    const res = await window.api.setUpdateSource({
      source,
      customPrefix: source === 'custom' ? prefix : undefined
    })
    if (!res.ok) {
      setPrefixError(t('update.invalidPrefix'))
    }
  }

  if (!open) return null

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <h2>{t('settings.title')}</h2>
          <button type="button" className="modal-close" onClick={onClose} aria-label={t('settings.close')}>
            ×
          </button>
        </div>
        <div className="modal-body">
          <label className="field-label" htmlFor="language-select">
            {t('settings.languageLabel')}
          </label>
          <select
            id="language-select"
            className="select"
            value={lang}
            onChange={(e) => setLanguage(e.target.value as Language)}
          >
            {SUPPORTED_LANGUAGES.map((option) => (
              <option key={option.code} value={option.code}>
                {option.nativeName}
              </option>
            ))}
          </select>
          <label className="field-label" htmlFor="theme-select">
            {t('settings.themeLabel')}
          </label>
          <select
            id="theme-select"
            className="select"
            value={theme}
            onChange={(e) => setTheme(e.target.value as Theme)}
          >
            {THEMES.map((value) => (
              <option key={value} value={value}>
                {t(`theme.${value}`)}
              </option>
            ))}
          </select>
          <label className="field-label" htmlFor="update-source-select">
            {t('update.sourceLabel')}
          </label>
          <select
            id="update-source-select"
            className="select"
            value={updateSource}
            onChange={(e) => {
              setUpdateSource(e.target.value)
              void saveUpdateSource(e.target.value, customPrefix)
            }}
          >
            <option value="github">{t('update.sourceGithub')}</option>
            {PRESET_MIRRORS.map((mirror) => (
              <option key={mirror.id} value={`preset:${mirror.id}`}>
                {mirror.label}
              </option>
            ))}
            <option value="custom">{t('update.sourceCustom')}</option>
          </select>
          {updateSource === 'custom' && (
            <>
              <label className="field-label" htmlFor="update-custom-prefix">
                {t('update.customPrefixLabel')}
              </label>
              <input
                id="update-custom-prefix"
                className="search-input"
                type="url"
                placeholder={t('update.customPrefixPlaceholder')}
                value={customPrefix}
                onChange={(e) => setCustomPrefix(e.target.value)}
                onBlur={() => void saveUpdateSource('custom', customPrefix)}
              />
            </>
          )}
          <p className="hint">{t('update.trustNote')}</p>
          {prefixError && <p className="hint hint-error">{prefixError}</p>}
        </div>
        <div className="modal-footer">
          <button type="button" className="btn-primary" onClick={onClose}>
            {t('settings.close')}
          </button>
        </div>
      </div>
    </div>
  )
}
