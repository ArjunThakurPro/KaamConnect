import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const read = (file) => readFile(path.join(root, file), "utf8");

test("admin status changes use the authenticated Supabase RPC", async () => {
  const source = await read("public/js/admin/admin-crud.js");
  const guard = await read("public/js/auth/auth-guard.js");
  assert.match(source, /\.rpc\("kc_admin_set_account_status"/);
  assert.match(source, /p_target_user_id:row\.user_id/);
  assert.match(source, /p_account_status:accountStatus/);
  assert.doesNotMatch(source, /\/\.netlify\/functions\/account-status/);
  assert.match(guard, /\.rpc\("is_account_active"\)/);
});

test("the database RPC restricts status changes and writes an audit record", async () => {
  const sql = await read("supabase/fixes/fix-account-suspension.sql");
  assert.match(sql, /create or replace function public\.kc_admin_set_account_status/i);
  assert.match(sql, /not public\.is_admin\(\)/i);
  assert.match(sql, /p_target_user_id = v_admin_id/i);
  assert.match(sql, /ur\.role = 'admin'/i);
  assert.match(sql, /p_account_status not in \('active','suspended'\)/i);
  assert.match(sql, /then 'account_suspended'[\s\S]*else 'account_reactivated'/i);
  assert.match(sql, /admin_audit_logs\(admin_id, action, target_type, target_id\)/i);
  assert.match(sql, /revoke all on function public\.kc_admin_set_account_status\(uuid, text\) from public, anon/i);
  assert.match(sql, /grant execute on function public\.kc_admin_set_account_status\(uuid, text\) to authenticated/i);
});

test("suspended accounts are removed from discovery and booking mutations", async () => {
  const sql = await read("supabase/fixes/fix-account-suspension.sql");
  assert.match(sql, /create policy worker_profiles_public_read[\s\S]*kc_is_active_worker\(id\)/i);
  assert.match(sql, /create policy worker_services_public_read[\s\S]*kc_is_active_worker\(worker_services\.worker_id\)/i);
  assert.match(sql, /create trigger kc_guard_booking_participants[\s\S]*before insert or update of booking_status/i);
  assert.match(sql, /create policy suspended_accounts_block[\s\S]*public\.is_account_active\(\)/i);
});
