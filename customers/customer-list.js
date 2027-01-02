const API_URL="https://script.google.com/macros/s/AKfycbxrhL_45Ey9QHICYzpNdsYRapqRZv36fzyEORs02MCnlAuju8yF-s5bDOfxY_l5qNrG/exec";
// Separate Earn & Spend Apps Script. Customer Management API above remains unchanged.
const EARN_SPEND_API_URL="https://script.google.com/macros/s/AKfycbzGaDxG13iSKFgGQAUa9sSsE66Zetjy2kZJuEkAibXhcAHYb1gYioYC8SqooA6-e6v6/exec";

const PAGE_PERMISSION_KEY="total-customer";
let LOGGED_IN_USER={id:"",name:"",email:"",role:"",actorLabel:"System"};
function currentActor(){return LOGGED_IN_USER.actorLabel||LOGGED_IN_USER.name||LOGGED_IN_USER.email||"System";}
let PAGE_ACCESS={authenticated:false,view:false,add:false,edit:false,delete:false,systemAdmin:false};

function permissionBool(value){
 return value===true || ["true","1","yes","on"].includes(String(value??"").trim().toLowerCase());
}
function normalizePermissionKey(value){
 return String(value??"").trim().toLowerCase()
  .replace(/[_.\s]+/g,"-").replace(/-+/g,"-");
}
function isCustomerPageKey(value){
 return ["customer-list","total-customer","total-customers","totalcustomer","customers"]
  .includes(normalizePermissionKey(value));
}
function findPagePermission(all){
 // Parent index versions may send an array of rows or an object keyed by page_key.
 if(Array.isArray(all)){
  return all.find(p=>p && typeof p==="object" && isCustomerPageKey(
   p.page_key ?? p.pageKey ?? p.key ?? p.page ?? p.name ?? p.slug
  )) || null;
 }
 if(all && typeof all==="object"){
  // Common wrapper shapes used by permission loaders.
  for(const wrapper of [all.permissions,all.userPermissions,all.pages,all.items,all.data]){
   if(wrapper && wrapper!==all){
    const found=findPagePermission(wrapper);
    if(found)return found;
   }
  }
  // Object keyed by page key (e.g. {"customer-list": {can_view:true}}).
  for(const [key,value] of Object.entries(all)){
   if(isCustomerPageKey(key)){
    if(value && typeof value==="object")return value;
    if(typeof value==="boolean")return {can_view:value};
   }
  }
 }
 return null;
}
function applyPagePermissions(message){
 const user=message.user||{};
 const uid=String(message.userId||user.id||user.user_id||"");
 const email=String(message.userEmail||user.email||"");
 const name=String(message.userName||user.name||user.full_name||message.fullName||email||"Unknown User");
 const roleName=String(message.role||user.role||"");
 LOGGED_IN_USER={id:uid,name:name,email:email,role:roleName,
  actorLabel:email?`${name} (${email})`:name};
 const role=String(message.role||user.role||"").toLowerCase().replace(/[\s-]+/g,"_");
 const isAdmin=message.isSystemAdmin===true || message.isSystemAdmin==="true" ||
   ["system_admin","systemadmin","super_admin","superadmin"].includes(role);
 const p=findPagePermission(message.permissions||message.userPermissions||message.user_permissions||[]);
 PAGE_ACCESS={
  authenticated:true,
  systemAdmin:isAdmin,
  view:isAdmin || !!(p && permissionBool(p.can_view ?? p.view ?? p.view_permission)),
  add:isAdmin || !!(p && permissionBool(p.can_add ?? p.add ?? p.add_permission)),
  edit:isAdmin || !!(p && permissionBool(p.can_edit ?? p.edit ?? p.edit_permission)),
  delete:isAdmin || !!(p && permissionBool(p.can_delete ?? p.delete ?? p.delete_permission))
 };
 if(!PAGE_ACCESS.view){
  document.body.classList.remove("auth-pending","auth-ready");
  document.body.classList.add("auth-denied");
  document.getElementById("permissionGateTitle").textContent="Access Denied";
  document.getElementById("permissionGateText").textContent=
   "You do not have View permission for Total Customer. Please contact your System Admin.";
  return;
 }
 document.body.classList.remove("auth-pending","auth-denied");
 document.body.classList.add("auth-ready");
 applyActionPermissions();
 loadCustomers();
}
function hasPagePermission(action){
 return PAGE_ACCESS.systemAdmin || PAGE_ACCESS[action]===true;
}
function denyAction(action){
 if(hasPagePermission(action))return false;
 showNotice("You do not have "+action.toUpperCase()+" permission for Total Customer.","err");
 return true;
}
function applyActionPermissions(){
 const addButton=document.querySelector('.top .actions button[onclick*="add-customer.html"]');
 if(addButton)addButton.hidden=!hasPagePermission("add");
 document.querySelectorAll(".mini.edit,.mini.collect,.mini.duepay,.mini.renew")
  .forEach(el=>el.hidden=!hasPagePermission("edit"));
 document.querySelectorAll(".mini.delete")
  .forEach(el=>el.hidden=!hasPagePermission("delete"));
 document.querySelectorAll(".actionset").forEach(set=>{
  const visible=[...set.querySelectorAll("button")].filter(b=>!b.hidden);
  set.style.gridTemplateColumns=`repeat(${Math.max(1,Math.min(3,visible.length))},minmax(0,1fr))`;
 });
}
/* PORTAL AUTH HANDSHAKE
   Listen first, then request the current session from the parent portal.
   This handles the case where the portal sent ONE_ONLINE_AUTH before this
   iframe finished loading. It does not grant permissions by itself. */
let portalAuthReceived=false;
let portalAuthRequestTimer=null;
let portalAuthWaitTimer=null;
function requestPortalAuth(){
 if(window.parent===window)return;
 try{
  window.parent.postMessage({type:"ONE_ONLINE_AUTH_REQUEST",pageKey:PAGE_PERMISSION_KEY},"*");
 }catch(error){}
}
window.addEventListener("message",event=>{
 if(event.source!==window.parent)return;
 const data=event.data||{};
 if(data.type!=="ONE_ONLINE_AUTH")return;
 portalAuthReceived=true;
 if(portalAuthRequestTimer){clearInterval(portalAuthRequestTimer);portalAuthRequestTimer=null;}
 if(portalAuthWaitTimer){clearTimeout(portalAuthWaitTimer);portalAuthWaitTimer=null;}
 applyPagePermissions(data);
});
if(window.parent!==window){
 requestPortalAuth();
 portalAuthRequestTimer=setInterval(()=>{
  if(!portalAuthReceived)requestPortalAuth();
  else if(portalAuthRequestTimer){clearInterval(portalAuthRequestTimer);portalAuthRequestTimer=null;}
 },1000);
 portalAuthWaitTimer=setTimeout(()=>{
  if(portalAuthReceived)return;
  document.body.classList.remove("auth-pending","auth-ready");
  document.body.classList.add("auth-denied");
  const title=document.getElementById("permissionGateTitle");
  const message=document.getElementById("permissionGateText");
  if(title)title.textContent="Portal Permission Response Missing";
  if(message)message.textContent="Portal থেকে permission response পাওয়া যায়নি। Portal page refresh করে আবার Total Customer খুলুন। যদি সমস্যা থাকে, parent portal-এর ONE_ONLINE_AUTH_REQUEST handler পরীক্ষা করতে হবে।";
  if(portalAuthRequestTimer){clearInterval(portalAuthRequestTimer);portalAuthRequestTimer=null;}
 },12000);
}


