import { defineAppShellConfig } from './appshell/appshell-lit/src/config.js'

export default defineAppShellConfig({
  title: 'Casa Livro',
  storagePrefix: 'casa-livro',
  accessibility: {
    fonts: ['atkinson', 'opendyslexic'],
    themes: ['light', 'dark', 'high-contrast-light', 'high-contrast-dark'],
    textScale: { min: 1, max: 2 },
    defaults: { font: 'system', theme: 'system', textScale: 1 },
  },
  analytics: { provider: 'none' },
  share: false,
  wakeLock: { enabled: true, defaultActive: false },
  organization: {
    enabled: true,
    name: 'Casa Livro',
    tagline: 'Finanças da sua casa, com clareza.',
    primaryColor: '#0b6e4f',
    footerText: 'Casa Livro · seus dados financeiros permanecem sob seu controle.',
    allowRuntimeEdit: false,
  },
  backends: {
    supabase: { url: '', auth: 'bearer' },
  },
  manifest: {
    name: 'Casa Livro',
    short_name: 'Casa Livro',
    description: 'Finanças pessoais e domésticas em partidas dobradas.',
    background_color: '#fffbfe',
    theme_color: '#0b6e4f',
    scope: '/fzl-fin/',
    start_url: '/fzl-fin/',
  },
})
