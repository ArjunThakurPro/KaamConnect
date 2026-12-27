import test from "node:test";
import assert from "node:assert/strict";
import { saveLocation } from "../public/js/services/location-service.js";

function withBrowserGlobals(callback) {
  const names = ["localStorage", "window", "CustomEvent"];
  const originals = new Map(names.map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]));
  const values = {
    localStorage: { setItem() {} },
    window: { dispatchEvent() {} },
    CustomEvent: class {}
  };
  names.forEach((name) => Object.defineProperty(globalThis, name, {
    configurable: true,
    writable: true,
    value: values[name]
  }));
  try {
    callback();
  } finally {
    names.forEach((name) => {
      const descriptor = originals.get(name);
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else delete globalThis[name];
    });
  }
}

test("missing and partial location coordinates remain unavailable", () => {
  withBrowserGlobals(() => {
    const missing = saveLocation({ city: "Mathura", latitude: null, longitude: null });
    assert.equal(missing.latitude, null);
    assert.equal(missing.longitude, null);

    const partial = saveLocation({ city: "Mathura", latitude: 27.49, longitude: null });
    assert.equal(partial.latitude, null);
    assert.equal(partial.longitude, null);
  });
});

test("valid location coordinates are preserved as numbers", () => {
  withBrowserGlobals(() => {
    const location = saveLocation({ city: "Mathura", latitude: "27.49", longitude: "77.68" });
    assert.equal(location.latitude, 27.49);
    assert.equal(location.longitude, 77.68);
  });
});
