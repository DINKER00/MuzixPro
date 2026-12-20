# MuzixPro

MuzixPro is a static browser-based music-library interface. It can be hosted on GitHub Pages or opened through a local static web server.

## Run locally

Open `index.html` in a modern browser. For the most reliable behavior, serve the folder with a local static HTTP server and open its URL. No build step or package installation is required.

## Add playable audio

The included catalog is demonstration data and does not contain audio files. To make a track playable, add an `audioUrl` property to its object in `js/app.js`:

```js
{
  id: "1",
  title: "Example Track",
  artist: "Example Artist",
  art: "assets/images/cover.webp",
  audioUrl: "audio/example-track.mp3"
}
```

Use audio files you own or are authorized to host. The browser must be able to access the URL. The player uses the browser's HTML5 audio support; codec support depends on the browser.

## Current scope

- Search covers the built-in sample catalog and saved Favorites/Downloads.
- Favorites, Downloads, playlist names, and recently played history are saved in browser local storage.
- The current playlist feature stores playlist names; adding/removing tracks from custom playlists is not implemented yet.
- Download entries are saved library references, not an offline audio downloader. Actual offline audio requires downloadable audio files and a download/cache workflow.
- Casting and account sign-in are not implemented; the header controls explain those limitations.

## Project structure

- `index.html` — application markup and module loading
- `css/style.css` — responsive styling
- `js/app.js` — application integration and sample catalog
- `js/player.js` — HTML5 audio engine and playback controls
- `js/storage.js` — local persistence
- `js/library.js` — Favorites and playlist-name management
- `js/downloads.js` — saved download-list management
- `js/search.js` — search behavior
- `js/navigation.js` — page navigation
- `js/modals.js` — action sheet and playlist dialog
- `js/ui.js` — shared rendering and empty states
- `assets/images/` — matching empty-state illustrations
