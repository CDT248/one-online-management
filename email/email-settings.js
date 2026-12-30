"use strict";

/* ==========================================
   ONE ONLINE — EMAIL SETTINGS
   JavaScript Version: V4 FINAL
========================================== */

const API_URL = "https://script.google.com/macros/s/AKfycbzfZcOx1Ud5Uf_5zKeeafPU_rBqlOcDuQmpCci-lisKKKjv7hj6XruVTgObNA9_kpIz1A/exec";

const $ = id => document.getElementById(id);

let currentSettings = {};
let loadedSettings = {};
let currentTemplates = [];
let isLoading = false;

document.addEventListener("DOMContentLoaded", init);

function init() {
  bindEvents();
  loadInitialData();
}

/* ==========================================
   EVENTS
========================================== */

function bindEvents() {
  $("saveBtn").addEventListener("click", saveSettings);
  $("saveBottomBtn").addEventListener("click", saveSettings);
  $("reloadBtn").addEventListener("click", reloadPageData);
  $("refreshStatusBtn").addEventListener("click", refreshStatus);
  $("themeBtn").addEventListener("click", toggleTheme);
  $("quickCheckBtn").addEventListener("click", quickCheck);
}

/* ==========================================
   API REQUEST
========================================== */

async function api(action, data = {}) {
  const response = await fetch(API_URL, {
    method: "POST",
    headers: {
      "Content-Type": "text/plain;charset=utf-8"
    },
    body: JSON.stringify({
      action,
      data
    }),
    redirect: "follow"
  });

  if (!response.ok) {
    throw new Error("Backend HTTP error: " + response.status);
  }

  const result = await response.json();

  if (!result || result.ok !== true) {
    throw new Error(
      result && result.error
        ? result.error
        : "Backend request failed."
    );
  }

  return result.data;
}

/* ==========================================
   INITIAL LOAD
========================================== */

async function loadInitialData() {
  if (isLoading) return;

  isLoading = true;
  setConnection("Connecting to Email Backend...", "waiting");

  try {
    const result = await api("getInitialData");

    currentSettings = result.settings || {};
    loadedSettings = { ...currentSettings };
    currentTemplates = result.templates || [];

    populateSettings(currentSettings);
    populateTemplates(currentTemplates);
    updateStatus(result.status || {});

    setConnection("Email Backend Connected", "ok");
    setLastSaved("Settings loaded");

  } catch (error) {
    console.error("Initial load failed:", error);
    setConnection(
      "Backend Connection Failed: " + error.message,
      "bad"
    );
    showToast(error.message, true);

  } finally {
    isLoading = false;
  }
}

async function reloadPageData() {
  await loadInitialData();
  showToast("Settings reloaded.");
}

/* ==========================================
   SETTINGS POPULATION
========================================== */

function populateSettings(s) {
  setChecked("emailSystemEnabled", s.systemEnabled);

  setValue("senderName", s.senderName);
  setValue("replyTo", s.replyTo);
  setValue("signature", s.signature);

  setChecked("autoInvoice", s.autoInvoice);
  setChecked("autoWelcome", s.autoWelcome);
  setChecked("autoDue", s.autoDueReminder);
  setChecked("autoPayment", s.autoPaymentConfirmation);

  setValue("sendTime", normalizeTime(s.sendTime));
  setValue("scheduleMode", s.scheduleMode || "before");

  setValue("beforeDays", s.beforeDays ?? 1);
  setValue("afterDays", s.afterDays ?? 0);
  setValue("fixedDay", s.fixedDay ?? 1);

  setValue("dailyLimit", s.dailyEmailLimit ?? 100);
  setValue("sendDelay", s.sendDelay ?? 2);
  setValue("retryCount", s.retryCount ?? 2);

  // FIXED: Boolean FALSE and string "FALSE" both map correctly.
  setValue(
    "duplicateRule",
    normalizeDuplicateRule(s.duplicateRule)
  );

  setValue("adminEmail", s.notificationEmail);
  setValue("reportMode", s.reportMode || "off");

  setChecked("failedAlert", s.failedAlert);
  setChecked("quotaAlert", s.quotaAlert);

  setValue("adminNote", s.adminNote);
  setValue("senderEmail", "Loading...");
}

