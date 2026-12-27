import { requireSupabase } from "../auth/session.js";
import { isValidBookingWindow, validationMessage } from "../utils/validation.js";

export async function createBooking({ workerId, serviceId, addressId, problemDescription, scheduledStart, scheduledEnd }) {
  if (!isValidBookingWindow(scheduledStart, scheduledEnd)) {
    throw new Error(validationMessage("invalidBookingTime"));
  }
  const start = new Date(scheduledStart);
  const end = new Date(scheduledEnd);
  const { data, error } = await requireSupabase().rpc("create_booking", {
    p_worker_id: workerId,
    p_service_id: serviceId,
    p_address_id: addressId,
    p_problem_description: problemDescription,
    p_scheduled_start: start.toISOString(),
    p_scheduled_end: end.toISOString()
  });
  if (error) throw error;
  return data;
}

export async function getBookingById(bookingId) {
  const { data, error } = await requireSupabase()
    .from("bookings")
    .select("id,booking_number,scheduled_start,scheduled_end,estimated_price,booking_status")
    .eq("id", bookingId)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("Booking was created but details could not be loaded");
  return data;
}

export async function cancelBooking(bookingId, reason) {
  const { error } = await requireSupabase().rpc("change_booking_status", {
    p_booking_id: bookingId,
    p_new_status: "cancelled",
    p_cancellation_reason: reason
  });
  if (error) throw error;
}

export async function respondToWorkerPayment(bookingId, received) {
  const { error } = await requireSupabase().rpc("kc_worker_payment_response", {
    p_booking_id: bookingId,
    p_received: received
  });
  if (error) throw error;
}

export async function getCustomerBookings(userId) {
  const { data, error } = await requireSupabase()
    .from("bookings")
    .select("id,booking_number,scheduled_start,scheduled_end,estimated_price,final_price,booking_status,payment_received,payment_confirmed_at,cancellation_reason,problem_description,worker_profiles(display_name),worker_services(price,description,service_categories(name)),addresses(address_line,city,state,pincode)")
    .eq("customer_id", userId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data || [];
}
