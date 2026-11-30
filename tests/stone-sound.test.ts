import {test} from 'node:test';
import assert from 'node:assert/strict';
import {stoneImpact} from '../src/stone-sound';
test('stone impact is bounded, short, quickly decaying and deterministic',()=>{
 for(const rate of [22050,44100,48000]){
  const samples=stoneImpact(rate),energy=(a:number,b:number)=>samples.slice(Math.floor(rate*a),Math.floor(rate*b)).reduce((sum,v)=>sum+v*v,0);
  assert.equal(samples.length,Math.ceil(rate*.16));
  assert.ok(samples.every(v=>Number.isFinite(v)&&Math.abs(v)<1));
  assert.ok(energy(0,.02)>energy(.08,.16)*1000);
  assert.ok(energy(0,.02)>.1);assert.ok(samples[0]===0);
  assert.ok(Math.abs(samples.at(-1)!)<.00001);
  assert.deepEqual(samples,stoneImpact(rate));assert.notDeepEqual(samples,stoneImpact(rate,29));
 }
});
