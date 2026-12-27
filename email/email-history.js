
"use strict";

/* ==========================================
   ONE ONLINE - EMAIL HISTORY
   Version: 6.0 FINAL
   Responsive Desktop / Tablet / Mobile
========================================== */

const API_URL = "https://script.google.com/macros/s/AKfycbzfZcOx1Ud5Uf_5zKeeafPU_rBqlOcDuQmpCci-lisKKKjv7hj6XruVTgObNA9_kpIz1A/exec";

const PAGE_SIZE = 20;

let allHistory = [];
let filteredHistory = [];
let currentPage = 1;
let isLoading = false;
let toastTimer = null;

const $ = id => document.getElementById(id);

/* INITIALIZE */
document.addEventListener("DOMContentLoaded", () => {

  $("refreshBtn").addEventListener("click", loadHistory);
  $("searchInput").addEventListener("input", applyFilters);
  $("statusFilter").addEventListener("change", applyFilters);
  $("dateFilter").addEventListener("change", applyFilters);
  $("clearFiltersBtn").addEventListener("click", clearFilters);

  $("prevBtn").addEventListener("click", () => changePage(-1));
  $("nextBtn").addEventListener("click", () => changePage(1));

  loadHistory();

});

/* API REQUEST */
async function apiRequest(action, data = {}) {

  const response = await fetch(API_URL, {
    method: "POST",
    headers: {
      "Content-Type": "text/plain;charset=utf-8"
    },
    body: JSON.stringify({action, data})
  });

  if (!response.ok) {
    throw new Error("Backend request failed: HTTP " + response.status);
  }

  const result = await response.json();

  if (!result.ok) {
    throw new Error(result.error || "Backend request failed");
  }

  return result.data;
}

/* LOAD HISTORY */
async function loadHistory() {

  if (isLoading) return;

  isLoading = true;
  $("refreshBtn").disabled = true;
  setConnection("Connecting...", false);

  $("historyBody").innerHTML = `
    <tr><td colspan="8" class="loading">Loading email history...</td></tr>
  `;

  try {

    const result = await apiRequest("getHistory", {limit:500});

    allHistory = Array.isArray(result)
      ? result
      : Array.isArray(result?.history)
        ? result.history
        : [];

    allHistory.sort((a,b) => getTimestamp(b)-getTimestamp(a));

    updateStatistics();
    applyFilters();
    setConnection("Connected", true);

  } catch(error) {

    console.error("Email History Error:", error);

    $("historyBody").innerHTML = `
      <tr><td colspan="8" class="empty">${escapeHTML(error.message)}</td></tr>
    `;

    $("recordInfo").textContent = "Unable to load records";
    setConnection("Connection Failed", false);
    showToast(error.message);

  } finally {

    isLoading = false;
    $("refreshBtn").disabled = false;

  }
}

/* CONNECTION */
function setConnection(message, connected) {

  $("connectionStatus").textContent = message;

  const dot = $("connectionStatus").previousElementSibling;

  if(dot){
    dot.style.background = connected ? "var(--green)" : "var(--red)";
    dot.style.boxShadow = connected
      ? "0 0 9px var(--green)"
      : "0 0 9px var(--red)";
  }

}

/* STATISTICS */
function updateStatistics() {

  $("totalCount").textContent = allHistory.length;

  $("sentCount").textContent =
    allHistory.filter(x => getStatus(x)==="sent").length;

  $("failedCount").textContent =
    allHistory.filter(x => getStatus(x)==="failed").length;

  $("pendingCount").textContent =
    allHistory.filter(x => getStatus(x)==="pending").length;

}

/* STATUS */
function getStatus(item) {

  const status = String(item.status || "").toLowerCase();

  if(status.includes("failed") || status.includes("error")) return "failed";

  if(
    status.includes("pending") ||
    status.includes("queued") ||
    status.includes("processing")
  ) return "pending";

  if(status.includes("sent") || status.includes("success")) return "sent";

  return "pending";

}

/* DATA HELPERS */
function getCustomerIP(item) {
  return item.customerIP || item.customerIp ||
    item.customer_ip || item.ipAddress || item.ip || "—";
}

