(function () {
"use strict";

/* ==========================================
   ONE ONLINE — EMAIL TEMPLATE STUDIO
   File: email/email-template.js
   Version: 1.0 FINAL
========================================== */

const THEME_KEY = "one_online_theme";

/* ==========================================
   API CONFIGURATION
========================================== */

function getApiUrl() {
    try {
        return (
            (window.parent &&
             window.parent !== window &&
             window.parent.ONE_ONLINE_EMAIL_API_URL) ||
            window.ONE_ONLINE_EMAIL_API_URL ||
            ""
        );
    } catch (error) {
        return window.ONE_ONLINE_EMAIL_API_URL || "";
    }
}

/* ==========================================
   PORTAL AUTHENTICATION
========================================== */

async function getPortalAccessToken() {
    try {
        if (
            window.parent &&
            window.parent !== window &&
            window.parent.oneOnlineAuth &&
            typeof window.parent.oneOnlineAuth.getAccessToken === "function"
        ) {
            return await window.parent.oneOnlineAuth.getAccessToken();
        }
    } catch (error) {}

    throw new Error(
        "Portal login session পাওয়া যাচ্ছে না। Portal থেকে Email Template পেজটি খুলুন।"
    );
}

/* ==========================================
   API REQUEST
========================================== */

async function apiCall(action, data = {}) {
    const API_URL = getApiUrl();

    if (!API_URL) {
        throw new Error(
            "ONE ONLINE Email Backend URL configure করা হয়নি।"
        );
    }

    const accessToken = await getPortalAccessToken();

    const response = await fetch(API_URL, {
        method: "POST",
        redirect: "follow",
        headers: {
            "Content-Type": "text/plain;charset=utf-8"
        },
        body: JSON.stringify({
            action: action,
            data: data,
            accessToken: accessToken
        })
    });

    let result;

    try {
        result = await response.json();
    } catch (error) {
        throw new Error(
            "Backend থেকে valid JSON response পাওয়া যায়নি।"
        );
    }

    if (
        !result ||
        !(result.ok === true || result.success === true)
    ) {
        throw new Error(
            (result && (result.error || result.message)) ||
            "Backend request failed."
        );
    }

    return (
        result.data &&
        typeof result.data === "object"
    ) ? result.data : result;
}

/* ==========================================
   ELEMENT HELPERS
========================================== */

const $ = (selector, parent = document) =>
    parent.querySelector(selector);

const $$ = (selector, parent = document) =>
    [...parent.querySelectorAll(selector)];

function showToast(message, type = "success") {
    let toast = $("#toast");

    if (!toast) {
        toast = document.createElement("div");
        toast.id = "toast";
        toast.className = "toast";
        document.body.appendChild(toast);
    }

    toast.textContent = message;
    toast.className = "toast show " + type;

    clearTimeout(toast._timer);

    toast._timer = setTimeout(() => {
        toast.classList.remove("show");
    }, 3500);
}

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[char]);
}

function safeText(value) {
    return String(value ?? "").trim();
}

function setText(selector, value) {
    const element = $(selector);
    if (element) element.textContent = value ?? "";
}

/* ==========================================
   TEMPLATE PLACEHOLDERS
========================================== */

const placeholderData = {
    customerName: "Masum",
    phone: "01700000000",
    email: "customer@gmail.com",
    ipAddress: "192.168.1.100",
    area: "Chattogram",
    address: "Customer Address",
    packageName: "50 MBPS",
    billAmount: "1000",
    billingDate: "27 Dec 2026",
    dueDate: "27 Dec 2026",
    dueAmount: "300",
    paymentAmount: "1000",
    totalPayable: "1300",
    paymentDate: "27 Dec 2026",
    transactionId: "TXN123456",
    serviceArea: "Chattogram",
    paymentMethod: "Cash"
};

function replacePlaceholders(html, data = placeholderData) {
    let output = String(html || "");

    Object.keys(data).forEach(key => {
        const value = data[key] ?? "";
        const regex = new RegExp(
            "\\{\\{\\s*" + key + "\\s*\\}\\}",
            "gi"
        );

        output = output.replace(regex, String(value));
    });

    return output;
}

/* ==========================================
   DEFAULT TEMPLATES
========================================== */

