# Asphalt Assistant - Paving Business Management Platform

[![Deploy to Netlify](https://www.netlify.com/img/deploy/button.svg)](https://app.netlify.com/start/deploy?repository=https://github.com/YOURUSERNAME/asphalt-assistant)

White-label, offline-first PWA for asphalt & sealcoating contractors. Built with React + Vite + Leaflet + Stripe.

## One-Click Deploy to Netlify (Fixes Build Failure)

**If you got "Could not resolve entry module index.html" before, use this repo (full source) - it WILL build.**

1. Create GitHub repo: https://github.com/new → Name `asphalt-assistant` → Public → Don't add README → Create
2. Unzip `ASPHALT-ASSISTANT-FULL-SOURCE-FIXED.zip` on your computer
3. Push to GitHub:
```bash
cd full-source-fixed
git init
git add .
git commit -m "Asphalt Assistant v2 - fixed Netlify build"
git branch -M main
git remote add origin https://github.com/YOURUSERNAME/asphalt-assistant.git
git push -u origin main
```
4. Click Deploy Button Above (replace YOURUSERNAME in URL with your actual GitHub username) OR:
   - Go to https://app.netlify.com/start → Import from Git → Pick `asphalt-assistant` repo
   - Build command: `npm run build`
   - Publish dir: `dist`
   - Functions dir: `netlify/functions`
   - Env vars: `STRIPE_SECRET_KEY=sk_test_...`, `NODE_VERSION=20`
   - Deploy → Should show 440 modules transformed ✅

## Features
- Customers, Jobs, Estimates, Invoices, Contracts, Map, Measure (satellite), AI Assistant, Users, Company Settings, Billing, Platform Owner Panel
- Satellite measurement: Google Clearest + Esri, address search 4 providers, PDF export with logo + satellite image, attach to jobs
- AI Estimator: Understands job descriptions, realistic Columbus OH pricing
- Login + Roles: admin, manager, crew, viewer, custom permissions
- White-label: Any company can sign up, upload logo, brand entire app
- Subscription: $49.99/year, 14-day trial no card, real Stripe Payment Links + Price ID checkout via Netlify Functions
- Print: Full-page with logo, not modal
- Offline PWA, installable on Android

## Stripe Real Payments Setup
1. Stripe Dashboard → Products → Add $49.99/year recurring → Create Payment Link → Copy URL
2. In app → Owner Panel (only admin / justusasphalt@gmail.com) → Paste Payment Link → Save
3. Billing → Real Stripe Checkout now charges real money

Or advanced:
- Copy Publishable Key `pk_test_...` and Price ID `price_...`
- Netlify env var `STRIPE_SECRET_KEY=sk_test_...`
- Deploy with functions → Price ID checkout auto-verifies via `verify-session` function, no manual button

## Local Dev
```bash
npm install
npm run dev
# Open http://localhost:5173
# Login admin / BlackGold123 or sign up new company
```

## Single File for Android file://
```bash
npm run build
# Output dist/index.html is 1.3MB single file, works via file://
# Open in Chrome Android → Add to Home Screen → Works offline
```

Built with Black Gold Asphalt & Sealcoating, Columbus OH
