(() => {
  "use strict";
  const $ = selector => document.querySelector(selector);

  // Public Invidious instances expose a YouTube-compatible search index without
  // requiring a Google API key. Public instances can be busy or unavailable, so
  // try the currently documented instances in sequence.
  const INSTANCES = [
    "https://inv.nadeko.net",
    "https://invidious.nerdvpn.de",
    "https://yt.chocolatemoo53.com",
    "https://invidious.tiekoetter.com"
  ];
  const REQUEST_TIMEOUT_MS = 9000;
  const MAX_RESULTS = 20;

  // Invidious documents `published` as a Unix timestamp in seconds.
  // Keep the raw instant as ISO data; format it only at the point of display.
  function getPublishedDate(value) {
    const numeric = Number(value);
    if (!Number.isFinite(numeric) || numeric <= 0) return null;
    // Be defensive if an instance ever supplies milliseconds instead of seconds.
    const milliseconds = numeric > 1e12 ? numeric : numeric * 1000;
    const date = new Date(milliseconds);
    const earliest = Date.UTC(2005, 0, 1);
    if (!Number.isFinite(date.getTime()) || date.getTime() < earliest) return null;
    return date;
  }

  function formatRelativeDate(date) {
    if (!date) return "";
    const seconds = (date.getTime() - Date.now()) / 1000;
    const absolute = Math.abs(seconds);
    const units = [
      [31536000, "year"], [2592000, "month"], [604800, "week"],
      [86400, "day"], [3600, "hour"], [60, "minute"]
    ];
    const [size, unit] = units.find(([size]) => absolute >= size) || [1, "second"];
    const amount = Math.round(seconds / size);
    return new Intl.RelativeTimeFormat(undefined, { numeric: "always" }).format(amount, unit);
  }

  function normalizeVideo(item) {
    const id = String(item.videoId || item.id || "");
    if (!/^[A-Za-z0-9_-]{11}$/.test(id)) return null;
    const thumbnails = Array.isArray(item.videoThumbnails) ? item.videoThumbnails : [];
    const preferred = thumbnails.find(image => image.quality === "medium") ||
      thumbnails.find(image => image.quality === "high") || thumbnails[thumbnails.length - 1];
    const publishedDate = getPublishedDate(item.published);
    return {
      id,
      title: String(item.title || "Untitled video"),
      author: String(item.author || "YouTube creator"),
      published: publishedDate ? publishedDate.toISOString() : "",
      publishedLabel: publishedDate ? formatRelativeDate(publishedDate) : String(item.publishedText || ""),
      views: Number(item.viewCount || 0),
      thumbnail: preferred && preferred.url ? preferred.url : `https://i.ytimg.com/vi/${id}/hqdefault.jpg`
    };
  }

  function init({ navigation }) {
    const input = $("#search"), form = $("#search-form"), clear = $("#clear");
    const status = $("#youtube-status"), results = $("#youtube-results"), count = $("#youtube-result-count");
    if (!input || !form || !clear || !results) return;

    let requestNumber = 0;
    let activeController = null;
    let activeQuery = "";
    let activeInstance = "";
    let nextPage = 2;
    let hasMore = false;
    let loadingMore = false;
    let seenIds = new Set();
    let currentItems = [];
    let loadMoreStatus = null;
    let paginationController = null;

    function setStatus(message) { if (status) status.textContent = message; }
    function setBusy(busy) {
      form.setAttribute("aria-busy", String(busy));
    }
    function render(items, append = false) {
      if (!append) results.replaceChildren();
      if (count) count.textContent = `${items.length} ${items.length === 1 ? "result" : "results"}`;
      for (const video of items) {
        if (append && seenIds.has(video.id)) continue;
        seenIds.add(video.id);
        const button = document.createElement("article");
        button.className = "youtube-result";
        button.dataset.videoId = video.id;
        button.dataset.videoTitle = video.title;
        button.dataset.videoAuthor = video.author;
        button.dataset.videoPublished = video.published;

        const image = document.createElement("img");
        image.className = "youtube-thumb";
        image.loading = "lazy";
        image.alt = "";
        image.referrerPolicy = "no-referrer";
        image.src = video.thumbnail;
        image.addEventListener("error", () => {
          const fallback = `https://i.ytimg.com/vi/${video.id}/hqdefault.jpg`;
          if (image.src !== fallback) image.src = fallback;
        }, { once: true });

        const body = document.createElement("span");
        body.className = "youtube-result-body";
        const title = document.createElement("strong");
        title.className = "youtube-result-title";
        title.textContent = video.title;
        const author = document.createElement("span");
        author.className = "youtube-result-author";
        author.textContent = video.author;
        const meta = document.createElement("span");
        meta.className = "youtube-result-meta";
        const views = video.views ? `${new Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 }).format(video.views)} views` : "";
        meta.textContent = [video.publishedLabel, views].filter(Boolean).join(" · ");
        body.append(title, author, meta);

        const play = document.createElement("span");
        play.className = "youtube-result-play";
        play.textContent = "▶";
        play.setAttribute("aria-hidden", "true");
        const add = document.createElement("button"); add.type = "button"; add.className = "youtube-add"; add.textContent = "+"; add.title = "Add to playlist"; add.setAttribute("aria-label", `Add ${video.title} to a playlist`); add.dataset.addYoutube = video.id; add.dataset.addTitle = video.title; add.dataset.addAuthor = video.author;
        button.append(image, body, add, play);
        results.append(button);
      }
      if (!items.length && !append) {
        results.innerHTML = window.MuzixProUI.renderEmptyState();
      }
    }

    async function requestFromInstance(instance, query, signal, page = 1) {
      const url = new URL("/api/v1/search", instance);
      url.search = new URLSearchParams({ q: query, type: "video", page: String(page) }).toString();
      const response = await fetch(url, {
        method: "GET",
        mode: "cors",
        credentials: "omit",
        cache: "no-store",
        headers: { "Accept": "application/json" },
        signal
      });
      if (!response.ok) throw new Error(`Instance returned HTTP ${response.status}`);
      const data = await response.json();
      if (!Array.isArray(data)) throw new Error("Instance returned an unexpected response");
      return data.map(normalizeVideo).filter(Boolean).slice(0, page === 1 ? MAX_RESULTS : 10);
    }

    async function searchYouTube() {
      const query = input.value.trim();
      navigation.setPage("search-page");
      if (!query) {
        setStatus("Enter something to search for.");
        input.focus();
        return;
      }

      const thisRequest = ++requestNumber;
      activeController?.abort();
      activeController = new AbortController();
      results.replaceChildren();
      activeQuery = query; activeInstance = ""; nextPage = 2; hasMore = false; loadingMore = false;
      seenIds = new Set(); currentItems = [];
      if (loadMoreStatus) { loadMoreStatus.remove(); loadMoreStatus = null; }
      paginationController?.abort();
      if (count) count.textContent = "";
      setBusy(true);
      setStatus(`Searching YouTube for “${query}”…`);

      const failures = [];
      try {
        for (const instance of INSTANCES) {
          if (thisRequest !== requestNumber) return;
          try {
            const attemptController = new AbortController();
            const cancelAttempt = () => attemptController.abort();
            activeController.signal.addEventListener("abort", cancelAttempt, { once: true });
            const timeout = setTimeout(() => attemptController.abort(), REQUEST_TIMEOUT_MS);
            let videos;
            try { videos = await requestFromInstance(instance, query, attemptController.signal); }
            finally {
              clearTimeout(timeout);
              activeController.signal.removeEventListener("abort", cancelAttempt);
            }
            if (thisRequest !== requestNumber) return;
            activeInstance = instance;
            currentItems = videos.slice();
            seenIds = new Set(videos.map(video => video.id));
            hasMore = videos.length >= 10;
            render(videos);
            if (videos.length >= 10 && document.documentElement.scrollHeight <= window.innerHeight + 120) {
              requestAnimationFrame(() => loadNextPage());
            }
            setStatus(videos.length
              ? `Showing ${videos.length} results for “${query}”. Select a video to play it.`
              : `No videos found for “${query}”.`);
            return;
          } catch (error) {
            if (error.name === "AbortError" && thisRequest !== requestNumber) return;
            if (error.name === "AbortError") failures.push("request timed out");
            else failures.push(error.message || "request failed");
          }
        }
        if (thisRequest !== requestNumber) return;
        setStatus("YouTube search is unavailable right now. Public search instances may be busy or blocking browser requests. Please try again later.");
        if (count) count.textContent = "";
        console.warn("MuzixPro: all public search instances failed.", failures);
      } finally {
        if (thisRequest === requestNumber) setBusy(false);
      }
    }

    async function loadNextPage() {
      if (!hasMore || loadingMore || !activeQuery || !activeInstance) return;
      loadingMore = true;
      if (!loadMoreStatus) { loadMoreStatus = document.createElement("p"); loadMoreStatus.className = "search-pagination-status"; loadMoreStatus.setAttribute("role", "status"); results.after(loadMoreStatus); }
      loadMoreStatus.textContent = "Loading more results…";
      const thisRequest = requestNumber;
      paginationController = new AbortController();
      const timeout = setTimeout(() => paginationController?.abort(), REQUEST_TIMEOUT_MS);
      try {
        const videos = await requestFromInstance(activeInstance, activeQuery, paginationController.signal, nextPage);
        if (thisRequest !== requestNumber) return;
        const fresh = videos.filter(video => !seenIds.has(video.id));
        if (fresh.length) {
          currentItems.push(...fresh);
          render(fresh, true);
          nextPage++;
          hasMore = videos.length >= 10 && fresh.length > 0;
          if (count) count.textContent = `${currentItems.length} results`;
        } else {
          hasMore = false;
        }
        if (!hasMore) loadMoreStatus.textContent = "No more results available.";
        else loadMoreStatus.textContent = "";
      } catch (error) {
        if (thisRequest === requestNumber) { hasMore = false; loadMoreStatus.textContent = "More results are unavailable from this search provider."; }
      } finally {
        clearTimeout(timeout);
        if (thisRequest === requestNumber) loadingMore = false;
      }
    }
    window.addEventListener("scroll", () => {
      if (!document.querySelector("#search-page")?.classList.contains("active")) return;
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 500) loadNextPage();
    }, { passive: true });

    input.addEventListener("focus", () => navigation.setPage("search-page"));
    form.addEventListener("submit", event => { event.preventDefault(); searchYouTube(); });
    clear.addEventListener("click", () => {
      ++requestNumber;
      activeController?.abort();
      input.value = "";
      results.replaceChildren();
      activeQuery = ""; activeInstance = ""; hasMore = false; loadingMore = false; seenIds.clear(); currentItems = [];
      if (loadMoreStatus) { loadMoreStatus.remove(); loadMoreStatus = null; }
      paginationController?.abort();
      if (count) count.textContent = "";
      setBusy(false);
      setStatus("Enter a search above to find YouTube videos.");
      input.focus();
    });
    results.addEventListener("click", event => {
      const add = event.target.closest("[data-add-youtube]");
      if (add) {
        event.preventDefault();
        event.stopPropagation();
        window.MuzixProPlaylists?.chooseYouTube({
          id: add.dataset.addYoutube,
          title: add.dataset.addTitle,
          artist: add.dataset.addAuthor
        });
        return;
      }
      const result = event.target.closest("[data-video-id]");
      if (result) { window.MuzixProPlaylists?.stopQueue(); window.MuzixProMedia?.playYouTube(result.dataset.videoId, result.dataset.videoTitle, result.dataset.videoAuthor || "YouTube", { published: result.dataset.videoPublished || "" }); }
    });
  }

  window.MuzixProSearch = Object.freeze({ init });
})();
