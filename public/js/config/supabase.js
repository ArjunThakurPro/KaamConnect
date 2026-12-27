// Use only the browser-safe publishable key here, never a service-role key.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "./config.js";

function validateConfiguration(urlValue, keyValue) {
  if (!urlValue?.trim() || !keyValue?.trim()) {
    return "Supabase configuration is incomplete. Add your project URL and publishable key in public/js/config/config.js.";
  }

  let url;
  try {
    url = new URL(urlValue);
  } catch {
    return "The Supabase project URL is invalid. Copy the HTTPS Project URL from your Supabase project settings.";
  }

  if (
    url.protocol !== "https:" ||
    !url.hostname.endsWith(".supabase.co") ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  ) {
    return "The Supabase project URL is invalid. Use the HTTPS Project URL from your Supabase project settings.";
  }

  const isPublishableKey = /^sb_publishable_[A-Za-z0-9_-]+$/.test(keyValue);
  const isLegacyAnonKey = /^eyJ[A-Za-z0-9_.-]+$/.test(keyValue);
  if (!isPublishableKey && !isLegacyAnonKey) {
    return "The publishable key is missing or has an unrecognized format. Copy the publishable (or legacy anon) key from Supabase.";
  }

  return null;
}

export const SUPABASE_CONFIG_ERROR = validateConfiguration(
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY
);

export const supabase = SUPABASE_CONFIG_ERROR
  ? null
  : createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true
      }
    });

export function getSupabaseErrorMessage(error) {
  const code = String(error?.code || "").toUpperCase();
  const status = Number(error?.status || error?.statusCode);
  const message = String(error?.message || "").toLowerCase();

  if (code === "42P01" || code === "PGRST205") {
    return "The service_categories table was not found. Apply the project schema in Supabase, then try again.";
  }
  if (code === "42501" || status === 403) {
    return "Supabase denied database access. Check the table's SELECT grant and its Row Level Security policy for public reads.";
  }
  if (
    status === 401 ||
    code === "PGRST301" ||
    message.includes("invalid api key") ||
    message.includes("jwt")
  ) {
    return "Supabase rejected the publishable key. Check that the key in public/js/config/config.js belongs to this project.";
  }
  if (
    error instanceof TypeError ||
    message.includes("failed to fetch") ||
    message.includes("network")
  ) {
    return "Could not reach Supabase. Check your internet connection, project URL, and whether the project is available.";
  }

  return "Supabase returned an unexpected error. Check the project URL, database schema, and public read permissions, then retry.";
}

export default supabase;
