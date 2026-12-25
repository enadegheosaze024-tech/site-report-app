#!/usr/bin/env bash
set -e

echo "=== Building Cedars Site Report APK via Capacitor ==="

# 1. Ensure project is built
echo "Running typecheck and production Vite build..."
pnpm build

# 2. Initialize or add Android platform if not present
if [ ! -d "android" ]; then
  echo "Adding Android platform..."
  pnpm dlx @capacitor/cli add android
fi

# 3. Sync web assets to native Android project
echo "Syncing web assets with Capacitor..."
pnpm dlx @capacitor/cli sync android

# 4. Build APK
echo "Building debug APK via Gradle..."
cd android
./gradlew assembleDebug

echo "=== Build Complete ==="
echo "Debug APK location:"
echo "android/app/build/outputs/apk/debug/app-debug.apk"
