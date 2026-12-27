import { requireSupabase } from "../auth/session.js";
import { isValidImageFile, validationMessage } from "../utils/validation.js";

export async function listPortfolio(userId) {
  const { data, error } = await requireSupabase().storage.from("worker-portfolio").list(userId, { sortBy: { column: "created_at", order: "desc" } });
  if (error) throw error;
  return data || [];
}

export async function uploadPortfolioImage(userId, file) {
  if (!isValidImageFile(file, 5 * 1024 * 1024)) throw new Error(validationMessage("invalidImage"));
  const extension = file.name.split(".").pop()?.toLowerCase() || "jpg";
  const fileName = `${crypto.randomUUID()}.${extension}`;
  const path = `${userId}/${fileName}`;
  const { error } = await requireSupabase().storage.from("worker-portfolio").upload(path, file, { cacheControl: "3600", upsert: false });
  if (error) throw error;
  return path;
}

export async function deletePortfolioImage(path) {
  const { error } = await requireSupabase().storage.from("worker-portfolio").remove([path]);
  if (error) throw error;
}

export function getPortfolioPublicUrl(path) {
  return requireSupabase().storage.from("worker-portfolio").getPublicUrl(path).data.publicUrl;
}
