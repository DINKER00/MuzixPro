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
 grid.innerHTML=state.playlists.map(p=>`<div class="playlist-card"><button class="playlist playlist-button" data-open-playlist="${esc(p.id)}">${p.icon?`<img class="playlist-art-image" src="${p.icon}" alt="">`:`<span class="playlist-art">${p.type==="audio"?"♫":"▣"}</span>`}<b>${esc(p.name)}</b><small>${p.type==="audio"?"Audio":"Video"} · ${p.items.length} items</small></button><button type="button" class="playlist-icon-edit" data-edit-playlist-icon="${esc(p.id)}">Change icon</button></div>`).join("");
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
 if(p.items.some(x=>x.key===item.key)) return alert("That item is already in this playlist.");
 p.items.push(item);save();renderDetail();
}
function choose(item){
 const eligible=state.playlists;
 if(!eligible.length) return alert("Create a playlist first.");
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
let editorTargetId=null, drawing=false, lastPoint=null;
function openIconEditor(id){
 editorTargetId=id; const modal=$("#playlist-icon-editor"), canvas=$("#playlist-icon-canvas"), ctx=canvas.getContext("2d");
 ctx.fillStyle="#292d37";ctx.fillRect(0,0,canvas.width,canvas.height);
 const p=state.playlists.find(x=>x.id===id); if(p?.icon){const img=new Image();img.onload=()=>ctx.drawImage(img,0,0,canvas.width,canvas.height);img.src=p.icon;}
 modal.hidden=false;
}
function closeIconEditor(){$("#playlist-icon-editor").hidden=true;editorTargetId=null;}
function canvasPoint(event){const c=$("#playlist-icon-canvas"),r=c.getBoundingClientRect();return{x:(event.clientX-r.left)*c.width/r.width,y:(event.clientY-r.top)*c.height/r.height};}
function saveCanvasIcon(){const p=state.playlists.find(x=>x.id===editorTargetId);if(!p)return;try{p.icon=$("#playlist-icon-canvas").toDataURL("image/jpeg",.78);save();render();closeIconEditor();}catch(error){alert("Could not save this icon. Try a smaller image.");}}
function uploadIcon(file){if(!file)return;if(!/^image\/(png|jpeg|webp|gif)$/.test(file.type))return alert("Choose a PNG, JPEG, WebP, or GIF image.");const reader=new FileReader();reader.onload=()=>{const img=new Image();img.onload=()=>{const c=$("#playlist-icon-canvas"),ctx=c.getContext("2d");ctx.fillStyle="#292d37";ctx.fillRect(0,0,512,512);const scale=Math.max(512/img.width,512/img.height),w=img.width*scale,h=img.height*scale;ctx.drawImage(img,(512-w)/2,(512-h)/2,w,h);saveCanvasIcon();};img.onerror=()=>alert("That image could not be opened.");img.src=reader.result;};reader.readAsDataURL(file);}
function init(appState){state=appState;
 $("#create-audio-playlist")?.addEventListener("click",()=>create("audio"));
 $("#create-video-playlist")?.addEventListener("click",()=>create("video"));
 $("#playlist-grid")?.addEventListener("click",e=>{const edit=e.target.closest("[data-edit-playlist-icon]");if(edit){e.stopPropagation();openIconEditor(edit.dataset.editPlaylistIcon);return;}const b=e.target.closest("[data-open-playlist]");if(b){currentId=b.dataset.openPlaylist;render();}});
 $("#playlist-edit-icon")?.addEventListener("click",()=>{const p=active();if(p)openIconEditor(p.id);});
 $("#icon-editor-close")?.addEventListener("click",closeIconEditor);
 $("#playlist-icon-editor")?.addEventListener("click",e=>{if(e.target.id==="playlist-icon-editor")closeIconEditor();});
 $("#icon-upload")?.addEventListener("click",()=>$("#playlist-icon-file").click());
 $("#playlist-icon-file")?.addEventListener("change",e=>{uploadIcon(e.target.files?.[0]);e.target.value="";});
 $("#icon-clear")?.addEventListener("click",()=>{const c=$("#playlist-icon-canvas"),ctx=c.getContext("2d");ctx.fillStyle="#292d37";ctx.fillRect(0,0,512,512);});
 $("#icon-save")?.addEventListener("click",saveCanvasIcon);
 const canvas=$("#playlist-icon-canvas");
 canvas?.addEventListener("pointerdown",e=>{drawing=true;lastPoint=canvasPoint(e);canvas.setPointerCapture(e.pointerId);if($("#icon-tool").value==="text"){const text=$("#icon-text").value.trim();if(text){const ctx=canvas.getContext("2d");ctx.fillStyle=$("#icon-color").value;ctx.font="bold 52px system-ui";ctx.textAlign="center";ctx.fillText(text,lastPoint.x,lastPoint.y,460);}drawing=false;return;} });
 canvas?.addEventListener("pointermove",e=>{if(!drawing||$("#icon-tool").value!=="draw")return;const point=canvasPoint(e),ctx=canvas.getContext("2d");ctx.strokeStyle=$("#icon-color").value;ctx.lineWidth=Number($("#icon-brush").value);ctx.lineCap="round";ctx.lineJoin="round";ctx.beginPath();ctx.moveTo(lastPoint.x,lastPoint.y);ctx.lineTo(point.x,point.y);ctx.stroke();lastPoint=point;});
 ["pointerup","pointercancel","lostpointercapture"].forEach(name=>canvas?.addEventListener(name,()=>{drawing=false;lastPoint=null;}));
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