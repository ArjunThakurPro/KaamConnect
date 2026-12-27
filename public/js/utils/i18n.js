const languages = new Set(["en", "hi"]);
const dictionaries = new Map();
const pendingDictionaries = new Map();
const originalText = new WeakMap();
let activeLanguage = "en";
let activeDictionary = null;
let initialization;
let delegatedEventsBound = false;
let languageRequest = 0;

function getDictionaryValue(dictionary, key) {
  return key.split(".").reduce((value, part) => value?.[part], dictionary);
}

function flattenDictionary(dictionary, prefix = "", entries = []) {
  for (const [key, value] of Object.entries(dictionary)) {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (typeof value === "string") entries.push([fullKey, value]);
    else if (value && typeof value === "object" && !Array.isArray(value)) {
      flattenDictionary(value, fullKey, entries);
    }
  }
  return entries;
}

async function fetchDictionary(language) {
  if (dictionaries.has(language)) return dictionaries.get(language);
  if (pendingDictionaries.has(language)) return pendingDictionaries.get(language);

  const request = fetch(new URL(`../../locales/${language}.json`, import.meta.url))
    .then((response) => {
      if (!response.ok) {
        throw new Error(`Could not load ${language} translations (${response.status})`);
      }
      return response.json();
    })
    .then((dictionary) => {
      if (!dictionary || typeof dictionary !== "object" || Array.isArray(dictionary)) {
        throw new Error(`Invalid ${language} translation dictionary`);
      }
      dictionaries.set(language, dictionary);
      return dictionary;
    })
    .finally(() => pendingDictionaries.delete(language));

  pendingDictionaries.set(language, request);
  return request;
}

export function t(key, values = {}) {
  const value = getDictionaryValue(activeDictionary || {}, key);
  if (typeof value !== "string") return key;
  return value.replace(/\{([^}]+)\}/g, (match, name) =>
    Object.hasOwn(values, name) ? String(values[name]) : match
  );
}

export function translateText(text) {
  const source = String(text);
  if (activeLanguage === "en") return source;
  const match = flattenDictionary(dictionaries.get("en") || {})
    .find(([, value]) => value === source);
  if (!match) return source;
  const translation = getDictionaryValue(activeDictionary || {}, match[0]);
  return typeof translation === "string" ? translation : source;
}

export function translatePage() {
  if (!activeDictionary || typeof document === "undefined") return;

  document.querySelectorAll("[data-i18n]").forEach((element) => {
    const value = getDictionaryValue(activeDictionary, element.dataset.i18n);
    if (typeof value === "string" && element.textContent !== value) {
      element.textContent = value;
    }
  });

  const attributes = [
    ["data-i18n-placeholder", "placeholder"],
    ["data-i18n-label", "aria-label"],
    ["data-i18n-title", "title"],
    ["data-i18n-value", "value"]
  ];
  attributes.forEach(([dataAttribute, attribute]) => {
    document.querySelectorAll(`[${dataAttribute}]`).forEach((element) => {
      const value = getDictionaryValue(activeDictionary, element.getAttribute(dataAttribute));
      if (typeof value === "string" && element.getAttribute(attribute) !== value) {
        element.setAttribute(attribute, value);
      }
    });
  });

  const attributeTranslations = new Map(
    flattenDictionary(dictionaries.get("en") || {}).map(([key, value]) => [
      value,
      getDictionaryValue(activeDictionary, key)
    ]).filter(([, value]) => typeof value === "string")
  );
  for (const attribute of ["placeholder", "aria-label", "title"]) {
    document.querySelectorAll(`[${attribute}]`).forEach((element) => {
      if (element.hasAttribute(`data-i18n-${attribute}`)) return;
      const source = element.getAttribute(`data-i18n-source-${attribute}`) ??
        element.getAttribute(attribute);
      if (!element.hasAttribute(`data-i18n-source-${attribute}`)) {
        element.setAttribute(`data-i18n-source-${attribute}`, source);
      }
      const translation = attributeTranslations.get(source);
      const value = activeLanguage === "en" ? source
        : typeof translation === "string" ? translation
          : source;
      if (element.getAttribute(attribute) !== value) element.setAttribute(attribute, value);
    });
  }

  document.querySelectorAll("[data-i18n-status]").forEach((element) => {
    const value = getDictionaryValue(activeDictionary, `statuses.${element.dataset.i18nStatus}`);
    if (typeof value === "string" && element.textContent !== value) {
      element.textContent = value;
    }
  });

  const englishToTranslation = new Map(
    flattenDictionary(dictionaries.get("en") || {}).map(([key, value]) => [
      value,
      getDictionaryValue(activeDictionary, key)
    ]).filter(([, value]) => typeof value === "string")
  );
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let node = walker.nextNode();
  while (node) {
    const parent = node.parentElement;
    if (parent && !parent.closest(
      "script,style,noscript,textarea,[data-i18n-preserve],.customer-name,.profile-name,.customer-brand,.admin-brand,.brand-kaam,.brand-connect,.worker-card h3"
    )) {
      const source = originalText.get(node) ?? node.nodeValue;
      if (!originalText.has(node)) originalText.set(node, source);
      const leading = source.match(/^\s*/)?.[0] || "";
      const trailing = source.match(/\s*$/)?.[0] || "";
      const content = source.slice(leading.length, source.length - trailing.length);
      const translation = englishToTranslation.get(content);
      const translated = activeLanguage === "en" ? source
        : typeof translation === "string" ? `${leading}${translation}${trailing}`
          : source;
      if (node.nodeValue !== translated) node.nodeValue = translated;
    }
    node = walker.nextNode();
  }
  if (!document.documentElement.hasAttribute("data-i18n-source-title")) {
    document.documentElement.dataset.i18nSourceTitle = document.title;
  }
  const sourceTitle = document.documentElement.dataset.i18nSourceTitle;
  const translatedTitle = activeLanguage === "en" ? sourceTitle
    : englishToTranslation.get(sourceTitle) || sourceTitle;
  if (document.title !== translatedTitle) document.title = translatedTitle;

  document.querySelectorAll("[data-language]").forEach((button) => {
    const selected = button.dataset.language === activeLanguage;
    button.classList.toggle("active", selected);
    button.setAttribute("aria-pressed", String(selected));
  });
  document.querySelectorAll("#admin-language").forEach((select) => {
    select.value = activeLanguage;
  });
}

