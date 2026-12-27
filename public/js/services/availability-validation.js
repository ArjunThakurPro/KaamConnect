export function validateAvailabilitySlots(slots) {
  const intervals = [];
  const closedDays = new Set();
  const minutesPerWeek = 7 * 24 * 60;
  for (const slot of slots) {
    const day = Number(slot.day_of_week);
    const start = timeToMinutes(slot.start_time);
    const end = timeToMinutes(slot.end_time);
    if (!Number.isInteger(day) || day < 0 || day > 6) {
      throw new Error("Choose a valid weekday for each working-hours entry.");
    }
    if (start === null || end === null) {
      throw new Error("Enter valid start and end times.");
    }
    if (start === end) {
      throw new Error("Start and end times must be different.");
    }

    const closedAllDay = slot.is_available === false && start === 0 && end === 23 * 60 + 59;
    if (closedAllDay) {
      if (closedDays.has(day)) {
        throw new Error("A weekday can only have one all-day closure.");
      }
      closedDays.add(day);
      continue;
    }

    const absoluteStart = day * 24 * 60 + start;
    const absoluteEnd = day * 24 * 60 + end + (end < start ? 24 * 60 : 0);
    if (closedDays.has(day)) {
      throw new Error("Remove the all-day closure before adding working hours to that weekday.");
    }
    if (intervals.some((other) => other.day === day && other.timeStart === start && other.timeEnd === end)) {
      throw new Error("Duplicate working hours are not allowed on the same day.");
    }
    for (const other of intervals) {
      for (const weekOffset of [-minutesPerWeek, 0, minutesPerWeek]) {
        if (absoluteStart < other.absoluteEnd + weekOffset && absoluteEnd > other.absoluteStart + weekOffset) {
          throw new Error("Working hours cannot overlap, including across weekdays.");
        }
      }
    }
    intervals.push({ day, timeStart: start, timeEnd: end, absoluteStart, absoluteEnd });
  }

  if (intervals.some((interval) => closedDays.has(interval.day))) {
    throw new Error("Remove the all-day closure before adding working hours to that weekday.");
  }
}

function timeToMinutes(value) {
  const match = /^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/.exec(String(value || ""));
  return match ? Number(match[1]) * 60 + Number(match[2]) + (Number(match[3] || 0) / 60) : null;
}
