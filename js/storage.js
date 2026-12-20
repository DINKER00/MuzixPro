(() => {
"use strict";

const STORAGE_KEY = "muzixpro-ui-state-v2";
const DEFAULT_PLAYLISTS = ["Favorites"];

function load() {
  const fallback = { downloads: [], favorites: [], playlists: [...DEFAULT_PLAYLISTS], recentlyPlayed: [] };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return {
      downloads: Array.isArray(parsed.downloads) ? parsed.downloads : [],
      favorites: Array.isArray(parsed.favorites) ? parsed.favorites : [],
      playlists: Array.isArray(parsed.playlists) && parsed.playlists.length
        ? parsed.playlists.filter(name => typeof name === "string" && name.trim())
        : [...DEFAULT_PLAYLISTS],
      recentlyPlayed: Array.isArray(parsed.recentlyPlayed) ? parsed.recentlyPlayed : []
    };
  } catch (error) {
    console.warn("MuzixPro could not load saved data.", error);
    return fallback;
  }
}

function save(state) {
  if (!state) return false;
  const data = {
    downloads: Array.isArray(state.downloads) ? state.downloads : [],
    favorites: Array.isArray(state.favorites) ? state.favorites : [],
    playlists: Array.isArray(state.playlists) && state.playlists.length
      ? state.playlists : [...DEFAULT_PLAYLISTS],
    recentlyPlayed: Array.isArray(state.recentlyPlayed) ? state.recentlyPlayed.slice(0, 30) : []
  };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch (error) {
    console.warn("MuzixPro could not save data. Storage may be full or unavailable.", error);
    return false;
  }
}

function clear() {
  try {
    localStorage.removeItem(STORAGE_KEY);
    return true;
  } catch (error) {
    console.warn("MuzixPro could not clear saved data.", error);
    return false;
  }
}

window.MuzixProStorage = Object.freeze({ load, save, clear });
})();
