(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const DB_NAME = "smart-photo-organiser";
  const DB_VERSION = 2;
  const STORE = "photos";
  const IMAGE_EXT = /\.(jpe?g|png|gif|webp|bmp|avif|heic|heif|tif?f)$/i;
  let db = null, records = [], drives = [], currentView = "all", toastTimer = null, scanBusy = false;
  let pendingDriveLabel = "", activeDriveId = "all";
  let activeObjectUrls = new Set();

  function notify(message) {
    const el = $("toast"); el.textContent = message; el.classList.add("show");
    clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove("show"), 3000);
  }
  function openDB() {
    return new Promise((resolve, reject) => {
      if (!("indexedDB" in window)) return reject(new Error("This browser does not support local catalogue storage."));
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains(STORE)) {
          const store = database.createObjectStore(STORE, { keyPath: "id" });
          store.createIndex("hash", "hash", { unique: false });
          store.createIndex("source", "source", { unique: false });
        }
        if (!database.objectStoreNames.contains("drives")) database.createObjectStore("drives", { keyPath: "id" });
        if (request.transaction.objectStoreNames.contains("photos")) {
          const store = request.transaction.objectStore("photos");
          if (!store.indexNames.contains("driveId")) store.createIndex("driveId", "driveId", { unique: false });
          const cursor = store.openCursor();
          cursor.onsuccess = () => { const c = cursor.result; if (c) { const value = c.value; if (!value.driveId) { value.driveId = "legacy-local"; c.update(value); } c.continue(); } };
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error("Could not open local catalogue."));
    });
  }
  function txStore(mode = "readonly") { return db.transaction(STORE, mode).objectStore(STORE); }
  function driveStore(mode = "readonly") { return db.transaction("drives", mode).objectStore("drives"); }
  function getAllDrives() { return new Promise((resolve, reject) => { const r = driveStore().getAll(); r.onsuccess = () => resolve(r.result || []); r.onerror = () => reject(r.error); }); }
  function saveDrive(drive) { return new Promise((resolve, reject) => { const r = driveStore("readwrite").put(drive); r.onsuccess = resolve; r.onerror = () => reject(r.error); }); }
  function deleteDrive(id) { return new Promise((resolve, reject) => { const tx = db.transaction(["drives", STORE], "readwrite"); tx.objectStore("drives").delete(id); const req = tx.objectStore(STORE).index("driveId").openCursor(IDBKeyRange.only(id)); req.onsuccess = () => { const c = req.result; if (c) { c.delete(); c.continue(); } }; tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); }); }
  function getAll() {
    return new Promise((resolve, reject) => {
      const req = txStore().getAll(); req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  }
  function saveRecord(record) {
    return new Promise((resolve, reject) => {
      const req = txStore("readwrite").put(record);
      req.onsuccess = () => resolve(); req.onerror = () => reject(req.error);
    });
  }
  function clearRecords() {
    return new Promise((resolve, reject) => {
      const req = txStore("readwrite").clear();
      req.onsuccess = () => resolve(); req.onerror = () => reject(req.error);
    });
  }
  const fileId = (file, path) => `${path}|${file.name}|${file.size}|${file.lastModified}`;
  function formatBytes(bytes) {
    if (!bytes) return "0 B";
    const units = ["B", "KB", "MB", "GB"]; const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), 3);
    return `${(bytes / (1024 ** i)).toFixed(i ? 1 : 0)} ${units[i]}`;
  }
  function formatDate(ts) {
    if (!ts) return "Date unavailable";
    return new Intl.DateTimeFormat(undefined, { year: "numeric", month: "short", day: "numeric" }).format(new Date(ts));
  }
  function isImage(file) { return file.type.startsWith("image/") || IMAGE_EXT.test(file.name); }
  async function hashFile(file) {
    if (!crypto.subtle) return "";
    const buffer = await file.arrayBuffer();
    const digest = await crypto.subtle.digest("SHA-256", buffer);
    return [...new Uint8Array(digest)].map(x => x.toString(16).padStart(2, "0")).join("");
  }
  function makeThumb(file) {
    return new Promise((resolve) => {
      const url = URL.createObjectURL(file); activeObjectUrls.add(url);
      const img = new Image();
      img.onload = () => {
        const max = 360, scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(blob => {
          URL.revokeObjectURL(url); activeObjectUrls.delete(url);
          resolve(blob || null);
        }, "image/jpeg", .78);
      };
      img.onerror = () => { URL.revokeObjectURL(url); activeObjectUrls.delete(url); resolve(null); };
      img.src = url;
    });
  }
  function setProgress(done, total, label) {
    const pct = total ? Math.round(done / total * 100) : 0;
    $("scan-progress").style.width = `${pct}%`;
    $("scan-progress-label").textContent = `${pct}%`;
    $("scan-detail").textContent = label || `${done} of ${total} files checked`;
  }
  async function scanFiles(fileList, sourceLabel, driveId = "legacy-local") {
    if (scanBusy) return;
    const files = [...fileList].filter(isImage);
    if (!files.length) { notify("No supported image files found in that selection."); return; }
    scanBusy = true; $("scan-panel").hidden = false; $("empty-state").hidden = true;
    $("scan-title").textContent = `Scanning ${sourceLabel}…`;
    $("scan-progress").style.width = "0%"; $("scan-progress-label").textContent = "0%";
    const start = performance.now(); let added = 0, skipped = 0, failed = 0;
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const relative = file.webkitRelativePath || file.name;
      const source = sourceLabel;
      const id = fileId(file, `${source}/${relative}`);
      try {
        const recordId = `${driveId}|${id}`;
        const existing = records.find(r => (r.id === recordId || r.id === id) && (r.driveId || "legacy-local") === driveId);
        if (existing) { skipped++; setProgress(i + 1, files.length, `${file.name} · already indexed`); continue; }
        const thumb = await makeThumb(file);
        if (!thumb) { failed++; setProgress(i + 1, files.length, `${file.name} · preview unavailable`); continue; }
        let hash = "";
        try { hash = await hashFile(file); } catch (_) { /* Hashing is optional; preview still succeeds. */ }
        const record = {
          id: recordId, driveId, name: file.name, path: relative, source,
          size: file.size, modified: file.lastModified || 0,
          type: file.type || "image/unknown", width: 0, height: 0,
          hash, thumb, indexedAt: Date.now()
        };
        await saveRecord(record);
        records.push(record); added++;
      } catch (error) {
        failed++;
      }
      setProgress(i + 1, files.length, `${file.name} · ${i + 1} of ${files.length}`);
      if (i % 4 === 3) await new Promise(resolve => setTimeout(resolve, 0));
    }
    scanBusy = false;
    $("scan-title").textContent = "Scan complete";
    $("scan-detail").textContent = `${added} added · ${skipped} already indexed · ${failed} could not be previewed`;
    $("scan-progress-label").textContent = "100%";
    $("scan-progress").style.width = "100%";
    await refresh();
    notify(`Scan complete: ${added} photos added.`);
    setTimeout(() => { $("scan-panel").hidden = true; }, 4500);
    $("folder-picker").value = ""; $("files-picker").value = "";
    const seconds = Math.max(1, Math.round((performance.now() - start) / 1000));
    console.info(`Local scan completed in ${seconds}s`);
  }
  function duplicates() {
    const groups = new Map();
    records.forEach(r => { if (r.hash) { if (!groups.has(r.hash)) groups.set(r.hash, []); groups.get(r.hash).push(r); } });
    return [...groups.values()].filter(group => group.length > 1);
  }
  function safeText(value) { return String(value ?? "").replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch])); }
  function thumbUrl(blob) {
    const url = URL.createObjectURL(blob); activeObjectUrls.add(url); return url;
  }
  function revokeThumbUrls() {
    for (const url of activeObjectUrls) URL.revokeObjectURL(url);
    activeObjectUrls.clear();
  }
  function visibleRecords() {
    const q = $("search-input").value.trim().toLowerCase();
    let list = [...records];
    if (activeDriveId !== "all") list = list.filter(r => r.driveId === activeDriveId);
    if (q) list = list.filter(r => `${r.name} ${r.path} ${r.source}`.toLowerCase().includes(q));
    const sort = $("sort-select").value;
    list.sort((a,b) => sort === "oldest" ? a.modified-b.modified : sort === "name" ? a.name.localeCompare(b.name) : sort === "largest" ? b.size-a.size : b.modified-a.modified);
    return list;
  }
  function showView(view) {
    currentView = view;
    document.querySelectorAll(".nav-item").forEach(btn => btn.classList.toggle("active", btn.dataset.view === view));
    $("page-title").textContent = view === "all" ? "All photos" : view === "folders" ? "Folders" : view === "storage" ? "Storage devices" : "Exact duplicates";
    $("photo-view").hidden = view !== "all";
    $("folder-view").hidden = view !== "folders";
    $("storage-view").hidden = view !== "storage";
    $("duplicate-view").hidden = view !== "duplicates";
    $("empty-state").hidden = records.length !== 0 || view !== "all";
    if (view === "all") renderPhotos();
    if (view === "folders") renderFolders();
    if (view === "storage") renderStorage();
    if (view === "duplicates") renderDuplicates();
    $("sidebar").classList.remove("open");
  }
  function renderPhotos() {
    revokeThumbUrls();
    const list = visibleRecords();
    $("nav-all").textContent = String(activeDriveId === "all" ? records.length : records.filter(r => r.driveId === activeDriveId).length);
    $("nav-drives").textContent = String(drives.length);
    $("nav-duplicates").textContent = String(duplicates().reduce((n,g) => n + g.length, 0));
    $("result-count").textContent = `${list.length} photo${list.length === 1 ? "" : "s"}`;
    $("grid-heading").textContent = $("search-input").value.trim() ? "Search results" : "Recently added";
    $("empty-state").hidden = records.length !== 0;
    const grid = $("photo-grid"); grid.innerHTML = "";
    list.forEach((record, index) => {
      const card = document.createElement("button"); card.className = "photo-card"; card.type = "button";
      card.style.animationDelay = `${Math.min(index, 12) * 22}ms`;
      const url = thumbUrl(record.thumb);
      card.innerHTML = `<img loading="lazy" src="${url}" alt=""><div class="card-info"><b>${safeText(record.name)}</b><small>${safeText(formatDate(record.modified))} · ${safeText(formatBytes(record.size))}</small></div>`;
      card.addEventListener("click", () => openPhoto(record));
      grid.appendChild(card);
    });
  }
  function renderFolders() {
    const map = new Map();
    records.forEach(r => map.set(`${r.source} · ${drives.find(d => d.id === r.driveId)?.name || "Storage"}`, (map.get(`${r.source} · ${drives.find(d => d.id === r.driveId)?.name || "Storage"}`) || 0) + 1));
    const el = $("folder-list"); el.innerHTML = "";
    if (!map.size) { el.innerHTML = "<p class='side-note'>No folders scanned yet.</p>"; return; }
    [...map.entries()].forEach(([name,count]) => {
      const row = document.createElement("div"); row.className = "folder-row";
      row.innerHTML = `<span class="folder-symbol">▣</span><div><b>${safeText(name)}</b><small>Local source · original files unchanged</small></div><span class="folder-count">${count} photos</span>`;
      el.appendChild(row);
    });
  }
  function renderDuplicates() {
    const groups = duplicates(), el = $("duplicate-list"); el.innerHTML = "";
    if (!groups.length) { el.innerHTML = "<p class='side-note'>No exact duplicate groups found in the indexed photos.</p>"; return; }
    groups.forEach((group, i) => {
      const box = document.createElement("div"); box.className = "duplicate-group";
      box.innerHTML = `<b>Duplicate group ${i + 1} · ${formatBytes(group[0].size)}</b><small>Identical SHA-256 content · ${group.length} copies</small><div class="duplicate-files">${group.map(r => `<span>${safeText(r.source)} / ${safeText(r.name)}</span>`).join("")}</div>`;
      el.appendChild(box);
    });
  }
  function openPhoto(record) {
    const url = URL.createObjectURL(record.thumb);
    $("dialog-image").src = url; $("dialog-name").textContent = record.name;
    $("dialog-meta").textContent = `${formatDate(record.modified)} · ${formatBytes(record.size)} · ${record.type}`;
    $("dialog-path").textContent = `${record.source} / ${record.path}`;
    $("photo-dialog").showModal();
    $("photo-dialog").dataset.objectUrl = url;
  }
  function renderStorage() {
    const el = $("storage-list"); el.innerHTML = "";
    if (!drives.length) { el.innerHTML = '<div class="empty-storage">No storage devices registered yet. Choose “Add storage” to register a pen drive or folder.</div>'; return; }
    drives.forEach(d => {
      const count = records.filter(r => r.driveId === d.id).length;
      const size = records.filter(r => r.driveId === d.id).reduce((n,r) => n + (r.size || 0), 0);
      const card = document.createElement("article"); card.className = "storage-card";
      card.innerHTML = `<div class="storage-symbol">▤</div><div class="storage-main"><b>${safeText(d.name)}</b><small>${safeText(d.folderName || "Folder not scanned yet")} · Added ${formatDate(d.addedAt)}</small></div><div class="storage-stats"><span>${count} photos</span><span>${formatBytes(size)}</span></div><div class="storage-actions"><button data-action="view">View photos</button><button data-action="scan">Scan again</button><button data-action="rename">Rename</button><button data-action="remove">Remove</button></div>`;
      card.querySelector('[data-action="view"]').addEventListener("click", () => { activeDriveId = d.id; showView("all"); });
      card.querySelector('[data-action="scan"]').addEventListener("click", () => { pendingDriveLabel = d.id; $("folder-picker").click(); });
      card.querySelector('[data-action="rename"]').addEventListener("click", async () => { const name = prompt("Enter a name for this storage device:", d.name); if (name && name.trim()) { d.name = name.trim(); await saveDrive(d); drives = await getAllDrives(); renderStorage(); } });
      card.querySelector('[data-action="remove"]').addEventListener("click", async () => { if (!confirm(`Remove ${d.name} and its local catalogue entries? Original photos on the drive will not be affected.`)) return; await deleteDrive(d.id); drives = await getAllDrives(); records = await getAll(); if (activeDriveId === d.id) activeDriveId = "all"; renderStorage(); notify("Storage entry and local catalogue removed. Drive files were not changed."); });
      el.appendChild(card);
    });
  }
  async function refresh() {
    records = await getAll(); drives = await getAllDrives();
    $("db-status").textContent = `${drives.length} storage entries · ${records.length} photos indexed`;
    $("empty-state").hidden = records.length !== 0 || currentView !== "all";
    showView(currentView);
  }
  $("folder-picker").addEventListener("cancel", () => { pendingDriveLabel = ""; pendingStorageName = ""; });
  $("folder-picker").addEventListener("change", async e => {
    const files = e.target.files;
    if (files?.length) {
      const firstPath = files[0].webkitRelativePath || "";
      const folder = firstPath.split("/")[0] || "Selected folder";
      let driveId = "legacy-local";
      if (pendingDriveLabel === "new") {
        driveId = crypto.randomUUID();
        const name = pendingStorageName || folder;
        await saveDrive({id: driveId, name, folderName: folder, addedAt: Date.now(), platform: "Safari browser catalogue"});
      } else if (pendingDriveLabel && pendingDriveLabel !== "legacy-local") driveId = pendingDriveLabel;
      else if (!drives.some(d => d.id === "legacy-local")) {
        await saveDrive({id:"legacy-local", name:"Existing Stage 2 library", folderName:folder, addedAt:Date.now(), platform:"Migrated local catalogue"});
      }
      drives = await getAllDrives();
      const drive = drives.find(d => d.id === driveId);
      if (drive) { drive.folderName = folder; drive.lastScannedAt = Date.now(); await saveDrive(drive); }
      else if (driveId !== "legacy-local") await saveDrive({id:driveId,name:folder,folderName:folder,addedAt:Date.now(),lastScannedAt:Date.now()});
      pendingDriveLabel = ""; activeDriveId = driveId;
      drives = await getAllDrives();
      scanFiles(files, folder, driveId);
    }
    e.target.value = "";
  });
  $("files-picker").addEventListener("change", e => { if (e.target.files?.length) scanFiles(e.target.files, "Selected photos", "legacy-local"); });
  let pendingStorageName = "";
  $("add-storage-button").addEventListener("click", () => { const name = prompt("Give this pen drive or storage folder a name (for example, SanDisk 128GB):"); if (!name || !name.trim()) return; pendingStorageName = name.trim(); pendingDriveLabel = "new"; $("folder-picker").click(); });
  $("rescan-button").addEventListener("click", () => { if (activeDriveId !== "all" && activeDriveId !== "legacy-local") { pendingDriveLabel = activeDriveId; $("folder-picker").click(); } else notify("Choose a storage device and select its folder again. Safari does not retain permanent pen-drive access."); });
  $("search-input").addEventListener("input", () => { if (currentView === "all") renderPhotos(); });
  $("sort-select").addEventListener("change", () => { if (currentView === "all") renderPhotos(); });
  document.querySelectorAll(".nav-item").forEach(btn => btn.addEventListener("click", () => showView(btn.dataset.view)));
  $("clear-catalogue").addEventListener("click", async () => {
    if (!records.length) return;
    if (!confirm("Remove the local photo catalogue and saved thumbnails? Original photos will not be affected.")) return;
    await clearRecords(); records = []; await refresh(); notify("Local catalogue cleared. Original files were not changed.");
  });
  $("dialog-close").addEventListener("click", () => $("photo-dialog").close());
  $("photo-dialog").addEventListener("close", () => {
    const url = $("photo-dialog").dataset.objectUrl;
    if (url) URL.revokeObjectURL(url);
    $("dialog-image").removeAttribute("src");
  });
  $("theme-toggle").addEventListener("click", () => {
    document.body.classList.toggle("light");
    localStorage.setItem("spo-theme", document.body.classList.contains("light") ? "light" : "dark");
  });
  if (localStorage.getItem("spo-theme") === "light") document.body.classList.add("light");
  $("mobile-menu").addEventListener("click", () => $("sidebar").classList.toggle("open"));
  window.addEventListener("beforeunload", revokeThumbUrls);

  async function init() {
    try {
      db = await openDB();
      records = await getAll();
      drives = await getAllDrives();
      if (records.some(r => r.driveId === "legacy-local") && !drives.some(d => d.id === "legacy-local")) await saveDrive({id:"legacy-local",name:"Existing Stage 2 library",folderName:"Previously scanned folder",addedAt:Date.now(),platform:"Migrated local catalogue"});
      await refresh();
    } catch (error) {
      $("db-status").textContent = "Local storage unavailable";
      notify(error.message || "Local storage could not be opened.");
    }
    if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
      navigator.serviceWorker.register("./service-worker.js").catch(() => {});
    }
  }
  init();
})();