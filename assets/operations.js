/* MISK operations - Part 1/2 - رفع الشيت + الأرشيف + المخزن + الفريق */
'use strict';

// ===== رفع شيت الشغل - تكملة الدالة =====
async function uploadSheetFast(){
  // ... بداية الدالة زي ما هي عندك: قراءة الملفات + تجهيز toInsert + allToCheck ...
  // من هنا، الكود المتعدل:
  try{
    let orders = allToCheck.map(x=>String(x.order));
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

/* ===== الأرشيف ===== */
// FIX: بتجيب على دفعات، ومبترسمش لوحدها - الداشبورد هو اللي هيرسم
async function loadArchive(){
  try{
    let all=[], from=0;
    while(true){
      let {data, error} = await supabaseClient.from(ARCHIVE_TABLE).select("*").order("created_at",{ascending:false}).range(from, from+999);
      if(error) throw error;
      all = all.concat(data||[]);
      if((data||[]).length < 1000) break;
      from += 1000;
      if(all.length >= 50000) break;
    }
    archivedJobs = all;
  }catch(e){ console.log("loadArchive error", e); }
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
  // بعد الأرشفة، ارجع ارسم الأرشيف من جديد
  if(window.MiskDashboard && typeof window.MiskDashboard.refreshArchive === "function") window.MiskDashboard.refreshArchive();
}
function archiveTodayJobs(){ return archiveJobs(false); }

function getArchiveRows(date){
  if(!date) date = archivePageDate || "__all";
  let all = archivedJobs || [];
  if(!userObj?.isAdmin && userObj?.name){ all = all.filter(a=> normTechKey(getJobTech(a))===normTechKey(userObj.name)); }
  if(date==="__all" || !date) return all;
  return all.filter(a => (a.archive_date || fmtDate(a.created_at)) === date);
}

function exportArchive(mode){ let date = (archivePageDate && archivePageDate!=="__all") ? archivePageDate : todayStr(); let rows = getArchiveRows(archivePageDate); if(!rows.length) return alert("مفيش أرشيف لليوم ده"); if(!mode){ let choice = prompt("1 = الكل\n2 = تم التسليم بس\n3 = عليه ابديت بس\n4 = فاضي بس", "1"); if(choice === "2") mode = "done"; else if(choice === "3") mode = "updated"; else if(choice === "4") mode = "empty"; else mode = "all"; } if(mode === "done") rows = rows.filter(r => r.status === "تم التسليم"); if(mode === "updated") rows = rows.filter(r => r.comment && r.comment.trim() !== "" && r.status !== "تم التسليم"); if(mode === "empty") rows = rows.filter(r => !r.serial || r.serial === "لسه" || !r.status || r.status === "جديد"); if(!rows.length) return alert("مفيش شغل بالنوع ده"); let ws = XLSX.utils.json_to_sheet(rows.map(r => ({العميل:r.customer_name, الأوردر:r.order, الأرضي:r.landline, الموبايل:r.mobile, الفني:getJobTech(r), السيريال:r.serial, الحالة:r.status, الكومنت:r.comment, التاريخ:(r.archive_date||fmtDate(r.created_at))}))); let wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, "ارشيف"); XLSX.writeFile(wb, `ارشيف-${date}-${mode}.xlsx`); }

async function downloadEndOfDay(){ if(!userObj.isAdmin) return alert("الأدمن بس"); let date=todayStr(); let dayRows = (archivedJobs||[]).filter(a=> (a.archive_date||fmtDate(a.created_at))===date); if(!dayRows.length) return alert("مفيش أرشيف لليوم ده"); let done=dayRows.filter(j=>j.status==="تم التسليم"); let updated=dayRows.filter(j=>["تأجيل","لم يتم الرد","رفض الزيارة"].includes(j.status) || (j.comment||"").trim()!==""); let zip=new JSZip(); let folder=zip.folder("انهاء-اليوم-"+date); let ws1=XLSX.utils.json_to_sheet(done.map(r=>({العميل:r.customer_name, الأوردر:r.order, الأرضي:r.landline, الموبايل:r.mobile, الفني:getJobTech(r), السيريال:r.serial, الجهاز:r.device, تاريخ_القفل:r.archive_date||date, المستلم:r.recipient, Up_Down:r.up_down}))); let wb1=XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb1, ws1, "تم التسليم"); folder.file(`تم-التسليم-${date}.xlsx`, XLSX.write(wb1,{bookType:"xlsx", type:"array"})); let ws2=XLSX.utils.json_to_sheet(updated.map(r=>({العميل:r.customer_name, الأوردر:r.order, الأرضي:r.landline, الفني:getJobTech(r), الحالة:r.status, الكومنت:r.comment, السيريال:r.serial||""}))); let wb2=XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb2, ws2, "تأجيل-ابديت"); folder.file(`تأجيل-ابديت-${date}.xlsx`, XLSX.write(wb2,{bookType:"xlsx", type:"array"})); let blob=await zip.generateAsync({type:"blob"}); let a=document.createElement("a"); a.href=URL.createObjectURL(blob); a.download=`انهاء-اليوم-${date}.zip`; a.click(); }

