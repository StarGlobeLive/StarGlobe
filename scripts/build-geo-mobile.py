#!/usr/bin/env python3
"""Build the mobile globe line texture and label tables from Natural Earth (public domain).

Inputs (download from https://github.com/nvkelso/natural-earth-vector, geojson folder) in /tmp/ne:
  ne_50m_coastline, ne_50m_admin_0_boundary_lines_land, ne_50m_admin_1_states_provinces_lines,
  ne_50m_rivers_lake_centerlines, ne_50m_admin_0_countries, ne_50m_geography_marine_polys
Outputs:
  apps/mobile/assets/textures/geo.png   RGB 4096x2048: R borders (states dimmer), G coastline, B rivers
  apps/mobile/src/globe/geo-labels.ts   country / sea / river label tables
"""
from __future__ import annotations

import json
import math
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
NE = Path("/tmp/ne")
TEX_OUT = ROOT / "apps" / "mobile" / "assets" / "textures" / "geo.png"
LABEL_OUT = ROOT / "apps" / "mobile" / "src" / "globe" / "geo-labels.ts"
W, H = 4096, 2048
SS = 2


def load(name: str) -> dict:
    return json.loads((NE / f"{name}.geojson").read_text())


def lines_of(geometry):
    if not geometry:
        return
    t = geometry["type"]
    c = geometry["coordinates"]
    if t == "LineString":
        yield c
    elif t == "MultiLineString":
        yield from c
    elif t == "Polygon":
        yield from c
    elif t == "MultiPolygon":
        for poly in c:
            yield from poly


def split_dateline(line):
    parts = [[line[0]]]
    for prev, cur in zip(line, line[1:]):
        if abs(prev[0] - cur[0]) > 180:
            parts.append([cur])
        else:
            parts[-1].append(cur)
    return [p for p in parts if len(p) >= 2]


def draw_layer(draw, features, value, width, keep=lambda p: True):
    for feature in features:
        if not keep(feature["properties"]):
            continue
        for line in lines_of(feature["geometry"]):
            for part in split_dateline(line):
                pts = [((p[0] + 180) / 360 * (W * SS - 1), (90 - p[1]) / 180 * (H * SS - 1)) for p in part]
                draw.line(pts, fill=value, width=width, joint="curve")


def layer(features, value, width, keep=lambda p: True):
    img = Image.new("L", (W * SS, H * SS), 0)
    draw_layer(ImageDraw.Draw(img), features, value, width, keep)
    return img


def build_texture():
    coast = layer(load("ne_50m_coastline")["features"], 255, 3)
    borders = layer(load("ne_50m_admin_0_boundary_lines_land")["features"], 255, 3)
    states = layer(load("ne_50m_admin_1_states_provinces_lines")["features"], 105, 2,
                   keep=lambda p: p.get("adm0_a3") in ("USA", "CAN", "AUS", "BRA", "CHN", "IND", "RUS"))
    borders = Image.composite(borders, states, borders.point(lambda v: 255 if v else 0))
    rivers = layer(load("ne_50m_rivers_lake_centerlines")["features"], 255, 2,
                   keep=lambda p: p["featurecla"] == "River" and p["scalerank"] <= 5)
    size = (W, H)
    img = Image.merge("RGB", (
        borders.resize(size, Image.LANCZOS),
        coast.resize(size, Image.LANCZOS),
        rivers.resize(size, Image.LANCZOS),
    ))
    TEX_OUT.parent.mkdir(parents=True, exist_ok=True)
    img.save(TEX_OUT, "PNG", optimize=True)
    print("geo.png", TEX_OUT.stat().st_size)


BASE_COUNTRIES = {
    "United States of America", "Canada", "Brazil", "Russia", "China", "India", "Australia", "Argentina", "Mexico",
    "Algeria", "Kazakhstan", "Saudi Arabia", "Indonesia", "Dem. Rep. Congo", "Egypt", "South Africa", "Libya",
    "Iran", "Peru", "Colombia", "Nigeria", "Mongolia", "France", "Turkey", "Japan", "Greenland", "Chile",
    "Ethiopia", "Sudan", "Spain", "United Kingdom",
}

