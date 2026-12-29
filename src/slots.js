import { DynamicDrawUsage, InstancedInterleavedBuffer, InterleavedBufferAttribute } from 'three';

/**
 * What is different about each of up to `most` copies of a shape, all in one buffer: `sizes` names it, and tells how
 * many numbers it is. `geometries`: one, or several that show the same things.
 */
export function makeSlots(geometries, most, sizes) {
  const wide = Object.values(sizes).reduce((sum, size) => sum + size), slots = {};
  const data = new InstancedInterleavedBuffer(new Float32Array(most * wide), wide).setUsage(DynamicDrawUsage);
  let at = 0;
  for (const [name, size] of Object.entries(sizes)) {
    slots[name] = new InterleavedBufferAttribute(data, size, at);
    for (const geometry of [geometries].flat()) geometry.setAttribute(name, slots[name]);
    at += size;
  }
  return slots;
}

/** Hands the first `count` copies to the graphics card, not all there is room for. */
export function send(slots, count) {
  const [{ data }] = Object.values(slots);
  data.clearUpdateRanges();
  data.addUpdateRange(0, Math.max(1, count) * data.stride); // none would mean all
  data.needsUpdate = true;
}
