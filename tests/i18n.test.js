import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const publicRoot = fileURLToPath(new URL("../public/", import.meta.url));

async function listHtml(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(entries.map(async (entry) => {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) return listHtml(fullPath);
    return entry.isFile() && entry.name.endsWith(".html") ? [fullPath] : [];
  }));
  return nested.flat();
}

function translationKeys(dictionary, prefix = "") {
  return Object.entries(dictionary).flatMap(([key, value]) => {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    return value && typeof value === "object"
      ? translationKeys(value, fullKey)
      : [fullKey];
  }).sort();
}

test("English and Hindi locale files are valid and have matching keys", async () => {
  const [englishText, hindiText] = await Promise.all([
    readFile(path.join(publicRoot, "locales", "en.json"), "utf8"),
    readFile(path.join(publicRoot, "locales", "hi.json"), "utf8")
  ]);
  const english = JSON.parse(englishText);
  const hindi = JSON.parse(hindiText);

  assert.deepEqual(translationKeys(hindi), translationKeys(english));
  assert.equal(hindi.common.dashboard, "डैशबोर्ड");
  assert.equal(hindi.common.findWorkers, "कामगार खोजें");
  assert.equal(hindi.common.paymentPending, "भुगतान बाकी है");
  assert.equal(hindi.common.paymentReceived, "भुगतान प्राप्त हुआ");
  assert.equal(hindi.statuses.in_progress, "जारी");
});

test("every public HTML page loads the shared language initializer at the right depth", async () => {
  const pages = await listHtml(publicRoot);
  assert.ok(pages.length > 0);

  for (const page of pages) {
    const html = await readFile(page, "utf8");
    const script = html.match(/<script\s+type="module"\s+src="([^"]*language-init\.js)"><\/script>/);
    assert.ok(script, `${path.relative(publicRoot, page)} is missing the language initializer`);
    assert.equal(
      path.resolve(path.dirname(page), script[1]),
      path.join(publicRoot, "js", "language-init.js"),
      `${path.relative(publicRoot, page)} has an incorrect initializer path`
    );
  }
});
