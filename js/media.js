(() => {
"use strict";
const DB_NAME = "muzixpro-media-library";
const DB_VERSION = 1;
const STORE = "media";
const $ = selector => document.querySelector(selector);
const objectURLs = new Map();
let dbPromise;

function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (!("indexedDB" in window)) { reject(new Error("This browser does not support persistent media storage.")); return; }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Could not open media storage."));
  });
  return dbPromise;
}

async function transaction(mode, action) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const store = tx.objectStore(STORE);
    let request;
    try { request = action(store); } catch (error) { reject(error); return; }
    if (request) {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error("Media storage request failed."));
    } else {
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error || new Error("Media storage transaction failed."));
      tx.onabort = () => reject(tx.error || new Error("Media storage transaction was aborted."));
    }
  });
}

function getAll() { return transaction("readonly", store => store.getAll()); }
function put(item) { return transaction("readwrite", store => store.put(item)); }
function remove(id) { return transaction("readwrite", store => store.delete(id)); }
function makeId() { return "media-" + (crypto.randomUUID ? crypto.randomUUID() : Date.now() + "-" + Math.random().toString(16).slice(2)); }
function mediaKind(file) {
  if (file.type.startsWith("audio/")) return "audio";
  if (file.type.startsWith("video/")) return "video";
  const ext = file.name.split(".").pop().toLowerCase();
  if (["mp3","m4a","aac","wav","ogg","oga","flac","opus","aiff"].includes(ext)) return "audio";
  if (["mp4","m4v","mov","webm","ogv","mpeg","mpg","3gp"].includes(ext)) return "video";
  return null;
}
function urlFor(item) {
  if (!objectURLs.has(item.id)) objectURLs.set(item.id, URL.createObjectURL(item.blob));
  return objectURLs.get(item.id);
}
function formatSize(bytes) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function render(items) {
  const list = $("#media-list");
  const count = $("#media-count");
  if (!list) return;
  if (count) count.textContent = `${items.length} ${items.length === 1 ? "file" : "files"}`;
  list.replaceChildren();
  if (!items.length) {
    const empty = document.createElement("p"); empty.className = "media-empty";
    empty.textContent = "No media added yet. Tap ＋ above to add audio or video files.";
    list.append(empty); return;
  }
  items.sort((a,b) => (b.addedAt || 0) - (a.addedAt || 0));
  for (const item of items) {
    const row = document.createElement("div"); row.className = "media-row";
    const play = document.createElement("button"); play.type = "button"; play.className = "media-play"; play.dataset.mediaId = item.id;
    play.setAttribute("aria-label", `Play ${item.name}`);
    const icon = document.createElement("span"); icon.className = "media-kind"; icon.textContent = item.kind === "video" ? "▣" : "♫";
    const details = document.createElement("span"); details.className = "media-details";
    const title = document.createElement("strong"); title.textContent = item.name;
    const meta = document.createElement("small"); meta.textContent = `${item.kind === "video" ? "Video" : "Audio"} · ${formatSize(item.size)}`;
    details.append(title, meta); play.append(icon, details);
    const del = document.createElement("button"); del.type = "button"; del.className = "media-remove"; del.dataset.removeMedia = item.id; del.textContent = "×"; del.setAttribute("aria-label", `Remove ${item.name}`);
    row.append(play, del); list.append(row);
  }
}

async function refresh() {
  try { render(await getAll()); }
  catch (error) { render([]); showMessage(error.message || "Media storage is unavailable."); }
}
function showMessage(message) {
  let status = $("#media-status");
  if (!status) { status = document.createElement("p"); status.id = "media-status"; status.className = "media-status"; $("#media-list")?.before(status); }
  status.textContent = message;
}

async function addFiles(files) {
  const accepted = [...files].filter(file => mediaKind(file));
  const rejected = files.length - accepted.length;
  if (!accepted.length) { showMessage("Choose audio or video files in a format your browser can recognize."); return; }
  try {
    for (const file of accepted) {
      const kind = mediaKind(file);
      await put({ id: makeId(), name: file.name, type: file.type || (kind === "audio" ? "audio/*" : "video/*"), kind, size: file.size, addedAt: Date.now(), blob: file });
    }
    await refresh();
    showMessage(`${accepted.length} file${accepted.length === 1 ? "" : "s"} added.${rejected ? ` ${rejected} unsupported file${rejected === 1 ? " was" : "s were"} skipped.` : ""}`);
  } catch (error) {
    showMessage(`Could not save the selected files. Browser storage may be full. ${error.message || ""}`);
  }
}

