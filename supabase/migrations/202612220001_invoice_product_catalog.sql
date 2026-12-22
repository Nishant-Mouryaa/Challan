-- Keep invoice catalogue entries separate from existing business products.
alter table public.business_records
  drop constraint if exists business_records_kind_check;
alter table public.business_records
  add constraint business_records_kind_check
  check (kind in ('client', 'sender', 'product', 'invoice_product'));

create unique index if not exists invoice_product_barcode_workspace_idx
  on public.business_records (workspace_id, (payload->>'barcode'))
  where kind = 'invoice_product';
