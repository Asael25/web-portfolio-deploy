// Perakit maket: primitif bertepi halus, digabung jadi satu mesh per kelompok.
// Tekstur (rumput, pasir, kayu, cat, logam) dihitung di shader, tanpa berkas gambar.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

export const C = {
  white: "#e9e6df",
  cream: "#d5cebf",
  navy: "#22396f",
  blue: "#2f62b8",
  sky: "#8fb9d6",
  orange: "#e0591a",
  peach: "#e0a878",
  grass: "#6d8f3f",
  grass2: "#5c8038",
  leaf: "#2f5a35",
  leaf2: "#47733a",
  sand: "#d9c08c",
  rock: "#8d9097",
  dirt: "#7d5a3c",
  wood: "#8a5a34",
  trunk: "#553a27",
  grey: "#747c8c",
  dark: "#2c2f38",
  ink: "#17181f",
  skin: "#d59b74",
  gold: "#e0a526",
  silver: "#b9c0c9",
  red: "#c2302b",
};

// Jenis permukaan: 0 cat, 1 rumput, 2 pasir/tanah/batu, 3 kayu, 4 logam, 5 daun
const KIND = {
  [C.grass]: 1, [C.grass2]: 1, [C.sand]: 2, [C.dirt]: 2, [C.rock]: 2, [C.dark]: 2,
  [C.wood]: 3, [C.trunk]: 3, [C.grey]: 4, [C.silver]: 4, [C.gold]: 4, [C.leaf]: 5, [C.leaf2]: 5,
};

// Satu tekstur derau 256² menggantikan hash per piksel (jauh lebih ringan).
// Kanal G = R yang digeser, sehingga satu pembacaan cukup untuk derau 3D.
const noiseTex = (() => {
  const N = 256;
  const r = new Uint8Array(N * N);
  let s = 7;
  for (let i = 0; i < r.length; i++) r[i] = ((s = (s * 48271) % 2147483647) >> 8) & 255;
  const d = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const i = (y * N + x) * 4;
      d[i] = r[y * N + x];
      d[i + 1] = r[((y + 17) % N) * N + ((x + 37) % N)];
      // B,A = kemiringan, supaya ombak cukup sekali baca per lapis
      d[i + 2] = 128 + (r[y * N + ((x + 1) % N)] - r[y * N + ((x + N - 1) % N)]) / 4;
      d[i + 3] = 128 + (r[((y + 1) % N) * N + x] - r[((y + N - 1) % N) * N + x]) / 4;
    }
  const t = new THREE.DataTexture(d, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
})();

export const NOISE = `
  uniform sampler2D uNoise;
  float vn(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
    vec2 g=texture2D(uNoise,(i.xy+vec2(37.,17.)*i.z+f.xy+.5)/256.).rg; return mix(g.x,g.y,f.z); }
  float vn2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return texture2D(uNoise,(i+f+.5)/256.).r; }
  // x = tinggi, yz = kemiringan
  vec3 vng(vec2 p){ vec4 t=texture2D(uNoise,(p+.5)/256.); return vec3(t.r,(t.ba-.502)*2.); }
  // Bayangan awan yang melintas pelan
  float cloudShade(vec2 p,float t){ float n=vn2(p*.06+vec2(t*.03,t*.012))*.68+vn2(p*.15-vec2(t*.02,0.))*.32;
    return mix(.42,1.,smoothstep(.3,.56,n)); }
`;

// Dipakai bersama oleh semua material dunia
export const U = {
  uTime: { value: 0 },
  uNight: { value: 0 },
  uDetail: { value: 1 },
  uNoise: { value: noiseTex },
  uEnv: { value: 0.5 },
};

