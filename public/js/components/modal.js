export function openModal(title, content) {
  let backdrop = document.querySelector("#modal-backdrop");
  if (!backdrop) {
    backdrop = document.createElement("div");
    backdrop.id = "modal-backdrop";
    backdrop.className = "modal-backdrop";
    backdrop.innerHTML = '<div class="app-modal" role="dialog" aria-modal="true"><div class="app-modal-header"><h2></h2><button type="button" class="app-modal-close" aria-label="Close">×</button></div><div class="app-modal-body"></div></div>';
    document.body.appendChild(backdrop);
  }
  backdrop.querySelector("h2").textContent = title;
  backdrop.querySelector(".app-modal-body").replaceChildren(content);
  backdrop.hidden = false;
  backdrop.querySelector(".app-modal-close").onclick = () => { backdrop.hidden = true; };
  backdrop.onclick = (event) => { if (event.target === backdrop) backdrop.hidden = true; };
}
