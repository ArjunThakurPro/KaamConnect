import { requireSupabase } from "../auth/session.js";
import { isValidRating, validationMessage } from "../utils/validation.js";

export async function getCustomerReviews(userId) {
  const { data, error } = await requireSupabase()
    .from("reviews")
    .select("id,rating,review_text,created_at,worker_profiles(display_name)")
    .eq("customer_id", userId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data || [];
}

export async function getEligibleBookings(userId) {
  const client = requireSupabase();
  const { data, error } = await client
    .from("bookings")
    .select("id,booking_number,worker_id,worker_profiles(display_name)")
    .eq("customer_id", userId)
    .eq("booking_status", "completed");
  if (error) throw error;
  const { data: reviews, error: reviewsError } = await client
    .from("reviews")
    .select("booking_id")
    .eq("customer_id", userId);
  if (reviewsError) throw reviewsError;
  const reviewed = new Set((reviews || []).map((review) => review.booking_id));
  return (data || []).filter((booking) => !reviewed.has(booking.id));
}

export async function submitReview({ bookingId, rating, text }) {
  if (!isValidRating(rating)) throw new Error(validationMessage("invalidRating"));
  if (String(text || "").length > 1000) throw new Error(validationMessage("reviewTooLong"));
  const client = requireSupabase();
  const { error: userError } = await client.auth.getUser();
  if (userError) throw userError;
  const { error } = await client.rpc("submit_review", {
    p_booking_id: bookingId,
    p_rating: rating,
    p_review_text: text
  });
  if (error) throw error;
}
