import test from "node:test";
import assert from "node:assert/strict";
import { buildServiceAreaValues, isServiceAreaReady } from "../public/js/utils/service-area.js";

test("manual service areas are ready without coordinates when required fields are valid", () => {
  assert.equal(isServiceAreaReady({
    city: "Mathura",
    locality: "Krishna Nagar",
    pincode: "281001",
    latitude: null,
    longitude: null
  }), true);
  assert.equal(isServiceAreaReady({
    city: "Mathura",
    locality: "Krishna Nagar",
    pincode: "28101",
    latitude: null,
    longitude: null
  }), false);
});

test("coordinate-based service areas must be confirmed", () => {
  const area = {
    city: "Mathura",
    locality: "Krishna Nagar",
    pincode: "281001",
    latitude: 27.49,
    longitude: 77.68
  };
  assert.equal(isServiceAreaReady(area), false);
  assert.equal(isServiceAreaReady({ ...area, locationConfirmed: true }), true);
});

test("manual service-area values preserve required address fields and omit unavailable coordinates", () => {
  const values = buildServiceAreaValues({
    city: " Mathura ",
    locality: " Krishna Nagar ",
    pincode: "281001",
    latitude: "",
    longitude: ""
  });

  assert.deepEqual(values, {
    city: "Mathura",
    locality: "Krishna Nagar",
    pincode: "281001",
    latitude: null,
    longitude: null
  });
});

test("valid selected coordinates are saved as numbers", () => {
  const values = buildServiceAreaValues({
    city: "Mathura",
    locality: "Krishna Nagar",
    pincode: "281001",
    latitude: "27.49",
    longitude: "77.68"
  });

  assert.equal(values.latitude, 27.49);
  assert.equal(values.longitude, 77.68);
});

test("partial or invalid coordinates are not turned into zero coordinates", () => {
  const values = buildServiceAreaValues({
    city: "Mathura",
    locality: "Krishna Nagar",
    pincode: "281001",
    latitude: "27.49",
    longitude: ""
  });

  assert.equal(values.latitude, null);
  assert.equal(values.longitude, null);
});
