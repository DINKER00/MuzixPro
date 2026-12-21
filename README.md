# MuzixPro

MuzixPro is a static browser-based music-library interface. It can be hosted on GitHub Pages or opened through a local static web server.

## Run locally

Open `index.html` in a modern browser. For the most reliable behavior, serve the folder with a local static HTTP server and open its URL. No build step or package installation is required.

## Add your own audio and video

Use the **＋** button in the top-right corner to select audio or video files from your device. MuzixPro stores the selected file data in the browser's IndexedDB storage, so the files remain in the in-app media list after you close and reopen the site on the same browser and device. Browser storage can still be cleared by the user or evicted by the browser, and available space varies by device.

Audio playback uses the browser's HTML5 audio engine. Video playback uses the browser's native video controls and includes Fullscreen and Picture in Picture when supported. Supported formats and codecs depend on the browser and device; no web app can play literally every media format.

## Add catalog audio sources

The included catalog is demonstration data and does not contain audio files. To make a built-in sample track playable, add an `audioUrl` property to its object in `js/app.js`:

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
- Casting is not implemented. The plus button opens the local audio/video file picker.

## Project structure

- `index.html` — application markup and module loading
- `css/style.css` — responsive styling
- `js/app.js` — application integration and sample catalog
- `js/player.js` — HTML5 audio engine, playback controls, and Media Session integration
- `js/media.js` — IndexedDB-backed user audio/video library and video player
- `js/storage.js` — local persistence
- `js/library.js` — Favorites and playlist-name management
- `js/downloads.js` — saved download-list management
- `js/search.js` — search behavior
- `js/navigation.js` — page navigation
- `js/modals.js` — action sheet and playlist dialog
- `js/ui.js` — shared rendering and empty states
- `assets/images/` — matching empty-state illustrations

## Background playback notes

MuzixPro uses the browser Media Session API for lock-screen metadata and media controls where available. Audio may continue while the app is backgrounded or the phone is locked, but this is controlled by the operating system, browser, power-saving settings, and user permissions. A GitHub Pages website cannot guarantee Spotify-style background playback on every iPhone/browser configuration. Video playback in the background is especially platform-dependent; Picture in Picture is provided when the browser supports it. For the most consistent iPhone behavior, add the site to the Home Screen and test playback on the target iOS version.


## Mobile web app / PWA

MuzixPro is configured for mobile browsers and installation as a Progressive Web App:
- Responsive viewport and iOS safe-area spacing.
- Web app manifest, app name, theme colors, and install icon.
- Service worker caches the app shell for repeat/offline launches (media files remain in IndexedDB).
- The first-launch notice explains local device storage and is dismissed once per browser storage profile.

For iPhone, open the HTTPS site in Safari, tap Share, then **Add to Home Screen**. For Android, open the HTTPS site in Chrome and use **Install app** / **Add to Home screen** from the browser menu.

The app icon files are in `assets/icons/`. Replace `muzixpro.svg` and `apple-touch-icon.png` with your own artwork to use a custom icon. Keep the filenames or update the corresponding references in `index.html` and `manifest.webmanifest`.

Background playback and media codec support remain subject to the browser and operating system. A PWA does not grant the same background-audio guarantees as a native app.
