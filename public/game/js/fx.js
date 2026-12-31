// js/fx.js - smoke, sparks, tyre marks and the film look
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
const R = (a, b) => a + Math.random() * (b - a);
function canvasTex(n, draw) { const c = document.createElement('canvas'); c.width = c.height = n; draw(c.getContext('2d'), n); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
export class Particles {
  constructor(scene, max, additive) {
    this.max = max; this.i = 0; this.P = new Float32Array(max * 3); this.C = new Float32Array(max * 4); this.S = new Float32Array(max); this.d = Array.from({ length: max }, () => ({ life: 0 }));
    const g = this.g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.P, 3)); g.setAttribute('col', new THREE.BufferAttribute(this.C, 4)); g.setAttribute('size', new THREE.BufferAttribute(this.S, 1));
    this.u = { k: { value: 800 }, map: { value: canvasTex(64, (x, n) => { const a = x.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2); a.addColorStop(0, '#fff'); a.addColorStop(.35, additive ? '#fff8' : '#fffb'); a.addColorStop(1, '#fff0'); x.fillStyle = a; x.fillRect(0, 0, n, n); }) } };
    const p = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: this.u, vertexShader: 'attribute vec4 col;attribute float size;uniform float k;varying vec4 c;void main(){c=col;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=size*k/-p.z;}', fragmentShader: 'uniform sampler2D map;varying vec4 c;void main(){gl_FragColor=vec4(c.rgb,c.a*texture2D(map,gl_PointCoord).a);}' }));
    p.frustumCulled = false; p.renderOrder = 5; scene.add(p);
  }
  add(x, y, z, vx, vy, vz, life, s0, s1, r, g, b, a = 1, grav = 0, drag = 0) { const o = this.d[this.i]; Object.assign(o, { x, y, z, vx, vy, vz, life, max: life, s0, s1, r, g, b, a, grav, drag }); this.i = (this.i + 1) % this.max; }
  update(dt) { let live=0; for (let n=0;n<this.max;n++) { const o=this.d[n]; if(o.life<=0)continue; const i=live++; o.life -= dt; const f = Math.max(0, o.life / o.max), dr = Math.max(0, 1 - o.drag * dt); o.vx *= dr; o.vy = o.vy * dr - o.grav * dt; o.vz *= dr; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; if (o.y < .03 && o.grav) { o.y = .03; o.vy *= -.35; o.vx *= .6; o.vz *= .6; } this.P[i * 3] = o.x; this.P[i * 3 + 1] = o.y; this.P[i * 3 + 2] = o.z; this.C[i * 4] = o.r; this.C[i * 4 + 1] = o.g; this.C[i * 4 + 2] = o.b; this.C[i * 4 + 3] = o.a * Math.min(1, f * 1.6); this.S[i] = o.s0 + (o.s1 - o.s0) * (1 - f); } this.g.setDrawRange(0,live);
    if(live)for(const n of ['position','col','size']){const a=this.g.attributes[n];a.clearUpdateRanges();a.addUpdateRange(0,live*a.itemSize);a.needsUpdate=true;} }
}
/* two tyre marks per car, kept in one ring of quads */
export class Skids {
  constructor(scene, n = 2600) { this.n = n; this.i = 0; this.P = new Float32Array(n * 12); this.A = new Float32Array(n * 4); const g = this.g = new THREE.BufferGeometry(), I = new Uint32Array(n * 6); for (let i = 0; i < n; i++) I.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3], i * 6); g.setAttribute('position', new THREE.BufferAttribute(this.P, 3)); g.setAttribute('a', new THREE.BufferAttribute(this.A, 1)); g.setIndex(new THREE.BufferAttribute(I, 1)); this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, side: THREE.DoubleSide, vertexShader: 'attribute float a;varying float v;void main(){v=a;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying float v;void main(){gl_FragColor=vec4(vec3(.012),v);}' })); this.m.frustumCulled = false; this.used=0;g.setDrawRange(0,0); this.m.renderOrder = 1; scene.add(this.m); this.last = new Map(); }
  put(id, x, y, z, rx, rz, a) { const l = this.last.get(id), w = .13, c = [x - rx * w, y, z - rz * w, x + rx * w, y, z + rz * w, a]; if (l && a > .02) { if (Math.hypot(l[0] - c[0], l[2] - c[2]) < .35) return; const i = this.i; this.P.set([...l.slice(0, 6), ...c.slice(0, 6)], i * 12); this.A.set([l[6], l[6], a, a], i * 4); this.i=(i+1)%this.n;this.used=Math.min(this.n,this.used+1);this.g.setDrawRange(0,this.used*6); this.dirty = true; } if (a > .02) this.last.set(id, c); else this.last.delete(id); }
  flush() { if (this.dirty) { this.g.attributes.position.needsUpdate = this.g.attributes.a.needsUpdate = true; this.dirty = false; } }
  clear() { this.i=this.used=0;this.g.setDrawRange(0,0); this.A.fill(0); this.dirty = true; this.last.clear(); this.flush(); }
}
/* ---------- post-processing ---------- */
export class Film {
  constructor(r, scene, cam) { this.r = r; this.scene = scene; this.cam = cam; this.q = -1; this.u = { tDiffuse: { value: null }, t: { value: 0 }, blur: { value: 0 }, flash: { value: 0 } }; }
  set(q) {
    if(this.c&&this.q===q)return; this.u.tDiffuse.value=null; for(const p of this.c?.passes??[])p.dispose?.();this.q = q; const w = innerWidth, h = innerHeight; this.c?.dispose();
    // One resolve, edge filter and film curve for all three realtime profiles.
    // Ultra retains the multi-pass bloom and ambient occlusion path.
    if (q<2) {
      const c=this.c=new EffectComposer(this.r,new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,samples:0}));
      c.setPixelRatio(this.r.getPixelRatio());c.setSize(w,h);
      c.addPass(new RenderPass(this.scene,this.cam));
      this.u.exposure={value:1}; this.u.pixel={value:new THREE.Vector2()};
      const pass=new ShaderPass({uniforms:this.u,vertexShader:'varying vec2 uv0; void main(){uv0=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:`
        varying vec2 uv0;
        uniform sampler2D tDiffuse;
        uniform vec2 pixel;
        uniform float exposure,blur,flash;
        vec3 light(vec2 uv){
          vec3 col=texture2D(tDiffuse,uv).rgb;
          return all(greaterThanEqual(col,vec3(0.)))?min(vec3(24.),col):vec3(0.);
        }
        float lum(vec3 x){return dot(x,vec3(.24,.65,.11));}
        void main(){
          vec2 p=uv0, v=p-vec2(.5,.51);
          float edge=smoothstep(.22,.78,length(v*vec2(1.15,1.)));
          vec3 a=light(p);
          #if PROFILE > 0
            vec3 l=light(p-vec2(pixel.x,0.)),r=light(p+vec2(pixel.x,0.));
            vec3 t=light(p+vec2(0.,pixel.y)),b=light(p-vec2(0.,pixel.y));
            vec3 avg=.25*(l+r+t+b);
            vec2 delta=vec2(lum(t-b),lum(l-r));
            float power=length(delta)/(lum(avg)+.18);
            if(power>.29){
              vec2 span=normalize(delta)*pixel*.68;
              a=mix(a,(light(p+span)+light(p-span))*.5,.6);
            }else a+=clamp((a-avg)*.18,vec3(-.026),vec3(.026));
            a+=.038*max(avg-vec3(1.),vec3(0.));
          #endif
          #if PROFILE > 1
            float z=blur*edge;
            if(z>.007) a=a*.52+.16*(light(p-v*z*.19)+light(p-v*z*.44)+light(p-v*z*.72));
            vec3 halo=.25*(light(p+pixel*vec2(3.,3.))+light(p-pixel*vec2(3.,3.))+light(p+pixel*vec2(-3.,3.))+light(p+pixel*vec2(3.,-3.)));
            a+=max(halo-vec3(1.3),vec3(0.))*.042;
          #endif
          a=max(vec3(0.),a*exposure*.68);
          a=clamp((a*(2.51*a+.03))/(a*(2.43*a+.59)+.14),0.,1.);
          a=pow(a,vec3(.45455));
          float y=lum(a);
          a=mix(vec3(y),a,1.12);
          a=mix(a,a*a*(3.-2.*a),.22);
          a*=mix(vec3(.93,.99,1.085),vec3(1.045,1.01,.975),smoothstep(.10,.84,y));
          a*=1.-dot(v,v)*.48;
          a+=edge*flash*vec3(.087,.17,.26);
          gl_FragColor=vec4(a,1.);
        }`});
      pass.material.defines.PROFILE=q+1;
      pass.uniforms=pass.material.uniforms=this.u;
      const render=pass.render.bind(pass);
      pass.render=(r,out,input,...args)=>{
        this.u.exposure.value=r.toneMappingExposure;
        this.u.pixel.value.set(1/input.width,1/input.height);
        return render(r,out,input,...args);
      };
      c.addPass(pass);return;
    }
    const c = this.c = new EffectComposer(this.r, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 2 })); c.setPixelRatio(this.r.getPixelRatio()); c.setSize(w, h); c.addPass(new RenderPass(this.scene, this.cam));
    if (q === 2) { const g = new GTAOPass(this.scene, this.cam, w, h); g.updateGtaoMaterial({ radius: .9, distanceExponent: 1.3, thickness: 1, scale: 1.2, samples: 12 }); g.blendIntensity = .85; c.addPass(g); }
    // one broken pixel would spread through the bloom and blacken the screen, so clean the picture first
    c.addPass(new ShaderPass({ uniforms: { tDiffuse: { value: null } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform sampler2D tDiffuse;varying vec2 u;void main(){vec4 c=texture2D(tDiffuse,u);bvec3 ok=bvec3(c.r>=0.&&c.r<1e4,c.g>=0.&&c.g<1e4,c.b>=0.&&c.b<1e4);gl_FragColor=all(ok)?vec4(min(c.rgb,vec3(60.)),1.):texture2D(tDiffuse,u+vec2(.004,.004)).r>=0.?vec4(min(max(texture2D(tDiffuse,u+vec2(.004,.004)).rgb,0.),vec3(60.)),1.):vec4(.1,.1,.1,1.);}' }));
    c.addPass(this.bloom = new UnrealBloomPass(new THREE.Vector2(w / 2, h / 2), .2, .5, 1.25)); c.addPass(new OutputPass());
    const p = new ShaderPass({ uniforms: this.u, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform sampler2D tDiffuse;uniform float t,blur,flash;varying vec2 u;float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233))+t)*43758.5453);}void main(){vec2 c0=vec2(.5,.52),d=u-c0;float r=length(d*vec2(1.25,1.)),k=blur*smoothstep(.16,.75,r)*smoothstep(-.02,.2,u.y+abs(d.x)*.55-.12);vec3 c=vec3(0.);float j=h(u*911.);for(int i=0;i<9;i++)c+=texture2D(tDiffuse,u-d*k*(float(i)+j)/9.).rgb;c/=9.;float l=dot(c,vec3(.3,.59,.11));c=mix(vec3(l),c,1.1);c=mix(c,c*c*(3.-2.*c),.32);c=mix(c*vec3(.95,.99,1.06),c*vec3(1.03,1.,.96),smoothstep(.1,.75,l));c*=1.-dot(u-.5,u-.5)*.55;c+=flash*vec3(.35,.6,1.)*smoothstep(.3,.8,r)*.35;c+=(j-.5)*.014;gl_FragColor=vec4(c,1.);}' }); p.uniforms = this.u; p.material.uniforms = this.u; c.addPass(p);
  }
  size() { this.c.setPixelRatio(this.r.getPixelRatio()); this.c.setSize(innerWidth, innerHeight); }
}
