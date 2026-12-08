import { defineConfig, mergeConfig } from 'vite'
import appShell from './appshell.config.js'
import { appshellConfig } from './appshell/appshell-lit/vite/preset.js'

export default defineConfig(
  mergeConfig(
    appshellConfig(appShell),
    {
      base: '/fzl-fin/',
      server: { port: 5173 },
      test: {
        environment: 'happy-dom',
        include: ['tests/**/*.test.js'],
      },
    },
  ),
)
