# Last Light native Kiwix feasibility

This branch is isolated from the device-confirmed PDF baseline and does not publish an APK. The first milestone builds upstream libzim for Android ARM64 and compiles a small probe against the public file-descriptor archive API. It does not copy private Jurassic Reference source or credentials. It uses a pinned public kiwix-build revision and an NDK version previously used for Android native development. No AI or Windows changes.

## Acceptance gates

- Build the native ARM64 library and validate the descriptor API.
- Review upstream libzim and dependency licensing, include required notices and corresponding source before distributing any combined APK.
- Validate Storage Access Framework descriptors (including providers with nonzero offsets and large files), file length, descriptor ownership and 16 KiB Android page compatibility; compile success alone is insufficient.
- Add native read-only ZIM library with persistent document grants and metadata, not copies.
- Render archive articles in an isolated viewer that cannot call the privileged PDF bridge or access external network URLs; validate archive paths and MIME types.
- Implement article navigation and indexed title/full-text search; keep a bounded set of open archives and restore the last article.
- Test a real WikiMed ZIM and food preparation archive, app restart, airplane mode, SD/USB storage where supported, and an update signed with the same personal key.
- Only merge into offline-library-development after regression checks and device confirmation. Windows remains later, and AI stays last.

The first check deliberately does not claim a usable reader, native SAF compatibility, or distribution readiness.

## Native reader development milestone

This branch now incorporates the device-confirmed signed v0.4.4 baseline and adds a new dedicated Android Kiwix activity with persistent SAF grants, original file metadata, a one-archive-at-a-time native handle, canonical navigation and saved article positions. The existing Expansion Library links to it in the native Android app. The article WebView is separate from MainActivity, has no JavaScript interface, disables JavaScript and local content/file access, and serves only whitelisted content types from the active archive. No PDF reader modifications. The JNI adapter uses the libzim 9.8.2 fd/offset/length constructor; per upstream documentation the caller closes the original descriptor. Java and JNI compilation checks are not an installable APK, nor evidence of physical-device SAF behavior. Initial scope is complete single-piece .zim files, HTML/text/images/styles/fonts, entries up to 32 MiB; search, scripted articles, audio/video, split ZIM, full-screen polish, and robust provider/16 KiB page tests are later work. Distribution and dependency-license/source compliance remain explicit gates. The working signed PDF version is preserved on baseline-v0.4.4.

## Offline article search milestone

Native per-book indexed search uses libzim Searcher when an embedded full-text index is available; it falls back to exact title and SuggestionSearcher for title-only or unmatched archives. Results identify the search mode, are bounded at 30 articles, and open in the isolated read-only WebView. No indexing, uploads, AI or duplicate files. Closing the progress dialog suppresses results but does not cancel the underlying native search. Java/JNI compile checks are pending; actual book and device tests remain outstanding. This is not yet a distributed APK.

## Signed native package review gate

Build a fresh pinned dependency tree with its corresponding sources, compile the JNI adapter with NDK r28, package the r28 C++ shared runtime with libzim, check all ARM64 ELF LOAD alignment and NEEDED dependencies, preserve extracted native library packaging, sign only with the existing owner credential, and retain the signed APK together with the source archive for review. Existing PDF assets, package ID and storage remain unchanged. Cross-NDK runtime compatibility, 16 KiB memory behavior, archive content navigation and indexed search still require device tests. This is an ARM64-only preview; no public release is claimed.

## 0.5.1 Android SAF fix

Device test of 0.5.0 reached the library but adding a ZIM returned `Error opening file: /dev/fd/239: Permission denied`. libzim 9.8.2 FilePart reopened the descriptor path. The Android-specific source patch now duplicates the already-authorized descriptor with F_DUPFD_CLOEXEC, stores the owned duplicate's internal direct-access path, and duplicates that held descriptor when opening Xapian indexes. The Java caller can close the original descriptor. No storage permissions or file copies are added. Archive lifetime and index operations remain serialized by the existing lock. The workflow recompiles libzim after the exact-anchor patch and includes patched corresponding source. Compile and device verification remain pending.

## 0.5.2 interactive archive page correction

Device verification of 0.5.1: food-preparation ZIM opened successfully and rendered its header, but the dynamic catalogue stayed on a spinner. This viewer had disabled JavaScript and blocked JS/JSON MIME types and local fetches. Enable scripts and DOM storage only in the dedicated per-book HTTPS WebView, allow archived JavaScript and data with same-origin requests, retain CSP denying external requests, frames, objects and workers, retain disabled file/content access and no JavaScript/native bridge. Preserve URL queries for local navigation. No internet permission, new Android permissions, indexing or file copying. Existing PDF reader and signing unchanged. This targets the observed problem; the food catalogue and in-book search require physical-device verification. Archive-specific requests for resources absent from the ZIM remain unsupported.