async function deleteOneJob(){ if(!userObj.isAdmin) return alert("الأدمن بس"); let order=document.getElementById("delOrderId").value.trim(); if(!order) return alert("اكتب رقم الأوردر"); if(!confirm("متأكد تمسح الأوردر رقم "+order+"؟")) return; let {data}=await supabaseClient.from(TABLE).select("id").eq("order", order); if(!data || !data.length) return alert("رقم الأوردر ده مش موجود"); for(let r of data) await supabaseClient.from(TABLE).delete().eq("id", r.id); alert("تم مسح الأوردر رقم "+order); await refreshAfterAction(); }
async function deleteLandlineOnly(){ if(!userObj.isAdmin) return alert("الأدمن بس"); let order=document.getElementById("delOrderId").value.trim(); if(!order) return alert("اكتب رقم الأوردر"); if(!confirm("تمسح الرقم الأرضي بس من الأوردر رقم "+order+"؟")) return; await supabaseClient.from(TABLE).update({landline:""}).eq("order", order); alert("تم مسح الرقم الأرضي"); await refreshAfterAction(); }
async function deleteTableAll(tableName){ let totalDeleted = 0; for(let round=0; round<20; round++){ let {data, error} = await supabaseClient.from(tableName).select("id").limit(1000); if(error) throw error; if(!data || !data.length) break; let ids = data.map(x=>x.id); let {error: delErr} = await supabaseClient.from(tableName).delete().in("id", ids); if(delErr) throw delErr; totalDeleted += ids.length; if(ids.length < 1000) break; } return totalDeleted; }
async function deleteAllDataSuper(){ if(!userObj || !userObj.isSuper) return alert("Super Admin بس"); if(!confirm("متأكد تمسح كل حاجة؟")) return; if(!confirm("تأكيد أخير - مفيش رجوع")) return; try{ await deleteTableAll(TABLE); await deleteTableAll(ARCHIVE_TABLE); await deleteTableAll(WAREHOUSE_TABLE); }catch(e){ return alert("خطأ: "+e.message); } allJobs=[]; archivedJobs=[]; allWarehouse=[]; renderJobs(); renderWarehouse(); alert("تم مسح كل حاجة"); }

/* ===== المتابع ===== */
function saveFollowerPhone(){ let v=document.getElementById("followerPhone").value.trim(); try{ localStorage.setItem("misk_follower_"+todayStr(), v); }catch(e){} try{ localStorage.setItem("misk_follower_phone", v); }catch(e){} document.getElementById("followerMsg").innerText=v ? "اتحفظ رقم المتابع: "+v : ""; }
function clearFollowerPhone(){ try{ localStorage.removeItem("misk_follower_"+todayStr()); }catch(e){} try{ localStorage.removeItem("misk_follower_phone"); }catch(e){} document.getElementById("followerPhone").value=""; document.getElementById("followerMsg").innerText="تم مسح رقم المتابع"; }
function getFollowerPhone(){ try{ return localStorage.getItem("misk_follower_"+todayStr()) || localStorage.getItem("misk_follower_phone") || ""; }catch(e){ return ""; } }
function loadFollowerPhone(){ let v = getFollowerPhone(); let el = document.getElementById("followerPhone"); if(el && v){ el.value = v; document.getElementById("followerMsg").innerText = "اتحفظ رقم المتابع: " + v; } }

/* ===== الصور ===== */
async function compressImage(file){ return new Promise((res)=>{ const img = new Image(); const url = URL.createObjectURL(file); img.onload = ()=>{ const max = 1000; let w = img.width, h = img.height; if(w > max){ h = h * max / w; w = max; } if(h > max){ w = w * max / h; h = max; } const c = document.createElement("canvas"); c.width = w; c.height = h; c.getContext("2d").drawImage(img,0,0,w,h); URL.revokeObjectURL(url); c.toBlob(b=>res(b || file), "image/jpeg", 0.75); }; img.onerror = ()=>{ URL.revokeObjectURL(url); res(file); }; img.src = url; }); }
async function uploadPhoto(file, jobId, slot){ const compressed = await compressImage(file); file = new File([compressed], "photo.jpg", {type:"image/jpeg"}); let name=`${jobId}_${slot}_${Date.now()}.jpg`; let {error}=await supabaseClient.storage.from(BUCKET).upload(name, file); if(error){ alert("خطأ في الرفع: " + error.message); return null; } let {data}=supabaseClient.storage.from(BUCKET).getPublicUrl(name); return data.publicUrl; }
async function handlePhotoFile(f){ if(!f) return; const tempUrl = URL.createObjectURL(f); let j = allJobs.find(x=>String(x.id)===String(currentDetailId)); if(j){ j["photo"+(currentPhotoSlot+1)] = tempUrl; renderPhotos(j); } const banner=document.getElementById("uploadingBanner"); if(banner) banner.style.display="block"; let url=await uploadPhoto(f, currentDetailId, currentPhotoSlot); if(url){ let jj=allJobs.find(x=>String(x.id)===String(currentDetailId)); let upRes=await supabaseClient.from(TABLE).update({["photo"+(currentPhotoSlot+1)]:url}).eq("id", currentDetailId); if(upRes.error) alert("الصورة اترفعت بس متحفظتش: "+upRes.error.message); if(jj) jj["photo"+(currentPhotoSlot+1)]=url; renderPhotos(jj); } else { alert("الصورة متحملتش - اتأكد من النت"); } if(banner) banner.style.display="none"; closePhotoCam(); }
document.getElementById("photoInput")?.addEventListener("change", e=>{ let f=e.target.files[0]; e.target.value=""; handlePhotoFile(f); });
document.getElementById("photoGalleryInput")?.addEventListener("change", e=>{ let f=e.target.files[0]; e.target.value=""; handlePhotoFile(f); });

