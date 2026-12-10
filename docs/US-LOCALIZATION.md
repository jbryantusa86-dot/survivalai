# US localization — phased review

Baseline: baseline-v0.5.9. Preserve original attribution, existing offline assets, all 3D models, linked PDF and ZIM libraries, APK signing and user data. AI remains last.

## First change (0.6.0 US preview)

SOS and First 24 Hours: US 911, poison control contact, utility-specific reporting, food safety, generator placement, flood and tornado guidance, emergency water, gas/CO evacuation, snow and evacuation. First 24 Hours now uses static checklists rather than old UK timeline animations, which remain in the baseline. Printable SOS cards share the same data. This is not a completed medical or legal audit. Existing linked full medical articles may still contain UK-specific advice.

Sources consulted 2026-12-01 (online references; emergency instructions in app work offline):
- CDC emergency water: https://www.cdc.gov/water-emergency/about/how-to-create-and-store-an-emergency-water-supply.html
- CDC generator safety: https://www.cdc.gov/natural-disasters/psa-toolkit/use-a-generator-safely.html
- FoodSafety.gov: https://www.foodsafety.gov/food-safety-charts/food-safety-during-power-outage
- NWS flood safety: https://www.weather.gov/safety/flood-during
- NWS tornado safety: https://www.weather.gov/safety/tornado-during
- PHMSA gas leak response: https://www.phmsa.dot.gov/safety-awareness/pipeline/pipeline-leak-recognition-and-what-do
- Poison Control: https://www.poison.org/need-immediate-assistance

## Outstanding audit

1. UK-specific pages and navigation: replace British Regions hub and five UK regional pages with US regional planning; start Mid-South (Memphis/North Mississippi), then expand. No invented maps or live capabilities.
2. Communications and signals-radio: FCC rules and radio services, NOAA weather radio, offline family contact plans, Meshtastic and MeshCore.
3. Medical, first aid, emergency card, food/water and home preparedness: review US sources and reconcile inconsistencies; use Fahrenheit and US customary units alongside precise metric where needed.
4. Hunting/fishing, public land and camping: jurisdiction-specific sources; do not relabel UK rules as US rules. Review agriculture, climate, construction, electrical, fuel, transport and utility sections.
5. Offline maps, reference library, resources, skills, calculators and search: rebuild US-specific metadata/indexes, flag legacy books without deleting the owner's PDFs. Check all links and offline operation.
6. Remove or consolidate unnecessary navigation and unavailable features after verifying dependencies; retain visual identity, 3D scenes, diagrams where accurate, and original credits.
7. Device regression, Windows packaging, then local AI.

## 0.6.1 Mid-South

Verified NWS Memphis weather radio and county codes, county emergency contacts, USGS seismic hazard and map access against the sources listed in sections/regions.html. Legacy UK pages remain accessible under a separate labeled group for now. Correct SOS static-check format; no change to the emergency card instructions in this revision. Prior 0.6.0 signed APK passed but site checks failed on quoted id keys. Full CI must pass before device testing.

## 0.6.2 Communications references

Sources reviewed: 47 CFR Parts 95 and 97 (eCFR), Baofeng and Wouxun product/support pages, CHIRP supported radios, Meshtastic and MeshCore official documentation. References only; no software integration. Correct misleading licensing statements in the main communications page. Full field Signals & Radio page still requires US rewrite. No claim that external programming apps were tested offline.

## 0.6.3 US Signals & Radio

Sources checked: 47 CFR Part 95 (GMRS/FRS channel designations), ARRL band plan, NWS Memphis WXK49 and Oxford KIH52, NOAA 406 MHz beacon registration. Replaced UK-specific field guidance; preserve all section anchors and relevant media. Omitted outdated UK purchasing prices and unsafe signal fire instructions. Static offline references only. Other pages and radio frequency tool still require review.

## 0.6.4 US navigation

Verified references: USGS topo map access, FGDC USNG instructions, NOAA magnetic declination, 47 CFR 95.563 and 95.1763. Replaced UK field map instructions, preserved anchors and main navigation figures. US topo PDFs can be linked in existing library; no US PMTiles file or GPS implementation added. Radio tool is static reference only; existing saved custom entries preserved. Other UK pages remain to be audited.

