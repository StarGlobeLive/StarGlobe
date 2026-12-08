"""Build packages/data/snapshot/starship-hub.json and optimised photos in apps/web/public/starship/img.

Sources (all fetched, nothing invented):
  * SpaceX official mission pages via content.spacex.com/api/spacex-website/missions/<id> (narrative, flight timeline, webcast ids)
  * Launch Library 2 snapshot (packages/data/snapshot/starship-registry.json): dates, booster/ship, pad, status, recovery text
  * Wikimedia Commons API: photos with free licences (CC BY / CC BY-SA / public domain), credit + licence stored per image
  * Curated fields below (objectives, firsts, fates) are written from the SpaceX pages above.
"""
import io, json, os, re, sys, time, urllib.parse, urllib.request
from PIL import Image

ROOT = os.path.join(os.path.dirname(__file__), "..", "..", "..")
DATA = os.path.join(ROOT, "packages", "data")
IMG = os.path.join(ROOT, "apps", "web", "public", "starship", "img")
CACHE = "/tmp/sx"
UA = {"User-Agent": "StarGlobe/1.0 (unofficial fan project; https://star-globe.vercel.app)"}
os.makedirs(IMG, exist_ok=True)
os.makedirs(CACHE, exist_ok=True)


def get(url, binary=False):
    req = urllib.request.Request(url, headers=UA)
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=40) as r:
                data = r.read()
                return data if binary else json.loads(data)
        except Exception as e:  # noqa
            if attempt == 2:
                raise
            time.sleep(2)


def mission(n):
    mid = "starship-flight-test" if n == 1 else f"starship-flight-{n}"
    path = os.path.join(CACHE, f"m{n}.json")
    if not os.path.exists(path) or os.path.getsize(path) < 500:
        open(path, "wb").write(get(f"https://content.spacex.com/api/spacex-website/missions/{mid}", True))
    return mid, json.load(open(path))


def webcast_url(w):
    vid, kind = (w.get("videoId") or "").split("&")[0], w.get("streamingVideoType")
    if not vid:
        return None
    if kind == "youtube":
        return {"label": "SpaceX webcast (YouTube)", "url": f"https://www.youtube.com/watch?v={vid}"}
    if kind == "x.com":
        return {"label": "SpaceX webcast (X)", "url": f"https://x.com/SpaceX/status/{vid}"}
    if kind == "x-live-studio":
        return {"label": "SpaceX webcast (X)", "url": f"https://x.com/i/broadcasts/{vid}"}
    return None


def clean(html):
    t = re.sub(r"<[^>]+>", "", html or "")
    t = re.sub(r"\s+", " ", t).strip()
    t = __import__("html").unescape(t)
    return t


