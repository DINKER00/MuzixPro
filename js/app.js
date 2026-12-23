(() => {
  "use strict";
  const $ = selector => document.querySelector(selector);
  const state = { current: null, playing: false, downloads: [], favorites: [], playlists: [], recentlyPlayed: [], actionSong: null, settings: { downloadQuality: "720p", theme: "system", autoPictureInPicture: true } };
  const renderTracks = (selector, tracks) => window.MuzixProUI.renderTracks(selector, tracks.map(track => ({ ...track, isFavorite: state.favorites.some(item => item.id === track.id) })));
  function save() { window.MuzixProStorage.save(state); }
  function load() {
    const stored = window.MuzixProStorage.load();
    const realUserItems = items => (items || []).filter(item => !["1", "2", "3", "4"].includes(String(item.id)));
    state.downloads = realUserItems(stored.downloads);
    state.favorites = realUserItems(stored.favorites);
    state.playlists = Array.isArray(stored.playlists) ? stored.playlists : [];
    state.recentlyPlayed = realUserItems(stored.recentlyPlayed).slice(0, 15);
    state.settings = stored.settings || state.settings;
  }
  function findSong(id) { return state.downloads.find(track => track.id === id) || state.favorites.find(track => track.id === id) || state.recentlyPlayed.find(track => track.id === id); }
  function renderLibrary() { renderTracks("#library-list", state.favorites.map(track => ({ ...track, isFavorite: true }))); const count = $("#favorites-count"); if (count) count.textContent = `${state.favorites.length} ${state.favorites.length === 1 ? "song" : "songs"}`; }
  function publishFavoriteState(id) {
    if (!id) return;
    document.dispatchEvent(new CustomEvent("muzixpro:favorite-state-changed", {
      detail: { id, active: state.favorites.some(item => item.id === id) }
    }));
  }
  async function playTrack(id) {
    window.MuzixProPlaylists?.stopQueue();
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
    state.recentlyPlayed = [track, ...state.recentlyPlayed.filter(item => item.id !== track.id)].slice(0, 15);
    save(); renderTracks("#recent-list", state.recentlyPlayed);
    window.MuzixProPlayer.play(track, [track]);
  }
  load();
  window.MuzixProAppState = state;
  function updateBottomClearance() {
    const player = document.querySelector(".player");
    const nav = document.querySelector(".nav");
    const playerHeight = player && !player.hidden ? player.getBoundingClientRect().height : 0;
    const navHeight = nav ? nav.getBoundingClientRect().height : 0;
    document.documentElement.style.setProperty("--muzix-bottom-clearance", `${Math.ceil(playerHeight + navHeight + 28)}px`);
  }
  updateBottomClearance();
  if ("ResizeObserver" in window) {
    const layoutObserver = new ResizeObserver(updateBottomClearance);
    [document.querySelector(".player"), document.querySelector(".nav")].filter(Boolean).forEach(node => layoutObserver.observe(node));
  }
  document.addEventListener("muzixpro:audio-started", updateBottomClearance);
  document.addEventListener("muzixpro:file-deleted", updateBottomClearance);
  const quality = $("#download-quality"), theme = $("#theme-mode"), autoPiP = $("#auto-picture-in-picture");
  function applyTheme() {
    if (state.settings.theme === "system") document.documentElement.removeAttribute("data-theme");
    else document.documentElement.setAttribute("data-theme", state.settings.theme);
  }
  if (quality) quality.value = state.settings.downloadQuality;
  if (theme) theme.value = state.settings.theme;
  if (autoPiP) autoPiP.checked = state.settings.autoPictureInPicture !== false;
  applyTheme();
  const systemTheme = window.matchMedia?.("(prefers-color-scheme: light)");
  systemTheme?.addEventListener?.("change", () => { if (state.settings.theme === "system") applyTheme(); });
  $("#open-settings")?.addEventListener("click", () => window.MuzixProNavigation.setPage("settings"));
  $("#settings-back")?.addEventListener("click", () => window.MuzixProNavigation.setPage("home"));
  quality?.addEventListener("change", () => { state.settings.downloadQuality = quality.value; save(); });
  theme?.addEventListener("change", () => { state.settings.theme = theme.value; applyTheme(); save(); });
  autoPiP?.addEventListener("change", () => { state.settings.autoPictureInPicture = autoPiP.checked; save(); document.dispatchEvent(new CustomEvent("muzixpro:auto-pip-setting-changed", { detail: { enabled: autoPiP.checked } })); });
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
    const favorite = event.target.closest("[data-favorite-track]");
    if (favorite) {
      event.stopPropagation();
      const row = favorite.closest(".track"), id = favorite.dataset.favoriteTrack;
      const existing = state.favorites.some(item => item.id === id);
      if (existing) state.favorites = state.favorites.filter(item => item.id !== id);
      else {
        const source = state.downloads.find(item => item.id === id) || state.recentlyPlayed.find(item => item.id === id) || row;
        const track = source?.dataset ? { id, title:source.dataset.title || "Media", artist:source.dataset.artist || "", kind:source.dataset.kind || "audio", videoId:source.dataset.videoId || undefined } : { ...source };
        if (track.kind === "youtube" && !track.videoId) track.videoId = String(id).replace(/^youtube:/, "");
        state.favorites.push(track);
      }
      save(); renderLibrary(); renderTracks("#recent-list", state.recentlyPlayed); window.MuzixProMedia.refresh(); window.MuzixProPlaylists.render(); publishFavoriteState(id); return;
    }
    const more = event.target.closest("[data-more]");
    if (more) { event.stopPropagation(); const row = more.closest(".track"); window.MuzixProModals.openOptions(more.dataset.more, row?.closest("#library-list") ? "favorites" : row?.closest("#recent-list") ? "recent" : row?.closest("#download-list") ? "downloads" : "library"); return; }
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
    save(); renderLibrary(); publishFavoriteState(id);
  });
  document.addEventListener("muzixpro:toggle-track-favorite", event => {
    const track = event.detail?.track; if (!track?.id) return;
    if (state.favorites.some(item => item.id === track.id)) state.favorites = state.favorites.filter(item => item.id !== track.id);
    else state.favorites.push(track);
    save(); renderLibrary(); window.MuzixProMedia.refresh(); window.MuzixProPlaylists.render();
    publishFavoriteState(track.id);
  });
  document.addEventListener("muzixpro:local-media-played", event => {
    const track = event.detail; if (!track?.id) return;
    state.recentlyPlayed = [track, ...state.recentlyPlayed.filter(item => item.id !== track.id)].slice(0, 15);
    save(); renderTracks("#recent-list", state.recentlyPlayed);
  });
  document.addEventListener("muzixpro:toggle-file-favorite", async event => {
    const id = event.detail?.id;
    const existing = state.favorites.some(item => item.id === id);
    if (existing) state.favorites = state.favorites.filter(item => item.id !== id);
    else {
      const file = (await window.MuzixProMedia.getItems()).find(item => item.id === id);
      if (file) state.favorites.push({ id:file.id, title:file.name.replace(/\.[^.]+$/, ""), artist:"On this device", kind:file.kind, art:file.art || "" });
    }
    save(); renderLibrary(); window.MuzixProMedia.refresh(); publishFavoriteState(id);
  });
  document.addEventListener("muzixpro:file-deleted", event => {
    const id = event.detail?.id;
    state.downloads = state.downloads.filter(x => x.id !== id);
    if (state.current?.id === id) { state.current = null; state.playing = false; }
    state.favorites = state.favorites.filter(x => x.id !== id);
    state.recentlyPlayed = state.recentlyPlayed.filter(x => x.id !== id);
    state.playlists.forEach(p => { p.items = p.items.filter(x => x.id !== id); });
    save(); renderLibrary(); renderTracks("#recent-list", state.recentlyPlayed); window.MuzixProPlaylists.render();
  });
  document.addEventListener("muzixpro:youtube-player-open", event => {
    const videoId = event.detail?.id || "";
    const recent = { id:`youtube:${videoId}`, title:event.detail?.title || "YouTube video", artist:event.detail?.artist || "YouTube", published:event.detail?.published || "", kind:"youtube", videoId, url:`https://www.youtube.com/watch?v=${videoId}` };
    state.recentlyPlayed = [recent, ...state.recentlyPlayed.filter(item => item.id !== recent.id)].slice(0, 15);
    save(); renderTracks("#recent-list", state.recentlyPlayed);
    const id = `youtube:${videoId}`;
    const active = state.favorites.some(track => track.id === id);
    document.dispatchEvent(new CustomEvent("muzixpro:youtube-favorite-state", { detail: { active } }));
  });
  document.addEventListener("muzixpro:favorite-youtube", event => {
    const item = event.detail || {};
    const id = `youtube:${item.id}`;
    if (item.active) {
      if (!state.favorites.some(track => track.id === id)) state.favorites.push({ id, title: item.title || "YouTube video", artist: item.artist || "YouTube", kind: "youtube", videoId: item.id });
    } else state.favorites = state.favorites.filter(track => track.id !== id);
    save(); renderLibrary(); window.MuzixProPlaylists.render(); publishFavoriteState(id);
  });
  document.addEventListener("muzixpro:backup-restored", () => location.reload());
  window.MuzixProModals.init({
    getSong: findSong,
    onPlay: playTrack,
    onFavorite: track => { if (window.MuzixProLibrary.addFavorite(state, track)) { save(); renderLibrary();
  window.MuzixProPlaylists.render(); publishFavoriteState(track.id); } },
    onDownload: track => { if (window.MuzixProDownloads.add(state, track)) save(); window.MuzixProDownloads.render(state, renderTracks); },
    onRemove: async (track, context) => {
      if (context === "recent") state.recentlyPlayed = state.recentlyPlayed.filter(x => x.id !== track.id);
      else if (context === "favorites") state.favorites = state.favorites.filter(x => x.id !== track.id);
      else return;
      save(); renderLibrary(); renderTracks("#recent-list", state.recentlyPlayed); window.MuzixProPlaylists.render(); window.MuzixProMedia.refresh(); publishFavoriteState(track.id);
    }
  });
})();
