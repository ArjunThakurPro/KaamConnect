export function confirmAction({ title = "Confirm action", message = "Are you sure?", confirmLabel = "Confirm", danger = false } = {}) {
  return new Promise((resolve) => {
    const backdrop = document.createElement("div");
    backdrop.className = "admin-modal-backdrop";
    backdrop.innerHTML = `<div class="admin-modal" role="dialog" aria-modal="true" aria-label="${title}">
      <h2>${title}</h2><p>${message}</p>
      <div class="admin-modal-actions"><button class="admin-button secondary" data-action="cancel" type="button">Cancel</button><button class="admin-button ${danger ? "danger" : "primary"}" data-action="confirm" type="button">${confirmLabel}</button></div>
    </div>`;
    document.body.appendChild(backdrop);
    backdrop.addEventListener("click", (event) => {
      const action = event.target.dataset.action;
      if (!action) return;
      backdrop.remove();
      resolve(action === "confirm");
    });
  });
}
