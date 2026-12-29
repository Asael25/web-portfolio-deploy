// Laut: gradasi kedalaman, pantulan pulau, kilau matahari, buih pecah di tepi.
import * as THREE from "three";
import { NOISE, U } from "./parts.js";
import { RADIUS } from "./islands.js";

export function createSea(islands) {
  const u = {
    uT: { value: 0 },
    uH: { value: new THREE.Vector2(1, 1) },
    uIsl: { value: islands.map((i) => new THREE.Vector3(i.pos.x, i.pos.z, 1)) },
    uTop: { value: new THREE.Color() },
    uLow: { value: new THREE.Color() },
    uDeep: { value: new THREE.Color() },
    uShore: { value: new THREE.Color() },
    uSun: { value: new THREE.Color() },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    uView: { value: new THREE.Vector3(0, 1, 0) },
    uNight: { value: 0 },
    uZoom: { value: 1 },
    uNoise: U.uNoise,
  };
  const geo = new THREE.PlaneGeometry(200, 200);
  geo.rotateX(-Math.PI / 2);
  const sea = new THREE.Mesh(
    geo,
    new THREE.ShaderMaterial({
      uniforms: u,
      vertexShader: `varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `
        uniform float uT,uNight,uZoom; uniform vec2 uH; uniform vec3 uIsl[${islands.length}];
        uniform vec3 uTop,uLow,uDeep,uShore,uSun,uSunDir,uView; varying vec3 vW;
        ${NOISE}
        const mat2 A=mat2(.8,.6,-.6,.8),B=mat2(.6,-.8,.8,.6);
        vec3 wave(vec2 p){
          vec3 a=vng(p*.55+vec2(uT*.16,uT*.1)),b=vng(p*A*1.5-vec2(uT*.22,uT*.13)),c=vng(p*B*4.2+vec2(uT*.4,-uT*.3));
          return vec3(a.x*1.1+b.x*.45+c.x*.13, a.yz*.6+A*b.yz*.68+B*c.yz*.55*uZoom); }
        void main(){
          vec2 p=vW.xz; vec3 wv=wave(p); float h0=wv.x; vec2 g=wv.yz*1.6;
          vec3 n=normalize(vec3(-g.x*.16,1.,-g.y*.16));
          float d=99.;
          for(int i=0;i<${islands.length};i++) d=min(d,distance(p,uIsl[i].xy)-${RADIUS.toFixed(1)}*uIsl[i].z+(1.-uIsl[i].z)*4.);
          float y=gl_FragCoord.y/uH.y;
          vec3 c=mix(uDeep,uLow,smoothstep(0.,.6,y)); c=mix(c,uTop,smoothstep(.35,1.05,y));
          float cs=mix(cloudShade(p,uT),1.,uNight*.7);
          c*=.55+.45*cs; c*=1.+(h0-.8)*.35;
          // dangkal: dasar pasir tembus, dengan kaustik
          float wob=(vn2(p*1.1)-.5)*1.1;
          float sh=1.-smoothstep(-.4,2.7,d+wob);
          float ca=pow(1.-abs(vn2(p*2.1+g*.9+uT*.15)*2.-1.),5.);
          c=mix(c,uShore*(.7+.3*cs),sh*sh*.85); c+=uSun*uShore*ca*sh*.035*cs*(1.-uNight);
          // langit memantul di lereng ombak (Fresnel)
          float ndv=max(dot(n,uView),0.); float f=.05+.95*pow(1.-ndv,4.);
          c+=uTop*f*.6;
          // kilau matahari / bulan
          vec3 H=normalize(uSunDir+uView); float s=pow(max(dot(normalize(vec3(-g.x*.42,1.,-g.y*.42)),H),0.),160.);
          c+=uSun*s*.5*cs*(1.-sh*.5);
          // buih
          float br=vn2(p*3.4+uT*.12)*.6+vn2(p*8.+uT*.2)*.4;
          float l1=smoothstep(.34,.0,abs(d-.1+wob*.25-.12*sin(uT*.8+p.x*.5)));
          float l2=smoothstep(.16,.0,abs(d-.95+wob*.6-.22*sin(uT*.6+p.y*.4)));
          float foam=l1*smoothstep(.34,.62,br)+l2*smoothstep(.5,.72,br)*.55;
          c=mix(c,mix(vec3(.85),uShore*1.5,uNight)*(.45+.55*cs),clamp(foam,0.,1.)*.75);
          gl_FragColor=vec4(c,1.);
        }`,
    }),
  );
  sea.frustumCulled = false;
  sea.layers.set(1);
  sea.renderOrder = 5; // digambar terakhir: piksel di balik pulau dilewati
  // Bayangan pulau jatuh di permukaan air
  const shade = new THREE.Mesh(geo, new THREE.ShadowMaterial({ color: "#02101c", opacity: 0.42, depthWrite: false }));
  shade.position.y = 0.02;
  shade.receiveShadow = true;
  shade.frustumCulled = false;
  shade.layers.set(1);
  return { sea, shade, u };
}