# ---------- curated content (from the SpaceX mission pages) ----------
C = {
 1: dict(objectives=["First integrated flight of Super Heavy and Starship", "Booster splashdown in the Gulf of Mexico", "Ship on a suborbital path to a splashdown north-west of Kauai"],
         firsts=["First launch of the full Starship stack", "First liftoff from the orbital launch pad (OLP-1)"],
         outcome="Multiple booster engines failed and the stack never separated; the flight termination system was commanded at ~39 km apogee. The pad was heavily damaged, leading to the steel water-deluge plate.",
         booster="Destroyed with the ship by the flight termination system", ship="Destroyed before stage separation"),
 2: dict(objectives=["Full-duration booster ascent", "First hot-stage separation", "Ship suborbital flight to the Pacific"],
         firsts=["All 33 Raptors completed a full-duration ascent burn", "First hot-staging of a vehicle this size", "First Starship to reach space (~150 km, ~24,000 km/h)"],
         outcome="Booster broke up during its boostback burn at ~90 km. The ship was lost near the end of its burn after a propellant vent led to a fire and loss of communication.",
         booster="Rapid unscheduled disassembly during boostback", ship="Lost just before engine cutoff (flight termination)"),
 3: dict(objectives=["Full-duration ship ascent burn", "Payload door open and close in space", "In-space propellant transfer demonstration", "Controlled re-entry"],
         firsts=["First full-duration Starship ascent burn", "First booster landing-burn attempt", "First live Starlink video through re-entry"],
         outcome="Ship reached its planned trajectory and performed in-space tests, but was lost during re-entry over the Indian Ocean. The booster was lost at ~462 m during its landing burn.",
         booster="Lost at ~462 m during the landing burn", ship="Lost during re-entry"),
 4: dict(objectives=["Booster landing burn and soft splashdown", "Ship controlled re-entry and splashdown"],
         firsts=["First soft splashdown of Super Heavy (Gulf of Mexico)", "First ship to survive re-entry and splash down (Indian Ocean)", "First hot-stage adapter jettison"],
         outcome="Both stages completed controlled splashdowns. The ship's forward flap was badly damaged by re-entry heating but kept control to splashdown.",
         booster="Soft splashdown in the Gulf of Mexico", ship="Soft splashdown in the Indian Ocean"),
 5: dict(objectives=["Return the booster to the launch site and catch it with the tower", "Precise ship splashdown in the Indian Ocean"],
         firsts=["First catch of a Super Heavy booster by the tower 'chopsticks'"],
         outcome="Booster 12 was caught by Mechazilla on the first try; the ship flew a precise re-entry and splashdown 1 h 5 min 40 s after launch.",
         booster="Caught by the launch tower", ship="Splashdown on target in the Indian Ocean"),
 6: dict(objectives=["Second booster catch", "In-space Raptor relight", "Heat-shield experiments and steeper re-entry"],
         firsts=["First in-space relight of a Raptor engine"],
         outcome="Tower health checks aborted the catch, so the booster diverted to a soft Gulf splashdown. The ship relit a Raptor in space and splashed down in the Indian Ocean.",
         booster="Catch aborted; soft splashdown in the Gulf", ship="Soft splashdown in the Indian Ocean"),
 7: dict(objectives=["First flight of the upgraded Block 2 ship", "Second booster catch", "Starlink simulator deployment"],
         firsts=["First Block 2 (V2) Starship", "Second Super Heavy catch"],
         outcome="Booster 14 was caught. Ship 33 lost telemetry ~8.5 minutes in after a fire developed in its aft section, leading to its loss.",
         booster="Caught by the launch tower", ship="Lost during ascent"),
 8: dict(objectives=["Repeat booster catch", "Block 2 ship ascent, Starlink simulators and re-entry"],
         firsts=["Third Super Heavy catch"],
         outcome="Booster 15 was caught. An energetic event in Ship 34's aft section caused the loss of several Raptors and then of the vehicle ~9.5 minutes in.",
         booster="Caught by the launch tower", ship="Lost during ascent"),
 9: dict(objectives=["First reflight of a Super Heavy booster", "Higher angle-of-attack booster descent", "Ship payload deploy and re-entry"],
         firsts=["First reuse of a Super Heavy booster (B14 from Flight 7)", "First deterministic booster flip"],
         outcome="The reflown booster broke up at the start of its landing burn. The ship reached its trajectory but leaks led to a loss of attitude control during coast and it was lost on re-entry.",
         booster="Lost at landing-burn start-up", ship="Lost after losing attitude control"),
 10: dict(objectives=["Deploy Starlink simulators", "In-space Raptor relight", "Heat-shield and booster landing experiments"],
          firsts=["First payload deployment from Starship (8 Starlink simulators)", "Every major objective met"],
          outcome="Both stages achieved their objectives: the booster flew an engine-out landing test and splashed down; the ship deployed its simulators, relit a Raptor and made a controlled splashdown in the Indian Ocean.",
          booster="Planned splashdown in the Gulf", ship="Controlled splashdown in the Indian Ocean"),
 11: dict(objectives=["Final flight of the V2 ship and first-generation booster", "Final launch from the original Pad 1", "Starlink simulators, relight, return-profile manoeuvres"],
          firsts=["Last flight of Starship V2", "Booster flew the landing-burn profile planned for V3"],
          outcome="Every major objective achieved: the reflown Booster 15 splashed down after a V3-style landing burn and Ship 38 deployed eight simulators and splashed down in the Indian Ocean.",
          booster="Planned splashdown off Texas", ship="Controlled splashdown in the Indian Ocean"),
 12: dict(objectives=["First flight of Starship and Super Heavy V3 with Raptor 3", "First launch from Pad 2", "Deploy 20 Starlink simulators and 2 heat-shield-imaging Starlinks"],
          firsts=["First V3 Starship and Super Heavy", "First flight of Raptor 3", "First launch from Pad 2", "First satellites to image Starship in space"],
          outcome="The ship lost one vacuum Raptor but reached its trajectory, deployed all payloads and splashed down on two engines. The booster could not light all engines for boostback and made a hard Gulf splashdown.",
          booster="Partial boostback, hard splashdown in the Gulf", ship="Splashdown in the Indian Ocean, then exploded"),
 13: dict(objectives=["Second V3 flight", "First deployment of Starlink V3 satellites", "Heat-shield imaging and return-profile manoeuvres"],
          firsts=["First Starlink V3 satellites deployed (20)", "First intact soft splashdown views of the heat shield"],
          outcome="The ship deployed all 20 Starlink V3 satellites, relit a Raptor in space and came to rest intact in the Indian Ocean. The booster ended its boostback early and made a hard Gulf splashdown.",
          booster="Hard splashdown in the Gulf", ship="Intact soft splashdown in the Indian Ocean"),
 14: dict(objectives=["First orbital Starship flight", "Deploy 26 Starlink V3 satellites into orbit", "First deorbit burn"],
          firsts=["First Starship to reach orbit", "First satellites delivered to stable orbit by Starship", "First deorbit burn"],
          outcome="Despite one vacuum Raptor shutting down early, the ship reached orbit, deployed all 26 Starlink V3 satellites, performed its first deorbit burn and splashed down on target in the Pacific. The booster splashed down in the Gulf as planned.",
          booster="Soft splashdown in the Gulf", ship="Splashdown on target in the northern Pacific"),
 15: dict(objectives=["Return both stages to Starbase for tower catches", "Deploy 26 Starlink V3 satellites", "First ship return to launch site"],
          firsts=["First catch of a Starship upper stage", "First Starship return from orbit to its launch site", "~22.5 h mission, 14 orbits"],
          outcome="Ship 42 deployed 26 Starlink V3 satellites, spent ~22 hours in orbit and was caught by the Pad 2 tower on 14 November. Booster 22's boostback ended early on low fuel; it aborted the catch and was lost offshore.",
          booster="Catch aborted; lost offshore in the Gulf", ship="Caught by the launch tower at Starbase"),
}

