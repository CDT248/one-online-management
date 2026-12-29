
"use strict";

/* ==========================================
   ONE ONLINE — EMAIL SETTINGS
   JavaScript Version: V3 FINAL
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

    // Prevent blank time from overwriting an existing saved time.
    if (!formData.sendTime && currentSettings.sendTime) {
      formData.sendTime = normalizeTime(currentSettings.sendTime);
      setValue("sendTime", formData.sendTime);
    }

    validateSettings(formData);

    // Send only fields changed since the last shared settings load.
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
      "Saved: " +
      new Date().toLocaleTimeString()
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
    return String(value == null ? "FALSE" : value).trim().toUpperCase() === "TRUE" ||
      ["YES", "ON", "1", "ACTIVE", "ENABLED"].includes(
        String(value == null ? "" : value).trim().toUpperCase()
      )
      ? "TRUE"
      : "FALSE";
  }

  return String(value == null ? "" : value).trim();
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
    duplicateRule: value("duplicateRule"),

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
   QUICK CHECK
========================================== */

async function quickCheck() {
  const button = $("quickCheckBtn");
  const output = $("quickCheckResult");

  if (!confirm(
    "Run email automation now?\n\n" +
    "Matching Billing Date customers will be sent immediately. " +
    "Send Time is ignored for Quick Check; duplicate protection remains active."
  )) {
    return;
  }

  button.disabled = true;
  button.textContent = "Checking...";
  output.textContent = "Running automation...";

  try {
    const result = await api("quickCheck");

    const sent = Number(result && result.invoiceSent || 0);
    const skipped = Number(result && result.skippedCustomers || 0);
    const errors = Number(result && result.errors || 0);

    output.textContent =
      (result && result.message
        ? result.message
        : "Quick Check completed.") +
      " Sent: " + sent +
      ", Skipped: " + skipped +
      ", Errors: " + errors + ".";

    showToast("Quick Check completed. Sent: " + sent + ".");

  } catch (error) {
    console.error("Quick Check failed:", error);
    output.textContent = "Quick Check failed: " + error.message;
    showToast(error.message, true);

  } finally {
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
    status.emailDatabaseConnected ? "Connected" : "Not Connected"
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

  $(id).checked = [
    "true",
    "yes",
    "on",
    "1",
    "active",
    "enabled"
  ].includes(String(val).trim().toLowerCase());
}

/* ==========================================
   DUPLICATE RULE
========================================== */

function normalizeDuplicateRule(value) {
  const v = String(value || "").toLowerCase();

  return ["false", "off", "no", "0"].includes(v)
    ? "FALSE"
    : "TRUE";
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
