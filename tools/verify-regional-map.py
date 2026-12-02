#!/usr/bin/env python3
"""Validate regional PMTiles header, archive sections and basemap layer metadata."""
import gzip
import json
import pathlib
import struct
import sys

p = pathlib.Path(sys.argv[1])
target = tuple(map(float, sys.argv[2].split(",")))
zoom = int(sys.argv[3])
size = p.stat().st_size
with p.open("rb") as f:
    h = f.read(127)
    assert len(h) == 127 and h[:8] == b"PMTiles\x03", "Not PMTiles v3"
    assert h[99] == 1, "Not an MVT archive"
    assert h[101] == zoom, "Unexpected max zoom"
    for pos in range(8, 57, 16):
        off, length = struct.unpack_from("<QQ", h, pos)
        assert off <= size and length <= size - off, "Archive section out of range"
    root, root_len = struct.unpack_from("<QQ", h, 8)
    assert root >= 127 and root_len and root + root_len <= 16384
    assert struct.unpack_from("<Q", h, 72)[0] > 0, "Empty map"
    bounds = tuple(v / 1e7 for v in struct.unpack_from("<iiii", h, 102))
    assert bounds[0] <= target[0] + 0.1 and bounds[1] <= target[1] + 0.1
    assert bounds[2] >= target[2] - 0.1 and bounds[3] >= target[3] - 0.1
    off, length = struct.unpack_from("<QQ", h, 24)
    assert 0 < length <= 8 * 1024 * 1024, "Unexpected metadata length"
    f.seek(off)
    raw = f.read(length)
    if h[97] == 2:
        raw = gzip.decompress(raw)
    elif h[97] != 1:
        raise ValueError("Unsupported metadata compression")
    meta = json.loads(raw)
    layers = {v["id"] for v in meta.get("vector_layers", [])}
    assert {"roads", "places", "water"} <= layers, "Incompatible basemap layers"
    print(json.dumps({"name": p.name, "bytes": size, "bounds": bounds,
                      "maxzoom": h[101], "layers": sorted(layers)}, indent=2))
