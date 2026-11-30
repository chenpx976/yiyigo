import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gameFromKifu, parseSGF } from '../src/engine';
import { surfaceModel } from '../src/surface-model';
import type { SurfaceModel } from '../src/surface-model';
import { buildSurfaceMeshes, sampleSurfaceModel, SurfaceMeshBuilder } from '../src/pixi/pixi-surface-mesh';
import type { SurfaceMeshData } from '../src/pixi/pixi-surface-mesh';
import type { ConnectionState } from '../src/connection-state';
import type { SurfaceTransition } from '../src/surface-transition';
const fixtures: {
    id: string;
    file: string;
}[] = JSON.parse(readFileSync('public/qi-mai/manifest.json', 'utf8'));
const area = (meshes: SurfaceMeshData[]) => meshes.reduce((sum, m) => { for (let j = 0; j < m.indices.length; j += 3) {
    const [a, b, c] = Array.from(m.indices.slice(j, j + 3), i => i * 2);
    sum += Math.abs((m.positions[b] - m.positions[a]) * (m.positions[c + 1] - m.positions[a + 1]) - (m.positions[b + 1] - m.positions[a + 1]) * (m.positions[c] - m.positions[a])) / 2;
} return sum; }, 0);
function load(id: string) { const f = fixtures.find(f => f.id === id)!; const kifu = parseSGF(readFileSync(`public/qi-mai/${f.file}`, 'utf8')); const game = gameFromKifu(kifu), cs = new Map<string, ConnectionState>(), ss = new Map<string, SurfaceTransition>(); return { game, kifu, cs, ss, model: surfaceModel(game, -1, [], false, 0, false, cs, ss) }; }
function valid(meshes: SurfaceMeshData[]) { for (const m of meshes) {
    assert.equal(m.indices.length % 3, 0);
    assert.equal(m.normals.length, m.positions.length / 2 * 3);
    assert.ok(m.positions.every(Number.isFinite));
    assert.ok(m.normals.every(Number.isFinite));
    assert.ok(m.indices.every(i => i < m.positions.length / 2));
    for (let i = 0; i < m.normals.length; i += 3)
        assert.ok(Math.abs(Math.hypot(...m.normals.slice(i, i + 3)) - 1) < 1e-5);
} }
test('all 64 Pixi corpus meshes contain finite unified geometry through move/capture and retirement', () => {
    for (const f of fixtures) {
        const { game, kifu, cs, ss, model } = load(f.id);
        const builder = new SurfaceMeshBuilder();
        valid(builder.build(model, 1, game.n));
        for (const move of kifu.moves) {
            const old = game.board.slice();
            assert.equal(game.play(move.i, move.color), null);
            const next = surfaceModel(game, -1, old, true, 1, true, cs, ss);
            for (const t of [1, 1.12, 1.35, 1.7, 2])
                valid(builder.build(next, t, game.n));
            const sampled = sampleSurfaceModel(next, 2);
            assert.equal(sampled.stones.length, game.board.filter(Boolean).length);
        }
    }
});
test('duplicate and reordered connections cannot inflate the 2D union', () => { const { model } = load('crowded-hub'); const first = buildSurfaceMeshes(model, 1); const duplicate: SurfaceModel = { ...model, primitives: [...model.primitives, ...model.primitives.filter(p => p.data[4] !== 0)].reverse() }; assert.ok(Math.abs(area(first) - area(buildSurfaceMeshes(duplicate, 1))) < 1e-5); });
test('fixed isolated stone silhouette preserves its analytic circle area', () => { const { model } = load('center'); assert.ok(Math.abs(area(buildSurfaceMeshes(model, 1)) - Math.PI * .455 ** 2) < .001); });
test('tile cache skips unchanged geometry and removes captured patches', () => { const { model, game } = load('crowded-hub'); const builder = new SurfaceMeshBuilder(); const a = builder.build(model, 1, game.n); assert.ok(builder.rebuiltTiles > 0); const b = builder.build(model, 2, game.n); assert.equal(builder.rebuiltTiles, 0); assert.deepEqual(a, b); assert.equal(area(builder.build({ primitives: [], bins: [] }, 2, game.n)), 0); builder.build(model, 2, game.n); assert.ok(builder.rebuiltTiles > 0); });
test('tiled and global union agree in area without duplicate tile coverage', () => { for (const id of ['line', 'crowded-hub', 'three-around', 'eye-ring']) {
    const { model, game } = load(id);
    assert.ok(Math.abs(area(buildSurfaceMeshes(model, 1)) - area(new SurfaceMeshBuilder().build(model, 1, game.n))) < 1e-4, id);
} });
test('solid-edge selection metadata cannot dirty otherwise unchanged mesh patches', () => {
    const { model, game } = load('line'), builder = new SurfaceMeshBuilder();
    const a = builder.build(model, 1, game.n);
    const changed: SurfaceModel = { ...model, primitives: model.primitives.map(p => { const data = p.data.slice(); if (data[4] === 1) {
            data[19] = 1;
            data[16] = 1;
        } return { ...p, data }; }) };
    const b = builder.build(changed, 1.35, game.n);
    assert.equal(builder.rebuiltTiles, 0);
    assert.deepEqual(a, b);
});

test('optimized single-query evaluation preserves frozen silhouette and surface samples', async () => {
    const { SurfaceMeshBuilder: ReferenceBuilder } = await import('../src/prototype/reference-pixi-surface-mesh');
    for (const f of fixtures) {
        const { game, kifu, cs, ss, model } = load(f.id);
        const next = new SurfaceMeshBuilder(), previous = new ReferenceBuilder();
        const compare = (model: SurfaceModel, time: number) => {
            const a = next.build(model, time, game.n), b = previous.build(model, time, game.n);
            for (let c = 0; c < 2; c++) {
                assert.deepEqual(a[c].positions, b[c].positions, `${f.id} silhouette at ${time}`);
                assert.deepEqual(a[c].indices, b[c].indices, `${f.id} topology at ${time}`);
                for (const key of ['heights', 'normals'] as const) {
                    assert.equal(a[c][key].length, b[c][key].length);
                    assert.ok(a[c][key].every((v, i) => Math.abs(v - b[c][key][i]) < 1e-5), `${f.id} ${key} at ${time}`);
                }
            }
        };
        compare(model, 1);
        for (const move of kifu.moves) {
            const old = game.board.slice();
            assert.equal(game.play(move.i, move.color), null);
            const model = surfaceModel(game, -1, old, true, 1, true, cs, ss);
            for (const time of [1.12, 1.35, 2]) compare(model, time);
        }
    }
});
