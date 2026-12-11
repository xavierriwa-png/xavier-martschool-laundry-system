const config = window.WASHWISE_CONFIG || {};
const hasSupabaseConfig =
  config.supabaseUrl &&
  config.supabasePublishableKey &&
  !config.supabasePublishableKey.includes("REPLACE_WITH");

const supabaseClient = hasSupabaseConfig
  ? window.supabase.createClient(config.supabaseUrl, config.supabasePublishableKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true
      }
    })
  : null;

const elements = {
  machineGrid: document.querySelector("#machineGrid"),
  machinesPageGrid: document.querySelector("#machinesPageGrid"),
  bookingList: document.querySelector("#bookingList"),
  adminTable: document.querySelector("#adminTable"),
  bookingModal: document.querySelector("#bookingModal"),
  authModal: document.querySelector("#authModal"),
  bookingForm: document.querySelector("#bookingForm"),
  authForm: document.querySelector("#authForm"),
  machineSelect: document.querySelector("#machineSelect"),
  authButton: document.querySelector("#authButton"),
  profileName: document.querySelector("#profileName"),
  profileMeta: document.querySelector("#profileMeta"),
  authNote: document.querySelector("#authNote")
};

let user = null;
let profile = null;
let machines = [];
let bookings = [];
let activeFilter = "all";
let authMode = "login";

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function showToast(message, isError = false) {
  const toast = document.createElement("div");
  toast.className = `toast${isError ? " error" : ""}`;
  toast.textContent = message;
  document.querySelector("#toastRegion").append(toast);
  setTimeout(() => toast.remove(), 3500);
}

function setAuthNote(message = "", isError = false) {
  elements.authNote.textContent = message;
  elements.authNote.classList.toggle("error", isError);
}

function statusLabel(status) {
  return status === "in-use" ? "In use" : status.charAt(0).toUpperCase() + status.slice(1);
}

function machineIcon(type) {
  return type === "washer" ? "◉" : "✺";
}

function renderMachines(container, filter = "all", limit = null) {
  const visible = machines
    .filter((machine) => filter === "all" || machine.type === filter)
    .slice(0, limit || undefined);

  if (!visible.length) {
    container.innerHTML = `<div class="empty-state"><strong>${user ? "No machines found" : "Sign in to view machines"}</strong>${user ? "No machines match this filter." : "Your account is required to access live laundry availability."}</div>`;
    return;
  }

  container.innerHTML = visible.map((machine) => `
    <article class="machine-card">
      <div class="machine-card-top">
        <span class="machine-icon">${machineIcon(machine.type)}</span>
        <span class="status-pill ${machine.status}">${statusLabel(machine.status)}</span>
      </div>
      <h3>${escapeHtml(machine.name)}</h3>
      <p>${machine.duration_minutes} min · ${escapeHtml(machine.id)}</p>
      <button data-book="${escapeHtml(machine.id)}" ${machine.status !== "available" || !user ? "disabled" : ""}>
        ${!user ? "Sign in to reserve" : machine.status === "available" ? "Reserve machine" : "Currently unavailable"}
      </button>
    </article>
  `).join("");
}

function renderBookings() {
  if (!user) {
    elements.bookingList.innerHTML = `<div class="empty-state"><strong>Sign in to see your bookings</strong>Your reservations are private to your account.</div>`;
    return;
  }

  if (!bookings.length) {
    elements.bookingList.innerHTML = `<div class="empty-state"><strong>No reservations yet</strong>Reserve a machine to see your laundry schedule here.</div>`;
    return;
  }

  elements.bookingList.innerHTML = bookings.map((booking) => {
    const date = new Date(booking.starts_at);
    return `
      <article class="booking-card">
        <div class="booking-date"><strong>${date.getDate()}</strong><span>${date.toLocaleDateString("en-US", { month: "short" })}</span></div>
        <div>
          <h3>${escapeHtml(booking.machines?.name || booking.machine_id)} · ${escapeHtml(booking.cycle)}</h3>
          <p>${date.toLocaleDateString("en-US", { weekday: "long" })} at ${date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}</p>
        </div>
        <button data-cancel="${booking.id}">Cancel</button>
      </article>
    `;
  }).join("");
}

