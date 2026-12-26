
"use strict";

/* ==========================================
   ONE ONLINE - EMAIL SEND SYSTEM
   File: email/email-send.js
========================================== */

const API_URL = "https://script.google.com/macros/s/AKfycbzfZcOx1Ud5Uf_5zKeeafPU_rBqlOcDuQmpCci-lisKKKjv7hj6XruVTgObNA9_kpIz1A/exec";

const $ = id => document.getElementById(id);

let customers = [];
let templates = [];
let emailSystemEnabled = false;
let toastTimer = null;

/* ==========================================
   API CONNECTION
========================================== */

async function api(action, data = {}) {
  const response = await fetch(API_URL, {
    method: "POST",
    headers: {
      "Content-Type": "text/plain;charset=utf-8"
    },
    redirect: "follow",
    body: JSON.stringify({
      action: action,
      data: data
    })
  });

  const responseText = await response.text();

  let result;

  try {
    result = JSON.parse(responseText);
  } catch (error) {
    throw new Error("Backend থেকে valid JSON পাওয়া যায়নি।");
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

/* ==========================================
   TOAST
========================================== */

function toast(message) {
  const element = $("toast");

  element.textContent = message;
  element.classList.add("show");

  clearTimeout(toastTimer);

  toastTimer = setTimeout(() => {
    element.classList.remove("show");
  }, 3000);
}

/* ==========================================
   HELPERS
========================================== */

function normalizeStatus(value) {
  return String(value ?? "").trim().toLowerCase();
}

function customerRow(c) {
  return c?.row ?? c?._rowNumber ?? c?.rowNumber ?? "";
}

function customerName(c) {
  return c?.name || c?.customerName || "Unnamed Customer";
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

  if (value instanceof Date && !isNaN(value)) {
    return [
      String(value.getDate()).padStart(2, "0"),
      String(value.getMonth() + 1).padStart(2, "0"),
      value.getFullYear()
    ].join("/");
  }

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

function customerInitial(name) {
  const value = String(name || "C").trim();
  return value ? value.charAt(0).toUpperCase() : "C";
}

/* ==========================================
   CUSTOMER SEARCH MATCH
========================================== */

function customerMatches(c, query) {
  const q = String(query || "").trim().toLowerCase();

  if (!q) return true;

  const searchable = [
    customerName(c),
    customerPhone(c),
    customerEmail(c),
    c.ipAddress,
    c.area,
    c.address,
    c.customerId,
    c.packageName
  ].join(" ").toLowerCase();

  return searchable.includes(q);
}

/* ==========================================
   CUSTOMER DROPDOWN
========================================== */

function renderCustomers() {
  const currentValue = $("customer").value;

  $("customer").innerHTML =
    '<option value="">Select customer</option>' +
    customers.map(c => `
      <option value="${esc(customerRow(c))}">
        ${esc(customerName(c))}
      </option>
    `).join("");

  if (
    customers.some(
      c => String(customerRow(c)) === currentValue
    )
  ) {
    $("customer").value = currentValue;
  }

  renderCustomerOptions($("customerPickerSearch").value || "");
  updateRecipient();
}

function renderCustomerOptions(query = "") {
  const box = $("customerPickerOptions");

  const filtered = customers.filter(
    c => customerMatches(c, query)
  );

  $("pickerCount").textContent =
    `${filtered.length} of ${customers.length} customers`;

  if (!filtered.length) {
    box.innerHTML = `
      <div class="customer-option-empty">
        No matching customer found.
      </div>
    `;
    return;
  }

  const selectedValue = $("customer").value;

  box.innerHTML = filtered.map(c => {
    const row = customerRow(c);
    const name = customerName(c);
    const phone = customerPhone(c);
    const email = customerEmail(c);
    const selected = String(row) === selectedValue;

    const info = [phone, email].filter(Boolean).join(" · ");

    return `
      <button
        type="button"
        class="customer-option ${selected ? "selected" : ""}"
        data-customer-row="${esc(row)}"
      >

        <span class="customer-option-avatar">
          ${esc(customerInitial(name))}
        </span>

        <span class="customer-option-details">
          <span class="customer-option-name">
            ${esc(name)}
          </span>

          <span class="customer-option-info">
            ${esc(info || "No phone or email")}
          </span>
        </span>

        ${selected ? `
          <span class="customer-option-check">✓</span>
        ` : ""}

      </button>
    `;
  }).join("");
}

function selectCustomer(row) {
  const customer = customers.find(
    c => String(customerRow(c)) === String(row)
  );

  if (!customer) return;

  $("customer").value = String(customerRow(customer));

  $("customerPickerName").textContent =
    customerName(customer);

  $("customerPickerInfo").textContent =
    customerPhone(customer) || customerEmail(customer) || "Customer selected";

  $("pickerAvatar").textContent =
    customerInitial(customerName(customer));

  closeCustomerPicker();

  $("customerSearch").value = "";

  $("searchResults").innerHTML = "";
  $("searchResults").classList.remove("show");

  renderCustomerOptions("");

  updateRecipient();

  $("sendStatus").textContent =
    "Customer selected: " + customerName(customer);
}

function openCustomerPicker() {
  $("customerPicker").classList.add("open");

  $("customerPickerButton").setAttribute(
    "aria-expanded",
    "true"
  );

  $("customerPickerSearch").value = "";

  renderCustomerOptions("");

  setTimeout(() => {
    $("customerPickerSearch").focus();
  }, 50);
}

function closeCustomerPicker() {
  $("customerPicker").classList.remove("open");

  $("customerPickerButton").setAttribute(
    "aria-expanded",
    "false"
  );
}

/* ==========================================
   TOP SEARCH
========================================== */

function renderSearchResults(query = "") {
  const box = $("searchResults");
  const q = String(query).trim();

  if (!q) {
    box.innerHTML = "";
    box.classList.remove("show");
    return;
  }

  const matches = customers
    .filter(c => customerMatches(c, q))
    .slice(0, 30);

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
    const info = [
      customerPhone(c),
      customerEmail(c)
    ].filter(Boolean).join(" · ");

    return `
      <button
        type="button"
        class="search-result"
        data-search-row="${esc(customerRow(c))}"
      >
        <span class="search-result-name">
          ${esc(customerName(c))}
        </span>

        <span class="search-result-info">
          ${esc(info || "No phone or email")}
        </span>
      </button>
    `;
  }).join("");

  box.classList.add("show");
}

/* ==========================================
   TEMPLATE VARIABLES
========================================== */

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

  const paymentDate = $("paymentDate").value;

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

    paymentDate: formatDate(paymentDate),

    companyName: "ONE ONLINE",
    signature: "ONE ONLINE Support Team"
  };
}