let customers=[];
let currentCustomer=null;
let currentPage=1;
let pageSize=25;
let filteredCustomers=[];

/* THEME */
function applyTheme(){
 let theme="light";
 try{theme=localStorage.getItem("one_online_theme")||"light"}catch(e){}
 document.body.dataset.theme=["light","dark","funny"].includes(theme)?theme:"light";
}
applyTheme();
window.addEventListener("storage",e=>{
 if(e.key==="one_online_theme")applyTheme();
});
window.addEventListener("focus",applyTheme);
document.addEventListener("visibilitychange",()=>{
 if(!document.hidden)applyTheme();
});

/* CARD AND FILTER SETTINGS */
const CARD_SETTINGS_KEY="one_online_customer_card_settings";
const CARD_SETTINGS=[
 {key:"total",element:"statCardTotal",input:"showCardTotal"},
 {key:"active",element:"statCardActive",input:"showCardActive"},
 {key:"due",element:"statCardDue",input:"showCardDue"},
 {key:"outstanding",element:"statCardOutstanding",input:"showCardOutstanding"},
 {key:"filters",element:"customerToolbar",input:"showFilterBar"}
];

function getCardSettings(){
 const defaults={total:true,active:true,due:true,outstanding:true,filters:true};
 try{
  const saved=JSON.parse(localStorage.getItem(CARD_SETTINGS_KEY)||"{}");
  return {...defaults,...saved};
 }catch(e){return defaults}
}
function applyCardSettings(){
 const settings=getCardSettings();
 CARD_SETTINGS.forEach(card=>{
  const visible=settings[card.key]!==false;
  const element=document.getElementById(card.element);
  const input=document.getElementById(card.input);
  if(element)element.classList.toggle("card-hidden",!visible);
  if(input)input.checked=visible;
 });
}
function openCardSettings(){
 if(denyAction("view"))return;
 applyCardSettings();
 openModal("cardSettingsModal");
}
function updateCardSettings(){
 const settings={};
 CARD_SETTINGS.forEach(card=>{
  const input=document.getElementById(card.input);
  settings[card.key]=input?input.checked:true;
 });
 try{localStorage.setItem(CARD_SETTINGS_KEY,JSON.stringify(settings))}catch(e){}
 applyCardSettings();
}
function resetCardSettings(){
 const defaults={total:true,active:true,due:true,outstanding:true,filters:true};
 try{localStorage.setItem(CARD_SETTINGS_KEY,JSON.stringify(defaults))}catch(e){}
 applyCardSettings();
}
applyCardSettings();

/* API */
async function apiGet(action,params={}){
 const url=new URL(API_URL);
 url.searchParams.set("action",action);
 Object.entries(params).forEach(([k,v])=>url.searchParams.set(k,v));
 const res=await fetch(url.toString(),{method:"GET",cache:"no-store",redirect:"follow"});
 let data;
 try{data=await res.json()}catch(e){throw new Error("API did not return valid JSON. Check the Apps Script deployment and access settings.")}
 if(!res.ok||!data.success)throw new Error(data.message||"API request failed");
 return data;
}
async function apiPost(action,data){
 const res=await fetch(API_URL,{
  method:"POST",
  headers:{"Content-Type":"text/plain;charset=utf-8"},
  body:JSON.stringify({action,data}),
  cache:"no-store",redirect:"follow"
 });
 let result;
 try{result=await res.json()}catch(e){throw new Error("API did not return valid JSON. Check the Apps Script deployment and access settings.")}
 if(!res.ok||!result.success)throw new Error(result.message||"API request failed");
 return result;
}

/* EARN & SPEND LEDGER SYNC — JSONP avoids cross-origin POST restrictions in Apps Script. */
function localISODate(){
 const d=new Date();
 return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
}
function ledgerJSONP(action,data={}){
 return new Promise((resolve,reject)=>{
  const callbackName="__oneOnlineLedger_"+Date.now()+"_"+Math.random().toString(36).slice(2);
  const url=new URL(EARN_SPEND_API_URL);
  url.searchParams.set("action",action);
  url.searchParams.set("callback",callbackName);
  Object.entries(data).forEach(([key,value])=>{
   if(value!==undefined&&value!==null)url.searchParams.set(key,typeof value==="object"?JSON.stringify(value):String(value));
  });
  const script=document.createElement("script");
  let finished=false;
  const cleanup=()=>{
   if(finished)return;finished=true;
   clearTimeout(timer);script.remove();
   try{delete window[callbackName]}catch(e){window[callbackName]=undefined}
  };
  const timer=setTimeout(()=>{cleanup();reject(new Error("Earn/Spend API response timeout"))},20000);
  window[callbackName]=(result)=>{
   cleanup();
   if(result&& (result.success===false||result.ok===false||String(result.status||"").toLowerCase()==="error")){
    reject(new Error(result.message||result.error||"Earn/Spend API rejected the record"));
   }else resolve(result||{});
  };
  script.onerror=()=>{cleanup();reject(new Error("Earn/Spend API could not be reached. Check Web App deployment access."))};
  script.src=url.toString();
  document.head.appendChild(script);
 });
}
async function addEarnRecord(customer,amount,mode,method,note){
 const date=localISODate();
 const ip=String(customer.ip||customer.IP||"");
 const comment=[
  mode==="due"?"Due Payment Collected":"Customer Bill Collected",
  customer.name?"Customer: "+customer.name:"",
  method?"Method: "+method:"",
  note?"Note: "+note:""
 ].filter(Boolean).join(" | ");
 return ledgerJSONP("addEarn",{
  ip,IP:ip,bill:Number(amount||0),amount:Number(amount||0),date,earnDate:date,comment
 });
}
async function addSpendRecord(customer){
 const date=localISODate();
 const amount=Number(customer.internetBill||0);
 const title="Internet Bill Renewal - "+String(customer.name||"Customer")+(customer.ip?" ("+customer.ip+")":"");
 const comment="Automatic expense from Customer List · Customer ID: "+String(customer.id||"")+
  (customer.ip?" · IP: "+customer.ip:"");
 return ledgerJSONP("addSpend",{
  title,spendTitle:title,amount,spendAmount:amount,
  expenseDate:date,spendDate:date,date,comment
 });
}

