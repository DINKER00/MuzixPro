(() => {
"use strict";
const sample=[
 {id:"1",title:"Midnight City",artist:"M83",art:"https://images.unsplash.com/photo-1519608487953-e999c86e7455?w=160&auto=format&fit=crop&q=75"},
 {id:"2",title:"Sunset Lover",artist:"Petit Biscuit",art:"https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?w=160&auto=format&fit=crop&q=75"},
 {id:"3",title:"A Moment Apart",artist:"ODESZA",art:"https://images.unsplash.com/photo-1470252649378-9c29740c9fa8?w=160&auto=format&fit=crop&q=75"},
 {id:"4",title:"After Dark",artist:"Mr.Kitty",art:"https://images.unsplash.com/photo-1519608487953-e999c86e7455?w=160&auto=format&fit=crop&q=75"}
];
const $=s=>document.querySelector(s);
const state={current:null,playing:false,downloads:[],favorites:[],playlists:["Favorites"],recentlyPlayed:[],actionSong:null};
function save(){window.MuzixProStorage.save(state);}
function load(){const stored=window.MuzixProStorage.load();state.downloads=stored.downloads;state.favorites=stored.favorites;state.playlists=stored.playlists;state.recentlyPlayed=stored.recentlyPlayed||[];}
const renderTracks=window.MuzixProUI.renderTracks;
function findSong(id){return sample.find(t=>t.id===id)||state.downloads.find(t=>t.id===id)||state.favorites.find(t=>t.id===id);}
function renderLibrary(){window.MuzixProLibrary.render(state,renderTracks,window.MuzixProUI.escapeHTML);}
function playTrack(id){const t=findSong(id);if(!t)return;state.current=t;state.playing=false;state.recentlyPlayed=[t,...state.recentlyPlayed.filter(item=>item.id!==t.id)].slice(0,30);save();renderTracks("#recent-list",state.recentlyPlayed);window.MuzixProPlayer.play(t, sample);}
load();
renderTracks("#recent-list",state.recentlyPlayed);
renderLibrary();
window.MuzixProDownloads.render(state,renderTracks);
renderTracks("#search-results",[]);
// Header controls provide clear feedback instead of acting as dead buttons.
const headerButtons=document.querySelectorAll(".top-actions .circle");
headerButtons[0]?.addEventListener("click",()=>window.alert("Casting is not available in this web version."));
headerButtons[1]?.addEventListener("click",()=>window.alert("Your library and playlists are stored on this device."));
// Search is owned by the dedicated search module. Include the sample catalog and
// saved tracks, while deduplicating by ID.
window.MuzixProSearch.init({
 tracks:()=>[...new Map([...sample,...state.favorites,...state.downloads].map(track=>[track.id,track])).values()],
 renderTracks,
 navigation:window.MuzixProNavigation
});
// Delegated song and playlist interactions
document.addEventListener("click",e=>{
 const more=e.target.closest("[data-more]");
 if(more){e.stopPropagation();window.MuzixProModals.openOptions(more.dataset.more);return;}
 const row=e.target.closest(".track");
 if(row){playTrack(row.dataset.id);return;}
 const playlist=e.target.closest("[data-playlist-index]");
 if(playlist){const index=Number(playlist.dataset.playlistIndex);if(index===0){renderTracks("#library-list",state.favorites);$("#library-list").style.display="flex";}return;}
});
document.addEventListener("keydown",e=>{
 if((e.key==="Enter"||e.key===" ")&&e.target.matches(".track,[data-playlist-index]")){e.preventDefault();e.target.click();}
 if(e.key==="Escape")window.MuzixProModals.close();
});
// Playback controls and audio state are owned by the HTML5 audio engine.
document.addEventListener("muzixpro:request-first-track",()=>playTrack(sample[0].id));

// Modal and action-sheet behavior is owned by the modal controller.
window.MuzixProModals.init({
 getSong:findSong,
 onPlay:playTrack,
 onFavorite:track=>{if(window.MuzixProLibrary.addFavorite(state,track)){save();renderLibrary();}},
 onDownload:track=>{if(window.MuzixProDownloads.add(state,track))save();window.MuzixProDownloads.render(state,renderTracks);},
 onCreatePlaylist:name=>{if(window.MuzixProLibrary.addPlaylist(state,name)){save();renderLibrary();}}
});
// Home shortcuts and filter chips
$("#home .section-head .subtle").addEventListener("click",()=>window.MuzixProNavigation.setPage("library"));
$("#home .pills").addEventListener("click",e=>{
 const pill=e.target.closest(".pill");if(!pill)return;
 pill.parentElement.querySelectorAll(".pill").forEach(x=>x.classList.remove("active"));pill.classList.add("active");
 const mode=pill.textContent.trim();
 renderTracks("#recent-list",mode==="Recently Played"?state.recentlyPlayed:sample);
});
$("#library .pills").addEventListener("click",e=>{
 const pill=e.target.closest(".pill");if(!pill)return;
 pill.parentElement.querySelectorAll(".pill").forEach(x=>x.classList.remove("active"));pill.classList.add("active");
 const mode=pill.textContent.trim();
 $("#library-list").style.display=mode==="Playlists"?"none":"flex";
 $("#playlist-grid").style.display=mode==="Albums"?"none":"grid";
});
})();
