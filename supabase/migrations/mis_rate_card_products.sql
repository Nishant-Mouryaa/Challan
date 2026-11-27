begin;

/* Rate cards now hold several products (Normal documents, Express documents,
   Plus, Surface cargo, Air cargo), each with its own rate table:

   products = {
     "doc_normal":    {"slabKg": 0.5, "rates": {"local": {"first": 30, "extra": 30}, "state": {...}, "metro": {...}, "roi": {...}}},
     "cargo_surface": {"minKg": 10,   "rates": {"state": {"perKg": 50}, "metro": {"perKg": 80}, ...}}
   }

   series_products maps a consignment series letter to a product,
   e.g. {"M": "doc_normal", "D": "cargo_air"}.

   The old `rates` column is kept and still read: a card that has only
   `rates` is treated as Normal documents, so existing clients keep billing. */

alter table public.mis_client_rate_cards
  add column if not exists products jsonb not null default '{}'::jsonb,
  add column if not exists series_products jsonb not null default '{}'::jsonb;

alter table public.mis_client_rate_cards
  add constraint mis_rate_cards_products_object
    check (jsonb_typeof(products) = 'object'),
  add constraint mis_rate_cards_series_products_object
    check (jsonb_typeof(series_products) = 'object');

commit;