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

function renderTrack(track) {
  return `<div class="track" data-id="${escapeHTML(track.id)}" role="button" tabindex="0"><img class="cover" src="${escapeHTML(track.art)}" alt=""><div><div class="track-title">${escapeHTML(track.title)}</div><div class="track-artist">${escapeHTML(track.artist)}</div></div><button class="more" type="button" data-more="${escapeHTML(track.id)}" aria-label="Options for ${escapeHTML(track.title)}">···</button></div>`;
}

function renderTracks(selector, tracks) {
  const element = document.querySelector(selector);
  if (!element) return;
  element.innerHTML = tracks.length ? tracks.map(renderTrack).join("") : renderEmptyState();
}

window.MuzixProUI = Object.freeze({ escapeHTML, renderTrack, renderTracks, renderEmptyState, refreshEmptyStates });
})();
