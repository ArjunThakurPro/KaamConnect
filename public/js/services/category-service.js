import {
  getSupabaseErrorMessage,
  SUPABASE_CONFIG_ERROR,
  supabase
} from "../config/supabase.js";

const CATEGORY_FIELDS = "id,name,description,icon,is_active,created_at";

function requireClient() {
  if (SUPABASE_CONFIG_ERROR) {
    throw new Error(SUPABASE_CONFIG_ERROR);
  }
  if (!supabase) {
    throw new Error("The Supabase client could not be initialized. Check the configuration and reload the page.");
  }
}

async function runCategoryQuery(query) {
  requireClient();
  const { data, error } = await query;
  if (error) {
    throw new Error(getSupabaseErrorMessage(error));
  }
  return data;
}

export async function getAllCategories() {
  requireClient();
  const categories = await runCategoryQuery(
    supabase
      .from("service_categories")
      .select(CATEGORY_FIELDS)
      .eq("is_active", true)
      .order("name", { ascending: true })
  );
  return categories ?? [];
}

export async function getCategoryById(id) {
  if (typeof id !== "string" || !id.trim()) {
    throw new Error("A category ID is required to look up a service category.");
  }

  requireClient();
  const category = await runCategoryQuery(
    supabase
      .from("service_categories")
      .select(CATEGORY_FIELDS)
      .eq("is_active", true)
      .eq("id", id.trim())
      .maybeSingle()
  );
  return category;
}

export async function searchCategories(searchTerm) {
  if (typeof searchTerm !== "string") {
    throw new Error("Enter text to search service categories.");
  }

  const term = searchTerm.trim();
  if (!term) {
    return getAllCategories();
  }

  requireClient();
  const categories = await runCategoryQuery(
    supabase
      .from("service_categories")
      .select(CATEGORY_FIELDS)
      .eq("is_active", true)
      .ilike("name", `%${term}%`)
      .order("name", { ascending: true })
  );
  return categories ?? [];
}