SHORT = {
    "United States of America": "United States",
    "Dem. Rep. Congo": "DR Congo",
    "Central African Rep.": "Central African Rep.",
    "Dominican Rep.": "Dominican Rep.",
    "Bosnia and Herz.": "Bosnia & Herz.",
    "Czechia": "Czechia",
    "Russian Federation": "Russia",
}


def build_labels():
    out_c = []
    for f in load("ne_50m_admin_0_countries")["features"]:
        p = f["properties"]
        name = p["NAME"]
        name = SHORT.get(name, name)
        if p.get("LABEL_X") is None:
            continue
        rank = 1 if p["NAME"] in BASE_COUNTRIES else min(5, max(2, round(float(p.get("MIN_LABEL") or 5))))
        out_c.append([name, round(float(p["LABEL_Y"]), 1), round(float(p["LABEL_X"]), 1), rank])
    out_c.sort(key=lambda r: (r[3], r[0]))

    manual = {
        "North Atlantic Ocean": (28, -42), "South Atlantic Ocean": (-22, -14),
        "North Pacific Ocean": (28, -150), "South Pacific Ocean": (-25, -125),
        "INDIAN OCEAN": (-14, 78), "Indian Ocean": (-14, 78),
        "SOUTHERN OCEAN": (-62, 100), "Arctic Ocean": (82, 170),
        "Mediterranean Sea": (34.5, 18), "Caribbean Sea": (15, -75.5),
        "Gulf of Mexico": (24.5, -90), "Hudson Bay": (60.5, -85), "Black Sea": (43.3, 34.5),
        "Arabian Sea": (14.5, 65), "Bay of Bengal": (14, 88), "South China Sea": (12, 114),
        "Caspian Sea": (41.5, 50.5), "Red Sea": (21, 38), "Persian Gulf": (27, 51.5),
        "Bering Sea": (58, -176), "Gulf of Guinea": (1.5, 2),
    }
    out_s = []
    for f in load("ne_50m_geography_marine_polys")["features"]:
        p = f["properties"]
        name = ((p.get("name") if p.get("featurecla") == "ocean" else (p.get("name_en") or p.get("name"))) or "").strip()
        if not name:
            continue
        name = name.title() if name.isupper() else name
        key = p.get("name")
        pos = manual.get(key) or manual.get(name)
        if pos is None:
            g = f["geometry"]
            polys = g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]
            best = max(polys, key=lambda poly: len(poly[0]))
            ring = best[0]
            lons = [pt[0] for pt in ring]
            wrap = max(lons) - min(lons) > 180
            xs = [pt[0] + 360 if wrap and pt[0] < 0 else pt[0] for pt in ring]
            ys = [pt[1] for pt in ring]
            area = cx = cy = 0.0
            for i in range(len(ring) - 1):
                cr = xs[i] * ys[i + 1] - xs[i + 1] * ys[i]
                area += cr
                cx += (xs[i] + xs[i + 1]) * cr
                cy += (ys[i] + ys[i + 1]) * cr
            if abs(area) < 1e-9:
                continue
            cx, cy = cx / (3 * area), cy / (3 * area)
            if cx > 180:
                cx -= 360
            pos = (cy, cx)
        if p.get("featurecla") not in ("ocean", "sea", "gulf", "bay", "strait", "channel", "sound"):
            continue
        kind = 0 if p.get("featurecla") == "ocean" else 1
        rank = int(p.get("scalerank") or 2)
        out_s.append([name, round(pos[0], 1), round(pos[1], 1), kind, rank])

    wanted = {
        "Amazonas": ("Amazon", 1), "Mississippi": ("Mississippi", 1), "Missouri": ("Missouri", 3), "Nile": ("Nile", 1),
        "Yangtze": ("Yangtze", 1), "Lena": ("Lena", 2), "Congo": ("Congo", 1), "Mekong": ("Mekong", 2),
        "Danube": ("Danube", 2), "Volga": ("Volga", 1), "Ob": ("Ob", 2), "Paraná": ("Paraná", 2),
        "Brahmaputra": ("Brahmaputra", 3), "Ganges": ("Ganges", 2), "Indus": ("Indus", 2), "Yenisey": ("Yenisey", 2),
        "Amur": ("Amur", 3), "Mackenzie": ("Mackenzie", 3), "Niger": ("Niger", 2), "Zambezi": ("Zambezi", 3),
        "Orinoco": ("Orinoco", 3), "St. Lawrence": ("St. Lawrence", 3), "Euphrates": ("Euphrates", 3),
        "Tigris": ("Tigris", 3), "Murray": ("Murray", 3), "Huang": ("Yellow River", 2), "Irtysh": ("Irtysh", 4),
        "Columbia": ("Columbia", 4), "Yukon": ("Yukon", 3), "Rio Grande": ("Rio Grande", 3), "Rhine": ("Rhine", 4),
        "Dnipro": ("Dnipro", 3), "Ural": ("Ural", 4), "Orange": ("Orange", 4), "São  Francisco": ("São Francisco", 3),
        "Madeira": ("Madeira", 3), "Ayeyarwady": ("Irrawaddy", 3), "Salween": ("Salween", 4), "Magdalena": ("Magdalena", 4),
        "Kolyma": ("Kolyma", 4), "Tocantins": ("Tocantins", 4), "Ohio": ("Ohio", 4), "Syr Darya": ("Syr Darya", 4),
        "Amu  Darya": ("Amu Darya", 4), "Godävari": ("Godavari", 4), "Volta": ("Volta", 5),
    }
    best_river = {}
    for f in load("ne_50m_rivers_lake_centerlines")["features"]:
        p = f["properties"]
        if p["featurecla"] != "River" or p.get("name") not in wanted:
            continue
        name, rank = wanted[p["name"]]
        for line in lines_of(f["geometry"]):
            if len(line) < 3:
                continue
            length = sum(math.hypot(b[0] - a[0], b[1] - a[1]) for a, b in zip(line, line[1:]))
            half, acc = length / 2, 0.0
            mid = line[len(line) // 2]
            for a, b in zip(line, line[1:]):
                seg = math.hypot(b[0] - a[0], b[1] - a[1])
                if acc + seg >= half and seg > 0:
                    t = (half - acc) / seg
                    mid = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
                    break
                acc += seg
            cur = best_river.get(name)
            if cur is None or length > cur[0]:
                best_river[name] = (length, [name, round(mid[1], 1), round(mid[0], 1), rank])
    out_r = sorted((v[1] for v in best_river.values()), key=lambda r: (r[3], r[0]))

    ts = (
        "// Generated by scripts/build-geo-mobile.py from Natural Earth (public domain). Do not edit.\n"
        "// Rows are [name, lat, lon, rank] (seas: [name, lat, lon, kind 0=ocean 1=sea, rank]).\n"
        f"export const COUNTRY_LABELS: [string, number, number, number][] = {json.dumps(out_c, ensure_ascii=False, separators=(',', ':'))};\n"
        f"export const SEA_LABELS: [string, number, number, number, number][] = {json.dumps(out_s, ensure_ascii=False, separators=(',', ':'))};\n"
        f"export const RIVER_LABELS: [string, number, number, number][] = {json.dumps(out_r, ensure_ascii=False, separators=(',', ':'))};\n"
    )
    LABEL_OUT.write_text(ts)
    print("labels", len(out_c), len(out_s), len(out_r), LABEL_OUT.stat().st_size)
    print([r[0] for r in out_r][:40])
    print(sum(1 for r in out_c if r[3] <= 2), "major countries rank<=2")


if __name__ == "__main__":
    build_texture()
    build_labels()
