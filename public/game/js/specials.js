// Original body tooling. These chassis share the running gear and paint
// system with the legacy cars. All dimensions are in metres, nose toward +Z.
import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

export const specials=[
  {name:'Raven 69',sub:'V8 fastback. Long gears and a loose rear axle.',bars:[9,7,10],
    spec:{top:1.028,acc:1.04,grip:.958,slide:1.19,mass:1.44},tone:.71,rim:0x43454a,rimM:.94,paint:3,look:8},
  {name:'Pulsar RS',sub:'Rally hatch. Quick launches and tight lines.',bars:[7,10,7],
    spec:{top:.957,acc:1.135,grip:1.085,slide:.96,mass:.84},tone:1.19,rim:0xd49e49,rimM:.91,paint:1,look:9},
  {name:'Vektor X',sub:'Wedge GT. Turbo power and a wide stance.',bars:[10,8,9],
    spec:{top:1.048,acc:1.01,grip:1.006,slide:1.08,mass:1.13},tone:1.08,rim:0x989ba4,rimM:1,paint:0,look:10}
];
const C=[
  // rear bumper, nose, width, rear axle, front axle, belt, roof height,
  // rear glass, back of roof, front of roof, windscreen foot, shoulder width
  [-2.38,2.55,1.10,-1.44,1.46,1.01,1.40,-1.92,-.93,.10,.94,.95],
  [-1.94,2.14,1.075,-1.28,1.32,1.035,1.57,-1.78,-1.42,.23,1.00,.92],
  [-2.32,2.46,1.14,-1.42,1.41,.91,1.15,-1.38,-.69,.21,1.44,.91]
];
const PI=Math.PI;
export function coachwork(model,hi){
  const [back,front,W,rear,fore,belt,roof,foot,r0,r1,screen,U]=C[model-7];
  const v8=model===7,rs=model===8,gt=model===9;
  const ctr={};
  for(const k of ['FL','FR','RL','RR'])ctr[k]=[(W-.126)*(k[1]==='L'?1:-1),.384,k[0]==='F'?fore:rear];
  const group={};
  function put(k,g){
    g=g.index?g.toNonIndexed():g;
    for(const key of Object.keys(g.attributes))if(key!=='position'&&key!=='normal')g.deleteAttribute(key);
    (group[k]??=[]).push(g);
  }
  function box(k,w,h,d,x,y,z,rad=0,rx=0,ry=0,rz=0){
    const g=hi&&rad>0?new RoundedBoxGeometry(w,h,d,1,rad):new T.BoxGeometry(w,h,d);
    put(k,g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x,y,z));
  }
  const bar=(k,a,b,r=.023)=>{
    const p=new T.Vector3(...a), q=new T.Vector3(...b), axis=q.clone().sub(p), c=p.add(q).multiplyScalar(.5);
    const g=new T.CylinderGeometry(r,r,axis.length(),hi?10:5);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),axis.normalize()));
    put(k,g.translate(c.x,c.y,c.z));
  };
  const round=(k,x,y,z,r,d=.03)=>put(k,new T.CylinderGeometry(r,r,d,hi?24:10).rotateX(PI/2).translate(x,y,z));
  const panel=(k,a,b,c,d)=>{
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute([...a,...b,...c,...a,...c,...d],3));g.computeVertexNormals();put(k,g);
  };
  // The side sills rise around the wheel openings. Continuous shoulder and
  // bonnet rings give the paint a broad, uninterrupted highlight.
  const endDrop=z=>T.MathUtils.smoothstep(z,gt?.95:1.72,front)*(gt?.32:rs?.17:.085)+T.MathUtils.smoothstep(-z,1.64,-back)*.035;
  const arch=z=>Math.min(Math.abs(z-rear),Math.abs(z-fore));
  const bottom=z=>arch(z)<.445?.39+Math.sqrt(.445**2-arch(z)**2):.185;
  const edge=z=>W-.068*Math.pow(Math.abs(z)/(z<0?-back:front),6)+.026*Math.exp(-((arch(z)*2)**2));
  const height=z=>belt-endDrop(z);
  const stations=new Set([back,front]);
  for(let i=1;i<42;i++)stations.add(back+(front-back)*i/42);
  for(const a of [rear,fore])for(let j=0;j<=24;j++)stations.add(a+.445*Math.cos(PI*j/24));
  const zs=[...stations].sort((a,b)=>a-b);
  const pos=[],ix=[];
  for(const z of zs){
    const x=edge(z),h=height(z),lo=bottom(z);
    const half=[[x-.28,lo],[x-.045,lo],[x-.018,Math.max(lo,h-.31)],[x,h-.106],[x-.014,h-.048],[x-.066,h-.008],[x-.21,h+.014]];
    const row=[...half,[0,h+.029],...half.slice().reverse().map(([a,b])=>[-a,b])];
    const n=pos.length/3;
    row.forEach(([a,b],i)=>{pos.push(a,b,z);if(n>0&&i){const p=n+i;ix.push(p-16,p,p-1,p-16,p-15,p)}});
  }
  const shell=new T.BufferGeometry();
  shell.setAttribute('position',new T.Float32BufferAttribute(pos,3)); shell.setIndex(ix);shell.computeVertexNormals();put('skin',shell);
  box('hole',1.73,.54,front-back-.1,0,.48,(front+back)/2,.06);
  const topWidth=rs?.781:gt?.68:.754;
  const a=foot,b=r0,c=r1,d=screen,h=roof-.023,y=belt+.014;
  // Cabin, two pairs of quarter windows, pillars and rear screen.
  panel('dark',[-U,y,d],[U,y,d],[topWidth,h,c],[-topWidth,h,c]);
  panel('dark',[U,y,a],[-U,y,a],[-topWidth,h,b],[topWidth,h,b]);
  box('skin',topWidth*2+.065,.076,c-b+.087,0,roof,(b+c)/2,.037);
  for(const s of [-1,1]){
    const X=s*U,Z=s*topWidth;
    panel('dark',[X,y,a],[X,y,d],[Z,h,c],[Z,h,b]);
    const split=rs?-.47:-.57;
    bar('skin',[X,y,d],[Z,h,c],.045);bar('skin',[X,y,a],[Z,h,b],.067);
    bar('dark',[X,y,split],[Z,h,split-.075],.047);
    bar(v8?'chrome':'hole',[X,y,a],[X,y,d],.016);
    bar('skin',[Z,h,b],[Z,h,c],.032);
    panel('skin',[X+s*.006,y,a],[X+s*.006,y,a+(rs?.28:.46)],[Z+s*.006,h,b+.13],[Z+s*.006,h,b]);
    for(const axle of [rear,fore]){
      for(let j=0;j<20;j++){
        const at=i=>{const angle=i/20*PI,z=axle+.45*Math.cos(angle);return [s*(edge(z)-.005),.39+.45*Math.sin(angle),z]};
        bar(rs?'hole':'skin',at(j),at(j+1),rs?.046:.029);
      }
    }
    box('carbon',.095,.105,fore-rear-.87,s*(W-.05),.184,(fore+rear)/2,.024);
    box(v8?'chrome':'hole',.046,.036,.164,s*(W-.012),belt-.154,-.57,.014);
    box('hole',.026,.57,.011,s*(W-.026),.53,-.72,0,0,0,s*.04);
    bar('carbon',[X,.93,.69],[s*1.175,belt+.065,.67],.028);
    box('skin',.214,.102,.152,s*1.178,belt+.09,.673,.045);
    box('chrome',.154,.069,.008,s*1.178,belt+.09,.593,.003);
    if(gt){
      for(let i=0;i<5;i++)box('hole',.068,.025,.57,s*(W+.015),.43+i*.056,-.57,.009,0,.02*s);
      box('hole',.24,.028,.53,s*.74,.765,1.92,.012,.27);
    }
    if(rs)box('carbon',.068,.09,1.69,s*(W-.006),.45,0,.013);
    if(v8)box('chrome',.045,.035,1.9,s*(W-.037),.289,0,.009);
  }
  for(const sign of [1,-1]){
    const z=sign>0?front:back,H=height(z),width=(edge(z)-.042)*2;
    box('skin',width,H-.184,.152,0,(H+.18)/2,z-sign*.075,.065);
    box(v8?'chrome':'carbon',width+.042,v8?.081:.064,.236,0,v8?.44:.194,z-sign*.009,.023);
    box('hole',width-.151,sign>0?.237:.218,.042,0,H-.198,z,.03);
    box('carbon',1.27,.112,.034,0,.32,z,.02);
    if(hi)for(let j=-1;j<=1;j++)box('dark',width-.194,.012,.022,0,H-.198+j*.054,z+.024*sign);
  }
  const yf=height(front)-.19, yr=height(back)-.19;
  for(const s of [-1,1]){
    if(v8){
      for(const u of [.65,.855]){
        round('chrome',s*u,yf,front+.035,.099);
        round('drl',s*u,yf,front+.053,.08);
      }
      for(let j=0;j<3;j++)box('tail',.091,.162,.04,s*(.55+.142*j),yr,back-.03,.015);
      if(s>0)box('carbon',.64,.114,.805,0,1.065,1.49,.036,.03);
      if(s>0)box('hole',.536,.068,.012,0,1.075,1.9);
    } else if(rs){
      for(const x of [.16,.42]){
        round('hole',s*x,.651,front+.092,.135,.164);
        round('chrome',s*x,.651,front+.176,.121);
        round('drl',s*x,.651,front+.194,.099);
      }
      box('drl',.322,.105,.059,s*.698,yf,front+.033,.015);
      box('tail',.284,.17,.046,s*.669,yr,back-.04,.017);
      box('tail',.066,.38,.047,s*.837,yr+.085,back-.04,.02);
      box('carbon',.083,.112,.27,s*.661,roof+.05,-1.51,.02);
    }else{
      box('drl',.46,.038,.038,s*.685,yf+.03,front+.045,.014);
      for(const u of [.55,.81]){
        round('hole',s*u,yr,back-.04,.12);
        round('tail',s*u,yr,back-.057,.096);
        round('dark',s*u,yr,back-.072,.061);
      }
      box('skin',.077,.374,.26,s*.776,1.06,-1.987,.033,-.28);
      box('carbon',.064,.166,.42,s*1.042,1.256,-2.052,.017,.15);
    }
    round('pipe',s*.641,.308,back-.07,.086,.152);round('hole',s*.641,.308,back-.149,.068,.012);
  }
  if(gt){
    for(let i=0;i<8;i++)box('carbon',1.29,.033,.113,0,.958,-1.25-i*.104,.012,.18);
    box('skin',2.05,.061,.332,0,1.243,-2.06,.022,.1);
  }else if(rs){
    box('carbon',1.69,.053,.316,0,roof+.095,-1.59,.017,.14);
    box('skin',.57,.106,.55,0,roof+.071,-.13,.037,-.08);
    box('hole',.47,.069,.022,0,roof+.092,.145);
  }else box('carbon',1.92,.076,.138,0,.999,back+.08,.02,.33);
  return {ctr,extra:Object.fromEntries(Object.entries(group).map(([k,g])=>[k,mergeGeometries(g)]))};
}
