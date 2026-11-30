/** A short, non-tonal impact: dry contact noise and damped wooden-board modes.
 * Generated locally; no external samples, licences or network dependency. */
export function stoneImpact(sampleRate:number,seed=17):Float32Array<ArrayBuffer> {
  const samples=new Float32Array(Math.ceil(sampleRate*.16));
  let previous=0;
  for(let i=0;i<samples.length;i++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const noise=seed/0x80000000-1,t=i/sampleRate;
    const attack=Math.min(1,t/.0007),release=Math.max(0,1-t/.16);
    const contact=(noise-previous*.65)*Math.exp(-t/ .0035)*.36;
    const body=Math.sin(2*Math.PI*780*t)*Math.exp(-t/.014)*.22
      +Math.sin(2*Math.PI*1270*t)*Math.exp(-t/.009)*.15
      +Math.sin(2*Math.PI*2310*t)*Math.exp(-t/.005)*.08;
    samples[i]=(contact+body+noise*.035*Math.exp(-t/.025))*attack*release;
    previous=noise;
  }
  return samples;
}
export class StoneSound {
  private context:AudioContext|null=null;
  private buffers:AudioBuffer[]=[];
  private active=new Set<AudioBufferSourceNode>();
  private enabled=false;
  private next=0;
  private generation=0;
  setEnabled(enabled:boolean){
    this.enabled=enabled;
    this.generation++;
    if(!enabled){for(const source of this.active)source.stop();this.active.clear();void this.context?.suspend().catch(()=>{});}
  }
  async play(){
    if(!this.enabled)return;
    const generation=this.generation;
    try{
      const context=this.context??=new AudioContext();
      if(!this.buffers.length)for(const seed of [17,29,43]){
        const buffer=context.createBuffer(1,Math.ceil(context.sampleRate*.16),context.sampleRate);
        buffer.copyToChannel(stoneImpact(context.sampleRate,seed),0);this.buffers.push(buffer);
      }
      await context.resume();
      if(!this.enabled||generation!==this.generation||context!==this.context||context.state!=='running')return;
      if(this.active.size>=6){
        const oldest=this.active.values().next().value!;this.active.delete(oldest);oldest.stop();oldest.disconnect();
      }
      const source=context.createBufferSource();source.buffer=this.buffers[this.next++%this.buffers.length];
      source.connect(context.destination);this.active.add(source);
      source.onended=()=>{
        source.disconnect();this.active.delete(source);
        if(!this.active.size&&context.state==='running')void context.suspend().catch(()=>{});
      };source.start();
    }catch{/* Audio failure must not prevent a legal move or break gameplay. */}
  }
  destroy(){this.setEnabled(false);void this.context?.close().catch(()=>{});this.context=null;this.buffers=[];}
}
