# Last Light Android — offline acceptance checklist

Candidate: 1.1.44 / build 163. Record separately for each device: model, Android version, app version, date, pass/fail, notes. Automated checks are not substitutes for this test. Do not uninstall or clear data.

## Before testing
- [ ] Verify signed package and site workflows passed. Save the APK, matching source archive and checksums outside expiring CI artifacts.
- [ ] Install over the existing app; confirm settings and linked resources survived. Home and About should report v1.1.44 (Build 163).
- [ ] Confirm local PDF, ZIM, Memphis/Olive Branch PMTiles and compatible GGUF files are accessible. Record linked file counts.
- [ ] Export recovery inventory; back up actual files and waypoints separately.

## Offline cold start
- [ ] Enable airplane mode and explicitly disable Wi-Fi. Close and reopen the app.
- [ ] Open the home page, emergency quick reference and guide navigation. Search for "medical readiness" and "tornado".
- [ ] Open Practical Skills; confirm 36 skills and 196/204 illustrated steps. Advance through a knot lesson, enlarge a diagram to 300%, close it and verify the next step. Test day/night modes and Print where available.
- [ ] Open one linked PDF, change page, pinch zoom, close and reopen. Check bookmarks and page retention.
- [ ] Open a linked Kiwix article and search within the archive. Confirm no internet is needed.
- [ ] Open the Memphis/Olive Branch map, zoom and pan; inspect road labels. GPS outdoors is optional; do not assume a satellite fix.
- [ ] In Bunker Bot ask "How much emergency water should I store for four people for seven days?" Expect 28 US gallons minimum.
- [ ] Ask "Explain why hills can obstruct radio signals." Record source label, first-text and completion times. Confirm answer completes; do not regard a generated answer as verified.
- [ ] Stop a longer response and ask another question. Record any stalls. Test model release only when idle.
- [ ] In Reference Library check category, availability and search filters. Test List and Shelf. Rotate the tablet to landscape and back.
- [ ] Reopen recovery backup in compare-only mode; decline changes to settings and notes.
- [ ] Restore normal connectivity. Record results without deleting files or links.

## Release disposition
Pass only when all applicable items succeed on each intended device. Mark unavailable fixtures as not tested, not passed. Document exceptions and repeat failed steps after a correction. No clinical or engineering certification is implied. Linked historical material and AI answers may contain errors.

## Latest candidate changes

1.1.6 site checks 47870680017 and native package 47870679863 passed. 1.1.7 reconciles the bag guide's household water quantities with the existing US home guidance, removes stale BBC references, updates selected US terminology and both search indexes, and makes personal Android decorative artwork static while preserving instructional interactive content. Home sky updates on opening/resume, not every minute in the personal edition. Performance benefits are not yet measured. Verify both workflows for 1.1.7 before device acceptance.

## Artifact retention and stable release procedure

Designated release candidate: 1.1.44 (163). Development builds request 7 days; the exact designated version requests 90 days. Existing artifacts are not retroactively extended. Verify the actual expiration date on the new artifact. Repository visibility was checked before release preparation and is public; no permanent release is authorized on a public repository. Owner must change visibility and confirm it is private before permanent personal release publishing. After acceptance, preserve the exact signed APK, matching source archive, checksum manifest, signature and package reports, and installation notes in a versioned private release and on the offline drive. Never include signing secrets or user files. This change does not change the application version or signing configuration; native cache may be rebuilt because the workflow file changed.

## Build 143 baseline and Build 144 consolidation

