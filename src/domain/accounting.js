const ACCOUNT_TYPES = new Set(['asset', 'liability', 'equity', 'income', 'expense'])

function requireIntegerCents(value, field) {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error(`${field} deve ser um inteiro não negativo em centavos`)
  }
  return value
}

export function balanceLines(lines) {
  if (!Array.isArray(lines)) {
    throw new Error('linhas deve ser uma lista')
  }

  return lines.reduce(
    (totals, line) => ({
      debitCents: totals.debitCents + requireIntegerCents(line.debitCents ?? 0, 'débito'),
      creditCents: totals.creditCents + requireIntegerCents(line.creditCents ?? 0, 'crédito'),
      differenceCents:
        totals.debitCents + requireIntegerCents(line.debitCents ?? 0, 'débito') -
        (totals.creditCents + requireIntegerCents(line.creditCents ?? 0, 'crédito')),
    }),
    { debitCents: 0, creditCents: 0, differenceCents: 0 },
  )
}

function validateLine(line, index) {
  if (!line?.accountId) {
    throw new Error(`linha ${index + 1}: conta é obrigatória`)
  }
  const debitCents = requireIntegerCents(line.debitCents ?? 0, 'débito')
  const creditCents = requireIntegerCents(line.creditCents ?? 0, 'crédito')
  if ((debitCents === 0 && creditCents === 0) || (debitCents > 0 && creditCents > 0)) {
    throw new Error('cada linha deve ter débito ou crédito, mas nunca ambos')
  }
  return { ...line, debitCents, creditCents }
}

export function createJournalEntry({ occurredOn, description, lines }) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(occurredOn ?? '')) {
    throw new Error('data do lançamento deve estar no formato AAAA-MM-DD')
  }
  if (!description?.trim()) {
    throw new Error('descrição é obrigatória')
  }
  if (!Array.isArray(lines) || lines.length < 2) {
    throw new Error('um lançamento exige pelo menos duas linhas')
  }

  const normalizedLines = lines.map(validateLine)
  const totals = balanceLines(normalizedLines)
  if (totals.differenceCents !== 0) {
    throw new Error('débitos e créditos devem ter o mesmo total')
  }

  return {
    occurredOn,
    description: description.trim(),
    status: 'posted',
    lines: normalizedLines,
    totals,
  }
}

export function signedBalance(accountType, { debitCents = 0, creditCents = 0 }) {
  if (!ACCOUNT_TYPES.has(accountType)) {
    throw new Error('tipo de conta inválido')
  }
  const debits = requireIntegerCents(debitCents, 'débito')
  const credits = requireIntegerCents(creditCents, 'crédito')
  return ['asset', 'expense'].includes(accountType) ? debits - credits : credits - debits
}

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

export function formatCents(cents) {
  if (!Number.isSafeInteger(cents)) {
    throw new Error('valor deve ser um inteiro em centavos')
  }
  return brl.format(cents / 100)
}