## 0.6.5 US Home Preparedness

Reviewed CDC emergency water and generator guidance, FoodSafety.gov outage chart, PHMSA gas leak response, USFA smoke/CO alarms, EPA septic guidance, FDA emergency medicine guidance, and DOE inverter/backup basics. Replace UK home page and house-specific 3D descriptions; preserve geometry. No whole-site electrical or medical audit claimed. Separate solar-power and stockpile pages still need localization. No new calculators or native functionality.

## 0.6.6 US solar and personal Android cleanup

CDC generator safety and DOE solar resilience guidance reviewed. Conservative selectable sun-hour scenarios replace UK climate defaults, not a verified site-specific forecast; link PVWatts for site estimates. Removed UK installation guidance from solar page; images retained in assets. Android-specific hide public promotion and installation actions while preserving web distribution and attribution. No deletion of legacy resources. New checklist/sizer storage keys preserve old values without applying them to changed assumptions.

## 0.6.7 Stockpile and supplies

Reviewed CDC emergency water, USDA FSIS canned goods and dating, USU Extension oxygen absorber moisture warning, NCHFP canners. No tested recipe reproduced. USD price placeholders are editable, not verified retail prices. Retain rotation and ownership data; native expansion instructions reflect integrated Kiwix. Full Food & Water section remains to audit.

## 0.6.8 Food & Water Safety

Sources: CDC emergency water and hygiene, EPA emergency disinfection, NCHFP tested canning guidance. Remove unsafe general chemical-water treatment claims, generic cure/smoking shelf-life and latrine advice from main food article; retain original assets. Water tool rejects suspect chemical sources. Rainwater yield is nonpotable volume planning. Separate specialist articles and legacy foraging/hunting/fishing still require audit.

## 0.6.9 Specialist Field Water and Food Preservation

US references verified: CDC emergency water and portable treatment, EPA emergency disinfection, NCHFP recommended canners/processing time/fermentation/drying, USDA FSIS jerky, FoodSafety.gov power outage, USU Extension freeze-drying. Preserve water media and original section anchors; update search and navigation, link existing calculators and stockpile tracker. No actual tested recipes or PDF files bundled. Readiness checklist keys revised because content changed; legacy storage not erased.

## 0.6.10 Medical safety pass 1

Reviewed 2024 AHA/Red Cross first-aid guidance, Red Cross severe bleeding, CDC venomous snakes and medication preparedness, Poison Control, FDA animal drug warning, NIH NCCIH supplement safety and 988. Remove invasive self-treatment and unsupervised prescription recommendations from selected sections; preserve tested CPR, choking, splint, recovery and tourniquet figure IDs. Broader clinical review outstanding.

## 0.6.11 Medical safety pass 2

Reviewed AHA 2025 adult and pediatric BLS (including changed infant hand technique), AHA/Red Cross 2024 first aid, CDC seizures, stroke, low blood sugar, rabies, tetanus, concussion, and Ohio State emergency delivery. Synchronize SOS texts, remove unsafe oral glucose in unconscious people and self-treatment recommendations. Preserve five interactive regression-tested figures, move splint demonstration, revise field first aid. No clinician review; remaining graphic assets and printable references still need audit.

## 0.6.12 Hunting, fishing and game processing

Sources checked Dec 1, 2026: MDWFP general hunting and fishing, seasons, CWD zones and 2026–27 notice, fish ID guide and public water rules; TWRA; USFWS migratory birds; MDMR; MDEQ fish advisories; MSU Extension Forgotten Foods; Poison Control wild mushrooms; CDC CWD and hunters/bird flu; FoodSafety.gov temperatures and Penn State Extension wild game handling. Rebuild US content, link live regulatory resources, preserve conventional fishing and butchery media, archive legacy trap instructions in Git history. No blanket emergency legal exception. Foraging is safety and expert-ID reference, not a validated field key. Other UK climate and livestock articles still outstanding.

