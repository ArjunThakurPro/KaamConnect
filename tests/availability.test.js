import test from "node:test";
import assert from "node:assert/strict";
import { validateAvailabilitySlots } from "../public/js/services/availability-validation.js";

test("availability rejects malformed times and permits a valid overnight slot", () => {
  assert.throws(() => validateAvailabilitySlots([
    { day_of_week: 2, start_time: "24:00", end_time: "06:00", is_available: true }
  ]), /valid start and end times/);
  assert.doesNotThrow(() => validateAvailabilitySlots([
    { day_of_week: 2, start_time: "22:00", end_time: "06:00", is_available: true }
  ]));
});
