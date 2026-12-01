import { readFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gameFromKifu, parseSGF } from '../src/engine';
import { surfaceModel } from '../src/surface-model';
import type { SurfaceModel } from '../src/surface-model';
import type { ConnectionState } from '../src/connection-state';
import type { SurfaceTransition } from '../src/surface-transition';
import { SurfaceMeshBuilder } from '../src/pixi/pixi-surface-mesh';
import type { SurfaceMeshData } from '../src/pixi/pixi-surface-mesh';

// CPU mesh work only: excludes rule analysis, GPU upload/draw and browser layout.
// An optional baseline module lets both versions run in alternating AB/BA order.
// Run without concurrent tests or other benchmarks.
interface Builder { clear(): void; build(model: SurfaceModel, time: number, n: number): SurfaceMeshData[] }
const implementations: { name: string; create: () => Builder }[] = [{ name: 'current', create: () => new SurfaceMeshBuilder() }];
if (process.env.YIYIGO_SURFACE_BASELINE) {
  const { SurfaceMeshBuilder: Baseline } = await import(pathToFileURL(resolve(process.env.YIYIGO_SURFACE_BASELINE)).href);
  implementations.push({ name: 'baseline', create: () => new Baseline() });
}
const report = { node: process.version, cpu: cpus()[0].model, cases: [] as object[] };
for (const file of ['gu', 'cho', 'lee']) {
  const kifu = parseSGF(readFileSync(`public/games/${file}.sgf`, 'utf8'));
  const game = gameFromKifu(kifu);
  for (const move of kifu.moves.slice(0, 150)) {
    const error = game.play(move.i, move.color);
    if (error) throw Error(error);
  }
  const cs = new Map<string, ConnectionState>(), ss = new Map<string, SurfaceTransition>();
  const settled = surfaceModel(game, -1, false, 0, true, cs, ss);
  const move = kifu.moves[150], error = game.play(move.i, move.color);
  if (error) throw Error(error);
  const moving = surfaceModel(game, -1, true, 1, true, cs, ss);
  const variants = implementations.map(v => ({ name: v.name, builder: v.create() }));
  const measure = (name: string, samples: number, operation: (builder: Builder, i: number) => void) => {
    const timings = variants.map(() => [] as number[]);
    for (let i = -5; i < samples; i++) {
      const order = i % 2 ? variants.map((_, j) => j).reverse() : variants.map((_, j) => j);
      for (const j of order) {
        const start = performance.now(); operation(variants[j].builder, i + 5);
        if (i >= 0) timings[j].push(performance.now() - start);
      }
    }
    return { name, samples, variants: variants.map((v, j) => {
      const times = timings[j], sorted = [...times].sort((a, b) => a - b);
      return { name: v.name, medianMs: sorted[Math.floor(samples / 2)], p95Ms: sorted[Math.ceil(samples * .95) - 1], times };
    }) };
  };
  const cold = measure('cold', 15, b => { b.clear(); b.build(settled, 1, game.n); });
  const cached = measure('cached', 100, b => { b.build(settled, 1, game.n); });
  const transition = measure('transition', 30, (b, i) => { b.build(moving, 1.1 + (i % 15) * .03, game.n); });
  const geometry = variants.map(v => {
    const mesh = v.builder.build(settled, 1, game.n);
    return { name: v.name, vertices: mesh.reduce((s, d) => s + d.positions.length / 2, 0), triangles: mesh.reduce((s, d) => s + d.indices.length / 3, 0) };
  });
  report.cases.push({ file, move: 150, geometry, cold, cached, transition });
}
console.log(JSON.stringify(report, null, 2));
