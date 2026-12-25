
"use strict";

/* =========================================
   ONE ONLINE - EMAIL SEND SYSTEM
   File: email/email-send.js
========================================= */

const API_URL = "https://script.google.com/macros/s/AKfycbzfZcOx1Ud5Uf_5zKeeafPU_rBqlOcDuQmpCci-lisKKKjv7hj6XruVTgObNA9_kpIz1A/exec";

const $ = id => document.getElementById(id);

let customers = [];
let templates = [];
let emailSystemEnabled = false;

/* =========================================
   API
========================================= */

async function api(action, data = {}) {
  const response = await fetch(API_URL, {
    method: "POST",
    headers: {
      "Content-Type": "text/plain;charset=utf-8"
    },
    redirect: "follow",
    body: JSON.stringify({
      action,
      data
    })
  });

  const responseText = await response.text();

  let result;

  try {
    result = JSON.parse(responseText);
  } catch (error) {
    throw new Error("Backend থেকে valid JSON response পাওয়া যায়নি।");
  }

  if (!result || result.ok !== true) {
    throw new Error(
      result?.error ||
      result?.message ||
      "Backend request failed."
    );
  }

  return result.data ?? result;
}

/* =========================================
   HELPERS
========================================= */

function toast(message) {
  const element = $("toast");

  element.textContent = message;
  element.classList.add("show");

  setTimeout(() => {
    element.classList.remove("show");
  }, 3000);
}

function normalizeStatus(value) {
  return String(value ?? "").trim().toLowerCase();
}

function customerRow(c) {
  return c?.row ?? c?._rowNumber ?? c?.rowNumber ?? "";
}

function customerName(c) {
  return c?.name || c?.customerName || "";
}

function customerPhone(c) {
  return c?.phone || "";
}

function customerEmail(c) {
  return c?.email || "";
}

function selectedCustomer() {
  return customers.find(
    c => String(customerRow(c)) === $("customer").value
  );
}

function getSelectedTemplate() {
  return templates.find(
    t => String(t.id) === $("template").value
  );
}

function templateActive(t) {
  const status = normalizeStatus(t?.status ?? t?.active);

  return (
    status === "active" ||
    status === "true" ||
    status === "on" ||
    status === "1" ||
    t?.active === true
  );
}

function templateBody(t) {
  return String(t?.html ?? t?.body ?? t?.htmlBody ?? "");
}

function settingIsEnabled(value) {
  if (value === false) return false;

  const status = normalizeStatus(value);

  return ![
    "false",
    "off",
    "0",
    "no",
    "disabled"
  ].includes(status);
}

function parseAmount(value) {
  if (value === null || value === undefined || value === "") {
    return 0;
  }

  const cleaned = String(value)
    .replace(/[৳,\s]/g, "")
    .replace(/[^\d.-]/g, "");

  const amount = parseFloat(cleaned);

  return Number.isFinite(amount) ? amount : 0;
}

function formatAmount(value) {
  return Number(value || 0).toLocaleString("en-US", {
    maximumFractionDigits: 2
  });
}

function formatDate(value) {
  if (!value) return "";

  const str = String(value).trim();

  const match = str.match(/^(\d{4})-(\d{2})-(\d{2})$/);

  if (match) {
    return `${match[3]}/${match[2]}/${match[1]}`;
  }

  return str;
}

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

/* =========================================
   EMAIL VARIABLES
========================================= */

function makeVariables(c) {
  const paymentOverride = $("paymentAmount").value.trim();

  const bill = parseAmount(
    paymentOverride !== ""
      ? paymentOverride
      : c?.billAmount ?? 0
  );

  const dueOverride = $("dueAmount").value.trim();

  const due = parseAmount(
    dueOverride !== ""
      ? dueOverride
      : c?.dueAmount ?? 0
  );

  const paymentDateOverride = $("paymentDate").value;

  const paymentDate = paymentDateOverride
    ? formatDate(paymentDateOverride)
    : "";

  return {
    customerName: customerName(c),
    name: customerName(c),

    phone: customerPhone(c),
    email: customerEmail(c),

    ipAddress: c?.ipAddress || "",
    ip: c?.ipAddress || "",

    area: c?.area || "",
    serviceArea: c?.area || "",

    address: c?.address || "",

    packageName: c?.packageName || "",
    package: c?.packageName || "",

    billAmount: formatAmount(bill),
    customerBill: formatAmount(bill),

    dueAmount: formatAmount(due),
    previousDue: formatAmount(due),

    totalPayable: formatAmount(bill + due),

    billingDate: formatDate(c?.billingDate || ""),
    dueDate: formatDate(c?.dueDate || c?.billingDate || ""),

    paymentAmount: paymentOverride !== ""
      ? formatAmount(parseAmount(paymentOverride))
      : "",

    paymentDate,

    companyName: "ONE ONLINE",
    signature: "ONE ONLINE Support Team"
  };
}