const defaults = {
    reminder: {
        id: "reminder",
        name: "Due Reminder",
        subject: "Payment Reminder - {{customerName}}",
        html: `
            <div style="font-family:Arial,sans-serif;padding:25px;color:#222">
                <h2 style="color:#2563eb">ONE ONLINE</h2>
                <h3>Payment Reminder</h3>
                <p>Dear {{customerName}},</p>
                <p>Your internet bill payment is pending.</p>
                <p><strong>Customer:</strong> {{customerName}}</p>
                <p><strong>Package:</strong> {{packageName}}</p>
                <p><strong>Bill Amount:</strong> ৳{{billAmount}}</p>
                <p><strong>Due Amount:</strong> ৳{{dueAmount}}</p>
                <h3>Total Payable: ৳{{totalPayable}}</h3>
                <p>Please complete your payment.</p>
                <p>Thank you,<br>ONE ONLINE Support Team</p>
            </div>
        `
    },

    payment: {
        id: "payment",
        name: "Payment Confirmation",
        subject: "Payment Received - {{customerName}}",
        html: `
            <div style="font-family:Arial,sans-serif;padding:25px;color:#222">
                <h2 style="color:#16a34a">ONE ONLINE</h2>
                <h3>Payment Confirmation</h3>
                <p>Dear {{customerName}},</p>
                <p>We have successfully received your payment.</p>
                <p><strong>Payment Amount:</strong> ৳{{paymentAmount}}</p>
                <p><strong>Payment Date:</strong> {{paymentDate}}</p>
                <p><strong>Transaction ID:</strong> {{transactionId}}</p>
                <p><strong>Payment Method:</strong> {{paymentMethod}}</p>
                <p>Thank you for choosing ONE ONLINE.</p>
                <p>ONE ONLINE Support Team</p>
            </div>
        `
    },

    newline: {
        id: "newline",
        name: "Welcome Email",
        subject: "Welcome to ONE ONLINE, {{customerName}}",
        html: `
            <div style="font-family:Arial,sans-serif;padding:25px;color:#222">
                <h2 style="color:#2563eb">ONE ONLINE</h2>
                <h3>Welcome!</h3>
                <p>Dear {{customerName}},</p>
                <p>Welcome to ONE ONLINE Internet Service.</p>
                <p>Your connection information:</p>
                <p><strong>Customer Name:</strong> {{customerName}}</p>
                <p><strong>Phone:</strong> {{phone}}</p>
                <p><strong>IP Address:</strong> {{ipAddress}}</p>
                <p><strong>Package:</strong> {{packageName}}</p>
                <p><strong>Area:</strong> {{area}}</p>
                <p>Thank you for being with us.</p>
                <p>ONE ONLINE Support Team</p>
            </div>
        `
    }
};

/* ==========================================
   APPLICATION STATE
========================================== */

let templates = {};
let activeTemplateId = "";
let currentMode = "visual";
let isLoading = false;
let isSaving = false;
let editorInitialized = false;

/* ==========================================
   TEMPLATE TYPE
========================================== */

function templateTypeFor(id) {
    const key = String(id || "").toUpperCase();

    if (id === "reminder" || key === "TPL_DUE") {
        return "due";
    }

    if (id === "payment" || key === "TPL_PAYMENT") {
        return "payment";
    }

    if (id === "newline" || key === "TPL_NEW") {
        return "welcome";
    }

    return "custom";
}

/* ==========================================
   SAVE TEMPLATE TO BACKEND
========================================== */

async function saveRemoteTemplate(id, template) {
    return apiCall("saveTemplate", {
        id: id,
        name: template.name,
        subject: template.subject || "",
        body: template.html || "",
        type: templateTypeFor(id),
        status: "active"
    });
}

/* ==========================================
   LOAD TEMPLATES FROM BACKEND
========================================== */

async function loadRemoteTemplates() {
    const result = await apiCall("getTemplates", {});

    let remote = Array.isArray(result.templates)
        ? result.templates
        : [];

    if (remote.length === 0) {
        for (const id of Object.keys(defaults)) {
            await saveRemoteTemplate(id, defaults[id]);
        }

        const refreshed = await apiCall("getTemplates", {});

        remote = Array.isArray(refreshed.templates)
            ? refreshed.templates
            : [];
    }

    const synced = {};

    remote.forEach(item => {
        const id = String(
            item.id ||
            item.templateId ||
            ""
        ).trim();

        if (!id) return;

        synced[id] = {
            id: id,
            name: item.name || "Untitled Template",
            subject: item.subject || "",
            html: item.body || item.html || "",
            type: item.type || "custom",
            status: item.status || "active"
        };
    });

    return synced;
}

/* ==========================================
   TEMPLATE LIST
========================================== */

