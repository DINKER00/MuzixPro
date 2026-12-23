(() => {
"use strict";

// HTML5 audio engine. Playback in the background is controlled by the browser/OS.
const audio = document.getElementById("muzixpro-audio") || new Audio();
audio.preload = "metadata";
audio.setAttribute("playsinline", "");
let currentTrack = null;
let videoTrack = null;
let videoPlaying = false;
let queue = [];
let queueIndex = -1;
const $ = selector => document.querySelector(selector);

function setStatus(message) {
  const artist = $("#player-artist");
  if (artist && currentTrack) artist.textContent = message || currentTrack.artist;
}

function updateMediaSession() {
  if (!("mediaSession" in navigator) || !currentTrack || videoTrack || !("MediaMetadata" in window)) return;
  try {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: currentTrack.title || "Unknown track",
      artist: currentTrack.artist || "Unknown artist",
      album: currentTrack.album || "MuzixPro",
      artwork: [{ src: currentTrack.art || window.MuzixProUI?.artwork(currentTrack), sizes: "512x512" }]
    });
    navigator.mediaSession.playbackState = audio.paused ? "paused" : "playing";
    if (audio.duration && Number.isFinite(audio.duration) && navigator.mediaSession.setPositionState) navigator.mediaSession.setPositionState({ duration: audio.duration, playbackRate: audio.playbackRate || 1, position: Math.min(audio.currentTime || 0, audio.duration) });
  } catch (_) {}
}

function render() {
  const player = $(".player");
  const activeTrack = videoTrack || currentTrack;
  if (player) player.hidden = !activeTrack;
  if (!activeTrack) return;
  const cover = $("#player-cover");
  const title = $("#player-title");
  const artist = $("#player-artist");
  const button = document.querySelector(".player .play");
  if (cover) { cover.src = activeTrack.art || window.MuzixProUI?.artwork(activeTrack) || ""; cover.hidden = !cover.src; }
  if (title) title.textContent = activeTrack.title || "Unknown track";
  if (artist) artist.textContent = activeTrack.artist || "Unknown artist";
  const playing = videoTrack ? videoPlaying : !audio.paused;
  if (button) {
    button.textContent = playing ? "Ⅱ" : "▶";
    button.setAttribute("aria-label", playing ? "Pause" : "Play");
  }
  if (!videoTrack) updateMediaSession();
  const favorite = $("#audio-player-favorite");
  const isFavorite = !!window.MuzixProAppState?.favorites?.some(item => item.id === activeTrack.id);
  if (favorite) { favorite.textContent = isFavorite ? "♥" : "♡"; favorite.classList.toggle("is-favorite", isFavorite); favorite.setAttribute("aria-pressed", String(isFavorite)); favorite.setAttribute("aria-label", isFavorite ? "Remove from favorites" : "Add to favorites"); }
}

async function play(track, tracks) {
  if (!track || !track.id) return false;
  videoTrack = null; videoPlaying = false;
  if (Array.isArray(tracks) && tracks.length) queue = tracks.slice();
  else if (!queue.some(item => item.id === track.id)) queue = [track];
  queueIndex = queue.findIndex(item => item.id === track.id);
  if (queueIndex < 0) { queue.push(track); queueIndex = queue.length - 1; }
  currentTrack = track;
  render();
  restoreMediaSession();
  const source = track.audioUrl || track.src;
  if (!source) {
    audio.pause(); audio.removeAttribute("src"); audio.load(); render();
    setStatus("Audio source not configured");
    return false;
  }
  if (audio.src !== new URL(source, document.baseURI).href) audio.src = source;
  try {
    await audio.play();
    render();
    return true;
  } catch (error) {
    render();
    setStatus(error && error.name === "NotAllowedError" ? "Tap Play to start audio" : "Unable to play this audio file");
    return false;
  }
}

async function toggle() {
  if (!currentTrack) return false;
  if (audio.paused) return play(currentTrack);
  audio.pause(); render(); return true;
}

function next() {
  if (!queue.length) return false;
  queueIndex = (queueIndex + 1) % queue.length;
  return play(queue[queueIndex], queue);
}

