(() => {
  "use strict";
  const $ = selector => document.querySelector(selector);
  const state = { current: null, playing: false, downloads: [], favorites: [], playlists: [], recentlyPlayed: [], actionSong: null, settings: { downloadQuality: "720p", theme: "system" } };
  const renderTracks = window.MuzixProUI.renderTracks;
  function save() { window.MuzixProStorage.save(state); }
  function load() {
    const stored = window.MuzixProStorage.load();
    const realUserItems = items => (items || []).filter(item => !["1", "2", "3", "4"].includes(String(item.id)));
    state.downloads = realUserItems(stored.downloads);
    state.favorites = realUserItems(stored.favorites);
    state.playlists = Array.isArray(stored.playlists) ? stored.playlists : [];
    state.recentlyPlayed = realUserItems(stored.recentlyPlayed);
    state.settings = stored.settings || state.settings;
  }
  function findSong(id) { return state.downloads.find(track => track.id === id) || state.favorites.find(track => track.id === id); }
  function renderLibrary() { renderTracks("#library-list", state.favorites); }
  function playTrack(id) {
    const track = findSong(id); if (!track) return;
    state.current = track; state.playing = false;
    state.recentlyPlayed = [track, ...state.recentlyPlayed.filter(item => item.id !== track.id)].slice(0, 30);
    save(); renderTracks("#recent-list", state.recentlyPlayed);
    window.MuzixProPlayer.play(track, [track]);
  }
  load();
  const quality = $("#download-quality"), theme = $("#theme-mode");
  function applyTheme() {
    if (state.settings.theme === "system") document.documentElement.removeAttribute("data-theme");
    else document.documentElement.setAttribute("data-theme", state.settings.theme);
  }
  if (quality) quality.value = state.settings.downloadQuality;
  if (theme) theme.value = state.settings.theme;
  applyTheme();
  $("#open-settings")?.addEventListener("click", () => window.MuzixProNavigation.setPage("settings"));
  $("#settings-back")?.addEventListener("click", () => window.MuzixProNavigation.setPage("home"));
  quality?.addEventListener("change", () => { state.settings.downloadQuality = quality.value; save(); });
  theme?.addEventListener("change", () => { state.settings.theme = theme.value; applyTheme(); save(); });
  renderTracks("#recent-list", state.recentlyPlayed);
  renderLibrary();
  window.MuzixProPlaylists.init(state);
  renderTracks("#search-results", []);
  window.MuzixProSearch.init({ tracks: () => [...state.favorites, ...state.downloads], renderTracks, navigation: window.MuzixProNavigation });
  document.addEventListener("click", event => {
    const more = event.target.closest("[data-more]");
    if (more) { event.stopPropagation(); window.MuzixProModals.openOptions(more.dataset.more); return; }
    const row = event.target.closest(".track");
    if (row) playTrack(row.dataset.id);
  });
  document.addEventListener("keydown", event => {
    if ((event.key === "Enter" || event.key === " ") && event.target.matches(".track")) { event.preventDefault(); event.target.click(); }
    if (event.key === "Escape") window.MuzixProModals.close();
  });
  document.addEventListener("muzixpro:youtube-player-open", event => {
    const id = `youtube:${event.detail?.id || ""}`;
    const active = state.favorites.some(track => track.id === id);
    document.dispatchEvent(new CustomEvent("muzixpro:youtube-favorite-state", { detail: { active } }));
  });
  document.addEventListener("muzixpro:favorite-youtube", event => {
    const item = event.detail || {};
    const id = `youtube:${item.id}`;
    if (item.active) {
      if (!state.favorites.some(track => track.id === id)) state.favorites.push({ id, title: item.title || "YouTube video", artist: item.artist || "YouTube", kind: "youtube", videoId: item.id });
    } else state.favorites = state.favorites.filter(track => track.id !== id);
    save(); renderLibrary(); window.MuzixProPlaylists.render();
  });
  window.MuzixProModals.init({
    getSong: findSong,
    onPlay: playTrack,
    onFavorite: track => { if (window.MuzixProLibrary.addFavorite(state, track)) { save(); renderLibrary();
  window.MuzixProPlaylists.render(); } },
    onDownload: track => { if (window.MuzixProDownloads.add(state, track)) save(); window.MuzixProDownloads.render(state, renderTracks); }
  });
})();
