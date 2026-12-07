import './styles/app.css'
import { html } from 'lit'
import { createAppShell } from '../appshell/appshell-lit/src/index.js'
import './views/finance-app.js'

createAppShell({
  mount: '#app',
  home: () => html`<finance-app></finance-app>`,
  drawer: { sections: [], shellSections: { conta: false, config: true, compartilhar: false } },
  routes: [],
})
