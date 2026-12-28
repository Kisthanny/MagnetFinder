const messages = {
  app: {
    title: '磁力搜索器',
    subtitle: '多源磁力 / 种子搜索 · 清晰度 / 季 / 集筛选 · 一键复制磁力链接'
  },
  search: {
    sourceLabel: '搜索源',
    placeholder: '输入影视名称，例如：The Last of Us',
    button: '搜索',
    searching: '搜索中…',
    resolutionLabel: '清晰度',
    resolutionAll: '全部',
    seasonLabel: '季（Season）',
    seasonPlaceholder: '如 1',
    episodesLabel: '集（多集逗号分隔）',
    episodesPlaceholder: '如 1,2,3',
    episodeNeedSeason: '按集筛选前必须先指定季数（Season）'
  },
  resolution: {
    '2160p': '2160p (4K)',
    '1080p': '1080p (Full HD)',
    '720p': '720p (HD)'
  },
  poll: {
    label: '定时轮询',
    start: '开始轮询',
    stop: '停止轮询',
    intervalLabel: '间隔（秒）',
    running: '轮询中',
    lastAt: '最近 {time}'
  },
  result: {
    colName: '名称',
    colResolution: '清晰度',
    colSize: '体积',
    colSeeders: '做种',
    unknown: '未知',
    copy: '复制磁力',
    copyTooltip: '复制磁力链接',
    summary: '共 {count} 条结果（按做种数排序）'
  },
  state: {
    searching: '正在搜索…',
    noResults: '未找到相关结果',
    empty: '输入影视名称开始搜索'
  },
  toast: {
    enterKeyword: '请输入搜索关键词',
    selectSource: '请至少选择一个搜索源',
    copied: '磁力链接已复制到剪贴板',
    copyFailed: '复制失败',
    pollStopped: '已停止轮询',
    pollStarted: '已开始轮询（每 {seconds} 秒）',
    pollCantStart: '无法开始轮询',
    pollNewFound: '轮询发现 {count} 条新资源'
  },
  settings: {
    title: '设置',
    languageLabel: '语言',
    themeLabel: '主题',
    close: '关闭'
  },
  theme: {
    light: '亮色',
    dark: '暗色',
    system: '跟随系统'
  },
  menu: {
    settings: '设置…',
    checkUpdate: '检查更新…'
  },
  update: {
    available: '发现新版本 {version}',
    availableUnknown: '发现新版本',
    downloading: '正在下载更新…',
    downloaded: '{version} 已下载完成，重启后安装',
    install: '重启并安装',
    download: '下载更新',
    openPage: '前往下载页',
    close: '关闭提示',
    upToDate: '已是最新版本',
    checkFailed: '检查更新失败',
    downloadFailed: '下载失败，可重试',
    devDisabled: '开发模式下不可检查更新',
    sourceLabel: '更新源',
    sourceGithub: 'GitHub 直连（默认）',
    sourceCustom: '自定义镜像…',
    customPrefixLabel: '镜像前缀（https://…）',
    customPrefixPlaceholder: 'https://your-mirror.example.com/',
    trustNote: '镜像由第三方提供且可能变动，仅在你信任时使用；默认直连 GitHub。',
    invalidPrefix: '镜像前缀必须是合法的 http(s) 地址'
  },
  sources: {
    scrapeTimeout: '抓取页面超时，请检查网络或代理后重试',
    scrapeChallengeBanner: '正在完成站点安全验证，完成后此窗口将自动关闭'
  }
}

export default messages
