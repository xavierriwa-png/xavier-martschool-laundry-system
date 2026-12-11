const initialMachines = [
  { id: "W-01", type: "washer", name: "Washer 01", status: "available", duration: "45 min" },
  { id: "W-02", type: "washer", name: "Washer 02", status: "in-use", duration: "22 min left" },
  { id: "W-03", type: "washer", name: "Washer 03", status: "available", duration: "45 min" },
  { id: "W-04", type: "washer", name: "Washer 04", status: "reserved", duration: "Starts 2:00 PM" },
  { id: "D-01", type: "dryer", name: "Dryer 01", status: "available", duration: "60 min" },
  { id: "D-02", type: "dryer", name: "Dryer 02", status: "in-use", duration: "18 min left" },
  { id: "D-03", type: "dryer", name: "Dryer 03", status: "available", duration: "60 min" },
  { id: "D-04", type: "dryer", name: "Dryer 04", status: "available", duration: "60 min" }
];

const savedMachines = JSON.parse(localStorage.getItem("washwise-machines") || "null");
const savedBookings = JSON.parse(localStorage.getItem("washwise-bookings") || "[]");

let machines = savedMachines || initialMachines;
let bookings = savedBookings;
let activeFilter = "all";

const machineGrid = document.querySelector("#machineGrid");
const machinesPageGrid = document.querySelector("#machinesPageGrid");
const bookingList = document.querySelector("#bookingList");
const adminTable = document.querySelector("#adminTable");
const modal = document.querySelector("#bookingModal");
const bookingForm = document.querySelector("#bookingForm");
const machineSelect = document.querySelector("#machineSelect");

function saveState() {
  localStorage.setItem("washwise-machines", JSON.stringify(machines));
  localStorage.setItem("washwise-bookings", JSON.stringify(bookings));
}

function statusLabel(status) {
  return status === "in-use" ? "In use" : status.charAt(0).toUpperCase() + status.slice(1);
}

function machineIcon(type) {
  return type === "washer" ? "◉" : "✺";
}

function renderMachines(container, filter = "all", limit = null) {
  const visible = machines.filter((machine) => filter === "all" || machine.type === filter).slice(0, limit || undefined);
  container.innerHTML = visible.map((machine) => `
    <article class="machine-card">
      <div class="machine-card-top">
        <span class="machine-icon">${machineIcon(machine.type)}</span>
        <span class="status-pill ${machine.status}">${statusLabel(machine.status)}</span>
      </div>
      <h3>${machine.name}</h3>
      <p>${machine.duration} · ${machine.id}</p>
      <button data-book="${machine.id}" ${machine.status !== "available" ? "disabled" : ""}>
        ${machine.status === "available" ? "Reserve machine" : "Currently unavailable"}
      </button>
    </article>
  `).join("");
}

function renderBookings() {
  if (!bookings.length) {
    bookingList.innerHTML = `
      <div class="empty-state">
        <strong>No reservations yet</strong>
        Reserve a machine to see your laundry schedule here.
      </div>
    `;
    updateHero();
    return;
  }

  bookingList.innerHTML = bookings.map((booking) => {
    const date = new Date(`${booking.date}T${booking.time}`);
    const month = date.toLocaleDateString("en-US", { month: "short" });
    const day = date.getDate();
    return `
      <article class="booking-card">
        <div class="booking-date"><strong>${day}</strong><span>${month}</span></div>
        <div>
          <h3>${booking.machineName} · ${booking.cycle}</h3>
          <p>${date.toLocaleDateString("en-US", { weekday: "long" })} at ${date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}</p>
        </div>
        <button data-cancel="${booking.id}">Cancel</button>
      </article>
    `;
  }).join("");
  updateHero();
}

function updateHero() {
  const nextBooking = bookings[0];
  const heroTitle = document.querySelector("#heroTitle");
  const heroDescription = document.querySelector("#heroDescription");
  const heroButton = document.querySelector("#heroBookingButton");

  if (!nextBooking) {
    heroTitle.textContent = "You’re all set!";
    heroDescription.textContent = "Reserve a washer when you’re ready to start your laundry.";
    heroButton.textContent = "Find an available machine";
    return;
  }

  const date = new Date(`${nextBooking.date}T${nextBooking.time}`);
  heroTitle.textContent = `${nextBooking.machineName} is reserved`;
  heroDescription.textContent = `Your ${nextBooking.cycle.toLowerCase()} cycle starts ${date.toLocaleDateString("en-US", { weekday: "long" })} at ${date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}.`;
  heroButton.textContent = "View my booking";
}

function renderAdmin() {
  adminTable.innerHTML = machines.map((machine) => `
    <div class="admin-row">
      <strong>${machine.name} <small>(${machine.id})</small></strong>
      <span>${machine.type === "washer" ? "Washer" : "Dryer"}</span>
      <span>${machine.duration}</span>
      <select data-admin-status="${machine.id}" aria-label="Update ${machine.name} status">
        <option value="available" ${machine.status === "available" ? "selected" : ""}>Available</option>
        <option value="in-use" ${machine.status === "in-use" ? "selected" : ""}>In use</option>
        <option value="reserved" ${machine.status === "reserved" ? "selected" : ""}>Reserved</option>
      </select>
    </div>
  `).join("");
  document.querySelector("#adminBookings").textContent = 12 + bookings.length;
  document.querySelector("#adminUtilization").textContent = `${Math.round((machines.filter((m) => m.status !== "available").length / machines.length) * 100)}%`;
}

