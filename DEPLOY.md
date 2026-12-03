# Asphalt Assistant - Netlify Deploy Guide - FIXED

## Why Netlify Build Failed Before - FIXED

**Previous issues:**
1. `vite` was in devDependencies, Netlify with NODE_ENV=production skipped it → `vite: not found`
2. No Node version specified → Netlify used old Node 16
3. Functions folder missing package.json for stripe
4. Singlefile plugin inlined huge assets, sometimes OOM on Netlify free tier

**Fixes applied:**
- Moved `vite`, `@vitejs/plugin-react`, `autoprefixer`, `postcss`, `tailwindcss` to **dependencies** (not devDependencies)
- Added `.nvmrc` with Node 20
- Added `netlify.toml` with `NODE_ENV=development` and `NODE_VERSION=20`
- Added `netlify/functions/package.json` with `stripe` dep
- Made singlefile plugin conditional: disabled on Netlify (NETLIFY=true) for reliable builds, enabled locally for offline single-file
- Added `external_node_modules = ["stripe"]` for functions bundler

## How to Deploy Now - 3 Ways (Pick One)

### Method 1: Netlify CLI (RECOMMENDED for Functions + Real Stripe)
```bash
npm install -g netlify-cli
netlify login
netlify init  # or netlify link
# Set env vars:
netlify env:set STRIPE_SECRET_KEY sk_test_...
netlify env:set STRIPE_WEBHOOK_SECRET whsec_... # optional
# Deploy:
netlify deploy --prod
# When prompted: Publish dir = dist, Functions dir = netlify/functions
```

### Method 2: GitHub → Netlify (Best for auto-deploys)
1. Push this repo to GitHub
2. Netlify Dashboard → Add new site → Import from Git → Pick repo
3. Build settings:
   - Build command: `npm run build`
   - Publish directory: `dist`
   - Functions directory: `netlify/functions`
4. Environment variables → Add:
   - `STRIPE_SECRET_KEY` = sk_test_... (or sk_live_...)
   - `STRIPE_WEBHOOK_SECRET` = whsec_... (optional)
   - `NODE_VERSION` = 20
5. Deploy

### Method 3: Drag & Drop (Simplest, but NO Functions - only Payment Link real payments work)
- Just drag `dist` folder to https://app.netlify.com/drop
- This deploys static site ONLY, functions won't work
- Real Stripe Payment Link method STILL WORKS (no backend needed)
- Price ID + create-checkout function will NOT work with this method

## For Real Stripe $49.99/year

### Quick Real (Payment Link - No Backend Needed):
1. Stripe Dashboard → Products → Create Product $49.99/year → Create Payment Link → Copy URL
2. In app → Company Settings → Stripe Setup → Paste Payment Link → Save
3. Billing → Pay button now opens REAL Stripe Checkout

### Advanced Real (Price ID + Functions - Auto-verify, no manual button):
1. Stripe Dashboard → API keys → Copy sk_test_... and pk_test_...
2. Product → Price ID copy price_...
3. Netlify env vars: STRIPE_SECRET_KEY, plus in app Company Settings paste Publishable Key + Price ID + Payment Link
4. Deploy with Method 1 or 2 (needs functions)
5. In Stripe Dashboard → Webhooks → Add endpoint: https://your-site.netlify.app/.netlify/functions/stripe-webhook → Events: checkout.session.completed, invoice.payment_succeeded, etc → Copy webhook secret → Add as STRIPE_WEBHOOK_SECRET env var
6. Now when user pays via Price ID checkout, verify-session function auto-activates subscription

## Build Logs to Check If Fails Again
Netlify Dashboard → Your Site → Deploys → Click failed deploy → Check logs for:
- `vite: not found` → Fixed by moving vite to dependencies
- `Cannot find module 'stripe'` → Fixed by netlify/functions/package.json
- `JavaScript heap out of memory` → We disabled singlefile on Netlify now, should be fine

If still fails, try Build command: `npm install --legacy-peer-deps && npm run build`

## Local Build (Single File for Android file://)
```bash
npm install
npm run build
# Output: dist/index.html is 1.3MB single file with everything inlined, works via file://
```

## Files Included
- `netlify/functions/create-checkout.js` - Creates Stripe Checkout Session
- `netlify/functions/verify-session.js` - Verifies payment and auto-activates
- `netlify/functions/stripe-webhook.js` - Handles Stripe webhooks
- `netlify/functions/package.json` - Functions deps
- `netlify.toml` - Build + functions + redirects config (FIXED)
- `.nvmrc` - Node 20
- `.env.example` - Env vars template

Your app now builds reliably on Netlify!
