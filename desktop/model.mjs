// SPDX-License-Identifier: GPL-3.0-only
export const RELEASES = 'https://github.com/jaitak2121-spec/dhun-music/releases/tag/preview';
export const validId = value => typeof value === 'string' && /^[A-Za-z0-9_-]{11}$/.test(value);
export function searchTerm(value) {
  if (typeof value !== 'string' || !value.trim() || value.length > 160) throw Error('Enter a search of 1–160 characters.');
  return value.trim();
}
export function tracksFromSearch(result) {
  return (result.entries || []).filter(entry => validId(entry.id) && entry.title && entry.availability !== 'private').map(entry => ({
    id: entry.id, title: String(entry.title).slice(0, 300),
    artist: String(entry.channel || entry.uploader || 'YouTube').slice(0, 200),
    duration: Number.isFinite(entry.duration) ? Math.max(0, entry.duration) : 0,
    artwork: `https://i.ytimg.com/vi/${entry.id}/hqdefault.jpg`,
  }));
}
export function nextIndex(index, length, direction, repeat, shuffle, random = Math.random) {
  if (!length) return -1;
  if (shuffle && length > 1) return (index + 1 + Math.floor(random() * (length - 1))) % length;
  const next = index + direction;
  return next >= 0 && next < length ? next : repeat ? (next + length) % length : -1;
}

export function discoveryQueries(taste) {
  if (!taste || typeof taste !== 'object' || ['language','artists','genres'].some(key => typeof taste[key] !== 'string') || taste.language.length > 40 || taste.artists.length > 160 || taste.genres.length > 60) throw Error('Enter a language, up to three artists, and genres within the displayed limits.');
  const names=taste.artists.split(',').map(name=>name.trim().slice(0,50)).filter(Boolean)
    .filter((name,index,all)=>all.findIndex(other=>other.toLocaleLowerCase()===name.toLocaleLowerCase())===index).slice(0,3);
  const context=[taste.language.trim(),taste.genres.trim()].filter(Boolean);
  return (names.length?names:['']).map(artist=>[artist,...context].filter(Boolean).join(' ')).filter(Boolean).map(query=>`${query.slice(0,150)} songs`);
}

export function diverseTracks(batches, excluded = [], limit = 12) {
  if(limit<=0)return[];
  const ids=new Set(excluded),recordings=new Set(),artists=new Map(),result=[];
  for(let i=0;i<Math.max(0,...batches.map(batch=>batch.length));i++)for(const batch of batches){
    const track=batch[i];if(!track||track.local||(track.duration||0)>=900||/\b(?:full album|non[ -]?stop|compilation|jukebox|playlist|megamix|\d+\s*(?:hour|hr)s?)\b/i.test(track.title)||!validId(track.id)||typeof track.title!=='string'||typeof track.artist!=='string')continue;
    const artist=track.artist.toLocaleLowerCase().replace(/\s*-\s*topic$|vevo$|official$/gi,'').trim();
    const title=recommendationTitle(track.title,track.artist);
    const recording=`${artist}:${title}`;
    if(ids.has(track.id)||recordings.has(recording)||result.some(old=>recommendationTitle(old.title,old.artist)===title&&/\b(?:cover|remix|slowed|sped[ -]?up|reverb|nightcore)\b/i.test(old.title+' '+track.title))||(artists.get(artist)||0)>=3)continue;
    ids.add(track.id);recordings.add(recording);artists.set(artist,(artists.get(artist)||0)+1);result.push(track);
    if(result.length>=limit)return result;
  }
  return result;
}

/** Local-only artist seeds. Brief plays do not vote; early skips reduce a vote. */
export function listeningTaste(taste, signals = [], favourites = []) {
  discoveryQueries(taste);
  const scores = new Map();
  const add = (artist, score) => {
    if (typeof artist !== 'string' || !artist.trim() || artist === 'Unknown' || !Number.isFinite(score)) return;
    const key = artist.trim().slice(0, 50); scores.set(key, (scores.get(key) || 0) + score);
  };
  for (const entry of (Array.isArray(signals) ? signals : []).slice(0,200)) {
    if (!entry || !validId(entry.id)) continue;
    add(entry.artist, Math.min(20, Math.max(0, Number(entry.plays)||0)) - Math.min(20,Math.max(0,Number(entry.skips)||0)));
  }
  for (const track of favourites.slice(0,1000)) if (track && !track.local && validId(track.id)) add(track.artist, 3);
  const learned = [...scores].filter(([,score])=>score>0).sort((a,b)=>b[1]-a[1]).slice(0,2).map(([artist])=>artist);
  const explicit = taste.artists.split(',').map(a=>a.trim()).filter(Boolean);
  const artists = learned.length ? [...explicit.slice(0,1),...learned] : explicit;
  return {...taste,artists:[...new Set(artists)].slice(0,3).join(', ').slice(0,160)};
}