/* ==========================================
   TEMPLATE SELECTS
========================================== */

function populateTemplates(templates) {
  const selects = [
    "invoiceTemplate",
    "welcomeTemplate",
    "dueTemplate",
    "paymentTemplate"
  ];

  const selected = {
    invoiceTemplate: currentSettings.invoiceTemplate,
    welcomeTemplate: currentSettings.welcomeTemplate,
    dueTemplate: currentSettings.dueTemplate,
    paymentTemplate: currentSettings.paymentTemplate
  };

  selects.forEach(id => {
    const select = $(id);
    if (!select) return;

    select.innerHTML = "";

    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = "Select Template";
    select.appendChild(placeholder);

    templates.forEach(template => {
      if (!template.id) return;

      const option = document.createElement("option");
      option.value = String(template.id);

      option.textContent =
        (template.name || template.id) +
        (
          String(template.status || "").toLowerCase() === "active"
            ? ""
            : " (Inactive)"
        );

      select.appendChild(option);
    });

    select.value = selected[id] || "";
  });
}

/* ==========================================
   SAVE SETTINGS
========================================== */

async function saveSettings() {
  const saveButtons = [
    $("saveBtn"),
    $("saveBottomBtn")
  ].filter(Boolean);

  saveButtons.forEach(button => {
    button.disabled = true;
    button.textContent = "Saving...";
  });

  try {
    const formData = collectSettings();

    if (!formData.sendTime && currentSettings.sendTime) {
      formData.sendTime = normalizeTime(currentSettings.sendTime);
      setValue("sendTime", formData.sendTime);
    }

    validateSettings(formData);

    // Only changed settings are sent to backend.
    const changedData = {};

    Object.keys(formData).forEach(key => {
      if (
        normalizeSettingValue(key, formData[key]) !==
        normalizeSettingValue(key, loadedSettings[key])
      ) {
        changedData[key] = formData[key];
      }
    });

    if (Object.keys(changedData).length === 0) {
      showToast("No changes to save.");
      return;
    }

    const result = await api("saveSettings", changedData);

    let latestSettings = result && result.settings;

    if (!latestSettings || typeof latestSettings !== "object") {
      latestSettings = await api("getSettings");
    }

    currentSettings = { ...latestSettings };
    loadedSettings = { ...latestSettings };

    populateSettings(currentSettings);
    populateTemplates(currentTemplates);

    setLastSaved(
      "Saved: " + new Date().toLocaleTimeString()
    );

    showToast("Settings saved successfully.");

  } catch (error) {
    console.error("Save failed:", error);
    showToast(error.message, true);

  } finally {
    saveButtons.forEach(button => {
      button.disabled = false;
      button.textContent = "Save Settings";
    });
  }
}

/* ==========================================
   NORMALIZE SETTINGS
========================================== */

function normalizeSettingValue(key, value) {
  if (key === "sendTime") {
    return normalizeTime(value);
  }

  if (key === "duplicateRule") {
    return normalizeDuplicateRule(value);
  }

  if ([
    "systemEnabled",
    "autoInvoice",
    "autoWelcome",
    "autoDueReminder",
    "autoPaymentConfirmation",
    "failedAlert",
    "quotaAlert"
  ].includes(key)) {
    return normalizeBoolean(value) ? "TRUE" : "FALSE";
  }

  return String(value == null ? "" : value).trim();
}

function normalizeBoolean(value) {
  if (value === true || value === 1) return true;

  const v = String(value == null ? "" : value)
    .trim()
    .toUpperCase();

  return [
    "TRUE",
    "YES",
    "ON",
    "1",
    "ACTIVE",
    "ENABLED"
  ].includes(v);
}

/* ==========================================
   DUPLICATE RULE — FIXED
========================================== */

