"""Build StarGlobe's high-res textures (Dec 2026 "8K" pass).

Sources (public domain; credit NASA Earth Observatory / Reto Stockli, Natural Earth):
  /tmp/tex8/world.200406.3x21600x10800.jpg            BMNG June 2004 base (assets.science.nasa.gov .../bmng-base/june/)
  /tmp/tex8/world.topo.bathy.200406.3x21600x10800.jpg BMNG June 2004 topo + bathymetry (.../bmng-topography-bathymetry/june/)
  /tmp/tex8/cloud_combined_8192.tif                   Blue Marble clouds (Visible Earth 57747; NASA original, SHA-256 d137775d...)
  /tmp/tex8/ne/ne_10m_*.geojson                       Natural Earth 1:10m vectors (github.com/nvkelso/natural-earth-vector)
Outputs (in <out>): earth-8k.jpg 8192x4096, clouds.jpg 4096x2048, geo-8k.png 8192x4096 (R borders, G coast, B rivers).
"""
import json, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

Image.MAX_IMAGE_PIXELS = None
SRC = "/tmp/tex8"
OUT = sys.argv[1] if len(sys.argv) > 1 else "/workspace/starglobe-x/r9"
os.makedirs(OUT, exist_ok=True)
W, H = 8192, 4096


def ne(name):
    return json.load(open(f"{SRC}/ne/{name}.geojson"))["features"]


def lines_of(g):
    if not g:
        return
    t, c = g["type"], g["coordinates"]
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
    for a, b in zip(line, line[1:]):
        if abs(a[0] - b[0]) > 180:
            parts.append([b])
        else:
            parts[-1].append(b)
    return [p for p in parts if len(p) >= 2]


def pts(part, w, h):
    return [((p[0] + 180) / 360 * (w - 1), (90 - p[1]) / 180 * (h - 1)) for p in part]


def line_layer(features, value, width, keep=lambda p: True, ss=2):
    img = Image.new("L", (W * ss, H * ss), 0)
    d = ImageDraw.Draw(img)
    for f in features:
        if not keep(f["properties"]):
            continue
        for line in lines_of(f["geometry"]):
            for part in split_dateline(line):
                d.line(pts(part, W * ss, H * ss), fill=value, width=width, joint="curve")
    return img.resize((W, H), Image.LANCZOS)


def land_mask():
    img = Image.new("L", (W * 2, H * 2), 0)
    d = ImageDraw.Draw(img)
    for f in ne("ne_10m_land"):
        g = f["geometry"]
        polys = g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]
        for poly in polys:
            for i, ring in enumerate(poly):
                if len(ring) < 3:
                    continue
                d.polygon(pts(ring, W * 2, H * 2), fill=0 if i else 255)
    return img.resize((W, H), Image.LANCZOS).filter(ImageFilter.GaussianBlur(0.7))


def main():
    # Geo lines: R borders (+ dimmer states for big countries), G coastline, B major rivers.
    coast = line_layer(ne("ne_10m_coastline"), 255, 3)
    borders = line_layer(ne("ne_10m_admin_0_boundary_lines_land"), 255, 3)
    states = line_layer(ne("ne_10m_admin_1_states_provinces_lines"), 105, 2,
                        keep=lambda p: p.get("adm0_a3") in ("USA", "CAN", "AUS", "BRA", "CHN", "IND", "RUS"))
    borders = Image.fromarray(np.maximum(np.asarray(borders), np.asarray(states)))
    rivers = line_layer(ne("ne_10m_rivers_lake_centerlines"), 255, 2,
                        keep=lambda p: p.get("featurecla") == "River" and int(p.get("scalerank") or 9) <= 5)
    Image.merge("RGB", (borders, coast, rivers)).save(f"{OUT}/geo-8k.png", optimize=True)

    # Day: unshaded BMNG land, BMNG topo+bathy ocean, split by the Natural Earth 1:10m land mask.
    land = np.asarray(Image.open(f"{SRC}/world.200406.3x21600x10800.jpg").convert("RGB").resize((W, H), Image.LANCZOS)).astype(np.float32)
    sea = np.asarray(Image.open(f"{SRC}/world.topo.bathy.200406.3x21600x10800.jpg").convert("RGB").resize((W, H), Image.LANCZOS)).astype(np.float32)
    m = (np.asarray(land_mask()).astype(np.float32) / 255)[..., None]
    day = land * m + sea * (1 - m)
    del land, sea
    Image.fromarray(np.clip(day, 0, 255).astype(np.uint8)).save(f"{OUT}/earth-8k.jpg", quality=84, optimize=True, progressive=True, subsampling=2)

    # Clouds: Blue Marble composite 8192 -> 4096 single channel.
    Image.open(f"{SRC}/cloud_combined_8192.tif").convert("L").resize((4096, 2048), Image.LANCZOS).save(f"{OUT}/clouds.jpg", quality=88, optimize=True)
    for f in sorted(os.listdir(OUT)):
        print(f, Image.open(f"{OUT}/{f}").size, os.path.getsize(f"{OUT}/{f}"))


if __name__ == "__main__":
    main()
