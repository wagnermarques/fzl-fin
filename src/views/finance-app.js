import { LitElement, css, html, nothing } from 'lit'
import { createJournalEntry, formatCents, signedBalance } from '../domain/accounting.js'
import { isSupabaseConfigured, loadFinanceData, postJournalEntry, supabase } from '../services/supabase.js'

const TYPE_LABELS = {
  asset: 'Ativo',
  liability: 'Passivo',
  equity: 'Patrimônio líquido',
  income: 'Receita',
  expense: 'Despesa',
}

const today = () => new Date().toISOString().slice(0, 10)

export class FinanceApp extends LitElement {
  static properties = {
    page: { state: true },
    state: { state: true },
    error: { state: true },
    busy: { state: true },
    draft: { state: true },
    session: { state: true },
  }

  static styles = css`
    :host { display: block; max-width: 1120px; margin: 0 auto; padding: 24px; color: var(--md-sys-color-on-surface); }
    h1 { margin: 0; font-size: clamp(1.8rem, 4vw, 2.5rem); } h2 { margin: 0 0 12px; font-size: 1.25rem; }
    .lead { color: var(--md-sys-color-on-surface-variant); margin: 6px 0 24px; }
    .nav { display: flex; flex-wrap: wrap; gap: 8px; margin: 20px 0; }
    button { font: inherit; cursor: pointer; border: 1px solid var(--md-sys-color-outline); color: inherit; background: var(--md-sys-color-surface); border-radius: 999px; padding: 9px 14px; }
    button.primary { border-color: var(--md-sys-color-primary); background: var(--md-sys-color-primary); color: var(--md-sys-color-on-primary); }
    button:disabled { opacity: .55; cursor: not-allowed; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(205px, 1fr)); gap: 14px; }
    .card, .notice, form { border: 1px solid var(--md-sys-color-outline-variant); border-radius: 16px; padding: 18px; background: var(--md-sys-color-surface-container-low, var(--md-sys-color-surface)); }
    .metric { font-size: 1.45rem; font-weight: 700; margin-top: 7px; } .label { color: var(--md-sys-color-on-surface-variant); font-size: .9rem; }
    .notice { margin: 18px 0; line-height: 1.5; } .error { border-color: var(--md-sys-color-error); color: var(--md-sys-color-error); }
    table { width: 100%; border-collapse: collapse; } th, td { padding: 11px 8px; text-align: left; border-bottom: 1px solid var(--md-sys-color-outline-variant); } th { color: var(--md-sys-color-on-surface-variant); font-size: .82rem; }
    .money { text-align: right; font-variant-numeric: tabular-nums; } .scroll { overflow-x: auto; }
    form { display: grid; gap: 14px; } label { display: grid; gap: 6px; font-weight: 600; } input, select { padding: 10px; border-radius: 8px; border: 1px solid var(--md-sys-color-outline); background: var(--md-sys-color-surface); color: inherit; font: inherit; }
    .lines { display: grid; gap: 10px; } .line { display: grid; grid-template-columns: minmax(130px, 2fr) 1fr 1fr auto; gap: 8px; align-items: end; }
    .line label { font-size: .82rem; } .total { display: flex; justify-content: space-between; gap: 12px; flex-wrap: wrap; font-weight: 700; padding-top: 8px; }
    .balanced { color: #0b6e4f; } .unbalanced { color: var(--md-sys-color-error); } .actions { display: flex; gap: 8px; flex-wrap: wrap; }
    @media (max-width: 640px) { :host { padding: 16px; } .line { grid-template-columns: 1fr 1fr; } .line > :first-child { grid-column: span 2; } }
  `

  constructor() {
    super()
    this.page = 'dashboard'
    this.state = { household: null, accounts: [], entries: [] }
    this.error = ''
    this.busy = false
    this.session = null
    this.draft = { occurredOn: today(), description: '', lines: [this.blankLine(), this.blankLine()] }
  }

  connectedCallback() {
    super.connectedCallback()
    if (supabase) supabase.auth.getSession().then(({ data }) => { this.session = data.session; if (data.session) this.refresh() })
  }

  blankLine() { return { accountId: '', debitCents: '', creditCents: '' } }
  cents(value) { const normalized = String(value).trim().replace('.', '').replace(',', '.'); return normalized ? Math.round(Number(normalized) * 100) : 0 }

  async refresh() {
    this.busy = true; this.error = ''
    try { this.state = await loadFinanceData() } catch (error) { this.error = error.message }
    finally { this.busy = false }
  }