// Automatic queues group edits/covers with the original; manual picks are untouched.
export function recommendationTitle(raw, artist='') {
  const versions='remix|cover|slowed|sped[ -]?up|speed[ -]?up|reverb|lo[ -]?fi|nightcore|acoustic|live|instrumental|karaoke|remaster(?:ed)?';
  const title=raw.toLowerCase().replace(new RegExp(`[\\(\\[][^)\\]]*\\b(?:${versions})\\b[^)\\]]*[\\)\\]]`,'gi'),' ')
    .replace(new RegExp(`(?:\\s+[-–—:]\\s*|\\s+(?=slowed\\b|sped[ -]?up\\b|speed[ -]?up\\b|lo[ -]?fi\\b))(?:${versions})\\b.*$`,'gi'),' ')
    .split(' | ')[0].replace(/\([^)]*(?:official|lyrics?|audio|video|from)[^)]*\)|\[[^\]]*\]|\b(?:official (?:music video|video|audio)|lyrical video|full video)\b/gi,' ')
    .replace(/[^\p{L}\p{N}]+/gu,' ').replace(/\s+/g,' ').trim();
  const words=title.split(' '),credit=artistKey(artist).replace(/ /g,'');
  for(let i=1;credit&&i<words.length&&i<=6;i++)if(words.slice(0,i).join('')===credit)return words.slice(i).join(' ');
  return title;
}
const artistKey = raw => raw.toLowerCase().replace(/\s*-\s*topic$|vevo$|official$/gi,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
export function stationTracks(seed, existing, candidates, limit=10) {
  const taken=[...existing,seed],result=[],counts=new Map();
  let previous=artistKey(seed.artist);
  const remaining=candidates.filter(t=>t&&!t.local&&validId(t.id)&&typeof t.title==='string'&&typeof t.artist==='string'&&(!t.duration||t.duration<900));
  while(result.length<limit&&remaining.length){
    const eligible=remaining.filter(t=>!taken.some(old=>old.id===t.id||recommendationTitle(old.title,old.artist)===recommendationTitle(t.title,t.artist))&&(counts.get(artistKey(t.artist))||0)<2);
    const track=eligible.find(t=>artistKey(t.artist)!==previous)||eligible[0];if(!track)break;
    remaining.splice(remaining.indexOf(track),1);previous=artistKey(track.artist);counts.set(previous,(counts.get(previous)||0)+1);taken.push(track);result.push(track);
  }
  return result;
}

/** Qualified listening chooses a rotating song seed; repeated early skips are excluded. */
export function discoverySeeds(signals = [], favourites = [], day = Math.floor(Date.now()/86400000)) {
  const scores = new Map();
  for (const entry of (Array.isArray(signals)?signals:[]).slice(0,200)) {
    if(entry && validId(entry.id)) scores.set(entry.id, Math.min(20,Math.max(0,Number(entry.plays)||0))-Math.min(20,Math.max(0,Number(entry.skips)||0)));
  }
  for (const track of (Array.isArray(favourites)?favourites:[]).slice(0,1000)) if(track&&!track.local&&validId(track.id)) scores.set(track.id,(scores.get(track.id)||0)+3);
  const ids=[...scores].filter(([,score])=>score>0).sort((a,b)=>b[1]-a[1]).slice(0,6).map(([id])=>id);
  return ids.length?[ids[Math.abs(Math.trunc(day))%ids.length]]:[];
}

export function discoveryShelves(tracks, excluded = []) {
  const clean=diverseTracks([tracks],excluded,24);
  return [
    {title:'Made for you',tracks:clean.filter(track=>track.discoveryGroup!=='fresh').slice(0,12)},
    {title:'Fresh discoveries',tracks:clean.filter(track=>track.discoveryGroup==='fresh').slice(0,12)},
  ].filter(shelf=>shelf.tracks.length);
}

/** Prefer relevant original recordings, unless the query explicitly asks for an edit. */
export function rankSearchTracks(query,tracks){
 const words=String(query).normalize('NFKC').toLocaleLowerCase().split(/[^\p{L}\p{N}\p{M}]+/u).filter(Boolean);
 const altered=/\b(?:cover|remix|slowed|sped[ -]?up|reverb|nightcore|karaoke)\b/i;
 const score=track=>{const tokens=new Set((track.title+' '+track.artist).normalize('NFKC').toLocaleLowerCase().split(/[^\p{L}\p{N}\p{M}]+/u));return words.filter(w=>tokens.has(w)).length*100-(!altered.test(query)&&altered.test(track.title)?40:0);};
 return [...tracks].sort((a,b)=>score(b)-score(a));
}