/* HELPERS */
function money(n){
 return "৳"+Number(n||0).toLocaleString("en-BD",{maximumFractionDigits:2});
}
function boolValue(v){
 return v===true||["true","1","yes","on"].includes(String(v??"").toLowerCase());
}
function esc(v){
 return String(v??"").replace(/[&<>"']/g,c=>({
  "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
 }[c]));
}
function showNotice(message,type="ok"){
 const el=document.getElementById("notice");
 el.textContent=message;
 el.className="notice "+type;
 window.scrollTo({top:0,behavior:"smooth"});
 setTimeout(()=>{el.className="notice"},5000);
}

/* FAST + RELIABLE CUSTOMER LOADING
   - Paint local cache immediately.
   - Always fetch fresh server data in the background.
   - Refresh button bypasses any in-flight request and browser cache.
   - Sequence IDs prevent an older response overwriting newer data.
*/
const CUSTOMER_CACHE_KEY="one_online_total_customers_cache_v4";
let customerLoadPromise=null;
let customerLoadSequence=0;
function renderCustomerData(list){
 customers=Array.isArray(list)?list:[];
 currentPage=1;
 updateStats();
 populateAreas();
 renderCustomers();
}
function readCustomerCache(){
 try{
  const raw=localStorage.getItem(CUSTOMER_CACHE_KEY);
  if(!raw)return null;
  const parsed=JSON.parse(raw);
  return Array.isArray(parsed?.customers)?parsed.customers:null;
 }catch(e){return null}
}
function writeCustomerCache(list){
 try{
  const compact=JSON.stringify({savedAt:Date.now(),customers:list});
  if(compact.length<4500000)localStorage.setItem(CUSTOMER_CACHE_KEY,compact);
 }catch(e){}
}
function setRefreshButton(loading){
 const btn=document.getElementById("refreshCustomersBtn");
 if(!btn)return;
 btn.disabled=!!loading;
 btn.textContent=loading?"⟳ Refreshing…":"↻ Refresh";
}
async function refreshCustomers(){
 return loadCustomers({force:true,showRefresh:true});
}
async function loadCustomers(options={}){
 if(!PAGE_ACCESS.authenticated || !hasPagePermission("view"))return null;
 const grid=document.getElementById("customerGrid");
 const cached=readCustomerCache();
 if(cached && !options.skipCache){
  renderCustomerData(cached);
 }else if(!cached){
  grid.innerHTML='<tr><td colspan="10" class="loading"><span class="page-loader"></span> Loading customer records…</td></tr>';
 }
 if(customerLoadPromise && !options.force)return customerLoadPromise;
 const seq=++customerLoadSequence;
 if(options.showRefresh)setRefreshButton(true);
 const request=(async()=>{
  try{
   const data=await apiGet("getCustomers");
   const fresh=Array.isArray(data.customers)?data.customers:[];
   if(seq===customerLoadSequence){
    writeCustomerCache(fresh);
    renderCustomerData(fresh);
    if(options.showRefresh)showNotice("Customer list refreshed successfully.");
   }
   return data;
  }catch(err){
   if(seq===customerLoadSequence){
    if(!cached){
     grid.innerHTML='<tr><td colspan="10" class="empty">Could not load customers: '+esc(err.message)+' <button type="button" onclick="refreshCustomers()">Try Again</button></td></tr>';
    }
    showNotice(cached?"Showing saved customer data. Refresh failed: "+err.message:err.message,"err");
   }
   return null;
  }finally{
   if(seq===customerLoadSequence){
    customerLoadPromise=null;
    if(options.showRefresh)setRefreshButton(false);
   }
  }
 })();
 customerLoadPromise=request;
 return request;
}
function displayMonthDate(value){
 if(value===null||value===undefined||value==="")return "—";
 const s=String(value).trim();
 const m=s.match(/^(\d{4})-(\d{2})-(\d{2})/);
 if(!m)return s;
 const d=new Date(Number(m[1]),Number(m[2])-1,Number(m[3]));
 if(Number.isNaN(d.getTime()))return s;
 const label=d.toLocaleDateString("en-GB",{day:"2-digit",month:"long",year:"numeric"});
 const tm=s.match(/[T ](\d{2}:\d{2})/);
 return label+(tm?" · "+tm[1]:"");
}
function dateOnly(value){
 if(!value)return null;
 const m=String(value).match(/^(\d{4})-(\d{2})-(\d{2})/);
 if(!m)return null;
 return new Date(Number(m[1]),Number(m[2])-1,Number(m[3]));
}
function billingState(c){
 if(String(c.status||"active").toLowerCase()!=="active")return "inactive";
 const billDate=dateOnly(c.billingDate);
 if(!billDate)return "active";
 const today=new Date();
 today.setHours(0,0,0,0);
 const diff=Math.round((billDate-today)/86400000);
 if(diff<=0)return "due";
 if(diff<=3)return "upcoming";
 return "active";
}
function updateStats(){
 const active=customers.filter(c=>billingState(c)==="active");
 const due=customers.filter(c=>billingState(c)==="due");
 const totalDue=customers.reduce((s,c)=>s+Number(c.dueAmount||0),0);
 document.getElementById("totalStat").textContent=customers.length;
 document.getElementById("activeStat").textContent=active.length;
 document.getElementById("dueStat").textContent=due.length;
 document.getElementById("amountStat").textContent=money(totalDue);
 applyCardSettings();
}
function populateAreas(){
 const select=document.getElementById("areaFilter");
 const old=select.value;
 const areas=[...new Set(customers.map(c=>c.area).filter(Boolean))].sort();
 select.innerHTML='<option value="all">All Areas</option>'+
  areas.map(a=>'<option value="'+esc(a)+'">'+esc(a)+'</option>').join("");
 select.value=areas.includes(old)?old:"all";
}

/* PAGINATION */
function changePage(n){
 currentPage+=n;
 renderCustomers();
}
function changePageSize(){
 pageSize=Number(document.getElementById("pageSize").value)||25;
 currentPage=1;
 renderCustomers();
}

