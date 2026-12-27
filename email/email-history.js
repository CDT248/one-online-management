
"use strict";

/* ==========================================
   ONE ONLINE — EMAIL HISTORY
   Version: 7.0 FINAL
   File: email/email-history.js
========================================== */

const API_URL = "https://script.google.com/macros/s/AKfycbzfZcOx1Ud5Uf_5zKeeafPU_rBqlOcDuQmpCci-lisKKKjv7hj6XruVTgObNA9_kpIz1A/exec";

const PAGE_SIZE = 20;

let allHistory = [];
let filteredHistory = [];
let currentPage = 1;
let isLoading = false;

/* ==========================================
   ELEMENTS
========================================== */

const $ = (id) => document.getElementById(id);

const elements = {
  connectionStatus: $("connectionStatus"),
  refreshBtn: $("refreshBtn"),

  totalCount: $("totalCount"),
  sentCount: $("sentCount"),
  failedCount: $("failedCount"),
  pendingCount: $("pendingCount"),

  searchInput: $("searchInput"),
  statusFilter: $("statusFilter"),
  dateFilter: $("dateFilter"),
  clearFiltersBtn: $("clearFiltersBtn"),

  historyTableBody: $("historyTableBody"),

  pageInfo: $("pageInfo"),
  pagination: $("pagination"),
  pageNumbers: $("pageNumbers"),
  prevPageBtn: $("prevPageBtn"),
  nextPageBtn: $("nextPageBtn")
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
    throw new Error("Backend request failed: " + response.status);
  }

  const result = await response.json();

  if (!result || result.ok !== true) {
    throw new Error(
      result?.error ||
      result?.message ||
      "Backend returned an error."
    );
  }

  return result.data;
}

/* ==========================================
   SAFE HTML
========================================== */

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

/* ==========================================
   DATA HELPERS
========================================== */

function getValue(row, keys, fallback = "") {
  for (const key of keys) {
    if (
      row &&
      row[key] !== undefined &&
      row[key] !== null &&
      row[key] !== ""
    ) {
      return row[key];
    }
  }

  return fallback;
}

function getCustomerIP(row) {
  return getValue(row, [
    "customerIP",
    "customerIp",
    "customer_ip",
    "ipAddress",
    "ip"
  ], "—");
}

function getCustomerName(row) {
  return getValue(row, [
    "customerName",
    "customer",
    "name"
  ], "—");
}

function getSubject(row) {
  return getValue(row, [
    "subject",
    "emailSubject"
  ], "—");
}

function getRecipient(row) {
  return getValue(row, [
    "recipient",
    "receiverEmail",
    "receiver",
    "email"
  ], "—");
}

function getError(row) {
  return getValue(row, [
    "errorMessage",
    "error",
    "error_message"
  ], "—");
}

function getRowNumber(row) {
  return getValue(row, [
    "_sheetRow",
    "sheetRow",
    "rowNumber",
    "row"
  ], null);
}

function normalizeStatus(value) {
  const status = String(value || "").trim().toUpperCase();

  if (["SENT", "SUCCESS", "SUCCESSFUL"].includes(status)) {
    return "SENT";
  }

  if (["FAILED", "ERROR"].includes(status)) {
    return "FAILED";
  }

  return "PENDING";
}

/* ==========================================
   DATE HELPERS
========================================== */

function getRawDate(row) {
  return getValue(row, [
    "date",
    "dateTime",
    "timestamp",
    "createdAt",
    "created_at"
  ], "");
}

function parseDate(value) {
  if (!value) return null;

  if (value instanceof Date) {
    return isNaN(value.getTime()) ? null : value;
  }

  if (typeof value === "number") {
    const date = new Date(value);
    return isNaN(date.getTime()) ? null : date;
  }

  const text = String(value).trim();

  // Example: 26 Dec 2026, 21:02:15
  let match = text.match(
    /^(\d{1,2})\s+([A-Za-z]{3,})\s+(\d{4})(?:,\s*(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/
  );

  if (match) {
    const months = {
      jan: 0, feb: 1, mar: 2, apr: 3,
      may: 4, jun: 5, jul: 6, aug: 7,
      sep: 8, oct: 9, nov: 10, dec: 11
    };

    const month = months[match[2].toLowerCase().slice(0, 3)];

    if (month !== undefined) {
      return new Date(
        Number(match[3]),
        month,
        Number(match[1]),
        Number(match[4] || 0),
        Number(match[5] || 0),
        Number(match[6] || 0)
      );
    }
  }

  // Example: 12/26/2026 23:48:41
  match = text.match(
    /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/
  );

  if (match) {
    return new Date(
      Number(match[3]),
      Number(match[1]) - 1,
      Number(match[2]),
      Number(match[4] || 0),
      Number(match[5] || 0),
      Number(match[6] || 0)
    );
  }

  const parsed = new Date(text);

  return isNaN(parsed.getTime()) ? null : parsed;
}

function formatDate(value) {
  const date = parseDate(value);

  if (!date) return value ? String(value) : "—";

  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Dhaka",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false
  }).format(date);
}

