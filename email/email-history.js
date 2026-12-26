
"use strict";

/* ==========================================
   ONE ONLINE - EMAIL HISTORY
   File: email/email-history.js
========================================== */

const API_URL = "https://script.google.com/macros/s/AKfycbzfZcOx1Ud5Uf_5zKeeafPU_rBqlOcDuQmpCci-lisKKKjv7hj6XruVTgObNA9_kpIz1A/exec";

const $ = id => document.getElementById(id);

let historyRecords = [];
let currentPage = 1;
let pageSize = 15;
let toastTimer = null;
let loading = false;

/* ==========================================
   API CONNECTION
========================================== */

async function api(action, data = {}) {
  const response = await fetch(API_URL, {
    method: "POST",
    headers: {
      "Content-Type": "text/plain;charset=utf-8"
    },
    redirect: "follow",
    body: JSON.stringify({
      action,
      data
    })
  });

  const responseText = await response.text();

  let result;

  try {
    result = JSON.parse(responseText);
  } catch (_) {
    throw new Error("Backend থেকে valid JSON পাওয়া যায়নি।");
  }

  if (!response.ok || !result || result.ok !== true) {
    throw new Error(
      result?.error ||
      result?.message ||
      "Backend request failed."
    );
  }

  return result.data ?? result;
}

/* ==========================================
   HELPERS
========================================== */

function normalize(value) {
  return String(value ?? "").trim().toLowerCase();
}

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

function getStatus(status) {
  const value = normalize(status);

  if (value.startsWith("failed") || value === "error") {
    return "failed";
  }

  if (value === "sent" || value === "success" || value === "successful") {
    return "sent";
  }

  if (value === "pending" || value === "queued") {
    return "pending";
  }

  return "unknown";
}

function getErrorMessage(record) {
  const status = String(record.status || "");

  if (getStatus(status) === "failed") {
    const parts = status.split(":");

    return parts.length > 1
      ? parts.slice(1).join(":").trim()
      : "Email sending failed.";
  }

  return "";
}

function formatStatus(status) {
  const type = getStatus(status);

  const labels = {
    sent: "SENT",
    failed: "FAILED",
    pending: "PENDING",
    unknown: status || "UNKNOWN"
  };

  return `
    <span class="status-badge ${type}">
      ${esc(labels[type])}
    </span>
  `;
}

function formatDate(value) {
  if (!value) return {
    date: "—",
    time: ""
  };

  const text = String(value).trim();

  // Apps Script getDisplayValues() normally returns a date/time string.
  const parsed = new Date(text);

  if (!isNaN(parsed.getTime())) {
    return {
      date: parsed.toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        timeZone: "Asia/Dhaka"
      }),
      time: parsed.toLocaleTimeString("en-GB", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
        timeZone: "Asia/Dhaka"
      })
    };
  }

  return {
    date: text,
    time: ""
  };
}

function dateKey(value) {
  if (!value) return "";

  const parsed = new Date(value);

  if (!isNaN(parsed.getTime())) {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Dhaka",
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).format(parsed);
  }

  return "";
}

/* ==========================================
   TOAST
========================================== */

function toast(message) {
  const element = $("toast");

  element.textContent = message;
  element.classList.add("show");

  clearTimeout(toastTimer);

  toastTimer = setTimeout(() => {
    element.classList.remove("show");
  }, 3000);
}

/* ==========================================
   FILTERS
========================================== */

function getFilteredRecords() {
  const query = normalize($("historySearch").value);
  const status = normalize($("statusFilter").value);
  const date = $("dateFilter").value;

  return historyRecords.filter(record => {
    const searchable = [
      record.customerName,
      record.recipient,
      record.subject,
      record.emailType,
      record.sentBy,
      record.status
    ].join(" ").toLowerCase();

    if (query && !searchable.includes(query)) {
      return false;
    }

    if (status && getStatus(record.status) !== status) {
      return false;
    }

    if (date && dateKey(record.date) !== date) {
      return false;
    }

    return true;
  });
}

/* ==========================================
   STATISTICS
========================================== */

function renderStats() {
  const total = historyRecords.length;

  const sent = historyRecords.filter(
    r => getStatus(r.status) === "sent"
  ).length;

  const failed = historyRecords.filter(
    r => getStatus(r.status) === "failed"
  ).length;

  const today = dateKey(new Date());

  const todayCount = historyRecords.filter(
    r => dateKey(r.date) === today
  ).length;

  $("totalCount").textContent = total.toLocaleString();
  $("sentCount").textContent = sent.toLocaleString();
  $("failedCount").textContent = failed.toLocaleString();
  $("todayCount").textContent = todayCount.toLocaleString();
}

/* ==========================================
   HISTORY TABLE
========================================== */

