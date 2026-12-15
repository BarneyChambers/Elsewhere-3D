import {structureAt} from '../Elsewhere/src/grade.js'
import {skylineShapes} from './skyline-shapes.js'
import {T,span} from './mesh.js'
import {add,at,basis,dist,lerp,middle,normal,rect,scale,sub,unit} from './geo.js'

const concrete=0xb3aea1,stone=0x898f87,ink=0x263c40,blue=0x1d6269,amber=0xffac2a
const orange=0xd76827,teal=0x487c78,white=0xece8d6,steel=0x718789
const minus=u=>[-u[0],-u[1]]

function railing(tile,a,b,y,end=y,paint=amber){
  const m=tile.base,n=tile.near,v=normal(unit(sub(b,a)))
  const foot=Math.min(y,end),length=dist(a,b)
  tile.solid(a,b,foot,Math.abs(y-end)+1.12,null,.103)
  span(m,a,b,v,y+1.078,end+1.078,.107,.106,paint)
  span(n,a,b,v,y+.55,end+.55,.053,.061,steel)
  const count=Math.ceil(length/2.58)
  for(let i=0;i<count;i++){
    const t=i/count,p=lerp(a,b,t)
    n.box(p,y+(end-y)*t,.103,1.078,.104,ink,T.metal,v)
  }
}
function lamp(tile,p,u,y){
  const m=tile.base,v=normal(u),head=add(p,v,-1.03)
  m.pole(p,y,5.33,.096,ink,T.metal,7,.067)
  m.box(add(p,v,-.58),y+5.23,.14,.1,1.31,ink,T.metal,u)
  m.box(head,y+5.16,.32,.125,.72,ink,T.metal,u)
  m.box(head,y+5.10,.27,.076,.62,0xffedbb,T.light,u,true)
  tile.lights.push({p:head,y:y+4.95,kind:'lamp'})
}

// Long walls are divided in the dam's frame, before finding the owner.
// Lateral sector boundaries never add an end face or a second railing.
function barrage(tile,f){
  const {u,v,c,high,low,crest:y,left,right,intakeX}=f.hydro,q=basis(c,u)
  const m=tile.base,n=tile.near
  const cell=(start,end,side)=>{
    const count=Math.ceil((end-start)/12.8)
    for(let i=0;i<count;i++){
      const size=(end-start)/count,x=start+size*(i+.5)
      if(!tile.owns(q(x,0)))continue
      const l=x-size/2,r=x+size/2
      if(side){
        const foot=low-7
        m.box(q(x,-.41),foot,size,y-foot-1,8.58,scale(stone,i%2?.97:1),T.precast,u)
        // Sloping face on the downstream side. Key the foot into the bed.
        const base=8.7+(high-low)*.22
        const lower=at(q(l,base),foot),upper=at(q(l,4.34),y-.72)
        m.quad(lower,at(q(r,base),foot),at(q(r,4.34),y-.72),upper,scale(concrete,.94+(i%4)*.032),T.precast,size/4,(y-foot)/4.5)
        m.beam(lower,upper,.19,stone,T.concrete,5)
        m.box(q(l,4.1),low-3,.61,y-low+2.4,.77,0xa0988a,T.slab,u)
        m.box(q(l,-4.74),high-.62,.43,y-high+.51,.59,concrete,T.slab,u)
        tile.solid(q(l,5.4),q(r,5.4),foot,y-foot)
      }
      m.box(q(x,0),y-1.24,size,1.21,9.23,stone,T.precast,u)
      m.flat(q(x,0),u,y,size,8.65,0x626668,T.asphalt,size/4,2.1)
      for(const d of [-1,1]){
        m.box(q(x,d*3.64),y-.07,size,.185,1.42,concrete,T.slab,u)
        m.flat(q(x,d*2.71),u,y+.016,size,.119,white)
        const ranges=d===1?[[l,r]]:[[l,Math.min(intakeX-1.18,r)],[Math.max(l,intakeX+1.18),r]]
        for(const [a,b] of ranges)if(b-a>.01){
          railing(tile,q(a,d*4.18),q(b,d*4.18),y+.11,y+.11,0x17535b)
          tile.solid(q(a,d*4.2),q(b,d*4.2),low-2,y-low+2.25)
        }
      }
      for(const k of [-.25,.25])n.flat(q(x+size*k,0),u,y+.018,size*.26,.129,white)
      if(side&&i%3===1)lamp(tile,q(x,4),u,y)
    }
  }
  cell(-left,-10,true)
  cell(-10,10,false)
  cell(10,right,true)
  cell(right,right+24,false)
  for(const x of [-left,right]){
    if(!tile.owns(q(x,0)))continue
    for(const d of [-1,1]){
      const p=q(x,d*4.03)
      m.box(p,y-2.5,2.51,4.43,1.12,stone,T.ashlar,u)
      m.box(p,y+1.93,2.82,.21,1.3,concrete,T.slab,u)
      tile.obstacle(p,u,2.51,1.12,y,2.1)
      tile.label(q(x,d*3.45),u,y+.8,2.24,.77,f.tags.name,blue,-d)
    }
  }
}

