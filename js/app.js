(() => {
  "use strict";
  const $ = selector => document.querySelector(selector);
  const state = { current: null, playing: false, downloads: [], favorites: [], playlists: [], recentlyPlayed: [], actionSong: null };
  const renderTracks = window.MuzixProUI.renderTracks;
  function save() { window.MuzixProStorage.save(state); }
  function load() {
    const stored = window.MuzixProStorage.load();
    const realUserItems = items => (items || []).filter(item => !["1", "2", "3", "4"].includes(String(item.id)));
    state.downloads = realUserItems(stored.downloads);
    state.favorites = realUserItems(stored.favorites);
    state.playlists = [];
    state.recentlyPlayed = realUserItems(stored.recentlyPlayed);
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
  renderTracks("#recent-list", state.recentlyPlayed);
  renderLibrary();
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
  window.MuzixProModals.init({
    getSong: findSong,
    onPlay: playTrack,
    onFavorite: track => { if (window.MuzixProLibrary.addFavorite(state, track)) { save(); renderLibrary(); } },
    onDownload: track => { if (window.MuzixProDownloads.add(state, track)) save(); window.MuzixProDownloads.render(state, renderTracks); }
  });
})();
