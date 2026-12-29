// Sebelas pulau: rumah, tujuh proyek, pelabuhan skill, bukit medali, mercusuar.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { Parts, C, makeSolid } from "./parts.js";

export const GROUND = 0.6;
export const RADIUS = 4.1;

// Posisi dalam koordinat layar isometrik: u = kanan, v = menjauh.
const LAYOUT = [
  [0, 0], // rumah
  [-12, -6.5], // M'Crepes
  [-22, 1], // Bina Marga
  [-12.5, 9], // Chandra Kirana
  [0, 12], // Bolt-Z
  [12.5, 9], // BP Trans
  [22, 1], // Eva Duta
  [12, -6], // Weather
  [23.5, -10], // pelabuhan skill
  [0, -12], // medali
  [-23.5, -10], // mercusuar
];
const R2 = Math.SQRT1_2;
export const toWorld = (u, v) => new THREE.Vector3((u - v) * R2, 0, (-u - v) * R2);

const rng = (seed) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};
const shade = (hex, k) => "#" + new THREE.Color(hex).multiplyScalar(k).getHexString();

function terrain(P, seed, foot) {
  const rand = rng(seed * 7919 + 13);
  const edge = [];
  for (let q = -2; q <= 2; q++)
    for (let r = Math.max(-2, -q - 2); r <= Math.min(2, -q + 2); r++) {
      const ring = Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r));
      const x = Math.sqrt(3) * (q + r / 2);
      const z = 1.5 * r;
      const front = x + z > 0.5;
      const sand = ring === 2 && rand() < (front ? 0.6 : 0.3);
      const h = sand ? 0.36 : GROUND;
      const base = sand ? C.sand : rand() < 0.5 ? C.grass : C.grass2;
      const top = shade(base, 0.92 + rand() * 0.16);
      const kind = sand ? 2 : 1;
      P.cyl(sand ? "#a98f62" : C.dirt, 0.95, 0.84, h + 1.4, x, -1.52, z, 6, 0, 2);
      P.cyl(top, 0.985, 0.99, 0.13, x, h - 0.17, z, 6, 0, kind);
      P.cyl(top, 0.93, 0.985, 0.045, x, h - 0.045, z, 6, 0, kind);
      if (!sand) P.grass(x, z, h - 0.005, 210, rand, foot);
      else for (let i = 0; i < 3; i++) P.ico(C.rock, 0.03 + rand() * 0.05, x + (rand() - 0.5) * 1.2, h, z + (rand() - 0.5) * 1.2);
      if (ring === 2) edge.push({ x, z, h, front, sand });
    }
  for (const e of edge) {
    if (e.front) {
      if (rand() < 0.3) P.ico(C.rock, 0.2 + rand() * 0.12, e.x, e.h + 0.06, e.z);
    } else if (rand() < 0.62 && !e.sand) {
      P.tree(e.x + rand() * 0.3, e.z + rand() * 0.3, 1 + rand() * 0.55, e.h);
      if (rand() < 0.6) P.tree(e.x - 0.45, e.z + 0.35, 0.6 + rand() * 0.3, e.h);
    } else P.bush(e.x, e.z, 1 + rand() * 0.4, e.h);
  }
}

let partMat; // material pulau yang sedang dirakit
const part = (fn) => {
  const p = new Parts(partMat);
  fn(p);
  return p.build();
};

/* ---------- Logo pada balok: satu tekstur berisi semua logo, digambar dari ikon di halaman ---------- */
function logoMaterial(names) {
  const px = 256;
  const cv = Object.assign(document.createElement("canvas"), { width: px * names.length, height: px });
  const c = cv.getContext("2d");
  names.forEach(([id, color = "#ffffff"], i) => {
    const d = document.querySelector(`#i-${id} path`)?.getAttribute("d");
    if (!d) return;
    const k = (px * 0.68) / 24;
    c.setTransform(k, 0, 0, k, px * (i + 0.16), px * 0.16);
    c.fillStyle = color;
    c.fill(new Path2D(d));
  });
  const map = new THREE.CanvasTexture(cv);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false, roughness: 0.6 });
}
// Dua muka yang terlihat kamera: +z dan +x
function logoFaces(list, size, mat, count) {
  const geos = [];
  for (const [i, x, y, z, ry] of list)
    for (const turn of [0, Math.PI / 2]) {
      const q = new THREE.PlaneGeometry(size * 0.94, size * 0.94);
      const uv = q.attributes.uv;
      for (let v = 0; v < 4; v++) uv.setX(v, (uv.getX(v) + i) / count);
      q.translate(0, 0, size / 2 + 0.012).rotateY(turn + ry).translate(x, y, z);
      geos.push(q);
    }
  const mesh = new THREE.Mesh(mergeGeometries(geos), mat);
  mesh.receiveShadow = true;
  return mesh;
}

