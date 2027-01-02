"use strict";

/* ==========================================
   ONE ONLINE — EMAIL SETTINGS
   JavaScript Version: V6
   Smart Check: Diagnostic Only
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

  $("closeDiagnosticBtn").addEventListener("click", closeDiagnostic);
  $("diagnosticCloseBottom").addEventListener("click", closeDiagnostic);
  $("diagnosticRetryBtn").addEventListener("click", quickCheck);

  $("diagnosticModal").addEventListener("click", event => {
    if (
      event.target === $("diagnosticModal") &&
      !diagnosticRunning
    ) {
      closeDiagnostic();
    }
  });

  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && !diagnosticRunning) {
      closeDiagnostic();
    }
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
    throw new Error("Backend HTTP Error: " + response.status);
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

  // FALSE must remain Allow Duplicates.
  setValue("duplicateRule", normalizeDuplicateRule(s.duplicateRule));

  setValue("adminEmail", s.notificationEmail);
  setValue("reportMode", s.reportMode || "off");

  setChecked("failedAlert", s.failedAlert);
  setChecked("quotaAlert", s.quotaAlert);

  setValue("adminNote", s.adminNote);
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

      const active =
        String(template.status || "").toLowerCase() === "active";

      option.textContent =
        (template.name || template.id) +
        (active ? "" : " (Inactive)");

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

    // Refresh sender Gmail separately after saving settings.
    // If status refresh fails, keep the last displayed sender email.
    try {
      const latestStatus = await api("getStatus");
      updateStatus(latestStatus || {});
    } catch (statusError) {
      console.warn("Sender status refresh failed:", statusError);
    }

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
    "systemEnabled",
    "autoInvoice",
    "autoWelcome",
    "autoDueReminder",
    "autoPaymentConfirmation",
    "failedAlert",
    "quotaAlert"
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
   SMART SYSTEM CHECK
   READ / DIAGNOSTIC ONLY
   NEVER SENDS EMAIL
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
    setProgress(15, "Connecting to backend...");

    /*
      SAFE ACTIONS ONLY:
      getInitialData = load settings/templates/status
      getStatus       = read connection/quota status
      getHistory      = read existing email history

      Deliberately NOT called:
      quickCheck
      sendEmail
      runBillingAutomation
    */

    const results = await Promise.allSettled([
      api("getInitialData"),
      api("getStatus"),
      api("getHistory", { limit: 100 })
    ]);

    setProgress(70, "Analyzing settings and email history...");

    const initial =
      results[0].status === "fulfilled" ? results[0].value : null;

    const status =
      results[1].status === "fulfilled" ? results[1].value : null;

    const history =
      results[2].status === "fulfilled" &&
      Array.isArray(results[2].value)
        ? results[2].value
        : null;

    const checks = [];

    if (initial) {
      currentSettings = initial.settings || currentSettings;
      currentTemplates = initial.templates || currentTemplates;
    }

    const settings = initial?.settings || currentSettings || {};
    const templates = initial?.templates || currentTemplates || [];

    /* Backend */
    checks.push(makeCheck(
      "Backend Connection",
      initial && status ? "PASS" : "FAIL",
      initial && status
        ? "Backend API responded successfully."
        : "Could not load backend settings or status."
    ));

    /* Email database */
    checks.push(makeCheck(
      "Email Database",
      status?.emailDatabaseConnected ? "PASS" : "FAIL",
      status?.emailDatabaseConnected
        ? "Email database connection is available."
        : "Email database is not connected or could not be verified."
    ));

    /* Customer database */
    checks.push(makeCheck(
      "Customer Database",
      status?.customerDatabaseConnected ? "PASS" : "FAIL",
      status?.customerDatabaseConnected
        ? "Customer database is accessible in read-only mode."
        : "Customer database connection could not be verified."
    ));

    /* Gmail quota */
    const quota = Number(status?.gmailQuotaRemaining);
    const quotaKnown =
      status &&
      status.gmailQuotaRemaining !== "" &&
      status.gmailQuotaRemaining !== null &&
      Number.isFinite(quota);

    checks.push(makeCheck(
      "Gmail Daily Quota",
      !quotaKnown ? "WARNING" : quota > 0 ? "PASS" : "FAIL",
      !quotaKnown
        ? "Gmail quota information is unavailable."
        : quota > 0
          ? "Remaining daily quota: " + quota
          : "Gmail daily quota is currently zero."
    ));

    /* Sender */
    checks.push(makeCheck(
      "Sender Configuration",
      status?.senderEmail ? "PASS" : "WARNING",
      status?.senderEmail
        ? "Authorized sender: " + status.senderEmail
        : "Sender Gmail could not be identified."
    ));

    /* Email system */
    const systemOn = isTruthy(settings.systemEnabled);

    checks.push(makeCheck(
      "Email System",
      systemOn ? "PASS" : "WARNING",
      systemOn
        ? "Email System is enabled."
        : "Email System is OFF. Sending should be blocked."
    ));

    /* Template checks */
    const activeTemplates = templates.filter(t =>
      String(t.status || "").toLowerCase() === "active"
    );

    checks.push(makeCheck(
      "Active Email Templates",
      activeTemplates.length ? "PASS" : "WARNING",
      activeTemplates.length
        ? activeTemplates.length + " active template(s) found."
        : "No active email template was found."
    ));

    /* Automatic email configuration */
    const invoiceTemplate = templates.find(t =>
      String(t.id) === String(settings.invoiceTemplate || "")
    );

    const invoiceTemplateActive =
      invoiceTemplate &&
      String(invoiceTemplate.status || "").toLowerCase() === "active";

    const autoReady =
      systemOn &&
      isTruthy(settings.autoInvoice) &&
      !!invoiceTemplateActive;

    checks.push(makeCheck(
      "Automatic Invoice Configuration",
      autoReady ? "PASS" : "WARNING",
      !systemOn
        ? "Email System is OFF."
        : !isTruthy(settings.autoInvoice)
          ? "Automatic Invoice is disabled."
          : !invoiceTemplateActive
            ? "Selected invoice template is missing or inactive."
            : "Automatic Invoice settings and selected template look ready."
    ));

    /* Automatic email history */
    if (history) {
      const automaticRows = history.filter(row =>
        /automatic/i.test(String(row.sentBy || ""))
      );

      const latestAutomatic = automaticRows[0];

      checks.push(makeCheck(
        "Automatic Email History",
        !latestAutomatic
          ? "WARNING"
          : isSentStatus(latestAutomatic.status)
            ? "PASS"
            : isFailedStatus(latestAutomatic.status)
              ? "WARNING"
              : "WARNING",
        describeLatestHistory(
          latestAutomatic,
          "No automatic email record found in the latest 100 history entries."
        )
      ));

      /* Manual email readiness */
      const manualRows = history.filter(row =>
        /manual/i.test(String(row.sentBy || "")) ||
        /manual/i.test(String(row.emailType || ""))
      );

      const latestManual = manualRows[0];

      const manualReady =
        systemOn &&
        !!status?.emailDatabaseConnected &&
        !!status?.senderEmail &&
        activeTemplates.length > 0;

      checks.push(makeCheck(
        "Manual Email Readiness",
        manualReady ? "PASS" : "WARNING",
        !manualReady
          ? "Manual sending configuration is incomplete. Check Email System, database, sender and active templates."
          : "Basic manual sending configuration looks ready. The Send Email API was NOT called."
      ));

      checks.push(makeCheck(
        "Latest Manual Email History",
        !latestManual
          ? "WARNING"
          : isSentStatus(latestManual.status)
            ? "PASS"
            : "WARNING",
        describeLatestHistory(
          latestManual,
          "No manual email record found in the latest 100 history entries."
        )
      ));

    } else {
      checks.push(makeCheck(
        "Automatic Email History",
        "FAIL",
        "Could not read email history."
      ));

      checks.push(makeCheck(
        "Manual Email Readiness",
        "WARNING",
        "Could not fully inspect manual email configuration because history could not be loaded."
      ));

      checks.push(makeCheck(
        "Latest Manual Email History",
        "WARNING",
        "History data is unavailable."
      ));
    }

    /* Trigger visibility limitation */
    checks.push(makeCheck(
      "Automation Trigger",
      "WARNING",
      "The current backend API does not expose installed trigger status. Trigger installation cannot be confirmed by this page."
    ));

    /* Manual endpoint limitation */
    checks.push(makeCheck(
      "Manual Send API",
      "WARNING",
      "The Send Email API was not called because that could send a real email. Only configuration and existing history were checked."
    ));

    setProgress(100, "Diagnostic completed.");

    renderDiagnosticResults({
      checks,
      success: checks.every(c => c.status === "PASS"),
      checkedAt: new Date().toLocaleString(),
      message: "Safe diagnostic completed. No email was sent."
    });

    const failed = checks.filter(c => c.status === "FAIL").length;
    const warnings = checks.filter(c => c.status === "WARNING").length;

    $("quickCheckResult").textContent =
      "Smart Check completed: " +
      (checks.length - failed - warnings) + " passed, " +
      warnings + " warning(s), " +
      failed + " failed. Email sent: 0.";

    showToast("Smart Check completed. No email was sent.");

  } catch (error) {
    console.error("Smart Check failed:", error);

    renderDiagnosticFailure(error.message);
    $("quickCheckResult").textContent =
      "Smart Check failed: " + error.message;

    showToast(error.message, true);

  } finally {
    diagnosticRunning = false;
    button.disabled = false;
    button.textContent = "✦ Smart System Check";
    $("diagnosticRetryBtn").style.display = "inline-block";
  }
}