## 0.5.3 Library usability

Device-confirmed v0.5.2 retained at baseline-v0.5.2. Multi-select and user-authorized folder scanning (immediate children only, max 500 entries), native Title metadata, original size, duplicate detection by document identity, and Continue Reading. Existing IDs, saved positions and source files remain unchanged. Android may restrict selection of Downloads root; choose a dedicated subfolder or use multi-select. Folder permissions are retained to avoid breaking other linked books. Device validation remains required; reader rendering, search, PDF code and signing unchanged.

## 0.5.4 Reader controls and warm switching

Preserve device-confirmed v0.5.3 at baseline-v0.5.3. Keep at most two native archives open in the activity's bounded LRU (release on unlink/relink, memory pressure, or activity destruction); no disk duplication. Dedicated Home, Search, Library and back controls, optional immersive full-screen with visible exit button and Android back escape, persistent optional dark reading CSS with brighter links. Original page colors remain default to avoid changing archive appearance unexpectedly. No native bridge or changes to archive serving policy, PDF code, signing or stored links. Cold launch still reopens original archives; actual speed and rendering require device verification.

## 0.5.5 Theme and Home correction

Device report: WikiMed looked dark in original mode, toggling dark mode made no visible change, and Home did not visibly navigate. Give the isolated reader an explicit light WebView context, disable algorithmic darkening on API 33+, inject the chosen palette into the main HTML response and reapply after navigation or mode selection. Both modes are explicit, with contrasting link colors and no image inversion. Home cancels queued navigation callbacks, reloads the canonical main entry when already there, resets scroll and shows confirmation. Native archive access, offline restrictions, signing, stored books, and PDF reader unchanged. Physical-device testing still required; individual archive inline styles may still vary.

## 0.5.6 Reader polish

Device-confirmed light/dark mode and full-screen rendering retained at baseline-v0.5.5. Explicit page and surrounding reader backgrounds, common MediaWiki wrapper and CSS-variable colors, modern system-bars hide/show on API 30+, a dedicated full-screen exit footer outside article content, compact title bar and matching flat navigation controls with 48dp touch targets. No change to archive serving, native search, persistent links or PDF code. Home behavior retained; dark margins and full-screen layout need physical-device verification. The exit footer intentionally occupies 48dp rather than covering article text.

## 0.5.7 Original reference PDF library

The upstream 33-title catalogue was inherited from the desktop Standard package while the Android APK does not contain the actual PDFs. The original source package is described at https://bunkerbot.co.uk/download.html (~600 MB). On Android, show the real linked library instead of advertising unbundled files, show an original-collection checklist matched by exact filename, add multi-PDF and immediate-folder import with persisted read grants, duplicate detection by document identity, and a PDF header check. Existing linked IDs remain unchanged and the existing read-only PDF.js native range reader is reused. Original files remain on device; no internet permission, automatic download, file copy, AI indexing or embedded PDFs. Original book import requires extracting the Standard ZIP and selecting its pdfs directory. Android may restrict root Downloads folder selection. The original web/Windows library continues to use its existing catalogue. Device verification required.

## 0.5.8 Restore original reference bookshelf

Restore the upstream bookshelf design on Android as a top-level original reference collection, including all catalogue spines even when no local books are linked. Mark availability from native PDF links, provide shelf/list views, open linked books in the existing reader in the same WebView, and provide a prominent one-time original folder linking action. The original Standard archive remains a separate upstream download; PDFs are not bundled into the APK. No changes to Kiwix, signing, native storage, PDF transport or AI. Device verification remains required.

## 0.5.9 Compact personal library

Android My Library starts collapsed, displays the personal PDF count, and expands on demand. Original catalogue filenames remain available from their original shelf; their duplicate management cards are filtered out by default but can be revealed with Include original collection. Search titles, filenames, author, tags and descriptions; show 12 matching cards at a time with Show more. No linked files or metadata are changed. Web layout remains expanded by default. Preserve Kiwix, original/curated shelves, 3D illustrations, PDF reader and signing. Next phase: audit the full guide for US localization, redundancy and disabled features before broader edits. Device verification required.

## 0.6.0 US preview: emergency response

Stable device-tested baseline retained at baseline-v0.5.9. Begin US localization with SOS home/weather/travel cards, printable emergency sheet, and First 24 Hours. Replace six generated UK timeline animations with matching static offline safety checklists until localized diagrams are rebuilt; add tornado guidance. Other interactive 3D models remain untouched. Broader UK pages, map data, communications law, medical detail and search index still need review. See docs/US-LOCALIZATION.md. No library, native code, signing or AI changes.

## 0.6.1 Mid-South guide and SOS CI correction

