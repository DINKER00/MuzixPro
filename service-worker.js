/* Muzix Pro service worker: app-shell caching + privacy request filtering.
 * Filter data is fetched from the lists' publishers and parsed conservatively.
 * This is an app-scoped filter, not a browser extension or device-wide firewall.
 */
const CACHE = "muzixpro-shell-v10";
const FILTER_CACHE = "muzixpro-filter-lists-v1";
const FILTER_TTL = 24 * 60 * 60 * 1000;
const MAX_LIST_BYTES = 12 * 1024 * 1024;
const MAX_FILTER_RULES = 80000;
const SHELL = ["./", "./index.html", "./css/style.css", "./js/first-run.js",
 "./js/navigation.js", "./js/ui.js", "./js/player.js", "./js/media.js",
 "./js/library.js", "./js/playlists.js", "./js/downloads.js", "./js/download-engine.js", "./js/search.js", "./js/storage.js",
 "./js/modals.js", "./js/app.js", "./js/backup.js", "./manifest.webmanifest", "./assets/icons/muzixpro.svg", "./assets/icons/apple-touch-icon.png"];

// Maintained public filter subscriptions. The worker retains the last good copy
// when a publisher is unavailable, so a temporary outage does not disable filtering.
const FILTER_SOURCES = [
  "https://easylist.to/easylist/easylist.txt",
  "https://easylist.to/easylist/easyprivacy.txt",
  "https://raw.githubusercontent.com/thedoggybrad/easylist-mirror/main/easylist.txt",
  "https://raw.githubusercontent.com/thedoggybrad/easylist-mirror/main/easyprivacy.txt",
  "https://filters.adtidy.org/extension/ublock/filters/3.txt"
];

// Small offline baseline. The maintained lists provide the broad rule coverage.
const BUILTIN_BLOCKED_HOSTS = [
  "doubleclick.net", "googlesyndication.com", "googleadservices.com", "adservice.google.com",
  "adnxs.com", "adsrvr.org", "advertising.com", "adform.net", "taboola.com", "outbrain.com",
  "criteo.com", "scorecardresearch.com", "zedo.com", "serving-sys.com", "rubiconproject.com",
  "pubmatic.com", "openx.net", "casalemedia.com", "adsafeprotected.com", "moatads.com",
  "google-analytics.com", "googletagmanager.com", "hotjar.com", "clarity.ms", "segment.io",
  "segment.com", "mixpanel.com", "amplitude.com", "fullstory.com", "mouseflow.com",
  "newrelic.com", "nr-data.net", "quantserve.com", "demdex.net", "omtrdc.net",
  "analytics.tiktok.com", "connect.facebook.net", "pixel.facebook.com", "bat.bing.com",
  "snap.licdn.com", "linkedin.com/px", "ads-twitter.com", "analytics.twitter.com"
];

// Narrow YouTube-ad endpoint rules. Deliberately avoid googlevideo.com and
// general player/watch endpoints so ordinary YouTube playback is not disrupted.
const YOUTUBE_AD_HOSTS = new Set([
  "googleads.g.doubleclick.net", "pubads.g.doubleclick.net", "securepubads.g.doubleclick.net",
  "pagead2.googlesyndication.com", "youtubeads.googleusercontent.com", "ads.youtube.com"
]);
const YOUTUBE_AD_PATHS = [
  /^\/pagead\//i,
  /^\/api\/stats\/ads(?:\/|$)/i,
  /^\/ptracking(?:\/|$)/i,
  /^\/get_midroll_info(?:\/|$)/i,
  /^\/get_video_ads(?:\/|$)/i,
  /^\/ad_break(?:\/|$)/i
];

let blockedHosts = new Set(BUILTIN_BLOCKED_HOSTS.filter(host => !host.includes("/")));
let exceptionHosts = new Set();
let networkRulesByHost = new Map();
let exceptionRulesByHost = new Map();
let acceptedRuleCount = 0;
let rulesLoaded = false;
let rulesLoadPromise = null;