function getTemplateListElement() {
    return (
        $("#templateList") ||
        $("#templatesList") ||
        $(".template-list") ||
        $(".templates-list")
    );
}

function renderTemplateList() {
    const container = getTemplateListElement();

    if (!container) return;

    const entries = Object.values(templates);

    if (!entries.length) {
        container.innerHTML = `
            <div class="empty-state">
                No templates available.
            </div>
        `;
        return;
    }

    container.innerHTML = entries.map(template => {
        const selected =
            String(template.id) === String(activeTemplateId);

        return `
            <button
                type="button"
                class="template-item ${selected ? "active" : ""}"
                data-template-id="${escapeHTML(template.id)}"
            >
                <span class="template-item-icon">
                    <i class="fa-regular fa-envelope"></i>
                </span>

                <span class="template-item-info">
                    <strong>${escapeHTML(template.name)}</strong>
                    <small>${escapeHTML(template.subject)}</small>
                </span>

                <span class="template-item-arrow">
                    <i class="fa-solid fa-chevron-right"></i>
                </span>
            </button>
        `;
    }).join("");

    $$(".template-item", container).forEach(button => {
        button.addEventListener("click", () => {
            const id = button.dataset.templateId;
            selectTemplate(id);
        });
    });
}

/* ==========================================
   EDITOR ELEMENTS
========================================== */

function getNameInput() {
    return (
        $("#templateName") ||
        $("#templateTitle") ||
        $('[name="templateName"]')
    );
}

function getSubjectInput() {
    return (
        $("#templateSubject") ||
        $("#subject") ||
        $('[name="subject"]')
    );
}

function getHtmlInput() {
    return (
        $("#htmlEditor") ||
        $("#htmlCode") ||
        $("#sourceEditor") ||
        $("textarea[name='html']")
    );
}

function getVisualEditor() {
    return (
        $("#visualEditor") ||
        $("#emailEditor") ||
        $("#editorCanvas") ||
        $(".visual-editor")
    );
}

function getPreviewFrame() {
    return (
        $("#previewFrame") ||
        $("#emailPreview") ||
        $("iframe.preview-frame")
    );
}

/* ==========================================
   READ CURRENT TEMPLATE
========================================== */

function readEditorTemplate() {
    const nameInput = getNameInput();
    const subjectInput = getSubjectInput();
    const htmlInput = getHtmlInput();
    const visualEditor = getVisualEditor();

    let html = "";

    if (currentMode === "source" && htmlInput) {
        html = htmlInput.value;
    } else if (visualEditor) {
        html = visualEditor.innerHTML;
    } else if (htmlInput) {
        html = htmlInput.value;
    }

    return {
        id: activeTemplateId,
        name: nameInput ? safeText(nameInput.value) : "",
        subject: subjectInput ? safeText(subjectInput.value) : "",
        html: html
    };
}

/* ==========================================
   WRITE TEMPLATE TO EDITOR
========================================== */

function writeEditorTemplate(template) {
    if (!template) return;

    const nameInput = getNameInput();
    const subjectInput = getSubjectInput();
    const htmlInput = getHtmlInput();
    const visualEditor = getVisualEditor();

    if (nameInput) {
        nameInput.value = template.name || "";
    }

    if (subjectInput) {
        subjectInput.value = template.subject || "";
    }

    if (htmlInput) {
        htmlInput.value = template.html || "";
    }

    if (visualEditor) {
        visualEditor.innerHTML = template.html || "";
    }

    updatePreview();
    updateCharacterCount();
}

/* ==========================================
   SAVE CURRENT EDITOR STATE
========================================== */

function storeCurrentEditor() {
    if (!activeTemplateId) return;

    const data = readEditorTemplate();

    if (!data.name) return;

    templates[activeTemplateId] = {
        ...templates[activeTemplateId],
        ...data
    };
}

/* ==========================================
   SELECT TEMPLATE
========================================== */

function selectTemplate(id) {
    if (!templates[id]) return;

    storeCurrentEditor();

    activeTemplateId = id;

    writeEditorTemplate(templates[id]);

    renderTemplateList();

    updateActiveTemplateLabel();
}

/* ==========================================
   ACTIVE TEMPLATE LABEL
========================================== */

function updateActiveTemplateLabel() {
    const template = templates[activeTemplateId];

    if (!template) return;

    setText("#activeTemplateName", template.name);
    setText("#currentTemplateName", template.name);
}

/* ==========================================
   CREATE NEW TEMPLATE
========================================== */

