# MuzixPro

MuzixPro is a static browser-based music-library interface. It can be hosted on GitHub Pages or opened through a local static web server.

## Run locally

Open `index.html` in a modern browser. For the most reliable behavior, serve the folder with a local static HTTP server and open its URL. No build step or package installation is required.

## Add your own audio and video

Use the **＋** button in the top-right corner to select any file type from your device. MuzixPro stores selected file data in the browser's IndexedDB storage and lists every added file in Downloads. Audio and video files open in the player; other files can be downloaded back to the device. Browser storage can still be cleared by the user or evicted by the browser, and available space varies by device.

Audio playback uses the browser's HTML5 audio engine. Video playback uses the browser's native video controls. Picture in Picture is attempted automatically when the app is backgrounded, where the browser permits it. Supported formats and codecs depend on the browser and device; no web app can play literally every media format.

## Current scope

- Search queries YouTube through a short failover list of public Invidious instances and displays video results inside MuzixPro. This avoids a Google API key, but it depends on independent public services that can be rate-limited, offline, or block browser (CORS) requests. Selecting a result opens the dedicated MuzixPro now-playing screen and uses YouTube's official embedded playback surface with MuzixPro controls beneath it. The YouTube IFrame API is required for custom playback controls; if the API cannot load, the player falls back to YouTube's own controls and reports that state.
- Previously stored sample tracks are filtered out; there is no built-in demo music, album, or playlist catalog.
- Locally added files are stored in IndexedDB and appear in Downloads. Other file types are offered as file downloads; playback depends on browser codec support.
- Casting is not implemented.
- The dedicated video screen provides play/pause, 10-second seeking, a timeline slider, favorite state, and playback-speed selection. YouTube only accepts playback rates it reports as available for a particular video. YouTube selects stream quality automatically; the IFrame API does not provide a reliable user-controlled quality selector. Local video quality is fixed by the imported file.

## Project structure

- `index.html` — application markup and module loading
- `css/style.css` — responsive styling
- `js/app.js` — application integration without demo catalog content
- `js/player.js` — HTML5 audio engine, playback controls, and Media Session integration
- `js/media.js` — IndexedDB-backed user audio/video library, YouTube IFrame API integration, and dedicated video-player controls
- `js/storage.js` — local persistence
- `js/library.js` — saved Favorites rendering
- `js/downloads.js` — saved download-list management
- `js/search.js` — in-app YouTube search and result selection
- `js/navigation.js` — page navigation
- `js/modals.js` — track action sheet
- `js/ui.js` — shared rendering and empty states
- `assets/images/` — matching empty-state illustrations

## Background playback notes

MuzixPro uses the browser Media Session API for lock-screen metadata and media controls where available. Audio may continue while the app is backgrounded or the phone is locked, but this is controlled by the operating system, browser, power-saving settings, and user permissions. A GitHub Pages website cannot guarantee Spotify-style background playback on every iPhone/browser configuration. Video Picture in Picture is attempted automatically when the app is backgrounded, but browsers and operating systems may block automatic PiP unless their own conditions are met. For the most consistent iPhone behavior, add the site to the Home Screen and test playback on the target iOS version.


## Mobile web app / PWA

MuzixPro is configured for mobile browsers and installation as a Progressive Web App:
- Responsive viewport and iOS safe-area spacing.
- Web app manifest, app name, theme colors, and install icon.
- Service worker caches the app shell for repeat/offline launches (media files remain in IndexedDB).
- The first-launch explanation uses the browser native alert dialog once per browser storage profile.

For iPhone, open the HTTPS site in Safari, tap Share, then **Add to Home Screen**. For Android, open the HTTPS site in Chrome and use **Install app** / **Add to Home screen** from the browser menu.

The app icon files are in `assets/icons/`. Replace `muzixpro.svg` and `apple-touch-icon.png` with your own artwork to use a custom icon. Keep the filenames or update the corresponding references in `index.html` and `manifest.webmanifest`.

Background playback and media codec support remain subject to the browser and operating system. A PWA does not grant the same background-audio guarantees as a native app.


The first-launch privacy explanation uses the browser native JavaScript `alert()` dialog rather than a webpage-styled imitation. The navigation bar uses a layered translucent CSS glass effect; the native Apple Liquid Glass framework is not exposed to ordinary web apps.


## Playlists
MuzixPro supports persistent audio and video playlists. Create playlists from the Library page. Use the plus control beside downloaded files or YouTube search results to add compatible media. Playlist entries can be removed and reordered; playlists can be renamed, deleted, played, or shuffled. Audio playlists accept YouTube items and downloaded audio/video files (downloaded video files are played audio-only). Video playlists accept downloaded video files and use the native video player.

## App-scoped network filtering

The service worker applies a conservative, hostname-based third-party request filter using cached EasyList, EasyPrivacy, and AdGuard Tracking Protection subscriptions plus an offline baseline. Filter subscriptions refresh at most once per 24 hours and the last known-good copy is retained if an update fails. Implementation scope, parser coverage, and limitations are documented in `PRIVACY_FILTERS.md`; this is not a browser-wide extension or a guarantee that every ad or tracker is blocked.


## Update: December 2026

This update improves playlist presentation and icon editing, replaces download deletion text with an icon, removes the successful-add notification, clears active playback when its downloaded file is deleted, adds responsive bottom-player scroll clearance, adds provider-backed search pagination, displays YouTube channel/publication metadata, and adds best-effort mobile landscape fullscreen and automatic local-video PiP handling.

Browser restrictions remain: automatic fullscreen and automatic Picture-in-Picture may be denied without a user gesture or unsupported by the browser, especially on iOS. Search pagination depends on the selected public Invidious instance honoring its `page` parameter. These behaviors require browser/device testing.
