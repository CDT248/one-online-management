
"use strict";

/* ==================================================
   ONE ONLINE - EMAIL HISTORY
   File: email/email-history.js
   Version: 3.0 FINAL
   Theme: Dark / Light compatible
================================================== */

const API_URL = "https://script.google.com/macros/s/AKfycbzfZcOx1Ud5Uf_5zKeeafPU_rBqlOcDuQmpCci-lisKKKjv7hj6XruVTgObNA9_kpIz1A/exec";

const PAGE_SIZE = 20;

let allHistory = [];
let filteredHistory = [];
let currentPage = 1;
let isLoading = false;
let toastTimer = null;

/* ==================================================
   ELEMENT SELECTOR
================================================== */

const $ = id => document.getElementById(id);

/* ==================================================
   INITIALIZE
================================================== */

document.addEventListener("DOMContentLoaded", () => {

  $("refreshBtn").addEventListener("click", loadHistory);

  $("searchInput").addEventListener("input", applyFilters);

  $("statusFilter").addEventListener("change", applyFilters);

  $("dateFilter").addEventListener("change", applyFilters);

  $("prevBtn").addEventListener("click", () => {
    changePage(-1);
  });

  $("nextBtn").addEventListener("click", () => {
    changePage(1);
  });

  loadHistory();

});

/* ==================================================
   API REQUEST
================================================== */

async function apiRequest(action, data = {}) {

  const response = await fetch(API_URL, {
    method: "POST",
    headers: {
      "Content-Type": "text/plain;charset=utf-8"
    },
    body: JSON.stringify({
      action: action,
      data: data
    })
  });

  if (!response.ok) {
    throw new Error(
      "Backend request failed: HTTP " + response.status
    );
  }

  const result = await response.json();

  if (!result.ok) {
    throw new Error(
      result.error || "Backend request failed"
    );
  }

  return result.data;

}

/* ==================================================
   LOAD EMAIL HISTORY
================================================== */

async function loadHistory() {

  if (isLoading) return;

  isLoading = true;

  $("refreshBtn").disabled = true;

  setConnection("Connecting...", false);

  $("historyBody").innerHTML = `
    <tr>
      <td colspan="8" class="loading">
        Loading email history...
      </td>
    </tr>
  `;

  try {

    const result = await apiRequest("getHistory", {
      limit: 500
    });

    if (Array.isArray(result)) {

      allHistory = result;

    } else if (Array.isArray(result?.history)) {

      allHistory = result.history;

    } else {

      allHistory = [];

    }

    allHistory.sort((a, b) => {
      return getTimestamp(b) - getTimestamp(a);
    });

    updateStatistics();

    applyFilters();

    setConnection("Connected", true);

  } catch (error) {

    console.error("Email History Error:", error);

    $("historyBody").innerHTML = `
      <tr>
        <td colspan="8" class="empty">
          ${escapeHTML(error.message)}
        </td>
      </tr>
    `;

    $("recordInfo").textContent = "Unable to load records";

    setConnection("Connection Failed", false);

    showToast(error.message);

  } finally {

    isLoading = false;

    $("refreshBtn").disabled = false;

  }

}

/* ==================================================
   CONNECTION STATUS
================================================== */

function setConnection(message, connected) {

  const element = $("connectionStatus");

  element.textContent = message;

  const dot = element.previousElementSibling;

  if (dot) {
    dot.style.background = connected
      ? "var(--green)"
      : "var(--red)";
  }

}

/* ==================================================
   STATISTICS
================================================== */

function updateStatistics() {

  const total = allHistory.length;

  const sent = allHistory.filter(item => {
    return getStatus(item) === "sent";
  }).length;

  const failed = allHistory.filter(item => {
    return getStatus(item) === "failed";
  }).length;

  const pending = allHistory.filter(item => {
    return getStatus(item) === "pending";
  }).length;

  $("totalCount").textContent = total;

  $("sentCount").textContent = sent;

  $("failedCount").textContent = failed;

  $("pendingCount").textContent = pending;

}

/* ==================================================
   NORMALIZE STATUS
================================================== */

function getStatus(item) {

  const raw = String(item.status || "")
    .trim()
    .toLowerCase();

  if (
    raw.includes("failed") ||
    raw.includes("error")
  ) {
    return "failed";
  }

  if (
    raw.includes("pending") ||
    raw.includes("queued") ||
    raw.includes("processing")
  ) {
    return "pending";
  }

  if (
    raw.includes("sent") ||
    raw.includes("success")
  ) {
    return "sent";
  }

  return "pending";

}

/* ==================================================
   CUSTOMER DATA HELPERS
================================================== */