function getDateKey(value) {
  const date = parseDate(value);

  if (!date) return "";

  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(date);

  const part = type => parts.find(item => item.type === type)?.value || "";

  return `${part("year")}-${part("month")}-${part("day")}`;
}

/* ==========================================
   CONNECTION STATUS
========================================== */

function setConnectionStatus(connected, message = "") {
  if (!elements.connectionStatus) return;

  elements.connectionStatus.textContent = connected
    ? "● Connected"
    : "● Disconnected";

  elements.connectionStatus.style.color = connected
    ? "var(--green)"
    : "var(--red)";

  if (message) {
    elements.connectionStatus.title = message;
  }
}

/* ==========================================
   LOAD HISTORY
========================================== */

async function loadHistory() {
  if (isLoading) return;

  isLoading = true;

  elements.refreshBtn.disabled = true;
  elements.refreshBtn.textContent = "Loading...";

  elements.historyTableBody.innerHTML = `
    <tr>
      <td colspan="8" class="empty">Loading email history...</td>
    </tr>
  `;

  try {
    const result = await apiRequest("getHistory", {
      limit: 500
    });

    let records = [];

    if (Array.isArray(result)) {
      records = result;
    } else if (Array.isArray(result?.history)) {
      records = result.history;
    } else if (Array.isArray(result?.records)) {
      records = result.records;
    }

    allHistory = records;

    // Latest records first
    allHistory.sort((a, b) => {
      const dateA = parseDate(getRawDate(a));
      const dateB = parseDate(getRawDate(b));

      return (dateB?.getTime() || 0) -
             (dateA?.getTime() || 0);
    });

    setConnectionStatus(true);
    updateStatistics();
    applyFilters();

  } catch (error) {
    console.error("History loading error:", error);

    setConnectionStatus(false, error.message);

    elements.historyTableBody.innerHTML = `
      <tr>
        <td colspan="8" class="empty">
          ${escapeHTML(error.message)}
        </td>
      </tr>
    `;

  } finally {
    isLoading = false;
    elements.refreshBtn.disabled = false;
    elements.refreshBtn.textContent = "↻ Refresh";
  }
}

/* ==========================================
   STATISTICS
========================================== */

function updateStatistics() {
  const total = allHistory.length;

  const sent = allHistory.filter(row =>
    normalizeStatus(row.status) === "SENT"
  ).length;

  const failed = allHistory.filter(row =>
    normalizeStatus(row.status) === "FAILED"
  ).length;

  const pending = total - sent - failed;

  elements.totalCount.textContent = total;
  elements.sentCount.textContent = sent;
  elements.failedCount.textContent = failed;
  elements.pendingCount.textContent = pending;
}

/* ==========================================
   FILTERS
========================================== */

function applyFilters() {
  const search = elements.searchInput.value
    .trim()
    .toLowerCase();

  const status = elements.statusFilter.value;
  const selectedDate = elements.dateFilter.value;

  filteredHistory = allHistory.filter(row => {
    const searchable = [
      getCustomerIP(row),
      getCustomerName(row),
      getSubject(row),
      getRecipient(row),
      getError(row),
      row.status || ""
    ].join(" ").toLowerCase();

    const matchesSearch =
      !search || searchable.includes(search);

    const matchesStatus =
      status === "all" ||
      normalizeStatus(row.status) === status;

    const matchesDate =
      !selectedDate ||
      getDateKey(getRawDate(row)) === selectedDate;

    return matchesSearch && matchesStatus && matchesDate;
  });

  currentPage = 1;
  renderHistory();
}

/* ==========================================
   RENDER TABLE
========================================== */

