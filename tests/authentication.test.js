import test from "node:test";
import assert from "node:assert/strict";
import { resolvePostLoginRedirect } from "../public/js/auth/navigation.js";

test("post-login redirect keeps a valid destination within the signed-in user's role", () => {
  assert.equal(
    resolvePostLoginRedirect("/pages/worker/dashboard.html?tab=jobs", ["worker"]),
    "/pages/worker/dashboard.html?tab=jobs"
  );
});

test("post-login redirect rejects external and unauthorized destinations", () => {
  assert.equal(
    resolvePostLoginRedirect("https://example.com/", ["customer"]),
    "/pages/customer/dashboard.html"
  );
  assert.equal(
    resolvePostLoginRedirect("/pages/admin/dashboard.html", ["customer"]),
    "/pages/customer/dashboard.html"
  );
});

test("multi-role accounts choose a mode unless worker registration is pending", () => {
  assert.equal(
    resolvePostLoginRedirect(null, ["customer", "worker"]),
    "/pages/auth/select-role.html"
  );
  assert.equal(
    resolvePostLoginRedirect(null, ["customer", "worker"], true),
    "/pages/worker/registration.html"
  );
});
