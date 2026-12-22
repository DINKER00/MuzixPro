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
  function renderLibrary() { renderTracks("#library-list", state.favorites); const count = $("#favorites-count"); if (count) count.textContent = `${state.favorites.length} ${state.favorites.length === 1 ? "song" : "songs"}`; }
  async function playTrack(id) {
    let track = findSong(id);
    if (!track) {
      try {
        const file = (await window.MuzixProMedia.getItems()).find(item => item.id === id);
        if (file) { await window.MuzixProMedia.playItem(file.id); return; }
      } catch (_) {}
      return;
    }
    if (track.kind === "youtube") { window.MuzixProMedia.playYouTube(track.videoId || String(track.id).replace(/^youtube:/, ""), track.title); return; }
    if (track.kind === "audio" && !track.audioUrl && !track.src) { await window.MuzixProMedia.playItem(track.id); return; }
    if (track.kind === "video" && !track.src) { await window.MuzixProMedia.playItem(track.id); return; }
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
  const systemTheme = window.matchMedia?.("(prefers-color-scheme: light)");
  systemTheme?.addEventListener?.("change", () => { if (state.settings.theme === "system") applyTheme(); });
  $("#open-settings")?.addEventListener("click", () => window.MuzixProNavigation.setPage("settings"));
  $("#settings-back")?.addEventListener("click", () => window.MuzixProNavigation.setPage("home"));
  quality?.addEventListener("change", () => { state.settings.downloadQuality = quality.value; save(); });
  theme?.addEventListener("change", () => { state.settings.theme = theme.value; applyTheme(); save(); });
  renderTracks("#recent-list", state.recentlyPlayed);
  renderLibrary();
  window.MuzixProPlaylists.init(state);
  async function syncLocalLibrary() {
    try {
      const files = await window.MuzixProMedia.getItems();
      state.downloads = files.filter(f => f.kind === "audio" || f.kind === "video").map(f => ({ id:f.id, title:f.name.replace(/\.[^.]+$/, ""), artist:"On this device", kind:f.kind, art:f.art || "" }));
      renderTracks("#download-list", state.downloads);
      window.MuzixProMedia.refresh();
    } catch (error) { console.warn("Could not sync local media library", error); }
  }
  syncLocalLibrary();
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
  document.addEventListener("muzixpro:favorite-file", async event => {
    const id = event.detail?.id;
    const file = (await window.MuzixProMedia.getItems()).find(item => item.id === id);
    if (!file || state.favorites.some(item => item.id === id)) return;
    state.favorites.push({ id:file.id, title:file.name.replace(/\.[^.]+$/, ""), artist:"On this device", kind:file.kind, art:file.art || "" });
    save(); renderLibrary();
  });
  document.addEventListener("muzixpro:file-deleted", event => {
    const id = event.detail?.id;
    state.downloads = state.downloads.filter(x => x.id !== id);
    state.favorites = state.favorites.filter(x => x.id !== id);
    state.recentlyPlayed = state.recentlyPlayed.filter(x => x.id !== id);
    state.playlists.forEach(p => { p.items = p.items.filter(x => x.id !== id); });
    save(); renderLibrary(); renderTracks("#recent-list", state.recentlyPlayed); window.MuzixProPlaylists.render();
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
    onDownload: track => { if (window.MuzixProDownloads.add(state, track)) save(); window.MuzixProDownloads.render(state, renderTracks); },
    onRemove: async track => {
      state.favorites = state.favorites.filter(x => x.id !== track.id);
      state.downloads = state.downloads.filter(x => x.id !== track.id);
      state.recentlyPlayed = state.recentlyPlayed.filter(x => x.id !== track.id);
      state.playlists.forEach(p => { p.items = p.items.filter(x => x.id !== track.id && x.key !== `youtube:${track.videoId || ""}`); });
      if (String(track.id).startsWith("file-")) await window.MuzixProMedia.deleteItem(track.id);
      save(); renderLibrary(); renderTracks("#recent-list", state.recentlyPlayed); window.MuzixProPlaylists.render(); window.MuzixProMedia.refresh();
    }
  });
})();
