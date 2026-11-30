import Stats from 'stats.js';

/** stats.js graphs driven only by real submissions, with a one-shot idle reset. */
export class PixiPerformance {
  private panels: { fps: Stats.Panel; ms: Stats.Panel } | null = null;
  private times: number[] = [];
  private idleTimer: ReturnType<typeof setTimeout> | undefined;
  constructor(private host: HTMLElement, private label: HTMLElement) {}
  setEnabled(enabled: boolean) {
    this.dispose();
    this.host.hidden = !enabled;
    this.label.hidden = !enabled;
    if (!enabled) return;
    this.panels = { fps: new Stats.Panel('FPS', '#91d5c4', '#142d28'), ms: new Stats.Panel('CPU MS', '#efd49a', '#302b1d') };
    this.host.append(this.panels.fps.dom, this.panels.ms.dom);
    this.rest();
  }
  record(start: number, end: number) {
    if (!this.panels) return;
    clearTimeout(this.idleTimer);
    this.times.push(end);
    while (this.times.length > 1 && this.times[0] < end - 1000) this.times.shift();
    const duration=end-this.times[0], fps=duration>=200?(this.times.length-1)*1000/duration:null;
    this.panels.ms.update(end-start,50);
    if(fps!==null)this.panels.fps.update(fps,60);
    this.label.textContent=`${fps===null?'采样中':fps.toFixed(1)+' FPS'} · CPU ${(end-start).toFixed(2)} ms`;
    // No RAF or interval is started by the monitor. This runs once after activity.
    this.idleTimer=setTimeout(()=>this.rest(),300);
  }
  rest() {
    clearTimeout(this.idleTimer);this.idleTimer=undefined;this.times=[];
    if(!this.panels)return;
    this.panels.fps.update(0,60);
    this.label.textContent='0 FPS · 已停绘（按需渲染）';
  }
  dispose() {
    clearTimeout(this.idleTimer);this.idleTimer=undefined;this.times=[];this.panels=null;this.host.replaceChildren();
  }
}
