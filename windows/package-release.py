"""Create and independently verify the immutable-version Windows release ZIP."""
from __future__ import annotations

import argparse
import hashlib
import json
import re
from pathlib import Path
import zipfile

VERSION = "1.0.0"
FOLDER = f"Last-Light-Windows-{VERSION}"
ZIP_NAME = f"{FOLDER}-x64-portable.zip"
REQUIRED_SMOKE = (
    "PASS: local Windows shell",
    "PASS: real GGUF inference across all three reference sources",
    "PASS: configuration backup export",
)


def digest(stream) -> str:
    h = hashlib.sha256()
    for block in iter(lambda: stream.read(1024 * 1024), b""):
        h.update(block)
    return h.hexdigest()


def file_digest(file: Path) -> str:
    with file.open("rb") as stream:
        return digest(stream)


def package(folder: Path, output: Path, source: str) -> Path:
    folder = folder.resolve(strict=True)
    output = output.resolve()
    if folder.name != FOLDER or not re.fullmatch(r"[0-9a-f]{40}", source):
        raise ValueError("Invalid folder/version or source commit")
    if output == folder or folder in output.parents:
        raise ValueError("Release staging must be outside the package")
    meta = json.loads((folder / "resources/app/package.json").read_text(encoding="utf-8-sig"))
    if meta.get("version") != VERSION:
        raise ValueError("Application version mismatch")
    if f"source {source}" not in (folder / "BUILD-INFO.txt").read_text(encoding="utf-8-sig"):
        raise ValueError("Build provenance mismatch")
    smoke = (folder / "SMOKE-TEST.txt").read_text(encoding="utf-8-sig")
    if not all(any(line.startswith(marker) for line in smoke.splitlines()) for marker in REQUIRED_SMOKE):
        raise ValueError("Required smoke-test evidence missing")
    if not (folder / "Last Light Survival.exe").is_file():
        raise ValueError("Windows executable missing")

    # The release must contain exactly the tested, checksummed files. No Data
    # directory, original references, test model or untracked generated files.
    files = {}
    for p in folder.rglob("*"):
        if p.is_symlink():
            raise ValueError(f"Unexpected symlink: {p.name}")
        rel = p.relative_to(folder).as_posix()
        if rel.split("/")[0].lower() == "data" or p.suffix.lower() in {".gguf", ".zim"}:
            raise ValueError(f"Unexpected personal data or fixture: {rel}")
        if p.is_file():
            files[rel] = p

    manifest = {}
    for line in (folder / "SHA256SUMS.txt").read_text(encoding="utf-8-sig").splitlines():
        m = re.fullmatch(r"([a-f0-9]{64})  (.+)", line)
        if not m or m[2] in manifest:
            raise ValueError("Malformed or duplicate checksum entry")
        manifest[m[2]] = m[1]
    if set(manifest) != set(files) - {"SHA256SUMS.txt"}:
        raise ValueError("Package file list differs from checksums")
    for rel, expected in manifest.items():
        if file_digest(files[rel]) != expected:
            raise ValueError(f"Package checksum mismatch: {rel}")
    expected_all = {**manifest, "SHA256SUMS.txt": file_digest(files["SHA256SUMS.txt"])}

    output.mkdir(parents=True, exist_ok=True)
    dest = output / ZIP_NAME
    checksum = output / (ZIP_NAME + ".sha256")
    if dest.exists() or checksum.exists():
        raise FileExistsError("Release staging files already exist")
    try:
        with zipfile.ZipFile(dest, "x", compression=zipfile.ZIP_DEFLATED, compresslevel=6, allowZip64=True) as zf:
            for rel in sorted(files):
                zf.write(files[rel], f"{FOLDER}/{rel}")
        # Verify every compressed member's decompressed bytes against the
        # manifest, not just the ZIP central-directory listing.
        with zipfile.ZipFile(dest, "r") as zf:
            names = zf.namelist()
            if len(names) != len(expected_all) or set(names) != {f"{FOLDER}/{r}" for r in expected_all}:
                raise ValueError("Archive membership mismatch")
            for rel, expected in expected_all.items():
                with zf.open(f"{FOLDER}/{rel}") as member:
                    if digest(member) != expected:
                        raise ValueError(f"Archived file checksum mismatch: {rel}")
        outer = file_digest(dest)
        with checksum.open("x", encoding="ascii", newline="\n") as f:
            f.write(f"{outer}  {ZIP_NAME}\n")
        print(f"PASS: verified release ZIP ({len(files)} files, {dest.stat().st_size} bytes), SHA256 {outer}")
        return dest
    except Exception:
        dest.unlink(missing_ok=True)
        checksum.unlink(missing_ok=True)
        raise


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--folder", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--source", required=True)
    args = parser.parse_args()
    package(args.folder, args.output, args.source)
