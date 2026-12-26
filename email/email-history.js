
"use strict";

/* ==========================================
   ONE ONLINE - EMAIL HISTORY
   File: email/email-history.js
========================================== */

const API_URL = "https://script.google.com/macros/s/AKfycbzfZcOx1Ud5Uf_5zKeeafPU_rBqlOcDuQmpCci-lisKKKjv7hj6XruVTgObNA9_kpIz1A/exec";

const PAGE_SIZE = 15;

let historyRecords = [];
let filteredRecords = [];
let currentPage = 1;
let isLoading = false;
let toastTimer = null;

/* ==========================================
   ELEMENTS
========================================== */

const el = {
  connection: document.getElementById("connection"),
  connectionText: document.getElementById("connectionText"),

  refresh: document.getElementById("refresh"),

  totalCount: document.getElementById("totalCount"),
  sentCount: document.getElementById("sentCount"),
  failedCount: document.getElementById("failedCount"),
  todayCount: document.getElementById("todayCount"),

  historySearch: document.getElementById("historySearch"),
  statusFilter: document.getElementById("statusFilter"),
  dateFilter: document.getElementById("dateFilter"),
  clearFilters: document.getElementById("clearFilters"),

  historyTableBody: document.getElementById("historyTableBody"),
  resultCount: document.getElementById("resultCount"),

  pagination: document.getElementById("pagination"),
  paginationInfo: document.getElementById("paginationInfo"),
  paginationButtons: document.getElementById("paginationButtons"),

  toast: document.getElementById("toast")
};

/* ==========================================
   API
========================================== */

async function apiRequest(action, data = {}) {
  const response = await fetch(API_URL, {
    method: "POST",
    headers: {
      "Content-Type": "text/plain;charset=utf-8"
    },
    body: JSON.stringify({
      action,
      data
    })
  });

  if (!response.ok) {
    throw new Error("Backend request failed: HTTP " + response.status);
  }

  const result = await response.json();

  if (!result || result.ok !== true) {
    throw new Error(
      result && result.error
        ? result.error
        : "Unknown backend error."
    );
  }

  return result.data;
}

/* ==========================================
   LOAD HISTORY
========================================== */

async function loadHistory() {
  if (isLoading) return;

  isLoading = true;
  setLoading(true);
  setConnection("connecting", "Connecting...");

  try {
    const records = await apiRequest("getHistory", {
      limit: 500
    });

    if (!Array.isArray(records)) {
      throw new Error("Invalid history response from backend.");
    }

    historyRecords = records.map(record => ({
      ...record,

      // Actual Google Sheet row number from Code.gs.
      _sheetRow: Number(record._sheetRow),

      customerIP: record.customerIP || ""
    }));

    setConnection("online", "Connected");

    updateStatistics();
    applyFilters();

  } catch (error) {
    console.error("History loading error:", error);

    setConnection("offline", "Connection Failed");

    showToast(
      error.message || "Could not load email history.",
      "error"
    );

    el.historyTableBody.innerHTML = `
      <tr>
        <td colspan="8">
          <div class="empty-state">
            <strong>Unable to load history</strong>
            ${escapeHTML(error.message || "Please try again.")}
          </div>
        </td>
      </tr>
    `;

  } finally {
    isLoading = false;
    setLoading(false);
  }
}

/* ==========================================
   CONNECTION STATUS
========================================== */

function setConnection(status, text) {
  el.connection.classList.remove(
    "online",
    "offline"
  );

  if (status === "online") {
    el.connection.classList.add("online");
  }

  if (status === "offline") {
    el.connection.classList.add("offline");
  }

  el.connectionText.textContent = text;
}

function setLoading(loading) {
  el.refresh.disabled = loading;
  el.refresh.textContent = loading ? "Loading..." : "↻ Refresh";
}

/* ==========================================
   STATISTICS
========================================== */

function updateStatistics() {
  const total = historyRecords.length;

  const sent = historyRecords.filter(
    record => getStatus(record.status) === "sent"
  ).length;

  const failed = historyRecords.filter(
    record => getStatus(record.status) === "failed"
  ).length;

  const today = historyRecords.filter(
    record => isToday(record.date)
  ).length;

  el.totalCount.textContent = total;
  el.sentCount.textContent = sent;
  el.failedCount.textContent = failed;
  el.todayCount.textContent = today;
}

/* ==========================================
   FILTERS
========================================== */

function applyFilters() {
  const search = el.historySearch.value
    .trim()
    .toLowerCase();

  const status = el.statusFilter.value;
  const date = el.dateFilter.value;

  filteredRecords = historyRecords.filter(record => {
    const searchable = [
      record.customerName,
      record.customerIP,
      record.recipient,
      record.subject,
      record.emailType,
      record.sentBy,
      record.status,
      record.customerRow
    ].join(" ").toLowerCase();

    const matchesSearch =
      !search || searchable.includes(search);

    const recordStatus = getStatus(record.status);

    const matchesStatus =
      status === "all" || recordStatus === status;

    const matchesDate =
      matchesDateFilter(record.date, date);

    return (
      matchesSearch &&
      matchesStatus &&
      matchesDate
    );
  });

  currentPage = 1;
  renderHistory();
}

