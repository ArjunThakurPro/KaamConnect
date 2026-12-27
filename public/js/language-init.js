import { initializeLanguage, reportLanguageError } from "./utils/i18n.js?v=2";

window.addEventListener("error", (event) => {
  console.error("[app] An unexpected browser error occurred.", event.error || event.message);
  document.documentElement.dataset.appError = "true";
});

window.addEventListener("unhandledrejection", (event) => {
  console.error("[app] An unhandled request or promise failed.", event.reason);
  document.documentElement.dataset.appError = "true";
});

initializeLanguage().catch(reportLanguageError);
