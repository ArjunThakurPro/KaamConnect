import { supabase, SUPABASE_CONFIG_ERROR } from "../config/supabase.js";

export function requireSupabase() {
  if (SUPABASE_CONFIG_ERROR || !supabase) {
    throw new Error("Authentication is temporarily unavailable. Please try again later.");
  }
  return supabase;
}

export async function getSession() {
  const client = requireSupabase();
  const { data, error } = await client.auth.getSession();
  if (error) throw error;
  return data.session;
}

export async function getCurrentUser() {
  const client = requireSupabase();
  const { data, error } = await client.auth.getUser();
  if (error) throw error;
  return data.user;
}

export async function getUserRoles(userId) {
  const client = requireSupabase();
  const uid = userId || (await getCurrentUser())?.id;
  if (!uid) return [];
  const { data, error } = await client
    .from("user_roles")
    .select("role")
    .eq("user_id", uid);
  if (error) throw error;
  return (data || []).map((row) => row.role);
}

export async function logoutUser(options = {}) {
  const client = requireSupabase();
  const { error } = await client.auth.signOut();
  if (error) throw error;
  if (options.redirect !== false) {
    const target = options.redirect || "../auth/login.html";
    window.location.replace(target);
  }
}

export function onAuthStateChange(callback) {
  const client = requireSupabase();
  return client.auth.onAuthStateChange((event, session) => {
    callback(event, session);
  });
}
