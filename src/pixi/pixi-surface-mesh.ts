import polygonClipping from 'polygon-clipping';
import earcut from 'earcut';
import { cutEnvelope, connectionEase } from '../connection-motion';
import { attachmentRoot, wholeConnectionSection } from '../connection-envelope';
import type { WholeConnection } from '../connection-envelope';
import type { SurfaceModel } from '../surface-model';
type Point = [
    number,
    number
];
type Stone = {
    x: number;
    y: number;
    life: number;
    color: number;
};
type Edge = WholeConnection & {
    color: number;
};
type PreparedEdge = Edge & { length: number; ax: number; ay: number; root: number };
function prepareEdge(edge: Edge): PreparedEdge {
    const dx = edge.b[0] - edge.a[0], dy = edge.b[1] - edge.a[1], length = Math.hypot(dx, dy);
    return { ...edge, length, ax: dx / length, ay: dy / length, root: attachmentRoot(edge.solid, edge.visibility) };
}
export interface SurfaceMeshData {
    positions: Float32Array;
    normals: Float32Array;
    heights: Float32Array;
    indices: Uint32Array;
    color: number;
    polygons: number;
}
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
// Ellipse section and its derivatives provide stable rim normals; finite
// differences of hit/miss heights at the silhouette produce triangular seams.
function sectionAt(edge: PreparedEdge, x: number) {
    const { length, root } = edge;
    const section = wholeConnectionSection(x, length, edge.solid, edge.strength, edge.lifeA, edge.lifeB, edge.visibility, edge.pressure);
    const endpoint = x <= length / 2 ? edge.lifeA! : edge.lifeB!, local = Math.min(x, length - x);
    const u = Math.max(0, Math.min(1, (local - root * endpoint) / Math.max(.00001, length / 2 - root * endpoint)));
    let valid = x >= root * edge.lifeA! && x <= length - root * edge.lifeB!;
    const sever = edge.solid ? { neck: 1, opening: 0 } : cutEnvelope(edge.gap ?? 0, x - (edge.cut ?? .5) * length, length);
    if (!edge.solid && sever.opening - Math.abs(x - (edge.cut ?? .5) * length) - .015 > 0) valid = false;
    let crossing = 1;
    for (const c of edge.solid ? [] : edge.crossings ?? []) {
        const amount = Math.max(0, Math.min(1, c.amount)), delta = Math.abs(x - c.t * length);
        if (.025 * amount * amount > delta) valid = false;
        crossing = Math.min(crossing, 1 - amount * Math.exp(-((delta / .11) ** 2)));
    }
    const scale = Math.max(.001, 1 - u * u * (3 - 2 * u) * (1 - sever.neck * crossing));
    return { valid, width: section.width * scale, half: section.halfHeight * scale, center: section.centerHeight };
}
function edgeHit(x: number, y: number, e: PreparedEdge) {
    const { ax, ay } = e;
    const along = (x - e.a[0]) * ax + (y - e.a[1]) * ay, across = -(x - e.a[0]) * ay + (y - e.a[1]) * ax;
    if (Math.abs(across) > .3) return null;
    const s = sectionAt(e, along), q = 1 - (across / s.width) ** 2;
    if (!s.valid) return null;
    if (Math.abs(across) > s.width + .0005)
        return null;
    return { width: s.width, half: s.half, center: s.center, along, across, ax, ay, top: s.center + s.half * Math.sqrt(Math.max(0, q)) };
}
// Adapter owns packed-format knowledge. No Three or Pixi objects enter geometry.
export function sampleSurfaceModel(model: SurfaceModel, time: number) {
    const stones: Stone[] = [], edges: Edge[] = [];
    const lives = new Map<string, number>();
    const key = (x: number, y: number, c: number) => `${x}:${y}:${c}`;
    for (const { data: p } of model.primitives)
        if (p[4] === 0) {
            const life = mix(p[8], p[12], connectionEase((time - p[16]) / .7));
            lives.set(key(p[0], p[1], p[5]), life);
            if (life >= .001)
                stones.push({ x: p[0], y: p[1], life, color: p[5] });
        }
    for (const { data: p, crossings } of model.primitives)
        if (p[4] !== 0) {
            const t = connectionEase((time - p[16]) / .7, p[18] > .5);
            const tone = p.slice(8, 12).map((v, i) => mix(v, p[12 + i], t));
            const lifeA = lives.get(key(p[0], p[1], p[5])) ?? 0, lifeB = lives.get(key(p[2], p[3], p[5])) ?? 0;
            const visibility = p[4] === 1 ? tone[0] : tone[2];
            if (Math.min(lifeA, lifeB, visibility) < .001)
                continue;
            edges.push({ a: [p[0], p[1]], b: [p[2], p[3]], color: p[5], solid: p[4] === 1,
                strength: tone[0], pressure: tone[1], gap: tone[3], visibility, lifeA, lifeB,
                cut: p[4] === 1 ? .5 : mix(p[19], p[17], t), crossings: crossings?.map(c => ({ t: c.t, amount: mix(c.from, c.to, connectionEase((time - c.start) / .7)) })) });
        }
    return { stones, edges };
}
// Contour union is done on CPU, once per displayed geometry state.
// The fragment shader receives an already unified surface, never a list of edges.
export function buildSurfaceMeshes(model: SurfaceModel, time: number, detail = .16): SurfaceMeshData[] {
    if (!(detail >= .06 && detail <= .3))
        throw new Error('Mesh detail outside bounded range');
    return buildSnapshot(sampleSurfaceModel(model, time), detail);
}
function buildSnapshot(snapshot: ReturnType<typeof sampleSurfaceModel>, detail: number, region?: [
    number,
    number,
    number,
    number
]): SurfaceMeshData[] {
    return [1, 2].map(color => {
        const stones = snapshot.stones.filter(s => s.color === color), edges = snapshot.edges.filter(e => e.color === color).map(prepareEdge);
        const shapes: polygonClipping.Polygon[] = [];
        for (const stone of stones) {
            const ring: Point[] = [];
            for (let i = 0; i < 96; i++) {
                const a = i * Math.PI / 48;
                ring.push([stone.x + .455 * stone.life * Math.cos(a), stone.y + .455 * stone.life * Math.sin(a)]);
            }
            shapes.push([ring]);
        }
        for (const edge of edges) {
            const { length, ax, ay, root } = edge;
            const start = root * edge.lifeA!, end = length - root * edge.lifeB!;
            const count = Math.max(8, Math.ceil((end - start) / .025));
            let upper: Point[] = [], lower: Point[] = [];
            const flush = () => { if (upper.length > 1)
                shapes.push([[...upper, ...lower.reverse()]]); upper = []; lower = []; };
            for (let i = 0; i <= count; i++) {
                const x = mix(start + 1e-7, end - 1e-7, i / count), cx = edge.a[0] + ax * x, cy = edge.a[1] + ay * x;
                const section = sectionAt(edge, x);
                if (!section.valid) {
                    flush();
                    continue;
                }
                const width = section.width;
                upper.push([cx - ay * width, cy + ax * width]);
                lower.push([cx + ay * width, cy - ax * width]);
            }
            flush();
        }
        // An overlapping MultiPolygon represents the union of these shapes.
        // Intersect it with the tile in one sweep instead of clipping each
        // primitive separately and running another union over all results.
        let union: polygonClipping.MultiPolygon = [];
        if (shapes.length) {
            if (region) {
                const [x, y, r, b] = region;
                const contained = shapes.every(shape => shape[0].every(p => p[0] >= x && p[0] <= r && p[1] >= y && p[1] <= b));
                union = contained ? polygonClipping.union(shapes)
                    : polygonClipping.intersection(shapes, [[[x, y], [r, y], [r, b], [x, b], [x, y]]]);
            } else union = polygonClipping.union(shapes);
        }
        const positions: number[] = [], normals: number[] = [], heights: number[] = [], indices: number[] = [];
        // Spatial lookup bounds height evaluation to local geometry (not all 361 stones).
        type LocalGeometry = { stones: Stone[]; edges: PreparedEdge[] };
        const bins = new Map<number, Map<number, LocalGeometry>>();
        const bin = (x: number, y: number) => {
            const ix = Math.floor(x), iy = Math.floor(y);
            let column = bins.get(ix);
            if (!column) { column = new Map(); bins.set(ix, column); }
            let entry = column.get(iy);
            if (!entry) { entry = { stones: [], edges: [] }; column.set(iy, entry); }
            return entry;
        };
        for (const s of stones)
            for (let y = Math.floor(s.y - .5); y <= s.y + .5; y++)
                for (let x = Math.floor(s.x - .5); x <= s.x + .5; x++)
                    bin(x, y).stones.push(s);
        for (const e of edges)
            for (let y = Math.floor(Math.min(e.a[1], e.b[1]) - .5); y <= Math.max(e.a[1], e.b[1]) + .5; y++)
                for (let x = Math.floor(Math.min(e.a[0], e.b[0]) - .5); x <= Math.max(e.a[0], e.b[0]) + .5; x++)
                    bin(x, y).edges.push(e);
        // One surface query per unique vertex. Previously the height pass and
        // normal pass both evaluated every connection, including hidden ones.
        const vertexCache = new Map<number, Map<number, number>>();
        const vertex = (x: number, y: number) => {
            const kx = Math.round(x * 1e9), ky = Math.round(y * 1e9);
            let column = vertexCache.get(kx);
            const known = column?.get(ky);
            if (known !== undefined) return known;
            if (!column) { column = new Map(); vertexCache.set(kx, column); }
            const id = positions.length / 2;
            positions.push(x, y);
            column.set(ky, id);
            let h = -1, nx = 0, ny = 0, nz = 1;
            let highestEdge: PreparedEdge | undefined, highestHit: ReturnType<typeof edgeHit> = null;
            const local = bins.get(Math.floor(x))?.get(Math.floor(y));
            for (const e of local?.edges ?? []) {
                const hit = edgeHit(x, y, e);
                if (hit && hit.top > h) { h = hit.top; highestEdge = e; highestHit = hit; }
            }
            let highestStone: Stone | undefined;
            for (const s of local?.stones ?? []) {
                const r = .455 * s.life, q = ((x - s.x) ** 2 + (y - s.y) ** 2) / (r * r);
                if (q > 1 + 1e-9) continue;
                const top = .175 * s.life * (1 + Math.sqrt(Math.max(0, 1 - q)));
                if (top >= h - 1e-7) { h = Math.max(h, top); highestStone = s; }
            }
            if (highestStone) {
                const s = highestStone, r = .455 * s.life, half = .175 * s.life;
                const q = ((x - s.x) ** 2 + (y - s.y) ** 2) / (r * r);
                nx = (x - s.x) / (r * r); ny = (y - s.y) / (r * r);
                nz = Math.sqrt(Math.max(0, 1 - q)) / half;
            } else if (highestEdge && highestHit) {
                const hit = highestHit, e = highestEdge;
                const a = sectionAt(e, hit.along - .0001), b = sectionAt(e, hit.along + .0001);
                const dw = (b.width - a.width) / .0002, dh = (b.half - a.half) / .0002, dc = (b.center - a.center) / .0002;
                const z = hit.top - hit.center, w = hit.width, hh = hit.half;
                const na = -(hit.across ** 2) * dw / (w * w * w) - z * dc / (hh * hh) - z * z * dh / (hh * hh * hh), nc = hit.across / (w * w);
                nx = na * hit.ax - nc * hit.ay; ny = na * hit.ay + nc * hit.ax; nz = z / (hh * hh);
            }
            heights.push(Math.max(0, h));
            const length = Math.hypot(nx, ny, nz) || 1;
            normals.push(nx / length, ny / length, nz / length);
            return id;
        };
        // Scalar coordinates avoid allocating a point array at every split.
        // Keep the original arithmetic, traversal and longest-edge tie breaks.
        const triangle = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number, depth = 0) => {
            const ab = (ax - bx) ** 2 + (ay - by) ** 2, bc = (bx - cx) ** 2 + (by - cy) ** 2, ca = (cx - ax) ** 2 + (cy - ay) ** 2;
            if (depth < 12 && Math.max(ab, bc, ca) > detail * detail) {
                if (bc > ab && bc >= ca) {
                    triangle(bx, by, cx, cy, ax, ay, depth);
                    return;
                }
                if (ca > ab && ca > bc) {
                    triangle(cx, cy, ax, ay, bx, by, depth);
                    return;
                }
                const mx = (ax + bx) / 2, my = (ay + by) / 2;
                triangle(ax, ay, mx, my, cx, cy, depth + 1);
                triangle(mx, my, bx, by, cx, cy, depth + 1);
                return;
            }
            if (indices.length > 1500000)
                throw new Error('Surface mesh budget exceeded');
            indices.push(vertex(ax, ay), vertex(bx, by), vertex(cx, cy));
        };
        for (const polygon of union) {
            const flat: number[] = [], holes: number[] = [];
            polygon.forEach((ring, i) => { if (i)
                holes.push(flat.length / 2); for (const p of ring.slice(0, -1))
                flat.push(...p); });
            const tris = earcut(flat, holes, 2);
            for (let i = 0; i < tris.length; i += 3) {
                const a = tris[i] * 2, b = tris[i + 1] * 2, c = tris[i + 2] * 2;
                triangle(flat[a], flat[a + 1], flat[b], flat[b + 1], flat[c], flat[c + 1]);
            }
        }
        return { positions: new Float32Array(positions), normals: new Float32Array(normals), heights: new Float32Array(heights), indices: new Uint32Array(indices), color, polygons: union.length };
    });
}
// Local patch cache: unchanged tiles retain their CPU mesh during an animation.
// Every patch samples the same global functions at its boundary. No blending or
// edge feather is applied to interior patch edges.
export class SurfaceMeshBuilder {
    private cache = new Map<string, {
        signature: string;
        data: SurfaceMeshData[];
    }>();
    rebuiltTiles = 0;
    private output: SurfaceMeshData[] | null = null;
    build(model: SurfaceModel, time: number, n: number, detail = .16) {
        const snapshot = sampleSurfaceModel(model, time), parts: SurfaceMeshData[][] = [];
        this.rebuiltTiles = 0;
        // Scatter each primitive into its local tiles once. Scanning every
        // primitive for every board cell made even a cache hit O(n² * P).
        // Preserve primitive and row-major tile order for identical topology.
        const tiles: ({ stones: Stone[]; edges: Edge[]; signature: string } | undefined)[] = new Array(n * n);
        const tile = (x: number, y: number) => tiles[y * n + x] ??= { stones: [], edges: [], signature: `${detail}|` };
        for (const stone of snapshot.stones) {
            const signature = JSON.stringify(stone);
            for (let y = Math.max(0, Math.floor(stone.y - 1) + 1); y <= Math.min(n - 1, Math.ceil(stone.y + 1) - 1); y++)
                for (let x = Math.max(0, Math.floor(stone.x - 1) + 1); x <= Math.min(n - 1, Math.ceil(stone.x + 1) - 1); x++) {
                    const entry = tile(x, y);
                    entry.stones.push(stone); entry.signature += signature;
                }
        }
        for (const edge of snapshot.edges) {
            const left = Math.min(edge.a[0], edge.b[0]) - .3, right = Math.max(edge.a[0], edge.b[0]) + .3;
            const top = Math.min(edge.a[1], edge.b[1]) - .3, bottom = Math.max(edge.a[1], edge.b[1]) + .3;
            const signature = JSON.stringify(edge);
            for (let y = Math.max(0, Math.ceil(top - .5)); y <= Math.min(n - 1, Math.floor(bottom + .5)); y++)
                for (let x = Math.max(0, Math.ceil(left - .5)); x <= Math.min(n - 1, Math.floor(right + .5)); x++) {
                    const entry = tile(x, y);
                    entry.edges.push(edge); entry.signature += signature;
                }
        }
        const used = new Set<string>();
        for (let y = 0; y < n; y++)
            for (let x = 0; x < n; x++) {
                const entryData = tiles[y * n + x];
                if (!entryData) continue;
                const { stones, edges, signature } = entryData, key = `${x}:${y}`;
                used.add(key);
                let entry = this.cache.get(key);
                if (!entry || entry.signature !== signature) {
                    entry = { signature, data: buildSnapshot({ stones, edges }, detail, [x - .5, y - .5, x + .5, y + .5]) };
                    this.cache.set(key, entry);
                    this.rebuiltTiles++;
                }
                parts.push(entry.data);
            }
        let removed = false;
        for (const key of this.cache.keys())
            if (!used.has(key)) {
                this.cache.delete(key);
                removed = true;
            }
        if (!this.rebuiltTiles && !removed && this.output)
            return this.output;
        this.output = [0, 1].map(color => {
            let vertices = 0, indexCount = 0;
            for (const part of parts) {
                vertices += part[color].positions.length / 2;
                indexCount += part[color].indices.length;
            }
            const positions = new Float32Array(vertices * 2), normals = new Float32Array(vertices * 3), heights = new Float32Array(vertices), indices = new Uint32Array(indexCount);
            let v = 0, k = 0, polygons = 0;
            for (const part of parts) {
                const d = part[color];
                positions.set(d.positions, v * 2);
                normals.set(d.normals, v * 3);
                heights.set(d.heights, v);
                for (const i of d.indices)
                    indices[k++] = i + v;
                v += d.positions.length / 2;
                polygons += d.polygons;
            }
            return { positions, normals, heights, indices, color: color + 1, polygons };
        });
        return this.output;
    }
    clear() { this.cache.clear(); this.output = null; }
}
