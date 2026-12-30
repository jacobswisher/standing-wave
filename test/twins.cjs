// Land, water and sunlight are computed twice: in JavaScript, for what you walk on, wade through and hear, and
// for what is worked out once per thing, and in the shaders, for what you see. Both must come to the same.
const { chromium } = require('playwright');

(async () => {
  const { serve } = await import('../tools/serve.mjs');
  const { server, url } = await serve();
  const browser = await chromium.launch();
  const page = await browser.newPage();
  page.on('pageerror', (e) => { console.log('FAIL', e.message); process.exitCode = 1; });
  page.on('console', (m) => m.type() === 'error' && console.log(m.text().slice(0, 600)));
  await page.route('**/src/{main,hud}.js', (route) => route.fulfill({ contentType: 'text/javascript', body: 'export const hud = { start() {} };' }));
  await page.goto(url);
  const worst = await page.evaluate(async () => {
    const three = await import('three');
    const { psiGLSL } = await import('/src/psi.js');
    const { land, landWaves, shared, sunlit, sunlitGLSL } = await import('/src/world.js'), { sharesGLSL } = await import('/src/isle.js');
    const { late, water } = await import('/src/water.js');
    const N = 64, SPREAD = 90; // points each way, metres
    const renderer = new three.WebGLRenderer(), target = new three.WebGLRenderTarget(N, N, { type: three.FloatType });
    const material = new three.ShaderMaterial({
      uniforms: shared,
      vertexShader: 'void main() { gl_Position = vec4(position, 1.); }',
      fragmentShader: `uniform vec3 uLamp;
        uniform float uTide;
        ${psiGLSL}${land.glsl}${sharesGLSL}${water.glsl}${late.glsl}${sunlitGLSL}
        void main() {
          vec2 p = (floor(gl_FragCoord.xy) / ${N}. - .5) * ${SPREAD}., none = vec2(0.);
          vec4 lies = land(p, none, none);
          vec2 rest = rests(lie, beached);
          SEAWARD(rest, rolls)
          float ground = lies.x, level = max(uTide, rest.x), still = level - ground;
          level += surf(still, late(p, none, none).x, 0.).x + sea(p, none, none).x * settled(still);
          gl_FragColor = vec4(ground, level, sunlit(vec3(p.x, ground + .1, p.y)), lies.y + 1.7 * lies.z);
        }`,
    });
    const scene = new three.Scene().add(new three.Mesh(new three.PlaneGeometry(2, 2), material));
    const seen = new Float32Array(N * N * 4), off = { ground: 0, slope: 0, far: 0, level: 0, front: 0, sun: 0, wet: 0, shaded: 0 };
    // where a visit begins; in each of the other lands; on borders between them; and far out at sea
    const lands = [[-1000, 420], [950, 300], [-1250, 1250], [-60, 1330], [1050, 1150], [-1250, 2150], [-60, 2250], [950, 2100], [480, 930], [-620, 1760], [-350, 500], [937, 120], [-1275, 180], [0, -145], [-40321.6, 98765.4]];
    for (const [x, z, t, lamp] of [[-16.8, 336, 10, [-0.8, 0.15, -0.58]], ...lands.map(([x, z], n) => [x, z, 3601.7 * n, [[0.7, 0.08, 0.71], [0.1, 0.05, -0.99]][n % 2]])]) {
      shared.uLamp.value = lamp;
      landWaves.observe(x, z, t);
      water.observe(x, z, t);
      renderer.setRenderTarget(target);
      renderer.render(scene, new three.Camera());
      renderer.readRenderTargetPixels(target, 0, 0, N, N, seen);
      for (let i = 0; i < N * N; i++) {
        const px = ((i % N) / N - 0.5) * SPREAD, pz = (Math.floor(i / N) / N - 0.5) * SPREAD;
        const [ground, gx, gz] = land.at(px, pz), [level] = water.at(px, pz, ground);
        const lies = x === -16.8 ? 'ground' : 'far';
        off[lies] = Math.max(off[lies], Math.abs(ground - seen[4 * i]));
        off.slope = Math.max(off.slope, Math.abs(gx + 1.7 * gz - seen[4 * i + 3]));
        off.sun = Math.max(off.sun, Math.abs(sunlit(px, ground + 0.1, pz) - seen[4 * i + 2]));
        off.shaded += seen[4 * i + 2] < 0.5;
        if (level < ground && seen[4 * i + 1] < ground) continue; // no water there, says either
        off.wet++;
        const swims = water.rests(x + px, z + pz)[2] > 0.2 ? 'front' : 'level'; // among the great waves, where fronts are steep: some mm of land more or less are some cm of water
        off[swims] = Math.max(off[swims], Math.abs(level - seen[4 * i + 1]));
      }
    }

    // The shadows of trees, which are drawn as the lamp sees them: dark where the light through the middle of a trunk
    // meets the ground, darker than not where it comes through a shoot, and bright where it passes both by. No wind blows.
    const { makeTrees, pastGLSL } = await import('/src/trees.js'), { makeBody } = await import('/src/body.js'), { addUp } = await import('/src/later.js');
    const { AT, RINGS, SHOOTS, timber, WIDE } = await import('/src/boughs.js');
    const trees = makeTrees(), MANY = 64, places = { value: new Float32Array(4 * MANY) }, light = new Float32Array(4 * MANY), strip = new three.WebGLRenderTarget(MANY, 1, { type: three.FloatType });
    makeBody();
    while (!shared.uTimber.value) addUp(0.05);
    scene.children[0].material = new three.ShaderMaterial({
      uniforms: { ...shared, uAt: places },
      vertexShader: 'void main() { gl_Position = vec4(position, 1.); }',
      fragmentShader: `uniform vec3 uLamp; uniform vec4 uAt[${MANY}];
        ${psiGLSL}${pastGLSL}
        void main() { gl_FragColor = vec4(past(uAt[int(gl_FragCoord.x)].xyz), 0., 0., 1.); }`,
    });
    /** How much light gets to each of these places. */
    const arrives = (list) => {
      const out = [];
      for (let from = 0; from < list.length; from += MANY) {
        list.slice(from, from + MANY).forEach((at, n) => places.value.set(at, 4 * n));
        renderer.setRenderTarget(strip);
        renderer.render(scene, new three.Camera());
        renderer.readRenderTargetPixels(strip, 0, 0, MANY, 1, light);
        list.slice(from, from + MANY).forEach((_, n) => out.push(light[4 * n]));
      }
      return out;
    };
    const { data, height: rows } = timber.texture.image, apart = rows / timber.forms.length * WIDE;
    Object.assign(off, { trees: 0, trunks: 0, pale: 0, through: 0, shoots: 0, free: 0, dim: 1 });
    trees.shade(renderer); // now it has its map
    for (const lamp of [[0.36, 0.8, -0.48], [-0.76, 0.5, 0.415]]) for (const [x, z] of [[-16.8, 340], [4, 430]]) {
      const flat = Math.hypot(lamp[0], lamp[2]), long = Math.hypot(...lamp), way = lamp.map((v) => v / long);
      shared.uLamp.value = way;
      shared.uAcross.value = [lamp[2] / flat, -lamp[0] / flat];
      landWaves.observe(x, z, 0);
      trees.gather(x, z, 0);
      for (const tree of trees.near.filter(({ away }) => away < 50).slice(0, 5)) {
        const c = Math.cos(tree.turned), s = Math.sin(tree.turned), at = (n) => { const k = 4 * (tree.kind * apart + n); return [data[k], data[k + 1], data[k + 2], data[k + 3]]; };
        const turned = ([a, b, d]) => [a * c - d * tree.flips * s, b, a * s + d * tree.flips * c], stands = (p) => { const [a, b, d] = turned(p); return [tree.dx + a * tree.tall, tree.height + b * tree.tall, tree.dz + d * tree.tall]; };
        const falls = ([a, b, d]) => { const far = (b - tree.height) / way[1]; return [a - way[0] * far, tree.height, d - way[2] * far]; };
        tree.wind = 0;
        trees.near = [tree]; // or others might stand in its light
        trees.stale = false;  // so that they are drawn now, not in the next frame
        trees.look(0);
        trees.shade(renderer);
        off.trees++;
        const line = Array.from({ length: RINGS.trunk }, (_, n) => stands(at(AT.trunk + n))), bare = Math.min(...Array.from({ length: 16 }, (_, n) => at(AT.boughs + n * RINGS.bough)[1]));
        const trunk = line.filter((_, n) => at(AT.trunk + n)[1] > 0.02 && at(AT.trunk + n)[1] < bare);
        for (const v of arrives(trunk.map(falls))) { off.trunks++; off.pale = Math.max(off.pale, v); }
        // where shoots begin and end; and all that is wood
        const shoots = Array.from({ length: SHOOTS }, (_, n) => { const [a, b, d, reach] = at(AT.shoots + 3 * n), [e, f, g] = at(AT.shoots + 3 * n + 1); return [a, b, d, e, f, g].map((v, k) => (k < 3 ? v + 0.4 * reach * [e, f, g][k] : v)); });
        const wood = Array.from({ length: AT.crown }, (_, n) => stands(at(n))), tufts = shoots.map(stands);
        const beside = (p, q) => { const d = p.map((v, k) => v - q[k]), on = d.reduce((sum, v, k) => sum + v * way[k], 0); return Math.hypot(...d.map((v, k) => v - on * way[k])); }; // how far the ray through p passes by q
        const under = arrives(tufts.filter((_, n) => n % 5 === 0).map(falls));
        off.shoots += under.length;
        off.through += under.reduce((sum, v) => sum + v, 0);
        const [mx, , mz] = falls(stands([0.1, 0.7, 0])), field = Array.from({ length: 256 }, (_, n) => [mx + (n % 16 - 7.5) * 0.11 * tree.tall, tree.height, mz + (Math.floor(n / 16) - 7.5) * 0.11 * tree.tall]);
        const clear = field.filter((p) => tufts.every((q) => beside(p, q) > 0.07 * tree.tall + 0.1) && wood.every((q, n) => beside(p, q) > (n < RINGS.trunk ? 0.09 : 0.05) * tree.tall));
        for (const v of arrives(clear)) { off.free++; off.dim = Math.min(off.dim, v); }
      }
    }

    // Butterflies sit on the tips of stalks, which bend in the shader. Of flowers and heather near you, one stalk each.
    const { makePlants } = await import('/src/plants.js'), { bendGLSL } = await import('/src/leaves.js'), { hours } = await import('/src/hours.js'), { gusts } = await import('/src/world.js');
    Object.assign(shared, { uFan: { value: [0, 2 * Math.PI, 0, 0] } });
    Object.assign(off, { tips: 0, tip: 0, bent: 0 });
    hours.time = 700;
    hours.step(0);
    for (const [x, z, kind, name] of [[-250, 2150, 4, 'grass'], [-875, 1475, 5, 'heather']]) {
      const plants = makePlants(), you = { x, z, yaw: 0, pitch: 0, eye: land.survey(x, z)[0] + 1.68 }, t = 77.7;
      landWaves.observe(x, z, t);
      gusts.observe(x, z, t);
      shared.uTime.value = t;
      for (let k = 0; k < 150; k++) plants.gather(you, () => false, t);
      const tufts = plants.sweet.filter((one) => one.kind === name && Math.hypot(one.x - x, one.z - z) > 2 && Math.hypot(one.x - x, one.z - z) < 7).slice(0, 40), names = ['grid', 'blade', 'foot', 'root', 'own', 'slope'], sizes = [3, 4, 2, 4, 4, 2];
      const values = names.map(() => []), expected = [];
      let habit = null;
      for (const one of tufts) for (const { material: { uniforms }, geometry: { attributes: a, instanceCount } } of plants.mesh.children) {
        const n = Array.from({ length: Math.min(instanceCount, a.root.count) }, (_, n) => n).find((n) => Math.abs(a.root.getX(n) - one.x + x) < 1e-3 && Math.abs(a.root.getZ(n) - one.z + z) < 1e-3);
        if (n === undefined || expected.length && habit !== uniforms.uHabit) continue;
        habit = uniforms.uHabit;
        const ends = Array.from({ length: a.grid.count }, (_, k) => k).filter((k) => a.grid.getX(k) === 1 && a.grid.getY(k) === kind), b = expected.length % 3;
        names.forEach((name, k) => { for (let c = 0; c < sizes[k]; c++) values[k].push(a[name].getComponent(k < 3 ? ends[kind === 4 ? 2 * b + 1 : b] : n, c)); });
        expected.push(plants.tip(one, b, you, t));
        break;
      }
      const spots = new three.BufferGeometry(), count = expected.length;
      names.forEach((name, k) => spots.setAttribute(name, new three.BufferAttribute(new Float32Array(values[k]), sizes[k])));
      spots.setAttribute('position', new three.BufferAttribute(new Float32Array(expected.flatMap((_, n) => [(n + 0.5) / MANY * 2 - 1, 0, 0])), 3));
      const points = new three.Points(spots, new three.ShaderMaterial({
        uniforms: { ...shared, uHabit: habit, uBlooms: { value: Array(24).fill(0) } },
        vertexShader: `${psiGLSL}${bendGLSL} varying vec3 vAt; void main() { vec3 along; vAt = root.xyz + bend(1., ${kind}., along); gl_Position = vec4(position, 1.); gl_PointSize = 1.; }`,
        fragmentShader: 'varying vec3 vAt; void main() { gl_FragColor = vec4(vAt, 1.); }',
      }));
      points.frustumCulled = false;
      renderer.setRenderTarget(strip);
      renderer.render(new three.Scene().add(points), new three.Camera());
      renderer.readRenderTargetPixels(strip, 0, 0, MANY, 1, light);
      expected.forEach((at, n) => { off.tips++; off.tip = Math.max(off.tip, Math.hypot(...at.map((v, k) => v - light[4 * n + k]))); off.bent = Math.max(off.bent, Math.hypot(at[0] - values[3][4 * n], at[2] - values[3][4 * n + 2])); });
    }
    return off;
  });
  const say = (name, ok, detail) => {
    if (!ok) process.exitCode = 1;
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${name} (${detail})`);
  };
  say('the land is where you see it', worst.ground < 0.002 && worst.far < 0.02 && worst.slope < 0.02, `${(worst.ground * 1000).toFixed(2)} mm off at most where you begin, ${(worst.far * 1000).toFixed(1)} mm in any land and at any time, and its slope ${worst.slope.toFixed(4)}`);
  say('the water is where you see it', worst.level < 0.02 && worst.front > 0 && worst.front < 0.05, `${(worst.level * 1000).toFixed(1)} mm off at most, ${(worst.front * 1000).toFixed(1)} mm among great waves, ${worst.wet} places under water`);
  say('the sun gets where you see it get', worst.sun < 0.01 && worst.shaded > 500, `${(worst.sun * 100).toFixed(1)} % off at most, ${worst.shaded} places in the shade`);
  say('shadows of trees lie where their trunks stop the light', worst.trees > 10 && worst.trunks > 60 && worst.pale < 0.4, `${(100 * worst.pale).toFixed(0)} % of it at most gets to ${worst.trunks} places behind ${worst.trees} of them`);
  say('and where their shoots do, and nowhere else', worst.through / worst.shoots < 0.6 && worst.free > 300 && worst.dim > 0.93, `${(100 * worst.through / worst.shoots).toFixed(0)} % of it gets through ${worst.shoots} shoots, at least ${(100 * worst.dim).toFixed(0)} % to ${worst.free} places that it reaches past them`);
  say('a butterfly sits on the tip of a stalk, wherever the wind bends it', worst.tips > 40 && worst.tip < 0.004 && worst.bent > 0.1, `${(1000 * worst.tip).toFixed(1)} mm off at most, of ${worst.tips} that lean by up to ${(100 * worst.bent).toFixed(0)} cm`);
  await browser.close();
  server.close();
})();