function createNewTemplate() {
    storeCurrentEditor();

    const id = "custom_" + Date.now();

    const template = {
        id: id,
        name: "New Template",
        subject: "",
        html: `
            <div style="font-family:Arial,sans-serif;padding:25px">
                <h2>ONE ONLINE</h2>
                <p>Hello {{customerName}},</p>
                <p>Write your email content here.</p>
                <p>ONE ONLINE Support Team</p>
            </div>
        `,
        type: "custom",
        status: "active"
    };

    templates[id] = template;

    activeTemplateId = id;

    writeEditorTemplate(template);

    renderTemplateList();

    updateActiveTemplateLabel();

    showToast("New template তৈরি হয়েছে। Save চাপুন।");
}

/* ==========================================
   DELETE TEMPLATE
========================================== */

function deleteCurrentTemplate() {
    if (!activeTemplateId) return;

    const id = activeTemplateId;

    if (
        id === "reminder" ||
        id === "payment" ||
        id === "newline" ||
        id.toUpperCase() === "TPL_DUE" ||
        id.toUpperCase() === "TPL_PAYMENT" ||
        id.toUpperCase() === "TPL_NEW"
    ) {
        showToast(
            "Default template delete করা যাবে না।",
            "error"
        );
        return;
    }

    const confirmed = window.confirm(
        "এই template টি delete করতে চান?"
    );

    if (!confirmed) return;

    /*
       Backend-এর deleteTemplate action নিশ্চিতভাবে
       যুক্ত না থাকায় এখানে delete request পাঠানো হচ্ছে না।
    */

    showToast(
        "Custom template delete action এখনো backend-এ যুক্ত নেই। ভুলভাবে delete request পাঠানো হয়নি।",
        "error"
    );
}

/* ==========================================
   SAVE ALL TEMPLATES
========================================== */

async function saveAllTemplates() {
    if (isSaving) return;

    storeCurrentEditor();

    const entries = Object.values(templates);

    if (!entries.length) {
        showToast("কোনো template পাওয়া যায়নি।", "error");
        return;
    }

    isSaving = true;

    const saveButton = (
        $("#saveTemplateBtn") ||
        $("#saveAllBtn") ||
        $("#saveBtn")
    );

    const originalText = saveButton
        ? saveButton.innerHTML
        : "";

    if (saveButton) {
        saveButton.disabled = true;
        saveButton.innerHTML =
            '<i class="fa-solid fa-spinner fa-spin"></i> Saving...';
    }

    try {
        for (const template of entries) {
            if (!template.name) {
                throw new Error(
                    "প্রতিটি template-এর নাম দিতে হবে।"
                );
            }

            await saveRemoteTemplate(
                template.id,
                template
            );
        }

        showToast("সব template সফলভাবে Save হয়েছে।");

        await refreshTemplatesFromBackend(false);

    } catch (error) {
        console.error("Template save error:", error);

        showToast(
            error.message || "Template save করা যায়নি।",
            "error"
        );

    } finally {
        isSaving = false;

        if (saveButton) {
            saveButton.disabled = false;
            saveButton.innerHTML = originalText || "Save";
        }
    }
}

/* ==========================================
   REFRESH TEMPLATES
========================================== */

async function refreshTemplatesFromBackend(showMessage = true) {
    if (isLoading) return;

    isLoading = true;

    try {
        const remote = await loadRemoteTemplates();

        if (Object.keys(remote).length) {
            templates = remote;

            if (!templates[activeTemplateId]) {
                activeTemplateId =
                    Object.keys(templates)[0];
            }

            renderTemplateList();

            if (activeTemplateId) {
                writeEditorTemplate(
                    templates[activeTemplateId]
                );
            }

            updateActiveTemplateLabel();
        }

        if (showMessage) {
            showToast("Templates refresh হয়েছে।");
        }

    } catch (error) {
        console.error("Template load error:", error);

        if (showMessage) {
            showToast(
                error.message || "Template load করা যায়নি।",
                "error"
            );
        }

    } finally {
        isLoading = false;
    }
}

/* ==========================================
   PREVIEW
========================================== */

function updatePreview() {
    const frame = getPreviewFrame();

    if (!frame) return;

    const data = readEditorTemplate();

    const previewHTML = replacePlaceholders(
        data.html || ""
    );

    const documentHTML = `
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="UTF-8">
            <meta name="viewport" content="width=device-width,initial-scale=1">
            <style>
                * {
                    box-sizing: border-box;
                }

                body {
                    margin: 0;
                    padding: 18px;
                    background: #ffffff;
                    color: #222222;
                    font-family: Arial, sans-serif;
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
            ${previewHTML}
        </body>
        </html>
    `;

    frame.srcdoc = documentHTML;
}

