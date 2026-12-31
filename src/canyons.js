import {canyonPoint,canyonSample} from '../Elsewhere/src/canyons.js'
import {add,at,clamp,dir,dot,gridHash,normal,random,scale,sub,TAU,unit} from './geo.js'
import {T,canyonStone,cross3,minus,norm} from './mesh.js'
import {slab} from './talus.js'
import {slotBarrier} from './relief.js'

export function canyonTint(site,sample){
  const light=.91+.12*clamp(Math.abs(sample.lateral)/sample.wall)
  return scale(canyonStone[site.rock],light)
}

// Work in survey stations, not sector-local coordinates. The same rows
// define the material boundary, wall mesh and stone placement on both
// sides of a sector edge, even when the canyon axis is outside the tile.
function sections(tile,site){
  const step=site.kind==='slot'?1.5:6
  const centre=dot(sub(tile.origin,site.p),site.u)
  const start=Math.max(-site.half,Math.floor((centre-108)/step)*step)
  const end=Math.min(site.half,centre+108),rows=[]
  let near=false
  for(let x=start;x<=end;x+=step){
    const p=canyonPoint(site,x,0),s=canyonSample(site,...p)
    if(!s||s.weight<=.02)continue
    const left=canyonSample(site,...add(p,site.v,-1)),right=canyonSample(site,...add(p,site.v))
    const lateral=dot(sub(tile.origin,p),site.v)
    if(lateral>=-left.wall-104&&lateral<=right.wall+104)near=true
    const base=site.kind==='slot'&&s.weight<1?tile.relief.height(...p):s.level
    rows.push({...s,p,left,right,base})
  }
  return near?rows:[]
}

function outline(rows,v){
  const ring=[]
  for(const side of [-1,1]){
    for(let i=0;i<rows.length;i++){
      const s=rows[side===1?rows.length-1-i:i]
      const rim=(side<0?s.left:s.right).wall+3.1+.67*Math.sin(.49*s.along+side)
      ring.push(add(s.p,v,side*rim))
    }
  }
  return ring
}

// Wind and runoff flute the sandstone on top of the broader profile
// sampled by the two-metre walking grid. Varying the setback with height
// creates shallow undercuts, with a continuous clear channel at the foot.
function slotWalls(tile,site,rows){
  // The source palette still carries the geology. The optical response
  // belongs to the exposed wall only, never the walkable ground.
  tile.slotFinish={surface:T.slotWall,role:'fluted-rock',occlusion:1,roughness:.81,metal:0}
  const m=tile.base,count=28,phase=(site.seed%257)*.13
  const stone=canyonStone[site.rock]
  for(const side of [-1,1]){
    const rows3=rows.map(s=>{
      const ps=[],x=s.along,bank=side<0?s.left:s.right
      const depth=bank.depth*s.weight
      for(let j=0;j<count;j++){
        const t=j/(count-1),h=t*depth
        const flute=Math.sin(.56*x+phase+side*.17*h)+.47*Math.sin(.84*x-.72*h)
        const shelf=Math.sin(.81*h+Math.sin(.28*x)+phase)
        const edge=s.width*.5-.22
        const retreat=(bank.wall-edge)*t*t*(.55+.34*t)
        const ripples=clamp(h*.67)*((.18+.24*t)*flute+.16*shelf+.07*Math.sin(2.17*h+.15*x))
        const d=Math.max(edge-.14,edge+retreat+ripples)
        const y=s.base-.37+(depth+.48)*t
        ps.push(at(add(s.p,site.v,side*d),y))
      }
      // Bury the outside edge below the walking grid. This rounded lip
      // also masks the tops of intersecting terrain triangles.
      const rim=add(s.p,site.v,side*(bank.wall+2.35))
      ps.push(at(rim,s.base+depth-.41))
      return ps
    })
    for(let i=1;i<rows.length;i++){
      const a=rows3[i-1],b=rows3[i]
      const emit=(j,k)=>{
        const p=rows3[j],up=minus(p[Math.min(k+1,count)],p[Math.max(k-1,0)])
        const along=minus(rows3[Math.min(j+1,rows.length-1)][k],rows3[Math.max(0,j-1)][k])
        const n=norm(side>0?cross3(up,along):cross3(along,up))
        return m.vertex(p[k],n,rows[j].along,k/count,T.slotWall,stone)
      }
      let previous=-1
      for(let j=1;j<=count;j++){
        if(!tile.owns([(a[j-1][0]+b[j][0])/2,(a[j-1][2]+b[j][2])/2])){
          previous=-1
          continue
        }
        if(previous<0){
          previous=emit(i-1,j-1)
          emit(i,j-1)
        }
        const next=emit(i-1,j)
        emit(i,j)
        m.indices.push(previous,next,next+1,previous,next+1,previous+1)
        previous=next
      }
    }
  }
}

