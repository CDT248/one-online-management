
"use strict";

/* ==========================================
   ONE ONLINE - EMAIL TEMPLATE STUDIO
   File: email/email-template.js
   Version: 3.0
========================================== */

const EMAIL_API_URL =
  "https://script.google.com/macros/s/AKfycbzfZcOx1Ud5Uf_5zKeeafPU_rBqlOcDuQmpCci-lisKKKjv7hj6XruVTgObNA9_kpIz1A/exec";

const $ = (id) => document.getElementById(id);

const state = {
  templates: [],
  currentId: null,
  currentTemplate: null,
  mode: "visual",
  loading: false,
  history: [],
  historyIndex: -1,
  historyTimer: null,
  isDirty: false
};

const DEFAULT_HTML = `
<div style="max-width:600px;margin:20px auto;font-family:Arial,sans-serif;color:#263247;line-height:1.7">
  <div style="background:#6558e8;padding:25px;text-align:center;color:#fff">
    <h2 style="margin:0">ONE ONLINE</h2>
    <p style="margin:5px 0 0">Internet Service</p>
  </div>
  <div style="padding:25px;background:#ffffff">
    <h2>Hello {{customerName}},</h2>
    <p>Thank you for choosing ONE ONLINE.</p>
    <p>We are happy to have you with us.</p>
    <p>Regards,<br><strong>ONE ONLINE Support Team</strong></p>
  </div>
</div>`;

function getPortalToken() {
  try {
    if (window.parent && window.parent.oneOnlineAuth &&
        typeof window.parent.oneOnlineAuth.getAccessToken === "function") {
      return window.parent.oneOnlineAuth.getAccessToken();
    }
  } catch (error) {
    console.warn("Portal token unavailable:", error);
  }
  return null;
}

function showMessage(message, type = "info") {
  const box = $("messageBox");
  box.textContent = message;
  box.className = `message show ${type}`;

  clearTimeout(showMessage.timer);
  showMessage.timer = setTimeout(() => {
    box.className = "message";
  }, 5000);
}

function setConnection(connected, message) {
  $("connectionDot").classList.toggle("online", connected);
  $("connectionText").textContent = message;
}

function setBusy(busy) {
  state.loading = busy;
  $("saveTemplateBtn").disabled = busy;
  $("addTemplateBtn").disabled = busy;
  $("editorStatus").textContent = busy ? "Working..." : "Ready";
}

async function apiCall(action, data = {}) {
  const payload = { action, data };

  const token = await getPortalToken();
  if (token) payload.accessToken = token;

  const response = await fetch(EMAIL_API_URL, {
    method: "POST",
    headers: {
      "Content-Type": "text/plain;charset=utf-8"
    },
    body: JSON.stringify(payload)
  });

  if (!response.ok) {
    throw new Error(`Backend HTTP error: ${response.status}`);
  }

  const result = await response.json();

  if (result.ok === false || result.success === false) {
    throw new Error(result.error || result.message || "Backend request failed.");
  }

  return result.data !== undefined ? result.data : result;
}

function extractTemplates(result) {
  if (Array.isArray(result)) return result;
  if (Array.isArray(result.templates)) return result.templates;
  if (Array.isArray(result.records)) return result.records;
  if (result.data) return extractTemplates(result.data);
  return [];
}

function getTemplateId(template) {
  return String(
    template.id ??
    template.templateId ??
    template._id ??
    ""
  );
}

function getTemplateStatus(template) {
  return String(template.status || "active").toLowerCase();
}

function getTemplateBody(template) {
  return template.body ??
    template.html ??
    template.content ??
    "";
}

function isActiveTemplate(template) {
  const status = getTemplateStatus(template);
  return !["inactive", "disabled", "deleted", "false"].includes(status);
}

async function loadTemplates() {
  setBusy(true);
  setConnection(false, "Connecting to backend...");

  try {
    const result = await apiCall("getTemplates");
    state.templates = extractTemplates(result);

    renderTemplateList();

    setConnection(true, "Backend Connected");

    if (state.templates.length) {
      const selected = state.templates.find(
        item => getTemplateId(item) === state.currentId
      );

      selectTemplate(selected || state.templates[0]);
    } else {
      clearEditor();
      showMessage(
        "কোনো Template পাওয়া যায়নি। Create New Template দিয়ে নতুন Template তৈরি করুন।",
        "info"
      );
    }
  } catch (error) {
    console.error(error);
    setConnection(false, "Backend Connection Failed");
    renderTemplateList();
    showMessage("Template load করা যায়নি: " + error.message, "error");
  } finally {
    setBusy(false);
  }
}

