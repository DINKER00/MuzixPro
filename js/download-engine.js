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

  async function importURL(rawURL) {
    let parsed;
    try { parsed = new URL(rawURL); } catch (_) { throw new Error("Enter a valid media-file URL."); }
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") throw new Error("Only HTTP and HTTPS media URLs are supported.");
    if (/youtube\.com|youtu\.be|youtube-nocookie\.com/i.test(parsed.hostname)) {
      throw new Error("A YouTube watch or embed URL is not a downloadable media file. This importer requires a direct file URL from a source that permits downloads.");
    }

    status("Connecting to the media source…");
    const response = await fetch(parsed.href, { mode: "cors", credentials: "omit", redirect: "follow" });
    if (!response.ok) throw new Error(`The source returned HTTP ${response.status}.`);
    const type = (response.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    if (type.includes("text/html") || type.includes("application/json")) throw new Error("The URL returned a webpage or metadata, not a media file.");
    const length = Number(response.headers.get("content-length") || 0);
    if (length > MAX_BYTES) throw new Error("This file exceeds the 1 GB browser-import limit.");

    status("Downloading media…");
    const blob = await response.blob();
    if (!blob.size) throw new Error("The source returned an empty file.");
    if (blob.size > MAX_BYTES) throw new Error("This file exceeds the 1 GB browser-import limit.");
    const name = filenameFrom(parsed.href, response);
    const file = new File([blob], name, { type: type || blob.type || "application/octet-stream" });
    await window.MuzixProMedia.addFiles([file]);
    status(`Imported “${name}” into Downloads.`);
  }

  function init() {
    $("#import-media-url")?.addEventListener("click", async () => {
      const value = prompt("Paste a direct audio or video file URL from a source that permits downloading:");
      if (!value?.trim()) return;
      const button = $("#import-media-url");
      if (button) button.disabled = true;
      try { await importURL(value.trim()); }
      catch (error) { status(`Download failed: ${error.message || "The source could not be downloaded."}`); }
      finally { if (button) button.disabled = false; }
    });
  }
  init();
  window.MuzixProDownloadEngine = Object.freeze({ importURL });
})();
