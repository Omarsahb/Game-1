// Reuse the same edge vertices at every detail level. The outer triangles fan
// out along the complete border to avoid cracks between neighboring tiles.
import * as T from 'three';
const tileIndex = new Map();
function grid(size, stride) {
  const key = size + '/' + stride;
  if(tileIndex.has(key)) return tileIndex.get(key);
  const indices=[], at=(x,z)=>x+(size+1)*z;
  for(let z=0; z<size; z+=stride) for(let x=0; x<size; x+=stride) {
    const right=x+stride, end=z+stride;
    if(x && z && end<size && right<size) {
      indices.push(at(x,z),at(x,end),at(right,z),at(right,z),at(x,end),at(right,end));
      continue;
    }
    const loop=[], center=at(x+stride/2,z+stride/2);
    for(let i=z;i<end;i+=x===0?1:stride) loop.push(at(x,i));
    for(let i=x;i<right;i+=end===size?1:stride) loop.push(at(i,end));
    for(let i=end;i>z;i-=right===size?1:stride) loop.push(at(right,i));
    for(let i=right;i>x;i-=z===0?1:stride) loop.push(at(i,z));
    loop.forEach((a,i)=>indices.push(center,a,loop[(i+1)%loop.length]));
  }
  const index=new T.Uint16BufferAttribute(indices,1);
  tileIndex.set(key,index);
  return index;
}
export function landscapeLOD(tiles, size, cell) {
  const half=size*cell/2, mid=grid(size,2), far=grid(size,4);
  const levels=tiles.map(m=>{
    const g=m.geometry;
    g.computeBoundingSphere();
    return {g,p:g.boundingSphere.center,near:g.index};
  });
  return (camera,q)=>{
    const full=[60,110,160,260][q+1], normal=[235,320,450,680][q+1];
    for(const t of levels){
      const d=Math.max(Math.abs(t.p.x-camera.x),Math.abs(t.p.z-camera.z))-half;
      const index=d<full?t.near:d<normal?mid:far;
      if(t.g.index!==index) t.g.setIndex(index);
    }
  };
}

// A pair of crossed, cut-out crowd planes per spectator replaces hundreds
// of tiny surfaces at the grandstand. Shirt colors still vary per person.
export function crowd(inst,people,colors){
  const c=document.createElement('canvas');c.width=128;c.height=256;
  const ctx=c.getContext('2d');
  const stroke=(a,b,w,color)=>{ctx.lineCap='round';ctx.lineWidth=w;ctx.strokeStyle=color;ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.stroke()};
  stroke([52,176],[42,241],19,'#252837');stroke([76,176],[86,241],19,'#242532');
  stroke([64,106],[64,179],68,'#ddd');
  stroke([40,95],[19,145],18,'#cecfd4');stroke([87,95],[109,138],18,'#a8a9ac');
  stroke([19,148],[52,162],15,'#db9a74');stroke([109,138],[76,154],15,'#e9af87');
  stroke([64,61],[64,74],20,'#b58166');
  stroke([64,32],[64,47],41,'#e4ae87');stroke([63,25],[65,26],46,'#392e2b');
  const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;
  const mat=new T.MeshBasicMaterial({map:tex,alphaTest:.46,side:T.DoubleSide});
  mat.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>', 'if(diffuseColor.g>diffuseColor.r*.85 && diffuseColor.g>.2) diffuseColor.rgb*=vColor.rgb;')};
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute([-.34,0,0,.34,0,0,.34,1.33,0,-.34,1.33,0,0,0,-.34,0,0,.34,0,1.33,.34,0,1.33,-.34],3));
  g.setAttribute('uv',new T.Float32BufferAttribute([0,0,1,0,1,1,0,1,0,0,1,0,1,1,0,1],2));
  g.setIndex([0,1,2,2,3,0,4,5,6,6,7,4]);
  inst(people,g,mat,false,310,colors);
}