function matchesDateFilter(value, filter) {
  if (filter === "all") return true;

  const date = parseHistoryDate(value);

  if (!date) return false;

  const now = new Date();

  if (filter === "today") {
    return isToday(value);
  }

  const diff = now.getTime() - date.getTime();
  const days = diff / (1000 * 60 * 60 * 24);

  if (filter === "7days") {
    return days >= 0 && days <= 7;
  }

  if (filter === "30days") {
    return days >= 0 && days <= 30;
  }

  return true;
}

/* ==========================================
   RENDER HISTORY
========================================== */

function renderHistory() {
  const total = filteredRecords.length;
  const totalPages = Math.max(
    1,
    Math.ceil(total / PAGE_SIZE)
  );

  if (currentPage > totalPages) {
    currentPage = totalPages;
  }

  const start = (currentPage - 1) * PAGE_SIZE;
  const end = Math.min(start + PAGE_SIZE, total);

  const pageRecords = filteredRecords.slice(start, end);

  el.resultCount.textContent =
    `${total} record${total === 1 ? "" : "s"}`;

  if (!pageRecords.length) {
    el.historyTableBody.innerHTML = `
      <tr>
        <td colspan="8">
          <div class="empty-state">
            <strong>No email records found</strong>
            Try changing your search or filters.
          </div>
        </td>
      </tr>
    `;

    renderPagination(0, 0, 1);
    return;
  }

  el.historyTableBody.innerHTML = pageRecords.map(record => {
    const status = getStatus(record.status);
    const statusLabel = status.toUpperCase();

    const error = getErrorMessage(record.status);

    return `
      <tr>
        <td>
          <div>${escapeHTML(formatDate(record.date))}</div>
        </td>

        <td>
          <div class="customer-name">
            ${escapeHTML(record.customerName || "Unknown Customer")}
          </div>
          <div class="sub-text">
            Row: ${escapeHTML(record.customerRow || "-")}
          </div>
        </td>

        <td>
          ${
            record.customerIP
              ? `<span class="ip-address">${escapeHTML(record.customerIP)}</span>`
              : `<span class="muted">—</span>`
          }
        </td>

        <td>
          <div class="email-cell">
            ${escapeHTML(record.recipient || "-")}
          </div>
        </td>

        <td>
          <div class="subject-cell">
            ${escapeHTML(record.subject || "-")}
          </div>
          <div class="sub-text">
            ${escapeHTML(record.emailType || "")}
          </div>
        </td>

        <td>
          <span class="status ${status}">
            ${statusLabel}
          </span>
        </td>

        <td>
          ${
            error
              ? `<div class="error-text">${escapeHTML(error)}</div>`
              : `<span class="muted">—</span>`
          }
        </td>

        <td class="action-cell">
          <button
            class="delete-btn"
            type="button"
            data-delete-row="${Number.isFinite(record._sheetRow) ? record._sheetRow : ""}"
          >
            Delete
          </button>
        </td>
      </tr>
    `;
  }).join("");

  renderPagination(start, end, totalPages);
}

/* ==========================================
   PAGINATION
========================================== */

function renderPagination(start, end, totalPages) {
  const total = filteredRecords.length;

  if (total === 0) {
    el.paginationInfo.textContent = "Showing 0 records";
  } else {
    el.paginationInfo.textContent =
      `Showing ${start + 1}-${end} of ${total} records`;
  }

  let buttons = `
    <button
      class="page-btn"
      type="button"
      data-page="${currentPage - 1}"
      ${currentPage <= 1 ? "disabled" : ""}
    >
      Previous
    </button>
  `;

  const maxVisible = 5;

  let first = Math.max(
    1,
    currentPage - Math.floor(maxVisible / 2)
  );

  let last = Math.min(
    totalPages,
    first + maxVisible - 1
  );

  first = Math.max(1, last - maxVisible + 1);

  for (let page = first; page <= last; page++) {
    buttons += `
      <button
        class="page-btn ${page === currentPage ? "active" : ""}"
        type="button"
        data-page="${page}"
      >
        ${page}
      </button>
    `;
  }

  buttons += `
    <button
      class="page-btn"
      type="button"
      data-page="${currentPage + 1}"
      ${currentPage >= totalPages ? "disabled" : ""}
    >
      Next
    </button>
  `;

  el.paginationButtons.innerHTML = buttons;
}

