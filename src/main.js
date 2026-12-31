import {
  Group, LinearSRGBColorSpace, PerspectiveCamera, Scene, Vector3, WebGLRenderer, WebGLRenderTarget,
} from 'three';
import { makeArrival } from './arrival.js';
import { makeAurora } from './aurora.js';
import { makeBirds } from './birds.js';
import { makeBody } from './body.js';
import { makeBook } from './book.js';
import { keep, pouch } from './buried.js';
import { makeCastle } from './castle.js';
import { makeChart } from './chart.js';
import { makeCloth } from './cloth.js';
import { makeCombing } from './comb.js';
import { makeCrabs } from './crabs.js';
import { makeDetector } from './detector.js';
import { makeDigging } from './dig.js';
import { makeDog } from './dog.js';
import { makeDrip } from './drip.js';
import { makeFish } from './fish.js';
import { makeFloor } from './floor.js';
import { makeHeaps } from './heaps.js';
import { makeGrazers } from './grazers.js';
import { makeGround } from './ground.js';
import { hud } from './hud.js';
import { hours } from './hours.js';
import { makeInput } from './input.js';
import { makeInsects } from './insects.js';
import { landOf, shareOf } from './isle.js';
import { makeKites } from './kites.js';
import { look, NAMES, peer, sight } from './known.js';
import { makeLandmarks } from './landmarks.js';
import { until } from './later.js';
import { css, film } from './light.js';
import { makeLightning } from './lightning.js';
import { caked, heldTo } from './metal.js';
import { banks } from './mist.js';
import { renew, settle } from './offline.js';
import { makeNotice } from './notice.js';
import { makePace } from './pace.js';
import { makePen } from './pen.js';
import { PLACES } from './places.js';
import { makePlants } from './plants.js';
import { makePools } from './pools.js';
import { makePostcards } from './postcard.js';
import { TAU, vacuum } from './psi.js';
import { makeRain } from './rain.js';
import { makeRest } from './rest.js';
import { makeRings } from './rings.js';
import { makeRock } from './rock.js';
import { makeSeals } from './seals.js';
import { makeShade } from './shade.js';
import { makeSky } from './sky.js';
import { shake } from './shake.js';
import { sights } from './sights.js';
import { makeSkimming } from './skim.js';
import { soils } from './soil.js';
import { makeSound, rehearse } from './sound.js';
import { makeSpyglass } from './spyglass.js';
import { squall } from './squall.js';
import { makeStains } from './stains.js';
import { makeLoop, mishap } from './steady.js';
import { makeStreaks } from './streaks.js';
import { makeStrewn } from './strewn.js';
import { isToy } from './toy.js';
import { makeTraces } from './traces.js';
import { trails } from './trails.js';
import { makeTrees, pastGLSL } from './trees.js';
import { ashore, calm, GAZE, makeWalker, WADES } from './walker.js';
import { drops, foam } from './water.js';
import { makeVoices } from './voices.js';
import { makeWaders } from './waders.js';
import { weather } from './weather.js';
import { makeWitness } from './witness.js';
import { makeWonder } from './wonder.js';
import { clods, crumbs, drift, gusts, jag, land, lens, plates, ripples, shared, wrack } from './world.js';

const MOST_PIXELS = 3.2e6;

function favicon() {
  const size = 32, tile = document.createElement('canvas');
  tile.width = tile.height = size;
  const pen = tile.getContext('2d');
  for (let x = 0; x < size; x++) for (let y = 0; y < size; y++) {
    const a = Math.hypot(x - 10, y - 11), b = Math.hypot(x - 22, y - 21); // two sources
    pen.fillStyle = css(film(280 + 185 * (Math.cos(a * 0.9) + Math.cos(b * 0.9) + 2) / 2));
    pen.fillRect(x, y, 1, 1);
  }
  document.querySelector('link[rel=icon]').href = tile.toDataURL();
}

