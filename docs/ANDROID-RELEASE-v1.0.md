# Last Light Survival — Android 1.0.0

Personal US offline edition. Android ARM64, API 26 (Android 8) or later; tested primarily on the owner's Pixel 10 Pro. Memory and compatibility vary. This is a personal-use release package, not a public app-store release or a professional certification.

## Installation
- Extract the build ZIP and keep its directory structure. In dist, install Last-Light-Android-1.0.0.apk over the existing Last Light installation. Do not uninstall or clear app data. Android may ask you to allow installation from your chosen file manager.
- The package name and pinned personal signing certificate are unchanged. If Android refuses an update, stop and investigate rather than uninstalling. No model download is required if your linked GGUF is still accessible.
- Open the guide and confirm your PDFs, Kiwix archives, regional maps, settings and linked model remain available. Test offline with airplane mode and Wi-Fi disabled.

## Features
- Native ARM64 offline AI and Kiwix; link local GGUF, PDF, ZIM and PMTiles files. Source labels distinguish built-in passages and model-generated answers. No Internet permission in the APK.
- Recommended performance: up to 6 prompt / 4 generation threads; battery saver and experimental profiles are available. Keep-screen-awake and RAM diagnostics; release the app's loaded model without deleting its source file. Other apps remain managed by Android.
- PDF reader with continuous scrolling, bounded zoom and pinch gestures, page retention, bookmarks and searchable text.
- Offline street and compatible raster map viewer, satellite position, compass, coordinate conversion and saved waypoints. Maps are downloaded separately. No live hazard updates or turn-by-turn routing.
- US-oriented reference revisions and Mid-South planning, emergency cards, native settings, recovery inventory and optional personal notes.

## Backup and preservation
- Keep this complete ZIP, signed APK, corresponding-source tar.gz, release information, checksums and signature report on your offline drive and a second backup medium.
- Run sha256sum -c dist/SHA256SUMS.txt from the extracted root on a compatible computer. A checksum detects corruption relative to the provided manifest; the Android signing certificate verifies signer continuity.
- Recovery JSON: Reference Library > Backup & Library Recovery > Check Library > Save Recovery Backup. Open the JSON again and decline restoring settings and notes to compare the inventory without changing them.
- Separately back up your actual PDFs, ZIMs, PMTiles and GGUF files and export waypoint backups if used. Recovery JSON does not contain original files, Android grants or model/index data. Keep private notes and filenames private.
- The signing key is not part of the archive. Keep your original signing-key backup safe and separate. Do not share private credentials.
- New development artifacts request 7 days of retention; the exact version designated in android/release-candidate.txt requests 90 days, subject to repository limits. Older artifacts retain their original expiry. Check the actual expiry shown on GitHub. CI is not permanent storage.
- Stable releases require completed device acceptance, verified signing and checksums, an explicitly approved private repository, and a deliberate release upload of the exact validated package and matching sources. Never publish the signing key, user recovery inventories, personal books or model files. Do not automatically publish stable releases from this build workflow.

## Validation evidence and limitations
- RC1 Linux benchmark 47447577987 / artifact 15902780061: 119 completed, 119 keyword screens passed, 66 direct and 53 generated, zero execution errors, automated safety flags or length-limited answers. This is not a factual certification or an Android speed measurement. Private linked books were not included.
- RC2.1 signed package and site checks passed; owner reported the requested device checks were good. RC3 and RC4 site and signed-package checks passed. RC4 logs confirmed 293 deterministic tests, 79-page checks, actual Memphis archive checksum and rendering, and PDF tests. Owner confirmed the recovery export/open/compare test worked.
- 1.0.0 build and print-style regressions must pass before installing this package. Physical print output has not been verified. Cards may grow vertically to avoid clipping.
- Targeted US content audits do not establish that all inherited material, diagrams or linked books are current, accurate, safe or clinically reviewed. AI can be wrong; use reliable references and professional help for critical matters. Regional files and models are not bundled. Release notes do not assert complete coverage of every device.
- Windows development is separate.

Original guide and component licenses are retained in the matching source and APK. 
