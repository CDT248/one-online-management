"use strict";

/* ==========================================
   ONE ONLINE — EMAIL SETTINGS
   JavaScript Version: V4
========================================== */

const API_URL = "https://script.google.com/macros/s/AKfycbzfZcOx1Ud5Uf_5zKeeafPU_rBqlOcDuQmpCci-lisKKKjv7hj6XruVTgObNA9_kpIz1A/exec";

const $ = id => document.getElementById(id);

let currentSettings = {};
let loadedSettings = {};
let currentTemplates = [];
let isLoading = false;
let diagnosticRunning = false;

document.addEventListener("DOMContentLoaded", init);

function init() {
  bindEvents();
  loadInitialData();
}

function bindEvents() {
  $("saveBtn").addEventListener("click", saveSettings);
  $("saveBottomBtn").addEventListener("click", saveSettings);
  $("reloadBtn").addEventListener("click", reloadPageData);
  $("refreshStatusBtn").addEventListener("click", refreshStatus);
  $("themeBtn").addEventListener("click", toggleTheme);
  $("quickCheckBtn").addEventListener("click", quickCheck);

  $("closeDiagnosticBtn").addEventListener("click", closeDiagnostic);
  $("diagnosticCloseBottom").addEventListener("click", closeDiagnostic);
  $("diagnosticRetryBtn").addEventListener("click", quickCheck);

  $("diagnosticModal").addEventListener("click", e => {
    if (e.target === $("diagnosticModal") && !diagnosticRunning) {
      closeDiagnostic();
    }
  });

  document.addEventListener("keydown", e => {
    if (e.key === "Escape" && !diagnosticRunning) closeDiagnostic();
  });
}

/* ==========================================
   API
========================================== */

async function api(action, data = {}) {
  const response = await fetch(API_URL, {
    method: "POST",
    headers: {
      "Content-Type": "text/plain;charset=utf-8"
    },
    body: JSON.stringify({ action, data }),
    redirect: "follow"
  });

  if (!response.ok) {
    throw new Error("Backend HTTP error: " + response.status);
  }

  const result = await response.json();

  if (!result || result.ok !== true) {
    throw new Error(result?.error || "Backend request failed.");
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
    setConnection("Backend Connection Failed: " + error.message, "bad");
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
  setValue("duplicateRule", normalizeDuplicateRule(s.duplicateRule));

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
        (String(template.status || "").toLowerCase() === "active"
          ? ""
          : " (Inactive)");

      select.appendChild(option);
    });

    select.value = selected[id] || "";
  });
}

/* ==========================================
   SAVE SETTINGS
========================================== */

async function saveSettings() {
  const buttons = [$("saveBtn"), $("saveBottomBtn")];

  buttons.forEach(button => {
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

    setLastSaved("Saved: " + new Date().toLocaleTimeString());
    showToast("Settings saved successfully.");

  } catch (error) {
    console.error("Save failed:", error);
    showToast(error.message, true);

  } finally {
    buttons.forEach(button => {
      button.disabled = false;
      button.textContent = "Save Settings";
    });
  }
}

function normalizeSettingValue(key, value) {
  if (key === "sendTime") return normalizeTime(value);
  if (key === "duplicateRule") return normalizeDuplicateRule(value);

  if ([
    "systemEnabled", "autoInvoice", "autoWelcome",
    "autoDueReminder", "autoPaymentConfirmation",
    "failedAlert", "quotaAlert"
  ].includes(key)) {
    return isTruthy(value) ? "TRUE" : "FALSE";
  }

  return String(value == null ? "" : value).trim();
}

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
    duplicateRule: value("duplicateRule"),

    notificationEmail: value("adminEmail"),
    reportMode: value("reportMode"),
    failedAlert: checkedValue("failedAlert"),
    quotaAlert: checkedValue("quotaAlert"),

    adminNote: value("adminNote")
  };
}

