import test from "node:test";
import assert from "node:assert/strict";
import {
  isValidCoordinate,
  toCoordinatePair,
  toNullableCoordinatePair
} from "../public/js/utils/coordinates.js";

test("location validation accepts coordinate bounds and rejects partial or out-of-range pairs", () => {
  assert.equal(isValidCoordinate(-90, 180), true);
  assert.equal(isValidCoordinate(90.0001, 77), false);
  assert.equal(isValidCoordinate(27, null), false);
  assert.deepEqual(toCoordinatePair({ latitude: "27.49", longitude: "77.68" }), {
    latitude: 27.49,
    longitude: 77.68
  });
  assert.deepEqual(toNullableCoordinatePair("", null), {
    latitude: null,
    longitude: null
  });
  assert.throws(() => toNullableCoordinatePair(27.49, ""), /leave both blank/);
});
