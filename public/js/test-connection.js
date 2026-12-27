import {
  getSupabaseErrorMessage,
  SUPABASE_CONFIG_ERROR,
  supabase
} from "./config/supabase.js";
import { getAllCategories } from "./services/category-service.js";

const retryButton = document.querySelector("#retry-connection");
const categoryRows = document.querySelector("#category-rows");
const categoryTotal = document.querySelector("#category-total");

function setStatus(id, state, message) {
  const element = document.querySelector(`#${id}`);
  element.className = `status status-${state}`;
  element.querySelector(".status-indicator").setAttribute("aria-hidden", "true");
  element.querySelector(".status-message").textContent = message;
}

function showCategories(categories) {
  categoryRows.replaceChildren();
  categoryTotal.textContent = String(categories.length);

  if (categories.length === 0) {
    const row = document.createElement("tr");
    const cell = document.createElement("td");
    cell.colSpan = 3;
    cell.className = "empty-state";
    cell.textContent = "No active categories found. The database is reachable; add active categories to see them here.";
    row.append(cell);
    categoryRows.append(row);
    return;
  }

  for (const category of categories) {
    const row = document.createElement("tr");
    for (const value of [category.name, category.description || "—", category.icon || "—"]) {
      const cell = document.createElement("td");
      cell.textContent = value;
      row.append(cell);
    }
    categoryRows.append(row);
  }
}

async function checkConnection() {
  retryButton.disabled = true;
  retryButton.querySelector(".button-label").textContent = "Checking...";
  categoryRows.replaceChildren();
  categoryTotal.textContent = "—";
  setStatus("client-status", supabase ? "success" : "error",
    supabase ? "Supabase client initialized. Credentials are not shown." : SUPABASE_CONFIG_ERROR);

  if (!supabase) {
    const message = SUPABASE_CONFIG_ERROR || "The Supabase client could not be initialized. Check the configuration.";
    setStatus("database-status", "error", message);
    setStatus("categories-status", "error", message);
    setStatus("auth-status", "error", "Authentication could not initialize until the Supabase client is configured.");
    retryButton.disabled = false;
    retryButton.querySelector(".button-label").textContent = "Retry connection";
    return;
  }

  setStatus("database-status", "loading", "Checking database access...");
  setStatus("categories-status", "loading", "Loading active service categories...");
  setStatus("auth-status", "loading", "Initializing Supabase authentication...");

  const categoryCheck = getAllCategories()
    .then((categories) => {
      setStatus("database-status", "success", "Database connection is working.");
      setStatus(
        "categories-status",
        "success",
        categories.length
          ? `${categories.length} active service ${categories.length === 1 ? "category" : "categories"} loaded.`
          : "Connected, but no active categories were found."
      );
      showCategories(categories);
    })
    .catch((error) => {
      const message = error.message || getSupabaseErrorMessage(error);
      setStatus("database-status", "error", message);
      setStatus("categories-status", "error", message);
      categoryRows.replaceChildren();
      categoryTotal.textContent = "—";
      const row = document.createElement("tr");
      const cell = document.createElement("td");
      cell.colSpan = 3;
      cell.className = "empty-state";
      cell.textContent = "Categories could not be loaded. Review the status above and retry.";
      row.append(cell);
      categoryRows.append(row);
    });

  const authCheck = supabase.auth.getSession()
    .then(({ error }) => {
      if (error) {
        throw error;
      }
      setStatus("auth-status", "success", "Supabase authentication initialized.");
    })
    .catch((error) => {
      setStatus("auth-status", "error", getSupabaseErrorMessage(error));
    });

  try {
    await Promise.all([categoryCheck, authCheck]);
  } finally {
    retryButton.disabled = false;
    retryButton.querySelector(".button-label").textContent = "Retry connection";
  }
}

retryButton.addEventListener("click", checkConnection);
checkConnection();