function gates(tile,f){
  const {u,v,c,low,high,crest:y}=f.hydro,q=basis(c,u)
  if(!tile.owns(c))return
  const m=tile.base,n=tile.near
  for(const x of [-9,-3,3,9]){
    for(const d of [-1,1]){
      const p=q(x,d*5.25)
      m.box(p,low-2,1.29,y-low+7.48,2.02,concrete,T.precast,u)
      m.box(p,y+5.48,1.53,.46,2.32,stone,T.slab,u)
      n.box(q(x,d*6.3),high-.09,.38,y-high+5.18,.17,blue,T.metal,u)
    }
    m.box(q(x,0),y+5.14,1.16,.66,10.71,stone,T.slab,u,true)
    span(m,q(x,5.4),q(x,27.2),minus(u),high+2.3,low+1.48,1.07,2.41,concrete,T.precast)
    m.box(q(x,30.1),low-.93,1.08,2.41,6.13,concrete,T.precast,u)
  }
  for(const d of [-1,1]){
    m.box(q(0,d*5.12),y+5.74,21.2,.65,1.3,orange,T.metal,u)
    m.box(q(0,d*5.12),y+6.37,21.51,.11,1.41,amber,T.metal,u)
    m.box(q(-.3,d*6.05),y+4.32,13.68,1.37,.25,blue,T.metal,u,true)
    tile.label(q(-.3,d*6.2),u,y+4.43,13,1.11,f.hydro.name.toUpperCase()+'  /  HYDRO',blue,d)
    tile.lights.push({p:q(0,d*5.12),y:y+4.3,kind:'strip'})
  }
  for(const x of [-6,0,6]){
    const p=q(x,5.22)
    m.box(p,high-.24,4.9,2.59,.76,blue,T.shutter,u)
    for(const offset of [-1.68,1.68]){
      const a=q(x+offset,5.42)
      m.pole(a,high+.47,y-high+5.82,.127,0x434c47,T.metal)
      n.box(a,y+6.44,.88,.39,.69,ink,T.metal,u)
    }
    m.box(p,y+6.44,2.1,1.16,1.51,amber,T.metal,u)
    n.box(p,y+7.6,2.24,.13,1.62,ink,T.metal,u)
    // The water sheet follows the measured spillway. Streaks break up
    // into a lower, wider patch of foam at the foot of each gate.
    span(m,q(x,4),q(x,26),minus(u),high+.36,low+.36,5.17,.68,0x7cb9c2,T.pool)
    for(let i=0;i<13;i++){
      const dx=x-2.32+i*.387,z=5.94+(i*17%11)*.245
      const top=high+.421-(high-low)*(z-4)/22
      span(n,q(dx,z),q(dx,26),minus(u),top,low+.43,.115+i%3*.052,.016,i%2?0xa5e2dd:0xd1f1e8,T.pool)
      m.pole(q(dx,26.55+(i*7%9)*.52),low-.33,.54+(i%5)*.113,.74,0xa7d6d4,T.pool,7,.42)
    }
    for(const d of [-1,1])m.box(q(x+d*1.4,32.32),low-.37,.61,.91,1.96,stone,T.concrete,u)
  }
}