/* ===== الفنيين ===== */
function openAddTech(){ document.getElementById('addTechModal').style.display='flex'; }
function closeAddTech(){ document.getElementById('addTechModal').style.display='none'; }
async function saveTechnician(){ const name = document.getElementById('techName').value.trim(); const phone = document.getElementById('techPhone').value.trim(); const pass = document.getElementById('techPass').value.trim() || phone; const line = document.getElementById('techLine').value.trim(); const gov = document.getElementById('techGov').value.trim(); if(!name || !phone){ alert('اكتب اسم الفني ورقم الموبايل'); return; } let {error} = await supabaseClient.from('technicians').insert({username: name, name: name, password: pass, phone: phone, line: line, governorate: gov, role: 'tech'}); if(error){ let {error:err2} = await supabaseClient.from('technicians').update({name:name, password:pass, phone:phone, line:line, governorate:gov}).eq('username', name); if(err2){ let {error:err3} = await supabaseClient.from('technicians').update({name:name, password:pass, phone:phone, line:line, governorate:gov}).eq('phone', phone); if(err3){ alert('خطأ: '+err3.message); return; } } } document.getElementById('techMsg').textContent = 'تم اضافة ' + name; loadTechCount(); loadTechNames(); setTimeout(closeAddTech, 1500); }
async function deleteTechSafe(enc){ if(!userObj?.isAdmin) return alert("الأدمن بس"); let name=decodeURIComponent(enc||""); if(!name) return; if(!confirm("همسح الفني "+name+" ؟")) return; let {data}=await supabaseClient.from("technicians").select("id").or(`username.eq.${name},name.eq.${name}`); if(data && data.length){ for(let r of data){ await supabaseClient.from("technicians").delete().eq("id",r.id); } } else { let {error}=await supabaseClient.from("technicians").delete().eq("username",name); if(error) return alert("خطأ: "+error.message); } cachedTechNames=cachedTechNames.filter(n=>normTechKey(n)!==normTechKey(name)); const m=document.getElementById("techDetailModal"); if(m) m.remove(); alert("تم مسح الفني "+name); loadTechCount(); loadTechNames(); }

/* ===== التحديث التلقائي ===== */
async function refreshAfterAction(){
  let scrollY = window.scrollY;
  let keepSearch = searchQ, keepFilter = activeFilter, keepVisible = visibleCount;
  let keepArchiveDate = archivePageDate, keepArchiveSearch = archivePageSearch;
  await Promise.all([loadJobs(), loadWarehouse(), loadArchive()]);
  searchQ = keepSearch; activeFilter = keepFilter; visibleCount = keepVisible;
  archivePageDate = keepArchiveDate; archivePageSearch = keepArchiveSearch;
  try{ renderJobs(); }catch(e){}
  // FIX: مترسمش الأرشيف هنا - لو انت مش في صفحة الأرشيف، متعملش حاجة
  try{ if(document.getElementById("archivePage") && document.getElementById("archivePage").style.display !== "none") renderArchivePage(); }catch(e){}
  requestAnimationFrame(()=> window.scrollTo(0, scrollY));
}
async function silentRefreshNow(){ await refreshAfterAction(); }
function toggleAuto(){ refreshAfterAction(); alert("تم تحديث الصفحة"); }

// ===== يتبع في الجزء 2: المخزن + الفريق + renderArchivePage + تحميل الأرشيف بالصور =====
/* MISK operations - Part 2/2 - المخزن + الفريق + الأرشيف */

/* ===== صفحة المخزون ===== */
async function getInvTechs(){ if(cachedTechNames && cachedTechNames.length) return cachedTechNames; try{ let {data} = await supabaseClient.from("technicians").select("name,username,role"); let list = (data||[]).filter(t=> getRoleFromDb(t)==="tech").map(t=> techDisplayName(t)).filter(Boolean); if(list.length) return list; }catch(e){} let fromWh = allWarehouse.map(w=> String(w.tech||"").trim()).filter(Boolean); let fromJobs = allJobs.map(j=> getJobTech(j)).filter(Boolean); return [...new Set([...fromWh, ...fromJobs])].sort(); }

