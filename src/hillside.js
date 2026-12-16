import {buildingHeight} from '../Elsewhere/src/grade.js'
import {building} from './buildings.js'
import {T} from './mesh.js'
import {add,at,basis,bounds,centroid,dist,hash,hits,lerp,normal,random,rect,sub,unit} from './geo.js'
import {walkSurface} from './levels.js'

export function propertyFloors(tile){
  const result=[]
  for(const f of tile.fs){
    if(!f.propertyId||!f.structure||!(f.tags.highway||f.tags.leisure==='garden'))continue
    const surface=walkSurface(f)
    if(!hits(tile.box,surface.box))continue
    // Keep the atlas ramp for collision. A second, discrete height is
    // needed by the boot solver at the exact centres of the drawn steps.
    if(f.tags.highway==='steps'&&+f.tags.step_count>0){
      const {a,b,start,end}=f.structure
      const u=unit(sub(b,a))
      surface.flight={p:a,u,v:normal(u),run:dist(a,b),steps:+f.tags.step_count,
        y:start,rise:end-start,half:surface.r,indoor:f.tags.indoor==='yes'}
    }
    result.push(surface)
  }
  return result
}

// Both walks have the same run and riser dimensions as the atlas. The
// terrace has a solid retaining wall, including below the side rails.
function flight(tile,q,u,a,b,low,high,count,stone,base){
  const m=tile.base,n=tile.near,run=(b-a)/count,rise=(high-low)/count
  const tex=stone?T.ashlar:T.wood,colour=stone?0xb1a798:0x946f4e
  for(let i=0;i<count;i++){
    const p=q(0,a+(i+.5)*run),top=low+rise*(i+1)
    m.box(p,base,1.56,top-base,run,colour,tex,u)
    n.box(p,top-.036,1.59,.036,run+.027,stone?0xd6cdb7:0xd7ab76,tex,u)
  }
  for(const x of [-.78,.78]){
    const start=q(x,a),end=q(x,b)
    tile.solid(start,end,base,high+1-base)
    n.beam(at(start,low+1.03),at(end,high+1.03),.04,0x543d2b,T.wood,6)
    for(let i=0;i<=count;i+=2){
      n.pole(q(x,a+run*i),low+rise*i-.02,1.04,.026,0x313631,T.iron,5)
    }
  }
}
function railing(tile,a,b,y,bottom){
  const m=tile.near,posts=Math.max(1,Math.ceil(dist(a,b)/1.4))
  tile.solid(a,b,bottom,y+1-bottom)
  for(let i=0;i<=posts;i++)m.pole(lerp(a,b,i/posts),y,1,.041,0x3b4c4a,T.iron,5)
  for(const h of [.45,.97])m.beam(at(a,y+h),at(b,y+h),.034,0x404b42,T.iron,6)
}
function terrace(tile,f,q,base){
  const {garden:y,span,u,depth,rear,foot,head,endPlot,count}=f.split
  const m=tile.base,n=tile.near,side=span*.5
  // Landing at the walk-out door, then an open flight to the planted deck.
  m.box(q(0,(foot+depth)*.5),base,1.56,rear-base,foot-depth,0xb6a798,T.ashlar,u)
  for(const x of [-.78,.78])railing(tile,q(x,depth),q(x,foot),rear,base)
  flight(tile,q,u,foot,head,rear,y,18-count,true,base)
  const length=endPlot-head,mid=(head+endPlot)*.5
  m.box(q(0,mid),base,span,y-.16-base,length,0x9d9080,T.ashlar,u)
  m.box(q(0,mid),y-.16,span+.035,.16,length+.035,0xc0b5a5,T.slab,u)
  m.flat(q(0,mid),u,y+.004,span-.22,length-.24,0x657e46,T.grass,span/2,length/2)
  m.flat(q(0,head+length*.32),u,y+.009,1.51,length*.64,0xcebaa2,T.paving,1.5,length*.6)
  railing(tile,q(-side,endPlot),q(side,endPlot),y,base)
  const r=random(hash(f.id+'/beds',tile.seed))
  // A weather course and projecting piers divide the long stone face.
  for(const t of [-.46,-.23,0,.23,.46]){
    const x=t*span
    m.box(q(x,endPlot+.055),base,.34,y-.18-base,.17,0x807a6e,T.ashlar,u)
    n.box(q(x,endPlot+.055),y-.29,.46,.12,.26,0xb9ad94,T.slab,u)
    n.panel(q(x,endPlot+.15),u,y-.8,.15,.26,0x58594f,T.drain)
  }
  m.box(q(0,endPlot),y-.24,span+.24,.14,.31,0xc6baa3,T.slab,u)
  if(length>4){
    const p=q(0,endPlot-.72)
    for(let j=-2;j<=2;j++)n.box(add(p,normal(u),j*.103),y+.43,2.15,.072,.094,0xb08653,T.wood,u)
    for(const x of [-.79,.79]){
      n.box(add(p,u,x),y,.105,.45,.47,0x343933,T.iron,u)
      n.box(add(add(p,u,x),normal(u),.21),y+.44,.079,.51,.081,0x343933,T.iron,u)
    }
    n.box(add(p,normal(u),.21),y+.68,2.16,.244,.079,0xac7846,T.wood,u)
    tile.obstacle(p,u,2.13,.49,y,.84)
  }
  for(const sideSign of [-1,1]){
    const edge=sideSign*side
    railing(tile,q(edge,head),q(edge,endPlot),y,base)
    railing(tile,q(edge,head),q(sideSign*.78,head),y,base)
    const bed=q(edge-sideSign*.76,mid),d=length-.86
    m.box(bed,y,.94,.4,d,0x955d3c,T.brick,u)
    m.box(bed,y+.39,.78,.043,d-.15,0x4b372d,T.gravel,u)
    tile.obstacle(bed,u,.94,d,y,.66)
    const leaf=r.pick([0x7b9040,0x587837,0x4c7939])
    for(let i=0;i<d-.23;i+=.29){
      const p=add(bed,normal(u),i-d/2+.14),h=r(.37,.76)
      for(const axis of [u,normal(u)])n.panel(p,axis,y+.42,.68,h,leaf,T.leaf)
      if(r()<.64)n.panel(p,u,y+.42+h*.76,.25,.19,r.pick([0xe59759,0xfcde89,0xd67778]),T.weeds)
    }
    for(const d of [head+.23,mid,endPlot-.23])
      m.box(q(edge+sideSign*.04,d),base,.16,y-.18-base,.38,0x8c806f,T.ashlar,u)
    m.box(q(edge,mid),y-.245,.32,.2,length+.16,0xc0b5a0,T.slab,u)
    if(span>8.1&&length>2.68&&(sideSign<0||r()<.44)){
      const x=sideSign*(side-1.24)
      const a=q(x,head+.33),b=q(x,endPlot-.33)
      for(const p of [a,b])m.pole(p,y,2.32,.061,0x8e6846,T.wood)
      n.beam(at(a,y+2.24),at(b,y+2.24),.076,0x79583a,T.wood)
      for(let d=head+.34;d<endPlot-.3;d+=.51){
        n.box(q(x+sideSign*.41,d),y+2.27,1.58,.092,.081,0x946e47,T.wood,u)
        if(r()<.66){
          const h=r(.51,1.2)
          n.panel(q(x+sideSign*.92,d),normal(u),y+2.35-h,.78,h,leaf,T.ivy)
          n.flat(q(x+sideSign*.39,d),u,y+2.38,1.26,.83,leaf,T.leaf)
        }
      }
    }
  }
  tile.loot(f.split.gardenId+'/herbs',q(side-1.33,mid),y+.51,'crops','Terrace herb bed')
}
function roof(tile,q,s,a,b,y,colour){
  const {u,width}=s,m=tile.base,n=tile.near
  const x=width/2+.23,high=y+.46
  const corners=[at(q(-x,a),y),at(q(x,a),y),at(q(x,b),high),at(q(-x,b),high)]
  m.quad(...corners,colour,T.seam,width/1.9,(b-a)/2)
  for(const side of [-1,1]){
    const p=q(x*side,a),r=q(x*side,b)
    m.quad(at(p,y-.11),at(r,y-.11),at(r,high),at(p,y),0x8b8276,T.siding,3,1)
    n.beam(at(p,y),at(r,high),.057,0x514c45,T.metal)
  }
  m.wall(q(-x,b),q(x,b),y-.11,.57,0xaca492,T.wood)
  m.box(q(0,a),y-.13,width+.56,.15,.11,0x5e6059,T.metal,u)
  m.flat(q(0,(a+b)*.5),u,y-.1,width+.46,b-a,0xc9c2b5,T.wood)
}