KIND = {"Success": "success", "Partial Failure": "partial", "Failure": "failure"}

# ---------- photos from Wikimedia Commons ----------
FREE = re.compile(r"^(CC BY(-SA)? [0-9.]+|CC0|Public domain|PD.*)$", re.I)
EXCLUDE = re.compile(r"beechcraft|sn\d|mementos|patch|banana|timeline|radar|\.gif|\.svg|map|diagram|logo|model|render|debris|replica|toy|corrective|ejecta|cygnus|crop", re.I)


def commons_search(term, limit=30):
    params = {"action": "query", "format": "json", "generator": "search", "gsrsearch": term + " filetype:bitmap", "gsrnamespace": 6,
              "gsrlimit": limit, "prop": "imageinfo", "iiprop": "url|size|extmetadata", "iiurlwidth": 1600}
    d = get("https://commons.wikimedia.org/w/api.php?" + urllib.parse.urlencode(params))
    return list((d.get("query") or {}).get("pages", {}).values())


ORD = {1: "first", 2: "second", 3: "third", 4: "fourth", 5: "fifth", 6: "sixth", 7: "seventh", 8: "eighth", 9: "ninth", 10: "tenth", 11: "eleventh", 12: "twelfth", 13: "thirteenth", 14: "fourteenth", 15: "fifteenth"}


