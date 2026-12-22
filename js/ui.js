(() => {
"use strict";
const emptyStates = [
  { message: "Drier than the Mojave Desert.", image: "assets/images/mojave-desert.webp", alt: "Illustration of a sunlit Mojave desert" },
  { message: "Dustier than your attic.", image: "assets/images/dusty-attic.webp", alt: "Illustration of a dusty attic" },
  { message: "Emptier than a black hole.", image: "assets/images/black-hole.webp", alt: "Illustration of a black hole" }
];
function chooseEmptyState() {
  // Weighted odds: Mojave 60%, dusty attic 30%, black hole 10%.
  const roll = Math.random() * 100;
  if (roll < 60) return emptyStates[0];
  if (roll < 90) return emptyStates[1];
  return emptyStates[2];
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
}

function renderEmptyState() {
  const state = chooseEmptyState();
  return `<div class="empty-state"><img class="empty-state-image" src="${state.image}" alt="${state.alt}"><p>${state.message}</p></div>`;
}

function refreshEmptyStates() {
  document.querySelectorAll(".empty-state").forEach(element => {
    const template = document.createElement("template");
    template.innerHTML = renderEmptyState();
    element.replaceWith(template.content.firstElementChild);
  });
}

function artwork(track) {
  if (track.art) return track.art;
  const label = String(track.title || track.name || "♪").trim().split(/\s+/).slice(0,2).map(x=>x[0]||"").join("").toUpperCase() || "♪";
  const safe = label.replace(/[&<>"']/g, "");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256"><defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="#ff4e70"/><stop offset="1" stop-color="#5a315f"/></linearGradient></defs><rect width="256" height="256" rx="32" fill="url(#g)"/><text x="128" y="151" text-anchor="middle" font-family="Arial,sans-serif" font-size="86" font-weight="700" fill="white">${safe}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
function renderTrack(track) {
  return `<div class="track" data-id="${escapeHTML(track.id)}" data-title="${escapeHTML(track.title)}" data-artist="${escapeHTML(track.artist)}" data-kind="${escapeHTML(track.kind || "audio")}" data-video-id="${escapeHTML(track.videoId || "")}" role="button" tabindex="0"><img class="cover" src="${escapeHTML(artwork(track))}" alt=""><div><div class="track-title">${escapeHTML(track.title)}</div><div class="track-artist">${escapeHTML(track.artist)}</div></div><button class="track-favorite ${track.isFavorite ? "is-favorite" : ""}" type="button" data-favorite-track="${escapeHTML(track.id)}" aria-label="${track.isFavorite ? "Remove from favorites" : "Add to favorites"}" aria-pressed="${String(!!track.isFavorite)}">${track.isFavorite ? "♥" : "♡"}</button><button class="more" type="button" data-more="${escapeHTML(track.id)}" aria-label="Options for ${escapeHTML(track.title)}">···</button></div>`;
}

function renderTracks(selector, tracks) {
  const element = document.querySelector(selector);
  if (!element) return;
  element.innerHTML = tracks.length ? tracks.map(renderTrack).join("") : renderEmptyState();
}

window.MuzixProUI = Object.freeze({ escapeHTML, artwork, renderTrack, renderTracks, renderEmptyState, refreshEmptyStates });
})();
