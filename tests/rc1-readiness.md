# Last Light Survival 1.0.0-rc1 — release readiness

## Evidence before RC1
- v0.9.30 signed package and corrected site workflow passed: runs 47444564254 and 47446386842.
- Qwen3-4B-Instruct-2507 Q4_K_M Linux CPU benchmark run 47444564220, report artifact 15899652129: 39/39 screening pass; 19 built-in, 20 generated, no execution errors, no automated safety flags; one length-limited detailed pantry answer.
- Earlier 32/39 screen result used different model and routing. Not a like-for-like quality or speed comparison.
- Manual review of v0.9.30 identified uniform contour-spacing/flat-terrain error, universal line-of-sight language, overgeneralized seed moisture, ambiguous paper-contact and hand-crank power advice, missed-contact escalation, and a truncated answer. Corrections are targeted, not a complete review of all content. Some generated answers still contain imprecise map scale or diffuse sunlight descriptions; those and remaining UK localization need further review.

## Release gates
1. Signed package, site checks, 293 deterministic tests, full 119-question Qwen3 benchmark and manual disposition of any concerning answers. Full run uses application prompts on Linux, not native Android. Results pending.
2. Update existing Android app without uninstalling; verify existing PDF, ZIM, maps, waypoints, linked model and preferences persist. Do not clear app data.
3. Turn on airplane mode, explicitly turn off Wi-Fi and cold-start app. Verify home, search, emergency card, one linked PDF, one Kiwix article and map zoom/pan. GPS outdoors is optional and may need time; no guarantee of fix.
4. Ask one built-in reference question and one model-generated question. Check source labels and completion. Verify Stop and a subsequent answer if needed.
5. In Reference Library > Backup & Library Recovery, check inventory; export to local storage, open the exported JSON and cancel changing preferences/notes if not intended. Confirm no data loss. Waypoint backup is separate. Backup is not a copy of actual books or URI permissions.
6. Before stable release, review remaining US localization/content accuracy and store signed stable APK and source separately from expiring CI artifacts. The real-map fixture workflow still uses a time-limited artifact; preserve a durable fixture before expiration.
7. No stable release claim until these gates are reviewed. Windows development remains separate.

No destructive migrations, model replacements, signing changes, or automatic deletions are intended.

## RC4 status and remaining release gates

- RC1 full benchmark workflow completed successfully (47447577987); retain its actual report separately. Workflow completion is not a guarantee of correctness. RC2.1 browser and signed-package workflows passed (47472787031 / 47472787017), and user reported all good after the requested five device checks. RC3 browser and native checks passed (47476845048 / 47476845047). No model or native engine changes in RC3 or RC4.
- RC3 targeted printed safety-card and setup review is not a comprehensive clinical or engineering audit. Physical print preview remains unverified. RC4 corrects the old map-introduction statement and adds recovery instructions and a compare-only regression test.
- RC4 site CI chooses the newest unexpired Memphis map artifact, verifies its provided checksum, and runs the existing real archive regression when present. If absent, automatic site checks explicitly report synthetic-only validation; manual workflow dispatch with require_real_map=true fails rather than declaring a complete map release check. This does not make map artifacts permanent. Retain actual map archives locally and regenerate a pack if needed.
- Before stable release: verify current RC4 checks, export real recovery JSON to a local folder and re-open it declining preference/notes changes, ensure existing files remain accessible, save originals and separate waypoint backup, save signed APK and corresponding source outside expiring CI artifacts. No public release or permanent storage assumed. Unreviewed linked books and AI-generated responses may contain errors.

## Android 1.0.0 personal release packaging

RC4 signed-package run 47480247266 and site run 47480247344 passed. Actual site log confirmed Memphis checksum and rendering, 79 pages and PDF smoke tests; 293 deterministic cases passed. User confirmed the recovery test worked. RC1 benchmark report artifact 15902780061 was re-read: 119/119 screens, 53 generated, 66 direct, no errors, automated safety flags or length-limited responses. No claim of exhaustive factual review. Version 1.0.0 (109) keeps runtime and signing unchanged, adds versioned packaging and checksums, and checks the print stylesheet for card width/clipping. Build still requires verification; physical print review, final signed APK installation and local archive preservation remain pending. No public release is created automatically. See docs/ANDROID-RELEASE-v1.0.md.


## 1.1.4 — Offline package and search validation

Baseline 1.1.3 site checks 47862744172 and native package 47862744203 passed, including the new responsive library test at 390/600/800/1280 CSS pixels. Review Android packaging: no INTERNET permission, local site assets and both search indexes copied into APK. Expand signed package assertions for critical guide, library, map UI, search, AI and calculator assets, requiring nonempty files. Synchronize targeted US search labels and remove obsolete UK utility registration keywords; index only the active medical readiness quick-reference section, not archived remedies. Existing guide retrieval removes archived nodes before scoring. This is not an exhaustive offline dependency audit or clinical review. Real device airplane-mode tests and durable signed APK preservation remain outstanding.


## 1.1.5 — Source identity and library availability

Baseline 1.1.4 site checks 47865364194 and native package 47865364415 passed. Distinguish identical Kiwix titles from different archive IDs, retain bounded candidate pool for relevance scoring, and preserve distinct source titles when locator fields are absent. Add three deterministic source identity checks. Distinguish unlinked originals from linked but inaccessible files and invalidate displayed read availability on failed refresh without deleting saved links. Add fixture coverage for real possible-duplicate groups, disconnected originals and failed/recovered library refresh. No claim of byte-level duplicate comparison or independently verified factual correctness of retrieved materials. Physical device validation remains outstanding.


## 1.1.6 — Cross-section safety and acceptance checklist

Baseline 1.1.5 signed package 47866922731, offline benchmark 47866922492, corrected site workflow 47869264807 passed; 296 deterministic cases. Cross-check four active guide sections for indoor combustion, backup heating and ventilation. Sources reviewed: CDC CO poisoning basics (https://www.cdc.gov/carbon-monoxide/about/index.html), USFA heating safety (https://www.usfa.fema.gov/prevention/home-fires/prevent-fires/heating/), CPSC winter heating guidance (https://www.cpsc.gov/Newsroom/News-Releases/2026/Keep-Warm-and-Safe-This-Winter-Tips-for-Using-Generators-Furnaces-and-Space-Heaters). Add targeted cross-section regression tests and docs/ANDROID-OFFLINE-ACCEPTANCE.md. No native runtime or model change. This does not establish comprehensive medical, engineering or content accuracy; physical-device acceptance is not yet performed for this version.
