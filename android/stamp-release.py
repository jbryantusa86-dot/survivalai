#!/usr/bin/env python3
"""Stamp personal-edition version labels in staged APK HTML only."""
import pathlib
import re
import sys
import xml.etree.ElementTree as ET

manifest = ET.parse(sys.argv[1]).getroot()
ns = "{http://schemas.android.com/apk/res/android}"
version = manifest.attrib[ns + "versionName"]
code = manifest.attrib[ns + "versionCode"]
if not re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+(?:[-a-zA-Z0-9.]+)?", version) or not code.isdecimal():
    raise ValueError("Invalid Android release version")
site = pathlib.Path(sys.argv[2])
labels = {
    "index.html": [("home", "Personal US Edition"), ("footer", "Last Light · Personal US Edition")],
    "about.html": [("about", "Personal US Offline Edition")],
}
for filename, targets in labels.items():
    path = site / filename
    html = path.read_text(encoding="utf-8")
    for marker, label in targets:
        old = f'data-personal-text="{label}" data-personal-build="{marker}"'
        new = f'data-personal-text="{label} · v{version} (Build {code})" data-personal-build="{marker}"'
        if html.count(old) != 1:
            raise ValueError(f"Missing or duplicated release label: {filename} / {marker}")
        html = html.replace(old, new)
    path.write_text(html, encoding="utf-8")
print(f"Personal edition labels stamped: v{version} (Build {code})")
