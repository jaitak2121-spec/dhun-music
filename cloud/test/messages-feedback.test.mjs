import test from 'node:test';
import assert from 'node:assert/strict';
import {announcementInput} from '../lib/announcements.mjs';
import {feedbackInput} from '../lib/feedback.mjs';
test('announcements allow only bounded public text, known actions and audiences',()=>{
 const notice={title:'Welcome',message:'Make Dhun yours.',action:'signin',audience:'guest',platforms:['android','mac'],expiresAt:'2026-12-15T00:00:00Z'};
 assert.equal(announcementInput(notice).title,'Welcome');
 for(const bad of [{...notice,url:'https://evil.test'},{...notice,action:'javascript:alert(1)'},{...notice,title:'x'.repeat(81)},{...notice,platforms:[]},{...notice,audience:'user@example.com'},{...notice,expiresAt:'invalid'}])assert.throws(()=>announcementInput(bad));
});
test('guest feedback excludes account identifiers and listening data, and requires a clear submit choice',()=>{
 const feedback={name:'Guest name',rating:4,review:'Nice app',improvement:'Faster search',platform:'android',version:'1.7.1-preview.1',agree:true};
 assert.equal(feedbackInput(feedback).name,'Guest name');
 for(const bad of [{...feedback,name:''},{...feedback,name:'  '},{...feedback,agree:false},{...feedback,rating:0},{...feedback,review:'x'},{...feedback,review:'x'.repeat(1501)},{...feedback,userId:'secret'},{...feedback,songs:[]},{...feedback,website:'spam'}])assert.throws(()=>feedbackInput(bad));
});