def flight_regex(n):
    pats = [rf"\bIFT[- ]?{n}\b", rf"\bflight[- ]?(test[- ])?{n}\b", rf"\bF{n}\b", rf"\b{ORD[n]} (integrated )?flight", rf"\bOFT[- ]?{n}\b"]
    if n == 1:
        pats += [r"first (integrated|orbital) (flight|test)", r"Integrated Flight Test(?! ?\d)"]
    return re.compile("|".join(pats), re.I)


def cat_files(cat, depth=1, seen=None):
    seen = seen if seen is not None else set()
    if cat in seen:
        return []
    seen.add(cat)
    params = {"action": "query", "format": "json", "generator": "categorymembers", "gcmtitle": "Category:" + cat, "gcmlimit": 200,
              "gcmtype": "file|subcat", "prop": "imageinfo", "iiprop": "url|size|extmetadata|mime", "iiurlwidth": 1600}
    d = get("https://commons.wikimedia.org/w/api.php?" + urllib.parse.urlencode(params))
    out = []
    for p in (d.get("query") or {}).get("pages", {}).values():
        if p.get("ns") == 14 and depth > 0:
            out += cat_files(p["title"][9:], depth - 1, seen)
        elif p.get("ns") == 6 and p.get("imageinfo"):
            out.append(p)
    return out


def pick_images(n, used, booster, ship):
    cats = [f"SpaceX Starship integrated flight test {n}", f"Launch of SpaceX Starship integrated flight test {n}"]
    fallback = []
    if booster:
        fallback.append(f"SpaceX Starship Booster {re.sub(r'[^0-9].*$', '', booster.lstrip('B'))}")
    if ship:
        fallback.append(f"SpaceX Starship S{ship.lstrip('S')}")
    found = {}
    for tier, group in enumerate([cats, fallback]):
        for cat in group:
            try:
                files = cat_files(cat)
            except Exception:
                files = []
            for p in files:
                title = p["title"]
                ii = p["imageinfo"][0]
                if title in used or title in found or EXCLUDE.search(title) or ii.get("mime") not in ("image/jpeg", "image/png", "image/webp"):
                    continue
                m = ii.get("extmetadata", {})
                lic = clean(m.get("LicenseShortName", {}).get("value", ""))
                if not FREE.match(lic) or "NC" in lic or ii["width"] < 1000 or ii["height"] < 600:
                    continue
                found[title] = (tier, p, ii, m, lic)
        if len(found) >= 3:
            break
    if len(found) < 3:
        rx = flight_regex(n)
        for term in [f"Starship IFT-{n}", f"Starship flight {n}", f"Starship flight test {n}", f"Starship {ORD[n]} flight"]:
            for p in commons_search(term):
                title = p["title"]
                if title in used or title in found or EXCLUDE.search(title) or not rx.search(title) or not re.search(r"starship|super heavy", title, re.I):
                    continue
                ii = p["imageinfo"][0]
                m = ii.get("extmetadata", {})
                lic = clean(m.get("LicenseShortName", {}).get("value", ""))
                if not FREE.match(lic) or "NC" in lic or ii["width"] < 1000:
                    continue
                found[title] = (2, p, ii, m, lic)
    ranked = sorted(found.values(), key=lambda t: (t[0], -min(t[2]["width"] * t[2]["height"], 12e6)))
    return [t[1:] for t in ranked[:3]]


def save(ii, base):
    src = ii.get("thumburl") or ii["url"]
    raw = get(src, True)
    im = Image.open(io.BytesIO(raw)).convert("RGB")
    hero = im.copy(); hero.thumbnail((1280, 1280))
    hero.save(os.path.join(IMG, base + ".webp"), "WEBP", quality=74, method=6)
    th = im.copy(); th.thumbnail((480, 480))
    th.save(os.path.join(IMG, base + "-t.webp"), "WEBP", quality=70, method=6)
    return hero.size


def image_record(n, i, p, ii, m, lic):
    base = f"f{n}-{i}" if n != "g" else f"g-{i}"
    w, h = save(ii, base)
    artist = clean(m.get("Artist", {}).get("value", "")) or "Unknown"
    return {"src": f"/starship/img/{base}.webp", "thumb": f"/starship/img/{base}-t.webp", "width": w, "height": h,
            "title": re.sub(r"^File:|\.(jpe?g|png|webp|tiff?)$", "", p["title"], flags=re.I),
            "credit": artist[:120], "license": lic, "licenseUrl": clean(m.get("LicenseUrl", {}).get("value", "")) or None,
            "sourceUrl": ii.get("descriptionurl")}


