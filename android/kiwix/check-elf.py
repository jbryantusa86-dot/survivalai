#!/usr/bin/env python3
"""Check ARM64 ELF load segments and required shared libraries before packaging."""
import pathlib
import re
import subprocess
import sys

tool, directory = sys.argv[1:]
paths = sorted(pathlib.Path(directory).glob("*.so"))
names = {p.name for p in paths}
expected = {"liblastlight_zim.so", "libzim.so", "libc++_shared.so", "liblastlight_llama.so"}
assert names == expected, names
system = {"libc.so", "libm.so", "libdl.so", "liblog.so", "libz.so",
          "libandroid.so", "libatomic.so"}
for p in paths:
    text = subprocess.check_output([tool, "-h", "-l", "-d", str(p)], text=True)
    assert re.search(r"Machine:\s+AArch64", text), p
    loads = [line.split() for line in text.splitlines() if line.strip().startswith("LOAD ")]
    assert loads, p
    for row in loads:
        offset, address, alignment = int(row[1], 16), int(row[2], 16), int(row[-1], 16)
        assert alignment >= 16384 and offset % 16384 == address % 16384, (p.name, row)
    needed = set(re.findall(r"Shared library: \[([^\]]+)\]", text))
    assert needed <= names | system, (p.name, needed - names - system)
    print(p.name, "ARM64 / 16 KiB ELF / dependencies OK", sorted(needed))
