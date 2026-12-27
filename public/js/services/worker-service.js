import { requireSupabase } from "../auth/session.js";

export async function getOwnWorkerProfile(userId) {
  const { data, error } = await requireSupabase()
    .from("worker_profiles")
    .select("id,user_id,display_name,bio,experience_years,hourly_rate,visiting_charge,service_radius_km,availability_status,verification_status")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function updateWorkerProfile(workerId, values) {
  const updates = {};
  ["display_name", "bio", "experience_years", "hourly_rate", "visiting_charge", "service_radius_km", "availability_status", "verification_status"].forEach((key) => {
    if (values[key] !== undefined) updates[key] = values[key];
  });
  const { data, error } = await requireSupabase().from("worker_profiles").update(updates).eq("id", workerId).select("*").maybeSingle();
  if (error) throw error;
  return data;
}

export async function getWorkerDashboardData(workerId) {
  const client = requireSupabase();
  const [bookings, reviews, areas, services, availability] = await Promise.all([
    client.from("bookings").select("id,booking_number,scheduled_start,estimated_price,final_price,booking_status,problem_description,addresses(address_line,city,state,pincode),worker_services(price,service_categories(name))").eq("worker_id", workerId).order("scheduled_start", { ascending: false }),
    client.from("reviews").select("id,rating,review_text,created_at").eq("worker_id", workerId).order("created_at", { ascending: false }),
    client.from("worker_service_areas").select("*").eq("worker_id", workerId),
    client.from("worker_services").select("id,category_id,price,description").eq("worker_id", workerId),
    client.from("worker_availability").select("*").eq("worker_id", workerId)
  ]);
  [bookings, reviews, areas, services, availability].forEach(({ error }) => { if (error) throw error; });
  return { bookings: bookings.data || [], reviews: reviews.data || [], areas: areas.data || [], services: services.data || [], availability: availability.data || [] };
}