Fix the emergency card ID formatting recognized by the static link validator. Replace the British Regions landing page with a source-based Mid-South guide, with local hazard advice, verified NOAA frequencies/SAME codes and local agency contacts, map download planning and family readiness. Retain old UK pages under a clearly labeled Legacy UK Guides menu and keep their navigation/links intact until replacements are ready. Update relevant search entries and offline index. No US map tiles, live alerts, radio programming or AI changes. Device verification pending.

## 0.6.2 Communications reference desk

User requested references only: offline radio quick reference for UV-5R, UV-9G and KG-935G; US radio service comparison, mesh reference, family plan, manual sources and search entries. No app launchers, programming logic, Bluetooth, USB or native Java changes. Full manufacturer PDFs must be downloaded separately and linked in the existing library. Existing Signals & Radio page is still UK legacy content and requires subsequent localization. Existing drawings and 3D assets preserved.

## 0.6.3 US Signals & Radio field reference

Replace UK-specific service rules, frequencies, price lists, distress guidance and legacy collapse text with US radio references, FRS/GMRS channel and repeater tables, MURS, CB, NOAA and amateur references, PACE, equipment checklists and extended outage planning. Preserve existing anchors, Morse animation, rotating antenna model, signal mirror and ground-to-air assets. Remove the misleading UK radio kit image and unsafe smoke/fire tutorial from this page (assets retained). Use new checklist storage keys so checked UK items do not transfer to different US requirements. Update search index. No native programming or other permissions. Separate tools/frequency calculator and other legacy pages still require audit. Device test pending.

## 0.6.4 US navigation and frequency reference

Localize Map & Compass with USGS, USNG/MGRS, UTM and lat/lon references; correct navigation and declination guidance; keep illustrations and anchor IDs. Add US offline map preparation instructions and clarify Android PMTiles/GPS limitations. Existing UK prototype data retained, no US tiles bundled. Expand radio reference tool with US frequencies and preserve custom entries. No native permissions, PDF/Kiwix changes or radio programming. Device verification pending.

## 0.6.5 US Home Preparedness

Rewrite the main home page for US household services, safe power, water, food, sanitation, HVAC, medical readiness and local hazards. Preserve house SVG and 3D geometry; revise both sets of labels and house model guidance. Keep original grab bag checklist in storage, use a new key for revised US items. Update search. Detailed solar-power, stockpile, purchasing, other models and related articles remain UK legacy pending their own review. No Kiwix, PDF, native permissions or signing changes. Device verification pending.

## 0.6.6 Personal US solar and power edition

Rewrite US solar/generator guidance; replace UK sizer climate assumptions with explicitly selected peak-sun-hour scenarios and a new storage key; preserve the useful ground mount, energy-flow animation and portable kit art. Omit UK-specific roof installation, plug-in solar and misleading generator wiring imagery from the page; retain assets and archive. Native-only hide public download/support navigation, installation banner, download search result and homepage promotions, and add direct library access. Web and desktop public pages remain in Git. Original attribution, all PDF/Kiwix features, native signing and permissions unchanged. No measured Mid-South monthly climate data or engineering design claimed. Other UK sections and public-facing elements remain for further audit. Tests/device check pending.

## 0.6.7 US stockpile and purchasing references

US gallons and pounds, editable food energy and extra water, inventory deficits. Preserve existing rotation and ownership data; editable USD planning placeholders, not actual retail quotes. US food dates, safe storage and tested canning references. Preserve FIFO diagram. Hide redundant desktop Kiwix installation and drive sizing in Android expansion view, keep archive catalog and library. Full Food & Water section still requires separate safety audit. No native reader or signing changes. CI and device test pending.

## 0.6.7.1 calculator hotfix

Repair duplicated shopping-list price-rendering tail introduced in 0.6.7 by a dollar-sign replacement. Shared script syntax verified before commit. Add early static syntax validation and browser regression checks for 540 US gal / 1,080,000 kcal (six people, 90 days), and shopping dollar display. No changes to libraries, signing or user storage. CI verification pending.

## 0.6.7.2 stockpile browser test correction

The 0.6.7.1 signed package and static checks passed. The browser stockpile test dispatched non-bubbling synthetic events, so the delegated input/change handler never recalculated. Use Playwright fill and selectOption to exercise real input events. Keep the exact expected 540 gallon and 1,080,000 kcal assertions; no calculator behavior, library or signing changes. New CI verification pending.

## 0.6.8 US Food & Water Safety

Revise core food page water sourcing, microbial disinfection, water storage, rainwater, tested food preservation and sanitation. Keep step-by-step water and rainwater diagrams; retire misleading still, sunlight/bleach comparison and pit-latrine diagrams from this page while keeping assets and anchor IDs. Replace water decision aid, restrict EPA bleach strengths and align both tools. Add browser tests for chemical rejection and 8/16 drop EPA examples. Parse edited JS before commit. Legacy foraging/hunting/fishing marked unaudited; separate Field Water, Food Preservation and other articles remain to review. No native library/signing changes. CI and device test pending.