// The smallest fragments need only a tilted cap and five buried corners.
// Sharing vertices keeps a fan of scree cheaper than one fractured slab.
function chip(tile,p,r,size,c){
  const m=tile.near,y=tile.h(p),axis=r(0,TAU)
  const i=m.vertex(at(add(p,dir(axis),size*.16),y+size*r(.3,.71)),[0,1,0],.5,1,T.stone,c)
  for(let j=0;j<5;j++){
    const a=dir(axis+TAU*j/5+r(-.21,.21)),q=add(p,a,size*r(.78,1.32))
    m.vertex(at(q,y-size*.16),norm([a[0],.47,a[1]]),j/5,0,T.stone,c)
    m.indices.push(i,i+1+(j+1)%5,i+1+j)
  }
}

// Small wash deposits collect along the outside bend and around the
// wall toe. Independent seeds keep a sector boundary from moving a fan.
function washFans(tile,site,rows){
  const stone=canyonStone[site.rock]
  for(const row of rows)for(const side of [-1,1]){
    const r=random(gridHash(site.seed+32,Math.round(row.along*2),side))
    if(r()<.63)continue
    const edge=row.width*.5-r(.35,.83),p=add(row.p,site.v,side*edge)
    const radius=r(.16,side<0?.77:.4)
    if(tile.owns(p)){
      const y=tile.h(p)
      if(r()<.23)scrub(tile,p,y,r,r(.31,.89))
      else{
        slab(tile.base,p,y,r,site.u,radius,radius*r(.53,1.37),scale(stone,r(.74,1.23)),radius<.24)
        tile.shadows.push([p,radius*1.57,radius,0])
      }
    }
    const chips=random(gridHash(site.seed+33,Math.round(row.along*2),side))
    for(let j=0;j<6;j++){
      const q=add(add(p,site.u,chips(-.95,.95)),site.v,-side*chips(0,1.43))
      const size=chips(.032,.171),colour=scale(stone,chips(.5,1.25))
      if(tile.owns(q)){
        const rand=random(gridHash(site.seed+j,Math.round(row.along*2),side))
        chip(tile,q,rand,size,colour)
      }
    }
  }
}

// Place a broken spur into the uphill side of a steep gorge face.
// Recess the softer beds, leave a pale bevel on the resistant cap and
// extend the toe into the slope so no edge hangs above the terrain.
function spur(tile,p,y,up,grade,r,c){
  const u=normal(up),width=r(3.2,9.7),reach=width*r(.41,.86)
  const h=Math.min(34,reach*grade*r(.74,1.43)),m=tile.base
  const cap=reach*r(.24,.59),phase=r(0,TAU)
  const beds=[[0,-1.41],[1,-.91],[.82,-.33],[.96,-.28],[.76,.08],[.38,.17]]
  const rows=beds.map(()=>[])
  for(let i=0;i<=9;i++){
    const f=i/9,x=(f-.5)*2,depth=Math.sin(Math.PI*f)**.64*r(.77,1.13)
    const seam=.068*Math.sin(f*3.36+phase)
    for(let j=0;j<rows.length;j++){
      const [d,t]=beds[j],lateral=x*width*(1-.21*t)+r(-.15,.15)
      const q=add(add(p,u,lateral),up,cap-depth*d*reach+r(-.13,.13))
      rows[j].push(at(q,y+h*(t+seam)+r(-.17,.17)))
    }
  }
  for(let j=1;j<rows.length;j++)for(let i=1;i<rows[j].length;i++){
    const a=rows[j-1],b=rows[j]
    const colour=scale(c,(j===3?.66:j===5?1.14:.96)*r(.91,1.05))
    m.quad(a[i-1],a[i],b[i],b[i-1],colour,T.gorgeWall,1,.2,null,0,(j-1)*.2)
  }
}

