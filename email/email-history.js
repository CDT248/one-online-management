
"use strict";

/* ==========================================
   ONE ONLINE — EMAIL HISTORY
   Version: 2.0
========================================== */

const API_URL = "https://script.google.com/macros/s/AKfycbzfZcOx1Ud5Uf_5zKeeafPU_rBqlOcDuQmpCci-lisKKKjv7hj6XruVTgObNA9_kpIz1A/exec";

const PAGE_SIZE = 15;

let historyData = [];
let filteredData = [];
let currentPage = 1;
let loading = false;

/* ==========================================
   DOM
========================================== */

const $ = id => document.getElementById(id);

const els = {
  connectionDot: $("connectionDot"),
  connectionText: $("connectionText"),
  refresh: $("refresh"),

  totalCount: $("totalCount"),
  sentCount: $("sentCount"),
  failedCount: $("failedCount"),
  todayCount: $("todayCount"),

  search: $("historySearch"),
  status: $("statusFilter"),
  date: $("dateFilter"),
  clear: $("clearFilters"),

  table: $("historyTableBody"),
  resultCount: $("resultCount"),
  pagination: $("pagination"),

  toast: $("toast")
};

/* ==========================================
   API REQUEST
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
    throw new Error("Backend HTTP error: " + response.status);
  }

  const result = await response.json();

  if (!result.ok) {
    throw new Error(result.error || "Backend request failed.");
  }

  return result.data;
}

/* ==========================================
   CONNECTION
========================================== */

function setConnection(online, message) {
  els.connectionDot.className =
    "dot " + (online ? "online" : "offline");

  els.connectionText.textContent = message;
}

/* ==========================================
   LOAD HISTORY
========================================== */

async function loadHistory() {
  if (loading) return;

  loading = true;
  els.refresh.disabled = true;
  els.refresh.textContent = "Loading...";

  try {
    const result = await apiRequest("getHistory", {
      limit: 500
    });

    historyData = Array.isArray(result) ? result : [];

    setConnection(true, "Connected");

    updateStats();
    applyFilters();

  } catch (error) {
    console.error("History loading error:", error);

    setConnection(false, "Connection Failed");

    showToast(error.message || "History loading failed.", true);

    els.table.innerHTML = `
      <tr>
        <td colspan="8" class="empty">
          Failed to load email history.
        </td>
      </tr>
    `;

  } finally {
    loading = false;
    els.refresh.disabled = false;
    els.refresh.textContent = "↻ Refresh";
  }
}

/* ==========================================
   STATISTICS
========================================== */

function updateStats() {
  const sent = historyData.filter(
    item => normalizeStatus(item.status) === "sent"
  ).length;

  const failed = historyData.filter(
    item => normalizeStatus(item.status) === "failed"
  ).length;

  const today = historyData.filter(
    item => isToday(item.date)
  ).length;

  els.totalCount.textContent = historyData.length;
  els.sentCount.textContent = sent;
  els.failedCount.textContent = failed;
  els.todayCount.textContent = today;
}

/* ==========================================
   FILTERS
========================================== */

function applyFilters() {
  const search = els.search.value.trim().toLowerCase();
  const status = els.status.value;
  const date = els.date.value;

  filteredData = historyData.filter(item => {
    const searchable = [
      item.customerName,
      item.customerIP,
      item.subject,
      item.recipient,
      item.emailType,
      item.sentBy,
      item.status,
      item.errorMessage
    ].join(" ").toLowerCase();

    if (search && !searchable.includes(search)) {
      return false;
    }

    const itemStatus = normalizeStatus(item.status);

    if (status !== "all" && itemStatus !== status) {
      return false;
    }

    if (date === "today" && !isToday(item.date)) {
      return false;
    }

    if (date === "7" && !withinDays(item.date, 7)) {
      return false;
    }

    if (date === "30" && !withinDays(item.date, 30)) {
      return false;
    }

    return true;
  });

  currentPage = 1;
  renderHistory();
}

