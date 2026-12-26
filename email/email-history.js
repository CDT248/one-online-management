
"use strict";

/* ==========================================
   ONE ONLINE - EMAIL HISTORY
   File: email/email-history.js
   Version: 2.0
========================================== */

const API_URL = "https://script.google.com/macros/s/AKfycbzfZcOx1Ud5Uf_5zKeeafPU_rBqlOcDuQmpCci-lisKKKjv7hj6XruVTgObNA9_kpIz1A/exec";

const PAGE_SIZE = 20;

let allHistory = [];
let filteredHistory = [];
let currentPage = 1;
let isLoading = false;

const $ = id => document.getElementById(id);

document.addEventListener("DOMContentLoaded", () => {
  $("refreshBtn").addEventListener("click", loadHistory);
  $("searchInput").addEventListener("input", applyFilters);
  $("statusFilter").addEventListener("change", applyFilters);
  $("dateFilter").addEventListener("change", applyFilters);
  $("prevBtn").addEventListener("click", () => changePage(-1));
  $("nextBtn").addEventListener("click", () => changePage(1));

  loadHistory();
});

/* API REQUEST */
async function apiRequest(action, data = {}) {
  const response = await fetch(API_URL, {
    method: "POST",
    headers: {
      "Content-Type": "text/plain;charset=utf-8"
    },
    body: JSON.stringify({ action, data })
  });

  if (!response.ok) {
    throw new Error("Backend request failed: HTTP " + response.status);
  }

  const result = await response.json();

  if (!result.ok) {
    throw new Error(result.error || "Backend request failed");
  }

  return result.data;
}

/* LOAD HISTORY */
async function loadHistory() {
  if (isLoading) return;

  isLoading = true;
  $("refreshBtn").disabled = true;
  $("connectionStatus").textContent = "Loading history...";

  $("historyBody").innerHTML =
    '<tr><td colspan="8" class="loading">Loading email history...</td></tr>';

  try {
    const result = await apiRequest("getHistory", { limit: 500 });

    allHistory = Array.isArray(result)
      ? result
      : Array.isArray(result?.history)
        ? result.history
        : [];

    allHistory.sort((a, b) => {
      return getTimestamp(b) - getTimestamp(a);
    });

    updateStats();
    applyFilters();

    $("connectionStatus").textContent =
      "Connected · " + allHistory.length + " records loaded";

  } catch (error) {
    console.error("History load error:", error);

    $("historyBody").innerHTML =
      `<tr><td colspan="8" class="empty">${escapeHTML(error.message)}</td></tr>`;

    $("connectionStatus").textContent = "Backend connection failed";
    showToast(error.message);

  } finally {
    isLoading = false;
    $("refreshBtn").disabled = false;
  }
}

/* STATISTICS */
function updateStats() {
  const total = allHistory.length;
  const sent = allHistory.filter(x => getStatus(x) === "sent").length;
  const failed = allHistory.filter(x => getStatus(x) === "failed").length;
  const pending = allHistory.filter(x => getStatus(x) === "pending").length;

  $("totalCount").textContent = total;
  $("sentCount").textContent = sent;
  $("failedCount").textContent = failed;
  $("pendingCount").textContent = pending;
}

/* FILTERS */
function applyFilters() {
  const search = $("searchInput").value.trim().toLowerCase();
  const status = $("statusFilter").value;
  const date = $("dateFilter").value;

  filteredHistory = allHistory.filter(item => {
    const searchable = [
      item.customerIP,
      item.customerIp,
      item.ip,
      item.customerName,
      item.name,
      item.subject,
      item.recipient,
      item.receiverEmail,
      item.email,
      item.emailType,
      item.sentBy,
      item.status,
      item.errorMessage
    ].join(" ").toLowerCase();

    if (search && !searchable.includes(search)) return false;

    const itemStatus = getStatus(item);
    if (status !== "all" && itemStatus !== status) return false;

    if (date !== "all") {
      const timestamp = getTimestamp(item);
      if (!timestamp) return false;

      const itemDate = new Date(timestamp);
      const now = new Date();

      if (date === "today") {
        if (
          itemDate.getFullYear() !== now.getFullYear() ||
          itemDate.getMonth() !== now.getMonth() ||
          itemDate.getDate() !== now.getDate()
        ) return false;
      } else {
        const days = Number(date);
        const cutoff = new Date();
        cutoff.setDate(cutoff.getDate() - days);

        if (itemDate < cutoff) return false;
      }
    }

    return true;
  });

  currentPage = 1;
  renderHistory();
}

