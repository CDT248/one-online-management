
"use strict";

/* ==========================================
   ONE ONLINE — EMAIL SEND SYSTEM
   Backend: Google Apps Script
   Customer Spreadsheet: READ ONLY
========================================== */

const API_URL = "https://script.google.com/macros/s/AKfycbzfZcOx1Ud5Uf_5zKeeafPU_rBqlOcDuQmpCci-lisKKKjv7hj6XruVTgObNA9_kpIz1A/exec";

const $ = id => document.getElementById(id);

let customers = [];
let templates = [];
let selectedCustomer = null;
let selectedTemplate = null;
let settings = {};
let toastTimer = null;
let isSending = false;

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
    })
  });

  const responseText = await response.text();

  let result;

  try {
    result = JSON.parse(responseText);
  } catch (error) {
    throw new Error("Backend returned an invalid response.");
  }

  if (!response.ok) {
    throw new Error(
      result.message || `HTTP Error ${response.status}`
    );
  }

  if (result.ok === false || result.success === false) {
    throw new Error(
      result.message ||
      result.error ||
      "Backend request failed."
    );
  }

  return result.data !== undefined
    ? result.data
    : result;
}

/* ==========================================
   GENERAL HELPERS
========================================== */

function firstValue(...values) {
  return values.find(value =>
    value !== undefined &&
    value !== null &&
    String(value).trim() !== ""
  ) ?? "";
}

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

function customerName(customer) {
  return String(firstValue(
    customer?.name,
    customer?.customerName,
    "Unnamed Customer"
  ));
}

function customerPhone(customer) {
  return String(firstValue(
    customer?.phone,
    customer?.mobile,
    customer?.mobileNumber
  ));
}

function customerEmail(customer) {
  return String(firstValue(
    customer?.email,
    customer?.customerEmail,
    customer?.gmail
  )).trim();
}

function customerRow(customer) {
  return Number(firstValue(
    customer?.row,
    customer?.rowNumber,
    customer?.customerRow
  ));
}

function templateHTML(template) {
  return String(firstValue(
    template?.html,
    template?.body,
    template?.htmlBody
  ));
}

function templateSubject(template) {
  return String(firstValue(
    template?.subject,
    template?.name
  ));
}

function isTemplateActive(template) {
  return String(
    template?.status ?? "Active"
  ).toLowerCase() === "active";
}

function parseAmount(value) {
  if (value === "" || value === null || value === undefined) {
    return "";
  }

  const number = Number(value);

  return Number.isFinite(number)
    ? number
    : "";
}

/* ==========================================
   TOAST & STATUS
========================================== */

function showToast(message, type = "success") {
  const toast = $("toast");

  if (!toast) return;

  toast.textContent = message;
  toast.className = `toast show ${type}`;

  clearTimeout(toastTimer);

  toastTimer = setTimeout(() => {
    toast.className = "toast";
  }, 3500);
}

function setConnection(online, message) {
  $("connectionDot").classList.toggle(
    "online",
    online
  );

  $("connectionText").textContent = message;
}

function setStatus(message, error = false) {
  $("sendStatus").textContent = message;

  $("sendStatus").style.color = error
    ? "#dc2626"
    : "#718096";
}

/* ==========================================
   CUSTOMER SEARCH
========================================== */

function customerSearchText(customer) {
  return [
    customerName(customer),
    customerPhone(customer),
    customer?.altPhone,
    customerEmail(customer),
    customer?.ipAddress,
    customer?.area,
    customer?.address,
    customer?.customerId,
    customer?.packageName
  ].join(" ").toLowerCase();
}

function renderCustomerList(query = "") {
  const list = $("customerList");

  const search = String(query)
    .trim()
    .toLowerCase();

  const filtered = customers.filter(customer => {
    return !search ||
      customerSearchText(customer).includes(search);
  });

  if (!filtered.length) {
    list.innerHTML = `
      <div class="empty-results">
        No matching customer found.
      </div>
    `;
    return;
  }

  list.innerHTML = filtered.map(customer => {
    const row = customerRow(customer);
    const name = customerName(customer);
    const phone = customerPhone(customer);
    const email = customerEmail(customer);

    const initial = escapeHTML(
      name.charAt(0).toUpperCase()
    );

    const selected =
      selectedCustomer &&
      customerRow(selectedCustomer) === row;

    return `
      <button
        type="button"
        class="customer-option ${selected ? "selected" : ""}"
        data-row="${escapeHTML(row)}"
      >
        <span class="avatar">${initial}</span>

        <span class="customer-info">
          <span class="customer-name">
            ${escapeHTML(name)}
          </span>

          <span class="customer-meta">
            ${escapeHTML(phone || "No phone")}
            ${email ? " · " + escapeHTML(email) : ""}
          </span>
        </span>
      </button>
    `;
  }).join("");

  list.querySelectorAll(".customer-option")
    .forEach(button => {
      button.addEventListener("click", () => {
        const row = Number(button.dataset.row);

        const customer = customers.find(item =>
          customerRow(item) === row
        );

        if (customer) {
          selectCustomer(customer);
        }
      });
    });
}

