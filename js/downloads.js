(() => {
"use strict";

function render(state, renderTracks) {
  renderTracks("#download-list", state.downloads);
  const count = document.querySelector("#download-count");
  if (count) count.textContent = `${state.downloads.length} items`;
}

function add(state, track) {
  if (!track || state.downloads.some(item => item.id === track.id)) return false;
  state.downloads.push(track);
  return true;
}

function remove(state, trackId) {
  const previousLength = state.downloads.length;
  state.downloads = state.downloads.filter(item => item.id !== trackId);
  return state.downloads.length !== previousLength;
}

window.MuzixProDownloads = Object.freeze({ render, add, remove });
})();
