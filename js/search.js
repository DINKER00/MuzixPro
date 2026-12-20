(() => {
"use strict";

function init({ tracks, renderTracks, navigation }) {
  const input = document.querySelector("#search");
  const form = document.querySelector("#search-form");
  const clear = document.querySelector("#clear");
  if (!input || !form || !clear) return;

  function runSearch() {
    const query = input.value.trim().toLowerCase();
    const availableTracks = typeof tracks === "function" ? tracks() : tracks;
    const results = query
      ? availableTracks.filter(track => `${track.title} ${track.artist}`.toLowerCase().includes(query))
      : [];
    renderTracks("#search-results", results);
    const emptyHint = document.querySelector("#search-empty");
    if (emptyHint) emptyHint.style.display = query ? "none" : "";
  }

  input.addEventListener("focus", () => navigation.setPage("search-page"));
  form.addEventListener("submit", event => {
    event.preventDefault();
    navigation.setPage("search-page");
    runSearch();
  });
  input.addEventListener("keydown", event => {
    if (event.key === "Enter") {
      event.preventDefault();
      form.requestSubmit();
    }
  });
  input.addEventListener("input", runSearch);
  clear.addEventListener("click", () => {
    input.value = "";
    runSearch();
    input.focus();
  });
}

window.MuzixProSearch = Object.freeze({ init });
})();
