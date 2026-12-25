# Building Android APK for Cedars Site Report

This guide explains how to wrap the Cedars Site Report PWA into a native Android `.apk` package using Capacitor and Android Studio for 100% free (no paid developer accounts required).

## Prerequisites
1. **Node.js & pnpm** installed.
2. **Android Studio** (includes Android SDK and Gradle).
3. Environment variables configured in `.env` (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`).

---

## Quick Build Steps

1. **Build the Web Assets & Generate Android Project**:
   ```bash
   bash scripts/build-apk.sh
   ```
   *(Alternatively, run `pnpm build` followed by `pnpm dlx @capacitor/cli sync android`)*

2. **Open in Android Studio**:
   ```bash
   pnpm dlx @capacitor/cli open android
   ```
   *Or open Android Studio manually and select the `android/` folder inside this repository.*

3. **Generate Signed Release APK (Optional for Distribution)**:
   - In Android Studio, go to **Build > Build Bundle(s) / APK(s) > Build APK(s)**.
   - Or for a signed release APK: **Build > Generate Signed Bundle / APK...** (follow prompts to create a local keystore).

---

## Output Locations
- **Debug APK**: `android/app/build/outputs/apk/debug/app-debug.apk`
- **Release APK**: `android/app/build/outputs/apk/release/app-release.apk`
