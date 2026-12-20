(() => {
"use strict";
const $ = selector => document.querySelector(selector);

function render(state, renderTracks, escapeHTML) {
  renderTracks("#library-list", state.favorites);
  const grid = $("#playlist-grid");
  if (!grid) return;
  grid.innerHTML = state.playlists.map((name, index) => `
    <div class="playlist" data-playlist-index="${index}" role="button" tabindex="0">
      <img src="${index === 0
        ? "https://images.unsplash.com/photo-1511379938547-c1f69419868d?w=500&auto=format&fit=crop&q=80"
        : "https://images.unsplash.com/photo-1519608487953-e999c86e7455?w=500&auto=format&fit=crop&q=80"}" alt="">
      <b>${escapeHTML(name)}</b>
      <small>${index === 0 ? state.favorites.length : 0} songs</small>
    </div>`).join("");
}

function addFavorite(state, track) {
  if (!track || state.favorites.some(item => item.id === track.id)) return false;
  state.favorites.push(track);
  return true;
}

function addPlaylist(state, name) {
  const cleanName = String(name || "").trim();
  if (!cleanName || state.playlists.includes(cleanName)) return false;
  state.playlists.push(cleanName);
  return true;
}

window.MuzixProLibrary = Object.freeze({ render, addFavorite, addPlaylist });
})();
