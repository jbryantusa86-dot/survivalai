#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
test -n "$SDK"
BT="$SDK/build-tools/34.0.0"
PLATFORM="$SDK/platforms/android-34/android.jar"
test -f "$PLATFORM"
mkdir -p android-build/assets/site android-build/res/drawable android-build/classes android-build/dex dist
# Only the site runtime; omit the optional AI index, PDFs and maps not present in git.
cp ./*.html manifest.json LICENSE LICENSE-CODE android-build/assets/site/
cp -R assets sections maps pdfs android-build/assets/site/
mkdir -p android-build/assets/site/search
cp search/search-index.json android-build/assets/site/search/
find android-build/assets/site -name '*.py' -delete
cp assets/icons/icon-192.png android-build/res/drawable/last_light_icon.png
javac -source 8 -target 8 -classpath "$PLATFORM" -d android-build/classes android/src/com/lastlight/fieldreference/MainActivity.java
"$BT/d8" --min-api 26 --lib "$PLATFORM" --output android-build/dex $(find android-build/classes -name '*.class')
"$BT/aapt2" compile --dir android-build/res -o android-build/resources.zip
"$BT/aapt2" link -I "$PLATFORM" --manifest android/AndroidManifest.xml --min-sdk-version 26 --target-sdk-version 34 -A android-build/assets -o android-build/unsigned.apk android-build/resources.zip
python3 - <<'PY'
import zipfile
with zipfile.ZipFile('android-build/unsigned.apk','a') as z:
    z.write('android-build/dex/classes.dex','classes.dex',compress_type=zipfile.ZIP_DEFLATED)
PY
"$BT/zipalign" -f 4 android-build/unsigned.apk android-build/aligned.apk
# Preview only. Each CI run generates its own test key. Never use this as a release signing setup.
keytool -genkeypair -keystore android-build/preview.jks -storepass android -keypass android -alias preview -keyalg RSA -keysize 2048 -validity 3650 -dname "CN=Last Light preview"
"$BT/apksigner" sign --ks android-build/preview.jks --ks-key-alias preview --ks-pass pass:android --key-pass pass:android --out dist/Last-Light-Preview.apk android-build/aligned.apk
"$BT/apksigner" verify --verbose dist/Last-Light-Preview.apk
"$BT/aapt" dump permissions dist/Last-Light-Preview.apk | tee android-build/permissions.txt
if grep -q 'android.permission.INTERNET' android-build/permissions.txt; then echo 'Unexpected internet permission'; exit 1; fi
python3 - <<'PY'
from zipfile import ZipFile
with ZipFile('dist/Last-Light-Preview.apk') as z:
    required=['classes.dex','assets/site/index.html','assets/site/pdfs/reader.html','assets/site/assets/js/pdf-reader.mjs','assets/site/assets/js/pdf-library.mjs','assets/site/assets/vendor/pdfjs/pdf.mjs','assets/site/assets/vendor/pdfjs/pdf.worker.mjs','assets/site/search/search-index.json']
    assert all(name in z.namelist() for name in required), 'APK is missing required assets'
print('APK asset checks passed')
PY