function renderHistory() {
  const total = filteredHistory.length;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  if (currentPage > totalPages) {
    currentPage = totalPages;
  }

  const start = (currentPage - 1) * PAGE_SIZE;
  const pageRecords = filteredHistory.slice(
    start,
    start + PAGE_SIZE
  );

  if (!pageRecords.length) {
    elements.historyTableBody.innerHTML = `
      <tr>
        <td colspan="8" class="empty">
          No email history found.
        </td>
      </tr>
    `;
  } else {
    elements.historyTableBody.innerHTML = pageRecords.map(row => {
      const status = normalizeStatus(row.status);

      const statusClass = {
        SENT: "status-sent",
        FAILED: "status-failed",
        PENDING: "status-pending"
      }[status];

      const rowNumber = getRowNumber(row);
      const canDelete =
        rowNumber !== null &&
        rowNumber !== undefined &&
        rowNumber !== "";

      return `
        <tr>
          <td>
            <span class="date-text">
              ${escapeHTML(formatDate(getRawDate(row)))}
            </span>
          </td>

          <td>
            <span class="ip-text">
              ${escapeHTML(getCustomerIP(row))}
            </span>
          </td>

          <td>
            <span class="customer-text">
              ${escapeHTML(getCustomerName(row))}
            </span>
          </td>

          <td>
            <span class="subject-text">
              ${escapeHTML(getSubject(row))}
            </span>
          </td>

          <td>
            <span class="email-text">
              ${escapeHTML(getRecipient(row))}
            </span>
          </td>

          <td>
            <span class="status ${statusClass}">
              ${escapeHTML(status)}
            </span>
          </td>

          <td>
            <span class="error-text">
              ${escapeHTML(getError(row))}
            </span>
          </td>

          <td>
            ${
              canDelete
                ? `<button
                    class="delete-btn"
                    type="button"
                    data-row="${escapeHTML(rowNumber)}"
                  >Delete</button>`
                : `<span style="color:var(--muted)">—</span>`
            }
          </td>
        </tr>
      `;
    }).join("");
  }

  renderPagination(total, totalPages, start);
}

/* ==========================================
   PAGINATION
========================================== */

function renderPagination(total, totalPages, start) {
  const showingStart = total ? start + 1 : 0;
  const showingEnd = Math.min(start + PAGE_SIZE, total);

  elements.pageInfo.textContent =
    `Showing ${showingStart}-${showingEnd} of ${total} records`;

  elements.prevPageBtn.disabled = currentPage <= 1;
  elements.nextPageBtn.disabled = currentPage >= totalPages;

  elements.prevPageBtn.style.opacity =
    currentPage <= 1 ? ".4" : "1";

  elements.nextPageBtn.style.opacity =
    currentPage >= totalPages ? ".4" : "1";

  const maxButtons = 5;
  let firstPage = Math.max(1, currentPage - 2);
  let lastPage = Math.min(totalPages, firstPage + maxButtons - 1);

  firstPage = Math.max(1, lastPage - maxButtons + 1);

  let html = "";

  for (let page = firstPage; page <= lastPage; page++) {
    html += `
      <button
        type="button"
        data-page="${page}"
        class="${page === currentPage ? "active" : ""}"
      >${page}</button>
    `;
  }

  elements.pageNumbers.innerHTML = html;
}

/* ==========================================
   DELETE HISTORY
========================================== */

async function deleteHistoryRecord(rowNumber, button) {
  if (!confirm("Are you sure you want to delete this email history record?")) {
    return;
  }

  const originalText = button.textContent;

  button.disabled = true;
  button.textContent = "Deleting...";

  try {
    await apiRequest("deleteHistory", {
      row: Number(rowNumber)
    });

    await loadHistory();

  } catch (error) {
    console.error("Delete history error:", error);

    alert("Delete failed: " + error.message);

    button.disabled = false;
    button.textContent = originalText;
  }
}

/* ==========================================
   EVENT LISTENERS
========================================== */

elements.refreshBtn.addEventListener("click", loadHistory);

elements.searchInput.addEventListener("input", applyFilters);

elements.statusFilter.addEventListener("change", applyFilters);

elements.dateFilter.addEventListener("change", applyFilters);

elements.clearFiltersBtn.addEventListener("click", () => {
  elements.searchInput.value = "";
  elements.statusFilter.value = "all";
  elements.dateFilter.value = "";

  applyFilters();
});

elements.prevPageBtn.addEventListener("click", () => {
  if (currentPage > 1) {
    currentPage--;
    renderHistory();
  }
});

elements.nextPageBtn.addEventListener("click", () => {
  const totalPages = Math.max(
    1,
    Math.ceil(filteredHistory.length / PAGE_SIZE)
  );

  if (currentPage < totalPages) {
    currentPage++;
    renderHistory();
  }
});

elements.pageNumbers.addEventListener("click", event => {
  const button = event.target.closest("[data-page]");

  if (!button) return;

  currentPage = Number(button.dataset.page);
  renderHistory();
});

elements.historyTableBody.addEventListener("click", event => {
  const button = event.target.closest(".delete-btn");

  if (!button) return;

  deleteHistoryRecord(
    button.dataset.row,
    button
  );
});

/* ==========================================
   INITIALIZE
========================================== */

document.addEventListener("DOMContentLoaded", () => {
  loadHistory();
});

// Start immediately because this file is loaded
// at the end of the HTML body.
loadHistory();