/* ==========================================
   STATUS HELPERS
========================================== */

function normalizeStatus(value) {
  const status = String(value || "").trim().toLowerCase();

  if (status.startsWith("sent")) return "sent";
  if (status.startsWith("failed")) return "failed";
  if (status.startsWith("pending")) return "pending";

  return status || "pending";
}

function statusHTML(value) {
  const status = normalizeStatus(value);

  const label = {
    sent: "SENT",
    failed: "FAILED",
    pending: "PENDING"
  }[status] || escapeHTML(value || "UNKNOWN");

  return `
    <span class="status ${status}">
      ${label}
    </span>
  `;
}

/* ==========================================
   ERROR MESSAGE
========================================== */

function getErrorMessage(item) {
  if (item.errorMessage) {
    return item.errorMessage;
  }

  const status = String(item.status || "");

  // Compatibility with older History rows
  if (status.toLowerCase().startsWith("failed:")) {
    return status.substring(7).trim();
  }

  return "";
}

/* ==========================================
   RENDER TABLE
========================================== */

function renderHistory() {
  const total = filteredData.length;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  if (currentPage > totalPages) {
    currentPage = totalPages;
  }

  const start = (currentPage - 1) * PAGE_SIZE;
  const pageItems = filteredData.slice(
    start,
    start + PAGE_SIZE
  );

  if (!pageItems.length) {
    els.table.innerHTML = `
      <tr>
        <td colspan="8" class="empty">
          No email history found.
        </td>
      </tr>
    `;

    els.resultCount.textContent = "Showing 0 records";
    renderPagination(0);
    return;
  }

  els.table.innerHTML = pageItems.map(item => {
    const row = Number(item._sheetRow);

    return `
      <tr>
        <td>${escapeHTML(formatDate(item.date))}</td>

        <td>
          <div class="customer-name">
            ${escapeHTML(item.customerName || "Unknown")}
          </div>
        </td>

        <td>
          ${
            item.customerIP
              ? `<span class="ip">${escapeHTML(item.customerIP)}</span>`
              : `<span class="no-error">—</span>`
          }
        </td>

        <td>
          <div class="subject">
            ${escapeHTML(item.subject || "—")}
          </div>
        </td>

        <td>
          <div class="email">
            ${escapeHTML(item.recipient || "—")}
          </div>
        </td>

        <td>${statusHTML(item.status)}</td>

        <td>
          ${
            getErrorMessage(item)
              ? `<div class="error">${escapeHTML(getErrorMessage(item))}</div>`
              : `<span class="no-error">—</span>`
          }
        </td>

        <td>
          <button
            class="delete-btn"
            data-row="${Number.isInteger(row) ? row : ""}"
            ${Number.isInteger(row) && row >= 2 ? "" : "disabled"}
          >
            Delete
          </button>
        </td>
      </tr>
    `;
  }).join("");

  const from = start + 1;
  const to = Math.min(start + PAGE_SIZE, total);

  els.resultCount.textContent =
    `Showing ${from}-${to} of ${total} records`;

  renderPagination(totalPages);
}

/* ==========================================
   PAGINATION
========================================== */

function renderPagination(totalPages) {
  els.pagination.innerHTML = "";

  if (!totalPages || totalPages <= 1) return;

  const prev = document.createElement("button");
  prev.className = "page-btn";
  prev.textContent = "‹";
  prev.disabled = currentPage === 1;

  prev.addEventListener("click", () => {
    currentPage--;
    renderHistory();
  });

  els.pagination.appendChild(prev);

  for (let page = 1; page <= totalPages; page++) {
    if (
      page !== 1 &&
      page !== totalPages &&
      Math.abs(page - currentPage) > 1
    ) {
      if (
        page === 2 ||
        page === totalPages - 1
      ) {
        const dots = document.createElement("span");
        dots.textContent = "...";
        dots.style.padding = "7px";
        els.pagination.appendChild(dots);
      }

      continue;
    }

    const button = document.createElement("button");

    button.className =
      "page-btn" + (page === currentPage ? " active" : "");

    button.textContent = page;

    button.addEventListener("click", () => {
      currentPage = page;
      renderHistory();
    });

    els.pagination.appendChild(button);
  }

  const next = document.createElement("button");
  next.className = "page-btn";
  next.textContent = "›";
  next.disabled = currentPage === totalPages;

  next.addEventListener("click", () => {
    currentPage++;
    renderHistory();
  });

  els.pagination.appendChild(next);
}

