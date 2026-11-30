import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gameRecords } from '../src/game-catalog';
import { gameFromKifu } from '../src/engine';
import { serializeSGF, validateRecord } from '../src/record-io';

test('curated catalog: all sizes, unique local files and complete legal replays', () => {
  assert.equal(new Set(gameRecords.map(r => r.file)).size, 16);
  assert.deepEqual([9,13,19].map(n => gameRecords.filter(r => r.n === n).length), [4,4,8]);
  const counts = [175,264,266,43,42,63,66,106,104,128,89,186,211,176,180,280];
  gameRecords.forEach((record, index) => {
    const kifu = validateRecord(readFileSync(new URL(`../public/games/${record.file}.sgf`, import.meta.url), 'utf8'));
    assert.equal(kifu.n, record.n, record.file);
    assert.equal(kifu.moves.length, counts[index], record.file);
    for (const key of ['PB','PW','DT','RE']) assert.ok(kifu.root[key]?.[0], `${record.file}: ${key}`);
    assert.match(record.source, /^https:\/\//);
    const game = gameFromKifu(kifu), initial = game.board.slice();
    for (const move of kifu.moves) assert.equal(game.play(move.i, move.color), null);
    const exported = validateRecord(serializeSGF(game, kifu.root));
    assert.deepEqual(exported.moves, kifu.moves);
    for (const _move of kifu.moves) game.undo();
    assert.deepEqual(game.board, initial);
  });
});