  totals() {
    return this.draft.lines.reduce((total, line) => ({ debit: total.debit + this.cents(line.debitCents), credit: total.credit + this.cents(line.creditCents) }), { debit: 0, credit: 0 })
  }

  accountTotals() {
    const totals = new Map(this.state.accounts.map((account) => [account.id, { debitCents: 0, creditCents: 0 }]))
    for (const entry of this.state.entries) for (const line of entry.journal_lines ?? []) {
      const total = totals.get(line.account_id); if (total) { total.debitCents += line.debit_cents; total.creditCents += line.credit_cents }
    }
    return totals
  }

  async signIn(event) {
    event.preventDefault(); const form = new FormData(event.currentTarget); this.busy = true; this.error = ''
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: form.get('email'), password: form.get('password') })
      if (error) throw error
      const { data } = await supabase.auth.getSession(); this.session = data.session; await this.refresh()
    } catch (error) { this.error = error.message } finally { this.busy = false }
  }

  async submitEntry(event) {
    event.preventDefault(); this.error = ''
    try {
      const entry = createJournalEntry({ occurredOn: this.draft.occurredOn, description: this.draft.description, lines: this.draft.lines.map((line) => ({ accountId: line.accountId, debitCents: this.cents(line.debitCents), creditCents: this.cents(line.creditCents) })) })
      this.busy = true
      await postJournalEntry({ householdId: this.state.household.id, occurredOn: entry.occurredOn, description: entry.description, lines: entry.lines })
      this.draft = { occurredOn: today(), description: '', lines: [this.blankLine(), this.blankLine()] }; await this.refresh(); this.page = 'journal'
    } catch (error) { this.error = error.message } finally { this.busy = false }
  }

  renderLogin() {
    return html`<section class="card"><h2>Conecte sua casa</h2><p>Entre com a conta criada no Supabase. Ao criar o primeiro usuário, a migração prepara uma casa e um plano de contas inicial.</p><form @submit=${this.signIn}><label>E-mail<input name="email" type="email" required autocomplete="email" /></label><label>Senha<input name="password" type="password" required autocomplete="current-password" /></label><div class="actions"><button class="primary" ?disabled=${this.busy}>Entrar</button></div></form></section>`
  }

  renderDashboard() {
    const totals = this.accountTotals(); const assets = this.state.accounts.filter((a) => a.type === 'asset').reduce((sum, a) => sum + signedBalance(a.type, totals.get(a.id)), 0); const liabilities = this.state.accounts.filter((a) => a.type === 'liability').reduce((sum, a) => sum + signedBalance(a.type, totals.get(a.id)), 0)
    return html`<section><h2>Visão geral</h2><div class="grid"><div class="card"><div class="label">Ativos</div><div class="metric">${formatCents(assets)}</div></div><div class="card"><div class="label">Passivos</div><div class="metric">${formatCents(liabilities)}</div></div><div class="card"><div class="label">Patrimônio líquido</div><div class="metric">${formatCents(assets - liabilities)}</div></div><div class="card"><div class="label">Lançamentos registrados</div><div class="metric">${this.state.entries.length}</div></div></div><h2 style="margin-top: 28px">Últimos lançamentos</h2>${this.renderEntryTable(this.state.entries.slice(0, 5))}</section>`
  }

  renderEntryTable(entries) { return html`<div class="scroll"><table><thead><tr><th>Data</th><th>Descrição</th><th>Linhas</th></tr></thead><tbody>${entries.length ? entries.map((entry) => html`<tr><td>${entry.occurred_on.split('-').reverse().join('/')}</td><td>${entry.description}</td><td>${(entry.journal_lines ?? []).map((line) => `${line.accounts?.code} ${line.accounts?.name}: ${line.debit_cents ? 'D ' + formatCents(line.debit_cents) : 'C ' + formatCents(line.credit_cents)}`).join(' · ')}</td></tr>`) : html`<tr><td colspan="3">Ainda não há lançamentos.</td></tr>`}</tbody></table></div>` }

  renderAccounts() { const totals = this.accountTotals(); return html`<section><h2>Plano de contas</h2><p class="lead">Saldos seguem a natureza de cada conta: ativo e despesa têm saldo devedor; passivo, patrimônio e receita, credor.</p><div class="scroll"><table><thead><tr><th>Código</th><th>Conta</th><th>Tipo</th><th class="money">Saldo</th></tr></thead><tbody>${this.state.accounts.map((account) => html`<tr><td>${account.code}</td><td>${account.name}</td><td>${TYPE_LABELS[account.type]}</td><td class="money">${formatCents(signedBalance(account.type, totals.get(account.id)))}</td></tr>`)}</tbody></table></div></section>` }

  updateLine(index, field, value) { this.draft = { ...this.draft, lines: this.draft.lines.map((line, lineIndex) => lineIndex === index ? { ...line, [field]: value } : line) } }
  renderEntryForm() {
    const totals = this.totals()
    const balanced = totals.debit > 0 && totals.debit === totals.credit
    return html`
      <section>
        <h2>Novo lançamento</h2>
        <p class="lead">Todo movimento deve ter pelo menos dois lados e a soma dos débitos deve ser igual à dos créditos.</p>
        <form @submit=${this.submitEntry}>
          <div class="grid">
            <label>Data<input type="date" .value=${this.draft.occurredOn} @input=${(event) => (this.draft = { ...this.draft, occurredOn: event.target.value })} required /></label>
            <label>Descrição<input .value=${this.draft.description} @input=${(event) => (this.draft = { ...this.draft, description: event.target.value })} placeholder="Ex.: Pagamento de energia" required /></label>
          </div>
          <div class="lines">
            ${this.draft.lines.map(
              (line, index) => html`
                <div class="line">
                  <label>Conta
                    <select .value=${line.accountId} @change=${(event) => this.updateLine(index, 'accountId', event.target.value)} required>
                      <option value="">Selecione</option>
                      ${this.state.accounts.map((account) => html`<option value=${account.id}>${account.code} · ${account.name}</option>`)}
                    </select>
                  </label>
                  <label>Débito (R$)<input inputmode="decimal" .value=${line.debitCents} @input=${(event) => this.updateLine(index, 'debitCents', event.target.value)} /></label>
                  <label>Crédito (R$)<input inputmode="decimal" .value=${line.creditCents} @input=${(event) => this.updateLine(index, 'creditCents', event.target.value)} /></label>
                  <button type="button" @click=${() => (this.draft = { ...this.draft, lines: this.draft.lines.filter((_, lineIndex) => lineIndex !== index) })} ?disabled=${this.draft.lines.length <= 2}>Remover</button>
                </div>
              `,
            )}
          </div>
          <div class="actions"><button type="button" @click=${() => (this.draft = { ...this.draft, lines: [...this.draft.lines, this.blankLine()] })}>Adicionar linha</button></div>
          <div class="total">
            <span>Débitos: ${formatCents(totals.debit)}</span>
            <span>Créditos: ${formatCents(totals.credit)}</span>
            <span class=${balanced ? 'balanced' : 'unbalanced'}>${balanced ? 'Lançamento equilibrado' : `Diferença: ${formatCents(Math.abs(totals.debit - totals.credit))}`}</span>
          </div>
          <div class="actions"><button class="primary" ?disabled=${this.busy || !balanced}>Registrar lançamento</button></div>
        </form>
      </section>
    `
  }

  render() {
    if (!isSupabaseConfigured) return html`<h1>Casa Livro</h1><p class="lead">Finanças pessoais e domésticas em partidas dobradas.</p><div class="notice">Configure <code>VITE_SUPABASE_URL</code> e <code>VITE_SUPABASE_PUBLISHABLE_KEY</code> em um arquivo <code>.env</code>, aplique a migração em <code>supabase/migrations/</code> e reinicie o servidor.</div>`
    if (!this.session) return html`<h1>Casa Livro</h1><p class="lead">Finanças pessoais e domésticas em partidas dobradas.</p>${this.error ? html`<div class="notice error">${this.error}</div>` : nothing}${this.renderLogin()}`
    return html`<header><h1>${this.state.household?.name ?? 'Casa Livro'}</h1><p class="lead">Livro-caixa doméstico em partidas dobradas.</p></header><nav class="nav">${[['dashboard', 'Visão geral'], ['accounts', 'Plano de contas'], ['journal', 'Diário'], ['entry', 'Novo lançamento']].map(([page, label]) => html`<button class=${this.page === page ? 'primary' : ''} @click=${() => this.page = page}>${label}</button>`)}<button @click=${async () => { await supabase.auth.signOut(); this.session = null }}>Sair</button></nav>${this.error ? html`<div class="notice error">${this.error}</div>` : nothing}${this.busy ? html`<div class="notice">Carregando…</div>` : nothing}${this.page === 'dashboard' ? this.renderDashboard() : this.page === 'accounts' ? this.renderAccounts() : this.page === 'journal' ? html`<section><h2>Diário</h2>${this.renderEntryTable(this.state.entries)}</section>` : this.renderEntryForm()}`
  }
}

customElements.define('finance-app', FinanceApp)
