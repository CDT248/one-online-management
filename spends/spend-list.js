/* =========================================
   ONE ONLINE AUTH & PERMISSION SYSTEM
========================================= */

const PAGE_PERMISSION_KEY = "spend-list";

let authResolved = false;
let authData = null;
let permissions = {
  view:false,
  edit:false,
  delete:false
};
let isSystemAdmin = false;
let initialLoadDone = false;

function normalizeKey(value){
  return String(value || "")
    .toLowerCase()
    .trim()
    .replace(/_/g,"-")
    .replace(/\s+/g,"-");
}

function truthy(value){
  return value === true ||
    value === 1 ||
    ["true","1","yes","on","allowed"].includes(String(value).toLowerCase().trim());
}

function isAdminMessage(data){
  if(data.isSystemAdmin === true || data.is_system_admin === true) return true;

  const role = normalizeKey(
    data.role ||
    (data.user && data.user.role) ||
    (data.profile && data.profile.role) ||
    ""
  );

  return [
    "systemadmin",
    "superadmin",
    "system-admin",
    "super-admin"
  ].includes(role);
}

function permissionAliases(){
  return [
    "spend-list",
    "spendlist",
    "spend-history",
    "earn-spend",
    "earn-spend-history"
  ];
}

function findPagePermission(allPermissions){
  const aliases = permissionAliases();

  if(Array.isArray(allPermissions)){
    return allPermissions.find(item=>{
      if(!item || typeof item !== "object") return false;

      const key = normalizeKey(
        item.page_key ||
        item.pageKey ||
        item.key ||
        item.page ||
        item.name ||
        ""
      );

      return aliases.includes(key);
    }) || null;
  }

  if(allPermissions && typeof allPermissions === "object"){
    for(const key of aliases){
      if(allPermissions[key] && typeof allPermissions[key] === "object"){
        return allPermissions[key];
      }
    }
  }

  return null;
}

function readPermissionValue(pagePermission, names){
  if(!pagePermission) return false;

  for(const name of names){
    if(Object.prototype.hasOwnProperty.call(pagePermission,name)){
      return truthy(pagePermission[name]);
    }
  }

  return false;
}

function permissionAllowed(action){
  if(!authResolved) return false;
  if(isSystemAdmin) return true;
  return permissions[action] === true;
}

function denyAction(action){
  if(permissionAllowed(action)) return false;

  showToast(
    action.toUpperCase()+" permission is not available for your account.",
    true
  );

  return true;
}

function showAuthScreen(title,message,showRetry=false){
  document.body.classList.remove("auth-ready");

  document.getElementById("authTitle").textContent=title;
  document.getElementById("authMessage").textContent=message;
  document.getElementById("authRetry").style.display=showRetry?"inline-flex":"none";
  document.getElementById("authScreen").classList.remove("hidden");
}

function hideAuthScreen(){
  document.getElementById("authScreen").classList.add("hidden");
  document.body.classList.add("auth-ready");
}

function requestAuthAgain(){
  showAuthScreen(
    "Checking Permission...",
    "Waiting for account information from ONE ONLINE."
  );

  window.parent.postMessage({
    type:"ONE_ONLINE_AUTH_REQUEST",
    pageKey:PAGE_PERMISSION_KEY
  },"*");

  setTimeout(()=>{
    if(!authResolved){
      showAuthScreen(
        "Authentication Not Received",
        "The parent page has not sent your account permission information. Please reload the main ONE ONLINE page.",
        true
      );
    }
  },5000);
}

function applyPermissions(data){
  authData=data;

  isSystemAdmin=isAdminMessage(data);

  const allPermissions =
    data.permissions ||
    data.userPermissions ||
    data.user_permissions ||
    data.permission ||
    {};

  const pagePermission=findPagePermission(allPermissions);

  if(isSystemAdmin){
    permissions={view:true,edit:true,delete:true};
  }else{
    permissions={
      view:readPermissionValue(pagePermission,["can_view","canView","view"]),
      edit:readPermissionValue(pagePermission,["can_edit","canEdit","edit"]),
      delete:readPermissionValue(pagePermission,["can_delete","canDelete","delete"])
    };
  }

  authResolved=true;

  if(!permissions.view){
    showAuthScreen(
      "Access Denied",
      "You do not have View permission for Earn & Spend History. Please contact your System Admin."
    );
    return;
  }

  hideAuthScreen();

  applyActionVisibility();

  if(!initialLoadDone){
    initialLoadDone=true;
    loadRecords();
  }
}

