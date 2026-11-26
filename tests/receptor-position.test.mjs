import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from './load.mjs';

test('receptor movement shifts both imported key images without moving note or judgment coordinates',()=>{
  const {ManiaRenderer,__ctx:c}=load(['00-util.js','10-renderer.js']);let offset=0;
  c.Settings={get:k=>k==='skin.receptorOffset'?offset:k==='skin.receptorAlpha'?100:undefined};
  for(const legacy of [true,false])for(const fromDefault of [true,false])for(const pressed of [true,false])for(const up of [true,false]){
    const tex={img:{},w:64,h:100,fromDefault},draw=[];
    const r=Object.assign(Object.create(ManiaRenderer.prototype),{layout:{keys:1,columnWidth:[64],tex:{key:[tex],keyD:[tex],note:[tex]}},H:960,hitY:868,_hitYSkin:868,s:2,u:1.25,colW:[128],colX:[0],legacy,up,keyLight:[0],fl:{key:[up],keyD:[up]},ctx:{},_noteH:()=>20,_cropImg:(...a)=>draw.push(a),_spriteImg:(...a)=>draw.push(a)});
    offset=0;r._drawKeys({held:[pressed]},1000);const original=draw.pop();
    offset=-24;r._drawKeys({held:[pressed]},1000);const shifted=draw.pop();
    assert.equal(shifted[2],original[2]-48);assert.equal(shifted[3],original[3]);assert.equal(shifted[4],original[4]);assert.equal(shifted[5],original[5]);
    assert.equal(r.hitY,868);assert.equal(r._hitYSkin,868);
  }
});
