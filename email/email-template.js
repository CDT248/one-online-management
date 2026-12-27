
(function(){
"use strict";

const THEME_KEY="one_online_theme";

/*
  ONE ONLINE EMAIL TEMPLATE STUDIO
  Backend: Google Apps Script
  Storage: Email Google Spreadsheet
*/

function getApiUrl(){
  try{
    return (window.parent && window.parent!==window &&
      window.parent.ONE_ONLINE_EMAIL_API_URL) ||
      window.ONE_ONLINE_EMAIL_API_URL ||
      "https://script.google.com/macros/s/AKfycbzfZcOx1Ud5Uf_5zKeeafPU_rBqlOcDuQmpCci-lisKKKjv7hj6XruVTgObNA9_kpIz1A/exec";
  }catch(error){
    return window.ONE_ONLINE_EMAIL_API_URL || "";
  }
}

async function getPortalAccessToken(){
  try{
    if(window.parent && window.parent!==window &&
       window.parent.oneOnlineAuth &&
       typeof window.parent.oneOnlineAuth.getAccessToken==="function"){
      return await window.parent.oneOnlineAuth.getAccessToken();
    }
  }catch(error){}
  throw new Error("Portal login session পাওয়া যাচ্ছে না। Portal থেকে Email Template পেজটি খুলুন।");
}

async function apiCall(action,data={}){
  const API_URL=getApiUrl();
  if(!API_URL) throw new Error("ONE ONLINE Email Backend URL configure করা হয়নি।");

  const accessToken=await getPortalAccessToken();

  const response=await fetch(API_URL,{
    method:"POST",
    redirect:"follow",
    headers:{"Content-Type":"text/plain;charset=utf-8"},
    body:JSON.stringify({action,data,accessToken})
  });

  let result;
  try{
    result=await response.json();
  }catch(e){
    throw new Error("Backend JSON response পাওয়া যায়নি। Apps Script deployment ও CORS check করুন।");
  }

  if(!result || !(result.ok===true || result.success===true)){
    throw new Error((result&&(result.error||result.message))||"Backend request failed.");
  }

  return result.data !== undefined ? result.data : result;
}

function templateTypeFor(id){
  const key=String(id||"").toUpperCase();
  if(id==="reminder"||key==="TPL_DUE")return "due";
  if(id==="payment"||key==="TPL_PAYMENT")return "payment";
  if(id==="newline"||key==="TPL_NEW")return "welcome";
  return "custom";
}

async function saveRemoteTemplate(id,template){
  return apiCall("saveTemplate",{
    id:id,
    name:template.name,
    subject:template.subject||"",
    body:template.html||"",
    html:template.html||"",
    type:templateTypeFor(id),
    category:templateTypeFor(id),
    status:"Active",
    isActive:true,
    active:true
  });
}

async function loadRemoteTemplates(){
  const result=await apiCall("getTemplates",{});

  let remote=Array.isArray(result)
    ? result
    : (Array.isArray(result.templates)?result.templates:[]);

  if(remote.length===0){
    for(const id of Object.keys(defaults)){
      await saveRemoteTemplate(id,defaults[id]);
    }

    const reloaded=await apiCall("getTemplates",{});
    remote=Array.isArray(reloaded)
      ? reloaded
      : (reloaded.templates||[]);
  }

  const synced={};

  remote.forEach(item=>{
    const id=String(item.id||item.templateId||"").trim();
    if(!id)return;

    const status=String(item.status||"active").toLowerCase();

    if(["inactive","disabled","off","false","0"].includes(status))return;

    synced[id]={
      name:String(item.name||item.templateName||"Untitled Template"),
      subject:String(item.subject||""),
      html:String(item.html||item.body||""),
      type:String(item.type||"custom")
    };
  });

  templates=synced;

  const ids=Object.keys(templates);
  if(!templates[selected])selected=ids[0]||"";

  persist();
  renderList();

  if(selected){
    selectTemplate(selected);
  }else{
    $("editorTitle").textContent="No Templates Found";
    $("templateName").value="";
    $("templateSubject").value="";
    $("emailCanvas").innerHTML="";
    resetHistory();
  }

  $("connectionStatus").textContent=" Connected — templates are synchronized with Google Sheets.";
  $("connectionNotice").style.borderColor="#16a34a";
}

async function initializeBackend(){
  $("connectionStatus").textContent=" Connecting to ONE ONLINE Email Google Sheets...";

  try{
    await loadRemoteTemplates();
  }catch(error){
    console.error(error);
    $("connectionStatus").textContent=" Connection failed: "+error.message;
    toast("Backend connection failed: "+error.message);
  }
}

const $=id=>document.getElementById(id);

function toast(message){
  const el=$("toast");
  el.textContent=message;
  el.classList.add("show");

  clearTimeout(window.__templateToast);

  window.__templateToast=setTimeout(()=>{
    el.classList.remove("show");
  },2500);
}

// Template records are stored only in the Email Google Spreadsheet.
function persist(){
  // Intentionally no localStorage/database fallback.
}

function applyTheme(){
  document.body.classList.toggle("dark",localStorage.getItem(THEME_KEY)==="dark");
}

applyTheme();

$("themeBtn").addEventListener("click",()=>{
  const dark=!document.body.classList.contains("dark");

  document.body.classList.toggle("dark",dark);
  localStorage.setItem(THEME_KEY,dark?"dark":"light");
});

function escapeHtml(value){
  return String(value??"").replace(/[&<>"']/g,c=>({
    "&":"&amp;",
    "<":"&lt;",
    ">":"&gt;",
    '"':"&quot;",
    "'":"&#39;"
  }[c]));
}

const wifiIcon=`
<svg width="34" height="34" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" style="vertical-align:middle">
<path d="M2 8.5C7.5 3.5 16.5 3.5 22 8.5" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round"/>
<path d="M5 12C9 8.5 15 8.5 19 12" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round"/>
<path d="M8.5 15.5C10.5 13.8 13.5 13.8 15.5 15.5" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round"/>
<circle cx="12" cy="19" r="1.5" fill="#ffffff"/>
</svg>`;

const brandHeader=(subtitle,color="#087f5b")=>`
<div data-block draggable="true" style="background:${color};color:#ffffff;padding:25px 15px;text-align:center">
  <div style="display:flex;align-items:center;justify-content:center;gap:10px">
    ${wifiIcon}
    <h2 style="margin:0;font-size:26px;letter-spacing:1.5px;color:#ffffff">ONE ONLINE</h2>
  </div>
  <p style="margin:9px 0 0;font-size:11px;letter-spacing:2px;color:#d9fff0">INTERNET SERVICE PROVIDER</p>
  <p style="margin:12px 0 0;font-size:14px;font-weight:bold;letter-spacing:1px">${subtitle}</p>
</div>`;

const footer=`
<div data-block draggable="true" style="padding:18px 15px;text-align:center;background:#f5faf7;border-top:1px solid #e1eee6;color:#667085">
  <p style="margin:0 0 8px;font-size:12px;color:#087f5b;font-weight:bold">Thank you for choosing ONE ONLINE.</p>
  <p style="margin:0 0 8px;font-size:11px;color:#84928b">Reliable Internet • Better Connection</p>
  <p style="margin:0 0 10px;font-size:11px;color:#087f5b;font-weight:bold">ONE ONLINE Internet Service</p>
  <p style="margin:0;font-size:11px;color:#667085">{{companyName}} | Customer Support</p>
</div>`;

const defaults={
reminder:{
 name:"Due Reminder Template",
 subject:"Payment Reminder - {{customerName}}",
 html:`
${brandHeader("PAYMENT REMINDER","#b45309")}
<div data-block draggable="true" style="padding:25px;color:#263445">
  <h2 style="color:#b45309">Dear {{customerName}},</h2>
  <p>This is a friendly reminder that your internet bill is still unpaid.</p>
</div>
<div data-block draggable="true" style="padding:20px;background:#fff7ed;border:1px solid #fed7aa;border-radius:8px;color:#263445">
  <h3 style="margin-top:0;color:#b45309">Customer Information</h3>
  <p>Customer Name: <b>{{customerName}}</b></p>
  <p>Area / Zone: {{area}}</p>
  <p>Full Address: {{address}}</p>
  <p>Phone Number: {{phone}}</p>
  <p>Internet Package: {{packageName}}</p>
  <p>Monthly Customer Bill: <b>৳ {{billAmount}}</b></p>
  <p>Billing Date: {{billingDate}}</p>
  <p>Previous Due: <b>৳ {{dueAmount}}</b></p>
</div>
<div data-block draggable="true" style="padding:22px;color:#263445">
  <p>Please complete your payment as soon as possible to avoid service interruption.</p>
  <p>If you have already paid, please ignore this reminder.</p>
</div>
${footer}`
},

payment:{
 name:"Payment Confirmation Template",
 subject:"Payment Received Successfully - {{customerName}}",
 html:`
${brandHeader("PAYMENT CONFIRMATION")}
<div data-block draggable="true" style="padding:25px 20px;color:#263445;text-align:center">
  <div style="font-size:34px;color:#087f5b;margin-bottom:8px">✓</div>
  <h2 style="margin:0 0 12px;color:#087f5b;font-size:22px">Payment Successful!</h2>
  <p style="margin:0;font-size:13px;line-height:1.7">
    Dear <b>{{customerName}}</b>,<br>
    We have successfully received your payment.
  </p>
</div>
<div data-block draggable="true" style="margin:0 15px 18px;padding:20px;background:#ecfdf5;border:1px solid #a7f3d0;border-radius:9px;color:#263445">
  <h3 style="margin:0 0 16px;color:#087f5b;font-size:16px">Customer Information</h3>
  <table width="100%" cellpadding="0" cellspacing="0" border="0" style="font-size:13px;color:#263445">
    <tr><td style="padding:9px 0;border-bottom:1px solid #d5eee0">Customer Name</td><td align="right" style="padding:9px 0;border-bottom:1px solid #d5eee0;font-weight:bold">{{customerName}}</td></tr>
    <tr><td style="padding:9px 0;border-bottom:1px solid #d5eee0">Area / Zone</td><td align="right" style="padding:9px 0;border-bottom:1px solid #d5eee0">{{area}}</td></tr>
    <tr><td style="padding:9px 0;border-bottom:1px solid #d5eee0">Full Address</td><td align="right" style="padding:9px 0;border-bottom:1px solid #d5eee0">{{address}}</td></tr>
    <tr><td style="padding:9px 0;border-bottom:1px solid #d5eee0">Phone Number</td><td align="right" style="padding:9px 0;border-bottom:1px solid #d5eee0">{{phone}}</td></tr>
    <tr><td style="padding:9px 0;border-bottom:1px solid #d5eee0">Internet Package</td><td align="right" style="padding:9px 0;border-bottom:1px solid #d5eee0;font-weight:bold">{{packageName}}</td></tr>
    <tr><td style="padding:9px 0;border-bottom:1px solid #d5eee0">Monthly Customer Bill</td><td align="right" style="padding:9px 0;border-bottom:1px solid #d5eee0;font-weight:bold">৳ {{billAmount}}</td></tr>
    <tr><td style="padding:9px 0;border-bottom:1px solid #d5eee0">Next Billing Date</td><td align="right" style="padding:9px 0;border-bottom:1px solid #d5eee0">{{billingDate}}</td></tr>
    <tr><td style="padding:9px 0">Previous Due</td><td align="right" style="padding:9px 0;font-weight:bold;color:#c47a12">৳ {{dueAmount}}</td></tr>
  </table>
</div>
${footer}`
},

newline:{
 name:"New Line Template",
 subject:"Your New Internet Connection is Active - {{customerName}}",
 html:`
${brandHeader("NEW CONNECTION ACTIVATED")}
<div data-block draggable="true" style="padding:25px;color:#263445">
  <h2 style="color:#087f5b">Welcome to ONE ONLINE!</h2>
  <p>Dear {{customerName}},</p>
  <p>Your new internet connection has been successfully activated. Thank you for choosing ONE ONLINE.</p>
</div>
<div data-block draggable="true" style="padding:20px;background:#f0fdf4;border:1px solid #bbf7d0;border-radius:8px;color:#263445">
  <h3 style="margin-top:0;color:#087f5b">Connection Information</h3>
  <p>Customer Name: <b>{{customerName}}</b></p>
  <p>Contact Number: {{phone}}</p>
  <p>IP Address: {{ipAddress}}</p>
  <p>Internet Package: {{packageName}}</p>
  <p>Connection Date: {{connectionDate}}</p>
  <p>Service Area: {{serviceArea}}</p>
</div>
<div data-block draggable="true" style="padding:22px;color:#263445">
  <p>We are happy to have you with us. If you need any support, please contact our team.</p>
  <p>Regards,<br><b>ONE ONLINE Support Team</b></p>
</div>
${footer}`
}
};

function clone(v){
  return JSON.parse(JSON.stringify(v));
}

function loadTemplates(){
  return {};
}

let templates=loadTemplates();
let selected=Object.keys(templates)[0]||"";
let selectedBlock=null;
let dragBlock=null;
let savedRange=null;
let lastSelectionBlock=null;

function renderList(){
  const box=$("templateList");
  box.innerHTML="";

  if(!Object.keys(templates).length){
    box.innerHTML='<div class="empty">No templates are currently available.</div>';
    return;
  }

  Object.entries(templates).forEach(([id,t])=>{
    const b=document.createElement("button");
    b.className="item"+(id===selected?" active":"");

    let type="Custom Email Template";
    if(id==="reminder")type="Due Reminder";
    if(id==="payment")type="Payment Confirmation";
    if(id==="newline")type="New Line";

    b.innerHTML="<b>"+escapeHtml(t.name)+"</b><small>"+type+"</small>";

    b.addEventListener("click",()=>{
      if(id!==selected&&hasUnsavedChanges()){
        if(!confirm("Your current edits may not be saved. Continue?"))return;
      }
      selectTemplate(id);
    });

    box.appendChild(b);
  });
}

function normalizeHtml(html){
  const box=document.createElement("div");
  box.innerHTML=html||"";

  box.querySelectorAll(".selected,.dragging,.drop-target").forEach(el=>{
    el.classList.remove("selected","dragging","drop-target");
  });

  box.querySelectorAll("[contenteditable]").forEach(el=>{
    el.removeAttribute("contenteditable");
  });

  return box.innerHTML.trim();
}

function getCanvasHtml(){
  const temp=$("emailCanvas").cloneNode(true);

  temp.querySelectorAll(".selected,.dragging,.drop-target").forEach(el=>{
    el.classList.remove("selected","dragging","drop-target");
  });

  temp.removeAttribute("contenteditable");

  temp.querySelectorAll("[contenteditable]").forEach(el=>{
    el.removeAttribute("contenteditable");
  });

  return temp.innerHTML.trim();
}

function hasUnsavedChanges(){
  if(!templates[selected])return false;

  return $("templateName").value!==templates[selected].name||
    $("templateSubject").value!==templates[selected].subject||
    getCanvasHtml()!==normalizeHtml(templates[selected].html);
}

function isBuiltInTemplate(id){
  return id in defaults||/^TPL_(DUE|PAYMENT|NEW|CUSTOM)$/i.test(String(id||""));
}

function selectTemplate(id){
  if(!templates[id])return;

  selected=id;
  selectedBlock=null;
  savedRange=null;

  const t=templates[id];

  $("editorTitle").textContent=t.name;
  $("templateName").value=t.name;
  $("templateSubject").value=t.subject;
  $("emailCanvas").innerHTML=t.html;

  makeBlocksDraggable();

  $("resetBtn").disabled=!(id in defaults);
  $("deleteBtn").disabled=isBuiltInTemplate(id);

  renderList();
  clearSelection();
  refreshPreview();
  setMode("visual");
  resetHistory();
}

function createTemplate(){
  const name=prompt("Enter your new template name:");
  if(name===null)return;

  if(!name.trim()){
    toast("Template name is required.");
    return;
  }

  const subject=prompt("Enter email subject:","Message from ONE ONLINE");
  if(subject===null)return;

  const id="custom_"+Date.now();

  templates[id]={
    name:name.trim(),
    subject:subject.trim(),
    html:`
<div data-block draggable="true" style="background:#087f5b;color:white;padding:25px;text-align:center">
  <div style="display:flex;align-items:center;justify-content:center;gap:10px">
    ${wifiIcon}
    <h2 style="margin:0;color:white">ONE ONLINE</h2>
  </div>
  <p>INTERNET SERVICE PROVIDER</p>
  <p>CUSTOM MESSAGE</p>
</div>
<div data-block draggable="true" style="padding:22px;color:#263445">
  <h2>Dear {{customerName}},</h2>
  <p>Write your custom email message here...</p>
</div>
${footer}`
  };

  persist();
  selectTemplate(id);
  toast("New template created. Edit and Save it.");
}

function clearSelection(){
  $("emailCanvas").querySelectorAll(".selected").forEach(el=>{
    el.classList.remove("selected");
  });
  selectedBlock=null;
}

function selectBlock(block){
  clearSelection();
  if(!block)return;

  selectedBlock=block;
  block.classList.add("selected");

  const style=getComputedStyle(block);

  $("bgColor").value=toHex(style.backgroundColor)||"#ffffff";
  $("textAlign").value=style.textAlign||"left";
}

function toHex(color){
  if(!color||color==="transparent"||color==="rgba(0, 0, 0, 0)")return null;

  const nums=color.match(/\d+/g);
  if(!nums||nums.length<3)return null;

  return "#"+nums.slice(0,3).map(n=>
    Number(n).toString(16).padStart(2,"0")
  ).join("");
}

$("emailCanvas").addEventListener("click",e=>{
  const block=e.target.closest("[data-block]");
  if(block&&$("emailCanvas").contains(block)){
    selectBlock(block);
  }
});

function saveSelection(){
  const sel=window.getSelection();
  if(!sel||!sel.rangeCount)return;

  const range=sel.getRangeAt(0);

  if(!$("emailCanvas").contains(range.commonAncestorContainer))return;

  savedRange=range.cloneRange();

  let node=range.commonAncestorContainer;
  if(node.nodeType===3)node=node.parentElement;

  lastSelectionBlock=node.closest("[data-block]");
}

function restoreSelection(){
  if(!savedRange)return false;

  const sel=window.getSelection();
  if(!sel)return false;

  try{
    sel.removeAllRanges();
    sel.addRange(savedRange);
    return true;
  }catch(e){
    return false;
  }
}

$("emailCanvas").addEventListener("mouseup",saveSelection);
$("emailCanvas").addEventListener("keyup",saveSelection);

$("emailCanvas").addEventListener("input",()=>{
  saveSelection();
  refreshPreview();
  scheduleHistory();
});

document.addEventListener("selectionchange",()=>{
  const sel=window.getSelection();

  if(sel&&sel.rangeCount){
    const range=sel.getRangeAt(0);

    if($("emailCanvas").contains(range.commonAncestorContainer)){
      saveSelection();
    }
  }
});

function applyInlineStyle(property,value){
  if(!restoreSelection()){
    toast("আগে লেখার অংশ Mouse দিয়ে Select করুন।");
    return;
  }

  const sel=window.getSelection();
  if(!sel||!sel.rangeCount)return;

  const range=sel.getRangeAt(0);

  if(range.collapsed){
    toast("একটি লেখা Select করুন।");
    return;
  }

  const span=document.createElement("span");
  span.style[property]=value;

  try{
    const contents=range.extractContents();
    span.appendChild(contents);
    range.insertNode(span);

    const newRange=document.createRange();
    newRange.selectNodeContents(span);

    sel.removeAllRanges();
    sel.addRange(newRange);

    savedRange=newRange.cloneRange();

    refreshPreview();
    scheduleHistory();
  }catch(e){
    console.error(e);
    toast("এই লেখার Style পরিবর্তন করা যায়নি।");
  }
}

function applyTextFormat(command){
  if(!restoreSelection()){
    toast("আগে লেখার অংশ Select করুন।");
    return;
  }

  const sel=window.getSelection();

  if(!sel||!sel.rangeCount||sel.getRangeAt(0).collapsed){
    toast("একটি লেখা Select করুন।");
    return;
  }

  document.execCommand(command,false,null);

  saveSelection();
  refreshPreview();
  scheduleHistory();
}

$("textColor").addEventListener("input",e=>{
  applyInlineStyle("color",e.target.value);
});

$("highlightColor").addEventListener("input",e=>{
  applyInlineStyle("backgroundColor",e.target.value);
});

$("fontSize").addEventListener("change",e=>{
  applyInlineStyle("fontSize",e.target.value+"px");
});

$("boldBtn").addEventListener("click",()=>{
  applyTextFormat("bold");
});

$("italicBtn").addEventListener("click",()=>{
  applyTextFormat("italic");
});

$("underlineBtn").addEventListener("click",()=>{
  applyTextFormat("underline");
});

$("clearFormat").addEventListener("click",()=>{
  if(!restoreSelection()){
    toast("আগে লেখার অংশ Select করুন।");
    return;
  }

  const sel=window.getSelection();

  if(!sel||!sel.rangeCount||sel.getRangeAt(0).collapsed){
    toast("একটি লেখা Select করুন।");
    return;
  }

  document.execCommand("removeFormat",false,null);

  saveSelection();
  refreshPreview();
  scheduleHistory();
});

$("bgColor").addEventListener("input",e=>{
  if(!selectedBlock){
    toast("আগে একটি Block Select করুন।");
    return;
  }

  selectedBlock.style.backgroundColor=e.target.value;

  refreshPreview();
  scheduleHistory();
});

$("textAlign").addEventListener("change",e=>{
  if(!selectedBlock){
    toast("আগে একটি Block Select করুন।");
    return;
  }

  selectedBlock.style.textAlign=e.target.value;

  refreshPreview();
  scheduleHistory();
});

function makeBlocksDraggable(){
  $("emailCanvas").querySelectorAll("[data-block]").forEach(block=>{
    block.setAttribute("draggable","true");
  });
}

$("emailCanvas").addEventListener("dragstart",e=>{
  const block=e.target.closest("[data-block]");
  if(!block)return;

  dragBlock=block;
  block.classList.add("dragging");

  e.dataTransfer.effectAllowed="move";
});

$("emailCanvas").addEventListener("dragover",e=>{
  if(!dragBlock)return;

  e.preventDefault();

  const target=e.target.closest("[data-block]");

  $("emailCanvas").querySelectorAll(".drop-target").forEach(el=>{
    el.classList.remove("drop-target");
  });

  if(target&&target!==dragBlock){
    target.classList.add("drop-target");
  }
});

$("emailCanvas").addEventListener("drop",e=>{
  if(!dragBlock)return;

  e.preventDefault();

  const target=e.target.closest("[data-block]");

  if(target&&target!==dragBlock){
    const rect=target.getBoundingClientRect();
    const after=e.clientY>rect.top+rect.height/2;

    target.parentNode.insertBefore(
      dragBlock,
      after?target.nextSibling:target
    );
  }else if(!target){
    $("emailCanvas").appendChild(dragBlock);
  }

  finishDrag();
  selectBlock(dragBlock);
  refreshPreview();
  scheduleHistory();
});

$("emailCanvas").addEventListener("dragend",finishDrag);

function finishDrag(){
  if(dragBlock){
    dragBlock.classList.remove("dragging");
  }

  $("emailCanvas").querySelectorAll(".drop-target").forEach(el=>{
    el.classList.remove("drop-target");
  });

  dragBlock=null;
}

function addBlock(html){
  const temp=document.createElement("div");
  temp.innerHTML=html.trim();

  const block=temp.firstElementChild;
  if(!block)return;

  block.setAttribute("data-block","");
  block.setAttribute("draggable","true");

  if(selectedBlock&&selectedBlock.parentNode){
    selectedBlock.parentNode.insertBefore(block,selectedBlock.nextSibling);
  }else{
    $("emailCanvas").appendChild(block);
  }

  selectBlock(block);
  refreshPreview();
  scheduleHistory();
}

$("addHeading").addEventListener("click",()=>{
  addBlock('<div data-block style="padding:15px;color:#263445"><h2>New Heading</h2></div>');
});

$("addText").addEventListener("click",()=>{
  addBlock('<div data-block style="padding:12px;color:#263445"><p>Write your text here...</p></div>');
});

$("addButton").addEventListener("click",()=>{
  const text=prompt("Button text:","Contact Support");
  if(text===null)return;

  const url=prompt("Button URL:","https://example.com");
  if(url===null)return;

  addBlock(
    '<div data-block style="padding:18px;text-align:center">'+
    '<a href="'+escapeHtml(url)+'" style="display:inline-block;background:#087f5b;color:white;text-decoration:none;padding:12px 22px;border-radius:7px;font-weight:bold">'+
    escapeHtml(text)+'</a></div>'
  );
});

$("addDivider").addEventListener("click",()=>{
  addBlock('<div data-block style="padding:12px 0"><hr style="border:0;border-top:1px solid #dddddd"></div>');
});

$("addImage").addEventListener("click",()=>{
  const url=prompt("Enter publicly accessible image URL:");
  if(!url)return;

  addBlock(
    '<div data-block style="padding:15px;text-align:center">'+
    '<img src="'+escapeHtml(url)+'" alt="Email Image" style="max-width:100%;height:auto">'+
    '</div>'
  );
});

$("deleteBlock").addEventListener("click",()=>{
  if(!selectedBlock){
    toast("Select a block first.");
    return;
  }

  if(!confirm("Delete the selected block?"))return;

  selectedBlock.remove();
  selectedBlock=null;

  refreshPreview();
  scheduleHistory();

  toast("Block deleted.");
});

$("moveUp").addEventListener("click",()=>{
  if(!selectedBlock)return toast("Select a block first.");

  const previous=selectedBlock.previousElementSibling;

  if(previous){
    selectedBlock.parentNode.insertBefore(selectedBlock,previous);
    refreshPreview();
    scheduleHistory();
  }
});

$("moveDown").addEventListener("click",()=>{
  if(!selectedBlock)return toast("Select a block first.");

  const next=selectedBlock.nextElementSibling;

  if(next){
    selectedBlock.parentNode.insertBefore(next,selectedBlock);
    refreshPreview();
    scheduleHistory();
  }
});

document.querySelectorAll(".token").forEach(token=>{
  token.addEventListener("click",()=>{
    const value=token.dataset.token;

    if(restoreSelection()){
      const sel=window.getSelection();

      if(sel&&sel.rangeCount){
        const range=sel.getRangeAt(0);

        range.deleteContents();

        const node=document.createTextNode(value);
        range.insertNode(node);

        range.setStartAfter(node);
        range.collapse(true);

        sel.removeAllRanges();
        sel.addRange(range);

        saveSelection();
        refreshPreview();
        scheduleHistory();

        return;
      }
    }

    if(selectedBlock){
      selectedBlock.appendChild(document.createTextNode(" "+value));
    }else{
      $("templateSubject").value+=" "+value;
    }

    refreshPreview();
    scheduleHistory();

    toast("Placeholder inserted.");
  });
});

function sample(html){
  const values={
    "{{customerName}}":"Demo Customer",
    "{{phone}}":"+8801700000000",
    "{{email}}":"customer@example.com",
    "{{ipAddress}}":"10.10.10.25",
    "{{packageName}}":"30 Mbps",
    "{{billAmount}}":"800",
    "{{billingDate}}":"10 Dec 2026",
    "{{dueDate}}":"15 Dec 2026",
    "{{companyName}}":"ONE ONLINE",
    "{{paymentAmount}}":"800",
    "{{paymentDate}}":"10 Dec 2026",
    "{{transactionId}}":"TXN-DEMO-001",
    "{{connectionDate}}":"10 Dec 2026",
    "{{serviceArea}}":"Chattogram",
    "{{area}}":"Chattogram",
    "{{address}}":"Demo Customer Address",
    "{{dueAmount}}":"500",
    "{{totalPayable}}":"1300",
    "{{paymentMethod}}":"Cash"
  };

  Object.entries(values).forEach(([key,value])=>{
    html=html.split(key).join(value);
  });

  return html;
}

function buildEmailDocument(body){
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
</head>
<body style="margin:0;padding:20px;background:#f3f6f8;font-family:Arial,sans-serif">
<div style="max-width:650px;margin:auto;background:#ffffff;overflow:hidden">
${body}
</div>
</body>
</html>`;
}

function refreshPreview(){
  const html=getCanvasHtml();
  $("previewFrame").srcdoc=buildEmailDocument(sample(html));
}

function setMode(mode){
  $("visualPanel").classList.toggle("hidden",mode!=="visual");
  $("sourcePanel").classList.toggle("hidden",mode!=="source");
  $("previewPanel").classList.toggle("hidden",mode!=="preview");

  ["visualMode","sourceMode","previewMode"].forEach(id=>{
    $(id).classList.remove("active","primary");
  });

  const active={
    visual:"visualMode",
    source:"sourceMode",
    preview:"previewMode"
  }[mode];

  $(active).classList.add("active","primary");

  if(mode==="source"){
    $("sourceHtml").value=getCanvasHtml();
  }

  if(mode==="preview"){
    refreshPreview();
  }
}

$("visualMode").addEventListener("click",()=>{
  setMode("visual");
});

$("sourceMode").addEventListener("click",()=>{
  setMode("source");
});

$("previewMode").addEventListener("click",()=>{
  setMode("preview");
});

$("applySource").addEventListener("click",()=>{
  const source=$("sourceHtml").value;

  $("emailCanvas").innerHTML=source;

  makeBlocksDraggable();
  clearSelection();

  savedRange=null;

  refreshPreview();
  setMode("visual");
  scheduleHistory();

  toast("HTML updated in Visual Editor.");
});

$("templateName").addEventListener("input",()=>{
  $("editorTitle").textContent=$("templateName").value||"Email Template";
  scheduleHistory();
});

$("templateSubject").addEventListener("input",scheduleHistory);

async function saveCurrent(){
  const name=$("templateName").value.trim();

  if(!name){
    toast("Template name is required.");
    return;
  }

  if(!selected){
    toast("Please select or create a template first.");
    return;
  }

  const updated={
    name:name,
    subject:$("templateSubject").value.trim(),
    html:getCanvasHtml()
  };

  const buttons=[$("saveBtn"),$("saveTop")];

  buttons.forEach(b=>{
    b.disabled=true;
    b.dataset.oldText=b.textContent;
    b.textContent="Saving...";
  });

  try{
    await saveRemoteTemplate(selected,updated);

    templates[selected]=updated;

    persist();

    $("editorTitle").textContent=name;

    renderList();
    refreshPreview();
    resetHistory();

    toast("✓ Template saved to Google Sheets!");
  }catch(error){
    console.error(error);
    toast("Save failed: "+error.message);
  }finally{
    buttons.forEach(b=>{
      b.disabled=false;
      b.textContent=b.dataset.oldText||"✓ Save Template";
    });
  }
}

$("saveBtn").addEventListener("click",saveCurrent);
$("saveTop").addEventListener("click",saveCurrent);

$("updatePreview").addEventListener("click",()=>{
  refreshPreview();
  setMode("preview");
});

$("resetBtn").addEventListener("click",async()=>{
  if(!(selected in defaults)){
    toast("This template has no local starter design to reset.");
    return;
  }

  if(!confirm("Restore this template to its original design?"))return;

  try{
    await saveRemoteTemplate(selected,defaults[selected]);

    templates[selected]=clone(defaults[selected]);

    persist();
    selectTemplate(selected);

    toast("Template restored and saved to Google Sheets.");
  }catch(error){
    toast("Reset failed: "+error.message);
  }
});

$("deleteBtn").addEventListener("click",async()=>{
  if(isBuiltInTemplate(selected)){
    toast("Built-in templates cannot be deleted.");
    return;
  }

  if(!selected || !templates[selected])return;

  if(!confirm("এই Custom Template স্থায়ীভাবে Delete করবেন?"))return;

  try{
    await apiCall("deleteTemplate",{id:selected});

    delete templates[selected];

    selected=Object.keys(templates)[0]||"";

    renderList();

    if(selected){
      selectTemplate(selected);
    }else{
      $("editorTitle").textContent="No Templates Found";
      $("templateName").value="";
      $("templateSubject").value="";
      $("emailCanvas").innerHTML="";
      resetHistory();
    }

    toast("Template deleted from Google Sheets.");
  }catch(error){
    console.error(error);
    toast("Delete failed: "+error.message);
  }
});

$("exportBtn").addEventListener("click",()=>{
  const name=$("templateName").value.trim()||"email-template";
  const html=buildEmailDocument(getCanvasHtml());

  const blob=new Blob([html],{type:"text/html;charset=utf-8"});
  const url=URL.createObjectURL(blob);

  const a=document.createElement("a");
  a.href=url;
  a.download=name.replace(/[^a-z0-9-_]/gi,"-")+".html";

  document.body.appendChild(a);
  a.click();
  a.remove();

  URL.revokeObjectURL(url);

  toast("HTML file exported.");
});

$("createBtn").addEventListener("click",createTemplate);

/* =====================================
   UNDO / REDO HISTORY SYSTEM
===================================== */

const undoStack=[];
const redoStack=[];
const MAX_HISTORY=100;

let lastHistoryState=null;
let historyTimer=null;
let restoringHistory=false;

function getHistoryState(){
  return {
    html:getCanvasHtml(),
    name:$("templateName").value,
    subject:$("templateSubject").value
  };
}

function sameHistoryState(a,b){
  return !!a&&!!b&&
    a.html===b.html&&
    a.name===b.name&&
    a.subject===b.subject;
}

function updateHistoryButtons(){
  $("undoBtn").disabled=undoStack.length===0;
  $("redoBtn").disabled=redoStack.length===0;
}

function commitHistory(){
  if(restoringHistory)return;

  const current=getHistoryState();

  if(lastHistoryState&&!sameHistoryState(lastHistoryState,current)){
    undoStack.push(lastHistoryState);

    if(undoStack.length>MAX_HISTORY){
      undoStack.shift();
    }

    redoStack.length=0;
  }

  lastHistoryState=current;

  updateHistoryButtons();
}

function scheduleHistory(){
  if(restoringHistory)return;

  clearTimeout(historyTimer);

  historyTimer=setTimeout(()=>{
    commitHistory();
  },350);
}

function resetHistory(){
  clearTimeout(historyTimer);

  undoStack.length=0;
  redoStack.length=0;

  lastHistoryState=getHistoryState();

  updateHistoryButtons();
}

function restoreHistoryState(state){
  if(!state)return;

  restoringHistory=true;

  clearTimeout(historyTimer);

  $("emailCanvas").innerHTML=state.html;
  $("templateName").value=state.name;
  $("templateSubject").value=state.subject;

  makeBlocksDraggable();
  clearSelection();

  savedRange=null;
  lastSelectionBlock=null;

  $("editorTitle").textContent=state.name||"Email Template";

  lastHistoryState=getHistoryState();

  restoringHistory=false;

  refreshPreview();
  updateHistoryButtons();
}

function undoEdit(){
  clearTimeout(historyTimer);
  commitHistory();

  if(!undoStack.length){
    updateHistoryButtons();
    return;
  }

  const current=getHistoryState();
  const previous=undoStack.pop();

  redoStack.push(current);

  restoreHistoryState(previous);

  toast("Undo successful.");
}

function redoEdit(){
  clearTimeout(historyTimer);
  commitHistory();

  if(!redoStack.length){
    updateHistoryButtons();
    return;
  }

  const current=getHistoryState();
  const next=redoStack.pop();

  undoStack.push(current);

  restoreHistoryState(next);

  toast("Redo successful.");
}

$("undoBtn").addEventListener("click",undoEdit);
$("redoBtn").addEventListener("click",redoEdit);

/* Watch editor changes, including formatting and block movement */
const historyObserver=new MutationObserver(()=>{
  if(!restoringHistory)scheduleHistory();
});

historyObserver.observe($("emailCanvas"),{
  childList:true,
  subtree:true,
  characterData:true,
  attributes:true,
  attributeFilter:["style","href","src"]
});

/* Keyboard shortcuts */
document.addEventListener("keydown",e=>{
  if(!(e.ctrlKey||e.metaKey))return;

  const key=e.key.toLowerCase();

  if(key==="z"){
    e.preventDefault();

    if(e.shiftKey)redoEdit();
    else undoEdit();
  }

  if(key==="y"){
    e.preventDefault();
    redoEdit();
  }
});

/* Track template input changes */
$("templateName").addEventListener("input",scheduleHistory);
$("templateSubject").addEventListener("input",scheduleHistory);

/* Initial history snapshot */
resetHistory();

/* INITIAL LOAD */
renderList();

if(selected){
  selectTemplate(selected);
}

initializeBackend();

})();