function getCustomerIP(item) {

  return (
    item.customerIP ||
    item.customerIp ||
    item.customer_ip ||
    item.ipAddress ||
    item.ip ||
    "—"
  );

}

function getCustomerName(item) {

  return (
    item.customerName ||
    item.customer ||
    item.name ||
    "—"
  );

}

function getReceiverEmail(item) {

  return (
    item.recipient ||
    item.receiverEmail ||
    item.receiver ||
    item.email ||
    "—"
  );

}

function getErrorMessage(item) {

  return (
    item.errorMessage ||
    item.error ||
    ""
  );

}

/* ==================================================
   DATE PARSER
================================================== */

function getRawDate(item) {

  return (
    item.date ||
    item.dateTime ||
    item.timestamp ||
    item.createdAt ||
    ""
  );

}

function parseDate(value) {

  if (!value) return null;

  if (value instanceof Date) {
    return Number.isNaN(value.getTime())
      ? null
      : value;
  }

  if (typeof value === "number") {

    const milliseconds = value < 1000000000000
      ? value * 1000
      : value;

    const date = new Date(milliseconds);

    return Number.isNaN(date.getTime())
      ? null
      : date;

  }

  const text = String(value).trim();

  if (!text) return null;

  /* Format: 26 Dec 2026, 21:02:15 */

  const namedDate = text.match(
    /^(\d{1,2})\s+([A-Za-z]{3,})\s+(\d{4})(?:,?\s+(\d{1,2}):(\d{2}):?(\d{2})?)?$/
  );

  if (namedDate) {

    const months = [
      "jan","feb","mar","apr","may","jun",
      "jul","aug","sep","oct","nov","dec"
    ];

    const month = months.indexOf(
      namedDate[2].toLowerCase().slice(0, 3)
    );

    if (month >= 0) {

      return new Date(
        Number(namedDate[3]),
        month,
        Number(namedDate[1]),
        Number(namedDate[4] || 0),
        Number(namedDate[5] || 0),
        Number(namedDate[6] || 0)
      );

    }

  }

  /* Format: MM/DD/YYYY HH:mm:ss */

  const slashDate = text.match(
    /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2}):?(\d{2})?)?$/
  );

  if (slashDate) {

    return new Date(
      Number(slashDate[3]),
      Number(slashDate[1]) - 1,
      Number(slashDate[2]),
      Number(slashDate[4] || 0),
      Number(slashDate[5] || 0),
      Number(slashDate[6] || 0)
    );

  }

  /* ISO and other standard formats */

  const parsed = new Date(text);

  return Number.isNaN(parsed.getTime())
    ? null
    : parsed;

}

function getTimestamp(item) {

  const date = parseDate(getRawDate(item));

  return date ? date.getTime() : 0;

}

/* ==================================================
   DATE DISPLAY
================================================== */

