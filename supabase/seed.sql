-- Test data for Casa Livro
-- Run with: supabase db seed

-- Create a test user (you'll need a real auth.user() ID for this to work)
-- For demo purposes, this is a template. In production, use the trigger's handle_new_user.

-- Insert a test household
insert into public.households (name, created_by)
values ('Teste Casa Livro', '00000000-0000-0000-0000-000000000000') -- replace with real user ID
on conflict do nothing;

-- Insert test accounts
insert into public.accounts (household_id, code, name, type) values
  ('00000000-0000-0000-0000-000000000000', '1', 'Ativos', 'asset'),
  ('00000000-0000-0000-0000-000000000000', '1.1', 'Conta corrente', 'asset'),
  ('00000000-0000-0000-0000-000000000000', '2', 'Passivos', 'liability'),
  ('00000000-0000-0000-0000-000000000000', '3', 'Patrimônio líquido', 'equity'),
  ('00000000-0000-0000-0000-000000000000', '4', 'Receitas', 'income'),
  ('00000000-0000-0000-0000-000000000000', '5', 'Despesas', 'expense')
on conflict (household_id, code) do nothing;