function scrub(tile,p,y,r,h){
  const m=h>.73?tile.base:tile.near
  const tint=r.pick([0x78805a,0x777738,0x909367,0xb79d52])
  for(let i=0;i<6;i++){
    const axis=dir(i*2.4),tip=add(p,axis,h*r(.21,.63))
    const high=y+h*r(.56,1.14),end=at(tip,high)
    if(h>.65)m.beam(at(p,y-.075),end,h*.029,0x664a35,T.bark,4,h*.007)
    m.panel(tip,normal(axis),high-.61*h,.83*h,.74*h,scale(tint,r(.85,1.17)),T.leaf)
  }
  if(r()<.23){
    const n=tile.near,c=r.pick([0xe9ba47,0xdb7740,0xede2bf])
    for(let i=0;i<5;i++){
      const tip=add(p,dir(2.4*i),r(.05,.29)),top=y+h*r(.8,1.2)
      n.beam(at(p,y-.04),at(tip,top),.008,0x706c36,T.bark,3,.004)
      n.pole(tip,top,.046,.038,c,T.solid,5,.06)
    }
  }
  tile.shadows.push([p,h*.92,h*.83,0])
}

function weathering(tile,site){
  const slot=site.kind==='slot',step=slot?3.2:8
  const [x0,z0,x1,z1]=tile.box,stone=canyonStone[site.rock]
  for(let i=Math.floor(x0/step);i*step<x1;i++)for(let j=Math.floor(z0/step);j*step<z1;j++){
    const r=random(gridHash(site.seed+173,i,j))
    const p=[(i+r(.07,.93))*step,(j+r(.07,.93))*step]
    if(!tile.owns(p))continue
    const s=canyonSample(site,...p)
    if(!s||s.weight<=.02)continue
    const side=Math.abs(s.lateral),edge=side-s.width/2
    if(side>s.wall+2.8||edge<(slot?.2:1.2))continue
    if(slot&&side<s.wall-1.2)continue
    const y=tile.h(p),d=slot?.63:1.7
    const delta=[tile.h(add(p,[1,0],d))-tile.h(add(p,[1,0],-d)),
      tile.h(add(p,[0,1],d))-tile.h(add(p,[0,1],-d))]
    const grade=Math.hypot(...delta)/(2*d)
    if(grade>1.1){
      if(!slot&&r()<.16)spur(tile,p,y,unit(delta),grade,r,stone)
      continue
    }
    if(r()<(slot?.27:.34)){
      scrub(tile,p,y,r,slot?r(.2,.63):r(.32,1.68))
      continue
    }
    const size=slot?r(.097,.41):r(.22,1.64)
    const c=scale(stone,r(.67,1.15))
    slab(tile.base,p,y,r,dir(r(0,TAU)),size,size*r(.44,1.11),c,size<.33)
    tile.shadows.push([p,size*1.3,size,0])
    for(let k=0;k<5;k++){
      const q=add(p,dir(r(0,TAU)),size*r(.78,2.36)),w=size*r(.11,.43)
      if(!tile.owns(q))continue
      chip(tile,q,r,w,scale(c,r(.7,1.19)))
    }
  }
}

export function buildCanyons(tile){
  for(const site of tile.canyons){
    const rows=sections(tile,site)
    if(rows.length<2)continue
    const code=Object.keys(canyonStone).indexOf(site.rock)+(site.kind==='slot'?0:5)
    tile.canyonBeds??=[]
    tile.canyonBeds.push({ring:outline(rows,site.v),code})
    if(site.kind==='slot'){
      slotWalls(tile,site,rows)
      washFans(tile,site,rows)
      slotBarrier(tile,site,rows)
    }
    weathering(tile,site)
  }
}
