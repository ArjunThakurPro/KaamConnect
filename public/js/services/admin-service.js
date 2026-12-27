import { requireSupabase } from "../auth/session.js";

export async function safeCount(table, filters = {}) {
  const client = requireSupabase();
  let query = client.from(table).select("*", { count: "exact", head: true });
  Object.entries(filters).forEach(([key,value]) => { if (value !== undefined && value !== null) query = query.eq(key,value); });
  const { count, error } = await query;
  if (error) throw error;
  return count || 0;
}

export async function fetchAdminRows(table, options = {}) {
  const client = requireSupabase();
  let query = client.from(table).select(options.select || "*", { count: "exact" });
  if (options.eq) Object.entries(options.eq).forEach(([key,value]) => { if (value !== undefined && value !== null) query = query.eq(key,value); });
  if (options.order) query = query.order(options.order.column, { ascending: options.order.ascending !== false });
  if (options.limit) query = query.limit(options.limit);
  if (options.range) query = query.range(options.range[0], options.range[1]);
  const { data, error, count } = await query;
  if (error) throw error;
  return { data: data || [], count: count || 0 };
}

export async function decideWorkerVerification(workerId, decision, reason = "") {
  const client = requireSupabase();
  const { data, error } = await client.rpc("decide_worker_verification", {
    p_worker_id: workerId,
    p_decision: decision,
    p_reason: reason || null
  });
  if (error) throw error;
  return data;
}