async function main() {
  const renderer = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = LinearSRGBColorSpace; // light.js does its own encoding
  document.body.prepend(renderer.domElement);
  renderer.domElement.style.transformOrigin = '0 100%'; // see resize()
  const camera = new PerspectiveCamera(60, 1, 0.05, 3000);
  const mirror = new WebGLRenderTarget(4, 4);
  // What you see first. The graphics card can begin with it while all the rest is being made.
  const sky = makeSky(), ground = makeGround(), traces = makeTraces(renderer), cast = makeShade(renderer);
  sky.renderOrder = 1; // last: it only fills what is still empty
  ground.direct.renderOrder = -2; // first, and then what lies on it (see streaks.js)
  const scene = new Scene().add(ground.direct, ground.mirrored, sky), compile = (one) => renderer.compileAsync(one, camera);
  scene.matrixWorldAutoUpdate = false; // see frame()
  const floor = makeFloor(), heaps = makeHeaps(hours), first = [...scene.children, cast.apart, traces.apart, ...floor.meshes, heaps.mesh, heaps.less];
  first.forEach(compile);
  rehearse();

  const trees = makeTrees(), landmarks = makeLandmarks(), rock = makeRock(), strewn = makeStrewn(), plants = makePlants(), birds = makeBirds();
  const crabs = makeCrabs(), seals = makeSeals(), fish = makeFish(), castle = makeCastle(), rain = makeRain(), aurora = makeAurora(), lightning = makeLightning(), rings = makeRings(), dog = makeDog(hud), insects = makeInsects(), voices = makeVoices(), waders = makeWaders(), grazers = makeGrazers();
  let sound = null, nod = 0, unroll = false;
  const detector = makeDetector(), digging = makeDigging(camera, hud, () => sound), cloth = makeCloth(camera, hud, () => sound);
  /** Whatever lives near you, and does not fly or dive just now. */
  const alive = (shy) => [...(shy ? [] : birds.gulls.filter(({ mode }) => mode === 'sat')), ...(birds.flock.mode === 'feeding' && !shy ? birds.flock.birds : []),
    ...seals.groups.flatMap(({ bank, all }) => (bank ? all.filter(({ mode }) => mode !== 'under') : []))];
  const skim = makeSkimming(camera, hud, () => sound, strewn, rings, alive), pen = makePen(camera, hud, () => sound, strewn, traces);
  const combing = makeCombing(camera, hud, () => sound, strewn, rings, skim, pen);
  const body = makeBody(pastGLSL), rest = makeRest(hud, () => sound, traces), kites = makeKites(camera, hud, () => sound), stains = makeStains(), streaks = makeStreaks();
  const pools = makePools(camera, hud, () => sound, rock);
  const wonder = makeWonder(camera, () => sound, stains), drip = makeDrip(camera, hud, () => sound, digging), cards = makePostcards(hud, () => sound), chart = makeChart(hud, () => sound), glass = makeSpyglass();
  const notice = makeNotice(camera), book = makeBook(hud, () => sound, notice);
  renderer.domElement.after(cards.canvas, ...chart.canvases, ...book.canvases); // over the world, and under all words
  /** You blow the whistle that you have dug up. */
  function blow(t) {
    if (!pouch.found.whistle) return;
    if (sound) sound.blow();
    else dog.hear(t);
    hud.blow();
    shake(18, 2, 60);
  }
  /** What else goes on, for a dog to see: see dog.js. */
  function goings(solid) {
    const { toy, what, hand, flying } = skim, stick = Boolean(what && isToy(what)), bank = seals.near;
    return {
      solid: [...solid, ...landmarks.low(0.9), ...drip.solid], gulls: birds.gulls.filter(({ mode, perch }) => mode === 'sat' && !perch?.key), shy: bank?.away < 60 ? bank : null,
      toy, holds: stick, stone: Boolean(flying || (what && !stick)), flying, hand: hand && { x: you.x + hand.x, y: hand.y, z: you.z + hand.z },
      pit: digging.pit, held: digging.held && placeOf(digging.held), busy: rest.still || cloth.busy || pools.still, aloft: you.aloft || kites.above,
      thunder: squall.thunder, seeks: detector.out, begun: visit.begun, fine: Math.min(1, 0.4 + 0.6 * pace.quality), calm,
    };
  }
  const held = new Vector3(), placeOf = (mesh) => { camera.localToWorld(held.copy(mesh.position)); return { x: you.x + held.x, y: held.y, z: you.z + held.z }; };
  const full = () => digging.busy || cloth.busy || combing.busy || kites.busy || pools.busy || chart.open || book.open; // your hands
  const free = () => hud.quiet && (!full() || pen.idle) && !skim.flies && !kites.above && !drip.busy && !cards.shown && !chart.busy && !book.busy; // and nothing else is going on: you can be told something
  const yours = new Group().add(detector.mesh, digging.mesh, cloth.mesh, camera); // what you hold up hangs on the camera

  /** A phone leaves its screen on as long as you walk here, if it can be asked to. */
  const stayAwake = () => navigator.wakeLock?.request('screen').catch(() => {});

  const { you, footfalls, step } = makeWalker(ashore(pouch.at ?? { x: -16.8, z: 348, yaw: 0.4 }));
  const visit = { begun: undefined }; // when you set out, s
  renew(() => visit.begun !== undefined).catch(mishap);
  const input = makeInput(hud, function begin(first) {
    if (first) {
      hud.hush();
      if (you.pitch > -0.1) nod = GAZE - you.pitch;
      visit.begun ??= performance.now() / 1000;
      stayAwake();
    }
    try {
      sound ??= makeSound(new AudioContext());
      sound.ctx.resume();
    } catch (error) { console.warn('walking on in silence:', error); }
  });
  document.addEventListener('visibilitychange', () => {
    sound?.ctx[document.hidden ? 'suspend' : 'resume']();
    if (document.hidden) { keep(you); drip.keep(); }
    else if (visit.begun !== undefined) stayAwake(); // it forgets when you go elsewhere
  });

  /** What is going on, for whoever watches that something does. */
  const doings = { digs: digging, cloth, combs: combing, 'flies a kite': kites, 'looks into a pool': pools, sits: rest, builds: drip, 'reads the map': chart, 'reads its notes': book };
  function doing() {
    if (digging.held) return digging.held.fresh ? 'a find comes up' : 'holds a find';
    for (const what in doings) if (doings[what].busy) return what;
    return 'walks';
  }
  let frames = 0, longest = 0, sized = 0, lost = 0; // how many there were in the last second; how long the longest took; how often the picture has changed its size; and how often the graphics card was lost
  const witness = makeWitness(() => {
    const facts = { x: Math.round(you.x), z: Math.round(you.z), hour: Math.round(hours.time), fine: pace.quality, frames, longest, went: Math.round(performance.now() / 1000), sized, lost };
    frames = longest = 0;
    return facts;
  }, () => {
    pace.quality = Math.min(pace.quality, witness.fine);
    pace.look();
  });

  let room = null, fine = 1;    // how large the canvas is, px; and how fine a picture on it can be at most
  const pace = makePace(() => Math.min(fine, witness.fine));
  let whole = 0, pulled = 0;    // px, for which its resolution was found; and until when somebody may still be pulling at the window, ms
  addEventListener('resize', () => { pulled = performance.now() + 250; });
  /**
   * Sees to it that the picture fits. It takes up as much of the canvas as this device can paint in time, from the lower left
   * corner on, and is stretched to fill the window. The canvas itself stays as it is, unless the window becomes quite another
   * one: for a new one the page has to wait, and there are phones where that never ends.
   */
  function resize() {
    if (room && performance.now() < pulled) return;
    const area = innerWidth * innerHeight, ratio = Math.min(devicePixelRatio, 2, Math.sqrt(MOST_PIXELS / area)), sizes = [innerWidth, innerHeight];
    if (whole && Math.abs(Math.log(area / whole)) > 0.3) pace.restart();
    if (!whole || Math.abs(Math.log(area / whole)) > 0.3) whole = area;
    const fits = () => Math.min(1, ...sizes.map((size, n) => room[n] / (size * ratio * fine)));
    if (!room || fits() < 0.85 || area * (ratio * fine) ** 2 < 0.6 * room[0] * room[1]) {
      witness.at('a new canvas');
      sized++;
      ({ fine } = witness);
      room = sizes.map((size) => Math.max(2, Math.round(size * ratio * fine)));
      renderer.setSize(...room, false);
      mirror.setSize(...room.map((size) => size >> 1));
    }
    const share = Math.min(pace.quality, fine * fits()), [w, h] = sizes.map((size, n) => Math.min(room[n], Math.max(2, Math.round(size * ratio * share))));
    if (shared.uScreen.value[0] === w && shared.uScreen.value[1] === h) return;
    renderer.setViewport(0, 0, w, h);
    mirror.viewport.set(0, 0, w >> 1, h >> 1);
    renderer.domElement.style.transform = w < room[0] || h < room[1] ? `scale(${room[0] / (w - 1)}, ${room[1] / (h - 1)})` : ''; // (and nothing of what lies beside it)
    stage(w, h, Math.min(80, Math.max(60, 2 * Math.atan(0.5 * h / w) * 360 / TAU)), mirror); // tall windows get a taller view, so it never narrows to a slit
  }
  /** Tells everybody how large the picture is, px, how much of the world it shows from top to bottom, degrees, and which part of `pane` its mirror image takes up. */
  function stage(w, h, fov, pane) {
    shared.uScreen.value = [w, h];
    shared.uGlass.value = [(w >> 1) / pane.width, (h >> 1) / pane.height, 1 - 0.5 / (w >> 1), 1 - 0.5 / (h >> 1)];
    Object.assign(camera, { fov, aspect: w / h, zoom: lens.power });
    camera.updateProjectionMatrix();
    shared.uPower.value = lens.power;
    shared.uPixel.value = fov * TAU / 360 / h / lens.power;
  }

  /** What there is about you to be seen: for postcards (sights.js), and for your notebook (notice.js). Whoever asks for some of it has only that looked for. */
  const from = ({ x, z }, more) => ({ x: x - you.x, z: z - you.z, ...more });
  const motifs = {
    camera, you,
    get above() { return kites.above; }, get still() { return rest.still; }, get holds() { return digging.tells; }, get finds() { return cloth.busy; },
    get places() { return landmarks.near; }, get marks() { return stains.near; }, get trees() { return trees.near; }, get lights() { return Boolean(aurora.mesh.parent); },
    get seals() { return seals.groups.flatMap(({ bank, all }) => (bank ? all.filter(({ mode }) => mode !== 'under') : [])).map((one) => from(one, { y: (one.y ?? 0) + 0.2, size: one.size })); },
    get dog() { return dog.here ? from(dog, { y: Math.max(dog.level, land.survey(dog.x, dog.z)[0]) + 0.35, digs: dog.digs > 0.5, swims: dog.swims > 0.5 }) : null; },
    get gulls() { return birds.gulls.filter(({ mode }) => mode === 'sat').map((one) => from(one, { y: one.y + 0.15 })); },
    get flock() { return birds.flock.mode === 'feeding' ? birds.flock.birds.map((one) => from(one, { y: one.y + 0.06 })) : []; },
    get fish() { return fish.there && fish.shown > 0.5 ? { dx: fish.x - you.x, y: shared.uTide.value - 0.1, dz: fish.z - you.z } : null; },
    get crabs() { return crabs.out; }, get pools() { return pools.seen; }, get castles() { return drip.solid; }, get played() { return castle.at; }, get kites() { return kites.sails(you); },
    get insects() { return insects.about; }, get glows() { return insects.glows; }, get agree() { return insects.order; }, get blooms() { return plants.sweet; },
    get waders() { return waders.about; }, get grazers() { return grazers.about; }, get doors() { return grazers.doors; },
  };
  /** A picture that was painted aside, as a canvas. */
  function develop(plate) {
    const { width, height } = plate, sheet = Object.assign(document.createElement('canvas'), { width, height }), ink = sheet.getContext('2d', { willReadFrequently: true });
    const image = ink.createImageData(width, height), lines = new Uint8Array(4 * width * height);
    renderer.readRenderTargetPixels(plate, 0, 0, width, height, lines);
    for (let y = 0; y < height; y++) image.data.set(lines.subarray(4 * width * (height - 1 - y), 4 * width * (height - y)), 4 * width * y); // the lowest comes first
    for (let i = 3; i < image.data.length; i += 4) image.data[i] = 255; // nothing shines through it
    ink.putImageData(image, 0, 0);
    return sheet;
  }
  /** What you see, or as much of it as fits, becomes a postcard. `paint` paints it; `mine`: whether your right hand holds something. */
  function photograph(paint, mine) {
    const [w, h] = cards.size, { fov, aspect } = camera, idle = !full() && !rest.still, out = detector.mesh.visible, seen = shared.uScreen.value;
    const plate = new WebGLRenderTarget(w, h, { samples: 4 }), pane = new WebGLRenderTarget(w >> 1, h >> 1);
    stage(w, h, aspect > w / h ? fov : 2 * Math.atan(Math.tan(fov * TAU / 720) * aspect * h / w) * 360 / TAU, pane);
    if (idle) { // your detector would only be in the way
      detector.mesh.visible = false;
      shared.uCoil.value[1] = shared.uRod.value[1] = shared.uRod.value[4] = -99;
    }
    if (!kites.above) body.aim(you, [idle && !kites.hand, idle && !mine]);
    paint(plate, pane);
    const picture = develop(plate);
    cards.take(picture, sights(motifs));
    picture.width = picture.height = 0; // on a phone that is 5 MB, and it is on the card by now
    for (const one of [plate, pane]) one.dispose();
    stage(...seen, fov, mirror);
    detector.mesh.visible = out;
    body.pose(you);
  }

  // Two swells. `all` falls to nothing while the vacuum is asked for. `dawn` lifts the world
  // out of nothing once it has loaded; the words were up before that, and stay.
  let all = 1, dawn = 0, last, arrival;
  const swell = (s) => (s < 0.002 ? 0 : Math.sin(s * TAU / 4) ** 2);

  // A phone may take the graphics card away while you are elsewhere. Until it is back there is nothing, which
  // is black (an empty canvas may be white), and then the world rises again.
  const { domElement: screen } = renderer, gl = renderer.getContext(), named = gl.getExtension('WEBGL_debug_renderer_info');
  witness.knows({ card: gl.getParameter(named?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER), window: [innerWidth, innerHeight, devicePixelRatio] });
  let gone = 0;
  const wait = () => { gone = setTimeout(() => (document.hidden ? wait() : loop.anew()), 12000); }; // and if it does not come back
  screen.addEventListener('webglcontextlost', () => { lost++; screen.style.visibility = 'hidden'; clearTimeout(gone); wait(); });
  screen.addEventListener('webglcontextrestored', () => { screen.style.visibility = ''; clearTimeout(gone); rise().catch((error) => { mishap(error); loop.anew(); }); });

  /** Remembers where you have been. */
  function arrive() {
    const [here] = landmarks.near;
    if (!here || visit.begun === undefined || !free() || here.away > PLACES[here.kind].near || pouch.places.some(([key]) => key === here.key)) return;
    pouch.places.push([here.key, here.kind, Math.round(here.x), Math.round(here.z)]);
    sound?.arrive();
  }

  /** Remembers what you have seen of the island, and tells you what one of its lands is called when you first come there. */
  let glanced = 0, unnamed = null;
  function explore(t) {
    if (Math.abs(t - glanced) < 0.5 || visit.begun === undefined) return;
    glanced = t;
    const here = landOf(you.x, you.z), far = sight(you.x, you.z, camera.position.y);
    if (look(pouch.seen, you.x, you.z, far) + (glass.up ? peer(pouch.seen, you.x, you.z, camera.position.y, [-Math.sin(you.yaw), -Math.cos(you.yaw)], far * Math.sqrt(lens.power)) : 0)) chart.grow();
    if (!pouch.lands.includes(here) && shareOf(here, you.x, you.z) > 0.72) {
      pouch.lands.push(unnamed = here);
      chart.grow();
      sound?.arrive();
    }
    if (unnamed && (unnamed !== here || (free() && hud.tell({ name: NAMES[here] })))) unnamed = null;
  }

  /** Tells you why you get no farther, where the water is too deep. */
  let halted = -Infinity;
  function halt(t) {
    if (you.held > 0.7 && t > halted + 120 && free() && hud.tell({ text: 'too deep to go on' }, 4)) halted = t;
  }

  function frame() {
    witness.at('begins');
    const t = performance.now() / 1000, passed = Math.max(0.001, t - last), dt = Math.min(0.1, passed);
    last = t;
    frames++;
    longest = Math.max(longest, passed);
    pace.lap(passed);
    resize();

    const wish = input(dt);
    if (glass.up && (wish.dig || wish.finds || wish.stow || wish.kite || wish.chart || wish.notes)) { glass.lower(); wish.dig = undefined; }
    const wide = Math.tan(camera.fov * TAU / 720);
    if (glass.step(wish, visit.begun !== undefined && (!full() || pen.idle) && !kites.above && !cards.shown, dt, you, [wide * camera.aspect, wide])) stage(...shared.uScreen.value, camera.fov, mirror);
    if (hud.glass !== glass.up) sound?.tube(hud.glass = glass.up);
    all += ((wish.vacuum ? 0 : 1) - all) * (1 - Math.exp(-passed * (wish.vacuum ? 5 : 1.4)));
    dawn += (1 - dawn) * (1 - Math.exp(-Math.min(0.5, passed) * 1.4));
    vacuum.amplitude = swell(all) * swell(dawn);
    shared.uPsi.value = vacuum.amplitude;
    shared.uTime.value = t;
    hours.step(dt, wish.hurry);
    heaps.dim(you, dt);
    if (pools.busy) shared.uPupil.value *= 1 + (1 - hours.night) * Math.min(1, you.kneel); // it is dark rock you look at from your knees, and your eyes open wider
    if (lens.power > 1) shared.uPupil.value *= 1 + (glass.opens(you) - 1) * hours.night;
    aurora.step();
    squall.step(hours.time, dt);
    arrival.has(lightning, lightning.step);

    if (arrival.step(passed)) {
      pace.look();              // it may have taken all that for slowness
      settle().catch(mishap);
    }
    if (pen.holds && (wish.sit || wish.stow)) { pen.back(); wish.stow = undefined; }
    else if (wish.sit && pools.busy) pools.rise();
    else if (wish.sit && !full()) rest.toggle(you, digging);
    if (wish.finds && hud.rubs) digging.press(you);                 // first see what it is
    else unroll ||= Boolean(wish.finds && !(digging.busy && hud.quiet)); // and hear its name
    if (unroll && kites.above) kites.land(you);                     // come down first
    else if (unroll && digging.busy) digging.press(you);            // put it away
    else if (unroll && combing.busy) combing.press(you);
    else if (unroll && rest.busy) rest.rise();
    else if (unroll && pools.busy) pools.rise();
    else if (unroll) { cloth.toggle(you, digging, (x, z) => (rock.covers(x, z) ? 'the ground is rock here' : castle.covers(x, z) || drip.covers(x, z) ? 'a castle stands there' : null)); unroll = false; }
    if (wish.chart && (chart.open || !full()) && !kites.above && !cards.shown) chart.toggle(you);
    else if (chart.open && (wish.sit || wish.finds || wish.stow || wish.kite || wish.card)) chart.close();
    if (chart.open && wish.dig) { chart.press(you, wish.dig); wish.dig = undefined; }
    if (wish.notes && (book.open || !full()) && !kites.above && !cards.shown) book.toggle(you);
    else if (book.open && (wish.sit || wish.finds || wish.stow || wish.kite || wish.card || wish.chart)) book.close();
    if (book.open && wish.dig) { book.press(wish.dig); wish.dig = undefined; }
    if (wish.blow && !kites.above) blow(t);
    if (wish.dig && cards.press(wish.dig)) wish.dig = undefined;
    else if (wish.sit || wish.finds || wish.stow || wish.blow || wish.kite) cards.drop();
    if (cloth.busy) { if (wish.dig) cloth.press(wish.dig); }
    else if (pools.busy) { if (wish.dig) pools.press(you, wish.dig); }
    else if (wish.dig && !digging.busy && !kites.above && dog.press(wish.dig, camera, skim.holds || pen.holds || (detector.reading.under > 0.25 && !hud.touch))) ;
    else if (wish.dig && !digging.busy && !combing.busy && kites.press(you, wish.dig, detector.reading.under > 0.25)) ;
    else if (rest.still && wish.dig && drip.press(you, wish.dig)) ;   // you build a castle there
    else if (rest.busy && (wish.dig || kites.ties)) rest.rise();
    else if (wish.dig && !digging.busy && combing.press(you, wish.dig, detector.reading.under > 0.25)) ; // it was for something you see
    else if (wish.dig && !digging.busy && pools.press(you, wish.dig, detector.reading.under > 0.25)) ;
    else if (wish.dig && (digging.busy || detector.steady)) {
      digging.press(you, detector.at);
      drip.tread(detector.at.x, detector.at.z, 0.22);
    }
    else if (wish.dig && detector.out && you.awash > WADES) hud.say({ text: 'too deep to dig here' }, 4);
    else if (wish.stow || (wish.dig && !detector.out)) detector.out = !detector.out;
    if (wish.mute && sound) hud.say({ text: sound.mute() ? 'sound off' : 'sound on' }, 2);
    const packets = digging.step(you, wish, dt);
    combing.step(you, wish, digging.busy || cloth.busy || rest.busy || kites.busy || pools.busy, dt, t);
    pools.step(you, wish, digging.busy || cloth.busy || rest.busy || kites.busy || combing.busy || combing.leads, dt, t);
    kites.wish(you, wish, digging.busy || cloth.busy || pools.busy || (combing.busy && !pen.idle), rest.busy, dt);
    if (full() || rest.busy) nod = 0;   // whoever already does something looks at that
    const tilt = nod * (calm ? 1 : 1 - Math.exp(-2.2 * dt));
    you.pitch += tilt;
    nod -= tilt;

    wish.stroll = detector.out && you.awash < WADES && !combing.leads && !pools.leads && !kites.leads && !skim.holds && !pen.holds;
    const { ahead, aside } = wish;
    cards.step(Boolean(ahead || aside), dt);
    chart.step(you, wish.leaf, Boolean(ahead || aside), dt);
    book.step(you, wish.leaf, wish.page, Boolean(ahead || aside), dt);
    if (digging.still || cloth.busy || rest.still || combing.still || pools.still || kites.still || skim.throws) wish.ahead = wish.aside = 0;
    const stands = trees.near.concat(landmarks.solid, seals.solid), landed = step(wish, dt, t, hours.tide, stands.concat(trees.solid(true), dog.solid), (x, z) => Math.max(landmarks.floor(x, z), trees.floor(x, z)));
    if (landed) footfalls[0].trunk = you.aloft && trees.floor(0, 0) > landmarks.floor(0, 0);
    const solid = stands.concat(trees.solid());
    if (!Number.isFinite(you.x + you.z + you.yaw + you.pitch + you.eye + you.kneel + you.lean)) Object.assign(you, { x: -16.8, z: 348, yaw: 0.4 }, pouch.at, { pitch: GAZE, eye: null, vx: 0, vz: 0, stride: 0, kneel: 0, lean: 0 }); // never
    skim.step(you, solid, dt, t);
    for (const { x, z } of skim.noises) for (const life of [birds, waders, grazers, seals, fish]) life.startle(x, z);
    cloth.step(you, { ahead, aside }, dt);
    rest.step(you, { ahead, aside }, full(), dt, t);
    drip.step(you, wish, rest.still, dt, weather.rain);
    hud.seated = rest.still;
    hud.whistles = Boolean(pouch.found.whistle) && !kites.above;
    hud.before = cards.shown ? 'a postcard' : chart.open ? (chart.aside ? 'chart' : 'a map') : book.open ? (book.aside ? 'notes' : 'a notebook') : cloth.busy ? 'pouch' : '';
    const gift = kites.above ? null : combing.glint(you, 5), near = gift ?? (kites.above ? null : kites.glint(you, 3.4)), way = near && near.far < 3.6 && Math.abs(near.x) < 0.45;
    detector.step(you, wish, { busy: full() || glass.up, sits: rest.still, builds: drip.builds, way: way || combing.leads || pools.leads || kites.leads, other: skim.holds && skim.wide, away: pen.holds || visit.begun === undefined, clear: digging.clear }, dt, t);
    pen.step(you, dt);
    const mine = skim.hand ?? pen.hand ?? drip.hand ?? (dog.hand && held.set(...dog.hand)), hands = pools.hands ?? (mine ? [detector.hands[0], mine] : detector.hands);
    body.step(you, kites.hand ? [kites.hand, hands[1]] : hands, dt);
    trails.step(you, dt);
    packets.push(...trails.dug(you));
    ground.dig(packets, you);
    for (const field of [ripples, drift, wrack, crumbs, clods, jag, gusts, foam, banks, plates, soils]) field.observe(you.x, you.z, t);
    drops.observe(you.x, you.z);
    floor.observe(you.x, you.z);
    arrival.has(kites, () => kites.step(you, dt, t));
    arrival.has(dog, () => dog.step(you, goings(solid), t, dt));
    if (dog.scares) for (const life of [birds, waders, grazers]) life.startle(dog.scares.x, dog.scares.z, dog.scares.reach);
    if (dog.rings.length) fish.startle(dog.x, dog.z);
    if (kites.swoops) for (const life of [birds, waders, grazers]) life.startle(kites.swoops.x, kites.swoops.z);
    trees.gather(you.x, you.z, t);
    landmarks.keys = pouch.found['old key'] > 0;
    landmarks.gather(you, t);
    arrival.has(rock, () => rock.gather(you));
    arrival.has(seals, () => seals.step(you, trees.near, t, dt));
    arrival.has(grazers, () => grazers.step(you, trees.near, dog.here ? dog : null, t, dt));
    const [standing, lying] = [landmarks.shaded, seals.shaded], nearer = lying && !(standing?.away < 2 * lying.away && lying.away > 26) ? lying : standing;
    const least = Math.min(standing?.away ?? 99, lying?.away ?? 99), nearest = [rock.shaded, grazers.shaded].find((one) => one?.away < 0.7 * least) ?? nearer;
    witness.at('shadows');
    cast(0, nearest ?? undefined);
    rock.casts(Boolean(nearest) && nearest === rock.shaded);
    cast(1, dog.shaded);
    witness.at('moves on');
    arrival.has(birds, () => birds.step(you, landmarks.near, trees.near, t, dt, trees.lying));
    arrival.has(crabs, () => crabs.step(you, t, dt, dog.here ? dog : null));
    arrival.has(waders, () => waders.step(you, trees.near, dog.here ? dog : null, t, dt));
    arrival.has(fish, () => fish.step(you, landmarks.near, t, dt));
    ground.ring(pools.touches.length ? [...pools.touches, ...footfalls].sort((one, other) => other.at - one.at) : footfalls, you, t);
    for (const force of dog.rings) rings.touch(dog.x, dog.z, t, force);
    for (const [x, z, force] of waders.rings) rings.touch(x, z, t, force);
    rings.step(you, seals.rings, t);
    if (landed && !you.aloft && !land.rock(footfalls[0].x - you.x, footfalls[0].z - you.z)) {
      traces.print(footfalls[0], you);
      const [{ x, z }] = footfalls;
      for (const along of [-0.09, 0, 0.09]) drip.tread(x - along * Math.sin(you.yaw), z - along * Math.cos(you.yaw), 0.065); // from heel to toe
    }
    for (const mark of seals.marks) traces.drag(mark, you);
    traces.tread(dog.marks.concat(grazers.prints), you);
    witness.at('footprints');
    traces.step(you, dt * (1 + 12 * weather.rain), trails, () => crabs.prints);

    // whichever way you face, light falls on what you hold, or look down on
    const [lx, , lz] = shared.uLamp.value, bearing = Math.atan2(lx, -lz);
    heldTo.value = [Math.cos(you.yaw + bearing + 0.5), Math.sin(you.yaw + bearing + 0.5), 1, cloth.busy ? 0.3 : 1];

    const [sway, bob] = you.bob;
    const sin = Math.sin(you.yaw), cos = Math.cos(you.yaw);
    const lean = you.lean + drip.bow;
    camera.position.set(sway * cos - lean * sin, you.eye + bob - you.kneel - 0.12 * drip.bow, -sway * sin - lean * cos);
    camera.rotation.set(you.pitch, you.yaw, 0, 'YXZ');
    const high = kites.rise(you, dt);
    shared.uEye.value = camera.position.toArray();
    ground.fan(camera, high ? { yaw: 0, pitch: -1.5, lean: 0 } : you); // from up there you see all around you
    landmarks.look();
    trees.look(t);
    witness.at('shadows of trees');
    arrival.has(trees, () => trees.shade(renderer));
    witness.at('gathers');
    arrival.has(stains, () => stains.gather(you, shared.uEye.value, pouch.marks));
    arrival.has(streaks, () => streaks.gather(you));
    castle.gather(you);
    arrival.has(drip, () => drip.gather(you));
    const covered = (x, z) => cloth.covers(x, z) || castle.covers(x, z) || drip.covers(x, z) || rock.covers(x, z);
    arrival.has(strewn, () => strewn.gather(you, packets, covered, t));
    arrival.has(plants, () => plants.gather(you, covered, t));
    arrival.has(insects, () => insects.step(you, plants, body.knee, t, dt));
    rain.fall(you, weather.rain);
    camera.updateMatrixWorld();
    arrival.has(pools, () => pools.gather(you, t, dt));
    kites.show(you, t);
    const busy = full(), peers = glass.up;
    detector.shine(camera, (detector.out || busy || drip.busy) && (you.sat < 0.5 || drip.busy) ? hours.night : 0, busy || peers, pen.lamp ?? drip.lamp ?? pools.lamp, dt); // you sit in the dark, unless you build
    yours.visible = !peers && lens.power < 1.3;

    const rods = shared.uRods.value, keen = shared.uKeen.value, plain = small.filter(({ visible }) => visible);
    scene.updateMatrixWorld(); // once for all passes
    const paint = (to = null, pane = mirror) => {
      for (const mirrored of [true, false]) {
        witness.at(mirrored ? 'mirror' : 'screen');
        shared.uMirror.value = mirrored ? -1 : 1;
        shared.uRods.value = mirrored ? [0, 0, 0, 0] : rods; // eyes come after the water
        shared.uKeen.value = mirrored ? 0 : keen;
        shared.uReflection.value = mirrored ? null : pane.texture;
        shared.uMist.value = [hours.mist, camera.position.y - shared.uTide.value, +mirrored];
        ground.mirrored.visible = mirrored;
        for (const one of plain) one.visible = !mirrored;
        if (mirrored || peers) body.mesh.visible = false; else body.show(you, shared.uEye.value, detector.mesh.visible && !busy && !mine);
        renderer.setRenderTarget(mirrored ? pane : to);
        renderer.setClearAlpha(mirrored ? 0 : 1); // where the mirror shows nothing there is sky, which the water knows better
        renderer.render(scene, camera);
      }
      renderer.setClearAlpha(0);
    };
    witness.at('sky');
    arrival.has(chart, () => chart.paint(renderer));
    heaps.step(renderer, dt, you);
    if (wish.card && vacuum.amplitude > 0.5) photograph(paint, mine);
    paint();
    loop.painted = true;
    witness.at('tells');

    hud.meter(detector.reading, detector.screen(camera, innerWidth, innerHeight), dt);
    if (visit.begun !== undefined) pools.arrive(you);
    explore(t);
    hud.faces = you.yaw;
    hud.goal = pouch.goal && { turn: Math.atan2((pouch.goal[0] - you.x) * Math.cos(you.yaw) - (pouch.goal[1] - you.z) * Math.sin(you.yaw), -(pouch.goal[0] - you.x) * Math.sin(you.yaw) - (pouch.goal[1] - you.z) * Math.cos(you.yaw)), far: Math.hypot(pouch.goal[0] - you.x, pouch.goal[1] - you.z) };
    arrive();
    wonder.step(you, dt);
    if (glass.up && glass.dazzled(you, camera.fov)) glass.lower();
    halt(t);
    const singing = detector.reading.under > 0.25;
    hud.mark(peers || (busy && !pen.idle) || rest.busy || combing.leads || pools.leads || kites.leads || kites.above ? null : hud.touch ? near && near.far < 3.2 && near
      : combing.aim(you, hud.aim, pen.idle || singing) || kites.aim(you, hud.aim, singing) || (!rest.busy && pools.aim(you, hud.aim, singing)));
    const ears = kites.above ? { ...you, yaw: camera.rotation.y } : you;
    if (landed && kites.height < 0.5) sound?.step(footfalls[0]);
    sound?.sweep(detector.reading, detector.side);
    if (detector.reading.level > 0.25) shake(28 * detector.reading.level, 1, 240); // you feel it in the grip, too
    witness.at('sounds');
    sound?.update(ears, trees.near, landmarks.near, plants, t, hours.night, { ...weather, mist: hours.mist }, kites.heard, kites.height);
    if (squall.begins) sound?.thunder(squall.flash);
    for (const bell of landmarks.tolls) sound?.toll(bell, ears);
    for (const one of landmarks.creaks) sound?.creak(one, ears);
    if (landmarks.horn) sound?.horn(landmarks.horn, ears);
    if (!kites.above) for (const tick of pools.ticks) sound?.tick(tick, you);
    for (const bird of birds.calls) sound?.call(bird, ears);
    voices.step(ears, trees.near, t);
    const songs = voices.calls.concat(waders.calls, grazers.calls);
    for (const song of songs) sound?.sing(song, ears);
    notice.step(you, motifs, songs, visit.begun !== undefined && vacuum.amplitude > 0.5 && !(digging.busy || cloth.busy || chart.open || book.open || cards.shown || kites.above), t, dt);
    for (const dip of waders.dips) sound?.plop(dip, ears, 0.35);
    if (!kites.above) for (const crab of crabs.calls) sound?.scuttle(crab, you);
    for (const seal of seals.calls) sound?.seal(seal, ears);
    for (const what of dog.calls) sound?.dog(what, ears);
    if (sound?.tune === 'whistle') dog.hear(t); // wherever it was blown
    vacuum.amplitude = swell(all);
    if (t > came + 2) witness.does(doing()); // what the graphics card is asked for, it does a little later
    witness.at('rests');
  }

  const parties = [
    [trees, trees.meshes, trees.casts], [detector, [yours], [[caked(), null]]], [body, [body.mesh]], [landmarks, [landmarks.mesh], [[cast.apart, cast.kind], ...cast.copies]], [kites, [kites.mesh, kites.flat]], [stains, [stains.mesh]], [streaks, [streaks.mesh]], [strewn, [strewn.mesh]], [plants, [plants.mesh, plants.mirrored]],
    [birds, [...birds.meshes, ...birds.shadows]], [crabs, [crabs.mesh, crabs.shadow]], [seals, [seals.mesh, seals.flat], [[seals.groups[0].shadows, cast.kind]]],
    [dog, [dog.mesh, dog.flat], [[dog.casts, cast.kind]]], [fish, [fish.mesh]], [insects, [insects.mesh]], [waders, [...waders.meshes, ...waders.shadows]], [grazers, grazers.meshes, [[grazers.casts, cast.kind]]], [rings, [rings.mesh]], [rock, [rock.mesh]], [pools, [pools.mesh]], [castle, [castle.mesh]], [drip, [drip.mesh]], [rain, [rain.mesh]], [aurora, [aurora.mesh]], [lightning, lightning.meshes], [glass, [glass.mesh]], [chart, [], [[chart.mesh, chart.kind]]],
  ];
  const small = [ground.direct, sky, rock.mesh, pools.mesh, castle.mesh, drip.mesh, strewn.mesh, plants.mesh, ...birds.shadows, ...waders.shadows, ...grazers.meshes, crabs.mesh, crabs.shadow, fish.mesh, seals.flat, dog.flat, kites.flat, stains.mesh, streaks.mesh, yours, rain.mesh, rings.mesh, glass.mesh]; // they have no reflection
  /** Into what kinds of pictures something is drawn: the mirror, and what you see. See arrival.js. */
  const kinds = (mesh) => (mesh === body.mesh || small.includes(mesh) ? [null] : [{}, null]);
  const called = Object.entries({ trees, landmarks, kites, stains, streaks, strewn, plants, birds, crabs, waders, grazers, seals, dog, fish, insects, rings, rock, pools, castle, drip, rain, aurora, lightning, glass, chart });
  let came = 0;                 // when the graphics card was busy with one of them last
  /** Whether one of them may come in: not if everything stood still when they did so the last time. You always may, and your detector. */
  function lets(who) {
    const [name] = called.find(([, one]) => one === who) ?? [];
    if (witness.shuns(name)) return false;
    witness.does(name ? `lets in ${name}` : 'begins');
    came = performance.now() / 1000;
    return true;
  }
  /** Begins, or begins anew on a card that has forgotten everything. */
  async function rise() {
    loop.stop();
    renderer.setClearColor(0, 0);
    for (const [, meshes] of parties) scene.remove(...meshes);
    arrival = makeArrival(renderer, scene, camera, compile, parties, kinds, lets);
    await until(Promise.all([...first.map(compile), trees.built]));
    floor.paint(renderer);
    hours.step(0);
    heaps.paint(renderer, you);
    dawn = 0;
    last = performance.now() / 1000;
    loop.start();
  }
  let drawn = 0;
  const loop = makeLoop(renderer, frame, (now) => {
    if (hud.touch && now > drawn && now - drawn < 10) return false; // some phones redraw their screen 120 times a second: every other time will do
    drawn = now;
    return true;
  }, () => { keep(you); drip.keep(); }, witness.stands);
  await rise();
}

favicon();
main().catch((error) => {
  console.error(error);
  hud.say({ text: 'this world needs webgl', y: innerHeight / 2 });
});
