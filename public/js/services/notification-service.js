import { requireSupabase } from "../auth/session.js";

export async function getNotifications(userId) {
  const { data, error } = await requireSupabase()
    .from("notifications")
    .select("id,title,message,type,is_read,created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data || [];
}

export async function markNotificationRead(id) {
  const { error } = await requireSupabase().from("notifications").update({ is_read: true }).eq("id", id);
  if (error) throw error;
}

export async function markAllNotificationsRead(userId) {
  const { error } = await requireSupabase().from("notifications").update({ is_read: true }).eq("user_id", userId).eq("is_read", false);
  if (error) throw error;
}