/* ==========================================
   PREVIEW BUTTON
========================================== */

function openPreview() {
    storeCurrentEditor();
    updatePreview();

    const previewSection = (
        $("#previewSection") ||
        $(".preview-section") ||
        $("#previewPanel")
    );

    if (previewSection) {
        previewSection.classList.add("active");
        previewSection.scrollIntoView({
            behavior: "smooth",
            block: "nearest"
        });
    }
}

/* ==========================================
   VISUAL / SOURCE MODE
========================================== */

function setEditorMode(mode) {
    storeCurrentEditor();

    currentMode = mode;

    const visualEditor = getVisualEditor();
    const htmlInput = getHtmlInput();

    const visualButton = (
        $("#visualModeBtn") ||
        $('[data-mode="visual"]')
    );

    const sourceButton = (
        $("#sourceModeBtn") ||
        $('[data-mode="source"]')
    );

    if (mode === "source") {
        if (visualEditor && htmlInput) {
            htmlInput.value = visualEditor.innerHTML;
        }

        if (visualEditor) {
            visualEditor.style.display = "none";
        }

        if (htmlInput) {
            htmlInput.style.display = "block";
        }

        if (visualButton) {
            visualButton.classList.remove("active");
        }

        if (sourceButton) {
            sourceButton.classList.add("active");
        }

    } else {
        if (visualEditor && htmlInput) {
            visualEditor.innerHTML = htmlInput.value;
        }

        if (visualEditor) {
            visualEditor.style.display = "block";
        }

        if (htmlInput) {
            htmlInput.style.display = "none";
        }

        if (sourceButton) {
            sourceButton.classList.remove("active");
        }

        if (visualButton) {
            visualButton.classList.add("active");
        }
    }

    updatePreview();
}

/* ==========================================
   INSERT HTML BLOCK
========================================== */

function insertHTMLBlock(html) {
    const visualEditor = getVisualEditor();
    const htmlInput = getHtmlInput();

    if (currentMode === "source" && htmlInput) {
        const start = htmlInput.selectionStart;
        const end = htmlInput.selectionEnd;

        htmlInput.value =
            htmlInput.value.substring(0, start) +
            html +
            htmlInput.value.substring(end);

        htmlInput.focus();

    } else if (visualEditor) {
        visualEditor.focus();

        document.execCommand(
            "insertHTML",
            false,
            html
        );
    }

    storeCurrentEditor();
    updatePreview();
}

/* ==========================================
   INSERT PLACEHOLDER
========================================== */

function insertPlaceholder(name) {
    const placeholder = "{{" + name + "}}";

    const htmlInput = getHtmlInput();
    const visualEditor = getVisualEditor();

    if (currentMode === "source" && htmlInput) {
        const start = htmlInput.selectionStart;
        const end = htmlInput.selectionEnd;

        htmlInput.value =
            htmlInput.value.substring(0, start) +
            placeholder +
            htmlInput.value.substring(end);

        htmlInput.focus();

        const position = start + placeholder.length;

        htmlInput.setSelectionRange(
            position,
            position
        );

    } else if (visualEditor) {
        visualEditor.focus();

        document.execCommand(
            "insertText",
            false,
            placeholder
        );
    }

    storeCurrentEditor();
    updatePreview();

    showToast("Placeholder insert হয়েছে।");
}

/* ==========================================
   DRAG & DROP BLOCKS
========================================== */

function initializeDragDrop() {
    const blocks = $$("[data-block]");

    blocks.forEach(block => {
        block.setAttribute("draggable", "true");

        block.addEventListener("dragstart", event => {
            const html =
                block.dataset.html ||
                block.dataset.block ||
                block.innerHTML;

            event.dataTransfer.setData(
                "text/html",
                html
            );
        });
    });

    const editor = getVisualEditor();

    if (!editor) return;

    editor.addEventListener("dragover", event => {
        event.preventDefault();
        editor.classList.add("drag-over");
    });

    editor.addEventListener("dragleave", () => {
        editor.classList.remove("drag-over");
    });

    editor.addEventListener("drop", event => {
        event.preventDefault();

        editor.classList.remove("drag-over");

        const html = event.dataTransfer.getData("text/html");

        if (html) {
            insertHTMLBlock(html);
        }
    });
}

/* ==========================================
   CHARACTER COUNT
========================================== */

