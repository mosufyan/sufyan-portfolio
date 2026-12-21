import { describe, expect, it } from 'vitest';
import { createRng } from '../../engine/input';
import {
  clearLines,
  collides,
  COLS,
  createTetris,
  drawBag,
  emptyBoard,
  ghostPiece,
  gravityInterval,
  hardDrop,
  isDanger,
  levelForLines,
  lockPiece,
  LOCK_DELAY_MS,
  movePiece,
  PIECE_KINDS,
  pieceCells,
  rotatePiece,
  ROWS,
  scoreForLines,
  softDrop,
  stepTetris,
  type ActivePiece,
  type Board,
  type TetrisState,
} from './logic';

/** Board with the bottom `rows` rows full except column `gap` (-1 = no gap). */
function stacked(rows: number, gap = -1): Board {
  const b = emptyBoard();
  for (let y = ROWS - rows; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (x !== gap) b[y][x] = 'O';
  return b;
}

const withPiece = (s: TetrisState, piece: ActivePiece, board = s.board): TetrisState => ({ ...s, piece, board });

describe('container tetris', () => {
  it('detects collisions with walls, floor, ceiling and locked pods', () => {
    const b = emptyBoard();
    expect(collides(b, { kind: 'O', rot: 0, x: 0, y: 0 })).toBe(false);
    expect(collides(b, { kind: 'O', rot: 0, x: -1, y: 0 })).toBe(true);
    expect(collides(b, { kind: 'O', rot: 0, x: COLS - 1, y: 0 })).toBe(true);
    expect(collides(b, { kind: 'O', rot: 0, x: 0, y: ROWS - 1 })).toBe(true);
    expect(collides(b, { kind: 'O', rot: 0, x: 0, y: -1 })).toBe(true);
    b[5][3] = 'T';
    expect(collides(b, { kind: 'O', rot: 0, x: 2, y: 4 })).toBe(true);
    expect(collides(b, { kind: 'O', rot: 0, x: 4, y: 4 })).toBe(false);
  });

  it('moves sideways but never through a wall', () => {
    let s = withPiece(createTetris({ seed: 1 }), { kind: 'O', rot: 0, x: 0, y: 3 });
    s = movePiece(s, -1);
    expect(s.piece.x).toBe(0);
    s = movePiece(s, 1);
    expect(s.piece.x).toBe(1);
  });

  it('rotates clockwise and counter-clockwise back to the start', () => {
    const s = withPiece(createTetris({ seed: 2 }), { kind: 'T', rot: 0, x: 5, y: 5 });
    const cw = rotatePiece(s, 1);
    expect(cw.piece.rot).toBe(1);
    expect(rotatePiece(cw, -1).piece).toEqual(s.piece);
    expect(rotatePiece(rotatePiece(rotatePiece(cw, 1), 1), 1).piece.rot).toBe(0);
  });

  it('kicks off the walls when a rotation would poke through them', () => {
    // Vertical I in the rightmost column: turning flat needs to slide left.
    const right = withPiece(createTetris({ seed: 3 }), { kind: 'I', rot: 1, x: COLS - 3, y: 5 });
    expect(pieceCells(right.piece).every((c) => c.x === COLS - 1)).toBe(true);
    const r = rotatePiece(right, 1);
    expect(r.piece.rot).toBe(2);
    expect(r.piece.x).toBeLessThan(right.piece.x);
    expect(collides(r.board, r.piece)).toBe(false);
    // Vertical I hugging the left wall kicks right.
    const left = withPiece(createTetris({ seed: 3 }), { kind: 'I', rot: 1, x: -2, y: 5 });
    expect(collides(left.board, left.piece)).toBe(false);
    const l = rotatePiece(left, -1);
    expect(l.piece.rot).toBe(0);
    expect(l.piece.x).toBeGreaterThan(left.piece.x);
    expect(collides(l.board, l.piece)).toBe(false);
  });

  it('refuses a rotation when no kick fits', () => {
    const b = emptyBoard();
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (x !== 5) b[y][x] = 'O';
    const s = withPiece(createTetris({ seed: 4 }), { kind: 'I', rot: 1, x: 3, y: 5 }, b);
    expect(collides(b, s.piece)).toBe(false);
    expect(rotatePiece(s, 1)).toBe(s);
  });

  it('clears full rows, drops the rest and scores 100/300/500/800 × level', () => {
    const b = stacked(2);
    b[ROWS - 3][0] = 'J';
    const { board, rows } = clearLines(b);
    expect(rows).toEqual([ROWS - 2, ROWS - 1]);
    expect(board[ROWS - 1][0]).toBe('J');
    expect(board[ROWS - 2].every((c) => c === null)).toBe(true);
    expect([1, 2, 3, 4].map((n) => scoreForLines(n, 1))).toEqual([100, 300, 500, 800]);
    expect(scoreForLines(4, 3)).toBe(2400);

    // A vertical I into a 4-row well: a tetris worth 800 at level 1.
    const s = withPiece(createTetris({ seed: 5 }), { kind: 'I', rot: 1, x: -2, y: ROWS - 4 }, stacked(4, 0));
    const after = lockPiece(s);
    expect(after.lines).toBe(4);
    expect(after.score).toBe(800);
    expect(after.lastClear).toMatchObject({ lines: 4, points: 800 });
    expect(after.board.every((row) => row.every((c) => c === null))).toBe(true);
  });

  it('levels up every 10 lines, multiplies scores and speeds up gravity', () => {
    expect([0, 9, 10, 19, 20, 45].map(levelForLines)).toEqual([1, 1, 2, 2, 3, 5]);
    const s = { ...withPiece(createTetris({ seed: 6 }), { kind: 'I', rot: 0, x: 0, y: ROWS - 2 }, stacked(1, -1)), lines: 9 };
    const filled = s.board.map((row) => [...row]);
    for (let x = 0; x < 4; x++) filled[ROWS - 1][x] = null;
    const after = lockPiece({ ...s, piece: { kind: 'I', rot: 0, x: 0, y: ROWS - 2 }, board: filled });
    expect(after.lines).toBe(10);
    expect(after.level).toBe(2);
    expect(after.score).toBe(100);
    expect(gravityInterval(5)).toBeLessThan(gravityInterval(1));
    expect(gravityInterval(40)).toBe(70);
    expect(gravityInterval(40, true)).toBe(180);
    expect(gravityInterval(3, true)).toBeGreaterThan(gravityInterval(3));
  });

  it('deals each piece exactly once per 7-bag, reproducibly', () => {
    const rng = createRng(7);
    for (let i = 0; i < 5; i++) expect([...drawBag(rng)].sort()).toEqual([...PIECE_KINDS].sort());
    const a = createTetris({ seed: 11 });
    const b = createTetris({ seed: 11 });
    expect(a.queue).toEqual(b.queue);
    const firstBag = [a.piece.kind, ...a.queue.slice(0, 6)];
    expect([...firstBag].sort()).toEqual([...PIECE_KINDS].sort());
    let s = a;
    const dealt: string[] = [];
    for (let i = 0; i < 14; i++) {
      dealt.push(s.piece.kind);
      s = hardDrop({ ...s, board: emptyBoard() });
    }
    expect([...dealt.slice(7)].sort()).toEqual([...PIECE_KINDS].sort());
  });

  it('scores +1 per soft-dropped row and +2 per hard-dropped row', () => {
    const s = withPiece(createTetris({ seed: 8 }), { kind: 'O', rot: 0, x: 0, y: 0 });
    expect(softDrop(s).score).toBe(1);
    expect(softDrop(s).piece.y).toBe(1);
    const dropped = hardDrop(s);
    const distance = ROWS - 2;
    expect(dropped.score).toBe(distance * 2);
    expect(dropped.board[ROWS - 1][0]).toBe('O');
    expect(dropped.board[ROWS - 2][1]).toBe('O');
    const grounded = withPiece(s, { kind: 'O', rot: 0, x: 0, y: ROWS - 2 });
    expect(softDrop(grounded)).toBe(grounded);
  });

  it('places the ghost on top of the stack', () => {
    const b = stacked(3);
    const ghost = ghostPiece(b, { kind: 'T', rot: 0, x: 4, y: 0 });
    expect(ghost.y).toBe(ROWS - 3 - 2);
    expect(Math.max(...pieceCells(ghost).map((c) => c.y))).toBe(ROWS - 4);
    expect(collides(b, ghost)).toBe(false);
  });

  it('applies gravity and locks after the lock delay', () => {
    let s = withPiece(createTetris({ seed: 9 }), { kind: 'O', rot: 0, x: 0, y: 0 });
    s = stepTetris(s, gravityInterval(1) + 1);
    expect(s.piece.y).toBe(1);
    s = withPiece(s, { kind: 'O', rot: 0, x: 0, y: ROWS - 2 });
    s = stepTetris(s, LOCK_DELAY_MS - 50);
    expect(s.board[ROWS - 1][0]).toBeNull();
    s = stepTetris(s, 60);
    expect(s.board[ROWS - 1][0]).toBe('O');
  });

  it('ends the game when a new pod cannot be scheduled', () => {
    const b = stacked(ROWS - 1, 0);
    expect(createTetris({ seed: 10, board: b }).over).toBe(true);
    const s = withPiece(createTetris({ seed: 10 }), { kind: 'O', rot: 0, x: 4, y: 0 }, stacked(ROWS - 2, 0));
    const after = hardDrop(s);
    expect(after.over).toBe(true);
    expect(stepTetris(after, 1000)).toBe(after);
    expect(movePiece(after, 1)).toBe(after);
  });

  it('warns when the stack reaches 75% of the board', () => {
    expect(isDanger(stacked(14, 0))).toBe(false);
    expect(isDanger(stacked(15, 0))).toBe(true);
  });
});