function replaceVars(source, variables) {
  let output = String(source || "");

  Object.keys(variables || {}).forEach(key => {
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

/* ==========================================
   PREVIEW
========================================== */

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

  $("subject").textContent =
    subject || "(No subject)";

  $("preview").srcdoc =
    '<!doctype html>' +
    '<html><head>' +
    '<meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    '</head><body style="margin:0;padding:0;">' +
    body +
    '</body></html>';

  const canSend = Boolean(
    customer &&
    customerEmail(customer) &&
    templateActive(template) &&
    emailSystemEnabled &&
    body.trim()
  );

  $("send").disabled = !canSend;
}

function updateRecipient() {
  const customer = selectedCustomer();

  $("recipient").value = customer
    ? customerEmail(customer)
    : "";

  $("customerPickerName").textContent = customer
    ? customerName(customer)
    : "Select customer";

  $("customerPickerInfo").textContent = customer
    ? (
        customerPhone(customer) ||
        customerEmail(customer) ||
        "Customer selected"
      )
    : "Choose a customer";

  $("pickerAvatar").textContent = customer
    ? customerInitial(customerName(customer))
    : "C";

  renderCustomerOptions(
    $("customerPickerSearch").value || ""
  );

  updatePreview();
}

/* ==========================================
   LOAD DATA
========================================== */

async function load() {
  $("refresh").disabled = true;
  $("send").disabled = true;

  $("connection").className = "notice";
  $("connection").textContent =
    "Loading customer and template data...";

  $("sendStatus").textContent = "Connecting to backend...";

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

    /* Customer data */
    customers = Array.isArray(customerResult)
      ? customerResult
      : Array.isArray(customerResult?.customers)
        ? customerResult.customers
        : [];

    /* Template data */
    const receivedTemplates = Array.isArray(templateResult)
      ? templateResult
      : Array.isArray(templateResult?.templates)
        ? templateResult.templates
        : [];

    templates = receivedTemplates.filter(templateActive);

    /* Settings data */
    const settings = settingsResult?.settings || settingsResult || {};

    emailSystemEnabled = settingIsEnabled(
      settings.systemEnabled ??
      settings.system_enabled ??
      settings.emailEnabled ??
      settings.email_enabled ??
      true
    );

    /* Customer dropdown */
    $("customer").innerHTML =
      '<option value="">Select customer</option>' +
      customers.map(c => `
        <option value="${esc(customerRow(c))}">
          ${esc(customerName(c))}
        </option>
      `).join("");

    /* Template dropdown */
    $("template").innerHTML =
      '<option value="">Select template</option>' +
      templates.map(t => `
        <option value="${esc(t.id)}">
          ${esc(t.name || "Untitled Template")}
        </option>
      `).join("");

    renderCustomerOptions("");
    renderSearchResults("");

    $("connection").className =
      emailSystemEnabled
        ? "notice connected"
        : "notice";

    $("connection").textContent =
      emailSystemEnabled
        ? "Connected · Email system is ON. Customer database is read-only."
        : "Connected · Email sending is OFF. Enable it in Email Settings.";

    $("sendStatus").textContent =
      `${customers.length} customers and ${templates.length} active templates loaded.`;

    if (!templates.length) {
      $("sendStatus").textContent +=
        " No active templates found.";
    }

    updateRecipient();

  } catch (error) {
    $("connection").className = "notice error";

    $("connection").textContent =
      "Backend connection failed: " + error.message;

    $("sendStatus").textContent = error.message;

    toast(error.message);

  } finally {
    $("refresh").disabled = false;
  }
}

/* ==========================================
   SEND EMAIL
========================================== */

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

  if (!confirm(
    `Send "${template.name}" to ${recipient}?`
  )) {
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

      recipient: recipient,

      templateId: template.id,
      emailType: template.type || "custom",

      subject: template.subject || "",
      html: html,

      paymentAmount: paymentAmount !== ""
        ? parseAmount(paymentAmount)
        : "",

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

/* ==========================================
   EVENT LISTENERS
========================================== */

/* Custom dropdown open/close */
$("customerPickerButton").addEventListener("click", () => {
  if ($("customerPicker").classList.contains("open")) {
    closeCustomerPicker();
  } else {
    openCustomerPicker();
  }
});

/* Dropdown internal search */
$("customerPickerSearch").addEventListener("input", () => {
  renderCustomerOptions(
    $("customerPickerSearch").value
  );
});

/* Select dropdown customer */
$("customerPickerOptions").addEventListener("click", event => {
  const item = event.target.closest("[data-customer-row]");

  if (!item) return;

  selectCustomer(item.dataset.customerRow);
});

/* Top search */
$("customerSearch").addEventListener("input", () => {
  renderSearchResults(
    $("customerSearch").value
  );
});

/* Top search selection */
$("searchResults").addEventListener("click", event => {
  const item = event.target.closest("[data-search-row]");

  if (!item) return;

  selectCustomer(item.dataset.searchRow);
});

/* Close menus on outside click */
document.addEventListener("click", event => {
  if (!event.target.closest("#customerPicker")) {
    closeCustomerPicker();
  }

  if (!event.target.closest(".top-search")) {
    $("searchResults").classList.remove("show");
  }
});

/* Keyboard escape */
document.addEventListener("keydown", event => {
  if (event.key === "Escape") {
    closeCustomerPicker();
    $("searchResults").classList.remove("show");
  }
});

/* Customer selection */
$("customer").addEventListener("change", updateRecipient);

/* Template selection */
$("template").addEventListener("change", updatePreview);

/* Override inputs */
[
  "paymentAmount",
  "paymentDate",
  "dueAmount"
].forEach(id => {
  $(id).addEventListener("input", updatePreview);
  $(id).addEventListener("change", updatePreview);
});

/* Refresh */
$("refresh").addEventListener("click", load);

/* Send */
$("send").addEventListener("click", sendEmail);

/* ==========================================
   START
========================================== */

load();
