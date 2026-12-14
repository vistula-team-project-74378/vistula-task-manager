const DEFAULT_TASK_COLOR = "#2563eb";
const OWNERS = ["Owner 1", "Owner 2", "Owner 3", "Owner 4"];

const state = {
  config: null,
  tasks: [],
  editingTask: null,
  activeOwnerIndex: 0,
  showAllOwners: false,
};

const elements = {
  form: document.getElementById("task-form"),
  formHeading: document.getElementById("form-heading"),
  ownerSelect: document.getElementById("task-owner"),
  titleInput: document.getElementById("task-title"),
  descriptionInput: document.getElementById("task-description"),
  colorInput: document.getElementById("task-color"),
  colorSwatches: Array.from(document.querySelectorAll(".color-swatch")),
  submitButton: document.getElementById("task-submit"),
  cancelEditButton: document.getElementById("cancel-edit"),
  statusMessage: document.getElementById("status-message"),
  taskList: document.getElementById("task-list"),
  taskCount: document.getElementById("task-count"),
  listHeading: document.getElementById("list-heading"),
  ownerSlideTrack: document.getElementById("owner-slide-track"),
  ownerDots: document.getElementById("owner-dots"),
  ownerPrevButton: document.getElementById("owner-prev"),
  ownerNextButton: document.getElementById("owner-next"),
  toggleAllOwnersButton: document.getElementById("toggle-all-owners"),
};

function getActiveOwner() {
  return OWNERS[state.activeOwnerIndex] || OWNERS[0];
}

function normalizeOwner(owner) {
  if (typeof owner === "string" && OWNERS.includes(owner.trim())) {
    return owner.trim();
  }
  return OWNERS[0];
}

function getOwnerInitials(name) {
  const parts = String(name).trim().split(/\s+/);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return String(name).slice(0, 2).toUpperCase();
}

function populateOwnerSelect() {
  elements.ownerSelect.innerHTML = "";
  for (const owner of OWNERS) {
    const option = document.createElement("option");
    option.value = owner;
    option.textContent = owner;
    elements.ownerSelect.appendChild(option);
  }
  elements.ownerSelect.value = getActiveOwner();
}

function renderOwnerSlider() {
  elements.ownerSlideTrack.innerHTML = "";
  elements.ownerDots.innerHTML = "";

  OWNERS.forEach((owner, index) => {
    const ownerTasks = state.tasks.filter(
      (task) => normalizeOwner(task.owner) === owner
    );
    const completedCount = ownerTasks.filter((task) => Boolean(task.completed)).length;

    const slide = document.createElement("div");
    slide.className = "owner-slide";

    const avatar = document.createElement("span");
    avatar.className = "owner-avatar";
    avatar.textContent = getOwnerInitials(owner);
    avatar.setAttribute("aria-hidden", "true");

    const info = document.createElement("div");
    info.className = "owner-info";

    const nameEl = document.createElement("h3");
    nameEl.className = "owner-name";
    nameEl.textContent = owner;

    const metaEl = document.createElement("p");
    metaEl.className = "owner-meta";
    const taskLabel = ownerTasks.length === 1 ? "1 task" : `${ownerTasks.length} tasks`;
    metaEl.textContent = `${taskLabel} · ${completedCount} completed`;

    info.append(nameEl, metaEl);
    slide.append(avatar, info);
    elements.ownerSlideTrack.appendChild(slide);

    const dot = document.createElement("button");
    dot.type = "button";
    dot.className =
      index === state.activeOwnerIndex && !state.showAllOwners
        ? "owner-dot is-active"
        : "owner-dot";
    dot.textContent = owner;
    dot.setAttribute("role", "tab");
    dot.setAttribute(
      "aria-selected",
      String(index === state.activeOwnerIndex && !state.showAllOwners)
    );
    dot.addEventListener("click", () => setActiveOwner(index));
    elements.ownerDots.appendChild(dot);
  });

  elements.ownerSlideTrack.style.transform = `translateX(-${
    state.activeOwnerIndex * 100
  }%)`;

  elements.toggleAllOwnersButton.classList.toggle("is-active", state.showAllOwners);
  elements.toggleAllOwnersButton.textContent = state.showAllOwners
    ? "Filter by Slide Owner"
    : "Show All Tasks";
}

function setActiveOwner(index) {
  const total = OWNERS.length;
  state.activeOwnerIndex = ((index % total) + total) % total;
  state.showAllOwners = false;

  if (!state.editingTask) {
    elements.ownerSelect.value = getActiveOwner();
  }

  renderOwnerSlider();
  renderTasks();
}

