/************************************************************
 * ONE ONLINE — ADD CUSTOMER
 * Fast Customer Save + Background Welcome Email
 ************************************************************/

const API_URL =
"https://script.google.com/macros/s/AKfycbxrhL_45Ey9QHICYzpNdsYRapqRZv36fzyEORs02MCnlAuju8yF-s5bDOfxY_l5qNrG/exec";

const EMAIL_API_URL =
"https://script.google.com/macros/s/AKfycbzfZcOx1Ud5Uf_5zKeeafPU_rBqlOcDuQmpCci-lisKKKjv7hj6XruVTgObNA9_kpIz1A/exec";

const THEME_KEY = "one_online_theme";
const form = document.getElementById("customerForm");
const messageBox = document.getElementById("message");
const saveBtn = document.getElementById("saveBtn");
const productsBox = document.getElementById("products");
let productCounter = 0;

// ==========================================================
// PERMISSION SYSTEM
// ==========================================================

const permissionGate = document.getElementById("addCustomerPermissionGate");
const permissionGateTitle = document.getElementById("addCustomerGateTitle");
const permissionGateText = document.getElementById("addCustomerGateText");
const addCustomerApp = document.getElementById("addCustomerApp");

let addCustomerPermissionReceived = false;
let addCustomerCanView = false;
let addCustomerCanAdd = false;
let addCustomerIsSystemAdmin = false;

function showAddCustomerGate(title,text){
  permissionGateTitle.textContent = title;
  permissionGateText.textContent = text;
  permissionGate.style.display = "block";
  addCustomerApp.classList.remove("permission-ready");
}

function applyAddCustomerPermission(message){
  const permissions = Array.isArray(message.permissions) ? message.permissions : [];
  const pagePermission = permissions.find(item => item && item.page_key === "add-customer");

  addCustomerIsSystemAdmin = message.isSystemAdmin === true;
  addCustomerCanView = addCustomerIsSystemAdmin || !!(pagePermission && pagePermission.can_view === true);
  addCustomerCanAdd = addCustomerIsSystemAdmin || !!(pagePermission && pagePermission.can_add === true);
  addCustomerPermissionReceived = true;

  if(!addCustomerCanView){
    showAddCustomerGate("Access Restricted","You do not have View permission for Add Customer. Please contact your System Admin.");
    return;
  }

  permissionGate.style.display = "none";
  addCustomerApp.classList.add("permission-ready");

  form.querySelectorAll("input,select,textarea,button").forEach(control => {
    control.disabled = !addCustomerCanAdd;
  });

  if(!addCustomerCanAdd){
    showMessage("info","You have View access only. Add permission is required to create a new customer.");
  }else{
    hideMessage();
  }
}

window.addEventListener("message",function(event){
  if(event.source !== window.parent) return;
  const message = event.data || {};
  if(message.type !== "ONE_ONLINE_AUTH") return;
  applyAddCustomerPermission(message);
});

setTimeout(function(){
  if(!addCustomerPermissionReceived){
    showAddCustomerGate("Authentication Required","User permission was not received from ONE ONLINE. Please reload the page or sign in again.");
  }
},5000);

// ==========================================================
// THEME
// ==========================================================

function applyTheme(theme){
  if(!["light","dark","funny"].includes(theme)) theme = "light";
  document.body.setAttribute("data-theme",theme);
}

function loadSavedTheme(){
  try{
    applyTheme(localStorage.getItem(THEME_KEY) || "light");
  }catch(error){
    applyTheme("light");
  }
}

loadSavedTheme();

window.addEventListener("storage",function(event){
  if(event.key === THEME_KEY) applyTheme(event.newValue || "light");
});

window.addEventListener("focus",loadSavedTheme);

document.addEventListener("visibilitychange",function(){
  if(!document.hidden) loadSavedTheme();
});

// ==========================================================
// MESSAGE
// ==========================================================

function showMessage(type,text){
  messageBox.className = "message " + type;
  messageBox.textContent = text;
  messageBox.scrollIntoView({behavior:"smooth",block:"center"});
}

function hideMessage(){
  messageBox.className = "message";
  messageBox.textContent = "";
}

// ==========================================================
// PRODUCT SYSTEM
// ==========================================================

function addProduct(){
  if(addCustomerPermissionReceived && (!addCustomerCanView || !addCustomerCanAdd)) return;

  productCounter++;
  const id = productCounter;

  const html = `
    <div class="product" data-product="${id}">
      <div class="product-top">
        <strong><i class="fa-solid fa-box"></i> Product #${id}</strong>
        <button type="button" class="remove-product" onclick="removeProduct(${id})" title="Remove product">
          <i class="fa-solid fa-trash"></i>
        </button>
      </div>
      <div class="grid">
        <div class="field">
          <label>Product Type</label>
          <select class="p-type"><option value="router">Router</option><option value="onu">ONU</option></select>
        </div>
        <div class="field"><label>Product Name</label><input class="p-name" placeholder="Router / ONU name"></div>
        <div class="field"><label>Model</label><input class="p-model" placeholder="Product model"></div>
        <div class="field"><label>Serial Number</label><input class="p-serial" placeholder="Serial number"></div>
        <div class="field"><label>MAC Address</label><input class="p-mac" placeholder="MAC address"></div>
        <div class="field"><label>Product Price (৳)</label><input class="p-price" type="number" min="0" step="0.01" value="0"></div>
        <div class="field full"><label>Product Note</label><input class="p-note" placeholder="Additional product information"></div>
      </div>
    </div>`;

  productsBox.insertAdjacentHTML("beforeend",html);
}

