# Last Light native Kiwix feasibility

This branch is isolated from the device-confirmed PDF baseline and does not publish an APK. The first milestone builds upstream libzim for Android ARM64 and compiles a small probe against the public file-descriptor archive API. It does not copy private Jurassic Reference source or credentials. It uses a pinned public kiwix-build revision and an NDK version previously used for Android native development. No AI or Windows changes.

## Acceptance gates

- Build the native ARM64 library and validate the descriptor API.
- Review upstream libzim and dependency licensing, include required notices and corresponding source before distributing any combined APK.
- Validate Storage Access Framework descriptors (including providers with nonzero offsets and large files), file length, descriptor ownership and 16 KiB Android page compatibility; compile success alone is insufficient.
- Add native read-only ZIM library with persistent document grants and metadata, not copies.
- Render archive articles in an isolated viewer that cannot call the privileged PDF bridge or access external network URLs; validate archive paths and MIME types.
- Implement article navigation and indexed title/full-text search; keep a bounded set of open archives and restore the last article.
- Test a real WikiMed ZIM and food preparation archive, app restart, airplane mode, SD/USB storage where supported, and an update signed with the same personal key.
- Only merge into offline-library-development after regression checks and device confirmation. Windows remains later, and AI stays last.

The first check deliberately does not claim a usable reader, native SAF compatibility, or distribution readiness.
