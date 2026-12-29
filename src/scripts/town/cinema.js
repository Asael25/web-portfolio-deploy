// Lensa: oklusi ambien, kedalaman fokus, pendar, sinar lembut, dan gradasi film.
import * as THREE from "three";

const VERT = `varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }`;
const IGN = `float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }`;

export function createCinema(renderer, scene, camera) {
  const half = (o = {}) => new THREE.WebGLRenderTarget(1, 1, { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat, depthBuffer: false, ...o });
  const depth = new THREE.DepthTexture(1, 1);
  const main = half({ depthBuffer: true, samples: 4, depthTexture: depth });
  const ao = half({ type: THREE.UnsignedByteType, format: THREE.RedFormat });
  const ao2 = half({ type: THREE.UnsignedByteType, format: THREE.RedFormat });
  const dof = half();
  const glow = [half(), half(), half(), half()];

  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  quad.frustumCulled = false;
  const qs = new THREE.Scene();
  qs.add(quad);
  const qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const mat = (uniforms, fragmentShader) =>
    new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false });
  const pass = (m, target) => {
    quad.material = m;
    renderer.setRenderTarget(target);
    renderer.render(qs, qc);
  };
  const T = (value = null) => ({ value });
  const V2 = () => ({ value: new THREE.Vector2(1, 1) });

  const NEAR = camera.near;
  const LEN = camera.far - camera.near;
  const DIST = `float dist(vec2 uv){ return ${NEAR.toFixed(1)}+texture2D(tD,uv).x*${LEN.toFixed(1)}; }`;

  // Kamera ortografik: kedalaman linear, jadi posisi mudah dipulihkan
  const aoM = mat(
    { tD: T(depth), uPx: V2(), uSize: V2(), uR: T(0.8) },
    `varying vec2 v; uniform sampler2D tD; uniform vec2 uPx,uSize; uniform float uR; ${DIST} ${IGN}
     vec3 P(vec2 uv){ return vec3(uv*uSize,-dist(uv)); }
     void main(){
       vec3 p=P(v); vec3 l=p-P(v-vec2(uPx.x,0.)),r=P(v+vec2(uPx.x,0.))-p,b=p-P(v-vec2(0.,uPx.y)),t=P(v+vec2(0.,uPx.y))-p;
       vec3 n=normalize(cross(abs(l.z)<abs(r.z)?l:r,abs(b.z)<abs(t.z)?b:t));
       float a=ign(gl_FragCoord.xy)*6.283,o=0.;
       for(int i=0;i<8;i++){ float k=(float(i)+.5)/8.; float an=a+float(i)*2.4;
         vec2 q=v+vec2(cos(an),sin(an))*uR*sqrt(k)*k/uSize*1.15; vec3 d=P(q)-p; float L=length(d)+1e-4;
         o+=max(dot(n,d)/L-.09,0.)*smoothstep(uR*1.5,uR*.25,L); }
       gl_FragColor=vec4(vec3(clamp(1.-o/8.*2.5,0.,1.)),1.); }`,
  );
  const aoBlur = mat(
    { tA: T(ao.texture), tD: T(depth), uPx: V2() },
    `varying vec2 v; uniform sampler2D tA,tD; uniform vec2 uPx; ${DIST}
     void main(){ float z=dist(v),s=0.,w=0.;
       for(int y=-1;y<=2;y++) for(int x=-1;x<=2;x++){ vec2 q=v+(vec2(x,y)-.5)*uPx; float k=max(1.-abs(dist(q)-z)*2.2,.02); s+=texture2D(tA,q).r*k; w+=k; }
       gl_FragColor=vec4(vec3(s/w),1.); }`,
  );
  const COC = `uniform float uF,uB; float coc(vec2 uv){ float d=dist(uv)-110.; return clamp((abs(d)-uF)/uB,0.,1.); }`;
  const dofM = mat(
    { tC: T(main.texture), tD: T(depth), uPx: V2(), uF: T(1), uB: T(1), uMax: T(7) },
    `varying vec2 v; uniform sampler2D tC,tD; uniform vec2 uPx; uniform float uMax; ${DIST} ${COC} ${IGN}
     void main(){ float c=coc(v),a=ign(gl_FragCoord.xy)*6.283; vec3 s=min(texture2D(tC,v).rgb,vec3(6.)); float w=1.;
       if(c>.01) for(int i=0;i<13;i++){ float k=sqrt((float(i)+.5)/13.),an=a+float(i)*2.4; vec2 q=v+vec2(cos(an),sin(an))*k*c*uMax*uPx;
         vec3 t=min(texture2D(tC,q).rgb,vec3(6.)); float g=(.15+coc(q))*(1.+dot(t,vec3(.33))); s+=t*g; w+=g; }
       gl_FragColor=vec4(s/w,c); }`,
  );
  const brightM = mat(
    { tC: T(main.texture), uPx: V2() },
    `varying vec2 v; uniform sampler2D tC; uniform vec2 uPx;
     vec3 b(vec2 q){ vec3 c=min(texture2D(tC,q).rgb,vec3(8.)); float l=max(c.r,max(c.g,c.b)); return c*smoothstep(.75,1.9,l); }
     void main(){ gl_FragColor=vec4((b(v+uPx*vec2(1,1))+b(v+uPx*vec2(-1,1))+b(v+uPx*vec2(1,-1))+b(v+uPx*vec2(-1,-1)))*.25,1.); }`,
  );
  const blurM = mat(
    { tC: T(), uD: V2() },
    `varying vec2 v; uniform sampler2D tC; uniform vec2 uD;
     void main(){ vec3 c=texture2D(tC,v).rgb*.227; c+=(texture2D(tC,v+uD*1.385).rgb+texture2D(tC,v-uD*1.385).rgb)*.316; c+=(texture2D(tC,v+uD*3.231).rgb+texture2D(tC,v-uD*3.231).rgb)*.0703; gl_FragColor=vec4(c,1.); }`,
  );
  const film = mat(
    {
      tC: T(main.texture), tD: T(depth), tA: T(ao2.texture), tF: T(dof.texture), tG: T(glow[0].texture), tH: T(glow[2].texture),
      uF: T(1), uB: T(1), uFx: T(1), uT: T(0), uAsp: T(1), uRay: T(0), uNight: T(0), uExp: T(1), uPx: V2(), uSun: T(new THREE.Color()), uTint: T(new THREE.Color()),
    },
    `varying vec2 v; uniform sampler2D tC,tD,tA,tF,tG,tH; uniform vec2 uPx; uniform float uFx,uT,uAsp,uRay,uNight,uExp; uniform vec3 uSun,uTint; ${DIST} ${COC} ${IGN}
     float n1(float x){ float i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(fract(sin(i*91.7)*4375.5),fract(sin((i+1.)*91.7)*4375.5),f); }
     vec3 aces(vec3 c){ c=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*c;
       vec3 a=c*(c+.0245786)-.000090537,b=c*(.983729*c+.432951)+.238081; c=a/b;
       return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*c,0.,1.); }
     void main(){
       vec3 c=texture2D(tC,v).rgb;
       // penajaman halus, dibatasi agar tepi terang tidak berhalo
       vec3 a1=texture2D(tC,v+vec2(uPx.x,0.)).rgb,a2=texture2D(tC,v-vec2(uPx.x,0.)).rgb,a3=texture2D(tC,v+vec2(0.,uPx.y)).rgb,a4=texture2D(tC,v-vec2(0.,uPx.y)).rgb;
       vec3 lo=min(min(a1,a2),min(a3,a4)),hi=max(max(a1,a2),max(a3,a4)); vec3 av=(a1+a2+a3+a4)*.25;
       c=clamp(c+(c-av)*.45,min(lo,c),max(hi,c));
       if(uFx>.01){ vec4 f=texture2D(tF,v); float o=texture2D(tA,v).r; o=mix(o,1.,smoothstep(1.2,4.,dot(c,vec3(.33))));
         c=mix(c,f.rgb,smoothstep(.02,.35,coc(v))*uFx); c*=mix(uTint*.35,vec3(1.),mix(1.,o,uFx)); }
       c+=texture2D(tG,v).rgb*.34+texture2D(tH,v).rgb*.5;
       // sinar lembut menembus kabut dari kiri atas
       vec2 q=vec2((v.x+.15)*uAsp,1.25-v.y); float an=atan(q.x,q.y)*9.; float ray=n1(an*1.3+uT*.05)*.6+n1(an*3.1-uT*.08)*.4;
       c+=uSun*smoothstep(.4,.95,ray)*exp(-length(q)*1.25)*uRay;
       c*=uExp*1.48; c=aces(c);
       float l=dot(c,vec3(.2126,.7152,.0722));
       c=mix(vec3(l),c,1.12); c=mix(c,c*mix(vec3(.86,1.,1.12),vec3(1.06,1.,.92),smoothstep(.05,.6,l)),.55);
       vec2 e=(v-.5)*vec2(1.,.92); c*=1.-smoothstep(.3,.86,length(e))*.42;
       c*=1.-smoothstep(.55,1.,v.y)*.3; // langit atas lebih pekat agar menu terbaca
       c=mix(c*12.92,1.055*pow(max(c,vec3(.0001)),vec3(1./2.4))-.055,step(.0031308,c));
       c+=(ign(gl_FragCoord.xy+fract(uT*7.)*61.)-.5)*.022;
       gl_FragColor=vec4(c,1.); }`,
  );

  let w = 1;
  let h = 1;

  return {
    film: film.uniforms,
    // Siapkan semua shader di latar supaya adegan tidak tersendat
    async compile() {
      renderer.setRenderTarget(main);
      const jobs = [renderer.compileAsync(scene, camera)];
      const list = [aoM, aoBlur, dofM, brightM, blurM];
      const warm = new THREE.Scene();
      list.forEach((m) => warm.add(new THREE.Mesh(quad.geometry, m)));
      renderer.setRenderTarget(ao);
      jobs.push(renderer.compileAsync(warm, qc));
      const out = new THREE.Scene();
      out.add(new THREE.Mesh(quad.geometry, film));
      renderer.setRenderTarget(null);
      jobs.push(renderer.compileAsync(out, qc));
      await Promise.all(jobs);
    },
    resize(W, H) {
      w = W;
      h = H;
      const s = (t, k) => t.setSize(Math.max(1, Math.round(W * k)), Math.max(1, Math.round(H * k)));
      s(main, 1);
      s(ao, 0.5);
      s(ao2, 0.5);
      s(dof, 0.5);
      s(glow[0], 0.25);
      s(glow[1], 0.25);
      s(glow[2], 0.0625);
      s(glow[3], 0.0625);
      aoM.uniforms.uPx.value.set(1 / W, 1 / H);
      aoBlur.uniforms.uPx.value.set(2 / W, 2 / H);
      brightM.uniforms.uPx.value.set(1 / W, 1 / H);
      film.uniforms.uPx.value.set(1 / W, 1 / H);
      film.uniforms.uAsp.value = W / H;
    },
    render(view, fx) {
      const full = fx > 0.01;
      renderer.setRenderTarget(main);
      renderer.render(scene, camera);
      const near = view * 0.2;
      const range = view * 0.5;
      for (const m of [dofM, film]) {
        m.uniforms.uF.value = near;
        m.uniforms.uB.value = range;
      }
      film.uniforms.uFx.value = +fx;
      if (full) {
        aoM.uniforms.uSize.value.set((view * w) / h, view);
        aoM.uniforms.uR.value = 0.55 + view * 0.022;
        pass(aoM, ao);
        pass(aoBlur, ao2);
        dofM.uniforms.uPx.value.set(1 / w, 1 / h);
        dofM.uniforms.uMax.value = h * 0.011;
        pass(dofM, dof);
      }
      pass(brightM, glow[0]);
      const blur = (a, b, k) => {
        blurM.uniforms.tC.value = a.texture;
        blurM.uniforms.uD.value.set(k / b.width, 0);
        pass(blurM, b);
        blurM.uniforms.tC.value = b.texture;
        blurM.uniforms.uD.value.set(0, k / b.height);
        pass(blurM, a);
      };
      blur(glow[0], glow[1], 1);
      blurM.uniforms.tC.value = glow[0].texture;
      blurM.uniforms.uD.value.set(2 / w, 0);
      pass(blurM, glow[2]);
      blur(glow[2], glow[3], 1.2);
      pass(film, null);
    },
  };
}
