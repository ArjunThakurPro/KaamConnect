export function openWorkerPaymentConfirmation(onConfirm) {
  const dialog = document.createElement("dialog");
  dialog.className = "worker-payment-dialog";
  dialog.innerHTML = `
    <h2>Have you received the payment?</h2>
    <p lang="hi">क्या आपको भुगतान मिल गया है?</p>
    <div class="worker-payment-dialog-actions">
      <button type="button" class="payment-received-action">
        Yes, Payment Received<br><span lang="hi">हाँ, भुगतान मिल गया</span>
      </button>
      <button type="button" class="payment-pending-action">
        No, Payment Not Received<br><span lang="hi">नहीं, भुगतान नहीं मिला</span>
      </button>
    </div>`;
  dialog.addEventListener("cancel", (event) => event.preventDefault());
  dialog.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    const received = button.classList.contains("payment-received-action");
    dialog.close();
    dialog.remove();
    onConfirm(received);
  });
  document.body.appendChild(dialog);
  dialog.showModal();
  return dialog;
}