/* RENDER CUSTOMERS */
function renderCustomers(){
 const q=document.getElementById("searchInput").value.trim().toLowerCase();
 const status=document.getElementById("statusFilter").value;
 const due=document.getElementById("dueFilter").value;
 const area=document.getElementById("areaFilter").value;

 filteredCustomers=customers.filter(c=>{
  const hay=[
   c.id,c.customerId,c.customerCode,c.name,c.phone,
   c.altPhone,c.ip,c.packageName,c.package,c.area,c.email,c.address
  ].join(" ").toLowerCase();
  const state=billingState(c);
  return (!q||hay.includes(q))&&
   (status==="all"||state===status)&&
   (due==="all"||
    (due==="due"&&Number(c.dueAmount||0)>0)||
    (due==="clear"&&Number(c.dueAmount||0)<=0))&&
   (area==="all"||c.area===area);
 });

 const total=filteredCustomers.length;
 const pages=Math.max(1,Math.ceil(total/pageSize));
 currentPage=Math.min(currentPage,pages);
 const from=(currentPage-1)*pageSize;
 const list=filteredCustomers.slice(from,from+pageSize);

 document.getElementById("resultCount").textContent=
  "Showing "+(total?from+1:0)+"–"+Math.min(from+pageSize,total)+" of "+total;
 document.getElementById("pageInfo").textContent=
  "Page "+currentPage+" of "+pages+" · "+total.toLocaleString()+" customers";
 document.getElementById("prevPage").disabled=currentPage<=1;
 document.getElementById("nextPage").disabled=currentPage>=pages;

 const body=document.getElementById("customerGrid");
 if(!list.length){
  body.innerHTML='<tr><td colspan="10" class="empty">No customer found for this search or filter.</td></tr>';
  return;
 }

 body.innerHTML=list.map((c,i)=>{
  const state=billingState(c);
  const badge={active:"Active",upcoming:"Upcoming",due:"Due",inactive:"Inactive"}[state];
  const id=esc(c.id);
  const profit=Number(c.customerBill||0)-Number(c.internetBill||0);
  const productText=(c.products||[])
   .map(p=>p.productName||p.model||p.productType)
   .filter(Boolean).join(", ");

  return `<tr>
   <td class="sl">${String(from+i+1).padStart(2,"0")}</td>
   <td><span class="status ${state}">${badge}</span></td>
   <td class="ipcell">
    <strong>${esc(c.ip||"—")}</strong>
    <span class="mutedline">${esc(c.routerModel||c.onuModel||"")}</span>
   </td>
   <td class="namecell">
    <strong>${esc(c.name||"—")}</strong>
    <span>${esc(c.phone||"—")}</span>
    <span>${esc(c.altPhone||"")}</span>
    ${c.email?`<span>${esc(c.email)}</span>`:""}
   </td>
   <td>
    <span class="status">${esc(c.packageName||c.package||"Internet")}</span>
    <div class="money income">${money(c.customerBill)}</div>
    <div class="money cost">Office: ${money(c.internetBill)}</div>
    <div class="mutedline">Profit:
     <b style="color:${profit>=0?'var(--green)':'var(--red)'}">${money(profit)}</b>
    </div>
   </td>
   <td>
    <span class="status ${state}">${esc(c.billingDate?displayMonthDate(c.billingDate):"No date")}</span>
    <div class="money due">Due: ${money(c.dueAmount)}</div>
    ${c.dueReason?`<span class="mutedline">${esc(c.dueReason)}</span>`:""}
   </td>
   <td>
   <div class="money cost">${money(c.internetBill)}</div>
   <span class="mutedline">Renew date: ${esc(c.renewDate?displayMonthDate(c.renewDate):"Not set")}</span>
   <span class="mutedline">Last renew: ${esc(displayMonthDate(c.internetBillLastRenewedAt))}</span>
   </td>
   <td class="area">
    <strong>${esc(c.area||"—")}</strong>
    <span>${esc(c.address||"")}</span>
    <span>${esc(c.location||"")}</span>
   </td>
   <td>
    ${esc(c.email||"—")}
    <span class="mutedline">${productText?esc(productText):""}</span>
   </td>
   <td class="action-cell">
    <div class="actionset">
     <button type="button" class="mini info" title="View complete customer information" onclick="viewDetails('${id}')">
      <img class="action-icon" src="https://cdn-icons-png.flaticon.com/128/8860/8860818.png" alt=""><span>View Details</span>
     </button>
     <button type="button" class="mini edit" title="Edit customer information" onclick="openEdit('${id}')">
      <img class="action-icon" src="https://cdn-icons-png.flaticon.com/128/17703/17703651.png" alt=""><span>Edit Customer</span>
     </button>
     <button type="button" class="mini collect" title="Collect monthly customer bill" onclick="openPayment('${id}','bill')">
      <img class="action-icon" src="https://cdn-icons-png.flaticon.com/128/11892/11892779.png" alt=""><span>Bill Collect</span>
     </button>
     <button type="button" class="mini duepay" title="Collect outstanding due" onclick="openPayment('${id}','due')">
      <img class="action-icon" src="https://cdn-icons-png.flaticon.com/128/18293/18293505.png" alt=""><span>Due Pay</span>
     </button>
     <button type="button" class="mini renew" title="Renew office Internet Bill only" onclick="renewInternetBill('${id}')">
      <img class="action-icon" src="https://cdn-icons-png.flaticon.com/128/2267/2267901.png" alt=""><span>IP Renew</span>
     </button>
     <button type="button" class="mini delete" title="Delete customer" onclick="removeCustomer('${id}')">
      <img class="action-icon" src="https://cdn-icons-png.flaticon.com/128/17703/17703648.png" alt=""><span>Delete Customer</span>
     </button>
    </div>
   </td>
  </tr>`;
 }).join("");
 applyActionPermissions();
}

/* MODALS */
function openModal(id){document.getElementById(id).classList.add("show")}
function closeModal(id){document.getElementById(id).classList.remove("show")}
function backdropClose(e,id){if(e.target.id===id)closeModal(id)}
function byId(id){return customers.find(c=>String(c.id)===String(id))}

/* CONFIRMATION */
let confirmResolver=null;
function customConfirm(message,title="Please Confirm",buttonText="Confirm"){
 return new Promise(resolve=>{
  if(confirmResolver){confirmResolver(false);confirmResolver=null}
  confirmResolver=resolve;
  document.getElementById("confirmTitle").textContent=title;
  document.getElementById("confirmMessage").textContent=message;
  document.getElementById("confirmYes").textContent=buttonText;
  openModal("confirmModal");
 });
}
function resolveConfirm(result){
 closeModal("confirmModal");
 if(confirmResolver){
  const resolve=confirmResolver;
  confirmResolver=null;
  resolve(result);
 }
}