function pipe(tile,f){
  const {heights}=f.structure
  for(let i=2;i<f.p.length;i++){
    const a=f.p[i-1],b=f.p[i]
    if(!tile.owns(middle(a,b)))continue
    const m=tile.base,n=tile.near
    const y=heights[i-1],z=heights[i],u=unit(sub(b,a))
    m.beam(at(a,y),at(b,z),1.52,teal,T.metal,16,1.52,true)
    const count=Math.ceil(dist(a,b)/6.2)
    for(let j=0;j<count;j++){
      const t=j/count,p=lerp(a,b,t),h=y+(z-y)*t
      const d=.28/dist(a,b)
      n.beam(at(p,h),at(lerp(a,b,t+d),h+(z-y)*d),1.625,ink,T.metal,16)
      if(j%2===0){
        const ground=Math.min(h-1.62,tile.h(p))-.63
        m.box(p,ground,1.21,h-ground-1.46,2.13,stone,T.precast,u)
        m.box(p,h-1.79,1.64,.62,3.48,concrete,T.slab,u)
        tile.obstacle(p,u,1.23,2.14,ground,h-ground-1.14)
      }
      const next=lerp(a,b,(j+1)/count)
      tile.solid(p,next,Math.min(h,h+(z-y)/count)-1.53,Math.abs(y-z)/count+3.09,null,1.47)
    }
  }
}
function intake(tile,f){
  const {u,v,high,crest}=f.hydro,p=f.p[0],q=basis(p,u)
  if(!tile.owns(p))return
  const m=tile.base,n=tile.near
  m.box(p,high-1,22,crest-high+1,8.46,concrete,T.slab,u)
  m.box(p,crest,12,4.18,5.4,0xe3d9bf,T.brick,u)
  tile.obstacle(p,u,12,5.4,crest,4.18)
  m.box(p,crest+4.18,13.02,.26,7.21,blue,T.roof,u)
  for(const d of [-1,1])for(let i=-2;i<=2;i++){
    const window=q(i*2.21,d*2.71)
    m.box(window,crest+1.12,1.74,1.59,.08,0x577883,T.pane,u)
    m.box(window,crest+1.03,1.92,.15,.27,0x245e65,T.metal,u)
  }
  for(let i=-9;i<=9;i++)m.box(q(i,-4.21),high-.3,.18,crest-high+.32,.34,ink,T.metal,u)
  railing(tile,q(-10.9,-4.2),q(10.9,-4.2),crest)
  for(const d of [-1,1]){
    railing(tile,q(d*10.9,-4.2),q(d*10.9,4.2),crest)
    railing(tile,q(d*10.9,4.2),q(d*1.16,4.2),crest)
    railing(tile,q(d*1.16,4.2),q(d*1.16,18.86),crest)
  }
  m.box(q(0,11.57),crest-.46,2.4,.47,14.93,steel,T.metal,u,true)
  for(let z=4.6;z<18.5;z+=.77)n.flat(q(0,z),u,crest+.032,2.35,.056,ink)
  for(const d of [-1,1]){
    m.box(add(p,v,d*2.78),crest+3,7.17,.9,.14,ink,T.metal,u)
    tile.label(add(p,v,d*2.87),u,crest+3.06,6.86,.74,'INTAKE  /  01',ink,d)
  }
}