function openCustomerMenu() {
  $("customerMenu").classList.add("show");
  $("customerTrigger").classList.add("open");

  $("customerMenuSearch").focus();

  renderCustomerList(
    $("customerMenuSearch").value
  );
}

function closeCustomerMenu() {
  $("customerMenu").classList.remove("show");
  $("customerTrigger").classList.remove("open");
}

/* ==========================================
   SELECT CUSTOMER
========================================== */

function selectCustomer(customer) {
  selectedCustomer = customer;

  const name = customerName(customer);
  const phone = customerPhone(customer);
  const email = customerEmail(customer);

  const initial = escapeHTML(
    name.charAt(0).toUpperCase()
  );

  $("customer").innerHTML = `
    <option value="${escapeHTML(customerRow(customer))}" selected>
      ${escapeHTML(name)}
    </option>
  `;

  $("customerTrigger").innerHTML = `
    <span class="customer-main">

      <span class="avatar">
        ${initial}
      </span>

      <span class="customer-info">

        <span class="customer-name">
          ${escapeHTML(name)}
        </span>

        <span class="customer-meta">
          ${escapeHTML(phone || "No phone number")}
        </span>

      </span>

    </span>

    <span class="chevron">⌄</span>
  `;

  $("recipient").textContent = email ||
    "No customer email address found";

  $("customerSearch").value = name;
  $("customerMenuSearch").value = "";

  closeCustomerMenu();

  updatePreview();
  updateSendButton();
  renderCustomerList();
}

function clearCustomer() {
  selectedCustomer = null;

  $("customer").innerHTML = `
    <option value="">Select customer</option>
  `;

  $("customerTrigger").innerHTML = `
    <span class="customer-main">

      <span class="avatar">?</span>

      <span class="customer-info">

        <span class="customer-name">
          Choose a customer
        </span>

        <span class="customer-meta">
          Search and select a customer
        </span>

      </span>

    </span>

    <span class="chevron">⌄</span>
  `;

  $("recipient").textContent =
    "Select a customer first";

  updatePreview();
  updateSendButton();
}

/* ==========================================
   TEMPLATE MANAGEMENT
========================================== */

function loadTemplateOptions() {
  const select = $("template");

  const activeTemplates = templates.filter(
    isTemplateActive
  );

  select.innerHTML = `
    <option value="">
      Select an active template
    </option>
  `;

  activeTemplates.forEach(template => {
    const option = document.createElement("option");

    option.value = String(template.id);

    option.textContent = firstValue(
      template.name,
      template.subject,
      "Untitled Template"
    );

    select.appendChild(option);
  });

  if (!activeTemplates.length) {
    select.innerHTML = `
      <option value="">
        No active templates available
      </option>
    `;
  }

  selectedTemplate = null;

  $("subject").value = "";

  updatePreview();
  updateSendButton();
}

function selectTemplate(templateId) {
  selectedTemplate = templates.find(template =>
    String(template.id) === String(templateId) &&
    isTemplateActive(template)
  ) || null;

  $("subject").value = selectedTemplate
    ? templateSubject(selectedTemplate)
    : "";

  updatePreview();
  updateSendButton();
}

/* ==========================================
   SETTINGS
========================================== */

function emailSystemEnabled() {
  const keys = [
    "systemEnabled",
    "emailSystemEnabled",
    "systemEmailEnabled",
    "enabled"
  ];

  for (const key of keys) {
    if (
      Object.prototype.hasOwnProperty.call(
        settings,
        key
      )
    ) {
      const value = settings[key];

      return value === true ||
        String(value).toLowerCase() === "true" ||
        String(value).toLowerCase() === "on" ||
        String(value).toLowerCase() === "enabled";
    }
  }

  return true;
}

/* ==========================================
   TEMPLATE VARIABLES
========================================== */