/* STATUS */
function getStatus(item) {
  const raw = String(item.status || "").toLowerCase();

  if (raw.includes("failed") || raw.includes("error")) return "failed";
  if (raw.includes("pending") || raw.includes("queued")) return "pending";
  if (raw.includes("sent") || raw.includes("success")) return "sent";

  return "pending";
}

/* DATE PARSER */
function getTimestamp(item) {
  const value = item.date || item.dateTime || item.timestamp || "";

  if (!value) return 0;

  if (value instanceof Date) return value.getTime();

  if (typeof value === "number") {
    return value < 1000000000000 ? value * 1000 : value;
  }

  const parsed = new Date(value).getTime();
  return Number.isNaN(parsed) ? 0 : parsed;
}

function formatDate(value) {
  const timestamp = getTimestamp({ date: value });

  if (!timestamp) return escapeHTML(value || "—");

  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
    timeZone: "Asia/Dhaka"
  }).format(new Date(timestamp));
}

/* RENDER TABLE */
function renderHistory() {
  const start = (currentPage - 1) * PAGE_SIZE;
  const rows = filteredHistory.slice(start, start + PAGE_SIZE);

  if (!rows.length) {
    $("historyBody").innerHTML =
      '<tr><td colspan="8" class="empty">No email history found.</td></tr>';
  } else {
    $("historyBody").innerHTML = rows.map(item => {
      const ip = item.customerIP || item.customerIp || item.ip || "—";
      const customer = item.customerName || item.name || "—";
      const subject = item.subject || "—";
      const recipient = item.recipient || item.receiverEmail || item.email || "—";
      const error = item.errorMessage || item.error || "";

      const status = getStatus(item);
      const statusLabel = status.toUpperCase();

      return `
        <tr>
          <td>${formatDate(item.date || item.dateTime || item.timestamp)}</td>
          <td><span class="ip">${escapeHTML(ip)}</span></td>
          <td><span class="customer">${escapeHTML(customer)}</span></td>
          <td><span class="subject">${escapeHTML(subject)}</span></td>
          <td><span class="email">${escapeHTML(recipient)}</span></td>
          <td>
            <span class="status ${status}">${statusLabel}</span>
          </td>
          <td>
            <span class="${error ? "error" : "muted"}">
              ${escapeHTML(error || "—")}
            </span>
          </td>
          <td>
            <button class="delete"
              data-row="${escapeHTML(item._sheetRow ?? "")}"
              ${item._sheetRow == null ? "disabled" : ""}>
              Delete
            </button>
          </td>
        </tr>
      `;
    }).join("");

    $("historyBody").querySelectorAll(".delete").forEach(button => {
      button.addEventListener("click", () => {
        const row = Number(button.dataset.row);
        if (Number.isInteger(row) && row > 0) deleteHistory(row);
      });
    });
  }

  const totalPages = Math.max(1, Math.ceil(filteredHistory.length / PAGE_SIZE));

  $("pageInfo").textContent =
    `Page ${currentPage} of ${totalPages} · ${filteredHistory.length} records`;

  $("prevBtn").disabled = currentPage <= 1;
  $("nextBtn").disabled = currentPage >= totalPages;
}

/* PAGINATION */
function changePage(direction) {
  const totalPages = Math.max(1, Math.ceil(filteredHistory.length / PAGE_SIZE));

  currentPage = Math.min(
    totalPages,
    Math.max(1, currentPage + direction)
  );

  renderHistory();
}

/* DELETE */
async function deleteHistory(row) {
  if (!confirm("Are you sure you want to delete this email history record?")) {
    return;
  }

  try {
    await apiRequest("deleteHistory", { row });

    showToast("History deleted successfully.");

    await loadHistory();

  } catch (error) {
    console.error("Delete history error:", error);
    showToast(error.message);
  }
}

/* UTILITIES */
function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

let toastTimer;

function showToast(message) {
  const toast = $("toast");
  toast.textContent = message;
  toast.style.display = "block";

  clearTimeout(toastTimer);

  toastTimer = setTimeout(() => {
    toast.style.display = "none";
  }, 3500);
}
