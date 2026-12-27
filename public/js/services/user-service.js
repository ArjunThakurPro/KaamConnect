import { requireSupabase } from "../auth/session.js";

export async function getOwnProfile(userId) {
  const { data, error } = await requireSupabase()
    .from("profiles")
    .select("id,full_name,phone,profile_image,city,state")
    .eq("id", userId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function updateOwnProfile(userId, values) {
  const updates = { id: userId };
  if (values.fullName !== undefined) updates.full_name = values.fullName;
  if (values.phone !== undefined) updates.phone = values.phone;
  if (values.profileImage !== undefined) updates.profile_image = values.profileImage;
  if (values.city !== undefined) updates.city = values.city;
  if (values.state !== undefined) updates.state = values.state;
  const { data, error } = await requireSupabase()
    .from("profiles")
    .update(updates)
    .eq("id", userId)
    .select("id,full_name,phone,profile_image,city,state")
    .maybeSingle();
  if (error) throw error;
  return data;
}
