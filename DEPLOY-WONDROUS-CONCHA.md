# Deploy FIXED version to https://wondrous-concha-3a2f5c.netlify.app/

## Current Status (Before Fix)
You deployed old code with .js functions WITHOUT connectLambda.
Result:
```
MissingBlobsEnvironmentError: The environment has not been configured to use Netlify Blobs. To use it manually, supply siteID, token
    at getStore2 (/var/task/netlify/functions/users.js:352)
```
This happens because old functions used Lambda compatibility mode without connectLambda. New fixed version uses Functions v2 ESM which auto-configures blobs.

## Fixed Version Includes
- netlify/functions/*.js now v2 ESM:
  ```js
  import { getStore } from '@netlify/blobs';
  export default async (req) => {
    const store = getStore({ name: 'user-data', consistency: 'strong' });
  }
  ```
  No need for connectLambda, no MissingBlobsEnvironmentError
- public/_redirects fixed: only `/* /index.html 200`
- netlify.toml fixed: no bad /.netlify/functions redirect
- CustomersPage v3: div buttons, no white screen
- useAppData: mergeById, auto-push when cloud empty, syncNow merges
- ErrorBoundary added

## How to Deploy to wondrous-concha site

### Option A: Netlify Dashboard Drag & Drop (Quickest for you now)
1. Download `ASPHALT-ASSISTANT-WONDROUS-CONCHA-FIXED.zip` from workspace
2. Unzip locally
3. Run `npm install --legacy-peer-deps` then `NETLIFY=true npm run build` -> creates `dist`
4. Go to https://app.netlify.com/sites/wondrous-concha-3a2f5c -> Deploys -> Drag & Drop `dist` folder to deploy
   - BUT this only deploys frontend, not functions. For functions you need Git or CLI

5. **For functions + frontend full deploy via CLI:**
   ```bash
   npm install -g netlify-cli
   netlify login
   netlify link --id $(netlify sites:list | grep wondrous-concha | awk '{print $4}')  # or manually copy Site ID from Site Settings -> General -> Site details -> Site ID
   # Site ID for wondrous-concha is probably: check dashboard URL https://app.netlify.com/sites/wondrous-concha-3a2f5c/settings/general
   netlify deploy --prod --dir=dist --functions=netlify/functions
   ```

### Option B: GitHub (Recommended - auto deploys + functions)
1. Push fixed code to GitHub repo connected to wondrous-concha site:
   ```bash
   git init
   git remote add origin https://github.com/nixkjustus/asphalt-assistant.git
   # or new repo
   git add .
   git commit -m "Fix blobs v2, redirects, customers white screen, sync"
   git push -u origin main --force
   ```
2. In Netlify dashboard, Site Settings -> Build & Deploy -> Continuous Deployment -> Link to GitHub repo
3. Trigger Deploy -> Clear cache and deploy
4. Watch logs - should have NO redirect warnings, functions should bundle 5 files as ESM, no errors

### Expected New Deploy Log (Should Be)
```
vite v5.4.21 building...
✓ 443 modules transformed.
dist/index.html 1.10 kB
dist/assets/index-*.js 410 KB
...
Functions bundling
- create-checkout
- user-data
- users
- verify-session
- stripe-webhook
✓ Functions bundled
Deploy site from 'dist'
X new files
X new functions
Site is live ✨
```

No `Warning: some redirects have syntax errors` and no `MissingBlobsEnvironmentError`

### Test After Deploy
1. Open https://wondrous-concha-3a2f5c.netlify.app/.netlify/functions/users -> should return `[]` not error
2. Open .../.netlify/functions/user-data?userId=test123 -> `{"message":"No cloud data yet","data":null}` not error
3. Login as admin / BlackGold123
4. Add customer -> header should show ☁️ Synced
5. Open incognito / other phone, login same account, click 🔄 Sync Now -> customer appears

If still MissingBlobsEnvironmentError after v2 deploy, it's a Netlify site config bug (blobs not enabled). Fix:
- Netlify Dashboard -> Site -> Blobs -> Enable Blobs (or Storage)
- Or: Site Settings -> Build & Deploy -> Environment -> Set `NETLIFY_BLOBS_CONTEXT`? Actually not needed, v2 should auto enable
- Contact Netlify support: enable Blobs for site 857fc611-d23a-40e5-aec0-15f2f1a6e027

As last resort, fallback to localStorage-only mode: app already works offline even if blobs fail, just won't sync across devices. But with v2 fix, it should work.