/* VIEW CUSTOMER: complete read-only customer form and histories */
async function viewDetails(id){
 if(denyAction("view"))return;
 const body=document.getElementById("detailsBody");
 body.innerHTML='<div class="loading">Loading complete customer information...</div>';
 document.getElementById("detailsTitle").textContent="View Customer";
 openModal("detailsModal");
 try{
  const d=await apiGet("getCustomerDetails",{id});
  const c=d.customer||{};
  if(!c.id && !c.customerCode && !c.name)throw new Error("Customer details were not returned by the API.");
  currentCustomer=c;
  document.getElementById("detailsTitle").textContent=(c.name||"Customer")+" · View Customer";

  const value=v=>(v===null||v===undefined||String(v).trim()==="")?"—":String(v);
  const field=(label,v,full=false)=>`<div class="view-field${full?' full':''}"><label>${esc(label)}</label><span class="value">${esc(value(v))}</span></div>`;
  const section=(title,count="")=>`<div class="view-subtitle"><span>${esc(title)}</span>${count!==""?`<span>${esc(count)}</span>`:""}</div>`;
  const list=(items,empty)=>items&&items.length?items.map(x=>x).join(""):`<div class="view-empty">${esc(empty)}</div>`;
  const yesNo=v=>boolValue(v)?"ON":"OFF";
  const products=d.products||c.products||[];
  // ONU/Fiber may be stored in the customer columns OR as customer products.
  // Support both the current API field names and common legacy aliases.
  const productText=(keys)=>products.filter(p=>{
    const hay=[p.productType,p.productName,p.model,p.serial,p.mac,p.note].join(" ").toLowerCase();
    return keys.some(k=>hay.includes(k));
  }).map(p=>[p.productName,p.model,p.serial,p.mac,p.note].filter(Boolean).join(" · ")).filter(Boolean).join(" | ");
  const onuInfo=c.onu||c.onuMac||c.onuModel||c.routerModel||c.router||c.routerMac||productText(["onu","router"]);
  const fiberInfo=c.fiber||c.fiberInfo||c.fiberType||c.fiberCore||c.faibar||c.fiberCable||productText(["fiber","faibar","ফাইবার"]);
  const asObjects=(rows,keys)=> (Array.isArray(rows)?rows:[]).map(row=>{
   if(!Array.isArray(row))return row||{};
   const obj={};keys.forEach((key,i)=>obj[key]=row[i] instanceof Date?String(row[i]):row[i]);
   return obj;
  });
  const payments=asObjects(d.payments,["paymentId","customerId","customerName","amount","method","previousDue","remainingDue","note","collectedBy","paymentDate","createdAt"]);
  const collections=asObjects(d.collectionHistory,["collectionId","customerId","customerName","ipAddress","collectDate","collectAmount","paymentMethod","previousBillingDate","nextBillingDate","previousDue","remainingDue","note","collectedBy","createdAt"]);
  const renewals=asObjects(d.internetBillHistory,["renewalId","customerId","customerName","ipAddress","internetBillAmount","renewalDate","previousInternetDueDate","nextInternetDueDate","renewType","renewedBy","note","createdAt"]);
  const history=Array.isArray(d.history)?d.history:[];

  let out=`<div class="view-summary"><div class="view-summary-main"><strong>${esc(value(c.name))}</strong><span>Customer Code: ${esc(value(c.customerCode))} · Customer ID: ${esc(value(c.id))}</span></div><div class="view-summary-tags"><span class="view-tag">${esc(value(c.status||"active").toUpperCase())}</span><span class="view-tag">${esc(value(c.ip||"No IP"))}</span></div></div>`;

  out+=section("PERSONAL & CONTACT INFORMATION");
  out+='<div class="view-form-grid">'+[
   field("Customer Name",c.name),field("Customer Code",c.customerCode),
   field("Mobile Number",c.phone),field("Alternative Mobile",c.altPhone),
   field("Customer Gmail",c.email),field("IP Address",c.ip),
   field("Area / Zone",c.area),field("Location",c.location),
   field("Full Address",c.address,true),
   (`<div class="view-field full"><label>Google Map Link</label><span class="value">${c.mapLink && /^https?:\/\//i.test(String(c.mapLink))?`<a href="${esc(c.mapLink)}" target="_blank" rel="noopener noreferrer">Open Google Map</a>`:"—"}</span></div>`)
  ].join("")+'</div>';

  out+=section("BILLING & PAYMENT INFORMATION");
  out+='<div class="view-form-grid">'+[
   field("Package / Plan",c.packageName||c.package||"Internet"),field("Customer Bill",money(c.customerBill)),
   field("Internet / Office Bill",money(c.internetBill)),
   field("Current Due Amount",money(c.dueAmount)),field("Due Reason",c.dueReason),
   field("Customer Billing Date",displayMonthDate(c.billingDate)),field("Connection Date",displayMonthDate(c.connectionDate)),
   field("Internet Bill Due Date",displayMonthDate(c.renewDate)),field("Last Internet Bill Renewal",displayMonthDate(c.internetBillLastRenewedAt)),
   field("Collection Status",c.collectStatus),field("Renew Status",c.renewStatus)
  ].join("")+'</div>';

  out+=section("SYSTEM SETTINGS & OTHER INFORMATION");
  out+='<div class="view-form-grid">'+[
   field("Customer Status",c.status),field("Bill Trigger",yesNo(c.billTrigger)),
   field("IP Bill Trigger",yesNo(c.ipBillTrigger)),field("Auto Email",yesNo(c.autoMail)),
   field("ONU / Router Information",onuInfo),field("Fiber Information",fiberInfo),
   field("Created By",c.createdBy),field("Created At",c.createdAt),
   field("Last Updated",c.updatedAt),field("Additional Notes",c.notes,true)
  ].join("")+'</div>';

  out+=section("CUSTOMER PRODUCTS",products.length+" item(s)");
  out+=list(products.map(p=>`<div class="productrow"><b>${esc(p.productName||p.productType||"Product")}</b><div class="view-form-grid" style="margin-top:8px">${[
   field("Product Type",p.productType),field("Product Name",p.productName),
   field("Model",p.model),field("Serial Number",p.serial),
   field("MAC Address",p.mac),field("Price",money(p.price)),
   field("Product Note",p.note,true)
  ].join("")}</div></div>`),"No product information recorded.");

  out+=section("PAYMENT HISTORY",payments.length+" record(s)");
  out+=list(payments.map(p=>`<div class="productrow"><b>${money(p.amount)} · ${esc(p.method||"Cash")}</b><div class="sub">Date: ${esc(displayMonthDate(p.paymentDate||p.createdAt))} · Previous Due: ${money(p.previousDue)} · Remaining Due: ${money(p.remainingDue)} · By: ${esc(p.collectedBy||"System")}</div>${p.note?`<div class="sub">Note: ${esc(p.note)}</div>`:""}</div>`),"No payment records.");

  out+=section("COLLECTION HISTORY",collections.length+" record(s)");
  out+=list(collections.map(x=>`<div class="productrow"><b>${money(x.collectAmount)} · ${esc(x.paymentMethod||"Cash")}</b><div class="sub">IP: ${esc(x.ipAddress||"—")} · Collected: ${esc(displayMonthDate(x.collectDate))} · Billing: ${esc(displayMonthDate(x.previousBillingDate))} → ${esc(displayMonthDate(x.nextBillingDate))} · Previous Due: ${money(x.previousDue)} · Remaining Due: ${money(x.remainingDue)}</div><div class="sub">By: ${esc(x.collectedBy||"System")} ${x.note?"· Note: "+esc(x.note):""}</div></div>`),"No collection history.");

  out+=section("INTERNET BILL RENEW HISTORY",renewals.length+" record(s)");
  out+=list(renewals.map(x=>`<div class="productrow"><b>${money(x.internetBillAmount)} · Internet Bill Renewed</b><div class="sub">IP: ${esc(x.ipAddress||"—")} · Renewed: ${esc(displayMonthDate(x.renewalDate))} · Office Due Date: ${esc(displayMonthDate(x.previousInternetDueDate))} → ${esc(displayMonthDate(x.nextInternetDueDate))} · By: ${esc(x.renewedBy||"System")}</div>${x.note?`<div class="sub">Note: ${esc(x.note)}</div>`:""}</div>`),"No Internet Bill renewal history.");

  out+=section("CUSTOMER ACTIVITY HISTORY",history.length+" record(s)");
  out+='<div class="timeline">'+(history.length?history.map(h=>`<div class="event"><b>${esc(h.type||h.action||"Activity")}</b><p>${esc(h.description||((h.record||[]).filter((v,i)=>i>2).join(" · "))||"")}</p><small>${esc(displayMonthDate(h.date||h.createdAt))}</small></div>`).join(""):'<div class="view-empty">No customer activity history.</div>')+'</div>';

  body.innerHTML=out;
 }catch(err){
  body.innerHTML=`<div class="view-empty">Could not load customer information: ${esc(err.message)}<br><br><button type="button" onclick="viewDetails('${esc(id)}')">Try Again</button></div>`;
  showNotice(err.message,"err");
 }
}