function renderTemplateList() {
  const list = $("templateList");
  const search = $("templateSearch").value.trim().toLowerCase();

  const filtered = state.templates.filter(template => {
    const name = String(template.name || "").toLowerCase();
    const type = String(template.type || "").toLowerCase();
    return name.includes(search) || type.includes(search);
  });

  $("templateCount").textContent =
    `${state.templates.length} Templates`;

  if (!filtered.length) {
    list.innerHTML = `
      <div class="template-empty">
        No templates found.<br>
        Create a new template to get started.
      </div>`;
    return;
  }

  list.innerHTML = "";

  filtered.forEach(template => {
    const id = getTemplateId(template);
    const item = document.createElement("div");

    item.className =
      "template-item" + (id === state.currentId ? " active" : "");

    const name = document.createElement("strong");
    name.textContent = template.name || "Untitled Template";

    const info = document.createElement("small");
    info.textContent =
      `${template.type || "custom"} · ${getTemplateStatus(template)}`;

    item.append(name, info);
    item.addEventListener("click", () => selectTemplate(template));
    list.appendChild(item);
  });
}

function clearEditor() {
  state.currentId = null;
  state.currentTemplate = null;
  state.isDirty = false;

  $("templateName").value = "";
  $("templateSubject").value = "";
  $("templateType").value = "custom";

  setEditorHtml(DEFAULT_HTML);
  resetHistory();
  renderTemplateList();
  updatePreview();
}

function selectTemplate(template) {
  if (!template) return;

  state.currentTemplate = template;
  state.currentId = getTemplateId(template);
  state.isDirty = false;

  $("templateName").value = template.name || "";
  $("templateSubject").value = template.subject || "";
  $("templateType").value = template.type || "custom";

  setEditorHtml(getTemplateBody(template) || DEFAULT_HTML);
  resetHistory();
  renderTemplateList();
  updatePreview();
}

function getEditorHtml() {
  if (state.mode === "source") {
    return $("sourceEditor").value;
  }
  return $("visualEditor").innerHTML;
}

function setEditorHtml(html) {
  $("visualEditor").innerHTML = html || "";
  $("sourceEditor").value = html || "";
}

function switchMode(mode) {
  if (mode === state.mode) return;

  if (state.mode === "visual") {
    $("sourceEditor").value = $("visualEditor").innerHTML;
  } else {
    $("visualEditor").innerHTML = $("sourceEditor").value;
  }

  state.mode = mode;

  $("visualEditor").style.display =
    mode === "visual" ? "block" : "none";

  $("sourceEditor").style.display =
    mode === "source" ? "block" : "none";

  $("visualToolbar").style.display =
    mode === "visual" ? "flex" : "none";

  $("visualTab").classList.toggle("active", mode === "visual");
  $("sourceTab").classList.toggle("active", mode === "source");

  updatePreview();
  markDirty();
}

function markDirty() {
  state.isDirty = true;
  $("editorStatus").textContent = "Unsaved Changes";
}