function applyActionVisibility(){
  document.querySelectorAll(".action-edit").forEach(button=>{
    button.style.display=permissionAllowed("edit")?"grid":"none";
  });

  document.querySelectorAll(".action-delete").forEach(button=>{
    button.style.display=permissionAllowed("delete")?"grid":"none";
  });

  const saveButton=document.getElementById("saveEditBtn");
  if(saveButton) saveButton.style.display=permissionAllowed("edit")?"inline-flex":"none";

  const deleteButton=document.getElementById("confirmDeleteBtn");
  if(deleteButton) deleteButton.style.display=permissionAllowed("delete")?"inline-flex":"none";
}

window.addEventListener("message",event=>{
  if(event.source !== window.parent) return;

  const data=event.data;

  if(!data || data.type!=="ONE_ONLINE_AUTH") return;

  applyPermissions(data);
});

/* =========================================
   CONFIG
========================================= */

const API_URL = "https://script.google.com/macros/s/AKfycbzGaDxG13iSKFgGQAUa9sSsE66Zetjy2kZJuEkAibXhcAHYb1gYioYC8SqooA6-e6v6/exec";

let allRecords = [];
let filteredRecords = [];
let currentType = "all";
let currentPage = 1;
let pageSize = 10;
let busy = false;

/* JSONP API */
function apiCall(params){
  return new Promise((resolve,reject)=>{
    const callbackName="__oo_callback_"+Date.now()+"_"+Math.floor(Math.random()*100000);
    const query=new URLSearchParams({...params,callback:callbackName});
    const script=document.createElement("script");
    let finished=false;

    const timer=setTimeout(()=>{
      finish();
      reject(new Error("Server response timeout. Please try again."));
    },20000);

    function finish(){
      if(finished)return;
      finished=true;
      clearTimeout(timer);
      delete window[callbackName];
      if(script.parentNode)script.parentNode.removeChild(script);
    }

    window[callbackName]=function(response){
      finish();
      if(!response || response.success===false){
        reject(new Error(response && response.message ? response.message : "Request failed."));
        return;
      }
      resolve(response);
    };

    script.onerror=function(){
      finish();
      reject(new Error("Could not connect to Google Apps Script."));
    };

    script.src=API_URL+"?"+query.toString();
    document.body.appendChild(script);
  });
}

/* HELPERS */
function money(value){
  return "৳"+Number(value||0).toLocaleString("en-BD",{maximumFractionDigits:2});
}

