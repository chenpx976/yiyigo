import { BoardBackground } from "./board-background";
import type { InfluenceTransition } from "../influence-transition";
import { paintHints, type HintDisplay } from './pixi-tactical-overlay';
import { Application, BufferImageSource, Geometry, Graphics, Mesh, Shader } from 'pixi.js';
import { sampleSurfaceModel, SurfaceMeshBuilder, type SurfaceMeshData } from './pixi-surface-mesh';
import type { SurfaceModel } from '../surface-model';
const vertex = `precision highp float;
in vec2 aPosition;
in vec3 aNormal;
uniform vec4 uView;
out vec3 vNormal;
out vec2 vPoint;
void main(){vec2 p=(aPosition-uView.xy)/uView.zw;gl_Position=vec4(p.x*2.-1.,1.-p.y*2.,0.,1.);vNormal=aNormal;vPoint=aPosition;}`;
const fragment = `precision highp float;
in vec3 vNormal;
in vec2 vPoint;
uniform sampler2D uStones;uniform float uWhite;
uniform vec3 uSurfaceColor;
out vec4 finalColor;
void main(){vec3 n=normalize(vNormal);float crown=0.;
vec2 cell=floor(vPoint+.5);vec4 lives=texture(uStones,(cell+.5)/19.);float life=mix(lives.r,lives.g,uWhite);
vec2 q=(vPoint-cell)/max(.00001,.455*life);float square=1.-dot(q,q);
// Preserve the analytic crown, then hand off to the connection normal over
// a radial collar. A threshold on interpolated triangle height exposed each
// triangle at tangent roots; this weight is independent of triangulation.
if(life>.001&&square>-.4&&all(greaterThanEqual(cell,vec2(0.)))&&all(lessThan(cell,vec2(19.)))){
 vec3 body=normalize(vec3(q/.455,sqrt(max(.04,square))/.175));
 float collar=1.-smoothstep(.92,1.09,length(q));
 crown=1.-smoothstep(.65,.95,length(q));
 n=normalize(mix(n,body,collar));
}
float light=max(0.,dot(n,normalize(vec3(-.4,-.55,1.))));
float sheen=pow(max(0.,dot(n,normalize(vec3(-.18,-.25,1.)))),22.);
vec3 color=uSurfaceColor*(.52+.48*light)+vec3(.025+.06*(1.-uWhite)*crown)*sheen;
finalColor=vec4(color,1.);}`;
export class PixiBoardRenderer {
    private app = new Application();
    private background = new BoardBackground();
    private stonePixels = new Float32Array(19 * 19 * 4);
    private stoneSource = new BufferImageSource({ resource: this.stonePixels, width: 19, height: 19, format: "rgba32float", scaleMode: "nearest", alphaMode: "no-premultiply-alpha" });
    private builder = new SurfaceMeshBuilder();
    private data: SurfaceMeshData[] | null = null;
    rebuiltTiles = 0;
    private grid = new Graphics();
    private hints = new Graphics();
    private hintState: HintDisplay | null = null;
    private meshes: Mesh<Geometry, Shader>[] = [];
    private model: SurfaceModel | null = null;
    private sampledTime = NaN;
    private view = [-1, -1, 20, 20];
    private n = 19;
    private size = 640;
    private disposed = false;
    private lastGC = 0;
    draws = 0;
    builds = 0;
    buildMs = 0;
    triangles = 0;
    async init(canvas: HTMLCanvasElement) {
        await this.app.init({ canvas, width: this.size, height: this.size, resolution: 1, preference: ['webgl'],
            autoStart: false, sharedTicker: false, gcActive: false, antialias: true, background: '#d3b17b', preserveDrawingBuffer: true });
        this.app.stop();
        // Pixi 8.23's scheduler and event system subscribe to Ticker.system even
        // with autoStart:false. This DOM-controlled board needs neither.
        // Detach only this renderer's listeners; do not stop a global ticker.
        this.app.renderer.scheduler.destroy();
        // Pixi documents null to disconnect events, but its declaration omits it.
        this.app.renderer.events.setTargetElement(null as unknown as HTMLElement);
        this.app.stage.addChild(this.background.base, this.background.influence, this.grid);
        for (const color of [1, 2]) {
            const geometry = new Geometry({ attributes: { aPosition: { buffer: new Float32Array(2), format: 'float32x2' }, aNormal: { buffer: new Float32Array([0, 0, 1]), format: 'float32x3' } }, indexBuffer: new Uint32Array(0) });
            const shader = Shader.from({ gl: { vertex, fragment }, resources: { uStones: this.stoneSource, surfaceUniforms: {
                        uWhite: { value: color - 1, type: "f32" },
                        uView: { value: new Float32Array(this.view), type: 'vec4<f32>' },
                        uSurfaceColor: { value: new Float32Array(color === 1 ? [.105, .13, .135] : [.94, .925, .875]), type: 'vec3<f32>' },
                    } } });
            const mesh = new Mesh({ geometry, shader });
            mesh.visible = false;
            this.meshes.push(mesh);
            this.app.stage.addChild(mesh);
        }
        this.app.stage.addChild(this.hints);
        this.paintGrid();
    }
    setView(n: number, center: [number, number], span: number) {
        const x = center[0] - span / 2, y = center[1] - span / 2;
        if (n === this.n && x === this.view[0] && y === this.view[1] && span === this.view[2] && span === this.view[3]) return;
        if (n !== this.n) this.model = null;
        this.n = n; this.view = [x, y, span, span];
        for (const mesh of this.meshes)
            mesh.shader!.resources.surfaceUniforms.uniforms.uView = new Float32Array(this.view);
        this.paintGrid();
    }
    setSize(size: number) { if (size === this.size) return; this.size = size; this.app.renderer.resize(size, size, 1); this.paintGrid(); }
    setHints(state: HintDisplay) { this.hintState = state; this.paintHints(); }
    private paintHints() { if (this.hintState) paintHints(this.hints, this.hintState, this.view, this.size); }
    private paintGrid() {
        this.paintHints();
        this.background.setView(this.n,this.view);this.background.resize(this.size);
        const g = this.grid;
        g.clear();
        const [x, y, w] = this.view, scale = this.size / w;
        for (let i = 0; i < this.n; i++) {
            g.moveTo((i - x) * scale, -y * scale).lineTo((i - x) * scale, (this.n - 1 - y) * scale);
            g.moveTo(-x * scale, (i - y) * scale).lineTo((this.n - 1 - x) * scale, (i - y) * scale);
        }
        g.stroke({ color: 0x796141, width: Math.max(.7, this.size / 900), alpha: .75 });
        const points=this.n===19?[3,9,15]:this.n===13?[3,6,9]:[2,4,6];
        for(const a of points)for(const b of points)if(this.n===19||(a===b)||(a+b===this.n-1))g.circle((a-x)*scale,(b-y)*scale,Math.max(1.8,scale*.065)).fill(0x796141);
    }
    setInfluence(field: InfluenceTransition, time: number) { this.background.update(field,time); }
    update(model: SurfaceModel, time: number) {
        if (this.disposed)
            throw Error('Disposed Pixi renderer');
        if (model === this.model && time === this.sampledTime)
            return;
        const start = performance.now(), data = this.builder.build(model, time, this.n);
        this.rebuiltTiles = this.builder.rebuiltTiles;
        this.buildMs = performance.now() - start;
        this.builds++;
        if (data !== this.data) {
            data.forEach((d, i) => {
                const m = this.meshes[i];
                m.visible = d.indices.length > 0;
                if (!m.visible)
                    return;
                m.geometry.getBuffer('aPosition').data = d.positions;
                m.geometry.getBuffer('aNormal').data = d.normals;
                m.geometry.indexBuffer.data = d.indices;
            });
            // A cache hit includes unchanged stone lifetimes. Focus-only and
            // settled redraws need neither mesh nor crown-texture uploads.
            this.stonePixels.fill(0);
            for (const s of sampleSurfaceModel(model, time).stones)
                this.stonePixels[(s.y * 19 + s.x) * 4 + s.color - 1] = s.life;
            this.stoneSource.update();
        }
        this.triangles = data.reduce((sum, d) => sum + d.indices.length / 3, 0);
        this.data = data;
        this.model = model;
        this.sampledTime = time;
    }
    render() {
        if (this.disposed) return;
        this.app.renderer.render({ container: this.app.stage });
        this.draws++;
        const now = performance.now();
        if (now - this.lastGC > 30_000) {
            this.app.renderer.gc.run();
            this.lastGC = now;
        }
    }
    get canvas() { return this.app.canvas; }
    get gl() { return (this.app.renderer as import('pixi.js').WebGLRenderer).gl; }
    dispose() {
        if (this.disposed) return;
        this.disposed = true;
        this.builder.clear();
        this.background.destroy();
        this.stoneSource.destroy();
        for (const mesh of this.meshes) {
            mesh.geometry.destroy();
            mesh.shader!.destroy();
        }
        this.app.destroy({ removeView: true, releaseGlobalResources: true }, { children: true, context: true });
    }
}
