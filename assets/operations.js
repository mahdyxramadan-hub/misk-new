/* operations.js - الجزء الأول - نسخة مصلحة */
let autoOn = true;
let silentSec = 30;
const SUPABASE_URL = "https://wpbjdxjozibqcoyrmxlc.supabase.co";
const SUPABASE_KEY = "sb_publishable_EpBDoKSZQ6OMZA3wHKd8vg_9_ocCNnm";
const supabaseClient = window.supabase?.createClient(SUPABASE_URL, SUPABASE_KEY);
const BUCKET = "job_photos";
const TABLE = "jobs";
const ARCHIVE_TABLE = "jobs_archive";
const WAREHOUSE_TABLE = "warehouse";
let userObj=null, allJobs=[], allWarehouse=[], archivedJobs=[], searchQ="", activeFilter="all", currentDetailId=null, currentPhotoSlot=null, currentStatusJobId=null, currentStatusCustomer="", photoRot=0, activeTab="all", visibleCount=10, currentUpDownJobId=null, currentRecipientJobId=null, recipientMap={}, upDownMap={};
let cachedTechNames=[];
let jobsRequest=null, warehouseRequest=null;
let _autoLoginDone=false;
const miskEscape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function norm(s){return String(s||"").trim().toLowerCase().replace(/[\u064B-\u0652]/g,"").replace(/أ|إ|آ/g,"ا").replace(/ة/g,"ه").replace(/ى/g,"ي").replace(/\s+/g," ")}
function normTechKey(name){ return norm(name).replace(/[^a-z0-9\u0600-\u06FF]/g,"") }
function cleanSerial(s){ return String(s||"").trim().toUpperCase().replace(/[^A-Z0-9]/g,"") }
function fmtDate(d){ const x=new Date(d); if(isNaN(x)) return ""; return String(x.getDate()).padStart(2,"0")+"-"+String(x.getMonth()+1).padStart(2,"0")+"-"+x.getFullYear() }
function todayStr(){ return fmtDate(new Date()) }
function parseSheetDate(v){
  if(!v) return "";
  if(typeof v==="number"){ const d=new Date(Math.round((v-25569)*86400*1000)); return fmtDate(d) }
  let s=String(v).trim();
  let m=s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})$/);
  if(m){ let y=+m[3]; if(y<100) y+=2000; return String(m[1]).padStart(2,"0")+"-"+String(m[2]).padStart(2,"0")+"-"+y }
  let d=new Date(s); if(!isNaN(d)) return fmtDate(d);
  return s;
}
function daysBetween(dateStr){
  if(!dateStr) return 9999;
  let p=dateStr.split("-"); if(p.length!==3) return 9999;
  let d=new Date(+p[2], +p[1]-1, +p[0]); if(isNaN(d)) return 9999;
  return Math.floor((new Date().setHours(0,0,0,0)-d.getTime())/86400000);
}
function getVal(id){ return (document.getElementById(id)?.value || "").trim() }
function techDisplayName(t){ return (t.name || t.username || "").trim() }
function getJobTech(j){ return (j.tech || j.tech_name || j.Tech || "").trim() }
function getRoleFromDb(t){
  let r = String(t.role||"").trim().toLowerCase();
  if(r==="super_admin"||r==="superadmin"||r==="super admin") return "super_admin";
  if(r==="admin") return "admin";
  if(r==="tech"||r==="technician") return "tech";
  let n = norm(t.name||"")+" "+norm(t.username||"");
  if(n.includes("admin")||n.includes("ادمن")) return "admin";
  return "tech";
}
function saveLogin(u){
  try{ localStorage.setItem('misk_user', JSON.stringify(u)); }catch(e){}
  try{ sessionStorage.setItem('misk_user', JSON.stringify(u)); }catch(e){}
  try{ document.cookie = "misk_user="+encodeURIComponent(JSON.stringify(u))+"; path=/; max-age=2592000"; }catch(e){}
}
function readSavedLogin(){
  try{ let v=localStorage.getItem('misk_user'); if(v) return v; }catch(e){}
  try{ let v=sessionStorage.getItem('misk_user'); if(v) return v; }catch(e){}
  try{ let m=document.cookie.match(/(?:^|; )misk_user=([^;]*)/); if(m) return decodeURIComponent(m[1]); }catch(e){}
  return null;
}
function clearSavedLogin(){
  try{ localStorage.removeItem('misk_user'); }catch(e){}
  try{ sessionStorage.removeItem('misk_user'); }catch(e){}
  try{ document.cookie="misk_user=; path=/; max-age=0"; }catch(e){}
}
function saveLastPage(p){ try{ localStorage.setItem("misk_last_page", p); }catch(e){} try{ sessionStorage.setItem("misk_last_page", p); }catch(e){} }
async function getAllJobs(){
  let all = [];
  let from = 0;
  while(true){
    let r = await supabaseClient.from(TABLE).select("*").order("created_at",{ascending:false}).order("id",{ascending:false}).range(from, from + 999);
    if(r.error) throw r.error;
    let data = r.data || [];
    all = all.concat(data);
    if(data.length < 1000) break;
    from += 1000;
  }
  return all;
}
function myJobsBase(){ if(!userObj) return []; if(userObj.isAdmin) return [...allJobs]; return allJobs.filter(j=> normTechKey(getJobTech(j))===normTechKey(userObj.name)); }
async function insertJobSafe(payload){
  let r1 = await supabaseClient.from(TABLE).insert(payload);
  if(!r1.error) return r1;
  let p2 = {...payload}; delete p2.tech_name;
  let r2 = await supabaseClient.from(TABLE).insert(p2);
  if(!r2.error) return r2;
  let p3 = {...payload}; delete p3.tech;
  let r3 = await supabaseClient.from(TABLE).insert(p3);
  return r3;
}
async function login(e){
  if(!supabaseClient){ document.getElementById("loginMsg").textContent="تعذر تحميل خدمة الاتصال. حدث الصفحة وحاول مجددا."; return; }
  if(e) e.preventDefault();
  let u = document.getElementById('user').value.trim().toLowerCase();
  let p = document.getElementById('pass').value.trim();
  let msgEl = document.getElementById('loginMsg');
  if(msgEl) msgEl.innerText = 'جاري...';
  try{
    let res = await supabaseClient.from('technicians').select('*');
    if(res.error || !res.data){
      if(msgEl) msgEl.innerText = 'خطأ: ' + (res.error ? res.error.message : 'مفيش داتا');
      return false;
    }
    let found = res.data.find(t => {
      let userInDb = String(t.username || '').trim().toLowerCase();
      let nameInDb = String(t.name || '').trim().toLowerCase().replace(/[\s_]+/g,'');
      let phoneInDb = String(t.phone || '').trim();
      let inputClean = u.replace(/[\s_]+/g,'');
      let passInDb = String(t.password || '').trim();
      let userMatch = (userInDb === u) || (nameInDb === inputClean) || (userInDb.replace(/[\s_]+/g,'') === inputClean) || (phoneInDb === u);
      return userMatch && passInDb === p;
    });
    if(!found){
      if(msgEl) msgEl.innerText = 'الاسم مش موجود';
      return false;
    }
    let display = techDisplayName(found);
    let role = getRoleFromDb(found);
    let isAdmin = (role==="admin"||role==="super_admin");
    userObj = {id: found.id, username: found.username, name: display, role: role, isAdmin: isAdmin, isSuper: role==="super_admin"};
    saveLogin(userObj);
    _autoLoginDone = true;
    afterLogin(userObj);
  }catch(err){
    if(msgEl) msgEl.innerText = 'خطأ: ' + err.message;
  }
  return false;
}
function afterLogin(u){
  if(window.__afterLoginDone) return;
  if(u) userObj = u;
  if(!userObj) return;
  window.__afterLoginDone = true;
  _autoLoginDone = true;
  document.documentElement.setAttribute('data-auth','app');
  document.body.setAttribute('data-auth','app');
  let w = document.getElementById("welcome");
  let ti = document.getElementById("techInfo");
  let isAdmin = userObj.isAdmin;
  let isSuper = userObj.role === 'super_admin';
  let displayName = (userObj.name || userObj.username || "Mahdy").trim();
  if (w) w.innerText = "أهلاً " + displayName;
  if (ti) {
    if (isSuper) ti.innerText = "Super Admin - " + displayName;
    else if (isAdmin) ti.innerText = "ادمن - " + displayName;
    else ti.innerText = "فني - " + displayName;
  }
  let aa = document.getElementById("adminAdd");
  if(aa) aa.classList.toggle("hidden", !isAdmin);
  let an = document.getElementById("archiveNav");
  if(an) an.style.display = "";
  let sdb = document.getElementById("superDeleteBox");
  if(sdb) sdb.style.display = isSuper ? "block" : "none";
  if(isAdmin){loadTechNames();loadTechCount();}
  loadJobs(); loadWarehouse(); loadArchive();
  let savedPage = localStorage.getItem("misk_last_page") || localStorage.getItem("misk_active_tab") || "overview";
  if(savedPage === "inventory") savedPage = "warehouse";
  window.MiskDashboard?.show(savedPage);
  let pm = document.getElementById("passModal");
  if(pm && !localStorage.getItem("misk_pass_changed_"+userObj.username) && !window.__isAutoLogin){
    pm.classList.remove("hidden");
  }
}
function tryAutoLogin(){
  if(_autoLoginDone || userObj) return false;
  let saved = readSavedLogin();
  if(!saved) return false;
  try{
    userObj = JSON.parse(saved);
    saveLogin(userObj);
    window.__isAutoLogin = true;
    afterLogin(userObj);
    return true;
  }catch(e){ clearSavedLogin(); return false; }
}
function initAutoLogin(){
  if(document.readyState === "loading"){
    document.addEventListener("DOMContentLoaded", ()=>{ setTimeout(tryAutoLogin, 300); });
  } else {
    setTimeout(tryAutoLogin, 300);
  }
}
initAutoLogin();
function logout(){
  clearSavedLogin();
  window.__afterLoginDone = false;
  document.documentElement.setAttribute('data-auth','login');
  try{ document.body.setAttribute('data-auth','login'); }catch(e){}
  _autoLoginDone = true;
  userObj = null;
  try{ Object.keys(localStorage).forEach(k=>{ if(k.startsWith("misk_") && k!=="misk_last_page") localStorage.removeItem(k); }); }catch(e){}
  try{ sessionStorage.clear(); }catch(e){}
  location.reload();
}
async function doChangePass(){
  let np=document.getElementById("newPassInput").value.trim();
  if(!np) return alert("اكتب الباسورد الجديد");
  let {error} = await supabaseClient.from("technicians").update({password:np}).eq("id", userObj.id);
  if(error) return alert("خطأ: "+error.message);
  localStorage.setItem("misk_pass_changed_"+userObj.username,"1");
  closePassModal(); alert("تم تغيير الباسورد");
}
function closePassModal(){ document.getElementById("passModal").style.display="none" }
function loadWarehouse(){
  if(warehouseRequest) return warehouseRequest;
  warehouseRequest=(async()=>{
    try{
      let {data,error}=await supabaseClient.from(WAREHOUSE_TABLE).select("*").order("created_at",{ascending:false}).limit(20000);
      if(error){ window.MiskDashboard?.error("تعذر تحديث المخزن - تحقق من الاتصال", "warehouse"); return; }
      allWarehouse=data||[];
      renderWarehouse(); window.MiskDashboard?.refresh("warehouse");
    }catch(error){ window.MiskDashboard?.error("تعذر تحديث المخزن - تحقق من الاتصال","warehouse"); }
  })().finally(()=>{warehouseRequest=null;});
  return warehouseRequest;
}
function myWarehouse(){
  if(!userObj) return [];
  if(userObj.isAdmin) return allWarehouse;
  return allWarehouse.filter(w=> normTechKey(w.tech)===normTechKey(userObj.name) && !String(w.customer_phone||"").trim() && !String(w.date_install||"").trim());
}
function renderWarehouse(){
  let mine=myWarehouse();
  let delivered=allWarehouse.filter(w=> String(w.customer_phone||"").trim() || String(w.date_install||"").trim());
  let el=document.getElementById("warehouseSummary");
  if(el) el.innerText = userObj?.isAdmin ? `إجمالي المخزن: ${allWarehouse.length} - في العهدة: ${allWarehouse.length-delivered.length} - متسلم: ${delivered.length}` : `عهدتك: ${mine.length} جهاز - اللي معاك بس، المتسلم اتشال من عندك`;
  let old=mine.filter(w=> daysBetween(w.date_received||w.date||"")>=60);
  let box=document.getElementById("stockAlerts");
  if(box){
    if(old.length){
      box.innerHTML=`<div style="background:#fff3cd;border:2px solid #ff7a00;margin:0 12px 12px;border-radius:16px;padding:14px"><h3 style="margin:0">جرد - أجهزة بقالها 60 يوم ومركبتش (${old.length})</h3>`+old.map(w=>`<div style="font-size:13px;line-height:2">سيريال <b>${w.serial}</b> - متسلم بتاريخ <b>${w.date_received||w.date||""}</b> - لم يتم التركيب حتى الآن - الفني: ${w.tech||""} - ${w.comment||""}</div>`).join("")+`</div>`;
    } else box.innerHTML="";
  }
  let prev=document.getElementById("warehousePreview");
  if(prev) prev.innerHTML=mine.slice(0,5).map(w=>`<div style="font-size:12px;line-height:2">${w.serial} - ${w.model||""} - ${w.tech||""} - ${w.date_received||""}</div>`).join("")+(mine.length>5?`<div style="font-size:12px">... و ${mine.length-5} جهاز تاني</div>`:"");
  renderInventoryPage();
}
let warehouseTab='all_pending';
let warehouseSearch='';
function renderWarehouseList(){ renderInventoryPage(); }
function downloadWarehouseExcel(){
  let source = allWarehouse;
  if(!source.length) return alert("مفيش داتا في المخزن");
  let rows = source.map(w=>({
    السيريال: w.serial||"", الفني: w.tech||"", الموديل: w.model||"", المحافظة: w.province||"",
    الحالة: (String(w.customer_phone||"").trim() || String(w.date_install||"").trim()) ? "تم تركيبه" : "لم يتم تركيبه",
    اسم_العميل: w.customer_name||"", رقم_العميل: w.customer_phone||"", تاريخ_الاستلام: w.date_received||"", تاريخ_التركيب: w.date_install||""
  }));
  let ws=XLSX.utils.json_to_sheet(rows);
  let wb=XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, "المخزن");
  XLSX.writeFile(wb, `المخزن-${todayStr()}.xlsx`);
}
function getWarehouseCol(row, names){
  if(Array.isArray(row)) return "";
  for(let n of names){ if(row[n]!==undefined && row[n]!=="") return row[n]; }
  for(let k of Object.keys(row||{})){ let kl=String(k).toLowerCase(); for(let n of names){ if(kl.includes(String(n).toLowerCase())) return row[k]; } }
  return "";
}
function parseWarehouseRowsFromSheet(wb, fileName){
  let fileProv = (fileName||"").replace(/\.xlsx?|\.csv/gi,"").trim();
  let rowsMap = new Map();
  wb.SheetNames.forEach(sn=>{
    let ws=wb.Sheets[sn];
    let arr=XLSX.utils.sheet_to_json(ws,{header:1,defval:""});
    if(!arr.length) return;
    let header = arr[0].map(h=> String(h||"").trim().toLowerCase());
    let hasHeader = header.some(h=> h.includes("serial") || h.includes("سيريال") || h.includes("sn") || h.includes("الفني") || h.includes("tech"));
    let prov = (/^sheet\d*$/i.test(sn) || sn==="Sheet1") ? fileProv : sn;
    arr.forEach((r,i)=>{
      if(i===0) return;
      let serial="", dateR="", dateI="", phone="", model="", tech="", comment="";
      if(hasHeader){
        let obj={}; arr[0].forEach((h,idx)=>{ obj[String(h||"").trim()] = r[idx]; });
        serial = cleanSerial(getWarehouseCol(obj, ["serial","Serial","السيريال","سيريال","Serial Number","SN","sn"]));
        model = String(getWarehouseCol(obj, ["model","Model","الموديل","موديل","الجهاز","device"])||"").trim();
        tech = String(getWarehouseCol(obj, ["tech","Tech","الفني","اسم الفني","technician"])||"").trim();
        prov = String(getWarehouseCol(obj, ["province","branch","Branch","الفرع","المحافظة","governorate"])||prov).trim();
        dateR = parseSheetDate(getWarehouseCol(obj, ["date_received","date","تاريخ الاستلام","تاريخ","dateReceived"]));
        dateI = parseSheetDate(getWarehouseCol(obj, ["date_install","تاريخ التركيب","تاريخ التسليم"]));
        phone = String(getWarehouseCol(obj, ["customer_phone","phone","رقم العميل","الأرضي"])||"").trim();
        comment = String(getWarehouseCol(obj, ["comment","ملاحظات","notes","note"])||"").trim();
      } else {
        serial = cleanSerial(r[2]);
        if(!serial) return;
        dateR = parseSheetDate(r[1]); dateI = parseSheetDate(r[3]);
        phone = String(r[4]||"").trim(); model = String(r[5]||"").trim();
        tech = String(r[6]||"").trim(); comment = String(r[7]||"").trim();
      }
      if(!serial) return;
      rowsMap.set(serial, { sn:String(r[0]||""), date_received:dateR||todayStr(), serial, date_install:dateI, customer_phone:phone, model, tech, comment, province:prov, status: dateI ? "تم التسليم" : "في العهدة" });
    });
  });
  return [...rowsMap.values()];
}
function downloadWarehouseTemplate(){
  let csv = "serial,model,tech,branch,owner,status\n123456,ONT,Mohamed elabasery,Alexandria,MISK,in_stock";
  let blob = new Blob(["\uFEFF"+csv], {type:'text/csv;charset=utf-8'});
  let a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'warehouse-template.csv'; a.click();
}
async function registerDeliveredInWarehouse(job, serial){
  if(!serial) return;
  let clean=cleanSerial(serial);
  let {data:ex}=await supabaseClient.from(WAREHOUSE_TABLE).select("*").eq("serial", clean).maybeSingle();
  let payload={
    serial:clean, model:job.device||ex?.model||"",
    tech: getJobTech(job)||ex?.tech||userObj.name,
    customer_phone: job.landline||job.mobile||ex?.customer_phone||"",
    customer_name: job.customer_name||ex?.customer_name||"",
    date_install: todayStr(), date_received: ex?.date_received||todayStr(),
    comment: (ex?.comment||"")+" | تم التسليم يوم "+todayStr()+" - أوردر "+(job.order||""),
    status:"تم التسليم", province: ex?.province||""
  };
  if(ex) await supabaseClient.from(WAREHOUSE_TABLE).update(payload).eq("id", ex.id);
  else await supabaseClient.from(WAREHOUSE_TABLE).insert(payload);
}
function loadJobs(){
  if(jobsRequest) return jobsRequest;
  jobsRequest=(async()=>{
    try {
      let data = await getAllJobs();
      data.sort((a,b)=> new Date(b.created_at)-new Date(a.created_at));
      allJobs=data||[];
      renderJobs(); window.MiskDashboard?.refresh("jobs");
    } catch(error) { window.MiskDashboard?.error("تعذر تحديث المهام - تحقق من الاتصال", "jobs"); }
  })().finally(()=>{jobsRequest=null;});
  return jobsRequest;
}
async function loadTechNames(){
  let {data}=await supabaseClient.from("technicians").select("*").order("name");
  cachedTechNames=(data||[]).filter(t=> getRoleFromDb(t)==="tech").map(t=>techDisplayName(t)).filter(n=> n);
  let sel=document.getElementById("a_tech");
  if(sel){sel.replaceChildren(new Option('اختر اسم الفني',''),...cachedTechNames.map(n=>new Option(n,n)));}
}
async function loadTechCount(){
  let {data}=await supabaseClient.from("technicians").select("username,name,role");
  let el=document.getElementById("techCount"); if(el) el.innerText=(data||[]).length;
  const list=document.getElementById('techList');
  if(list){list.replaceChildren();for(const t of data||[]){const button=document.createElement('button');button.type='button';button.className='tech-chip';button.textContent=techDisplayName(t)+' - '+getRoleFromDb(t);button.addEventListener('click',()=>openTechDetail(encodeURIComponent(techDisplayName(t))));list.append(button);}}
}
async function openTechDetail(enc){
  let name=decodeURIComponent(enc);
  let wh=[], jobs=[];
  try{ let r=await supabaseClient.from("warehouse").select("*"); wh=r.data||[]; }catch(e){}
  try{ let r=await supabaseClient.from("jobs").select("*"); jobs=r.data||[]; }catch(e){}
  let inCustody = wh.filter(function(w){ return normTechKey(w.tech||"")===normTechKey(name); });
  let myJobs = jobs.filter(function(j){ return normTechKey(getJobTech(j))===normTechKey(name); });
  let custodyHtml = "";
  if(inCustody.length){
    for(let i=0;i<inCustody.length;i++){
      let s = inCustody[i].serial || "";
      custodyHtml += '<span style="background:#eef2ff;padding:4px 8px;border-radius:8px;font-size:12px;display:inline-block;margin:2px">'+miskEscape(s)+'</span>';
    }
  } else { custodyHtml = '<span>مفيش أجهزة في العهدة</span>'; }
  let jobsHtml = "";
  if(myJobs.length){
    for(let i=0;i<Math.min(10, myJobs.length);i++){
      let j = myJobs[i];
      jobsHtml += '<div style="border-bottom:1px solid #eee;padding:6px 0;font-size:13px">'+miskEscape(j.customer_name||"")+' - '+miskEscape(j.serial||"")+' - '+miskEscape(j.status||"")+'</div>';
    }
  } else { jobsHtml = 'مفيش شغل مسجل'; }
  let old=document.getElementById("techDetailModal"); if(old) old.remove();
  let m=document.createElement("div"); m.id="techDetailModal";
  m.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:9999;display:flex;align-items:center;justify-content:center;padding:12px";
  m.innerHTML='<div style="background:#fff;width:100%;max-width:520px;max-height:85vh;overflow:auto;border-radius:14px;padding:16px">'
    +'<div style="display:flex;justify-content:space-between;align-items:center"><h3 style="margin:0">'+miskEscape(name)+'</h3><button onclick="document.getElementById(\'techDetailModal\').remove()" style="background:#ff4757;color:#fff;border:0;border-radius:8px;padding:6px 12px">X</button></div>'
    +'<p><b>في العهدة:</b> '+inCustody.length+' جهاز</p>'
    +'<p><b>شغل مسجل:</b> '+myJobs.length+' شغلانة</p>'
    +'<button onclick="showTechJobs(\''+enc+'\')" style="width:100%;background:#4f46e5;color:#fff;border:0;border-radius:10px;padding:10px;font-weight:700;margin:8px 0">عرض شغله في القايمة تحت</button>'
    +'<button onclick="deleteTechSafe(\''+enc+'\')" style="width:100%;background:#dc2626;color:#fff;border:0;border-radius:10px;padding:10px;font-weight:700;margin:4px 0">مسح الفني فقط - شغله وعهدته مش هتتمسح</button>'
    +'<h4>سيريالات في العهدة:</h4><div>'+custodyHtml+'</div>'
    +'<h4>آخر شغل:</h4><div>'+jobsHtml+'</div></div>';
  m.onclick=function(e){ if(e.target==m) m.remove(); };
  document.body.appendChild(m);
}
async function showTechJobs(enc){
  let name=decodeURIComponent(enc);
  let old=document.getElementById("techDetailModal"); if(old) old.remove();
  window.techFilter = name;
  let list=document.getElementById("jobsList");
  if(!list) return;
  let r=await supabaseClient.from("jobs").select("*");
  let jobs=(r.data||[]).filter(function(j){ return normTechKey(getJobTech(j))===normTechKey(name); });
  let banner=document.getElementById("techFilterBanner"); if(banner) banner.remove();
  banner=document.createElement("div"); banner.id="techFilterBanner";
  banner.style.cssText="background:#eef2ff;border:1px solid #4f46e5;border-radius:10px;padding:10px;margin:10px 0;display:flex;justify-content:space-between;align-items:center";
  banner.innerHTML='<b>شغل '+miskEscape(name)+' - '+jobs.length+' شغلانة</b>'
  +'<div style="display:flex;gap:8px;margin-top:8px">'
  +'<button onclick="openTransferModal(\''+name.replace(/\'/g,"")+'\')" style="flex:1;background:#dc2626;color:#fff;border:none;padding:10px;border-radius:8px;font-weight:bold">نقل الشغل</button>'
  +'<button onclick="clearTechFilter()" style="flex:1;background:#eee;border:none;padding:10px;border-radius:8px">إلغاء الفلتر</button>'
  +'</div>';
  list.parentNode.insertBefore(banner, list);
  let html="";
  if(jobs.length){
    for(let i=0;i<jobs.length;i++){
      let j=jobs[i];
      window._currentTechJobs = jobs;
      html+='<div style="background:#fff;border:1px solid #eee;border-radius:12px;padding:12px;margin-bottom:8px"><b>'+miskEscape(j.customer_name||"عميل")+'</b> - '+miskEscape(j.serial||"")+'<br><span style="font-size:13px;color:#555">'+miskEscape(j.status||"")+' | '+miskEscape(j.address||"")+'</span></div>';
    }
  } else { html="<div>مفيش شغل مسجل للفني ده</div>"; }
  list.innerHTML=html;
  list.scrollIntoView({behavior:"smooth"});
}
function openTransferModal(fromTech){
  let old=document.getElementById("transferModal"); if(old) old.remove();
  let list = window._currentTechJobs || [];
  if(!list.length){ alert("مفيش أوردرات"); return; }
  let allTechs=(cachedTechNames.length?[...cachedTechNames]:[...new Set(allJobs.map(j=>getJobTech(j))).filter(Boolean)]);
  if(!allTechs.length) allTechs=[fromTech];
  let techOptions=(allTechs.filter(t=>normTechKey(t)!==normTechKey(fromTech)).length?allTechs.filter(t=>normTechKey(t)!==normTechKey(fromTech)):allTechs)
    .map(t=>'<div onclick="selectTransferTech(this,\''+t.replace(/\'/g,"")+'\')" style="padding:12px;border-bottom:1px solid #eee;cursor:pointer">'+miskEscape(t)+'</div>').join("");
  let jobsHtml=list.map(j=>{
    let title=(j.customer_name||"أوردر")+" - "+(j.landline||j.id||"");
    return '<label style="display:flex;gap:8px;align-items:center;padding:10px;border-bottom:1px solid #eee"><input type="checkbox" class="modal-transfer-check" data-jobid="'+j.id+'" style="width:20px;height:20px"> <span style="font-size:13px">'+miskEscape(title)+'</span></label>';
  }).join("");
  let m=document.createElement("div"); m.id="transferModal";
  m.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:9999;display:flex;align-items:center;justify-content:center;padding:12px";
  m.innerHTML='<div style="background:#fff;width:100%;max-width:520px;max-height:85vh;overflow:auto;border-radius:14px;padding:16px">'
    +'<h3 style="margin:0">نقل الشغل من '+miskEscape(fromTech)+'</h3>'
    +'<label style="display:flex;gap:8px;align-items:center;background:#fef2f2;padding:10px;border-radius:8px;margin-top:10px"><input type="checkbox" onchange="toggleAllTransfer(this.checked)" style="width:20px;height:20px"> <b>تحديد الكل ('+list.length+' أوردر)</b></label>'
    +'<div style="border:1px solid #ddd;border-radius:10px;max-height:200px;overflow:auto;margin-top:10px">'+jobsHtml+'</div>'
    +'<div style="margin:14px 0"><b>انقل لـ:</b><div id="transferTechList" style="border:1px solid #ddd;border-radius:10px;max-height:180px;overflow:auto;margin-top:6px">'+techOptions+'</div><p id="selectedTransferTech" style="color:#dc2626;font-weight:bold"></p></div>'
    +'<div style="display:flex;gap:8px"><button onclick="doTransferJobs(\''+fromTech.replace(/\'/g,"")+'\')" style="flex:1;background:#dc2626;color:#fff;border:none;padding:12px;border-radius:10px;font-weight:bold">نقل المحدد</button>'
    +'<button onclick="document.getElementById(\'transferModal\').remove()" style="flex:1;background:#eee;border:none;padding:12px;border-radius:10px">إلغاء</button></div></div>';
  m.onclick=function(e){ if(e.target===m) m.remove(); };
  document.body.appendChild(m);
  window._transferTo="";
}
function selectTransferTech(el,tech){
  window._transferTo=tech;
  document.querySelectorAll("#transferTechList div").forEach(d=>d.style.background="#fff");
  el.style.background="#fee2e2";
  document.getElementById("selectedTransferTech").textContent="هتنقل لـ: "+tech;
}
function toggleAllTransfer(checked){ document.querySelectorAll(".modal-transfer-check").forEach(c=>c.checked=checked); }
async function doTransferJobs(fromTech){
  let selected=[...document.querySelectorAll(".modal-transfer-check:checked")].map(c=>c.dataset.jobid);
  if(!selected.length){ alert("علم على أوردر واحد على الأقل"); return; }
  if(!window._transferTo){ alert("اختر الفني اللي هتنقله الأول"); return; }
  if(!confirm("هنقل "+selected.length+" أوردر من "+fromTech+" لـ "+window._transferTo+" ؟")) return;
  for(let i=0;i<selected.length;i+=100){
    let chunk=selected.slice(i,i+100);
    let {error}=await supabaseClient.from("jobs").update({tech:window._transferTo}).in("id",chunk);
    if(error){ alert("حصل خطأ في النقل: "+error.message); return; }
  }
  alert("تم النقل");
  document.getElementById("transferModal").remove();
  showTechJobs(encodeURIComponent(fromTech));
}
function clearTechFilter(){
  window.techFilter=null;
  let b=document.getElementById("techFilterBanner"); if(b) b.remove();
  renderJobs();
}
function renderJobs(){
  let list=document.getElementById("jobsList"); if(!list) return;
  let mine=myJobsBase();
  let jobs=[...mine];
  if(window.techFilter){ jobs=jobs.filter(function(j){ return normTechKey(getJobTech(j))===normTechKey(window.techFilter); }); }
  if(activeFilter==="done") jobs=jobs.filter(j=>j.status==="تم التسليم");
  if(activeFilter==="pending") jobs=jobs.filter(j=>j.status!=="تم التسليم" && !["تأجيل","لم يتم الرد","رفض الزيارة"].includes(j.status));
  if(activeFilter==="problem") jobs=jobs.filter(j=>["تأجيل","لم يتم الرد","رفض الزيارة"].includes(j.status));
  if(searchQ) jobs=jobs.filter(j=> (j.customer_name+" "+j.serial+" "+j.order+" "+j.landline+" "+(j.code||"")).toLowerCase().includes(searchQ.toLowerCase()));
  let cDone=document.getElementById("cDone"); if(cDone) cDone.innerText=mine.filter(j=>j.status==="تم التسليم").length;
  let cPending=document.getElementById("cPending"); if(cPending) cPending.innerText=mine.filter(j=>j.status!=="تم التسليم" && !["تأجيل","لم يتم الرد","رفض الزيارة"].includes(j.status)).length;
  let cProblem=document.getElementById("cProblem"); if(cProblem) cProblem.innerText=mine.filter(j=>["تأجيل","لم يتم الرد","رفض الزيارة"].includes(j.status)).length;
  let show=jobs.slice(0, visibleCount);
  list.replaceChildren();
  for(const j of show){
    const card=document.createElement('article');card.className='job';card.style.cursor='pointer';card.addEventListener('click',()=>openDetails(j.id));
    const button=document.createElement('button');button.type='button';button.className='job-open';
    button.textContent=`${j.customer_name||'عميل غير محدد'} - ${j.order||'-'}`;button.addEventListener('click',()=>openDetails(j.id));card.append(button);
    const meta=document.createElement('div');meta.className='meta';
    meta.textContent=`الكود: ${j.code||'-'}\nالعنوان: ${j.address||'-'}\nالأرضي: ${j.landline||'-'} | الموبايل: ${j.mobile||'-'}\nالفني: ${getJobTech(j)||'غير مسند'} | الجهاز: ${j.device||'-'}\nالسيريال: ${j.serial||'غير مسجل'}\n${j.comment||''}`;
    card.append(meta);const badge=document.createElement('span');badge.className='badge';badge.textContent=j.status||'جديد';card.append(badge);list.append(card);
  }
  if(!show.length){const message=document.createElement('p');message.className='empty-state';message.textContent='لا توجد مهام مطابقة';list.append(message);}
  let lm=document.getElementById("loadMoreWrap"); if(lm) lm.innerHTML= jobs.length>visibleCount ? `<button class="btn" onclick="visibleCount+=20;renderJobs()">عرض المزيد (${jobs.length-visibleCount} باقي)</button>` : "";
}
function onSearch(){ searchQ=document.getElementById("searchInput").value; renderJobs() }
function filterByCircle(f){ activeFilter=f; visibleCount=10; renderJobs() }
function showTab(tab, el){
  activeTab=tab;
  saveLastPage(tab);
  document.querySelectorAll(".tabs div").forEach(d=>d.classList.remove("active"));
  if(el) el.classList.add("active");
  document.getElementById("jobsList")?.classList.toggle("hidden", tab==="warehouse");
  document.getElementById("warehouseList")?.classList.toggle("hidden", tab!=="warehouse");
  document.getElementById("archiveFilter")?.classList.toggle("hidden", tab!=="archive");
  if(tab==="all") activeFilter="all";
  if(tab==="pending") activeFilter="pending";
  if(tab==="problem") activeFilter="problem";
  if(tab==="warehouse") renderWarehouseList();
  if(tab!=="warehouse") renderJobs();
  if(tab=="archive"){ loadArchive(); }
}
function openDetails(id){
  let j = allJobs.find(x => String(x.id) === String(id));
  if(!j) j = archivedJobs.find(x => String(x.id) === String(id));
  if(!j) return;
  currentDetailId = j.id;
  document.getElementById("dedicatedView")?.classList.add("hidden");
  document.getElementById("workspaceContent")?.classList.remove("hidden");
  document.getElementById("appPage")?.classList.remove("hidden");
  const det = document.getElementById("details");
  if(!det) return;
  det.style.display = "block";
  document.getElementById("dTitle").innerText = j.customer_name || "";
  document.getElementById("dCustomer").innerText = j.customer_name || "";
  document.getElementById("dMeta").textContent = `العنوان: ${j.address || ""}\nالأوردر: ${j.order || ""}\nالأرضي: ${j.landline || ""}\nالموبايل: ${j.mobile || ""}\nالفني: ${getJobTech(j)}\nالجهاز: ${j.device || ""}\nالحالة: ${j.status || ""}`;
  document.getElementById("dComment").innerText = j.comment || "";
  document.getElementById("dSerial").value = j.serial || "";
  renderPhotos(j);
  document.getElementById("dUpDownBtn").innerText = j.up_down ? `Up / Down: ${j.up_down}` : "Up / Down *";
  document.getElementById("dRecipientBtn").innerText = j.recipient ? `المستلم: ${j.recipient}` : "المستلم *";
}
function closeDetails(){ document.getElementById("details").style.display="none" }
function renderPhotos(j){
  let box=document.getElementById("dPhotos");
  if(!box) return;
  let slots=["وش الجهاز","ضهر الجهاز","الايصال والبطاقة"];
  box.replaceChildren();
  slots.forEach((label,i)=>{
    const button=document.createElement('button');button.type='button';button.className='imgbox';button.setAttribute('aria-label',label);
    const url=String(j['photo'+(i+1)]||'');
    if(/^https?:\/\//i.test(url)){const img=document.createElement('img');img.src=url;img.className='photoThumb';img.alt=label;img.loading='lazy';button.append(img);button.addEventListener('click',()=>showPhoto(url));}
    else{button.textContent='إضافة صورة: '+label;button.addEventListener('click',()=>openPhotoCam(i));}
    box.append(button);
  });
}
function showPhoto(url){ document.getElementById("photoModalImg").src=url; document.getElementById("photoModal").style.display="flex"; photoRot=0 }
function rotatePhotoModal(){ photoRot=(photoRot+90)%360; document.getElementById("photoModalImg").style.transform=`rotate(${photoRot}deg)` }
function openPhotoCam(i){ currentPhotoSlot=i; document.getElementById("photoCamTitle").innerText="صور "+["وش الجهاز","ضهر الجهاز","الايصال والبطاقة"][i]; document.getElementById("photoCamModal").style.display="flex" }
function closePhotoCam(){ document.getElementById("photoCamModal").style.display="none" }
function capturePhoto(){ document.getElementById("photoInput").click() }
function openPhotoFile(){ document.getElementById("photoGalleryInput").click() }
function openUpDownOnly(id, cust){ currentUpDownJobId=id; document.getElementById("upDownCustomer").innerText=cust; document.getElementById("upDownModal").style.display="flex" }
function closeUpDown(){ document.getElementById("upDownModal").style.display="none" }
function chooseUpDown(v){ upDownMap[currentUpDownJobId]=v; document.getElementById("upDownModal").style.display="none"; let j=allJobs.find(x=>String(x.id)===String(currentUpDownJobId)); if(j) j.up_down=v; document.getElementById("dUpDownBtn").innerText=`Up / Down: ${v}`; alert("تم تسجيل: "+v) }
function openRecipientOnly(id, cust){ currentRecipientJobId=id; document.getElementById("recipientCustomer").innerText=cust; document.getElementById("recipientModal").style.display="flex" }
function chooseRecipient(v){
  if(v==="الرجوع"){ document.getElementById("recipientModal").style.display="none"; return }
  recipientMap[currentRecipientJobId]=v; document.getElementById("recipientModal").style.display="none";
  let j=allJobs.find(x=>String(x.id)===String(currentRecipientJobId)); if(j) j.recipient=v;
  document.getElementById("dRecipientBtn").innerText=`المستلم: ${v}`; alert("المستلم: "+v);
}
function clearRecipientChoice(){ delete recipientMap[currentRecipientJobId]; document.getElementById("recipientModal").style.display="none"; document.getElementById("dRecipientBtn").innerText="المستلم *"; alert("تم مسح المستلم") }
function openStatusModal(id, cust){
  document.getElementById("statusCustomer").innerText=cust;
  document.getElementById("selectedStatusLabel").innerText="";
  document.getElementById("statusComment").value="";
  document.getElementById("statusModal").style.display="flex";
}
function closeStatusModal(){ document.getElementById("statusModal").style.display="none" }
function selectStatusOption(s){ document.getElementById("selectedStatusLabel").innerText="المختار: "+s; document.getElementById("selectedStatusLabel").dataset.val=s }
async function confirmStatus(){
  let st=document.getElementById("selectedStatusLabel").dataset.val;
  let cm=document.getElementById("statusComment").value.trim();
  if(!st) return alert("اختار الحالة الأول");
  let j=allJobs.find(x=>String(x.id)===String(currentStatusJobId)); if(!j) return;
  let {error}=await supabaseClient.from(TABLE).update({status:st, comment:cm}).eq("id", j.id);
  if(error) return alert("خطأ: "+error.message);
  j.status=st; j.comment=cm;
  closeStatusModal(); closeDetails(); renderJobs();
  alert("تم حفظ الحالة: "+st);
}
async function isSerialInWarehouse(serial){
  serial = String(serial || '').trim();
  if(!serial) return false;
  if(allWarehouse.length){
    const found = allWarehouse.some(w => String(w.serial || '').trim() === serial);
    if(found) return true;
  }
  const { data } = await supabaseClient.from(WAREHOUSE_TABLE).select('serial').eq('serial', serial).maybeSingle();
  return !!data;
}
async function saveSerial(id){
  let j=allJobs.find(x=>String(x.id)===String(id)); if(!j) return;
  let serial=cleanSerial(document.getElementById("dSerial").value);
  if(!serial) return alert("اكتب السيريال الأول");
  if(!(await isSerialInWarehouse(serial))) return alert("السيريال ده مش موجود في المخزن! راجع السيريال");
  let up=j.up_down||upDownMap[id];
  let rec=j.recipient||recipientMap[id];
  if(!up) return alert("اختار Up / Down الأول");
  if(!rec) return alert("اختار المستلم الأول");
  if(!j.photo1) return alert("صور وش الجهاز الأول - اجباري");
  if(!j.photo2) return alert("صور ضهر الجهاز الأول - اجباري");
  if(!j.photo3) return alert("صور الايصال والبطاقة الأول - اجباري");
  let payload={serial, up_down:up, recipient:rec, status:"تم التسليم"};
  let r1=await supabaseClient.from(TABLE).update({...payload, delivered_at:new Date().toISOString(), delivered_date:todayStr()}).eq("id", id);
  if(r1.error){
    let r2=await supabaseClient.from(TABLE).update(payload).eq("id", id);
    if(r2.error) return alert("خطأ في الحفظ: "+r2.error.message);
  }
  Object.assign(j, payload);
  await registerDeliveredInWarehouse(j, serial);
  await loadWarehouse();
  closeDetails(); renderJobs();
  let txt="تم التسليم - السيريال: "+serial+" - العميل: "+(j.customer_name||"")+" - بتاريخ "+todayStr();
  let phone=getFollowerPhone();
  let msgAfter="تم التسليم - اتسجل في المخزن عند الأدمن بالسيريال "+serial+" وتاريخ "+todayStr()+" واتشال من عهدتك";
  let shown=false;
  let showMsg=function(){ if(shown) return; shown=true; alert(msgAfter); };
  if(!phone){ alert(txt); } else {
    let clean=phone.replace(/\D/g,"");
    if(clean.startsWith("0")) clean="20"+clean.slice(1);
    if(clean.length===10) clean="20"+clean;
    window.open("https://wa.me/"+clean+"?text="+encodeURIComponent(txt),"_blank");
    document.addEventListener("visibilitychange", function h(){ if(!document.hidden){ document.removeEventListener("visibilitychange", h); showMsg(); } });
    setTimeout(showMsg, 10000);
  }
}
async function addJob(){
  if(!userObj.isAdmin) return alert("الأدمن بس");
  let techVal=getVal("a_tech");
  let payload={
    customer_name:getVal("a_customer"), landline:getVal("a_landline"), mobile:getVal("a_mobile"),
    code:getVal("a_code"), address:getVal("a_address"), order:getVal("a_order"), device:getVal("a_device"),
    tech:techVal, tech_name:techVal, status:"جديد", date:todayStr()
  };
  if(!payload.customer_name||!payload.tech) return alert("اكتب اسم العميل واختار الفني");
  if(!payload.order) return alert("اكتب رقم الأوردر");
  let r = await insertJobSafe(payload);
  if(r.error){
    let payload2 = {
      customer_name: payload.customer_name, address: payload.address, order: payload.order,
      landline: payload.landline, device: payload.device, tech: payload.tech, tech_name: payload.tech,
      status:"جديد", date:todayStr(), comment: "موبايل: "+payload.mobile+" | كود: "+payload.code
    };
    let r2 = await insertJobSafe(payload2);
    if(r2.error){ alert("مش اتحفظ، السبب: "+r2.error.message); return; }
  }
  alert("تمت الإضافة - هتلاقيه في قيد الانتظار");
  ["a_customer","a_landline","a_mobile","a_code","a_address","a_order"].forEach(id=>{ let e=document.getElementById(id); if(e) e.value=""; });
  activeFilter="pending"; visibleCount=10;
  await loadJobs();
  showTab('pending', document.querySelectorAll(".tabs div")[1]);
}
async function uploadSheetFast(){
  let files=document.getElementById("sheetInput").files;
  if(!files.length) return alert("اختار ملف الأول");
  autoOn = false;
  let btnAuto = document.getElementById("autoBtn");
  if(btnAuto){ btnAuto.textContent="تشغيل"; btnAuto.style.background="#dcfce7"; btnAuto.style.color="#166534"; }
  document.getElementById("uploadMsg").innerText="جاري الرفع...";
  let prog = document.getElementById("prog");
  let progBar = document.getElementById("progBar");
  if(prog) prog.style.display="block";
  let total=0, skipped=0;
  try{
    for(let f of files){
      let buf=await f.arrayBuffer();
      let wb=XLSX.read(buf,{type:"array"});
      let ws = wb.Sheets["Sheet1"] || wb.Sheets[wb.SheetNames[0]];
      let arr = XLSX.utils.sheet_to_json(ws,{header:1,defval:""});
      let toInsert=[];
      for(let i=1;i<arr.length;i++){
        let r=arr[i];
        let customer=String(r[3]||"").trim();
        let order=String(r[1]||"").trim();
        if(!customer || !order) continue;
        if(customer==="Name") continue;
        let techVal=String(r[16]||"").trim();
        let techPhone=String(r[17]||"").trim();
        toInsert.push({
          customer_name: customer, address: String(r[10]||""), order: order, landline: order,
          mobile: String(r[2]||""), device: String(r[4]||""), code: String(r[7]||""),
          tech: techVal, tech_name: techVal, tech_phone: techPhone, status: "جديد", date: todayStr(),
          comment: String(r[14]||""), serial: String(r[13]||"")
        });
      }
      if(toInsert.length){
        let orders = [...new Set(toInsert.map(x=>x.order))];
        let exSet = new Set();
        for(let i=0;i<orders.length;i+=500){
          let chunkOrders = orders.slice(i, i+500);
          let {data:ex} = await supabaseClient.from(TABLE).select("order").in("order", chunkOrders);
          (ex||[]).forEach(x=> exSet.add(String(x.order)));
        }
        let filtered=[];
        for(let x of toInsert){ if(exSet.has(String(x.order))) skipped++; else filtered.push(x); }
        toInsert=filtered;
      }
      for(let i=0;i<toInsert.length;i+=500){
        let chunk = toInsert.slice(i, i+500);
        let {error} = await supabaseClient.from(TABLE).insert(chunk);
        if(error){
          let chunk2 = chunk.map(({tech_name, tech_phone, ...rest})=>rest);
          let r2 = await supabaseClient.from(TABLE).insert(chunk2);
          if(r2.error){
            let chunk3 = chunk.map(({tech, ...rest})=>rest);
            let r3 = await supabaseClient.from(TABLE).insert(chunk3);
            if(!r3.error) total+=chunk3.length;
            else { alert("خطأ: "+r3.error.message); }
          } else total+=chunk2.length;
        } else total+=chunk.length;
        if(progBar) progBar.style.width = Math.round(((i+chunk.length)/Math.max(1,toInsert.length))*100)+"%";
        document.getElementById("uploadMsg").innerText=`جاري... تم رفع ${total} - ملف ${f.name}`;
      }
    }
  }catch(e){ alert("خطأ في الرفع: "+e.message); }
  if(prog) prog.style.display="none";
  if(progBar) progBar.style.width="0%";
  document.getElementById("uploadMsg").innerText=`تم رفع ${total} أوردر - وتخطينا ${skipped} مكرر`;
  autoOn = true;
  if(btnAuto){ btnAuto.textContent="إيقاف"; btnAuto.style.background="#fee2e2"; btnAuto.style.color="#dc2626"; }
  loadJobs();
}
async function loadArchive(){
  let {data}=await supabaseClient.from(ARCHIVE_TABLE).select("*").order("created_at",{ascending:false}).limit(50000);
  archivedJobs=data||[];
  renderArchive();
  try{ const ap=document.getElementById("archivePage"); if(ap && !ap.classList.contains("hidden") && typeof renderArchivePage==="function") renderArchivePage(); }catch(e){}
}
async function archiveJobs(date, onlyDelivered){
  if(!userObj.isAdmin) return alert("الأدمن بس");
  date = date || todayStr();
  let toArchive = onlyDelivered ? allJobs.filter(j=> j.status==="تم التسليم") : allJobs;
  if(!toArchive.length) return alert("مفيش شغل عشان يترشف");
  if(!confirm("هترشف "+toArchive.length+" أوردر ليوم "+date+" ؟")) return;
  let {data: ex} = await supabaseClient.from(ARCHIVE_TABLE).select("order").eq("archive_date", date).limit(10000);
  let exSet = new Set((ex||[]).map(x => String(x.order)));
  let filtered = toArchive.filter(j => !exSet.has(String(j.order)));
  if(!filtered.length) return alert("الشغل ده مترشف قبل كده اصلا");
  let rows = filtered.map(j => ({
    customer_name: j.customer_name, address: j.address, order: j.order,
    landline: j.landline, mobile: j.mobile, code: j.code,
    device: j.device, tech: getJobTech(j), tech_name: getJobTech(j),
    status: j.status, serial: j.serial||"", comment: j.comment||"",
    date: j.date||date, archive_date: date,
    recipient: j.recipient||"", up_down: j.up_down||"", photo1: j.photo1||"", photo2: j.photo2||"", photo3: j.photo3||"", delivered_at: j.delivered_at||"", delivered_date: j.delivered_date||""
  }));
  for(let i=0;i<rows.length;i+=500){
    let chunk = rows.slice(i, i+500);
    let {error} = await supabaseClient.from(ARCHIVE_TABLE).insert(chunk);
    if(error){
      let chunk2 = chunk.map(({tech_name, ...rest}) => rest);
      let r2 = await supabaseClient.from(ARCHIVE_TABLE).insert(chunk2);
      if(r2.error){ alert("خطأ في الأرشفة: " + r2.error.message); return; }
    }
  }
  let ids = filtered.map(j => j.id);
  for(let i=0;i<ids.length;i+=500){ await supabaseClient.from(TABLE).delete().in("id", ids.slice(i, i+500)); }
  alert("تمام اترشف " + filtered.length + " أوردر ليوم " + date);
  await loadJobs();
  await loadArchive();
}
function archiveOldJobs(){ let date = document.getElementById("manualArchiveDate")?.value?.trim() || todayStr(); return archiveJobs(date, false); }
  function archiveTodayJobs(){
  let date = document.getElementById("archiveDate")?.value?.trim()
    || (typeof archivePageDate !== "undefined" && archivePageDate && archivePageDate !== "__all" ? archivePageDate : "")
    || document.getElementById("manualArchiveDate")?.value?.trim()
    || todayStr();
  return archiveJobs(date, true);
}
function getArchiveRows(date){
  if(!date && typeof archivePageDate!=="undefined" && archivePageDate && archivePageDate!=="__all") date = archivePageDate;
  date = date || document.getElementById("archiveDate")?.value || todayStr();
  let all = archivedJobs || [];
  if(!userObj?.isAdmin && userObj?.name){ all = all.filter(a=> normTechKey(getJobTech(a))===normTechKey(userObj.name)); }
  if(date==="__all" || !date) return all;
  return all.filter(a => (a.archive_date || fmtDate(a.created_at)) === date);
}
function renderArchive(){
  let sel = document.getElementById("archiveDate");
  if(!sel) return;
  let all = archivedJobs || [];
  if(!userObj?.isAdmin && userObj?.name){ all = all.filter(a=> normTechKey(getJobTech(a))===normTechKey(userObj.name)); }
  let dates = [...new Set(all.map(a => a.archive_date || fmtDate(a.created_at)).filter(Boolean))].sort().reverse();
  let cur = sel.value;
  sel.innerHTML = `<option value="">كل الأيام</option>` + dates.map(d => `<option value="${d}" ${d===cur?"selected":""}>${d}</option>`).join("");
    let date = cur || dates[0] || todayStr();
  let rows = getArchiveRows(date);
  let done = rows.filter(r => r.status === "تم التسليم").length;
  let updated = rows.filter(r => r.comment && r.comment.trim() !== "" && r.status !== "تم التسليم").length;
  let empty = rows.filter(r => !r.serial || r.serial === "لسه" || !r.status || r.status === "جديد").length;
  let aDone=document.getElementById("aDone"); if(aDone) aDone.innerText = done;
  let aUpdated=document.getElementById("aUpdated"); if(aUpdated) aUpdated.innerText = updated;
  let aEmpty=document.getElementById("aEmpty"); if(aEmpty) aEmpty.innerText = empty;
  let aSum=document.getElementById("archiveSummary"); if(aSum) aSum.innerText = `اليوم ${date} - الاجمالي: ${rows.length} | تم: ${done} | ابديت: ${updated} | فاضي: ${empty}`;
  let aList=document.getElementById("archiveSheetsList"); if(aList) aList.innerHTML = rows.length ? rows.map((r,idx) => `<div style="font-size:13px;padding:8px;border-bottom:1px solid #eee">${miskEscape(r.customer_name||"")} - ${miskEscape(r.order||"")} | ${miskEscape(r.status||"جديد")} | ${miskEscape(r.serial||"لسه")}<div style="display:flex;gap:6px;margin-top:6px">${[r.photo1,r.photo2,r.photo3].filter(Boolean).map(p=>`<img src="${p}" onclick="window.open('${p}','_blank')" style="width:70px;height:70px;object-fit:cover;border-radius:8px;cursor:pointer;border:1px solid #ddd">`).join("")}</div><button onclick="shareArchiveTicket(${idx})" style="margin-top:6px;background:#25D366;color:#fff;border:0;padding:6px 12px;border-radius:8px;cursor:pointer">شير التيكت بالصور</button></div>`).join("") : `<p style="text-align:center;color:#999">مفيش شغل في اليوم ده</p>`;
}
async function shareArchiveTicket(idx){
  let date = document.getElementById("archiveDate")?.value || todayStr();
  let rows = getArchiveRows(date);
  let r = rows[idx]; if(!r) return;
  let txt = `تيكت - ${r.customer_name||""}\nالأوردر: ${r.order||""}\nالأرضي: ${r.landline||""}\nالموبايل: ${r.mobile||""}\nالفني: ${getJobTech(r)}\nالسيريال: ${r.serial||"لسه"}\nالحالة: ${r.status||"جديد"}\nالكومنت: ${r.comment||""}\nالتاريخ: ${r.archive_date||""}\n\nالصور:\n${[r.photo1,r.photo2,r.photo3].filter(Boolean).join("\n")}`;
  let photos = [r.photo1,r.photo2,r.photo3].filter(Boolean);
  try{
    if(navigator.share && photos.length){
      let files = [];
      for(let u of photos){
        try{ let res = await fetch(u); let blob = await res.blob(); files.push(new File([blob], "photo.jpg", {type: blob.type||"image/jpeg"})); }catch(e){}
      }
      if(files.length && navigator.canShare && navigator.canShare({files})){ await navigator.share({title: "تيكت "+r.order, text: txt, files}); return; }
    }
    if(navigator.share){ await navigator.share({title: "تيكت "+r.order, text: txt}); return; }
  }catch(e){}
  try{ await navigator.clipboard.writeText(txt); alert("اتنسخ التيكت بالصور - الصقه في الواتساب"); }
  catch(e){ prompt("انسخ التيكت:", txt); }
}
function exportArchive(mode){
  let date = (typeof archivePageDate!=="undefined" && archivePageDate && archivePageDate!=="__all") ? archivePageDate : (document.getElementById("archiveDate")?.value || todayStr());
  let rows = getArchiveRows(date);
  if(!rows.length) return alert("مفيش أرشيف لليوم ده");
  if(!mode){
    let choice = prompt("هتحمل ايه من يوم " + date + " ؟\n1 = الكل\n2 = تم التسليم بس\n3 = عليه ابديت بس\n4 = فاضي بس", "1");
    if(choice === "2") mode = "done";
    else if(choice === "3") mode = "updated";
    else if(choice === "4") mode = "empty";
    else mode = "all";
  }
  if(mode === "done") rows = rows.filter(r => r.status === "تم التسليم");
  if(mode === "updated") rows = rows.filter(r => r.comment && r.comment.trim() !== "" && r.status !== "تم التسليم");
  if(mode === "empty") rows = rows.filter(r => !r.serial || r.serial === "لسه" || !r.status || r.status === "جديد");
  if(!rows.length) return alert("مفيش شغل بالنوع ده في اليوم ده");
  let ws = XLSX.utils.json_to_sheet(rows.map(r => ({العميل:r.customer_name, الأوردر:r.order, الأرضي:r.landline, الموبايل:r.mobile, الفني:getJobTech(r), السيريال:r.serial, الحالة:r.status, الكومنت:r.comment, التاريخ:(r.archive_date||fmtDate(r.created_at))})));
  let wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, "ارشيف");
  XLSX.writeFile(wb, `ارشيف-${date}-${mode}.xlsx`);
}
async function downloadEndOfDay(){
  if(!userObj.isAdmin) return alert("الأدمن بس");
  let date=todayStr();
  let done=allJobs.filter(j=>j.status==="تم التسليم");
  let updated=allJobs.filter(j=>["تأجيل","لم يتم الرد","رفض الزيارة"].includes(j.status) || (j.comment||"").trim()!=="");
  if(!done.length && !updated.length) return alert("مفيش شغل النهاردة عشان ينزل");
  let zip=new JSZip();
  let folder=zip.folder("انهاء-اليوم-"+date);
  let ws1=XLSX.utils.json_to_sheet(done.map(r=>({العميل:r.customer_name, الأوردر:r.order, الأرضي:r.landline, الموبايل:r.mobile, الفني:getJobTech(r), السيريال:r.serial, الجهاز:r.device, تاريخ_القفل:r.delivered_date||date, المستلم:r.recipient, Up_Down:r.up_down})));
  let wb1=XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb1, ws1, "تم التسليم");
  let wb1Bin=XLSX.write(wb1,{bookType:"xlsx", type:"array"});
  folder.file(`تم-التسليم-${date}.xlsx`, wb1Bin);
  let ws2=XLSX.utils.json_to_sheet(updated.map(r=>({العميل:r.customer_name, الأوردر:r.order, الأرضي:r.landline, الفني:getJobTech(r), الحالة:r.status, الكومنت:r.comment, السيريال:r.serial||""})));
  let wb2=XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb2, ws2, "تأجيل-ابديت");
  let wb2Bin=XLSX.write(wb2,{bookType:"xlsx", type:"array"});
  folder.file(`تأجيل-ابديت-${date}.xlsx`, wb2Bin);
  let blob=await zip.generateAsync({type:"blob"});
  let a=document.createElement("a"); a.href=URL.createObjectURL(blob); a.download=`انهاء-اليوم-${date}.zip`; a.click();
  alert(`نزل فولدر ${date} جواه شيتين:\n1. تم التسليم (${done.length})\n2. تأجيل / أبديت (${updated.length})`);
}
async function deleteOneJob(){
  if(!userObj.isAdmin) return alert("الأدمن بس");
  let order=document.getElementById("delOrderId").value.trim();
  if(!order) return alert("اكتب رقم الأوردر");
  if(!confirm("متأكد تمسح الأوردر رقم "+order+"؟")) return;
  let {data}=await supabaseClient.from(TABLE).select("id").eq("order", order);
  if(!data || !data.length) return alert("رقم الأوردر ده مش موجود");
  for(let r of data) await supabaseClient.from(TABLE).delete().eq("id", r.id);
  alert("تم مسح الأوردر رقم "+order); loadJobs();
}
async function deleteLandlineOnly(){
  if(!userObj.isAdmin) return alert("الأدمن بس");
  let order=document.getElementById("delOrderId").value.trim();
  if(!order) return alert("اكتب رقم الأوردر");
  if(!confirm("تمسح الرقم الأرضي بس من الأوردر رقم "+order+"؟")) return;
  await supabaseClient.from(TABLE).update({landline:""}).eq("order", order);
  alert("تم مسح الرقم الأرضي بس من الأوردر "+order); loadJobs();
}
async function deleteTableAll(tableName){
  let totalDeleted = 0;
  for(let round=0; round<20; round++){
    let {data, error} = await supabaseClient.from(tableName).select("id").limit(1000);
    if(error) throw error;
    if(!data || !data.length) break;
    let ids = data.map(x=>x.id);
    let {error: delErr} = await supabaseClient.from(tableName).delete().in("id", ids);
    if(delErr) throw delErr;
    totalDeleted += ids.length;
    if(ids.length < 1000) break;
  }
  return totalDeleted;
}
async function deleteAllDataSuper(){
  if(!userObj || !userObj.isSuper) return alert("Super Admin بس");
  if(!confirm("متأكد تمسح كل حاجة؟ كل الشغل + الأرشيف + المخزن هيتمسح")) return;
  if(!confirm("تأكيد أخير - مفيش رجوع - امسح كل حاجة؟")) return;
  try{
    await deleteTableAll(TABLE);
    await deleteTableAll(ARCHIVE_TABLE);
    await deleteTableAll(WAREHOUSE_TABLE);
  }catch(e){ return alert("خطأ في مسح كل حاجة: "+e.message); }
  allJobs=[]; archivedJobs=[]; allWarehouse=[];
  renderJobs(); renderWarehouse();
  alert("تم مسح كل حاجة - الشغل والأرشيف والمخزن بقوا فاضيين");
}
function saveFollowerPhone(){
  let v=document.getElementById("followerPhone").value.trim();
  try{ localStorage.setItem("misk_follower_"+todayStr(), v); }catch(e){}
  try{ localStorage.setItem("misk_follower_phone", v); }catch(e){}
  document.getElementById("followerMsg").innerText=v ? "اتحفظ رقم المتابع: "+v : "";
}
function clearFollowerPhone(){
  try{ localStorage.removeItem("misk_follower_"+todayStr()); }catch(e){}
  try{ localStorage.removeItem("misk_follower_phone"); }catch(e){}
  document.getElementById("followerPhone").value="";
  document.getElementById("followerMsg").innerText="تم مسح رقم المتابع";
}
function getFollowerPhone(){
  try{ return localStorage.getItem("misk_follower_"+todayStr()) || localStorage.getItem("misk_follower_phone") || ""; }catch(e){ return ""; }
}
function loadFollowerPhone(){
  let v = getFollowerPhone();
  let el = document.getElementById("followerPhone");
  if(el && v){ el.value = v; document.getElementById("followerMsg").innerText = "اتحفظ رقم المتابع: " + v; }
}
loadFollowerPhone();
function doAttendance(){
  let now=new Date().toLocaleTimeString("ar-EG");
  document.getElementById("attendTime").innerText=now;
  alert("تم تسجيل الحضور: "+now);
}
function getLiveLocation(){
  if(!navigator.geolocation) return alert("المتصفح مش بيدعم اللوكيشن");
  navigator.geolocation.getCurrentPosition(p=>{
    document.getElementById("mapLocText").innerText=`${p.coords.latitude.toFixed(5)}, ${p.coords.longitude.toFixed(5)}`;
  }, ()=>alert("افتح اللوكيشن من المتصفح"));
}
function openAzkar(){ document.getElementById("azkarFull").innerHTML=`<b>أذكار الصباح والمساء</b><br>أعوذ بالله من الشيطان الرجيم<br>اللَّهُ لَا إِلَهَ إِلَّا هُوَ الْحَيُّ الْقَيُّومُ<br><br>سبحان الله وبحمده - 100 مرة<br>أستغفر الله العظيم وأتوب إليه<br>اللهم صل وسلم على نبينا محمد`; document.getElementById("azkarModal").style.display="flex" }
function closeAzkar(){ document.getElementById("azkarModal").style.display="none" }
function showAzkar(){ openAzkar() }
function sendToFollowerOnly(){
  let txt=`تم التسليم - ${document.getElementById("dCustomer").innerText} - السيريال: ${document.getElementById("dSerial").value}`;
  let phone = getFollowerPhone();
  if(!phone){ alert("اكتب رقم المتابع الاول فوق"); return; }
  let clean = phone.replace(/\D/g, "");
  if(clean.startsWith("0")) clean = "20" + clean.slice(1);
  if(clean.length === 10) clean = "20" + clean;
  let waLink = "https://wa.me/" + clean + "?text=" + encodeURIComponent(txt);
  window.open(waLink, "_blank");
  document.getElementById("lockConfirmBox").style.display="block";
}
function confirmSendYes(){ document.getElementById("sendLockModal").style.display="none"; alert("تمام") }
function confirmSendNo(){ document.getElementById("sendLockModal").style.display="none" }
function closeLockBack(){ document.getElementById("sendLockModal").style.display="none" }
async function compressImage(file){
  return new Promise((res)=>{
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = ()=>{
      const max = 1000;
      let w = img.width, h = img.height;
      if(w > max){ h = h * max / w; w = max; }
      if(h > max){ w = w * max / h; h = max; }
      const c = document.createElement("canvas");
      c.width = w; c.height = h;
      c.getContext("2d").drawImage(img,0,0,w,h);
      URL.revokeObjectURL(url);
      c.toBlob(b=>res(b || file), "image/jpeg", 0.75);
    };
    img.onerror = ()=>{ URL.revokeObjectURL(url); res(file); };
    img.src = url;
  });
}
async function uploadPhoto(file, jobId, slot){
  const compressed = await compressImage(file);
  file = new File([compressed], "photo.jpg", {type:"image/jpeg"});
  let name=`${jobId}_${slot}_${Date.now()}.jpg`;
  let {error}=await supabaseClient.storage.from(BUCKET).upload(name, file);
  if(error){ alert("خطأ في الرفع: " + error.message); return null; }
  let {data}=supabaseClient.storage.from(BUCKET).getPublicUrl(name);
  return data.publicUrl;
}
async function handlePhotoFile(f){
  if(!f) return;
  const tempUrl = URL.createObjectURL(f);
  let j = allJobs.find(x=>String(x.id)===String(currentDetailId));
  if(j){ j["photo"+(currentPhotoSlot+1)] = tempUrl; renderPhotos(j); }
  const banner=document.getElementById("uploadingBanner");
  if(banner) banner.style.display="block";
  let url=await uploadPhoto(f, currentDetailId, currentPhotoSlot);
  if(url){
    let jj=allJobs.find(x=>String(x.id)===String(currentDetailId));
    let upRes=await supabaseClient.from(TABLE).update({["photo"+(currentPhotoSlot+1)]:url}).eq("id", currentDetailId);
    if(upRes.error) alert("الصورة اترفعت بس متحفظتش - جرب تاني: "+upRes.error.message);
    if(jj) jj["photo"+(currentPhotoSlot+1)]=url;
    renderPhotos(jj);
  } else { alert("الصورة متحملتش - اتأكد من النت وجرب تاني"); }
  if(banner) banner.style.display="none";
  closePhotoCam();
}
document.getElementById("photoInput")?.addEventListener("change", e=>{ let f=e.target.files[0]; e.target.value=""; handlePhotoFile(f); });
document.getElementById("photoGalleryInput")?.addEventListener("change", e=>{ let f=e.target.files[0]; e.target.value=""; handlePhotoFile(f); });
function tickClock(){
  let n=new Date();
  let clock=document.getElementById("loginClock"); if(clock) clock.innerText=String(n.getHours()).padStart(2,"0")+":"+String(n.getMinutes()).padStart(2,"0");
  let d=document.getElementById("loginDate"); if(d) d.innerText=todayStr();
  let a=document.getElementById("attendTime"); if(a) a.innerText=n.toLocaleTimeString("ar-EG");
}
setInterval(tickClock, 1000); tickClock();
window.addEventListener("load", ()=>{
  let fp=getFollowerPhone();
  const fpEl=document.getElementById("followerPhone");
  const fpMsg=document.getElementById("followerMsg");
  if(fp && fpEl) fpEl.value=fp;
  if(fp && fpMsg) fpMsg.innerText="رقم المتابع المحفوظ: "+fp;
});
function openAddTech(){ document.getElementById('addTechModal').style.display='flex'; }
function closeAddTech(){ document.getElementById('addTechModal').style.display='none'; }
async function saveTechnician(){
  const name = document.getElementById('techName').value.trim();
  const phone = document.getElementById('techPhone').value.trim();
  const pass = document.getElementById('techPass').value.trim() || phone;
  const line = document.getElementById('techLine').value.trim();
  const gov = document.getElementById('techGov').value.trim();
  if(!name || !phone){ alert('اكتب اسم الفني ورقم الموبايل'); return; }
  let {error} = await supabaseClient.from('technicians').insert({username: name, name: name, password: pass, phone: phone, line: line, governorate: gov, role: 'tech'});
  if(error){
    let {error:err2} = await supabaseClient.from('technicians').update({name:name, password:pass, phone:phone, line:line, governorate:gov}).eq('username', name);
    if(err2){
      let {error:err3} = await supabaseClient.from('technicians').update({name:name, password:pass, phone:phone, line:line, governorate:gov}).eq('phone', phone);
      if(err3){ alert('خطأ: '+err3.message); return; }
    }
  }
  document.getElementById('techMsg').textContent = 'تم اضافة ' + name + ' - اليوزر: ' + name + ' أو ' + phone;
  loadTechCount(); loadTechNames();
  setTimeout(closeAddTech, 1500);
}
function openAddTodayJobs(){
  if(!userObj?.isAdmin) return alert("الأدمن بس");
  const boxes=document.querySelectorAll('#appPage .admin-box');
  boxes.forEach(b=>b.classList.remove('open'));
  if(boxes[0]) boxes[0].classList.add('open');
  const el=document.getElementById('a_customer');
  if(el) el.focus();
  alert("اكتب مهام اليوم - هتظهر في قيد الانتظار");
}
async function deleteTechSafe(enc){
  if(!userObj?.isAdmin) return alert("الأدمن بس");
  let name=decodeURIComponent(enc||"");
  if(!name) return;
  if(!confirm("همسح الفني "+name+" ؟\nشغله وعهدته مش هتتمسح - هيتشال من جدول الفنيين بس")) return;
  let {data}=await supabaseClient.from("technicians").select("id").or(`username.eq.${name},name.eq.${name}`);
  if(data && data.length){
    for(let r of data){ await supabaseClient.from("technicians").delete().eq("id",r.id); }
  } else {
    let {error}=await supabaseClient.from("technicians").delete().eq("username",name);
    if(error) return alert("خطأ: "+error.message);
  }
  cachedTechNames=cachedTechNames.filter(n=>normTechKey(n)!==normTechKey(name));
  const m=document.getElementById("techDetailModal"); if(m) m.remove();
  alert("تم مسح الفني "+name+" - شغله وعهدته محفوظين");
  loadTechCount(); loadTechNames();
}
async function silentRefreshNow(){
  if(!userObj) return;
  await Promise.all([loadJobs(),loadWarehouse()]);
  silentSec = 30;
}
function toggleAuto(){
  autoOn = !autoOn;
  const b = document.getElementById("autoBtn");
  if(b){
    b.textContent = autoOn ? "إيقاف" : "تشغيل";
    b.style.background = autoOn ? "#fee2e2" : "#dcfce7";
    b.style.color = autoOn ? "#dc2626" : "#166534";
  }
}
setInterval(()=>{
  if(!userObj || !autoOn || document.hidden || document.getElementById('details')?.style.display==='block') return;
  const ae = document.activeElement;
  if(ae && (ae.tagName==="INPUT" || ae.tagName==="TEXTAREA" || ae.tagName==="SELECT")) return;
  const el = document.getElementById("silentCount");
  silentSec--;
  if(el) el.textContent = silentSec;
  if(silentSec <= 0){ silentSec = 30; silentRefreshNow(); }
}, 1000);
async function getInvTechs(){
  if(cachedTechNames && cachedTechNames.length) return cachedTechNames;
  try{
    let {data} = await supabaseClient.from("technicians").select("name,username,role");
    let list = (data||[]).filter(t=> getRoleFromDb(t)==="tech").map(t=> techDisplayName(t)).filter(Boolean);
    if(list.length) return list;
  }catch(e){}
  let fromWh = allWarehouse.map(w=> String(w.tech||"").trim()).filter(Boolean);
  let fromJobs = allJobs.map(j=> getJobTech(j)).filter(Boolean);
  return [...new Set([...fromWh, ...fromJobs])].sort();
}
function renderInventoryPage(target){
   let invEl = document.getElementById("inventoryPage");
 if(invEl && invEl.classList.contains("hidden") && !target) return;
 let boxes = [];
if(target) boxes.push(target);
document.querySelectorAll("#inventoryPage").forEach(el=>{ if(!boxes.includes(el)) boxes.push(el); });
if(!boxes.length) return;
  let isAdmin = userObj?.isAdmin;
  let myName = String(userObj?.name||"").trim();
  let list = isAdmin ? allWarehouse : allWarehouse.filter(w=> normTechKey(w.tech)===normTechKey(myName));
  let inCustody = list.filter(w=> !String(w.customer_phone||"").trim() && !String(w.date_install||"").trim());
  let delivered = list.filter(w=> String(w.customer_phone||"").trim() || String(w.date_install||"").trim());
  let search = (document.getElementById("invSearch")?.value||"").trim().toLowerCase();
  let techF = document.getElementById("invFilterTech")?.value || "";
  let display = [...list];
  if(search) display = display.filter(w=> String(w.serial||"").toLowerCase().includes(search) || String(w.tech||"").toLowerCase().includes(search));
  if(techF) display = display.filter(w=> normTechKey(w.tech)===normTechKey(techF));
  let uploadBox = isAdmin ? `
  <div style="background:#eef2ff;border:2px dashed #7c3aed;border-radius:12px;padding:12px;margin-bottom:14px">
    <b>📤 رفع شيت المخزن</b>
    <input type="file" id="warehouseUploadInput" accept=".xlsx,.xls,.csv" style="width:100%;margin:6px 0">
    <button onclick="uploadWarehouseSheet()" style="width:100%;padding:12px;border-radius:10px;border:0;background:#7c3aed;color:#fff;font-weight:800;cursor:pointer">رفع الشيت الآن</button>
    <p id="warehouseUploadMsg" style="text-align:center;font-size:13px;margin:6px 0 0"></p>
  </div>` : '';
  let actionsBox = isAdmin ? `<div class="inv-actions"><button class="primary" onclick="openAddSerialModal()">+ إضافة سيريال</button><button class="primary" onclick="openTransferSerialModal()">نقل سيريال</button></div>` : '';
  let html = `
  <div class="inv-metrics">
    <div class="inv-metric"><strong>${list.length}</strong><small>إجمالي المخزن</small></div>
    <div class="inv-metric"><strong>${inCustody.length}</strong><small>في العهدة</small></div>
    <div class="inv-metric"><strong>${delivered.length}</strong><small>تم تركيبه</small></div>
  </div>
  ${uploadBox}
  ${actionsBox}
  <button onclick="downloadWarehouseExcel()" style="width:100%;margin-bottom:10px;padding:12px;border-radius:10px;border:0;background:#111;color:#fff;font-weight:800">تحميل شيت اكسيل</button>
  <div style="display:flex;gap:10px;margin-bottom:14px;flex-wrap:wrap">
    <input id="invSearch" placeholder="ابحث بسيريال أو اسم فني..." oninput="renderInventoryPage()" style="flex:1;min-width:180px" value="${miskEscape(search)}">
    <select id="invFilterTech" onchange="renderInventoryPage()"><option value="">كل الفنيين</option></select>
  </div>
  <div id="inventoryTableWrap"><table id="inventoryTable"><thead><tr><th>السيريال</th><th>اسم الفني</th><th>الموديل</th><th>المحافظة</th><th>الحالة</th><th>تاريخ الاستلام</th></tr></thead>
  <tbody>${display.map(w=>{
    let isDel = String(w.customer_phone||"").trim() || String(w.date_install||"").trim();
    return `<tr><td>${miskEscape(w.serial)}</td><td>${miskEscape(w.tech||"")}</td><td>${miskEscape(w.model||"")}</td><td>${miskEscape(w.province||"")}</td><td>${isDel ? '<span class="status-badge">تم تركيبه</span>' : '<span class="status-badge success">في العهدة</span>'}</td><td>${miskEscape(w.date_received||"")}</td></tr>`;
  }).join('') || '<tr><td colspan="6" style="text-align:center;padding:20px;color:#a8b4c6">مفيش سيريالات - allWarehouse فاضي</td></tr>'}</tbody></table></div>
  <p id="inventoryCount">إجمالي: ${display.length} سيريال</p>`;
   boxes.forEach(box=>{
  box.innerHTML = html;
  box.classList.remove("hidden");
  box.removeAttribute("hidden");
  box.style.display = "block";
});
  getInvTechs().then(techs=>{
    document.querySelectorAll("#invFilterTech").forEach(sel=>{
      sel.innerHTML = `<option value="">كل الفنيين</option>` + techs.map(t=>`<option value="${miskEscape(t)}">${miskEscape(t)}</option>`).join('');
      if(techF) sel.value = techF;
    });
  });
}
function closeInvModal(){ document.getElementById("invModal")?.remove(); }
async function openAddSerialModal(){
  if(!userObj?.isAdmin) return alert("الأدمن بس");
  closeInvModal();
  let techs = await getInvTechs();
  let m = document.createElement("div"); m.id="invModal";
  m.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:9999;display:flex;align-items:center;justify-content:center;padding:12px";
  m.innerHTML = `<div style="background:#fff;width:100%;max-width:480px;border-radius:14px;padding:18px">
    <div style="display:flex;justify-content:space-between;align-items:center"><h3 style="margin:0">+ إضافة سيريال</h3><button onclick="closeInvModal()" style="background:#ff4757;color:#fff;border:0;border-radius:8px;padding:6px 12px">X</button></div>
    <label>السيريال *</label><input id="newSerial" placeholder="اكتب السيريال" style="width:100%;padding:10px;border:1px solid #ddd;border-radius:10px;margin:4px 0 10px">
    <label>الفني *</label><select id="newSerialTech" style="width:100%;padding:10px;border:1px solid #ddd;border-radius:10px;margin:4px 0 10px"><option value="">اختر الفني</option>${techs.map(t=>`<option value="${miskEscape(t)}">${miskEscape(t)}</option>`).join('')}</select>
    <label>الموديل</label><input id="newSerialModel" placeholder="مثال: ONT" style="width:100%;padding:10px;border:1px solid #ddd;border-radius:10px;margin:4px 0 10px">
    <label>المحافظة</label><input id="newSerialProv" placeholder="مثال: القاهرة" style="width:100%;padding:10px;border:1px solid #ddd;border-radius:10px;margin:4px 0 10px">
    <label>تاريخ الاستلام</label><input id="newSerialDate" value="${todayStr()}" style="width:100%;padding:10px;border:1px solid #ddd;border-radius:10px;margin:4px 0 14px">
    <button onclick="saveNewSerial()" style="width:100%;background:#7c3aed;color:#fff;border:0;padding:12px;border-radius:10px;font-weight:800">حفظ السيريال</button>
    <p id="newSerialMsg" style="text-align:center"></p></div>`;
  m.onclick=e=>{ if(e.target===m) closeInvModal(); };
  document.body.appendChild(m);
  document.getElementById("newSerial")?.focus();
}
async function saveNewSerial(){
  if(!userObj?.isAdmin) return alert("الأدمن بس");
  let serial = cleanSerial(document.getElementById("newSerial")?.value||"");
  let tech = (document.getElementById("newSerialTech")?.value||"").trim();
  let model = (document.getElementById("newSerialModel")?.value||"").trim();
  let prov = (document.getElementById("newSerialProv")?.value||"").trim();
  let dateR = (document.getElementById("newSerialDate")?.value||todayStr()).trim();
  if(!serial) return alert("اكتب السيريال الأول");
  if(!tech) return alert("اختر الفني");
  let {data:ex} = await supabaseClient.from(WAREHOUSE_TABLE).select("id").eq("serial",serial).maybeSingle();
  if(ex) return alert("السيريال ده موجود قبل كده");
  let {error} = await supabaseClient.from(WAREHOUSE_TABLE).insert([{serial, tech, model, province:prov, date_received:dateR, status:"في العهدة", comment:""}]);
  if(error) return alert("خطأ: "+error.message);
  closeInvModal();
  await loadWarehouse();
  renderInventoryPage();
  alert("تم "+serial+" اتضاف لـ "+tech);
}
async function openTransferSerialModal(){
  if(!userObj?.isAdmin) return alert("الأدمن بس");
  closeInvModal();
  let techs = await getInvTechs();
  let m = document.createElement("div"); m.id="invModal";
  m.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:9999;display:flex;align-items:center;justify-content:center;padding:12px";
  m.innerHTML = `<div style="background:#fff;width:100%;max-width:480px;border-radius:14px;padding:18px">
    <div style="display:flex;justify-content:space-between;align-items:center"><h3 style="margin:0">نقل سيريال</h3><button onclick="closeInvModal()" style="background:#ff4757;color:#fff;border:0;border-radius:8px;padding:6px 12px">X</button></div>
    <label>السيريال *</label><input id="trSerial" placeholder="اكتب السيريال اللي هتنقله" style="width:100%;padding:10px;border:1px solid #ddd;border-radius:10px;margin:4px 0 10px">
    <label>إلى فني *</label><select id="trToTech" style="width:100%;padding:10px;border:1px solid #ddd;border-radius:10px;margin:4px 0 14px"><option value="">اختر الفني الجديد</option>${techs.map(t=>`<option value="${miskEscape(t)}">${miskEscape(t)}</option>`).join('')}</select>
    <button onclick="doTransferSerial()" style="width:100%;background:#dc2626;color:#fff;border:0;padding:12px;border-radius:10px;font-weight:800">نقل السيريال</button></div>`;
  m.onclick=e=>{ if(e.target===m) closeInvModal(); };
  document.body.appendChild(m);
}
async function doTransferSerial(){
  if(!userObj?.isAdmin) return alert("الأدمن بس");
  let serial = cleanSerial(document.getElementById("trSerial")?.value||"");
  let to = (document.getElementById("trToTech")?.value||"").trim();
  if(!serial) return alert("اكتب السيريال");
  if(!to) return alert("اختر الفني الجديد");
  let {data:ex} = await supabaseClient.from(WAREHOUSE_TABLE).select("*").eq("serial",serial).maybeSingle();
  if(!ex) return alert("السيريال ده مش موجود في المخزن");
  if(!confirm(`هننقل ${serial} من ${ex.tech||""} إلى ${to} ؟`)) return;
  let hist = (ex.comment||"") + ` | نقل من ${ex.tech||""} إلى ${to} بتاريخ ${todayStr()}`;
  let {error} = await supabaseClient.from(WAREHOUSE_TABLE).update({tech:to, comment:hist}).eq("id",ex.id);
  if(error) return alert("خطأ: "+error.message);
  closeInvModal();
  await loadWarehouse();
  renderInventoryPage();
  alert("تم نقل "+serial+" إلى "+to);
}
async function uploadWarehouseSheet(){
  let f = null;
  document.querySelectorAll('input[type="file"]').forEach(inp=>{ if(inp.files && inp.files[0]) f = inp.files[0]; });
  if(!f) return alert("اختار ملف المخزن الأول");
  if(!userObj?.isAdmin) return alert("الأدمن بس اللي بيرفع المخزن");
  let msgEl = document.getElementById("warehouseUploadMsg");
  if(msgEl) msgEl.innerText="جاري القراءة - كل ورق المحافظات...";
  let buf=await f.arrayBuffer();
  let wb=XLSX.read(buf,{type:"array"});
  let rows = parseWarehouseRowsFromSheet(wb, f.name);
  if(!rows.length) return alert("مفيش سيريالات في الشيت ده - اتأكد ان أول عمود فيه serial أو السيريال");
  let serials = rows.map(r=>r.serial);
  let oldMap = new Map();
  for(let i=0;i<serials.length;i+=500){
    let {data:ex} = await supabaseClient.from(WAREHOUSE_TABLE).select("*").in("serial", serials.slice(i,i+500));
    (ex||[]).forEach(x=> oldMap.set(String(x.serial), x));
  }
  let finalRows = rows.map(r=>{
    let old = oldMap.get(r.serial);
    if(!old) return r;
    let oldTech = String(old.tech||"").trim();
    let newTech = String(r.tech||"").trim();
    let oldComment = String(old.comment||"").trim();
    let newComment = String(r.comment||"").trim();
    let history = oldComment;
    if(oldTech && newTech && oldTech !== newTech){
      let moveNote = `نقل من ${oldTech} إلى ${newTech} بتاريخ ${todayStr()}`;
      if(!history.includes(moveNote)) history = (history ? history + " | " : "") + moveNote;
    }
    if(newComment && !history.includes(newComment)){ history = (history ? history + " | " : "") + newComment; }
    return {...r, comment: history};
  });
  if(msgEl) msgEl.innerText=`لقيت ${finalRows.length} سيريال - جاري الرفع...`;
  for(let i=0;i<finalRows.length;i+=500){
    let chunk = finalRows.slice(i, i+500);
    let {error} = await supabaseClient.from(WAREHOUSE_TABLE).upsert(chunk, {onConflict:'serial'});
    if(error){ alert("خطأ في الرفع: "+error.message); return; }
    if(msgEl) msgEl.innerText=`جاري... ${Math.min(i+500, finalRows.length)} من ${finalRows.length}`;
  }
  if(msgEl) msgEl.innerText=`تم ${finalRows.length} سيريال - العهدة اتحدثت من خانة الفني`;
  loadWarehouse();
  renderInventoryPage();
}
/* ===== صفحة الفريق - renderTeamPage ===== */
async function renderTeamPage(target){
  let boxes = [];
  if(target) boxes.push(target);
  document.querySelectorAll("#teamPage").forEach(el=>{ if(!boxes.includes(el)) boxes.push(el); });
  if(!boxes.length) return;
  boxes.forEach(b=>{ b.innerHTML = '<div class="panel"><h2>فريق العمل</h2><p>جارٍ تحميل بيانات الفنيين...</p></div>'; });
  let techs = [];
  try{
    let { data, error } = await supabaseClient.from('technicians').select('*').order('name');
    if(!error && Array.isArray(data)) techs = data;
  }catch(e){}
  if(!techs.length && Array.isArray(window.allTechnicians)) techs = window.allTechnicians;
  const govMap = { 'alex':'Alexandria', 'alexandria':'Alexandria', 'west':'West Alexandria', 'zigezg':'Zagazig', 'sharqia':'Sharqia', 'port said':'Port Said', 'port said-dakahlia':'Port Said - Dakahlia', 'domiat':'Damietta', 'admin belal':'Admin', 'admin marim':'Admin', 'admin mona':'Admin', 'admin omar':'Admin', 'super admin':'Super Admin' };
  let rows = techs.map(t=>{
    const name = String(t.name||t.username||'').trim();
    const myJobs = (allJobs||[]).filter(j=>normTechKey(getJobTech(j))===normTechKey(name));
    const custody = (allWarehouse||[]).filter(w=>normTechKey(w.tech)===normTechKey(name) && !String(w.customer_phone||'').trim() && !String(w.date_install||'').trim()).length;
    let gov = String(t.governorate||'غير محدد').trim();
    let govKey = gov.toLowerCase();
    if(govMap[govKey]) gov = govMap[govKey];
    return { name, phone: t.phone||'غير مسجل', governorate: gov, line: (t.line ?? 'غير محدد'), username: t.username||'—', role: getRoleFromDb(t), email: t.auth_email||'—', active: myJobs.filter(j=>j.status!=='تم التسليم').length, done: myJobs.filter(j=>j.status==='تم التسليم').length, problem: myJobs.filter(j=>['تأجيل','لم يتم الرد','رفض الزيارة'].includes(j.status)).length, total: myJobs.length, custody };
  });
  const inTable = new Set(rows.map(r=>normTechKey(r.name)));
  (allJobs||[]).forEach(j=>{
    const n = getJobTech(j);
    if(n && !inTable.has(normTechKey(n))){
      const myJobs = allJobs.filter(x=>normTechKey(getJobTech(x))===normTechKey(n));
      rows.push({ name:n, phone:'غير مسجل', governorate:'غير محدد', line:'غير محدد', username:'—', role:'tech', email:'—', active: myJobs.filter(x=>x.status!=='تم التسليم').length, done: myJobs.filter(x=>x.status==='تم التسليم').length, problem: myJobs.filter(x=>['تأجيل','لم يتم الرد','رفض الزيارة'].includes(x.status)).length, total: myJobs.length, custody: (allWarehouse||[]).filter(w=>normTechKey(w.tech)===normTechKey(n)).length });
      inTable.add(normTechKey(n));
    }
  });
  rows.sort((a,b)=>a.name.localeCompare(b.name,'ar'));
  const govs = [...new Set(rows.map(r=>r.governorate))].sort();
  const html = `
  <div class="panel"><h2>فريق العمل - ${rows.length} فني</h2>
  <p>الاسم - التليفون - المحافظة - الخط - اليوزر - الأداء. دوس على اسم أي فني عشان تشوف تفاصيله وعهدته.</p>
  <div style="display:flex;gap:8px;flex-wrap:wrap;margin:10px 0">
    <input id="teamSearch" placeholder="ابحث باسم الفني أو المحافظة أو الخط" style="flex:1;min-width:200px;padding:10px">
    <select id="teamGovFilter" style="padding:10px"><option value="">كل المحافظات</option>${govs.map(g=>`<option>${miskEscape(g)}</option>`).join('')}</select>
    <select id="teamRoleFilter" style="padding:10px"><option value="">كل الأدوار</option><option value="tech">فنيين فقط</option><option value="admin">أدمن فقط</option><option value="super_admin">Super Admin</option></select>
  </div>
  <div id="teamCards" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:12px"></div></div>`;
  boxes.forEach(box=>{ box.innerHTML = html; box.classList.remove("hidden"); box.removeAttribute("hidden"); box.style.display = "block"; });
  const renderCards = (q='')=>{
    const gov = document.getElementById('teamGovFilter')?.value || '';
    const role = document.getElementById('teamRoleFilter')?.value || '';
    const list = rows.filter(t=>(t.name+t.governorate+String(t.line)+t.phone+t.username).toLowerCase().includes(q.toLowerCase()) && (!gov || t.governorate===gov) && (!role || t.role===role));
    document.querySelectorAll('#teamCards').forEach(el=>{
      el.innerHTML = list.length ? list.map(t=>`
      <div class="panel" style="margin:0;cursor:pointer" onclick="openTechDetail('${encodeURIComponent(t.name)}')">
        <div style="display:flex;justify-content:space-between;align-items:center"><h3 style="margin:0">${miskEscape(t.name)}</h3><span class="status-badge">${miskEscape(t.role)}</span></div>
        <p style="margin:8px 0 0">📞 <b dir="ltr">${miskEscape(t.phone)}</b></p>
        <p style="margin:4px 0">📍 المحافظة: <b>${miskEscape(t.governorate)}</b></p>
        <p style="margin:4px 0">🗺️ الخط: <b>${miskEscape(String(t.line))}</b></p>
        <p style="margin:4px 0">👤 يوزر: ${miskEscape(t.username)}</p>
        <hr>
        <p style="margin:0">شغل: <b>${t.total}</b> | نشط: <b>${t.active}</b> | اتسلم: <b style="color:#2ecc71">${t.done}</b> | مشاكل: <b style="color:#e67e22">${t.problem}</b> | في العهدة: <b>${t.custody}</b></p>
      </div>`).join('') : '<p>لا توجد نتائج</p>';
    });
  };
  renderCards();
  document.getElementById('teamSearch')?.addEventListener('input', e=>renderCards(e.target.value));
  document.getElementById('teamGovFilter')?.addEventListener('change', ()=>renderCards(document.getElementById('teamSearch')?.value||''));
  document.getElementById('teamRoleFilter')?.addEventListener('change', ()=>renderCards(document.getElementById('teamSearch')?.value||''));
}
/* ===== صفحة الأرشيف - renderArchivePage ===== */
let archivePageDate = "";
let archivePageSearch = "";
let archivePageStatus = "all";
async function renderArchivePage(target){
   let archEl = document.getElementById("archivePage");
 if(archEl && archEl.classList.contains("hidden") && !target) return;
  let boxes = [];
  if(target) boxes.push(target);
  document.querySelectorAll("#archivePage").forEach(el=>{ if(!boxes.includes(el)) boxes.push(el); });
  if(!boxes.length) return;
  boxes.forEach(b=>{ b.innerHTML = '<div class="panel"><h2>الأرشيف</h2><p>جارٍ تحميل الأرشيف...</p></div>'; });
  if(!archivedJobs.length){
    try{ await loadArchive(); }catch(e){}
  }
  let all = archivedJobs || [];
  if(!userObj?.isAdmin && userObj?.name){ all = all.filter(a=> normTechKey(getJobTech(a))===normTechKey(userObj.name)); }
  let dates = [...new Set(all.map(a => a.archive_date || fmtDate(a.created_at)).filter(Boolean))].sort().reverse();
  if(!archivePageDate) archivePageDate = dates[0] || todayStr();
  // ===== الفني: أرشيفي - بالأيام + تفاصيل قابلة للفتح =====
if(!userObj?.isAdmin){
  const byDay = {};
  all.forEach(a=>{
    const d = a.archive_date || fmtDate(a.delivered_at || a.created_at);
    if(!byDay[d]) byDay[d] = [];
    byDay[d].push(a);
  });
  const days = Object.keys(byDay).sort().reverse();
  const totalTech = days.reduce((s,d)=>s+byDay[d].length,0);
  boxes.forEach(b=>{
    b.innerHTML = `<div class="panel"><h2>أرشيفي - ${userObj?.name||''}</h2><p>عدد الأوردرات اللي قفلتها كل يوم - دوس عرض التفاصيل عشان تشوف الأرضي والسيريال</p>
    <div style="display:flex;gap:10px;margin:14px 0"><div class="metric glass"><span>إجمالي اللي قفلته</span><strong>${totalTech}</strong></div><div class="metric glass"><span>عدد الأيام</span><strong>${days.length}</strong></div></div>
    ${days.length ? days.map((d,idx)=>`
      <div style="border:1px solid #2a3442;border-radius:10px;padding:12px;margin-bottom:10px">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <strong>${d} - قفلت ${byDay[d].length} أوردر</strong>
          <button class="secondary" onclick="document.getElementById('day-${idx}').style.display = document.getElementById('day-${idx}').style.display==='none' ? 'block' : 'none'; this.textContent = this.textContent.includes('عرض') ? 'إخفاء التفاصيل ▲' : 'عرض التفاصيل ▾'">عرض التفاصيل ▾</button>
        </div>
        <div id="day-${idx}" style="display:none;margin-top:10px">
          <table style="width:100%"><thead><tr><th>الأرضي</th><th>السيريال اللي ركب</th><th>العميل</th></tr></thead>
          <tbody>${byDay[d].map(a=>`<tr><td>${a.customer_phone || a.landline || a.phone || '—'}</td><td>${a.serial || a.device_serial || '—'}</td><td>${a.customer_name || ''}</td></tr>`).join('')}</tbody></table>
        </div>
      </div>`).join('') : '<p>لسه مفيش شغل متأرشف ليك</p>'}
    </div>`;
  });
  return;
}
  const draw = ()=>{
    let rows = all;
    let dateFilter = archivePageDate;
    if(dateFilter && dateFilter !== "__all"){
      rows = rows.filter(a => (a.archive_date || fmtDate(a.created_at)) === dateFilter);
    }
    let done = rows.filter(r => r.status === "تم التسليم").length;
    let updated = rows.filter(r => r.comment && r.comment.trim() !== "" && r.status !== "تم التسليم").length;
    let empty = rows.filter(r => !r.serial || r.serial === "لسه" || !r.status || r.status === "جديد").length;
    let filtered = [...rows];
    if(archivePageStatus === "done") filtered = filtered.filter(r=>r.status==="تم التسليم");
    if(archivePageStatus === "updated") filtered = filtered.filter(r=>r.comment && r.comment.trim() !== "" && r.status !== "تم التسليم");
    if(archivePageStatus === "empty") filtered = filtered.filter(r=>!r.serial || r.serial === "لسه" || !r.status || r.status === "جديد");
    if(archivePageStatus === "problem") filtered = filtered.filter(r=>["تأجيل","لم يتم الرد","رفض الزيارة"].includes(r.status));
    if(archivePageSearch){
      let q = archivePageSearch.toLowerCase();
      filtered = filtered.filter(r=> (String(r.customer_name||"")+" "+String(r.order||"")+" "+String(r.serial||"")+" "+getJobTech(r)+" "+String(r.landline||"")+" "+String(r.mobile||"")).toLowerCase().includes(q));
    }
    window._archivePageRows = filtered;
    const html = `
    <div class="panel">
      <h2>تقفيل اليوم - أرشيف الشغل</h2>
      <p>لما تقفل اليوم، الشغل بيتنقل هنا بكل حاجة: الصور، السيريال، الكومنت، Up/Down، المستلم. وبيتمسح من المهام بس عشان تاني يوم يبدأ فاضي. الأرشيف نفسه مش بيتمسح.</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin:10px 0">
        <input id="archiveCloseDate" type="text" value="${miskEscape(archivePageDate === "__all" ? todayStr() : archivePageDate)}" style="flex:1;min-width:140px;padding:10px" placeholder="DD-MM-YYYY">
        <button onclick="archiveJobs(document.getElementById('archiveCloseDate').value, false); setTimeout(()=>renderArchivePage(), 500)" style="flex:1;min-width:180px;padding:12px;border-radius:10px;border:0;background:#111;color:#fff;font-weight:800;cursor:pointer">أرشف وقفل شغل اليوم - الكل</button>
        <button onclick="archiveJobs(document.getElementById('archiveCloseDate').value, true); setTimeout(()=>renderArchivePage(), 500)" style="flex:1;min-width:180px;padding:12px;border-radius:10px;border:0;background:#16a34a;color:#fff;font-weight:800;cursor:pointer">أرشف اللي اتسلم بس</button>
      </div>
      <p style="font-size:12px;color:#666">تأكيد: لو اليوم ده اتأرشف قبل كده، النظام هيقولك ومش هيأرشف مرتين.</p>
    </div>
    <div class="panel">
      <h2>تصفح الأرشيف - ${filtered.length} تيكت</h2>
      <div class="inv-metrics">
        <div class="inv-metric"><strong>${rows.length}</strong><small>إجمالي اليوم</small></div>
        <div class="inv-metric"><strong>${done}</strong><small>تم التسليم</small></div>
        <div class="inv-metric"><strong>${updated}</strong><small>عليه أبديت</small></div>
        <div class="inv-metric"><strong>${empty}</strong><small>فاضي</small></div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin:12px 0">
        <select id="archivePageDateSel" style="padding:10px;flex:1;min-width:140px"><option value="__all" ${archivePageDate==="__all"?"selected":""}>كل الأيام (${all.length})</option>${dates.map(d=>`<option value="${d}" ${d===archivePageDate?"selected":""}>${d} (${all.filter(a=>(a.archive_date||fmtDate(a.created_at))===d).length})</option>`).join('')}</select>
        <input id="archivePageSearchInput" placeholder="ابحث باسم العميل أو الأوردر أو السيريال أو الفني" style="flex:2;min-width:200px;padding:10px" value="${miskEscape(archivePageSearch)}">
        <select id="archivePageStatusSel" style="padding:10px"><option value="all" ${archivePageStatus==="all"?"selected":""}>كل الحالات</option><option value="done" ${archivePageStatus==="done"?"selected":""}>تم التسليم بس</option><option value="updated" ${archivePageStatus==="updated"?"selected":""}>عليه أبديت</option><option value="problem" ${archivePageStatus==="problem"?"selected":""}>مشاكل - تأجيل / لم يتم الرد / رفض</option><option value="empty" ${archivePageStatus==="empty"?"selected":""}>فاضي</option></select>
        <button onclick="exportArchive('all')" style="padding:10px 14px;border-radius:10px;border:0;background:#111;color:#fff;font-weight:800;cursor:pointer">تحميل إكسيل</button>
      </div>
      <div id="archivePageList">${filtered.length ? filtered.map((r,idx)=>{
        let photos = [r.photo1,r.photo2,r.photo3].filter(Boolean);
        return `<div style="border:1px solid #eee;border-radius:12px;padding:12px;margin-bottom:10px">
          <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap"><b>${miskEscape(r.customer_name||"عميل")}</b><span class="status-badge">${miskEscape(r.status||"جديد")}</span></div>
          <p style="margin:8px 0 0;font-size:13px">الأوردر: <b>${miskEscape(r.order||"")}</b> | الأرضي: ${miskEscape(r.landline||"")} | الموبايل: ${miskEscape(r.mobile||"")} | الفني: <b>${miskEscape(getJobTech(r))}</b></p>
          <p style="margin:4px 0;font-size:13px">السيريال: <b>${miskEscape(r.serial||"لسه")}</b> | الجهاز: ${miskEscape(r.device||"")} | Up/Down: ${miskEscape(r.up_down||"-")} | المستلم: ${miskEscape(r.recipient||"-")} | تاريخ الأرشيف: ${miskEscape(r.archive_date||"")}</p>
          ${r.comment ? `<p style="margin:4px 0;font-size:13px;background:#f8f9fa;padding:8px;border-radius:8px">الكومنت: ${miskEscape(r.comment)}</p>` : ""}
          ${photos.length ? `<div style="display:flex;gap:6px;margin-top:8px">${photos.map(p=>`<img src="${p}" onclick="window.open('${p}','_blank')" style="width:80px;height:80px;object-fit:cover;border-radius:8px;cursor:pointer;border:1px solid #ddd">`).join("")}</div>` : ""}
          <button onclick="shareArchiveTicketFromPage(${idx})" style="margin-top:8px;background:#25D366;color:#fff;border:0;padding:8px 14px;border-radius:8px;cursor:pointer;font-weight:700">شير التيكت بالصور</button>
        </div>`;
      }).join('') : '<p style="text-align:center;color:#999">مفيش شغل في اليوم ده / بالفلتر ده</p>'}</div>
    </div>`;
    boxes.forEach(box=>{ box.innerHTML = html; box.classList.remove("hidden"); box.removeAttribute("hidden"); box.style.display = "block"; });
    let ds = document.getElementById("archivePageDateSel");
    if(ds) ds.onchange = ()=>{ archivePageDate = ds.value; draw(); };
    let ss = document.getElementById("archivePageStatusSel");
    if(ss) ss.onchange = ()=>{ archivePageStatus = ss.value; draw(); };
    let si = document.getElementById("archivePageSearchInput");
    if(si) si.oninput = ()=>{ archivePageSearch = si.value; draw(); };
  };
  draw();
}
async function shareArchiveTicketFromPage(idx){
  let rows = window._archivePageRows || [];
  let r = rows[idx]; if(!r) return;
  let txt = `تيكت - ${r.customer_name||""}\nالأوردر: ${r.order||""}\nالأرضي: ${r.landline||""}\nالموبايل: ${r.mobile||""}\nالفني: ${getJobTech(r)}\nالسيريال: ${r.serial||"لسه"}\nالحالة: ${r.status||"جديد"}\nالكومنت: ${r.comment||""}\nالتاريخ: ${r.archive_date||""}\n\nالصور:\n${[r.photo1,r.photo2,r.photo3].filter(Boolean).join("\n")}`;
  let photos = [r.photo1,r.photo2,r.photo3].filter(Boolean);
  try{
    if(navigator.share && photos.length){
      let files = [];
      for(let u of photos){
        try{ let res = await fetch(u); let blob = await res.blob(); files.push(new File([blob], "photo.jpg", {type: blob.type||"image/jpeg"})); }catch(e){}
      }
      if(files.length && navigator.canShare && navigator.canShare({files})){ await navigator.share({title: "تيكت "+r.order, text: txt, files}); return; }
    }
    if(navigator.share){ await navigator.share({title: "تيكت "+r.order, text: txt}); return; }
  }catch(e){}
  try{ await navigator.clipboard.writeText(txt); alert("اتنسخ التيكت بالصور - الصقه في الواتساب"); }
  catch(e){ prompt("انسخ التيكت:", txt); }
}
/* ===== حفظ آخر صفحة: dashboard.js هو المسؤول، هنا بنسمع الكليك بس ===== */
document.addEventListener("click", (e)=>{
  let t = e.target.closest("button, div, a, li");
  if(!t) return;
  let txt = (t.innerText||"").trim();
  if(txt === "المخزن") saveLastPage("warehouse");
  else if(txt === "نظرة عامة" || txt.includes("Overview")) saveLastPage("overview");
  else if(txt.includes("المهام") || txt.includes("الشغل")) saveLastPage("jobs");
});
