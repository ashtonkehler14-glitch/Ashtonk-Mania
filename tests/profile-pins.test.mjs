import test from 'node:test';
import assert from 'node:assert/strict';
import {PinnedScoreData as D} from '../shared/profile-pins.js';
import {PresenceLogic} from '../worker/multiplayer.js';
import {PlayerVault,mergeSettings} from '../worker/vault.js';
import {load} from './load.mjs';
const score=(i=1,extra={})=>({id:'sc-pin'+i,title:'Song '+i,artist:'Artist',version:'Hard',mapHash:String(i).repeat(32),date:1700000000000+i,score:900000,scoreStd:850000,accuracy:.98,maxCombo:120,grade:'S',keys:4,stars:4,counts:[10,2,0,0,0,0],mods:[],pp:100,passed:true,ranked:true,...extra});
const pins=(updated,scores=[score()])=>D.clean({updated,scores});
test('pin snapshots are bounded, unique and contain no local or private fields',()=>{
 const clean=D.clean({updated:10,scores:[score(),score(),score(2,{passed:false}),score(3,{imported:true}),...Array.from({length:9},(_,i)=>score(i+4))]});
 assert.equal(clean.scores.length,5);assert.equal(clean.scores[0].id,undefined);assert.equal(clean.scores[0].score,850000);
 assert.equal(D.key(score()),D.key(clean.scores[0]));assert.notEqual(D.key(score()),D.key(score(1,{date:1700000000009})));
 assert.equal(D.clean(null).scores.length,0);assert.equal(D.clean({scores:[{title:'x',date:1,keys:Infinity,counts:[Infinity],token:'secret'}]}).scores[0].keys,0);
});
test('pin, unpin and the five-score limit work without changing stored scores or pp',async()=>{
 const {ProfilePins:P,__ctx:c}=load(['11a-profile-pins.js']);const scores=Array.from({length:6},(_,i)=>score(i+1));const original=JSON.stringify(scores);let saves=0;
 c.ProfileManager={profile:{},save:async()=>saves++};c.ScoreManager={scores,ppOf:s=>s.pp,isRanked:s=>s.ranked};c.BeatmapManager={mapByHash:()=>null};c.Toast={show(){}};
 for(const s of scores)await P.toggle(s);assert.equal(P.state().scores.length,5);assert.equal(saves,5);
 await P.toggle(scores[1]);assert.equal(P.has(scores[1]),false);await P.toggle(scores[5]);assert.equal(P.has(scores[5]),true);
 assert.equal(JSON.stringify(scores),original);assert.equal(P.canPin(score(1,{imported:true})),false);
});
test('public profiles retain newer pins and never turn them into ranked best plays',()=>{
 const p=new PresenceLogic();p.join('one',{pid:'player123',name:'Player',key:'x'.repeat(32)});p.setCode('player123','hash');
 p.message('one',{t:'stats',profile:{pins:pins(20)}});
 p.message('one',{t:'stats',profile:{pins:pins(10,[score(2)])}});
 assert.equal(p.profileMsg('player123').data.pins.scores[0].title,'Song 1');assert.equal(p.ranks.get('player123'),undefined);
 p.message('one',{t:'stats',profile:{pins:pins(30,[])}});p.message('one',{t:'stats',profile:{pins:pins(20)}});
 assert.deepEqual(p.profileMsg('player123').data.pins.scores,[]);
});
test('account restores preserve newer local edits and apply a later unpin',async()=>{
 const {ProfileManager:P,__ctx:c}=load(['11-managers.js']);P.profile={name:'Player',avatar:'default',pins:pins(20)};P.save=async()=>{};P.syncPlays=async()=>{};
 await P.applyKept({pins:pins(10,[])});assert.equal(P.profile.pins.scores.length,1);
 await P.applyKept({pins:pins(30,[])});assert.equal(P.profile.pins.scores.length,0);
});
test('incremental and full vault uploads cannot resurrect pins removed on another device',async()=>{
 const kept={v:2,values:{},profile:{name:'Player',pins:pins(30,[])}}, stale={v:2,profile:{name:'Renamed',pins:pins(20)}};
 assert.equal(mergeSettings(kept,stale).profile.pins.scores.length,0);assert.equal(mergeSettings(kept,stale).profile.name,'Renamed');
 const data=new Map([['settings',{text:JSON.stringify(kept)}]]),storage={get:async k=>data.get(k),put:async(k,v)=>{if(typeof k==='object')for(const [key,value]of Object.entries(k))data.set(key,value);else data.set(k,v);}};
 const v=new PlayerVault({storage});const result=await v.fetch(new Request('https://vault/settings',{method:'POST',body:JSON.stringify({...stale,full:true,values:{}})}));
 assert.equal(result.status,200);assert.deepEqual(JSON.parse(data.get('settings').text).profile.pins.scores,[]);
});
