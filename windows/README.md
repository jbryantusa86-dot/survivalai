# Last Light Survival — Windows 0.3.0 portable preview

Windows 10/11 x64 companion. Shared site baseline: Android Build 162 (1.1.43), commit 0f0514e6d40e2aa9fd3144d17b7403a1ea1a577c. Windows-specific shell remains separate; no change to Android branch. This is a preview pending this version's Windows executable smoke tests and owner acceptance.

Extract the whole ZIP to a writable folder on the computer or external SSD. Run Last Light Survival.exe; keep DLLs, resources and locales beside it. Verify source and SHA256SUMS.txt if SmartScreen appears. No separate browser, Python, Ollama or admin installation required. Close the app before disconnecting the drive. Data beside the executable retains settings, bookmarks and optional browser-saved copies; back up Data and original references separately.

Included: current local guide, US-oriented references, search index, 36 skills with 196/204 step-associated visuals (including conceptual safety aids), updated wallet and emergency print layouts, calculators, local PDF reader with scrolling, zoom, bookmarks, and Light/Dark/Red Night modes. Ctrl+O opens the PDF reader; use its menu to choose a local original. Browser print action is tested; actual printer/Save as PDF needs device verification. No full professional content audit.

Open Offline Maps from Home or Ctrl+Shift+M. Select a compatible local PMTiles v3 Protomaps vector or PNG/JPEG/WebP raster archive. The file is read by range without copying, and must be selected again after reopening. A synthetic raster file is exercised in CI; real regional vector maps need device testing. Maps are not bundled; no GPS or routing.

Not implemented: native Windows Kiwix, folder linking/indexing, integrated GGUF inference, Android recovery import or GPS. Unsupported links are marked or blocked. Renderer isolation and offline protocol restrictions remain. Windows package is unsigned; verify hashes and source. ARM Windows not included. CI requests 14-day artifact retention. Do not delete the Android package or original references.