function makeCheck(name, status, detail) {
  return {
    name,
    status,
    detail
  };
}

function isSentStatus(status) {
  return ["SENT", "SUCCESS", "SUCCESSFUL", "SENT SUCCESSFULLY"]
    .includes(String(status || "").trim().toUpperCase());
}

function isFailedStatus(status) {
  return ["FAILED", "ERROR", "FAIL"]
    .includes(String(status || "").trim().toUpperCase());
}

function describeLatestHistory(row, emptyMessage) {
  if (!row) return emptyMessage;

  const date = row.date || "Date unavailable";
  const status = row.status || "Unknown";
  const customer = row.customerName || "Unknown customer";
  const recipient = row.recipient || "Unknown recipient";
  const error = row.errorMessage
    ? " Error: " + row.errorMessage
    : "";

  return (
    "Latest record: " + status +
    " | " + date +
    " | " + customer +
    " | " + recipient +
    error
  );
}

function resetDiagnosticUI() {
  $("diagnosticChecks").innerHTML = "";
  $("healthResult").style.display = "none";
  $("healthResult").className = "health-result";

  $("diagnosticProgress").style.width = "0%";
  $("diagnosticProgressText").textContent = "Preparing checks...";
  $("diagnosticPercent").textContent = "0%";

  $("diagnosticSubtitle").textContent =
    "Checking system configuration and history. No email will be sent.";

  $("diagnosticRetryBtn").style.display = "none";
}