def main():
    reg = json.load(open(os.path.join(DATA, "snapshot", "starship-registry.json")))
    ll2 = {f["flightNumber"]: f for f in reg["flights"]}
    used, flights, images = set(), [], 0
    for n in sorted(ll2):
        f = ll2[n]
        mid, m = mission(n)
        paras = [clean(p.get("content")) for p in (m.get("paragraphs") or [])]
        paras = [p for p in paras if p and not p.lower().startswith("ready to catch")]
        tl = [{"t": e.get("time"), "event": clean(e.get("description"))} for e in ((m.get("postLaunchTimeline") or {}).get("timelineEntries") or [])]
        webcasts = [w for w in (webcast_url(x) for x in (m.get("webcasts") or [])) if w]
        pics = []
        for i, (p, ii, meta, lic) in enumerate(pick_images(n, used, f.get("boosterSerial"), f.get("shipSerial"))):
            used.add(p["title"])
            try:
                pics.append(image_record(n, i, p, ii, meta, lic))
            except Exception as e:  # noqa
                print("image fail", n, p["title"], e, file=sys.stderr)
        images += len(pics)
        c = C[n]
        page = f"https://www.spacex.com/launches/{mid}/"
        flights.append({
            "flightNumber": n,
            "name": f"Flight {n}" if n > 1 else "Flight 1 (Integrated Flight Test)",
            "llName": f["name"],
            "slug": f["slug"],
            "net": f["net"],
            "booster": f["boosterSerial"],
            "ship": f["shipSerial"],
            "pad": f["padName"].replace("Orbital Launch Pad", "Pad"),
            "site": f["locationName"],
            "status": f["status"]["abbrev"],
            "outcome": KIND.get(f["status"]["abbrev"], "partial"),
            "outcomeNote": c["outcome"],
            "objectives": c["objectives"],
            "firsts": c["firsts"],
            "boosterFate": c["booster"],
            "shipFate": c["ship"],
            "summary": paras[:8],
            "timeline": tl,
            "webcasts": webcasts,
            "images": pics,
            "sources": [{"label": "SpaceX mission page", "url": page},
                        {"label": "Launch Library 2 (The Space Devs)", "url": f"https://ll.thespacedevs.com/2.3.0/launches/{f['id']}/"}]
                       + ([{"label": "Wikimedia Commons (photos)", "url": "https://commons.wikimedia.org/wiki/Category:Starship_flight_tests"}] if pics else []),
        })
        print(n, len(paras), "paras", len(tl), "events", len(webcasts), "webcasts", len(pics), "images", file=sys.stderr)
    gallery = []
    for term in ["Jurvetson Starship Starbase", "Jurvetson Super Heavy booster", "Starbase Starship stack"]:
        for p in commons_search(term, 40):
            title = p["title"]
            if len(gallery) >= 8:
                break
            if title in used or EXCLUDE.search(title) or not re.search(r"starship|super heavy|starbase|mechazilla", title, re.I):
                continue
            ii = p["imageinfo"][0]
            meta = ii.get("extmetadata", {})
            lic = clean(meta.get("LicenseShortName", {}).get("value", ""))
            if not FREE.match(lic) or "NC" in lic or ii["width"] < 1200:
                continue
            used.add(title)
            try:
                rec = image_record("g", len(gallery), p, ii, meta, lic)
                gallery.append(rec)
            except Exception as e:  # noqa
                print("gallery fail", title, e, file=sys.stderr)
    images += len(gallery)
    out = {"generatedAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "flights": flights, "gallery": gallery, "imageCount": images}
    json.dump(out, open(os.path.join(DATA, "snapshot", "starship-hub.json"), "w"), ensure_ascii=False, indent=1)
    print("flights", len(flights), "images", images, file=sys.stderr)


if __name__ == "__main__":
    main()