function getCustomerName(item) {
  return item.customerName || item.customer || item.name || "—";
}

function getReceiverEmail(item) {
  return item.recipient || item.receiverEmail ||
    item.receiver || item.email || "—";
}

function getErrorMessage(item) {
  return item.errorMessage || item.error || "";
}

function getRawDate(item) {
  return item.date || item.dateTime ||
    item.timestamp || item.createdAt || "";
}

/* DATE PARSER */
function parseDate(value) {

  if(!value) return null;

  if(value instanceof Date){
    return Number.isNaN(value.getTime()) ? null : value;
  }

  if(typeof value==="number"){
    const date=new Date(
      value<1000000000000 ? value*1000 : value
    );
    return Number.isNaN(date.getTime()) ? null : date;
  }

  const text=String(value).trim();

  /* 26 Dec 2026, 21:02:15 */
  const named=text.match(
    /^(\d{1,2})\s+([A-Za-z]{3,})\s+(\d{4})(?:,?\s+(\d{1,2}):(\d{2}):?(\d{2})?)?$/
  );

  if(named){

    const months=[
      "jan","feb","mar","apr","may","jun",
      "jul","aug","sep","oct","nov","dec"
    ];

    const month=months.indexOf(named[2].toLowerCase().slice(0,3));

    if(month>=0){
      return new Date(
        Number(named[3]),
        month,
        Number(named[1]),
        Number(named[4]||0),
        Number(named[5]||0),
        Number(named[6]||0)
      );
    }
  }

  /* MM/DD/YYYY HH:mm:ss */
  const slash=text.match(
    /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2}):?(\d{2})?)?$/
  );

  if(slash){
    return new Date(
      Number(slash[3]),
      Number(slash[1])-1,
      Number(slash[2]),
      Number(slash[4]||0),
      Number(slash[5]||0),
      Number(slash[6]||0)
    );
  }

  const parsed=new Date(text);
  return Number.isNaN(parsed.getTime()) ? null : parsed;

}

function getTimestamp(item){
  const date=parseDate(getRawDate(item));
  return date ? date.getTime() : 0;
}

/* DATE DISPLAY */
function formatDate(item){

  const date=parseDate(getRawDate(item));
  if(!date) return "—";

  return new Intl.DateTimeFormat("en-GB",{
    day:"2-digit",
    month:"short",
    year:"numeric",
    hour:"2-digit",
    minute:"2-digit",
    second:"2-digit",
    hour12:false,
    timeZone:"Asia/Dhaka"
  }).format(date);

}

/* CLEAR FILTERS */
function clearFilters(){

  $("searchInput").value="";
  $("statusFilter").value="all";
  $("dateFilter").value="all";

  applyFilters();

}

/* SEARCH AND FILTER */
function applyFilters(){

  const search=$("searchInput").value.trim().toLowerCase();
  const selectedStatus=$("statusFilter").value;
  const selectedDate=$("dateFilter").value;
  const now=new Date();

  filteredHistory=allHistory.filter(item=>{

    const searchableText=[
      getCustomerIP(item),
      getCustomerName(item),
      item.subject,
      getReceiverEmail(item),
      item.emailType,
      item.sentBy,
      item.status,
      getErrorMessage(item)
    ].join(" ").toLowerCase();

    if(search&&!searchableText.includes(search)) return false;

    if(
      selectedStatus!=="all" &&
      getStatus(item)!==selectedStatus
    ) return false;

    if(selectedDate!=="all"){

      const date=parseDate(getRawDate(item));
      if(!date) return false;

      if(selectedDate==="today"){

        const formatDay=d=>new Intl.DateTimeFormat("en-CA",{
          timeZone:"Asia/Dhaka",
          year:"numeric",
          month:"2-digit",
          day:"2-digit"
        }).format(d);

        if(formatDay(date)!==formatDay(now)) return false;

      }else{

        const cutoff=new Date(
          now.getTime()-Number(selectedDate)*86400000
        );

        if(date<cutoff) return false;

      }
    }

    return true;

  });

  currentPage=1;
  renderHistory();

}

