(() => {
  "use strict";
  const $ = selector => document.querySelector(selector);
  const MAX_BYTES = 1024 * 1024 * 1024;
  const EXTENSIONS = /\.(mp3|m4a|aac|wav|ogg|oga|flac|opus|mp4|m4v|mov|webm|ogv|mpeg|mpg|3gp)(?:$|[?#])/i;

  function status(message) {
    let node = $("#download-status");
    if (!node) {
      node = document.createElement("p");
      node.id = "download-status";
      node.className = "media-status";
      $("#download-list")?.before(node);
    }
    if (node) node.textContent = message;
  }

  function filenameFrom(url, response) {
    const disposition = response.headers.get("content-disposition") || "";
    const encoded = disposition.match(/filename\*=UTF-8''([^;]+)/i);
    const plain = disposition.match(/filename="?([^";]+)"?/i);
    let name = encoded ? decodeURIComponent(encoded[1]) : plain ? plain[1] : "";
    if (!name) {
      try { name = decodeURIComponent(new URL(url).pathname.split("/").pop() || "download"); }
      catch (_) { name = "download"; }
    }
    return name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").slice(0, 180) || "download";
  }

  function isMediaType(type) {
    return /^(audio|video)\//i.test(type || "");
  }

  function isMediaPath(url) {
    return EXTENSIONS.test(url);
  }

  async function readResponse(response, expectedLength) {
    if (!response.body?.getReader) return response.blob();
    const reader = response.body.getReader();
    const chunks = [];
    let received = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      received += value.byteLength;
      if (received > MAX_BYTES) {
        await reader.cancel();
        throw new Error("This file exceeds the 1 GB browser-import limit.");
      }
      const progress = expectedLength > 0
        ? `Downloading media… ${Math.min(100, Math.round(received / expectedLength * 100))}%`
        : `Downloading media… ${Math.round(received / 1048576)} MB received`;
      status(progress);
    }
    return new Blob(chunks, { type: response.headers.get("content-type") || "" });
  }

  async function importURL(rawURL) {
    let parsed;
    try { parsed = new URL(rawURL); } catch (_) { throw new Error("Enter a valid HTTP or HTTPS URL."); }
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") throw new Error("Only HTTP and HTTPS media URLs are supported.");
    status("Connecting to the media source…");
    let response;
    try {
      response = await fetch(parsed.href, { mode: "cors", credentials: "omit", redirect: "follow" });
    } catch (_) {
      throw new Error("The URL could not be accessed. Please try again with another link.");
    }
    if (!response.ok) throw new Error(`The source returned HTTP ${response.status}.`);
    const type = (response.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    if (type.includes("text/html") || type.includes("application/json") || type.includes("text/plain")) {
      throw new Error("The URL did not return a media file.");
    }
    if (!isMediaType(type) && !isMediaPath(parsed.href)) {
      throw new Error("The URL did not return a supported media file.");
    }
    const length = Number(response.headers.get("content-length") || 0);
    if (length > MAX_BYTES) throw new Error("This file exceeds the 1 GB browser-import limit.");

    status("Downloading media… 0%");
    const blob = await readResponse(response, length);
    if (!blob.size) throw new Error("The source returned an empty file.");
    if (blob.size > MAX_BYTES) throw new Error("This file exceeds the 1 GB browser-import limit.");
    const finalType = type || blob.type || "application/octet-stream";
    if (!isMediaType(finalType) && !isMediaPath(parsed.href)) {
      throw new Error("The downloaded response was not a supported media file.");
    }
    const name = filenameFrom(parsed.href, response);
    const file = new File([blob], name, { type: finalType });
    const saved = await window.MuzixProMedia.addFiles([file]);
    if (saved !== true) throw new Error("The file was downloaded but could not be saved in Muzix Pro storage. Check available browser storage.");
    status(`Downloaded and saved “${name}” to Muzix Pro Downloads.`);
  }

  function init() {
    $("#import-media-url")?.addEventListener("click", async () => {
      const value = prompt("Paste a media URL to import it into Muzix Pro:");
      if (!value?.trim()) return;
      const button = $("#import-media-url");
      if (button) button.disabled = true;
      try { await importURL(value.trim()); }
      catch (error) { status(`Import failed: ${error.message || "The URL could not be imported."}`); }
      finally { if (button) button.disabled = false; }
    });
  }
  init();
  window.MuzixProDownloadEngine = Object.freeze({ importURL });
})();