function renderAdmin() {
  const isAdmin = profile?.role === "admin";
  document.querySelector('[data-view="admin"]').style.display = isAdmin ? "" : "none";
  if (!isAdmin) return;

  elements.adminTable.innerHTML = machines.map((machine) => `
    <div class="admin-row">
      <strong>${escapeHtml(machine.name)} <small>(${escapeHtml(machine.id)})</small></strong>
      <span>${machine.type === "washer" ? "Washer" : "Dryer"}</span>
      <span>${machine.duration_minutes} min</span>
      <select data-admin-status="${escapeHtml(machine.id)}" aria-label="Update ${escapeHtml(machine.name)} status">
        <option value="available" ${machine.status === "available" ? "selected" : ""}>Available</option>
        <option value="in-use" ${machine.status === "in-use" ? "selected" : ""}>In use</option>
        <option value="reserved" ${machine.status === "reserved" ? "selected" : ""}>Reserved</option>
        <option value="offline" ${machine.status === "offline" ? "selected" : ""}>Offline</option>
      </select>
    </div>
  `).join("");

  document.querySelector("#adminBookings").textContent = bookings.length;
  document.querySelector("#adminUtilization").textContent =
    `${machines.length ? Math.round((machines.filter((machine) => machine.status !== "available").length / machines.length) * 100) : 0}%`;
}

function renderAll() {
  renderMachines(elements.machineGrid, activeFilter, 4);
  renderMachines(elements.machinesPageGrid, activeFilter);
  renderBookings();
  renderAdmin();
  document.querySelector("#availableCount").textContent =
    machines.filter((machine) => machine.status === "available").length;

  const nextBooking = bookings[0];
  const heroTitle = document.querySelector("#heroTitle");
  const heroDescription = document.querySelector("#heroDescription");
  const heroButton = document.querySelector("#heroBookingButton");

  if (!user) {
    heroTitle.textContent = "Sign in to start";
    heroDescription.textContent = "Create an account to reserve machines and monitor your laundry.";
    heroButton.textContent = "Sign in";
  } else if (!nextBooking) {
    heroTitle.textContent = "You’re all set!";
    heroDescription.textContent = "Reserve a washer when you’re ready to start your laundry.";
    heroButton.textContent = "Find an available machine";
  } else {
    const date = new Date(nextBooking.starts_at);
    heroTitle.textContent = `${nextBooking.machines?.name || "Your machine"} is reserved`;
    heroDescription.textContent = `Your ${nextBooking.cycle.toLowerCase()} cycle starts ${date.toLocaleDateString("en-US", { weekday: "long" })} at ${date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}.`;
    heroButton.textContent = "View my booking";
  }
}

function updateAuthUi() {
  const initials = profile?.full_name
    ? profile.full_name.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase()
    : "GU";

  document.querySelector(".avatar").textContent = initials;
  elements.profileName.textContent = profile?.full_name || "Guest";
  elements.profileMeta.textContent = user
    ? `${profile?.role === "admin" ? "Administrator" : "Student"}${profile?.block ? ` · ${profile.block}` : ""}`
    : "Sign in to continue";
  elements.authButton.textContent = user ? "Sign out" : "Sign in";
  elements.authButton.classList.toggle("auth-button-user", Boolean(user));
  document.querySelector("#newBookingButton").disabled = !user;
}

async function loadData() {
  if (!supabaseClient || !user) {
    machines = [];
    bookings = [];
    renderAll();
    return;
  }

  const profileResponse = await supabaseClient.from("profiles").select("*").eq("id", user.id).single();
  if (profileResponse.error) throw profileResponse.error;
  profile = profileResponse.data;

  const machinesResponse = await supabaseClient.from("machines").select("*").order("id");
  if (machinesResponse.error) throw machinesResponse.error;
  machines = machinesResponse.data;

  const bookingsQuery = supabaseClient
    .from("bookings")
    .select("*, machines(name)")
    .in("status", ["reserved", "completed"])
    .order("starts_at", { ascending: true });

  const bookingsResponse = profile.role === "admin"
    ? await bookingsQuery
    : await bookingsQuery.eq("user_id", user.id);

  if (bookingsResponse.error) throw bookingsResponse.error;
  bookings = bookingsResponse.data;
  updateAuthUi();
  renderAll();
}