function buildTemplateVariables(customer) {
  const billOverride = parseAmount(
    $("paymentAmount").value
  );

  const dueOverride = parseAmount(
    $("dueAmount").value
  );

  const bill = billOverride !== ""
    ? billOverride
    : firstValue(
        customer?.billAmount,
        customer?.bill,
        0
      );

  const due = dueOverride !== ""
    ? dueOverride
    : firstValue(
        customer?.dueAmount,
        customer?.due,
        0
      );

  const billNumber = Number(bill) || 0;
  const dueNumber = Number(due) || 0;

  return {
    customerName: customerName(customer),

    name: customerName(customer),

    phone: firstValue(
      customer?.phone,
      customer?.mobile
    ),

    email: customerEmail(customer),

    ipAddress: firstValue(
      customer?.ipAddress,
      customer?.ip
    ),

    area: firstValue(
      customer?.area,
      customer?.serviceArea
    ),

    serviceArea: firstValue(
      customer?.area,
      customer?.serviceArea
    ),

    address: firstValue(
      customer?.address,
      customer?.fullAddress
    ),

    packageName: firstValue(
      customer?.packageName,
      customer?.package
    ),

    billAmount: bill,

    dueAmount: due,

    totalPayable: billNumber + dueNumber,

    billingDate: firstValue(
      customer?.billingDate
    ),

    dueDate: firstValue(
      customer?.dueDate
    ),

    paymentAmount: billOverride !== ""
      ? billOverride
      : "",

    paymentDate: $("paymentDate").value || "",

    paymentMethod: "",

    transactionId: "",

    message: "",

    signature: firstValue(
      settings?.signature
    )
  };
}

/* ==========================================
   TEMPLATE RENDER
========================================== */

function renderTemplate(html, variables) {
  let output = String(html || "");

  Object.entries(variables).forEach(([key, value]) => {
    const safeValue = escapeHTML(value);

    const pattern = new RegExp(
      "\\{\\{\\s*" +
      key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") +
      "\\s*\\}\\}",
      "gi"
    );

    output = output.replace(
      pattern,
      safeValue
    );
  });

  return output;
}

/* ==========================================
   LIVE EMAIL PREVIEW
========================================== */

function updatePreview() {
  const preview = $("preview");
  const empty = $("previewEmpty");

  if (!selectedCustomer || !selectedTemplate) {
    preview.hidden = true;
    empty.hidden = false;

    $("previewSubject").textContent =
      "Your email subject will appear here";

    return;
  }

  const variables = buildTemplateVariables(
    selectedCustomer
  );

  const subject = renderTemplate(
    templateSubject(selectedTemplate),
    variables
  );

  const html = renderTemplate(
    templateHTML(selectedTemplate),
    variables
  );

  $("previewSubject").textContent =
    subject || "No subject";

  preview.srcdoc = html ||
    "<p style='font-family:Arial;padding:20px'>This template has no HTML content.</p>";

  preview.hidden = false;
  empty.hidden = true;
}

/* ==========================================
   SEND BUTTON VALIDATION
========================================== */

function updateSendButton() {
  const hasCustomer = !!selectedCustomer;

  const hasEmail = !!customerEmail(
    selectedCustomer
  );

  const hasTemplate = !!selectedTemplate &&
    !!templateHTML(selectedTemplate);

  const enabled = emailSystemEnabled();

  $("send").disabled =
    !hasCustomer ||
    !hasEmail ||
    !hasTemplate ||
    !enabled ||
    isSending;

  if (!enabled) {
    setStatus(
      "Email system is OFF. Enable it from Email Settings.",
      true
    );
  } else if (hasCustomer && !hasEmail) {
    setStatus(
      "Selected customer does not have a valid email address.",
      true
    );
  } else {
    setStatus("");
  }
}

/* ==========================================
   LOAD ALL DATA
========================================== */

async function loadAllData() {
  $("refresh").disabled = true;
  $("refresh").textContent = "Loading...";

  setConnection(false, "Connecting...");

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

    customers = Array.isArray(customerResult)
      ? customerResult
      : (
          customerResult?.customers ||
          customerResult?.rows ||
          []
        );

    templates = Array.isArray(templateResult)
      ? templateResult
      : (
          templateResult?.templates ||
          []
        );

    settings = settingsResult?.settings ||
      settingsResult ||
      {};

    customers = customers.filter(customer =>
      customerRow(customer) > 0
    );

    clearCustomer();

    $("customerSearch").value = "";
    $("customerMenuSearch").value = "";

    loadTemplateOptions();
    renderCustomerList();

    setConnection(true, "Backend Connected");

    updateSendButton();

    if (!customers.length) {
      showToast(
        "No customers were returned by the backend.",
        "error"
      );
    } else {
      showToast(
        "Customer and template data loaded.",
        "success"
      );
    }

  } catch (error) {
    console.error(
      "Email page load error:",
      error
    );

    setConnection(false, "Connection Failed");

    showToast(
      error.message || "Backend connection failed.",
      "error"
    );

    setStatus(
      error.message || "Backend connection failed.",
      true
    );

  } finally {
    $("refresh").disabled = false;
    $("refresh").textContent = "↻ Refresh Data";
  }
}