export async function setLanguage(language) {
  if (!languages.has(language)) throw new RangeError(`Unsupported language: ${language}`);
  const request = ++languageRequest;
  const [dictionary] = await Promise.all([
    fetchDictionary(language),
    fetchDictionary("en")
  ]);
  if (request !== languageRequest) return activeLanguage;
  activeLanguage = language;
  activeDictionary = dictionary;
  localStorage.setItem("kaamLanguage", language);
  document.documentElement.lang = language;
  translatePage();
  window.dispatchEvent(new CustomEvent("kaam-language-change", { detail: language }));
  return language;
}

export function getLanguage() {
  return activeLanguage;
}

export function initializeLanguage() {
  if (initialization) return initialization;
  bindDelegatedEvents();
  const observer = new MutationObserver(() => translatePage());
  observer.observe(document.documentElement, { childList: true, subtree: true });

  let preferredLanguage = "en";
  const storedLanguage = localStorage.getItem("kaamLanguage");
  const legacyLanguage = localStorage.getItem("kaam-language");
  if (languages.has(storedLanguage)) preferredLanguage = storedLanguage;
  else if (languages.has(legacyLanguage)) preferredLanguage = legacyLanguage;

  initialization = setLanguage(preferredLanguage);
  return initialization;
}

function bindDelegatedEvents() {
  if (delegatedEventsBound) return;
  delegatedEventsBound = true;
  document.addEventListener("click", (event) => {
    const target = event.target instanceof Element ? event.target : null;
    const button = target?.closest("[data-language]");
    if (!button) return;
    void setLanguage(button.dataset.language).catch(reportLanguageError);
  });
  document.addEventListener("change", (event) => {
    const target = event.target;
    if (target instanceof HTMLSelectElement && target.id === "admin-language") {
      void setLanguage(target.value).catch(reportLanguageError);
    }
  });
}

export function reportLanguageError(error) {
  console.error("[language] Could not apply the selected language.", error);
  document.documentElement.dataset.languageError = error.message;
  window.dispatchEvent(new CustomEvent("kaam-language-error", { detail: error }));
}

export const loadLanguage = setLanguage;
export const getCurrentLanguage = getLanguage;
export const applyTranslations = translatePage;

if (typeof window !== "undefined") {
  Object.assign(window, { t, setLanguage, getLanguage, translatePage, translateText, initializeLanguage });
}