## 0.6.8.1 water chooser regression test compatibility

The v0.6.8 Android signed package and static site checks passed. Browser checks reported one failure: the old water chooser test still targeted removed .wt-step markup. Update that test for the new decision output and real select events, retaining default boiling and saltwater rejection coverage and adding high-elevation boiling and saltwater rejection even with heat. New chemical-contamination and 8/16 drop checks remain unchanged. Test syntax validated; no runtime, library or signing changes. CI pending.

## 0.6.9 US Field Water and Food Preservation

Replace UK-specific water and preservation guidance with CDC/EPA, USDA/NCHFP, FoodSafety.gov and USU Extension references reviewed December 1, 2026. Retain six water media figures with clearer limitations, all section anchors, navigation and search. Replace cost-based water kit checklists with US readiness checklists (new keys; previous stored values preserved). No validated recipes or external PDFs bundled; official sources linked. Remove unsafe generalized storage and processing claims. No native library, calculator or signing changes. Other specialist water systems, game and medical pages remain for review. CI and device verification pending.

## 0.6.10 US medical safety pass 1

Update emergency contacts, bleeding, wounds, abdominal/dental emergencies, medication preparedness, herbal safety, open chest wounds, snakebite and poisoning with current US public first-aid references. Preserve five existing tested interactive figures; retire pressure-immobilization figure from general US snakebite article, retain anchor and Git history. Align quick reference water table with core EPA values and poisoning/snake emergency cards. Remaining medical sections, field first aid, printable references and diagrams still require review; no clinician review claimed. Kiwix, PDFs, signing and native features unchanged. CI/device verification pending.

## 0.6.11 US medical safety pass 2

Update core lay first aid and SOS cards using 2025 AHA BLS, 2024 AHA/Red Cross first aid, CDC and Ohio State emergency delivery guidance. Retain five tested interactive figures; move splint animation to fractures, update adult CPR/choking captions, retire professional triage figure from lay page. Replace UK field first aid with concise US cross-references, new checklist key; old saved data not erased. No clinical review claimed; remaining graphic labels, printable reference and search wording require audit. Native libraries and signing unchanged. JS syntax verified; CI and device verification pending.

## 0.6.12 US hunting, fishing, foraging and game processing

Rework main hunting, fishing, butchery and food subsections with Mississippi/Tennessee rules links, MDWFP CWD guidance, MDEQ fish advisories, MSU Extension and Poison Control foraging safeguards, CDC bird flu and USDA/extension food handling. Official web sources checked Dec 1, 2026. Keep section and legacy anchor IDs, conventional float animation, rabbit jointing and deer turntable and original cut diagrams with limitations. UK season wheel and primitive trap instructions no longer displayed here; original assets retained. New readiness keys preserve legacy values but require new checkmarks. No species-identification field key or current bag limits bundled. Legacy climate/regional UK foraging page and livestock articles still need review. No native/Kiwix/PDF/signing changes. JS syntax verified; CI and device testing pending.

## 0.6.13 Mid-South gardening and homesteading

Use MSU Extension planting-date and freeze-zone references, USDA hardiness map, MSU compost and backyard poultry guidance, CDC poultry health and USDA APHIS biosecurity. Preserve tested climate comparisons, nine-card quiz, weather and fire tools; replace UK planting/foraging wheel display with regional seasonal garden planning and retain compatibility elements. Retain homestead flyover, coop rotation, grazing and husbandry diagrams, move egg candling to chickens. Remove unsafe plant edibility tests and unsupervised veterinary procedures from revised sections. New livestock checklist key. Legacy botanical graphics are not a validated field key; regional frost dates are not guaranteed. No Kiwix, PDFs or signing changes. JS syntax checked; CI/device testing pending.

## 0.6.13.1 garden calendar regression fix

Site checks for 0.6.13 passed all 79 static pages but browser checks expected the removed UK seasons wheel and November rosehips. Restore the interactive wheel using US monthly garden planning tasks, not specific planting dates or foraging instructions. Keep the independent astronomy fixture. Test month initialization, next month and return-to-current-month. No native library or signing changes; CI and device verification pending.


## 0.6.14 US technical systems and engineering

Add US electrical, water pump, plumbing, construction, mechanical and workshop references; correct gravity flow calculator to ft/psi/US gal and update its browser fixture. Replace unsafe rafter rule with conceptual dimensions, remove refrigerant venting guidance and restrict improvised steam guidance. Retain existing engineering SVGs and animations except where unsafe specifications required correction. Legacy metric technical examples remain in some sections and require the next audit. No native Kiwix, PDF or signing changes. CI/device verification pending.


## 0.6.15 remaining UK content audit — household and field guidance