## 0.6.13 Mid-South climate, gardening and homesteading

Verified MSU Extension Mississippi Vegetable Gardener's Guide, Planting Zones, Planting Dates, Composting, Backyard Chickens, goat mineral requirements; USDA 2023 Plant Hardiness Zone Map and APHIS Defend the Flock; CDC backyard poultry and bird flu. Added seasonal planning, soil, rotation, seed storage, care capacity and biosecurity. No unverified local ordinance or fixed planting date claims. Preserve tested interactive graphics with educational limits. Legacy climate zone content and other technical sections remain for future review.

## 0.9.25 Android legacy-reference isolation

Six existing explicitly archived British blocks across campervan, rural, urban and bunker preparedness are hidden in the personal Android edition, preserving the original HTML, diagrams and web reference. Android built-in guide extraction removes personal-hidden and marked historical reference sections before reading snippets. No US regulations or technical limits changed; no claim of a complete UK scrub. Existing linked books, search metadata and other legacy sections still require review. Regression checks cover the six archived blocks and visible US headings; full native and model testing required.

## 0.9.26 US search metadata and rural guidance

Corrected 12 stale search records using existing guide sections (emergency water, preparedness, apartment safety, livestock, wells, building permits, offline library and evacuation). Exclude legacy regions from personal Android typo vocabulary as well as results. Add three engineering page-level navigation results based on reviewed headings, not AI evidence: water systems, power generation and structures. Replaced residual British livestock registration and parish council guidance with US local/state authority referral; no specific legal limits asserted. Hide another explicitly archived British block in the bags page. Updated outdated preparedness description. No changes to model, signing, maps, or linked documents. Technical pages reviewed for search metadata only, not certified for construction or engineering. Browser checks verify corrected entries and region exclusion; broader search and source audit remains open.

## 0.9.27 consolidated engineering safety pass

Seven technical pages corrected together: water systems (storage, well entry, treatment and printable card), electrical repair (stored energy and fuse bypass), fuel (compatibility, charcoal, degraded fuel), salvage (asbestos and generator clearance), vehicle readiness (fuel storage), biogas (professional gas handling) and timber erection (engineered bracing). Preserve page anchors, figures, and existing model/library/signing settings. Added four US search entries. Targeted review only; remaining diagrams, legacy formulas, technical procedures and linked documents are not independently certified. Reviewed CDC water and CO guidance, OSHA confined-space and electrical guidance, EPA asbestos and E15 guidance (links in edited chapters). Browser checks exercise selected actual pages. No model changes; no device validation yet.

## 0.9.28 consolidated reference consistency and retrieval

Classify explicit library/quotation requests before built-in shortcuts; permit linked PDF and Kiwix search for explicit water requests; avoid generating a library-grounded answer when no matching passage exists. Ordinary curated water safety routing is unchanged. Add browser test using a synthetic Kiwix fixture (not medical or water guidance). Align introductory medical priorities and SOS head-injury wording with existing US first-aid chapters; replace stale British first-aid description; make the Android First Aid shortcut open the concise field guide, preserving full medical links; improve US map and coordinate search aliases. No model, native runtime, signing, or user-library changes. Targeted content consistency pass, not an independent clinical review. Full CI and device verification pending.

## 0.9.29 recovery milestone

Personal Android Reference Library includes a collapsed recovery panel with live PDF/ZIM/map link counts, unavailable filenames, and navigation to existing relink controls. Export a bounded versioned JSON inventory and seven allowlisted preferences via Android document picker; import validates the entire file, confirms preference changes, and compares filename and size against accessible links. Matching is not content verification. Does not restore Android URI grants, file contents, model, indexed text, notes, reading positions or waypoint data; existing waypoint backup remains separate. Never export API keys or file URIs. Browser fixture tests check inventory, missing-file comparison and invalid-setting rejection. Native picker and actual device recovery still require testing. No claim of full offline readiness or complete localization.

## 0.9.30 reviewed reference and recovery consolidation

