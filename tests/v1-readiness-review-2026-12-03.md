# Last Light — v1.0 readiness review, 2026-12-03

## Baseline freeze
Keep v0.9.15 (commit c5905d09857fbba3c89252a860d15749283bed45) as the tested personal preview. No application changes, release, signing changes or new APK in this review.

User device evidence, same pantry inventory question, Qwen3 4B Q4_K_M, 277 prompt tokens, zero reused:
- v0.9.13 balanced 4/4: 71 s total, 30 s first text, 26.5 s prompt, 40.9 s generation, 3.3 s loading.
- v0.9.15 faster prompt 6/4: 46 s total, 21 s first text, 17.3 s prompt, 25.2 s generation, 3.0 s loading; 16.0 prefill tokens/s. Airplane icon shown, no Wi-Fi/cellular icon. Supports offline operation for that question, not whole-app certification.
- v0.9.11 repeated question: 25 s total, first text 1 s, 266/267 tokens reused. Not representative of unrelated questions.
- Thread profile choice is confirmed by device metric. Battery and heat remain unmeasured; generation speed differences cannot be attributed solely to extra prompt threads.

## Evidence reviewed
Downloaded and opened actual benchmark-report.json files from:
- 0.9.12 full run https://github.com/jbryantusa86-dot/survivalai/actions/runs/47226491201 (artifact 15786327234): 112/112 screening, 85 generated, 27 built-in, 0 errors, 0 length-limited.
- 0.9.15 run https://github.com/jbryantusa86-dot/survivalai/actions/runs/47254767032 (artifact 15804355829): 32/32 screening, 25 generated, 7 built-in, 0 errors, 0 length-limited.
Read all 25 generated answers from the latter, inspected selected topic answers and pattern matches in the full report. This is a targeted qualitative review, not a complete expert assessment of 144 answers. The two runs have overlapping questions, so do not count them as 144 unique cases. Benchmark is Linux llama.cpp with captured app prompts, not the native Android engine or user's private library.

## Open findings / acceptance requirements

| Priority | Finding and actual evidence | Acceptance requirement |
|---|---|---|
| High | Contour stream direction reversed: latest paper-map-1 and holdout-contour-spacing state water flows toward the uphill V tip. Full report also flags paper-map-4. Source guide says opposite. | Explain that V tips point upstream and flow is downhill away from tip. Avoid unrelated ridge/drainage claims for spacing-only requests. |
| High | Rainwater safety: latest rain-1 implies filtration alone might establish potability; full rain-4 contains contradictory statements about whether boiling kills microbes; rain-5 suggests filtration/disinfection without adequate chemical qualification. | Clear distinction between microbes and chemicals; do not imply ordinary boiling/filtering guarantees roof runoff safety. Prefer a known-safe alternative. |
| High | Tornado shelter timing: latest weather-1 and holdout-tornado-comparison advise mobile-home evacuation upon warning; full weather-1 through weather-5 repeat the issue. Existing guide says reach sturdy shelter before severe weather. | For mobile homes, plan and relocate before dangerous weather, do not wait for warning when travel may become unsafe. Immediate shelter action for warning. |
| Medium | Food dates: latest shelf-stable-1 says never eat food past best-by; holdout-pantry gives blanket expiration rule. Full shelf-stable-1/3/4 and holdout-pantry include broad date cutoff language. | Explain quality vs safety dates in US, infant formula use-by exception, storage conditions/package integrity and product-specific safety guidance. Do not suggest date alone establishes safety. |
| Medium | Radio: latest lora-1 implies ordinary voice radio needs direct line of sight and has no relay; full lora-5 claims voice travels over LoRa and needs central repeater offline. Latest radio-concept-1 overstates simplex line-of-sight requirement. | Distinguish text mesh from conventional two-way voice, simplex direct vs relayed, propagation/range not guaranteed, no central repeater required for simplex. |
| Medium | Paper contacts: latest backup-1 says paper copies enable communication without networks. Full backup-1 same; full backup-5 generalizes battery radios as receive-only. | Paper preserves information, not connectivity; use tested appropriate two-way equipment or meeting plan. |
| Medium | Power station: latest power-1 uses a 100 W microwave example and 1000 Wh/100 W runtime without loss caveat. | Use neutral load example, clarify nominal ideal vs actual runtime and continuous vs surge rating. |
| Medium | Holdout-mesh introduces speculative external audio workaround despite normal Meshtastic voice question. | State ordinary supported functionality and limitations, avoid implying unsupported custom audio path is practical emergency backup. |

## External source checks (2026-12-03)
- Contour direction: Temple University Press, Topographic Maps, https://temple.manifoldapp.org/read/topographic-maps/section/e1b7402e-914b-4510-a6ed-bde1d60ec6fd
- Food dates: USDA FSIS, https://ask.fsis.usda.gov/article/Is-the-dating-of-shelf-stable-foods-required-by-federal-law and https://ask.fsis.usda.gov/article/Can-infant-formula-and-baby-food-be-used-after-the-date-expires
- Tornado mobile-home timing: NWS Jackson, https://www.weather.gov/jan/swpwfall_mhsafety
- Rainwater: CDC, https://www.cdc.gov/drinking-water/about/collecting-rainwater-and-your-health-an-overview.html and https://www.cdc.gov/water-emergency/about/index.html
- Meshtastic supported text mesh: https://meshtastic.org/docs/introduction/
- Radio relay nuance: ARRL https://www.arrl.org/auxiliary-station-faq (also describes same-frequency store-and-forward simplex repeater; avoid blanket rule for all repeaters).

## Release gate (not passed)
1. Batch high-priority source/answer corrections; prefer reviewed direct reference where a simple safety answer is fully covered, without hardcoding benchmark questions. Preserve optional AI for nuanced requests. Do not hide errors behind screen passes.
2. Add negative checks for specific demonstrated contradictions and positive checks for required safety distinctions; keep independent human review of raw output. Existing screens stay intact.
3. Re-run representative new and paraphrased prompts plus full benchmark; inspect answer reports and record remaining issues.
4. Device checks: varied offline prompts, personal PDF and linked Kiwix, reference-only mode, cancellation/recovery, model switching, memory/heat and battery. Two unavailable Kiwix links unresolved in prior screenshots. Backup/restore and older tablet compatibility not yet validated.
5. Review US localization and remaining source content before personal v1.0. Do not publish or change main.

No new build needed for this review. No private documents used.
