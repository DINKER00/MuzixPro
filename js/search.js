(() => {
"use strict";

const INSTANCES = [
  "https://yewtu.be",
  "https://inv.nadeko.net",
  "https://invidious.nerdvpn.de"
];
const $ = selector => document.querySelector(selector);

function init({ navigation }) {
  const input = $("#search");
  const form = $("#search-form");
  const clear = $("#clear");
  const status = $("#youtube-status");
  const results = $("#youtube-results");
  const count = $("#youtube-result-count");
  if (!input || !form || !clear || !results) return;

  let requestNumber = 0;
  let activeController = null;

  function setStatus(message) { if (status) status.textContent = message; }
  function formatViews(value) {
    const n = Number(value || 0);
    if (!n) return "";
    return `${new Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 }).format(n)} views`;
  }
  function formatDuration(seconds) {
    const n = Math.max(0, Number(seconds || 0));
    if (!n) return "";
    const h = Math.floor(n / 3600), m = Math.floor((n % 3600) / 60), s = n % 60;
    return h ? `${h}:${String(m).padStart(2,"0")}:${String(s).padStart(2,"0")}` : `${m}:${String(s).padStart(2,"0")}`;
  }
  function thumbnail(video) {
    const thumbs = Array.isArray(video.videoThumbnails) ? video.videoThumbnails : [];
    return thumbs.find(t => t.quality === "maxres")?.url || thumbs.find(t => t.quality === "high")?.url || thumbs.at(-1)?.url || `https://i.ytimg.com/vi/${video.videoId}/hqdefault.jpg`;
  }
  function render(items) {
    results.replaceChildren();
    if (count) count.textContent = `${items.length} ${items.length === 1 ? "result" : "results"}`;
    for (const video of items) {
      if (!video.videoId || video.type && video.type !== "video") continue;
      const button = document.createElement("button");
      button.type = "button";
      button.className = "youtube-result";
      button.dataset.videoId = video.videoId;
      button.dataset.videoTitle = video.title || "YouTube video";
      const image = document.createElement("img");
      image.className = "youtube-thumb";
      image.loading = "lazy";
      image.alt = "";
      image.src = thumbnail(video);
      const body = document.createElement("span"); body.className = "youtube-result-body";
      const title = document.createElement("strong"); title.className = "youtube-result-title"; title.textContent = video.title || "Untitled video";
      const author = document.createElement("span"); author.className = "youtube-result-author"; author.textContent = video.author || "YouTube creator";
      const meta = document.createElement("span"); meta.className = "youtube-result-meta";
      meta.textContent = [formatViews(video.viewCount), video.publishedText, formatDuration(video.lengthSeconds)].filter(Boolean).join(" · ");
      body.append(title, author, meta);
      const play = document.createElement("span"); play.className = "youtube-result-play"; play.textContent = "▶"; play.setAttribute("aria-hidden", "true");
      button.append(image, body, play);
      results.append(button);
    }
    if (!results.children.length) {
      const empty = document.createElement("p"); empty.className = "youtube-no-results"; empty.textContent = "No videos were found for that search.";
      results.append(empty);
    }
  }

  async function searchYouTube() {
    const query = input.value.trim();
    navigation.setPage("search-page");
    if (!query) { setStatus("Enter something to search for."); input.focus(); return; }
    const thisRequest = ++requestNumber;
    activeController?.abort();
    activeController = new AbortController();
    results.replaceChildren();
    if (count) count.textContent = "";
    setStatus(`Searching YouTube for “${query}”…`);

    let lastError;
    for (const base of INSTANCES) {
      if (thisRequest !== requestNumber) return;
      try {
        const endpoint = `${base}/api/v1/search?q=${encodeURIComponent(query)}&type=video&page=1`;
        const response = await fetch(endpoint, { signal: activeController.signal, headers: { Accept: "application/json" } });
        if (!response.ok) throw new Error(`Search service returned ${response.status}`);
        const data = await response.json();
        if (!Array.isArray(data)) throw new Error("Unexpected search response");
        if (thisRequest !== requestNumber) return;
        const videos = data.filter(item => item && item.videoId && (!item.type || item.type === "video")).slice(0, 20);
        render(videos);
        setStatus(videos.length ? `Showing YouTube results for “${query}”. Select a video to play it.` : `No videos found for “${query}”.`);
        return;
      } catch (error) {
        if (error.name === "AbortError") return;
        lastError = error;
      }
    }
    if (thisRequest !== requestNumber) return;
    setStatus("YouTube search is temporarily unavailable. The public search service may be down or blocking requests. Try again in a moment.");
    if (count) count.textContent = "";
    console.warn("MuzixPro YouTube search failed:", lastError);
  }

  input.addEventListener("focus", () => navigation.setPage("search-page"));
  form.addEventListener("submit", event => { event.preventDefault(); searchYouTube(); });
  input.addEventListener("keydown", event => { if (event.key === "Enter") { event.preventDefault(); form.requestSubmit(); } });
  clear.addEventListener("click", () => { input.value = ""; activeController?.abort(); results.replaceChildren(); if (count) count.textContent = ""; setStatus("Enter a search above to find YouTube videos."); input.focus(); });
  results.addEventListener("click", event => {
    const result = event.target.closest("[data-video-id]");
    if (!result) return;
    window.MuzixProMedia?.playYouTube(result.dataset.videoId, result.dataset.videoTitle);
  });
}

window.MuzixProSearch = Object.freeze({ init });
})();
