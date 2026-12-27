const ICONS = {
  bolt: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m13 2-9 12h7l-1 8 9-12h-7l1-8Z"/></svg>',
  water: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2S5 10 5 15a7 7 0 0 0 14 0c0-5-7-13-7-13Z"/><path d="M8 15c0 2 2 4 4 4"/></svg>',
  carpenter: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14 4 6 6-10 10-6-6L14 4Z"/><path d="m12 6 6 6M6 16l2 2"/></svg>',
  ac: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M7 20h10M8 16v4M16 16v4M7 10h10"/></svg>',
  cleaning: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3h14l-2 7H7L5 3ZM7 10h10l-1 11H8L7 10Z"/><path d="M10 14h4"/></svg>',
  paint: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 3h14v5H4zM18 5h3v5h-3M8 8v3h8v4H8v6"/></svg>',
  appliance: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="2" width="14" height="20" rx="2"/><circle cx="12" cy="14" r="4"/><path d="M8 6h8"/></svg>',
  mechanic: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 6a5 5 0 0 0-6 6l-5 5 3 3 5-5a5 5 0 0 0 6-6l-3 3-3-3 3-3Z"/></svg>',
  cctv: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h13v10H4z"/><circle cx="10" cy="12" r="3"/><path d="m17 10 4-2v8l-4-2"/></svg>',
  garden: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22V10M12 13C7 13 4 10 4 5c5 0 8 3 8 8ZM12 17c5 0 8-3 8-8-5 0-8 3-8 8Z"/></svg>',
  default: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M8 12h8M12 8v8"/></svg>'
};

export function getCategoryIcon(iconName, categoryName = "") {
  const text = `${iconName || ""} ${categoryName}`.toLowerCase();
  if (text.includes("electric") || text.includes("bijli") || text.includes("बिजली")) return ICONS.bolt;
  if (text.includes("plumb") || text.includes("water") || text.includes("pipe") || text.includes("नल")) return ICONS.water;
  if (text.includes("carpenter") || text.includes("wood") || text.includes("बढ़ई")) return ICONS.carpenter;
  if (text.includes("ac ") || text.includes("cool") || text.includes("air")) return ICONS.ac;
  if (text.includes("clean") || text.includes("safai")) return ICONS.cleaning;
  if (text.includes("paint")) return ICONS.paint;
  if (text.includes("appliance") || text.includes("repair")) return ICONS.appliance;
  if (text.includes("mechanic") || text.includes("vehicle")) return ICONS.mechanic;
  if (text.includes("cctv") || text.includes("camera")) return ICONS.cctv;
  if (text.includes("garden") || text.includes("gardener")) return ICONS.garden;
  return ICONS[iconName] || ICONS.default;
}

export function createCategoryCard(category, onClick) {
  const card = document.createElement("button");
  card.type = "button";
  card.className = "category-card";
  card.dataset.categoryId = category.id;
  card.dataset.categoryName = category.name;
  card.innerHTML = `<span class="category-icon">${getCategoryIcon(category.icon, category.name)}</span><strong></strong>`;
  card.querySelector("strong").textContent = category.name;
  card.addEventListener("click", () => onClick(category));
  return card;
}
