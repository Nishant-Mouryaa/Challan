# Accounts app (phase 1: customer ledgers)
1. Run ../supabase/migrations/202612290001_accounts_tds_opening.sql in Supabase.
2. Copy .env.example to .env.local, using the same values as the main app.
3. npm install && npm run dev  (http://localhost:3001)
Deploy on Vercel as a second project with Root Directory = accounts-app.

## Phase 2
Also run ../supabase/migrations/202612290002_gst_notes.sql. Then open /register for the monthly sales register.
