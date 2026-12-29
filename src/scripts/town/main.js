// Kota kecil Surya: satu kanvas 3D, digerakkan oleh scroll.
import * as THREE from "three";
import { glowMat, U } from "./parts.js";
import { createSea } from "./sea.js";
import { createCinema } from "./cinema.js";
import { createIslands, createSurya, createStone, toWorld, GROUND, RADIUS } from "./islands.js";

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const back = (t) => 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2);

/* Suasana sepanjang perjalanan: pagi → keemasan → senja → malam. sx,sy,sz = arah matahari */
const MOODS = [
  { p: 0, top: "#3f8198", low: "#1f6a84", deep: "#0d4059", shore: "#58b5a8", sun: "#ffd7a0", si: 5.4, hemi: "#a6c8e6", bounce: "#5d5236", hi: 0.85, night: 0, sy: 27, ray: 0.16, exp: 1 },
  { p: 4, top: "#4b8292", low: "#236a7d", deep: "#0f4056", shore: "#64b39e", sun: "#ffce90", si: 5.5, hemi: "#a6c4e0", bounce: "#615236", hi: 0.8, night: 0, sy: 23, ray: 0.18, exp: 1 },
  { p: 6.5, top: "#a5663f", low: "#4b6672", deep: "#173c50", shore: "#93a585", sun: "#ffa455", si: 6, hemi: "#a0b0d2", bounce: "#6b4a30", hi: 0.75, night: 0.12, sy: 17, ray: 0.24, exp: 1 },
  { p: 9, top: "#8c4048", low: "#48345c", deep: "#1a1d42", shore: "#8f6680", sun: "#ff7a45", si: 4.6, hemi: "#8f8bd0", bounce: "#5a3840", hi: 0.9, night: 0.55, sy: 13, ray: 0.2, exp: 1 },
  { p: 10, top: "#0e1c44", low: "#0f2354", deep: "#081433", shore: "#1d4a78", sun: "#9dbcff", si: 2.8, hemi: "#5b7ad0", bounce: "#26305a", hi: 1.15, night: 1, sy: 34, ray: 0.05, exp: 1.15 },
].map((m) => {
  for (const k of ["top", "low", "deep", "shore", "sun", "hemi", "bounce"]) m[k] = new THREE.Color(m[k]);
  return m;
});

const LAST = 10;
const HOPS = 7;

