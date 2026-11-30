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

test('mute invalidates unresolved playback even after sound is re-enabled',async t=>{
 const previous=Object.getOwnPropertyDescriptor(globalThis,'AudioContext'),resumes:Array<()=>void>=[];
 let starts=0;
 class FakeAudio {
  sampleRate=48000;state='running';destination={};
  createBuffer(){return {copyToChannel(){}};}
  resume(){return new Promise<void>(resolve=>resumes.push(resolve));}
  async suspend(){} async close(){}
  createBufferSource(){return {buffer:null,onended:null,connect(){},disconnect(){},stop(){},start(){starts++;}};}
 }
 Object.defineProperty(globalThis,'AudioContext',{configurable:true,value:FakeAudio});
 t.after(()=>{if(previous)Object.defineProperty(globalThis,'AudioContext',previous);else Reflect.deleteProperty(globalThis,'AudioContext');});
 const {StoneSound}=await import('../src/stone-sound');const sound=new StoneSound();sound.setEnabled(true);
 const stale=sound.play();sound.setEnabled(false);sound.setEnabled(true);
 const current=sound.play();resumes[0]();await stale;assert.equal(starts,0,'muted request must never become audible later');
 resumes[1]();await current;assert.equal(starts,1);sound.destroy();
});

test('rapid playback caps live voices even before stopped nodes emit ended',async t=>{
 const previous=Object.getOwnPropertyDescriptor(globalThis,'AudioContext');
 const voices:Array<{stopped:boolean;stop():void}>=[];
 class FakeAudio {
  sampleRate=48000;state='running';destination={};
  createBuffer(){return {copyToChannel(){}};}
  async resume(){} async suspend(){} async close(){}
  createBufferSource(){
   const voice={stopped:false,buffer:null,onended:null,connect(){},disconnect(){},start(){},stop(){this.stopped=true;}};
   voices.push(voice);return voice;
  }
 }
 Object.defineProperty(globalThis,'AudioContext',{configurable:true,value:FakeAudio});
 t.after(()=>{if(previous)Object.defineProperty(globalThis,'AudioContext',previous);else Reflect.deleteProperty(globalThis,'AudioContext');});
 const {StoneSound}=await import('../src/stone-sound');const sound=new StoneSound();sound.setEnabled(true);
 await Promise.all(Array.from({length:10},()=>sound.play()));
 assert.equal(voices.filter(v=>!v.stopped).length,6);sound.destroy();assert.ok(voices.every(v=>v.stopped));
});
