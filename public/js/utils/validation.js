const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

const validationMessages = {
  invalidEmail: ["Enter a valid email address.", "कृपया सही ईमेल पता दर्ज करें।"],
  invalidMobile: ["Enter a valid 10-digit Indian mobile number.", "कृपया सही 10 अंकों का भारतीय मोबाइल नंबर दर्ज करें।"],
  invalidPincode: ["Enter a valid six-digit Indian PIN code.", "कृपया सही छह अंकों का भारतीय पिन कोड दर्ज करें।"],
  invalidPassword: ["Use at least 8 characters.", "कम से कम 8 अक्षरों का पासवर्ड दर्ज करें।"],
  passwordMismatch: ["Passwords do not match.", "पासवर्ड मेल नहीं खाते।"],
  invalidPrice: ["Enter a valid non-negative price.", "कृपया शून्य या उससे अधिक सही कीमत दर्ज करें।"],
  invalidExperience: ["Enter experience as a whole number from 0 to 60.", "अनुभव 0 से 60 के बीच पूर्ण संख्या में दर्ज करें।"],
  invalidRating: ["Choose a rating from 1 to 5 stars.", "1 से 5 स्टार के बीच रेटिंग चुनें।"],
  reviewTooLong: ["Reviews must be 1,000 characters or fewer.", "समीक्षा 1,000 अक्षरों से अधिक नहीं होनी चाहिए।"],
  invalidBookingTime: ["Select a future booking time with a valid end time.", "कृपया भविष्य का सही बुकिंग समय चुनें।"],
  invalidImage: ["Use a JPEG, PNG or WebP image within the allowed file size.", "निर्धारित आकार की JPEG, PNG या WebP तस्वीर चुनें।"]
};

export function validationMessage(key) {
  const messages = validationMessages[key];
  if (!messages) throw new Error(`Unknown validation message: ${key}`);
  const language = typeof document !== "undefined" && document.documentElement?.lang === "hi" ? 1 : 0;
  return messages[language];
}

export function isValidEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value ?? "").trim());
}

export function normalizeIndianMobile(value) {
  return String(value ?? "").replace(/[\s-]/g, "").replace(/^\+91/, "");
}

export function isValidIndianMobile(value) {
  return /^([6-9][0-9]{9})$/.test(normalizeIndianMobile(value));
}

export function isValidIndianPincode(value) {
  return /^[1-9][0-9]{5}$/.test(String(value ?? "").trim());
}

export function isValidNonNegativeNumber(value) {
  if (value === "" || value === null || value === undefined) return false;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0;
}

export function isValidExperience(value) {
  if (value === "" || value === null || value === undefined) return false;
  const number = Number(value);
  return Number.isInteger(number) && number >= 0 && number <= 60;
}

export function isValidRating(value) {
  return Number.isInteger(Number(value)) && Number(value) >= 1 && Number(value) <= 5;
}

export function isValidBookingWindow(start, end, now = Date.now()) {
  const startTime = new Date(start).getTime();
  const endTime = new Date(end).getTime();
  const currentTime = now instanceof Date ? now.getTime() : Number(now);
  return Number.isFinite(startTime) && Number.isFinite(endTime) &&
    Number.isFinite(currentTime) && startTime > currentTime && endTime > startTime;
}

export function isValidImageFile(file, maxBytes) {
  return Boolean(file && IMAGE_TYPES.has(file.type) &&
    Number.isFinite(file.size) && file.size > 0 &&
    Number.isFinite(maxBytes) && maxBytes > 0 && file.size <= maxBytes);
}