function validHostname(host) {
  return typeof host === "string" && host.length <= 253 &&
    /^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/.test(host) &&
    !host.includes("..") && !host.startsWith(".") && !host.endsWith(".");
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function compileAbpPattern(host, remainder, matchCase) {
  const prefix = "^https?:\\/\\/(?:[^/?#]+\\.)*" + escapeRegex(host) + "(?::\\d+)?";
  let suffix = "";
  for (let i = 0; i < remainder.length; i++) {
    const char = remainder[i];
    if (char === "*") suffix += ".*";
    else if (char === "^") suffix += "(?:[^a-zA-Z0-9_.%-]|$)";
    else if (char === "|") suffix += i === remainder.length - 1 ? "$" : "";
    else suffix += escapeRegex(char);
  }
  try { return new RegExp(prefix + suffix, matchCase ? "" : "i"); }
  catch (_) { return null; }
}

function parseFilterList(text) {
  const hosts = new Set();
  const exceptions = new Set();
  const network = [];
  const exceptionRules = [];
  const lines = String(text || "").split(/\r?\n/);
  for (let line of lines) {
    line = line.trim();
    if (!line || line.startsWith("!") || line.startsWith("[") || line.startsWith("#")) continue;
    const isException = line.startsWith("@@||");
    if (!isException && !line.startsWith("||")) continue;
    const body = line.slice(isException ? 4 : 2);
    const optionIndex = body.lastIndexOf("$");
    const pattern = optionIndex >= 0 ? body.slice(0, optionIndex) : body;
    const optionText = optionIndex >= 0 ? body.slice(optionIndex + 1) : "";
    const match = pattern.match(/^([a-z0-9.-]+)(.*)$/i);
    if (!match) continue;
    const host = match[1].toLowerCase();
    const remainder = match[2] || "";
    if (!validHostname(host) || !/^[\w./?*^|:%+=&;,@!~#-]*$/.test(remainder)) continue;
    const options = optionText ? optionText.split(",").map(x => x.trim().toLowerCase()) : [];
    // Ignore rules requiring context or actions that this lightweight engine does not implement.
    if (options.some(x => x.startsWith("domain=") || x.startsWith("~") ||
        !["third-party", "3p", "script", "image", "stylesheet", "object", "xmlhttprequest",
          "subdocument", "font", "media", "websocket", "ping", "other", "match-case"].includes(x))) continue;
    if (!remainder && !options.length) {
      (isException ? exceptions : hosts).add(host);
      continue;
    }
    const regex = compileAbpPattern(host, remainder, options.includes("match-case"));
    if (!regex) continue;
    const rule = { host, regex, options };
    (isException ? exceptionRules : network).push(rule);
  }
  return { hosts, exceptions, network, exceptionRules };
}
function domainCandidates(hostname) {
  const labels = hostname.split(".");
  const candidates = [];
  for (let i = 0; i < labels.length - 1; i++) candidates.push(labels.slice(i).join("."));
  return candidates;
}

function requestType(request) {
  const destination = request.destination || "";
  if (destination === "script") return "script";
  if (destination === "image") return "image";
  if (destination === "style") return "stylesheet";
  if (destination === "font") return "font";
  if (destination === "audio" || destination === "video" || destination === "track") return "media";
  if (destination === "object" || destination === "embed") return "object";
  if (destination === "iframe" || destination === "frame") return "subdocument";
  if (destination === "" && (request.mode === "cors" || request.mode === "same-origin")) return "xmlhttprequest";
  return "other";
}

async function loadCachedRules() {
  if (rulesLoaded) return;
  if (rulesLoadPromise) return rulesLoadPromise;
  rulesLoadPromise = (async () => {
    try {
      const cache = await caches.open(FILTER_CACHE);
      for (const source of FILTER_SOURCES) {
        const response = await cache.match(source);
        if (!response) continue;
        const text = await response.text();
        if (text.length > 1000) mergeRules(parseFilterList(text));
      }
    } catch (_) { /* Built-in baseline remains available. */ }
    rulesLoaded = true;
  })();
  return rulesLoadPromise;
}

function mergeRules(parsed) {
  for (const host of parsed.hosts) blockedHosts.add(host);
  for (const host of parsed.exceptions) exceptionHosts.add(host);
  for (const rule of parsed.network) {
    if (acceptedRuleCount >= MAX_FILTER_RULES) break;
    let rules = networkRulesByHost.get(rule.host);
    if (!rules) networkRulesByHost.set(rule.host, rules = []);
    if (!rules.some(existing => existing.regex.source === rule.regex.source && existing.options.join(",") === rule.options.join(","))) {
      rules.push(rule); acceptedRuleCount++;
    }
  }
  for (const rule of parsed.exceptionRules) {
    if (acceptedRuleCount >= MAX_FILTER_RULES) break;
    let rules = exceptionRulesByHost.get(rule.host);
    if (!rules) exceptionRulesByHost.set(rule.host, rules = []);
    if (!rules.some(existing => existing.regex.source === rule.regex.source && existing.options.join(",") === rule.options.join(","))) {
      rules.push(rule); acceptedRuleCount++;
    }
  }
}
async function updateFilterLists() {
  await loadCachedRules();
  let cache;
  try { cache = await caches.open(FILTER_CACHE); } catch (_) { return; }
  for (const source of FILTER_SOURCES) {
    try {
      const previous = await cache.match(source);
      const lastUpdated = previous ? Number(previous.headers.get("x-muzix-updated") || 0) : 0;
      if (Date.now() - lastUpdated < FILTER_TTL) continue;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 15000);
      let response;
      try {
        response = await fetch(source, { mode: "cors", credentials: "omit", cache: "no-store", redirect: "error", signal: controller.signal });
      } finally { clearTimeout(timeout); }
      if (!response || !response.ok) continue;
      const declaredLength = Number(response.headers.get("content-length") || 0);
      if (declaredLength > MAX_LIST_BYTES) continue;
      const text = await response.text();
      if (text.length < 1000 || text.length > MAX_LIST_BYTES || !/(\|\||\[Adblock|^!)/m.test(text)) continue;
      const stored = new Response(text, { headers: { "content-type": "text/plain; charset=utf-8", "x-muzix-updated": String(Date.now()) } });
      await cache.put(source, stored);
      mergeRules(parseFilterList(text));
    } catch (_) {
      // Keep the last known-good list and continue with the next publisher.
    }
  }
}

function ruleAppliesToType(rule, type) {
  const options = rule.options;
  const types = options.filter(x => !["match-case", "third-party", "3p"].includes(x));
  return !types.length || types.includes(type);
}

function isKnownYouTubeAdRequest(url) {
  const host = url.hostname.toLowerCase();
  if (YOUTUBE_AD_HOSTS.has(host)) return true;
  const isYouTubeHost = host === "youtube.com" || host.endsWith(".youtube.com") ||
    host === "youtube-nocookie.com" || host.endsWith(".youtube-nocookie.com");
  return isYouTubeHost && YOUTUBE_AD_PATHS.some(pattern => pattern.test(url.pathname));
}

function shouldBlock(request, clientOrigin) {
  let url;
  try { url = new URL(request.url); } catch (_) { return false; }
  if (!/^https?:$/.test(url.protocol)) return false;
  if (url.origin === self.location.origin) return false;
  // Keep top-level document navigation intact. Embedded frames (including YouTube)
  // are evaluated against the host lists; YouTube itself is not on the block baseline.
  if (request.destination === "document" || (request.mode === "navigate" && !["iframe", "frame"].includes(request.destination))) return false;

  // Narrow YouTube ad endpoint checks apply even to same-origin requests.
  // They only affect requests visible to this service worker; the browser does
  // not expose cross-origin iframe traffic from the YouTube player to this PWA.
  if (isKnownYouTubeAdRequest(url)) return true;

  let sourceOrigin = clientOrigin;
  try { if (request.referrer) sourceOrigin = new URL(request.referrer).origin; } catch (_) {}
  const thirdParty = !sourceOrigin || sourceOrigin !== url.origin;
  if (!thirdParty) return false;

  const hostname = url.hostname.toLowerCase();
  const candidates = domainCandidates(hostname);
  if (candidates.some(host => exceptionHosts.has(host))) return false;
  const type = requestType(request);
  for (const host of candidates) {
    const rules = exceptionRulesByHost.get(host) || [];
    for (const rule of rules) {
      if (rule.regex.test(url.href) && ruleAppliesToType(rule, type)) return false;
    }
  }
  if (candidates.some(host => blockedHosts.has(host))) return true;
  for (const host of candidates) {
    const rules = networkRulesByHost.get(host) || [];
    for (const rule of rules) {
      if (ruleAppliesToType(rule, type) && rule.regex.test(url.href)) return true;
    }
  }
  return false;
}

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith("muzixpro-shell-") && key !== CACHE).map(key => caches.delete(key)));
    await loadCachedRules();
    await self.clients.claim();
  })());
});

self.addEventListener("message", event => {
  if (event.data && event.data.type === "MUZIX_UPDATE_PRIVACY_FILTERS") {
    event.waitUntil(updateFilterLists());
  }
});

self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);
  if (url.origin === self.location.origin) {
    if (request.method !== "GET") return;
    event.respondWith(caches.match(request).then(cached => cached || fetch(request).then(response => {
      if (response.ok && request.destination !== "video" && request.destination !== "audio") {
        const copy = response.clone();
        caches.open(CACHE).then(cache => cache.put(request, copy));
      }
      return response;
    })));
    return;
  }
  event.respondWith((async () => {
    await loadCachedRules();
    let clientOrigin = "";
    try {
      const client = event.clientId ? await self.clients.get(event.clientId) : null;
      if (client && client.url) clientOrigin = new URL(client.url).origin;
    } catch (_) {}
    if (shouldBlock(request, clientOrigin)) return new Response(null, { status: 204, statusText: "Blocked by Muzix Pro privacy filter" });
    return fetch(request);
  })());
});