Use the existing local passages directly for five narrowly matched topics: stream flow and contour V, power station ratings, simplex/repeater, GMRS and Meshtastic backup, and mobile-home tornado shelter timing. Label as built-in rather than generated. Explicit library and detailed requests remain separate. Added deterministic and browser regression tests; updated benchmark expected routes, not a like-for-like model performance comparison. Optional private personal notes in version-1 recovery file, with separate restore confirmation; absent notes preserve local data. Keep restored inventory comparison across refreshes. Reject oversized notes. Guard display startup against invalid stored class values and hide web-only index build instructions in personal edition. Actual Android validation still required. This is a focused release-readiness improvement, not an exhaustive localization or factual certification.

## 1.0.0-rc1 release candidate

Reviewed the actual v0.9.30 Qwen3 4B Linux benchmark artifact 15899652129: 39/39 screens, 19 built-in and 20 generated answers; no automated safety flags, one length-limited answer. Manual inspection found incorrectly equating evenly spaced contours with flat terrain, an overly absolute line-of-sight claim, overgeneralized seed moisture advice, confusing hand-crank radio wording and missed-contact escalation. Correct selected guide content, add narrow direct routes for contour spacing and text mesh versus voice, preserve list formatting in built-in answers, tighten concise detailed prompts, and flag truncation and selected contradictions. This is not a certified factual review of every chapter or answer. No model or native inference change. Release gates and residual issues are recorded in tests/rc1-readiness.md.

## 1.0.0-rc2 device feedback

RC1 screenshots show completed direct and generated answers on the Pixel (22s first text, 49s total, 5.2 tokens/s decode, 6 prompt / 4 generation threads). User reported needing to close other apps to start the model. RC2 exposes existing PDF zoom controls, adds bounded two-finger zoom with re-render at gesture end, simplifies Android AI settings, hides the web-only system prompt, corrects the obsolete regional map notice, and adds on-demand RAM status and serialized release of our own model engine. The existing cold-load RAM guard is retained and reports measured available memory and its safety estimate. Android does not permit terminating other apps; no task killer, new permissions, model changes, or data migration. Native memory release and physical touch gestures require device verification. Remaining content audit is not complete.

## 1.0.0-rc3 targeted printed-reference and setup audit

RC2.1 signed package and site checks passed (47472787017, 47472787031); user reported all good after the requested device checks. No AI engine or model changes. Correct the wallet cards for water, wound care, foraging, dental emergencies, portable power and fire safety; remove unsupported moss-navigation claim and qualify watch method. Align 6% and 8.25% bleach values with EPA, avoid claiming chlorine odor proves potability. Replace test-ingestion guidance and unsupervised antibiotic advice. Checked EPA emergency disinfection, Poison Control wild plant guidance, ADA dental antibiotics and emergency advice, USFA fire-extinguisher guidance. Cards can grow rather than clip important text; print preview still needs verification. Preserve desktop AI setup for browser edition and expose native instructions on Android; hide explicitly archived British camping-law block in personal edition. Add browser regressions. This is a targeted audit, not a comprehensive review of all diagrams, medical advice, linked books, or legacy materials. Backup and recovery device confirmation, durable map fixture and stable packaging remain outstanding.


## 1.1.1 — Final validation pass, part 1

Baseline 1.1.0: site checks 47854796109, signed Android package 47854796253 and offline model benchmark 47854796296 all passed. Inspected navigation, navigation-no-gps, communications, medical, energy, build-power, vehicles, fishing, smallholding, disasters, prep-bunkers, tools and animal source excerpts. Radio band wavelengths and scientific formula inputs retain SI units. Redirect five direct legacy regional bookmarks in the personal Android edition to the US regions hub, preserving source files and browser edition. Localize chicken-coop illustration dimensions; clarify wind-power coefficient and hydro site example. Add direct legacy-bookmark regression checks. This is a targeted source inspection, not a certification of every paragraph, graphic, external book, or emergency procedure. No new native feature, model, map or storage migration. Device testing and clinical/engineering review remain release gates.


## 1.1.2 — Final validation, part 2

