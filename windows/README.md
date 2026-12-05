# Last Light Survival — Windows 0.1.0 preview

Personal Windows companion to Android v1.0.0. Windows 10/11 x64 is the intended target; ARM Windows is not supported in this milestone. Electron 45.6.1 is pinned and checked at build time. No separate browser, Python, server, Ollama or admin install required for this preview.

Extract the entire ZIP to a writable folder, including DLLs, resources and locales. Double-click Last Light Survival.exe. Keep the folder together. The executable may trigger Windows SmartScreen; verify the source and checksum before deciding whether to run it. A Data folder beside the executable holds Chromium settings/cache. Close the program before moving the folder or disconnecting a drive.

Local US-oriented guide, search, emergency references, calculators and PDF reader. Use Home > Open PDF or Ctrl+O to select a PDF from your drive. Local guide URLs use a bundled-file protocol, not a listening HTTP server. Renderer Node integration is disabled; external navigation, renderer network requests and permission prompts are denied. Inherited content has not been comprehensively reviewed.

Integrated GGUF inference, linked-folder scanning/indexing, ZIM browsing, PMTiles archives, Android recovery import and GPS are NOT implemented yet. Some legacy web-only references remain unavailable in the offline shell. No APK is modified; windows-development is separate. Automated tests use the actual Windows executable and a sample PDF; real computer and external SSD testing remain necessary.

Keep the entire portable ZIP and independent Android release. CI artifacts expire after three days. Do not delete existing reference files. Future Windows library integration will link shared originals rather than copying them.