Update US emergency planning, family and bag guidance, fire and shelter, RV, urban, rural and safe-room references; correct visible hunting/fishing labels and shortcuts. Retain inherited UK legal sections in clearly labeled collapsed historical panels, including original diagrams, so existing anchor links remain available; do not use archived material for US decisions. Retain all native library and signing code. Remaining inherited metric examples, search/AI data, graphics and individual specialist articles need review before final offline validation. CI and device verification pending.


## 0.6.16 personal Android home

Add native-host-only compact home with eight high-priority reference shortcuts, up to three recent pages from the existing local history, and collapsed original artwork, full guide, readiness and tools groups. Keep all original assets/IDs and make hash links expand enclosing groups. Add direct sidebar library access; preserve the Bunker Bot header and existing setup page until offline AI work. Web homepage and native reader/permissions/signing unchanged. Add simulated Android-host Playwright coverage; CI and device verification pending.


## 0.6.17 personal artwork, launcher and shelves

Restore the bunker artwork above shortcuts, open by default. Adaptive launcher icon uses a full dark background and white bolt; package ID and signing unchanged. Personal curated shelf replaces less relevant suggestions with US and regional resources, specific radios and mesh manuals, and hunting references. Local PDF matching requires a unique normalized filename/title or an explicit user-selected association; original 33-title shelf unchanged. Native ZIM catalogue exposes only linked metadata and availability; expansion shelf opens matching archives via existing reader and offers folder scan. PDF and ZIM folder scans remain separate, require user authorization, and do not copy files. Public web links hand off user-selected HTTP(S) URLs to the system browser, with no Internet permission added. Hide legacy UK regional navigation from the personal menu and revise expansion map sources. Existing archived pages, file links and AI untouched. CI and physical device validation pending.

### Follow-up before device review
A unified folder scan first links PDFs, then opens the existing ZIM importer only if a ZIM is found. The same explicitly authorized tree grant is reused. Scan limits (500 immediate entries) remain. Expansion items also support an explicit association with a linked ZIM if the archive filename does not match. Update stale US-facing search entries and hide British regional links from Android search. Map viewer still needs a separate US PMTiles implementation; no new map data included. External links open outside the app. No AI changes.


## 0.6.18 Native offline map foundation
Android-specific PMTiles v3 vector map file selection, persistent read-only document grants, header and bounds validation, metadata-only library, availability indicator, map selection persistence, and unlink without deletion. Read bounded byte ranges directly from the selected seekable descriptor (honor asset offset) using a custom PMTiles source; no full map buffering, file copy, internet or location permission. Existing browser/desktop map workflow preserved. Android hides the legacy UK demo, live world and GPS controls. Protomaps-compatible MVT schema only; raster PMTiles, MBTiles, other vector schemas, topographic layers and turn-by-turn routing not implemented. No US map file bundled. CI covers the empty Android map library; physical-device range/render/restart tests pending. PDF, Kiwix and signing unchanged.


## Regional map packs
Separate GitHub Actions workflow builds two downloadable Protomaps v3 MVT extracts: Memphis/Olive Branch at zoom 15 and wider Mid-South at zoom 12. Data is not baked into the APK. The workflow checks bounds, header, archive sections and layer metadata; includes source and SHA-256. No device rendering or GPS tests claimed. Download the map ZIP, extract the .pmtiles file, and link it in Offline Maps. No recurring scheduled download.


## 0.6.19 offline position and magnetic compass
Explicit user-initiated satellite-only location request via Android GPS_PROVIDER; foreground precise/coarse runtime permission, no network or background location permission. Fresh fix only (maximum age 15 s), 60 s timeout, manual stop, no location persistence. WGS84 decimal coordinates, estimated accuracy in feet, optional ellipsoid altitude, map marker and accuracy circle; warns outside linked archive bounds. Magnetic rotation-vector heading with screen orientation remapping, manual start/stop, sensor accuracy indication. Both stop on pause/navigation. Unsupported sensors degrade gracefully. Browser tests inject synthetic fixes/headings, not physical sensor verification. No UTM/MGRS, routing, or offline terrain layer yet. Signed package and actual airplane-mode tests pending.


## 0.6.20 local waypoints and straight-line measurement
Android-only collapsible waypoint library (up to 1000 entries), manual WGS84 coordinates, explicit last GPS fix and map center capture, category colors, optional notes, edit/delete with confirmation, localStorage persistence and map markers inside linked archive bounds. No automatic sharing or GPS location persistence unless explicitly saved as a waypoint. Measure straight-line distance in ft/mi and initial true bearing between saved points or last fix and a saved point, optional map line; not a road route. Data stays in the app's existing local WebView storage and is not protected by an app-specific encryption layer or backed up; uninstalling or clearing app data can erase it. CI tests simulate GPS capture, manual entry, measurement, reload, edit and deletion; physical-device map rendering remains pending. No AI, package signing or native file changes.