function renderInventoryPage(target){ let invEl = document.getElementById("inventoryPage"); if(invEl && invEl.classList.contains("hidden") && !target) return; let boxes = []; if(target) boxes.push(target); document.querySelectorAll("#inventoryPage").forEach(el=>{ if(!boxes.includes(el)) boxes.push(el); }); if(!boxes.length) return; let isAdmin = userObj?.isAdmin; let myName = String(userObj?.name||"").trim(); let list = isAdmin ? allWarehouse : allWarehouse.filter(w=> normTechKey(w.tech)===normTechKey(myName)); let inCustody = list.filter(w=> !isDeliveredWarehouse(w)); let delivered = list.filter(w=> isDeliveredWarehouse(w)); let search = (document.getElementById("invSearch")?.value||"").trim().toLowerCase(); let techF = document.getElementById("invFilterTech")?.value || ""; let display = [...list]; if(search) display = display.filter(w=> String(w.serial||"").toLowerCase().includes(search) || String(w.tech||"").toLowerCase().includes(search)); if(techF) display = display.filter(w=> normTechKey(w.tech)===normTechKey(techF)); let uploadBox = isAdmin ? `<div style="background:#eef2ff;border:2px dashed #7c3aed;border-radius:12px;padding:12px;margin-bottom:14px"><b>📤 رفع شيت المخزن</b><input type="file" id="warehouseUploadInput" accept=".xlsx,.xls,.csv" style="width:100%;margin:6px 0"><button onclick="uploadWarehouseSheet()" style="width:100%;padding:12px;border-radius:10px;border:0;background:#7c3aed;color:#fff;font-weight:800;cursor:pointer">رفع الشيت الآن</button><p id="warehouseUploadMsg" style="text-align:center;font-size:13px;margin:6px 0 0"></p></div>` : ''; let actionsBox = isAdmin ? `<div class="inv-actions"><button class="primary" onclick="openAddSerialModal()">+ إضافة سيريال</button><button class="primary" onclick="openTransferSerialModal()">نقل سيريال</button></div>` : ''; let html = `<div class="inv-metrics"><div class="inv-metric"><strong>${list.length}</strong><small>إجمالي المخزن</small></div><div class="inv-metric"><strong>${inCustody.length}</strong><small>في العهدة</small></div><div class="inv-metric"><strong>${delivered.length}</strong><small>تم تركيبه</small></div></div>${uploadBox}${actionsBox}<button onclick="downloadWarehouseExcel()" style="width:100%;margin-bottom:10px;padding:12px;border-radius:10px;border:0;background:#111;color:#fff;font-weight:800">تحميل شيت اكسيل</button><div style="display:flex;gap:10px;margin-bottom:14px;flex-wrap:wrap"><input id="invSearch" placeholder="ابحث بسيريال أو اسم فني..." oninput="renderInventoryPage()" style="flex:1;min-width:180px" value="${miskEscape(search)}"><select id="invFilterTech" onchange="renderInventoryPage()"><option value="">كل الفنيين</option></select></div><div id="inventoryTableWrap"><table id="inventoryTable"><thead><tr><th>السيريال</th><th>اسم الفني</th><th>الموديل</th><th>المحافظة</th><th>الحالة</th><th>تاريخ الاستلام</th></tr></thead><tbody>${display.map(w=>{ let isDel = isDeliveredWarehouse(w); return `<tr><td>${miskEscape(w.serial)}</td><td>${miskEscape(w.tech||"")}</td><td>${miskEscape(w.model||"")}</td><td>${miskEscape(w.province||"")}</td><td>${isDel ? '<span class="status-badge">تم تركيبه</span>' : '<span class="status-badge success">في العهدة</span>'}</td><td>${miskEscape(w.date_received||"")}</td></tr>`; }).join('') || '<tr><td colspan="6" style="text-align:center;padding:20px;color:#a8b4c6">مفيش سيريالات</td></tr>'}</tbody></table></div><p>إجمالي: ${display.length} سيريال</p>`; boxes.forEach(box=>{ box.innerHTML = html; box.classList.remove("hidden"); box.removeAttribute("hidden"); box.style.display = "block"; }); getInvTechs().then(techs=>{ document.querySelectorAll("#invFilterTech").forEach(sel=>{ sel.innerHTML = `<option value="">كل الفنيين</option>` + techs.map(t=>`<option value="${miskEscape(t)}">${miskEscape(t)}</option>`).join(''); if(techF) sel.value = techF; }); }); }

