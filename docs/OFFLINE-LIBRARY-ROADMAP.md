# Offline library development

Development baseline: upstream Last Light, preserved on main. Keep the original interface and attribution. AI is the final phase; no AI changes in this phase.

## PDF reader preview

Use the existing PDF Library and select Read, or open a PDF from this device. The PDF.js engine and worker are local assets (copied byte-for-byte from the Jurassic Reference vendored PDF.js distribution; Apache-2.0 license included). Serve the folder through the existing local HTTP launcher or a static HTTPS host at the site root. Direct file:// module loading is not supported by all browsers. PDFs that are not bundled or already downloaded still need to be supplied. Local file selection is not permanent import; last-page memory is stored in browser storage. The first pass adds page controls, fit/zoom and bounded canvas rendering. Text search, bookmarks, durable storage, Android native file access, wider font/CMap compatibility and real large-PDF tests are later work. Do not rely on browser caching for critical references until offline persistence tests pass.

## Sequence

1. Establish Android/Windows baseline and preserve the layout.
2. Integrated PDF reader and persistent PDF library.
3. Native Kiwix/libzim, persistent ZIM library and direct access to existing files.
4. Verified download/storage management and reference-only search.
5. US localization, regional maps and communications resources.
6. Offline reliability and device testing.
7. Local AI only after the reference system is reliable.

## Personal PDF library prototype

My PDFs offers an explicit save-copy action using IndexedDB, with metadata and file blobs in separate stores. Open, remove, and request persistent browser storage. Browser permission may be denied or storage cleared; this is not a native Android storage implementation. Original files are untouched and reading without saving is still supported. Large file limits depend on browser quota and device memory; test with real large PDFs before relying on it. Native Android URI-based access remains the preferred non-copy approach for large libraries.

## Android preview 0.1

Native Android WebView wrapper with a separate application ID, no INTERNET permission, local packaged HTML/CSS/JS and PDF.js, and Android document selection. The guide is read directly from packaged assets rather than a service-worker cache. The original browser version remains available. The fork contains no actual bundled PDF books or regional map data; this APK does not pretend to contain them. The original AI UI is not enhanced and its network/model endpoints are blocked by the offline wrapper. The preview is not yet an Android device-tested release. Its CI-generated test signing key is different on each run; stable user-owned signing is required before regular upgrades. Do not store irreplaceable data in the preview. Native persistent document URIs, actual large-file testing and Kiwix remain next.

## Native linked PDF resources (0.2)

The existing Reference Library → My Library → Add Resource dialog now has Browse device files on Android, with multi-select via ACTION_OPEN_DOCUMENT. The linked PDF list stores persistable read URI grants and metadata, not duplicate PDFs. Reader requests use same-origin synthetic HTTPS responses with byte ranges where providers support seekable descriptors. Removing a link releases the permission without touching the original. Android file providers may expose removable storage, cloud-backed files or unsupported non-seekable descriptors; files must be locally available and actual device restart/large PDF tests are outstanding. ZIM selection/reading is not implemented yet. Preview signing is still per build; uninstalling the previous preview removes its app data. No AI changes.

## 0.3 resource form and native PDF open

The existing Add Resource form is the only native picker entry point. Selecting a PDF creates a persistent link and fills the title; Save stores the editable title, author, description, tags and notes. Cancelling details leaves the already-selected original linked; Remove link is available. Long filenames wrap, actions fit mobile screens, and the empty message respects linked files. Native PDF.js uses locally imported fake worker and direct in-memory bytes for linked files up to 128 MiB (no persistent duplicate); larger/unknown-size files retain range loading. Device compatibility and large-file range behavior remain unverified. Stable signing still requires a dedicated private key, not a public repository artifact.

## 0.4 reading interface

Compact toolbar, single-line title, overflow menu for library/bookmarks/search/zoom, bottom page controls and continuous vertical scrolling with a bounded nearby-page canvas set. Full screen hides reader controls and requests Android immersive mode, with a visible exit button and Android Back support. The actual large PDF and immersive behavior need phone testing; the browser tests cover scrolling, full-screen layout, navigation and existing reader features. No AI changes.

## 0.4.1 Android PDF transport

Replace native linked-PDF HTTP fetch with a restricted read-only Android bridge to user-approved document IDs. PDF.js consumes local file chunks via PDFDataRangeTransport, with no full-file copy and no dependence on WebView network interception. Native file access errors are reported separately from renderer startup errors. Browser CI mocks the bridge and blocks the simulated native HTTP endpoints to exercise the new route. Android document-provider behavior remains to be tested on a physical phone. Preserve continuous scrolling and fullscreen from 0.4.0.

## 0.4.2 persistent Android signing

Recovery branch baseline-v0.4.1 points to the device-confirmed working PDF reader (commit 544853b7c8a0a9e8cb5c54698e7560cb6a68ef9d). Android is the priority; Windows packaging and Kiwix work follow separately. A personal signing key is configured through the encrypted GitHub Actions repository secret LL_ANDROID_SIGNING_BUNDLE. The JSON contains password and keystore_b64. Do not commit it or upload it as an artifact. The build verifies the pinned public certificate fingerprint 928f0c6da03355c2651e0da9e9c9114b960a04e3e6ea9d6448092dd47d588247. Missing secret yields a clearly named temporary artifact, NOT a personal build. The first personal build requires replacing the earlier temporary-signed installation; subsequent builds using the same key and increasing versionCode should support normal updates. Confirm upgrade and library persistence on a physical device before proceeding. No application functionality or AI changes in this signing milestone.

## 0.4.4 in-place upgrade verification

Owner-signed 0.4.3 (versionCode 7) built successfully with matching pinned SHA-256 certificate and was installed by the owner. 0.4.4 (versionCode 8) preserves package ID, reader, data schema, and URI grants; it changes only the version and signing guard. Builds now fail if the personal signing bundle is absent instead of emitting an incompatible temporary APK. Verify installation over 0.4.3 without uninstalling, then check linked PDF, reading position and bookmarks. No Kiwix runtime changes in this verification build.
