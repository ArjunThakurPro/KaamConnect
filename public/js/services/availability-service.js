import { requireSupabase } from "../auth/session.js";
import { validateAvailabilitySlots } from "./availability-validation.js";

export { validateAvailabilitySlots };

export async function getAvailability(workerId) {
  const { data, error } = await requireSupabase()
    .from("worker_availability")
    .select("id,worker_id,day_of_week,start_time,end_time,is_available")
    .eq("worker_id", workerId)
    .order("day_of_week")
    .order("start_time");
  if (error) throw error;
  return data || [];
}

export async function saveAvailability(workerId, slots, deletedIds = []) {
  validateAvailabilitySlots(slots);
  const client = requireSupabase();

  if (deletedIds.length) {
    const { error } = await client
      .from("worker_availability")
      .delete()
      .eq("worker_id", workerId)
      .in("id", deletedIds);
    if (error) throw error;
  }

  if (!slots.length) return [];
  const rows = slots.map((slot) => ({
    ...(slot.id ? { id: slot.id } : {}),
    worker_id: workerId,
    day_of_week: Number(slot.day_of_week),
    start_time: slot.start_time,
    end_time: slot.end_time,
    is_available: slot.is_available !== false
  }));
  const { data, error } = await client
    .from("worker_availability")
    .upsert(rows, { onConflict: "id" })
    .select("id,worker_id,day_of_week,start_time,end_time,is_available");
  if (error) {
    if (deletedIds.length) {
      throw new Error(`Some removals may already be saved, but the remaining changes were not saved: ${error.message}`);
    }
    throw error;
  }
  return data || [];
}

export async function getWorkerHolidays(workerId) {
  const { data, error } = await requireSupabase()
    .from("worker_holidays")
    .select("id,holiday_date")
    .eq("worker_id", workerId)
    .order("holiday_date");
  if (error) throw error;
  return data || [];
}

export async function addWorkerHoliday(workerId, holidayDate) {
  const { data, error } = await requireSupabase()
    .from("worker_holidays")
    .insert({ worker_id: workerId, holiday_date: holidayDate })
    .select("id,holiday_date")
    .single();
  if (error) throw error;
  return data;
}

export async function deleteWorkerHoliday(id) {
  const { error } = await requireSupabase()
    .from("worker_holidays")
    .delete()
    .eq("id", id);
  if (error) throw error;
}

