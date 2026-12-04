# Android 0.9.20 prompt performance preview

- Faster prompt (up to 6 prefill / 4 generation threads) is the default for new or invalid UI settings; saved valid choices remain unchanged. Existing native fallback stays balanced.
- Stable safety instructions precede variable answer-length and evidence text, enabling longer exact-token prefix reuse between concise and detailed requests. All previous instructions and reference content remain; no cache is persisted.
- No model, quantization, answer budget, reference routing, screen-awake policy, signing, or permissions changed.
- Browser regression tests verify the new default, selectable profiles, native forwarding, and the shared safety prefix. Real model benchmark still required; no speed guarantee.

Device comparison: retain Qwen3 4B Q4_K_M, airplane mode and keep-awake. Record first text, total, load, prompt, generation, cache reused/total, prefill rate and CPU profile. Compare cold launches on the same question and warm successive distinct questions with different answer length settings. Keep Faster prompt and Balanced comparisons separate; watch heat and battery. Prior observed Faster prompt: first 21s / prompt 17.3s / total 46s, vs Balanced 30s / 26.5s / 71s on earlier active-screen test. Different question results are not direct comparisons.