function escapeHTML(value){
  return String(value===undefined||value===null?"":value)
    .replace(/&/g,"&amp;").replace(/</g,"&lt;")
    .replace(/>/g,"&gt;").replace(/"/g,"&quot;")
    .replace(/'/g,"&#039;");
}

function normalizeRecord(record){
  const type=String(record.type||"").toLowerCase();
  const date=record.expenseDate||record.date||record.earnDate||record.spendDate||"";

  return {
    row:Number(record.row),
    type:type,
    title:String(record.title||record.ip||record.spendTitle||record.spend_title||""),
    amount:Number(record.amount!==undefined?record.amount:(record.bill||record.spendAmount||record.spend_amount||0)),
    expenseDate:String(date).slice(0,10),
    comment:String(record.comment||"")
  };
}

function showToast(message,isError=false){
  const toast=document.getElementById("toast");
  toast.textContent=message;
  toast.className="toast show"+(isError?" error":"");
  clearTimeout(showToast.timer);
  showToast.timer=setTimeout(()=>toast.className="toast",3200);
}

function setLoading(message="Loading records..."){
  document.getElementById("tableBody").innerHTML=`
    <tr><td colspan="7"><div class="loading">
    <i class="fa-solid fa-spinner fa-spin"></i>${escapeHTML(message)}
    </div></td></tr>`;
}

/* LOAD RECORDS */
async function loadRecords(){
  if(!permissionAllowed("view")) return;
  if(busy)return;

  busy=true;
  setLoading();

  try{
    const response=await apiCall({action:"getRecords"});

    allRecords=(response.records||[])
      .map(normalizeRecord)
      .filter(record=>
        (record.type==="earn"||record.type==="spend") &&
        Number.isFinite(record.row)
      );

    applyFilters();

  }catch(error){
    document.getElementById("tableBody").innerHTML=`
      <tr><td colspan="7"><div class="empty">
      <i class="fa-solid fa-triangle-exclamation"></i>
      ${escapeHTML(error.message)}<br><br>
      <button class="btn btn-primary" onclick="loadRecords()">Retry</button>
      </div></td></tr>`;
    showToast(error.message,true);
  }finally{
    busy=false;
  }
}

/* DATE RANGE SUMMARY */
function getDateRangeRecords(){
  const from=document.getElementById("fromDate").value;
  const to=document.getElementById("toDate").value;

  return allRecords.filter(record=>{
    const date=record.expenseDate;
    if(from && (!date || date<from)) return false;
    if(to && (!date || date>to)) return false;
    return true;
  });
}

function updateStats(){
  const dateRecords=getDateRangeRecords();

  let totalEarn=0;
  let totalSpend=0;

  dateRecords.forEach(record=>{
    if(record.type==="earn") totalEarn+=record.amount;
    if(record.type==="spend") totalSpend+=record.amount;
  });

  const balance=totalEarn-totalSpend;

  document.getElementById("totalEarn").textContent=money(totalEarn);
  document.getElementById("totalSpend").textContent=money(totalSpend);
  document.getElementById("balance").textContent=money(balance);
  document.getElementById("totalRecords").textContent=dateRecords.length.toLocaleString("en-BD");

  const from=document.getElementById("fromDate").value;
  const to=document.getElementById("toDate").value;

  let rangeText="All-time total";

  if(from && to) rangeText=from+" to "+to;
  else if(from) rangeText="From "+from;
  else if(to) rangeText="Up to "+to;

  document.getElementById("totalEarnSub").textContent=
    from||to ? rangeText+" income" : "Total income records";

  document.getElementById("spendStatSub").textContent=
    from||to ? rangeText+" expenses" : "Total expense records";

  document.getElementById("balanceSub").textContent=
    from||to ? rangeText+" balance" : "Earn minus Spend";

  document.getElementById("totalRecordsSub").textContent=
    from||to ? rangeText+" entries" : "Earn + Spend entries";
}

/* FILTERS — debounce search to avoid re-rendering on every keystroke */
let searchDebounceTimer=null;
function handleSearchInput(){
  clearTimeout(searchDebounceTimer);
  searchDebounceTimer=setTimeout(()=>{
    currentPage=1;
    applyFilters();
  },180);
}

function setType(type,button){
  if(!permissionAllowed("view"))return;
  currentType=type;
  document.querySelectorAll(".tab").forEach(tab=>tab.classList.remove("active"));
  button.classList.add("active");
  currentPage=1;
  applyFilters();
}

function applyFilters(){
  if(!permissionAllowed("view"))return;

  updateStats();

  const search=document.getElementById("searchInput").value.toLowerCase().trim();
  const from=document.getElementById("fromDate").value;
  const to=document.getElementById("toDate").value;
  const sort=document.getElementById("sortOrder").value;

  filteredRecords=allRecords.filter(record=>{
    if(currentType!=="all"&&record.type!==currentType)return false;

    const searchable=(
      record.title+" "+record.comment+" "+record.expenseDate+" "+record.type
    ).toLowerCase();

    if(search&&!searchable.includes(search))return false;
    if(from&&(!record.expenseDate||record.expenseDate<from))return false;
    if(to&&(!record.expenseDate||record.expenseDate>to))return false;

    return true;
  });

  if(sort==="newest") filteredRecords.sort((a,b)=>b.expenseDate.localeCompare(a.expenseDate));
  else if(sort==="oldest") filteredRecords.sort((a,b)=>a.expenseDate.localeCompare(b.expenseDate));
  else if(sort==="high") filteredRecords.sort((a,b)=>b.amount-a.amount);
  else if(sort==="low") filteredRecords.sort((a,b)=>a.amount-b.amount);

  currentPage=1;
  renderTable();
}

function resetFilters(){
  if(!permissionAllowed("view"))return;

  document.getElementById("searchInput").value="";
  document.getElementById("fromDate").value="";
  document.getElementById("toDate").value="";
  document.getElementById("sortOrder").value="newest";

  currentType="all";

  document.querySelectorAll(".tab").forEach(tab=>{
    tab.classList.toggle("active",tab.dataset.type==="all");
  });

  applyFilters();
}

function changePageSize(){
  if(!permissionAllowed("view"))return;
  pageSize=Number(document.getElementById("pageSize").value)||10;
  currentPage=1;
  renderTable();
}

/* TABLE */
function renderTable(){
  if(!permissionAllowed("view"))return;

  const tbody=document.getElementById("tableBody");
  const total=filteredRecords.length;
  const totalPages=Math.max(1,Math.ceil(total/pageSize));

  if(currentPage>totalPages)currentPage=totalPages;

  const start=(currentPage-1)*pageSize;
  const end=Math.min(start+pageSize,total);
  const pageRecords=filteredRecords.slice(start,end);

  if(!pageRecords.length){
    tbody.innerHTML=`<tr><td colspan="7"><div class="empty">
      <i class="fa-solid fa-folder-open"></i>No transaction records found.
    </div></td></tr>`;
  }else{
    tbody.innerHTML=pageRecords.map((record,index)=>{
      const sl=start+index+1;
      const typeLabel=record.type==="earn"?"EARN":"SPEND";
      const amountClass=record.type==="earn"?"earn":"spend";

      return `<tr>
        <td>${sl}</td>
        <td><span class="type-badge ${record.type}">${typeLabel}</span></td>
        <td><strong>${escapeHTML(record.title)}</strong></td>
        <td><span class="amount ${amountClass}">${record.type==="earn"?"+":"−"}${money(record.amount)}</span></td>
        <td>${escapeHTML(record.expenseDate||"-")}</td>
        <td><div class="comment-cell" title="${escapeHTML(record.comment)}">${escapeHTML(record.comment||"-")}</div></td>
        <td class="actions-col">
          <div class="actions">
            <button class="action-btn action-view" title="View" onclick="viewRecord(${record.row},'${record.type}')"><i class="fa-solid fa-eye"></i></button>
            ${permissionAllowed("edit")?`<button class="action-btn action-edit" title="Edit" onclick="editRecord(${record.row},'${record.type}')"><i class="fa-solid fa-pen"></i></button>`:""}
            ${permissionAllowed("delete")?`<button class="action-btn action-delete" title="Delete" onclick="deleteRecord(${record.row},'${record.type}')"><i class="fa-solid fa-trash"></i></button>`:""}
          </div>
        </td>
      </tr>`;
    }).join("");
  }

  document.getElementById("tableInfo").textContent=
    total===0?"Showing 0 records":`Showing ${start+1}–${end} of ${total} records`;

  renderPagination(totalPages);
}

function renderPagination(totalPages){
  const container=document.getElementById("pagination");

  let html=`<button onclick="goPage(${currentPage-1})" ${currentPage===1?"disabled":""}>
    <i class="fa-solid fa-chevron-left"></i>
  </button>`;

  const maxButtons=5;
  let first=Math.max(1,currentPage-Math.floor(maxButtons/2));
  let last=Math.min(totalPages,first+maxButtons-1);

  if(last-first+1<maxButtons) first=Math.max(1,last-maxButtons+1);

  for(let i=first;i<=last;i++){
    html+=`<button class="${i===currentPage?"active":""}" onclick="goPage(${i})">${i}</button>`;
  }

  html+=`<button onclick="goPage(${currentPage+1})" ${currentPage===totalPages?"disabled":""}>
    <i class="fa-solid fa-chevron-right"></i>
  </button>`;

  container.innerHTML=html;
}

function goPage(page){
  if(!permissionAllowed("view"))return;
  const totalPages=Math.max(1,Math.ceil(filteredRecords.length/pageSize));
  if(page<1||page>totalPages)return;
  currentPage=page;
  renderTable();
}

/* VIEW */
async function viewRecord(row,type){
  if(!permissionAllowed("view"))return;

  try{
    const response=await apiCall({action:"getOne",type:type,row:row});
    const record=normalizeRecord(response);

    document.getElementById("viewDetails").innerHTML=`
      <div class="detail-item">
        <div class="detail-label">Transaction Type</div>
        <div class="detail-value">${escapeHTML(record.type.toUpperCase())}</div>
      </div>
      <div class="detail-item">
        <div class="detail-label">${type==="earn"?"IP Address":"Spend Title"}</div>
        <div class="detail-value">${escapeHTML(record.title)}</div>
      </div>
      <div class="detail-item">
        <div class="detail-label">Amount</div>
        <div class="detail-value">${money(record.amount)}</div>
      </div>
      <div class="detail-item">
        <div class="detail-label">Transaction Date</div>
        <div class="detail-value">${escapeHTML(record.expenseDate||"-")}</div>
      </div>
      <div class="detail-item full">
        <div class="detail-label">Comment</div>
        <div class="detail-value">${escapeHTML(record.comment||"No comment")}</div>
      </div>
      <div class="detail-item full">
        <div class="detail-label">Sheet Row</div>
        <div class="detail-value">${record.row}</div>
      </div>`;

    openModal("viewModal");
  }catch(error){
    showToast(error.message,true);
  }
}

/* EDIT */
async function editRecord(row,type){
  if(denyAction("edit"))return;

  try{
    const response=await apiCall({action:"getOne",type:type,row:row});
    const record=normalizeRecord(response);

    document.getElementById("editRow").value=row;
    document.getElementById("editType").value=type;
    document.getElementById("editTitle").value=record.title;
    document.getElementById("editAmount").value=record.amount;
    document.getElementById("editDate").value=record.expenseDate;
    document.getElementById("editComment").value=record.comment;

    document.getElementById("editTitleLabel").textContent=
      type==="earn"?"IP Address":"Spend Title";

    document.getElementById("editTitle").placeholder=
      type==="earn"?"Enter IP address":"Enter spend title";

    openModal("editModal");
  }catch(error){
    showToast(error.message,true);
  }
}

async function saveEdit(event){
  event.preventDefault();
  if(denyAction("edit"))return;

  const button=document.getElementById("saveEditBtn");
  if(button.disabled)return;

  const row=Number(document.getElementById("editRow").value);
  const type=document.getElementById("editType").value;
  const title=document.getElementById("editTitle").value.trim();
  const amount=document.getElementById("editAmount").value;
  const date=document.getElementById("editDate").value;
  const comment=document.getElementById("editComment").value.trim();

  if(!title||amount===""||!date){
    showToast("Please fill all required fields.",true);
    return;
  }

  button.disabled=true;
  button.innerHTML='<i class="fa-solid fa-spinner fa-spin"></i> Saving...';

  try{
    const payload={
      action:type==="earn"?"updateEarn":"updateSpend",
      row:row,
      amount:amount,
      date:date,
      expenseDate:date,
      comment:comment
    };

    if(type==="earn"){
      payload.ip=title;
      payload.bill=amount;
    }else{
      payload.title=title;
    }

    const response=await apiCall(payload);
    closeModal("editModal");
    showToast(response.message||"Record updated successfully.");
    await loadRecords();
  }catch(error){
    showToast(error.message,true);
  }finally{
    button.disabled=false;
    button.innerHTML='<i class="fa-solid fa-floppy-disk"></i> Save Changes';
  }
}

/* DELETE */
function deleteRecord(row,type){
  if(denyAction("delete"))return;

  document.getElementById("deleteRow").value=row;
  document.getElementById("deleteType").value=type;
  openModal("deleteModal");
}

async function confirmDelete(){
  if(denyAction("delete"))return;

  const button=document.getElementById("confirmDeleteBtn");
  if(button.disabled)return;

  const row=Number(document.getElementById("deleteRow").value);
  const type=document.getElementById("deleteType").value;

  button.disabled=true;
  button.innerHTML='<i class="fa-solid fa-spinner fa-spin"></i> Deleting...';

  try{
    const response=await apiCall({action:"delete",type:type,row:row});
    closeModal("deleteModal");
    showToast(response.message||"Record archived successfully.");
    await loadRecords();
  }catch(error){
    showToast(error.message,true);
  }finally{
    button.disabled=false;
    button.innerHTML='<i class="fa-solid fa-trash"></i> Yes, Delete';
  }
}

/* MODALS */
function openModal(id){
  document.getElementById(id).classList.add("show");
  document.body.style.overflow="hidden";
}

function closeModal(id){
  document.getElementById(id).classList.remove("show");
  if(!document.querySelector(".modal-overlay.show")){
    document.body.style.overflow="";
  }
}

function overlayClose(event,id){
  if(event.target.id===id)closeModal(id);
}

document.addEventListener("keydown",event=>{
  if(event.key==="Escape"){
    document.querySelectorAll(".modal-overlay.show").forEach(modal=>closeModal(modal.id));
  }
});

/* PDF REPORT */
function makePDFReport(){
  const report=document.getElementById("pdfReport");

  const earn=filteredRecords.filter(r=>r.type==="earn").reduce((sum,r)=>sum+r.amount,0);
  const spend=filteredRecords.filter(r=>r.type==="spend").reduce((sum,r)=>sum+r.amount,0);
  const balance=earn-spend;

  const typeName=currentType==="all"?"All Transactions":currentType.toUpperCase();
  const from=document.getElementById("fromDate").value;
  const to=document.getElementById("toDate").value;

  const dateText=from&&to?from+" to "+to:from?"From "+from:to?"Up to "+to:"All Dates";

  const rows=filteredRecords.map((record,index)=>`
    <tr>
      <td>${index+1}</td>
      <td>${record.type==="earn"?"আয় (EARN)":"খরচ (SPEND)"}</td>
      <td>${escapeHTML(record.title)}</td>
      <td>${money(record.amount)}</td>
      <td>${escapeHTML(record.expenseDate||"-")}</td>
      <td>${escapeHTML(record.comment||"-")}</td>
    </tr>
  `).join("");

  report.innerHTML=`
    <h1>ONE ONLINE</h1>
    <div class="pdf-subtitle">Earn & Spend History Report | ${escapeHTML(typeName)}</div>
    <div class="pdf-subtitle">Date Range: ${escapeHTML(dateText)}</div>
    <div class="pdf-subtitle">রিপোর্ট তৈরির সময়: ${escapeHTML(new Date().toLocaleString("bn-BD"))}</div>
    <div class="pdf-summary">
      <div><strong>মোট আয় (Total Earn)</strong><span>${money(earn)}</span></div>
      <div><strong>মোট খরচ (Total Spend)</strong><span>${money(spend)}</span></div>
      <div><strong>বর্তমান ব্যালেন্স (Balance)</strong><span>${money(balance)}</span></div>
      <div><strong>মোট রেকর্ড</strong><span>${filteredRecords.length}</span></div>
    </div>
    <table>
      <thead>
        <tr>
          <th style="width:5%">SL</th>
          <th style="width:13%">ধরন</th>
          <th style="width:22%">নাম / IP</th>
          <th style="width:15%">পরিমাণ</th>
          <th style="width:15%">তারিখ</th>
          <th style="width:30%">মন্তব্য</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
    <div class="pdf-footer">ONE ONLINE | Management System</div>
  `;

  return report;
}

async function exportPDF(){
  if(!permissionAllowed("view"))return;

  if(!filteredRecords.length){
    showToast("No records available to export.",true);
    return;
  }

  if(!window.jspdf||!window.jspdf.jsPDF||!window.html2canvas){
    showToast("PDF library could not load. Please refresh the page.",true);
    return;
  }

  const confirmed=window.confirm(
    "আপনি কি PDF তৈরি করতে চান?\n\n"+
    "রেকর্ড সংখ্যা: "+filteredRecords.length+"\n"+
    "PDF-এ বাংলা লেখা ও বর্তমান Filter করা ডাটা থাকবে।\n\n"+
    "PDF তৈরি করতে OK চাপুন।"
  );

  if(!confirmed)return;

  const button=document.querySelector('.header-actions button[onclick="exportPDF()"]');
  const originalText=button.innerHTML;

  button.disabled=true;
  button.innerHTML='<i class="fa-solid fa-spinner fa-spin"></i> Preparing PDF...';

  try{
    const report=makePDFReport();

    if(document.fonts&&document.fonts.ready){
      await document.fonts.ready;
      await document.fonts.load('400 14px "Noto Sans Bengali"');
      await document.fonts.load('700 14px "Noto Sans Bengali"');
    }

    await new Promise(resolve=>setTimeout(resolve,300));

    const canvas=await html2canvas(report,{
      scale:2,backgroundColor:"#ffffff",useCORS:true,
      logging:false,windowWidth:1200
    });

    const {jsPDF}=window.jspdf;

    const pdf=new jsPDF({
      orientation:"landscape",unit:"mm",format:"a4",compress:true
    });

    const pageWidth=287;
    const usableHeight=200;
    const margin=5;

    const imageHeightMM=canvas.height*(pageWidth/canvas.width);
    const pageCount=Math.ceil(imageHeightMM/usableHeight);
    const sliceHeightPx=Math.floor(usableHeight*(canvas.width/pageWidth));

    for(let page=0;page<pageCount;page++){
      if(page>0)pdf.addPage();

      const sourceY=page*sliceHeightPx;
      const currentSliceHeight=Math.min(sliceHeightPx,canvas.height-sourceY);

      const pageCanvas=document.createElement("canvas");
      pageCanvas.width=canvas.width;
      pageCanvas.height=currentSliceHeight;

      const ctx=pageCanvas.getContext("2d");
      ctx.fillStyle="#ffffff";
      ctx.fillRect(0,0,pageCanvas.width,pageCanvas.height);

      ctx.drawImage(
        canvas,
        0,sourceY,canvas.width,currentSliceHeight,
        0,0,canvas.width,currentSliceHeight
      );

      const sliceData=pageCanvas.toDataURL("image/jpeg",0.95);
      const sliceHeightMM=currentSliceHeight*(pageWidth/canvas.width);

      pdf.addImage(sliceData,"JPEG",margin,margin,pageWidth,sliceHeightMM,undefined,"FAST");
    }

    const today=new Date().toISOString().slice(0,10);
    pdf.save("ONE-ONLINE-Earn-Spend-"+today+".pdf");
    showToast("বাংলা সহ PDF সফলভাবে তৈরি হয়েছে।");

  }catch(error){
    console.error(error);
    showToast("PDF তৈরি করা যায়নি: "+error.message,true);
  }finally{
    button.disabled=false;
    button.innerHTML=originalText;
    document.getElementById("pdfReport").innerHTML="";
  }
}

/* THEME SYNC */
function applyTheme(theme){
  if(!theme)return;
  document.body.setAttribute("data-theme",theme);
}

function syncTheme(){
  try{
    const saved=localStorage.getItem("one_online_theme");
    if(saved)applyTheme(saved);
  }catch(error){}
}

window.addEventListener("storage",event=>{
  if(event.key==="one_online_theme")applyTheme(event.newValue);
});

window.addEventListener("message",event=>{
  if(event.source!==window.parent)return;
  if(event.data&&event.data.type==="ONE_ONLINE_THEME"){
    applyTheme(event.data.theme||event.data.value);
  }
});

/* INITIALIZE */
syncTheme();

window.addEventListener("load",()=>{
  requestAuthAgain();
});