function goToPage(page) {
  const totalPages = Math.max(
    1,
    Math.ceil(filteredRecords.length / PAGE_SIZE)
  );

  const nextPage = Number(page);

  if (
    !Number.isInteger(nextPage) ||
    nextPage < 1 ||
    nextPage > totalPages
  ) {
    return;
  }

  currentPage = nextPage;
  renderHistory();
}

/* ==========================================
   DELETE HISTORY
========================================== */

async function deleteHistory(row) {
  const sheetRow = Number(row);

  if (!Number.isInteger(sheetRow) || sheetRow < 2) {
    showToast(
      "Invalid History row number. Refresh the page and try again.",
      "error"
    );
    return;
  }

  const record = historyRecords.find(
    item => item._sheetRow === sheetRow
  );

  if (!record) {
    showToast("History record not found. Refresh the page.", "error");
    return;
  }

  const confirmed = window.confirm(
    `Delete this email history?\n\nCustomer: ${record.customerName || "-"}\nIP: ${record.customerIP || "-"}\nRecipient: ${record.recipient || "-"}`
  );

  if (!confirmed) return;

  try {
    const result = await apiRequest("deleteHistory", {
      row: sheetRow
    });

    if (!result || result.deleted !== true) {
      throw new Error("History record could not be deleted.");
    }

    showToast("Email history deleted successfully.", "success");

    // Reload after deletion so row numbers remain accurate.
    await loadHistory();

  } catch (error) {
    console.error("Delete history error:", error);

    showToast(
      error.message || "Failed to delete history.",
      "error"
    );
  }
}

/* ==========================================
   STATUS HELPERS
========================================== */

function getStatus(value) {
  const status = String(value || "")
    .trim()
    .toLowerCase();

  if (status.startsWith("sent")) return "sent";
  if (status.startsWith("failed")) return "failed";
  if (status.startsWith("pending")) return "pending";

  return "pending";
}

function getErrorMessage(value) {
  const status = String(value || "").trim();

  if (!status.toLowerCase().startsWith("failed")) {
    return "";
  }

  const colon = status.indexOf(":");

  return colon >= 0
    ? status.slice(colon + 1).trim()
    : status;
}

/* ==========================================
   DATE HELPERS
========================================== */

function parseHistoryDate(value) {
  if (!value) return null;

  if (value instanceof Date && !isNaN(value)) {
    return value;
  }

  const text = String(value).trim();

  // Handles MM/DD/YYYY and MM/DD/YYYY HH:mm:ss.
  const us = text.match(
    /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[,\s]+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?)?$/i
  );

  if (us) {
    const month = Number(us[1]) - 1;
    const day = Number(us[2]);
    const year = Number(us[3]);

    let hour = Number(us[4] || 0);
    const minute = Number(us[5] || 0);
    const second = Number(us[6] || 0);
    const ampm = String(us[7] || "").toUpperCase();

    if (ampm === "PM" && hour < 12) hour += 12;
    if (ampm === "AM" && hour === 12) hour = 0;

    const parsed = new Date(
      year,
      month,
      day,
      hour,
      minute,
      second
    );

    return isNaN(parsed) ? null : parsed;
  }

  const parsed = new Date(text);

  return isNaN(parsed) ? null : parsed;
}

function formatDate(value) {
  const date = parseHistoryDate(value);

  if (!date) return String(value || "-");

  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Dhaka"
  }).format(date);
}

function isToday(value) {
  const date = parseHistoryDate(value);

  if (!date) return false;

  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  });

  const today = formatter.format(new Date());
  const recordDay = formatter.format(date);

  return today === recordDay;
}

/* ==========================================
   HTML ESCAPE
========================================== */

function escapeHTML(value) {
  return String(value == null ? "" : value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

/* ==========================================
   TOAST
========================================== */

function showToast(message, type = "success") {
  clearTimeout(toastTimer);

  el.toast.textContent = message;
  el.toast.className = `toast show ${type}`;

  toastTimer = setTimeout(() => {
    el.toast.className = "toast";
  }, 3500);
}

/* ==========================================
   EVENTS
========================================== */

el.refresh.addEventListener("click", loadHistory);

el.historySearch.addEventListener("input", applyFilters);
el.statusFilter.addEventListener("change", applyFilters);
el.dateFilter.addEventListener("change", applyFilters);

el.clearFilters.addEventListener("click", () => {
  el.historySearch.value = "";
  el.statusFilter.value = "all";
  el.dateFilter.value = "all";

  applyFilters();
});

el.paginationButtons.addEventListener("click", event => {
  const button = event.target.closest("[data-page]");

  if (!button || button.disabled) return;

  goToPage(button.dataset.page);
});

el.historyTableBody.addEventListener("click", event => {
  const button = event.target.closest("[data-delete-row]");

  if (!button) return;

  deleteHistory(button.dataset.deleteRow);
});

/* ==========================================
   START
========================================== */

document.addEventListener("DOMContentLoaded", () => {
  loadHistory();
});
