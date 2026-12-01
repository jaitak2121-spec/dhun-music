import test from 'node:test';
import assert from 'node:assert/strict';
import {parseAnnouncement} from '../messages.mjs';
import {rankSearchTracks} from '../model.mjs';
import {mergeSuggestions} from '../search-suggestions.mjs';
test('remote notices expire, target supported platforms and reject arbitrary actions',()=>{
 const now=Date.now(),n={id:'00000000-0000-0000-0000-000000000001',title:'Hi',message:'Try Dhun',action:'signin',audience:'guest',platforms:['mac'],expiresAt:new Date(now+10000).toISOString()};
 assert.equal(parseAnnouncement(n,'mac',now),n);
 assert.equal(parseAnnouncement(n,'windows',now),null);assert.equal(parseAnnouncement(n,'mac',now+10000),null);
 for(const bad of [{...n,action:'open-url'},{...n,message:'x'.repeat(501)},{...n,id:'bad'},{...n,audience:'email'}])assert.equal(parseAnnouncement(bad,'mac',now),null);
});
test('search prioritizes relevance and originals while respecting requested versions and Unicode',()=>{
 const original={title:'Pal Pal',artist:'Artist'},cover={title:'Pal Pal cover',artist:'Artist'},other={title:'Other',artist:'Artist'};
 assert.deepEqual(rankSearchTracks('Pal Pal',[cover,other,original]),[original,cover,other]);
 assert.equal(rankSearchTracks('Pal Pal cover',[original,cover])[0],cover);
 const hindi={title:'तुम ही हो',artist:'अरिजीत'};assert.equal(rankSearchTracks('तुम ही हो',[other,hindi])[0],hindi);
});

test('recent query typos offer a correction without replacing what was typed',()=>{assert.deepEqual(mergeSuggestions('coldplax',['coldplay']),['coldplax','coldplay']);assert.deepEqual(mergeSuggestions('other',['coldplay']),['other']);});
