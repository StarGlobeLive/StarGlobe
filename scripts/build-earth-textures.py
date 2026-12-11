"""Build StarGlobe's photoreal Earth textures (4096x2048 earth/relief/lights, 2048x1024 clouds) from NASA sources.

Sources (NASA, public domain; credit NASA Earth Observatory / Reto Stockli, NASA Black Marble):
  BMNG June 2004 base + topo.bathy 5400x2700, GEBCO_08 topography + bathymetry 5400x2700,
  Black Marble 2016 3 km, Blue Marble clouds 2048 (science.nasa.gov/earth/earth-observatory).
Usage: python3 scripts/build-earth-textures.py <sources-dir> <out-dir>, then copy the jpgs to
apps/mobile/assets/textures and apps/web/public/textures.
"""
from PIL import Image, ImageFilter
import numpy as np, os, sys
Image.MAX_IMAGE_PIXELS = None
src = sys.argv[1] if len(sys.argv) > 1 else "/tmp/tex"
out = sys.argv[2] if len(sys.argv) > 2 else "/workspace/starglobe-x/r6/out"
os.makedirs(out, exist_ok=True)
W, H = 4096, 2048
def load(name, mode="RGB", size=(W, H)):
    return Image.open(os.path.join(src, name)).convert(mode).resize(size, Image.LANCZOS)

# Water mask from GEBCO bathymetry (land is pure white there).
bath = np.asarray(load("gebco_08_rev_bath_5400x2700.jpg", "L")).astype(np.float32) / 255
water = np.clip((0.985 - bath) / 0.02, 0, 1)
water_img = Image.fromarray((water * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8))
water = np.asarray(water_img).astype(np.float32) / 255

# Day: unshaded BMNG land (real sun does the shading), BMNG topo+bathy ocean (bathymetric tones).
land = np.asarray(load("world.200406.3x5400x2700.jpg")).astype(np.float32)
sea = np.asarray(load("world.topo.bathy.200406.3x5400x2700.jpg")).astype(np.float32)
day = land * (1 - water[..., None]) + sea * water[..., None]
Image.fromarray(np.clip(day, 0, 255).astype(np.uint8)).save(f"{out}/earth.jpg", quality=86, optimize=True, progressive=True)

# Relief: tangent-space normal (R=east, G=north) from GEBCO topography, B = water mask.
elev = np.asarray(load("gebco_08_rev_elev_5400x2700.jpg", "L")).astype(np.float32) / 255 * 6400.0  # metres (approx)
for _ in range(2):  # light smoothing so 8-bit height steps don't terrace
    elev = (elev * 4 + np.roll(elev, 1, 1) + np.roll(elev, -1, 1) + np.vstack([elev[:1], elev[:-1]]) + np.vstack([elev[1:], elev[-1:]])) / 8
lat = (0.5 - (np.arange(H) + 0.5) / H) * np.pi
px = 2 * np.pi * 6371000 / W  # metres per pixel at the equator
dx = (np.roll(elev, -1, 1) - np.roll(elev, 1, 1)) / (2 * px * np.maximum(np.cos(lat), 0.08)[:, None])
dn = (np.vstack([elev[:1], elev[:-1]]) - np.vstack([elev[1:], elev[-1:]])) / (2 * px)  # north minus south
k = 14.0  # vertical exaggeration so ranges read from orbit
nx, ny, nz = -dx * k, -dn * k, np.ones_like(elev)
n = np.sqrt(nx * nx + ny * ny + nz * nz)
rgb = np.stack([nx / n * 0.5 + 0.5, ny / n * 0.5 + 0.5, water], -1)
Image.fromarray((rgb * 255 + 0.5).astype(np.uint8)).save(f"{out}/relief.jpg", quality=90, optimize=True)

# Night: NASA Black Marble 2016, luminance with the dark-surface floor removed, land only.
bm = np.asarray(load("BlackMarble_2016_3km.jpg", "L")).astype(np.float32) / 255
lights = np.clip((bm - 0.23) / 0.77, 0, 1) ** 0.9 * (1 - water * 0.85)
Image.fromarray((lights * 255).astype(np.uint8)).save(f"{out}/lights.jpg", quality=88, optimize=True)

# Clouds: NASA Blue Marble cloud composite (2048x1024 is the largest copy reachable).
Image.open(os.path.join(src, "cloud_combined_2048.jpg")).convert("L").save(f"{out}/clouds.jpg", quality=88, optimize=True)
for f in sorted(os.listdir(out)):
    print(f, Image.open(f"{out}/{f}").size, os.path.getsize(f"{out}/{f}"))
