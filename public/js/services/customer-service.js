import { requireSupabase } from "../auth/session.js";

export async function getCustomerBookingCounts(userId) {
  const client = requireSupabase();
  const { data, error } = await client
    .from("bookings")
    .select("id,booking_status,scheduled_start")
    .eq("customer_id", userId);
  if (error) throw error;
  const bookings = data || [];
  const now = Date.now();
  return {
    total: bookings.length,
    upcoming: bookings.filter((b) => ["pending","accepted","in_progress"].includes(b.booking_status) && new Date(b.scheduled_start).getTime() >= now).length,
    completed: bookings.filter((b) => b.booking_status === "completed").length
  };
}

export async function getCustomerBookings(userId) {
  const client = requireSupabase();
  const { data, error } = await client
    .from("bookings")
    .select("id,booking_number,problem_description,scheduled_start,scheduled_end,estimated_price,final_price,booking_status,payment_received,cancellation_reason,worker_profiles(display_name),worker_services(price,description,category_id,service_categories(name)),addresses(address_line,city,state,pincode)")
    .eq("customer_id", userId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data || [];
}