export async function startTown(canvas, { onNight, onHover, onPick }) {
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const renderer = new THREE.WebGLRenderer({ canvas, powerPreference: "high-performance" });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 260);
  const sun = new THREE.DirectionalLight("#fff", 3);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(innerWidth < 700 ? 1024 : 1536);
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.05;
  sun.shadow.radius = 3.5;
  // Cahaya tepi dari belakang memisahkan benda dari laut
  const rim = new THREE.DirectionalLight("#bcd4ff", 0.8);
  const hemi = new THREE.HemisphereLight("#fff", "#fff", 1.4);
  scene.add(sun, sun.target, hemi, rim, rim.target);

  // Pendar hangat di sekitar rumah saat malam
  const glow = Object.assign(document.createElement("canvas"), { width: 128, height: 128 });
  const g2 = glow.getContext("2d");
  const grad = g2.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, "rgba(255,180,90,1)");
  grad.addColorStop(0.4, "rgba(255,160,70,.32)");
  grad.addColorStop(1, "rgba(255,150,60,0)");
  g2.fillStyle = grad;
  g2.fillRect(0, 0, 128, 128);
  const haloMat = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(glow), blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, opacity: 0 });
  const ctx = { night: 0, haloMat };
  const islands = createIslands(ctx);
  islands.forEach((i) => scene.add(i.root));

  const { sea, shade, u: seaU } = createSea(islands);
  scene.add(sea, shade);
  camera.layers.enable(1);
  const cinema = createCinema(renderer, scene, camera);

  // Langit buatan untuk pantulan pada kaca, cat, dan logam
  {
    const sky = new THREE.Scene();
    const g = new THREE.SphereGeometry(10, 32, 16);
    const c = [];
    const y = g.attributes.position;
    const [lo, mid, hi] = ["#3d3a33", "#f2d6ae", "#6f9fc8"].map((x) => new THREE.Color(x));
    const x = new THREE.Color();
    for (let i = 0; i < y.count; i++) {
      const k = y.getY(i) / 10;
      x.copy(mid).lerp(k < 0 ? lo : hi, Math.min(1, Math.abs(k) * (k < 0 ? 5 : 1.6)));
      c.push(x.r, x.g, x.b);
    }
    g.setAttribute("color", new THREE.Float32BufferAttribute(c, 3));
    sky.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
    const panel = new THREE.Mesh(new THREE.SphereGeometry(1.4), new THREE.MeshBasicMaterial({ color: new THREE.Color(14, 11, 8) }));
    panel.position.set(-6, 4.5, 4);
    sky.add(panel);
    const pm = new THREE.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(sky, 0.03).texture;
    pm.dispose();
  }

  /* Batu pijakan + rute lompatan */
  const stand = islands.map((i) => i.pos.clone().add(new THREE.Vector3(1.25, GROUND, 1.75)));
  const stones = [];
  const tmp = new THREE.Vector3();
  for (let i = 0; i < LAST; i++)
    for (let k = 1; k < HOPS; k++) {
      tmp.lerpVectors(stand[i], stand[i + 1], k / HOPS);
      const near = Math.min(...islands.map((s) => Math.hypot(tmp.x - s.pos.x, tmp.z - s.pos.z)));
      if (near < RADIUS - 0.2) continue;
      const m = createStone();
      m.position.set(tmp.x, 0, tmp.z);
      scene.add(m);
      stones.push({ m, at: i + k / HOPS });
    }
  const surya = createSurya();
  scene.add(surya.group);

  /* Ukuran & sudut pandang */
  let W = 1;
  let H = 1;
  let wide = true;
  let quality = 1;
  let strikes = 0;
  let fx = 1;
  let tier = innerWidth < 700 ? 1 : 2; // 2 = lengkap, 1 = resolusi adegan diperkecil, 0 = efek lensa hanya saat diam, -1 = tanpa efek lensa
  try {
    const [q, k] = JSON.parse(sessionStorage.getItem("kota")) || [1, tier];
    quality = Math.min(1, Math.max(0.5, +q || 1));
    tier = Math.min(tier, k);
  } catch {}
  const textEnd = [0.4, 0.4];
  const heroes = [...document.querySelectorAll(".hero")];
  function resize() {
    W = canvas.clientWidth;
    H = canvas.clientHeight;
    wide = W / H > 0.95;
    renderer.setPixelRatio(Math.min(devicePixelRatio, wide ? 1.25 : 1.5));
    renderer.setSize(W, H, false);
    // Adegan boleh lebih kecil; tahap film menghaluskannya ke resolusi penuh
    const rw = Math.round(renderer.domElement.width * quality);
    const rh = Math.round(renderer.domElement.height * quality);
    seaU.uH.value.set(rw, rh);
    cinema.resize(rw, rh);
    heroes.forEach((el, n) => {
      const kid = [...el.children].filter((c) => c.tagName !== "FOOTER").pop();
      textEnd[n] = (kid.offsetTop + kid.offsetHeight + 10) / H;
    });
    dirty = true;
  }
  document.fonts?.ready.then(() => resize());

  // Bingkai kamera per pemberhentian: titik pusat (u,v), tinggi pandang, geser layar
  function frameFor(i) {
    const a = W / H;
    if (i === 0 || i === LAST) {
      // Seluruh kota (tinggi ±21 unit) mengisi ruang di bawah teks
      const top = textEnd[i === 0 ? 0 : 1];
      const end = i === 0 ? 0.98 : 0.93;
      const oy = 0.5 - (top + end) / 2;
      const fit = 21.5 / Math.max(0.3, end - top);
      if (wide) return { u: 0, v: -0.5, h: Math.max(fit, (i ? 62 : 58) / a), ox: 0, oy };
      return { u: i ? -7 : 0, v: 0, h: Math.max(fit, 33 / a), ox: 0, oy };
    }
    const s = islands[i];
    const side = i % 2 ? 1 : -1;
    // Pelabuhan skill: di layar tegak ubin logo butuh ruang lebih
    if (i === 9 && !wide) return { u: s.u, v: s.v, h: Math.max(11 / a, 18.5), ox: 0, oy: 0.17 };
    if (i === 8 && !wide) return { u: s.u, v: s.v, h: Math.max(12.8 / a, 21), ox: 0, oy: 0.2 };
    return wide
      ? { u: s.u, v: s.v, h: Math.max(12.5, 19 / a), ox: side * 0.2, oy: -0.08 }
      : { u: s.u, v: s.v, h: Math.max(10.5 / a, 17), ox: 0, oy: 0.12 };
  }

  const pointer = { x: 0, y: 0, sx: 0, sy: 0 };
  let goal = 0;
  let p = 0;
  let dirty = true;
  let night = null;

  let moved = 0;
  // Jarak antar section, bukan innerHeight: di HP innerHeight berubah saat bilah alamat menyusut
  const second = document.querySelectorAll(".stop")[1];
  const measure = () => (goal = clamp(scrollY / second.offsetTop, 0, LAST));
  addEventListener("scroll", measure, { passive: true });
  addEventListener("resize", () => {
    // Bilah alamat HP memicu resize tanpa mengubah ukuran kanvas: jangan bangun ulang
    if (canvas.clientWidth !== W || canvas.clientHeight !== H) resize();
    measure();
  });
  resize();
  measure();
  p = goal;

  const v3 = new THREE.Vector3();
  const pick = (x, y) => {
    if (p > 0.35 && p < LAST - 0.35) return -1;
    let best = -1;
    let bd = 1;
    islands.forEach((s, i) => {
      if (i === 0 || i === LAST) return;
      v3.copy(s.pos).setY(1.4).project(camera);
      const dx = ((v3.x - (x / W) * 2 + 1) * W) / 2;
      const dy = ((v3.y + (y / H) * 2 - 1) * H) / 2;
      const r = (RADIUS * H) / (camera.top - camera.bottom);
      const d = Math.hypot(dx, dy * 1.25) / r;
      if (d < bd) (bd = d), (best = i);
    });
    return best;
  };
  let hovered = -1;
  addEventListener("pointermove", (e) => {
    moved = performance.now();
    pointer.x = (e.clientX / W) * 2 - 1;
    pointer.y = (e.clientY / H) * 2 - 1;
    if (e.pointerType !== "mouse") return;
    const free = !e.target.closest?.("a,button,dialog");
    hovered = free ? pick(e.clientX, e.clientY) : -1;
    onHover(hovered, e.clientX, e.clientY);
  });
  addEventListener("click", (e) => {
    if (e.target.closest("a,button,dialog") || document.querySelector("dialog[open]")) return;
    const i = pick(e.clientX, e.clientY);
    if (i > 0) onPick(i);
  });

  const cA = new THREE.Color();
  const mood = (key, a, b, t) => cA.copy(a[key]).lerp(b[key], t);
  const lift = islands.map(() => 0);
  let t = 0;
  let intro = still ? 9 : 0;
  const gl = renderer.getContext();
  const fences = [];
  await cinema.compile();
  let last = performance.now();
  const dir = new THREE.Vector3();

  // Perangkat lambat: turunkan resolusi bertahap sampai lancar
  let frame = 0;
  const times = [];
  function tune(ms, calm) {
    if (still || ms > 1500 || intro < 2.2) return;
    times.push(ms);
    const sum = times.reduce((x, y) => x + y);
    if (times.length < 30 && sum < 700) return;
    const mid = sum / times.length;
    times.length = 0;
    if (mid <= 24) return;
    const floor = Math.min(1, 0.68 / Math.min(devicePixelRatio, 1.25));
    if (quality > floor + 0.01) {
      // langsung ke resolusi yang diperkirakan cukup
      quality = Math.max(floor, quality * Math.max(0.65, Math.min(0.92, Math.sqrt(21 / mid))));
      if (quality < 0.8 && tier > 1) tier = 1;
      resize();
    } else if ((tier > 0 || (tier === 0 && calm)) && mid > 34 && ++strikes > 2) (tier = Math.min(tier, 1) - 1), (strikes = 0);
    else return;
    try {
      sessionStorage.setItem("kota", JSON.stringify([quality, tier]));
    } catch {}
  }

  function draw(now) {
    const raw = now - last;
    // Jendela tidak dipakai: adegan dijeda sampai digulir, disentuh, atau aktif lagi
    if (!document.hasFocus() && !dirty && Math.abs(goal - p) < 0.001 && intro > 4 && now - moved > 1500) return;
    // Paling banyak dua gambar mengantre di GPU: gerak rata tanpa tersendat
    while (fences.length && gl.clientWaitSync(fences[0], 0, 0) !== gl.TIMEOUT_EXPIRED) gl.deleteSync(fences.shift());
    if (fences.length > 1) return;
    // Saat diam 30 gambar per detik sudah halus; saat bergerak secepat layar
    const calm = Math.abs(goal - p) < 0.001 && now - moved > 400 && intro > 4;
    if (calm && raw < 30) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (document.hidden) return;
    if (still && !dirty && Math.abs(goal - p) < 0.0005) return;
    dirty = false;
    if (!still) t += dt;
    intro += Math.min(0.2, raw / 1000);
    p = still ? goal : p + (goal - p) * (1 - Math.exp(-dt * 7));
    if (Math.abs(goal - p) < 0.0004) p = goal;

    // Diam sejenak di setiap pulau, bergerak di antaranya
    const i = Math.min(LAST - 1, Math.floor(p));
    const f = p - i;
    const e = smooth(0.14, 0.86, f);
    const pos = i + e;

    /* Cahaya */
    let k = 0;
    while (k < MOODS.length - 2 && MOODS[k + 1].p < pos) k++;
    const A = MOODS[k];
    const B = MOODS[k + 1];
    const mt = clamp((pos - A.p) / (B.p - A.p));
    seaU.uTop.value.copy(mood("top", A, B, mt));
    seaU.uLow.value.copy(mood("low", A, B, mt));
    seaU.uDeep.value.copy(mood("deep", A, B, mt));
    seaU.uShore.value.copy(mood("shore", A, B, mt));
    sun.color.copy(mood("sun", A, B, mt));
    hemi.color.copy(mood("hemi", A, B, mt));
    hemi.groundColor.copy(mood("bounce", A, B, mt));
    sun.intensity = mix(A.si, B.si, mt);
    hemi.intensity = mix(A.hi, B.hi, mt);
    ctx.night = mix(A.night, B.night, mt);
    glowMat.emissiveIntensity = ctx.night * 4.2;
    haloMat.opacity = Math.max(0, ctx.night - 0.3) * 0.16;
    U.uNight.value = ctx.night;
    U.uTime.value = t;
    scene.environmentIntensity = mix(0.5, 0.1, ctx.night);
    rim.color.copy(hemi.color);
    rim.intensity = mix(1.1, 0.7, ctx.night);
    seaU.uSun.value.copy(sun.color).multiplyScalar(sun.intensity);
    seaU.uNight.value = ctx.night;
    const isNight = pos > LAST - 0.5;
    if (isNight !== night) onNight((night = isNight));

    /* Kamera */
    const a = frameFor(i);
    const b = frameFor(i + 1);
    const hop = i > 0 && i < LAST - 1 ? Math.sin(e * Math.PI) * 0.22 : 0;
    const h = Math.exp(mix(Math.log(a.h), Math.log(b.h), e)) * (1 + hop);
    const w = (h * W) / H;
    const ox = mix(a.ox, b.ox, e);
    const oy = mix(a.oy, b.oy, e);
    camera.left = -w / 2 - ox * w;
    camera.right = w / 2 - ox * w;
    camera.top = h / 2 - oy * h;
    camera.bottom = -h / 2 - oy * h;
    camera.updateProjectionMatrix();
    const target = toWorld(mix(a.u, b.u, e), mix(a.v, b.v, e));
    target.y = 1.2;
    pointer.sx += (pointer.x - pointer.sx) * 0.05;
    pointer.sy += (pointer.y - pointer.sy) * 0.05;
    const over = Math.max(1 - smooth(0, 1, pos), smooth(LAST - 1, LAST, pos));
    const az = Math.PI / 4 + (still ? 0 : pointer.sx * mix(0.16, 0.05, over) + Math.sin(t * 0.25) * mix(0.05, 0.015, over));
    const el = 0.6 + (still ? 0 : pointer.sy * 0.04);
    dir.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    camera.position.copy(target).addScaledVector(dir, 110);
    camera.lookAt(target);

    const sh = Math.max(9, mix(9, 34, over));
    if (Math.abs(sun.shadow.camera.right - sh) > 0.3) {
      Object.assign(sun.shadow.camera, { left: -sh, right: sh, top: sh, bottom: -sh, near: 1, far: 140 });
      sun.shadow.camera.updateProjectionMatrix();
    }
    sun.target.position.copy(target);
    v3.set(-34, mix(A.sy, B.sy, mt), 17).normalize();
    seaU.uSunDir.value.copy(v3);
    seaU.uView.value.copy(dir);
    sun.position.copy(target).addScaledVector(v3, 70);
    rim.target.position.copy(target);
    rim.position.copy(target).add(v3.set(18, 16, -40));
    shade.position.set(sea.position.x, 0.02, sea.position.z);
    const zoom = clamp((40 - h) / 26, 0.25, 1);
    seaU.uZoom.value = zoom;
    U.uDetail.value = zoom;
    const F = cinema.film;
    F.uT.value = t;
    F.uNight.value = ctx.night;
    F.uRay.value = mix(A.ray, B.ray, mt);
    F.uExp.value = mix(A.exp, B.exp, mt);
    F.uSun.value.copy(sun.color);
    F.uTint.value.copy(seaU.uDeep.value);
    sea.position.set(Math.round(target.x), 0, Math.round(target.z));
    seaU.uT.value = t;

    /* Pulau naik dari laut */
    islands.forEach((s, n) => {
      const focus = 1 - smooth(0.42, 0.95, Math.abs(pos - n));
      const all = n === 0 ? 1 - smooth(0.5, 1, pos) : Math.max(1 - smooth(0.05, 0.75, pos + n * 0.012), smooth(LAST - 0.95, LAST - 0.12 - n * 0.02, pos));
      const start = clamp((intro - 0.15 - (n === 0 ? 0 : 0.35 + n * 0.09)) / 0.95);
      const vis = Math.max(focus, all) * start;
      lift[n] = vis;
      s.root.visible = vis > 0.01;
      seaU.uIsl.value[n].z = clamp(vis);
      if (!s.root.visible) return;
      s.root.position.y = -8.5 * (1 - back(vis));
      const hov = n === hovered ? 1 : 0;
      s.hov = mix(s.hov || 0, hov, 0.15);
      s.house.scale.setScalar(1 + s.hov * 0.12);
      s.anim(t + n * 3);
      s.lampAt.forEach((l, j) => s.lamps.value[j].set(s.pos.x + l[0], GROUND + s.root.position.y + l[1], s.pos.z + l[2]));
    });
    for (const s of stones) {
      const on = Math.max(1 - smooth(0.2, 0.4, Math.abs(pos - s.at)), over * smooth(0.7, 1.5, intro - s.at * 0.1));
      s.m.visible = on > 0.01;
      s.m.position.y = -1.6 * (1 - back(on));
    }

    /* Surya melompat */
    const step = e * HOPS;
    const n = Math.min(HOPS - 1, Math.floor(step));
    const ft = step - n;
    const g = surya.group;
    const moving = e > 0.001 && e < 0.999;
    g.position.lerpVectors(stand[i], stand[i + 1], (n + smooth(0.12, 0.88, ft)) / HOPS);
    const groundAt = (q) => {
      tmp.lerpVectors(stand[i], stand[i + 1], q / HOPS);
      let y = 0.25;
      islands.forEach((s, j) => {
        if (Math.hypot(tmp.x - s.pos.x, tmp.z - s.pos.z) < RADIUS - 0.2) y = Math.max(y, GROUND + s.root.position.y);
      });
      return y;
    };
    const arc = moving ? Math.sin(clamp((ft - 0.12) / 0.76) * Math.PI) : 0;
    g.position.y = mix(groundAt(n), groundAt(n + 1), smooth(0.12, 0.88, ft)) + arc * 1.15 - (1 - back(clamp((intro - 1) / 0.6))) * 6;
    const face = moving ? Math.atan2(stand[i + 1].x - stand[i].x, stand[i + 1].z - stand[i].z) : Math.PI / 4;
    let da = face - g.rotation.y;
    da = Math.atan2(Math.sin(da), Math.cos(da));
    g.rotation.y += da * (still ? 1 : 0.12);
    const squash = moving ? 1 - 0.14 * (1 - clamp(arc * 3)) : 1 + Math.sin(t * 2.2) * 0.015;
    g.scale.set(1.3 / Math.sqrt(squash), 1.3 * squash, 1.3 / Math.sqrt(squash));
    surya.left.rotation.z = -0.12 - arc * 1.7;
    const wave = !moving && over > 0.9 ? 2.5 + Math.sin(t * 7) * 0.3 : 0.12;
    surya.right.rotation.z = mix(surya.right.rotation.z, wave + arc * 1.7, 0.2);

    renderer.shadowMap.needsUpdate = still || frame++ % 2 === 0;
    // GPU lemah: efek lensa memudar saat bergerak, kembali saat adegan diam
    const want = tier > 0 || (tier === 0 && calm) ? 1 : 0;
    fx = still ? want : clamp(fx + (want ? dt * 2.5 : -dt * 6), 0, 1);
    cinema.render(h, fx);
    fences.push(gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0));
    gl.flush();
    tune(calm ? raw * 0.6 : raw, calm);
  }
  renderer.setAnimationLoop(draw);
  return { islands, renderer };
}
