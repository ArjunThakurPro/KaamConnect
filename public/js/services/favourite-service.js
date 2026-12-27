import { requireSupabase } from "../auth/session.js";

export async function getFavourites(userId) {
  const { data, error } = await requireSupabase()
    .from("favourites")
    .select("id,worker_id,created_at,worker_profiles(id,display_name,bio,experience_years,hourly_rate,visiting_charge,availability_status,verification_status)")
    .eq("customer_id", userId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data || [];
}

export async function isFavourite(userId, workerId) {
  const { data, error } = await requireSupabase()
    .from("favourites")
    .select("id")
    .eq("customer_id", userId)
    .eq("worker_id", workerId)
    .maybeSingle();
  if (error) throw error;
  return Boolean(data);
}

export async function addFavourite(userId, workerId) {
  const { error } = await requireSupabase().from("favourites").upsert(
    { customer_id: userId, worker_id: workerId },
    { onConflict: "customer_id,worker_id" }
  );
  if (error) throw error;
}

export async function removeFavourite(userId, workerId) {
  const { error } = await requireSupabase()
    .from("favourites")
    .delete()
    .eq("customer_id", userId)
    .eq("worker_id", workerId);
  if (error) throw error;
}
