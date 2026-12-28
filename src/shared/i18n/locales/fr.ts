import type { Messages } from '../messages'

const messages: Messages = {
  app: {
    title: 'Magnet Finder',
    subtitle:
      'Recherche magnet / torrent multi-sources · filtres résolution / saison / épisode · copie en un clic'
  },
  search: {
    sourceLabel: 'Sources',
    placeholder: 'Saisissez un titre, ex. The Last of Us',
    button: 'Rechercher',
    searching: 'Recherche…',
    resolutionLabel: 'Résolution',
    resolutionAll: 'Toutes',
    seasonLabel: 'Saison',
    seasonPlaceholder: 'ex. 1',
    episodesLabel: 'Épisodes (séparés par des virgules)',
    episodesPlaceholder: 'ex. 1,2,3',
    episodeNeedSeason: 'Indiquez une saison avant de filtrer par épisode'
  },
  resolution: {
    '2160p': '2160p (4K)',
    '1080p': '1080p (Full HD)',
    '720p': '720p (HD)'
  },
  poll: {
    label: 'Sondage',
    start: 'Démarrer le sondage',
    stop: 'Arrêter le sondage',
    intervalLabel: 'Intervalle (s)',
    running: 'Sondage en cours',
    lastAt: 'dernier {time}'
  },
  result: {
    colName: 'Nom',
    colResolution: 'Résolution',
    colSize: 'Taille',
    colSeeders: 'Seeders',
    unknown: 'Inconnu',
    copy: 'Copier le magnet',
    copyTooltip: 'Copier le lien magnet',
    summary: '{count} résultats (triés par seeders)'
  },
  state: {
    searching: 'Recherche…',
    noResults: 'Aucun résultat trouvé',
    empty: 'Saisissez un titre pour lancer la recherche'
  },
  toast: {
    enterKeyword: 'Veuillez saisir un mot-clé',
    selectSource: 'Veuillez sélectionner au moins une source',
    copied: 'Lien magnet copié dans le presse-papiers',
    copyFailed: 'Échec de la copie',
    pollStopped: 'Sondage arrêté',
    pollStarted: 'Sondage démarré (toutes les {seconds}s)',
    pollCantStart: 'Impossible de démarrer le sondage',
    pollNewFound: 'Le sondage a trouvé {count} nouvel(s) élément(s)'
  },
  settings: {
    title: 'Paramètres',
    languageLabel: 'Langue',
    themeLabel: 'Thème',
    close: 'Fermer'
  },
  theme: {
    light: 'Clair',
    dark: 'Sombre',
    system: 'Suivre le système'
  },
  menu: {
    settings: 'Paramètres…',
    checkUpdate: 'Rechercher des mises à jour…'
  },
  update: {
    available: 'Nouvelle version {version} disponible',
    availableUnknown: 'Une nouvelle version est disponible',
    downloading: 'Téléchargement de la mise à jour…',
    downloaded: '{version} téléchargée — redémarrez pour installer',
    install: 'Redémarrer et installer',
    download: 'Télécharger la mise à jour',
    openPage: 'Aller à la page de téléchargement',
    close: 'Fermer',
    upToDate: 'Vous êtes à jour',
    checkFailed: 'Échec de la vérification des mises à jour',
    downloadFailed: 'Échec du téléchargement — vous pouvez réessayer',
    devDisabled: 'Mises à jour indisponibles en mode développement',
    sourceLabel: 'Source de mise à jour',
    sourceGithub: 'GitHub (direct, par défaut)',
    sourceCustom: 'Miroir personnalisé…',
    customPrefixLabel: 'Préfixe du miroir (https://…)',
    customPrefixPlaceholder: 'https://your-mirror.example.com/',
    trustNote:
      "Les miroirs sont gérés par des tiers et peuvent changer ; ne les utilisez que si vous leur faites confiance. Par défaut, connexion directe à GitHub.",
    invalidPrefix: 'Le préfixe du miroir doit être une URL http(s) valide'
  },
  sources: {
    scrapeTimeout:
      'Délai dépassé lors du chargement de la page. Vérifiez votre réseau ou votre proxy, puis réessayez',
    scrapeChallengeBanner:
      'Vérification de sécurité du site en cours. Cette fenêtre se fermera automatiquement une fois terminée.'
  }
}

export default messages
