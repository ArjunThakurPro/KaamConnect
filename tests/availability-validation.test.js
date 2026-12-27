import test from "node:test";
import assert from "node:assert/strict";
import { validateAvailabilitySlots } from "../public/js/services/availability-validation.js";

const slot = (day_of_week, start_time, end_time, is_available = true) => ({
  day_of_week,
  start_time,
  end_time,
  is_available
});

test("supports daytime and overnight schedules but rejects identical times", () => {
  assert.doesNotThrow(() => validateAvailabilitySlots([
    slot(1, "09:00", "18:00"),
    slot(2, "23:11", "06:00")
  ]));
  assert.throws(() => validateAvailabilitySlots([slot(1, "09:00", "09:00")]), /must be different/);
});

test("validates weekday values", () => {
  assert.throws(() => validateAvailabilitySlots([slot(7, "09:00", "18:00")]), /valid weekday/);
});

test("rejects duplicate and overlapping slots on one day", () => {
  assert.throws(() => validateAvailabilitySlots([
    slot(1, "09:00", "12:00"),
    slot(1, "09:00", "12:00")
  ]), /Duplicate working hours/);
  assert.throws(() => validateAvailabilitySlots([
    slot(1, "09:00", "12:00"),
    slot(1, "11:30", "13:00")
  ]), /cannot overlap/);
});

test("allows adjacent slots and the same hours on different days", () => {
  assert.doesNotThrow(() => validateAvailabilitySlots([
    slot(1, "09:00", "12:00"),
    slot(1, "12:00", "18:00"),
    slot(2, "09:00", "18:00")
  ]));
});

test("rejects overlaps that cross weekdays, including Sunday into Monday", () => {
  assert.throws(() => validateAvailabilitySlots([
    slot(0, "23:11", "06:00"),
    slot(1, "05:00", "08:00")
  ]), /cannot overlap/);
  assert.throws(() => validateAvailabilitySlots([
    slot(6, "23:00", "02:00"),
    slot(0, "01:00", "04:00")
  ]), /cannot overlap/);
});

test("allows adjacent overnight and next-day schedules", () => {
  assert.doesNotThrow(() => validateAvailabilitySlots([
    slot(0, "23:11", "06:00"),
    slot(1, "06:00", "09:00")
  ]));
});

test("allows a closed day after an overnight schedule but not same-day working hours", () => {
  assert.doesNotThrow(() => validateAvailabilitySlots([
    slot(0, "23:11", "06:00"),
    slot(1, "00:00", "23:59", false)
  ]));
  assert.throws(() => validateAvailabilitySlots([
    slot(1, "09:00", "12:00"),
    slot(1, "00:00", "23:59", false)
  ]), /all-day closure/);
});