## 0.6.21 raster map and grid support
Android reader accepts PMTiles v3 Protomaps MVT and PNG/JPEG/WebP raster archives, using existing persistent document links and bounded byte reads. Raster layer uses Leaflet with per-tile cancellation and object URL cleanup; map style selector disabled for raster imagery. Topographic content must be supplied in compatible raster PMTiles; the existing street packs are unchanged and no topographic data is bundled or claimed generated. WGS84 forward UTM and MGRS decimal-coordinate conversion with southern false northing and Norway/Svalbard zones, nonpolar coverage only. Independent PROJ UTM fixtures and grid square assertions; no reverse conversion or UPS. New coordinate tools available without a loaded map. Device testing of raster render, GPS, and clipboard remains pending. AI unchanged.


## 0.6.22 waypoint backup and recovery
User-initiated Android Storage Access Framework JSON export to a selected document provider, and file-picker restore. Versioned format includes only explicitly saved waypoints, not recent GPS fixes. Restore validates schema, size (2 MB), coordinates, categories, unique IDs, and maximum 1000 total points before changing data. Merge only; duplicate IDs are skipped and conflicts keep local data. Requires confirmation for new records, rejects malformed or unreadable existing storage without overwriting. Backups are plain text, not encrypted; keep them private. Android document picker and physical-device recovery must still be verified. Browser checks exercise snapshot, merge, conflicting IDs, duplicate import, invalid format; no AI or native map reader changes.


## 0.6.23 offline map reliability and usability
Android moves the linked-map panel, region picker and map above the longer field tools. Archive-specific zoom limits, sorted map options, available-map fallback, cancellation of old range reads, per-range timeout and explicit refresh/relink error recovery. No GPS history or map-center persistence added. Browser regression uses a tiny synthetic PNG PMTiles archive and mocked local range responses; it exercises raster decoding, range reads, fallback, reload, failure and retry. This does not prove physical Android file access or satellite performance. Actual regional map files remain separate; no new AI or backup changes.


## 0.6.24 reliability review — first correction
Both 0.6.22 and 0.6.23 signed Android package jobs succeeded; both browser jobs stopped at an ambiguous Playwright selector after the nested Backup & Restore disclosure was added. Restrict the selector to the direct waypoint heading; leave backup, raster read, PDF and all other assertions enabled. No runtime feature changes or AI changes. Full browser verification must complete before declaring readiness; physical offline device checks still outstanding.


## 0.6.25 device feedback
Linked vector archives showed a blank map with working GPS on a physical device. Native vector display now uses direct canvas painting of parsed MVT polygons, waterways, roads, boundaries, buildings and place names, with explicit tile errors and native overzoom. This is a simpler style, not full cartography or street-name labeling; verify actual regional packs on Android. Browser fixture tests now exercise a nonempty vector road tile as well as raster. Combined PDF+ZIM reference scan retained; separate ZIM-only scan available from both libraries and recursively enumerates accessible Kiwix subfolders up to 500 documents, with stale link recovery. Android private app directories may still be inaccessible; select an exported or shared copy if needed. No automatic copies or AI changes.


## 0.6.26 real archive debugging
Physical device still reported street tile failure after v0.6.25. Actual map generation logs confirm both archives use gzip for directory and tile blocks and default to zoom zero. Use bounded positional file-channel reads with explicit start/end query offsets in addition to Range, consistent ArrayBuffer gzip output with bundled inflater fallback, a regional fitted startup zoom, and specific tile exception text. Added compressed vector fixture and actual Memphis archive browser regression via the existing map-pack artifact (expires Jan 1 2027; update test source before expiry). Device verification still required; root cause not yet proven. Kiwix scan changes retained, AI unchanged.


## 0.6.27 map display polish
Preserves v0.6.26 native PMTiles byte reading and decompression. Android vector display redraws parent geometry at child zoom for up to two levels of overzoom, with up to 3x canvas pixel density, sparse road names and highway references where present in data, imperial scale, CSS full-screen mode with an explicit exit, quick buttons for named Memphis and Mid-South archives, theme persistence and optional per-map view persistence with clear/disable controls. Saved centers may include a GPS-centered view; stored only in local WebView storage, no location history or network. Overzoom does not create new geographic detail. Raster archives retain original rendering. Tests retain actual Memphis archive regression and add full-screen, scale and saved-view checks. Physical-device validation pending. AI not changed.


## 0.6.28 remembered library folders
Expansion Library opens My Kiwix Library as its first gold action; scan buttons are secondary. Persisted SAF folder grants are tracked independently for combined reference, PDF-only, Kiwix-only and maps. Scan reuses a saved accessible folder; Change Folder explicitly picks a new one. Separate single-file pickers receive the relevant initial URI (provider may ignore). Map folder scans immediate entries, up to 500 entries/100 maps, and links original PMTiles without copying. Kiwix recursive scan unchanged; combined reference imports do not replace the saved Kiwix folder. First-time setup requires choosing each folder; Android private directories remain restricted. Existing linked items are preserved. No changes to map reader or AI. Browser verifies button order/routes; Android picker and rescans require physical testing.


