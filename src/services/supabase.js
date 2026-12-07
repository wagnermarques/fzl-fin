import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

export const isSupabaseConfigured = Boolean(url && key && !url.includes('your-project-ref'))
export const supabase = isSupabaseConfigured ? createClient(url, key) : null

export async function loadFinanceData() {
  if (!supabase) return { household: null, accounts: [], entries: [] }

  const { data: memberships, error: membershipError } = await supabase
    .from('household_members')
    .select('household_id, households(id, name)')
    .limit(1)
    .maybeSingle()
  if (membershipError) throw membershipError
  if (!memberships) return { household: null, accounts: [], entries: [] }

  const household = memberships.households
  const [{ data: accounts, error: accountsError }, { data: entries, error: entriesError }] = await Promise.all([
    supabase.from('accounts').select('*').eq('household_id', household.id).eq('is_archived', false).order('code'),
    supabase
      .from('journal_entries')
      .select('id, occurred_on, description, status, journal_lines(account_id, debit_cents, credit_cents, accounts(code, name, type))')
      .eq('household_id', household.id)
      .eq('status', 'posted')
      .order('occurred_on', { ascending: false })
      .limit(50),
  ])
  if (accountsError) throw accountsError
  if (entriesError) throw entriesError
  return { household, accounts: accounts ?? [], entries: entries ?? [] }
}

export async function postJournalEntry({ householdId, occurredOn, description, lines }) {
  if (!supabase) throw new Error('Supabase ainda não foi configurado')
  const { data, error } = await supabase.rpc('post_journal_entry', {
    p_household_id: householdId,
    p_occurred_on: occurredOn,
    p_description: description,
    p_lines: lines,
  })
  if (error) throw error
  return data
}
