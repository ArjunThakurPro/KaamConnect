import test from "node:test";
import assert from "node:assert/strict";
import { openWorkerPaymentConfirmation } from "../public/js/components/worker-payment-confirmation.js";
import { getBookingPaymentStatus } from "../public/js/utils/booking-payment-status.js";

test("null payment state is awaiting worker confirmation", () => {
  assert.deepEqual(getBookingPaymentStatus(null), {
    label: "Awaiting Worker Confirmation",
    className: "awaiting"
  });
});

test("true payment state displays only received status", () => {
  assert.deepEqual(getBookingPaymentStatus(true), {
    label: "Payment Received",
    className: "received"
  });
});

test("false payment state displays only pending status", () => {
  assert.deepEqual(getBookingPaymentStatus(false), {
    label: "Payment Pending",
    className: "pending"
  });
});

test("worker confirmation modal has exactly the two bilingual response buttons", () => {
  let listeners;
  const dialog = {
    addEventListener(name, listener) { listeners[name] = listener; },
    close() {},
    remove() {},
    showModal() {}
  };
  const previousDocument = globalThis.document;
  listeners = {};
  globalThis.document = {
    createElement: (tag) => {
      assert.equal(tag, "dialog");
      return dialog;
    },
    body: { appendChild: (element) => assert.equal(element, dialog) }
  };
  try {
    openWorkerPaymentConfirmation(() => {});
  } finally {
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
  }

  assert.equal((dialog.innerHTML.match(/<button\b/g) || []).length, 2);
  assert.match(dialog.innerHTML, /Have you received the payment\?/);
  assert.match(dialog.innerHTML, /क्या आपको भुगतान मिल गया है\?/);
  assert.match(dialog.innerHTML, /Yes, Payment Received/);
  assert.match(dialog.innerHTML, /हाँ, भुगतान मिल गया/);
  assert.match(dialog.innerHTML, /No, Payment Not Received/);
  assert.match(dialog.innerHTML, /नहीं, भुगतान नहीं मिला/);
});

test("worker modal returns the selected received or pending response", () => {
  for (const [action, expected] of [
    ["payment-received-action", true],
    ["payment-pending-action", false]
  ]) {
    let listener;
    let actual;
    const dialog = {
      addEventListener(name, callback) {
        if (name === "click") listener = callback;
      },
      close() {},
      remove() {},
      showModal() {}
    };
    const previousDocument = globalThis.document;
    globalThis.document = {
      createElement: () => dialog,
      body: { appendChild() {} }
    };
    try {
      openWorkerPaymentConfirmation((received) => { actual = received; });
    } finally {
      if (previousDocument === undefined) delete globalThis.document;
      else globalThis.document = previousDocument;
    }
    listener({
      target: {
        closest: () => ({
          classList: { contains: (className) => className === action }
        })
      }
    });
    assert.equal(actual, expected);
  }
});