function replaceVars(source, variables) {
  let output = String(source || "");

  Object.keys(variables).forEach(key => {
    const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

    const token = new RegExp(
      "\\{\\{\\s*" + escapedKey + "\\s*\\}\\}",
      "gi"
    );

    output = output.replace(
      token,
      () => String(variables[key] ?? "")
    );
  });

  return output.replace(/\{\{\s*[A-Za-z0-9_]+\s*\}\}/g, "");
}

/* =========================================
   CUSTOMER DROPDOWN
========================================= */

function renderCustomers(query = "") {
  const oldValue = $("customer").value;
  const q = String(query).toLowerCase().trim();

  const filtered = customers.filter(c => {
    const searchable = [
      customerName(c),
      customerPhone(c),
      customerEmail(c),
      c.ipAddress,
      c.area
    ].join(" ").toLowerCase();

    return searchable.includes(q);
  });

  $("customer").innerHTML =
    '<option value="">Select customer</option>' +

    filtered.map(c => {
      const row = customerRow(c);

      return `
        <option value="${esc(row)}">
          ${esc(customerName(c) || "Unnamed")}
          · ${esc(customerPhone(c) || customerEmail(c) || "")}
        </option>
      `;
    }).join("");

  if (
    filtered.some(c => String(customerRow(c)) === oldValue)
  ) {
    $("customer").value = oldValue;
  }

  updateRecipient();
}

/* =========================================
   CUSTOMER SEARCH RESULTS
========================================= */

function renderSearchResults(query = "") {
  const box = $("searchResults");
  const q = String(query).trim().toLowerCase();

  if (!q) {
    box.innerHTML = "";
    box.classList.remove("show");
    return;
  }

  const matches = customers.filter(c => {
    const searchable = [
      customerName(c),
      customerPhone(c),
      customerEmail(c),
      c.ipAddress,
      c.area
    ].join(" ").toLowerCase();

    return searchable.includes(q);
  }).slice(0, 50);

  if (!matches.length) {
    box.innerHTML = `
      <div class="search-empty">
        No matching customer found.
      </div>
    `;

    box.classList.add("show");
    return;
  }

  box.innerHTML = matches.map(c => {
    const row = customerRow(c);

    const info = [
      customerPhone(c),
      customerEmail(c)
    ].filter(Boolean).join(" · ");

    return `
      <button
        type="button"
        class="search-result"
        data-row="${esc(row)}"
      >
        <span class="search-result-name">
          ${esc(customerName(c) || "Unnamed")}
        </span>

        <span class="search-result-info">
          ${esc(info || "No phone or email")}
        </span>
      </button>
    `;
  }).join("");

  box.classList.add("show");
}

/* =========================================
   SELECT SEARCH RESULT
========================================= */

$("searchResults").addEventListener("click", event => {
  const item = event.target.closest(".search-result");

  if (!item) return;

  const row = item.dataset.row;

  const customer = customers.find(
    c => String(customerRow(c)) === String(row)
  );

  if (!customer) return;

  $("customerSearch").value = customerName(customer);

  renderCustomers("");

  $("customer").value = String(row);

  updateRecipient();

  $("searchResults").classList.remove("show");
  $("searchResults").innerHTML = "";

  $("sendStatus").textContent =
    "Customer selected: " + customerName(customer);
});

/* =========================================
   PREVIEW
========================================= */

function updatePreview() {
  const template = getSelectedTemplate();
  const customer = selectedCustomer();

  if (!template) {
    $("subject").textContent = "Select a template";
    $("preview").srcdoc = "";
    $("send").disabled = true;
    return;
  }

  const variables = makeVariables(customer || {});

  const subject = replaceVars(
    template.subject || "",
    variables
  );

  const body = replaceVars(
    templateBody(template),
    variables
  );

  $("subject").textContent = subject || "(No subject)";

  $("preview").srcdoc =
    '<!doctype html>' +
    '<html>' +
    '<head>' +
    '<meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    '</head>' +
    '<body style="margin:0;padding:0;">' +
    body +
    '</body>' +
    '</html>';

  $("send").disabled = !(
    customer &&
    customerEmail(customer) &&
    templateActive(template) &&
    emailSystemEnabled &&
    body.trim()
  );
}

function updateRecipient() {
  const customer = selectedCustomer();

  $("recipient").value = customer
    ? customerEmail(customer)
    : "";

  updatePreview();
}

/* =========================================
   LOAD DATA
========================================= */

