(() => {
  "use strict";
  const KEY = "muzixpro-local-storage-notice-v2";
  let alreadyShown = false;
  try { alreadyShown = localStorage.getItem(KEY) === "shown"; } catch (_) {}
  if (alreadyShown) return;

  // window.alert() is the browser's native JavaScript alert surface. The browser
  // renders it using its own platform UI rather than a webpage-styled imitation.
  window.addEventListener("load", () => {
    try {
      window.alert("MuzixPro keeps stuff on this device.\n\nYour added files, library and playlists are stored locally in this browser. They are not automatically uploaded or synced to other devices. Browser data may be removed by browser or device settings.");
      try { localStorage.setItem(KEY, "shown"); } catch (_) {}
    } catch (_) {}
  }, { once: true });
})();
