"use strict";

/* =========================================================
   EMAIL APPS SCRIPT WEB APP URL
========================================================= */

const EMAIL_API_URL = "https://script.google.com/macros/s/AKfycbzfZcOx1Ud5Uf_5zKeeafPU_rBqlOcDuQmpCci-lisKKKjv7hj6XruVTgObNA9_kpIz1A/exec";
const EMAIL_JS_VERSION = "1";

const fields = [
  "emailSystemEnabled",
  "senderName",
  "replyTo",
  "signature",
  "adminNote",
  "autoInvoice",
  "autoWelcome",
  "autoDue",
  "autoPayment",
  "sendTime",
  "beforeDays",
  "afterDays",
  "scheduleMode",
  "dailyLimit",
  "sendDelay",
  "retryCount",
  "duplicateRule",
  "adminEmail",
  "reportMode",
  "failedAlert",
  "quotaAlert"
];

let loadingPromise = null;


/* =========================================================
   TOAST
========================================================= */

function showToast(message, error = false) {
  const el = document.getElementById("toast");

  el.textContent = message;
  el.className = "toast" + (error ? " error" : "");
  el.style.display = "block";

  clearTimeout(window.__toastTimer);

  window.__toastTimer = setTimeout(() => {
    el.style.display = "none";
  }, 3500);
}


/* =========================================================
   CONNECTION STATUS
========================================================= */

function setConnection(ok, message) {
  document.getElementById("connectionDot").className =
    "dot " + (ok ? "ok" : "bad");

  document.getElementById("connectionText").textContent = message;
}


/* =========================================================
   API REQUEST
========================================================= */

async function api(action, data = {}) {
  if (!EMAIL_API_URL) {
    throw new Error("Email Backend API URL সেট করা হয়নি।");
  }

  const response = await fetch(EMAIL_API_URL, {
    method: "POST",
    redirect: "follow",
    headers: {
      "Content-Type": "text/plain;charset=utf-8"
    },
    body: JSON.stringify({
      action: action,
      data: data
    })
  });

  if (!response.ok) {
    throw new Error("Backend HTTP error: " + response.status);
  }

  let result;

  try {
    result = await response.json();
  } catch (parseError) {
    throw new Error(
      "Backend থেকে JSON response পাওয়া যায়নি। Apps Script deployment এবং URL পরীক্ষা করুন।"
    );
  }

  if (!result || typeof result !== "object") {
    throw new Error("Backend response format সঠিক নয়।");
  }

  // Current Apps Script response: {ok:true, data:...}
  if (result.ok === true) {
    const payload = result.data ?? {};

    if (action === "getSettings") {
      return { settings: payload };
    }

    if (action === "getStatus" || action === "refreshStatus") {
      return { status: payload };
    }

    return payload;
  }

  // Backward compatibility with {success:true} responses.
  if (result.success === true) {
    return result;
  }

  throw new Error(
    result.error ||
    result.message ||
    "Backend request failed."
  );
}


/* =========================================================
   SEND TIME NORMALIZER
========================================================= */

function normalizeTimeValue(value) {
  if (value === null || value === undefined || value === "") {
    return "";
  }

  const text = String(value).trim();

  // Standard HH:mm or HH:mm:ss
  let match = text.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);

  if (match) {
    const hour = Number(match[1]);
    const minute = Number(match[2]);

    if (
      hour < 0 || hour > 23 ||
      minute < 0 || minute > 59
    ) {
      return "";
    }

    return String(hour).padStart(2, "0") + ":" + match[2];
  }

  // ISO date/time response: take its time portion.
  match = text.match(/T(\d{2}):(\d{2})/);

  if (match) {
    return match[1] + ":" + match[2];
  }

  return "";
}


/* =========================================================
   INPUT VALUE HELPERS
========================================================= */

function setValue(id, value) {
  const el = document.getElementById(id);
  if (!el) return;

  if (el.type === "checkbox") {
    const normalized = String(value).trim().toLowerCase();

    el.checked =
      value === true ||
      value === 1 ||
      normalized === "on" ||
      normalized === "true" ||
      normalized === "yes" ||
      normalized === "1" ||
      normalized === "enabled" ||
      normalized === "active";

  } else if (id === "sendTime") {
    el.value = normalizeTimeValue(value);

  } else {
    el.value = value == null ? "" : String(value);
  }
}