function normalizeDuplicateRule(value) {
  // Do not use value || "" here.
  // Boolean false must remain false.

  const v = String(
    value === null || value === undefined ? "" : value
  ).trim().toUpperCase();

  if ([
    "FALSE",
    "OFF",
    "NO",
    "0",
    "ALLOW",
    "ALLOW DUPLICATES"
  ].includes(v)) {
    return "FALSE";
  }

  if ([
    "TRUE",
    "ON",
    "YES",
    "1",
    "PREVENT",
    "PREVENT DUPLICATES"
  ].includes(v)) {
    return "TRUE";
  }

  // Unknown/empty value: preserve safe default.
  return "TRUE";
}

/* ==========================================
   COLLECT SETTINGS
========================================== */

function collectSettings() {
  return {
    systemEnabled: checkedValue("emailSystemEnabled"),

    senderName: value("senderName"),
    replyTo: value("replyTo"),
    signature: value("signature"),

    autoInvoice: checkedValue("autoInvoice"),
    autoWelcome: checkedValue("autoWelcome"),
    autoDueReminder: checkedValue("autoDue"),
    autoPaymentConfirmation: checkedValue("autoPayment"),

    sendTime: normalizeTime(value("sendTime")),

    scheduleMode: value("scheduleMode"),
    beforeDays: value("beforeDays"),
    afterDays: value("afterDays"),
    fixedDay: value("fixedDay"),

    invoiceTemplate: value("invoiceTemplate"),
    welcomeTemplate: value("welcomeTemplate"),
    dueTemplate: value("dueTemplate"),
    paymentTemplate: value("paymentTemplate"),

    dailyEmailLimit: value("dailyLimit"),
    sendDelay: value("sendDelay"),
    retryCount: value("retryCount"),

    duplicateRule: normalizeDuplicateRule(
      value("duplicateRule")
    ),

    notificationEmail: value("adminEmail"),
    reportMode: value("reportMode"),

    failedAlert: checkedValue("failedAlert"),
    quotaAlert: checkedValue("quotaAlert"),

    adminNote: value("adminNote")
  };
}

/* ==========================================
   VALIDATION
========================================== */

function validateSettings(data) {
  if (!data.senderName.trim()) {
    throw new Error("Sender Display Name is required.");
  }

  if (data.replyTo && !isValidEmail(data.replyTo)) {
    throw new Error("Reply-to Email is invalid.");
  }

  if (
    data.notificationEmail &&
    !isValidEmail(data.notificationEmail)
  ) {
    throw new Error("Admin Notification Email is invalid.");
  }

  if (data.sendTime && !normalizeTime(data.sendTime)) {
    throw new Error("Send Time is invalid.");
  }

  const limit = Number(data.dailyEmailLimit);
  const delay = Number(data.sendDelay);
  const retry = Number(data.retryCount);
  const before = Number(data.beforeDays);
  const after = Number(data.afterDays);
  const fixed = Number(data.fixedDay);

  if (!Number.isFinite(limit) || limit < 1) {
    throw new Error("Daily Sending Limit must be at least 1.");
  }

  if (!Number.isFinite(delay) || delay < 0) {
    throw new Error("Email Delay cannot be negative.");
  }

  if (!Number.isFinite(retry) || retry < 0 || retry > 5) {
    throw new Error("Retry Count must be between 0 and 5.");
  }

  if (!Number.isFinite(before) || before < 0) {
    throw new Error("Days Before cannot be negative.");
  }

  if (!Number.isFinite(after) || after < 0) {
    throw new Error("Days After cannot be negative.");
  }

  if (
    data.scheduleMode === "fixed" &&
    (!Number.isFinite(fixed) || fixed < 1 || fixed > 31)
  ) {
    throw new Error("Fixed Day must be between 1 and 31.");
  }
}

/* ==========================================
   QUICK CHECK — DIAGNOSTIC ONLY
========================================== */

