import { describe, expect, it } from 'vitest'
import { balanceLines, createJournalEntry, formatCents, signedBalance } from '../src/domain/accounting.js'

describe('double-entry accounting invariants', () => {
  it('accepts a journal entry whose debit total equals its credit total', () => {
    const entry = createJournalEntry({
      occurredOn: '2026-12-07',
      description: 'Pagamento de energia',
      lines: [
        { accountId: 'expense-utilities', debitCents: 18990, creditCents: 0 },
        { accountId: 'asset-bank', debitCents: 0, creditCents: 18990 },
      ],
    })

    expect(entry.status).toBe('posted')
    expect(balanceLines(entry.lines)).toEqual({ debitCents: 18990, creditCents: 18990, differenceCents: 0 })
  })

  it('rejects a journal entry with unequal debit and credit totals', () => {
    expect(() =>
      createJournalEntry({
        occurredOn: '2026-12-07',
        description: 'Lançamento inconsistente',
        lines: [
          { accountId: 'expense-utilities', debitCents: 18990, creditCents: 0 },
          { accountId: 'asset-bank', debitCents: 0, creditCents: 18000 },
        ],
      }),
    ).toThrow('débitos e créditos devem ter o mesmo total')
  })

  it('rejects a line that has debit and credit at the same time', () => {
    expect(() =>
      createJournalEntry({
        occurredOn: '2026-12-07',
        description: 'Linha inválida',
        lines: [
          { accountId: 'asset-bank', debitCents: 100, creditCents: 100 },
          { accountId: 'equity-opening', debitCents: 0, creditCents: 0 },
        ],
      }),
    ).toThrow('cada linha deve ter débito ou crédito')
  })

  it('calculates balances according to the account normal side', () => {
    expect(signedBalance('asset', { debitCents: 10000, creditCents: 3000 })).toBe(7000)
    expect(signedBalance('expense', { debitCents: 10000, creditCents: 3000 })).toBe(7000)
    expect(signedBalance('liability', { debitCents: 10000, creditCents: 3000 })).toBe(-7000)
    expect(signedBalance('income', { debitCents: 10000, creditCents: 3000 })).toBe(-7000)
  })

  it('formats cent values as Brazilian reais', () => {
    expect(formatCents(123456)).toBe('R$ 1.234,56')
  })
})
