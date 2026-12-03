# Asphalt Assistant - Build APK - 3 Methods

## Method 1: PWABuilder (EASIEST - No Android Studio, 2 Minutes, Recommended)

PWABuilder wraps your PWA into a real APK (Trusted Web Activity) - Google's official way.

1. Deploy your app to Netlify first:
   - Use ASPHALT-ASSISTANT-FULL-SOURCE-FIXED.zip
   - Drag to https://app.netlify.com/drop OR deploy via GitHub
   - You get URL like https://asphalt-assistant-123.netlify.app

2. Go to https://www.pwabuilder.com/
   - Paste your Netlify URL: https://your-app.netlify.app
   - Click Start → Next

3. Choose Android → Generate Package
   - Package ID: com.asphaltassistant.app
   - App Name: Asphalt Assistant
   - Signing: Use default (PWABuilder signs) or upload your keystore
   - Display: Standalone
   - Click Download Package

4. You get:
   - app-release-signed.apk (installable APK)
   - app-release-bundle.aab (for Google Play Store)

5. Install on Android:
   - Copy APK to phone → Tap → Enable "Install unknown apps" for your file manager → Install
   - Works offline, shows your logo, no browser bar

## Method 2: Android Studio (Build APK Yourself - Full Control)

Use the provided Android Studio project zip.

1. Download ASPHALT-ASSISTANT-ANDROID-STUDIO-PROJECT.zip
2. Unzip → Open folder asphalt-apk in Android Studio
3. Android Studio will sync Gradle (first time takes 2-3 min)
4. Menu → Build → Build Bundle(s) / APK(s) → Build APK(s)
5. When done, click Locate → app/build/outputs/apk/debug/app-debug.apk
6. Copy to phone and install

Requirements: Android Studio Hedgehog or newer, JDK 17+

Troubleshooting duplicate Kotlin error:
If you get "Duplicate class kotlin.collections.jdk8...", add to android/app/build.gradle:
```gradle
configurations.implementation {
    exclude group: 'org.jetbrains.kotlin', module: 'kotlin-stdlib-jdk7'
    exclude group: 'org.jetbrains.kotlin', module: 'kotlin-stdlib-jdk8'
}
```

## Method 3: Capacitor CLI (For Developers)

```bash
npm install
npm run build  # Builds dist/
npx cap init "Asphalt Assistant" com.asphaltassistant.app --web-dir=dist
npx cap add android
npx cap sync
cd android
./gradlew assembleDebug
# APK at android/app/build/outputs/apk/debug/app-debug.apk
```

## APK Features (All Methods):
- Works 100% offline (all data localStorage)
- Installs like native app
- Shows your company logo (Black Gold or custom)
- Full access: Customers, Jobs, Estimates, Invoices, Contracts, Map, Measure (satellite), AI Assistant
- No browser address bar - feels native
- PWA features: splash screen, app icon, etc.

## Publishing to Google Play Store:
- PWABuilder gives you AAB file (Android App Bundle)
- Google Play Console → Create app → Upload AAB
- Fill store listing with description from DESCRIPTION.md file in this repo
- Screenshots: Take screenshots of Dashboard, Measure tab, Estimates
- Content rating, pricing ($49.99/year but you handle subscription via Stripe, so set as free with in-app purchases or external subscription)

## Troubleshooting:
- APK install blocked → Settings → Security → Install unknown apps → Enable for Files/Chrome
- White screen on launch → Ensure dist folder has index.html, run npx cap sync again
- Map blank → Needs internet for satellite tiles first time, works offline after cached