function patch(mat, lamps, solid) {
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, { uLamps: lamps });
    s.vertexShader = s.vertexShader
      .replace("#include <common>", `#include <common>\n ${solid ? "attribute float aK; varying float vK;" : ""} varying vec3 vWp; varying vec3 vOp;`)
      .replace("#include <project_vertex>", `#include <project_vertex>\n vOp=position; vWp=(modelMatrix*vec4(transformed,1.)).xyz; ${solid ? "vK=aK;" : ""}`);
    s.fragmentShader = s.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>\n ${solid ? "varying float vK;" : ""} varying vec3 vWp; varying vec3 vOp;
         uniform float uTime,uNight,uDetail,uEnv; uniform vec3 uLamps[3]; ${NOISE}
         // Langit buatan: abu tanah, cakrawala hangat, biru di atas, plus panel matahari
         vec3 envSky(vec3 d,float blur){
           vec3 c=d.y<0. ? mix(vec3(.888,.672,.423),vec3(.046,.042,.033),min(1.,-d.y*mix(5.,1.2,blur))) : mix(vec3(.888,.672,.423),vec3(.159,.347,.578),min(1.,d.y*1.6));
           return c+vec3(14.,11.,8.)*exp((dot(d,normalize(vec3(-6.,4.5,4.)))-1.)*mix(60.,2.,blur))*mix(1.,.05,blur); }`,
      )
      .replace("#include <clipping_planes_fragment>", "float gH=0.;")
      .replace(
        "#include <lights_fragment_end>",
        `#include <lights_fragment_end>
         float cs=mix(cloudShade(vWp.xz,uTime),1.,uNight*.7);
         { vec3 wn=inverseTransformDirection(normal,viewMatrix); vec3 wr=inverseTransformDirection(reflect(-geometryViewDir,normal),viewMatrix);
           float ro=material.roughness; vec3 F=EnvironmentBRDF(normal,geometryViewDir,material.specularColor,material.specularF90,ro);
           reflectedLight.indirectDiffuse+=envSky(wn,1.)*uEnv*material.diffuseContribution*(1.-F);
           reflectedLight.indirectSpecular+=envSky(normalize(mix(wr,wn,ro*ro)),ro)*uEnv*F; }
         reflectedLight.directDiffuse*=cs; reflectedLight.directSpecular*=cs;`,
      );
    if (!solid) return;
    s.fragmentShader = s.fragmentShader
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
         float D=uDetail; float broad=vn(vOp*1.7+7.);
         // Butiran yang lebih kecil dari satu piksel dilebur ke rata-ratanya
         vec3 fw=fwidth(vOp); float fp=max(fw.x,max(fw.y,fw.z));
         #define FN(q,f) mix(vn(vOp*(q)),.5,smoothstep(.22,.6,(f)*fp))
         if(vK<.5){ float grime=vn(vOp*vec3(5.,1.6,5.)); diffuseColor.rgb*=mix(1.,.8+.27*grime,.8)*(1.+(FN(vec3(18.),18.)-.5)*.05*D); }
         else if(vK<1.5){ float f=FN(vec3(21.,8.,21.),21.); gH=vn(vOp*5.); diffuseColor.rgb*=.72+.38*broad+(f-.5)*.4*D+(gH-.5)*.18; diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.35,1.12,.6),smoothstep(.5,.85,broad)*.6); }
         else if(vK<2.5){ float f=FN(vec3(24.),24.); gH=vn(vOp*6.); diffuseColor.rgb*=.76+.2*broad+(f-.5)*.26+(gH-.5)*.22; }
         else if(vK<3.5){ gH=FN(vec3(5.,24.,24.),24.); diffuseColor.rgb*=.68+.5*gH*D+.1*broad; }
         else if(vK<4.5){ diffuseColor.rgb*=.86+.2*broad; }
         else { gH=vn(vOp*7.); float f=FN(vec3(17.),17.); diffuseColor.rgb*=.55+.45*f+.3*gH+.2*broad; }`,
      )
      .replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>
         roughnessFactor = vK<.5 ? .5+.25*broad : (vK>3.5&&vK<4.5 ? .3+.2*broad : .93);`,
      )
      .replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\n if(vK>3.5&&vK<4.5) metalnessFactor=.55;")
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
         { vec3 px=dFdx(-vViewPosition),py=dFdy(-vViewPosition); vec3 r1=cross(py,normal),r2=cross(normal,px); float det=dot(px,r1);
           float amt=(vK<.5?0.:vK<1.5?.05:vK<2.5?.05:vK<4.5?.008:.06)*uDetail;
           vec3 g=sign(det)*(dFdx(gH)*r1+dFdy(gH)*r2)*amt; normal=normalize(abs(det)*normal-g); }`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
         if(uNight>.02){ vec3 nw=inverseTransformDirection(normal,viewMatrix); float l=0.;
           for(int i=0;i<3;i++){ vec3 L=uLamps[i]-vWp; float dd=dot(L,L); l+=(max(dot(nw,normalize(L)),0.)*.85+.15)/(.35+dd*1.15); }
           totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.52,.2)*l*uNight*1.9; }`,
      );
  };
  mat.customProgramCacheKey = () => "town" + solid;
  return mat;
}

export const noLamps = { value: [0, 1, 2].map(() => new THREE.Vector3(0, -99, 0)) };
export const makeSolid = (lamps = noLamps) =>
  patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), lamps, true);
export const glowMat = patch(
  new THREE.MeshStandardMaterial({ color: "#1c2f3d", emissive: "#ff9a3c", emissiveIntensity: 0, roughness: 0.12, metalness: 0.1 }),
  noLamps,
  false,
);
const baseSolid = makeSolid();

const col = new THREE.Color();
const m4 = new THREE.Matrix4();
const quat = new THREE.Quaternion();
const eul = new THREE.Euler(0, 0, 0, "YXZ"); // miring dulu, baru diputar
const vp = new THREE.Vector3();
const vs = new THREE.Vector3(1, 1, 1);
const hash = (a, b = 0, c = 0) => {
  const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453;
  return s - Math.floor(s);
};

// Geser titik supaya siluet tidak sempurna; titik kembar bergeser sama
function rough(geo, amt, seed) {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const k = 1 + (hash(Math.round(p.getX(i) * 50), Math.round(p.getY(i) * 50) + seed, Math.round(p.getZ(i) * 50)) - 0.5) * amt;
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k);
  }
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.computeVertexNormals();
  return g;
}

export class Parts {
  constructor(mat = baseSolid) {
    this.mat = mat;
    this.solid = [];
    this.glow = [];
    this.blades = [];
    this.lamps = [];
    this.foot = [];
  }

  add(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, kind = KIND[color] ?? 0) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.deleteAttribute("uv");
    m4.compose(vp.set(x, y, z), quat.setFromEuler(eul.set(rx, ry, rz, "YXZ")), vs);
    g.applyMatrix4(m4);
    if (color === "glow") {
      this.glow.push(g);
      return this;
    }
    g.computeBoundingBox();
    const { min, max } = g.boundingBox;
    if (min.y < 0.2) this.foot.push([min.x - 0.05, max.x + 0.05, min.z - 0.05, max.z + 0.05]);
    const n = g.attributes.position.count;
    col.set(color);
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) arr.set([col.r, col.g, col.b], i * 3);
    g.setAttribute("color", new THREE.BufferAttribute(arr, 3));
    g.setAttribute("aK", new THREE.BufferAttribute(new Float32Array(n).fill(kind), 1));
    this.solid.push(g);
    return this;
  }

  // y = dasar benda, supaya mudah ditumpuk
  box(color, w, h, d, x = 0, y = 0, z = 0, ry = 0) {
    const s = Math.min(w, h, d);
    const geo = s >= 0.1 ? new RoundedBoxGeometry(w, h, d, 1, Math.min(0.045, s * 0.22)) : new THREE.BoxGeometry(w, h, d);
    if (color === "glow" && this.lamps.length < 3 && y < 2.4)
      this.lamps.push(d < w ? [x, y + h / 2, z + 0.4] : [x + 0.4, y + h / 2, z]);
    return this.add(geo, color, x, y + h / 2, z, 0, ry, 0);
  }
  cyl(color, r1, r2, h, x = 0, y = 0, z = 0, seg = 8, ry = 0, kind) {
    return this.add(new THREE.CylinderGeometry(r1, r2, h, seg >= 8 ? 28 : seg), color, x, y + h / 2, z, 0, ry, 0, kind);
  }
  cone(color, r, h, x = 0, y = 0, z = 0, seg = 6) {
    return this.cyl(color, 0, r, h, x, y, z, seg < 8 ? 8 : seg);
  }
  ico(color, r, x = 0, y = 0, z = 0) {
    const seed = Math.round(x * 31 + z * 17 + r * 97);
    const kind = KIND[color] ?? 0;
    if (kind === 5) return this.add(rough(new THREE.IcosahedronGeometry(r, 3), 0.42, seed), color, x, y, z);
    if (color === C.rock) return this.add(rough(new THREE.IcosahedronGeometry(r, 1), 0.4, seed), color, x, y, z, 0.4, seed, 0.2);
    return this.add(new THREE.IcosahedronGeometry(r, 4), color, x, y, z);
  }
  // Silinder rebah menghadap +z
  disc(color, r, h, x = 0, y = 0, z = 0) {
    return this.add(new THREE.CylinderGeometry(r, r, h, 32), color, x, y, z, Math.PI / 2, 0, 0);
  }
  ring(color, r, t, x = 0, y = 0, z = 0) {
    return this.add(new THREE.TorusGeometry(r, t, 8, 36), color, x, y, z);
  }
  // Atap pelana, bubungan sejajar sumbu x
  roof(color, w, h, d, x = 0, y = 0, z = 0, ry = 0) {
    const s = new THREE.Shape();
    s.moveTo(-d / 2, 0);
    s.lineTo(d / 2, 0);
    s.lineTo(0, h);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: w - 0.06, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 1 });
    g.translate(0, 0, -w / 2 + 0.03);
    g.rotateY(Math.PI / 2);
    this.add(g, color, x, y, z, 0, ry, 0);
    // Baris genting tipis menangkap cahaya dan bayangan
    const a = Math.atan2(h, d / 2);
    const len = Math.hypot(h, d / 2);
    const rows = Math.max(3, Math.round(len / 0.17));
    const c = Math.cos(ry);
    const n = Math.sin(ry);
    for (const side of [1, -1])
      for (let i = 0; i < rows; i++) {
        const k = (i + 0.5) / rows;
        const lz = side * ((d / 2) * (1 - k) + 0.03);
        const ly = h * k + 0.035;
        this.add(new THREE.BoxGeometry(w + 0.02, 0.03, (len / rows) * 0.98), color, x + lz * n, y + ly, z + lz * c, side * (a - 0.13), ry, 0);
      }
    return this;
  }

  tree(x, z, s = 1, y = 0) {
    const seed = Math.round(x * 53 + z * 91);
    this.cyl(C.trunk, 0.05 * s, 0.085 * s, 0.5 * s, x, y, z, 7);
    const tiers = 7;
    for (let i = 0; i < tiers; i++) {
      const k = i / (tiers - 1);
      const r = (0.56 * (1 - k) + 0.1) * s;
      const g = new THREE.ConeGeometry(r, 0.42 * s, 13, 1, true);
      const p = g.attributes.position;
      for (let v = 0; v < p.count; v++) {
        if (p.getY(v) > 0) continue;
        const j = hash((v % 14) % 13, i, seed);
        const f = 0.68 + j * 0.5;
        p.setXYZ(v, p.getX(v) * f, p.getY(v) - (j - 0.4) * 0.13 * s, p.getZ(v) * f);
      }
      const flat = g.toNonIndexed();
      flat.computeVertexNormals();
      this.add(flat, i % 2 ? C.leaf2 : C.leaf, x, y + (0.42 + k * 1.02) * s, z, 0, i * 1.3 + seed, 0);
    }
    return this;
  }
  bush(x, z, s = 1, y = 0) {
    this.ico(C.leaf2, 0.27 * s, x, y + 0.17 * s, z);
    return this.ico(C.leaf, 0.2 * s, x + 0.25 * s, y + 0.12 * s, z + 0.1 * s);
  }
  lamp(x, z, h = 1.2, y = 0) {
    this.cyl(C.ink, 0.025, 0.035, h, x, y, z, 8);
    this.add(new THREE.SphereGeometry(0.1, 12, 8), "glow", x, y + h + 0.08, z);
    this.lamps.unshift([x, y + h, z + 0.12]);
    this.lamps.length = Math.min(3, this.lamps.length);
    return this;
  }
  crate(x, y, z, s = 0.36, color = C.wood) {
    this.box(color, s, s, s, x, y, z);
    for (const k of [0.06, 0.78]) this.box(C.trunk, s * 1.04, s * 0.12, s * 1.04, x, y + s * k, z);
    return this;
  }

  // Rumput: ribuan helai segitiga, dihindarkan dari tapak bangunan
  grass(x, z, y, count, rand, foot) {
    const pos = [];
    const nor = [];
    const c = [];
    for (let i = 0; i < count; i++) {
      const a = rand() * 6.283;
      const r = Math.sqrt(rand()) * 0.86;
      const bx = x + Math.cos(a) * r;
      const bz = z + Math.sin(a) * r;
      if (foot.some((f) => bx > f[0] && bx < f[1] && bz > f[2] && bz < f[3])) continue;
      const h = 0.05 + rand() * 0.1;
      const b = rand() * 6.283;
      const w = 0.022;
      const lx = (rand() - 0.5) * 0.09;
      const lz = (rand() - 0.5) * 0.09;
      const cw = Math.cos(b) * w;
      const sw = Math.sin(b) * w;
      const tip = [bx + lx, y + h, bz + lz];
      // dua sisi, tanpa perlu varian shader DoubleSide
      pos.push(bx - cw, y, bz - sw, bx + cw, y, bz + sw, ...tip, bx + cw, y, bz + sw, bx - cw, y, bz - sw, ...tip);
      col.set(rand() < 0.5 ? C.grass : C.grass2).multiplyScalar(0.85 + rand() * 0.5);
      for (let v = 0; v < 6; v++) {
        nor.push(0, 1, 0);
        const k = v % 3 === 2 ? 1.35 : 0.7;
        c.push(col.r * k, col.g * k, col.b * k);
      }
    }
    if (!pos.length) return this;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(c, 3));
    g.setAttribute("aK", new THREE.BufferAttribute(new Float32Array(pos.length / 3).fill(1), 1));
    this.blades.push(g);
    return this;
  }

  build(cast = true) {
    const group = new THREE.Group();
    for (const [list, mat] of [
      [this.solid, this.mat],
      [this.glow, glowMat],
      [this.blades, this.mat],
    ]) {
      if (!list.length) continue;
      const mesh = new THREE.Mesh(mergeGeometries(list), mat);
      mesh.castShadow = cast && list !== this.blades;
      mesh.receiveShadow = true;
      group.add(mesh);
      list.forEach((g) => g.dispose());
    }
    return group;
  }
}
