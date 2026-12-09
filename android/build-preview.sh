#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
test -n "$SDK"
BT="$SDK/build-tools/34.0.0"
PLATFORM="$SDK/platforms/android-34/android.jar"
test -f "$PLATFORM"
mkdir -p android-build/assets/site android-build/res/drawable android-build/classes android-build/dex dist
# Include the creator's original reference index; PDFs and maps remain separate.
cp ./*.html manifest.json LICENSE LICENSE-CODE android-build/assets/site/
cp -R assets sections maps pdfs android-build/assets/site/
python3 android/stamp-release.py android/AndroidManifest.xml android-build/assets/site
if [[ -n "${LL_NATIVE_LIBS:-}" ]]; then
  cp android/kiwix/NOTICE.md android-build/assets/site/KIWIX-NOTICE.md
fi
mkdir -p android-build/assets/site/search
node tools/guide-index.js --android > android-build/assets/site/search/search-index.json
cp search/pdf-chunks.json android-build/assets/site/search/
cp "${LL_LLAMA_LICENSE:?Missing llama.cpp license}" android-build/assets/site/LLAMA-LICENSE.txt
find android-build/assets/site -name '*.py' -delete
# Adaptive icon: full-bleed dark background and white lightning bolt.
cat > android-build/res/drawable/last_light_background.xml <<'EOF'
<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="108dp" android:height="108dp" android:viewportWidth="108" android:viewportHeight="108">
    <path android:fillColor="#101815" android:pathData="M0,0H108V108H0Z"/>
</vector>
EOF
cat > android-build/res/drawable/last_light_foreground.xml <<'EOF'
<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="108dp" android:height="108dp" android:viewportWidth="24" android:viewportHeight="24">
    <group android:pivotX="12" android:pivotY="12" android:scaleX="0.68" android:scaleY="0.68">
        <path android:fillColor="#FFFFFF" android:strokeColor="#FFFFFF" android:strokeWidth="0.65" android:strokeLineJoin="round" android:pathData="M13,2L4,14H11L10,22L19,10H12Z"/>
    </group>
</vector>
EOF
mkdir -p android-build/res/mipmap-anydpi-v26
cat > android-build/res/mipmap-anydpi-v26/last_light_icon.xml <<'EOF'
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@drawable/last_light_background"/>
    <foreground android:drawable="@drawable/last_light_foreground"/>
</adaptive-icon>
EOF
javac -source 8 -target 8 -classpath "$PLATFORM" -d android-build/classes $(find android/src -name '*.java')
"$BT/d8" --min-api 26 --lib "$PLATFORM" --output android-build/dex $(find android-build/classes -name '*.class')
"$BT/aapt2" compile --dir android-build/res -o android-build/resources.zip
"$BT/aapt2" link -I "$PLATFORM" --manifest android/AndroidManifest.xml --min-sdk-version 26 --target-sdk-version 34 -A android-build/assets -o android-build/unsigned.apk android-build/resources.zip
python3 - <<'PY'
import os, pathlib, zipfile
with zipfile.ZipFile('android-build/unsigned.apk','a') as z:
    z.write('android-build/dex/classes.dex','classes.dex',compress_type=zipfile.ZIP_DEFLATED)
    native=os.environ.get('LL_NATIVE_LIBS')
    if native:
        libs=sorted(pathlib.Path(native).glob('*.so'))
        assert {p.name for p in libs}=={'liblastlight_zim.so','libzim.so','libc++_shared.so','liblastlight_llama.so'},'Unexpected native library set'
        for p in libs:
            z.write(p,'lib/arm64-v8a/'+p.name,compress_type=zipfile.ZIP_DEFLATED)
    else:
        raise SystemExit('Kiwix branch requires ARM64 native libraries')
PY
"$BT/zipalign" -f 4 android-build/unsigned.apk android-build/aligned.apk
# Never commit or upload a signing key. Only a public certificate fingerprint is pinned.
umask 077
KEY_FILE="$(mktemp)"
trap 'rm -f "$KEY_FILE"' EXIT
if [[ -n "${LL_ANDROID_SIGNING_BUNDLE:-}" ]]; then
  APK_SIGN_PASS="$(python3 - "$KEY_FILE" <<'PYKEY'
import os, sys, json, base64, pathlib
bundle = json.loads(os.environ['LL_ANDROID_SIGNING_BUNDLE'])
password = bundle['password']
if not isinstance(password, str) or len(password) < 16 or any(c in password for c in '\r\n'):
    raise ValueError('Invalid signing password')
pathlib.Path(sys.argv[1]).write_bytes(base64.b64decode(bundle['keystore_b64'], validate=True))
print(password)
PYKEY
)"
  export APK_SIGN_PASS
  unset LL_ANDROID_SIGNING_BUNDLE
  ALIAS=lastlight
  SIGNING_MODE=personal
else
  echo "Personal signing secret missing; refusing to produce an incompatible APK." >&2
  exit 1

fi
"$BT/apksigner" sign --ks "$KEY_FILE" --ks-type PKCS12 --ks-key-alias "$ALIAS" --ks-pass env:APK_SIGN_PASS --key-pass env:APK_SIGN_PASS --out dist/Last-Light-Preview.apk android-build/aligned.apk
unset APK_SIGN_PASS
rm -f "$KEY_FILE"
"$BT/apksigner" verify --verbose --print-certs dist/Last-Light-Preview.apk | tee android-build/signature.txt
if [[ "$SIGNING_MODE" == personal ]]; then
  grep -Fxq 'Signer #1 certificate SHA-256 digest: 928f0c6da03355c2651e0da9e9c9114b960a04e3e6ea9d6448092dd47d588247' android-build/signature.txt || { echo 'Personal signing certificate mismatch'; exit 1; }
fi
if [[ -n "${GITHUB_OUTPUT:-}" ]]; then
  echo "signing_mode=$SIGNING_MODE" >> "$GITHUB_OUTPUT"
fi
echo "Signing mode: $SIGNING_MODE"
"$BT/aapt" dump permissions dist/Last-Light-Preview.apk | tee android-build/permissions.txt
if grep -q 'android.permission.INTERNET' android-build/permissions.txt; then echo 'Unexpected internet permission'; exit 1; fi
python3 - <<'PY'
from zipfile import ZipFile
with ZipFile('dist/Last-Light-Preview.apk') as z:
    required=['classes.dex','assets/site/index.html','assets/site/pdfs/reader.html','assets/site/assets/js/pdf-reader.mjs','assets/site/assets/js/pdf-library.mjs','assets/site/assets/js/personal-pdf-index.mjs','assets/site/assets/js/native-pdf-range.mjs','assets/site/assets/vendor/pdfjs/pdf.mjs','assets/site/assets/vendor/pdfjs/pdf.worker.mjs','assets/site/search/search-index.json']
    required += ['lib/arm64-v8a/'+name for name in ('liblastlight_zim.so','libzim.so','libc++_shared.so','liblastlight_llama.so')]
    required += ['assets/site/KIWIX-NOTICE.md','assets/site/LLAMA-LICENSE.txt','assets/site/search/pdf-chunks.json']
    required += ['assets/site/'+name for name in ('literature.html','expansion.html','maps.html','quick-reference.html','assets/css/style.css','assets/js/app.js','assets/js/search.js','assets/js/bunker-bot.js','assets/js/librarian.js','assets/js/calc.js','assets/js/model3d.js','sections/medicine-making.html','sections/prep-urban.html','sections/regions.html')]
    required += ['assets/site/skills.html','assets/site/assets/js/skills-data.js','assets/site/assets/js/skills.js','assets/site/about.html','assets/site/print-essentials.html']
    import xml.etree.ElementTree as ET
    ns='{http://schemas.android.com/apk/res/android}'
    manifest=ET.parse('android/AndroidManifest.xml').getroot()
    version=manifest.attrib[ns+'versionName']
    code=manifest.attrib[ns+'versionCode']
    stamp=f'v{version} (Build {code})'
    for filename, markers in [('index.html',2),('about.html',1)]:
        html=z.read('assets/site/'+filename).decode('utf-8')
        assert html.count(stamp)==markers, 'APK version labels mismatch: '+filename
    missing=[name for name in required if name not in z.namelist() or z.getinfo(name).file_size==0]
    assert not missing, 'APK missing or empty required assets: '+', '.join(missing)
print('APK asset checks passed')
PY
