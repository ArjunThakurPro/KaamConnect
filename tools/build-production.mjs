import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { resolve, relative } from "node:path";
import { existsSync } from "node:fs";

const source = resolve("public");
const output = resolve("dist");
const developmentOnlyFiles = new Set([
  "test-connection.html",
  "js/test-connection.js"
]);

await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
await cp(source, output, {
  recursive: true,
  filter(path) {
    return !developmentOnlyFiles.has(relative(source, path).replace(/\\/g, "/"));
  }
});

async function loadEnvironment() {
  const values = { ...process.env };
  const envPath = resolve(".env");
  if (!existsSync(envPath)) return values;

  const text = await readFile(envPath, "utf8");
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const separator = line.indexOf("=");
    if (separator < 1) continue;
    const key = line.slice(0, separator).trim();
    const value = line.slice(separator + 1).trim().replace(/^(['"])(.*)\1$/, "$2");
    if (!(key in process.env)) values[key] = value;
  }
  return values;
}

const environment = await loadEnvironment();
const supabaseUrl =
  environment.SUPABASE_URL ||
  environment.VITE_SUPABASE_URL ||
  "https://mglcpookrppqeezlfzzz.supabase.co";
const supabaseKey =
  environment.SUPABASE_PUBLISHABLE_KEY ||
  environment.SUPABASE_ANON_KEY ||
  environment.VITE_SUPABASE_PUBLISHABLE_KEY ||
  "sb_publishable_WRkNczP5ImAB9mm4fPmU5g_SMDxqJqV";

if (/service[_-]?role|SECRET|PASSWORD/i.test(supabaseKey)) {
  throw new Error("Refusing to place a private credential in browser configuration.");
}

await writeFile(
  resolve(output, "js/config/config.js"),
  `export const SUPABASE_URL = ${JSON.stringify(supabaseUrl)};\nexport const SUPABASE_PUBLISHABLE_KEY = ${JSON.stringify(supabaseKey)};\n`,
  "utf8"
);
