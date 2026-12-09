/* operations.js - MISK IT - نسخة نظيفة v5 - تعديل جذري - الأرشفة بتاريخ الأوردر نفسه - إصلاح فصل الأرشيف عن المهام */
let autoOn = true;
let silentSec = 30;
const SUPABASE_URL = "https://wpbjdxjozibqcoyrmxlc.supabase.co";
const SUPABASE_KEY = "sb_publishable_EpBDoKSZQ6OMZA3wHKd8vg_9_ocCNnm";
const supabaseClient = window.supabase?.createClient(SUPABASE_URL, SUPABASE_KEY);
const BUCKET = "job_photos";
const TABLE = "jobs";
const ARCHIVE_TABLE = "jobs_archive";
const WAREHOUSE_TABLE = "warehouse";
let userObj = null, allJobs = [], allWarehouse = [], archivedJobs = [];
let searchQ = "", activeFilter = "all", currentDetailId = null, currentPhotoSlot = null;
let currentStatusJobId = null, currentStatusCustomer = "", photoRot = 0;
let visibleCount = 10, currentUpDownJobId = null, currentRecipientJobId = null;
let recipientMap = {}, upDownMap = {};
let cachedTechNames = [];
let jobsRequest = null, warehouseRequest = null;
let _autoLoginDone = false;
let archivePageDate = "", archivePageSearch = "", archivePageStatus = "all";

const miskEscape = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function norm(s){ return String(s||"").trim().toLowerCase().replace(/[\u064B-\u0652]/g,"").replace(/أ|إ|آ/g,"ا").replace(/ة/g,"ه").replace(/ى/g,"ي").replace(/\s+/g," ") }
function normTechKey(name){ return norm(name).replace(/[^a-z0-9\u0600-\u06FF]/g,"") }
function cleanSerial(s){ return String(s||"").trim().toUpperCase().replace(/[^A-Z0-9]/g,"") }
function fmtDate(d){ const x=new Date(d); if(isNaN(x)) return ""; return String(x.getDate()).padStart(2,"0")+"-"+String(x.getMonth()+1).padStart(2,"0")+"-"+x.getFullYear() }
function todayStr(){ return fmtDate(new Date()) }
function isoToDisplay(iso){ if(!iso) return ""; let m = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})$/); if(m) return m[3]+"-"+m[2]+"-"+m[1]; return parseSheetDate(iso); }
function parseSheetDate(v){ if(!v) return ""; if(typeof v==="number"){ const d=new Date(Math.round((v-25569)*86400*1000)); return fmtDate(d) } let s=String(v).trim(); if(/^\d{4}-\d{2}-\d{2}$/.test(s)){ let p=s.split("-"); return p[2]+"-"+p[1]+"-"+p[0] } let m=s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})$/); if(m){ let y=+m[3]; if(y<100) y+=2000; return String(m[1]).padStart(2,"0")+"-"+String(m[2]).padStart(2,"0")+"-"+y } let d=new Date(s); if(!isNaN(d)) return fmtDate(d); return s; }
function daysBetween(dateStr){ if(!dateStr) return 9999; let p=String(dateStr).split("-"); if(p.length!==3) return 9999; let d=new Date(+p[2], +p[1]-1, +p[0]); if(isNaN(d)) return 9999; return Math.floor((new Date().setHours(0,0,0,0)-d.getTime())/86400000); }
function getVal(id){ return (document.getElementById(id)?.value || "").trim() }
function techDisplayName(t){ return (t.name || t.username || "").trim() }
function getJobTech(j){ return (j.tech || j.tech_name || j.Tech || "").trim() }
function getRoleFromDb(t){ let r = String(t.role||"").trim().toLowerCase(); if(r==="super_admin"||r==="superadmin"||r==="super admin") return "super_admin"; if(r==="admin") return "admin"; if(r==="tech"||r==="technician") return "tech"; let n = norm(t.name||"")+" "+norm(t.username||""); if(n.includes("admin")||n.includes("ادمن")) return "admin"; return "tech"; }
function saveLogin(u){ try{ localStorage.setItem('misk_user', JSON.stringify(u)); }catch(e){} try{ sessionStorage.setItem('misk_user', JSON.stringify(u)); }catch(e){} try{ document.cookie = "misk_user="+encodeURIComponent(JSON.stringify(u))+"; path=/; max-age=2592000"; }catch(e){} }
function readSavedLogin(){ try{ let v=localStorage.getItem('misk_user'); if(v) return v; }catch(e){} try{ let v=sessionStorage.getItem('misk_user'); if(v) return v; }catch(e){} try{ let m=document.cookie.match(/(?:^|; )misk_user=([^;]*)/); if(m) return decodeURIComponent(m[1]); }catch(e){} return null; }
function clearSavedLogin(){ try{ localStorage.removeItem('misk_user'); }catch(e){} try{ sessionStorage.removeItem('misk_user'); }catch(e){} try{ document.cookie="misk_user=; path=/; max-age=0"; }catch(e){} }
function saveLastPage(p){ try{ localStorage.setItem("misk_last_page", p); }catch(e){} }
function isDeliveredWarehouse(w){ return String(w.customer_phone||"").trim() !== "" || String(w.date_install||"").trim() !== "" || String(w.status||"").trim() === "تم التسليم"; }

/* تحميل */
async function getAllJobs(){ let all = [], from = 0; while(true){ let r = await supabaseClient.from(TABLE).select("*").order("created_at",{ascending:false}).order("id",{ascending:false}).range(from, from + 999); if(r.error) throw r.error; let data = r.data || []; all = all.concat(data); if(data.length < 1000) break; from += 1000; } return all; }
function myJobsBase(){ if(!userObj) return []; if(userObj.isAdmin) return [...allJobs]; return allJobs.filter(j=> normTechKey(getJobTech(j))===normTechKey(userObj.name)); }
async function insertJobSafe(payload){ let r1 = await supabaseClient.from(TABLE).insert(payload); if(!r1.error) return r1; let p2 = {...payload}; delete p2.tech_name; let r2 = await supabaseClient.from(TABLE).insert(p2); if(!r2.error) return r2; let p3 = {...payload}; delete p3.tech; return await supabaseClient.from(TABLE).insert(p3); }