function updateCharacterCount() {
    const data = readEditorTemplate();

    const counter = (
        $("#htmlCharCount") ||
        $("#characterCount") ||
        $("#charCount")
    );

    if (counter) {
        counter.textContent =
            (data.html || "").length + " characters";
    }
}

/* ==========================================
   THEME
========================================== */

function applyTheme(theme) {
    const isLight = theme === "light";

    document.documentElement.dataset.theme =
        isLight ? "light" : "dark";

    document.body.classList.toggle(
        "light",
        isLight
    );

    document.body.classList.toggle(
        "dark",
        !isLight
    );

    const themeIcon = $("#themeToggle i");

    if (themeIcon) {
        themeIcon.className = isLight
            ? "fa-solid fa-moon"
            : "fa-solid fa-sun";
    }
}

function getCurrentTheme() {
    try {
        if (
            window.parent &&
            window.parent !== window
        ) {
            const parentTheme =
                window.parent.document.documentElement.dataset.theme;

            if (parentTheme === "light" || parentTheme === "dark") {
                return parentTheme;
            }

            if (
                window.parent.document.body.classList.contains("light")
            ) {
                return "light";
            }
        }
    } catch (error) {}

    try {
        return localStorage.getItem(THEME_KEY) || "dark";
    } catch (error) {
        return "dark";
    }
}

function toggleTheme() {
    const nextTheme =
        getCurrentTheme() === "dark"
            ? "light"
            : "dark";

    applyTheme(nextTheme);

    try {
        localStorage.setItem(THEME_KEY, nextTheme);
    } catch (error) {}

    try {
        if (
            window.parent &&
            window.parent !== window
        ) {
            window.parent.postMessage({
                type: "ONE_ONLINE_THEME_CHANGE",
                theme: nextTheme
            }, "*");
        }
    } catch (error) {}
}

function initializeTheme() {
    applyTheme(getCurrentTheme());

    window.addEventListener("message", event => {
        const data = event.data;

        if (!data || typeof data !== "object") return;

        if (
            data.type === "ONE_ONLINE_THEME_CHANGE" &&
            (data.theme === "light" || data.theme === "dark")
        ) {
            applyTheme(data.theme);

            try {
                localStorage.setItem(
                    THEME_KEY,
                    data.theme
                );
            } catch (error) {}
        }
    });
}

/* ==========================================
   BUTTON EVENTS
========================================== */

function bindClick(selectors, callback) {
    selectors.forEach(selector => {
        $$(selector).forEach(element => {
            element.addEventListener("click", event => {
                event.preventDefault();
                callback(event);
            });
        });
    });
}

function initializeButtons() {
    bindClick(
        [
            "#saveTemplateBtn",
            "#saveAllBtn",
            "#saveBtn",
            "[data-action='save']"
        ],
        saveAllTemplates
    );

    bindClick(
        [
            "#newTemplateBtn",
            "#addTemplateBtn",
            "[data-action='new-template']"
        ],
        createNewTemplate
    );

    bindClick(
        [
            "#deleteTemplateBtn",
            "[data-action='delete-template']"
        ],
        deleteCurrentTemplate
    );

    bindClick(
        [
            "#refreshTemplatesBtn",
            "[data-action='refresh']"
        ],
        () => refreshTemplatesFromBackend(true)
    );

    bindClick(
        [
            "#previewBtn",
            "#showPreviewBtn",
            "[data-action='preview']"
        ],
        openPreview
    );

    bindClick(
        [
            "#visualModeBtn",
            "[data-mode='visual']"
        ],
        () => setEditorMode("visual")
    );

    bindClick(
        [
            "#sourceModeBtn",
            "[data-mode='source']"
        ],
        () => setEditorMode("source")
    );

    bindClick(
        [
            "#themeToggle",
            "#themeToggleBtn",
            "[data-action='theme']"
        ],
        toggleTheme
    );
}

/* ==========================================
   PLACEHOLDER BUTTON EVENTS
========================================== */

function initializePlaceholders() {
    $$("[data-placeholder]").forEach(button => {
        button.addEventListener("click", () => {
            insertPlaceholder(
                button.dataset.placeholder
            );
        });
    });
}

/* ==========================================
   EDITOR INPUT EVENTS
========================================== */

function initializeEditorEvents() {
    const nameInput = getNameInput();
    const subjectInput = getSubjectInput();
    const htmlInput = getHtmlInput();
    const visualEditor = getVisualEditor();

    [nameInput, subjectInput, htmlInput].forEach(element => {
        if (!element) return;

        element.addEventListener("input", () => {
            storeCurrentEditor();
            updatePreview();
            updateCharacterCount();
            renderTemplateList();
        });
    });

    if (visualEditor) {
        visualEditor.addEventListener("input", () => {
            storeCurrentEditor();
            updatePreview();
            updateCharacterCount();
        });

        visualEditor.setAttribute(
            "contenteditable",
            "true"
        );
    }
}

