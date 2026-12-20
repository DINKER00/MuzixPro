(() => {
"use strict";

// HTML5 audio engine. Tracks must provide a playable `audioUrl` field.
const audio = new Audio();
audio.preload = "metadata";
audio.id = "muzixpro-audio";
let currentTrack = null;
let queue = [];
let queueIndex = -1;
const $ = selector => document.querySelector(selector);

function setStatus(message) {
  const artist = $("#player-artist");
  if (artist && currentTrack) artist.textContent = message || currentTrack.artist;
}

function render() {
  if (!currentTrack) return;
  const cover = $("#player-cover");
  const title = $("#player-title");
  const artist = $("#player-artist");
  const button = document.querySelector(".player .play");
  if (cover) cover.src = currentTrack.art || "";
  if (title) title.textContent = currentTrack.title || "Unknown track";
  if (artist) artist.textContent = currentTrack.artist || "Unknown artist";
  if (button) {
    button.textContent = audio.paused ? "▶" : "Ⅱ";
    button.setAttribute("aria-label", audio.paused ? "Play" : "Pause");
  }
}

async function play(track, tracks) {
  if (!track || !track.id) return false;
  if (Array.isArray(tracks) && tracks.length) queue = tracks.slice();
  else if (!queue.some(item => item.id === track.id)) queue = [track];
  queueIndex = queue.findIndex(item => item.id === track.id);
  if (queueIndex < 0) { queue.push(track); queueIndex = queue.length - 1; }
  currentTrack = track;
  render();

  if (!track.audioUrl) {
    audio.pause();
    audio.removeAttribute("src");
    audio.load();
    render();
    setStatus("Audio source not configured");
    return false;
  }

  if (audio.src !== new URL(track.audioUrl, document.baseURI).href) audio.src = track.audioUrl;
  try {
    await audio.play();
    render();
    return true;
  } catch (error) {
    render();
    setStatus(error && error.name === "NotAllowedError" ? "Tap Play to start audio" : "Unable to play this audio source");
    return false;
  }
}

async function toggle() {
  if (!currentTrack) return false;
  if (audio.paused) return play(currentTrack);
  audio.pause();
  render();
  return true;
}

function next() {
  if (!queue.length) return false;
  queueIndex = (queueIndex + 1) % queue.length;
  return play(queue[queueIndex], queue);
}

audio.addEventListener("play", render);
audio.addEventListener("pause", render);
audio.addEventListener("ended", () => {
  if (queue.length > 1) next();
  else render();
});
audio.addEventListener("error", () => {
  if (currentTrack) setStatus("Audio file could not be loaded");
});

document.addEventListener("muzixpro:play", event => {
  const detail = event.detail || {};
  play(detail.track, detail.queue);
});

const buttons = document.querySelectorAll(".player .play");
buttons[0]?.addEventListener("click", () => {
  if (!currentTrack) {
    document.dispatchEvent(new CustomEvent("muzixpro:request-first-track"));
    return;
  }
  toggle();
});
buttons[1]?.addEventListener("click", next);

window.MuzixProPlayer = Object.freeze({ play, toggle, next, getCurrentTrack: () => currentTrack, getAudioElement: () => audio });
})();
