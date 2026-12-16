import {add,area,at,centroid,clamp,dist,hash,lerp,normal,roll,scale,sub,unit} from './geo.js'
import {T} from './mesh.js'
import {aatRoofColour} from './aat-roofs.js'

// Khana opens into a scissor lattice. Clip both families of slats
// analytically at the panel ends, leaving the entrance facet clear.
function lattice(n,{q,len,y},timber){
  const bottom=y+.133,height=2.539
  const cells=Math.ceil(len/.377),step=len/cells
  for(const s of [-1,1]){
    const z=s<0?-.119:-.136
    const p=(x,b)=>at(q(s<0?len-x:x,z),bottom+b)
    for(let j=-cells;j<cells;j++){
      const left=Math.max(.013,j*step+.013),right=Math.min(len-.013,(j+cells)*step-.013)
      const a=(left-j*step)/len*height,b=(right-j*step)/len*height
      n.quad(p(left-.013,a),p(right-.013,b),p(right+.013,b),p(left+.013,a),timber,T.wood,.03,1.33)
    }
  }
  for(const h of [bottom-.026,bottom+height-.005])n.wall(q(0,-.143),q(len,-.143),h,.048,timber,T.wood)
}

function felt(tile,w,c,timber){
  const {q,u,len,y,top,i,seed}=w
  const m=tile.base,n=tile.near
  if(!i){
    // A rolled cloth door fastened above the moving door leaf.
    const end=len*.5+.85,start=len-end,h=y+2.716
    n.beam(at(q(start,.183),h),at(q(end,.183),h),.104,c,T.cloth,9,.105,true)
    for(const x of [start+.185,end-.185]){
      n.beam(at(q(x-.037,.183),h),at(q(x+.037,.183),h),.116,0x9d4831,T.cloth,8)
      n.box(q(x,.083),h,.067,top-h,.138,0x9d4831,T.cloth,u)
    }
    return
  }
  lattice(n,w,timber)
  // Each skirt overlaps the next panel under the lower tension band.
  const left=y+.049+roll(seed,i)*.061,right=y+.049+roll(seed,i+1)*.061
  const p=(x,z,b)=>at(q(x,z),b)
  n.quad(p(0,.067,left),p(len,.067,right),p(len,.032,y+.378),p(0,.032,y+.378),scale(c,.81),T.cloth,len,1)
  n.panel(q(.059,.037),u,y+.381,.083,top-y-.477,scale(c,.949),T.cloth)
  m.wall(q(0,.047),q(len,.047),top-.178,.178,scale(c,.926),T.cloth)
}

function thatch(tile,w,centre,cover,rise){
  const {q,u,a,b,len,y,top,seed,i}=w
  const m=tile.base,n=tile.near
  // Extend the same sloping plane as the roof. Neighbouring edges
  // calculate identical outer corners with no gap between facets.
  const factor=Math.min(.103+.035*roll(seed,80),(top-y-2.715)/rise)
  const thickness=.20+.036*roll(seed,81)
  const h=top-rise*factor
  const start=lerp(centre,a,1+factor),end=lerp(centre,b,1+factor)
  const low=h-thickness-.042*roll(seed,101+i),high=h-thickness
  m.quad(at(start,h),at(end,h),at(b,top),at(a,top),cover,T.grass,len/.83,.43)
  m.quad(at(start,low),at(end,high),at(end,h),at(start,h),scale(cover,.86),T.grass,len/.683,.31)
  m.quad(at(a,top-thickness),at(b,top-thickness),at(end,high),at(start,low),scale(cover,.72),T.grass,len/.61,.42)
  const seat=top-thickness-.061
  m.box(q(len/2,.057),seat-.038,len,.038,.114,0x66412e,T.wood,u,true)
  const nPoles=Math.ceil(len/.696)
  for(let j=0;j<nPoles;j++){
    const t=(j+.5)/nPoles,x=t*len
    const toe=lerp(start,end,t)
    n.beam(at(q(x,.011),seat+.041),at(toe,low-.032),.055,0x765037,T.wood,7,.051,true)
  }
}

