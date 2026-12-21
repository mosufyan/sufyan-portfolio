import { describe, expect, it } from 'vitest';
import {
  COLS,
  createSnake,
  distance,
  levelFor,
  MAX_SPEED,
  MAX_SPEED_REDUCED,
  moveSnake,
  OBSTACLE_MIN_DISTANCE,
  queueTurn,
  ROWS,
  spawnCommit,
  spawnObstacle,
  speedFor,
  START_LENGTH,
  stepSnake,
  type SnakeState,
} from './logic';

/** A run with the commit parked in a far corner so it never gets eaten by accident. */
const fresh = (seed = 1): SnakeState => ({ ...createSnake({ seed }), food: { x: 0, y: 0, label: 'docs: readme' } });
const moves = (s: SnakeState, n: number) => {
  let next = s;
  for (let i = 0; i < n; i++) next = moveSnake(next);
  return next;
};

describe('pipeline snake', () => {
  it('starts length 4 heading right and moves one cell per move', () => {
    const s = fresh();
    expect(s.snake).toHaveLength(START_LENGTH);
    expect(s.dir).toBe('right');
    const head = s.snake[0];
    const next = moveSnake(s);
    expect(next.snake[0]).toEqual({ x: head.x + 1, y: head.y });
    expect(next.snake).toHaveLength(START_LENGTH);
    expect(next.snake[1]).toEqual(head);
  });

  it('moves on a fixed tick: 7 moves per second at the start', () => {
    const s = fresh();
    let next = s;
    for (let t = 0; t < 60; t++) next = stepSnake(next, 1000 / 60);
    expect(next.moves).toBe(7);
    expect(next.snake[0].x).toBe(s.snake[0].x + 7);
  });

  it('grows, counts the commit and scores 10 × speed level on eating', () => {
    const s = fresh();
    const head = s.snake[0];
    const ate = moveSnake({ ...s, food: { x: head.x + 1, y: head.y, label: 'feat: login' } });
    expect(ate.snake).toHaveLength(START_LENGTH + 1);
    expect(ate.commits).toBe(1);
    expect(ate.score).toBe(10);
    expect(ate.food).not.toBeNull();
    expect(ate.food?.label).not.toBe('feat: login');

    const later = moveSnake({ ...s, commits: 10, food: { x: head.x + 1, y: head.y, label: 'fix: null check' } });
    expect(later.score).toBe(30);
  });

  it('ends the run on hitting a wall', () => {
    const s = moves(fresh(), COLS);
    expect(s.over).toBe(true);
    expect(s.cause).toBe('wall');
    expect(moveSnake(s)).toBe(s);
  });

  it('ends the run on hitting itself', () => {
    const s: SnakeState = {
      ...fresh(),
      snake: [
        { x: 5, y: 5 },
        { x: 4, y: 5 },
        { x: 4, y: 6 },
        { x: 5, y: 6 },
        { x: 6, y: 6 },
      ],
      dir: 'right',
    };
    const turned = queueTurn(s, 'down');
    const hit = moveSnake(turned);
    expect(hit.over).toBe(true);
    expect(hit.cause).toBe('self');
  });

  it('may move into the cell the tail is leaving', () => {
    const s: SnakeState = {
      ...fresh(),
      snake: [
        { x: 5, y: 5 },
        { x: 4, y: 5 },
        { x: 4, y: 6 },
        { x: 5, y: 6 },
      ],
      dir: 'right',
    };
    expect(moveSnake(queueTurn(s, 'down')).over).toBe(false);
  });

  it('ends the run on hitting a failing test', () => {
    const s = fresh();
    const head = s.snake[0];
    const hit = moves({ ...s, obstacles: [{ x: head.x + 2, y: head.y }] }, 2);
    expect(hit.over).toBe(true);
    expect(hit.cause).toBe('test');
  });

  it('ignores 180° reversals and repeated directions', () => {
    const s = fresh();
    expect(queueTurn(s, 'left')).toBe(s);
    expect(queueTurn(s, 'right')).toBe(s);
    const up = queueTurn(s, 'up');
    expect(queueTurn(up, 'down')).toBe(up);
    expect(moveSnake(queueTurn(s, 'left')).over).toBe(false);
  });

  it('buffers up to two turns and applies one per move', () => {
    const s = fresh();
    const head = s.snake[0];
    let q = queueTurn(s, 'up');
    q = queueTurn(q, 'left');
    expect(q.queue).toEqual(['up', 'left']);
    expect(queueTurn(q, 'down')).toBe(q);
    const one = moveSnake(q);
    expect(one.dir).toBe('up');
    expect(one.snake[0]).toEqual({ x: head.x, y: head.y - 1 });
    const two = moveSnake(one);
    expect(two.dir).toBe('left');
    expect(two.snake[0]).toEqual({ x: head.x - 1, y: head.y - 1 });
    expect(two.queue).toEqual([]);
  });

  it('never spawns a commit on the snake or a failing test', () => {
    const base = createSnake({ seed: 7 });
    // Fill every row except the last with obstacles; leave a few cells free.
    const obstacles = [];
    for (let y = 0; y < ROWS - 1; y++) for (let x = 0; x < COLS; x++) obstacles.push({ x, y });
    const snake = [
      { x: 3, y: ROWS - 1 },
      { x: 2, y: ROWS - 1 },
      { x: 1, y: ROWS - 1 },
      { x: 0, y: ROWS - 1 },
    ];
    const s: SnakeState = { ...base, snake, obstacles, food: null };
    for (let i = 0; i < 200; i++) {
      const c = spawnCommit(s);
      expect(c).not.toBeNull();
      expect(c?.y).toBe(ROWS - 1);
      expect(c?.x).toBeGreaterThanOrEqual(4);
    }
    const full = { ...s, obstacles: [...obstacles, ...Array.from({ length: COLS - 4 }, (_, i) => ({ x: i + 4, y: ROWS - 1 }))] };
    expect(spawnCommit(full)).toBeNull();
  });

  it('spawns a failing test every 5 commits, at least 4 cells from the head', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const s = { ...createSnake({ seed }), commits: 4 };
      const head = s.snake[0];
      const ate = moveSnake({ ...s, food: { x: head.x + 1, y: head.y, label: 'perf: cache' } });
      expect(ate.obstacles).toHaveLength(1);
      const o = ate.obstacles[0];
      expect(distance(o, ate.snake[0])).toBeGreaterThanOrEqual(OBSTACLE_MIN_DISTANCE);
      expect(ate.snake.some((c) => c.x === o.x && c.y === o.y)).toBe(false);
      expect(ate.food && ate.food.x === o.x && ate.food.y === o.y).toBeFalsy();
      const c = spawnObstacle(ate);
      expect(c && distance(c, ate.snake[0])).toBeGreaterThanOrEqual(OBSTACLE_MIN_DISTANCE);
    }
    const s = fresh();
    const head = s.snake[0];
    const notYet = moveSnake({ ...s, commits: 1, food: { x: head.x + 1, y: head.y, label: 'ci: cache npm' } });
    expect(notYet.obstacles).toHaveLength(0);
  });

  it('speeds up 0.5 moves/sec every 5 commits and caps', () => {
    expect(speedFor(0)).toBe(7);
    expect(speedFor(4)).toBe(7);
    expect(speedFor(5)).toBe(7.5);
    expect(speedFor(23)).toBe(9);
    expect(speedFor(500)).toBe(MAX_SPEED);
    expect(speedFor(500, MAX_SPEED_REDUCED)).toBe(MAX_SPEED_REDUCED);
    expect(createSnake({ reducedMotion: true }).maxSpeed).toBe(MAX_SPEED_REDUCED);
    expect(levelFor(0)).toBe(1);
    expect(levelFor(5)).toBe(2);
    expect(levelFor(500)).toBe(15);
    expect(levelFor(500, MAX_SPEED_REDUCED)).toBe(7);
  });

  it('is reproducible for the same seed', () => {
    const a = createSnake({ seed: 99 });
    const b = createSnake({ seed: 99 });
    expect(a.food).toEqual(b.food);
  });
});
