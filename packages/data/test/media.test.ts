import assert from "node:assert/strict";
import test from "node:test";
import {
  dvidsBlocked,
  dvidsCredit,
  flickrItemsFrom,
  isFlickrUrl,
  missionTokens,
  nasaLicense,
  needsDvids,
  needsEsa,
  pressLinksFrom,
  spacexFlickrEnabled,
} from "../src/media";

test("flickr hosts are recognized and other CDNs are not", () => {
  assert.equal(isFlickrUrl("https://live.staticflickr.com/1/2.jpg"), true);
  assert.equal(isFlickrUrl("https://www.flickr.com/photos/spacex/1"), true);
  assert.equal(isFlickrUrl("https://thespacedevs-prod.nyc3.digitaloceanspaces.com/media/a.jpg"), false);
});

test("flickr flag defaults on and turns off with a false env value", () => {
  assert.equal(spacexFlickrEnabled({} as NodeJS.ProcessEnv), true);
  assert.equal(spacexFlickrEnabled({ SPACEX_FLICKR_ENABLED: "false" } as NodeJS.ProcessEnv), false);
  assert.equal(spacexFlickrEnabled({ SPACEX_FLICKR_ENABLED: "0" } as NodeJS.ProcessEnv), false);
});

test("flickr items carry the non-commercial label and can be switched off", () => {
  const urls = [{ url: "https://www.flickr.com/photos/spacex/123", title: "Liftoff" }];
  assert.equal(flickrItemsFrom(urls, false).length, 0);
  const [item] = flickrItemsFrom(urls, true);
  assert.equal(item.credit, "SpaceX");
  assert.equal(item.license, "CC BY-NC (non-commercial)");
  assert.equal(item.thumbnailUrl, null);
});

test("NASA staff photos stay public domain and SpaceX-credited files are left out", () => {
  const nasa = nasaLicense("NASA/Joel Kowsky", "HQ");
  assert.equal(nasa?.license, "NASA / public domain");
  assert.equal(nasaLicense("SpaceX", "KSC"), null);
  assert.equal(nasaLicense("NASA/SpaceX", "KSC"), null);
  const esa = nasaLicense("ESA/ATG medialab", null);
  assert.equal(esa?.license, "CC BY-SA IGO");
  assert.match(esa?.credit ?? "", /ESA/);
});

test("spacex.com info URLs become outbound press links", () => {
  const links = pressLinksFrom([
    { url: "https://www.spacex.com/launches/ussf380", title: "SpaceX" },
    { url: "https://www.nasa.gov/foo", title: "NASA" },
  ]);
  assert.equal(links.length, 1);
  assert.equal(links[0].label, "Mission press kit");
  assert.equal(links[0].url.includes("spacex.com"), true);
});

test("military missions ask for DVIDS and ESA rides ask for ESA", () => {
  assert.equal(needsDvids("Falcon 9 Block 5 | NROL-132", ["United States Space Force"]), true);
  assert.equal(needsDvids("Falcon 9 Block 5 | Starlink Group 15-18", ["SpaceX"]), false);
  assert.equal(needsEsa("Falcon 9 Block 5 | Hera", ["European Space Agency"]), true);
  assert.equal(dvidsCredit("Space Force", "Space Systems Command"), "U.S. Space Force / DVIDS");
  assert.equal(dvidsBlocked("This video contains Thomson Reuters copyrighted library material"), true);
});

test("mission tokens keep the designator", () => {
  const tokens = missionTokens("Falcon 9 Block 5 | NROL-132", "NROL-132");
  assert.ok(tokens.some((token) => token.replace(/[^a-z0-9]/g, "").includes("nrol132")));
});