## 0.6.29 saved-view regression correction
The 0.6.27 signed package and actual Memphis archive rendering succeeded, but its browser test reported saved view changed after reload. Native map restores and resets now use immediate view changes, save only completed movement, round stored coordinates consistently, and expose the actual rendered center/zoom for regression assertions. The test waits for the requested zoom to finish saving and checks actual restored center and zoom, rather than comparing serialized storage strings at an arbitrary moment. Retains 0.6.28 folder controls and all other checks. Android folder reuse and map polish still need device confirmation. No archive reader or AI changes.


## 0.6.30 simplified separate libraries
Android PDF Reference Library now exposes Scan PDF Folder, Select PDFs and Change PDF Folder, without unrelated combined or Kiwix scans. The personal PDF collection shares those scan controls and retains Add PDFs. Expansion Library keeps My Kiwix Library first in gold, followed by Scan ZIM Folder and Change ZIM Folder. Removed combined-scan actions from shelf popups too. Existing stored grants, original PDF and ZIM links, native readers and maps remain intact; the combined-scan native route is retained for compatibility, but no longer shown in these libraries. Browser checks cover the simplified controls. Physical device validation pending.


## 0.6.31 map label and road readability
Thicker road strokes at all native vector zooms, full rotated label bounds and collision checks including the text halo, small bounded place-label nudges away from tile edges, and clipped road segment candidates. Labels that cannot fit are omitted instead of visibly cut off. This is not a global label compositor; some labels may still be omitted or repeat across adjacent tiles. Existing archive reading, GPS, saved map views and folder grants are unchanged. Adds real Memphis label bounds checks. Fixes 0.6.30 library regression selector to count only toolbar actions instead of bookshelf links. Physical-device checks pending.


## 0.7.0 original Bunker Bot Android port
Reuses upstream chat panel, system and emergency prompts, librarian.js BM25 ranking, original 31.8 MB PDF chunk index, notes and source badges. Embedded CPU llama.cpp pinned at 171527522610996f5f0acf12334e185156ca8f44, native GGUF selection through SAF, one serialized model context, cancellation, bounded 4096-token context/384 generated tokens, and reference-only fallback before model selection. No local server, internet permission, cloud API, or model copy. Model supplied separately; choose a compatible instruction GGUF under 3 GiB. Generation rendered as plain text. Original reference index is packaged, not rebuilt; personal PDFs and ZIM contents are not yet searched by AI. Index stays in memory on current page; navigation may reload it. Native inference and answer quality remain unverified on device; browser checks exercise original-index retrieval, not native generation. Existing readers, maps, signing, permissions and folder logic unchanged. Includes llama.cpp license and pinned source in review artifact.


## 0.7.1 reference search cleanup
Physical-device feedback confirms original indexed excerpts and source badges are displayed. For drinking-water questions, exclude clearly unrelated generator/fuel passages and chunks containing outdated potassium permanganate guidance. Show concise source excerpts and a link to the existing US emergency water-treatment guide; prioritize the updated guide in model context. No changes to the native runtime, existing index file, books, maps or signing. General retrieval still uses original BM25 and other historical material may remain outdated. Model generation still needs device testing.


## 0.7.2 mobile generation responsiveness
Device report: initial model answer took too long. Actual cause not yet confirmed. Compact mobile system instructions and at most two 850-character retrieved passages, limited prior chat, native prompt-token progress and elapsed time, cancellation and reference fallback after 90 seconds without first output or 60 seconds without further text. The CPU engine, selected GGUF grant, desktop prompts, original search index, maps and libraries remain. Browser test mocks native generation and checks prompt length; actual ARM64 generation speed requires device testing. No speed guarantee.


## 0.7.3 mobile answer readability and household outage routing
Physical device v0.7.2 produced a coherent local Qwen2.5 3B response; user clarified the full streamed answer took a little over one minute. Preserve native runtime and model. Render bold Markdown via text-only DOM nodes, show first-text and total elapsed time (plus observed load/prompt stage durations when available). For general household outage preparedness questions, use a short extract of the existing US Home Preparedness guide and link directly to it, instead of military generator-manual passages. Technical questions retain original retrieval. No model changes or performance claims; verify real-device timing. Browser regression uses mocked native inference and checks guide routing, bold rendering, timing and literal HTML output.


## 0.7.4 concise mobile answers
Device recording v0.7.3: first text 22s, total 175s, model loading 3s, prompt 19s, generation approximately 153s. Output reached 384-token ceiling and ended mid-sentence. Default short 4–6 step response, target 80–100 words, native output ceiling 192 tokens; explicit detail requests retain 384. Mark token-cap termination rather than silently imply completion. Preserve safety caveats, existing model and engine, guide grounding and timing. Browser checks mock native inference and verify default/detail limits and cutoff notice. Actual response duration and answer quality require device measurement. No speed guarantee.