async function playItem(id) {
  try {
    const items = await getAll();
    const item = items.find(entry => entry.id === id);
    if (!item) { showMessage("That file is no longer in your library."); return; }
    const src = urlFor(item);
    if (item.kind === "audio") {
      $("#media-video")?.pause();
      const track = { id: item.id, title: item.name.replace(/\.[^.]+$/, ""), artist: "Your files", art: "", audioUrl: src };
      window.MuzixProPlayer.play(track, [track]);
      return;
    }
    const modal = $("#video-player-modal");
    const video = $("#media-video");
    window.MuzixProPlayer.getAudioElement().pause();
    $("#video-player-title").textContent = item.name;
    video.pause(); video.src = src; video.load();
    modal.hidden = false;
    try { await video.play(); } catch (_) { /* Native controls remain available for a user-initiated start. */ }
    if ("mediaSession" in navigator && "MediaMetadata" in window) {
      try {
        navigator.mediaSession.metadata = new MediaMetadata({ title: item.name, artist: "Your files", album: "MuzixPro" });
        navigator.mediaSession.playbackState = video.paused ? "paused" : "playing";
        navigator.mediaSession.setActionHandler("play", () => video.play());
        navigator.mediaSession.setActionHandler("pause", () => video.pause());
        navigator.mediaSession.setActionHandler("nexttrack", null);
        navigator.mediaSession.setActionHandler("previoustrack", null);
      } catch (_) {}
    }
  } catch (error) { showMessage(`Could not open this file. ${error.message || ""}`); }
}

async function deleteItem(id) {
  try {
    await remove(id);
    const url = objectURLs.get(id); if (url) URL.revokeObjectURL(url);
    objectURLs.delete(id);
    await refresh();
  } catch (error) { showMessage(`Could not remove this file. ${error.message || ""}`); }
}

function closeVideo() {
  const modal = $("#video-player-modal"); const video = $("#media-video");
  video.pause(); video.removeAttribute("src"); video.load(); modal.hidden = true;
  if ("mediaSession" in navigator) {
    try { navigator.mediaSession.playbackState = "none"; } catch (_) {}
    window.MuzixProPlayer.restoreMediaSession();
  }
}

function init() {
  document.addEventListener("muzixpro:audio-started", () => { $("#media-video")?.pause(); });
  $("#media-video")?.addEventListener("play", () => { if ("mediaSession" in navigator) { try { navigator.mediaSession.playbackState = "playing"; } catch (_) {} } });
  $("#media-video")?.addEventListener("pause", () => { if ("mediaSession" in navigator) { try { navigator.mediaSession.playbackState = "paused"; } catch (_) {} } });
  const input = $("#media-file-input");
  $("#add-media")?.addEventListener("click", () => input?.click());
  input?.addEventListener("change", async () => { if (input.files?.length) await addFiles(input.files); input.value = ""; });
  $("#media-list")?.addEventListener("click", event => {
    const removeButton = event.target.closest("[data-remove-media]");
    if (removeButton) { event.stopPropagation(); deleteItem(removeButton.dataset.removeMedia); return; }
    const playButton = event.target.closest("[data-media-id]");
    if (playButton) playItem(playButton.dataset.mediaId);
  });
  $("#close-video")?.addEventListener("click", closeVideo);
  $("#video-player-modal")?.addEventListener("click", event => { if (event.target.id === "video-player-modal") closeVideo(); });
  $("#video-fullscreen")?.addEventListener("click", async () => {
    const video = $("#media-video");
    try {
      if (video.requestFullscreen) await video.requestFullscreen();
      else if (video.webkitEnterFullscreen) video.webkitEnterFullscreen();
      else showMessage("Fullscreen video is not supported by this browser.");
    } catch (_) { showMessage("The browser could not enter fullscreen mode."); }
  });
  $("#video-pip")?.addEventListener("click", async () => {
    const video = $("#media-video");
    try {
      if (document.pictureInPictureEnabled && video.requestPictureInPicture) await video.requestPictureInPicture();
      else showMessage("Picture in Picture is not supported by this browser.");
    } catch (_) { showMessage("Picture in Picture could not be started."); }
  });
  $("#media-video")?.addEventListener("keydown", event => { if (event.key === "Escape") closeVideo(); });
  document.addEventListener("keydown", event => { if (event.key === "Escape" && !$("#video-player-modal").hidden) closeVideo(); });
  refresh();
}

init();
window.MuzixProMedia = Object.freeze({ refresh, addFiles, playItem, closeVideo });
})();
