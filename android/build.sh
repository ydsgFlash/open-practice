#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
sdk=${ANDROID_HOME:?Set ANDROID_HOME to the Android SDK}
platform=$(find "$sdk/platforms" -name android.jar | sort -V | tail -1)
bt=$(find "$sdk/build-tools" -maxdepth 2 -name d8 | sort -V | tail -1 | xargs dirname)
out=$(mktemp -d); trap 'rm -rf "$out"' EXIT
mkdir -p "$out/assets" "$out/classes" "$out/res/drawable-nodpi" "$out/dex" build
python3 scripts/standalone.py docs "$out/assets/practice.html"
cp docs/icons/icon-192.png "$out/res/drawable-nodpi/icon.png"
"$bt/aapt2" compile --dir "$out/res" -o "$out/res.zip"
"$bt/aapt2" link -I "$platform" --manifest android/AndroidManifest.xml -A "$out/assets" -o "$out/app.apk" "$out/res.zip"
javac -source 8 -target 8 -bootclasspath "$platform" -d "$out/classes" android/MainActivity.java
jar cf "$out/classes.jar" -C "$out/classes" .
"$bt/d8" --lib "$platform" --min-api 26 --output "$out/dex" "$out/classes.jar"
(cd "$out/dex" && zip -q "$out/app.apk" classes.dex)
"$bt/zipalign" -f 4 "$out/app.apk" build/open-practice-unsigned.apk
