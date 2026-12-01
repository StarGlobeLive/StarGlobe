#!/usr/bin/env python3
"""Rasterize Natural Earth borders and emit a compact country file.

Textures and GeoJSON are public domain (Natural Earth / NASA).
"""

from __future__ import annotations

import json
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
GEO_OUT = ROOT / "packages" / "data" / "geo" / "countries.json"
BORDER_OUT = ROOT / "apps" / "web" / "public" / "textures" / "borders.png"
COUNTRIES = Path("/tmp/sg-assets/countries.geojson")
STATES = Path("/tmp/sg-assets/states.geojson")

W, H = 4096, 2048


def project(lon: float, lat: float) -> tuple[float, float]:
    x = (lon + 180.0) / 360.0 * (W - 1)
    y = (90.0 - lat) / 180.0 * (H - 1)
    return x, y


def iter_rings(geometry: dict):
    if not geometry:
        return
    gtype = geometry.get("type")
    coords = geometry.get("coordinates") or []
    if gtype == "Polygon":
        yield from coords
    elif gtype == "MultiPolygon":
        for poly in coords:
            yield from poly
    elif gtype == "LineString":
        yield coords
    elif gtype == "MultiLineString":
        yield from coords


def split_dateline(ring: list) -> list[list[list[float]]]:
    if len(ring) < 2:
        return []
    parts: list[list[list[float]]] = [[ring[0]]]
    for prev, cur in zip(ring, ring[1:]):
        if abs(prev[0] - cur[0]) > 180:
            parts.append([cur])
        else:
            parts[-1].append(cur)
    return [p for p in parts if len(p) >= 2]


def draw_parts(draw: ImageDraw.ImageDraw, geometry: dict, fill: tuple[int, int, int], width: int):
    for ring in iter_rings(geometry):
        for part in split_dateline(ring):
            pts = [project(p[0], p[1]) for p in part]
            if len(pts) >= 2:
                draw.line(pts, fill=fill, width=width, joint="curve")


def compact_countries(fc: dict) -> list[dict]:
    out = []
    for feature in fc["features"]:
        props = feature["properties"]
        name = props.get("NAME") or props.get("ADMIN") or "Unknown"
        iso = props.get("ISO_A2") or props.get("ADM0_A3") or ""
        if iso == "-99":
            iso = props.get("ADM0_A3") or ""
        rings_out = []
        min_lon, min_lat = 180.0, 90.0
        max_lon, max_lat = -180.0, -90.0
        for ring in iter_rings(feature.get("geometry")):
            for part in split_dateline(ring):
                if len(part) < 4:
                    continue
                simplified = []
                for lon, lat, *_ in part:
                    lon = round(float(lon), 2)
                    lat = round(float(lat), 2)
                    if simplified and simplified[-1][0] == lon and simplified[-1][1] == lat:
                        continue
                    simplified.append([lon, lat])
                    min_lon = min(min_lon, lon)
                    max_lon = max(max_lon, lon)
                    min_lat = min(min_lat, lat)
                    max_lat = max(max_lat, lat)
                if len(simplified) >= 4:
                    rings_out.append(simplified)
        if not rings_out:
            continue
        out.append(
            {
                "name": name,
                "iso": iso,
                "bbox": [round(min_lon, 2), round(min_lat, 2), round(max_lon, 2), round(max_lat, 2)],
                "rings": rings_out,
            }
        )
    return out


def main():
    countries = json.loads(COUNTRIES.read_text())
    states = json.loads(STATES.read_text())
    compact = compact_countries(countries)
    GEO_OUT.parent.mkdir(parents=True, exist_ok=True)
    GEO_OUT.write_text(json.dumps(compact, separators=(",", ":")))
    print(f"countries {len(compact)} bytes {GEO_OUT.stat().st_size}")

    img = Image.new("RGB", (W, H), (0, 0, 0))
    draw = ImageDraw.Draw(img)
    for feature in countries["features"]:
        draw_parts(draw, feature.get("geometry"), (255, 0, 0), 3)
    for feature in states["features"]:
        props = feature["properties"]
        if props.get("iso_a2") != "US" and props.get("adm0_a3") != "USA":
            continue
        draw_parts(draw, feature.get("geometry"), (0, 255, 0), 2)
    BORDER_OUT.parent.mkdir(parents=True, exist_ok=True)
    img.save(BORDER_OUT, "PNG", optimize=True)
    print(f"borders {BORDER_OUT.stat().st_size}")


if __name__ == "__main__":
    main()
