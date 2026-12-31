// A turntable lit by the same sky as the race, with a photographic horizon,
// atmospheric mountain layers, strip lights and a damp asphalt apron.
import * as T from 'three';
import {tex} from './look.js';
import {Film} from './fx.js';
const vector=(...v)=>new T.Vector3(...v);
function scenic(){
  const c=document.createElement('canvas');c.width=2560;c.height=1200;
  const x=c.getContext('2d'),w=c.width,h=c.height;
  let seed=837; const random=()=>((seed=seed*16807%2147483647)/2147483647);
  function grad(style,tints){for(const [f,col] of tints)style.addColorStop(f,col);x.fillStyle=style;x.fillRect(0,0,w,h)}
  grad(x.createLinearGradient(0,0,0,660),[[0,'#183350'],[.42,'#938499'],[.66,'#ff9b67'],[.9,'#ffd28b'],[1,'#ffd69f']]);
  const img=tex.sky.image;
  x.globalAlpha=.60;x.globalCompositeOperation='overlay';
  x.drawImage(img,img.width*.34,img.height*.213,img.width*.414,img.height*.30,0,0,w,648);
  x.globalAlpha=1;x.globalCompositeOperation='source-over';
  const sx=1638,sy=337;
  grad(x.createRadialGradient(sx,sy,8,sx,sy,790),[[0,'#fffedb'],[.16,'#ffcc72db'],[.52,'#ff883f80'],[1,'#ff733000']]);
  x.fillStyle='#fffcec';x.beginPath();x.arc(sx,sy,42,0,2*Math.PI);x.fill();
  function ridge(layer,base,range,ink,light,trees){
    const arr=Array(w).fill(0);
    for(let step=650;step>=1;step=Math.floor(step/2)){
      let a=random(),b=random();
      for(let i=0;i<w;i++){
        if(i%step===0){a=b;b=random()}
        arr[i]+=((a+(b-a)*(i%step/step))-.5)*range*Math.pow(step/380,.77);
      }
    }
    const line=i=>base+arr[i]+.28*range*Math.sin(i*.011+layer)-.24*Math.min(700,Math.abs(i-sx))*(layer<2?.95:.58);
    x.beginPath();x.moveTo(0,1150);
    for(let i=0;i<w;i++)x.lineTo(i,line(i));x.lineTo(w,1150);x.closePath();
    let g=x.createLinearGradient(0,base-range,0,base+93);
    g.addColorStop(0,ink);g.addColorStop(1,light);x.fillStyle=g;x.fill();
    if(trees){
      x.fillStyle=ink;
      for(let i=0;i<w;i+=1+random()*4){
        const p=Math.floor(i),H=(.23+random()**3)*trees,Y=line(p)+8;
        x.beginPath();x.moveTo(i,Y-H);
        for(const side of [-1,1]){
          x.moveTo(i,Y-H);
          for(let j=2;j<=12;j++){
            const q=j/12;
            x.lineTo(i+side*H*(q*.16+random()*.036),Y-H*(1-q));
            x.lineTo(i+side*H*q*.086,Y-H*(1-q+.038));
          }
          x.lineTo(i,Y+6);x.closePath();
        }
        x.fill();
      }
    }
  }
  ridge(0,490,152,'#625775','#f59a6f',0);
  ridge(1,548,146,'#423e61','#f49b6a',14);
  ridge(2,601,116,'#363952','#b36a5d',31);
  ridge(3,632,83,'#192738','#55404a',57);
  grad(x.createRadialGradient(sx,sy,8,sx,sy,530),[[0,'#fff9ba94'],[.55,'#ff903259'],[1,'#f5711400']]);
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;return t;
}
function lighting(renderer){
  // Rectangular highlights in the lacquer come from the environment,
  // without adding any per-pixel area lights to the driving renderer.
  const scene=new T.Scene(),mat=new T.ShaderMaterial({side:T.BackSide,
    uniforms:{sky:{value:tex.sky}},vertexShader:'varying vec3 ray;void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`uniform sampler2D sky;varying vec3 ray;
      void main(){
        vec3 r=normalize(ray);vec2 uv=vec2(atan(r.z,r.x)*.159155+.5,asin(r.y)*.31831+.5);
        vec3 a=texture2D(sky,uv).rgb;
        a=mix(a*vec3(.75,.88,1.2),vec3(1.,.39,.13),(1.-smoothstep(.0,.28,r.y))*(1.-smoothstep(-.8,.38,r.z)));
        a=mix(vec3(.027,.03,.043),a,smoothstep(.0,.055,r.y));
        vec2 p=r.xz/max(.001,r.y);
        if(abs(p.y)<4.&&abs(abs(p.x)-.84)<.087)a=vec3(5.,5.5,6.);
        if(abs(p.x)<3.&&abs(p.y-2.)<.1)a=vec3(3.);
        if(r.z<-.28&&r.y>.015&&r.y<.108)a=vec3(6.2,2.58,.94);
        if(abs(r.x)>.58&&r.y>.075&&r.y<.116)a=vec3(2.7);
        gl_FragColor=vec4(a,1.);
      }`});
  const dome=new T.Mesh(new T.SphereGeometry(10,32,16),mat);scene.add(dome);
  const generator=new T.PMREMGenerator(renderer), target=generator.fromScene(scene,0,.1,100);
  generator.dispose();mat.dispose();dome.geometry.dispose();return target;
}

export class Showroom{
  constructor(renderer){
    this.renderer=renderer;
    this.scene=new T.Scene();
    this.camera=new T.PerspectiveCamera(31,1,.08,140);
    this.film=new Film(renderer,this.scene,this.camera);
    this.scene.environment=lighting(renderer).texture;
    this.scene.environmentIntensity=1.1;
    this.angle=-.76;this.dirty=true;
    const scene=this.scene;
    const sky=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
      depthTest:false,depthWrite:false,uniforms:{pic:{value:scenic()},ratio:{value:1}},
      vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,1.,1.);}',
      fragmentShader:`varying vec2 v;uniform sampler2D pic;uniform float ratio;
        void main(){vec2 u=v;u.x=(u.x-.64)*min(1.,ratio)+.64;u.y=1.-(1.-v.y)*max(1.,min(1.36,1.03/ratio));
        vec3 c=texture2D(pic,u).rgb;float k=length((u-vec2(.63984,.71917))*vec2(2.133,1.));
        c*=vec3(1.1,.78,.74);c+=vec3(6.,4.4,2.3)*(1.-smoothstep(.03,.037,k));
        c+=vec3(1.55,.65,.12)*exp(-k*16.);
        gl_FragColor=vec4(c,1.);}`
    }));
    sky.frustumCulled=false;sky.renderOrder=-99;scene.add(sky);this.sky=sky;
    const key=new T.DirectionalLight(0xffd3a8,3.05);key.position.set(-3,5,3);scene.add(key);
    const edge=new T.DirectionalLight(0xff782a,6.2);edge.position.set(2,1.4,-5);scene.add(edge);
    const fill=new T.DirectionalLight(0x97caff,1.18);fill.position.set(4,3,1);scene.add(fill);
    const floor=new T.Mesh(new T.PlaneGeometry(140,30).rotateX(-Math.PI/2),new T.ShaderMaterial({
      uniforms:{asphalt:{value:tex.asphalt},normalTex:{value:tex.asphaltN}},
      vertexShader:`varying vec3 w;void main(){w=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`varying vec3 w;uniform sampler2D asphalt,normalTex;
        void main(){
          vec2 p=w.xz;vec3 a=texture2D(asphalt,p*.305).rgb;
          float grain=texture2D(normalTex,p*.285).g-.5;
          float groove=texture2D(asphalt,p*.095).g;
          float lines=1.-smoothstep(.008,.016,abs(fract((p.x+p.y*.2)/4.)-.5)*4.);
          vec3 c=a*vec3(.38,.47,.59)*(.52+groove*1.5)+.02;
          float glow=exp(-abs(p.x-1.26+p.y*.14+grain*4.)*.55);
          float reach=1.-smoothstep(-9.,2.,p.y);
          c+=vec3(.88,.32,.105)*glow*(.72+grain*3.)*reach;
          c+=vec3(.22,.22,.27)*pow(1.-smoothstep(-19.,0.,p.y),1.7);
          c*=1.-.44*lines;
          float paint=1.-smoothstep(.075,.085,abs(p.y+3.4+.17*p.x));
          c+=vec3(.97,.55,.14)*paint*(.47+grain);
          c*=1.-.41*exp(-dot(p,p)*.15);
          gl_FragColor=vec4(max(c,.001),1.);
        }`
    }));
    scene.add(floor);
    const bar=(w,h,d,x,y,z,color)=>{
      const o=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshBasicMaterial({color}));o.position.set(x,y,z);scene.add(o);return o;
    };
    // Trackside guard rail and backlit verticals behind the turntable.
    for(let i=0;i<3;i++)bar(85,.083,.19,0,.18+i*.126,-14,0x202229);
    bar(85,.022,.20,0,.486,-14,0xd58e61);
    for(let i=-6;i<=6;i++)bar(.113,.59,.24,i*2.84, .295,-14.13,0x171a20);
    for(const x of [5.31,6.15,6.99]){
      bar(.068,4.12,.063,x,2,-14.45,0x181920);
      const flag=bar(.55,3.27,.03,x+.266,2.39,-14.45,0x10151d);
      flag.rotation.z=-.041;
      for(let k=0;k<3;k++)bar(.4,.105,.04,x+.284,3.5-k*.2,-14.38,k===0?0xff6119:0xf3e0ce).rotation.z=.37;
    }
  }
  resize(){this.dirty=true}
  render(car,force=false){
    if(!force&&!this.dirty)return;
    this.dirty=false;
    const r=this.renderer,cam=this.camera,A=innerWidth/innerHeight;
    if(!this.film.c){
      this.film.set(1);
      if(r.capabilities.maxSamples>=2)this.film.c.renderTarget1.samples=this.film.c.renderTarget2.samples=2;
    }
    this.film.size();
    const mobile=innerWidth<=760;
    const focusX=mobile?.5:innerWidth<940?.684:.662, focusY=mobile?Math.min(.32,220/innerHeight):.475;
    const fraction=mobile?.824:Math.min(innerWidth<940?.496:.536,1.085/A);
    const dist=9.6;
    cam.clearViewOffset();cam.aspect=A;
    cam.fov=2*Math.atan(5.05/(2*dist*A*fraction))*180/Math.PI;
    cam.position.set(0,mobile?1.75:1.49,dist);
    cam.lookAt(0,.63,0);
    cam.setViewOffset(innerWidth,innerHeight,(.5-focusX)*innerWidth,(.5-focusY)*innerHeight,innerWidth,innerHeight);
    this.sky.material.uniforms.ratio.value=A/1.65;
    car.root.position.set(0,0,0);car.root.rotation.set(0,this.angle,0);
    car.shadow.material.opacity=.97;car.shadow.scale.set(1.36,1,1.19);
    const exposure=r.toneMappingExposure;
    r.toneMappingExposure=1.14;
    this.film.c.render(0);
    r.toneMappingExposure=exposure;
  }
  idle(){if(this.film.c){for(const p of this.film.c.passes)p.dispose?.();this.film.c.dispose();this.film.c=null;}}
}