function renderHistory() {
  const filtered = getFilteredRecords();

  const totalPages = Math.max(
    1,
    Math.ceil(filtered.length / pageSize)
  );

  currentPage = Math.min(currentPage, totalPages);

  const start = (currentPage - 1) * pageSize;

  const visible = filtered.slice(
    start,
    start + pageSize
  );

  const tbody = $("historyTableBody");

  if (!visible.length) {
    tbody.innerHTML = `
      <tr>
        <td colspan="7">
          <div class="empty-state">
            <strong>No email records found</strong>
            Try changing your search or filters.
          </div>
        </td>
      </tr>
    `;

    $("resultCount").textContent = "Showing 0 records";

    renderPagination(0);
    return;
  }

  tbody.innerHTML = visible.map(record => {
    const date = formatDate(record.date);

    const error = getErrorMessage(record);

    return `
      <tr>

        <td>
          <div>${esc(date.date)}</div>
          <div class="secondary">${esc(date.time)}</div>
        </td>

        <td>
          <div class="customer-name">
            ${esc(record.customerName || "Unknown")}
          </div>
          <div class="secondary">
            ${esc(record.sentBy || "")}
          </div>
        </td>

        <td>
          <div>${esc(record.recipient || "—")}</div>
        </td>

        <td>
          <div class="subject-text" title="${esc(record.subject || "")}">
            ${esc(record.subject || "—")}
          </div>
          <div class="secondary">
            ${esc(record.emailType || "")}
          </div>
        </td>

        <td>
          ${formatStatus(record.status)}
        </td>

        <td>
          <div class="error-text">
            ${esc(error || "—")}
          </div>
        </td>

        <td>
          <button
            type="button"
            class="delete-btn"
            data-delete-row="${esc(record._sheetRow)}"
          >
            Delete
          </button>
        </td>

      </tr>
    `;
  }).join("");

  const from = start + 1;
  const to = Math.min(start + pageSize, filtered.length);

  $("resultCount").textContent =
    `Showing ${from}–${to} of ${filtered.length} records`;

  renderPagination(totalPages);
}

/* ==========================================
   PAGINATION
========================================== */

function renderPagination(totalPages) {
  const box = $("pagination");

  if (!totalPages) {
    box.innerHTML = "";
    return;
  }

  let html = `
    <button
      class="page-btn"
      type="button"
      data-page="${currentPage - 1}"
      ${currentPage <= 1 ? "disabled" : ""}
    >‹</button>
  `;

  const maxButtons = 5;

  let first = Math.max(
    1,
    currentPage - Math.floor(maxButtons / 2)
  );

  let last = Math.min(
    totalPages,
    first + maxButtons - 1
  );

  first = Math.max(1, last - maxButtons + 1);

  for (let page = first; page <= last; page++) {
    html += `
      <button
        class="page-btn ${page === currentPage ? "active" : ""}"
        type="button"
        data-page="${page}"
      >
        ${page}
      </button>
    `;
  }

  html += `
    <button
      class="page-btn"
      type="button"
      data-page="${currentPage + 1}"
      ${currentPage >= totalPages ? "disabled" : ""}
    >›</button>
  `;

  box.innerHTML = html;
}

/* ==========================================
   LOAD HISTORY
========================================== */

async function loadHistory() {
  if (loading) return;

  loading = true;

  $("refresh").disabled = true;

  $("connection").className = "notice";
  $("connection").textContent =
    "Loading email history...";

  $("historyTableBody").innerHTML = `
    <tr>
      <td colspan="7">
        <div class="empty-state">
          <strong>Loading records...</strong>
          Please wait.
        </div>
      </td>
    </tr>
  `;

  try {
    const result = await api("getHistory", {
      limit: 500
    });

    const records = Array.isArray(result)
      ? result
      : Array.isArray(result?.history)
        ? result.history
        : Array.isArray(result?.records)
          ? result.records
          : [];

    historyRecords = records.map((record, index) => ({
      ...record,

      // Backend returns newest-first rows.
      // Actual Sheet row = last data row minus index.
      _sheetRow: record._sheetRow ??
        (records.length - index + 1)
    }));

    renderStats();

    currentPage = 1;
    renderHistory();

    $("connection").className =
      "notice connected";

    $("connection").textContent =
      `Connected · ${historyRecords.length} email records loaded.`;

  } catch (error) {
    $("connection").className =
      "notice error";

    $("connection").textContent =
      "Backend connection failed: " + error.message;

    $("historyTableBody").innerHTML = `
      <tr>
        <td colspan="7">
          <div class="empty-state">
            <strong>Could not load email history</strong>
            ${esc(error.message)}
          </div>
        </td>
      </tr>
    `;

    toast(error.message);

  } finally {
    loading = false;
    $("refresh").disabled = false;
  }
}

/* ==========================================
   DELETE HISTORY
========================================== */

async function deleteHistory(sheetRow) {
  const row = Number(sheetRow);

  if (!Number.isInteger(row) || row < 2) {
    toast("Invalid history row.");
    return;
  }

  const record = historyRecords.find(
    r => Number(r._sheetRow) === row
  );

  if (!record) {
    toast("History record not found.");
    return;
  }

  if (!confirm(
    `Delete this email history record?\n\n${record.customerName || "Unknown"}\n${record.recipient || ""}`
  )) {
    return;
  }

  try {
    const result = await api("deleteHistory", {
      row
    });

    if (result.deleted !== true) {
      throw new Error("History record could not be deleted.");
    }

    toast("History record deleted successfully.");

    await loadHistory();

  } catch (error) {
    toast("Delete failed: " + error.message);
  }
}

/* ==========================================
   EVENT LISTENERS
========================================== */

$("refresh").addEventListener("click", loadHistory);

$("historySearch").addEventListener("input", () => {
  currentPage = 1;
  renderHistory();
});

$("statusFilter").addEventListener("change", () => {
  currentPage = 1;
  renderHistory();
});

$("dateFilter").addEventListener("change", () => {
  currentPage = 1;
  renderHistory();
});

$("clearFilters").addEventListener("click", () => {
  $("historySearch").value = "";
  $("statusFilter").value = "";
  $("dateFilter").value = "";

  currentPage = 1;
  renderHistory();
});

$("pagination").addEventListener("click", event => {
  const button = event.target.closest("[data-page]");

  if (!button || button.disabled) return;

  const page = Number(button.dataset.page);

  if (!Number.isInteger(page) || page < 1) return;

  currentPage = page;
  renderHistory();
});

$("historyTableBody").addEventListener("click", event => {
  const button = event.target.closest("[data-delete-row]");

  if (!button) return;

  deleteHistory(button.dataset.deleteRow);
});

/* ==========================================
   START
========================================== */

loadHistory();
