# Last Light Survival — Windows 1.0.0

First permanent Windows x64 portable release, published from the Windows development branch after the Windows executable and package checks pass. Android is not modified by this release.

## Download and run
- Download `Last-Light-Windows-1.0.0-x64-portable.zip` and its accompanying `.sha256` file.
- Verify the ZIP's SHA-256 digest with PowerShell `Get-FileHash -Algorithm SHA256 -LiteralPath .\Last-Light-Windows-1.0.0-x64-portable.zip`.
- Extract the entire ZIP into a writable local folder or portable SSD and run **Last Light Survival.exe**. Keep all DLLs, locales and resources with the executable.
- No separate browser, installer, Python, Ollama, or account is required to use the extracted offline application.

## What's included
- US-oriented reference guide, offline search, practical skills, print tools and personal home.
- Linked PDF library with local rendering, bookmarks, page navigation and three reading modes.
- Linked Kiwix ZIM catalog and isolated local Kiwix reader.
- Linked offline PMTiles raster and supported vector maps.
- CPU-based offline AI with bounded excerpts and clickable references from the built-in guide, selected Kiwix archive or selected PDF. Choose a compatible instruction-tuned GGUF separately.
- Configuration export and journaled recovery, with an automatic pre-restore backup.

## Upgrading from a preview
Close the old application. Export a configuration backup and separately copy the closed `Data` folder and original reference files. Extract 1.0.0 into a new folder; restore the configuration or copy the closed Data folder into the new installation. Preserve the relative layout of reference files if moving them with the application. Do not mix DLLs or runtime files from different versions.

## Verification and limitations
The release gate tests the real Windows executable, linked PDF and ZIM references, map fixtures, locally generated text using a small CPU GGUF, cancellation, restart, and configuration backup/restore. The package has internal file checksums and a separate ZIP checksum. No fixture GGUF or personal data is included.

Windows 10/11 x64 only; the executable is not code-signed. Actual printer output, physical-device performance, large regional vector maps, model compatibility and answer quality still require user acceptance testing. Image-only PDFs need OCR. Maps, external PDFs, ZIMs and AI models are supplied separately. Configuration backups do not contain the original files or browser-saved PDF copies; retain separate complete backups. Offline AI and the guide are reference aids, not professionally validated emergency authorities. Verify important information against reliable references.