function setProgress(percent, message) {
  $("diagnosticProgress").style.width = percent + "%";
  $("diagnosticPercent").textContent = percent + "%";
  $("diagnosticProgressText").textContent = message;
}

function openDiagnostic() {
  $("diagnosticModal").classList.add("show");
}

function closeDiagnostic() {
  if (diagnosticRunning) return;
  $("diagnosticModal").classList.remove("show");
}

/* ==========================================
   DIAGNOSTIC RESULT RENDERING
========================================== */

function renderDiagnosticResults(result) {
  const checks = result.checks || [];
  const container = $("diagnosticChecks");

  container.innerHTML = "";

  checks.forEach((check, index) => {
    const state = String(check.status || "WARNING").toUpperCase();
    const cssState =
      state === "PASS" ? "pass" :
      state === "FAIL" ? "fail" : "warning";

    const item = document.createElement("div");
    item.className = "check-item " + cssState;

    const main = document.createElement("div");
    main.className = "check-main";

    const icon = document.createElement("div");
    icon.className = "check-icon";
    icon.textContent =
      state === "PASS" ? "✓" :
      state === "FAIL" ? "✕" : "!";

    const name = document.createElement("div");
    name.className = "check-name";
    name.textContent = check.name || ("System Check " + (index + 1));

    const status = document.createElement("div");
    status.className = "check-status";
    status.textContent = state;

    main.append(icon, name, status);
    item.appendChild(main);

    const detail = document.createElement("div");
    detail.className = "check-detail";
    detail.textContent = check.detail || "No additional details.";
    item.appendChild(detail);

    container.appendChild(item);
  });

  const passed = checks.filter(c => c.status === "PASS").length;
  const warnings = checks.filter(c => c.status === "WARNING").length;
  const failed = checks.filter(c => c.status === "FAIL").length;

  const health = $("healthResult");
  health.style.display = "block";
  health.className =
    "health-result " + (failed ? "issues" : warnings ? "issues" : "healthy");

  $("healthTitle").textContent =
    failed
      ? "⚠ SYSTEM CHECK FOUND ERRORS"
      : warnings
        ? "⚠ CHECK COMPLETED — REVIEW WARNINGS"
        : "✓ SYSTEM HEALTHY";

  $("healthDetail").textContent =
    "Passed: " + passed +
    " | Warnings: " + warnings +
    " | Failed: " + failed +
    " | Checked at: " + (result.checkedAt || "Unknown") +
    ". Emails sent by Smart Check: 0.";

  $("diagnosticSubtitle").textContent =
    "Diagnostic completed. No email was sent.";

  setProgress(100, "All diagnostic checks completed.");
}

function renderDiagnosticFailure(message) {
  renderDiagnosticResults({
    checks: [{
      name: "Diagnostic Request",
      status: "FAIL",
      detail: message || "Unknown diagnostic error."
    }],
    checkedAt: new Date().toLocaleString()
  });

  $("healthTitle").textContent = "⚠ SMART CHECK FAILED";
  $("healthDetail").textContent =
    "Could not complete the diagnostic. " +
    (message || "") +
    " No email was sent.";

  $("diagnosticSubtitle").textContent =
    "Diagnostic could not be completed.";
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
  return $(id) && $(id).checked ? "TRUE" : "FALSE";
}

function setChecked(id, val) {
  if (!$(id)) return;
  $(id).checked = isTruthy(val);
}

function isTruthy(input) {
  return [
    "true",
    "yes",
    "on",
    "1",
    "active",
    "enabled"
  ].includes(
    String(input == null ? "" : input).trim().toLowerCase()
  );
}

function normalizeDuplicateRule(input) {
  const v = String(input == null ? "" : input)
    .trim()
    .toLowerCase();

  if (["false", "off", "no", "0", "allow"].includes(v)) {
    return "FALSE";
  }

  if (["true", "on", "yes", "1", "prevent"].includes(v)) {
    return "TRUE";
  }

  return "TRUE";
}

function normalizeTime(input) {
  if (input === null || input === undefined || input === "") {
    return "";
  }

  const str = String(input).trim();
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