function normalizeColor(color) {
  if (typeof color === "string" && /^#[0-9a-fA-F]{6}$/.test(color.trim())) {
    return color.trim().toLowerCase();
  }
  return DEFAULT_TASK_COLOR;
}

function setSelectedColor(color) {
  const normalized = normalizeColor(color);
  elements.colorInput.value = normalized;
  for (const swatch of elements.colorSwatches) {
    const swatchColor = normalizeColor(swatch.dataset.color);
    swatch.classList.toggle("is-selected", swatchColor === normalized);
  }
}

/**
 * Display a status or error message in #status-message.
 * @param {string} message
 * @param {"info" | "success" | "error"} type
 */
function showStatus(message, type = "info") {
  if (!message) {
    elements.statusMessage.textContent = "";
    elements.statusMessage.className = "status-message";
    return;
  }

  elements.statusMessage.textContent = message;
  elements.statusMessage.className = `status-message is-visible ${type}`;
}

/**
 * Load public Supabase configuration from config.json.
 */
async function loadConfig() {
  const response = await fetch("config.json", { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`Failed to load config.json (HTTP ${response.status}).`);
  }

  const config = await response.json();
  const supabaseUrl = (config.supabaseUrl || "").trim().replace(/\/+$/, "");
  const supabasePublishableKey = (config.supabasePublishableKey || "").trim();
  const tableName = (config.tableName || "tasks").trim();

  if (!supabaseUrl || supabaseUrl.startsWith("YOUR_") || !tableName) {
    throw new Error("Set your supabaseUrl and tableName in config.json.");
  }

  if (
    !supabasePublishableKey ||
    supabasePublishableKey.startsWith("YOUR_")
  ) {
    throw new Error(
      "Set your public supabasePublishableKey in config.json to connect to Supabase."
    );
  }

  return {
    restBaseUrl: `${supabaseUrl}/rest/v1`,
    supabasePublishableKey,
    tableName,
  };
}

/**
 * Build request headers compatible with both sb_publishable_ keys and legacy anon JWTs.
 */
function buildHeaders({ includeJson = false, preferRepresentation = false } = {}) {
  const key = state.config.supabasePublishableKey;
  const headers = {
    apikey: key,
  };

  if (!key.startsWith("sb_publishable_") && key.split(".").length === 3) {
    headers.Authorization = `Bearer ${key}`;
  }

  if (includeJson) {
    headers["Content-Type"] = "application/json";
  }

  if (preferRepresentation) {
    headers.Prefer = "return=representation";
  }

  return headers;
}

/**
 * Send a request to the Supabase REST API and parse the response or error details.
 */
async function apiRequest(endpoint, options = {}) {
  if (!state.config) {
    throw new Error("Application configuration is not loaded.");
  }

  const url = `${state.config.restBaseUrl}${endpoint}`;
  const response = await fetch(url, options);
  const rawText = await response.text();

  let payload = null;
  if (rawText) {
    try {
      payload = JSON.parse(rawText);
    } catch {
      payload = null;
    }
  }

  if (!response.ok) {
    const details =
      (payload && (payload.message || payload.error || payload.hint)) ||
      rawText ||
      response.statusText;
    throw new Error(`API error (${response.status}): ${details}`);
  }

  return payload;
}

async function fetchAllTasks() {
  const table = encodeURIComponent(state.config.tableName);
  const data = await apiRequest(`/${table}?select=*`, {
    method: "GET",
    headers: buildHeaders(),
  });
  return Array.isArray(data) ? data : [];
}

async function fetchTaskById(id) {
  const table = encodeURIComponent(state.config.tableName);
  const data = await apiRequest(
    `/${table}?id=eq.${encodeURIComponent(id)}&select=*`,
    {
      method: "GET",
      headers: buildHeaders(),
    }
  );
  if (!Array.isArray(data) || data.length === 0) {
    throw new Error(`Task #${id} was not found in the database.`);
  }
  return data[0];
}

async function createTask(title, description, color, owner) {
  const table = encodeURIComponent(state.config.tableName);
  const data = await apiRequest(`/${table}`, {
    method: "POST",
    headers: buildHeaders({ includeJson: true, preferRepresentation: true }),
    body: JSON.stringify({
      title,
      description: description || null,
      completed: false,
      color: normalizeColor(color),
      owner: normalizeOwner(owner),
    }),
  });
  return Array.isArray(data) && data.length > 0 ? data[0] : null;
}

