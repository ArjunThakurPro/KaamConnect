import test from "node:test";
import assert from "node:assert/strict";
import { workerMatchesLocation } from "../public/js/services/nearby-worker-service.js";
import { getEligibleWorkers } from "../public/js/services/recommendation-service.js";

const worker = {
  service_radius_km: 5,
  areas: [{ latitude: 27.4955539, longitude: 77.6855554, city: "Mathura", locality: "Krishna Nagar", pincode: "281001" }]
};

test("worker inside both customer and worker radii matches", () => {
  const result = workerMatchesLocation(worker, { latitude: 27.497, longitude: 77.687 }, 10);
  assert.equal(result.matches, true);
  assert.equal(result.matchType, "coordinates");
});

test("worker outside customer radius does not match", () => {
  const result = workerMatchesLocation(worker, { latitude: 27.58, longitude: 77.75 }, 3);
  assert.equal(result.matches, false);
});

test("missing coordinates fall back to locality", () => {
  const result = workerMatchesLocation(worker, { city: "mathura", locality: "krishna nagar", pincode: "281001" }, 10);
  assert.equal(result.matches, true);
  assert.equal(result.matchType, "locality");
});

test("missing worker coordinates fall back to locality instead of zero-distance matching", () => {
  const workerWithoutCoordinates = {
    service_radius_km: 5,
    areas: [{ latitude: null, longitude: null, city: "Mathura", locality: "Krishna Nagar", pincode: "281001" }]
  };
  const result = workerMatchesLocation(
    workerWithoutCoordinates,
    { latitude: 27.495, longitude: 77.685, city: "mathura", locality: "krishna nagar", pincode: "281001" },
    1
  );
  assert.equal(result.matches, true);
  assert.equal(result.distance, null);
  assert.equal(result.matchType, "locality");
});

test("multiple areas use the nearest centre", () => {
  const multiple = { ...worker, areas: [
    { latitude: 27.60, longitude: 77.70 },
    { latitude: 27.4955539, longitude: 77.6855554 }
  ] };
  const result = workerMatchesLocation(multiple, { latitude: 27.496, longitude: 77.686 }, 10);
  assert.equal(result.matches, true);
  assert.ok(result.distance < 0.2);
});

test("an exact GPS match at zero distance is eligible", () => {
  const result = workerMatchesLocation(worker, { latitude: 27.4955539, longitude: 77.6855554 }, 5);
  assert.deepEqual(result, { matches: true, distance: 0, matchType: "coordinates" });
});

test("PIN matching works without customer or worker coordinates", () => {
  const workerWithoutCoordinates = {
    service_radius_km: 5,
    areas: [{ latitude: null, longitude: null, city: "Mathura", locality: "Krishna Nagar", pincode: "281001" }]
  };
  const result = workerMatchesLocation(workerWithoutCoordinates, { pincode: "281001" }, 5);
  assert.equal(result.matches, true);
  assert.equal(result.matchType, "locality");
});

test("normalized city and locality match when PIN codes differ", () => {
  const workerWithoutCoordinates = {
    service_radius_km: 5,
    areas: [{ latitude: null, longitude: null, city: "Mathura", locality: "Krishna Nagar", pincode: "281001" }]
  };
  const result = workerMatchesLocation(workerWithoutCoordinates, {
    city: "  MATHURA ",
    locality: " krishna   nagar ",
    pincode: "999999"
  }, 5);
  assert.equal(result.matches, true);
});

test("an eligible area without coordinates is checked even when another area is outside GPS radius", () => {
  const multiple = {
    service_radius_km: 5,
    areas: [
      { latitude: 28.6, longitude: 77.2, city: "Delhi", locality: "Central", pincode: "110001" },
      { latitude: null, longitude: null, city: "Mathura", locality: "Krishna Nagar", pincode: "281001" }
    ]
  };
  const result = workerMatchesLocation(multiple, {
    latitude: 27.4955539,
    longitude: 77.6855554,
    city: "mathura",
    locality: "KRISHNA NAGAR",
    pincode: "281001"
  }, 5);
  assert.equal(result.matches, true);
  assert.equal(result.distance, null);
  assert.equal(result.matchType, "locality");
});

test("customer discovery includes a worker whose saved service area has no coordinates", () => {
  const workers = [{
    id: "worker-1",
    service_radius_km: 5,
    verification_status: "approved",
    areas: [{ city: "Mathura", locality: "Krishna Nagar", pincode: "281001", latitude: null, longitude: null }],
    services: [{ id: "service-1", category_id: "category-1", price: 100 }]
  }];
  const matches = getEligibleWorkers(workers, {
    location: { city: "Mathura", locality: "Krishna Nagar", pincode: "281001" },
    filters: { distanceRadiusKm: 5 }
  });

  assert.equal(matches.length, 1);
  assert.equal(matches[0].matchType, "locality");
});
