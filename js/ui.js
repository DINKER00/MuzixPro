(() => {
"use strict";
const emptyStates = [
  { message: "Drier than the Mojave Desert.", image: "assets/images/mojave-desert.webp", alt: "Illustration of a sunlit Mojave desert" },
  { message: "Dustier than your attic.", image: "assets/images/dusty-attic.webp", alt: "Illustration of a dusty attic" },
  { message: "Emptier than the space between stars.", image: "assets/images/deep-space.webp", alt: "Illustration of deep space" }
];
const emptyState = emptyStates[Math.floor(Math.random() * emptyStates.length)];

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
}

function renderEmptyState() {
  return `<div class="empty-state"><img class="empty-state-image" src="${emptyState.image}" alt="${emptyState.alt}"><p>${emptyState.message}</p></div>`;
}

function renderTrack(track) {
  return `<div class="track" data-id="${escapeHTML(track.id)}" role="button" tabindex="0"><img class="cover" src="${escapeHTML(track.art)}" alt=""><div><div class="track-title">${escapeHTML(track.title)}</div><div class="track-artist">${escapeHTML(track.artist)}</div></div><button class="more" type="button" data-more="${escapeHTML(track.id)}" aria-label="Options for ${escapeHTML(track.title)}">···</button></div>`;
}

function renderTracks(selector, tracks) {
  const element = document.querySelector(selector);
  if (!element) return;
  element.innerHTML = tracks.length ? tracks.map(renderTrack).join("") : renderEmptyState();
}

window.MuzixProUI = Object.freeze({ escapeHTML, renderTrack, renderTracks, renderEmptyState });
})();