function getValue(id) {
  const el = document.getElementById(id);
  if (!el) return "";

  if (el.type === "checkbox") {
    return el.checked ? "ON" : "OFF";
  }

  return el.value;
}


/* =========================================================
   MAP SETTINGS FROM BACKEND
========================================================= */

function mapSettings(settings) {
  const pick = (...keys) => {
    for (const key of keys) {
      if (
        Object.prototype.hasOwnProperty.call(settings, key) &&
        settings[key] !== undefined &&
        settings[key] !== null
      ) {
        return settings[key];
      }
    }

    return "";
  };

  const map = {
    emailSystemEnabled: pick("systemEnabled", "emailSystemEnabled"),

    senderName: pick("senderName"),
    replyTo: pick("replyTo"),
    signature: pick("signature"),
    adminNote: pick("adminNote"),

    autoInvoice: pick("autoInvoice", "invoiceEnabled"),
    autoWelcome: pick("autoWelcome", "newLineEnabled"),

    autoDue: pick(
      "autoDueReminder",
      "autoDue",
      "dueReminderEnabled"
    ),

    autoPayment: pick(
      "autoPaymentConfirmation",
      "autoPayment",
      "paymentConfirmationEnabled"
    ),

    sendTime: normalizeTimeValue(pick("sendTime")),

    beforeDays: pick("beforeDays"),
    afterDays: pick("afterDays"),
    scheduleMode: pick("scheduleMode"),

    dailyLimit: pick("dailyEmailLimit", "dailyLimit"),
    sendDelay: pick("sendDelay"),
    retryCount: pick("retryCount"),
    duplicateRule: pick("duplicateRule"),

    adminEmail: pick("notificationEmail", "adminEmail"),
    reportMode: pick("reportMode"),
    failedAlert: pick("failedAlert"),
    quotaAlert: pick("quotaAlert")
  };

  Object.keys(map).forEach(id => {
    setValue(id, map[id]);
  });
}


/* =========================================================
   COLLECT SETTINGS FOR SAVING
========================================================= */

function collectSettings() {
  const data = {};

  const keyMap = {
    emailSystemEnabled: "systemEnabled",
    autoDue: "autoDueReminder",
    autoPayment: "autoPaymentConfirmation",
    autoWelcome: "autoWelcome",
    dailyLimit: "dailyEmailLimit",
    adminEmail: "notificationEmail"
  };

  fields.forEach(id => {
    let value = getValue(id);

    // Always save HTML time input as HH:mm string.
    if (id === "sendTime") {
      value = normalizeTimeValue(value);
    }

    data[keyMap[id] || id] = value;
  });

  data.invoiceTemplate = getValue("invoiceTemplate");
  data.welcomeTemplate = getValue("welcomeTemplate");
  data.dueTemplate = getValue("dueTemplate");
  data.paymentTemplate = getValue("paymentTemplate");

  return data;
}


/* =========================================================
   TEMPLATE DROPDOWNS
========================================================= */

function renderTemplates(templates) {
  const selectors = [
    "invoiceTemplate",
    "welcomeTemplate",
    "dueTemplate",
    "paymentTemplate"
  ];

  selectors.forEach(id => {
    const select = document.getElementById(id);
    const selectedValue = select.value;

    select.innerHTML =
      '<option value="">Select Template</option>';

    templates.forEach(template => {
      const status = String(
        template.status || "active"
      ).toLowerCase();

      if (
        status !== "active" &&
        status !== "true" &&
        status !== "on"
      ) {
        return;
      }

      const option = document.createElement("option");

      option.value = template.id;

      option.textContent =
        (template.name || "Untitled") +
        " (" + (template.type || "custom") + ")";

      select.appendChild(option);
    });

    if (selectedValue) {
      select.value = selectedValue;
    }
  });
}


/* =========================================================
   RESTORE TEMPLATE SELECTIONS
========================================================= */

function applyTemplateSelections(settings) {
  setValue("invoiceTemplate", settings.invoiceTemplate);
  setValue("welcomeTemplate", settings.welcomeTemplate);
  setValue("dueTemplate", settings.dueTemplate);
  setValue("paymentTemplate", settings.paymentTemplate);
}


/* =========================================================
   BACKEND STATUS
========================================================= */

