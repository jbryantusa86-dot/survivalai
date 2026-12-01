# Last Light Kiwix native preview

This experimental combined Android package links openZIM libzim (GPL v2 or later) and Xapian (GPL v2 or later). The combined executable is offered under GPL v2 or later; existing MIT-licensed code retains its MIT notices, and separately identifiable guide content and third-party works retain their original content licenses. No ZIM books are bundled. Original Last Light author: Josh Ham / Ham Tech Automation. Modifications: native Android reader, persistent file links, indexed search and packaging.

The review artifact pairs the APK with a matching corresponding-source archive containing the project, build scripts and exact upstream dependency trees used in the build. Refer to upstream COPYING/LICENSE/NOTICE files in those trees for full terms and copyright notices. Build toolchain: pinned kiwix-build revision 2515f4dfd18d3b1102bdf26c307afc26bc56c9c4; Android NDK r23c dependency build, NDK r28 JNI and C++ runtime (28.0.12433566). Android system SDK/NDK tools are available from https://developer.android.com/ndk/downloads. Upstream projects: https://github.com/openzim/libzim and https://github.com/kiwix/kiwix-build. Source and notice review is required before treating the APK as a public release.

No warranty. This is a device-test preview, not a validated emergency reference release.

Local libzim modification in 0.5.1: Android SAF descriptor duplication and Xapian direct-access fix, applied by android/kiwix/patch-saf-descriptors.py. The matching source archive contains the modified upstream source.