function openAuthModal(mode = "login") {
  authMode = mode;
  elements.authModal.classList.toggle("signup", mode === "signup");
  elements.authModal.classList.add("open");
  elements.authModal.setAttribute("aria-hidden", "false");
  document.querySelector("#authModalTitle").textContent = mode === "signup" ? "Create account" : "Sign in";
  document.querySelector("#authDescription").textContent =
    mode === "signup"
      ? "Create your private account to reserve laundry machines."
      : "Use your school account to reserve and monitor laundry machines.";
  document.querySelector("#authSubmit").textContent = mode === "signup" ? "Create account" : "Sign in";
  document.querySelector("#authPassword").autocomplete = mode === "signup" ? "new-password" : "current-password";
  document.querySelectorAll("[data-auth-tab]").forEach((tab) => tab.classList.toggle("active", tab.dataset.authTab === mode));
  setAuthNote();
}

function closeAuthModal() {
  elements.authModal.classList.remove("open");
  elements.authModal.setAttribute("aria-hidden", "true");
  elements.authForm.reset();
  setAuthNote();
}

function openBookingModal(machineId) {
  if (!user) {
    openAuthModal("login");
    return;
  }

  const available = machines.filter((machine) => machine.status === "available");
  elements.machineSelect.innerHTML = available.length
    ? available.map((machine) => `<option value="${escapeHtml(machine.id)}">${escapeHtml(machine.name)} · ${escapeHtml(machine.type)}</option>`).join("")
    : `<option disabled>No machines available</option>`;

  if (machineId) elements.machineSelect.value = machineId;
  const dateInput = document.querySelector("#bookingDate");
  const today = new Date();
  const localDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  dateInput.min = localDate;
  dateInput.value = localDate;
  elements.bookingModal.classList.add("open");
  elements.bookingModal.setAttribute("aria-hidden", "false");
}

function closeBookingModal() {
  elements.bookingModal.classList.remove("open");
  elements.bookingModal.setAttribute("aria-hidden", "true");
}

function switchView(viewName) {
  document.querySelectorAll(".view").forEach((view) => view.classList.remove("active"));
  document.querySelector(`#${viewName}View`).classList.add("active");
  document.querySelectorAll(".nav-item").forEach((item) => item.classList.toggle("active", item.dataset.view === viewName));
  document.querySelector("#pageTitle").textContent = {
    dashboard: user ? `Good afternoon, ${profile?.full_name?.split(" ")[0] || "student"}` : "Welcome to WashWise",
    machines: "Machine availability",
    bookings: "My laundry bookings",
    admin: "Laundry administration"
  }[viewName];
  document.querySelector("#sidebar").classList.remove("open");
  window.scrollTo({ top: 0, behavior: "smooth" });
}

async function handleAuthSubmit(event) {
  event.preventDefault();
  if (!supabaseClient) {
    setAuthNote("Supabase is not configured yet.", true);
    return;
  }

  const email = document.querySelector("#authEmail").value.trim();
  const password = document.querySelector("#authPassword").value;
  const submitButton = document.querySelector("#authSubmit");
  submitButton.disabled = true;

  try {
    if (authMode === "signup") {
      const fullName = document.querySelector("#fullName").value.trim();
      const block = document.querySelector("#block").value.trim();
      if (fullName.length < 2) throw new Error("Enter your full name.");

      const { error } = await supabaseClient.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: window.location.href,
          data: { full_name: fullName, block }
        }
      });
      if (error) throw error;
      setAuthNote("Account created. Check your email to confirm it.");
    } else {
      const { error } = await supabaseClient.auth.signInWithPassword({ email, password });
      if (error) throw error;
      closeAuthModal();
      showToast("Signed in successfully.");
    }
  } catch (error) {
    setAuthNote(error.message || "Authentication failed.", true);
  } finally {
    submitButton.disabled = false;
  }
}

async function handleBookingSubmit(event) {
  event.preventDefault();
  const machineId = elements.machineSelect.value;
  const date = document.querySelector("#bookingDate").value;
  const time = document.querySelector("#bookingTime").value;
  const cycle = new FormData(elements.bookingForm).get("cycle");

  try {
    const { error } = await supabaseClient.rpc("reserve_machine", {
      p_machine_id: machineId,
      p_cycle: cycle,
      p_starts_at: new Date(`${date}T${time}:00`).toISOString()
    });
    if (error) throw error;
    await loadData();
    closeBookingModal();
    showToast("Reservation confirmed.");
  } catch (error) {
    showToast(error.message || "Could not reserve the machine.", true);
  }
}

