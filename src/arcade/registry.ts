import { lazy, type ComponentType, type LazyExoticComponent } from 'react';
import type { LucideIcon } from 'lucide-react';
import type { ArcadeGameId } from './catalog';
import { ARCADE_GAME_ICONS } from './icons';
import type { ArcadeGameProps } from './types';

export interface ArcadeGameEntry {
  id: ArcadeGameId;
  icon: LucideIcon;
  /** The game draws its scene to the edges of the play area. */
  edge: boolean;
  /** Each game is its own chunk, loaded only when a visitor picks it. */
  component: LazyExoticComponent<ComponentType<ArcadeGameProps>>;
}

const entry = (
  id: ArcadeGameId,
  load: () => Promise<{ default: ComponentType<ArcadeGameProps> }>,
  edge = false
): ArcadeGameEntry => ({ id, icon: ARCADE_GAME_ICONS[id], edge, component: lazy(load) });

export const ARCADE_REGISTRY: Record<ArcadeGameId, ArcadeGameEntry> = {
  'packet-runner': entry('packet-runner', () => import('./games/packet-runner'), true),
  'firewall-defender': entry('firewall-defender', () => import('./games/firewall-defender'), true),
  techle: entry('techle', () => import('./games/techle')),
  'terminal-ctf': entry('terminal-ctf', () => import('./games/terminal-ctf')),
  'oncall-hero': entry('oncall-hero', () => import('./games/oncall-hero')),
  'container-tetris': entry('container-tetris', () => import('./games/container-tetris')),
  'phish-or-legit': entry('phish-or-legit', () => import('./games/phish-or-legit')),
  'pipeline-snake': entry('pipeline-snake', () => import('./games/pipeline-snake'), true),
  'code-typer': entry('code-typer', () => import('./games/code-typer')),
  'scale-it': entry('scale-it', () => import('./games/scale-it')),
  'trace-hunt': entry('trace-hunt', () => import('./games/trace-hunt')),
  'query-lab': entry('query-lab', () => import('./games/query-lab')),
  'least-privilege': entry('least-privilege', () => import('./games/least-privilege')),
  'regex-relay': entry('regex-relay', () => import('./games/regex-relay')),
  'merge-conflict': entry('merge-conflict', () => import('./games/merge-conflict')),
  'recall-or-reject': entry('recall-or-reject', () => import('./games/recall-or-reject')),
};
