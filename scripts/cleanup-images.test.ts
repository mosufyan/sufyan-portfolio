import { describe, expect, it } from 'vitest';
import { planCleanup } from './cleanup-images.mjs';

type Image = { version: string; createTime: string; metadata?: { mediaType?: string } };
const image = (day: number): Image => ({
  version: `sha256:${day}`,
  createTime: `2026-12-${String(day).padStart(2, '0')}T00:00:00Z`,
});
const images = [2, 5, 1, 4, 3].map(image);
const ids = (list: Image[]) => list.map((i) => i.version.slice(7)).join();

describe('planCleanup', () => {
  it('keeps the newest images and removes the rest', () => {
    const plan = planCleanup(images, ['sha256:5'], 3);
    expect(ids(plan.keep)).toBe('5,4,3');
    expect(ids(plan.remove.flat())).toBe('2,1');
  });

  it('keeps the live image even when it is old, as after a rollback', () => {
    const plan = planCleanup(images, ['sha256:1'], 2);
    expect(ids(plan.keep)).toBe('5,4,1');
    expect(ids(plan.remove.flat())).toBe('3,2');
  });

  it('stops when the live image is unknown or missing', () => {
    expect(() => planCleanup(images, [], 3)).toThrow(/which image is live/);
    expect(() => planCleanup(images, ['sha256:9'], 3)).toThrow(/not in the list/);
  });

  it('keeps or removes a multi-part release as one, index first', () => {
    const mediaType = 'application/vnd.oci.image.index.v1+json';
    const set = [3, 6, 9].flatMap((day) => [{ ...image(day), metadata: { mediaType } }, image(day - 1), image(day - 2)]);
    const parts = new Map([3, 6, 9].map((day) => [`sha256:${day}`, [`sha256:${day - 1}`, `sha256:${day - 2}`]]));
    const plan = planCleanup(set, ['sha256:9'], 2, parts);
    expect(ids(plan.keep)).toBe('9,8,7,6,5,4');
    expect(plan.remove.map(ids)).toEqual(['3', '2,1']);
    // Live recorded as a part of the oldest set: the whole set stays.
    expect(planCleanup(set, ['sha256:2'], 2, parts).remove.flat()).toEqual([]);
    expect(() => planCleanup(set, ['sha256:9'], 2)).toThrow(/Could not read the parts/);
  });

  it('stops on unsafe settings', () => {
    expect(() => planCleanup(images, ['sha256:5'], 0)).toThrow(/KEEP_IMAGES/);
    expect(() => planCleanup(images, ['sha256:5'], NaN)).toThrow(/KEEP_IMAGES/);
  });
});
