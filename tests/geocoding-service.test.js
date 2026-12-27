import test from "node:test";
import assert from "node:assert/strict";
import { reverseGeocode, searchLocation } from "../public/js/services/geocoding-service.js";

test("submitted Nominatim searches are throttled and discard invalid coordinates", async () => {
  const originals = new Map(["fetch", "localStorage"].map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]));
  const requests = [];
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: { getItem: () => null, setItem() {} }
  });
  Object.defineProperty(globalThis, "fetch", {
    configurable: true,
    value: async (url, options) => {
      requests.push({ url: new URL(url), options, time: Date.now() });
      return {
        ok: true,
        json: async () => [
          { display_name: "Missing point", lat: null, lon: "77.6" },
          { display_name: "Invalid point", lat: "91", lon: "77.6" },
          {
            display_name: "Valid place",
            lat: "27.49",
            lon: "77.68",
            address: { city: "Mathura", suburb: "Krishna Nagar", state_district: "Mathura", postcode: "281001", state: "Uttar Pradesh" }
          }
        ]
      };
    }
  });

  try {
    const first = await searchLocation("geocoding test one");
    const second = await searchLocation("geocoding test two");
    assert.equal(first.length, 1);
    assert.equal(first[0].latitude, 27.49);
    assert.equal(first[0].locality, "Krishna Nagar");
    assert.equal(first[0].district, "Mathura");
    assert.equal(second.length, 1);
    assert.ok(requests[1].time - requests[0].time >= 1000);
    assert.equal(requests[0].url.hostname, "nominatim.openstreetmap.org");
    assert.equal(requests[0].url.searchParams.get("countrycodes"), "in");
    assert.equal(requests[0].options.headers["Accept-Language"], "en-IN");

    await assert.rejects(reverseGeocode(null, null), RangeError);
    assert.equal(requests.length, 2);
  } finally {
    for (const [name, descriptor] of originals) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else delete globalThis[name];
    }
  }
});