/* ==========================================
   BLOCK BUTTON EVENTS
========================================== */

function initializeBlockButtons() {
    $$("[data-insert-block]").forEach(button => {
        button.addEventListener("click", () => {
            const type = button.dataset.insertBlock;

            const blocks = {
                heading: `
                    <h2 style="font-family:Arial">
                        Heading
                    </h2>
                `,

                paragraph: `
                    <p style="font-family:Arial">
                        Write your message here.
                    </p>
                `,

                button: `
                    <a href="#"
                       style="
                         display:inline-block;
                         background:#2563eb;
                         color:#ffffff;
                         padding:12px 22px;
                         border-radius:6px;
                         text-decoration:none;
                         font-family:Arial;
                       ">
                       Click Here
                    </a>
                `,

                divider: `
                    <hr style="
                        border:0;
                        border-top:1px solid #dddddd;
                        margin:20px 0;
                    ">
                `,

                spacer: `
                    <div style="height:25px"></div>
                `,

                image: `
                    <img
                        src="https://placehold.co/600x200"
                        alt="Image"
                        style="max-width:100%;height:auto"
                    >
                `,

                customer: `
                    <p>
                        Customer: {{customerName}}
                    </p>
                `,

                bill: `
                    <p>
                        Bill Amount: ৳{{billAmount}}
                    </p>
                `,

                due: `
                    <p>
                        Due Amount: ৳{{dueAmount}}
                    </p>
                `,

                total: `
                    <h3>
                        Total Payable: ৳{{totalPayable}}
                    </h3>
                `
            };

            if (blocks[type]) {
                insertHTMLBlock(blocks[type]);
            }
        });
    });
}

/* ==========================================
   SEARCH TEMPLATE
========================================== */

function initializeTemplateSearch() {
    const searchInput = (
        $("#templateSearch") ||
        $("#searchTemplates")
    );

    if (!searchInput) return;

    searchInput.addEventListener("input", () => {
        const query = searchInput.value
            .trim()
            .toLowerCase();

        $$(".template-item").forEach(item => {
            const text = item.textContent.toLowerCase();

            item.style.display =
                text.includes(query) ? "" : "none";
        });
    });
}

/* ==========================================
   TEMPLATE NAME VALIDATION
========================================== */

function validateTemplate(template) {
    if (!template.name) {
        showToast(
            "Template name দিতে হবে।",
            "error"
        );

        return false;
    }

    if (!template.subject) {
        showToast(
            "Email subject দিতে হবে।",
            "error"
        );

        return false;
    }

    if (!template.html) {
        showToast(
            "Email content খালি রাখা যাবে না।",
            "error"
        );

        return false;
    }

    return true;
}

/* ==========================================
   SAVE CURRENT TEMPLATE
========================================== */

async function saveCurrentTemplate() {
    storeCurrentEditor();

    const template = templates[activeTemplateId];

    if (!template) {
        showToast("Template পাওয়া যায়নি।", "error");
        return;
    }

    if (!validateTemplate(template)) return;

    try {
        await saveRemoteTemplate(
            activeTemplateId,
            template
        );

        showToast("Template Save হয়েছে।");

    } catch (error) {
        showToast(
            error.message || "Save করা যায়নি।",
            "error"
        );
    }
}

/* ==========================================
   RESET CURRENT TEMPLATE
========================================== */

function resetCurrentTemplate() {
    if (!activeTemplateId) return;

    const confirmed = window.confirm(
        "বর্তমান editor-এর পরিবর্তন reset করতে চান?"
    );

    if (!confirmed) return;

    const original = templates[activeTemplateId];

    if (!original) return;

    writeEditorTemplate(original);

    showToast("Editor reset হয়েছে।");
}

/* ==========================================
   EXPORT HTML
========================================== */

function exportCurrentTemplate() {
    storeCurrentEditor();

    const template = templates[activeTemplateId];

    if (!template) return;

    const content = template.html || "";

    const blob = new Blob(
        [content],
        { type: "text/html;charset=utf-8" }
    );

    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");

    link.href = url;

    link.download =
        (template.name || "email-template")
            .replace(/[^a-z0-9-_]/gi, "-")
            .toLowerCase() +
        ".html";

    document.body.appendChild(link);

    link.click();

    link.remove();

    URL.revokeObjectURL(url);
}