/* ---------- Bangunan. Muka depan: +z (kiri layar) dan +x (kanan layar) ---------- */
const builders = [
  // 0 · Rumah studio
  (P, g) => {
    P.box(C.cream, 2.9, 0.14, 2.3, -0.2, 0, -0.3);
    P.box(C.white, 2.5, 1.25, 1.9, -0.2, 0.14, -0.3);
    P.roof(C.navy, 2.95, 1.05, 2.4, -0.2, 1.39, -0.3);
    P.box(C.orange, 0.32, 0.8, 0.32, -0.95, 1.7, -0.75);
    P.box(C.orange, 0.5, 0.85, 0.08, 0.35, 0.14, 0.67);
    P.box("glow", 0.95, 0.55, 0.08, -0.65, 0.5, 0.67);
    P.box(C.white, 0.05, 0.55, 0.1, -0.65, 0.5, 0.67);
    P.box("glow", 0.08, 0.55, 0.9, 1.06, 0.5, -0.3);
    P.box(C.cream, 0.7, 0.08, 0.4, 0.35, 0, 0.95);
    for (let i = 0; i < 3; i++) P.cyl(C.sand, 0.24, 0.24, 0.05, 0.5 + i * 0.3, 0, 1.4 + i * 0.42, 6);
    // Meja kerja luar + laptop
    P.box(C.wood, 0.95, 0.07, 0.55, 1.95, 0.5, 0.35);
    for (const [a, b] of [[-0.4, -0.2], [0.4, -0.2], [-0.4, 0.2], [0.4, 0.2]]) P.box(C.trunk, 0.06, 0.5, 0.06, 1.95 + a, 0, 0.35 + b);
    P.box(C.silver, 0.46, 0.03, 0.3, 1.95, 0.57, 0.4);
    P.add(new THREE.BoxGeometry(0.46, 0.32, 0.03), C.dark, 1.95, 0.75, 0.22, -0.2);
    P.add(new THREE.BoxGeometry(0.4, 0.26, 0.02), "glow", 1.95, 0.755, 0.24, -0.2);
    P.lamp(-1.9, 1.2);
    const puffs = [0, 1, 2].map((i) => {
      const m = part((p) => p.ico(C.white, 0.2));
      g.add(m);
      return [m, i / 3];
    });
    return (t) => {
      for (const [m, o] of puffs) {
        const k = (t * 0.22 + o) % 1;
        m.position.set(-0.95 + k * 0.5, 2.6 + k * 1.3, -0.75);
        m.scale.setScalar(Math.sin(k * Math.PI) * (0.6 + k));
      }
    };
  },

  // 1 · M'Crepes: kios + stok bahan
  (P, g) => {
    P.box(C.white, 2.4, 0.85, 1.5, -0.3, 0, -0.3);
    P.box(C.orange, 2.5, 0.12, 1.62, -0.3, 0.85, -0.3);
    for (const [a, b] of [[-1.4, 0.35], [0.8, 0.35], [-1.4, -0.95], [0.8, -0.95]]) P.box(C.white, 0.1, 1.2, 0.1, a, 0.9, b);
    P.box(C.cream, 2.2, 1.1, 0.08, -0.3, 0.95, -0.95);
    P.box("glow", 1.6, 0.14, 0.06, -0.3, 1.7, -0.88);
    P.box(C.navy, 2.6, 0.12, 1.7, -0.3, 2.05, -0.3);
    for (let i = 0; i < 8; i++)
      P.add(new THREE.BoxGeometry(0.325, 0.05, 0.75), i % 2 ? C.white : C.orange, -1.44 + i * 0.325, 1.95, 0.82, 0.42);
    // Crepe raksasa di atap
    P.add(new THREE.ConeGeometry(0.42, 1.25, 7), C.peach, -0.3, 2.8, -0.3, Math.PI, 0, 0);
    P.ico(C.white, 0.34, -0.42, 3.5, -0.3);
    P.ico(C.sky, 0.28, -0.05, 3.5, -0.2);
    P.ico(C.red, 0.13, -0.25, 3.84, -0.25);
    P.cyl(C.dark, 0.32, 0.32, 0.07, -0.9, 0.97, 0, 12);
    P.cyl(C.peach, 0.27, 0.27, 0.05, -0.9, 1.04, 0, 12);
    P.crate(1.75, 0, -0.5, 0.5).crate(1.75, 0.5, -0.5, 0.42).crate(2.2, 0, 0.1, 0.44).crate(1.65, 0, 0.15, 0.38, C.wood);
    P.cyl(C.white, 0.05, 0.05, 0.4, -1.7, 0, 1.6, 5).cyl(C.blue, 0.36, 0.36, 0.06, -1.7, 0.4, 1.6, 8);
    P.lamp(1.4, 1.3);
    const flip = part((p) => p.cyl(C.peach, 0.27, 0.27, 0.05, 0, 0, 0, 12));
    g.add(flip);
    return (t) => {
      const k = (t * 0.55) % 1;
      flip.position.set(-0.2, 1.05 + Math.sin(k * Math.PI) * 0.55, 0.05);
      flip.rotation.x = k * Math.PI * 2;
    };
  },

  // 2 · Bina Marga: kantor arsip + jalan
  (P, g) => {
    P.box(C.cream, 3.2, 0.2, 2, -0.35, 0, -0.75);
    P.box(C.white, 2.8, 1.5, 1.5, -0.35, 0.2, -0.85);
    for (let i = 0; i < 5; i++) P.cyl(C.white, 0.1, 0.12, 1.5, -1.55 + i * 0.6, 0.2, 0.08, 6);
    P.box(C.navy, 3.2, 0.2, 2, -0.35, 1.7, -0.75);
    P.roof(C.navy, 3.2, 0.7, 2, -0.35, 1.9, -0.75);
    for (let i = 0; i < 4; i++) P.box("glow", 0.32, 0.7, 0.06, -1.25 + i * 0.6, 0.6, -0.09);
    for (let i = 0; i < 2; i++) P.box("glow", 0.06, 0.6, 0.4, 1.06, 0.6, -1.2 + i * 0.7);
    // Jalan bermarka
    P.box(C.dark, 5.4, 0.06, 0.95, 0, 0, 1.15);
    for (let i = 0; i < 6; i++) P.box(C.white, 0.42, 0.02, 0.08, -2.25 + i * 0.9, 0.06, 1.15);
    // Map arsip bertumpuk
    [C.orange, C.blue, C.white, C.orange, C.sky].forEach((c, i) => P.box(c, 0.85, 0.16, 0.6, 1.85, i * 0.17, -0.7, i * 0.12 - 0.2));
    P.cyl(C.silver, 0.03, 0.03, 2.2, -2.2, 0, 0.2, 5);
    const flag = part((p) => p.box(C.red, 0.7, 0.2, 0.04, 0.35, 0.2, 0).box(C.white, 0.7, 0.2, 0.04, 0.35, 0, 0));
    flag.position.set(-2.18, 1.75, 0.2);
    const roller = part((p) => {
      p.box(C.gold, 0.75, 0.35, 0.5, 0, 0.25, 0).box(C.gold, 0.4, 0.1, 0.5, -0.1, 0.95, 0).box("glow", 0.32, 0.34, 0.42, -0.1, 0.6, 0);
      p.disc(C.grey, 0.28, 0.55, 0.45, 0.28, 0, 10).disc(C.ink, 0.24, 0.55, -0.35, 0.24, 0, 10);
    });
    g.add(flag, roller);
    return (t) => {
      flag.rotation.y = Math.sin(t * 2.2) * 0.25;
      roller.position.set(Math.sin(t * 0.5) * 1.7, 0.07, 1.15);
    };
  },

  // 3 · Chandra Kirana: konstruksi
  (P, g) => {
    P.box(C.rock, 2.5, 0.14, 2, -0.55, 0, -0.2);
    for (let f = 0; f < 3; f++) {
      const y = 0.14 + f * 0.95;
      for (const a of [-1.55, -0.55, 0.45]) for (const b of [-1, 0.6]) if (f < 2 || a < 0) P.box(C.cream, 0.15, 0.82, 0.15, a, y, b);
      if (f < 2) P.box(C.white, 2.35, 0.13, 1.95, -0.55, y + 0.82, -0.2);
      else P.box(C.white, 1.35, 0.13, 1.95, -1.05, y + 0.82, -0.2);
    }
    P.box(C.blue, 0.85, 0.8, 0.08, -1.05, 0.14, 0.62).box(C.orange, 0.85, 0.8, 0.08, -0.05, 1.09, 0.62);
    P.box("glow", 0.08, 0.5, 0.9, 0.5, 0.3, -0.2);
    // Tower crane
    P.box(C.rock, 0.7, 0.16, 0.7, 1.7, 0, -0.9);
    for (let i = 0; i < 9; i++) P.box(i % 2 ? C.orange : C.gold, 0.24, 0.5, 0.24, 1.7, 0.16 + i * 0.5, -0.9);
    P.crate(1.5, 0, 0.8, 0.42).crate(1.95, 0, 0.7, 0.36, C.wood);
    for (let i = 0; i < 4; i++) P.box(C.wood, 1.1, 0.07, 0.14, -1.3, i * 0.075, 1.6 + (i % 2) * 0.05, 0.05);
    P.cone(C.orange, 0.15, 0.36, 0.5, 0, 1.6).cone(C.orange, 0.15, 0.36, 1, 0, 1.9);
    const arm = part((p) => {
      p.box(C.gold, 3.6, 0.2, 0.2, -1.3, 0, 0).box(C.gold, 1.2, 0.2, 0.2, 0.9, 0, 0);
      p.box(C.grey, 0.5, 0.42, 0.42, 1.25, -0.25, 0).box(C.white, 0.42, 0.42, 0.42, 0, -0.38, 0.25);
      p.box(C.gold, 0.16, 0.7, 0.16, 0, 0.2, 0);
      p.add(new THREE.BoxGeometry(2.6, 0.04, 0.04), C.dark, -1.25, 0.52, 0, 0, 0, 0.24);
    });
    arm.position.set(1.7, 4.7, -0.9);
    const load = part((p) => p.box(C.dark, 0.03, 1.4, 0.03, 0, 0, 0).box(C.blue, 0.75, 0.2, 0.4, 0, -0.2, 0));
    load.position.set(-2.4, -1.4, 0);
    arm.add(load);
    g.add(arm);
    return (t) => {
      arm.rotation.y = 0.15 + Math.sin(t * 0.35) * 0.45;
      load.position.y = -1.4 - Math.sin(t * 0.6) * 0.12;
    };
  },

  // 4 · Bolt-Z: mesin cuci raksasa + jemuran
  (P, g) => {
    P.box(C.white, 2.2, 2.3, 1.8, -0.4, 0.1, -0.5);
    P.box(C.cream, 2.3, 0.12, 1.9, -0.4, 0, -0.5).box(C.blue, 2.3, 0.5, 1.9, -0.4, 2.4, -0.5);
    P.disc(C.gold, 0.14, 0.12, 0.3, 2.65, 0.47, 10).disc(C.white, 0.1, 0.12, -0.05, 2.65, 0.47, 10);
    P.box("glow", 0.6, 0.2, 0.06, -1, 2.55, 0.47);
    P.disc(C.silver, 0.84, 0.14, -0.4, 1.2, 0.42, 20).disc(C.navy, 0.66, 0.16, -0.4, 1.2, 0.43, 20);
    P.box("glow", 0.06, 0.6, 0.9, 0.72, 0.9, -0.5);
    P.cyl(C.wood, 0.04, 0.05, 1.5, 1.4, 0, 1.35, 5).cyl(C.wood, 0.04, 0.05, 1.5, 2.6, 0, -0.75, 5);
    P.add(new THREE.BoxGeometry(0.03, 0.03, 2.42), C.dark, 2, 1.45, 0.3, 0, -0.52, 0);
    P.cyl(C.wood, 0.36, 0.28, 0.34, -1.4, 0, 1.4, 8).ico(C.white, 0.22, -1.45, 0.38, 1.4).ico(C.sky, 0.18, -1.25, 0.38, 1.45);
    const drum = part((p) => {
      p.box(C.gold, 0.5, 0.24, 0.05, 0.2, 0.1, 0).box(C.white, 0.4, 0.22, 0.05, -0.25, -0.1, 0).box(C.orange, 0.3, 0.3, 0.05, 0.05, -0.42, 0);
    });
    drum.position.set(-0.4, 1.2, 0.53);
    const cloths = [C.orange, C.white, C.blue, C.gold].map((c, i) => {
      const m = part((p) => p.box(c, 0.04, 0.55, 0.42, 0, -0.55, 0).box(c, 0.04, 0.2, 0.62, 0, -0.2, 0));
      const k = 0.17 + i * 0.22;
      m.position.set(1.4 + 1.2 * k, 1.44, 1.35 - 2.1 * k);
      m.rotation.y = -0.52;
      g.add(m);
      return m;
    });
    const bubbles = [0, 1, 2, 3, 4].map((i) => {
      const m = part((p) => p.ico(i % 2 ? C.white : C.sky, 0.15));
      g.add(m);
      return m;
    });
    g.add(drum);
    return (t) => {
      drum.rotation.z = -t * 2.4;
      cloths.forEach((m, i) => (m.rotation.z = Math.sin(t * 2 + i * 0.8) * 0.18));
      bubbles.forEach((m, i) => {
        const k = (t * 0.2 + i / 5) % 1;
        m.position.set(-1.1 + i * 0.35 + Math.sin(t + i) * 0.12, 2.9 + k * 1.5, -0.4);
        m.scale.setScalar(Math.sin(k * Math.PI) * 1.1);
      });
    };
  },

  // 5 · BP Trans: garasi + minivan berkeliling
  (P, g) => {
    P.cyl(C.dark, 2.75, 2.75, 0.05, 0, 0, 0, 28).cyl(C.grass, 1.75, 1.75, 0.1, 0, 0, 0, 20);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      P.box(C.white, 0.36, 0.02, 0.07, Math.cos(a) * 2.25, 0.05, Math.sin(a) * 2.25, -a + Math.PI / 2);
    }
    P.box(C.white, 1.8, 1.15, 1.4, -0.1, 0.1, -0.2).box(C.orange, 2, 0.16, 1.6, -0.1, 1.25, -0.2);
    P.box(C.dark, 1.1, 0.8, 0.06, -0.3, 0.1, 0.5);
    for (let i = 0; i < 4; i++) P.box(C.grey, 1.1, 0.04, 0.08, -0.3, 0.25 + i * 0.18, 0.5);
    P.box("glow", 0.06, 0.45, 0.8, 0.82, 0.45, -0.2);
    // Pin lokasi di atap
    P.cone(C.dark, 0.05, 0.05, -0.1, 1.41, -0.2);
    P.lamp(1.1, 1.1, 1.3, 0.05).bush(-1.2, 0.8, 0.9, 0.1);
    const pin = part((p) => {
      p.add(new THREE.ConeGeometry(0.36, 0.8, 8), C.orange, 0, 0.4, 0, Math.PI);
      p.add(new THREE.IcosahedronGeometry(0.44, 1), C.orange, 0, 0.92, 0).add(new THREE.IcosahedronGeometry(0.2, 1), C.white, 0.2, 1, 0.26);
    });
    const van = part((p) => {
      p.box(C.silver, 1.25, 0.34, 0.6, 0, 0.14, 0).box(C.silver, 0.85, 0.3, 0.54, -0.1, 0.48, 0).box("glow", 0.87, 0.2, 0.56, -0.1, 0.52, 0);
      p.box(C.orange, 1.27, 0.08, 0.62, 0, 0.27, 0).box(C.navy, 0.6, 0.12, 0.4, -0.1, 0.78, 0);
      for (const a of [-0.38, 0.38]) p.disc(C.ink, 0.15, 0.66, a, 0.15, 0, 10);
      p.box("glow", 0.04, 0.1, 0.42, 0.63, 0.24, 0);
    });
    g.add(pin, van);
    return (t) => {
      const a = -t * 0.55;
      van.position.set(Math.cos(a) * 2.25, 0.05, Math.sin(a) * 2.25);
      van.rotation.y = -a + Math.PI / 2;
      pin.position.set(-0.1, 1.55 + Math.abs(Math.sin(t * 1.8)) * 0.22, -0.2);
      pin.rotation.y = Math.sin(t * 0.6) * 0.5;
    };
  },

  // 6 · Eva Duta: pabrik kimia
  (P, g) => {
    P.box(C.white, 2.3, 1.2, 1.5, -0.7, 0, -0.8);
    for (let i = 0; i < 3; i++) P.roof(C.navy, 1.5, 0.55, 0.77, -1.47 + i * 0.77, 1.2, -0.8, Math.PI / 2);
    for (let i = 0; i < 4; i++) P.box("glow", 0.36, 0.34, 0.06, -1.55 + i * 0.56, 0.55, -0.04);
    for (const [x, z, h] of [[1.25, -1.1, 1.7], [2.05, -0.4, 1.35]]) {
      P.cyl(C.sky, 0.46, 0.46, h, x, 0.1, z, 10).cyl(C.blue, 0.48, 0.48, 0.14, x, h * 0.6, z, 10);
      P.cyl(C.white, 0.1, 0.46, 0.26, x, h + 0.1, z, 10);
    }
    P.box(C.orange, 0.12, 0.12, 1.4, 1.25, 1, -0.2).box(C.orange, 1.7, 0.12, 0.12, 0.4, 0.95, 0.5).box(C.orange, 0.12, 0.95, 0.12, -0.4, 0, 0.5);
    P.cyl(C.white, 0.16, 0.22, 2.2, -1.6, 1.2, -1.2, 8).cyl(C.orange, 0.18, 0.19, 0.26, -1.6, 2.9, -1.2, 8);
    [[-1.4, 1.1, C.blue], [-1, 1.35, C.orange], [-1.5, 1.6, C.blue], [0.6, 1.4, C.navy], [1, 1.15, C.blue]].forEach(([x, z, c]) =>
      P.cyl(c, 0.2, 0.2, 0.46, x, 0, z, 8).cyl(C.silver, 0.21, 0.21, 0.05, x, 0.2, z, 8),
    );
    const flask = part((p) => {
      p.cyl(C.white, 0.16, 0.16, 0.5, 0, 0.62, 0, 8).cyl(C.sky, 0.16, 0.55, 0.42, 0, 0.24, 0, 8).cyl(C.blue, 0.55, 0.6, 0.24, 0, 0, 0, 8);
    });
    const puffs = [0, 1, 2, 3].map((i) => {
      const m = part((p) => p.ico(C.white, 0.26));
      g.add(m);
      return [m, i / 4];
    });
    g.add(flask);
    return (t) => {
      flask.position.set(1.65, 2.35 + Math.sin(t * 1.4) * 0.1, -0.75);
      flask.rotation.y = t * 0.5;
      for (const [m, o] of puffs) {
        const k = (t * 0.17 + o) % 1;
        m.position.set(-1.6 + k * 0.9, 3.4 + k * 1.4, -1.2);
        m.scale.setScalar(Math.sin(k * Math.PI) * (0.6 + k));
      }
    };
  },

  // 7 · El Mini Weather: stasiun cuaca
  (P, g) => {
    P.cyl(C.cream, 1.15, 1.25, 0.16, -0.4, 0, -0.4, 8).cyl(C.white, 0.95, 1.05, 1.15, -0.4, 0.16, -0.4, 8);
    P.cyl(C.navy, 1.1, 1.1, 0.12, -0.4, 1.31, -0.4, 8);
    P.add(new THREE.SphereGeometry(0.92, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), C.sky, -0.4, 1.43, -0.4);
    P.box("glow", 0.6, 0.5, 0.1, -0.4, 0.5, 0.57).box(C.orange, 0.1, 0.75, 0.42, 0.57, 0.16, -0.4);
    P.cyl(C.silver, 0.04, 0.05, 2.5, 1.7, 0, 0.5, 5).box(C.white, 0.5, 0.5, 0.5, -1.7, 0.5, 1.1);
    for (let i = 0; i < 3; i++) P.box(C.grey, 0.53, 0.05, 0.53, -1.7, 0.6 + i * 0.14, 1.1);
    for (const [a, b] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]]) P.box(C.wood, 0.05, 0.5, 0.05, -1.7 + a, 0, 1.1 + b);
    const vane = part((p) => {
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        p.box(C.dark, 0.55, 0.03, 0.03, Math.cos(a) * 0.27, 0, Math.sin(a) * 0.27, -a);
        p.ico(C.orange, 0.13, Math.cos(a) * 0.55, 0, Math.sin(a) * 0.55);
      }
    });
    vane.position.set(1.7, 2.5, 0.5);
    const cloud = part((p) => p.ico(C.white, 0.62, 0, 0, 0).ico(C.white, 0.46, 0.65, -0.12, 0.05).ico(C.white, 0.5, -0.65, -0.1, 0).ico(C.cream, 0.36, 0.2, -0.2, 0.42));
    const sun = part((p) => {
      p.add(new THREE.IcosahedronGeometry(0.55, 1), C.gold);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        p.add(new THREE.BoxGeometry(0.28, 0.1, 0.1), C.orange, Math.cos(a) * 0.85, Math.sin(a) * 0.85, 0, 0, 0, a);
      }
    });
    const drops = Array.from({ length: 9 }, () => part((p) => p.box(C.blue, 0.05, 0.22, 0.05)));
    g.add(vane, cloud, sun, ...drops);
    return (t) => {
      vane.rotation.y = t * 2.6;
      const cx = 0.5 + Math.sin(t * 0.4) * 0.35;
      cloud.position.set(cx, 3.6, -0.5);
      sun.position.set(-0.9, 4.15, -1.3);
      sun.rotation.set(0, Math.PI / 4, t * 0.4);
      drops.forEach((d, i) => {
        const k = (t * 0.9 + i * 0.37) % 1;
        d.position.set(cx - 0.75 + (i % 5) * 0.36, 3.2 - k * 1.7, -0.5 + (i % 3) * 0.25);
        d.scale.setScalar(k > 0.9 ? 0 : 1);
      });
    };
  },

  // 8 · Pelabuhan skill: derek menyusun balok berlogo
  (P, g) => {
    const S = 1.12;
    const block = (p, c, x, y, z, ry = 0) => p.box(c, S, S, S, x, y, z, ry);
    P.box(C.rock, 4.1, 0.12, 1.7, -0.55, 0, -0.95);
    const set = [
      ["php", "#5a5f9e", -1.75, 0.12, -0.95, 0],
      ["laravel", "#d8321f", -0.55, 0.12, -0.95, 0],
      ["vue", "#24384a", 0.65, 0.12, -0.95, 0, "#4fd394"],
      ["mysql", "#2f6690", -1.15, 0.12 + S, -0.95, 0.06],
      ["git", "#d9471f", 0.07, 0.12 + S, -0.95, -0.05],
      ["github", "#1b1d24", -1.95, 0, 0.95, 0.22],
      ["claude", "#c9643f", -0.4, 0, 1, -0.14],
    ];
    for (const [, c, x, y, z, r] of set) block(P, c, x, y, z, r);
    // Derek gantri di atas rel
    for (const x of [-2.75, 1.65]) {
      for (const z of [-1.65, -0.25]) P.box(C.orange, 0.17, 4.5, 0.17, x, 0.12, z);
      P.box(C.grey, 0.28, 0.2, 1.8, x, 0.06, -0.95).box(C.orange, 0.13, 0.13, 1.4, x, 2.6, -0.95);
    }
    for (const z of [-1.65, -0.25]) P.box(C.orange, 5.1, 0.24, 0.17, -0.55, 4.6, z);
    for (let i = 0; i < 4; i++) P.box(C.gold, 0.1, 0.1, 1.4, -2.1 + i * 1.05, 4.66, -0.95);
    P.box(C.white, 0.62, 0.6, 0.56, 1.98, 3.9, -0.6).box("glow", 0.06, 0.32, 0.42, 2.28, 4.05, -0.6).box("glow", 0.46, 0.32, 0.06, 1.98, 4.05, -0.32);
    P.cyl(C.wood, 0.05, 0.05, 1, 2.6, 0, 0.4, 8).lamp(-2.75, 0.75).lamp(2.35, 0.75);

    const names = [...set.map((s) => [s[0], s[6]]), ["docker"]];
    const mat = logoMaterial(names);
    g.add(logoFaces(set.map(([, , x, y, z, r], i) => [i, x, y + S / 2, z, r]), S, mat, names.length));
    const hook = part((p) => p.box(C.dark, 0.03, 1.05, 0.03, -0.32, S + 0.2, 0).box(C.dark, 0.03, 1.05, 0.03, 0.32, S + 0.2, 0).box(C.gold, 0.9, 0.16, 0.36, 0, S + 0.04, 0));
    const load = part((p) => block(p, "#1f5fd0", 0, 0, 0));
    load.traverse((o) => (o.userData.cast = true));
    hook.add(load, logoFaces([[names.length - 1, 0, S / 2, 0, 0]], S, mat, names.length));
    const trolley = part((p) => p.box(C.navy, 0.95, 0.26, 1.7, 0, 4.84, 0));
    g.add(hook, trolley);
    return (t) => {
      const x = -0.55 + Math.sin(t * 0.45) * 0.55;
      hook.position.set(x, 2.62 + Math.sin(t * 0.8) * 0.12, -0.95);
      hook.rotation.y = Math.sin(t * 0.9) * 0.1;
      trolley.position.set(x, 0, -0.95);
    };
  },

  // 9 · Bukit medali + toga
  (P, g) => {
    P.box(C.white, 1.15, 1.35, 1.1, -0.2, 0, -0.3).box(C.cream, 1.15, 0.9, 1.1, -1.4, 0, -0.3).box(C.cream, 1.15, 0.6, 1.1, 1, 0, -0.3);
    P.box(C.orange, 1.17, 0.12, 1.12, -0.2, 1.24, -0.3).box(C.blue, 1.17, 0.12, 1.12, -1.4, 0.8, -0.3).box(C.navy, 1.17, 0.12, 1.12, 1, 0.5, -0.3);
    P.box(C.navy, 0.5, 0.12, 0.5, 1, 0.62, -0.3).box(C.orange, 0.42, 0.12, 0.42, 1, 0.74, -0.3, 0.3);
    P.lamp(-2.2, 1).lamp(2.1, 0.9);
    const medal = (c, n) =>
      part((p) => {
        p.add(new THREE.BoxGeometry(0.2, 0.75, 0.05), C.red, -0.17, 1.35, 0, 0, 0, 0.35).add(new THREE.BoxGeometry(0.2, 0.75, 0.05), C.white, 0.17, 1.35, 0, 0, 0, -0.35);
        p.disc(c, 0.52, 0.14, 0, 0.55, 0, 14).ring(c, 0.5, 0.08, 0, 0.55, 0, 14);
        if (n === 1) p.box(C.white, 0.12, 0.5, 0.18, 0, 0.3, 0);
        else p.box(C.navy, 0.1, 0.42, 0.18, -0.1, 0.34, 0).box(C.navy, 0.1, 0.42, 0.18, 0.1, 0.34, 0);
      });
    const gold = medal(C.gold, 1);
    const silver = medal(C.silver, 2);
    const cap = part((p) => {
      p.cyl(C.ink, 0.36, 0.42, 0.34, 0, 0, 0, 8).box(C.ink, 1.05, 0.08, 1.05, 0, 0.34, 0).box(C.gold, 0.04, 0.45, 0.04, 0.5, 0, 0.5).box(C.gold, 0.5, 0.03, 0.03, 0.27, 0.42, 0.27, -0.78);
    });
    g.add(gold, silver, cap);
    return (t) => {
      gold.position.set(-0.2, 1.45 + Math.sin(t * 1.3) * 0.08, -0.3);
      silver.position.set(-1.4, 1 + Math.sin(t * 1.3 + 1) * 0.08, -0.3);
      gold.rotation.y = 0.6 + Math.sin(t * 0.8) * 0.5;
      silver.rotation.y = 0.6 + Math.sin(t * 0.8 + 1) * 0.5;
      cap.position.set(1, 1.05 + Math.sin(t * 1.3 + 2) * 0.08, -0.3);
      cap.rotation.y = t * 0.4;
    };
  },

  // 10 · Mercusuar
  (P, g, ctx) => {
    P.cyl(C.rock, 1.3, 1.5, 0.35, -0.2, 0, -0.3, 8);
    [C.white, C.orange, C.white, C.orange, C.white].forEach((c, i) => P.cyl(c, 0.72 - i * 0.08, 0.8 - i * 0.08, 0.78, -0.2, 0.35 + i * 0.78, -0.3, 10));
    P.cyl(C.navy, 0.68, 0.6, 0.12, -0.2, 4.25, -0.3, 10).cyl("glow", 0.34, 0.34, 0.55, -0.2, 4.37, -0.3, 8).cone(C.navy, 0.58, 0.55, -0.2, 4.92, -0.3, 10);
    P.box(C.navy, 0.42, 0.75, 0.1, -0.2, 0.35, 0.5).box("glow", 0.2, 0.32, 0.08, -0.2, 2.2, 0.33);
    P.box(C.white, 1.1, 0.75, 0.9, 1.35, 0, -0.5).roof(C.navy, 1.3, 0.5, 1.15, 1.35, 0.75, -0.5).box("glow", 0.4, 0.34, 0.06, 1.35, 0.25, -0.03);
    // Kotak surat
    P.box(C.wood, 0.1, 0.7, 0.1, 0.9, 0, 1.3).box(C.orange, 0.5, 0.36, 0.34, 0.9, 0.7, 1.3).box(C.white, 0.04, 0.3, 0.1, 1.17, 0.85, 1.42);
    // Berkas cahaya
    const beamGeo = new THREE.BufferGeometry();
    beamGeo.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0.12, 0, 0, -0.12, 26, 0, 3.4, 0, 0, -0.12, 26, 0, -3.4, 26, 0, 3.4], 3));
    beamGeo.setAttribute("uv", new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 1, 1], 2));
    const beamMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: { uA: { value: 0 } },
      vertexShader: "varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
      fragmentShader:
        "varying vec2 vUv; uniform float uA; void main(){ float e=exp(-pow((vUv.y-.5)*4.2,2.)); gl_FragColor=vec4(vec3(1.,.78,.45)*e*pow(max(1.-vUv.x,0.),1.6)*uA,1.); }",
    });
    const beam = new THREE.Group();
    for (const r of [0, Math.PI]) {
      const m = new THREE.Mesh(beamGeo, beamMat);
      m.rotation.y = r;
      m.layers.set(1);
      beam.add(m);
    }
    beam.position.set(-0.2, 4.65, -0.3);
    g.add(beam);
    return (t) => {
      beam.rotation.y = t * 0.5;
      beam.visible = ctx.night > 0.02;
      beamMat.uniforms.uA.value = ctx.night * 0.75;
    };
  },
];