Build 143 (1.1.24), commit `6dd1fbfbbbc0297a3ba57b38a01d1056845b2bca`: site checks [48219119004](https://github.com/jbryantusa86-dot/survivalai/actions/runs/48219119004) and signed package [48219119115](https://github.com/jbryantusa86-dot/survivalai/actions/runs/48219119115) completed successfully. Logs confirm 79 pages passed static and browser checks, real Memphis archive checksum verified, and PDF smoke tests passed (local rendering, paging, offline zoom, mobile width, resume, bookmarks, scanned-page search, offline personal library reopen/removal). Native signing, 16 KiB library alignment, CPU thread profile and prompt cache tests passed. Native runtime on actual Android, linked personal files, battery/heat, model output quality and specialist review remain separate gates. Build 144 stamps version labels from AndroidManifest.xml during packaging, verifies exact labels in the signed APK, expands required packaged assets, and refreshes this acceptance checklist. No storage schema, model or native library changes. Candidate only; not a permanent published release.

## Build 154 readiness gates

Build 153 signed package 48375965954 and site checks 48375965923 passed. Build 154 isolates PDF and embedded-ZIM catalogue errors, retains cached index records, and adds failure/recovery browser fixtures. Confirm both library types work after temporary unavailability. Four safety-reference illustrations were added to revised lessons; 191/204 coverage is not a professional accuracy certification. Record model responsiveness, heat and battery under normal use; no measured performance gain is claimed. Permanent private release still requires owner approval, privacy verification and device acceptance.

## Build 155 release candidate

Baseline Build 154: site/browser 48379684286, native signed APK 48379684289, actual-model benchmark 48379684367 all passed. New candidate adds catalogue request timeouts, disconnected index reporting, and stronger preference for contiguous relevant excerpts. Test catalogue failure, stalled catalogue, disconnect and reconnect separately. No model engine or settings changes. Confirm real device behavior in airplane mode and do not delete local files. Retain 191/204 illustration coverage; 13 specialist text-only steps deliberately remain. Do not present the candidate as final until device acceptance and outstanding content review are documented. No permanent public release.

## Build 156 device feedback corrections

Build 155 passed automated checks but user reported emergency and wallet printing failures, wallet screen formatting and Kiwix back navigation failures. Build 156 uses native print for three allowlisted print pages, standard wallet navigation, mobile card layout and US Letter print styling. Kiwix reader back skips repeated history URLs, invalidates pending canonical/search loads, and returns to library when there is no distinct previous article. Retest each of the three print actions (Android print dialog, Save as PDF, preview for clipping and actual size), then test reader Back after opening a first article and after following a link, Android system Back, and library Back to the guide. Browser tests cannot prove the native print dialog or on-device back behavior. Longer cards intentionally grow rather than crop safety instructions.

## Build 157 combined acceptance follow-up

Retest all Build 156 print and Kiwix corrections. Also check native printing of a guide section, master index, gear checklist and a selected skill. The selected skill uses a separate print-only snapshot to preserve the live lesson. Verify full printed pages, cancel and reopen, and continued step navigation. Three supplementary hygiene visuals raise step-associated visual coverage to 194/204; 10 specialist steps remain text-only. Run offline maps, linked PDF/ZIM, recovery and AI acceptance checks on actual devices. No native model or storage changes. Browser and build checks do not prove physical print or device behavior.

## Build 158 Kiwix toolbar follow-up

Build 157 passed both workflows. User confirmed emergency and wallet cards print, wallet layout is correct, quick reference prints, and individual practical skills print. User reported that the Kiwix top Back control still fails in Food for Preppers. Build 158 replaces WebView history dependence with bounded explicit article history, labels the control Back, falls back to library at the first article and detaches the old viewer before destruction. Added pure Java history regression tests. Dark reading mode also adjusts common catalogue card backgrounds for contrast; actual archive CSS may vary. Retest on the actual archive: initial page Back, previous article Back, library return, embedded PDF return, and dark/light contrast. No changes to linked files, native model, or print logic. Device verification remains outstanding.

## Build 159 embedded PDF and night display follow-up

Build 158 passed both workflows. User observed night mode not inherited by Kiwix, low-contrast Food for Preppers cards and a nonfunctional embedded PDF back button. Build 159 passes the trusted guide display mode to Kiwix, adds red night reading and contrast correction for light panels, and gives embedded PDF a dedicated activity-return route. PDF menu offers original, dark and red night rendering without modifying files; original remains available for color-sensitive references. Test native library and article night mode, archive card contrast, PDF theme changes, zoom and Back to original Kiwix article. Native dialog colors and archive-specific styles may vary. Device confirmation outstanding; printing unchanged.

## Build 160 archive contrast follow-up

Build 159 passed both workflows. User reports the rest works well, but supplied Post Disaster Resource Library screenshots showing unreadable pale text on white cards in dark mode and readable light mode. Replaced class-name-only guessing and the previous faulty color parser with computed-background and contrast-aware correction, restoration on light-mode selection, and dynamic-card handling. Added a browser fixture exercising the exact injected script. Original files, PDF return, print, and library links unchanged. Native archive-specific contrast still requires device verification.

## Build 161 PDF reading modes

Combined with Build 160 archive contrast changes. PDF menu exposes distinct Light, Dark, Red Night buttons with selected state; light changes the reader UI and leaves document colors original, dark inverts page colors, red night converts page luminance to red ink on black. Explicit reader selection persists and overrides inherited initial preference. Added mode switching and reload checks. Native return, printing and source documents unchanged. Device verification required; use Light for color-critical original diagrams.

## Build 162 release acceptance record

Owner confirmed Build 157 emergency-card printing, wallet-card printing and formatting, quick-reference printing and individual skill printing. After further fixes, owner reported Build 161 Kiwix contrast and PDF Light/Dark/Red Night testing 'All good' on December 9, 2026. Treat these as user-reported acceptance, not an exhaustive test of every archive, print service or intended device. Build 161 signed APK run 48459919889 passed; browser workflow initially failed before executing tests because of missing runner dependencies. CI pin to Ubuntu 24.04 is commit b3e8a53ff4c1daca9853ebbe8348c8e6f143649c. Build 162 is a limited content update, not a change to printing, readers, models, maps or stored data. Retest practical skills display and verify both workflows before stable release. Eight specialist procedure visuals remain text-only. Full offline cold-start and tablet acceptance and comprehensive specialist content review are not documented as complete. Preserve Build 161 as working fallback; do not publish a permanent public release.

## Build 163 offline readiness drill

Build 162 signed package run 48460860283 and site checks 48460860290 both passed. Build 163 adds a collapsed manual offline readiness drill to the personal About page with local shortcuts, explicit offline cold-start steps, resource checks and safeguards. Browser tests verify the drill is initially collapsed, opens, and contains the expected links and warnings. It does not execute tests, persist results, modify storage or change the readers, maps, model or signing. Repeat the full checklist on each intended device before permanent release; the repository remains public and no permanent release is authorized. Windows remains on its separately validated Build 162 preview until synchronized.
