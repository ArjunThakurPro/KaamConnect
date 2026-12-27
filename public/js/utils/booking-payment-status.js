export function getBookingPaymentStatus(paymentReceived) {
  if (paymentReceived === true) {
    return { label: "Payment Received", className: "received" };
  }
  if (paymentReceived === false) {
    return { label: "Payment Pending", className: "pending" };
  }
  return { label: "Awaiting Worker Confirmation", className: "awaiting" };
}