async function handleCancelBooking(bookingId) {
  try {
    const { error } = await supabaseClient.rpc("cancel_booking", { p_booking_id: bookingId });
    if (error) throw error;
    await loadData();
    showToast("Reservation cancelled.");
  } catch (error) {
    showToast(error.message || "Could not cancel the reservation.", true);
  }
}

async function handleAdminStatus(machineId, status) {
  try {
    const { error } = await supabaseClient.from("machines").update({ status }).eq("id", machineId);
    if (error) throw error;
    await loadData();
    showToast(`${machineId} status updated.`);
  } catch (error) {
    showToast(error.message || "Could not update machine status.", true);
  }
}

document.querySelectorAll(".nav-item").forEach((item) =>
  item.addEventListener("click", () => switchView(item.dataset.view))
);
document.querySelector("#menuButton").addEventListener("click", () =>
  document.querySelector("#sidebar").classList.toggle("open")
);
document.querySelector("#newBookingButton").addEventListener("click", () => openBookingModal());
document.querySelector("#heroBookingButton").addEventListener("click", () =>
  user ? (bookings.length ? switchView("bookings") : openBookingModal()) : openAuthModal("login")
);
document.querySelector("#viewMachinesButton").addEventListener("click", () => switchView("machines"));
document.querySelector("#authButton").addEventListener("click", async () => {
  if (!user) {
    openAuthModal("login");
    return;
  }
  await supabaseClient.auth.signOut();
  showToast("Signed out.");
});
document.querySelector("#supportButton").addEventListener("click", () =>
  showToast("Support requests are available to signed-in users.")
);
document.querySelector("#notificationButton").addEventListener("click", () =>
  showToast(user ? "You’re all caught up." : "Sign in to view notifications.")
);

document.querySelectorAll("[data-auth-tab]").forEach((tab) =>
  tab.addEventListener("click", () => openAuthModal(tab.dataset.authTab))
);
document.querySelector("[data-close-auth]").addEventListener("click", closeAuthModal);
document.querySelector("[data-close-modal]").addEventListener("click", closeBookingModal);
elements.authForm.addEventListener("submit", handleAuthSubmit);
elements.bookingForm.addEventListener("submit", handleBookingSubmit);

document.querySelectorAll("[data-filter]").forEach((button) =>
  button.addEventListener("click", () => {
    activeFilter = button.dataset.filter;
    document.querySelectorAll("[data-filter]").forEach((item) =>
      item.classList.toggle("active", item.dataset.filter === activeFilter)
    );
    renderAll();
  })
);

document.addEventListener("click", (event) => {
  const bookingButton = event.target.closest("[data-book]");
  const cancelButton = event.target.closest("[data-cancel]");
  if (bookingButton) openBookingModal(bookingButton.dataset.book);
  if (cancelButton) handleCancelBooking(cancelButton.dataset.cancel);
});

elements.adminTable.addEventListener("change", (event) => {
  const select = event.target.closest("[data-admin-status]");
  if (select) handleAdminStatus(select.dataset.adminStatus, select.value);
});

document.querySelector("#activityList").innerHTML = `
  <div class="activity-item"><span class="activity-icon">◉</span><div><strong>Live machine activity</strong><span>Availability updates appear here</span></div><span class="activity-time">Now</span></div>
`;

if (!supabaseClient) {
  showToast("Supabase configuration is incomplete.", true);
  updateAuthUi();
  renderAll();
} else {
  supabaseClient.auth.getSession().then(async ({ data }) => {
    user = data.session?.user || null;
    if (user) {
      try {
        await loadData();
      } catch (error) {
        showToast(error.message || "Could not load your account.", true);
      }
    } else {
      updateAuthUi();
      renderAll();
    }
  });

  supabaseClient.auth.onAuthStateChange(async (_event, session) => {
    user = session?.user || null;
    profile = null;
    if (user) {
      try {
        await loadData();
      } catch (error) {
        showToast(error.message || "Could not load your account.", true);
      }
    } else {
      machines = [];
      bookings = [];
      updateAuthUi();
      renderAll();
    }
  });
}
