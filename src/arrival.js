import { HalfFloatType, Mesh, Points, Scene, WebGLRenderTarget } from 'three';
import { addUp } from './later.js';
import { floats } from './shade.js';
import { mishap } from './steady.js';

// You need not wait for all of the world. Land, sea and sky are there first. Everything else comes in as soon as the
// graphics card is ready to draw it, while the world still rises out of the dark.
//
// And ready it is no sooner than when it has done so once. Many a card puts off a good part of the work until then, and does it
// again for every kind of picture: the screen, the mirror of the water, a map of shadows. That may take it a second or
// more, for which nobody should have to stop in the middle of a walk. So before somebody comes in, each of their
// programs draws a single triangle into every kind of picture where they will ever be seen.

const SHARE = 0.25;               // of the time of a frame, for sums that can wait
const AT_ONCE = 40000;            // letters: so much of their programs is tried in a frame, or one that is longer
const PATIENCE = 90;              // frames, in case a card never tells that it is done

/**
 * `parties`: what comes in, the most important first: [who, the meshes that show it, what else is drawn for it], the last as
 * pairs of a mesh and the kind of picture it is drawn into. `kinds(mesh)` tells all of those for the others: null is the screen,
 * anything else what a WebGLRenderTarget is made with. `compile` has the graphics card make the programs for a mesh, and promises
 * them. `lets(who)`: whether they may come in. It is asked in every frame in which the card is busy with them.
 */
export function makeArrival(renderer, scene, camera, compile, parties, kinds, lets) {
  const waiting = [...parties], here = new Set(), fine = floats(renderer);
  const aside = new Scene(), solid = new Mesh(), loose = new Points(), sheets = new Map(), known = new Set(); // what the graphics card has drawn
  let frames = 0, over = false, asked = false, tries = null; // what those whose turn it is have to draw yet
  let came = false, seal = null, waits = 0;                  // whether they are in; what tells when the card has drawn them; and for how long it has been waited for
  aside.add(solid, loose);
  aside.children.forEach((one) => { one.frustumCulled = false; }); // wherever it may be

  /** All that they have to draw, but for what differs in nothing that matters to a graphics card from something it knows. */
  function trials([, meshes, more = []]) {
    const all = [];
    for (const [mesh, into] of [...meshes.map((mesh) => [mesh, kinds(mesh)]), ...more.map(([mesh, kind]) => [mesh, [kind]])]) {
      mesh.traverse(({ geometry, material, isPoints = false }) => {
        if (!geometry) return;
        const { currentProgram: program } = renderer.properties.get(material), { blending, blendEquation, depthWrite } = material;
        for (const kind of into) {
          const what = JSON.stringify([kind, program?.id ?? material.uuid, isPoints, blending, blendEquation, depthWrite, Object.keys(geometry.attributes).sort()]);
          if (known.has(what) || (kind?.type === HalfFloatType && !fine)) continue; // (not every card can draw into such a one)
          known.add(what);
          all.push({ geometry, material, isPoints, kind });
        }
      });
    }
    return all;
  }

  /** Draws one triangle of it, or three points. (What that leaves on the screen, the frame wipes away.) Returns how long its program is. */
  function introduce({ geometry, material, isPoints, kind }) {
    const { drawRange, instanceCount } = geometry, { count } = drawRange, name = JSON.stringify(kind);
    if (kind && !sheets.has(name)) sheets.set(name, new WebGLRenderTarget(4, 4, kind));
    Object.assign(isPoints ? loose : solid, { geometry, material });
    loose.visible = isPoints;
    solid.visible = !isPoints;
    drawRange.count = 3;
    if (geometry.isInstancedBufferGeometry) geometry.instanceCount = 1;
    renderer.setRenderTarget(sheets.get(name) ?? null);
    renderer.render(aside, camera);
    renderer.setRenderTarget(null);
    drawRange.count = count;
    if (geometry.isInstancedBufferGeometry) geometry.instanceCount = instanceCount;
    return material.vertexShader.length + material.fragmentShader.length;
  }

  function ask(party) {
    const [, meshes, more = []] = party;
    asked = true;
    Promise.all([...meshes, ...more.map(([mesh]) => mesh)].map(compile)).then(() => { if (waiting[0] === party) tries = trials(party); });
  }

  /** Whether the card is done with all that it has been given. (It cannot tell before the next frame.) */
  function settled() {
    const gl = renderer.getContext();
    seal ??= gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (++waits < PATIENCE && gl.getSyncParameter(seal, gl.SYNC_STATUS) !== gl.SIGNALED) return false;
    gl.deleteSync(seal);
    seal = null;
    return true;
  }

  /** It is the next one's turn. */
  function next() {
    waiting.shift();
    asked = came = false;
    tries = null;
    waits = 0;
    if (waiting.length) return;
    for (const sheet of sheets.values()) sheet.dispose();
    sheets.clear();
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
     * Before every frame but the first: goes on with whoever's turn it is, one after the other, so that they are never
     * long in the way of the picture. `passed`: s since the last frame. Tells, once, that all is done.
     */
    step(passed) {
      if (!frames++) return false;
      if (!waiting.length) {
        const before = over, left = addUp(SHARE * Math.min(0.2, passed));
        over ||= !left;
        return over && !before;
      }
      const [party] = waiting, [who, meshes] = party;
      if (!lets(who)) next();
      else if (came) { if (settled()) next(); } // nobody else before it has really drawn them: if it cannot, it is known who it was
      else if (!asked) ask(party);
      else if (tries) {
        for (let left = AT_ONCE; tries.length && left > 0;) left -= introduce(tries.shift());
        if (tries.length) return false;
        if (meshes.length) scene.add(...meshes);
        here.add(who);
        came = true;
      }
      return false;
    },
  };
}
