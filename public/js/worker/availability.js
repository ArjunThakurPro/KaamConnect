import { requireRole } from "../auth/auth-guard.js";
import { handleLogout } from "../auth/logout.js";
import { getOwnProfile } from "../services/user-service.js";
import { getNotifications } from "../services/notification-service.js";
import { getOwnWorkerProfile, updateWorkerProfile } from "../services/worker-service.js";
import {
  getAvailability,
  saveAvailability,
  validateAvailabilitySlots,
  getWorkerHolidays,
  addWorkerHoliday,
  deleteWorkerHoliday
} from "../services/availability-service.js";
import { renderWorkerSidebar } from "../components/worker-sidebar.js";
import { renderWorkerNavbar } from "../components/worker-navbar.js";
import { showToast } from "../components/toast.js";
import { translateText } from "../utils/i18n.js?v=2";

const auth = await requireRole(["worker"]);
if (auth) {
  initialize(auth).catch((error) => {
    console.error("Could not initialize worker availability", error);
    showToast(error.message || "Could not load worker availability", "error");
  });
}

async function initialize(auth) {
  renderWorkerSidebar("availability");
  const [profile, worker, notifications] = await Promise.all([
    getOwnProfile(auth.user.id).catch((error) => {
      console.error("Could not load worker display profile", error);
      showToast(error.message || "Could not load your profile details", "error");
      return null;
    }),
    getOwnWorkerProfile(auth.user.id),
    getNotifications(auth.user.id).catch((error) => {
      console.error("Could not load worker notifications", error);
      showToast(error.message || "Could not load notifications", "error");
      return [];
    })
  ]);
  if (!worker) {
    showToast("Complete your worker profile before setting availability.", "error");
    window.location.replace("profile.html");
    return;
  }
  renderWorkerNavbar(profile?.full_name || worker.display_name, worker, notifications.filter((item) => !item.is_read).length);
  document.querySelector("#worker-logout")?.addEventListener("click", handleLogout);

  const form = document.querySelector("#availability-form");
  const list = document.querySelector("#availability-list");
  const saveButton = document.querySelector("#availability-save");
  const addButton = document.querySelector("#availability-add");
  const modeSelect = document.querySelector("#availability-mode");
  const startInput = document.querySelector("#availability-start");
  const endInput = document.querySelector("#availability-end");
  const daysSelect = document.querySelector("#availability-days");
  const validationMessage = document.querySelector("#availability-validation");
  let slots = [];
  const deletedIds = new Set();
  let dirty = false;
  let saving = false;
  let slotsLoading = true;
  let slotsLoadError = false;
  let draftNumber = 0;

  document.querySelectorAll("[data-status]").forEach((button) => {
    button.classList.toggle("active", button.dataset.status === worker.availability_status);
    button.addEventListener("click", async () => {
      button.disabled = true;
      try {
        await updateWorkerProfile(worker.id, { availability_status: button.dataset.status });
        worker.availability_status = button.dataset.status;
        document.querySelectorAll("[data-status]").forEach((item) => item.classList.toggle("active", item === button));
        showToast("Availability updated");
      } catch (error) {
        showToast(error.message || "Could not update availability", "error");
      } finally {
        button.disabled = false;
      }
    });
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    addHours();
  });
  addButton.addEventListener("click", addHours);
  modeSelect.addEventListener("change", updateMode);
  list.addEventListener("input", updateSlot);
  list.addEventListener("change", updateSlot);
  list.addEventListener("click", (event) => {
    const button = event.target instanceof Element ? event.target.closest("[data-remove-slot]") : null;
    if (!button) return;
    removeSlot(button.closest("[data-slot-key]")?.dataset.slotKey);
  });
  saveButton.addEventListener("click", saveChanges);

  const holidayDate = document.querySelector("#holiday-date");
  const holidayList = document.querySelector("#holiday-list");
  holidayDate.min = kolkataToday();
  document.querySelector("#holiday-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const submitButton = event.currentTarget.querySelector('button[type="submit"]');
    submitButton.disabled = true;
    try {
      await addWorkerHoliday(worker.id, holidayDate.value);
      holidayDate.value = "";
      showToast("Holiday saved");
      await loadHolidays(worker.id);
    } catch (error) {
      showToast(error.message || "Could not save holiday", "error");
    } finally {
      submitButton.disabled = false;
    }
  });
  holidayList.addEventListener("click", async (event) => {
    const button = event.target instanceof Element ? event.target.closest("[data-delete-holiday]") : null;
    if (!button) return;
    const holidayId = button.closest("[data-holiday]")?.dataset.holiday;
    if (!holidayId || !confirm(translateText("Remove this holiday?"))) return;
    button.disabled = true;
    try {
      await deleteWorkerHoliday(holidayId);
      showToast("Holiday removed");
      await loadHolidays(worker.id);
    } catch (error) {
      showToast(error.message || "Could not remove holiday", "error");
    } finally {
      button.disabled = false;
    }
  });

  updateMode();
  list.innerHTML = '<div class="worker-empty">Loading working hours…</div>';
  saveButton.disabled = true;
  try {
    const savedSlots = await getAvailability(worker.id);
    const drafts = slots.filter((slot) => !slot.id);
    slots = savedSlots.map((slot) => ({ ...slot, key: slot.id })).concat(drafts);
    renderSlots();
  } catch (error) {
    slotsLoadError = true;
    showToast(error.message || "Could not load working hours", "error");
  } finally {
    slotsLoading = false;
    renderSlots();
  }
  await loadHolidays(worker.id);

  function addHours() {
    const selectedDays = Array.from(daysSelect.selectedOptions, (option) => Number(option.value));
    if (!selectedDays.length) {
      setValidationMessage("Select at least one weekday.");
      return;
    }
    const isClosingDays = modeSelect.value === "closed";
    const start = isClosingDays ? "00:00" : startInput.value;
    const end = isClosingDays ? "23:59" : endInput.value;
    if (!isClosingDays && (!start || !end)) {
      setValidationMessage("Enter both a start time and an end time.");
      return;
    }
    if (!isClosingDays && start === end) {
      setValidationMessage("Start and end times must be different.");
      return;
    }

    const updatedSlots = [...slots];
    const newlyDeleted = [];
    for (const day of selectedDays) {
      const removed = updatedSlots.filter((slot) => Number(slot.day_of_week) === day && (isClosingDays || isClosedAllDay(slot)));
      removed.forEach((slot) => {
        if (slot.id) newlyDeleted.push(slot.id);
      });
      updatedSlots.splice(0, updatedSlots.length, ...updatedSlots.filter((slot) => !removed.includes(slot)));
      updatedSlots.push({
        key: `draft-${Date.now()}-${draftNumber++}`,
        day_of_week: day,
        start_time: start,
        end_time: end,
        is_available: !isClosingDays
      });
      try {
        validateAvailabilitySlots(updatedSlots);
      } catch (error) {
        setValidationMessage(error.message || "These hours conflict with an existing time slot.");
        showToast(error.message || "These hours conflict with an existing time slot.", "error");
        return;
      }
    }
    newlyDeleted.forEach((id) => deletedIds.add(id));
    slots = updatedSlots;
    dirty = true;
    renderSlots();
    setValidationMessage(isClosingDays ? "Selected days are marked closed locally. Save changes to apply." : "Hours added locally. Edit them below, then save changes to apply.", "success");
    showToast(isClosingDays ? "Selected days marked closed. Save to apply." : "Hours added. Edit them below or save to apply.");
  }

  function updateSlot(event) {
    const control = event.target;
    if (!(control instanceof HTMLInputElement || control instanceof HTMLSelectElement)) return;
    const row = control.closest("[data-slot-key]");
    const slot = slots.find((item) => item.key === row?.dataset.slotKey);
    if (!slot) return;
    if (control.dataset.field === "day_of_week") slot.day_of_week = Number(control.value);
    if (control.dataset.field === "start_time") slot.start_time = control.value;
    if (control.dataset.field === "end_time") slot.end_time = control.value;
    if (control.dataset.field === "is_available") slot.is_available = control.value === "true";
    dirty = true;
    saveButton.disabled = false;
    refreshValidationMessage();
  }

  function removeSlot(key) {
    const slot = slots.find((item) => item.key === key);
    if (!slot) return;
    markRemoved(slot);
    slots = slots.filter((item) => item !== slot);
    dirty = true;
    renderSlots();
    refreshValidationMessage();
  }

  function markRemoved(slot) {
    if (slot.id) deletedIds.add(slot.id);
    slots = slots.filter((item) => item !== slot);
  }

  async function saveChanges() {
    if (saving || slotsLoading || !dirty) return;
    try {
      validateAvailabilitySlots(slots);
    } catch (error) {
      setValidationMessage(error.message || "Review your working hours before saving.");
      showToast(error.message || "Review your working hours before saving.", "error");
      return;
    }
    if (!confirm(translateText("Save these working-hours changes to your profile?"))) return;

    saving = true;
    setEditorDisabled(true);
    saveButton.textContent = "Saving…";
    try {
      const saved = await saveAvailability(worker.id, slots, Array.from(deletedIds));
      slots = saved.map((slot) => ({ ...slot, key: slot.id }));
      deletedIds.clear();
      dirty = false;
      renderSlots();
      setValidationMessage("Working hours saved.", "success");
      showToast("Working hours saved");
    } catch (error) {
      console.error("Could not save working hours", error);
      setValidationMessage(error.message || "Could not save working hours. Refresh and review your schedule.");
      showToast(error.message || "Could not save working hours. Refresh and review your schedule.", "error");
    } finally {
      saving = false;
      setEditorDisabled(false);
      updateMode();
      saveButton.textContent = "Save changes";
      saveButton.disabled = !dirty;
    }
  }

  function setEditorDisabled(disabled) {
    form.querySelectorAll("input, select, button").forEach((control) => { control.disabled = disabled; });
    list.querySelectorAll("input, select, button").forEach((control) => { control.disabled = disabled; });
    saveButton.disabled = disabled;
  }

  function updateMode() {
    const closed = modeSelect.value === "closed";
    startInput.disabled = closed;
    endInput.disabled = closed;
    addButton.textContent = closed ? "Close selected days" : "Add hours";
  }

  function refreshValidationMessage() {
    try {
      validateAvailabilitySlots(slots);
      setValidationMessage("");
    } catch (error) {
      setValidationMessage(error.message || "Review your working hours.", "error");
    }
  }

  function setValidationMessage(message, type = "error") {
    validationMessage.textContent = message;
    validationMessage.className = `availability-validation${message ? ` ${type}` : ""}`;
    validationMessage.hidden = !message;
  }

  function renderSlots() {
    const dayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    const loadWarning = slotsLoadError
      ? '<div class="availability-load-error" role="status">Saved hours could not be loaded. Refresh and review the schedule before saving.</div>'
      : "";
    if (!slots.length) {
      list.innerHTML = `${loadWarning}<div class="worker-empty">${slotsLoadError ? "No local working hours to show." : "No working hours added yet."}</div>`;
      saveButton.disabled = slotsLoading || !dirty;
      return;
    }
    list.innerHTML = loadWarning + slots.map((slot) => {
      const closedAllDay = isClosedAllDay(slot);
      const endsNextDay = !closedAllDay && slot.end_time.slice(0, 5) < slot.start_time.slice(0, 5);
      return `<div class="availability-slot" data-slot-key="${escapeText(slot.key)}">
        <label>Day<select data-field="day_of_week" aria-label="Weekday">${dayNames.map((day, index) => `<option value="${index}"${Number(slot.day_of_week) === index ? " selected" : ""}>${day}</option>`).join("")}</select></label>
        ${closedAllDay
          ? '<strong class="availability-closed-label">Closed all day</strong>'
          : `<label>Start<input data-field="start_time" type="time" value="${escapeText(slot.start_time.slice(0, 5))}" aria-label="Start time"></label>
             <label>End<input data-field="end_time" type="time" value="${escapeText(slot.end_time.slice(0, 5))}" aria-label="End time">${endsNextDay ? '<span class="availability-help">Ends next day</span>' : ""}</label>
             <label>Status<select data-field="is_available" aria-label="Slot status"><option value="true"${slot.is_available ? " selected" : ""}>Open</option><option value="false"${!slot.is_available ? " selected" : ""}>Closed slot</option></select></label>`}
        <button type="button" class="btn" data-remove-slot>Remove</button>
      </div>`;
    }).join("");
    saveButton.disabled = slotsLoading || !dirty;
  }

  async function loadHolidays(workerId) {
    const host = document.querySelector("#holiday-list");
    try {
      const holidays = await getWorkerHolidays(workerId);
      if (!holidays.length) {
        host.innerHTML = '<div class="worker-empty">No holidays added.</div>';
        return;
      }
      host.innerHTML = holidays.map((holiday) => `<div class="worker-list-item" data-holiday="${escapeText(holiday.id)}"><strong>${escapeText(holiday.holiday_date)}</strong><button type="button" class="btn" data-delete-holiday>Remove</button></div>`).join("");
    } catch (error) {
      host.innerHTML = '<div class="worker-empty">Could not load holidays.</div>';
      showToast(error.message || "Could not load holidays", "error");
    }
  }
}

function isClosedAllDay(slot) {
  return slot.is_available === false && slot.start_time.slice(0, 5) === "00:00" && slot.end_time.slice(0, 5) === "23:59";
}

function kolkataToday() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

function escapeText(value) {
  return String(value || "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
}