function switchyard(tile,f){
  const {u,c}=f.hydro,q=basis(c,u)
  const y=f.structure.start,m=tile.base,n=tile.near
  if(!tile.owns(c))return
  m.box(c,y-.23,34,.39,42,0xb2ad9a,T.gravel,u)
  for(const s of [-1,1]){
    for(const x of [-15,0,15]){
      const p=q(x,17*s)
      m.box(p,y,.46,10.8,.47,steel,T.metal,u)
      tile.obstacle(p,u,.46,.47,y,10.8)
      n.box(q(x+.46,17*s),y,.17,10.8,.19,ink,T.metal,u)
    }
    m.box(q(0,s*17),y+9.9,31,.85,.42,steel,T.truss,u)
    for(let i=-4;i<=4;i++){
      const p=q(i*3.27,s*17)
      n.pole(p,y+8,2,.18,0x726755,T.metal)
      for(let j=0;j<5;j++)n.pole(p,y+8+j*.35,.13,.27,0xe1d8be,T.ceramic)
    }
  }
  for(let i=-1;i<=1;i++){
    const x=i*10.15,p=q(x,0)
    m.box(p,y+.19,6.05,3.6,9.17,0x556a69,T.seam,u)
    m.box(p,y+3.79,6.39,.24,9.5,ink,T.metal,u)
    tile.obstacle(p,u,6.38,9.51,y,4.04)
    for(const d of [-1,1]){
      for(let j=-5;j<=5;j++)n.box(q(x+3.17*d,.72*j),y+.32,.58,3.18,.17,steel,T.metal,u)
      for(let j=-1;j<=1;j++){
        const a=q(x+j*1.94,d*2.79),b=q(i*9.81+j*3.27,d*17)
        m.pole(a,y+4,1.93,.259,0x826e59,T.metal,8)
        for(let k=0;k<5;k++)n.pole(a,y+4.18+k*.322,.14,.36,0xe9ddbf,T.ceramic)
        n.beam(at(a,y+5.93),at(b,y+8),.045,ink,T.metal)
      }
    }
  }
  for(let i=0;i<4;i++){
    const a=f.p[i],b=f.p[(i+1)%4],len=dist(a,b)
    m.wall(a,b,y,2.44,steel,T.fence,len/2,1)
    for(let j=0;j<len;j+=3.3)n.pole(lerp(a,b,j/len),y,2.51,.063,steel,T.metal)
    tile.solid(a,b,y,2.4)
  }
}
function apron(tile,f){
  const {u,v,centre:p,door,name,low}=f.hydro,q=basis(p,u)
  const y=f.structure.start-.085,m=tile.base
  if(!tile.owns(p))return
  // A recessed headwall beyond the hall connects the low river to the
  // conduit beneath the higher service yard.
  for(const z of [-8,6])m.box(q(-28,z),low-1,4,y-low+1.56,3.05,stone,T.concrete,u)
  m.box(q(-27,-1),y-.82,3,.81,14.3,concrete,T.precast,u)
  for(let i=-5;i<=5;i++)m.box(q(-28.63,i-1),low,.32,y-low-.8,.28,ink,T.metal,u)
  railing(tile,q(-26,-15),q(-26,40),y)
  for(const side of [-1,1]){
    const r=add(door,u,side*7.6)
    m.box(add(r,v,.2),y,1.14,5.37,.76,teal,T.metal,u)
    tile.obstacle(add(r,v,.2),u,1.14,.76,y,5.37)
    lamp(tile,add(add(door,u,side*19),v,15),u,y)
  }
  m.box(add(door,v,.94),y+4.26,16.5,1.21,2.26,blue,T.metal,u,true)
  tile.label(add(door,v,2.085),u,y+4.39,15.96,.95,name.toUpperCase()+'  /  TURBINE HALL',blue,1)
  for(const x of [-18,-12,-6,0,6,12,18]){
    m.box(q(x,16.11),y+6.37,5.1,3.77,.27,teal,T.metal,u)
    for(const dx of [-1.64,0,1.64])m.box(q(x+dx,16.27),y+6.51,1.46,3.45,.15,0x53767d,T.pane,u)
    m.box(q(x,16.42),y+6.29,5.32,.23,.74,concrete,T.slab,u)
  }
  for(const x of [-15,-10,-5,0,5,10,15]){
    m.box(q(x,-14),y+11.08,1.52,2.51,1.43,teal,T.louver,u)
    m.box(q(x,-14),y+13.59,1.71,.11,1.64,ink,T.metal,u)
  }
}