/* TABLE / MOBILE CARD RENDER */
function renderHistory(){

  const start=(currentPage-1)*PAGE_SIZE;
  const rows=filteredHistory.slice(start,start+PAGE_SIZE);

  if(!rows.length){

    $("historyBody").innerHTML=`
      <tr>
        <td colspan="8" class="empty">No email history found.</td>
      </tr>
    `;

  }else{

    $("historyBody").innerHTML=rows.map(item=>{

      const date=formatDate(item);
      const ip=getCustomerIP(item);
      const customer=getCustomerName(item);
      const subject=item.subject||"—";
      const email=getReceiverEmail(item);
      const status=getStatus(item);
      const error=getErrorMessage(item);

      const rowNumber=Number(item._sheetRow);
      const canDelete=Number.isInteger(rowNumber)&&rowNumber>0;

      return `
        <tr>

          <td data-label="Date & Time">
            <span class="date-text">${escapeHTML(date)}</span>
          </td>

          <td data-label="Customer IP">
            <span class="ip-text">${escapeHTML(ip)}</span>
          </td>

          <td data-label="Customer">
            <span class="customer-text">${escapeHTML(customer)}</span>
          </td>

          <td data-label="Subject">
            <span class="subject-text" title="${escapeHTML(subject)}">
              ${escapeHTML(subject)}
            </span>
          </td>

          <td data-label="Receiver Email">
            <span class="email-text">${escapeHTML(email)}</span>
          </td>

          <td data-label="Status">
            <span class="status-text ${status}">
              ${status.toUpperCase()}
            </span>
          </td>

          <td data-label="Error Message">
            ${
              error
                ? `<span class="error-text">${escapeHTML(error)}</span>`
                : `<span class="no-error">—</span>`
            }
          </td>

          <td data-label="Action">
            <button
              class="delete-btn"
              data-row="${canDelete?rowNumber:""}"
              ${canDelete?"":"disabled"}>
              Delete
            </button>
          </td>

        </tr>
      `;

    }).join("");

    $("historyBody").querySelectorAll(".delete-btn").forEach(button=>{

      button.addEventListener("click",()=>{

        const row=Number(button.dataset.row);

        if(Number.isInteger(row)&&row>0){
          deleteHistory(row);
        }

      });

    });

  }

  updatePagination();

}

/* PAGINATION */
function updatePagination(){

  const total=filteredHistory.length;
  const totalPages=Math.max(1,Math.ceil(total/PAGE_SIZE));

  const start=total===0?0:(currentPage-1)*PAGE_SIZE+1;
  const end=Math.min(currentPage*PAGE_SIZE,total);

  $("recordInfo").textContent=`Showing ${start}-${end} of ${total} records`;
  $("pageInfo").textContent=`Page ${currentPage} of ${totalPages}`;

  $("prevBtn").disabled=currentPage<=1;
  $("nextBtn").disabled=currentPage>=totalPages;

}

function changePage(direction){

  const totalPages=Math.max(
    1,
    Math.ceil(filteredHistory.length/PAGE_SIZE)
  );

  currentPage=Math.max(
    1,
    Math.min(totalPages,currentPage+direction)
  );

  renderHistory();

}

/* DELETE HISTORY */
async function deleteHistory(row){

  if(!confirm("Are you sure you want to delete this email history record?")){
    return;
  }

  try{

    await apiRequest("deleteHistory",{row});

    showToast("History deleted successfully.");
    await loadHistory();

  }catch(error){

    console.error("Delete History Error:",error);
    showToast(error.message||"Unable to delete history.");

  }

}

/* HTML ESCAPE */
function escapeHTML(value){

  return String(value??"").replace(/[&<>"']/g,char=>({
    "&":"&amp;",
    "<":"&lt;",
    ">":"&gt;",
    '"':"&quot;",
    "'":"&#039;"
  })[char]);

}

/* TOAST */
function showToast(message){

  const toast=$("toast");

  toast.textContent=message;
  toast.style.display="block";

  clearTimeout(toastTimer);

  toastTimer=setTimeout(()=>{
    toast.style.display="none";
  },3500);

}

/* END ONE ONLINE EMAIL HISTORY */