audio.addEventListener("play", () => { render(); updateMediaSession(); document.dispatchEvent(new Event("muzixpro:audio-started")); });
audio.addEventListener("timeupdate", () => { updateMediaSession(); document.dispatchEvent(new CustomEvent("muzixpro:audio-player-progress", {detail:{current:audio.currentTime,duration:audio.duration||0,playing:!audio.paused}})); });
audio.addEventListener("loadedmetadata", updateMediaSession);
audio.addEventListener("ratechange", updateMediaSession);
audio.addEventListener("pause", render);
audio.addEventListener("ended", () => { if (queue.length > 1) next(); else render(); });
audio.addEventListener("error", () => { if (currentTrack) setStatus("Audio file could not be loaded"); });
document.addEventListener("muzixpro:play", event => {
  const detail = event.detail || {};
  play(detail.track, detail.queue);
});

document.addEventListener("muzixpro:favorite-state-changed", event => {
  const activeTrack = videoTrack || currentTrack;
  if (activeTrack && event.detail?.id === activeTrack.id) render();
});
$("#audio-player-favorite")?.addEventListener("click", event => {
  event.stopPropagation();
  const track = videoTrack || currentTrack;
  if (track) document.dispatchEvent(new CustomEvent("muzixpro:toggle-track-favorite", { detail: { track: { id:track.id, title:track.title, artist:track.artist, kind:track.kind || "audio", art:track.art || "" } } }));
});
const playButton = document.querySelector(".player .play");
playButton?.addEventListener("click", () => {
  if (videoTrack) document.dispatchEvent(new Event("muzixpro:video-toggle"));
  else if (currentTrack) toggle();
});
$("#player-mini-meta")?.addEventListener("click", () => {
  if (videoTrack) document.dispatchEvent(new Event("muzixpro:video-reopen"));
  else if (currentTrack) document.dispatchEvent(new Event("muzixpro:open-audio-player"));
});
document.addEventListener("muzixpro:video-player-state", event => {
  const detail = event.detail || {};
  if (!detail.active) { videoTrack = null; videoPlaying = false; }
  else {
    videoTrack = { id:detail.id, title:detail.title, artist:detail.artist, kind:detail.kind || "video", art:detail.art || "" };
    videoPlaying = !!detail.playing;
  }
  render();
});

if ("mediaSession" in navigator) {
  const actions = {
    play: () => currentTrack && play(currentTrack),
    pause: () => { if (!audio.paused) { audio.pause(); render(); } },
    nexttrack: next,
    previoustrack: () => { if (queue.length) { queueIndex = (queueIndex - 1 + queue.length) % queue.length; play(queue[queueIndex], queue); } },
    seekto: details => { if (Number.isFinite(details.seekTime)) audio.currentTime = Math.max(0, Math.min(audio.duration || details.seekTime, details.seekTime)); }
  };
  Object.entries(actions).forEach(([action, handler]) => {
    try { navigator.mediaSession.setActionHandler(action, handler); } catch (_) {}
  });
}

function restoreMediaSession() {
  if (!("mediaSession" in navigator)) return;
  updateMediaSession();
  const handlers = {
    play: () => currentTrack && play(currentTrack),
    pause: () => { if (!audio.paused) { audio.pause(); render(); } },
    nexttrack: next,
    previoustrack: () => { if (queue.length) { queueIndex = (queueIndex - 1 + queue.length) % queue.length; play(queue[queueIndex], queue); } },
    seekto: details => { if (Number.isFinite(details.seekTime)) audio.currentTime = Math.max(0, Math.min(audio.duration || details.seekTime, details.seekTime)); }
  };
  Object.entries(handlers).forEach(([action, handler]) => { try { navigator.mediaSession.setActionHandler(action, handler); } catch (_) {} });
}

function clearCurrentTrack() {
  audio.pause(); audio.removeAttribute("src"); audio.load();
  currentTrack = null; queue = []; queueIndex = -1; videoTrack = null; videoPlaying = false;
  render();
}
window.MuzixProPlayer = Object.freeze({ play, toggle, next, restoreMediaSession, clearCurrentTrack, getCurrentTrack: () => currentTrack, getAudioElement: () => audio });
})();