// Generate the same domestic facades, doors, interiors and loot as ordinary
// houses. Ownership is decided by the complete footprint before it is split.
export function hillsideDwelling(tile,f){
  if(!tile.owns(centroid(f.p)))return
  const s=f.split,{origin,u,width,depth,front,rear,start,end,count,endPlot,span}=s
  const q=basis(origin,u),m=tile.base,h=buildingHeight(f.tags)
  const base=Math.min(front-1,...f.p.map(p=>tile.h(p)-.4),
    ...[-span/2,span/2].map(x=>tile.h(q(x,endPlot))-.4))
  for(const upper of [false,true]){
    const d=upper?depth-end:start,y=upper?rear:front,axis=upper?u.map(x=>-x):u
    const p=rect(q(0,upper?depth-d/2:d/2),axis,width,d)
    const id=upper?f.id+'/rear':f.id
    building(tile,{id,p,box:bounds(p),kind:'area',tags:f.tags,wing:{id:f.id,y,depth:d}})
  }
  flight(tile,q,u,start,end,front,rear,count,false,base)
  const mid=(start+end)*.5
  // Central stair hall between the two occupied volumes. Stone side bays
  // retain the bank without filling the stair opening.
  for(const sign of [-1,1]){
    const w=width/2-.84,p=q(sign*(.84+w/2),mid)
    m.box(p,base,w,rear+h-base,end-start,0xb3a492,T.ashlar,u)
    tile.solid(q(sign*width/2,start),q(sign*width/2,end),base,rear+h-base)
  }
  m.flat(q(0,mid),u,rear+2.84,1.68,end-start,0xd6c9b3,T.ceiling)
  m.wall(q(-.84,start),q(.84,start),front+h,rear-front,0xb3a492,T.siding)
  const colour=f.tags['roof:material']==='roof_tiles'?0x954931:0x4a595a
  roof(tile,q,s,-.25,start,front+h,colour)
  roof(tile,q,s,start-.23,depth+.25,rear+h,colour)
  terrace(tile,f,q,base)
}