function closeInvModal(){ document.getElementById("invModal")?.remove(); }
async function openAddSerialModal(){ if(!userObj?.isAdmin) return alert("الأدمن بس"); closeInvModal(); let techs = await getInvTechs(); let m = document.createElement("div"); m.id="invModal"; m.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:9999;display:flex;align-items:center;justify-content:center;padding:12px"; m.innerHTML = `<div style="background:#fff;width:100%;max-width:480px;border-radius:14px;padding:18px"><div style="display:flex;justify-content:space-between"><h3 style="margin:0">+ إضافة سيريال</h3><button onclick="closeInvModal()" style="background:#ff4757;color:#fff;border:0;border-radius:8px;padding:6px 12px">X</button></div><label>السيريال *</label><input id="newSerial" placeholder="اكتب السيريال"><label>الفني *</label><select id="newSerialTech"><option value="">اختر الفني</option>${techs.map(t=>`<option value="${miskEscape(t)}">${miskEscape(t)}</option>`).join('')}</select><label>الموديل</label><input id="newSerialModel" placeholder="مثال: ONT"><label>المحافظة</label><input id="newSerialProv" placeholder="مثال: القاهرة"><label>تاريخ الاستلام</label><input id="newSerialDate" value="${todayStr()}"><button onclick="saveNewSerial()" style="width:100%;background:#7c3aed;color:#fff;border:0;padding:12px;border-radius:10px;font-weight:800">حفظ السيريال</button><p id="newSerialMsg"></p></div>`; m.onclick=e=>{ if(e.target===m) closeInvModal(); }; document.body.appendChild(m); document.getElementById("newSerial")?.focus(); }
async function saveNewSerial(){ if(!userObj?.isAdmin) return alert("الأدمن بس"); let serial = cleanSerial(document.getElementById("newSerial")?.value||""); let tech = (document.getElementById("newSerialTech")?.value||"").trim(); let model = (document.getElementById("newSerialModel")?.value||"").trim(); let prov = (document.getElementById("newSerialProv")?.value||"").trim(); let dateR = (document.getElementById("newSerialDate")?.value||todayStr()).trim(); if(!serial) return alert("اكتب السيريال الأول"); if(!tech) return alert("اختر الفني"); let {data:ex} = await supabaseClient.from(WAREHOUSE_TABLE).select("id").eq("serial",serial).maybeSingle(); if(ex) return alert("السيريال ده موجود قبل كده"); let {error} = await supabaseClient.from(WAREHOUSE_TABLE).insert([{serial, tech, model, province:prov, date_received:dateR, status:"في العهدة", comment:""}]); if(error) return alert("خطأ: "+error.message); closeInvModal(); await refreshAfterAction(); renderInventoryPage(); alert("تم "+serial+" اتضاف لـ "+tech); }
async function uploadWarehouseSheet(){ let f = document.getElementById("warehouseInput")?.files?.[0] || document.getElementById("warehouseUploadInput")?.files?.[0] || null; if(!f) return alert("اختار ملف المخزن الأول"); if(!userObj?.isAdmin) return alert("الأدمن بس"); let msgEl = document.getElementById("warehouseUploadMsg"); if(msgEl) msgEl.innerText="جاري القراءة..."; let buf=await f.arrayBuffer(); let wb=XLSX.read(buf,{type:"array"}); let rows = parseWarehouseRowsFromSheet(wb, f.name); if(!rows.length) return alert("مفيش سيريالات في الشيت ده"); let serials = rows.map(r=>r.serial); let oldMap = new Map(); for(let i=0;i<serials.length;i+=500){ let {data:ex} = await supabaseClient.from(WAREHOUSE_TABLE).select("*").in("serial", serials.slice(i,i+500)); (ex||[]).forEach(x=> oldMap.set(String(x.serial), x)); } let finalRows = rows.map(r=>{ let old = oldMap.get(r.serial); if(!old) return r; let oldTech = String(old.tech||"").trim(); let newTech = String(r.tech||"").trim(); let history = String(old.comment||"").trim(); if(oldTech && newTech && oldTech !== newTech){ let moveNote = `نقل من ${oldTech} إلى ${newTech} بتاريخ ${todayStr()}`; if(!history.includes(moveNote)) history = (history ? history + " | " : "") + moveNote; } return {...r, comment: history}; }); if(msgEl) msgEl.innerText=`لقيت ${finalRows.length} سيريال - جاري الرفع...`; for(let i=0;i<finalRows.length;i+=500){ let chunk = finalRows.slice(i, i+500); let {error} = await supabaseClient.from(WAREHOUSE_TABLE).upsert(chunk, {onConflict:'serial'}); if(error){ alert("خطأ في الرفع: "+error.message); return; } if(msgEl) msgEl.innerText=`جاري... ${Math.min(i+500, finalRows.length)} من ${finalRows.length}`; } if(msgEl) msgEl.innerText=`تم ${finalRows.length} سيريال`; await refreshAfterAction(); renderInventoryPage(); }
async function addOneSerial(){ if(!userObj?.isAdmin) return alert("الأدمن بس"); let serial = cleanSerial(document.getElementById("oneSerial")?.value||""); let tech = (document.getElementById("oneTechSearch")?.value||"").trim(); let model = (document.getElementById("oneModel")?.value||"").trim(); let phone = (document.getElementById("onePhone")?.value||"").trim(); let gov = (document.getElementById("oneGov")?.value||"").trim(); if(!serial) return alert("اكتب السيريال"); if(!tech) return alert("اختار الفني"); let {data:ex} = await supabaseClient.from(WAREHOUSE_TABLE).select("id").eq("serial",serial).maybeSingle(); if(ex) return alert("السيريال ده موجود قبل كده"); let {error} = await supabaseClient.from(WAREHOUSE_TABLE).insert([{serial, tech, model, customer_phone:phone, province:gov, date_received:todayStr(), status:"في العهدة", comment:""}]); if(error) return alert("خطأ: "+error.message); document.getElementById("oneSerialMsg").innerText = "تم "+serial+" لـ "+tech; await refreshAfterAction(); }
async function transferOneSerial(){ if(!userObj?.isAdmin) return alert("الأدمن بس"); let serial = cleanSerial(prompt("اكتب السيريال اللي هتنقله")||""); if(!serial) return; let toTech = (prompt("انقله لمين؟ اكتب اسم الفني")||"").trim(); if(!toTech) return; let {data:ex} = await supabaseClient.from(WAREHOUSE_TABLE).select("*").eq("serial",serial).maybeSingle(); if(!ex) return alert("السيريال مش موجود"); let {error} = await supabaseClient.from(WAREHOUSE_TABLE).update({tech:toTech, comment:(ex.comment||"")+" | نقل إلى "+toTech+" بتاريخ "+todayStr()}).eq("id", ex.id); if(error) return alert("خطأ: "+error.message); alert("تم نقل "+serial+" إلى "+toTech); await refreshAfterAction(); }
async function transferTechCustody(){ if(!userObj?.isAdmin) return alert("الأدمن بس"); let from = (document.getElementById("custodyFromTech")?.value||"").trim(); let to = (document.getElementById("custodyToTech")?.value||"").trim(); if(!from || !to) return alert("اكتب من فني وإلى فني"); let {data} = await supabaseClient.from(WAREHOUSE_TABLE).select("id,comment").eq("tech", from); if(!data?.length) return alert("الفني ده معندوش عهدة"); for(let r of data) await supabaseClient.from(WAREHOUSE_TABLE).update({tech:to, comment:(r.comment||"")+" | نقل عهدة من "+from+" إلى "+to+" بتاريخ "+todayStr()}).eq("id", r.id); document.getElementById("custodyMsg").innerText = `تم نقل ${data.length} جهاز من ${from} إلى ${to}`; await refreshAfterAction(); }
async function clearTechCustody(){ if(!userObj?.isAdmin) return alert("الأدمن بس"); let from = (document.getElementById("custodyFromTech")?.value||"").trim(); if(!from) return alert("اكتب اسم الفني"); if(!confirm("همسح عهدة "+from+" كلها؟")) return; await supabaseClient.from(WAREHOUSE_TABLE).delete().eq("tech", from); document.getElementById("custodyMsg").innerText = "تم مسح عهدة "+from; await refreshAfterAction(); }
async function openTransferSerialModal(){ if(!userObj?.isAdmin) return alert("الأدمن بس"); await transferOneSerial(); }

/* ===== صفحة الفريق ===== */
async function renderTeamPage(target){ let boxes = []; if(target) boxes.push(target); document.querySelectorAll("#teamPage").forEach(el=>{ if(!boxes.includes(el)) boxes.push(el); }); if(!boxes.length) return; boxes.forEach(b=>{ b.innerHTML = '<div class="panel"><h2>فريق العمل</h2><p>جارٍ تحميل...</p></div>'; }); let techs = []; try{ let { data, error } = await supabaseClient.from('technicians').select('*').order('name'); if(!error && Array.isArray(data)) techs = data; }catch(e){} let rows = techs.map(t=>{ const name = String(t.name||t.username||'').trim(); const myJobs = (allJobs||[]).filter(j=>normTechKey(getJobTech(j))===normTechKey(name)); const custody = (allWarehouse||[]).filter(w=>normTechKey(w.tech)===normTechKey(name) && !isDeliveredWarehouse(w)).length; return { name, phone: t.phone||'غير مسجل', governorate: String(t.governorate||'غير محدد').trim(), line: (t.line ?? 'غير محدد'), username: t.username||'—', role: getRoleFromDb(t), active: myJobs.filter(j=>j.status!=='تم التسليم').length, done: myJobs.filter(j=>j.status==='تم التسليم').length, problem: myJobs.filter(j=>['تأجيل','لم يتم الرد','رفض الزيارة'].includes(j.status)).length, total: myJobs.length, custody }; }); rows.sort((a,b)=>a.name.localeCompare(b.name,'ar')); const govs = [...new Set(rows.map(r=>r.governorate))].sort(); const html = `<div class="panel"><h2>فريق العمل - ${rows.length} فني</h2><div style="display:flex;gap:8px;flex-wrap:wrap;margin:10px 0"><input id="teamSearch" placeholder="ابحث باسم الفني أو المحافظة أو الخط" style="flex:1;min-width:200px;padding:10px"><select id="teamGovFilter" style="padding:10px"><option value="">كل المحافظات</option>${govs.map(g=>`<option>${miskEscape(g)}</option>`).join('')}</select><select id="teamRoleFilter" style="padding:10px"><option value="">كل الأدوار</option><option value="tech">فنيين فقط</option><option value="admin">أدمن فقط</option><option value="super_admin">Super Admin</option></select></div><div id="teamCards" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:12px"></div></div>`; boxes.forEach(box=>{ box.innerHTML = html; box.classList.remove("hidden"); box.removeAttribute("hidden"); box.style.display = "block"; }); const renderCards = (q='')=>{ const gov = document.getElementById('teamGovFilter')?.value || ''; const role = document.getElementById('teamRoleFilter')?.value || ''; const list = rows.filter(t=>(t.name+t.governorate+String(t.line)+t.phone+t.username).toLowerCase().includes(q.toLowerCase()) && (!gov || t.governorate===gov) && (!role || t.role===role)); document.querySelectorAll('#teamCards').forEach(el=>{ el.innerHTML = list.length ? list.map(t=>`<div class="panel" style="margin:0;cursor:pointer" onclick="openTechDetail('${encodeURIComponent(t.name)}')"><div style="display:flex;justify-content:space-between"><h3 style="margin:0">${miskEscape(t.name)}</h3><span class="status-badge">${miskEscape(t.role)}</span></div><p>📞 <b dir="ltr">${miskEscape(t.phone)}</b></p><p>📍 المحافظة: <b>${miskEscape(t.governorate)}</b></p><p>🗺️ الخط: <b>${miskEscape(String(t.line))}</b></p><p>👤 يوزر: ${miskEscape(t.username)}</p><hr><p>شغل: <b>${t.total}</b> | نشط: <b>${t.active}</b> | اتسلم: <b>${t.done}</b> | مشاكل: <b>${t.problem}</b> | عهدة: <b>${t.custody}</b></p></div>`).join('') : '<p>لا توجد نتائج</p>'; }); }; renderCards(); document.getElementById('teamSearch')?.addEventListener('input', e=>renderCards(e.target.value)); document.getElementById('teamGovFilter')?.addEventListener('change', ()=>renderCards(document.getElementById('teamSearch')?.value||'')); document.getElementById('teamRoleFilter')?.addEventListener('change', ()=>renderCards(document.getElementById('teamSearch')?.value||'')); }

/* ===== صفحة الأرشيف - النسخة النضيفة ===== */
function renderArchivePage(target){
  let rows = getArchiveRows();
  if(archivePageStatus && archivePageStatus !== "all"){
    rows = rows.filter(r => String(r.status||"") === archivePageStatus);
  }
  if(archivePageSearch){
    let q = String(archivePageSearch).toLowerCase();
    rows = rows.filter(r => (String(r.customer_name||"") + " " + String(r.order||"") + " " + String(r.serial||"") + " " + getJobTech(r) + " " + String(r.landline||"") + " " + String(r.mobile||"")).toLowerCase().includes(q));
  }
  let done = rows.filter(r => r.status === "تم التسليم").length;
  let problem = rows.filter(r => ["تأجيل","لم يتم الرد","رفض الزيارة"].includes(r.status)).length;
  let cardsHtml = !rows.length
    ? `<p style="text-align:center;padding:30px;color:#94a3b8">مفيش أرشيف بالفلاتر دي</p>`
    : rows.slice(0,500).map(j => {
        let photo = j.photo_front || j.photo1 || j.photo_back || j.photo2 || "";
        return `<div class="archive-card" onclick="openDetails('${j.id}')" style="background:#fff;color:#000;margin:0 0 10px;border-radius:16px;padding:14px;display:flex;gap:12px;align-items:center;cursor:pointer">
          ${photo ? `<img src="${miskEscape(photo)}" loading="lazy" onerror="this.style.display='none'" style="width:56px;height:56px;object-fit:cover;border-radius:10px">` : `<div style="width:56px;height:56px;border-radius:10px;background:#f1f5f9;display:flex;align-items:center;justify-content:center;font-size:22px">🗂️</div>`}
          <div style="flex:1;min-width:0">
            <div style="font-weight:900;font-size:15px">${miskEscape(j.customer_name||"عميل غير محدد")} - ${miskEscape(j.order||"-")}</div>
            <div style="font-size:12px;color:#64748b;line-height:1.7">الأرضي: ${miskEscape(j.landline||"-")} | الموبايل: ${miskEscape(j.mobile||"-")}<br>الفني: ${miskEscape(getJobTech(j)||"غير مسند")} | السيريال: ${miskEscape(j.serial||"غير مسجل")} | المستلم: ${miskEscape(j.recipient||"-")}<br>${miskEscape(j.comment||"")}</div>
          </div>
          <span style="padding:6px 12px;border-radius:50px;font-size:12px;font-weight:800;background:#dcfce7">${miskEscape(j.status||"جديد")}</span>
        </div>`;
      }).join("");
  let filtersHtml = `
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px">
      <input type="date" id="archiveDateInput" value="${archivePageDate && archivePageDate !== "__all" ? archivePageDate.split("-").reverse().join("-") : ""}" onchange="archivePageDate = isoToDisplay(this.value); renderArchivePage()" style="flex:1;min-width:150px;padding:11px;border-radius:10px;border:1px solid #ddd;background:#fff;color:#000">
      <input type="search" id="archiveSearchInput" placeholder="بحث باسم العميل / الأوردر / السيريال" value="${miskEscape(archivePageSearch||"")}" oninput="archivePageSearch = this.value; renderArchivePage()" style="flex:2;min-width:180px;padding:11px;border-radius:10px;border:1px solid #ddd;background:#fff;color:#000">
      <select id="archiveStatusInput" onchange="archivePageStatus = this.value; renderArchivePage()" style="flex:1;min-width:140px;padding:11px;border-radius:10px;border:1px solid #ddd;background:#fff;color:#000">
        <option value="all" ${archivePageStatus==="all"?"selected":""}>كل الحالات</option>
        <option value="تم التسليم" ${archivePageStatus==="تم التسليم"?"selected":""}>تم التسليم</option>
        <option value="تأجيل" ${archivePageStatus==="تأجيل"?"selected":""}>تأجيل</option>
        <option value="لم يتم الرد" ${archivePageStatus==="لم يتم الرد"?"selected":""}>لم يتم الرد</option>
        <option value="رفض الزيارة" ${archivePageStatus==="رفض الزيارة"?"selected":""}>رفض الزيارة</option>
      </select>
    </div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px">
      <button class="btn" onclick="archivePageDate='__all'; renderArchivePage()" style="flex:1;padding:11px">كل الأرشيف</button>
      <button class="btn" onclick="downloadDayArchiveWithPhotos()" style="flex:1;padding:11px">📥 تحميل أرشيف اليوم بالصور</button>
      <button class="btn" onclick="exportArchive()" style="flex:1;padding:11px">⬇ تصدير اكسيل</button>
      <button class="btn" onclick="downloadEndOfDay()" style="flex:1;padding:11px">📦 انهاء اليوم ZIP</button>
    </div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px">
      <button class="btn" onclick="archiveJobs(true)" style="flex:1">📥 أرشيف المسلم بس</button>
      <button class="btn" onclick="archiveTodayJobs()" style="flex:1">📥 أرشيف الكل وفضي المهام</button>
    </div>
    <p id="archiveMsg" style="font-size:13px;color:#94a3b8;margin:0 0 12px">الأرشيف: ${rows.length} أوردر | تم التسليم: ${done} | مشاكل: ${problem}</p>
    <div id="archiveList">${cardsHtml}</div>`;
  // FIX: ارسم دايما في archivePage بتاعة الداشبورد بس - مفيش oldList ولا holder
  let box = target || document.getElementById("archivePage");
  if(box){
    box.innerHTML = filtersHtml;
    box.classList.remove("hidden");
    box.style.display = "block";
  }
}

/* ===== تحميل أرشيف اليوم بالصور - FIX: 5 صور مع بعض ===== */
async function downloadDayArchiveWithPhotos(dateStr){
  let date = dateStr || archivePageDate || todayStr();
  if(date === "__all") date = todayStr();
  if(!window.ExcelJS) return alert("مكتبة ExcelJS مش متحملة - اتأكد انك ضفت السطر بتاعها في index.html");
  let dayJobs = (archivedJobs||[]).filter(j => (j.archive_date || fmtDate(j.created_at) || "") === date);
  if(!dayJobs.length) dayJobs = (allJobs||[]).filter(j => (j.delivered_date || j.date || "") === date);
  if(!dayJobs.length) return alert("مفيش أوردرات في اليوم ده: " + date);
  let msgEl = document.getElementById("archiveMsg");
  if(msgEl) msgEl.innerText = "جاري تجهيز " + dayJobs.length + " أوردر بالصور... استنى شوية";
  let wb = new ExcelJS.Workbook();
  let ws = wb.addWorksheet("ارشيف " + date);
  ws.columns = [
    { header: "العميل", key: "customer", width: 25 },
    { header: "الأوردر", key: "order", width: 18 },
    { header: "الأرضي", key: "landline", width: 18 },
    { header: "الموبايل", key: "mobile", width: 18 },
    { header: "السيريال", key: "serial", width: 20 },
    { header: "الجهاز", key: "device", width: 15 },
    { header: "الفني", key: "tech", width: 20 },
    { header: "المستلم", key: "recipient", width: 15 },
    { header: "Up/Down", key: "updown", width: 12 },
    { header: "الحالة", key: "status", width: 15 },
    { header: "التاريخ", key: "date", width: 15 },
    { header: "وش الجهاز", key: "p1", width: 25 },
    { header: "ضهر الجهاز", key: "p2", width: 25 },
    { header: "الايصال والبطاقة", key: "p3", width: 25 },
  ];
  // FIX: حمّل الصور 5 مع بعض بدل واحد واحد
  async function fetchPhoto(url){
    if(!url) return null;
    try{
      let res = await fetch(url);
      if(!res.ok) return null;
      return await res.arrayBuffer();
    }catch(e){ return null; }
  }
  for(let start=0; start<dayJobs.length; start+=5){
    let batch = dayJobs.slice(start, start+5);
    let batchResults = await Promise.all(batch.map(async (j)=>{
      let row = ws.addRow({ customer: j.customer_name||"", order: j.order||"", landline: j.landline||"", mobile: j.mobile||"", serial: j.serial||"", device: j.device||"", tech: getJobTech(j), recipient: j.recipient||"", updown: j.up_down||"", status: j.status||"", date: j.archive_date||j.delivered_date||j.date||"", p1:"", p2:"", p3:"" });
      let photos = [j.photo_front||j.photo1||"", j.photo_back||j.photo2||"", j.photo_receipt||j.photo3||""];
      let bufs = await Promise.all(photos.map(u=>fetchPhoto(u)));
      return { row, bufs };
    }));
    for(let {row, bufs} of batchResults){
      for(let k=0;k<3;k++){
        if(!bufs[k]) continue;
        try{
          let imgId = wb.addImage({ buffer: bufs[k], extension: "jpeg" });
          ws.addImage(imgId, { tl: { col: 11+k, row: row.number-1 }, ext: { width: 150, height: 150 } });
          ws.getRow(row.number).height = 115;
        }catch(e){}
      }
    }
    if(msgEl) msgEl.innerText = `جاري تجهيز ${Math.min(start+5, dayJobs.length)} من ${dayJobs.length}...`;
  }
  let buf = await wb.xlsx.writeBuffer();
  let a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([buf], {type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}));
  a.download = "ارشيف-بالصور-" + date + ".xlsx"; a.click();
  if(msgEl) msgEl.innerText = "تم تحميل " + dayJobs.length + " أوردر بالصور";
}
