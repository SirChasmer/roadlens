#!/usr/bin/env python3
"""Extract Georgia county polygons from the official Census 2025 boundary ZIP."""
from __future__ import annotations
import argparse, hashlib, json, struct, zipfile
from pathlib import Path

SOURCE = "https://www2.census.gov/geo/tiger/GENZ2025/shp/cb_2025_us_county_500k.zip"
RETRIEVED = "2026-11-30"


def read_dbf(payload: bytes):
    count = struct.unpack_from("<I", payload, 4)[0]
    header_len = struct.unpack_from("<H", payload, 8)[0]
    record_len = struct.unpack_from("<H", payload, 10)[0]
    fields, pos = [], 32
    while payload[pos] != 13:
        d = payload[pos:pos + 32]
        fields.append((d[:11].split(b"\0")[0].decode("ascii"), d[16]))
        pos += 32
    result = []
    for i in range(count):
        row = payload[header_len + i * record_len:header_len + (i + 1) * record_len]
        if not row or row[0:1] == b"*":
            result.append(None)
            continue
        offset, record = 1, {}
        for name, size in fields:
            record[name] = row[offset:offset + size].decode("cp1252").strip()
            offset += size
        result.append(record)
    return result


def read_shapes(payload: bytes):
    pos, shapes = 100, []
    while pos < len(payload):
        if pos + 8 > len(payload):
            break
        content_bytes = struct.unpack_from(">I", payload, pos + 4)[0] * 2
        body = payload[pos + 8:pos + 8 + content_bytes]
        pos += 8 + content_bytes
        shape_type = struct.unpack_from("<I", body, 0)[0]
        if shape_type == 0:
            shapes.append(None)
            continue
        if shape_type != 5:
            raise ValueError(f"Expected Polygon (type 5), found {shape_type}")
        part_count, point_count = struct.unpack_from("<II", body, 36)
        parts = list(struct.unpack_from(f"<{part_count}I", body, 44))
        points_start = 44 + part_count * 4
        points = [struct.unpack_from("<dd", body, points_start + i * 16) for i in range(point_count)]
        rings = []
        for idx, begin in enumerate(parts):
            end = parts[idx + 1] if idx + 1 < part_count else point_count
            ring = [[round(lon, 5), round(lat, 5)] for lon, lat in points[begin:end]]
            if ring and ring[0] != ring[-1]:
                ring.append(ring[0])
            rings.append(ring)
        shapes.append(rings)
    return shapes


def main():
    root = Path(__file__).resolve().parents[1]
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=root)
    args = parser.parse_args()
    root = args.root.resolve()
    raw = root / "data/raw/geography/cb_2025_us_county_500k.zip"
    with zipfile.ZipFile(raw) as archive:
        bad = archive.testzip()
        if bad:
            raise ValueError(f"Corrupt ZIP member: {bad}")
        dbf = read_dbf(archive.read("cb_2025_us_county_500k.dbf"))
        shapes = read_shapes(archive.read("cb_2025_us_county_500k.shp"))
    if len(dbf) != len(shapes):
        raise ValueError("DBF and SHP record counts do not align")
    features = []
    for row, rings in zip(dbf, shapes):
        if row is None or row["STATEFP"] != "13" or rings is None:
            continue
        polygons = []
        # Polygon ring orientation in the Census shapefile follows the Esri
        # convention; group each exterior ring with any following interior rings.
        polygon = []
        for ring in rings:
            if not ring:
                continue
            area = sum(ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1] for i in range(len(ring) - 1))
            if polygon and area < 0:
                polygons.append(polygon)
                polygon = []
            polygon.append(ring)
        if polygon:
            polygons.append(polygon)
        coordinates = polygons[0] if len(polygons) == 1 else polygons
        geometry_type = "Polygon" if len(polygons) == 1 else "MultiPolygon"
        features.append({
            "type": "Feature",
            "properties": {"GEOID": row["GEOID"], "NAME": row["NAME"], "STATEFP": row["STATEFP"], "COUNTYFP": row["COUNTYFP"]},
            "geometry": {"type": geometry_type, "coordinates": coordinates},
        })
    features.sort(key=lambda f: f["properties"]["GEOID"])
    if len(features) != 159 or len({f["properties"]["GEOID"] for f in features}) != 159:
        raise ValueError(f"Expected 159 unique Georgia counties, found {len(features)}")
    output = root / "public/geo/georgia-counties.geojson"
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps({"type": "FeatureCollection", "features": features}, separators=(",", ":")), encoding="utf-8")
    digest = hashlib.sha256(raw.read_bytes()).hexdigest()
    manifest = {
        "source": "U.S. Census Bureau 2025 Cartographic Boundary File, counties, 1:500,000",
        "url": SOURCE,
        "file": "data/raw/geography/cb_2025_us_county_500k.zip",
        "sha256": digest,
        "retrieved": RETRIEVED,
        "feature_count": len(features),
        "output": "public/geo/georgia-counties.geojson",
        "notes": "Georgia state FIPS 13 features only; 5-decimal coordinate rounding; Census generalization retained. Source shapefile coordinates are NAD83 longitude/latitude and are used for visualization.",
    }
    (root / "data/raw/geography/source-manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"features": len(features), "output_bytes": output.stat().st_size, "sha256": digest}))


if __name__ == "__main__":
    main()