export function createIslands(ctx) {
  return LAYOUT.map(([u, v], i) => {
    const pos = toWorld(u, v);
    const root = new THREE.Group();
    root.position.copy(pos);
    const lamps = { value: [0, 1, 2].map(() => new THREE.Vector3(0, -99, 0)) };
    partMat = makeSolid(lamps);
    const land = new Parts(partMat);
    const house = new THREE.Group();
    house.position.y = GROUND;
    const P = new Parts(partMat);
    const anim = builders[i](P, house, ctx);
    house.add(P.build());
    terrain(land, i + 3, P.foot);
    house.traverse((o) => o.isMesh && !o.userData.cast && !(o.geometry.attributes.position.count > 1500) && (o.castShadow = false));
    const halo = new THREE.Sprite(ctx.haloMat);
    halo.scale.setScalar(8);
    halo.layers.set(1);
    halo.position.set(1.2, 1.4, 1.2);
    root.add(land.build(), house, halo);
    return { root, house, anim, pos, u, v, lamps, lampAt: P.lamps };
  });
}

/* ---------- Figur Surya: hoodie hitam ---------- */
export function createSurya() {
  partMat = undefined;
  const g = new THREE.Group();
  const body = part((p) => {
    p.box(C.ink, 0.17, 0.34, 0.2, -0.11, 0, 0).box(C.ink, 0.17, 0.34, 0.2, 0.11, 0, 0);
    p.box(C.white, 0.18, 0.08, 0.28, -0.11, 0, 0.03).box(C.white, 0.18, 0.08, 0.28, 0.11, 0, 0.03);
    p.box("#2b2e3a", 0.52, 0.52, 0.34, 0, 0.34, 0).box("#363a49", 0.3, 0.13, 0.03, 0, 0.42, 0.18);
    p.box(C.orange, 0.08, 0.03, 0.02, -0.12, 0.7, 0.18).box(C.white, 0.08, 0.03, 0.02, 0.12, 0.7, 0.18);
    p.box("#2b2e3a", 0.42, 0.12, 0.38, 0, 0.84, -0.03);
    p.box("#f4bf97", 0.42, 0.4, 0.38, 0, 0.92, 0);
    p.box(C.ink, 0.46, 0.13, 0.42, 0, 1.31, -0.01).box(C.ink, 0.47, 0.3, 0.12, 0, 1.03, -0.17).box(C.ink, 0.24, 0.08, 0.03, 0.08, 1.25, 0.19);
    p.box(C.ink, 0.05, 0.06, 0.02, -0.1, 1.1, 0.195).box(C.ink, 0.05, 0.06, 0.02, 0.1, 1.1, 0.195);
  });
  const arm = (s) => {
    const a = part((p) => p.box("#2b2e3a", 0.15, 0.42, 0.2, 0, -0.42, 0).box(C.skin, 0.12, 0.1, 0.14, 0, -0.5, 0));
    a.position.set(s * 0.34, 0.84, 0);
    g.add(a);
    return a;
  };
  g.add(body);
  return { group: g, left: arm(-1), right: arm(1) };
}

export function createStone() {
  return part((p) => p.cyl("#8a775a", 0.5, 0.42, 1.3, 0, -1.15, 0, 6, 0, 2).cyl(C.sand, 0.53, 0.53, 0.1, 0, 0.11, 0, 6).cyl(C.sand, 0.49, 0.53, 0.04, 0, 0.21, 0, 6));
}