/* ==========================================
   SEND EMAIL
========================================== */

async function sendEmail() {
  if (isSending) return;

  if (!selectedCustomer || !selectedTemplate) {
    showToast(
      "Select a customer and template first.",
      "error"
    );
    return;
  }

  const recipient = customerEmail(
    selectedCustomer
  );

  if (
    !recipient ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)
  ) {
    showToast(
      "Customer email address is invalid.",
      "error"
    );
    return;
  }

  if (!emailSystemEnabled()) {
    showToast(
      "Email system is currently OFF.",
      "error"
    );
    return;
  }

  const paymentAmount = parseAmount(
    $("paymentAmount").value
  );

  const dueAmount = parseAmount(
    $("dueAmount").value
  );

  const payload = {
    customerRow: customerRow(selectedCustomer),

    customerId:
      selectedCustomer.customerId || "",

    recipient: recipient,

    templateId: selectedTemplate.id,

    emailType:
      selectedTemplate.type || "custom",

    subject:
      $("subject").value.trim() ||
      templateSubject(selectedTemplate),

    html: templateHTML(selectedTemplate),

    paymentAmount: paymentAmount,

    billAmount: paymentAmount,

    dueAmount: dueAmount,

    paymentDate:
      $("paymentDate").value || ""
  };

  isSending = true;

  $("send").disabled = true;
  $("send").textContent = "Sending...";

  setStatus("Sending email. Please wait...");

  try {
    const result = await api(
      "sendEmail",
      payload
    );

    if (
      result?.sent === true ||
      result?.success === true ||
      result?.ok === true
    ) {
      showToast(
        "Email sent successfully.",
        "success"
      );

      setStatus(
        "Email sent successfully."
      );

    } else {
      throw new Error(
        result?.message ||
        "Backend did not confirm that the email was sent."
      );
    }

  } catch (error) {
    console.error(
      "Send email error:",
      error
    );

    showToast(
      error.message || "Email sending failed.",
      "error"
    );

    setStatus(
      error.message || "Email sending failed.",
      true
    );

  } finally {
    isSending = false;

    $("send").innerHTML =
      "<span>➤</span> Send Email";

    updateSendButton();
  }
}

/* ==========================================
   EVENT LISTENERS
========================================== */

function initializeEvents() {

  $("customerTrigger").addEventListener(
    "click",
    () => {
      if (
        $("customerMenu").classList.contains("show")
      ) {
        closeCustomerMenu();
      } else {
        openCustomerMenu();
      }
    }
  );

  $("customerSearch").addEventListener(
    "input",
    event => {
      const query = event.target.value.trim();

      if (!query) {
        closeCustomerMenu();
        return;
      }

      $("customerMenuSearch").value = query;

      openCustomerMenu();

      renderCustomerList(query);
    }
  );

  $("customerMenuSearch").addEventListener(
    "input",
    event => {
      renderCustomerList(event.target.value);
    }
  );

  $("template").addEventListener(
    "change",
    event => {
      selectTemplate(event.target.value);
    }
  );

  $("subject").addEventListener(
    "input",
    () => {
      $("previewSubject").textContent =
        $("subject").value ||
        "Your email subject will appear here";
    }
  );

  [
    "paymentAmount",
    "dueAmount",
    "paymentDate"
  ].forEach(id => {

    $(id).addEventListener(
      "input",
      updatePreview
    );

    $(id).addEventListener(
      "change",
      updatePreview
    );

  });

  $("refresh").addEventListener(
    "click",
    loadAllData
  );

  $("send").addEventListener(
    "click",
    sendEmail
  );

  document.addEventListener(
    "click",
    event => {
      if (
        !$("customerPicker").contains(event.target)
      ) {
        closeCustomerMenu();
      }
    }
  );
}

/* ==========================================
   START APPLICATION
========================================== */

function initializeEmailPage() {
  initializeEvents();
  loadAllData();
}

if (document.readyState === "loading") {
  document.addEventListener(
    "DOMContentLoaded",
    initializeEmailPage,
    { once: true }
  );
} else {
  initializeEmailPage();
}
