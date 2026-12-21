(() => {
  "use strict";
  const DB_NAME = "muzixpro-media-library", DB_VERSION = 1, STORE = "media";
  const $ = selector => document.querySelector(selector);
  const objectURLs = new Map();
  let dbPromise;

  function openDB() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      if (!window.indexedDB) return reject(new Error("This browser does not support local file storage."));
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => { if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE, { keyPath: "id" }); };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error("Could not open local file storage."));
    });
    return dbPromise;
  }
  async function transact(mode, action) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode), request = action(tx.objectStore(STORE));
      if (request) { request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); }
      else { tx.oncomplete = () => resolve(true); tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error); }
    });
  }
  const getAll = () => transact("readonly", store => store.getAll());
  const put = item => transact("readwrite", store => store.put(item));
  const remove = id => transact("readwrite", store => store.delete(id));
  const id = () => "file-" + (crypto.randomUUID ? crypto.randomUUID() : Date.now() + Math.random().toString(16).slice(2));
  function kind(file) {
    if (file.type.startsWith("audio/")) return "audio";
    if (file.type.startsWith("video/")) return "video";
    const ext = file.name.split(".").pop().toLowerCase();
    if (["mp3","m4a","aac","wav","ogg","oga","flac","opus","aiff","wma"].includes(ext)) return "audio";
    if (["mp4","m4v","mov","webm","ogv","mpeg","mpg","3gp","avi","mkv"].includes(ext)) return "video";
    return "file";
  }
  function url(item) {
    if (!objectURLs.has(item.id)) objectURLs.set(item.id, URL.createObjectURL(item.blob));
    return objectURLs.get(item.id);
  }
  function size(bytes) { return bytes < 1048576 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1048576).toFixed(1)} MB`; }
  function message(text) {
    let node = $("#download-status");
    if (!node) { node = document.createElement("p"); node.id = "download-status"; node.className = "media-status"; $("#download-list")?.before(node); }
    node.textContent = text;
  }
  function render(items) {
    const list = $("#download-list"), count = $("#download-count");
    if (!list) return;
    list.replaceChildren();
    if (count) count.textContent = `${items.length} ${items.length === 1 ? "item" : "items"}`;
    if (!items.length) {
      const template = document.createElement("template");
      template.innerHTML = window.MuzixProUI.renderEmptyState();
      list.append(template.content.firstElementChild); return;
    }
    items.sort((a,b) => (b.addedAt || 0) - (a.addedAt || 0));
    for (const item of items) {
      const row = document.createElement("div"); row.className = "media-row";
      const open = document.createElement("button"); open.type = "button"; open.className = "media-play"; open.dataset.openFile = item.id;
      open.setAttribute("aria-label", `${item.kind === "file" ? "Download" : "Play"} ${item.name}`);
      const icon = document.createElement("span"); icon.className = "media-kind"; icon.textContent = item.kind === "video" ? "▣" : item.kind === "audio" ? "♫" : "↓";
      const details = document.createElement("span"); details.className = "media-details";
      const title = document.createElement("strong"); title.textContent = item.name;
      const meta = document.createElement("small"); meta.textContent = `${item.kind === "video" ? "Video" : item.kind === "audio" ? "Audio" : "File"} · ${size(item.size)}`;
      details.append(title, meta); open.append(icon, details);
      const add = document.createElement("button"); add.type = "button"; add.className = "media-remove"; add.dataset.addPlaylist = item.id; add.textContent = "+"; add.setAttribute("aria-label", `Add ${item.name} to playlist`);
      const del = document.createElement("button"); del.type = "button"; del.className = "media-remove"; del.dataset.removeFile = item.id; del.textContent = "×"; del.setAttribute("aria-label", `Remove ${item.name}`);
      row.append(open, add, del); list.append(row);
    }
  }
  async function refresh() { try { render(await getAll()); } catch (error) { render([]); message(error.message || "Local file storage is unavailable."); } }
  async function addFiles(files) {
    if (!files.length) return;
    try {
      for (const file of files) await put({ id: id(), name: file.name, type: file.type || "application/octet-stream", kind: kind(file), size: file.size, addedAt: Date.now(), blob: file });
      await refresh(); message(`${files.length} file${files.length === 1 ? "" : "s"} added to Downloads.`);
    } catch (error) { message(`Could not save files. Browser storage may be full. ${error.message || ""}`); }
  }
  async function downloadItem(item) {
    const anchor = document.createElement("a"); anchor.href = url(item); anchor.download = item.name; document.body.append(anchor); anchor.click(); anchor.remove();
  }
  async function playItem(fileId) {
    try {
      const item = (await getAll()).find(entry => entry.id === fileId);
      if (!item) return;
      const source = url(item);
      if (item.kind === "file") { await downloadItem(item); return; }
      if (item.kind === "audio") {
        const track = { id: item.id, title: item.name.replace(/\.[^.]+$/, ""), artist: "On this device", audioUrl: source };
        window.MuzixProPlayer.play(track, [track]); return;
      }
      const video = $("#media-video");
      window.MuzixProPlayer.getAudioElement().pause();
      $("#video-player-title").textContent = item.name;
      video.pause(); video.src = source; video.load();
      video.setAttribute("autoPictureInPicture", "");
      $("#video-player-modal").hidden = false;
      try { await video.play(); } catch (_) {}
      if ("mediaSession" in navigator && "MediaMetadata" in window) {
        try {
          navigator.mediaSession.metadata = new MediaMetadata({ title: item.name, artist: "On this device", album: "MuzixPro" });
          navigator.mediaSession.playbackState = video.paused ? "paused" : "playing";
          navigator.mediaSession.setActionHandler("play", () => video.play());
          navigator.mediaSession.setActionHandler("pause", () => video.pause());
          navigator.mediaSession.setActionHandler("nexttrack", null); navigator.mediaSession.setActionHandler("previoustrack", null);
        } catch (_) {}
      }
    } catch (error) { message(`Could not open this file. ${error.message || ""}`); }
  }
  async function deleteItem(fileId) {
    try { await remove(fileId); const cached = objectURLs.get(fileId); if (cached) URL.revokeObjectURL(cached); objectURLs.delete(fileId); await refresh(); }
    catch (error) { message(`Could not remove this file. ${error.message || ""}`); }
  }
  function playYouTube(videoId, title) {
    if (!/^[A-Za-z0-9_-]{11}$/.test(String(videoId || ""))) return;
    const video = $("#media-video");
    const frame = $("#youtube-video");
    if (!video || !frame) return;
    window.MuzixProPlayer.getAudioElement().pause();
    video.pause(); video.removeAttribute("src"); video.load(); video.hidden = true;
    $("#video-player-title").textContent = title || "Video";
    frame.hidden = false;
    frame.src = `https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&playsinline=1&rel=0`;
    $("#video-player-modal").hidden = false;
  }
  function closeVideo() {
    const video = $("#media-video"); video.pause(); video.removeAttribute("src"); video.load(); video.hidden = false;
    const youtube = $("#youtube-video"); if (youtube) { youtube.src = "about:blank"; youtube.hidden = true; }
    $("#video-player-modal").hidden = true;
    if ("mediaSession" in navigator) { try { navigator.mediaSession.playbackState = "none"; } catch (_) {} window.MuzixProPlayer.restoreMediaSession(); }
  }
  async function attemptPictureInPicture() {
    const video = $("#media-video");
    if (!video || video.paused || video.ended) return;
    try {
      if (document.pictureInPictureEnabled && video.requestPictureInPicture && document.pictureInPictureElement !== video) await video.requestPictureInPicture();
      else if (typeof video.webkitSetPresentationMode === "function" && video.webkitPresentationMode !== "picture-in-picture") video.webkitSetPresentationMode("picture-in-picture");
    } catch (_) { /* OS/browser may deny automatic PiP without a user gesture. */ }
  }
  function init() {
    document.addEventListener("muzixpro:audio-started", () => $("#media-video")?.pause());
    $("#media-video")?.addEventListener("play", () => { if ("mediaSession" in navigator) try { navigator.mediaSession.playbackState = "playing"; } catch (_) {} });
    $("#media-video")?.addEventListener("pause", () => { if ("mediaSession" in navigator) try { navigator.mediaSession.playbackState = "paused"; } catch (_) {} });
    const input = $("#media-file-input");
    $("#add-media")?.addEventListener("click", () => input?.click());
    input?.addEventListener("change", async () => { if (input.files?.length) await addFiles([...input.files]); input.value = ""; });
    $("#download-list")?.addEventListener("click", event => {
      const add = event.target.closest("[data-add-playlist]"); if (add) { event.stopPropagation(); window.MuzixProPlaylists?.chooseMedia(add.dataset.addPlaylist); return; }
      const del = event.target.closest("[data-remove-file]"); if (del) { event.stopPropagation(); deleteItem(del.dataset.removeFile); return; }
      const open = event.target.closest("[data-open-file]"); if (open) playItem(open.dataset.openFile);
    });
    $("#close-video")?.addEventListener("click", closeVideo);
    $("#video-player-modal")?.addEventListener("click", event => { if (event.target.id === "video-player-modal") closeVideo(); });
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") attemptPictureInPicture(); });
    window.addEventListener("pagehide", attemptPictureInPicture);
    $("#media-video")?.addEventListener("webkitpresentationmodechanged", () => {});
    refresh();
  }
  init();
  window.MuzixProMedia = Object.freeze({ refresh, addFiles, playItem, playYouTube, closeVideo, getItems: getAll, getURL: item => url(item) });
})();
