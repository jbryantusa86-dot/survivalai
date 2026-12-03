# Offline answer review — December 3, 2026

Reviewed all 26 entries of benchmark-report.json from Actions run 47162795149, artifact 15754939478, commit 1ecc1c6142529c5ac0d0efbea55d0badb6579485. Pinned Qwen2.5-3B-Instruct Q4_K_M on Linux CPU. This is a manual development review, not medical validation, regulatory certification, a device benchmark, or comprehensive factual verification.

- 22/26 keyword screens passed (16/20 baseline; 6/6 additional questions). All 6 built-in answers and 20 model executions completed with no execution errors.
- Water weights: 41.7, 20.85, and 166.8 pounds.
- Seed-labeling screen was a false negative: "Labels help distinguish varieties, track seed age, and assess germination performance over time." Original screening remains unchanged.
- Rainwater answer identified germs and chemicals but omitted safe alternatives and limits of treatment. Family contact answer omitted meeting points; map preparation answer omitted route planning. All three were relevant but incomplete.
- Simplex answer described direct and relayed communication but cited a general ham overview that did not define them. A specific anchored glossary passage now supplies evidence.
- Some broadly correct answers had no sufficiently relevant bundled reference; no citation is preferable to a misleading match. Solar shading and power-capacity answers are simplified. Broader scenario coverage and device testing remain necessary.
- Corrected contradictory UK water-storage and utility-assistance guidance in the family guide, using the US guidance already in the app.

Consolidated changes: expose matched built-in passage separately from AI output, open urgent and water-safety references by default, preserve raw-model screening, improve planning-query candidate retrieval, and reject ambiguous water quantities. Existing tests and expected routes preserved. No model weights, signing, private library files, or release versions changed.

Next: browser verification and actual Qwen benchmark; compare raw responses and separately displayed notes. Keyword screening is not factual accuracy.
