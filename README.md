# Navio Hacks

Static hackathon portal for `https://hacks.naviopathways.com/`.

## Supabase setup

1. Create a Supabase project and enable Google under **Authentication > Providers**.
2. Add these redirect URLs under **Authentication > URL Configuration**:
   - `https://hacks.naviopathways.com/dashboard/`
   - `http://localhost:8080/dashboard/` for local testing
3. Replace the placeholder values in `config.js` with the project URL and public anon key.
4. Run `supabase/schema.sql` in the Supabase SQL editor to create the submissions table and row-level security policies.

The site is static, so dashboard protection is enforced in the browser after Supabase verifies a session. Do not place sensitive admin-only data in the static HTML.
