import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const vendorDirectory = fileURLToPath(new URL("../public/vendor/leaflet/", import.meta.url));
const mapServicePath = fileURLToPath(new URL("../public/js/services/map-service.js", import.meta.url));
const mapService = readFileSync(mapServicePath, "utf8");

function sriDigest(fileName) {
  return `sha256-${createHash("sha256").update(readFileSync(join(vendorDirectory, fileName))).digest("base64")}`;
}

test("vendored Leaflet 1.9.4 files retain verified SRI digests", () => {
  assert.equal(sriDigest("leaflet.css"), "sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=");
  assert.equal(sriDigest("leaflet.js"), "sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=");
  assert.match(mapService, /link\.integrity\s*=\s*["']sha256-p4NxAoJBhIIN\+hmNHrzRCf9tD\/miZyoHS5obTRR9BMY=/);
  assert.match(mapService, /script\.integrity\s*=\s*["']sha256-20nQCchB9co0qIjJZRGuk2\/Z9VM\+kNiyxNV1lvTlZBo=/);
  assert.match(mapService, /link\.crossOrigin\s*=\s*["']anonymous["']/);
  assert.match(mapService, /script\.crossOrigin\s*=\s*["']anonymous["']/);
  assert.match(mapService, /vendor\/leaflet\/leaflet\.css/);
  assert.match(mapService, /vendor\/leaflet\/leaflet\.js/);
});

test("vendored Leaflet CSS and default marker images are present", () => {
  const css = readFileSync(join(vendorDirectory, "leaflet.css"), "utf8");
  const cssImages = [...css.matchAll(/url\(([^)]+)\)/g)]
    .map((match) => match[1].replace(/["']/g, "").trim())
    .filter((url) => url.startsWith("images/"));
  const markerImages = ["images/marker-icon.png", "images/marker-icon-2x.png", "images/marker-shadow.png"];

  for (const image of [...new Set([...cssImages, ...markerImages])]) {
    assert.equal(existsSync(join(vendorDirectory, image)), true, `${image} is missing`);
  }
});
