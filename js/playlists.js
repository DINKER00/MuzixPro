(() => {
"use strict";
const $ = s => document.querySelector(s);
let state, currentId = null, sequence = [], sequenceIndex = 0;
const esc = window.MuzixProUI.escapeHTML;
const save = () => window.MuzixProStorage.save(state);
const uid = () => "playlist-" + (crypto.randomUUID ? crypto.randomUUID() : Date.now()+Math.random().toString(16).slice(2));
function create(type) {
 const name = prompt(`Name your ${type} playlist:`);
 if (!name || !name.trim()) return;
 state.playlists.push({id:uid(),name:name.trim(),type,items:[]}); save(); render();
}
function render() {
 const grid=$("#playlist-grid"); if (!grid) return;
 grid.hidden=!!currentId;
 $("#playlist-detail").hidden=!currentId;
 grid.innerHTML=state.playlists.map(p=>`<button class="playlist playlist-button" data-open-playlist="${esc(p.id)}"><span class="playlist-art">${p.type==="audio"?"♫":"▣"}</span><b>${esc(p.name)}</b><small>${p.type==="audio"?"Audio":"Video"} · ${p.items.length} items</small></button>`).join("");
 if (currentId) renderDetail();
}
function active(){return state.playlists.find(p=>p.id===currentId)}
function renderDetail(){
 const p=active(); if(!p){currentId=null;render();return}
 $("#playlist-detail-title").textContent=p.name;
 const list=$("#playlist-items"); list.replaceChildren();
 p.items.forEach((item,i)=>{
  const row=document.createElement("div");row.className="playlist-entry";
  const name=document.createElement("span");name.textContent=item.title;
  const meta=document.createElement("small");meta.textContent=item.kind==="youtube"?"YouTube":item.kind==="video"?"Downloaded video":"Downloaded audio";
  const controls=document.createElement("div");controls.className="playlist-entry-actions";
  [["↓","download"],["↑","up"],["↓","down"],["▶","play"],["×","remove"]].forEach(([label,action])=>{const b=document.createElement("button");b.type="button";b.textContent=label;b.dataset.entryAction=action;b.dataset.index=i;b.setAttribute("aria-label",action+" "+item.title);controls.append(b)});
  row.append(name,meta,controls);list.append(row);
 });
 if(!p.items.length) list.innerHTML='<p class="media-empty">This playlist is empty. Add media using the + button beside downloaded files or YouTube search results.</p>';
}
function add(p,item){
 if(p.type==="video" && item.kind!=="video") return alert("Video playlists can only contain downloaded video files.");
 if(p.type==="audio" && item.kind==="youtube") { /* YouTube is played through its embed. */ }
 if(p.items.some(x=>x.key===item.key)) return alert("That item is already in this playlist.");
 p.items.push(item);save();renderDetail();
}
function choose(item){
 const eligible=state.playlists.filter(p=>p.type==="audio" || (p.type==="video" && item.kind==="video"));
 if(!eligible.length) return alert("Create a compatible playlist first.");
 const choice=prompt("Add to which playlist?\n"+eligible.map((p,i)=>`${i+1}. ${p.name} (${p.type})`).join("\n"));
 const p=eligible[Number(choice)-1]; if(!p)return;
 add(p,item);
}
async function chooseMedia(id){
 const items=await window.MuzixProMedia.getItems(), f=items.find(x=>x.id===id);if(!f)return;
 if(f.kind==="file")return alert("This file type cannot be played in a playlist.");
 choose({key:"file:"+f.id,id:f.id,kind:f.kind,title:f.name,artist:"On this device"});
}
function chooseYouTube(v){choose({key:"youtube:"+v.id,id:v.id,kind:"youtube",title:v.title,artist:v.artist});}
async function playEntry(p,index){
 const item=p.items[index];if(!item)return;
 sequence=p.items.slice();sequenceIndex=index;
 if(item.kind==="youtube"){window.MuzixProMedia.playYouTube(item.id,item.title);return;}
 const files=await window.MuzixProMedia.getItems(), f=files.find(x=>x.id===item.id);if(!f)return alert("The downloaded file is no longer available.");
 if(p.type==="audio"){
  const track={id:f.id,title:f.name.replace(/\.[^.]+$/,""),artist:"On this device",audioUrl:window.MuzixProMedia.getURL(f)};
  const queue=sequence.filter(x=>x.kind!=="youtube").map(x=>files.find(f=>f.id===x.id)).filter(Boolean).map(f=>({id:f.id,title:f.name.replace(/\.[^.]+$/,""),artist:"On this device",audioUrl:window.MuzixProMedia.getURL(f)}));
  window.MuzixProPlayer.play(track,queue);
 } else window.MuzixProMedia.playItem(f.id);
}
function init(appState){state=appState;
 $("#create-audio-playlist")?.addEventListener("click",()=>create("audio"));
 $("#create-video-playlist")?.addEventListener("click",()=>create("video"));
 $("#playlist-grid")?.addEventListener("click",e=>{const b=e.target.closest("[data-open-playlist]");if(b){currentId=b.dataset.openPlaylist;render();}});
 $("#playlist-back")?.addEventListener("click",()=>{currentId=null;render()});
 $("#playlist-rename")?.addEventListener("click",()=>{const p=active();if(!p)return;const n=prompt("Rename playlist:",p.name);if(n?.trim()){p.name=n.trim();save();renderDetail();render();}});
 $("#playlist-delete")?.addEventListener("click",()=>{const p=active();if(p&&confirm(`Delete "${p.name}"?`)){state.playlists=state.playlists.filter(x=>x.id!==p.id);currentId=null;save();render();}});
 $("#playlist-play")?.addEventListener("click",()=>{const p=active();if(p?.items.length)playEntry(p,0)});
 $("#playlist-shuffle")?.addEventListener("click",()=>{const p=active();if(!p?.items.length)return;const order=p.items.map((_,i)=>i);for(let i=order.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[order[i],order[j]]=[order[j],order[i]];}p.items=order.map(i=>p.items[i]);save();renderDetail();playEntry(p,0)});
 $("#playlist-items")?.addEventListener("click",e=>{const b=e.target.closest("[data-entry-action]");if(!b)return;const p=active(),i=Number(b.dataset.index),a=b.dataset.entryAction;if(!p)return;
  if(a==="download" && p.items[i]?.kind==="youtube"){alert("This is a YouTube watch link, not a downloadable media file. MuzixPro can import direct media-file URLs from sources that permit downloading, but it cannot extract or bypass YouTube playback or DRM protections.");}
  if(a==="play")playEntry(p,i);
  if(a==="remove"){p.items.splice(i,1);save();renderDetail();}
  if(a==="up"&&i>0){[p.items[i-1],p.items[i]]=[p.items[i],p.items[i-1]];save();renderDetail();}
  if(a==="down"&&i<p.items.length-1){[p.items[i+1],p.items[i]]=[p.items[i],p.items[i+1]];save();renderDetail();}
 });
 render();
}
window.MuzixProPlaylists=Object.freeze({init,chooseMedia,chooseYouTube,render});
})();