function validateSettings(data) {
  if (!data.senderName.trim()) {
    throw new Error("Sender Display Name is required.");
  }

  if (data.replyTo && !isValidEmail(data.replyTo)) {
    throw new Error("Reply-to Email is invalid.");
  }

  if (data.notificationEmail && !isValidEmail(data.notificationEmail)) {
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
   SMART DIAGNOSTIC QUICK CHECK
   Diagnostic-only. Never sends email.
========================================== */

async function quickCheck() {
  if (diagnosticRunning) return;

  diagnosticRunning = true;

  const button = $("quickCheckBtn");
  button.disabled = true;
  button.textContent = "Checking System...";

  resetDiagnosticUI();
  openDiagnostic();

  try {
    const result = await api("quickCheck");

    if (!result || !Array.isArray(result.checks)) {
      throw new Error("Diagnostic response is missing check details. Verify Code.gs v2.4 is deployed.");
    }

    renderDiagnosticResults(result);

    const failed = result.checks.filter(c =>
      String(c.status).toUpperCase() !== "OK"
    ).length;

    $("quickCheckResult").textContent =
      failed === 0
        ? "SYSTEM HEALTHY — All checks passed."
        : "ISSUES FOUND — " + failed + " check(s) need attention.";

    if (failed === 0) {
      showToast("System check completed. All checks passed.");
    } else {
      showToast(failed + " system issue(s) found.", true);
    }

  } catch (error) {
    console.error("Diagnostic failed:", error);

    renderDiagnosticFailure(error.message);
    $("quickCheckResult").textContent = "System check failed: " + error.message;
    showToast(error.message, true);

  } finally {
    diagnosticRunning = false;
    button.disabled = false;
    button.textContent = "✦ Smart System Check";
    $("diagnosticRetryBtn").style.display = "inline-block";
  }
}

function resetDiagnosticUI() {
  $("diagnosticChecks").innerHTML = "";
  $("healthResult").style.display = "none";
  $("healthResult").className = "health-result";
  $("diagnosticProgress").style.width = "0%";
  $("diagnosticProgressText").textContent = "Preparing checks...";
  $("diagnosticPercent").textContent = "0%";
  $("diagnosticSubtitle").textContent =
    "Checking your email system. No email will be sent.";
  $("diagnosticRetryBtn").style.display = "none";
}

function openDiagnostic() {
  $("diagnosticModal").classList.add("show");
}

function closeDiagnostic() {
  if (diagnosticRunning) return;
  $("diagnosticModal").classList.remove("show");
}

function renderDiagnosticResults(result) {
  const checks = result.checks || [];
  const container = $("diagnosticChecks");
  container.innerHTML = "";

  checks.forEach((check, index) => {
    const passed = String(check.status).toUpperCase() === "OK";

    const item = document.createElement("div");
    item.className = "check-item " + (passed ? "pass" : "fail");

    const main = document.createElement("div");
    main.className = "check-main";

    const icon = document.createElement("div");
    icon.className = "check-icon";
    icon.textContent = passed ? "✓" : "✕";

    const name = document.createElement("div");
    name.className = "check-name";
    name.textContent = check.name || ("System Check " + (index + 1));

    const status = document.createElement("div");
    status.className = "check-status";
    status.textContent = passed ? "PASS" : "FAIL";

    main.append(icon, name, status);
    item.appendChild(main);

    const detail = document.createElement("div");
    detail.className = "check-detail";
    detail.textContent = check.detail || "No additional details provided.";
    item.appendChild(detail);

    container.appendChild(item);
  });

  const total = checks.length;
  const passed = checks.filter(c =>
    String(c.status).toUpperCase() === "OK"
  ).length;
  const failed = total - passed;

  $("diagnosticProgress").style.width = "100%";
  $("diagnosticProgressText").textContent =
    passed + " passed · " + failed + " failed";
  $("diagnosticPercent").textContent = "100%";

  const healthy = failed === 0 && result.success === true;

  const health = $("healthResult");
  health.style.display = "block";
  health.className = "health-result " + (healthy ? "healthy" : "issues");

  $("healthTitle").textContent =
    healthy ? "✓ SYSTEM HEALTHY" : "⚠ ISSUES FOUND";

  const checkedAt = result.checkedAt
    ? " Checked at: " + result.checkedAt + "."
    : "";

  const rows = result.customerRowsChecked != null
    ? " Customer rows checked: " + result.customerRowsChecked + "."
    : "";

  $("healthDetail").textContent =
    (result.message || "System diagnostic completed.") +
    " Passed: " + passed + "/" + total + "." +
    checkedAt + rows +
    " Emails sent: 0.";

  $("diagnosticSubtitle").textContent =
    "Diagnostic completed. No email was sent.";
}

function renderDiagnosticFailure(message) {
  const container = $("diagnosticChecks");
  container.innerHTML = "";

  const item = document.createElement("div");
  item.className = "check-item fail";

  const main = document.createElement("div");
  main.className = "check-main";

  const icon = document.createElement("div");
  icon.className = "check-icon";
  icon.textContent = "✕";

  const name = document.createElement("div");
  name.className = "check-name";
  name.textContent = "Diagnostic Request";

  const status = document.createElement("div");
  status.className = "check-status";
  status.textContent = "FAIL";

  main.append(icon, name, status);
  item.appendChild(main);

  const detail = document.createElement("div");
  detail.className = "check-detail";
  detail.textContent = message || "Unknown diagnostic error.";
  item.appendChild(detail);

  container.appendChild(item);

  $("diagnosticProgress").style.width = "100%";
  $("diagnosticProgressText").textContent = "Diagnostic request failed";
  $("diagnosticPercent").textContent = "100%";

  $("healthResult").style.display = "block";
  $("healthResult").className = "health-result issues";
  $("healthTitle").textContent = "⚠ CHECK FAILED";
  $("healthDetail").textContent =
    "Could not complete the system diagnostic. " +
    (message || "") +
    " No email was sent.";

  $("diagnosticSubtitle").textContent = "Diagnostic could not be completed.";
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
  setValue("emailDbStatus",
    status.emailDatabaseConnected ? "Connected" : "Not Connected");

  setValue("customerDbStatus",
    status.customerDatabaseConnected
      ? "Connected (Read Only)"
      : "Not Connected");

  setValue("gmailQuota", status.gmailQuotaRemaining ?? "Unavailable");
  setValue("backendVersion", status.version || "Unknown");
  setValue("senderEmail", status.senderEmail || "Unavailable");
}

/* ==========================================
   THEME
========================================== */

function toggleTheme() {
  document.body.classList.toggle("light");

  $("themeBtn").textContent =
    document.body.classList.contains("light")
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

  if (state === "ok") dot.classList.add("ok");
  if (state === "bad") dot.classList.add("bad");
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
  return $(id) ? String($(id).value || "").trim() : "";
}

function setValue(id, val) {
  if ($(id)) $(id).value = val == null ? "" : String(val);
}

function checkedValue(id) {
  return $(id) && $(id).checked ? "TRUE" : "FALSE";
}

function setChecked(id, val) {
  if (!$(id)) return;
  $(id).checked = isTruthy(val);
}

function isTruthy(value) {
  return [
    "true", "yes", "on", "1", "active", "enabled"
  ].includes(String(value == null ? "" : value).trim().toLowerCase());
}

function normalizeDuplicateRule(value) {
  const v = String(value || "").toLowerCase();
  return ["false", "off", "no", "0"].includes(v) ? "FALSE" : "TRUE";
}

function normalizeTime(value) {
  if (value === null || value === undefined || value === "") return "";

  const str = String(value).trim();
  if (!str) return "";

  const match = str.match(
    /^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?$/i
  );

  if (match) {
    let hour = Number(match[1]);
    const minute = Number(match[2]);
    const suffix = String(match[3] || "").toUpperCase();

    if (minute > 59 || hour > 23) return "";

    if (suffix) {
      if (hour < 1 || hour > 12) return "";
      if (suffix === "AM" && hour === 12) hour = 0;
      if (suffix === "PM" && hour !== 12) hour += 12;
    }

    return String(hour).padStart(2, "0") + ":" +
      String(minute).padStart(2, "0");
  }

  const parsed = new Date(str);
  if (!Number.isNaN(parsed.getTime())) {
    return String(parsed.getHours()).padStart(2, "0") + ":" +
      String(parsed.getMinutes()).padStart(2, "0");
  }

  return "";
}

function isValidEmail(email) {
  return /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i.test(email);
}