function formatDate(item) {

  const date = parseDate(getRawDate(item));

  if (!date) return "—";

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

/* ==================================================
   SEARCH AND FILTER
================================================== */

function applyFilters() {

  const search = $("searchInput")
    .value
    .trim()
    .toLowerCase();

  const selectedStatus = $("statusFilter").value;

  const selectedDate = $("dateFilter").value;

  const now = new Date();

  filteredHistory = allHistory.filter(item => {

    const searchableText = [

      getCustomerIP(item),
      getCustomerName(item),
      item.subject,
      getReceiverEmail(item),
      item.emailType,
      item.sentBy,
      item.status,
      getErrorMessage(item)

    ].join(" ").toLowerCase();

    /* Search filter */

    if (
      search &&
      !searchableText.includes(search)
    ) {
      return false;
    }

    /* Status filter */

    const status = getStatus(item);

    if (
      selectedStatus !== "all" &&
      status !== selectedStatus
    ) {
      return false;
    }

    /* Date filter */

    if (selectedDate !== "all") {

      const date = parseDate(getRawDate(item));

      if (!date) return false;

      if (selectedDate === "today") {

        const today = new Intl.DateTimeFormat("en-CA", {
          timeZone: "Asia/Dhaka",
          year: "numeric",
          month: "2-digit",
          day: "2-digit"
        }).format(now);

        const itemDay = new Intl.DateTimeFormat("en-CA", {
          timeZone: "Asia/Dhaka",
          year: "numeric",
          month: "2-digit",
          day: "2-digit"
        }).format(date);

        if (today !== itemDay) return false;

      } else {

        const days = Number(selectedDate);

        const cutoff = new Date(
          now.getTime() - days * 24 * 60 * 60 * 1000
        );

        if (date < cutoff) return false;

      }

    }

    return true;

  });

  currentPage = 1;

  renderHistory();

}

/* ==================================================
   RENDER HISTORY TABLE
================================================== */

function renderHistory() {

  const start = (currentPage - 1) * PAGE_SIZE;

  const end = start + PAGE_SIZE;

  const rows = filteredHistory.slice(start, end);

  if (rows.length === 0) {

    $("historyBody").innerHTML = `
      <tr>
        <td colspan="8" class="empty">
          No email history found.
        </td>
      </tr>
    `;

  } else {

    $("historyBody").innerHTML = rows.map(item => {

      const date = formatDate(item);

      const ip = getCustomerIP(item);

      const customer = getCustomerName(item);

      const subject = item.subject || "—";

      const email = getReceiverEmail(item);

      const status = getStatus(item);

      const error = getErrorMessage(item);

      const rowNumber = Number(item._sheetRow);

      const canDelete =
        Number.isInteger(rowNumber) &&
        rowNumber > 0;

      return `

        <tr>

          <!-- DATE & TIME -->
          <td>
            <span class="date-box">
              ${escapeHTML(date)}
            </span>
          </td>

          <!-- CUSTOMER IP -->
          <td>
            <span class="ip-badge">
              ${escapeHTML(ip)}
            </span>
          </td>

          <!-- CUSTOMER -->
          <td>
            <span class="customer-name">
              ${escapeHTML(customer)}
            </span>
          </td>

          <!-- SUBJECT -->
          <td>
            <span class="subject-cell"
              title="${escapeHTML(subject)}">
              ${escapeHTML(subject)}
            </span>
          </td>

          <!-- RECEIVER EMAIL -->
          <td>
            <span class="email-cell">
              ${escapeHTML(email)}
            </span>
          </td>

          <!-- STATUS -->
          <td>
            <span class="status-badge ${status}">
              ${status.toUpperCase()}
            </span>
          </td>

          <!-- ERROR MESSAGE -->
          <td>
            ${
              error
                ? `<span class="error-cell">${escapeHTML(error)}</span>`
                : `<span class="no-error">—</span>`
            }
          </td>

          <!-- ACTION -->
          <td>
            <button
              class="delete-btn"
              data-row="${canDelete ? rowNumber : ""}"
              ${canDelete ? "" : "disabled"}
              title="${canDelete ? "Delete history" : "Record row unavailable"}">
              Delete
            </button>
          </td>

        </tr>

      `;

    }).join("");

    /* DELETE BUTTON EVENTS */

    $("historyBody")
      .querySelectorAll(".delete-btn")
      .forEach(button => {

        button.addEventListener("click", () => {

          const row = Number(button.dataset.row);

          if (
            Number.isInteger(row) &&
            row > 0
          ) {
            deleteHistory(row);
          }

        });

      });

  }

  updatePagination();

}

/* ==================================================
   PAGINATION
================================================== */

function updatePagination() {

  const total = filteredHistory.length;

  const totalPages = Math.max(
    1,
    Math.ceil(total / PAGE_SIZE)
  );

  const start = total === 0
    ? 0
    : (currentPage - 1) * PAGE_SIZE + 1;

  const end = Math.min(
    currentPage * PAGE_SIZE,
    total
  );

  $("recordInfo").textContent =
    `Showing ${start}-${end} of ${total} records`;

  $("pageInfo").textContent =
    `Page ${currentPage} of ${totalPages}`;

  $("prevBtn").disabled = currentPage <= 1;

  $("nextBtn").disabled =
    currentPage >= totalPages;

}

function changePage(direction) {

  const totalPages = Math.max(
    1,
    Math.ceil(filteredHistory.length / PAGE_SIZE)
  );

  currentPage = Math.max(
    1,
    Math.min(totalPages, currentPage + direction)
  );

  renderHistory();

}

/* ==================================================
   DELETE HISTORY
================================================== */

async function deleteHistory(row) {

  const confirmed = confirm(
    "Are you sure you want to delete this email history record?"
  );

  if (!confirmed) return;

  try {

    await apiRequest("deleteHistory", {
      row: row
    });

    showToast("History deleted successfully.");

    await loadHistory();

  } catch (error) {

    console.error("Delete History Error:", error);

    showToast(
      error.message || "Unable to delete history."
    );

  }

}

/* ==================================================
   HTML ESCAPE
================================================== */

function escapeHTML(value) {

  return String(value ?? "").replace(
    /[&<>"']/g,
    char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    })[char]
  );

}

/* ==================================================
   TOAST MESSAGE
================================================== */

function showToast(message) {

  const toast = $("toast");

  toast.textContent = message;

  toast.style.display = "block";

  clearTimeout(toastTimer);

  toastTimer = setTimeout(() => {

    toast.style.display = "none";

  }, 3500);

}

/* ==================================================
   END - ONE ONLINE EMAIL HISTORY v3.0
================================================== */