async function updateTask(task) {
  const table = encodeURIComponent(state.config.tableName);
  const data = await apiRequest(
    `/${table}?id=eq.${encodeURIComponent(task.id)}`,
    {
      method: "PUT",
      headers: buildHeaders({ includeJson: true, preferRepresentation: true }),
      body: JSON.stringify({
        id: Number(task.id),
        title: task.title,
        description: task.description || null,
        completed: Boolean(task.completed),
        color: normalizeColor(task.color),
        owner: normalizeOwner(task.owner),
      }),
    }
  );
  return Array.isArray(data) && data.length > 0 ? data[0] : task;
}

async function deleteTask(id) {
  const table = encodeURIComponent(state.config.tableName);
  await apiRequest(`/${table}?id=eq.${encodeURIComponent(id)}`, {
    method: "DELETE",
    headers: buildHeaders(),
  });
}

function setFormBusy(isBusy) {
  elements.ownerSelect.disabled = isBusy;
  elements.titleInput.disabled = isBusy;
  elements.descriptionInput.disabled = isBusy;
  elements.colorInput.disabled = isBusy;
  for (const swatch of elements.colorSwatches) {
    swatch.disabled = isBusy;
  }
  elements.submitButton.disabled = isBusy;
  elements.cancelEditButton.disabled = isBusy;
}

function resetFormMode() {
  state.editingTask = null;
  elements.form.reset();
  elements.ownerSelect.value = getActiveOwner();
  setSelectedColor(DEFAULT_TASK_COLOR);
  elements.formHeading.textContent = "Add / Edit Task";
  elements.submitButton.textContent = "Add Task";
  elements.cancelEditButton.hidden = true;
}

function enterEditMode(task) {
  state.editingTask = {
    id: task.id,
    completed: Boolean(task.completed),
  };
  elements.ownerSelect.value = normalizeOwner(task.owner);
  elements.titleInput.value = task.title || "";
  elements.descriptionInput.value = task.description || "";
  setSelectedColor(task.color);
  elements.formHeading.textContent = `Edit Task #${task.id}`;
  elements.submitButton.textContent = "Update Task";
  elements.cancelEditButton.hidden = false;
  elements.titleInput.focus();
}

/**
 * Render tasks in #task-list sorted by ID ascending, filtered by the active owner slide unless showing all.
 */
function renderTasks() {
  const activeOwner = getActiveOwner();
  const visibleTasks = state.showAllOwners
    ? state.tasks
    : state.tasks.filter((task) => normalizeOwner(task.owner) === activeOwner);

  const sortedTasks = [...visibleTasks].sort((a, b) => Number(a.id) - Number(b.id));
  elements.listHeading.textContent = state.showAllOwners
    ? "All Tasks"
    : `${activeOwner}'s Tasks`;
  elements.taskList.innerHTML = "";
  elements.taskCount.textContent =
    sortedTasks.length === 1 ? "1 task" : `${sortedTasks.length} tasks`;

  if (sortedTasks.length === 0) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = state.showAllOwners
      ? "No tasks yet. Add your first task above."
      : `No tasks for ${activeOwner} yet. Add one above.`;
    elements.taskList.appendChild(empty);
    return;
  }

  for (const task of sortedTasks) {
    const isCompleted = Boolean(task.completed);
    const taskColor = normalizeColor(task.color);
    const taskOwner = normalizeOwner(task.owner);

    const item = document.createElement("article");
    item.className = isCompleted ? "task-item is-completed" : "task-item";
    item.dataset.id = String(task.id);
    item.style.setProperty("--task-color", taskColor);

    const topRow = document.createElement("div");
    topRow.className = "task-top";

    const titleWrap = document.createElement("div");
    titleWrap.className = "task-title-wrap";

    const colorDot = document.createElement("span");
    colorDot.className = "task-color-dot";
    colorDot.setAttribute("aria-hidden", "true");

    const title = document.createElement("h3");
    title.className = "task-title";
    title.textContent = task.title;

    titleWrap.append(colorDot, title);

    const badges = document.createElement("div");
    badges.className = "task-badges";

    const ownerBadge = document.createElement("span");
    ownerBadge.className = "task-owner-badge";
    ownerBadge.textContent = taskOwner;

    const status = document.createElement("span");
    status.className = isCompleted
      ? "task-status completed"
      : "task-status incomplete";
    status.textContent = isCompleted ? "Completed" : "Incomplete";

    badges.append(ownerBadge, status);
    topRow.append(titleWrap, badges);

    const description = document.createElement("p");
    description.className = "task-description";
    description.textContent = task.description ? task.description : "No description.";

    const actions = document.createElement("div");
    actions.className = "task-actions";

    const toggleButton = document.createElement("button");
    toggleButton.type = "button";
    toggleButton.className = "btn btn-secondary toggle-task";
    toggleButton.textContent = isCompleted ? "Mark Incomplete" : "Mark Completed";
    toggleButton.addEventListener("click", () => handleToggleTask(task.id));

    const editButton = document.createElement("button");
    editButton.type = "button";
    editButton.className = "btn btn-secondary edit-task";
    editButton.textContent = "Edit";
    editButton.addEventListener("click", () => handleStartEdit(task.id));

    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.className = "btn btn-danger delete-task";
    deleteButton.textContent = "Delete";
    deleteButton.addEventListener("click", () => handleDeleteTask(task.id));

    actions.append(toggleButton, editButton, deleteButton);
    item.append(topRow, description, actions);
    elements.taskList.appendChild(item);
  }
}