/* ==========================================
   DELETE HISTORY
========================================== */

async function deleteHistory(row, customerName) {
  if (!Number.isInteger(row) || row < 2) {
    showToast("Invalid History row.", true);
    return;
  }

  const confirmed = confirm(
    `Delete this email history?\n\nCustomer: ${customerName}\n\nThis action cannot be undone.`
  );

  if (!confirmed) return;

  try {
    await apiRequest("deleteHistory", {
      row
    });

    showToast("History deleted successfully.");

    await loadHistory();

  } catch (error) {
    console.error("Delete error:", error);
    showToast(error.message || "Delete failed.", true);
  }
}

/* ==========================================
   DATE HELPERS
========================================== */

function parseHistoryDate(value) {
  if (!value) return null;

  if (value instanceof Date) {
    return isNaN(value.getTime()) ? null : value;
  }

  const text = String(value).trim();

  // Handles spreadsheet display: MM/DD/YYYY HH:mm:ss
  const match = text.match(
    /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/
  );

  if (match) {
    const month = Number(match[1]) - 1;
    const day = Number(match[2]);
    const year = Number(match[3]);

    const hour = Number(match[4] || 0);
    const minute = Number(match[5] || 0);
    const second = Number(match[6] || 0);

    const date = new Date(
      year,
      month,
      day,
      hour,
      minute,
      second
    );

    return isNaN(date.getTime()) ? null : date;
  }

  const parsed = new Date(text);

  return isNaN(parsed.getTime()) ? null : parsed;
}

function isToday(value) {
  const date = parseHistoryDate(value);

  if (!date) return false;

  const now = new Date();

  return (
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate()
  );
}

function withinDays(value, days) {
  const date = parseHistoryDate(value);

  if (!date) return false;

  const now = new Date();

  const start = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  );

  const difference = start.getTime() - new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate()
  ).getTime();

  const dayDifference = difference / 86400000;

  return dayDifference >= 0 && dayDifference < days;
}

function formatDate(value) {
  const date = parseHistoryDate(value);

  if (!date) return value || "—";

  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
    timeZone: "Asia/Dhaka"
  }).format(date);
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

let toastTimer;

function showToast(message, isError = false) {
  els.toast.textContent = message;

  els.toast.className =
    "toast show" + (isError ? " error-toast" : "");

  clearTimeout(toastTimer);

  toastTimer = setTimeout(() => {
    els.toast.className = "toast";
  }, 3000);
}

/* ==========================================
   EVENTS
========================================== */

els.refresh.addEventListener("click", loadHistory);

els.search.addEventListener("input", applyFilters);
els.status.addEventListener("change", applyFilters);
els.date.addEventListener("change", applyFilters);

els.clear.addEventListener("click", () => {
  els.search.value = "";
  els.status.value = "all";
  els.date.value = "all";

  applyFilters();
});

els.table.addEventListener("click", event => {
  const button = event.target.closest(".delete-btn");

  if (!button || button.disabled) return;

  const row = Number(button.dataset.row);
  const tr = button.closest("tr");
  const customerName =
    tr?.querySelector(".customer-name")?.textContent.trim() || "";

  deleteHistory(row, customerName);
});

/* ==========================================
   INITIALIZE
========================================== */

document.addEventListener("DOMContentLoaded", () => {
  loadHistory();
});