/* EDIT CUSTOMER — LOAD FULL DETAILS BEFORE ENABLE SAVE */
let editProductCounter=0;
let editOriginalProducts=[];
function editDateValue(v){
 if(!v)return "";
 const s=String(v);
 const m=s.match(/^(\d{4}-\d{2}-\d{2})/);
 if(m)return m[1];
 const d=new Date(s);
 if(Number.isNaN(d.getTime()))return "";
 return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
}
function setEditValue(key,value){
 const el=document.getElementById("e_"+key);
 if(!el)return;
 if(el.type==="checkbox")el.checked=boolValue(value);
 else el.value=value??"";
 if(["billingDate","connectionDate","renewDate"].includes(key)){
  const display=document.getElementById("e_"+key+"_display");
  if(display)display.value=el.value?displayMonthDate(el.value):"";
 }
}
["billingDate","connectionDate","renewDate"].forEach(key=>{
 const native=document.getElementById("e_"+key);
 const display=document.getElementById("e_"+key+"_display");
 if(!native||!display)return;
 display.addEventListener("click",()=>{
  try{if(typeof native.showPicker==="function")native.showPicker();else native.click();}
  catch(e){native.click();}
 });
 native.addEventListener("change",()=>{display.value=native.value?displayMonthDate(native.value):"";});
});
function addEditProduct(p={}){
 const box=document.getElementById("editProducts");
 const id=++editProductCounter;
 const row=document.createElement("div");
 row.className="edit-product";row.dataset.productId=id;
 const type=String(p.productType||"router").toLowerCase();
 row.innerHTML=`<div class="edit-product-head"><span>Product #${id}</span><button type="button" class="danger edit-remove-product">Remove</button></div>
 <div class="edit-product-grid">
  <div class="edit-field"><label>Product Type</label><select class="ep-type"><option value="router">Router</option><option value="onu">ONU</option></select></div>
  <div class="edit-field"><label>Product Name</label><input class="ep-name" placeholder="Router / ONU name"></div>
  <div class="edit-field"><label>Model</label><input class="ep-model" placeholder="Product model"></div>
  <div class="edit-field"><label>Serial Number</label><input class="ep-serial" placeholder="Serial number"></div>
  <div class="edit-field"><label>MAC Address</label><input class="ep-mac" placeholder="MAC address"></div>
  <div class="edit-field"><label>Product Price (৳)</label><input class="ep-price" type="number" min="0" step="0.01" value="0"></div>
  <div class="edit-field" style="grid-column:1/-1"><label>Product Note</label><input class="ep-note" placeholder="Additional product information"></div>
 </div>`;
 box.appendChild(row);
 row.querySelector(".ep-type").value=["router","onu"].includes(type)?type:"router";
 row.querySelector(".ep-name").value=p.productName||"";
 row.querySelector(".ep-model").value=p.model||"";
 row.querySelector(".ep-serial").value=p.serial||p.serialNumber||"";
 row.querySelector(".ep-mac").value=p.mac||p.macAddress||"";
 row.querySelector(".ep-price").value=p.price??0;
 row.querySelector(".ep-note").value=p.note||"";
 row.querySelector(".edit-remove-product").addEventListener("click",()=>row.remove());
}
function readEditProducts(){
 return [...document.querySelectorAll("#editProducts .edit-product")].map(row=>({
  productType:row.querySelector(".ep-type").value,
  productName:row.querySelector(".ep-name").value.trim(),
  model:row.querySelector(".ep-model").value.trim(),
  serial:row.querySelector(".ep-serial").value.trim(),
  mac:row.querySelector(".ep-mac").value.trim(),
  price:Number(row.querySelector(".ep-price").value||0),
  note:row.querySelector(".ep-note").value.trim()
 })).filter(p=>p.productName||p.model||p.serial||p.mac||p.price||p.note);
}
document.getElementById("editAddProduct").addEventListener("click",()=>addEditProduct());

function populateEditForm(c,products=[]){
 const fields=["id","name","phone","altPhone","ip","area","email","address","mapLink","customerBill","internetBill","dueAmount","dueReason","status","collectStatus","renewStatus","onu","fiber","notes","createdBy","createdAt","updatedAt"];
 fields.forEach(k=>setEditValue(k,c[k]));
 setEditValue("packageName",c.packageName??c.package??"");
 setEditValue("id",c.id||"");
 setEditValue("billingDate",editDateValue(c.billingDate));
 setEditValue("connectionDate",editDateValue(c.connectionDate));
 setEditValue("renewDate",editDateValue(c.renewDate));
 setEditValue("billTrigger",c.billTrigger);
 setEditValue("ipBillTrigger",c.ipBillTrigger);
 setEditValue("autoMail",c.autoMail);
 setEditValue("code",c.customerCode||c.id||"");
 document.getElementById("editProducts").innerHTML="";editProductCounter=0;
 (products||[]).forEach(p=>addEditProduct(p));
 if(!(products||[]).length)addEditProduct();
}