function ensureQuickCheckModal() {
  if ($("quickCheckDiagnosticModal")) {
    return $("quickCheckDiagnosticModal");
  }

  const style = document.createElement("style");

  style.id = "quickCheckDiagnosticStyles";
  style.textContent = `
    #quickCheckDiagnosticModal{
      position:fixed;inset:0;z-index:99999;
      background:rgba(8,15,30,.68);
      display:none;align-items:center;
      justify-content:center;padding:16px
    }
    #quickCheckDiagnosticModal .qc-panel{
      width:min(680px,100%);max-height:86vh;
      overflow:auto;background:var(--panel);
      color:var(--text);border:1px solid var(--border);
      border-radius:16px;padding:22px
    }
    #quickCheckDiagnosticModal .qc-head{
      display:flex;align-items:center;
      justify-content:space-between;gap:12px;
      margin-bottom:6px
    }
    #quickCheckDiagnosticModal .qc-title{
      font-size:19px;font-weight:750
    }
    #quickCheckDiagnosticModal .qc-sub{
      font-size:13px;opacity:.72;margin-bottom:18px
    }
    #quickCheckDiagnosticModal .qc-list{
      display:grid;gap:9px
    }
    #quickCheckDiagnosticModal .qc-item{
      border:1px solid var(--border);
      border-radius:10px;padding:12px;
      display:grid;grid-template-columns:26px minmax(0,1fr) auto;
      gap:9px;align-items:start
    }
    #quickCheckDiagnosticModal .qc-icon{
      font-size:17px;line-height:22px
    }
    #quickCheckDiagnosticModal .qc-name{
      font-size:13px;font-weight:700;overflow-wrap:anywhere
    }
    #quickCheckDiagnosticModal .qc-detail{
      font-size:12px;opacity:.78;margin-top:4px;
      overflow-wrap:anywhere;line-height:1.5
    }
    #quickCheckDiagnosticModal .qc-state{
      font-size:11px;font-weight:800;letter-spacing:.04em
    }
    #quickCheckDiagnosticModal .qc-ok{color:#15945b}
    #quickCheckDiagnosticModal .qc-error{color:#dc3f45}
    #quickCheckDiagnosticModal .qc-pending{color:#b7791f}
    #quickCheckDiagnosticModal .qc-summary{
      margin-top:15px;padding:12px;
      border-radius:10px;background:var(--panel2);
      font-size:13px;line-height:1.5
    }
    #quickCheckDiagnosticModal .qc-actions{
      display:flex;justify-content:flex-end;margin-top:16px
    }
    #quickCheckDiagnosticModal .qc-close{
      border:0;border-radius:8px;padding:10px 18px;
      font-weight:700;cursor:pointer;
      background:#2563eb;color:white
    }
  `;

  document.head.appendChild(style);

  const modal = document.createElement("div");
  modal.id = "quickCheckDiagnosticModal";

  modal.innerHTML = `
    <section class="qc-panel" role="dialog"
      aria-modal="true" aria-labelledby="qcTitle">

      <div class="qc-head">
        <div class="qc-title" id="qcTitle">
          ONE ONLINE — System Check
        </div>
        <span id="qcOverall" class="qc-state qc-pending">
          CHECKING
        </span>
      </div>

      <div class="qc-sub" id="qcSubtitle">
        সিস্টেম পরীক্ষা চলছে। কোনো Email পাঠানো হবে না।
      </div>

      <div class="qc-list" id="qcCheckList"></div>

      <div class="qc-summary" id="qcSummary">
        পরীক্ষা শুরু হচ্ছে…
      </div>

      <div class="qc-actions">
        <button type="button" class="qc-close"
          id="qcCloseBtn" disabled>
          Checking…
        </button>
      </div>
    </section>
  `;

  document.body.appendChild(modal);

  modal.addEventListener("click", event => {
    if (
      event.target === modal &&
      !$("qcCloseBtn").disabled
    ) {
      modal.style.display = "none";
    }
  });

  $("qcCloseBtn").addEventListener("click", () => {
    modal.style.display = "none";
  });

  return modal;
}

