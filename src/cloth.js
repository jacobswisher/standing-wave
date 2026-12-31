import { BufferAttribute, BufferGeometry, DoubleSide, Group, Matrix4, Mesh, Quaternion, ShaderMaterial, Vector3 } from 'three';
import { collection } from './buried.js';
import { lightGLSL } from './light.js';
import { GIFTS, typical } from './gifts.js';
import { cast } from './metal.js';
import { handSize, inHand, mix, over, turn } from './moves.js';
import { psiGLSL, TAU } from './psi.js';
import { lift } from './strewn.js';
import { water } from './water.js';
import { land, shared } from './world.js';

// What you kept, laid out on a cloth in the sand. There is a place on it for every kind of thing
// that is worth keeping. A ring is stitched around those still empty.

const AHEAD = 0.95, SLANT = 0.96;             // m from your feet to its middle; radians you look down
const ROOM = [0.93, 0.92];                     // how far it reaches at most from the middle of the window, to either side and up; below it are the words
const CELL = 0.118, HEM = 0.05;                // m: from place to place, beyond the outer ones
const MOST = 72;                               // places the shader can take
const NEAR = 0.085;                            // m, how near your eyes must come to a thing
const middle = { x: 0, y: 0 };                 // of the screen

function makeSheet() {
  const uniforms = {
    ...shared,
    uSize: { value: [1, 1] }, uOpen: { value: 0 },
    uPlace: { value: new Float32Array(MOST * 3) }, // across, back, size of the thing there (0: none)
    uPlaces: { value: 0 },
  };
  const across = 48, along = 96, grid = [], index = [];
  for (let i = 0; i <= along; i++) for (let j = 0; j <= across; j++) {
    grid.push(j / across, i / along);
    if (i < along && j < across) {
      const a = i * (across + 1) + j, b = a + across + 1;
      index.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('grid', new BufferAttribute(new Float32Array(grid), 2));
  geometry.setIndex(index);
  const mesh = new Mesh(geometry, new ShaderMaterial({
    side: DoubleSide, uniforms,
    vertexShader: /* glsl */ `
      ${psiGLSL}
      attribute vec2 grid;
      uniform vec2 uSize;
      uniform float uOpen;
      varying vec3 vPos, vNormal;
      varying vec2 vAt;
      void main() {
        // what is not unrolled yet is wound up: a circle, a little tighter with every turn
        float s = grid.y * uSize.y, front = uOpen * uSize.y, turned = max(0., s - front) / .02;
        float r = .02 / (1. + .015 * turned);
        vec2 wound = r * vec2(sin(turned), 1. - cos(turned));
        vAt = vec2((grid.x - .5) * uSize.x, (.5 - grid.y) * uSize.y);
        // and it never lies quite flat
        vec2 a = psi(.0022, 21. * vAt.x + 9. * vAt.y), b = psi(.0016, 13. * vAt.x - 31. * vAt.y + 2.);
        vec3 at = vec3(vAt.x, a.x + b.x + wound.y, .5 * uSize.y - min(s, front) - wound.x);
        vNormal = mat3(modelMatrix) * vec3(21. * a.y + 13. * b.y, cos(turned), sin(turned) + 9. * a.y - 31. * b.y);
        vec4 world = modelMatrix * vec4(at * uPsi, 1.);
        vPos = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */ `
      ${psiGLSL}${lightGLSL}
      uniform vec3 uEye, uLamp;
      uniform float uBeam, uFill;
      uniform vec2 uSize;
      uniform vec3 uPlace[${MOST}];
      uniform int uPlaces;
      varying vec3 vPos, vNormal;
      varying vec2 vAt;
      float thread(float off, float k) { return packet(6., cos(min(abs(off) * k, 3.14))); }
      void main() {
        vec3 n = normalize(vNormal);
        if (dot(n, vPos - uEye) > 0.) n = -n;
        vec2 dx = dFdx(vAt), dy = dFdy(vAt), hem = .5 * uSize - abs(vAt);
        float edge = min(hem.x, hem.y);

        // linen: threads over and under each other, blue ones along the hem
        float weave = wave(vAt, dx, dy, vec2(2100., 0.), .5, 0.).x + wave(vAt, dx, dy, vec2(0., 2100.), .5, 0.).x;
        float slub = psi(.5, 260. * vAt.x + 3. * sin(17. * vAt.y)).x + psi(.5, 233. * vAt.y + 3. * sin(19. * vAt.x)).x;
        float blue = thread(edge - .017, 620.) + .8 * thread(edge - .024, 1000.);

        float shade = 1.;
        for (int i = 0; i < uPlaces; i++) {
          vec2 d = vAt - uPlace[i].xy;
          float size = uPlace[i].z, r = length(d);
          if (size > 0.) {
            vec2 soft = (d + vec2(0., -.25 * size)) / (1.02 * size);
            shade *= 1. - .62 * exp(-dot(soft, soft) * dot(soft, soft));
          } else {                         // a stitched ring
            float stitch = .5 + .5 * psi(1., 18. * atan(d.y, d.x)).x;
            blue += .7 * thread(r - .034, 640.) * smoothstep(.3, .6, stitch);
          }
        }
        float facing = dot(n, uLamp), lit = max(0., facing) / (max(0., facing) + .2);
        vec3 linen = film(334. + 8. * slub, .47) * (.98 + .12 * weave + .05 * slub);
        vec3 light = mix(linen, film(640., .9) * .3, clamp(blue, 0., 1.)) * (uFill * (.3 + .3 * (.5 + .5 * facing)) + uBeam * .38 * lit + 1.2 * torch(vPos, n)) * shade;
        gl_FragColor = vec4(encode(light) + dither(gl_FragCoord.xy), 1.);
      }`,
  }));
  mesh.frustumCulled = false;
  return { mesh, uniforms };
}

/** Turns a thing so that it lies as it would on a table. */
function lay(mesh) {
  const [x, y, z] = mesh.span.toArray(), round = Math.abs(y - z) < 0.12 * y;
  const up = mesh.front !== undefined ? 'y' : round && x < 1.3 * y ? 'x' : z <= Math.min(x, y) ? 'z' : x <= y ? 'x' : 'y';
  if (up === 'x') mesh.face(new Vector3(0, 1, 0), new Vector3(0, 0, -1));
  else if (up === 'z') mesh.face(new Vector3(0.9, 0, -0.35), new Vector3(0.35, 0, -0.9));
  else mesh.face(new Vector3(0.9, 0, -0.35), new Vector3(0, 1, 0));
  return { x, y, z }[up];
}

export function makeCloth(camera, hud, sound) {
  const group = new Group(), { mesh: sheet, uniforms } = makeSheet();
  group.add(sheet);
  group.visible = false;
  const spot = { x: 0, z: 0 }, eye = new Vector3(), gaze = new Vector3(), basis = new Matrix4();
  const X = new Vector3(), Y = new Vector3(), Z = new Vector3();
  const face = new Quaternion(), hand = new Vector3(...inHand);
  let act = null, leaving = false, pressed = null, places = [], home = 0;

  /** Where a ray from your eye meets the cloth; x, y are −1..1 over the screen. */
  function meets({ x, y }) {
    eye.setFromMatrixPosition(camera.matrixWorld);
    gaze.set(x, y, 0.5).unproject(camera).sub(eye);
    group.worldToLocal(gaze.add(eye));
    group.worldToLocal(eye);
    gaze.sub(eye);
    return gaze.y < 0 ? { x: eye.x - eye.y * gaze.x / gaze.y, z: eye.z - eye.y * gaze.z / gaze.y } : { x: 9, z: 9 };
  }

  /** The place nearest to a point on the cloth, of those that you have something for. */
  const nearest = ({ x, z }) => places.filter(({ stories }) => stories.length)
    .map((place) => [Math.hypot(place.x - x, place.z - z), place])
    .reduce((best, one) => (one[0] < best[0] ? one : best), [NEAR, null])[1];

  /** Puts the cloth on the sand, however that slopes. */
  function settle(you) {
    const dx = spot.x - you.x, dz = spot.z - you.z, [height, gx, gz] = land.at(dx, dz);
    group.position.set(dx, height + 0.012, dz);
    Y.set(-gx, 1, -gz).normalize();
    X.set(Math.cos(home), 0, -Math.sin(home));
    Z.crossVectors(X, Y).normalize();
    X.crossVectors(Y, Z);
    group.quaternion.setFromRotationMatrix(basis.makeBasis(X, Y, Z));
    return water.at(dx, dz, height)[0] <= height; // unless the tide is coming in
  }

  /** How it has to be for all of it to be in view above the words, as near as can be: how far you kneel down and lean over, and how far down you look. */
  function views(you) {
    const [wide, long] = uniforms.uSize.value, tall = Math.tan(camera.fov * TAU / 720), across = tall * camera.aspect, low = hud.above, { position: at } = group;
    // each corner from its middle: how far ahead, to the right, and up
    const corners = [-1, 1].flatMap((i) => [-1, 1].map((j) => {
      const { x, y, z } = gaze.copy(X).multiplyScalar(i * wide / 2).addScaledVector(Z, j * long / 2);
      return [-x * Math.sin(home) - z * Math.cos(home), x * Math.cos(home) - z * Math.sin(home), y];
    }));
    const slant = Math.min(1.35, Math.max(0.55, SLANT - Math.atan2(-Z.y, Z.x * Math.sin(home) + Z.z * Math.cos(home)))), c = Math.cos(slant), s = Math.sin(slant); // it is seen as on level ground
    for (let away = 0.5; ; away *= 1.03) {
      /** Where the corners are on the screen if you look so far down: the farthest to a side, the lowest, the highest. */
      const seen = (down) => corners.reduce(([side, least, most], [ahead, right, up]) => {
        const far = ahead + away * c, high = up - away * s, depth = far * Math.cos(down) - high * Math.sin(down), y = (far * Math.sin(down) + high * Math.cos(down)) / depth / tall;
        if (depth < 0.1) return [9, -9, most]; // right under you
        return [Math.max(side, Math.abs(right) / depth / across), Math.min(least, y), Math.max(most, y)];
      }, [0, 9, -9]);
      const downTo = (y) => { let [from, to] = [0, 1.5]; for (let n = 0; n < 24; n++) { const by = (from + to) / 2; if (seen(by)[1] < y) from = by; else to = by; } return to; };
      const [side, least, most] = seen(downTo(low));
      if ((side > ROOM[0] || least < low - 0.01 || most > ROOM[1]) && away < 3) continue;
      return { kneel: Math.max(-0.2, you.eye - at.y - away * s), lean: AHEAD - away * c, pitch: -downTo(low + Math.max(0, ROOM[1] - most) / 2) };
    }
  }

  /** How many things lie side by side, and in how many rows: as suits the window. */
  function rowsOf(many) {
    const wish = Math.min(13, Math.max(4, Math.round(Math.sqrt(1.3 * many * camera.aspect)))), empty = (columns) => Math.ceil(many / columns) * columns - many;
    const columns = empty(wish - 1) < empty(wish) ? wish - 1 : wish;
    return [columns, Math.ceil(many / columns)];
  }

  function arrange() {
    const kinds = collection(), [columns, rows] = rowsOf(kinds.length), at = (n, of) => (n - (of - 1) / 2) * CELL;
    uniforms.uSize.value = [columns * CELL + 2 * HEM, rows * CELL + 2 * HEM];
    uniforms.uPlaces.value = kinds.length;
    places = kinds.map((kind, n) => {
      const row = Math.floor(n / columns), last = row === rows - 1 ? kinds.length - row * columns : columns;
      const place = { ...kind, x: at(n % columns, last), z: at(row, rows), next: 0, here: 0, turned: 0, mesh: null };
      uniforms.uPlace.value.set([place.x, place.z, 0], 3 * n);
      return place;
    });
  }

  /** Puts a thing down in its place, `here` of the way: 0 is the pouch, 1 the cloth. */
  function put(place, n, raised = 0) {
    const { mesh, x, z, size, low, here } = place;
    mesh.position.set(x, low + 0.12 * (1 - here) ** 2 + raised, z);
    mesh.scale.setScalar(size * Math.max(1e-3, here));
    uniforms.uPlace.value[3 * n + 2] = mesh.reach * size * 0.8 * here;
  }

  function say(place, story) {
    const { name, stories } = place;
    hud.say({ name: stories.length > 1 ? `${name} ${story + 1} of ${stories.length}` : name, text: stories[story] });
  }

  function* lookOver(you) {
    const { yaw, pitch, kneel, lean } = you;
    home = yaw;
    arrange();
    uniforms.uOpen.value = 0;
    spot.x = you.x - AHEAD * Math.sin(yaw);
    spot.z = you.z - AHEAD * Math.cos(yaw);
    settle(you);
    const view = views(you);
    sound()?.toss(false);
    group.visible = true;
    yield* over(0.6, (s) => {
      you.kneel = mix(kneel, view.kneel, s);
      you.lean = mix(lean, view.lean, s);
      you.pitch = mix(pitch, view.pitch, s);
    });
    yield* over(0.7, (s) => { uniforms.uOpen.value = s; });

    const waiting = places.filter(({ stories }) => stories.length), have = waiting.length;
    hud.say({ text: have ? `${have} of ${places.length} kinds of things` : 'nothing worth keeping yet' });

    let told = nearest(meets(middle)); // those words stay until you look at another
    while (!leaving) {
      if (waiting.length) {     // one more thing out of the pouch
        const place = waiting.shift(), mesh = place.mesh = GIFTS[place.name] ? lift(typical(place.name)) : cast(place.name, true);
        place.low = lay(mesh) / 2;
        place.size = 0.046 / mesh.reach * (mesh.reach / 0.025) ** 0.2;
        place.low *= place.size;
        place.flat = mesh.quaternion.clone();
        group.add(mesh);
      }
      const dt = yield, seen = nearest(meets(middle));
      places.forEach((place, n) => {
        if (!place.mesh) return;
        place.here += (1 - place.here) * (1 - Math.exp(-9 * dt));
        place.lift = mix(place.lift ?? 0, place === seen ? 0.022 : 0, 1 - Math.exp(-8 * dt));
        put(place, n, place.lift);
      });
      if (seen?.mesh && seen !== told) say(told = seen, seen.next % seen.stories.length);
      if (!pressed) continue;
      const at = pressed;
      pressed = null;
      const place = nearest(meets(at));
      if (place?.mesh) yield* holdUp(told = place);
      else if (!place && (at.x || at.y)) break; // a tap beside it: away with it
    }

    // roll it up, and off your knees
    hud.hush();
    sound()?.toss(false);
    const { kneel: low, lean: bent, pitch: held } = you;
    yield* over(0.7, (s) => {
      places.forEach((place, n) => { if (place.mesh) { place.here = Math.max(0, 1 - 1.6 * s); put(place, n); } });
      uniforms.uOpen.value = 1 - s;
      you.kneel = mix(low, 0, s);
      you.lean = mix(bent, 0, s);
      you.pitch = mix(held, Math.max(held, -0.35), s);
    });
    group.visible = false;
    for (const { mesh } of places) if (mesh) { group.remove(mesh); mesh.traverse(({ geometry }) => geometry.dispose()); }
    places = [];
  }

  /** Takes one of the things up to the light, until the next press puts it back. */
  function* holdUp(place) {
    const { mesh } = place, n = places.indexOf(place), story = place.next++ % place.stories.length;
    say(place, story);
    sound()?.touch(place);
    camera.attach(mesh);
    const from = mesh.position.clone(), lying = mesh.quaternion.clone(), size = mesh.scale.x, large = handSize(mesh);
    let turned = 0;
    const show = (dt, s) => {
      turn(mesh, turned += dt);
      if (s < 1) mesh.quaternion.slerpQuaternions(lying, face.copy(mesh.quaternion), s);
    };
    yield* over(0.55, (s, dt) => {
      show(dt, s);
      mesh.position.lerpVectors(from, hand, s);
      mesh.scale.setScalar(mix(size, large, s));
      uniforms.uPlace.value[3 * n + 2] *= 1 - s;
    });
    for (pressed = null; !pressed && !leaving;) show(yield, 1);
    pressed = null;
    group.attach(mesh);
    const back = mesh.position.clone(), way = mesh.quaternion.clone(), big = mesh.scale.x;
    yield* over(0.4, (s) => {
      mesh.position.lerpVectors(back, from.set(place.x, place.low, place.z), s);
      mesh.quaternion.slerpQuaternions(way, place.flat, s);
      mesh.scale.setScalar(mix(big, place.size, s));
    });
  }

  const cloth = {
    mesh: group,
    busy: false,

    /** Unrolls it in front of you, over any hole that is there, or rolls it up. `stands`: what is in its way at an offset from you, if anything. */
    toggle(you, digging, stands) {
      if (act) { leaving = true; return; }
      const x = -AHEAD * Math.sin(you.yaw), z = -AHEAD * Math.cos(you.yaw), ground = land.at(x, z)[0];
      if (you.aloft) {
        hud.say({ text: 'things would fall through the gaps' }, 4);
        return;
      }
      if (shared.uTide.value - ground > -0.13 || water.at(x, z, ground)[0] > ground) {
        hud.say({ text: 'the sea would take it' }, 4);
        return;
      }
      const [wide, long] = rowsOf(collection().length).map((many) => many * CELL / 2 + HEM), c = Math.cos(you.yaw), s = Math.sin(you.yaw), about = [-1, -0.5, 0, 0.5, 1]; // nothing may stand there
      const why = about.flatMap((i) => about.map((j) => stands(x + i * wide * c + j * long * s, z - i * wide * s + j * long * c))).find(Boolean);
      if (why) {
        hud.say({ text: why }, 4);
        return;
      }
      leaving = false;
      pressed = null;
      digging.level(you.x + x, you.z + z, 0.9);
      act = lookOver(you);
      act.next();
      cloth.busy = true;
    },

    /** Whether it lies, or is about to, over what is at an offset from you. */
    covers(x, z) {
      if (!act) return false;
      const dx = x - group.position.x, dz = z - group.position.z, c = Math.cos(home), s = Math.sin(home);
      return Math.abs(dx * c - dz * s) < uniforms.uSize.value[0] / 2 + 0.03 && Math.abs(dx * s + dz * c) < uniforms.uSize.value[1] / 2 + 0.03;
    },

    /** A press at some place on the screen. */
    press(at) { pressed = at; },

    /** Moves it on. Walking off rolls it up. */
    step(you, wish, dt) {
      if (!act) return;
      if (wish.ahead || wish.aside) leaving = true;
      const off = Math.atan2(Math.sin(you.yaw - home), Math.cos(you.yaw - home)); // eyes on the cloth
      you.yaw -= off - Math.min(0.7, Math.max(-0.7, off));
      if (act.next(dt).done) { act = null; cloth.busy = false; }
      if (!settle(you)) leaving = true;
    },
  };
  return cloth;
}