async function refreshTasks() {
  state.tasks = await fetchAllTasks();
  renderOwnerSlider();
  renderTasks();
}

async function handleFormSubmit(event) {
  event.preventDefault();

  const owner = normalizeOwner(elements.ownerSelect.value);
  const title = elements.titleInput.value.trim();
  const description = elements.descriptionInput.value.trim();
  const color = normalizeColor(elements.colorInput.value);

  if (!title) {
    showStatus("Please enter a task title.", "error");
    elements.titleInput.focus();
    return;
  }

  setFormBusy(true);
  try {
    if (state.editingTask) {
      await updateTask({
        id: state.editingTask.id,
        title,
        description,
        completed: state.editingTask.completed,
        color,
        owner,
      });
      resetFormMode();
      await refreshTasks();
      showStatus("Task updated successfully.", "success");
    } else {
      await createTask(title, description, color, owner);
      resetFormMode();
      await refreshTasks();
      showStatus("Task added successfully.", "success");
    }
  } catch (error) {
    showStatus(error.message, "error");
  } finally {
    setFormBusy(false);
  }
}

async function handleStartEdit(id) {
  try {
    showStatus("Loading task details...", "info");
    const task = await fetchTaskById(id);
    enterEditMode(task);
    showStatus(`Editing task "${task.title}".`, "info");
  } catch (error) {
    showStatus(error.message, "error");
  }
}

async function handleToggleTask(id) {
  const existing = state.tasks.find((item) => Number(item.id) === Number(id));
  if (!existing) {
    showStatus(`Task #${id} could not be found.`, "error");
    return;
  }

  try {
    const updated = await updateTask({
      id: existing.id,
      title: existing.title,
      description: existing.description || "",
      completed: !Boolean(existing.completed),
      color: existing.color,
      owner: existing.owner,
    });

    if (state.editingTask && Number(state.editingTask.id) === Number(id)) {
      state.editingTask.completed = Boolean(updated.completed);
    }

    await refreshTasks();
    showStatus(
      updated.completed
        ? "Task marked as completed."
        : "Task marked as incomplete.",
      "success"
    );
  } catch (error) {
    showStatus(error.message, "error");
  }
}

async function handleDeleteTask(id) {
  try {
    await deleteTask(id);
    if (state.editingTask && Number(state.editingTask.id) === Number(id)) {
      resetFormMode();
    }
    await refreshTasks();
    showStatus("Task deleted successfully.", "success");
  } catch (error) {
    showStatus(error.message, "error");
  }
}

async function init() {
  populateOwnerSelect();
  renderOwnerSlider();

  elements.ownerPrevButton.addEventListener("click", () => {
    setActiveOwner(state.activeOwnerIndex - 1);
  });
  elements.ownerNextButton.addEventListener("click", () => {
    setActiveOwner(state.activeOwnerIndex + 1);
  });
  elements.toggleAllOwnersButton.addEventListener("click", () => {
    state.showAllOwners = !state.showAllOwners;
    renderOwnerSlider();
    renderTasks();
  });

  elements.form.addEventListener("submit", handleFormSubmit);
  elements.colorInput.addEventListener("input", (event) => {
    setSelectedColor(event.target.value);
  });
  for (const swatch of elements.colorSwatches) {
    swatch.addEventListener("click", () => {
      setSelectedColor(swatch.dataset.color);
    });
  }
  elements.cancelEditButton.addEventListener("click", () => {
    resetFormMode();
    showStatus("Edit cancelled.", "info");
  });

  try {
    showStatus("Loading tasks...", "info");
    state.config = await loadConfig();
    await refreshTasks();
    showStatus("");
  } catch (error) {
    showStatus(error.message, "error");
    renderTasks();
  }
}

document.addEventListener("DOMContentLoaded", init);
