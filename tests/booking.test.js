import test from "node:test";
import assert from "node:assert/strict";
import { isValidBookingWindow } from "../public/js/utils/validation.js";

test("booking windows must be future-dated and have a later end", () => {
  const now = Date.parse("2026-12-27T00:00:00Z");
  assert.equal(isValidBookingWindow("2026-12-27T01:00:00Z", "2026-12-27T02:00:00Z", now), true);
  assert.equal(isValidBookingWindow("2026-12-26T23:00:00Z", "2026-12-27T02:00:00Z", now), false);
  assert.equal(isValidBookingWindow("2026-12-27T02:00:00Z", "2026-12-27T02:00:00Z", now), false);
  assert.equal(isValidBookingWindow("not-a-date", "2026-12-27T02:00:00Z", now), false);
});