/* دخول */
async function login(e){ if(e) e.preventDefault(); if(!supabaseClient){ document.getElementById("loginMsg").textContent="تعذر تحميل خدمة الاتصال."; return false; } let u = document.getElementById('user').value.trim().toLowerCase(); let p = document.getElementById('pass').value.trim(); let msgEl = document.getElementById('loginMsg'); if(msgEl) msgEl.innerText = 'جاري...'; try{ let res = await supabaseClient.from('technicians').select('*').or(`username.eq.${u},phone.eq.${u},name.eq.${u}`).limit(5); if(res.error) throw res.error; let inputClean = u.replace(/[\s_]+/g,''); let found = (res.data||[]).find(t => { let userInDb = String(t.username||'').trim().toLowerCase(); let nameInDb = String(t.name||'').trim().toLowerCase().replace(/[\s_]+/g,''); let phoneInDb = String(t.phone||'').trim(); let passInDb = String(t.password||'').trim(); return (userInDb===u || nameInDb===inputClean || userInDb.replace(/[\s_]+/g,'')===inputClean || phoneInDb===u) && passInDb===p; }); if(!found){ let res2 = await supabaseClient.from('technicians').select('*').limit(200); found = (res2.data||[]).find(t => String(t.name||'').trim().toLowerCase().replace(/[\s_]+/g,'')===inputClean && String(t.password||'').trim()===p); } if(!found){ if(msgEl) msgEl.innerText = 'الاسم أو الباسورد غلط'; return false; } let display = techDisplayName(found); let role = getRoleFromDb(found); let isAdmin = (role==="admin"||role==="super_admin"); userObj = {id: found.id, username: found.username, name: display, role: role, isAdmin: isAdmin, isSuper: role==="super_admin"}; saveLogin(userObj); _autoLoginDone = true; afterLogin(userObj); }catch(err){ if(msgEl) msgEl.innerText = 'خطأ: ' + err.message; } return false; }
function afterLogin(u){ if(window.__afterLoginDone) return; if(u) userObj = u; if(!userObj) return; window.__afterLoginDone = true; _autoLoginDone = true; document.documentElement.setAttribute('data-auth','app'); let aa = document.getElementById("adminAdd"); if(aa) aa.classList.toggle("hidden", !userObj.isAdmin);let addBox = document.getElementById("addJobBox"); if(addBox) addBox.classList.toggle("hidden", !userObj.isAdmin); let sdb = document.getElementById("superDeleteBox"); if(sdb) sdb.style.display = userObj.role==='super_admin' ? "block" : "none"; let up = document.getElementById("jobsUploadPanel"); if(up) up.style.display = userObj.isAdmin ? "block" : "none"; if(userObj.isAdmin){ loadTechNames(); loadTechCount(); } loadJobs(); loadWarehouse(); loadArchive(); let savedPage = localStorage.getItem("misk_last_page") || "overview"; if(savedPage === "inventory") savedPage = "warehouse"; window.MiskDashboard?.show(savedPage); let pm = document.getElementById("passModal"); if(pm && !localStorage.getItem("misk_pass_changed_"+userObj.username) && !window.__isAutoLogin){ pm.style.display = "flex"; } loadFollowerPhone(); }
function tryAutoLogin(){ if(_autoLoginDone || userObj) return false; let saved = readSavedLogin(); if(!saved) return false; try{ userObj = JSON.parse(saved); saveLogin(userObj); window.__isAutoLogin = true; afterLogin(userObj); return true; }catch(e){ clearSavedLogin(); return false; } }
function initAutoLogin(){ if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", ()=>{ setTimeout(tryAutoLogin, 300); }); else setTimeout(tryAutoLogin, 300); }
initAutoLogin();
function logout(){ clearSavedLogin(); window.__afterLoginDone = false; document.documentElement.setAttribute('data-auth','login'); _autoLoginDone = true; userObj = null; try{ Object.keys(localStorage).forEach(k=>{ if(k.startsWith("misk_") && k!=="misk_last_page") localStorage.removeItem(k); }); }catch(e){} try{ sessionStorage.clear(); }catch(e){} location.reload(); }
async function doChangePass(){ let np=document.getElementById("newPassInput").value.trim(); if(!np) return alert("اكتب الباسورد الجديد"); let {error} = await supabaseClient.from("technicians").update({password:np}).eq("id", userObj.id); if(error) return alert("خطأ: "+error.message); localStorage.setItem("misk_pass_changed_"+userObj.username,"1"); closePassModal(); alert("تم تغيير الباسورد"); }
function closePassModal(){ let m=document.getElementById("passModal"); if(m) m.style.display="none" }

/* المخزن - تحميل */
function myWarehouse(){ if(!userObj) return []; if(userObj.isAdmin) return allWarehouse; return allWarehouse.filter(w=> normTechKey(w.tech)===normTechKey(userObj.name) && !isDeliveredWarehouse(w)); }
  function renderWarehouse(){ let mine=myWarehouse(); let delivered=allWarehouse.filter(w=> isDeliveredWarehouse(w)); let el=document.getElementById("warehouseSummary"); if(el) el.innerText = userObj?.isAdmin ? `إجمالي المخزن: ${allWarehouse.length} - في العهدة: ${allWarehouse.length-delivered.length} - متسلم: ${delivered.length}` : `عهدتك: ${mine.length} جهاز`; let old=mine.filter(w=> daysBetween(w.date_received||w.date||"")>=60); let box=document.getElementById("stockAlerts"); if(box){ box.innerHTML = old.length ? `<div style="background:linear-gradient(135deg,#0f0c29 0%,#302b63 45%,#24243e 70%,#6a1b9a 100%);background-image:radial-gradient(circle at 20% 20%,rgba(255,255,255,.35),transparent 40%),radial-gradient(circle at 85% 10%,rgba(255,0,200,.45),transparent 45%),radial-gradient(circle at 80% 90%,rgba(0,200,255,.45),transparent 45%),linear-gradient(135deg,#0f0c29,#302b63,#6a1b9a);border:1px solid rgba(255,255,255,.35);margin:0 12px 12px;border-radius:16px;padding:12px 14px;color:#fff;box-shadow:0 8px 25px rgba(0,0,0,.35)"><h3 style="margin:0 0 8px;font-size:14px;color:#fff;text-shadow:0 0 10px rgba(255,255,255,.7)">جرد - أجهزة بقالها 60 يوم (${old.length})</h3><div style="max-height:110px;overflow-y:auto;padding-right:4px">`+old.map(w=>`<div style="font-size:12.5px;line-height:2;color:#fff;border-bottom:1px solid rgba(255,255,255,.15)">سيريال <b>${miskEscape(w.serial)}</b> - ${miskEscape(w.date_received||w.date||"")} - الفني: ${miskEscape(w.tech||"")}</div>`).join("")+`</div></div>` : ""; } let prev=document.getElementById("warehousePreview"); if(prev) prev.innerHTML=mine.slice(0,5).map(w=>`<div style="font-size:12px;line-height:2">${miskEscape(w.serial)} - ${miskEscape(w.model||"")} - ${miskEscape(w.tech||"")}</div>`).join(""); renderInventoryPage(); }
function downloadWarehouseExcel(){ if(!allWarehouse.length) return alert("مفيش داتا في المخزن"); let rows = allWarehouse.map(w=>({ السيريال: w.serial||"", الفني: w.tech||"", الموديل: w.model||"", المحافظة: w.province||"", الحالة: isDeliveredWarehouse(w) ? "تم تركيبه" : "لم يتم تركيبه", اسم_العميل: w.customer_name||"", رقم_العميل: w.customer_phone||"", تاريخ_الاستلام: w.date_received||"", تاريخ_التركيب: w.date_install||"" })); let ws=XLSX.utils.json_to_sheet(rows); let wb=XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, "المخزن"); XLSX.writeFile(wb, `المخزن-${todayStr()}.xlsx`); }
function getWarehouseCol(row, names){ if(Array.isArray(row)) return ""; for(let n of names){ if(row[n]!==undefined && row[n]!=="") return row[n]; } for(let k of Object.keys(row||{})){ let kl=String(k).toLowerCase(); for(let n of names){ if(kl.includes(String(n).toLowerCase())) return row[k]; } } return ""; }
function parseWarehouseRowsFromSheet(wb, fileName){ let fileProv = (fileName||"").replace(/\.xlsx?|\.csv/gi,"").trim(); let rowsMap = new Map(); wb.SheetNames.forEach(sn=>{ let ws=wb.Sheets[sn]; let arr=XLSX.utils.sheet_to_json(ws,{header:1,defval:""}); if(!arr.length) return; let header = arr[0].map(h=> String(h||"").trim().toLowerCase()); let hasHeader = header.some(h=> h.includes("serial") || h.includes("سيريال") || h.includes("sn") || h.includes("الفني") || h.includes("tech")); let prov = (/^sheet\d*$/i.test(sn) || sn==="Sheet1") ? fileProv : sn; arr.forEach((r,i)=>{ if(i===0) return; let serial="", dateR="", dateI="", phone="", model="", tech="", comment=""; if(hasHeader){ let obj={}; arr[0].forEach((h,idx)=>{ obj[String(h||"").trim()] = r[idx]; }); serial = cleanSerial(getWarehouseCol(obj, ["serial","Serial","السيريال","سيريال","Serial Number","SN","sn"])); model = String(getWarehouseCol(obj, ["model","Model","الموديل","موديل","الجهاز","device"])||"").trim(); tech = String(getWarehouseCol(obj, ["tech","Tech","الفني","اسم الفني","technician"])||"").trim(); prov = String(getWarehouseCol(obj, ["province","branch","Branch","الفرع","المحافظة","governorate"])||prov).trim(); dateR = parseSheetDate(getWarehouseCol(obj, ["date_received","date","تاريخ الاستلام","تاريخ","dateReceived"])); dateI = parseSheetDate(getWarehouseCol(obj, ["date_install","تاريخ التركيب","تاريخ التسليم"])); phone = String(getWarehouseCol(obj, ["customer_phone","phone","رقم العميل","الأرضي"])||"").trim(); comment = String(getWarehouseCol(obj, ["comment","ملاحظات","notes","note"])||"").trim(); } else { serial = cleanSerial(r[2]); if(!serial) return; dateR = parseSheetDate(r[1]); dateI = parseSheetDate(r[3]); phone = String(r[4]||"").trim(); model = String(r[5]||"").trim(); tech = String(r[6]||"").trim(); comment = String(r[7]||"").trim(); } if(!serial) return; rowsMap.set(serial, { sn:String(r[0]||""), date_received:dateR||todayStr(), serial, date_install:dateI, customer_phone:phone, model, tech, comment, province:prov, status: dateI ? "تم التسليم" : "في العهدة" }); }); }); return [...rowsMap.values()]; }
async function registerDeliveredInWarehouse(job, serial){
  if(!serial) return false;
  let clean = cleanSerial(serial);
  let {data:ex, error:selErr} = await supabaseClient.from(WAREHOUSE_TABLE).select("*").eq("serial", clean).maybeSingle();
  if(selErr){ alert("الأوردر اتحفظ، بس المخزون متحذثش! خطأ: " + selErr.message); return false; }
  if(!ex){
    let {data:bySn} = await supabaseClient.from(WAREHOUSE_TABLE).select("*").eq("sn", clean).maybeSingle();
    if(bySn) ex = bySn;
  }
  if(!ex){
    alert("تنبيه: السيريال "+clean+" مش موجود في المخزون، فالأوردر اتحفظ بس المخزون متحدثش.");
    return false;
  }
  let payload = {
    customer_phone: job.landline || job.mobile || ex.customer_phone || "",
    date_install: ex.date_install || todayStr(),
    status: "تم التسليم",
    comment: (ex.comment||"") + " | تم التسليم يوم " + todayStr() + " - أوردر " + (job.order||"") + " - عميل: " + (job.customer_name||"")
  };
  let {error} = await supabaseClient.from(WAREHOUSE_TABLE).update(payload).eq("id", ex.id);
  if(error){
    alert("الأوردر اتحفظ، بس المخزون متحذثش! خطأ: " + error.message);
    console.log("warehouse update error", error);
    return false;
  }
  let idx = allWarehouse.findIndex(w=> String(w.id)===String(ex.id));
  if(idx>=0) allWarehouse[idx] = {...allWarehouse[idx], ...payload};
  return true;
}
async function fixDeliveredWarehouse(){
  let deliveredJobs = [...(allJobs||[]), ...(archivedJobs||[])].filter(j=> j.status==="تم التسليم" && j.serial);
  let fixed = 0, notFound = 0;
  for(let j of deliveredJobs){
    let clean = cleanSerial(j.serial);
    let ex = (allWarehouse||[]).find(w=> cleanSerial(w.serial)===clean);
    if(!ex){
      let {data} = await supabaseClient.from(WAREHOUSE_TABLE).select("*").eq("serial", clean).maybeSingle();
      ex = data || null;
    }
    if(!ex){ notFound++; continue; }
    if(isDeliveredWarehouse(ex)) continue;
    let {error} = await supabaseClient.from(WAREHOUSE_TABLE).update({
      customer_phone: j.landline || j.mobile || ex.customer_phone || "",
      date_install: j.delivered_date || ex.date_install || todayStr(),
      status: "تم التسليم",
      comment: (ex.comment||"") + " | تم التسليم - أوردر " + (j.order||"") + " - عميل: " + (j.customer_name||"")
    }).eq("id", ex.id);
    if(!error) fixed++;
  }
  alert("خلصت - اتصلح " + fixed + " جهاز، و " + notFound + " مش موجود في المخزون");
  await refreshAfterAction();
  return fixed;
}
/* المهام */
function loadJobs(){ if(jobsRequest) return jobsRequest; jobsRequest=(async()=>{ try { let data = await getAllJobs(); data.sort((a,b)=> new Date(b.created_at)-new Date(a.created_at)); allJobs=data||[]; renderJobs(); window.MiskDashboard?.refresh("jobs"); } catch(error) { window.MiskDashboard?.error("تعذر تحديث المهام", "jobs"); } })().finally(()=>{jobsRequest=null;}); return jobsRequest; }
async function loadTechNames(){ let {data}=await supabaseClient.from("technicians").select("*").order("name"); cachedTechNames=(data||[]).filter(t=> getRoleFromDb(t)==="tech").map(t=>techDisplayName(t)).filter(n=> n); let sel=document.getElementById("a_tech"); if(sel){sel.replaceChildren(new Option('اختر اسم الفني',''),...cachedTechNames.map(n=>new Option(n,n)));} }
async function loadTechCount(){ let {data}=await supabaseClient.from("technicians").select("username,name,role"); let el=document.getElementById("techCount"); if(el) el.innerText=(data||[]).length; const list=document.getElementById('techList'); if(list){list.replaceChildren();for(const t of data||[]){const button=document.createElement('button');button.type='button';button.className='tech-chip';button.textContent=techDisplayName(t)+' - '+getRoleFromDb(t);button.addEventListener('click',()=>openTechDetail(encodeURIComponent(techDisplayName(t))));list.append(button);}} }
function onSearch(){ searchQ=document.getElementById("searchInput").value; renderJobs() }
function filterByCircle(f){ activeFilter=f; visibleCount=10; renderJobs() }
function renderJobs(){ let list=document.getElementById("jobsList"); if(!list) return; let mine=myJobsBase(); let jobs=[...mine]; if(window.techFilter){ jobs=jobs.filter(function(j){ return normTechKey(getJobTech(j))===normTechKey(window.techFilter); }); } if(activeFilter==="done") jobs=jobs.filter(j=>j.status==="تم التسليم"); if(activeFilter==="pending") jobs=jobs.filter(j=>j.status!=="تم التسليم" && !["تأجيل","لم يتم الرد","رفض الزيارة"].includes(j.status)); if(activeFilter==="problem") jobs=jobs.filter(j=>["تأجيل","لم يتم الرد","رفض الزيارة"].includes(j.status)); if(searchQ) jobs=jobs.filter(j=> (j.customer_name+" "+j.serial+" "+j.order+" "+j.landline+" "+(j.code||"")).toLowerCase().includes(searchQ.toLowerCase())); let cD=document.getElementById("cDone"); if(cD) cD.innerText=mine.filter(j=>j.status==="تم التسليم").length; let cP=document.getElementById("cPending"); if(cP) cP.innerText=mine.filter(j=>j.status!=="تم التسليم" && !["تأجيل","لم يتم الرد","رفض الزيارة"].includes(j.status)).length; let cPr=document.getElementById("cProblem"); if(cPr) cPr.innerText=mine.filter(j=>["تأجيل","لم يتم الرد","رفض الزيارة"].includes(j.status)).length; let show=jobs.slice(0, visibleCount); list.replaceChildren(); for(const j of show){ const card=document.createElement('article'); card.className='job'; card.style.cursor='pointer'; card.addEventListener('click',()=>openDetails(j.id)); const button=document.createElement('button'); button.type='button'; button.className='job-open'; button.style.width='100%'; button.style.textAlign='right'; button.style.cursor='pointer'; button.textContent=`${j.customer_name||'عميل غير محدد'} · ${j.order||'—'}`; button.addEventListener('click',(e)=>{ e.stopPropagation(); openDetails(j.id); }); card.append(button); const meta=document.createElement('div'); meta.className='meta'; meta.textContent=`الكود: ${j.code||'—'}\nالعنوان: ${j.address||'—'}\nالأرضي: ${j.landline||'—'} | الموبايل: ${j.mobile||'—'}\nالفني: ${getJobTech(j)||'غير مسند'} | الجهاز: ${j.device||'—'}\nالسيريال: ${j.serial||'غير مسجل'}\n${j.comment||''}`; card.append(meta); const badge=document.createElement('span'); badge.className='badge'; badge.textContent=j.status||'جديد'; card.append(badge); if(userObj&&userObj.isAdmin){ const transferBtn=document.createElement('button'); transferBtn.type='button'; transferBtn.textContent='🔀 نقل الأوردر'; transferBtn.style.cssText='display:block;width:100%;margin-top:8px;padding:8px;background:#2563eb;color:#fff;border:0;border-radius:8px;cursor:pointer'; transferBtn.addEventListener('click',(e)=>{ e.stopPropagation(); window._currentTechJobs=[j]; openTransferModal(getJobTech(j)); }); card.append(transferBtn); } list.append(card); } if(!show.length){ const message=document.createElement('p'); message.className='empty-state'; message.textContent='لا توجد مهام مطابقة'; list.append(message); } let w=document.getElementById("loadMoreWrap"); if(w) w.innerHTML= jobs.length>visibleCount ? `<button class="btn" onclick="visibleCount+=20;renderJobs()">عرض المزيد (${jobs.length-visibleCount} باقي)</button>` : ""; }
/* نقل الأوردر - للأدمن بس */
function openTransferModal(fromTech){
  closeTransferModal();
  let techs = cachedTechNames && cachedTechNames.length ? cachedTechNames : [...new Set(allJobs.map(j=>getJobTech(j)).filter(Boolean))];
  let m=document.createElement('div'); m.id='transferModal';
  m.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:9999;display:flex;align-items:center;justify-content:center;padding:12px';
  m.innerHTML=`<div style="background:#fff;color:#111;width:100%;max-width:420px;border-radius:14px;padding:18px"><div style="display:flex;justify-content:space-between;align-items:center"><h3 style="margin:0;color:#111">🔀 نقل الأوردر</h3><button onclick="closeTransferModal()" style="background:#ff4757;color:#fff;border:0;border-radius:8px;padding:6px 12px">X</button></div><p style="color:#111">من: <b>${miskEscape(fromTech||'')}</b> - عدد الأوردرات: <b>${(window._currentTechJobs||[]).length}</b></p><label style="color:#111;display:block;margin-bottom:4px">انقل إلى فني:</label><select id="transferToTech" style="width:100%;padding:10px;margin:8px 0;background:#fff;color:#111;border:1px solid #ccc;border-radius:8px"><option value="">اختر الفني</option>${techs.map(t=>`<option value="${miskEscape(t)}">${miskEscape(t)}</option>`).join('')}</select><button onclick="confirmTransferJobs()" style="width:100%;background:#2563eb;color:#fff;border:0;padding:12px;border-radius:10px;font-weight:800">تأكيد النقل</button></div>`;
  document.body.appendChild(m);
}
function closeTransferModal(){ document.getElementById('transferModal')?.remove(); }
async function confirmTransferJobs(){
  let toTech=(document.getElementById('transferToTech')?.value||'').trim();
  if(!toTech) return alert('اختر الفني اللي هتنقله ليه');
  let jobs=window._currentTechJobs||[];
  if(!jobs.length) return alert('مفيش أوردرات');
  if(!confirm(`هتنقل ${jobs.length} أوردر إلى ${toTech}؟`)) return;
  for(let j of jobs){
    let {error}=await supabaseClient.from(TABLE).update({tech:toTech, tech_name:toTech}).eq('id', j.id);
    if(error){ alert('خطأ: '+error.message); return; }
    j.tech=toTech; j.tech_name=toTech;
  }
  closeTransferModal(); alert('تم النقل إلى '+toTech); await refreshAfterAction();
}
/* إصلاح جذري: showTab - الأرشيف له صفحة لوحده، مش تحت المهام */
async function showTab(tab, el){ saveLastPage(tab); if(tab==="warehouse"){ if(window.MiskDashboard) return; } if(tab==="archive"){ saveLastPage("archive"); if(window.MiskDashboard?.show){ window.MiskDashboard.show("archive"); } await loadArchive(); renderArchivePage(); return; } if(tab==="pending") activeFilter="pending"; else if(tab==="problem") activeFilter="problem"; else if(tab==="all") activeFilter="all"; renderJobs(); }
function openDetails(id){ let j = allJobs.find(x => String(x.id) === String(id)) || archivedJobs.find(x => String(x.id) === String(id)); if(!j) return; currentDetailId = j.id; const det = document.getElementById("details"); if(!det) return; det.classList.remove("hidden"); det.style.display = "block"; document.body.classList.add("details-open"); document.getElementById("dTitle").innerText = j.customer_name || ""; document.getElementById("dCustomer").innerText = j.customer_name || ""; document.getElementById("dMeta").textContent = `العنوان: ${j.address || ""}\nالأوردر: ${j.order || ""}\nالأرضي: ${j.landline || ""}\nالموبايل: ${j.mobile || ""}\nالفني: ${getJobTech(j)}\nالجهاز: ${j.device || ""}\nالحالة: ${j.status || ""}`; document.getElementById("dComment").innerText = j.comment || ""; document.getElementById("dSerial").value = j.serial || ""; renderPhotos(j); document.getElementById("dUpDownBtn").innerText = j.up_down ? `Up / Down: ${j.up_down}` : "Up / Down *"; document.getElementById("dRecipientBtn").innerText = j.recipient ? `المستلم: ${j.recipient}` : "المستلم *"; if(window.__syncDetails) window.__syncDetails(); }
function closeDetails(){ let det=document.getElementById("details"); if(det){ det.classList.add("hidden"); det.style.display="none"; } document.body.classList.remove("details-open"); if(window.__syncDetails) window.__syncDetails(); }
 function renderPhotos(j){
  let box=document.getElementById("dPhotos");
  if(!box) return;
  let slots=["وش الجهاز","ضهر الجهاز","الايصال والبطاقة"];
  box.replaceChildren();
  slots.forEach((label,i)=>{
    const button=document.createElement('button');
    button.type='button';
    button.className='imgbox';
    button.setAttribute('aria-label',label);
    const key='photo'+(i+1);
    const altKey=['photo_front','photo_back','photo_receipt'][i];
    const url=String(j[key]|| j[altKey] ||'');
    if(/^https?:\/\//i.test(url)){
      const img=document.createElement('img');
      img.src=url; img.className='photoThumb'; img.alt=label; img.loading='lazy';
      button.append(img);
      button.addEventListener('click',()=>showPhoto(url));

      // زرار تعديل - صغير فوق
      let editBtn=document.createElement('button');
      editBtn.type='button'; editBtn.textContent='✏️ تعديل';
      editBtn.className='miniPhotoBtn editBtn';
      editBtn.onclick=(e)=>{ e.stopPropagation(); openPhotoCam(i); };
      button.append(editBtn);

      // زرار مسح - صغير فوق
      let delBtn=document.createElement('button');
      delBtn.type='button'; delBtn.textContent='🗑️ مسح';
      delBtn.className='miniPhotoBtn delBtn';
      delBtn.onclick=(e)=>{
        e.stopPropagation();
        if(!confirm('تمسح الصورة دي؟')) return;
        j[key]=""; j[altKey]="";
        renderPhotos(j);
      };
      button.append(delBtn);

    } else {
      button.textContent='إضافة صورة: '+label;
      button.addEventListener('click',()=>openPhotoCam(i));
    }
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
function chooseRecipient(v){ if(v==="الرجوع"){ document.getElementById("recipientModal").style.display="none"; return } recipientMap[currentRecipientJobId]=v; document.getElementById("recipientModal").style.display="none"; let j=allJobs.find(x=>String(x.id)===String(currentRecipientJobId)); if(j) j.recipient=v; document.getElementById("dRecipientBtn").innerText=`المستلم: ${v}`; alert("المستلم: "+v); }
function clearRecipientChoice(){ delete recipientMap[currentRecipientJobId]; document.getElementById("recipientModal").style.display="none"; document.getElementById("dRecipientBtn").innerText="المستلم *"; alert("تم مسح المستلم") }
function openStatusModal(id, cust){ currentStatusJobId = id; currentStatusCustomer = cust || ""; document.getElementById("statusCustomer").innerText=cust; document.getElementById("selectedStatusLabel").innerText=""; document.getElementById("selectedStatusLabel").dataset.val=""; document.getElementById("statusComment").value=""; document.getElementById("statusModal").style.display="flex"; }
function closeStatusModal(){ document.getElementById("statusModal").style.display="none" }
function selectStatusOption(s){ document.getElementById("selectedStatusLabel").innerText="المختار: "+s; document.getElementById("selectedStatusLabel").dataset.val=s }
async function confirmStatus(){ let st=document.getElementById("selectedStatusLabel").dataset.val; let cm=document.getElementById("statusComment").value.trim(); if(!st) return alert("اختار الحالة الأول"); let j=allJobs.find(x=>String(x.id)===String(currentStatusJobId)); if(!j) return alert("المهمة مش موجودة"); let {error}=await supabaseClient.from(TABLE).update({status:st, comment:cm}).eq("id", j.id); if(error) return alert("خطأ: "+error.message); j.status=st; j.comment=cm; closeStatusModal(); closeDetails(); await refreshAfterAction(); alert("تم حفظ الحالة: "+st); }
async function isSerialInWarehouse(serial){ let clean = cleanSerial(serial); if(!clean) return false; if(allWarehouse.length && allWarehouse.some(w => cleanSerial(w.serial)===clean || cleanSerial(w.sn)===clean)) return true; const { data } = await supabaseClient.from(WAREHOUSE_TABLE).select('serial,sn').eq('serial', clean).maybeSingle(); if(data) return true; const { data: bySn } = await supabaseClient.from(WAREHOUSE_TABLE).select('serial,sn').eq('sn', clean).maybeSingle(); return !!bySn; }
async function saveSerial(id){
  let j=allJobs.find(x=>String(x.id)===String(id));
  if(!j) return;
  let serial=cleanSerial(document.getElementById("dSerial").value);
  if(!serial) return alert("اكتب السيريال الأول");
  if(!(await isSerialInWarehouse(serial))) return alert("السيريال ده مش موجود في المخزن!");
  let up=j.up_down||upDownMap[id];
  let rec=j.recipient||recipientMap[id];
  if(!up) return alert("اختار Up / Down الأول");
  if(!rec) return alert("اختار المستلم الأول");
  if(!j.photo1) return alert("صور وش الجهاز الأول");
  if(!j.photo2) return alert("صور ضهر الجهاز الأول");
  if(!j.photo3) return alert("صور الايصال والبطاقة الأول");
  let payload={serial, up_down:up, recipient:rec, status:"تم التسليم"};
  let r1=await supabaseClient.from(TABLE).update({...payload, delivered_at:new Date().toISOString(), delivered_date:todayStr()}).eq("id", id);
  if(r1.error){
    let r2=await supabaseClient.from(TABLE).update(payload).eq("id", id);
    if(r2.error) return alert("خطأ في الحفظ: "+r2.error.message);
  }
  Object.assign(j, payload);
  await registerDeliveredInWarehouse(j, serial);
  let photosLink = location.origin + location.pathname.replace(/[^\/]*$/, "") + "index.html?photos=" + encodeURIComponent(j.id);
  let p1 = j.photo1 || j.photo_front || "";
  let p2 = j.photo2 || j.photo_back || "";
  let p3 = j.photo3 || j.photo_receipt || "";
  let txt="تم التسليم ✅\n" + "الأرضي: "+(j.landline||j.order||"")+"\n" + "الموبايل: "+(j.mobile||"")+"\n" + "العميل: "+(j.customer_name||"")+"\n" + "السيريال: "+serial+"\n" + (up ? "الحالة: "+up+"\n" : "") + "المستلم: "+rec+"\n\n" + "صفحة الصور: " + photosLink;
  let phone=getFollowerPhone();
  if(!phone){ alert(txt); }
  else {
    let shared = false;
    try{
      let urls = [p1,p2,p3].filter(Boolean);
      let files = [];
      for(let i=0;i<urls.length;i++){
        try{
          let r = await fetch(urls[i]);
          let b = await r.blob();
          files.push(new File([b], "photo_"+(i+1)+".jpg", {type: b.type || "image/jpeg"}));
        }catch(e){}
      }
      if(files.length && navigator.share && navigator.canShare && navigator.canShare({files: files})){
        await navigator.share({text: txt, files: files});
        shared = true;
      }
    }catch(e){}
    if(!shared){
      let clean=String(phone).replace(/\D/g,"");
      if(clean.startsWith("0")) clean="20"+clean.slice(1);
      if(clean.length===10) clean="20"+clean;
      window.open("https://wa.me/"+clean+"?text="+encodeURIComponent(txt),"_blank");
      setTimeout(()=>{ alert("تم التسليم - اتسجل في المخزن"); }, 3000);
    }
  }
  closeDetails();
  await refreshAfterAction();
}
function sendToFollowerOnly(){ if(currentDetailId) saveSerial(currentDetailId); else alert("افتح التفاصيل الأول"); }
/* إضافة شغل */
 async function addJob(){ if(!userObj.isAdmin) return alert("الأدمن بس"); let techVal=getVal("a_tech"); let payload={ customer_name:getVal("a_customer"), landline:getVal("a_landline"), mobile:getVal("a_mobile"), code:getVal("a_code"), address:getVal("a_address"), order:getVal("a_order"), device:getVal("a_device"), tech:techVal, tech_name:techVal, status:"جديد", date:todayStr() }; if(!payload.customer_name||!payload.tech) return alert("اكتب اسم العميل واختار الفني"); if(!payload.order) return alert("اكتب رقم الأوردر"); let r = await insertJobSafe(payload); if(r.error){ let payload2 = { customer_name: payload.customer_name, address: payload.address, order: payload.order, landline: payload.landline, device: payload.device, tech: payload.tech, tech_name: payload.tech, status:"جديد", date:todayStr(), comment: "موبايل: "+payload.mobile+" | كود: "+payload.code }; let r2 = await insertJobSafe(payload2); if(r2.error){ alert("مش اتحفظ: "+r2.error.message); return; } } alert("تمت الإضافة"); ["a_customer","a_landline","a_mobile","a_code","a_address","a_order"].forEach(id=>{ let e=document.getElementById(id); if(e) e.value=""; }); activeFilter="pending"; visibleCount=10; await refreshAfterAction(); setTimeout(fixAddBox,100); } function fixAddBox(){ let ids=["a_customer","a_landline","a_mobile","a_code","a_address","a_order","a_device","a_tech"]; let inp=document.getElementById("a_customer"); if(!inp) return; let box=inp.parentElement; while(box && box!==document.body){ let has=ids.filter(id=>box.querySelector("#"+id)).length; if(has>=6) break; box=box.parentElement; } if(!box||box===document.body) return; box.style.maxHeight="180px"; box.style.overflowY="auto"; box.style.overflowX="hidden"; box.style.position="relative"; box.querySelectorAll("button").forEach(b=>{ if(b.textContent.includes("إضافة")){ b.style.position="sticky"; b.style.bottom="0"; b.style.zIndex="20"; } }); } setTimeout(fixAddBox,600);
/* رفع شيت الشغل */
function getJobsSheetDate(){ let inp = document.getElementById("jobsSheetDate")?.value; if(inp) return isoToDisplay(inp); return todayStr(); }
function getSheetCol(obj, names){ for(let n of names){ if(obj[n]!==undefined && String(obj[n]).trim()!=="") return String(obj[n]).trim(); } for(let k of Object.keys(obj||{})){ let kl = norm(k); for(let n of names){ if(kl.includes(norm(n))) return String(obj[k]).trim(); } } return ""; }
function parseJobsRows(wb){ let ws = wb.Sheets["Sheet1"] || wb.Sheets[wb.SheetNames[0]]; let arr = XLSX.utils.sheet_to_json(ws,{header:1,defval:""}); if(arr.length < 2) return []; let header = arr[0].map(h=> String(h||"").trim()); let hasHeader = header.some(h=> /عميل|customer|name|أوردر|order|tel|ارضي|فني|tech/i.test(h)); let out = []; for(let i=1;i<arr.length;i++){ let r = arr[i]; let obj = {}; if(hasHeader) header.forEach((h,idx)=>{ obj[h] = r[idx]; }); else obj = { _raw: r }; let customer, order, techVal, techPhone, mobile, address, device, code, comment, serial; if(hasHeader){ customer = getSheetCol(obj, ["العميل","اسم العميل","customer","customer_name","Name","الاسم"]); order = getSheetCol(obj, ["الأوردر","رقم الأوردر","order","Order","Tel","tel","الأرضي","landline"]); techVal = getSheetCol(obj, ["الفني","اسم الفني","tech","Technician","technician","الفنى"]); techPhone = getSheetCol(obj, ["تليفون الفني","رقم الفني","tech_phone","phone_tech"]); mobile = getSheetCol(obj, ["الموبايل","موبايل","mobile","المحمول","تليفون العميل"]); address = getSheetCol(obj, ["العنوان","address","Address"]); device = getSheetCol(obj, ["الجهاز","device","Device","ONU","ONT","نوع الجهاز"]); code = getSheetCol(obj, ["الكود","code","كود","كود كام"]); comment = getSheetCol(obj, ["ملاحظات","كومنت","comment","Notes","note"]); serial = getSheetCol(obj, ["السيريال","serial","Serial"]); } else { customer = String(r[3]||"").trim(); order = String(r[1]||"").trim(); techVal = String(r[16]||"").trim(); techPhone = String(r[17]||"").trim(); mobile = String(r[2]||"").trim(); address = String(r[10]||"").trim(); device = String(r[4]||"").trim(); code = String(r[7]||"").trim(); comment = String(r[14]||"").trim(); serial = String(r[13]||"").trim(); } if(!customer || !order) continue; if(customer==="Name") continue; out.push({ customer_name: customer, address, order, landline: order, mobile, device, code, tech: techVal, tech_name: techVal, tech_phone: techPhone, status:"جديد", comment, serial }); } return out; }
async function uploadSheetFast(){
  let files=document.getElementById("sheetInput").files;
  if(!files.length) return alert("اختار ملف الأول");
  if(!userObj?.isAdmin) return alert("الأدمن بس");
  let sheetDate = getJobsSheetDate();
  let fileName = files[0].name;
  let allToCheck = [];
  for(let f of files){
    let buf=await f.arrayBuffer();
    let wb=XLSX.read(buf,{type:"array"});
    allToCheck.push(...parseJobsRows(wb).map(x=> ({...x, date: sheetDate})));
  }
  if(!allToCheck.length) return alert("الشيت فاضي");
  let orders = [...new Set(allToCheck.map(x=> String(x.order)))].sort();
  let ordersHash = orders.join(",");
  let {data: byName} = await supabaseClient.from("sheet_uploads").select("*").eq("file_name", fileName).limit(1);
  if(byName && byName.length){ return alert(`⛔ ممنوع - الملف ده اترفع قبل كده!\n\nالملف: ${byName[0].file_name}\nاترفع بتاريخ شيت: ${byName[0].sheet_date}\nوانت بتحاول ترفعه دلوقتي بتاريخ: ${sheetDate}\nعدد الأوردرات: ${byName[0].orders_count}\n\nتغيير التاريخ مش هيفيد - البيانات هي هي.`); }
  let {data: byHash} = await supabaseClient.from("sheet_uploads").select("*").eq("orders_hash", ordersHash).limit(1);
  if(byHash && byHash.length){ return alert(`⛔ ممنوع - نفس البيانات اترفعت قبل كده!\n\nاترفع قبل كده باسم: ${byHash[0].file_name}\nبتاريخ: ${byHash[0].sheet_date}\nوانت بتحاول ترفعه باسم: ${fileName}\nبتاريخ: ${sheetDate}\n\nمش هيترفع تاني.`); }
  let foundInJobs = new Set();
  let foundInArchive = new Set();
  for(let i=0;i<orders.length;i+=500){
    let chunk = orders.slice(i,i+500);
    let {data: j} = await supabaseClient.from(TABLE).select("order").in("order", chunk).limit(10000);
    (j||[]).forEach(x=> foundInJobs.add(String(x.order)));
    let {data: a} = await supabaseClient.from(ARCHIVE_TABLE).select("order").in("order", chunk).limit(10000);
    (a||[]).forEach(x=> foundInArchive.add(String(x.order)));
  }
  let allFound = new Set([...foundInJobs, ...foundInArchive]);
  let overlap = Math.round((allFound.size / orders.length) * 100);
  let newOnes = orders.length - allFound.size;
  if(overlap >= 90){ return alert(`⛔ ممنوع - الشيت ده متكرر بنسبة ${overlap}%\n\nمن أصل ${orders.length} أوردر:\n- موجود في الشغل: ${foundInJobs.size}\n- موجود في الأرشيف: ${foundInArchive.size}\n- الجديد بس: ${newOnes} أوردر\n\nلو عايز ترفع الجديد بس، ارفع شيت فيه الجديد بس، أو امسح الشغل القديم الأول.`); }
  if(overlap > 0){ if(!confirm(`تنبيه: فيه ${overlap}% من الشيت ده موجود قبل كده (${allFound.size} من ${orders.length})\nالجديد بس: ${newOnes} أوردر\n\nتكمل ونرفع الجديد بس؟`)) return; }
  if(!confirm(`هترفع شيت بتاريخ: ${sheetDate}\nالملف: ${fileName}\nعدد الأوردرات: ${allToCheck.length}\nالجديد منهم: ${newOnes}`)) return;
  autoOn = false;
  let msgEl = document.getElementById("uploadMsg");
  if(msgEl) msgEl.innerText="جاري الرفع...";
  let prog = document.getElementById("prog");
  let progBar = document.getElementById("progBar");
  if(prog) prog.style.display="block";
  let total=0, skipped=0;
  try{
    let toInsert = allToCheck.filter(x=> !allFound.has(String(x.order)));
    let exSet = new Set();
    for(let i=0;i<orders.length;i+=500){
      let {data:ex} = await supabaseClient.from(TABLE).select("order,date").in("order", orders.slice(i,i+500));
      (ex||[]).forEach(x=> exSet.add(String(x.order)+"|"+String(x.date||"")));
    }
    toInsert = toInsert.filter(x=> !exSet.has(String(x.order)+"|"+sheetDate));
    skipped = allToCheck.length - toInsert.length;
    if(!toInsert.length){ if(prog) prog.style.display="none"; autoOn = true; return alert(`مفيش جديد يترفع - كله مكرر`); }
    for(let i=0;i<toInsert.length;i+=500){
      let chunk = toInsert.slice(i, i+500);
      let {error} = await supabaseClient.from(TABLE).insert(chunk);
      if(error){
        let chunk2 = chunk.map(({tech_name, tech_phone, ...rest})=>rest);
        let r2 = await supabaseClient.from(TABLE).insert(chunk2);
        if(r2.error){
          let chunk3 = chunk.map(({tech, ...rest})=>rest);
          let r3 = await supabaseClient.from(TABLE).insert(chunk3);
          if(!r3.error) total+=chunk3.length; else alert("خطأ: "+r3.error.message);
        } else total+=chunk2.length;
      } else total+=chunk.length;
      if(progBar) progBar.style.width = Math.round(((i+chunk.length)/Math.max(1,toInsert.length))*100)+"%";
      if(msgEl) msgEl.innerText=`جاري... تم رفع ${total}`;
    }
    await supabaseClient.from("sheet_uploads").insert([{ file_name: fileName, sheet_date: sheetDate, orders_count: allToCheck.length, orders_hash: ordersHash, uploaded_by: userObj?.name || "" }]);
  }catch(e){ alert("خطأ في الرفع: "+e.message); }
  if(prog) prog.style.display="none";
  if(progBar) progBar.style.width="0%";
  if(msgEl) msgEl.innerText=`تم رفع ${total} جديد - وتخطينا ${skipped} مكرر`;
  autoOn = true;
  let inp=document.getElementById("sheetInput");
  if(inp) inp.value="";
  await refreshAfterAction();
}
function downloadJobsTemplate(){
  let rows = myJobsBase();
  let sheetDate = "";
  try{ sheetDate = getJobsSheetDate(); }catch(e){}
  if(sheetDate){ let byDate = rows.filter(j => (j.date || "") === sheetDate); if(byDate.length) rows = byDate; }
  if(!rows.length) return alert("مفيش شغل لليوم ده عشان ينزل");
  rows = [...rows].sort((a,b)=>{ let t = String(getJobTech(a)||"").localeCompare(String(getJobTech(b)||""),'ar'); if(t) return t; return String(a.customer_name||"").localeCompare(String(b.customer_name||""),'ar'); });
  let data = rows.map(j=>({ "الفني": getJobTech(j) || "", "العميل": j.customer_name || "", "الأوردر": j.order || "", "الأرضي": j.landline || "", "الموبايل": j.mobile || "", "العنوان": j.address || "", "الجهاز": j.device || "", "الكود": j.code || "", "السيريال": j.serial || "", "الحالة": j.status || "جديد", "الكومنت": j.comment || "", "المستلم": j.recipient || "", "Up_Down": j.up_down || "", "تاريخ الشيت": j.date || sheetDate || "", "تاريخ التسليم": j.delivered_date || "" }));
  let ws = XLSX.utils.json_to_sheet(data);
  ws['!cols'] = [{wch:18},{wch:25},{wch:14},{wch:14},{wch:14},{wch:30},{wch:8},{wch:8},{wch:20},{wch:14},{wch:30},{wch:12},{wch:10},{wch:12},{wch:12}];
  let wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "شغل اليوم");
  XLSX.writeFile(wb, `شغل-اليوم-${sheetDate || todayStr()}-بالابديت.xlsx`);
  alert(`نزل ${rows.length} أوردر - بالسيريال والحالة والكومنت والمستلم`);
}
/* الأرشيف - إصلاح جذري: loadArchive بتجيب داتا بس، مش بترسم */
async function loadArchive(){
  archivedJobs = [];
  let from = 0;
  let pageSize = 1000;

  while(true){
    let {data, error} = await supabaseClient.from(ARCHIVE_TABLE)
      .select("*")
      .order("created_at", {ascending:false})
      .range(from, from + pageSize - 1);

    if(error){
      console.log("خطأ في تحميل الأرشيف", error);
      break;
    }
    if(!data || !data.length) break;

    archivedJobs.push(...data);

    // لو جت دفعة أقل من 1000 يبقى خلاص مفيش تاني
    if(data.length < pageSize) break;

    from += pageSize;
    if(from >= 50000) break; // أمان عشان ميعملش لوب للأبد
  }
  console.log("تم تحميل الأرشيف:", archivedJobs.length);
}
async function archiveJobs(onlyDelivered){
  if(!userObj?.isAdmin) return alert("الأدمن بس");
  let toArchive = onlyDelivered ? allJobs.filter(j=> j.status==="تم التسليم") : allJobs;
  if(!toArchive.length) return alert("مفيش شغل عشان يترشف");
  let byDate = {};
  toArchive.forEach(j=>{ let d = (j.date || "").trim() || todayStr(); if(!byDate[d]) byDate[d] = []; byDate[d].push(j); });
  let dates = Object.keys(byDate).sort();
  let summary = dates.map(d=> `${d} : ${byDate[d].length} أوردر`).join("\n");
  if(!confirm(`هتأرشف الشغل ده؟\n\n${summary}\n\nالإجمالي: ${toArchive.length} أوردر`)) return;
  let totalArchived = 0;
  for(let date of dates){
    let list = byDate[date];
    let orders = [...new Set(list.map(j=> String(j.order)))];
    let exSet = new Set();
    for(let i=0;i<orders.length;i+=500){ let {data: ex} = await supabaseClient.from(ARCHIVE_TABLE).select("order").in("order", orders.slice(i,i+500)).limit(10000); (ex||[]).forEach(x=> exSet.add(String(x.order))); }
    let filtered = list.filter(j=> !exSet.has(String(j.order)));
    if(!filtered.length){ alert(`شغل يوم ${date} متأرشف قبل كده - هنتخطاه`); continue; }
    let rows = filtered.map(j => ({ archive_date: j.date || date, date: j.date || date, customer_name: j.customer_name || "", address: j.address || "", order: j.order || "", order_no: j.order_no || j.order || "", landline: j.landline || "", mobile: j.mobile || "", device: j.device || "", device_type: j.device_type || j.device || "", code: j.code || "", tech: getJobTech(j) || "", tech_name: getJobTech(j) || "", tech_phone: j.tech_phone || "", status: j.status || "جديد", serial: j.serial || "", comment: j.comment || "", up_down: j.up_down || "", recipient: j.recipient || "", photo_front: j.photo_front || j.photo1 || "", photo_back: j.photo_back || j.photo2 || "", photo_receipt: j.photo_receipt || j.photo3 || "", offer_name: j.offer_name || "", returned_serial: j.returned_serial || "", paper_code: j.paper_code || "", exchange_name: j.exchange_name || "", compound_name: j.compound_name || "", senior_support: j.senior_support || "", senior_mobile: j.senior_mobile || "", report_group: j.report_group || "" }));
    for(let i=0;i<rows.length;i+=500){ let chunk = rows.slice(i, i+500); let {error} = await supabaseClient.from(ARCHIVE_TABLE).insert(chunk); if(error){ alert("خطأ في الأرشفة يوم "+date+": " + error.message); return; } }
    let ids = filtered.map(j => j.id);
    for(let i=0;i<ids.length;i+=500){ await supabaseClient.from(TABLE).delete().in("id", ids.slice(i, i+500)); }
    totalArchived += filtered.length;
  }
  alert(`تمام اتأرشف ${totalArchived} أوردر`);
  await refreshAfterAction();
}
function archiveTodayJobs(){ return archiveJobs(false); }
 function getArchiveRows(date){ let all=archivedJobs||[]; if(!userObj?.isAdmin&&userObj?.name){ all=all.filter(a=>normTechKey(getJobTech(a))===normTechKey(userObj.name)); } if(String(archivePageSearch||"").trim().length>=3) return all; if(!date&&archivePageDate&&archivePageDate!=="__all") date=archivePageDate; date=date||todayStr(); if(date==="__all"||!date) return all; return all.filter(a=>(a.archive_date||fmtDate(a.created_at))===date); }
function exportArchive(mode){ let date = (archivePageDate && archivePageDate!=="__all") ? archivePageDate : todayStr(); let rows = getArchiveRows(date); if(!rows.length) return alert("مفيش أرشيف لليوم ده"); if(!mode){ let choice = prompt("1 = الكل\n2 = تم التسليم بس\n3 = عليه ابديت بس\n4 = فاضي بس", "1"); if(choice === "2") mode = "done"; else if(choice === "3") mode = "updated"; else if(choice === "4") mode = "empty"; else mode = "all"; } if(mode === "done") rows = rows.filter(r => r.status === "تم التسليم"); if(mode === "updated") rows = rows.filter(r => r.comment && r.comment.trim() !== "" && r.status !== "تم التسليم"); if(mode === "empty") rows = rows.filter(r => !r.serial || r.serial === "لسه" || !r.status || r.status === "جديد"); if(!rows.length) return alert("مفيش شغل بالنوع ده"); let ws = XLSX.utils.json_to_sheet(rows.map(r => ({العميل:r.customer_name, الأوردر:r.order, الأرضي:r.landline, الموبايل:r.mobile, الفني:getJobTech(r), السيريال:r.serial, الحالة:r.status, الكومنت:r.comment, التاريخ:(r.archive_date||fmtDate(r.created_at))}))); let wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, "ارشيف"); XLSX.writeFile(wb, `ارشيف-${date}-${mode}.xlsx`); }
async function downloadEndOfDay(){
  if(!userObj?.isAdmin) return alert("الأدمن بس");

  // 1. تحديث الأرشيف من السيرفر الأول - ده اللي بيحل مشكلة الـ 29
  try{
    await loadArchive();
  }catch(e){
    console.log("فشل تحديث الأرشيف، هنكمل بالداتا القديمة", e);
  }

  let date = archivePageDate || todayStr();
  let dayRows = (archivedJobs||[]).filter(a => (a.archive_date || fmtDate(a.created_at)) === date);
  if(!dayRows.length) return alert("مفيش أرشيف لليوم ده - اعمل أرشفة الأول");

  let done = dayRows.filter(j => j.status === "تم التسليم");
  let updated = dayRows.filter(j => ["تأجيل","لم يتم الرد","رفض الزيارة"].includes(j.status) || (j.comment||"").trim() !== "");
  if(!done.length && !updated.length) return alert("مفيش شغل في اليوم ده");

  if(!confirm(`هينزل ${done.length} أوردر تم التسليم بتاريخ ${date}\nكل أوردر في فولدر باسمه الرقم الأرضي بتاعه\nتكمل؟`)) return;

  let zip = new JSZip();
  let folder = zip.folder("ارشيف_" + date);

  // ملف تم التسليم
  let ws1 = XLSX.utils.json_to_sheet(done.map(r => ({العميل:r.customer_name, الأوردر:r.order, الأرضي:r.landline, الموبايل:r.mobile, الفني:getJobTech(r), السيريال:r.serial, الجهاز:r.device, تاريخ_القفل:r.archive_date||date, المستلم:r.recipient, Up_Down:r.up_down})));
  let wb1 = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb1, ws1, "تم التسليم");
  folder.file(`تم-التسليم-${date}.xlsx`, XLSX.write(wb1,{bookType:"xlsx",type:"array"}));

  // ملف تأجيل وابديت
  let ws2 = XLSX.utils.json_to_sheet(updated.map(r => ({العميل:r.customer_name, الأوردر:r.order, الأرضي:r.landline, الفني:getJobTech(r), الحالة:r.status, الكومنت:r.comment, السيريال:r.serial||""})));
  let wb2 = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb2, ws2, "تأجيل-ابديت");
  folder.file(`تأجيل-ابديت-${date}.xlsx`, XLSX.write(wb2,{bookType:"xlsx",type:"array"}));

  let indexRows = [];
  let failedPhotos = []; // الصور اللي فشلت - مش هتتمسح
  let toDelete = []; // الصور اللي نزلت فعلا بس هي اللي هتتمسح [{jobId, field, fileName}]
  let usedFolderNames = new Set();

  for(let j of done){
    let cust = j.customer_name || 'عميل';
    let mob = j.mobile || j.phone || '';
    let ord = j.order_no || j.order || j.id;
    let land = j.landline || ord;

    // حل مشكلة تكرار الرقم الأرضي - لو اتكرر نضيف رقم الأوردر
    let safeName = String(land).trim() || String(ord);
    if(usedFolderNames.has(safeName)){
      safeName = safeName + "_" + String(ord);
    }
    usedFolderNames.add(safeName);

    let f = folder.folder(safeName);
    indexRows.push({name:cust, mob:mob, ord:ord, land:land, serial:j.serial||'', tech:getJobTech(j), folder:safeName});

    // 3 صور - كل صورة ليها اسم الحقل بتاعها عشان نمسح اللي نجح بس
    let photos = [
      {url: j.photo_front || j.photo1, name:'1_وش_الجهاز.jpg', field: j.photo_front ? 'photo_front' : 'photo1'},
      {url: j.photo_back || j.photo2, name:'2_ضهر_الجهاز.jpg', field: j.photo_back ? 'photo_back' : 'photo2'},
      {url: j.photo_receipt || j.photo3, name:'3_الايصال_والبطاقة.jpg', field: j.photo_receipt ? 'photo_receipt' : 'photo3'}
    ];

    for(let p of photos){
      if(!p.url) continue;
      try{
        let res = await fetch(p.url);
        if(!res.ok) throw new Error("HTTP " + res.status);
        let blob = await res.blob();
        if(!blob || blob.size === 0) throw new Error("ملف فاضي");
        f.file(p.name, blob);

        // نجحت - سجلها للمسح بعدين
        let fileName = String(p.url).split('/job_photos/')[1] || String(p.url).split('/').pop();
        fileName = decodeURIComponent(fileName.split('?')[0]);
        if(fileName){
          toDelete.push({jobId: j.id, field: p.field, fileName: fileName, order: ord});
        }
      }catch(e){
        console.log('فشل صورة', p.url, e);
        failedPhotos.push({order: ord, land: land, customer: cust, field: p.field, url: p.url, error: String(e.message || e)});
      }
    }

    f.file('بيانات_العميل.txt', `الاسم: ${cust}\nالتليفون: ${mob}\nالأرضي / رقم الأوردر: ${land}\nالسيريال: ${j.serial||''}\nالجهاز: ${j.device_type||j.device||''}\nالعنوان: ${j.address||''}\nالفني: ${getJobTech(j)}\nالمستلم: ${j.recipient||''}\nالتاريخ: ${date}`);
  }

  // تقرير الصور اللي فشلت - جوه الـ ZIP
  if(failedPhotos.length){
    let txt = "الصور دي منزلتش في الـ ZIP - ومش هتتمسح من Supabase\n\n";
    failedPhotos.forEach((x, i) => {
      txt += `${i+1}. عميل: ${x.customer} - أوردر: ${x.order} - أرضي: ${x.land} - حقل: ${x.field}\n   لينك: ${x.url}\n   خطأ: ${x.error}\n\n`;
    });
    folder.file('⚠️_صور_فشلت_لم_تمسح.txt', txt);
  }

  let html = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>بحث ارشيف ${date}</title><style>body{font-family:Arial;padding:20px}input{width:100%;padding:12px;font-size:18px;margin:10px 0}table{width:100%;border-collapse:collapse}td,th{border:1px solid #ccc;padding:8px;text-align:right}</style></head><body><h2>🔍 بحث ارشيف ${date} - ${done.length} أوردر</h2><input id="s" placeholder="اكتب الرقم الارضي / رقم الاوردر او الاسم او الموبايل..." oninput="f()"><table><thead><tr><th>العميل</th><th>الأوردر / الأرضي</th><th>الموبايل</th><th>السيريال</th><th>الفني</th></tr></thead><tbody id="b"></tbody></table><script>let rows=${JSON.stringify(indexRows)};function f(){let q=(document.getElementById('s').value||'').toLowerCase();let out=rows.filter(r=>JSON.stringify(r).toLowerCase().includes(q));document.getElementById('b').innerHTML=out.map(r=>'<tr><td>'+r.name+'</td><td>'+r.land+'</td><td>'+r.mob+'</td><td>'+r.serial+'</td><td>'+r.tech+'</td></tr>').join('')||'<tr><td colspan=5>مفيش نتيجة</td></tr>'}f();</script></body></html>`;
  folder.file('🔍_ابحث_هنا.html', html);

  let blob = await zip.generateAsync({type:"blob"});
  let a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `ارشيف_${date}.zip`;
  a.click();

  // تأكيد المسح - بيعرضلك عدد الصور اللي نجحت واللي فشلت
  let successCount = toDelete.length;
  let msg = `الـ ZIP نزل عندك؟\n\nنزل: ${done.length} أوردر\nصور نجحت: ${successCount}\nصور فشلت: ${failedPhotos.length} ${failedPhotos.length ? '(دول مش هيتمسحوا)' : ''}\n\nدوس OK عشان امسح الصور اللي نجحت بس من Supabase واسيب السيريالات والبيانات`;
  if(!confirm(msg)){
    alert("تمام، الصور لسه متسابتش - تقدر تنزلها تاني في اي وقت");
    return;
  }

  // امسح بس اللي نجح
  let deletedCount = 0;
  let groupedByJob = {};
  toDelete.forEach(x => {
    if(!groupedByJob[x.jobId]) groupedByJob[x.jobId] = [];
    groupedByJob[x.jobId].push(x);
  });

  for(let jobId in groupedByJob){
    let items = groupedByJob[jobId];
    for(let item of items){
      try{
        await supabaseClient.storage.from(BUCKET).remove([item.fileName]);
        deletedCount++;
      }catch(e){ console.log('فشل مسح صورة', item.fileName, e); }
    }
    // صفر بس الحقول اللي اتمسحت فعلا
    try{
      let updateObj = {};
      items.forEach(it => { updateObj[it.field] = ""; });
      // لو الحقل photo_front اتصفر، صفر photo1 كمان والعكس
      if(updateObj.photo_front) updateObj.photo1 = "";
      if(updateObj.photo1) updateObj.photo_front = "";
      if(updateObj.photo_back) updateObj.photo2 = "";
      if(updateObj.photo2) updateObj.photo_back = "";
      if(updateObj.photo_receipt) updateObj.photo3 = "";
      if(updateObj.photo3) updateObj.photo_receipt = "";
      await supabaseClient.from(ARCHIVE_TABLE).update(updateObj).eq("id", jobId);
    }catch(e){}
    // حدث الداتا اللي في المتصفح
    let local = (archivedJobs||[]).find(x => String(x.id) === String(jobId));
    if(local){
      items.forEach(it => { local[it.field] = ""; });
    }
  }

  alert(`تم ✅\nنزلت ${done.length} أوردر عندك على الجهاز\nومسحت ${deletedCount} صورة من Supabase (اللي نجحت بس)\nصور فشلت ومتسابتش: ${failedPhotos.length}\nاللي فاضل في Supabase: السيريال والبيانات بس`);
}
async function deleteOneJob(){ if(!userObj.isAdmin) return alert("الأدمن بس"); let order=document.getElementById("delOrderId").value.trim(); if(!order) return alert("اكتب رقم الأوردر"); if(!confirm("متأكد تمسح الأوردر رقم "+order+"؟")) return; let {data}=await supabaseClient.from(TABLE).select("id").eq("order", order); if(!data || !data.length) return alert("رقم الأوردر ده مش موجود"); for(let r of data) await supabaseClient.from(TABLE).delete().eq("id", r.id); alert("تم مسح الأوردر رقم "+order); await refreshAfterAction(); }
async function deleteLandlineOnly(){ if(!userObj.isAdmin) return alert("الأدمن بس"); let order=document.getElementById("delOrderId").value.trim(); if(!order) return alert("اكتب رقم الأوردر"); if(!confirm("تمسح الرقم الأرضي بس من الأوردر رقم "+order+"؟")) return; await supabaseClient.from(TABLE).update({landline:""}).eq("order", order); alert("تم مسح الرقم الأرضي"); await refreshAfterAction(); }
async function deleteTableAll(tableName){ let totalDeleted = 0; for(let round=0; round<20; round++){ let {data, error} = await supabaseClient.from(tableName).select("id").limit(1000); if(error) throw error; if(!data || !data.length) break; let ids = data.map(x=>x.id); let {error: delErr} = await supabaseClient.from(tableName).delete().in("id", ids); if(delErr) throw delErr; totalDeleted += ids.length; if(ids.length < 1000) break; } return totalDeleted; }
async function deleteAllDataSuper(){ if(!userObj || !userObj.isSuper) return alert("Super Admin بس"); if(!confirm("متأكد تمسح كل حاجة؟")) return; if(!confirm("تأكيد أخير - مفيش رجوع")) return; try{ await deleteTableAll(TABLE); await deleteTableAll(ARCHIVE_TABLE); await deleteTableAll(WAREHOUSE_TABLE); }catch(e){ return alert("خطأ: "+e.message); } allJobs=[]; archivedJobs=[]; allWarehouse=[]; renderJobs(); renderWarehouse(); alert("تم مسح كل حاجة"); }
/* المتابع */
function saveFollowerPhone(){ let v=document.getElementById("followerPhone").value.trim(); try{ localStorage.setItem("misk_follower_"+todayStr(), v); }catch(e){} try{ localStorage.setItem("misk_follower_phone", v); }catch(e){} document.getElementById("followerMsg").innerText=v ? "اتحفظ رقم المتابع: "+v : ""; }
function clearFollowerPhone(){ try{ localStorage.removeItem("misk_follower_"+todayStr()); }catch(e){} try{ localStorage.removeItem("misk_follower_phone"); }catch(e){} document.getElementById("followerPhone").value=""; document.getElementById("followerMsg").innerText="تم مسح رقم المتابع"; }
function getFollowerPhone(){ try{ return localStorage.getItem("misk_follower_"+todayStr()) || localStorage.getItem("misk_follower_phone") || ""; }catch(e){ return ""; } }
function loadFollowerPhone(){ let v = getFollowerPhone(); let el = document.getElementById("followerPhone"); if(el && v){ el.value = v; document.getElementById("followerMsg").innerText = "اتحفظ رقم المتابع: " + v; } }
/* الصور */
async function compressImage(file){ return new Promise((res)=>{ const img = new Image(); const url = URL.createObjectURL(file); img.onload = ()=>{ const max = 1000; let w = img.width, h = img.height; if(w > max){ h = h * max / w; w = max; } if(h > max){ w = w * max / h; h = max; } const c = document.createElement("canvas"); c.width = w; c.height = h; c.getContext("2d").drawImage(img,0,0,w,h); URL.revokeObjectURL(url); c.toBlob(b=>res(b || file), "image/jpeg", 0.75); }; img.onerror = ()=>{ URL.revokeObjectURL(url); res(file); }; img.src = url; }); }
async function uploadPhoto(file, jobId, slot){ const compressed = await compressImage(file); file = new File([compressed], "photo.jpg", {type:"image/jpeg"}); let name=`${jobId}_${slot}_${Date.now()}.jpg`; let {error}=await supabaseClient.storage.from(BUCKET).upload(name, file); if(error){ alert("خطأ في الرفع: " + error.message); return null; } let {data}=supabaseClient.storage.from(BUCKET).getPublicUrl(name); return data.publicUrl; }
async function handlePhotoFile(f){ if(!f) return; const tempUrl = URL.createObjectURL(f); let j = allJobs.find(x=>String(x.id)===String(currentDetailId)); if(j){ j["photo"+(currentPhotoSlot+1)] = tempUrl; renderPhotos(j); } const banner=document.getElementById("uploadingBanner"); if(banner) banner.style.display="block"; let url=await uploadPhoto(f, currentDetailId, currentPhotoSlot); if(url){ let jj=allJobs.find(x=>String(x.id)===String(currentDetailId)); let upRes=await supabaseClient.from(TABLE).update({["photo"+(currentPhotoSlot+1)]:url}).eq("id", currentDetailId); if(upRes.error) alert("الصورة اترفعت بس متحفظتش: "+upRes.error.message); if(jj) jj["photo"+(currentPhotoSlot+1)]=url; renderPhotos(jj); } else { alert("الصورة متحملتش - اتأكد من النت"); } if(banner) banner.style.display="none"; closePhotoCam(); }
document.getElementById("photoInput")?.addEventListener("change", e=>{ let f=e.target.files[0]; e.target.value=""; handlePhotoFile(f); });
document.getElementById("photoGalleryInput")?.addEventListener("change", e=>{ let f=e.target.files[0]; e.target.value=""; handlePhotoFile(f); });
/* الفنيين */
function openAddTech(){ document.getElementById('addTechModal').style.display='flex'; }
function closeAddTech(){ document.getElementById('addTechModal').style.display='none'; }
async function saveTechnician(){ const name = document.getElementById('techName').value.trim(); const phone = document.getElementById('techPhone').value.trim(); const pass = document.getElementById('techPass').value.trim() || phone; const line = document.getElementById('techLine').value.trim(); const gov = document.getElementById('techGov').value.trim(); if(!name || !phone){ alert('اكتب اسم الفني ورقم الموبايل'); return; } let {error} = await supabaseClient.from('technicians').insert({username: name, name: name, password: pass, phone: phone, line: line, governorate: gov, role: 'tech'}); if(error){ let {error:err2} = await supabaseClient.from('technicians').update({name:name, password:pass, phone:phone, line:line, governorate:gov}).eq('username', name); if(err2){ let {error:err3} = await supabaseClient.from('technicians').update({name:name, password:pass, phone:phone, line:line, governorate:gov}).eq('phone', phone); if(err3){ alert('خطأ: '+err3.message); return; } } } document.getElementById('techMsg').textContent = 'تم اضافة ' + name; loadTechCount(); loadTechNames(); setTimeout(closeAddTech, 1500); }
async function deleteTechSafe(enc){ if(!userObj?.isAdmin) return alert("الأدمن بس"); let name=decodeURIComponent(enc||""); if(!name) return; if(!confirm("همسح الفني "+name+" ؟")) return; let {data}=await supabaseClient.from("technicians").select("id").or(`username.eq.${name},name.eq.${name}`); if(data && data.length){ for(let r of data){ await supabaseClient.from("technicians").delete().eq("id",r.id); } } else { let {error}=await supabaseClient.from("technicians").delete().eq("username",name); if(error) return alert("خطأ: "+error.message); } cachedTechNames=cachedTechNames.filter(n=>normTechKey(n)!==normTechKey(name)); const m=document.getElementById("techDetailModal"); if(m) m.remove(); alert("تم مسح الفني "+name); loadTechCount(); loadTechNames(); }
/* التحديث التلقائي - إصلاح جذري: مش بيرسم الأرشيف لوحده */
async function refreshAfterAction(){
  let scrollY = window.scrollY;
  let keepSearch = searchQ, keepFilter = activeFilter, keepVisible = visibleCount;
  let keepArchiveDate = archivePageDate, keepArchiveSearch = archivePageSearch;
  await Promise.all([loadJobs(), loadWarehouse(), loadArchive()]);
  searchQ = keepSearch; activeFilter = keepFilter; visibleCount = keepVisible;
  archivePageDate = keepArchiveDate; archivePageSearch = keepArchiveSearch;
  try{ renderJobs(); }catch(e){}
  try{ if((localStorage.getItem("misk_last_page")||"")==="archive") renderArchivePage(); }catch(e){}
  requestAnimationFrame(()=> window.scrollTo(0, scrollY));
}
async function silentRefreshNow(){ await refreshAfterAction(); }
function toggleAuto(){ refreshAfterAction(); alert("تم تحديث الصفحة"); }
 /* صفحة المخزون */