async function openEdit(id){
 if(denyAction("edit"))return;
 const cached=byId(id);
 if(!cached)return;
 const modal=document.getElementById("editModal");
 const save=document.getElementById("saveEditBtn");
 const loading=document.getElementById("editLoading");
 const status=document.getElementById("editLoadStatus");
 save.disabled=true;loading.classList.add("show");
 loading.textContent="Loading complete customer record…";
 status.textContent="Loading complete customer information…";
 openModal("editModal");
 // Fill available list data immediately, then hydrate product/full details from API.
 populateEditForm(cached,[]);
 try{
  const details=await apiGet("getCustomerForEdit",{id:id});
  const c=details.customer||details.data?.customer||cached;
  const products=Array.isArray(details.products)?details.products:(Array.isArray(c.products)?c.products:[]);
  editOriginalProducts=products;
  populateEditForm(c,products);
  status.textContent="All saved customer information loaded. You can now edit every field.";
  editOriginalSnapshot=readEditSnapshot();
  editOriginalProducts=normalizedProducts(products);
  loading.classList.remove("show");
  save.disabled=false;
 }catch(err){
  loading.textContent="Could not load full customer information: "+err.message;
  loading.classList.add("show");status.textContent="Customer data could not be loaded.";
  showNotice("Edit form load failed: "+err.message,"err");
 }
}


/* Save only fields the user actually changed. Empty values are valid edits. */
let editOriginalSnapshot=null;
const EDIT_FIELD_KEYS=[
 "name","phone","altPhone","ip","packageName","area","email","address","mapLink",
 "customerBill","internetBill","dueAmount","billingDate","connectionDate",
 "renewDate","dueReason","status","collectStatus","renewStatus","onu","fiber",
 "billTrigger","ipBillTrigger","autoMail","notes"
];
function readEditSnapshot(){
 const out={};
 EDIT_FIELD_KEYS.forEach(k=>{
  const el=document.getElementById("e_"+k);
  if(!el)return;
  out[k]=el.type==="checkbox"?!!el.checked:String(el.value??"");
 });
 return out;
}
function normalizedProducts(list){
 return (list||[]).map(p=>({
  productType:String(p.productType||"router").toLowerCase(),
  productName:String(p.productName||"").trim(),
  model:String(p.model||"").trim(),
  serial:String(p.serial||p.serialNumber||"").trim(),
  mac:String(p.mac||p.macAddress||"").trim(),
  price:Number(p.price||0),
  note:String(p.note||"").trim()
 })).filter(p=>p.productName||p.model||p.serial||p.mac||p.price||p.note);
}
function sameJSON(a,b){return JSON.stringify(a)===JSON.stringify(b);}

document.getElementById("editForm").addEventListener("submit",async e=>{
 e.preventDefault();
 if(denyAction("edit"))return;
 const btn=document.getElementById("saveEditBtn");
 if(btn.disabled)return;
 if(!editOriginalSnapshot){
  showNotice("Customer information is still loading. Please wait.","err");
  return;
 }
 const current=readEditSnapshot();
 const data={id:document.getElementById("e_id").value,updatedBy:currentActor(),updatedById:LOGGED_IN_USER.id,updatedByEmail:LOGGED_IN_USER.email};
 let changedCount=0;
 EDIT_FIELD_KEYS.forEach(k=>{
  if(current[k]!==editOriginalSnapshot[k]){
   data[k]=current[k];
   changedCount++;
  }
 });
 const currentProducts=normalizedProducts(readEditProducts());
 if(!sameJSON(currentProducts,editOriginalProducts||[])){
  data.products=currentProducts;
  changedCount++;
 }
 if(changedCount===0){
  showNotice("কোনো পরিবর্তন করা হয়নি।");
  return;
 }
 btn.disabled=true;btn.textContent="Saving Changes…";
 try{
  const r=await apiPost("updateCustomer",data);
  closeModal("editModal");
  editOriginalSnapshot=null;
  editOriginalProducts=[];
  try{
   const cachedList=readCustomerCache()||[];
   const updated=r.customer||null;
   if(updated){
    const at=cachedList.findIndex(x=>String(x.id)===String(data.id));
    if(at>=0)cachedList[at]=Object.assign({},cachedList[at],updated);
    else cachedList.unshift(updated);
    writeCustomerCache(cachedList);
   }
  }catch(cacheError){}
  showNotice(r.message||"Changed information updated successfully.");
  // Cached list paints immediately; the fresh server list replaces it in background.
  await loadCustomers({force:true});
 }catch(err){
  showNotice("Could not save customer: "+err.message,"err");
 }finally{
  btn.disabled=false;btn.textContent="Save All Changes";
 }
});

/* PAYMENT CONFIRMATION EMAIL — separate ONE ONLINE Email API */
const PAYMENT_EMAIL_API_URL="https://script.google.com/macros/s/AKfycbzfZcOx1Ud5Uf_5zKeeafPU_rBqlOcDuQmpCci-lisKKKjv7hj6XruVTgObNA9_kpIz1A/exec";

async function paymentEmailPost(action,data={}){
 const response=await fetch(PAYMENT_EMAIL_API_URL,{
  method:"POST",
  headers:{"Content-Type":"text/plain;charset=utf-8"},
  body:JSON.stringify({action,data}),
  cache:"no-store",redirect:"follow"
 });
 let result;
 try{result=await response.json()}catch(error){
  throw new Error("Email API did not return valid JSON.");
 }
 if(!response.ok||result.success!==true){
  throw new Error(result.message||result.error||"Payment confirmation email request failed.");
 }
 return result.data;
}

async function sendPaymentConfirmationEmail(customer,amount,method,note,remainingDue,nextBillingDate){
 if(!customer||!customer.email){
  return {skipped:true,reason:"Customer email address is missing."};
 }
 const settings=await paymentEmailPost("getSettings",{});
 if(!boolValue(settings.systemEnabled)){
  return {skipped:true,reason:"Email system is disabled."};
 }
 if(!boolValue(settings.autoPaymentConfirmation)){
  return {skipped:true,reason:"Payment confirmation email is disabled in Email Settings."};
 }
 const payload={
  customerId:customer.id,
  recipient:customer.email,
  emailType:"payment",
  paymentAmount:Number(amount||0),
  paymentDate:localISODate(),
  dueAmount:Number(remainingDue||0),
  paymentMethod:method||"",
  message:note||"",
  sentBy:currentActor()
 };
 const result=await paymentEmailPost("sendEmail",payload);
 return result||{sent:true};
}

