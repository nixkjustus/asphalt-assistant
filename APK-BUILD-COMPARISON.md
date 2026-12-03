# APK Build Options - Capacitor vs PWABuilder

Your new live link: **https://wondrous-concha-3a2f5c.netlify.app/**

## Option 1: Capacitor (Native WebView) - Full Native APK

**Pros:**
- True native container, works fully offline (all assets bundled)
- Can add native plugins later: camera, GPS, file system, push notifications, biometrics
- You control signing, package name `com.asphaltassistant.app`
- Can publish to Google Play Store

**Cons:**
- Needs Android Studio + 4GB+ RAM to build (fails in 1.9GB sandbox with Gradle daemon OOM)
- Requires JDK 21 + Android SDK
- Build takes ~2-3 minutes + downloads ~1GB SDK

**How to build (3 methods):**

### Method 1A: Android Studio (Your PC, easiest)
1. Download `ASPHALT-ASSISTANT-ANDROID-STUDIO-PROJECT.zip` (6.8MB) from workspace OR clone GitHub repo `nixkjustus/asphalt-assistant`
2. Install Android Studio: https://developer.android.com/studio
3. Install Android SDK 33 + Build Tools 33.0.2 via SDK Manager
4. Open project: File → Open → select `android` folder inside `asphalt-apk`
5. Build → Build APK → Debug APK (or Generate Signed Bundle/APK for Play Store)
6. APK location: `android/app/build/outputs/apk/debug/app-debug.apk`
7. Install on phone: copy APK to phone, enable "Install unknown apps", tap to install

### Method 1B: GitHub Actions (Cloud build, no local setup, RECOMMENDED for you)
I added `.github/workflows/build-apk.yml` to repo. Every push to main triggers cloud build with 7GB RAM (no OOM).
1. Push to GitHub (already done)
2. Go to https://github.com/nixkjustus/asphalt-assistant/actions
3. Click latest workflow "Build Android APK" → wait ~3 min → Artifacts → Download `asphalt-assistant-debug-apk.zip`
4. Unzip → `app-debug.apk` → install on Android

### Method 1C: Command Line (needs JDK+SDK)
```bash
npm install
npm run build
npm install @capacitor/core @capacitor/cli @capacitor/android --legacy-peer-deps
npx cap add android
npx cap copy android
npx cap sync android
cd android
./gradlew assembleDebug --no-daemon
```

**Latest attempt in sandbox:**
- JDK 21 + SDK 33 installed
- Gradle 8.11.1 with -Xmx512m
- Fails at `:app:dexBuilderDebug` → daemon disappeared (needs ~2GB heap, sandbox has 1.9GB total, 1.2GB available)
- Workaround: Use GitHub Actions or your local PC with 8GB+ RAM

---

## Option 2: PWABuilder (Trusted Web Activity - TWA) - Easiest 2-min method

**Pros:**
- No SDK, no Android Studio, no RAM needed - builds in cloud via pwabuilder.com
- Uses your live Netlify URL as backend → always up-to-date, no need to rebuild APK when you update site
- Small APK (~2-3 MB), just a wrapper around Chrome
- Can also generate Windows, iOS, Oculus packages same site
- Free + Microsoft-backed

**Cons:**
- Requires internet for first load (caches after), not fully offline like Capacitor (but your app already caches via service worker)
- Limited native plugins (no camera/file access unless you add via PWA APIs)
- Needs live HTTPS URL (you have: wondrous-concha-3a2f5c.netlify.app)
- For Play Store, needs assetlinks.json for Trusted Web Activity verification

**How to build (2 minutes):**

1. Go to https://www.pwabuilder.com
2. Enter URL: `https://wondrous-concha-3a2f5c.netlify.app/`
3. Click **Start** → Wait for analysis → Should show scores (Manifest, Service Worker, Security)
   - Manifest: uses `/manifest.json` (icon 512, name Asphalt Assistant)
   - Service Worker: disabled currently for debugging white screen - you may want to re-enable after sync confirmed stable. PWABuilder will still package but offline may be limited. To re-enable SW, uncomment registration in `src/main.tsx`.
4. Click **Build My PWA** (or Package)
5. Select **Android** → Options:
   - Package ID: `com.asphaltassistant.app` (same as Capacitor)
   - App name: `Asphalt Assistant`
   - Display: `Standalone`
   - Theme color: `#FF8C00` (orange) or `#C5A032` (gold)
   - Signing: Choose 1) PWABuilder signed (easy) or 2) Your own keystore (for Play Store updates)
6. Click **Generate** or **Download** → Wait ~1 min → Download `android.zip` or `app.apk`
7. Install APK on phone (allow unknown sources)

**PWABuilder will also give you:**
- `assetlinks.json` to put at `https://wondrous-concha-3a2f5c.netlify.app/.well-known/assetlinks.json` for Trusted Web Activity (removes URL bar)
- To add: Create file `public/.well-known/assetlinks.json` with content PWABuilder provides (package name + SHA256 fingerprint)

**Comparison Table:**

| Feature | Capacitor APK | PWABuilder TWA |
|---------|---------------|----------------|
| Offline | Full (all assets bundled) | Partial (needs SW, caches after first load) |
| Size | ~5-8 MB | ~2-3 MB wrapper + web |
| Updates | Need new APK build + reinstall | Auto-updates when you deploy new site |
| Native features | Yes (camera, GPS, files, biometrics) | Limited to PWA APIs |
| Build RAM | Needs 4GB+ (fails in 1.9GB sandbox) | Cloud, 0 RAM needed |
| Build time | 3-5 min local + 1GB SDK download | 2 min via website |
| Play Store | Yes, full support | Yes, via TWA, needs assetlinks |
| Your current bundle | 737KB main + assets = ~6-7MB APK | Wrapper small, loads site |

**My Recommendation for you (Worthington, Android, wants live link):**
- **Immediate:** Use **PWABuilder** - 2 min, works today, APK from wondrous-concha link, always up-to-date
- **Later:** Use **Capacitor via GitHub Actions** - for full offline + native features + Play Store, no local RAM needed, auto-builds APK on each push

Both APKs will have same icon (app-logo.png shield) and name Asphalt Assistant. Try both, see which you like.

---

## Files Provided

- `ASPHALT-ASSISTANT-ANDROID-STUDIO-PROJECT.zip` (6.8MB) - Open in Android Studio → Build APK
- `.github/workflows/build-apk.yml` - GitHub Actions auto-build (already pushed)
- `asphalt-apk/` folder - Capacitor project (webDir dist) - ready to sync
- Live site: https://wondrous-concha-3a2f5c.netlify.app/

---

## Next Steps After You Pick APK

1. Install APK on Android (allow unknown sources)
2. Test offline: Add customer → airplane mode → should still work (Capacitor) or show cached (PWABuilder)
3. Test sync: Same as web - login same account → Sync Now
4. For Play Store: Need signed release APK + assetlinks.json + privacy policy

Let me know which APK style you prefer after trying both!
