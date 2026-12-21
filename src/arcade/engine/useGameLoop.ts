import { useEffect, useRef } from 'react';
import { useCanvasText } from './canvasText';

export const STEP_MS = 1000 / 60;
/** A long frame (tab switch, debugger) is not replayed as hundreds of steps. */
const MAX_FRAME_MS = 250;

interface LoopCallbacks {
  /** Advance the game by exactly STEP_MS. */
  update: (dtMs: number) => void;
  /** Draw the current state. */
  render: () => void;
}

/**
 * Fixed-timestep loop on requestAnimationFrame. Stops completely while `running` is false, so a
 * paused or closed game costs nothing. Callbacks are read through a ref, so they may change freely.
 */
export function useGameLoop(running: boolean, callbacks: LoopCallbacks): void {
  const ref = useRef(callbacks);
  ref.current = callbacks;
  useCanvasText();

  useEffect(() => {
    if (!running) {
      ref.current.render();
      return;
    }
    let frame = 0;
    let last = performance.now();
    let acc = 0;
    const tick = (now: number) => {
      acc += Math.min(MAX_FRAME_MS, now - last);
      last = now;
      while (acc >= STEP_MS) {
        ref.current.update(STEP_MS);
        acc -= STEP_MS;
      }
      ref.current.render();
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [running]);
}