function removeProduct(id){
  const element = document.querySelector('[data-product="' + id + '"]');
  if(element) element.remove();
}

document.getElementById("addProduct").addEventListener("click",addProduct);
addProduct();

// ==========================================================
// COLLECT PRODUCTS
// ==========================================================

function getProducts(){
  const elements = document.querySelectorAll(".product");
  const products = [];

  elements.forEach(function(element){
    const product = {
      productType:element.querySelector(".p-type").value,
      productName:element.querySelector(".p-name").value.trim(),
      model:element.querySelector(".p-model").value.trim(),
      serial:element.querySelector(".p-serial").value.trim(),
      mac:element.querySelector(".p-mac").value.trim(),
      price:Number(element.querySelector(".p-price").value || 0),
      note:element.querySelector(".p-note").value.trim()
    };

    const hasData = product.productName || product.model || product.serial ||
      product.mac || product.price || product.note;

    if(hasData) products.push(product);
  });

  return products;
}

// ==========================================================
// DATE DISPLAY
// ==========================================================

function formatMonthDate(value){
  if(!value) return "";

  const m = String(value).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if(!m) return String(value);

  const d = new Date(Number(m[1]),Number(m[2])-1,Number(m[3]));

  return d.toLocaleDateString("en-GB",{
    day:"2-digit",
    month:"long",
    year:"numeric"
  });
}

function syncMonthDate(name){
  const native = document.querySelector(`[data-date-native="${name}"]`);
  const display = document.querySelector(`[data-date-display="${name}"]`);

  if(native && display) display.value = formatMonthDate(native.value);
}

["billingDate","renewDate","connectionDate"].forEach(function(name){
  const native = document.querySelector(`[data-date-native="${name}"]`);
  const display = document.querySelector(`[data-date-display="${name}"]`);

  if(!native || !display) return;

  display.addEventListener("click",function(){
    try{
      if(typeof native.showPicker === "function") native.showPicker();
      else native.click();
    }catch(error){
      native.click();
    }
  });

  native.addEventListener("change",function(){
    syncMonthDate(name);
  });

  syncMonthDate(name);
});

// ==========================================================
// GOOGLE MAPS URL
// ==========================================================

function buildGoogleMapsUrl(locationNumber){
  const value = String(locationNumber || "").trim();
  if(!value) return "";

  const match = value.match(/^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/);

  if(!match){
    throw new Error("Invalid Location Number. Enter latitude and longitude like: 22.342356, 91.797103");
  }

  const latitude = Number(match[1]);
  const longitude = Number(match[2]);

  if(!Number.isFinite(latitude) || !Number.isFinite(longitude) ||
     latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180){
    throw new Error("Invalid coordinates. Latitude must be between -90 and 90 and longitude between -180 and 180.");
  }

  return "https://www.google.com/maps?q=" + encodeURIComponent(latitude + "," + longitude);
}

// ==========================================================
// FORM PAYLOAD
// ==========================================================

function getFormPayload(){
  const fd = new FormData(form);

  const data = {
    name:fd.get("name"),
    phone:fd.get("phone"),
    altPhone:fd.get("altPhone"),
    ip:fd.get("ip"),
    packageName:fd.get("packageName"),
    area:fd.get("area"),
    onu:fd.get("onu"),
    fiber:fd.get("fiber"),
    address:fd.get("address"),
    mapLink:buildGoogleMapsUrl(fd.get("locationNumber")),
    email:fd.get("email"),
    customerBill:Number(fd.get("customerBill") || 0),
    internetBill:Number(fd.get("internetBill") || 0),
    dueAmount:Number(fd.get("dueAmount") || 0),
    dueReason:fd.get("dueReason"),
    billingDate:fd.get("billingDate"),
    renewDate:fd.get("renewDate"),
    connectionDate:fd.get("connectionDate"),
    billTrigger:form.elements.billTrigger.checked,
    ipBillTrigger:form.elements.ipBillTrigger.checked,
    autoMail:form.elements.autoMail.checked,
    status:fd.get("status"),
    notes:fd.get("notes"),
    products:getProducts(),
    createdBy:"ONE ONLINE"
  };

  return {action:"addCustomer",data:data};
}

// ==========================================================
// EMAIL AUTHENTICATION
// ==========================================================

async function getPortalAccessToken(){
  try{
    const auth = window.parent && window.parent.oneOnlineAuth
      ? window.parent.oneOnlineAuth
      : window.oneOnlineAuth;

    if(!auth || typeof auth.getAccessToken !== "function"){
      throw new Error("Portal login session পাওয়া যায়নি। Portal থেকে আবার Login করুন।");
    }

    const token = await auth.getAccessToken();

    if(!token) throw new Error("Portal access token পাওয়া যায়নি। আবার Login করুন।");

    return token;

  }catch(error){
    throw new Error(error && error.message ? error.message : "Portal authentication failed.");
  }
}

