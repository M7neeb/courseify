import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { soundFor, track, type Tracked } from './pieceTrack.ts';

function placement(fen: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const row of new Chess(fen).board()) for (const sq of row) if (sq) out.set(sq.square, sq.color + sq.type);
  return out;
}

function counter() {
  let n = 0;
  return () => ++n;
}

function byId(list: Tracked[]): Map<number, string> {
  return new Map(list.map((p) => [p.id, p.square]));
}

const START = new Chess().fen();

test('the first position gives every piece an id; nothing moves', () => {
  const r = track([], placement(START), counter());
  assert.equal(r.pieces.length, 32);
  assert.equal(r.gone.length, 0);
  assert.equal(r.moved.size, 0);
  assert.deepEqual(r.pieces.map((p) => p.id), [...r.pieces.map((p) => p.id)].sort((a, b) => a - b));
});

test('a move keeps the piece id and marks only it as moved', () => {
  const next = counter();
  const a = track([], placement(START), next);
  const g = new Chess();
  g.move('e4');
  const b = track(a.pieces, placement(g.fen()), next);
  const pawn = a.pieces.find((p) => p.square === 'e2')!;
  assert.equal(byId(b.pieces).get(pawn.id), 'e4');
  assert.deepEqual([...b.moved], [pawn.id]);
  assert.equal(b.gone.length, 0);
  assert.equal(b.pieces.length, 32);
});

test('castling moves king and rook, both keep their ids', () => {
  const next = counter();
  const g = new Chess('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
  const a = track([], placement(g.fen()), next);
  g.move('O-O');
  const b = track(a.pieces, placement(g.fen()), next);
  const king = a.pieces.find((p) => p.square === 'e1')!;
  const rook = a.pieces.find((p) => p.square === 'h1')!;
  assert.equal(byId(b.pieces).get(king.id), 'g1');
  assert.equal(byId(b.pieces).get(rook.id), 'f1');
  assert.equal(byId(b.pieces).get(a.pieces.find((p) => p.square === 'a1')!.id), 'a1', 'the other rook stays');
  assert.equal(b.moved.size, 2);
});

test('a capture removes the taken piece and slides the taker', () => {
  const next = counter();
  const g = new Chess();
  for (const m of ['e4', 'd5']) g.move(m);
  const a = track([], placement(g.fen()), next);
  g.move('exd5');
  const b = track(a.pieces, placement(g.fen()), next);
  const taker = a.pieces.find((p) => p.square === 'e4')!;
  const taken = a.pieces.find((p) => p.square === 'd5')!;
  assert.equal(byId(b.pieces).get(taker.id), 'd5');
  assert.deepEqual(b.gone.map((p) => p.id), [taken.id]);
});

test('en passant removes the pawn beside, not on, the target square', () => {
  const next = counter();
  const g = new Chess('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1');
  const a = track([], placement(g.fen()), next);
  g.move('exd6');
  const b = track(a.pieces, placement(g.fen()), next);
  assert.equal(b.gone[0]?.square, 'd5');
  assert.equal(byId(b.pieces).get(a.pieces.find((p) => p.square === 'e5')!.id), 'd6');
});

test('a promotion turns the pawn into the new piece with the same id, and back again', () => {
  const next = counter();
  const g = new Chess('8/4P3/8/8/8/8/k7/4K3 w - - 0 1');
  const a = track([], placement(g.fen()), next);
  const pawn = a.pieces.find((p) => p.square === 'e7')!;
  g.move('e8=Q');
  const b = track(a.pieces, placement(g.fen()), next);
  const queen = b.pieces.find((p) => p.square === 'e8')!;
  assert.equal(queen.id, pawn.id);
  assert.equal(queen.piece, 'wq');
  g.undo();
  const c = track(b.pieces, placement(g.fen()), next);
  assert.equal(c.pieces.find((p) => p.square === 'e7')?.id, pawn.id);
});

test('stepping back brings a captured piece back as a new piece', () => {
  const next = counter();
  const g = new Chess();
  for (const m of ['e4', 'd5', 'exd5']) g.move(m);
  const a = track([], placement(g.fen()), next);
  g.undo();
  const b = track(a.pieces, placement(g.fen()), next);
  assert.equal(b.pieces.length, 32);
  const back = b.pieces.find((p) => p.square === 'd5')!;
  assert.ok(!a.pieces.some((p) => p.id === back.id), 'a fresh id');
  assert.equal(byId(b.pieces).get(a.pieces.find((p) => p.square === 'd5')!.id), 'e4', 'the taker goes home');
});

test('a jump over many moves sends every piece the short way and keeps ids ordered', () => {
  const next = counter();
  const a = track([], placement(START), next);
  const g = new Chess();
  for (const m of ['Nf3', 'Nf6', 'Nc3', 'Nc6', 'e4', 'e5']) g.move(m);
  const b = track(a.pieces, placement(g.fen()), next);
  const ids = byId(b.pieces);
  assert.equal(ids.get(a.pieces.find((p) => p.square === 'g1')!.id), 'f3');
  assert.equal(ids.get(a.pieces.find((p) => p.square === 'b1')!.id), 'c3');
  assert.equal(b.moved.size, 6);
  assert.deepEqual(b.pieces.map((p) => p.id), [...b.pieces.map((p) => p.id)].sort((x, y) => x - y));
});

test('the sound matches the move: move, capture, castle, check, promote; jumps stay quiet', () => {
  const step = (fen: string, san: string) => {
    const next = counter();
    const g = new Chess(fen);
    const a = track([], placement(g.fen()), next);
    g.move(san);
    return soundFor(track(a.pieces, placement(g.fen()), next), g.inCheck());
  };
  assert.equal(step(START, 'e4'), 'move');
  assert.equal(step('4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1', 'exd5'), 'capture');
  assert.equal(step('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1', 'O-O-O'), 'castle');
  assert.equal(step('4k3/8/8/8/8/8/8/R3K3 w - - 0 1', 'Ra8+'), 'check');
  assert.equal(step('8/4P3/8/8/8/8/k7/4K3 w - - 0 1', 'e8=N'), 'promote');
  assert.equal(step('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1', 'exd6'), 'capture');
  // Nothing changed, or a jump over many moves.
  const next = counter();
  const a = track([], placement(START), next);
  assert.equal(soundFor(track(a.pieces, placement(START), next), false), null);
  const g = new Chess();
  for (const m of ['e4', 'e5', 'Nf3', 'Nc6']) g.move(m);
  assert.equal(soundFor(track(a.pieces, placement(g.fen()), next), false), null);
  // Taking back a move and its reply moves two pieces of different sides: a plain move sound.
  const tb = new Chess();
  for (const m of ['e4', 'e5']) tb.move(m);
  const c = track([], placement(tb.fen()), next);
  tb.undo();
  tb.undo();
  assert.equal(soundFor(track(c.pieces, placement(tb.fen()), next), false), 'move');
  // Stepping back over a capture is a plain move sound (the taken piece comes back).
  const h = new Chess();
  for (const m of ['e4', 'd5', 'exd5']) h.move(m);
  const b = track([], placement(h.fen()), next);
  h.undo();
  assert.equal(soundFor(track(b.pieces, placement(h.fen()), next), false), 'move');
});