/* PAYMENT */
function openPayment(id,mode="bill"){
 if(denyAction("edit"))return;
 const c=byId(id);
 if(!c)return;
 if(mode==="due"&&Number(c.dueAmount)<=0){
  showNotice("This customer has no outstanding due amount.","err");
  return;
 }
 document.getElementById("p_id").value=id;
 document.querySelector("#paymentModal .dhead h2").textContent=
  mode==="due"?"Due Payment":"Collect Customer Bill";
 document.getElementById("paymentCustomer").textContent=
  c.name+" · Customer Bill: "+money(c.customerBill)+
  " · Current Due: "+money(c.dueAmount);
 document.getElementById("p_amount").value=
  mode==="due"?Number(c.dueAmount):Number(c.customerBill);
 document.getElementById("p_amount").dataset.mode=mode;
 const emailSwitchRow=document.getElementById("paymentEmailSwitchRow");
 const emailSwitch=document.getElementById("p_sendPaymentEmail");
 const emailSwitchLabel=document.getElementById("paymentEmailSwitchLabel");
 emailSwitchRow.style.display=mode==="bill"?"flex":"none";
 emailSwitch.checked=true;
 emailSwitch.disabled=mode!=="bill";
 emailSwitchLabel.textContent="ON";
 emailSwitch.onchange=()=>{emailSwitchLabel.textContent=emailSwitch.checked?"ON":"OFF";};
 document.getElementById("paymentModeHint").textContent=
  mode==="due"
   ? "Due Payment: only the outstanding due amount will be reduced. Customer Billing Date and Internet Renew Date will NOT change."
   : "Bill Collect: the Customer Billing Date will move forward by one month. Internet Renew Date will NOT change.";
 document.getElementById("p_note").value="";
 openModal("paymentModal");
}

document.getElementById("paymentForm").addEventListener("submit",async e=>{
 e.preventDefault();
 if(denyAction("edit"))return;
 const btn=document.getElementById("collectBtn");
 btn.disabled=true;btn.textContent="Processing...";
 const paymentMode=document.getElementById("p_amount").dataset.mode||"bill";
 const data={
  id:document.getElementById("p_id").value,
  amount:document.getElementById("p_amount").value,
  paymentMode:paymentMode,
  method:document.getElementById("p_method").value,
  note:document.getElementById("p_note").value,
  collectedBy:currentActor(),collectedById:LOGGED_IN_USER.id,collectedByEmail:LOGGED_IN_USER.email
 };
 try{
  const r=await apiPost("collectPayment",data);
  closeModal("paymentModal");
  try{localStorage.removeItem(CUSTOMER_CACHE_KEY)}catch(e){}
  let ledgerMessage="";
  try{
   const customer=byId(data.id)||{};
   await addEarnRecord(customer,data.amount,paymentMode,data.method,data.note);
   ledgerMessage=" · Earn Sheet synced";
  }catch(ledgerError){
   ledgerMessage=" · WARNING: Customer payment saved, but Earn Sheet sync failed: "+ledgerError.message;
  }
  let paymentEmailMessage="";
  const sendPaymentEmail=paymentMode==="bill"&&document.getElementById("p_sendPaymentEmail").checked;
  if(sendPaymentEmail){
   try{
    const customer=byId(data.id)||{};
    const emailResult=await sendPaymentConfirmationEmail(
     customer,data.amount,data.method,data.note,r.remainingDue
    );
    if(emailResult&&emailResult.sent){
     paymentEmailMessage=" · Payment confirmation email sent";
    }else if(emailResult&&emailResult.skipped){
     paymentEmailMessage=" · Confirmation email not sent: "+emailResult.reason;
    }else{
     paymentEmailMessage=" · Payment confirmation email request completed";
    }
   }catch(emailError){
    paymentEmailMessage=" · WARNING: Payment saved, but confirmation email failed: "+emailError.message;
   }
  }else if(paymentMode==="bill"){
   paymentEmailMessage=" · Payment confirmation email OFF";
  }
  const billingMessage=paymentMode==="due"
   ? " · Customer Billing Date unchanged: "+(r.nextBillingDate||"—")+" · Internet Renew Date unchanged"
   : " · New Customer Billing Date: "+(r.nextBillingDate||"—")+" · Internet Renew Date unchanged";
  showNotice(
   (r.message||"Payment collected successfully")+" · Remaining due: "+money(r.remainingDue)+
   billingMessage+ledgerMessage+paymentEmailMessage,
   (ledgerMessage+paymentEmailMessage).includes("WARNING")?"err":"ok"
  );
  await loadCustomers({force:true});
 }catch(err){showNotice(err.message,"err")}
 finally{btn.disabled=false;btn.textContent="Confirm Collect"}
});

/* INTERNET BILL RENEW */
async function renewInternetBill(id){
 if(denyAction("edit"))return;
 const c=byId(id);
 if(!c)return;
 const current=c.renewDate||"Not set";
 const confirmed=await customConfirm(
  `Renew Internet Bill for ${c.name}?

Office Internet Bill: ${money(c.internetBill)}
Current Internet Due Date: ${current}

Only the Internet Bill cycle will move forward by one month.
Customer Billing Date, Customer Due and Payments will NOT change.`,
  "Internet Bill Renewal","Yes, Renew"
 );
 if(!confirmed)return;
 try{
  const r=await apiPost("renewInternetBill",{
   id,renewedBy:currentActor(),renewedById:LOGGED_IN_USER.id,renewedByEmail:LOGGED_IN_USER.email,
   note:"Internet Bill cycle renewed from Customer Card"
  });
  try{localStorage.removeItem(CUSTOMER_CACHE_KEY)}catch(e){}
  let ledgerMessage="";
  try{
   await addSpendRecord(c);
   ledgerMessage=" · Spend Sheet synced";
  }catch(ledgerError){
   ledgerMessage=" · WARNING: Internet bill renewed, but Spend Sheet sync failed: "+ledgerError.message;
  }
  showNotice(
   (r.message||"Internet bill renewed")+" · Office Internet Bill: "+money(c.internetBill)+
   " · Next Internet Due Date: "+(r.nextRenewDate||"—")+ledgerMessage,
   ledgerMessage.includes("WARNING")?"err":"ok"
  );
  await loadCustomers({force:true});
 }catch(err){showNotice(err.message,"err")}
}

/* DELETE CUSTOMER */
async function removeCustomer(id){
 if(denyAction("delete"))return;
 const c=byId(id);
 if(!c)return;
 const confirmed=await customConfirm(
  `Delete ${c.name}?

This customer will be moved to the Deleted Customers sheet.
You can restore it later from the Deleted Customer page.
Payment and collection history will remain.`,
  "Delete Customer","Yes, Delete"
 );
 if(!confirmed)return;
 try{
  const r=await apiPost("deleteCustomer",{
   id,performedBy:currentActor(),performedById:LOGGED_IN_USER.id,performedByEmail:LOGGED_IN_USER.email
  });
  try{localStorage.removeItem(CUSTOMER_CACHE_KEY)}catch(e){}
  showNotice(r.message||"Customer moved to Deleted Customers sheet.");
  await loadCustomers({force:true});
 }catch(err){showNotice(err.message,"err")}
}

/* START: customer data loads only after ONE_ONLINE_AUTH permission check */
