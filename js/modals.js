(() => {
"use strict";
const $ = selector => document.querySelector(selector);
let config = null;
let actionSong = null;
let actionContext = "library";
let previousFocus = null;

function focusableIn(dialog) {
  return [...dialog.querySelectorAll('button:not([disabled]), input:not([disabled]), [href], [tabindex]:not([tabindex="-1"])')];
}

function show(dialog, focusTarget) {
  previousFocus = document.activeElement;
  dialog.hidden = false;
  const target = focusTarget || focusableIn(dialog)[0];
  target?.focus();
}

function close() {
  const actionSheet = $("#action-sheet");
  const playlistDialog = $("#playlist-dialog");
  if (actionSheet) actionSheet.hidden = true;
  if (playlistDialog) playlistDialog.hidden = true;
  actionSong = null;
  if (previousFocus && typeof previousFocus.focus === "function") previousFocus.focus();
  previousFocus = null;
}

function openOptions(trackId, context = "library") {
  if (!config) return;
  actionSong = config.getSong(trackId);
  if (!actionSong) return;
  actionContext = context;
  const title = $("#sheet-title");
  if (title) title.textContent = actionSong.title;
  const favorite = $("#action-sheet [data-action=\"favorite\"]");
  const remove = $("#action-sheet [data-action=\"remove\"]");
  const download = $("#action-sheet [data-action=\"download\"]");
  if (context === "favorites") {
    if (favorite) favorite.hidden = true;
    if (remove) { remove.hidden = false; remove.textContent = "♥　Remove from Favorites"; }
  } else {
    if (favorite) { favorite.hidden = false; favorite.textContent = "♡　Add to Favorites"; }
    if (remove) { remove.hidden = context !== "recent"; remove.textContent = "×　Remove from Recently Played"; }
  }
  if (download) download.hidden = actionSong.kind === "youtube" || context === "downloads";
  show($("#action-sheet"), $("#action-sheet [data-action]"));
}

function openPlaylistDialog() {
  const dialog = $("#playlist-dialog");
  const input = $("#playlist-name");
  if (!dialog || !input) return;
  input.value = "";
  show(dialog, input);
}

function handleAction(action) {
  if (action === "close" || action === "close-playlist") { close(); return; }
  if (action === "create-playlist") {
    const input = $("#playlist-name");
    const name = input ? input.value.trim() : "";
    if (name) config.onCreatePlaylist(name);
    close();
    return;
  }
  if (!actionSong) return;
  if (action === "play") config.onPlay(actionSong.id);
  if (action === "favorite") config.onFavorite(actionSong);
  if (action === "download") config.onDownload(actionSong);
  if (action === "remove") config.onRemove?.(actionSong, actionContext);
  close();
}

function init(options) {
  config = options;
  $("#new-playlist")?.addEventListener("click", openPlaylistDialog);
  document.querySelectorAll("#action-sheet [data-action], #playlist-dialog [data-action]")
    .forEach(button => button.addEventListener("click", () => handleAction(button.dataset.action)));
  document.addEventListener("keydown", event => {
    const dialog = [$("#action-sheet"), $("#playlist-dialog")].find(item => item && !item.hidden);
    if (!dialog) return;
    if (event.key === "Escape") { event.preventDefault(); close(); return; }
    if (event.key !== "Tab") return;
    const items = focusableIn(dialog);
    if (!items.length) return;
    const first = items[0], last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  });
  ["action-sheet", "playlist-dialog"].forEach(id => {
    const backdrop = $("#" + id);
    backdrop?.addEventListener("click", event => { if (event.target === backdrop) close(); });
  });
  $("#playlist-name")?.addEventListener("keydown", event => {
    if (event.key === "Enter") { event.preventDefault(); handleAction("create-playlist"); }
  });
}

window.MuzixProModals = Object.freeze({ init, openOptions, openPlaylistDialog, close });
})();