// ==========================================================
// BACKGROUND WELCOME EMAIL
// ==========================================================

async function sendNewCustomerWelcomeEmail(customer){
  const accessToken = await getPortalAccessToken();

  const variables = {
    customerName:customer.name || "",
    name:customer.name || "",
    phone:customer.phone || "",
    alternativePhone:customer.altPhone || "",
    email:customer.email || "",
    ipAddress:customer.ip || "",
    area:customer.area || "",
    serviceArea:customer.area || "",
    address:customer.address || "",
    packageName:customer.packageName || "",
    package:customer.packageName || "",
    billAmount:customer.customerBill || 0,
    customerBill:customer.customerBill || 0,
    dueAmount:customer.dueAmount || 0,
    billingDate:customer.billingDate || "",
    dueDate:customer.billingDate || "",
    connectionDate:customer.connectionDate || "",
    onu:customer.onu || "",
    fiber:customer.fiber || ""
  };

  const response = await fetch(EMAIL_API_URL,{
    method:"POST",
    redirect:"follow",
    headers:{"Content-Type":"text/plain;charset=utf-8"},
    body:JSON.stringify({
      action:"sendEmail",
      accessToken:accessToken,
      data:{
        to:customer.email || "",
        customerName:customer.name || "",
        emailType:"welcome",
        variables:variables,
        sentBy:"Add Customer"
      }
    })
  });

  const responseText = await response.text();
  let result;

  try{
    result = JSON.parse(responseText);
  }catch(error){
    throw new Error("Email Backend থেকে সঠিক response পাওয়া যায়নি।");
  }

  if(!response.ok || !result.success){
    throw new Error(result.error || result.message || "Welcome Email পাঠানো যায়নি।");
  }

  return result;
}

// ==========================================================
// FAST CUSTOMER SAVE — EMAIL RUNS SEPARATELY
// ==========================================================

form.addEventListener("submit",async function(event){
  event.preventDefault();

  if(!addCustomerPermissionReceived || !addCustomerCanView || !addCustomerCanAdd){
    showMessage("error","You do not have permission to add customers.");
    return;
  }

  hideMessage();

  if(!form.reportValidity()) return;

  const originalButton = saveBtn.innerHTML;
  saveBtn.disabled = true;
  saveBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Saving Customer...';

  try{
    // Prepare data before sending the save request.
    const payload = getFormPayload();
    const shouldSendWelcomeEmail = document.getElementById("sendWelcomeEmail").checked;

    // Keep a copy for background email before resetting the form.
    const welcomeCustomer = {...payload.data};

    // Customer Backend request.
    const response = await fetch(API_URL,{
      method:"POST",
      redirect:"follow",
      headers:{"Content-Type":"text/plain;charset=utf-8"},
      body:JSON.stringify(payload)
    });

    const responseText = await response.text();
    let result;

    try{
      result = JSON.parse(responseText);
    }catch(error){
      throw new Error("Invalid server response. Check Apps Script deployment.");
    }

    if(!response.ok || !result.success){
      throw new Error(result.message || "Customer could not be saved.");
    }

    const customerCode =
      result.customer && result.customer.customerCode
        ? result.customer.customerCode
        : "";

    // Customer save is confirmed. Show success immediately.
    showMessage(
      "success",
      "✓ CUSTOMER SAVED SUCCESSFULLY! " +
      (customerCode ? "Customer Code: " + customerCode : "") +
      " — Data has been saved in Google Sheets."
    );

    // Reset the form immediately. Email is not awaited.
    form.reset();

    ["billingDate","renewDate","connectionDate"].forEach(syncMonthDate);

    productsBox.innerHTML = "";
    productCounter = 0;
    addProduct();
    loadSavedTheme();

    // Release the Save button without waiting for email.
    saveBtn.disabled = false;
    saveBtn.innerHTML = originalButton;

    // Fire the email request separately.
    // Do not display email success/failure on this page.
    if(shouldSendWelcomeEmail){
      sendNewCustomerWelcomeEmail(welcomeCustomer)
        .then(function(emailResult){
          console.log("Welcome Email completed:",emailResult);
        })
        .catch(function(emailError){
          // The Email Backend should write the FAILED status to Email History.
          console.error("Welcome Email Failed — Check Email History:",emailError);
        });
    }

  }catch(error){
    console.error("Customer Save Error:",error);

    showMessage(
      "error",
      "SAVE FAILED: " + (error && error.message ? error.message : "Unknown error")
    );

  }finally{
    saveBtn.disabled = false;
    saveBtn.innerHTML = originalButton;
  }
});

// ==========================================================
// RESET FORM
// ==========================================================

document.getElementById("resetBtn").addEventListener("click",function(){
  setTimeout(function(){
    hideMessage();

    ["billingDate","renewDate","connectionDate"].forEach(syncMonthDate);

    productsBox.innerHTML = "";
    productCounter = 0;
    addProduct();
  },50);
});