Baseline 1.1.1 signed APK and site checks passed (47857369341, 47857369263). Remove active apartment advice to use a camping stove by an open window; use no-cook supplies instead and keep outdoor-only combustion equipment outside. Update apartment terminology and accessible evacuation planning. Hide legacy content before automatic navigation generation; hide a remaining link into archived botanical illustrations. Add browser regressions for these issues and reference-library overflow at 390, 600, 800 and 1280 CSS pixels. These are simulated browser sizes, not physical Android devices. No model, map, Kiwix or user-data migration. Full content and physical-device audits remain outstanding.


## 1.1.26 — Interactive climate US review

Reviewed the live climate selector after prior static localization. Added a first-position humid subtropical Mid-South card; rewrote all six existing cards to prioritize US regions and safe water, shelter, weather, fire and food readiness. Removed unreliable compass cues, unsupported water-production promises, assumed wild food edibility and blanket ice-safety claims from the cards. Changed Key Edibles to Food Readiness; these are not field identification guides. Legacy botanical illustrations and original attribution remain intact. Sources checked: [NWS Jackson severe weather safety](https://www.weather.gov/jan/severeweathersafety), [CDC hypothermia prevention](https://www.cdc.gov/winter-weather/prevention/), [CDC CO guidance](https://www.cdc.gov/carbon-monoxide/hcp/clinical-guidance/index.html), [NPS Zion safety](https://www.nps.gov/zion/planyourvisit/safety.htm). Added browser coverage for all seven selector options. Climate descriptions are broad regional context, not forecasts or guaranteed local conditions. Search indexes and other chapters were not exhaustively audited in this change; device verification and specialist review remain outstanding.


## 1.1.28 — Interactive US preparedness tools

Corrected printable household plan fields, emergency contacts and readiness ladder. Existing prep-plan storage keys and ladder checkbox indexes are unchanged. Reworked the legacy seasonal-wheel script into broad US readiness reminders rather than legal hunting/fishing dates or a planting calendar; actual mounting on device remains unverified. Updated both guide search indexes for climate profiles and household planning. Checked US Poison Control (https://www.poison.org/contact-us) and NOAA Weather Radio (https://www.weather.gov/cys/nwr). Added browser regression coverage for plan contacts and saved field persistence. No native, PDF content, AI model or library schema change. Full localization, all-index and physical-device review remain outstanding.

## 1.1.35 — Targeted practical skills and offline catalogue review

Reviewed effective displayed practical skills data for UK-specific terminology and contradictory safety notes. Updated four historical hunting/fishing lessons to emphasize hazard recognition, lawful conventional equipment and applicable state/land/waterbody rules. Added four conceptual checklist visuals, not specialist procedural illustrations. Corrected release acceptance and artwork inventory documentation. No comprehensive localization or expert review is claimed. Separate catalogue failure isolation preserves verified search results without trusting stale unverified sources. No storage migration, permissions, model or signing change.

## 1.1.36 — Targeted release-candidate review

Scanned effective practical skills notes and selected vehicles, fishing, communications, disaster and home-preparedness section source lines for common UK-specific terms. The targeted scan did not identify active matching lines in those five sections. This is not an exhaustive full-guide or embedded-publication localization audit. Clarified hunting/fishing instructor guidance and retained 13 specialist steps as text-only pending appropriate verified artwork. Updated acceptance document. Added a four-second local catalogue timeout and disconnected/changed book reporting; independent catalogue availability and contiguous PDF excerpt selection are covered by regression fixtures. No measured native model performance improvement is claimed.

## Build 162 — effective practical-skills terminology review

Recursively scanned displayed skill data (excluding SVG markup) for common UK-specific emergency numbers, agencies, locations and terminology. No matches for the selected word-boundary terms (999, 112, NHS, BBC, Ofcom, DVLA, UK, United Kingdom, Britain, British, metres, centimetres, litres, petrol, torch, kilogrammes, colour, whilst, summarise). This is a targeted terminology scan, not a complete source, embedded publication, regulatory or specialist audit. Reconciled practice materials and safety warnings in the hunting/fishing skills; added two supplementary concept/safety visuals.
