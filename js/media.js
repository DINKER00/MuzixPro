(() => {
  "use strict";
  const DB_NAME = "muzixpro-media-library", DB_VERSION = 1, STORE = "media";
  const $ = selector => document.querySelector(selector);
  const objectURLs = new Map();
  let dbPromise;

  function openDB() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      if (!window.indexedDB) return reject(new Error("This browser does not support local file storage."));
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => { if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE, { keyPath: "id" }); };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error("Could not open local file storage."));
    });
    return dbPromise;
  }
  async function transact(mode, action) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode), request = action(tx.objectStore(STORE));
      if (request) { request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); }
      else { tx.oncomplete = () => resolve(true); tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error); }
    });
  }
  const getAll = () => transact("readonly", store => store.getAll());
  const put = item => transact("readwrite", store => store.put(item));
  const remove = id => transact("readwrite", store => store.delete(id));
  const clearAll = () => transact("readwrite", store => store.clear());
  const id = () => "file-" + (crypto.randomUUID ? crypto.randomUUID() : Date.now() + Math.random().toString(16).slice(2));
  function kind(file) {
    if (file.type.startsWith("audio/")) return "audio";
    if (file.type.startsWith("video/")) return "video";
    const ext = file.name.split(".").pop().toLowerCase();
    if (["mp3","m4a","aac","wav","ogg","oga","flac","opus","aiff","wma"].includes(ext)) return "audio";
    if (["mp4","m4v","mov","webm","ogv","mpeg","mpg","3gp","avi","mkv"].includes(ext)) return "video";
    return "file";
  }
  function url(item) {
    if (!objectURLs.has(item.id)) objectURLs.set(item.id, URL.createObjectURL(item.blob));
    return objectURLs.get(item.id);
  }
  function size(bytes) { return bytes < 1048576 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1048576).toFixed(1)} MB`; }
  function message(text) {
    let node = $("#download-status");
    if (!node) { node = document.createElement("p"); node.id = "download-status"; node.className = "media-status"; $("#download-list")?.before(node); }
    node.textContent = text;
  }
  function render(items) {
    const list = $("#download-list"), count = $("#download-count");
    if (!list) return;
    list.replaceChildren();
    if (count) count.textContent = `${items.length} ${items.length === 1 ? "item" : "items"}`;
    if (!items.length) {
      const template = document.createElement("template");
      template.innerHTML = window.MuzixProUI.renderEmptyState();
      list.append(template.content.firstElementChild); return;
    }
    items.sort((a,b) => (b.addedAt || 0) - (a.addedAt || 0));
    for (const item of items) {
      const row = document.createElement("div"); row.className = "media-row";
      const open = document.createElement("button"); open.type = "button"; open.className = "media-play"; open.dataset.openFile = item.id;
      open.setAttribute("aria-label", `${item.kind === "file" ? "Download" : "Play"} ${item.name}`);
      const icon = item.art ? document.createElement("img") : document.createElement("span");
      if (item.kind === "audio" || item.kind === "video") { icon.src = item.art || window.MuzixProUI.artwork({ title: item.name }); icon.alt = ""; icon.className = "media-kind-art"; }
      else { icon.className = "media-kind"; icon.textContent = "↓"; }
      const details = document.createElement("span"); details.className = "media-details";
      const title = document.createElement("strong"); title.textContent = item.name;
      const meta = document.createElement("small"); meta.textContent = `${item.kind === "video" ? "Video" : item.kind === "audio" ? "Audio" : "File"} · ${size(item.size)}`;
      details.append(title, meta); open.append(icon, details);
      const add = document.createElement("button"); add.type = "button"; add.className = "media-remove"; add.dataset.addPlaylist = item.id; add.textContent = "+"; add.setAttribute("aria-label", `Add ${item.name} to playlist`);
      const favoriteActive = (window.MuzixProAppState?.favorites || []).some(track => track.id === item.id);
      const fav = document.createElement("button"); fav.type = "button"; fav.className = "media-remove media-favorite" + (favoriteActive ? " is-favorite" : ""); fav.dataset.favoriteFile = item.id; fav.textContent = favoriteActive ? "♥" : "♡"; fav.setAttribute("aria-label", favoriteActive ? `Remove ${item.name} from favorites` : `Add ${item.name} to favorites`); fav.setAttribute("aria-pressed", String(favoriteActive));
      const del = document.createElement("button"); del.type = "button"; del.className = "media-remove"; del.dataset.removeFile = item.id; del.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 3v7m4-7v7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>'; del.setAttribute("aria-label", `Delete ${item.name} from Muzix Pro`);
      row.append(open, add, fav, del); list.append(row);
    }
  }
  async function refresh() { try { render(await getAll()); } catch (error) { render([]); message(error.message || "Local file storage is unavailable."); } }
  async function addFiles(files) {
    if (!files.length) return true;
    try {
      for (const file of files) await put({ id: id(), name: file.name, type: file.type || "application/octet-stream", kind: kind(file), size: file.size, addedAt: Date.now(), blob: file });
      await refresh();
      return true;
    } catch (error) {
      message(`Could not save files. Browser storage may be full. ${error.message || ""}`);
      return false;
    }
  }
  async function downloadItem(item) {
    const anchor = document.createElement("a"); anchor.href = url(item); anchor.download = item.name; document.body.append(anchor); anchor.click(); anchor.remove();
  }
  async function playItem(fileId) {
    try {
      const item = (await getAll()).find(entry => entry.id === fileId);
      if (!item) return;
      const source = url(item);
      if (item.kind === "file") { await downloadItem(item); return; }
      document.dispatchEvent(new CustomEvent("muzixpro:local-media-played", { detail: { id:item.id, title:item.name.replace(/\.[^.]+$/, ""), artist:"On this device", kind:item.kind, art:item.art || "" } }));
      if (item.kind === "audio") {
        const track = { id: item.id, title: item.name.replace(/\.[^.]+$/, ""), artist: "On this device", kind:"audio", art:item.art || "", audioUrl: source };
        playAudio(track,[track]); return;
      }
      const video = $("#media-video");
      window.MuzixProPlayer.getAudioElement().pause();
      activeMediaKind = "local"; activeYouTubeId = null; activeLocalId = item.id;
      $("#player-media-stage").hidden = false; $("#audio-player-artwork").hidden = true; $("#player-fullscreen").hidden = false;
      setFavoriteButton(!!window.MuzixProAppState?.favorites?.some(track => track.id === item.id));
      $("#video-player-title").textContent = item.name.replace(/\.[^.]+$/, ""); $("#video-player-artist").textContent = "On this device";
      $("#youtube-video").hidden = true; $("#youtube-video").replaceChildren();
      if (ytPlayer?.destroy) { try { ytPlayer.destroy(); } catch (_) {} }
      ytPlayer = null;
      video.controls = false; video.hidden = false; video.pause(); video.src = source; video.load();
      configureLocalPictureInPicture(video);
      video.setAttribute("playsinline", "");
      $("#player-adjust-panel").hidden = true;
      $("#player-more").setAttribute("aria-expanded", "false");
      $("#player-quality").disabled = true;
      $("#player-toggle").disabled = false;
      $("#player-back-10").disabled = false;
      $("#player-forward-10").disabled = false;
      setPlayerStatus("On this device");
      $("#video-player-modal").hidden = false;
      syncPlayerUI(0, 0, false);
      startPlayerTicker();
      try { await video.play(); } catch (_) { setPlayerStatus("Press Play to start this video."); }
      if ("mediaSession" in navigator && "MediaMetadata" in window) {
        try {
          navigator.mediaSession.metadata = new MediaMetadata({ title: item.name, artist: "On this device", album: "MuzixPro" });
          navigator.mediaSession.setActionHandler("play", () => video.play().catch(() => {}));
          navigator.mediaSession.setActionHandler("pause", () => video.pause());
          navigator.mediaSession.setActionHandler("seekbackward", details => { video.currentTime = Math.max(0, video.currentTime - (details.seekOffset || 10)); });
          navigator.mediaSession.setActionHandler("seekforward", details => { video.currentTime = Math.min(video.duration || Infinity, video.currentTime + (details.seekOffset || 10)); });
          navigator.mediaSession.setActionHandler("seekto", details => { if (Number.isFinite(details.seekTime)) video.currentTime = details.seekTime; });
          navigator.mediaSession.playbackState = video.paused ? "paused" : "playing";
          navigator.mediaSession.setActionHandler("play", () => video.play());
          navigator.mediaSession.setActionHandler("pause", () => video.pause());
          navigator.mediaSession.setActionHandler("seekbackward", details => { video.currentTime = Math.max(0, video.currentTime - (details.seekOffset || 10)); });
          navigator.mediaSession.setActionHandler("seekforward", details => { video.currentTime = Math.min(video.duration || Infinity, video.currentTime + (details.seekOffset || 10)); });
          navigator.mediaSession.setActionHandler("nexttrack", null); navigator.mediaSession.setActionHandler("previoustrack", null);
        } catch (_) {}
      }
    } catch (error) { message(`Could not open this file. ${error.message || ""}`); }
  }
  function playAudio(track, queue) {
    if (!track?.id || !(track.audioUrl || track.src)) return false;
    activeMediaKind="audio";activeYouTubeId=null;activeLocalId=track.id;
    $("#video-player-modal").hidden=true;
    $("#player-media-stage").hidden=true;$("#audio-player-artwork").hidden=false;
    $("#audio-player-artwork").src=track.art||window.MuzixProUI.artwork(track);
    $("#video-player-title").textContent=track.title||"Audio";$("#video-player-artist").textContent=track.artist||"On this device";
    $("#player-fullscreen").hidden=true;$("#player-quality").disabled=true;
    $("#player-toggle").disabled=false;$("#player-back-10").disabled=false;$("#player-forward-10").disabled=false;
    $("#player-adjust-panel").hidden=true;$("#player-more").setAttribute("aria-expanded","false");
    setFavoriteButton(!!window.MuzixProAppState?.favorites?.some(item=>item.id===track.id));
    document.dispatchEvent(new CustomEvent("muzixpro:local-media-played",{detail:{id:track.id,title:track.title||"Audio",artist:track.artist||"On this device",kind:"audio",art:track.art||""}}));
    return window.MuzixProPlayer.play({...track,kind:"audio"},queue);
  }
  async function deleteItem(fileId) {
    try {
      const existing = (await getAll()).find(item => item.id === fileId);
      if (!existing) return;
      if (!window.confirm(`Delete "${existing.name}" from Muzix Pro? This removes the stored copy from the app.`)) return;
      const isActiveLocal = (activeMediaKind === "local" || activeMediaKind === "audio") && activeLocalId === fileId;
      if (isActiveLocal) {
        const video = $("#media-video");
        try { video?.pause(); } catch (_) {}
        if (video) { video.removeAttribute("src"); video.load(); video.hidden = true; }
        const audio = window.MuzixProPlayer?.getAudioElement?.();
        if (audio && window.MuzixProPlayer?.getCurrentTrack?.()?.id === fileId) {
          audio.pause(); audio.removeAttribute("src"); audio.load();
        }
        if (document.pictureInPictureElement === video) {
          try { await document.exitPictureInPicture(); } catch (_) {}
        }
        activeLocalId = null;
        activeMediaKind = "local";
        $("#video-player-modal").hidden = true;
        $("#youtube-video").hidden = true;
        $("#audio-player-artwork").hidden = true;
        window.MuzixProPlayer?.clearCurrentTrack?.();
        if ("mediaSession" in navigator) {
          try { navigator.mediaSession.metadata = null; navigator.mediaSession.playbackState = "none"; } catch (_) {}
        }
      }
      await remove(fileId);
      document.dispatchEvent(new CustomEvent("muzixpro:file-deleted", { detail: { id: fileId, wasActive: isActiveLocal } }));
      const cached = objectURLs.get(fileId); if (cached) URL.revokeObjectURL(cached); objectURLs.delete(fileId); await refresh(); }
    catch (error) { message(`Could not remove this file. ${error.message || ""}`); }
  }
  let ytPlayer = null, activeYouTubeId = null, activeLocalId = null, activeMediaKind = "local";
  function autoPictureInPictureEnabled() {
    return window.MuzixProAppState?.settings?.autoPictureInPicture !== false;
  }
  function configureLocalPictureInPicture(video) {
    if (!video) return;
    const enabled = autoPictureInPictureEnabled();
    video.autoPictureInPicture = enabled;
    if (enabled) video.setAttribute("autoPictureInPicture", "");
    else video.removeAttribute("autoPictureInPicture");
    video.disablePictureInPicture = !enabled;
  }
  async function enterAutomaticPictureInPicture() {
    const video = $("#media-video");
    if (!autoPictureInPictureEnabled() || activeMediaKind !== "local" || !activeLocalId || !video || video.paused || video.ended) return;
    configureLocalPictureInPicture(video);
    try {
      if (video.webkitSupportsPresentationMode?.("picture-in-picture") && video.webkitSetPresentationMode) {
        if (video.webkitPresentationMode !== "picture-in-picture") video.webkitSetPresentationMode("picture-in-picture");
        return;
      }
      if (document.pictureInPictureEnabled && video.requestPictureInPicture && document.pictureInPictureElement !== video) {
        await video.requestPictureInPicture();
      }
    } catch (_) {
      // The browser may require a user gesture or may not support automatic PiP.
      // Playback remains active in the page when PiP cannot be entered.
    }
  }
  let ytApiPromise = null, isSeeking = false;
  const PLAYER_API_TIMEOUT_MS = 15000;
  function setPlayerStatus(text) {
    const node = $("#player-status");
    if (node) node.textContent = text || "";
  }
  function loadYouTubeApi() {
    if (window.YT?.Player) return Promise.resolve();
    if (ytApiPromise) return ytApiPromise;
    ytApiPromise = new Promise((resolve, reject) => {
      let settled = false;
      const finish = (error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        if (error) { ytApiPromise = null; reject(error); }
        else resolve();
      };
      const previous = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        try { previous?.(); } catch (_) {}
        finish(window.YT?.Player ? null : new Error("YouTube's player API did not initialize."));
      };
      let script = document.querySelector('script[src="https://www.youtube.com/iframe_api"]');
      if (!script) {
        script = document.createElement("script");
        script.src = "https://www.youtube.com/iframe_api";
        script.async = true;
        document.head.append(script);
      }
      script.addEventListener("error", () => { script.remove(); finish(new Error("YouTube's player API could not be loaded.")); }, { once: true });
      const timeout = setTimeout(() => finish(new Error("YouTube's player API took too long to respond.")), PLAYER_API_TIMEOUT_MS);
    });
    return ytApiPromise;
  }
  const fmt = value => {
    if (!Number.isFinite(Number(value))) return "0:00";
    const n = Math.max(0, Math.floor(Number(value)));
    return `${Math.floor(n / 60)}:${String(n % 60).padStart(2,"0")}`;
  };
  function notifyMiniPlayer(playing) {
    if (activeMediaKind === "audio") return;
    const video = activeMediaKind === "youtube";
    const title = video ? ($("#video-player-title")?.textContent || "Video") : ($("#video-player-title")?.textContent || "Video");
    const artist = $("#video-player-artist")?.textContent || (video ? "YouTube" : "On this device");
    document.dispatchEvent(new CustomEvent("muzixpro:video-player-state", { detail: {
      active: !!(activeYouTubeId || activeLocalId), id: activeYouTubeId ? `youtube:${activeYouTubeId}` : activeLocalId,
      title, artist, kind: video ? "youtube" : "video", playing: !!playing,
      art: ""
    }}));
  }
  function syncPlayerUI(current, duration, playing) {
    const seek = $("#player-seek");
    const safeDuration = Number.isFinite(duration) && duration > 0 ? duration : 0;
    const safeCurrent = Math.max(0, Math.min(Number(current) || 0, safeDuration || Number(current) || 0));
    if (seek) {
      seek.disabled = safeDuration <= 0;
      if (!isSeeking) seek.value = safeDuration ? String(Math.round(safeCurrent / safeDuration * 1000)) : "0";
    }
    $("#player-current-time").textContent = fmt(isSeeking && safeDuration ? Number(seek.value) / 1000 * safeDuration : safeCurrent);
    $("#player-duration").textContent = fmt(safeDuration);
    const button = $("#player-toggle");
    if (button) {
      button.textContent = playing ? "Ⅱ" : "▶";
      button.setAttribute("aria-label", playing ? "Pause" : "Play");
      button.title = playing ? "Pause" : "Play";
    }
    notifyMiniPlayer(playing);
  }
  function playerSnapshot() {
    if (activeMediaKind === "audio" && window.MuzixProPlayer) {
      const audio=window.MuzixProPlayer.getAudioElement();
      return {current:audio.currentTime||0,duration:Number.isFinite(audio.duration)?audio.duration:0,playing:!audio.paused};
    }
    if (activeMediaKind === "youtube" && ytPlayer?.getCurrentTime) {
      return { current: ytPlayer.getCurrentTime(), duration: ytPlayer.getDuration(), playing: ytPlayer.getPlayerState() === 1 };
    }
    const video = $("#media-video");
    return { current: video?.currentTime || 0, duration: Number.isFinite(video?.duration) ? video.duration : 0, playing: !!video && !video.paused };
  }
  function startPlayerTicker() {
    clearInterval(window.__muzixPlayerTicker);
    window.__muzixPlayerTicker = setInterval(() => {
      const snapshot = playerSnapshot();
      syncPlayerUI(snapshot.current, snapshot.duration, snapshot.playing);
    }, 250);
  }
  function setFavoriteButton(active) {
    const button = $("#player-favorite");
    if (!button) return;
    button.classList.toggle("is-favorite", !!active);
    button.textContent = active ? "♥" : "♡";
    button.setAttribute("aria-pressed", String(!!active));
    button.setAttribute("aria-label", active ? "Remove from favorites" : "Add to favorites");
  }
  function handleYouTubeState(event) {
    if (activeMediaKind !== "youtube") return;
    const state = event.data;
    const names = { [-1]: "Preparing video…", 0: "Video ended", 1: "Playing", 2: "Paused", 3: "Buffering…", 5: "Video cued" };
    setPlayerStatus(names[state] || "YouTube player");
    syncPlayerUI(event.target.getCurrentTime(), event.target.getDuration(), state === 1);
    if (state === 0) document.dispatchEvent(new Event("muzixpro:playlist-next"));
    if ("mediaSession" in navigator) { try { navigator.mediaSession.playbackState = state === 1 ? "playing" : state === 2 || state === 0 ? "paused" : "none"; } catch (_) {} }
  }
  async function playYouTube(videoId, title, artist = "YouTube", metadata = {}) {
    if (!/^[A-Za-z0-9_-]{11}$/.test(String(videoId || ""))) return;
    const video = $("#media-video"), frame = $("#youtube-video");
    if (!video || !frame) return;
    activeYouTubeId = videoId;
    activeLocalId = null;
    activeMediaKind = "youtube";
    window.MuzixProPlayer.getAudioElement().pause();
    video.pause(); video.removeAttribute("src"); video.load(); video.hidden = true;
    frame.hidden = false;
    video.hidden = true;
    frame.style.display = "block";
    if (!ytPlayer) frame.replaceChildren();
    $("#player-toggle").disabled = false;
    $("#player-back-10").disabled = false;
    $("#player-forward-10").disabled = false;
    $("#video-player-title").textContent = title || "Video";
    const publishedDate = metadata.published ? new Date(metadata.published) : null;
    const publishedLabel = publishedDate && Number.isFinite(publishedDate.getTime())
      ? new Intl.DateTimeFormat(undefined, { dateStyle: "long" }).format(publishedDate)
      : "";
    $("#video-player-artist").textContent = [artist || "YouTube", publishedLabel].filter(Boolean).join(" · ");
    $("#player-adjust-panel").hidden = true;
    $("#player-more").setAttribute("aria-expanded", "false");
    $("#player-quality").value = "default";
    $("#player-speed").value = "1";
    setFavoriteButton(!!window.MuzixProAppState?.favorites?.some(item => item.id === `youtube:${videoId}`));
    setPlayerStatus("Connecting to YouTube…");
    syncPlayerUI(0, 0, false);
    $("#video-player-modal").hidden = false;
    if ("mediaSession" in navigator && "MediaMetadata" in window) {
      try {
        navigator.mediaSession.metadata = new MediaMetadata({ title:title || "YouTube video", artist:artist || "YouTube", album:"MuzixPro" });
        navigator.mediaSession.setActionHandler("play", () => ytPlayer?.playVideo());
        navigator.mediaSession.setActionHandler("pause", () => ytPlayer?.pauseVideo());
        navigator.mediaSession.setActionHandler("seekbackward", details => ytPlayer?.seekTo(Math.max(0, ytPlayer.getCurrentTime() - (details.seekOffset || 10)), true));
        navigator.mediaSession.setActionHandler("seekforward", details => ytPlayer?.seekTo(ytPlayer.getCurrentTime() + (details.seekOffset || 10), true));
      } catch (_) {}
    }
    notifyMiniPlayer(false);
    document.dispatchEvent(new CustomEvent("muzixpro:youtube-player-open", { detail: { id: videoId, title:title || "YouTube video", artist:artist || "YouTube", published: metadata.published || "" } }));
    startPlayerTicker();
    try {
      await loadYouTubeApi();
      if (activeYouTubeId !== videoId) return;
      if (ytPlayer?.loadVideoById) {
        ytPlayer.loadVideoById(videoId);
        setPlayerStatus("Loading video…");
        return;
      }
      frame.replaceChildren();
      ytPlayer = new YT.Player(frame, {
        width: "100%", height: "100%", videoId,
        playerVars: { autoplay: 1, controls: 0, fs: 0, playsinline: 1, rel: 0, iv_load_policy: 3, modestbranding: 1, cc_load_policy: 0, enablejsapi: 1, origin: location.origin, widget_referrer: location.origin },
        events: {
          onReady: event => {
            if (activeYouTubeId !== videoId) { event.target.stopVideo(); return; }
            const iframe = event.target.getIframe?.();
            if (iframe) { iframe.title = `YouTube video: ${title || "Video"}`; iframe.setAttribute("allow", "autoplay; encrypted-media; picture-in-picture; fullscreen"); iframe.setAttribute("allowfullscreen", ""); iframe.style.width = "100%"; iframe.style.height = "100%"; iframe.style.border = "0"; }
            setPlayerStatus("Ready");
            notifyMiniPlayer(false);
            event.target.playVideo();
            syncPlayerUI(event.target.getCurrentTime(), event.target.getDuration(), false);
          },
          onStateChange: handleYouTubeState,
          onError: event => {
            const errors = { 2: "The video ID is invalid.", 5: "This video cannot be played in the HTML5 player.", 100: "This video is unavailable or has been removed.", 101: "The video owner does not allow embedded playback.", 150: "The video owner does not allow embedded playback." };
            setPlayerStatus(errors[event.data] || "YouTube could not play this video.");
          },
          onAutoplayBlocked: () => setPlayerStatus("Autoplay was blocked. Press Play to start the video.")
        }
      });
    } catch (error) {
      if (activeYouTubeId !== videoId) return;
      // Keep a usable official embed as a fallback if the IFrame API is blocked.
      const fallback = document.createElement("iframe");
      fallback.title = `YouTube video: ${title || "Video"}`;
      fallback.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
      fallback.allowFullscreen = true;
      fallback.style.width = "100%"; fallback.style.height = "100%"; fallback.style.border = "0";
      fallback.src = `https://www.youtube.com/embed/${videoId}?autoplay=0&playsinline=1&controls=1&fs=1&rel=0&iv_load_policy=3&modestbranding=1&cc_load_policy=0&widget_referrer=${encodeURIComponent(location.origin)}`;
      frame.replaceChildren(fallback);
      setPlayerStatus("YouTube custom controls could not connect; its built-in controls are available as a fallback.");
      const toggle = $("#player-toggle");
      if (toggle) toggle.disabled = true;
      $("#player-back-10").disabled = true;
      $("#player-forward-10").disabled = true;
    }
  }
  function closeVideo() {
    // Returning to the app should only dismiss the expanded player. Keep the active
    // media element/YouTube iframe alive so playback and the mini-player continue.
    $("#video-player-modal").hidden = true;
    const snapshot = playerSnapshot();
    notifyMiniPlayer(snapshot.playing);
    if ("mediaSession" in navigator) {
      try { navigator.mediaSession.playbackState = snapshot.playing ? "playing" : "paused"; } catch (_) {}
    }
  }
  function init() {
    document.addEventListener("muzixpro:audio-started", () => {
      $("#media-video")?.pause();ytPlayer?.pauseVideo?.();
      const track=window.MuzixProPlayer?.getCurrentTrack();
      if(track){activeMediaKind="audio";activeYouTubeId=null;activeLocalId=track.id;$("#video-player-title").textContent=track.title||"Audio";$("#video-player-artist").textContent=track.artist||"On this device";$("#audio-player-artwork").src=track.art||window.MuzixProUI.artwork(track);}
    });
    document.addEventListener("muzixpro:auto-pip-setting-changed", event => {
      configureLocalPictureInPicture($("#media-video"));
      if (event.detail?.enabled === false && document.pictureInPictureElement === $("#media-video")) {
        document.exitPictureInPicture?.().catch?.(() => {});
      }
    });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) enterAutomaticPictureInPicture();
    });
    let landscapeFullscreenPending = false;
    const enterLandscapeFullscreen = async () => {
      if (!window.matchMedia?.("(orientation: landscape)").matches || landscapeFullscreenPending) return;
      const video = $("#media-video");
      if (activeMediaKind === "audio" || !$("#video-player-modal") || $("#video-player-modal").hidden) return;
      if (activeMediaKind === "local" && video && !video.paused && !video.ended) {
        landscapeFullscreenPending = true;
        try {
          if (video.webkitEnterFullscreen && !document.fullscreenElement) video.webkitEnterFullscreen();
          else if (video.requestFullscreen && !document.fullscreenElement) await video.requestFullscreen();
        } catch (_) { /* Browsers may require a user gesture. */ }
        finally { setTimeout(() => { landscapeFullscreenPending = false; }, 800); }
      } else if (activeMediaKind === "youtube" && ytPlayer?.getPlayerState?.() === 1) {
        const frame = $("#youtube-video")?.querySelector("iframe");
        try { frame?.requestFullscreen?.(); } catch (_) { /* YouTube/browser gesture policy may block this. */ }
      }
    };
    window.addEventListener("orientationchange", enterLandscapeFullscreen);
    window.matchMedia?.("(orientation: landscape)").addEventListener?.("change", enterLandscapeFullscreen);
    window.addEventListener("pagehide", () => {
      // Best-effort fallback for browsers that expose PiP on page transitions.
      if (document.hidden) enterAutomaticPictureInPicture();
    });
    $("#media-video")?.addEventListener("play", () => { if ("mediaSession" in navigator) try { navigator.mediaSession.playbackState = "playing"; } catch (_) {} });
    $("#media-video")?.addEventListener("pause", () => { if ("mediaSession" in navigator) try { navigator.mediaSession.playbackState = "paused"; } catch (_) {} });
    const input = $("#media-file-input");
    $("#add-media")?.addEventListener("click", () => input?.click());
    input?.addEventListener("change", async () => { if (input.files?.length) await addFiles([...input.files]); input.value = ""; });
    $("#download-list")?.addEventListener("click", event => {
      const add = event.target.closest("[data-add-playlist]"); if (add) { event.stopPropagation(); window.MuzixProPlaylists?.chooseMedia(add.dataset.addPlaylist); return; }
      const del = event.target.closest("[data-remove-file]"); if (del) { event.stopPropagation(); deleteItem(del.dataset.removeFile); return; }
      const fav = event.target.closest("[data-favorite-file]"); if (fav) { event.stopPropagation(); document.dispatchEvent(new CustomEvent("muzixpro:toggle-file-favorite", { detail: { id:fav.dataset.favoriteFile } })); return; }
      const open = event.target.closest("[data-open-file]"); if (open) { window.MuzixProPlaylists?.stopQueue(); playItem(open.dataset.openFile); }
    });
    $("#close-video")?.addEventListener("click", closeVideo);
    $("#video-player-modal")?.addEventListener("click", event => { if (event.target.id === "video-player-modal") closeVideo(); });
    $("#media-video")?.addEventListener("webkitpresentationmodechanged", () => {});
    $("#media-video")?.addEventListener("timeupdate", e => syncPlayerUI(e.target.currentTime, e.target.duration, !e.target.paused));
    $("#media-video")?.addEventListener("play", () => { syncPlayerUI(videoTime(), videoDuration(), true); if ("mediaSession" in navigator) try { navigator.mediaSession.playbackState = "playing"; } catch (_) {} });
    $("#media-video")?.addEventListener("pause", () => { syncPlayerUI(videoTime(), videoDuration(), false); if ("mediaSession" in navigator) try { navigator.mediaSession.playbackState = "paused"; } catch (_) {} });
    $("#media-video")?.addEventListener("ended",()=>document.dispatchEvent(new Event("muzixpro:playlist-next")));
    function videoTime(){return $("#media-video")?.currentTime || 0;} function videoDuration(){return $("#media-video")?.duration || 0;}
    $("#player-toggle")?.addEventListener("click", () => {
      if (activeMediaKind === "audio") { window.MuzixProPlayer?.toggle(); return; }
      if (activeMediaKind === "youtube") {
        if (!ytPlayer?.getPlayerState) return;
        ytPlayer.getPlayerState() === 1 ? ytPlayer.pauseVideo() : ytPlayer.playVideo();
      } else {
        const v = $("#media-video");
        if (v.paused) v.play().catch(() => setPlayerStatus("Playback could not start. Press Play to try again."));
        else v.pause();
      }
    });
    $("#player-back-10")?.addEventListener("click", () => {
      if (activeMediaKind === "audio") { const a=window.MuzixProPlayer.getAudioElement();a.currentTime=Math.max(0,a.currentTime-10);return; }
      if (activeMediaKind === "youtube" && ytPlayer?.seekTo) ytPlayer.seekTo(Math.max(0, ytPlayer.getCurrentTime() - 10), true);
      else { const v = $("#media-video"); if (Number.isFinite(v.duration)) v.currentTime = Math.max(0, v.currentTime - 10); }
    });
    $("#player-forward-10")?.addEventListener("click", () => {
      if (activeMediaKind === "audio") { const a=window.MuzixProPlayer.getAudioElement();a.currentTime=Math.min(a.duration||Infinity,a.currentTime+10);return; }
      if (activeMediaKind === "youtube" && ytPlayer?.seekTo) ytPlayer.seekTo(ytPlayer.getCurrentTime() + 10, true);
      else { const v = $("#media-video"); if (Number.isFinite(v.duration)) v.currentTime = Math.min(v.duration, v.currentTime + 10); }
    });
    $("#player-seek")?.addEventListener("pointerdown", () => { isSeeking = true; });
    $("#player-seek")?.addEventListener("input", e => {
      const snapshot = playerSnapshot();
      if (snapshot.duration > 0) $("#player-current-time").textContent = fmt(Number(e.target.value) / 1000 * snapshot.duration);
    });
    const finishSeek = e => {
      const snapshot = activeMediaKind === "audio" ? (()=>{const a=window.MuzixProPlayer.getAudioElement();return {current:a.currentTime,duration:a.duration||0,playing:!a.paused};})() : playerSnapshot();
      if (snapshot.duration > 0) {
        const target = Number(e.target.value) / 1000 * snapshot.duration;
        if (activeMediaKind === "audio") window.MuzixProPlayer.getAudioElement().currentTime=target;
        else if (activeMediaKind === "youtube" && ytPlayer?.seekTo) ytPlayer.seekTo(target, true);
        else $("#media-video").currentTime = target;
      }
      isSeeking = false;
      const latest = playerSnapshot(); syncPlayerUI(latest.current, latest.duration, latest.playing);
    };
    $("#player-seek")?.addEventListener("change", finishSeek);
    $("#player-seek")?.addEventListener("pointerup", finishSeek);
    $("#player-seek")?.addEventListener("pointercancel", () => { isSeeking = false; });
    const toggleAdjustPanel = () => {
      const panel = $("#player-adjust-panel"), open = panel.hidden;
      panel.hidden = !open;
      $("#player-more")?.setAttribute("aria-expanded", String(open));
    };
    $("#player-more")?.addEventListener("click", toggleAdjustPanel);
    $("#player-speed")?.addEventListener("change", e => {
      const speed = Number(e.target.value);
      if (activeMediaKind === "audio") { window.MuzixProPlayer.getAudioElement().playbackRate=speed;
      } else if (activeMediaKind === "youtube") {
        if (ytPlayer?.setPlaybackRate) {
          const supported = ytPlayer.getAvailablePlaybackRates?.() || [1];
          if (supported.some(rate => Math.abs(rate - speed) < 0.001)) ytPlayer.setPlaybackRate(speed);
          else { e.target.value = String(ytPlayer.getPlaybackRate?.() || 1); setPlayerStatus("That playback speed is not available for this YouTube video."); }
        }
      } else $("#media-video").playbackRate = speed;
    });
    $("#player-quality")?.addEventListener("change", event => {
      if (activeMediaKind !== "youtube" || !ytPlayer?.setPlaybackQuality) {
        event.target.value = "default";
        setPlayerStatus("Quality selection is available for YouTube playback only.");
        return;
      }
      const requested = event.target.value;
      if (requested === "default") {
        ytPlayer.setPlaybackQuality("default");
        setPlayerStatus("YouTube is choosing the streaming quality automatically.");
        return;
      }
      const available = ytPlayer.getAvailableQualityLevels?.() || [];
      const aliases = { highres: ["highres", "hd2160", "hd1440", "hd1080", "hd720", "large", "medium", "small"], hd2160: ["hd2160"], hd1440: ["hd1440"], hd1080: ["hd1080"], hd720: ["hd720"], large: ["large"], medium: ["medium"], small: ["small"] };
      const actual = (aliases[requested] || [requested]).find(level => available.includes(level));
      if (!actual) {
        event.target.value = "default";
        setPlayerStatus("That quality is not available for this video. YouTube will choose automatically.");
        return;
      }
      ytPlayer.setPlaybackQuality(actual);
      setPlayerStatus(`Requested ${requested === "highres" ? "highest available" : event.target.selectedOptions[0].text} quality; YouTube may adjust it automatically.`);
    });
    document.addEventListener("muzixpro:video-toggle", () => {
      if (activeMediaKind === "youtube") {
        if (!ytPlayer?.getPlayerState) return;
        ytPlayer.getPlayerState() === 1 ? ytPlayer.pauseVideo() : ytPlayer.playVideo();
      } else {
        const video = $("#media-video");
        if (video.paused) video.play().catch(() => {}); else video.pause();
      }
    });
    document.addEventListener("muzixpro:open-audio-player", () => {
      const track=window.MuzixProPlayer?.getCurrentTrack();if(!track)return;
      activeMediaKind="audio";activeLocalId=track.id;activeYouTubeId=null;
      $("#video-player-title").textContent=track.title||"Audio";$("#video-player-artist").textContent=track.artist||"On this device";
      $("#player-media-stage").hidden=true;$("#audio-player-artwork").hidden=false;$("#audio-player-artwork").src=track.art||window.MuzixProUI.artwork(track);
      $("#player-fullscreen").hidden=true;$("#player-quality").disabled=true;setFavoriteButton(!!window.MuzixProAppState?.favorites?.some(item=>item.id===track.id));
      $("#video-player-modal").hidden=false;const a=window.MuzixProPlayer.getAudioElement();syncPlayerUI(a.currentTime,a.duration,!a.paused);startPlayerTicker();
    });
    document.addEventListener("muzixpro:audio-player-progress", event=>{if(activeMediaKind==="audio"&&!$("#video-player-modal").hidden){const d=event.detail||{};syncPlayerUI(d.current,d.duration,d.playing);}});
    document.addEventListener("muzixpro:video-reopen", () => {
      if (!activeYouTubeId && !activeLocalId) return;
      $("#video-player-modal").hidden = false;
      startPlayerTicker();
      const snapshot = playerSnapshot(); syncPlayerUI(snapshot.current, snapshot.duration, snapshot.playing);
    });
    $("#player-fullscreen")?.addEventListener("click", async () => {
      const stage = $("#player-media-stage");
      const video = $("#media-video");
      const iframe = $("#youtube-video iframe");
      try {
        if (document.fullscreenElement || document.webkitFullscreenElement) {
          if (document.exitFullscreen) await document.exitFullscreen();
          else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
          return;
        }
        if (activeMediaKind === "local" && video?.webkitEnterFullscreen) {
          video.webkitEnterFullscreen();
          return;
        }
        if (stage?.requestFullscreen) { await stage.requestFullscreen(); return; }
        if (stage?.webkitRequestFullscreen) { stage.webkitRequestFullscreen(); return; }
        if (iframe?.requestFullscreen) { await iframe.requestFullscreen(); return; }
        if (iframe?.webkitRequestFullscreen) { iframe.webkitRequestFullscreen(); return; }
        // The YouTube iframe's own fullscreen control is enabled as a native fallback.
        setPlayerStatus("Use the YouTube player's fullscreen control on this device.");
      } catch (_) { setPlayerStatus("Use the video player's fullscreen control on this device."); }
    });
    document.addEventListener("fullscreenchange", () => {
      const active = !!(document.fullscreenElement || document.webkitFullscreenElement);
      const button = $("#player-fullscreen");
      if (button) { button.textContent = active ? "⤢" : "⛶"; button.setAttribute("aria-label", active ? "Exit fullscreen" : "Enter fullscreen"); }
    });
    $("#player-favorite")?.addEventListener("click", () => {
      const active = !$("#player-favorite").classList.contains("is-favorite");
      setFavoriteButton(active);
      if (activeYouTubeId) document.dispatchEvent(new CustomEvent("muzixpro:favorite-youtube", { detail: { id: activeYouTubeId, title: $("#video-player-title").textContent, artist: $("#video-player-artist").textContent, active } }));
      else if (activeLocalId) document.dispatchEvent(new CustomEvent("muzixpro:toggle-track-favorite", { detail: { track: { id:activeLocalId, title:$("#video-player-title").textContent, artist:$("#video-player-artist").textContent, kind:activeMediaKind==="audio"?"audio":"video", art:$("#audio-player-artwork")?.src||"" } } }));
    });
    document.addEventListener("muzixpro:youtube-favorite-state", event => setFavoriteButton(!!event.detail?.active));
    document.addEventListener("muzixpro:favorite-state-changed", event => {
      const id = event.detail?.id;
      if (id && (id === activeLocalId || id === `youtube:${activeYouTubeId}`)) setFavoriteButton(!!event.detail.active);
    });
    refresh();
  }
  init();
  window.MuzixProMedia = Object.freeze({ refresh, addFiles, playItem, playAudio, playYouTube, closeVideo, deleteItem, getItems: getAll, getURL: item => url(item), replaceItems: async items => { await clearAll(); for (const item of items) await put(item); await refresh(); } });
})();