function approach(tile,f){
  const m=tile.base
  for(let i=1;i<f.p.length;i++){
    const a=f.p[i-1],b=f.p[i],len=dist(a,b),u=unit(sub(b,a)),v=normal(u)
    const count=Math.ceil(len/21)
    for(let j=0;j<count;j++){
      const p=lerp(a,b,j/count),r=lerp(a,b,(j+1)/count)
      if(!tile.owns(middle(p,r)))continue
      const y=structureAt(f.structure,p),z=structureAt(f.structure,r)
      if(Math.abs(y-z)<.01)continue
      for(const d of [-1,1]){
        span(m,add(p,v,3.24*d),add(r,v,3.24*d),v,y+.061,z+.061,.11,0,white)
      }
      if(i<f.p.length-3){
        const outer=minus(v)
        railing(tile,add(p,outer,4.17),add(r,outer,4.17),y,z,steel)
      }
    }
  }
}

export function buildHydro(tile){
  for(const f of tile.fs)switch(f.hydro?.kind){
    case 'dam':barrage(tile,f);break
    case 'spillway':gates(tile,f);break
    case 'intake':intake(tile,f);break
    case 'penstock':pipe(tile,f);break
    case 'grid':switchyard(tile,f);break
    case 'hall':apron(tile,f);break
    case 'approach':approach(tile,f);break
  }
}

export function hydroSkyline(site,origin,vertex,indices){
  if(dist(site.c,origin)>2100)return
  const {block,put,quad}=skylineShapes(origin,vertex,indices)
  const {u,c,crest:y,low,high,left,right}=site,q=basis(c,u)
  for(const [a,b] of [[-left,-9],[9,right]]){
    block(rect(q((a+b)/2,0),u,b-a,8.2),low-6,y-.12,stone,0x5f6362)
    quad(put(q(a,9),low-4,concrete),put(q(b,9),low-4,concrete),put(q(b,4.1),y-.44,concrete),put(q(a,4.1),y-.44,concrete))
  }
  for(const x of [-9,-3,3,9])block(rect(q(x,4.98),u,1.18,2.07),low,y+5.62,concrete)
  block(rect(q(0,4.98),u,21,1.18),y+5.6,y+6.3,orange,orange)
  quad(put(q(-8,26),low+.1,0x89bbbc),put(q(8,26),low+.1,0x89bbbc),put(q(8,4),high+.1,0x89bbbc),put(q(-8,4),high+.1,0x89bbbc))
  block(rect(site.intake.p[0],u,21.7,8.3),high-2,y-.1,concrete)
  block(rect(site.intake.p[0],u,11.96,5.39),y,y+4.18,concrete,blue)
  block(rect(middle(...site.catwalk.p),u,2.34,18.7),y-.39,y-.07,steel)
  for(const x of [124,134,144])block(rect(q(x,76),u,5.91,9.12),site.bench,site.bench+3.82,teal,ink)
  for(const f of site.parts)if(f.hydro.kind==='penstock'){
    const [,,p,r]=f.p,a=f.p[1],b=f.structure.heights
    for(const [v,t,h,g] of [[a,p,b[1],b[2]],[p,r,b[2],b[3]]]){
      const n=normal(unit(sub(t,v)))
      quad(put(add(v,n,1.3),h+1.33,teal),put(add(t,n,1.3),g+1.33,teal),put(add(t,n,-1.3),g+1.33,teal),put(add(v,n,-1.3),h+1.33,teal))
    }
  }
}