function escapeQuickCheckText(value) {
  return String(value == null ? "" : value).replace(
    /[&<>"']/g,
    ch => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[ch]
  );
}

function renderQuickCheckRow(check, state) {
  const status = String(check.status || "ERROR").toUpperCase();

  const ok = status === "OK" || status === "SUCCESS";
  const pending = state === "pending";

  const icon = pending ? "◷" : (ok ? "✓" : "✕");
  const label = pending ? "CHECKING" : (ok ? "PASS" : "FAIL");
  const cls = pending ? "qc-pending" : (ok ? "qc-ok" : "qc-error");

  return `
    <div class="qc-item">
      <div class="qc-icon ${cls}">${icon}</div>
      <div>
        <div class="qc-name">
          ${escapeQuickCheckText(check.name || "System Check")}
        </div>
        ${
          !pending && check.detail
            ? `<div class="qc-detail">
                ${escapeQuickCheckText(check.detail)}
               </div>`
            : ""
        }
      </div>
      <div class="qc-state ${cls}">${label}</div>
    </div>
  `;
}

async function quickCheck() {
  const button = $("quickCheckBtn");
  const output = $("quickCheckResult");

  const modal = ensureQuickCheckModal();

  const list = $("qcCheckList");
  const summary = $("qcSummary");
  const overall = $("qcOverall");
  const subtitle = $("qcSubtitle");
  const close = $("qcCloseBtn");

  button.disabled = true;
  button.textContent = "Checking...";

  modal.style.display = "flex";
  list.innerHTML = "";

  summary.textContent =
    "Backend-এর সাথে সংযোগ করে System Diagnostic চালানো হচ্ছে...";

  overall.className = "qc-state qc-pending";
  overall.textContent = "CHECKING";

  subtitle.textContent =
    "প্রতিটি Check-এর ফলাফল দেখানো হবে। কোনো Email পাঠানো হবে না।";

  close.disabled = true;
  close.textContent = "Checking...";

  try {
    const result = await api("quickCheck");

    const checks = Array.isArray(result && result.checks)
      ? result.checks
      : [];

    if (!checks.length) {
      throw new Error(
        "Backend কোনো check result পাঠায়নি। Code.gs diagnostic version পরীক্ষা করুন।"
      );
    }

    for (let i = 0; i < checks.length; i++) {
      list.insertAdjacentHTML(
        "beforeend",
        renderQuickCheckRow(checks[i], "pending")
      );

      await new Promise(resolve => setTimeout(resolve, 280));

      const row = list.lastElementChild;

      row.outerHTML = renderQuickCheckRow(checks[i], "done");

      list.lastElementChild.scrollIntoView({
        block: "nearest",
        behavior: "smooth"
      });
    }

    const failed = checks.filter(c =>
      !["OK", "SUCCESS"].includes(
        String(c.status || "").toUpperCase()
      )
    );

    const healthy =
      failed.length === 0 &&
      result.success === true;

    overall.className =
      "qc-state " + (healthy ? "qc-ok" : "qc-error");

    overall.textContent =
      healthy ? "SYSTEM HEALTHY" : "ISSUES FOUND";

    subtitle.textContent =
      "Checked at: " +
      (result.checkedAt || "সময় পাওয়া যায়নি") +
      " | Version: " +
      (result.version || "Unknown");

    summary.textContent = healthy
      ? "✓ System check completed. সবগুলো পরীক্ষা সফল হয়েছে। কোনো Email পাঠানো হয়নি।"
      : "✕ System check completed. " +
        failed.length +
        "টি সমস্যা পাওয়া গেছে। লাল FAIL আইটেমের Details দেখুন। কোনো Email পাঠানো হয়নি।";

    output.textContent = healthy
      ? "System Check: SUCCESS — No issue detected. Email sent: 0."
      : "System Check: FAILED — " +
        failed.length +
        " issue(s) found. Email sent: 0.";

    showToast(
      healthy
        ? "System check successful."
        : failed.length + " system issue(s) found.",
      !healthy
    );

  } catch (error) {
    console.error("System diagnostic failed:", error);

    list.innerHTML = renderQuickCheckRow({
      name: "System Diagnostic Request",
      status: "ERROR",
      detail: error.message
    }, "done");

    overall.className = "qc-state qc-error";
    overall.textContent = "CHECK FAILED";

    summary.textContent =
      "Diagnostic চালানো যায়নি। উপরের Details দেখুন। কোনো Email পাঠানো হয়নি।";

    output.textContent =
      "System Check failed: " + error.message;

    showToast(error.message, true);

  } finally {
    close.disabled = false;
    close.textContent = "Close";

    button.disabled = false;
    button.textContent = "⚡ Quick Check Now";
  }
}

/* ==========================================
   STATUS
========================================== */

async function refreshStatus() {
  const button = $("refreshStatusBtn");

  button.disabled = true;
  button.textContent = "Refreshing...";

  try {
    const status = await api("getStatus");

    updateStatus(status);
    setConnection("Email Backend Connected", "ok");

    showToast("Status refreshed.");

  } catch (error) {
    console.error("Status refresh failed:", error);

    setConnection("Backend Connection Failed", "bad");
    showToast(error.message, true);

  } finally {
    button.disabled = false;
    button.textContent = "Refresh Status";
  }
}

function updateStatus(status) {
  setValue(
    "emailDbStatus",
    status.emailDatabaseConnected
      ? "Connected"
      : "Not Connected"
  );

  setValue(
    "customerDbStatus",
    status.customerDatabaseConnected
      ? "Connected (Read Only)"
      : "Not Connected"
  );

  setValue(
    "gmailQuota",
    status.gmailQuotaRemaining ?? "Unavailable"
  );

  setValue(
    "backendVersion",
    status.version || "Unknown"
  );

  setValue(
    "senderEmail",
    status.senderEmail || "Unavailable"
  );
}

/* ==========================================
   THEME
========================================== */

function toggleTheme() {
  document.body.classList.toggle("light");

  const isLight = document.body.classList.contains("light");

  $("themeBtn").textContent = isLight
    ? "☾ Dark"
    : "☀ Theme";
}

/* ==========================================
   UI HELPERS
========================================== */

function setConnection(message, state) {
  $("connectionText").textContent = message;

  const dot = $("connectionDot");
  dot.className = "dot";

  if (state === "ok") {
    dot.classList.add("ok");
  }

  if (state === "bad") {
    dot.classList.add("bad");
  }
}

function setLastSaved(message) {
  $("lastSaved").textContent = message;
}

function showToast(message, error = false) {
  const toast = $("toast");

  toast.textContent = message;
  toast.className = error ? "toast error" : "toast";
  toast.style.display = "block";

  clearTimeout(showToast.timer);

  showToast.timer = setTimeout(() => {
    toast.style.display = "none";
  }, 4000);
}

function value(id) {
  return $(id)
    ? String($(id).value || "").trim()
    : "";
}

function setValue(id, val) {
  if ($(id)) {
    $(id).value = val == null ? "" : String(val);
  }
}

function checkedValue(id) {
  return $(id) && $(id).checked
    ? "TRUE"
    : "FALSE";
}

function setChecked(id, val) {
  if (!$(id)) return;

  $(id).checked = normalizeBoolean(val);
}

/* ==========================================
   TIME NORMALIZATION
========================================== */

function normalizeTime(value) {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return "";
  }

  const str = String(value).trim();

  if (!str) return "";

  let match = str.match(
    /^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?$/i
  );

  if (match) {
    let hour = Number(match[1]);
    const minute = Number(match[2]);
    const suffix = String(match[3] || "").toUpperCase();

    if (minute > 59 || hour > 23) return "";

    if (suffix) {
      if (hour < 1 || hour > 12) return "";

      if (suffix === "AM" && hour === 12) {
        hour = 0;
      }

      if (suffix === "PM" && hour !== 12) {
        hour += 12;
      }
    }

    return (
      String(hour).padStart(2, "0") +
      ":" +
      String(minute).padStart(2, "0")
    );
  }

  const parsed = new Date(str);

  if (!Number.isNaN(parsed.getTime())) {
    return (
      String(parsed.getHours()).padStart(2, "0") +
      ":" +
      String(parsed.getMinutes()).padStart(2, "0")
    );
  }

  return "";
}

/* ==========================================
   EMAIL VALIDATION
========================================== */

function isValidEmail(email) {
  return /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i.test(email);
}