function updatePreview() {
  const html = getEditorHtml();
  const frame = $("previewFrame");

  const previewDocument = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1">
      <style>
        body{margin:0;padding:12px;background:#f4f6fa}
        img{max-width:100%;height:auto}
        *{box-sizing:border-box}
      </style>
    </head>
    <body>${html}</body>
    </html>`;

  frame.srcdoc = previewDocument;
}

function resetHistory() {
  state.history = [getEditorHtml()];
  state.historyIndex = 0;
  updateHistoryButtons();
}

function saveHistory() {
  const current = getEditorHtml();

  if (state.history[state.historyIndex] === current) return;

  state.history = state.history.slice(0, state.historyIndex + 1);
  state.history.push(current);

  if (state.history.length > 50) {
    state.history.shift();
  }

  state.historyIndex = state.history.length - 1;
  updateHistoryButtons();
}

function scheduleHistory() {
  clearTimeout(state.historyTimer);
  state.historyTimer = setTimeout(saveHistory, 400);
}

function restoreHistory(index) {
  if (index < 0 || index >= state.history.length) return;

  state.historyIndex = index;
  setEditorHtml(state.history[index]);
  updatePreview();
  updateHistoryButtons();
  markDirty();
}

function updateHistoryButtons() {
  $("undoBtn").disabled = state.historyIndex <= 0;
  $("redoBtn").disabled =
    state.historyIndex >= state.history.length - 1;
}

function insertPlaceholder(value) {
  const placeholder = value;

  if (state.mode === "source") {
    const textarea = $("sourceEditor");
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;

    textarea.setRangeText(placeholder, start, end, "end");
    textarea.focus();
  } else {
    $("visualEditor").focus();

    const selection = window.getSelection();
    if (selection && selection.rangeCount) {
      const range = selection.getRangeAt(0);
      range.deleteContents();
      range.insertNode(document.createTextNode(placeholder));
      range.collapse(false);
    } else {
      $("visualEditor").append(document.createTextNode(placeholder));
    }
  }

  scheduleHistory();
  updatePreview();
  markDirty();
}

function execEditorCommand(command, value = null) {
  if (state.mode !== "visual") return;

  $("visualEditor").focus();
  document.execCommand(command, false, value);

  scheduleHistory();
  updatePreview();
  markDirty();
}

function addNewTemplate() {
  if (state.isDirty) {
    const confirmLeave = confirm(
      "আপনার বর্তমান Template-এ unsaved changes আছে। নতুন Template তৈরি করবেন?"
    );
    if (!confirmLeave) return;
  }

  state.currentTemplate = null;
  state.currentId = null;
  state.isDirty = false;

  $("templateName").value = "";
  $("templateSubject").value = "";
  $("templateType").value = "custom";

  switchMode("visual");
  setEditorHtml(DEFAULT_HTML);
  resetHistory();
  renderTemplateList();
  updatePreview();

  $("templateName").focus();
  $("editorStatus").textContent = "New Template";
}

function validateTemplate() {
  const name = $("templateName").value.trim();
  const subject = $("templateSubject").value.trim();
  const body = getEditorHtml().trim();

  if (!name) {
    showMessage("Template Name লিখুন।", "error");
    $("templateName").focus();
    return false;
  }

  if (!subject) {
    showMessage("Email Subject লিখুন।", "error");
    $("templateSubject").focus();
    return false;
  }

  if (!body) {
    showMessage("Template HTML খালি রাখা যাবে না।", "error");
    return false;
  }

  return true;
}

async function saveTemplate() {
  if (state.loading || !validateTemplate()) return;

  const template = {
    id: state.currentId || "",
    name: $("templateName").value.trim(),
    subject: $("templateSubject").value.trim(),
    type: $("templateType").value,
    body: getEditorHtml(),
    status: state.currentTemplate?.status || "active"
  };

  setBusy(true);

  try {
    const result = await apiCall("saveTemplate", template);

    let savedTemplate = null;

    if (result && result.template) {
      savedTemplate = result.template;
    } else if (result && result.id) {
      savedTemplate = result;
    }

    await loadTemplates();

    if (savedTemplate) {
      const savedId = getTemplateId(savedTemplate);
      const found = state.templates.find(
        item => getTemplateId(item) === savedId
      );
      if (found) selectTemplate(found);
    } else {
      const matching = state.templates.find(item =>
        item.name === template.name &&
        item.subject === template.subject
      );
      if (matching) selectTemplate(matching);
    }

    state.isDirty = false;
    $("editorStatus").textContent = "Saved";
    showMessage("Template সফলভাবে Google Sheets-এ Save হয়েছে।", "success");

  } catch (error) {
    console.error(error);
    showMessage("Template Save করা যায়নি: " + error.message, "error");
  } finally {
    setBusy(false);
  }
}

function insertLink() {
  const url = prompt("Enter link URL:");
  if (!url) return;

  if (!/^https?:\/\//i.test(url)) {
    showMessage("Link অবশ্যই http:// অথবা https:// দিয়ে শুরু হতে হবে।", "error");
    return;
  }

  execEditorCommand("createLink", url);
}

function clearFormatting() {
  if (state.mode !== "visual") return;

  $("visualEditor").focus();
  document.execCommand("removeFormat", false, null);
  document.execCommand("unlink", false, null);

  scheduleHistory();
  updatePreview();
  markDirty();
}

function bindEvents() {
  $("addTemplateBtn").addEventListener("click", addNewTemplate);
  $("saveTemplateBtn").addEventListener("click", saveTemplate);

  $("templateSearch").addEventListener("input", renderTemplateList);

  $("visualTab").addEventListener("click", () => switchMode("visual"));
  $("sourceTab").addEventListener("click", () => switchMode("source"));

  $("visualEditor").addEventListener("input", () => {
    scheduleHistory();
    updatePreview();
    markDirty();
  });

  $("sourceEditor").addEventListener("input", () => {
    scheduleHistory();
    updatePreview();
    markDirty();
  });

  $("templateName").addEventListener("input", markDirty);
  $("templateSubject").addEventListener("input", markDirty);
  $("templateType").addEventListener("change", markDirty);

  $("visualToolbar").querySelectorAll("[data-command]").forEach(button => {
    button.addEventListener("click", () => {
      execEditorCommand(button.dataset.command);
    });
  });

  $("fontSize").addEventListener("change", event => {
    execEditorCommand("fontSize", event.target.value);
  });

  $("linkBtn").addEventListener("click", insertLink);
  $("clearFormatBtn").addEventListener("click", clearFormatting);

  $("placeholderList").querySelectorAll("[data-placeholder]").forEach(button => {
    button.addEventListener("click", () => {
      insertPlaceholder(button.dataset.placeholder);
    });
  });

  $("undoBtn").addEventListener("click", () => {
    restoreHistory(state.historyIndex - 1);
  });

  $("redoBtn").addEventListener("click", () => {
    restoreHistory(state.historyIndex + 1);
  });

  $("previewBtn").addEventListener("click", updatePreview);
  $("refreshPreviewBtn").addEventListener("click", updatePreview);

  window.addEventListener("beforeunload", event => {
    if (state.isDirty) {
      event.preventDefault();
      event.returnValue = "";
    }
  });
}

document.addEventListener("DOMContentLoaded", () => {
  bindEvents();
  setEditorHtml(DEFAULT_HTML);
  resetHistory();
  updatePreview();
  loadTemplates();
});
