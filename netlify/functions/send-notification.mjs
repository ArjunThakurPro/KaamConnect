// Intentionally disabled scaffold: notification delivery is not implemented.
export default async function handler() {
  return new Response("Notification delivery is not implemented.", {
    status: 501,
    headers: { "content-type": "text/plain; charset=utf-8" },
  });
}
