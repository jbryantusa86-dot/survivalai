# Last Light Android — offline acceptance checklist

Candidate: 1.1.7 / build 126. Record separately for each device: model, Android version, app version, date, pass/fail, notes. Automated checks are not substitutes for this test. Do not uninstall or clear data.

## Before testing
- [ ] Verify signed package and site workflows passed. Save the APK, matching source archive and checksums outside expiring CI artifacts.
- [ ] Install over the existing app; confirm settings and linked resources survived.
- [ ] Confirm local PDF, ZIM, Memphis/Olive Branch PMTiles and compatible GGUF files are accessible. Record linked file counts.
- [ ] Export recovery inventory; back up actual files and waypoints separately.

## Offline cold start
- [ ] Enable airplane mode and explicitly disable Wi-Fi. Close and reopen the app.
- [ ] Open the home page, emergency quick reference and guide navigation. Search for "medical readiness" and "tornado".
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
