import test from "node:test";
import assert from "node:assert/strict";
import { calculateDistance, formatDistance } from "../public/js/utils/distance.js";
import { isValidCoordinate } from "../public/js/utils/coordinates.js";

test("identical coordinates return zero", () => {
  assert.equal(calculateDistance(27.4955539, 77.6855554, 27.4955539, 77.6855554), 0);
});

test("known Mathura points calculate a finite distance", () => {
  const distance = calculateDistance(27.4955539, 77.6855554, 27.4924, 77.6737);
  assert.ok(distance > 0 && distance < 2);
});

test("invalid coordinates return null", () => {
  assert.equal(calculateDistance(91, 77, 27, 77), null);
  assert.equal(calculateDistance(undefined, 77, 27, 77), null);
});

test("missing coordinates are not treated as zero", () => {
  assert.equal(isValidCoordinate(null, null), false);
  assert.equal(isValidCoordinate("", "77.68"), false);
});

test("distance labels are readable", () => {
  assert.equal(formatDistance(0.350), "350 m away");
  assert.equal(formatDistance(1.2), "1.2 km away");
});
