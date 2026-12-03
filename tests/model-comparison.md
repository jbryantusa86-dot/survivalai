# Offline model comparison

The app remains frozen at the accepted development code. This experiment changes benchmark infrastructure only, not Android model links, the APK, model selection, signing, app prompts, built-in routes or private libraries.

On a development-branch push with [model-compare], the benchmark runs all three listed Q4_K_M models as separate jobs on the same runner class. Normal pushes still run the original 3B baseline. The 26-question screen is the default; the existing full-benchmark flag remains available. Each report includes the exact model identifier, SHA-256, file size, captured app prompts and raw answers, completion reason, median response latency and generation rate when reported by llama.cpp, and a separate server resident-memory measurement. Model files are verified against pinned SHA-256 values before use; only reports/logs are retained.

Review paired answers for factual errors, safety omissions, relevance, and grounding; compare identical captured prompts and report any differences. Keyword screening is not factual validation. Distinct hosted CPU runners have variability. Linux RAM and latency are not Android measurements; before selecting a replacement, verify on the Pixel 10 with the existing 4096-token native context, model chat template and greedy sampler, including memory pressure, heating, offline latency and saved library access. No model has been selected for deployment.

Model provenance:
- Baseline: official Qwen2.5-3B-Instruct-GGUF, existing pinned checksum.
- Qwen3-4B-Instruct-2507: official base model, non-thinking variant, Unsloth quantization; https://huggingface.co/unsloth/Qwen3-4B-Instruct-2507-GGUF/blob/892322e1c0d25bf63f43c26df479b666d74e7a1b/Qwen3-4B-Instruct-2507-Q4_K_M.gguf
- Qwen2.5-7B-Instruct: official base model, bartowski quantization; https://huggingface.co/bartowski/Qwen2.5-7B-Instruct-GGUF/blob/cbb359826916fce274d03a9ee3859f400d2b6f1a/Qwen2.5-7B-Instruct-Q4_K_M.gguf
