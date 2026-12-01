alter table public.payments
  drop constraint if exists payments_payment_mode_check;

alter table public.payments
  add constraint payments_payment_mode_check
  check (payment_mode in ('DEMO', 'LIVE', 'COD'));
