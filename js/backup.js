(() => {
  "use strict";
  const $ = selector => document.querySelector(selector);
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  const CRC_TABLE = (() => {
    const table = new Uint32Array(256);
    for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1); table[n] = c >>> 0; }
    return table;
  })();
  function crc32(bytes) { let crc = 0xffffffff; for (const byte of bytes) crc = CRC_TABLE[(crc ^ byte) & 255] ^ (crc >>> 8); return (crc ^ 0xffffffff) >>> 0; }
  function u16(view, offset, value) { view.setUint16(offset, value, true); }
  function u32(view, offset, value) { view.setUint32(offset, value >>> 0, true); }
  async function compress(bytes) {
    if (typeof CompressionStream === "undefined") return { method: 0, bytes };
    try {
      const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate-raw"));
      return { method: 8, bytes: new Uint8Array(await new Response(stream).arrayBuffer()) };
    } catch (_) { return { method: 0, bytes }; }
  }
  async function decompress(bytes, method) {
    if (method === 0) return bytes;
    if (method !== 8 || typeof DecompressionStream === "undefined") throw new Error("This ZIP uses a compression method this browser cannot read.");
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }
  async function makeZip(entries) {
    const locals = [], centrals = []; let offset = 0;
    for (const entry of entries) {
      const name = encoder.encode(entry.name), raw = entry.bytes instanceof Uint8Array ? entry.bytes : new Uint8Array(entry.bytes);
      const packed = await compress(raw), crc = crc32(raw);
      const local = new Uint8Array(30 + name.length + packed.bytes.length), lv = new DataView(local.buffer);
      u32(lv,0,0x04034b50); u16(lv,4,20); u16(lv,6,0x0800); u16(lv,8,packed.method); u32(lv,14,crc); u32(lv,18,packed.bytes.length); u32(lv,22,raw.length); u16(lv,26,name.length); u16(lv,28,0);
      local.set(name,30); local.set(packed.bytes,30+name.length); locals.push(local);
      const central = new Uint8Array(46 + name.length), cv = new DataView(central.buffer);
      u32(cv,0,0x02014b50); u16(cv,4,20); u16(cv,6,20); u16(cv,8,0x0800); u16(cv,10,packed.method); u32(cv,16,crc); u32(cv,20,packed.bytes.length); u32(cv,24,raw.length); u16(cv,28,name.length); u16(cv,30,0); u16(cv,32,0); u16(cv,34,0); u16(cv,36,0); u32(cv,38,0); u32(cv,42,offset); central.set(name,46); centrals.push(central); offset += local.length;
    }
    const centralSize = centrals.reduce((sum, item) => sum + item.length, 0), end = new Uint8Array(22), ev = new DataView(end.buffer);
    u32(ev,0,0x06054b50); u16(ev,8,entries.length); u16(ev,10,entries.length); u32(ev,12,centralSize); u32(ev,16,offset); u16(ev,20,0);
    return new Blob([...locals, ...centrals, end], { type: "application/zip" });
  }
  async function readZip(file) {
    const bytes = new Uint8Array(await file.arrayBuffer()), view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let end = -1;
    for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65558); i--) if (view.getUint32(i, true) === 0x06054b50) { end = i; break; }
    if (end < 0) throw new Error("That file is not a valid ZIP backup.");
    const count = view.getUint16(end + 10, true); let cursor = view.getUint32(end + 16, true); const files = new Map();
    for (let i = 0; i < count; i++) {
      if (view.getUint32(cursor, true) !== 0x02014b50) throw new Error("The ZIP directory is invalid.");
      const method = view.getUint16(cursor + 10, true), expectedCRC = view.getUint32(cursor + 16, true), packedSize = view.getUint32(cursor + 20, true), nameLength = view.getUint16(cursor + 28, true), extraLength = view.getUint16(cursor + 30, true), commentLength = view.getUint16(cursor + 32, true), localOffset = view.getUint32(cursor + 42, true);
      const name = decoder.decode(bytes.subarray(cursor + 46, cursor + 46 + nameLength));
      if (view.getUint32(localOffset, true) !== 0x04034b50) throw new Error("A ZIP entry is invalid.");
      const localNameLength = view.getUint16(localOffset + 26, true), localExtraLength = view.getUint16(localOffset + 28, true), dataStart = localOffset + 30 + localNameLength + localExtraLength;
      const data = await decompress(bytes.subarray(dataStart, dataStart + packedSize), method);
      if (crc32(data) !== expectedCRC) throw new Error(`A ZIP entry failed its integrity check: ${name}`);
      files.set(name, data); cursor += 46 + nameLength + extraLength + commentLength;
    }
    return files;
  }
  function status(message) { const node = $("#backup-status"); if (node) node.textContent = message; }
  async function exportBackup() {
    const state = window.MuzixProAppState;
    if (!state) throw new Error("The library is not ready yet.");
    status("Preparing your backup…");
    const media = await window.MuzixProMedia.getItems();
    const exportedState = JSON.parse(JSON.stringify(state));
    exportedState.favorites = (exportedState.favorites || []).map(item => item.kind === "youtube" ? { ...item, url:item.url || `https://www.youtube.com/watch?v=${item.videoId || String(item.id).replace(/^youtube:/, "")}` } : item);
    exportedState.playlists = (exportedState.playlists || []).map(playlist => ({ ...playlist, items:(playlist.items || []).map(item => item.kind === "youtube" ? { ...item, url:item.url || `https://www.youtube.com/watch?v=${item.id}` } : item) }));
    const manifest = { format: "muzixpro-backup", version: 1, exportedAt: new Date().toISOString(), state:exportedState, media: [] };
    const entries = [];
    for (let i = 0; i < media.length; i++) {
      const item = media[i], path = `media/${String(i).padStart(5,"0")}-${String(item.name || "file").replace(/[\\/:*?"<>|]/g,"_")}`;
      const blob = item.blob instanceof Blob ? item.blob : new Blob([item.blob || new Uint8Array()]);
      entries.push({ name: path, bytes: new Uint8Array(await blob.arrayBuffer()) });
      manifest.media.push({ id:item.id, name:item.name, type:item.type, kind:item.kind, size:item.size, addedAt:item.addedAt, path });
      status(`Preparing backup… ${i + 1}/${media.length} media files`);
    }
    entries.unshift({ name: "muzixpro-backup.json", bytes: encoder.encode(JSON.stringify(manifest)) });
    const zip = await makeZip(entries), url = URL.createObjectURL(zip), anchor = document.createElement("a");
    anchor.href = url; anchor.download = `muzixpro-backup-${new Date().toISOString().slice(0,10)}.zip`; document.body.append(anchor); anchor.click(); anchor.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
    status(`Backup exported with ${media.length} media files and all library settings.`);
  }
  async function importBackup(file) {
    if (!file) return;
    if (!confirm("Import this backup and replace the current Muzix Pro library and downloads?")) return;
    status("Reading backup…");
    const files = await readZip(file), data = files.get("muzixpro-backup.json");
    if (!data) throw new Error("This ZIP does not contain a Muzix Pro backup.");
    const manifest = JSON.parse(decoder.decode(data));
    if (manifest.format !== "muzixpro-backup" || manifest.version !== 1 || !manifest.state || !Array.isArray(manifest.media)) throw new Error("This backup format is not supported.");
    const restored = [];
    for (const item of manifest.media) {
      const bytes = files.get(item.path); if (!bytes) throw new Error(`A media file is missing from the backup: ${item.name}`);
      restored.push({ id:item.id, name:item.name, type:item.type || "application/octet-stream", kind:item.kind || "file", size:bytes.length, addedAt:item.addedAt || Date.now(), blob:new Blob([bytes], { type:item.type || "application/octet-stream" }) });
    }
    const cleanState = { downloads:manifest.state.downloads || [], favorites:(manifest.state.favorites || []).map(item => item.kind === "youtube" && !item.videoId ? { ...item, videoId:String(item.id).replace(/^youtube:/, "") } : item), playlists:(manifest.state.playlists || []).map(playlist => ({ ...playlist, items:(playlist.items || []).map(item => item.kind === "youtube" && !item.url ? { ...item, url:`https://www.youtube.com/watch?v=${item.id}` } : item) })), recentlyPlayed:(manifest.state.recentlyPlayed || []).slice(0,15), settings:manifest.state.settings || { downloadQuality:"720p", theme:"system" } };
    await window.MuzixProMedia.replaceItems(restored);
    if (!window.MuzixProStorage.save(cleanState)) throw new Error("The files were restored, but library settings could not be saved.");
    status("Backup imported. Reloading your library…");
    setTimeout(() => location.reload(), 250);
  }
  $("#export-backup")?.addEventListener("click", () => exportBackup().catch(error => status(`Export failed: ${error.message}`)));
  const input = $("#backup-file-input");
  $("#import-backup")?.addEventListener("click", () => input?.click());
  input?.addEventListener("change", () => { const file = input.files?.[0]; importBackup(file).catch(error => status(`Import failed: ${error.message}`)).finally(() => { input.value = ""; }); });
})();
