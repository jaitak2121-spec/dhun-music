// SPDX-License-Identifier: GPL-3.0-only
import { nextIndex,discoveryQueries,diverseTracks,listeningTaste,stationTracks,discoverySeeds,discoveryShelves } from './model.mjs';
import {mergeSuggestions} from './search-suggestions.mjs';
const $ = selector => document.querySelector(selector);
const icons = {
  discover: '<circle cx="12" cy="12" r="9"/><path d="m16 8-3 5-5 3 3-5Z"/>',
  search: '<circle cx="10.5" cy="10.5" r="7"/><path d="m16 16 5 5"/>',
  heart: '<path d="M20.8 5.6c-2-2-5.1-1.6-6.8.4L12 8l-2-2C8.3 4 5.2 3.6 3.2 5.6c-2.1 2.2-1.5 5.4.4 7.4L12 21l8.4-8c1.9-2 2.5-5.2.4-7.4Z"/>',
  history: '<path d="M3 11a9 9 0 1 1 2.6 7.4M3 4v7h7m2-5v6l4 2"/>',
  folder: '<path d="M3 7V5h6l2 3h10v12H3V7Z"/>',
  queue: '<path d="M3 6h14M3 12h14M3 18h8m5-2 5 3-5 3Z"/>',
  settings: '<path d="M4 6h16M4 12h16M4 18h16"/><circle cx="8" cy="6" r="2"/><circle cx="16" cy="12" r="2"/><circle cx="10" cy="18" r="2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', arrow: '<path d="M5 12h14m-6-6 6 6-6 6"/>',
  music: '<path d="M9 18V5l11-2v13M9 8l11-2"/><ellipse cx="6" cy="18" rx="3" ry="3"/><ellipse cx="17" cy="16" rx="3" ry="3"/>',
  shuffle: '<path d="M3 5h3c5 0 7 14 12 14h3m-4-4 4 4-4 4M3 19h3c2 0 3-2 4-4m4-6c1-2 2-4 4-4h3m-4-4 4 4-4 4"/>',
  previous: '<path d="M5 4v16M19 5 8 12l11 7Z"/>', next: '<path d="M19 4v16M5 5l11 7-11 7Z"/>',
  play: '<path d="m8 4 13 8-13 8Z"/>', pause: '<path d="M8 5v14M16 5v14" stroke-width="4"/>',
  repeat: '<path d="M4 10V6h15m-4-4 4 4-4 4m5 4v4H5m4-4-4 4 4 4"/>',
  volume: '<path d="M3 9h4l5-5v16l-5-5H3Zm13-1a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>', minus: '<path d="M5 12h14"/>',
  lyrics: '<path d="M4 5h16M4 10h12M4 15h16M4 20h9"/>',
};
function icon(element, name) {
  // Only static, application-owned paths enter the SVG markup.
  element.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${icons[name] || icons.music}</svg>`;
}
document.querySelectorAll('[data-icon]').forEach(element => icon(element, element.dataset.icon));
function node(tag, className, text) { const element = document.createElement(tag); if (className) element.className = className; if (text !== undefined) element.textContent = text; return element; }
function read(key, fallback) { try { return JSON.parse(localStorage.getItem(`dhun.${key}`)) ?? fallback; } catch { return fallback; } }
function save(key, value) { try { localStorage.setItem(`dhun.${key}`, JSON.stringify(value)); return true; } catch { status('Device storage is full. Your latest changes could not be saved.'); return false; } }
function storedTracks(key) { const tracks = read(key, []); return Array.isArray(tracks) ? tracks.filter(track => track && typeof track.id === 'string' && typeof track.title === 'string' && typeof track.artist === 'string').slice(0, 1000) : []; }
const state = { view: 'discover', search: [], favourites: storedTracks('favourites'), recent: storedTracks('recent'), local: storedTracks('local'), queue: storedTracks('queue'), index: -1, shuffle: false, repeat: false, playing: false, resolving: false, generation: 0, searchGeneration: 0, station: false };
state.station = state.queue.some(track=>track.automatic===true);
state.favourites = state.favourites.filter((track, index, all) => all.findIndex(item => item.id === track.id) === index);
const audio = $('#audio');
const preferences = read('preferences', {});
let theme = ['monochrome', 'indigo', 'forest'].includes(preferences?.theme) ? preferences.theme : 'monochrome';
let appearance = ['dark', 'light', 'system'].includes(preferences?.appearance) ? preferences.appearance : 'dark';
const systemAppearance = matchMedia('(prefers-color-scheme: light)');
const systemMotion = matchMedia('(prefers-reduced-motion: reduce)');
$('#reduce-motion').checked = preferences?.reduceMotion === true;
$('#appearance').value = appearance;
function applyTheme() {
  document.documentElement.dataset.theme = theme;
  document.documentElement.dataset.appearance = appearance === 'system' ? systemAppearance.matches ? 'light' : 'dark' : appearance;
  document.documentElement.dataset.reduceMotion = String($('#reduce-motion').checked);
  document.querySelectorAll('button[data-theme]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.theme === theme)));
  save('preferences', { theme, appearance, reduceMotion: $('#reduce-motion').checked });
}
applyTheme();
systemAppearance.addEventListener('change', applyTheme);
const dismissIntro = () => $('#intro')?.remove();
if (systemMotion.matches || $('#reduce-motion').checked) dismissIntro();
else setTimeout(dismissIntro, 1250); // Also removes the overlay when CSS animation is interrupted.
systemMotion.addEventListener('change', event => { if (event.matches) dismissIntro(); });
function status(message = '') { $('#status').textContent = message; }
async function request(method, ...args) { const result = await window.dhun[method](...args); if (!result.ok) throw Error(result.error); return result.data; }
const safe = task => async (...args) => { try { await task(...args); } catch (error) { status(error.message || 'Something went wrong. Please try again.'); } };
const queryInput=$('#query');
let recentSearches=read('search-history',[]);
recentSearches=Array.isArray(recentSearches)?recentSearches.filter(term=>typeof term==='string'&&term.trim()&&term.length<=160).slice(0,20):[];
let completionTimer,completionGeneration=0,completionOptions=[],completionIndex=-1,composingQuery=false;
function closeSuggestions(){
  clearTimeout(completionTimer);completionGeneration++;completionIndex=-1;
  $('#search-completions').hidden=true;queryInput.setAttribute('aria-expanded','false');queryInput.removeAttribute('aria-activedescendant');
}
function selectCompletion(index){
  completionIndex=index;
  [...$('#search-suggestions').children].forEach((option,i)=>option.setAttribute('aria-selected',String(i===index)));
  if(index>=0){queryInput.setAttribute('aria-activedescendant',`completion-${index}`);$('#search-suggestions').children[index]?.scrollIntoView({block:'nearest'});}
  else queryInput.removeAttribute('aria-activedescendant');
}
function renderCompletions(items){
  const selected=completionOptions[completionIndex];completionOptions=items;
  const list=$('#search-suggestions');list.replaceChildren();
  items.forEach((term,index)=>{
    const option=node('li','',term);option.id=`completion-${index}`;option.setAttribute('role','option');option.setAttribute('aria-selected','false');
    option.addEventListener('pointerdown',event=>event.preventDefault());option.addEventListener('click',()=>search(term));list.append(option);
  });
  $('#suggestion-label').textContent=queryInput.value.trim()?'Search suggestions':'Recent searches';
  $('#clear-search-history').hidden=recentSearches.length===0;
  $('#search-completions').hidden=items.length===0;
  queryInput.setAttribute('aria-expanded',String(items.length>0));selectCompletion(selected?items.indexOf(selected):-1);
}
function queueCompletions(){
  clearTimeout(completionTimer);const generation=++completionGeneration;completionIndex=-1;
  if(composingQuery||document.activeElement!==queryInput)return;
  const query=queryInput.value.trim();
  const local=query?[...state.favourites,...state.recent,...state.local].flatMap(track=>[track.title,track.artist]).filter(term=>term.toLowerCase().includes(query.toLowerCase())):[];
  renderCompletions(mergeSuggestions(query,recentSearches,local));
  if(query.length<2)return;
  completionTimer=setTimeout(async()=>{
    let remote=[];try{remote=await request('suggest',query);}catch{/* Exact-query and local suggestions stay usable offline. */}
    if(generation!==completionGeneration||document.activeElement!==queryInput||queryInput.value.trim()!==query)return;
    renderCompletions(mergeSuggestions(query,recentSearches,[...remote,...local]));
  },220);
}
queryInput.addEventListener('input',queueCompletions);queryInput.addEventListener('focus',queueCompletions);
queryInput.addEventListener('compositionstart',()=>{composingQuery=true;closeSuggestions();});
queryInput.addEventListener('compositionend',()=>{composingQuery=false;queueCompletions();});
queryInput.addEventListener('keydown',event=>{
  if(event.isComposing||event.keyCode===229||composingQuery)return;
  if(event.key==='Escape'){event.preventDefault();closeSuggestions();return;}
  if(event.key==='ArrowDown'||event.key==='ArrowUp'){
    event.preventDefault();if($('#search-completions').hidden)queueCompletions();
    const count=completionOptions.length;if(count)selectCompletion(event.key==='ArrowDown'?(completionIndex+1)%count:(completionIndex<0?count-1:(completionIndex-1+count)%count));
  }else if(event.key==='Enter'&&!$('#search-completions').hidden&&completionIndex>=0){event.preventDefault();search(completionOptions[completionIndex]);}
});
$('#search-form').addEventListener('focusout',event=>{if(!event.currentTarget.contains(event.relatedTarget))closeSuggestions();});
$('#clear-search-history').addEventListener('click',()=>{if(!save('search-history',[]))return;recentSearches=[];queryInput.focus();queueCompletions();});
let discoveryTaste=read('discovery-taste',{language:'',artists:'',genres:''});
try{discoveryQueries(discoveryTaste);}catch{discoveryTaste={language:'',artists:'',genres:''};}
let listeningSignals=read('listening-signals',[]);
if(!Array.isArray(listeningSignals))listeningSignals=[];
let useListening=read('learn-from-listening',true)!==false;
let listenedMs=0,listeningTick=performance.now(),listeningCounted=false,listeningTrack=null;
function recordListening(skipped=false){
  const track=listeningTrack;if(!useListening||!track||track.local||listeningCounted)return;
  if(!skipped&&listenedMs<30000)return;
  if(skipped&&(listenedMs<1000||listenedMs>=15000))return;
  const previous=listeningSignals.find(s=>s.id===track.id)||{plays:0,skips:0};
  const entry={id:track.id,artist:track.artist,plays:Math.min(20,(Number(previous.plays)||0)+(skipped?0:1)),skips:Math.min(20,(Number(previous.skips)||0)+(skipped?1:0))};
  listeningSignals=[entry,...listeningSignals.filter(s=>s.id!==track.id)].slice(0,200);
  save('listening-signals',listeningSignals);listeningCounted=true;
}
let discoveryResults=storedTracks('discovery-cache'),discoveryGeneration=0;
let hiddenSuggestions=read('hidden-suggestions',[]);
if(!Array.isArray(hiddenSuggestions))hiddenSuggestions=[];
hiddenSuggestions=hiddenSuggestions.filter(id=>typeof id==='string'&&/^[A-Za-z0-9_-]{11}$/.test(id)).slice(-500);
function discoveryExclusions(){
  return [...hiddenSuggestions,...(useListening?listeningSignals.filter(s=>s.skips>=2&&s.skips>=(s.plays||0)).map(s=>s.id):[])];
}
function renderDiscovery(){
  const list=$('#discovery-tracks');list.replaceChildren();
  for(const shelf of discoveryShelves(discoveryResults,discoveryExclusions())){
    const section=node('li','discovery-shelf');section.append(node('h3','',shelf.title));
    const rows=node('ol','');rows.setAttribute('aria-label',shelf.title);section.append(rows);list.append(section);
    for(const track of shelf.tracks){
    const row=node('li','track');const play=node('button','track-play');play.setAttribute('aria-label',`Play recommendation ${track.title}`);
    const copy=node('span','track-copy');copy.append(node('strong','',track.title),node('span','',track.artist));play.append(artwork(track),copy);
    play.addEventListener('click',safe(async()=>{await startStation(track);}));
    const heart=iconButton('heart',`Favourite ${track.title}`,()=>toggleFavourite(track),isFavourite(track));heart.dataset.likeId=track.id;
    const dismiss=iconButton('minus',`Not interested in ${track.title}`,()=>{
      const next=[...hiddenSuggestions.filter(id=>id!==track.id),track.id].slice(-500);
      if(!save('hidden-suggestions',next))return;
      hiddenSuggestions=next;renderDiscovery();
      $('#discovery-status').textContent='Song hidden on this device. Refresh for other suggestions, or reset hidden songs in your music taste settings.';
    });
    row.append(play,node('span','track-time',track.duration?time(track.duration):'—'),heart,dismiss);rows.append(row);
    }
  }
}
async function loadDiscovery(){
  const generation=++discoveryGeneration,configured=discoveryQueries(discoveryTaste).length>0;
  $('#discovery-refresh').hidden=false;$('#discovery-edit').textContent=configured?'Fine-tune your music taste':'Choose your music taste';
  renderDiscovery();
  $('#discovery-loading').hidden=false;
  $('#discovery-refresh').disabled=true;
  $('#discovery-status').textContent='Finding music based on your choices…';
  try{
    const seeds=useListening?discoverySeeds(listeningSignals.filter(s=>!discoveryExclusions().includes(s.id)),state.favourites.filter(s=>!hiddenSuggestions.includes(s.id))):[];
    const tracks=await request('recommendations',useListening?listeningTaste(discoveryTaste,listeningSignals,state.favourites):discoveryTaste,seeds);
    if(generation!==discoveryGeneration)return;
    discoveryResults=diverseTracks([tracks],discoveryExclusions(),24);save('discovery-cache',discoveryResults);renderDiscovery();
    $('#discovery-status').textContent=discoveryResults.length?'Familiar sounds, new favourites. Fine-tune your taste anytime.':'No new matches right now. Try another artist or genre, or reset hidden songs.';
  }catch(error){if(generation===discoveryGeneration)$('#discovery-status').textContent=`Recommendations unavailable: ${error.message} Your music library is unchanged.`;}
  finally{if(generation===discoveryGeneration){$('#discovery-loading').hidden=true;$('#discovery-refresh').disabled=false;}}
}
$('#discovery-edit').addEventListener('click',()=>{
  for(const key of ['language','artists','genres']){const field=$(`#discovery-${key}`),value=discoveryTaste[key];if(field.tagName==='SELECT'&&value&&![...field.options].some(o=>o.value===value)){const option=node('option','',value);option.value=value;field.append(option);}field.value=value;}
  syncArtistChoices();
  $('#discovery-learning').checked=useListening;
  $('#discovery-dialog').showModal();
});
$('#discovery-cancel').addEventListener('click',()=>$('#discovery-dialog').close());
$('#discovery-form').addEventListener('submit',event=>{
  event.preventDefault();if(event.isComposing)return;
  const data=new FormData(event.currentTarget),taste=Object.fromEntries(['language','artists','genres'].map(key=>[key,String(data.get(key)||'').trim()]));
  if(!save('discovery-taste',taste))return;
  useListening=$('#discovery-learning').checked;save('learn-from-listening',useListening);listenedMs=0;listeningTick=performance.now();
  discoveryTaste=taste;$('#discovery-dialog').close();loadDiscovery();
});
$('#discovery-reset').addEventListener('click',()=>{
  const empty={language:'',artists:'',genres:''};
  if(!save('discovery-taste',empty)||!save('hidden-suggestions',[]))return;
  discoveryTaste=empty;hiddenSuggestions=[];$('#discovery-dialog').close();loadDiscovery();
});
$('#discovery-refresh').addEventListener('click',loadDiscovery);
$('#discovery-clear-learning').addEventListener('click',()=>{if(save('listening-signals',[])){listeningSignals=[];$('#discovery-status').textContent='Recommendation learning reset on this device.';loadDiscovery();}});
function time(value) { if (!Number.isFinite(value) || value < 0) return '0:00'; return `${Math.floor(value / 60)}:${String(Math.floor(value % 60)).padStart(2, '0')}`; }
function current() { return state.queue[state.index]; }
function isFavourite(track) { return state.favourites.some(item => item.id === track?.id); }
function visibleTracks() {
  if (state.view === 'favourites') { const filter = $('#favourite-filter').value.trim().toLocaleLowerCase(); return state.favourites.filter(track => `${track.title} ${track.artist}`.toLocaleLowerCase().includes(filter)); }
  return state.view === 'search' ? state.search : state[state.view] || [];
}
const headings = { discover: ['WELCOME TO YOUR SPACE', 'Discover'], search: ['FIND WHAT MOVES YOU', 'Search music'], favourites: ['THE ONES YOU COME BACK TO', 'Your favourites'], recent: ['PICK UP THE FEELING', 'Recently played'], local: ['YOUR MUSIC, RIGHT HERE', 'On this device'], queue: ['KEEP THE FEELING GOING', 'Play queue'], lyrics: ['EVERY WORD, EVERY FEELING', 'Lyrics'] };
function showView(view, moveFocus = true) {
  state.view = view;
  const [kicker, title] = headings[view];
  $('#page-kicker').textContent = kicker; $('#page-title').textContent = title;
  document.title = `${title} · Dhun`;
  $('#discovery').hidden = view !== 'discover'; $('#results').hidden = view === 'discover' || view === 'lyrics';
  $('#lyrics-view').hidden = view !== 'lyrics'; $('#library-tools').hidden = view !== 'favourites';
  $('#show-lyrics').setAttribute('aria-pressed', String(view === 'lyrics'));
  document.querySelectorAll('[data-view]').forEach(button => view === button.dataset.view ? button.setAttribute('aria-current', 'page') : button.removeAttribute('aria-current'));
  if (view !== 'discover' && view !== 'lyrics') renderTracks();
  if (view === 'lyrics') loadLyrics();
  if (moveFocus) (view === 'search' ? $('#query') : $('#page-title')).focus();
}
function artwork(track, className = 'cover') {
  const cover = node('div', className);
  if (typeof track?.artwork === 'string' && /^https:\/\/i\.ytimg\.com\/vi\/[A-Za-z0-9_-]{11}\//.test(track.artwork)) {
    const image = node('img'); image.src = track.artwork; image.alt = ''; image.loading = 'lazy'; cover.append(image);
  } else { const mark = node('i'); icon(mark, 'music'); cover.append(mark); }
  return cover;
}
function iconButton(name, label, action, pressed) {
  const button = node('button', 'icon-button'); button.setAttribute('aria-label', label); button.title = label;
  const mark = node('i'); icon(mark, name); button.append(mark);
  if (pressed !== undefined) button.setAttribute('aria-pressed', String(pressed));
  button.addEventListener('click', safe(action)); return button;
}
let undoFavourites;
let noticeTimeout;
function updateLikes() {
  $('#favourites-count').textContent = String(state.favourites.length);
  document.querySelectorAll('[data-like-id]').forEach(button => {
    const liked = state.favourites.some(track => track.id === button.dataset.likeId);
    button.setAttribute('aria-pressed', String(liked));
    button.title = liked ? 'Remove from favourites' : 'Save to favourites';
  });
  $('#now-like').setAttribute('aria-pressed', String(isFavourite(current())));
  $('#now-like').title = isFavourite(current()) ? 'Remove from favourites' : 'Save to favourites';
}
function dismissFavouriteNotice() {
  if ($('#favourite-notice').contains(document.activeElement)) ($('#now-like').disabled ? $('#page-title') : $('#now-like')).focus();
  $('#favourite-notice').hidden = true; clearTimeout(noticeTimeout); undoFavourites = null;
}
function toggleFavourite(track) {
  if (!track) return;
  const liked = isFavourite(track);
  if (!liked && state.favourites.length >= 1000) { status('Your library has reached 1,000 favourites. Remove one before adding another.'); return; }
  const previous = state.favourites;
  const next = liked ? previous.filter(item => item.id !== track.id) : [track, ...previous];
  if (!save('favourites', next)) return;
  state.favourites = next;
  const focused = document.activeElement;
  updateLikes();
  if (state.view === 'favourites') {
    const index = [...$('#tracks').children].findIndex(row => row.contains(focused));
    renderTracks();
    if (index >= 0) ($('#tracks').children[Math.min(index, $('#tracks').children.length - 1)]?.querySelector('[data-like-id]') || $('#page-title')).focus();
  }
  if (!liked && focused?.matches('[data-like-id],#now-like') && !systemMotion.matches && !$('#reduce-motion').checked) focused.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.18)' }, { transform: 'scale(1)' }], { duration: 220 });
  undoFavourites = previous;
  $('#favourite-message').textContent = liked ? `Removed “${track.title}” from favourites.` : `Saved “${track.title}” to favourites on this device.`;
  $('#favourite-notice').hidden = false;
  clearTimeout(noticeTimeout); noticeTimeout = setTimeout(() => { if (!$('#favourite-notice').contains(document.activeElement)) dismissFavouriteNotice(); }, 8000);
}
function renderTracks() {
  const list = $('#tracks'); list.replaceChildren();
  const tracks = visibleTracks(); $('#empty').hidden = tracks.length > 0;
  $('#empty-title').textContent = state.view === 'favourites' ? state.favourites.length ? 'No matching favourites' : 'Keep the songs you love' : 'Your soundtrack starts here';
  $('#empty-description').textContent = state.view === 'favourites' ? state.favourites.length ? 'Try another song or artist name.' : 'Tap a heart beside a song to save it on this device.' : 'Search for music above, or add songs from your device.';
  tracks.forEach((track, index) => {
    const row = node('li', `track${current()?.id === track.id ? ' current' : ''}`);
    const play = node('button', 'track-play'); play.setAttribute('aria-label', `Play ${track.title}`);
    play.append(artwork(track)); const copy = node('span', 'track-copy'); copy.append(node('strong', '', track.title), node('span', '', track.artist)); play.append(copy);
    play.addEventListener('click', safe(async () => {
      if (state.view === 'search') return startStation(track);
      if (state.view !== 'queue') { state.station = false; state.queue = tracks.map(item=>({...item,manual:false,automatic:false})); save('queue', state.queue); }
      await playAt(index);
    }));
    row.append(play, node('span', 'track-time', track.duration ? time(track.duration) : '—'));
    const heart = iconButton('heart', `Favourite ${track.title}`, () => toggleFavourite(track), isFavourite(track));
    heart.dataset.likeId = track.id; row.append(heart);
    if (state.view === 'queue') row.append(iconButton('minus', `Remove ${track.title} from queue`, () => {
      state.queue.splice(index, 1);
      if (index === state.index) { state.generation++; state.resolving = false; audio.pause(); audio.removeAttribute('src'); audio.load(); state.index = -1; state.playing = false; resetLyrics(); if (state.view === 'lyrics') loadLyrics(); }
      else if (index < state.index) state.index--;
      save('queue', state.queue); updatePlayer(); renderTracks();
    }));
    else row.append(iconButton('plus', `Add ${track.title} to queue`, () => { state.queue.push({...track,manual:true,automatic:false}); save('queue', state.queue); updatePlayer(); status(`Added ${track.title} to your queue.`); }));
    list.append(row);
  });
  updateLikes();
}
function updatePlayer() {
  const track = current(); $('#queue-count').textContent = String(state.queue.length);
  $('#now-title').textContent = track?.title || 'Your next favourite awaits'; $('#now-artist').textContent = state.resolving ? 'Preparing audio · first play can take a moment…' : track?.artist || 'Choose a song to get started';
  const cover = artwork(track); $('#now-art').replaceChildren(...cover.childNodes);
  $('#play').disabled = (!track && !state.queue.length) || state.resolving; $('#previous').disabled = !track || state.resolving; $('#next').disabled = !state.queue.length || state.resolving;
  $('#now-like').disabled = !track; $('#now-like').setAttribute('aria-pressed', String(isFavourite(track)));
  $('#play').setAttribute('aria-label', state.playing ? 'Pause' : 'Play'); icon($('#play i'), state.playing ? 'pause' : 'play');
  $('#shuffle').setAttribute('aria-pressed', String(state.shuffle)); $('#repeat').setAttribute('aria-pressed', String(state.repeat));
  updateLikes();
}
let radioGeneration = -1;
function warmNext() {
  const next=state.queue[state.index+1];
  if(next&&!next.local&&!state.shuffle) request('stream',next.id).catch(()=>{});
}
async function fillStation() {
  const seed=current(),generation=state.generation;
  const upcoming=state.queue.length-state.index-1;
  if(!state.station||!seed||seed.local||upcoming>=6||radioGeneration===generation)return;
  radioGeneration=generation;
  try {
    const candidates=await request('radio',seed.id);
    if(generation!==state.generation||!state.station)return;
    const extra=stationTracks(seed,[...state.queue,...state.recent],candidates,10-upcoming);
    state.queue.push(...extra.map(track=>({...track,automatic:true,manual:false})));
    save('queue',state.queue);updatePlayer();if(state.view==='queue')renderTracks();warmNext();
  } catch { if(generation===state.generation) status('Could not load more related songs. Your current queue is kept.'); }
}
async function startStation(track) {
  const manual=state.queue.slice(state.index+1).filter(item=>item.manual===true);
  state.station=true;state.queue=[{...track,automatic:false,manual:false},...manual];save('queue',state.queue);
  await playAt(0);
}
async function playAt(index) {
  const track = state.queue[index]; if (!track) return;
  recordListening(true);listenedMs=0;listeningTick=performance.now();listeningCounted=false;listeningTrack=null;
  const generation = ++state.generation;
  audio.pause(); audio.removeAttribute('src'); audio.load(); state.index = index; state.resolving = true; status(); updatePlayer(); renderTracks();
  resetLyrics(); if (state.view === 'lyrics') loadLyrics();
  try {
    const source = track.local ? `dhun://audio/${track.id}` : await request('stream', track.id);
    if (generation !== state.generation) return;
    audio.src = source; await audio.play();
    if (generation !== state.generation) return;
    listeningTrack=track;listeningTick=performance.now();
    warmNext();void fillStation();
    state.recent = [track, ...state.recent.filter(item => item.id !== track.id)].slice(0, 100);
    save('recent', state.recent);
    if ('mediaSession' in navigator) navigator.mediaSession.metadata = new MediaMetadata({ title: track.title, artist: track.artist });
  } catch (error) { if (generation === state.generation) status(error.message || 'Playback failed. Try another track.'); }
  finally { if (generation === state.generation) { state.resolving = false; updatePlayer(); } }
}
let lyricGeneration = 0;
let lyricTrackId = null;
let lyricResult = null;
let activeLine = -1;
let followLyrics = true;
function resetLyrics() {
  lyricGeneration++; lyricTrackId = null; lyricResult = null; activeLine = -1;
  $('#lyrics-lines').replaceChildren(); $('#lyrics-loading').hidden = true;
}
async function loadLyrics(override) {
  const track = current();
  if (!override && lyricTrackId === track?.id) return;
  const generation = ++lyricGeneration;
  lyricTrackId = track?.id || null; lyricResult = null; activeLine = -1;
  $('#lyrics-lines').replaceChildren();
  $('#lyrics-song').textContent = track?.title || 'Choose a song to see its lyrics';
  $('#lyrics-credit').textContent = track ? `${track.artist} · Looking for lyrics` : 'Timed lyrics appear when available.';
  $('#lyrics-message').textContent = track ? '' : 'Start a song, then open Lyrics.';
  $('#follow-lyrics').disabled = true;
  if (!track) return;
  if (!override) { $('#lyrics-title').value = track.title; $('#lyrics-artist').value = track.local ? '' : track.artist.replace(/\s*-\s*Topic$/i, '').replace(/VEVO$/i, ''); }
  $('#lyrics-loading').hidden = false;
  try {
    const result = await request('lyrics', override || { ...track, duration: Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : track.duration });
    if (generation !== lyricGeneration) return;
    lyricResult = result;
    $('#lyrics-credit').textContent = result ? `${result.artist || track.artist} · ${result.source} · ${result.synced ? 'Synced lyrics' : 'Plain lyrics'}` : 'Lyrics not available for this recording';
    $('#lyrics-message').textContent = !result ? track.local ? 'No matching local .lrc file. You can search online by song title and artist below.' : 'No matching lyrics found. Try the title and artist search below.' : result.instrumental ? 'This recording is marked as instrumental.' : result.synced ? 'Select a line to jump to that moment.' : 'Timing is not available for these lyrics.';
    $('#follow-lyrics').disabled = !result?.synced;
    if (!result) return;
    for (const line of result.lines) {
      const element = node(result.synced ? 'button' : 'p', 'lyric-line', line.text || '♪'); element.dir = 'auto';
      if (result.synced) { element.type = 'button'; element.setAttribute('aria-label', `${line.text || 'Instrumental break'}, ${time(line.time)}`); element.addEventListener('click', () => { if (Number.isFinite(audio.duration)) audio.currentTime = Math.min(audio.duration, line.time); }); }
      $('#lyrics-lines').append(element);
    }
    updateLyricPosition();
  } catch (error) {
    if (generation === lyricGeneration) { lyricTrackId = null; $('#lyrics-message').textContent = error.message || 'Lyrics could not load. Please try again.'; $('#lyrics-credit').textContent = 'Lyrics unavailable'; }
  } finally { if (generation === lyricGeneration) $('#lyrics-loading').hidden = true; }
}
function updateLyricPosition() {
  if (!lyricResult?.synced || state.view !== 'lyrics') return;
  let index = -1;
  for (let i = 0; i < lyricResult.lines.length; i++) { if (lyricResult.lines[i].time <= audio.currentTime) index = i; else break; }
  if (index === activeLine) return;
  const children = $('#lyrics-lines').children;
  if (activeLine >= 0) { children[activeLine]?.classList.remove('active'); children[activeLine]?.removeAttribute('aria-current'); }
  activeLine = index;
  if (index >= 0) {
    children[index]?.classList.add('active'); children[index]?.setAttribute('aria-current', 'true');
    if (followLyrics) centerLyric(children[index]);
  }
}
function centerLyric(line) {
  if (!line) return;
  const container = $('#lyrics-lines');
  const top = container.scrollTop + line.getBoundingClientRect().top - container.getBoundingClientRect().top - container.clientHeight / 2 + line.clientHeight / 2;
  container.scrollTo({ top, behavior: systemMotion.matches || $('#reduce-motion').checked ? 'instant' : 'smooth' });
}
async function advance(direction, automatic = false) {
  if (direction < 0 && audio.currentTime > 3) { audio.currentTime = 0; return; }
  const index = nextIndex(state.index, state.queue.length, direction, state.repeat, state.shuffle && direction > 0);
  if (index >= 0) await playAt(index);
  else if (!automatic) status('You have reached the end of your queue. Add another song or turn on repeat.');
}
async function togglePlayback() {
  if (state.resolving) return;
  if (state.index < 0 && state.queue.length) return playAt(0);
  if (!current()) return;
  if (audio.paused) { if (!audio.getAttribute('src')) return playAt(state.index); await audio.play(); } else audio.pause();
}
const searchResultsCache=new Map();
async function search(query) {
  query = query.trim(); if (!query) return;
  closeSuggestions();
  recentSearches=[query,...recentSearches.filter(term=>term.toLowerCase()!==query.toLowerCase())].slice(0,20);save('search-history',recentSearches);
  const generation = ++state.searchGeneration; $('#query').value = query; state.search = searchResultsCache.get(query.toLowerCase())||[]; showView('search', false); status(); $('#loading').hidden = false;
  try {
    const tracks = await request('search', query);
    if (generation !== state.searchGeneration) return;
    state.search = tracks;
    if(searchResultsCache.size>=20)searchResultsCache.delete(searchResultsCache.keys().next().value);searchResultsCache.set(query.toLowerCase(),tracks);
    status(tracks.length ? `${tracks.length} results for “${query}”.` : 'No results this time. Try a song or artist name.');
    if (state.view === 'search') renderTracks();
  } catch (error) { if (generation === state.searchGeneration) status(error.message); }
  finally { if (generation === state.searchGeneration) $('#loading').hidden = true; }
}
document.querySelectorAll('[data-view]').forEach(button => button.addEventListener('click', () => { status(); showView(button.dataset.view); }));
document.querySelectorAll('[data-query]').forEach(button => button.addEventListener('click', () => search(button.dataset.query)));
$('#search-form').addEventListener('submit', event => { event.preventDefault(); search($('#query').value); });
$('#start-search').addEventListener('click', () => showView('search'));
$('#import').addEventListener('click', safe(async () => { const tracks = await request('pickFiles'); if (!tracks.length) return; state.local = [...state.local.filter(item => !tracks.some(track => track.id === item.id)), ...tracks]; save('local', state.local); status(`Added ${tracks.length} local tracks.`); showView('local'); }));
$('#play').addEventListener('click', safe(togglePlayback)); $('#previous').addEventListener('click', safe(() => advance(-1))); $('#next').addEventListener('click', safe(() => advance(1))); $('#now-like').addEventListener('click', () => toggleFavourite(current()));
$('#favourite-filter').addEventListener('input', renderTracks);
$('#dismiss-favourite').addEventListener('click', dismissFavouriteNotice);
$('#undo-favourite').addEventListener('click', () => {
  if (!undoFavourites || !save('favourites', undoFavourites)) return;
  state.favourites = undoFavourites; updateLikes();
  if (state.view === 'favourites') renderTracks();
  dismissFavouriteNotice(); status('Favourite change undone.');
});
$('#show-lyrics').addEventListener('click', () => showView(state.view === 'lyrics' ? 'queue' : 'lyrics'));
$('#follow-lyrics').addEventListener('click', () => {
  followLyrics = !followLyrics; $('#follow-lyrics').setAttribute('aria-pressed', String(followLyrics));
  if (followLyrics) centerLyric($('#lyrics-lines .active'));
  updateLyricPosition();
});
$('#lyrics-lines').addEventListener('wheel', () => { followLyrics = false; $('#follow-lyrics').setAttribute('aria-pressed', 'false'); }, { passive: true });
$('#lyrics-lines').addEventListener('touchstart', () => { followLyrics = false; $('#follow-lyrics').setAttribute('aria-pressed', 'false'); }, { passive: true });
$('#lyrics-lines').addEventListener('keydown', event => { if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End'].includes(event.key)) { followLyrics = false; $('#follow-lyrics').setAttribute('aria-pressed', 'false'); } });
$('#lyrics-search').addEventListener('submit', event => { event.preventDefault(); const track = current(); if (track) loadLyrics({ title: $('#lyrics-title').value.trim(), artist: $('#lyrics-artist').value.trim(), duration: Number.isFinite(audio.duration) ? audio.duration : track.duration, local: false }); });
$('#shuffle').addEventListener('click', () => { state.shuffle = !state.shuffle; updatePlayer(); }); $('#repeat').addEventListener('click', () => { state.repeat = !state.repeat; updatePlayer(); }); $('#show-queue').addEventListener('click', () => showView('queue'));
audio.volume = Number.isFinite(preferences?.volume) ? Math.min(1, Math.max(0, preferences.volume)) : .8;
$('#volume').value = String(audio.volume);
$('#volume').addEventListener('input', event => { audio.volume = Number(event.target.value); });
$('#seek').addEventListener('input', event => { if (Number.isFinite(audio.duration)) audio.currentTime = Number(event.target.value); });
audio.addEventListener('timeupdate', () => { $('#elapsed').textContent = time(audio.currentTime); $('#seek').value = String(audio.currentTime); updateLyricPosition(); });
audio.addEventListener('loadedmetadata', () => { const finite = Number.isFinite(audio.duration); $('#duration').textContent = time(audio.duration); $('#seek').max = finite ? String(audio.duration) : '100'; $('#seek').disabled = !finite; });
audio.addEventListener('emptied', () => { $('#seek').disabled = true; $('#seek').value = '0'; $('#elapsed').textContent = '0:00'; $('#duration').textContent = '0:00'; });
for (const event of ['play', 'pause', 'ended']) audio.addEventListener(event, () => { state.playing = !audio.paused && !audio.ended; updatePlayer(); if ('mediaSession' in navigator) navigator.mediaSession.playbackState = state.playing ? 'playing' : 'paused'; });
audio.addEventListener('ended', safe(() => advance(1, true)));
audio.addEventListener('timeupdate',()=>{const now=performance.now(),delta=now-listeningTick;listeningTick=now;if(!audio.paused&&!audio.seeking&&delta>0&&delta<3000){listenedMs+=delta;recordListening();}});
audio.addEventListener('error', () => { if (audio.getAttribute('src')) status(current()?.local ? 'This file is unavailable or its format is unsupported. Add it again from your device.' : 'This stream could not play. Try the song again or choose another result.'); });
document.addEventListener('keydown', safe(async event => { if (event.code !== 'Space' || event.target.closest('input,select,textarea,button,dialog')) return; event.preventDefault(); await togglePlayback(); }));
if ('mediaSession' in navigator) for (const [action, handler] of Object.entries({ play: safe(() => audio.play()), pause: () => audio.pause(), previoustrack: safe(() => advance(-1)), nexttrack: safe(() => advance(1)), seekto: details => { if (Number.isFinite(audio.duration)) audio.currentTime = details.seekTime; } })) navigator.mediaSession.setActionHandler(action, handler);
$('#account-open').addEventListener('click',()=>$('#settings-open').click());
$('#settings-open').addEventListener('click', () => { $('#settings').showModal(); cloudAction(async()=>{const result=await request('cloudStatus');cloudConnected(result.connected);if(result.connected){const data=await request('cloudAccount');$('#account-activity').checked=data.account.activityEnabled===true;$('#cloud-status').textContent=`Signed in as ${data.account.name} · ${data.account.email}. Backups are optional.`;}}); }); $('#settings-close').addEventListener('click', () => $('#settings').close());
document.querySelectorAll('button[data-theme]').forEach(button => button.addEventListener('click', () => { theme = button.dataset.theme; applyTheme(); }));
$('#appearance').addEventListener('change', event => { appearance = event.target.value; applyTheme(); }); $('#reduce-motion').addEventListener('change', () => { applyTheme(); if ($('#reduce-motion').checked) dismissIntro(); });
$('#releases').addEventListener('click', safe(() => request('releases')));
let cloudSignedIn=false;
function cloudConnected(connected) {
  cloudSignedIn=connected;
  renderAnnouncement();
  $('#cloud-connect').hidden=connected;
  $('#account-activity-form').hidden=!connected;
  for(const id of ['cloud-upload','cloud-restore','cloud-disconnect'])$(`#${id}`).hidden=!connected;
  $('#cloud-status').textContent=connected?'Signed in to Dhun. Listening stays on this device. Backups are separately optional.':'Sign in to Dhun with Google. Your library and listening stay on this device.';
}
async function cloudAction(action) {
  const buttons=['account-activity-save','cloud-connect','cloud-upload','cloud-restore','cloud-disconnect','cloud-manage'].map(id=>$(`#${id}`));
  buttons.forEach(button=>button.disabled=true);
  try{await action();}catch(error){const connection=await request('cloudStatus').catch(()=>null);if(connection&&!connection.connected)cloudConnected(false);$('#cloud-status').textContent=error.message || 'Cloud request failed. Your local library is safe.';}
  finally{buttons.forEach(button=>button.disabled=false);}
}
$('#cloud-connect').addEventListener('click',()=>cloudAction(async()=>{
  const result=await request('cloudConnect');
  $('#cloud-status').textContent=`In your browser, sign in and approve code ${result.code}. Keep settings open. Review the short sign-in notice. Backups remain optional.`;
  for(let attempt=0;attempt<100;attempt++){
    await new Promise(resolve=>setTimeout(resolve,3000));
    if(!$('#settings').open)return;
    const connection=await request('cloudPoll');
    if(connection.connected){cloudConnected(true);const data=await request('cloudAccount');$('#account-activity').checked=data.account.activityEnabled===true;$('#cloud-status').textContent=`Signed in as ${data.account.name} · ${data.account.email}. Backups are optional.`;return;}
  }
  throw Error('Connection expired. Please connect again.');
}));
$('#cloud-upload').addEventListener('click',()=>cloudAction(async()=>{
  const data=await request('cloudBackup');
  if(!data.profile?.backup_consented_at)throw Error('Enable optional backups in Privacy & manage data first.');
  const favourites=state.favourites.filter(track=>!track.local&&/^[A-Za-z0-9_-]{11}$/.test(track.id)).map(track=>({videoId:track.id,title:track.title.slice(0,300),artist:track.artist.slice(0,200),durationSeconds:Number.isFinite(track.duration)?Math.min(86400,Math.max(0,track.duration)):0}));
  const result=await request('cloudUpload',{revision:data.profile.revision,favourites,preferences:{theme,appearance,reduceMotion:$('#reduce-motion').checked}});
  if(!result.cancelled)$('#cloud-status').textContent=`Backed up ${favourites.length} online favourites and appearance settings. Local files and history stayed on this device.`;
}));
$('#cloud-restore').addEventListener('click',()=>cloudAction(async()=>{
  const data=await request('cloudRestore');if(data.cancelled)return;
  const restored=data.profile.favourites.map(track=>({id:track.videoId,title:track.title,artist:track.artist,duration:track.durationSeconds,artwork:`https://i.ytimg.com/vi/${track.videoId}/hqdefault.jpg`}));
  const merged=[...state.favourites,...restored.filter(track=>!state.favourites.some(item=>item.id===track.id))];
  if(merged.length>1000)throw Error('Restoring would exceed 1,000 favourites. Remove some favourites and try again.');
  if(!save('favourites',merged))throw Error('There is not enough device storage to restore this backup.');
  state.favourites=merged;const p=data.profile.preferences;
  theme=p.theme;appearance=p.appearance;$('#appearance').value=appearance;$('#reduce-motion').checked=p.reduceMotion;applyTheme();
  updateLikes();if(state.view==='favourites')renderTracks();
  $('#cloud-status').textContent='Backup restored. Existing favourites and local music were kept.';
}));
$('#cloud-disconnect').addEventListener('click',()=>cloudAction(async()=>{await request('cloudDisconnect');cloudConnected(false);}));
$('#cloud-manage').addEventListener('click',()=>cloudAction(()=>request('cloudManage')));
async function checkForUpdates(manual = false) {
  $('#check-updates').disabled = true;
  if (manual) $('#update-status').textContent = 'Checking for updates…';
  try {
    const update = await request('updates');
    $('#update-status').textContent = update.available ? `Version ${update.version} is available. Updating is optional.` : 'You are using the latest published desktop preview.';
    if (update.available) { $('#update-message').textContent = `Dhun ${update.version} is available. Update whenever you’re ready.`; $('#update-notice').hidden = false; }
  } catch (error) { if (manual) $('#update-status').textContent = error.message; }
  finally { $('#check-updates').disabled = false; }
}
$('#check-updates').addEventListener('click', () => checkForUpdates(true));
$('#download-update').addEventListener('click', safe(() => request('downloadUpdate')));
$('#update-later').addEventListener('click', () => { $('#update-notice').hidden = true; $('#page-title').focus(); });
request('version').then(version => { $('#version').textContent = `DESKTOP PREVIEW · ${version}`; }).catch(() => {});
updatePlayer();
checkForUpdates();
loadDiscovery();

request('usageStatus').then(data=>{$('#usage-enabled').checked=data.enabled;}).catch(()=>{});
$('#usage-enabled').addEventListener('change',async event=>{
  const input=event.target;input.disabled=true;
  try{const data=await request('usageSet',input.checked);$('#usage-status').textContent=data.pending?'Saved on this device. Will retry the request when Dhun opens online.':data.enabled?'Anonymous usage enabled.':'Usage disabled and stored activity erased.';}
  catch{input.checked=!input.checked;$('#usage-status').textContent='Could not save your choice. Please try again.';}
  finally{input.disabled=false;}
});

async function shortcutPlayback(command){
  if(command==='pause'){
    if(state.resolving){state.generation++;state.resolving=false;}
    audio.pause();updatePlayer();return;
  }
  if(command==='next')return advance(1);
  if(command==='previous')return advance(-1);
  if(command!=='play'||state.resolving)return;
  if(!state.queue.length){
    const tracks=state.favourites.length?state.favourites:state.recent.length?state.recent:state.local;
    if(!tracks.length){showView('discover');status('Choose a song in Dhun first. Your Play Dhun shortcut can then start or resume your queue.');return;}
    state.station=false;state.queue=tracks.map(track=>({...track,automatic:false,manual:false}));save('queue',state.queue);
  }
  if(state.index<0)return playAt(0);
  if(!audio.getAttribute('src')||audio.ended)return playAt(state.index);
  if(audio.paused)await audio.play();
}
window.dhun.onPlaybackCommand(safe(shortcutPlayback));
request('playbackReady').catch(()=>{});

$('#account-activity-form').addEventListener('submit',event=>{event.preventDefault();cloudAction(async()=>{const result=await request('cloudActivitySet',$('#account-activity').checked);$('#account-activity').checked=result.enabled;$('#cloud-status').textContent=result.pending?'Sharing stopped on this device. Server deletion retries when online; keep the account connected.':result.enabled?'Account activity sharing enabled.':'Account activity sharing stopped and deleted.';});});

// Announcements and private feedback work for guests too; no account token is sent.
let currentAnnouncement=null,lastAnnouncementFetch=0;
function renderAnnouncement(){
 const signedIn=cloudSignedIn,n=currentAnnouncement;
 $('#announcement').hidden=!n||Date.parse(n.expiresAt)<=Date.now()||read('announcement-dismissed','')===n.id||(n.audience==='guest'&&signedIn)||(n.audience==='signedin'&&!signedIn);
 if($('#announcement').hidden)return;
 $('#announcement-title').textContent=n.title;$('#announcement-message').textContent=n.message;
 const button=$('#announcement-action');button.hidden=n.action==='none';button.textContent=({signin:signedIn?'Your profile':'Sign in',download:'Downloads',privacy:'Privacy',feedback:'Send feedback'})[n.action]||'';
}
async function refreshAnnouncement(){if(Date.now()-lastAnnouncementFetch<15*60000)return;lastAnnouncementFetch=Date.now();try{currentAnnouncement=await request('announcement');}catch{currentAnnouncement=null;}renderAnnouncement();}
$('#announcement-dismiss').addEventListener('click',()=>{if(currentAnnouncement)save('announcement-dismissed',currentAnnouncement.id);renderAnnouncement();});
$('#feedback-inbox').addEventListener('click',safe(async()=>{
 const receipts=read('review-receipts',[]);
 const replies=receipts.length ? (await request('feedbackReplies',receipts)).replies : [];
 $('#feedback-status').textContent=replies.map(row=>row.review+' — Dhun: '+row.reply).join('\n\n') || 'No replies yet on this device.';
}));
function openFeedback(){save('feedback-asked',true);$('#feedback-dialog').showModal();}
$('#feedback-open').addEventListener('click',openFeedback);
$('#announcement-action').addEventListener('click',safe(async()=>{switch(currentAnnouncement?.action){case 'signin':$('#settings').showModal();break;case 'feedback':openFeedback();break;case 'download':await request('releases');break;case 'privacy':await request('cloudManage');break;}}));
$('#feedback-cancel').addEventListener('click',()=>$('#feedback-dialog').close());
$('#feedback-form').addEventListener('submit',async event=>{event.preventDefault();const form=event.currentTarget,f=new FormData(form),button=form.querySelector('[type=submit]');button.disabled=true;try{const result=await request('feedback',{name:String(f.get('name')||''),rating:Number(f.get('rating')),review:String(f.get('review')||''),improvement:String(f.get('improvement')||'')});if(result?.receipt)save('review-receipts',[...read('review-receipts',[]),result.receipt].slice(-50));form.reset();$('#feedback-dialog').close();status('Thank you. Your feedback was sent to the Dhun team.');}catch(error){$('#feedback-status').textContent=error.message;}finally{button.disabled=false;}});
window.addEventListener('focus',()=>{void refreshAnnouncement();renderAnnouncement();});
void request('cloudStatus').then(result=>{cloudConnected(result.connected);return refreshAnnouncement();}).catch(()=>refreshAnnouncement());
const feedbackVisits=Math.min(3,Number(read('feedback-visits',0))+1);save('feedback-visits',feedbackVisits);
if(feedbackVisits>=3&&!read('feedback-asked',false))setTimeout(()=>{if(!document.querySelector('dialog[open]'))openFeedback();},2000);

function syncArtistChoices(){const selected=$('#discovery-artists').value.split(',').map(x=>x.trim().toLowerCase());document.querySelectorAll('[data-taste-artist]').forEach(button=>button.setAttribute('aria-pressed',String(selected.includes(button.dataset.tasteArtist.toLowerCase()))));}
document.querySelectorAll('[data-taste-artist]').forEach(button=>button.addEventListener('click',()=>{const field=$('#discovery-artists'),artist=button.dataset.tasteArtist,selected=field.value.split(',').map(x=>x.trim()).filter(Boolean),exists=selected.some(x=>x.toLowerCase()===artist.toLowerCase());if(exists)field.value=selected.filter(x=>x.toLowerCase()!==artist.toLowerCase()).join(', ');else if(selected.length<3)field.value=[...selected,artist].join(', ');syncArtistChoices();}));
$('#discovery-artists').addEventListener('input',syncArtistChoices);