function vent(n,{q,u,len,y,seed,i},c){
  const x=len*.5,span=Math.min(len*.48,.35+.262*roll(seed,i+61)),h=.18+.084*roll(seed,i+78)
  const base=y+1.916+.169*roll(seed,32)
  const point=(s,z,b)=>at(q(x+s*span*.5,z),base+b)
  // Blind dark recesses preserve the continuous collision and lining.
  n.panel(q(x,.104),u,base,span,h,0x241f19,T.dark)
  for(const s of [-1,1])n.quad(point(s,.104,0),point(s,.152,0),point(s,.152,h),point(s,.104,h),scale(c,.72),T.plaster)
  for(let j=0;j<3;j++){
    const b=j*h/3
    n.quad(point(-1,.162,b),point(1,.162,b),point(1,.112,b+h*.36),point(-1,.112,b+h*.36),0x856049,T.wood)
  }
  for(const a of [base-.059,base+h])n.box(q(x,.093),a,span+.108,.059,.18,c,T.wood,u,true)
}

function mudBricks(tile,w,beehive,c){
  const {q,u,len,y,top}=w
  const m=tile.base,n=tile.near
  // The stepped heads carry the springing course at the dome shoulder.
  const count=beehive?3:1
  for(let j=0;j<count;j++){
    const depth=beehive?.116+j*.071:.071,b=top-(count-j)*.116
    m.wall(q(0,depth),q(len,depth),b,.116,scale(c,1.08-j*.087),T.limewash)
    m.quad(at(q(0,.011),b),at(q(len,.011),b),at(q(len,depth),b),at(q(0,depth),b),scale(c,.79),T.limewash)
  }
  if(beehive){
    const x=len*.5
    for(let j=0;j<3;j++)n.box(q(x,.063+j*.055),top-.592+j*.121,.236+j*.052,.125,.125+j*.11,c,T.plaster,u,true)
  }
  n.wall(q(0,.093),q(len,.093),y+.275,.214,scale(c,.68),T.ashlar,len/.91,.21)
}

function splitBamboo(n,{q,len,y,top},c){
  const spans=Math.ceil(len/.233),height=top-y-.721
  // Split culms alternate in front and behind each upright.
  for(let i=0;i<=spans;i++)n.pole(q(i*len/spans,.051),y+.312,height+.066,.035,scale(c,.68),T.wood,5)
  for(let j=0;j<5;j++){
    const h=y+.348+j*height*.197
    const point=i=>q(i*len/spans,(j+i)%2?.021:.093)
    for(let i=0;i<spans;i++)n.wall(point(i),point(i+1),h,height*.196,scale(c,.83+j*.043),T.wood,.15,.226)
  }
}

function frieze(n,{q,len,y},trim){
  const count=Math.round(len/.358)
  n.wall(q(0,.101),q(len,.101),y+.61,.276,0x6a3323,T.plaster)
  for(let j=0;j<count;j++){
    const p=(a,b)=>at(q((j+a)*len/count,.107),y+.61+b)
    for(const s of [0,1])n.quad(p(s,0),p(.5,.173),p(.5,.256),p(s,.083),trim,T.plaster)
  }
}

// The first chord is always the doorway. Its jambs and lintel come
// from the ordinary entrance path. The internal lattice stays within
// the usual 197 mm furniture setback.
export function roundFrame(tile,f,d,y,top,style){
  if(d?.plan!=='radial')return
  const ps=f.p,centre=centroid(ps),sign=area(ps)>0?-1:1
  const seed=hash(f.id+'/round',tile.seed)
  const cover=aatRoofColour(d.cover,f.id)
  const rise=clamp(parseFloat(f.tags['roof:height'])||dist(centre,ps[0]),.31,8.12)
  const timber=scale(0x875435,.81+roll(seed,1)*.37)
  for(let i=0;i<ps.length;i++){
    const a=ps[i],b=ps[(i+1)%ps.length],len=dist(a,b)
    const u=unit(sub(b,a)),v=normal(u)
    const q=(x,d=0)=>add(add(a,u,x),v,sign*d)
    const w={q,u,a,b,len,y,top,seed,i}
    if(d.type==='ger'){
      felt(tile,w,style.c,timber)
      continue
    }
    if(d.cover==='thatch')thatch(tile,w,centre,cover,rise)
    if(!i)continue
    if(d.cover==='earth')mudBricks(tile,w,d.type==='beehive',style.c)
    else if(d.wall==='bamboo')splitBamboo(tile.near,w,style.c)
    else tile.base.wall(q(0,.079),q(len,.079),y+.292,.251,scale(style.c,.72),T.ashlar,len/.96,.255)
    if(i%3===1)vent(tile.near,w,style.c)
    if(d.ornament==='chevron')frieze(tile.near,w,style.trim)
  }
}
