"use strict";

/* ==========================================
   ONE ONLINE — EMAIL TEMPLATE STUDIO
   Version: 1.0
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

    <p style="margin-top:25px;">Best Regards,<br><b>ONE ONLINE Support Team</b></p>
  </div>

  <div style="background:#f3f5f8;padding:15px;text-align:center;font-size:12px;color:#777;">
    ONE ONLINE | Customer Support
  </div>
</div>`;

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
    $("connectionDot").style.background =
      connected ? "#22c993" : "#ff647c";

    $("connectionText").textContent = message;
  }

  function setSavingStatus(message) {
    $("saveStatus").textContent = message;
  }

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

    const result = await response.json();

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

  async function loadTemplates() {
    if (state.loading) return;

    state.loading = true;
    setConnection(false, "Loading...");

    $("templateList").innerHTML =
      '<div class="empty-list">Loading templates...</div>';

    try {
      const data = await apiRequest("getTemplates");
      const items = extractTemplates(data);

      state.templates = items.map(normalizeTemplate);

      renderTemplateList();

      setConnection(true, "Backend Connected");

      if (state.templates.length && !state.activeId) {
        selectTemplate(state.templates[0].id);
      } else if (!state.templates.length) {
        createNewTemplate(false);
      }

    } catch (error) {
      console.error("Template Load Error:", error);

      setConnection(false, "Connection Failed");

      $("templateList").innerHTML = `
        <div class="empty-list">
          Template load failed.<br>
          ${escapeHTML(error.message)}
          <br><br>
          <button class="btn" id="retryLoadBtn">Try Again</button>
        </div>
      `;

      $("retryLoadBtn")?.addEventListener("click", loadTemplates);

      toast(error.message, true);

    } finally {
      state.loading = false;
    }
  }

  function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, (char) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    })[char]);
  }

  function renderTemplateList() {
    const list = $("templateList");
    const search = $("templateSearch").value.trim().toLowerCase();

    const filtered = state.templates.filter((template) => {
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

    list.innerHTML = filtered.map((template) => `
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

    list.querySelectorAll(".template-item").forEach((item) => {
      item.addEventListener("click", () => {
        selectTemplate(item.dataset.id);
      });
    });
  }

  function getCurrentTemplate() {
    return {
      id: state.activeId,
      name: $("templateName").value.trim(),
      subject: $("templateSubject").value.trim(),
      category: $("templateCategory").value,
      html: getEditorHTML(),
      active: true
    };
  }

  function getEditorHTML() {
    if (state.activeTab === "source") {
      return $("htmlSource").value;
    }

    return $("visualEditor").innerHTML;
  }

  function setEditorHTML(html) {
    const value = html || DEFAULT_HTML;

    $("visualEditor").innerHTML = value;
    $("htmlSource").value = value;

    updatePreview();
  }

  function selectTemplate(id) {
    const template = state.templates.find(
      (item) => item.id === String(id)
    );

    if (!template) return;

    state.activeId = template.id;

    $("templateName").value = template.name;
    $("templateSubject").value = template.subject;
    $("templateCategory").value = template.category;

    setEditorHTML(template.html);

    $("editorHeading").textContent = "Edit Email Template";
    $("editorSubheading").textContent =
      "Editing: " + template.name;

    setSavingStatus("Template loaded");

    renderTemplateList();
  }

  function createNewTemplate(showMessage = true) {
    state.activeId = null;

    $("templateName").value = "";
    $("templateSubject").value = "";
    $("templateCategory").value = "custom";

    setEditorHTML(DEFAULT_HTML);

    $("editorHeading").textContent = "Create Email Template";
    $("editorSubheading").textContent =
      "Create a new email template";

    setSavingStatus("New template");

    renderTemplateList();

    switchTab("visual");

    if (showMessage) toast("New template ready.");
  }

  async function saveTemplate() {
    if (state.saving) return;

    const template = getCurrentTemplate();

    if (!template.name) {
      toast("Please enter a template name.", true);
      $("templateName").focus();
      return;
    }

    if (!template.subject) {
      toast("Please enter an email subject.", true);
      $("templateSubject").focus();
      return;
    }

    if (!template.html.trim()) {
      toast("Template HTML cannot be empty.", true);
      return;
    }

    state.saving = true;

    const button = $("saveBtn");
    button.disabled = true;
    button.textContent = "Saving...";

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
      console.error("Template Save Error:", error);
      setSavingStatus("Save failed");
      toast(error.message, true);

    } finally {
      state.saving = false;
      button.disabled = false;
      button.textContent = "Save Template";
    }
  }

  async function reloadAfterSave(previous) {
    const previousName = previous.name;

    try {
      const data = await apiRequest("getTemplates");
      const items = extractTemplates(data);

      state.templates = items.map(normalizeTemplate);

      const matched = state.templates.find((item) =>
        item.id === previous.id ||
        (
          item.name === previousName &&
          item.subject === previous.subject
        )
      );

      if (matched) {
        selectTemplate(matched.id);
      } else {
        renderTemplateList();
        $("editorHeading").textContent = "Template Saved";
        $("editorSubheading").textContent = previousName;
      }

    } catch (error) {
      console.warn("Template refresh failed:", error);
      renderTemplateList();
    }
  }

  function switchTab(tab) {
    state.activeTab = tab;

    document.querySelectorAll(".tab").forEach((button) => {
      button.classList.toggle(
        "active",
        button.dataset.tab === tab
      );
    });

    $("visualPanel").style.display =
      tab === "visual" ? "block" : "none";

    $("sourcePanel").style.display =
      tab === "source" ? "block" : "none";

    $("previewPanel").style.display =
      tab === "preview" ? "block" : "none";

    if (tab === "source") {
      $("htmlSource").value = $("visualEditor").innerHTML;
    }

    if (tab === "visual") {
      $("visualEditor").innerHTML = $("htmlSource").value;
    }

    if (tab === "preview") {
      updatePreview();
    }
  }

  function updatePreview() {
    const html = state.activeTab === "source"
      ? $("htmlSource").value
      : $("visualEditor").innerHTML;

    const previewDocument = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <style>
          body{
            margin:0;
            padding:20px;
            background:#f1f3f6;
            font-family:Arial,sans-serif;
          }
          *{box-sizing:border-box}
          img{max-width:100%;height:auto}
          table{max-width:100%}
        </style>
      </head>
      <body>${html}</body>
      </html>
    `;

    $("previewFrame").srcdoc = previewDocument;
  }

  function renderPlaceholders() {
    $("placeholderList").innerHTML = placeholders.map((name) => `
      <button class="placeholder"
              type="button"
              data-placeholder="${escapeHTML(name)}">
        {{${escapeHTML(name)}}}
      </button>
    `).join("");

    $("placeholderList")
      .querySelectorAll(".placeholder")
      .forEach((button) => {
        button.addEventListener("click", () => {
          insertPlaceholder(button.dataset.placeholder);
        });
      });
  }

  function insertPlaceholder(name) {
    const text = "{{" + name + "}}";

    if (state.activeTab === "source") {
      const textarea = $("htmlSource");

      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;

      textarea.value =
        textarea.value.slice(0, start) +
        text +
        textarea.value.slice(end);

      textarea.focus();

      const position = start + text.length;
      textarea.setSelectionRange(position, position);

      return;
    }

    switchTab("visual");

    const editor = $("visualEditor");
    editor.focus();

    const selection = window.getSelection();

    if (selection && selection.rangeCount) {
      const range = selection.getRangeAt(0);

      if (editor.contains(range.commonAncestorContainer)) {
        range.deleteContents();
        range.insertNode(document.createTextNode(text));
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
  }

  function runCommand(command) {
    switchTab("visual");
    $("visualEditor").focus();

    document.execCommand(command, false, null);

    updatePreview();
  }

  function insertLink() {
    const url = prompt("Enter link URL:");

    if (!url) return;

    if (!/^https?:\/\//i.test(url)) {
      toast("Please enter a valid HTTP or HTTPS URL.", true);
      return;
    }

    switchTab("visual");
    $("visualEditor").focus();

    document.execCommand("createLink", false, url);

    updatePreview();
  }

  function insertHeading() {
    switchTab("visual");
    $("visualEditor").focus();

    document.execCommand("formatBlock", false, "h2");

    updatePreview();
  }

  function insertParagraph() {
    switchTab("visual");
    $("visualEditor").focus();

    document.execCommand("formatBlock", false, "p");

    updatePreview();
  }

  function bindEvents() {
    $("newTemplateBtn").addEventListener("click", () => {
      createNewTemplate(true);
    });

    $("saveBtn").addEventListener("click", saveTemplate);

    $("refreshBtn").addEventListener("click", () => {
      state.activeId = null;
      loadTemplates();
    });

    $("previewBtn").addEventListener("click", () => {
      if (state.activeTab === "source") {
        $("visualEditor").innerHTML = $("htmlSource").value;
      }

      switchTab("preview");
    });

    $("templateSearch").addEventListener("input", renderTemplateList);

    document.querySelectorAll(".tab").forEach((button) => {
      button.addEventListener("click", () => {
        const target = button.dataset.tab;

        if (state.activeTab === "source" && target !== "source") {
          $("visualEditor").innerHTML = $("htmlSource").value;
        }

        if (state.activeTab === "visual" && target === "source") {
          $("htmlSource").value = $("visualEditor").innerHTML;
        }

        switchTab(target);
      });
    });

    document.querySelectorAll("[data-command]").forEach((button) => {
      button.addEventListener("click", () => {
        runCommand(button.dataset.command);
      });
    });

    $("linkBtn").addEventListener("click", insertLink);
    $("headingBtn").addEventListener("click", insertHeading);
    $("paragraphBtn").addEventListener("click", insertParagraph);

    $("undoBtn").addEventListener("click", () => {
      runCommand("undo");
    });

    $("redoBtn").addEventListener("click", () => {
      runCommand("redo");
    });

    $("visualEditor").addEventListener("input", () => {
      $("htmlSource").value = $("visualEditor").innerHTML;
      setSavingStatus("Unsaved changes");
    });

    $("htmlSource").addEventListener("input", () => {
      setSavingStatus("Unsaved changes");
    });

    $("templateName").addEventListener("input", () => {
      setSavingStatus("Unsaved changes");
    });

    $("templateSubject").addEventListener("input", () => {
      setSavingStatus("Unsaved changes");
    });

    $("templateCategory").addEventListener("change", () => {
      setSavingStatus("Unsaved changes");
    });
  }

  function init() {
    bindEvents();
    renderPlaceholders();
    loadTemplates();
  }

  document.addEventListener("DOMContentLoaded", init);

})();
