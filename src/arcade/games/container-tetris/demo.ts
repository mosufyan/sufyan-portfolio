import { clearLines, COLS, collides, ghostPiece, pieceCells, ROWS, type ActivePiece, type Board } from './logic';

/** Lower is better: short, flat stacks without covered gaps. */
function cost(board: Board): number {
  let total = 0;
  let last = -1;
  for (let x = 0; x < COLS; x++) {
    let top = 0;
    while (top < ROWS && !board[top][x]) top += 1;
    const height = ROWS - top;
    for (let y = top; y < ROWS; y++) if (!board[y][x]) total += 8;
    total += height * 0.5 + (last < 0 ? 0 : Math.abs(height - last));
    last = height;
  }
  return total;
}

/** Autopilot for the picker preview: the turn and column that leave the tidiest stack. */
export function demoTarget(board: Board, piece: ActivePiece): { rot: number; x: number } {
  let best = { rot: piece.rot, x: piece.x };
  let lowest = Infinity;
  for (let rot = 0; rot < 4; rot++) {
    for (let x = -2; x < COLS; x++) {
      const from = { ...piece, rot, x };
      if (collides(board, from)) continue;
      const placed = board.map((row) => [...row]);
      for (const c of pieceCells(ghostPiece(board, from))) placed[c.y][c.x] = piece.kind;
      const cleared = clearLines(placed);
      const score = cost(cleared.board) - cleared.rows.length * 12;
      if (score < lowest) {
        lowest = score;
        best = { rot, x };
      }
    }
  }
  return best;
}