## 0.7.5 linked Kiwix retrieval in Bunker Bot
Reuse linked ZIM originals and native libzim search; no copies, no extra ZIM index. Read only bounded HTML excerpts as plain text, rank relevance, include one linked article and one original excerpt in concise AI context when matched; reference-only mode can show two articles. Direct article citations open the isolated Kiwix viewer. Default-enabled setting can be disabled. Curated household outage and potable-water routes are preserved. Up to six archives per search; deadline checked between native operations, UI timeout 8.5s (a single native operation can outlast it). Report partial search/unavailable archives rather than claim full coverage. Search uses existing fulltext or title indexes; not all archives have usable search indexes. Browser regression mocks native ZIM response and verifies prompt grounding and article links. Native build and physical-device retrieval still require validation. Linked personal PDFs are still read-only reader resources; persistent searchable text indexing is the next phase.


## 0.7.6 linked Kiwix search recovery
Device v0.7.5 reported 0 of 4 searched and 4 unavailable, with original-reference AI fallback intact. Exact cause not yet known. Strip generic symptom/sign query words, try more specific keyword alternatives, attempt exact title and normalized article-path lookup before Xapian (including legacy A/ paths), preserve successful empty index searches, and show per-book stage/error details. Limit original AI excerpts to 500 chars each to reduce prefill. Preserve original documents, native engine, existing indexes and no-copy behavior. Browser mock verifies diagnostics; actual search and timing require device validation.


## 0.7.7 library link hygiene and compact Kiwix grounding
Physical-device v0.7.6 confirmed WikiMed Dehydration article retrieval (62s total, 52s prompt), with several stale links. Native Kiwix library offers explicit Clean Up Book Links action: check readable file descriptors, remove unavailable links and duplicate links to identical document identity only after confirmation. Preserve files, permissions and saved reading positions; identical names/sizes are flagged as possible duplicate editions, not automatically removed. AI search skips already searched identical file identities and deduplicates matching excerpts. Friendly diagnostic messages omit raw storage paths; wrapping and library management link. Use only one 500-character linked excerpt for routine AI questions when matched, otherwise one original excerpt (400 chars); curated routes and reference-only mode remain. Browser mock covers prompt length and existing Kiwix citation. Actual library cleanup and timing require device testing. Personal PDF indexing remains separate.


## CI native build cache (v0.7.7 workflow-only)
Exact-key cache holds the three stripped native libraries, llama license and corresponding patched dependency/toolchain source tar, checked against SHA-256 manifest. Key includes workflow recipe and native build inputs; no fallback keys or signing credentials. Cache hit skips old NDK setup and native dependency/engine compilation, but retains runtime NDK, Java compilation, ELF verification, fresh project source archive, signing and artifact checks. Cache miss builds the full native bundle before saving on successful job. Avoid apt update/install when prerequisites are already installed; missing-package installation uses bounded timeouts. First run is cold; cache hit and actual time savings require subsequent CI verification. App version unchanged.


## 0.8.0 personal linked PDF text index
Reuse native range reader via shared module. Index New PDFs for additional books; original bundled index remains. Store extracted page text and metadata in IndexedDB atomically per book; skip unchanged linked names/sizes, explicit rebuild for same-size content changes, prune removed records on index run. Limits: 2,000 pages, 2 million characters per book, 12,000 chars per page, 40 million characters total. Partial and image-only pages reported; no OCR. Search accessible indexed links; direct page citations. Routine AI selects one compact source, preferring named PDF or PDF if Kiwix has no match; reference-only may display both. Existing curated household/water routes and native engine preserved. Test extracts real text through mocked Android range bridge, verifies skip/persistence and page link. Actual phone indexing, persistence and latency require testing.


## 0.8.1 embedded ZIM PDF indexing
v0.8.0 signed APK passed (80s cache-hit build); browser text-fixture retrieval failed. Shorten fixture text to fit PDF page; verify actual text retrieval rather than bypass assertion. Add native MIME-based archive enumeration (skip archives over 20,000 entries; max 500 PDFs per archive), bounded PDF entry range access (512 MiB max per PDF), no disk extraction. New Index Kiwix PDFs control uses same persistent page index; direct embedded page citations open existing reader. Large encyclopedia archives continue using article search. Separate archive and ordinary PDF identity, validate linked archive availability/size before search. Limits and same-size replacement caveat from 0.8.0 remain. Mocked native range fixture verifies embedded indexing and cited-page reader; actual user archives not available for testing and native build/phone validation pending. Native source change invalidates cache; subsequent unchanged builds can reuse it.