function populateMachineSelect() {
  const available = machines.filter((machine) => machine.status === "available");
  machineSelect.innerHTML = available.length
    ? available.map((machine) => `<option value="${machine.id}">${machine.name} · ${machine.type}</option>`).join("")
    : `<option disabled>No machines available</option>`;
}

function openBookingModal(machineId) {
  populateMachineSelect();
  if (machineId) machineSelect.value = machineId;
  const today = new Date();
  const dateInput = document.querySelector("#bookingDate");
  dateInput.min = today.toISOString().split("T")[0];
  dateInput.value = today.toISOString().split("T")[0];
  modal.classList.add("open");
  modal.setAttribute("aria-hidden", "false");
}

function closeBookingModal() {
  modal.classList.remove("open");
  modal.setAttribute("aria-hidden", "true");
}

function showToast(message) {
  const toast = document.createElement("div");
  toast.className = "toast";
  toast.textContent = message;
  document.querySelector("#toastRegion").append(toast);
  setTimeout(() => toast.remove(), 3200);
}

function switchView(viewName) {
  document.querySelectorAll(".view").forEach((view) => view.classList.remove("active"));
  document.querySelector(`#${viewName}View`).classList.add("active");
  document.querySelectorAll(".nav-item").forEach((item) => item.classList.toggle("active", item.dataset.view === viewName));
  document.querySelector("#pageTitle").textContent = {
    dashboard: "Good afternoon, Alex",
    machines: "Machine availability",
    bookings: "My laundry bookings",
    admin: "Laundry administration"
  }[viewName];
  document.querySelector("#sidebar").classList.remove("open");
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function renderAll() {
  renderMachines(machineGrid, activeFilter, 4);
  renderMachines(machinesPageGrid, activeFilter);
  renderBookings();
  renderAdmin();
  const availableCount = machines.filter((machine) => machine.status === "available").length;
  document.querySelector("#availableCount").textContent = availableCount;
}

document.querySelectorAll(".nav-item").forEach((item) => item.addEventListener("click", () => switchView(item.dataset.view)));
document.querySelector("#menuButton").addEventListener("click", () => document.querySelector("#sidebar").classList.toggle("open"));
document.querySelector("#newBookingButton").addEventListener("click", () => openBookingModal());
document.querySelector("#heroBookingButton").addEventListener("click", () => bookings.length ? switchView("bookings") : openBookingModal());
document.querySelector("#viewMachinesButton").addEventListener("click", () => switchView("machines"));
document.querySelector("#supportButton").addEventListener("click", () => showToast("Support request opened. The laundry team will reply shortly."));
document.querySelector("#notificationButton").addEventListener("click", () => showToast("You’re all caught up — no new notifications."));
document.querySelector("#addMachineButton").addEventListener("click", () => showToast("Machine setup is available in the full system."));

document.querySelectorAll("[data-filter]").forEach((button) => {
  button.addEventListener("click", () => {
    activeFilter = button.dataset.filter;
    document.querySelectorAll("[data-filter]").forEach((item) => item.classList.toggle("active", item.dataset.filter === activeFilter));
    renderAll();
  });
});

document.addEventListener("click", (event) => {
  const bookingButton = event.target.closest("[data-book]");
  const cancelButton = event.target.closest("[data-cancel]");
  if (bookingButton) openBookingModal(bookingButton.dataset.book);
  if (cancelButton) {
    const booking = bookings.find((item) => item.id === cancelButton.dataset.cancel);
    bookings = bookings.filter((item) => item.id !== cancelButton.dataset.cancel);
    if (booking) {
      const machine = machines.find((item) => item.id === booking.machineId);
      if (machine) {
        machine.status = "available";
        machine.duration = machine.type === "washer" ? "45 min" : "60 min";
      }
    }
    saveState();
    renderAll();
    showToast("Reservation cancelled.");
  }
  if (event.target.matches("[data-close-modal]")) closeBookingModal();
});

bookingForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const machine = machines.find((item) => item.id === machineSelect.value);
  if (!machine) return;
  const cycle = new FormData(bookingForm).get("cycle");
  const date = document.querySelector("#bookingDate").value;
  const time = document.querySelector("#bookingTime").value;
  bookings.unshift({
    id: crypto.randomUUID(),
    machineId: machine.id,
    machineName: machine.name,
    cycle,
    date,
    time
  });
  machine.status = "reserved";
  machine.duration = `Starts ${time}`;
  saveState();
  renderAll();
  closeBookingModal();
  showToast(`${machine.name} reserved successfully.`);
});

adminTable.addEventListener("change", (event) => {
  const select = event.target.closest("[data-admin-status]");
  if (!select) return;
  const machine = machines.find((item) => item.id === select.dataset.adminStatus);
  if (!machine) return;
  machine.status = select.value;
  machine.duration = machine.status === "available"
    ? (machine.type === "washer" ? "45 min" : "60 min")
    : machine.status === "in-use" ? "In progress" : "Reserved";
  saveState();
  renderAll();
  showToast(`${machine.name} status updated.`);
});

document.querySelector("#activityList").innerHTML = `
  <div class="activity-item"><span class="activity-icon">◉</span><div><strong>Washer 03 is now available</strong><span>Ground floor · Laundry room</span></div><span class="activity-time">2 min ago</span></div>
  <div class="activity-item"><span class="activity-icon">✺</span><div><strong>Dryer 02 cycle started</strong><span>Estimated finish at 4:18 PM</span></div><span class="activity-time">18 min ago</span></div>
  <div class="activity-item"><span class="activity-icon">✓</span><div><strong>Washer 01 cycle completed</strong><span>Ready for collection</span></div><span class="activity-time">36 min ago</span></div>
`;

renderAll();