async function load() {
  $("refresh").disabled = true;
  $("send").disabled = true;

  $("connection").textContent =
    "Loading customer and template data...";

  try {
    const [
      customerResult,
      templateResult,
      settingsResult
    ] = await Promise.all([
      api("getCustomers"),
      api("getTemplates"),
      api("getSettings")
    ]);

    /* Customers */
    customers = Array.isArray(customerResult)
      ? customerResult
      : Array.isArray(customerResult.customers)
        ? customerResult.customers
        : [];

    /* Templates */
    const receivedTemplates = Array.isArray(templateResult)
      ? templateResult
      : Array.isArray(templateResult.templates)
        ? templateResult.templates
        : [];

    templates = receivedTemplates.filter(templateActive);

    /* Settings */
    const settings = settingsResult.settings || settingsResult;

    emailSystemEnabled = settingIsEnabled(
      settings.systemEnabled ??
      settings.system_enabled ??
      settings.emailEnabled ??
      settings.email_enabled ??
      true
    );

    /* Template dropdown */
    $("template").innerHTML =
      '<option value="">Select template</option>' +

      templates.map(t => `
        <option value="${esc(t.id)}">
          ${esc(t.name || "Untitled Template")}
        </option>
      `).join("");

    renderCustomers($("customerSearch").value);

    renderSearchResults($("customerSearch").value);

    $("connection").textContent = emailSystemEnabled
      ? "Connected · Email system is ON. Customer database is read-only."
      : "Connected · Email sending is OFF. Enable it in Email Settings.";

    $("sendStatus").textContent =
      `${customers.length} customers and ${templates.length} active templates loaded.`;

    if (!templates.length) {
      $("sendStatus").textContent +=
        " No active templates found.";
    }

    updatePreview();

  } catch (error) {
    $("connection").textContent =
      "Backend connection failed: " + error.message;

    $("sendStatus").textContent = error.message;

    toast(error.message);

  } finally {
    $("refresh").disabled = false;
  }
}

/* =========================================
   SEND EMAIL
========================================= */

async function sendEmail() {
  const customer = selectedCustomer();
  const template = getSelectedTemplate();

  if (!customer || !template) {
    toast("Select customer and template.");
    return;
  }

  if (!emailSystemEnabled) {
    toast("Email system is OFF. Enable it in Email Settings.");
    return;
  }

  const recipient = customerEmail(customer);

  if (!recipient) {
    toast("Selected customer has no email address.");
    return;
  }

  const html = templateBody(template);

  if (!html.trim()) {
    toast("Selected template has no HTML content.");
    return;
  }

  if (!templateActive(template)) {
    toast("Selected template is inactive.");
    return;
  }

  if (!confirm(`Send "${template.name}" to ${recipient}?`)) {
    return;
  }

  const button = $("send");

  button.disabled = true;
  button.textContent = "Sending...";

  $("sendStatus").textContent =
    "Sending email. Please wait...";

  try {
    const paymentAmount = $("paymentAmount").value.trim();
    const dueAmount = $("dueAmount").value.trim();

    const payload = {
      customerRow: Number(customerRow(customer)),
      customerId: customer.customerId || "",

      recipient,

      templateId: template.id,
      emailType: template.type || "custom",

      subject: template.subject || "",
      html,

      paymentAmount: paymentAmount !== ""
        ? parseAmount(paymentAmount)
        : "",

      /* Payment override also replaces billAmount */
      billAmount: paymentAmount !== ""
        ? parseAmount(paymentAmount)
        : "",

      dueAmount: dueAmount !== ""
        ? parseAmount(dueAmount)
        : "",

      paymentDate: $("paymentDate").value || ""
    };

    const result = await api("sendEmail", payload);

    if (result.sent !== true) {
      throw new Error(
        result.message || "Email could not be sent."
      );
    }

    $("sendStatus").textContent =
      result.message || "Email sent successfully.";

    toast("Email sent successfully.");

    $("paymentAmount").value = "";
    $("paymentDate").value = "";
    $("dueAmount").value = "";

    updatePreview();

  } catch (error) {
    $("sendStatus").textContent =
      "Failed: " + error.message;

    toast("Send failed: " + error.message);

  } finally {
    button.textContent = "✉ Send Email";
    updatePreview();
  }
}

/* =========================================
   EVENT LISTENERS
========================================= */

$("customerSearch").addEventListener("input", () => {
  const query = $("customerSearch").value;

  renderCustomers(query);
  renderSearchResults(query);
});

$("customer").addEventListener("change", updateRecipient);

$("template").addEventListener("change", updatePreview);

["paymentAmount", "paymentDate", "dueAmount"].forEach(id => {
  $(id).addEventListener("input", updatePreview);
  $(id).addEventListener("change", updatePreview);
});

$("refresh").addEventListener("click", load);

$("send").addEventListener("click", sendEmail);

document.addEventListener("click", event => {
  if (!event.target.closest(".top-search")) {
    $("searchResults").classList.remove("show");
  }
});

/* =========================================
   START
========================================= */

load();
