
"use strict";

/* ==========================================
   ONE ONLINE — EMAIL TEMPLATE STUDIO
   Version: 1.1 FINAL
   File: email-template.js
========================================== */

(() => {
  const $ = (id) => document.getElementById(id);

  const API_URL =
    window.parent?.ONE_ONLINE_EMAIL_API_URL ||
    window.ONE_ONLINE_EMAIL_API_URL ||
    "https://script.google.com/macros/s/AKfycbzfZcOx1Ud5Uf_5zKeeafPU_rBqlOcDuQmpCci-lisKKKjv7hj6XruVTgObNA9_kpIz1A/exec";

  const state = {
    templates: [],
    activeId: null,
    activeTab: "visual",
    loading: false,
    saving: false
  };

  const placeholders = [
    "customerName",
    "phone",
    "email",
    "ipAddress",
    "area",
    "address",
    "packageName",
    "billAmount",
    "billingDate",
    "dueDate",
    "dueAmount",
    "paymentAmount",
    "totalPayable",
    "paymentDate",
    "transactionId",
    "serviceArea",
    "paymentMethod"
  ];

  const DEFAULT_HTML = `
<div style="font-family:Arial,sans-serif;max-width:650px;margin:auto;background:#ffffff;color:#333;padding:25px;border-radius:10px;">

  <div style="background:#1769e0;color:#fff;padding:25px;text-align:center;border-radius:8px;">
    <h1 style="margin:0;">ONE ONLINE</h1>
    <p style="margin:8px 0 0;">Reliable Internet Service</p>
  </div>

  <div style="padding:25px 5px;">
    <h2>Hello {{customerName}},</h2>

    <p>Thank you for being with ONE ONLINE.</p>

    <p>We are always committed to providing you with reliable internet service.</p>

    <p>Customer Information:</p>

    <table style="width:100%;border-collapse:collapse;">
      <tr>
        <td style="padding:10px;border:1px solid #ddd;">Customer Name</td>
        <td style="padding:10px;border:1px solid #ddd;">{{customerName}}</td>
      </tr>
      <tr>
        <td style="padding:10px;border:1px solid #ddd;">Phone</td>
        <td style="padding:10px;border:1px solid #ddd;">{{phone}}</td>
      </tr>
      <tr>
        <td style="padding:10px;border:1px solid #ddd;">Package</td>
        <td style="padding:10px;border:1px solid #ddd;">{{packageName}}</td>
      </tr>
    </table>

    <p style="margin-top:25px;">
      Best Regards,<br>
      <b>ONE ONLINE Support Team</b>
    </p>
  </div>

  <div style="background:#f3f5f8;padding:15px;text-align:center;font-size:12px;color:#777;">
    ONE ONLINE | Customer Support
  </div>

</div>`;

  /* ==========================================
     COMMON HELPERS
  ========================================== */

  function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    })[char]);
  }

  function on(id, event, callback) {
    const element = $(id);

    if (!element) {
      console.error("[ONE ONLINE] Missing HTML element:", id);
      return false;
    }

    element.addEventListener(event, callback);
    return true;
  }

  function toast(message, isError = false) {
    const el = $("toast");
    if (!el) return;

    el.textContent = message;
    el.classList.toggle("error", isError);
    el.classList.add("show");

    clearTimeout(toast.timer);

    toast.timer = setTimeout(() => {
      el.classList.remove("show");
    }, 3500);
  }

  function setConnection(connected, message) {
    const dot = $("connectionDot");
    const text = $("connectionText");

    if (dot) {
      dot.style.background = connected ? "#22c993" : "#ff647c";
    }

    if (text) {
      text.textContent = message;
    }
  }

  function setSavingStatus(message) {
    const element = $("saveStatus");
    if (element) element.textContent = message;
  }

  /* ==========================================
     BACKEND REQUEST
  ========================================== */

  async function apiRequest(action, data = {}) {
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

    if (!response.ok) {
      throw new Error("Backend HTTP Error: " + response.status);
    }

    let result;

    try {
      result = await response.json();
    } catch (error) {
      throw new Error("Backend returned invalid JSON.");
    }

    if (!result || !(result.ok === true || result.success === true)) {
      throw new Error(
        result?.error ||
        result?.message ||
        "Backend request failed."
      );
    }

    return result.data && typeof result.data === "object"
      ? result.data
      : result;
  }

  /* ==========================================
     TEMPLATE DATA
  ========================================== */

  function normalizeTemplate(item, index) {
    return {
      id: String(
        item.id ??
        item.templateId ??
        item.template_id ??
        "template-" + index
      ),

      name:
        item.name ||
        item.templateName ||
        item.template_name ||
        "Untitled Template",

      subject:
        item.subject ||
        item.emailSubject ||
        "",

      category:
        item.category ||
        item.type ||
        "custom",

      html:
        item.html ||
        item.body ||
        item.htmlBody ||
        "",

      active:
        item.active !== false &&
        item.isActive !== false &&
        String(item.status || "active").toLowerCase() !== "inactive"
    };
  }

  function extractTemplates(data) {
    if (Array.isArray(data)) return data;
    if (Array.isArray(data.templates)) return data.templates;
    if (Array.isArray(data.data)) return data.data;
    if (Array.isArray(data.items)) return data.items;

    return [];
  }

  /* ==========================================
     LOAD TEMPLATES
  ========================================== */

  async function loadTemplates() {
    if (state.loading) return;

    state.loading = true;

    setConnection(false, "Connecting...");

    const list = $("templateList");

    if (list) {
      list.innerHTML =
        '<div class="empty-list">Connecting to backend...</div>';
    }

    try {
      const data = await apiRequest("getTemplates");

      const items = extractTemplates(data);

      state.templates = items.map(normalizeTemplate);

      setConnection(true, "Backend Connected");

      renderTemplateList();

      if (state.templates.length) {
        const existing = state.templates.find(
          item => item.id === state.activeId
        );

        selectTemplate(
          existing ? existing.id : state.templates[0].id
        );
      } else {
        createNewTemplate(false);
        renderTemplateList();
      }

    } catch (error) {
      console.error("[ONE ONLINE] Template Load Error:", error);

      setConnection(false, "Connection Failed");

      if (list) {
        list.innerHTML = `
          <div class="empty-list">
            Template loading failed.<br>
            ${escapeHTML(error.message)}
            <br><br>
            <button class="btn" id="retryLoadBtn">
              Try Again
            </button>
          </div>
        `;

        on("retryLoadBtn", "click", loadTemplates);
      }

      toast(error.message, true);

    } finally {
      state.loading = false;
    }
  }

  /* ==========================================
     TEMPLATE LIST
  ========================================== */

  function renderTemplateList() {
    const list = $("templateList");
    const searchInput = $("templateSearch");

    if (!list || !searchInput) return;

    const search = searchInput.value.trim().toLowerCase();

    const filtered = state.templates.filter(template => {
      return (
        template.name.toLowerCase().includes(search) ||
        template.category.toLowerCase().includes(search)
      );
    });

    if (!filtered.length) {
      list.innerHTML = `
        <div class="empty-list">
          No templates found.<br>
          Click + New to create a template.
        </div>
      `;
      return;
    }

    list.innerHTML = filtered.map(template => `
      <div class="template-item ${
        template.id === state.activeId ? "active" : ""
      }" data-id="${escapeHTML(template.id)}">

        <strong>${escapeHTML(template.name)}</strong>

        <span>
          ${escapeHTML(template.category)}
          ·
          ${template.active ? "Active" : "Inactive"}
        </span>

      </div>
    `).join("");

    list.querySelectorAll(".template-item").forEach(item => {
      item.addEventListener("click", () => {
        selectTemplate(item.dataset.id);
      });
    });
  }

  /* ==========================================
     EDITOR DATA
  ========================================== */

  function getEditorHTML() {
    if (state.activeTab === "source") {
      return $("htmlSource")?.value || "";
    }

    return $("visualEditor")?.innerHTML || "";
  }

  function getCurrentTemplate() {
    return {
      id: state.activeId,
      name: $("templateName")?.value.trim() || "",
      subject: $("templateSubject")?.value.trim() || "",
      category: $("templateCategory")?.value || "custom",
      html: getEditorHTML(),
      active: true
    };
  }

  function setEditorHTML(html) {
    const value = html || DEFAULT_HTML;

    const visual = $("visualEditor");
    const source = $("htmlSource");

    if (visual) visual.innerHTML = value;
    if (source) source.value = value;

    updatePreview();
  }

  function selectTemplate(id) {
    const template = state.templates.find(
      item => item.id === String(id)
    );

    if (!template) return;

    state.activeId = template.id;

    if ($("templateName")) {
      $("templateName").value = template.name;
    }

    if ($("templateSubject")) {
      $("templateSubject").value = template.subject;
    }

    if ($("templateCategory")) {
      $("templateCategory").value = template.category;
    }

    setEditorHTML(template.html);

    if ($("editorHeading")) {
      $("editorHeading").textContent = "Edit Email Template";
    }

    if ($("editorSubheading")) {
      $("editorSubheading").textContent =
        "Editing: " + template.name;
    }

    setSavingStatus("Template loaded");

    renderTemplateList();
  }

  function createNewTemplate(showMessage = true) {
    state.activeId = null;

    if ($("templateName")) $("templateName").value = "";
    if ($("templateSubject")) $("templateSubject").value = "";
    if ($("templateCategory")) $("templateCategory").value = "custom";

    setEditorHTML(DEFAULT_HTML);

    if ($("editorHeading")) {
      $("editorHeading").textContent = "Create Email Template";
    }

    if ($("editorSubheading")) {
      $("editorSubheading").textContent =
        "Create a new email template";
    }

    setSavingStatus("New template");

    switchTab("visual");
    renderTemplateList();

    if (showMessage) toast("New template ready.");
  }

  /* ==========================================
     SAVE TEMPLATE
  ========================================== */

  async function saveTemplate() {
    if (state.saving) return;

    const template = getCurrentTemplate();

    if (!template.name) {
      toast("Please enter a template name.", true);
      $("templateName")?.focus();
      return;
    }

    if (!template.subject) {
      toast("Please enter an email subject.", true);
      $("templateSubject")?.focus();
      return;
    }

    if (!template.html.trim()) {
      toast("Template HTML cannot be empty.", true);
      return;
    }

    state.saving = true;

    const button = $("saveBtn");

    if (button) {
      button.disabled = true;
      button.textContent = "Saving...";
    }

    setSavingStatus("Saving template...");

    try {
      const data = {
        id: template.id || "",
        name: template.name,
        templateName: template.name,
        subject: template.subject,
        category: template.category,
        html: template.html,
        body: template.html,
        isActive: true,
        active: true,
        status: "active"
      };

      const result = await apiRequest("saveTemplate", data);

      toast(result.message || "Template saved successfully.");

      setSavingStatus("Saved successfully");

      await reloadAfterSave(template);

    } catch (error) {
      console.error("[ONE ONLINE] Save Error:", error);

      setSavingStatus("Save failed");
      toast(error.message, true);

    } finally {
      state.saving = false;

      if (button) {
        button.disabled = false;
        button.textContent = "Save Template";
      }
    }
  }

  async function reloadAfterSave(previous) {
    try {
      const data = await apiRequest("getTemplates");

      state.templates = extractTemplates(data).map(normalizeTemplate);

      const matched = state.templates.find(item =>
        (
          previous.id &&
          item.id === previous.id
        ) ||
        (
          item.name === previous.name &&
          item.subject === previous.subject
        )
      );

      if (matched) {
        selectTemplate(matched.id);
      } else {
        renderTemplateList();

        if ($("editorHeading")) {
          $("editorHeading").textContent = "Template Saved";
        }

        if ($("editorSubheading")) {
          $("editorSubheading").textContent = previous.name;
        }
      }

    } catch (error) {
      console.warn("Template refresh failed:", error);
      renderTemplateList();
    }
  }

  /* ==========================================
     TABS
  ========================================== */

  function switchTab(tab) {
    state.activeTab = tab;

    document.querySelectorAll(".tab").forEach(button => {
      button.classList.toggle(
        "active",
        button.dataset.tab === tab
      );
    });

    const visualPanel = $("visualPanel");
    const sourcePanel = $("sourcePanel");
    const previewPanel = $("previewPanel");

    if (visualPanel) {
      visualPanel.style.display =
        tab === "visual" ? "block" : "none";
    }

    if (sourcePanel) {
      sourcePanel.style.display =
        tab === "source" ? "block" : "none";
    }

    if (previewPanel) {
      previewPanel.style.display =
        tab === "preview" ? "block" : "none";
    }

    if (tab === "source") {
      const visual = $("visualEditor");
      const source = $("htmlSource");

      if (visual && source) {
        source.value = visual.innerHTML;
      }
    }

    if (tab === "visual") {
      const visual = $("visualEditor");
      const source = $("htmlSource");

      if (visual && source) {
        visual.innerHTML = source.value;
      }
    }

    if (tab === "preview") {
      updatePreview();
    }
  }

  /* ==========================================
     LIVE PREVIEW
  ========================================== */

  function updatePreview() {
    const frame = $("previewFrame");
    if (!frame) return;

    const html = state.activeTab === "source"
      ? ($("htmlSource")?.value || "")
      : ($("visualEditor")?.innerHTML || "");

    const previewDocument = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <style>
          body {
            margin: 0;
            padding: 20px;
            background: #f1f3f6;
            font-family: Arial, sans-serif;
          }

          * {
            box-sizing: border-box;
          }

          img {
            max-width: 100%;
            height: auto;
          }

          table {
            max-width: 100%;
          }
        </style>
      </head>
      <body>
        ${html}
      </body>
      </html>
    `;

    frame.srcdoc = previewDocument;
  }

  /* ==========================================
     PLACEHOLDERS
  ========================================== */

  function renderPlaceholders() {
    const container = $("placeholderList");
    if (!container) return;

    container.innerHTML = placeholders.map(name => `
      <button
        class="placeholder"
        type="button"
        data-placeholder="${escapeHTML(name)}">
        {{${escapeHTML(name)}}}
      </button>
    `).join("");

    container.querySelectorAll(".placeholder").forEach(button => {
      button.addEventListener("click", () => {
        insertPlaceholder(button.dataset.placeholder);
      });
    });
  }

  function insertPlaceholder(name) {
    const text = "{{" + name + "}}";

    if (state.activeTab === "source") {
      const textarea = $("htmlSource");
      if (!textarea) return;

      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;

      textarea.value =
        textarea.value.slice(0, start) +
        text +
        textarea.value.slice(end);

      textarea.focus();

      const position = start + text.length;
      textarea.setSelectionRange(position, position);

      setSavingStatus("Unsaved changes");
      return;
    }

    switchTab("visual");

    const editor = $("visualEditor");
    if (!editor) return;

    editor.focus();

    const selection = window.getSelection();

    if (selection && selection.rangeCount) {
      const range = selection.getRangeAt(0);

      if (editor.contains(range.commonAncestorContainer)) {
        range.deleteContents();

        range.insertNode(
          document.createTextNode(text)
        );

        range.collapse(false);

        selection.removeAllRanges();
        selection.addRange(range);

      } else {
        editor.appendChild(document.createTextNode(text));
      }

    } else {
      editor.appendChild(document.createTextNode(text));
    }

    updatePreview();
    setSavingStatus("Unsaved changes");
  }

  /* ==========================================
     VISUAL EDITOR TOOLS
  ========================================== */

  function runCommand(command) {
    switchTab("visual");

    const editor = $("visualEditor");
    if (!editor) return;

    editor.focus();

    document.execCommand(command, false, null);

    updatePreview();
    setSavingStatus("Unsaved changes");
  }

  function insertLink() {
    const url = prompt("Enter link URL:");

    if (!url) return;

    if (!/^https?:\/\//i.test(url)) {
      toast("Please enter a valid HTTP or HTTPS URL.", true);
      return;
    }

    switchTab("visual");

    const editor = $("visualEditor");
    if (!editor) return;

    editor.focus();

    document.execCommand("createLink", false, url);

    updatePreview();
    setSavingStatus("Unsaved changes");
  }

  function insertHeading() {
    runCommand("formatBlock");
  }

  function insertParagraph() {
    switchTab("visual");

    const editor = $("visualEditor");
    if (!editor) return;

    editor.focus();

    document.execCommand("formatBlock", false, "p");

    updatePreview();
  }

  /* ==========================================
     SAFE EVENT BINDING
  ========================================== */

  function bindEvents() {

    on("newTemplateBtn", "click", () => {
      createNewTemplate(true);
    });

    on("saveBtn", "click", saveTemplate);

    on("refreshBtn", "click", () => {
      state.activeId = null;
      loadTemplates();
    });

    on("previewBtn", "click", () => {
      if (state.activeTab === "source") {
        const visual = $("visualEditor");
        const source = $("htmlSource");

        if (visual && source) {
          visual.innerHTML = source.value;
        }
      }

      switchTab("preview");
    });

    on("templateSearch", "input", renderTemplateList);

    document.querySelectorAll(".tab").forEach(button => {
      button.addEventListener("click", () => {
        const target = button.dataset.tab;

        if (
          state.activeTab === "source" &&
          target !== "source"
        ) {
          const visual = $("visualEditor");
          const source = $("htmlSource");

          if (visual && source) {
            visual.innerHTML = source.value;
          }
        }

        if (
          state.activeTab === "visual" &&
          target === "source"
        ) {
          const visual = $("visualEditor");
          const source = $("htmlSource");

          if (visual && source) {
            source.value = visual.innerHTML;
          }
        }

        switchTab(target);
      });
    });

    document.querySelectorAll("[data-command]").forEach(button => {
      button.addEventListener("click", () => {
        runCommand(button.dataset.command);
      });
    });

    on("linkBtn", "click", insertLink);
    on("headingBtn", "click", insertHeading);
    on("paragraphBtn", "click", insertParagraph);

    on("undoBtn", "click", () => {
      runCommand("undo");
    });

    on("redoBtn", "click", () => {
      runCommand("redo");
    });

    on("visualEditor", "input", () => {
      const visual = $("visualEditor");
      const source = $("htmlSource");

      if (visual && source) {
        source.value = visual.innerHTML;
      }

      setSavingStatus("Unsaved changes");
    });

    on("htmlSource", "input", () => {
      setSavingStatus("Unsaved changes");
    });

    on("templateName", "input", () => {
      setSavingStatus("Unsaved changes");
    });

    on("templateSubject", "input", () => {
      setSavingStatus("Unsaved changes");
    });

    on("templateCategory", "change", () => {
      setSavingStatus("Unsaved changes");
    });
  }

  /* ==========================================
     INITIALIZATION
  ========================================== */

  function init() {
    if (document.documentElement.dataset.templateStudioInit === "yes") {
      return;
    }

    document.documentElement.dataset.templateStudioInit = "yes";

    console.log("ONE ONLINE Email Template Studio v1.1");

    bindEvents();
    renderPlaceholders();
    loadTemplates();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }

})();
