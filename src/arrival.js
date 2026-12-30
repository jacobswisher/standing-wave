import { Scene } from 'three';
import { addUp } from './later.js';
import { mishap } from './steady.js';

// You need not wait for all of the world. Land, sea and sky are there first. Everything else comes in as soon as the
// graphics card is ready to draw it, while the world still rises out of the dark.

const SHARE = 0.25;               // of the time of a frame, for sums that can wait

/**
 * `parties`: what comes in, the most important first: [who, the meshes that show it, what else is drawn for it].
 * `compile` has the graphics card make the programs for a mesh, and promises them. `lets(who)`: whether they may come in; it
 * is asked just before they do.
 */
export function makeArrival(renderer, scene, camera, compile, parties, lets) {
  const waiting = [...parties], here = new Set(), aside = new Scene();
  let frames = 0, over = false, asked = false, next = null; // the one whose programs are there

  /** One after the other, and none before the first picture, so that they are never long in its way. */
  function ask() {
    asked = true;
    const [party] = waiting, [, meshes, more = []] = party;
    Promise.all([...meshes, ...more].map(compile)).then(() => { next = party; });
  }

  /** Draws one triangle of everything that belongs to them, also of what does not show yet. The frame wipes it away. */
  function introduce(meshes) {
    const were = [];
    if (!meshes.length) return;
    aside.add(...meshes);
    aside.traverse((one) => were.push([one, one.visible, one.frustumCulled, one.geometry, one.geometry?.drawRange.count, one.geometry?.instanceCount]));
    for (const [one, , , geometry] of were) {
      one.visible = true;
      one.frustumCulled = false;  // wherever it may be
      if (!geometry) continue;
      geometry.drawRange.count = 3;
      if (geometry.isInstancedBufferGeometry) geometry.instanceCount = 1;
    }
    renderer.render(aside, camera);
    for (const [one, visible, culled, geometry, count, many] of were) {
      one.visible = visible;
      one.frustumCulled = culled;
      if (!geometry) continue;
      geometry.drawRange.count = count;
      if (geometry.isInstancedBufferGeometry) geometry.instanceCount = many;
    }
  }

  return {
    here,

    /** Has one of those who are there do something. Should it fail, it goes, and the world without it. */
    has(who, act) {
      if (!here.has(who)) return;
      try { act(); } catch (error) {
        here.delete(who);
        scene.remove(...parties.find(([one]) => one === who)[1]);
        mishap(error);
      }
    },

    /**
     * Before every frame: lets in the next one if it is ready. What is drawn for the first time takes a moment, so
     * that happens now, not when it first shows. `passed`: s since the last frame. Tells, once, that all is done.
     */
    step(passed) {
      const before = over;
      if (next) {
        const [who, meshes] = next;
        if (lets(who)) {
          introduce(meshes);
          if (meshes.length) scene.add(...meshes);
          here.add(who);
        }
        waiting.shift();
        next = null;
        asked = false;
      } else if (!waiting.length && !addUp(SHARE * Math.min(0.2, passed))) over = true;
      if (frames++ && waiting.length && !asked) ask();
      return over && !before;
    },
  };
}