async function getInvTechs(){ if(cachedTechNames && cachedTechNames.length) return cachedTechNames; try{ let {data} = await supabaseClient.from("technicians").select("name,username,role"); let list = (data||[]).filter(t=> getRoleFromDb(t)==="tech").map(t=> techDisplayName(t)).filter(Boolean); if(list.length) return list; }catch(e){} let fromWh = allWarehouse.map(w=> String(w.tech||"").trim()).filter(Boolean); let fromJobs = allJobs.map(j=> getJobTech(j)).filter(Boolean); return [...new Set([...fromWh, ...fromJobs])].sort(); }
let _invPage = 1;
function renderInventoryPage(target){ let invEl = document.getElementById("inventoryPage"); if(invEl && invEl.classList.contains("hidden") && !target) return; let boxes = []; if(target) boxes.push(target); document.querySelectorAll("#inventoryPage").forEach(el=>{ if(!boxes.includes(el)) boxes.push(el); }); if(!boxes.length) return; let isAdmin = userObj?.isAdmin; let myName = String(userObj?.name||"").trim(); let list = isAdmin ? allWarehouse : allWarehouse.filter(w=> normTechKey(w.tech)===normTechKey(myName)); let inCustody = list.filter(w=> !isDeliveredWarehouse(w)); let delivered = list.filter(w=> isDeliveredWarehouse(w)); let search = (document.getElementById("invSearch")?.value||"").trim().toLowerCase(); let techF = document.getElementById("invFilterTech")?.value || ""; let statusF = document.getElementById("invFilterStatus")?.value || ""; let provF = document.getElementById("invFilterProv")?.value || ""; let modelF = document.getElementById("invFilterModel")?.value || ""; let dateF = document.getElementById("invFilterDate")?.value || ""; let display = [...list]; if(search) display = display.filter(w=> String(w.serial||"").toLowerCase().includes(search) || String(w.tech||"").toLowerCase().includes(search)); if(techF) display = display.filter(w=> normTechKey(w.tech)===normTechKey(techF)); if(statusF === "في العهدة") display = display.filter(w=> !isDeliveredWarehouse(w)); if(statusF === "تم تركيبه") display = display.filter(w=> isDeliveredWarehouse(w)); if(provF) display = display.filter(w=> String(w.province||"").trim().toLowerCase() === provF.toLowerCase()); if(modelF) display = display.filter(w=> String(w.model||"").trim().toUpperCase() === modelF.toUpperCase()); if(dateF){ let parts = dateF.split('-'); let dateF2 = parts.length===3 ? parts[2] + '-' + parts[1] + '-' + parts[0] : dateF; display = display.filter(w=> String(w.date_received||"").trim() === dateF.trim() || String(w.date_received||"").trim() === dateF2); } let pageSize = 200; let totalPages = Math.max(1, Math.ceil(display.length / pageSize)); if(_invPage > totalPages) _invPage = totalPages; if(_invPage < 1) _invPage = 1; let pageRows = display.slice((_invPage - 1) * pageSize, _invPage * pageSize); let uploadBox = isAdmin ? `<div style="background:#eef2ff;border:2px dashed #7c3aed;border-radius:12px;padding:12px;margin-bottom:14px"><b>📤 رفع شيت المخزن</b><input type="file" id="warehouseUploadInput" accept=".xlsx,.xls,.csv" style="width:100%;margin:6px 0"><button onclick="uploadWarehouseSheet()" style="width:100%;padding:12px;border-radius:10px;border:0;background:#7c3aed;color:#fff;font-weight:800;cursor:pointer">رفع الشيت الآن</button><p id="warehouseUploadMsg" style="text-align:center;font-size:13px;margin:6px 0 0"></p></div>` : ''; let actionsBox = isAdmin ? `<div class="inv-actions"><button class="primary" onclick="openAddSerialModal()">+ إضافة سيريال</button><button class="primary" onclick="openTransferSerialModal()">نقل سيريال</button></div>` : ''; let provs = [...new Set(list.map(w=> String(w.province||"").trim()).filter(Boolean))].sort(); let models = [...new Set(list.map(w=> String(w.model||"").trim()).filter(Boolean))].sort(); let html = `<div class="inv-metrics"><div class="inv-metric"><strong>${list.length}</strong><small>إجمالي المخزن</small></div><div class="inv-metric"><strong>${inCustody.length}</strong><small>في العهدة</small></div><div class="inv-metric"><strong>${delivered.length}</strong><small>تم تركيبه</small></div></div>${uploadBox}${actionsBox}<button onclick="downloadWarehouseExcel()" style="width:100%;margin-bottom:10px;padding:12px;border-radius:10px;border:0;background:#111;color:#fff;font-weight:800">تحميل شيت اكسيل</button><div style="display:flex;gap:10px;margin-bottom:10px;flex-wrap:wrap"><input id="invSearch" placeholder="ابحث بسيريال أو اسم فني..." oninput="_invPage=1;renderInventoryPage()" style="flex:1;min-width:180px" value="${miskEscape(search)}"><select id="invFilterTech" onchange="_invPage=1;renderInventoryPage()"><option value="">كل الفنيين</option></select></div><div style="display:flex;gap:8px;margin-bottom:14px;flex-wrap:wrap"><select id="invFilterStatus" onchange="_invPage=1;renderInventoryPage()" style="flex:1;min-width:110px"><option value="">كل الحالات</option><option value="في العهدة" ${statusF==="في العهدة"?"selected":""}>في العهدة</option><option value="تم تركيبه" ${statusF==="تم تركيبه"?"selected":""}>تم تركيبه</option></select><select id="invFilterProv" onchange="_invPage=1;renderInventoryPage()" style="flex:1;min-width:110px"><option value="">كل المحافظات</option>${provs.map(p=>`<option value="${miskEscape(p)}" ${provF===p?"selected":""}>${miskEscape(p)}</option>`).join('')}</select><select id="invFilterModel" onchange="_invPage=1;renderInventoryPage()" style="flex:1;min-width:110px"><option value="">كل الموديلات</option>${models.map(m=>`<option value="${miskEscape(m)}" ${modelF===m?"selected":""}>${miskEscape(m)}</option>`).join('')}</select><input type="date" id="invFilterDate" value="${miskEscape(dateF)}" onchange="_invPage=1;renderInventoryPage()" style="flex:1;min-width:130px" title="تاريخ الاستلام"><button onclick="document.getElementById('invSearch').value='';['invFilterTech','invFilterStatus','invFilterProv','invFilterModel','invFilterDate'].forEach(id=>{let e=document.getElementById(id); if(e) e.value=''});_invPage=1;renderInventoryPage()" style="padding:10px 14px;border-radius:10px;border:1px solid #ddd;background:#fff;font-weight:800;cursor:pointer">مسح الفلاتر ✕</button></div><div id="inventoryTableWrap"><table id="inventoryTable"><thead><tr><th>السيريال</th><th>اسم الفني</th><th>الموديل</th><th>المحافظة</th><th>الحالة</th><th>تاريخ الاستلام</th></tr></thead><tbody>${pageRows.map(w=>{ let isDel = isDeliveredWarehouse(w); return `<tr><td>${miskEscape(w.serial)}</td><td>${miskEscape(w.tech||"")}</td><td>${miskEscape(w.model||"")}</td><td>${miskEscape(w.province||"")}</td><td>${isDel ? '<span class="status-badge">تم تركيبه</span>' : '<span class="status-badge success">في العهدة</span>'}</td><td>${miskEscape(w.date_received||"")}</td></tr>`; }).join('') || '<tr><td colspan="6" style="text-align:center;padding:20px;color:#a8b4c6">مفيش سيريالات</td></tr>'}</tbody></table></div><div style="display:flex;gap:8px;align-items:center;justify-content:center;margin:10px 0"><button onclick="_invPage=Math.max(1,_invPage-1);renderInventoryPage()" style="padding:8px 14px;border-radius:10px;border:1px solid #ddd;background:#fff;font-weight:800">‹ السابق</button><span style="font-weight:800">صفحة ${_invPage} من ${totalPages}</span><button onclick="_invPage=Math.min(${totalPages},_invPage+1);renderInventoryPage()" style="padding:8px 14px;border-radius:10px;border:1px solid #ddd;background:#fff;font-weight:800">التالي ›</button></div><p>إجمالي: ${display.length} سيريال - المعروض: ${pageRows.length} سيريال في الصفحة دي</p>`; boxes.forEach(box=>{ box.innerHTML = html; box.classList.remove("hidden"); box.removeAttribute("hidden"); box.style.display = "block"; }); getInvTechs().then(techs=>{ document.querySelectorAll("#invFilterTech").forEach(sel=>{ sel.innerHTML = `<option value="">كل الفنيين</option>` + techs.map(t=>`<option value="${miskEscape(t)}">${miskEscape(t)}</option>`).join(''); if(techF) sel.value = techF; }); }); }
function closeInvModal(){ document.getElementById("invModal")?.remove(); }
async function openAddSerialModal(){ if(!userObj?.isAdmin) return alert("الأدمن بس"); closeInvModal(); let techs = await getInvTechs(); let m = document.createElement("div"); m.id="invModal"; m.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:9999;display:flex;align-items:center;justify-content:center;padding:12px"; m.innerHTML = `<div style="background:#fff;width:100%;max-width:480px;border-radius:14px;padding:18px"><div style="display:flex;justify-content:space-between"><h3 style="margin:0">+ إضافة سيريال</h3><button onclick="closeInvModal()" style="background:#ff4757;color:#fff;border:0;border-radius:8px;padding:6px 12px">X</button></div><label>السيريال *</label><input id="newSerial" placeholder="اكتب السيريال"><label>الفني *</label><select id="newSerialTech"><option value="">اختر الفني</option>${techs.map(t=>`<option value="${miskEscape(t)}">${miskEscape(t)}</option>`).join('')}</select><label>الموديل</label><input id="newSerialModel" placeholder="مثال: ONT"><label>المحافظة</label><input id="newSerialProv" placeholder="مثال: القاهرة"><label>تاريخ الاستلام</label><input id="newSerialDate" value="${todayStr()}"><button onclick="saveNewSerial()" style="width:100%;background:#7c3aed;color:#fff;border:0;padding:12px;border-radius:10px;font-weight:800">حفظ السيريال</button><p id="newSerialMsg"></p></div>`; m.onclick=e=>{ if(e.target===m) closeInvModal(); }; document.body.appendChild(m); document.getElementById("newSerial")?.focus(); }
async function saveNewSerial(){ if(!userObj?.isAdmin) return alert("الأدمن بس"); let serial = cleanSerial(document.getElementById("newSerial")?.value||""); let tech = (document.getElementById("newSerialTech")?.value||"").trim(); let model = (document.getElementById("newSerialModel")?.value||"").trim(); let prov = (document.getElementById("newSerialProv")?.value||"").trim(); let dateR = (document.getElementById("newSerialDate")?.value||todayStr()).trim(); if(!serial) return alert("اكتب السيريال الأول"); if(!tech) return alert("اختر الفني"); let {data:ex} = await supabaseClient.from(WAREHOUSE_TABLE).select("id").eq("serial",serial).maybeSingle(); if(ex) return alert("السيريال ده موجود قبل كده"); let {error} = await supabaseClient.from(WAREHOUSE_TABLE).insert([{serial, tech, model, province:prov, date_received:dateR, status:"في العهدة", comment:""}]); if(error) return alert("خطأ: "+error.message); closeInvModal(); await refreshAfterAction(); renderInventoryPage(); alert("تم "+serial+" اتضاف لـ "+tech); }
async function uploadWarehouseSheet(){ try{ let f = document.getElementById("warehouseInput")?.files?.[0] || document.getElementById("warehouseUploadInput")?.files?.[0] || null; if(!f) return alert("اختار ملف المخزن الأول"); if(!userObj?.isAdmin) return alert("الأدمن بس"); let msgEl = document.getElementById("warehouseUploadMsg"); if(msgEl) msgEl.innerText="جاري القراءة... استنى دقيقة، الشيت تقيل"; let buf=await f.arrayBuffer(); let wb=XLSX.read(buf,{type:"array"}); let rows = parseWarehouseRowsFromSheet(wb, f.name); if(!rows.length) return alert("مفيش سيريالات في الشيت ده - اتأكد من اسماء الاعمدة"); let serials = rows.map(r=>r.serial); let oldMap = new Map(); for(let i=0;i<serials.length;i+=500){ let {data:ex} = await supabaseClient.from(WAREHOUSE_TABLE).select("*").in("serial", serials.slice(i,i+500)); (ex||[]).forEach(x=> oldMap.set(String(x.serial), x)); } let finalRows = rows.map(r=>{ let old = oldMap.get(r.serial); if(!old) return r; let oldTech = String(old.tech||"").trim(); let newTech = String(r.tech||"").trim(); let history = String(old.comment||"").trim(); if(oldTech && newTech && oldTech !== newTech){ let moveNote = `نقل من ${oldTech} إلى ${newTech} بتاريخ ${todayStr()}`; if(!history.includes(moveNote)) history = (history ? history + " | " : "") + moveNote; } return {...r, comment: history}; }); if(msgEl) msgEl.innerText=`لقيت ${finalRows.length} سيريال - جاري الرفع...`; for(let i=0;i<finalRows.length;i+=500){ let chunk = finalRows.slice(i, i+500); let {error} = await supabaseClient.from(WAREHOUSE_TABLE).upsert(chunk, {onConflict:'serial'}); if(error){ alert("خطأ في الرفع: "+error.message); return; } if(msgEl) msgEl.innerText=`جاري... ${Math.min(i+500, finalRows.length)} من ${finalRows.length}`; } if(msgEl) msgEl.innerText=`تم ${finalRows.length} سيريال`; await refreshAfterAction(); renderInventoryPage(); }catch(e){ alert("خطأ في القراية: " + (e?.message || e)); } }
function loadWarehouse(){ if(warehouseRequest) return warehouseRequest; warehouseRequest=(async()=>{ try{ let all=[], from=0; while(true){ let {data,error}=await supabaseClient.from(WAREHOUSE_TABLE).select("*").order("created_at",{ascending:false}).order("id",{ascending:false}).range(from, from + 999); if(error){ window.MiskDashboard?.error("تعذر تحديث المخزن", "warehouse"); return; } let chunk=data||[]; all=all.concat(chunk); if(chunk.length < 1000) break; from+=1000; } allWarehouse=all; renderWarehouse(); window.MiskDashboard?.refresh("warehouse"); }catch(error){ window.MiskDashboard?.error("تعذر تحديث المخزن","warehouse"); } })().finally(()=>{warehouseRequest=null;}); return warehouseRequest; }
async function addOneSerial(){ if(!userObj?.isAdmin) return alert("الأدمن بس"); let serial = cleanSerial(document.getElementById("oneSerial")?.value||""); let tech = (document.getElementById("oneTechSearch")?.value||"").trim(); let model = (document.getElementById("oneModel")?.value||"").trim(); let phone = (document.getElementById("onePhone")?.value||"").trim(); let gov = (document.getElementById("oneGov")?.value||"").trim(); if(!serial) return alert("اكتب السيريال"); if(!tech) return alert("اختار الفني"); let {data:ex} = await supabaseClient.from(WAREHOUSE_TABLE).select("id").eq("serial",serial).maybeSingle(); if(ex) return alert("السيريال ده موجود قبل كده"); let {error} = await supabaseClient.from(WAREHOUSE_TABLE).insert([{serial, tech, model, customer_phone:phone, province:gov, date_received:todayStr(), status:"في العهدة", comment:""}]); if(error) return alert("خطأ: "+error.message); document.getElementById("oneSerialMsg").innerText = "تم "+serial+" لـ "+tech; await refreshAfterAction(); }
async function transferOneSerial(){ if(!userObj?.isAdmin) return alert("الأدمن بس"); let serial = cleanSerial(prompt("اكتب السيريال اللي هتنقله")||""); if(!serial) return; let toTech = (prompt("انقله لمين؟ اكتب اسم الفني")||"").trim(); if(!toTech) return; let {data:ex} = await supabaseClient.from(WAREHOUSE_TABLE).select("*").eq("serial",serial).maybeSingle(); if(!ex) return alert("السيريال مش موجود"); let {error} = await supabaseClient.from(WAREHOUSE_TABLE).update({tech:toTech, comment:(ex.comment||"")+" | نقل إلى "+toTech+" بتاريخ "+todayStr()}).eq("id", ex.id); if(error) return alert("خطأ: "+error.message); alert("تم نقل "+serial+" إلى "+toTech); await refreshAfterAction(); }
async function transferTechCustody(){ if(!userObj?.isAdmin) return alert("الأدمن بس"); let from = (document.getElementById("custodyFromTech")?.value||"").trim(); let to = (document.getElementById("custodyToTech")?.value||"").trim(); if(!from || !to) return alert("اكتب من فني وإلى فني"); let all=[], fromIdx=0; while(true){ let {data, error} = await supabaseClient.from(WAREHOUSE_TABLE).select("id,comment").eq("tech", from).order("id",{ascending:false}).range(fromIdx, fromIdx+999); if(error) return alert("خطأ: "+error.message); let chunk=data||[]; all=all.concat(chunk); if(chunk.length<1000) break; fromIdx+=1000; } if(!all?.length) return alert("الفني ده معندوش عهدة"); for(let i=0;i<all.length;i+=100){ let chunk=all.slice(i,i+100); await Promise.all(chunk.map(r=> supabaseClient.from(WAREHOUSE_TABLE).update({tech:to, comment:(r.comment||"")+" | نقل عهدة من "+from+" إلى "+to+" بتاريخ "+todayStr()}).eq("id", r.id))); } document.getElementById("custodyMsg").innerText = `تم نقل ${all.length} جهاز من ${from} إلى ${to}`; await refreshAfterAction(); }
async function clearTechCustody(){ if(!userObj?.isAdmin) return alert("الأدمن بس"); let from = (document.getElementById("custodyFromTech")?.value||"").trim(); if(!from) return alert("اكتب اسم الفني"); if(!confirm("همسح عهدة "+from+" كلها؟")) return; await supabaseClient.from(WAREHOUSE_TABLE).delete().eq("tech", from); document.getElementById("custodyMsg").innerText = "تم مسح عهدة "+from; await refreshAfterAction(); }
async function openTransferSerialModal(){ if(!userObj?.isAdmin) return alert("الأدمن بس"); await transferOneSerial(); }
/* صفحة الفريق */
async function renderTeamPage(target){ let boxes = []; if(target) boxes.push(target); document.querySelectorAll("#teamPage").forEach(el=>{ if(!boxes.includes(el)) boxes.push(el); }); if(!boxes.length) return; boxes.forEach(b=>{ b.innerHTML = '<div class="panel"><h2>فريق العمل</h2><p>جارٍ تحميل...</p></div>'; }); let techs = []; try{ let { data, error } = await supabaseClient.from('technicians').select('*').order('name'); if(!error && Array.isArray(data)) techs = data; }catch(e){} let rows = techs.map(t=>{ const name = String(t.name||t.username||'').trim(); const myJobs = (allJobs||[]).filter(j=>normTechKey(getJobTech(j))===normTechKey(name)); const custody = (allWarehouse||[]).filter(w=>normTechKey(w.tech)===normTechKey(name) && !isDeliveredWarehouse(w)).length; return { name, phone: t.phone||'غير مسجل', governorate: String(t.governorate||'غير محدد').trim(), line: (t.line ?? 'غير محدد'), username: t.username||'—', role: getRoleFromDb(t), active: myJobs.filter(j=>j.status!=='تم التسليم').length, done: myJobs.filter(j=>j.status==='تم التسليم').length, problem: myJobs.filter(j=>['تأجيل','لم يتم الرد','رفض الزيارة'].includes(j.status)).length, total: myJobs.length, custody }; }); rows.sort((a,b)=>a.name.localeCompare(b.name,'ar')); const govs = [...new Set(rows.map(r=>r.governorate))].sort(); const html = `<div class="panel"><h2>فريق العمل - ${rows.length} فني</h2><div style="display:flex;gap:8px;flex-wrap:wrap;margin:10px 0"><input id="teamSearch" placeholder="ابحث باسم الفني أو المحافظة أو الخط" style="flex:1;min-width:200px;padding:10px"><select id="teamGovFilter" style="padding:10px"><option value="">كل المحافظات</option>${govs.map(g=>`<option>${miskEscape(g)}</option>`).join('')}</select><select id="teamRoleFilter" style="padding:10px"><option value="">كل الأدوار</option><option value="tech">فنيين فقط</option><option value="admin">أدمن فقط</option><option value="super_admin">Super Admin</option></select></div><div id="teamCards" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:12px"></div></div>`; boxes.forEach(box=>{ box.innerHTML = html; box.classList.remove("hidden"); box.removeAttribute("hidden"); box.style.display = "block"; }); const renderCards = (q='')=>{ const gov = document.getElementById('teamGovFilter')?.value || ''; const role = document.getElementById('teamRoleFilter')?.value || ''; const list = rows.filter(t=>(t.name+t.governorate+String(t.line)+t.phone+t.username).toLowerCase().includes(q.toLowerCase()) && (!gov || t.governorate===gov) && (!role || t.role===role)); document.querySelectorAll('#teamCards').forEach(el=>{ el.innerHTML = list.length ? list.map(t=>`<div class="panel" style="margin:0;cursor:pointer" onclick="openTechDetail('${encodeURIComponent(t.name)}')"><div style="display:flex;justify-content:space-between"><h3 style="margin:0">${miskEscape(t.name)}</h3><span class="status-badge">${miskEscape(t.role)}</span></div><p>📞 <b dir="ltr">${miskEscape(t.phone)}</b></p><p>📍 المحافظة: <b>${miskEscape(t.governorate)}</b></p><p>🗺️ الخط: <b>${miskEscape(String(t.line))}</b></p><p>👤 يوزر: ${miskEscape(t.username)}</p><hr><p>شغل: <b>${t.total}</b> | نشط: <b>${t.active}</b> | اتسلم: <b>${t.done}</b> | مشاكل: <b>${t.problem}</b> | عهدة: <b>${t.custody}</b></p></div>`).join('') : '<p>لا توجد نتائج</p>'; }); }; renderCards(); document.getElementById('teamSearch')?.addEventListener('input', e=>renderCards(e.target.value)); document.getElementById('teamGovFilter')?.addEventListener('change', ()=>renderCards(document.getElementById('teamSearch')?.value||'')); document.getElementById('teamRoleFilter')?.addEventListener('change', ()=>renderCards(document.getElementById('teamSearch')?.value||'')); }

/* صفحة الأرشيف - إصلاح جذري: تظهر في صفحتها بس، مش تحت المهام */
function renderArchivePage(){ let box=document.getElementById("archivePage"); if(!box) return; let lastPage=""; try{ lastPage=localStorage.getItem("misk_last_page")||""; }catch(e){} if(lastPage!=="archive"){ box.classList.add("hidden"); box.style.display="none"; return; } if(!archivePageDate) archivePageDate=todayStr(); let rows=typeof getArchiveRows==="function"?getArchiveRows(archivePageDate):(window.archivedJobs||[]); let isGlobalSearch=String(archivePageSearch||"").trim().length>=3; if(isGlobalSearch){ let q=String(archivePageSearch||"").trim().toLowerCase().replace(/\D/g,''); let qRaw=String(archivePageSearch||"").trim().toLowerCase(); rows=rows.filter(r=>{ let land=String(r.landline||r.order||"").replace(/\D/g,''); let mob=String(r.mobile||r.phone||"").replace(/\D/g,''); let name=String(r.customer_name||"").toLowerCase(); let serial=String(r.serial||"").toLowerCase(); let ord=String(r.order||"").toLowerCase(); if(/^\d+$/.test(qRaw)) return land.includes(q)||mob.includes(q)||ord.includes(qRaw); return name.includes(qRaw)||serial.includes(qRaw)||ord.includes(qRaw)||land.includes(q); }); } if(archivePageStatus&&archivePageStatus!=="all"){ rows=rows.filter(r=>String(r.status||"")===archivePageStatus); } box.classList.remove("hidden"); box.style.display="block"; box.innerHTML=`<div style="background:#1a2340;border-radius:16px;padding:16px;color:#fff"><h2 style="margin:0">الأرشيف</h2><p style="opacity:.8">اكتب الرقم الأرضي وهيجيبلك الأوردر من أي يوم - من غير ما تختار تاريخ</p><div style="display:flex;gap:8px;flex-wrap:wrap;margin:12px 0"><input type="date" id="arcDateInput" value="${archivePageDate.split("-").reverse().join("-")}" onchange="archivePageDate = this.value.split('-').reverse().join('-'); renderArchivePage()" style="padding:10px;border-radius:10px;border:0;flex:1"><input id="arcSearchInput" placeholder="🔍 اكتب الرقم الأرضي هنا - مثال: 549593" value="${miskEscape(archivePageSearch||"")}" oninput="archivePageSearch=this.value; renderArchivePage()" style="padding:10px;border-radius:10px;border:0;flex:2"><select id="arcStatusInput" onchange="archivePageStatus=this.value; renderArchivePage()" style="padding:10px;border-radius:10px;border:0"><option value="all" ${archivePageStatus==="all"?"selected":""}>كل الحالات</option><option value="تم التسليم" ${archivePageStatus==="تم التسليم"?"selected":""}>تم التسليم</option><option value="تأجيل" ${archivePageStatus==="تأجيل"?"selected":""}>تأجيل</option><option value="لم يتم الرد" ${archivePageStatus==="لم يتم الرد"?"selected":""}>لم يتم الرد</option><option value="رفض الزيارة" ${archivePageStatus==="رفض الزيارة"?"selected":""}>رفض الزيارة</option><option value="جديد" ${archivePageStatus==="جديد"?"selected":""}>جديد</option></select></div><div style="display:flex;gap:8px;flex-wrap:wrap"><button onclick="archiveJobs(false)" style="flex:1;padding:12px;border-radius:10px;border:0;background:#7c3aed;color:#fff;font-weight:800;cursor:pointer">📦 أرشفة اليوم</button><button onclick="archiveJobs(true)" style="flex:1;padding:12px;border-radius:10px;border:0;background:#22c55e;color:#fff;font-weight:800;cursor:pointer">✅ أرشفة تم التسليم بس</button><button onclick="exportArchive()" style="flex:1;padding:12px;border-radius:10px;border:0;background:#0ea5e9;color:#fff;font-weight:800;cursor:pointer">⬇️ تحميل الأرشيف</button><button onclick="downloadEndOfDay()" style="flex:1;padding:12px;border-radius:10px;border:0;background:#f59e0b;color:#fff;font-weight:800;cursor:pointer">📁 إنهاء اليوم ZIP</button></div><p style="margin:12px 0 0">${isGlobalSearch?`🔍 بتدور في كل الأرشيف على: <b>${miskEscape(archivePageSearch)}</b> - امسح البحث عشان ترجع لعرض اليوم`:`إجمالي المعروض: <b>${rows.length}</b> أوردر - بتاريخ: <b>${archivePageDate}</b>`}</p></div><div style="background:#16203a;border-radius:16px;margin-top:12px;overflow:auto;color:#fff;border:1px solid #2a3a65"><table style="width:100%;border-collapse:collapse;font-size:13px;color:#fff"><thead><tr><th style="padding:10px;text-align:right">العميل</th><th>الأوردر / الأرضي</th><th>الموبايل</th><th>الفني</th><th>السيريال</th><th>الحالة</th><th>ركب يوم ايه؟</th><th>الكومنت</th></tr></thead><tbody>${rows.slice(0,200).map(r=>`<tr style="border-top:1px solid #2a3a65"><td style="padding:10px">${miskEscape(r.customer_name||"")}</td><td>${miskEscape(r.landline||r.order||"")}</td><td>${miskEscape(r.mobile||"")}</td><td>${miskEscape(getJobTech(r)||"")}</td><td>${miskEscape(r.serial||"")}</td><td>${miskEscape(r.status||"")}</td><td><b>${miskEscape(r.archive_date||fmtDate(r.created_at)||"")}</b></td><td>${miskEscape(r.comment||"")}</td></tr>`).join("")||'<tr><td colspan="8" style="padding:20px;text-align:center">مفيش أرشيف بالرقم ده</td></tr>'}</tbody></table></div>`; } window.renderArchivePage = renderArchivePage;
