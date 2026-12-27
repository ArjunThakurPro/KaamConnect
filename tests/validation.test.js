import test from "node:test";
import assert from "node:assert/strict";
import {
  isValidEmail,
  isValidExperience,
  isValidImageFile,
  isValidIndianMobile,
  isValidIndianPincode,
  isValidNonNegativeNumber,
  isValidRating,
  normalizeIndianMobile,
  validationMessage
} from "../public/js/utils/validation.js";

test("email, Indian mobile number and PIN code validators reject malformed input", () => {
  assert.equal(isValidEmail(" person@example.in "), true);
  assert.equal(isValidEmail("person@localhost"), false);
  assert.equal(isValidIndianMobile("+91 98765-43210"), true);
  assert.equal(normalizeIndianMobile("+91 98765-43210"), "9876543210");
  assert.equal(isValidIndianMobile("5876543210"), false);
  assert.equal(isValidIndianPincode("281001"), true);
  assert.equal(isValidIndianPincode("028100"), false);
});

test("worker prices, experience and ratings enforce database-compatible bounds", () => {
  assert.equal(isValidNonNegativeNumber(0), true);
  assert.equal(isValidNonNegativeNumber(Infinity), false);
  assert.equal(isValidNonNegativeNumber(-0.01), false);
  assert.equal(isValidExperience(60), true);
  assert.equal(isValidExperience(1.5), false);
  assert.equal(isValidRating(5), true);
  assert.equal(isValidRating(0), false);
});

test("profile image validation checks MIME type, size and empty files", () => {
  assert.equal(isValidImageFile({ type: "image/webp", size: 1024 }, 2048), true);
  assert.equal(isValidImageFile({ type: "image/svg+xml", size: 512 }, 2048), false);
  assert.equal(isValidImageFile({ type: "image/jpeg", size: 4096 }, 2048), false);
  assert.equal(isValidImageFile({ type: "image/png", size: 0 }, 2048), false);
});

test("validation messages follow the selected English or Hindi language", () => {
  const originalDocument = globalThis.document;
  try {
    globalThis.document = { documentElement: { lang: "hi" } };
    assert.match(validationMessage("invalidPincode"), /पिन कोड/);
    globalThis.document.documentElement.lang = "en";
    assert.match(validationMessage("invalidPincode"), /six-digit/);
  } finally {
    if (originalDocument === undefined) delete globalThis.document;
    else globalThis.document = originalDocument;
  }
});