function applyStatus(status) {
  document.getElementById("emailDbStatus").value =
    status.emailDatabaseConnected
      ? "Connected"
      : "Disconnected";

  document.getElementById("customerDbStatus").value =
    status.customerDatabaseConnected
      ? "Connected · Read Only"
      : "Disconnected";

  document.getElementById("gmailQuota").value =
    status.gmailQuotaRemaining ?? "Unavailable";

  document.getElementById("backendVersion").value =
    status.version || "Unknown";

  document.getElementById("senderEmail").value =
    status.senderEmail || "Gmail address unavailable";
}


/* =========================================================
   LOAD INITIAL DATA
========================================================= */

async function loadInitialData() {
  const result = await api("getInitialData");

  const settings = result.settings || {};

  const templates = Array.isArray(result.templates)
    ? result.templates
    : [];

  const status = result.status || {};

  renderTemplates(templates);
  mapSettings(settings);
  applyTemplateSelections(settings);
  applyStatus(status);

  document.getElementById("lastSaved").textContent =
    "Settings loaded";
}


/* =========================================================
   INITIAL PAGE LOAD
========================================================= */

async function initialize() {
  if (loadingPromise) return loadingPromise;

  loadingPromise = (async () => {
    setConnection(false, "Loading Email Settings...");

    try {
      await loadInitialData();

      setConnection(
        true,
        "Email Backend connected · All data loaded"
      );

    } catch (error) {
      setConnection(false, error.message);
      showToast(error.message, true);

    } finally {
      loadingPromise = null;
    }
  })();

  return loadingPromise;
}


/* =========================================================
   SAVE SETTINGS
========================================================= */

async function saveSettings() {
  const buttons = [
    document.getElementById("saveBtn"),
    document.getElementById("saveBottomBtn")
  ];

  buttons.forEach(button => button.disabled = true);

  try {
    const payload = collectSettings();

    // Save all settings to the Email Settings Google Sheet.
    await api("saveSettings", payload);

    // Read back persisted values to verify Save Time/settings.
    const verify = await api("getSettings", {});

    if (verify.settings) {
      mapSettings(verify.settings);
      applyTemplateSelections(verify.settings);
    }

    document.getElementById("lastSaved").textContent =
      "Saved: " + new Date().toLocaleTimeString();

    setConnection(
      true,
      "Email Backend connected · Settings saved"
    );

    showToast("Settings saved and verified in Google Sheets.");

  } catch (error) {
    showToast(error.message, true);
    setConnection(false, error.message);

  } finally {
    buttons.forEach(button => button.disabled = false);
  }
}


/* =========================================================
   REFRESH BACKEND STATUS
========================================================= */

async function refreshStatus() {
  const button = document.getElementById("refreshStatusBtn");

  button.disabled = true;

  try {
    const result = await api("getStatus");

    const status = result.status || result;

    applyStatus(status);

    setConnection(
      true,
      "Email Backend connected · Status refreshed"
    );

    showToast("Backend status refreshed.");

  } catch (error) {
    setConnection(
      false,
      error.message || "Backend status refresh failed."
    );

    showToast(error.message, true);

  } finally {
    button.disabled = false;
  }
}


/* =========================================================
   EVENTS
========================================================= */

document.getElementById("saveBtn")
  .addEventListener("click", saveSettings);

document.getElementById("saveBottomBtn")
  .addEventListener("click", saveSettings);

document.getElementById("reloadBtn")
  .addEventListener("click", initialize);

document.getElementById("refreshStatusBtn")
  .addEventListener("click", refreshStatus);


/* =========================================================
   THEME
========================================================= */

document.getElementById("themeBtn")
  .addEventListener("click", () => {
    document.body.classList.toggle("light");

    try {
      localStorage.setItem(
        "one_online_email_theme",
        document.body.classList.contains("light")
          ? "light"
          : "dark"
      );
    } catch (error) {}
  });


/* Restore saved theme */
try {
  if (
    localStorage.getItem("one_online_email_theme") === "light"
  ) {
    document.body.classList.add("light");
  }
} catch (error) {}


/* =========================================================
   VERSION DISPLAY
========================================================= */

const versionEl = document.getElementById("jsVersion");

if (versionEl) {
  versionEl.textContent = "JS VERSION: V" + EMAIL_JS_VERSION;
}


/* =========================================================
   START
========================================================= */

initialize();
