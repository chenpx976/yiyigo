// No page-side polling: the probe observes real work and never schedules it.
export function idleProbe() {
  let gpu;
  const counts = { raf: 0, draw: 0, upload: 0, timer: 0 };
  const pending = new Set();
  const raf = window.requestAnimationFrame.bind(window), cancel = window.cancelAnimationFrame.bind(window);
  window.requestAnimationFrame = fn => { const id = raf(t => { pending.delete(id); counts.raf++; fn(t); }); pending.add(id); return id; };
  window.cancelAnimationFrame = id => { pending.delete(id); cancel(id); };
  for (const name of ['setTimeout', 'setInterval']) {
    const original = window[name].bind(window);
    window[name] = (fn, delay, ...args) => original(typeof fn === 'function' ? (...a) => { counts.timer++; fn(...a); } : fn, delay, ...args);
  }
  for (const ctor of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) {
    if (!ctor) continue;
    for (const name of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced', 'bufferData', 'bufferSubData', 'texImage2D', 'texSubImage2D']) {
      const original = ctor.prototype[name]; if (!original) continue;
      ctor.prototype[name] = function (...args) { counts[name.startsWith('draw') ? 'draw' : 'upload']++; if(!gpu){const ext=this.getExtension('WEBGL_debug_renderer_info');gpu={renderer:ext?this.getParameter(ext.UNMASKED_RENDERER_WEBGL):this.getParameter(this.RENDERER),version:this.getParameter(this.VERSION)};} return original.apply(this, args); };
    }
  }
  window.idleSnapshot = () => ({ ...counts, gpu, pending: pending.size, animations: document.getAnimations().filter(a => a.playState === 'running').length });
}