/* ==========================================
   IMPORT HTML
========================================== */

function importTemplateFile(file) {
    if (!file) return;

    if (
        !file.name.toLowerCase().endsWith(".html") &&
        !file.name.toLowerCase().endsWith(".htm")
    ) {
        showToast(
            "শুধু HTML file import করা যাবে।",
            "error"
        );

        return;
    }

    const reader = new FileReader();

    reader.onload = () => {
        const html = String(reader.result || "");

        const template = readEditorTemplate();

        template.html = html;

        templates[activeTemplateId] = template;

        writeEditorTemplate(template);

        showToast("HTML import হয়েছে। এখন Save করুন।");
    };

    reader.onerror = () => {
        showToast("File read করা যায়নি।", "error");
    };

    reader.readAsText(file);
}

/* ==========================================
   IMPORT / EXPORT EVENTS
========================================== */

function initializeImportExport() {
    const exportButton = (
        $("#exportTemplateBtn") ||
        "[data-action='export']"
    );

    bindClick(
        Array.isArray(exportButton)
            ? exportButton
            : [exportButton],
        exportCurrentTemplate
    );

    const importInput = $("#importTemplateInput");

    if (importInput) {
        importInput.addEventListener("change", event => {
            const file = event.target.files[0];

            importTemplateFile(file);

            event.target.value = "";
        });
    }
}

/* ==========================================
   KEYBOARD SHORTCUTS
========================================== */

function initializeKeyboardShortcuts() {
    document.addEventListener("keydown", event => {
        const isMac =
            navigator.platform.toUpperCase().includes("MAC");

        const modifier = isMac
            ? event.metaKey
            : event.ctrlKey;

        if (!modifier) return;

        if (event.key.toLowerCase() === "s") {
            event.preventDefault();
            saveAllTemplates();
        }

        if (event.key.toLowerCase() === "p") {
            event.preventDefault();
            openPreview();
        }
    });
}

/* ==========================================
   SIDEBAR MOBILE
========================================== */

function initializeMobileSidebar() {
    const toggle = (
        $("#sidebarToggle") ||
        $("#menuToggle")
    );

    const sidebar = (
        $("#sidebar") ||
        $(".sidebar")
    );

    const overlay = (
        $("#sidebarOverlay") ||
        $(".sidebar-overlay")
    );

    if (!toggle || !sidebar) return;

    toggle.addEventListener("click", () => {
        sidebar.classList.toggle("open");

        if (overlay) {
            overlay.classList.toggle("show");
        }
    });

    if (overlay) {
        overlay.addEventListener("click", () => {
            sidebar.classList.remove("open");
            overlay.classList.remove("show");
        });
    }
}

/* ==========================================
   INITIALIZE DEFAULT DATA
========================================== */

function initializeDefaults() {
    templates = {};

    Object.keys(defaults).forEach(id => {
        templates[id] = {
            ...defaults[id]
        };
    });

    activeTemplateId = "newline";
}

/* ==========================================
   INITIALIZE APPLICATION
========================================== */

async function initializeTemplateStudio() {
    if (editorInitialized) return;

    editorInitialized = true;

    initializeTheme();

    initializeDefaults();

    renderTemplateList();

    selectTemplate(activeTemplateId);

    initializeButtons();

    initializePlaceholders();

    initializeEditorEvents();

    initializeBlockButtons();

    initializeDragDrop();

    initializeTemplateSearch();

    initializeImportExport();

    initializeKeyboardShortcuts();

    initializeMobileSidebar();

    updatePreview();

    updateCharacterCount();

    await refreshTemplatesFromBackend(false);
}

/* ==========================================
   GLOBAL FUNCTIONS
========================================== */

window.ONE_ONLINE_TEMPLATE = {
    save: saveAllTemplates,
    refresh: () => refreshTemplatesFromBackend(true),
    preview: openPreview,
    newTemplate: createNewTemplate,
    deleteTemplate: deleteCurrentTemplate,
    selectTemplate: selectTemplate,
    insertPlaceholder: insertPlaceholder,
    insertBlock: insertHTMLBlock,
    exportTemplate: exportCurrentTemplate,
    reset: resetCurrentTemplate
};

/* ==========================================
   START
========================================== */

if (document.readyState === "loading") {
    document.addEventListener(
        "DOMContentLoaded",
        initializeTemplateStudio,
        { once: true }
    );
} else {
    initializeTemplateStudio();
}

})();
