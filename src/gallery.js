import {galleryLevel} from '../Elsewhere/src/installation.js'
import {T} from './mesh.js'
import {add,area,at,basis,dist,dot,hash,lerp,random,rect,sub,unit} from './geo.js'
import {insideFloor} from './floor-space.js'
import {upstairsUse} from './floor-plans.js'
import {overlap} from './interior-space.js'
import {reserved} from './stair-frame.js'

// A gallery connects the top pair of converted residential floors only.
// Never cut a tenant's floor on the strength of the shop downstairs.
export function galleryLevels(base){
  const level=base.stairs.levels-2
  if(level<1||base.hall||base.campus||base.abbey||!base.installation||
    upstairsUse(base,level)||upstairsUse(base,level+1)||Math.abs(area(base.p))<114)return
  return galleryLevel(base.installation,base.stairs.levels)
}

// Work in the frame of each real exterior wall. The setback on all four
// sides is circulation space on the deck. Keep the entire double-height
// bay above the living area, clear of private rooms, wet cores and risers.
export function galleryBay(room){
  if(!room.zones||room.unsuitable)return
  const rng=random(hash('open gallery',room.brief.seed))
  const areaLimit=Math.min(89,Math.abs(area(room.p))*.36)
  const cores=room.zones.filter(z=>z.door).concat(room.fittings.filter(f=>
    f.type==='partition'||f.type==='bed'||f.type==='kitchen'||f.type==='shower'||f.type==='bath'))
  const interest=room.fittings.filter(f=>['desk','sofa','couch','coffeeTable','table'].includes(f.type))
  const setback=rng(1.38,1.69)
  let best,score=16
  for(const wall of room.walls){
    const {len,inward}=wall
    if(len<6.4)continue
    const u=[inward[1],-inward[0]],start=dot(wall.u,u)>0?wall.a:add(wall.a,wall.u,len)
    const q=basis(start,u),span=len-setback*2
    for(const scale of [1,.79,.62,.47]){
      const w=Math.min(11.7,span*scale)
      if(w<3.45)break
      for(const t of w===span?[.5]:[.5,0,1]){
        const x=setback+w/2+(span-w)*t
        for(let d=Math.min(8.1,areaLimit/w);d>=3.06;d-=.39){
          if(w*d+interest.length*2<score)break
          const p=q(x,setback+d/2),f={p,u,w,d}
          if(reserved(room.stairs,p,u,w,d,.72)||cores.some(c=>overlap(f,c,.22))||
            !insideFloor(room,p,u,w+2.52,d+2.52))continue
          const value=w*d+interest.filter(c=>overlap(f,c,.4)).length*2
          if(value>score){
            best={...f,ring:rect(p,u,w,d),deck:false}
            score=value
          }
          break
        }
      }
    }
  }
  return best
}

// Keep physical openings separate from the wider furniture setback. The
// ceiling at roof level is continuous, even over the missing upper slab.
export function galleryFloor(room){
  const g=room.gallery
  if(!g?.deck)return room.holes||[]
  return [...room.holes.slice(0,-1),g.ring]
}
export function ceilingHoles(room){
  const g=room.gallery
  if(!g)return room.holes||[]
  return g.deck?room.holes.slice(0,-1):[...(room.holes||[]),g.ring]
}
export function deckSpace(room,g){
  room.gallery={...g,deck:true}
  room.holes=[...(room.holes||[]),rect(g.p,g.u,g.w+.42,g.d+.42)]
  // These are open guards, never a low prop one can mantle onto.
  for(const [i,a] of g.ring.entries())room.solids.push({a,b:g.ring[(i+1)%4],
    r:.067,y:room.y,h:1.108,level:room.level,entity:room.id+'/gallery/'+i})
}

export function galleryStructure(m,room){
  const witness=m.n
  const {ring}=room.gallery,s=room.stairs,y=room.y,depth=s.rise-s.ceiling
  const iron=0x343539,oak=room.brief.wealth>.57?0xb18151:0x986441
  for(const [i,a] of ring.entries()){
    const b=ring[(i+1)%4],u=unit(sub(b,a)),p=lerp(a,b,.5),w=dist(a,b)
    // Deep rolled section trims the exposed slab. The bottom flange
    // extends to meet the cross beams in the studio ceiling.
    m.box(p,y-depth-.026,w,.048,.237,iron,T.metal,u,true)
    m.box(p,y-depth,w,depth,.098,0x474649,T.metal,u)
    m.box(p,y-.062,w+.171,.073,.171,iron,T.metal,u,true)
    m.box(p,y+.101,w,.042,.047,iron,T.metal,u)
    m.box(p,y+1.014,w,.045,.055,iron,T.metal,u)
    const rail=m.n
    m.box(p,y+1.053,w+.086,.055,.086,oak,T.wood,u,true)
    m.observe?.(rail,'handrail')
    const bays=Math.ceil(w/1.49),bars=Math.ceil(w/bays/.115)
    for(let j=0;j<bays;j++){
      const q=lerp(a,b,j/bays)
      m.box(q,y,.126,.037,.126,iron,T.metal,u)
      m.box(q,y,.057,1.041,.057,iron,T.metal,u)
      for(let k=1;k<bars;k++){
        const post=m.n
        m.box(lerp(a,b,(j+k/bars)/bays),y+.14,.021,.875,.021,0x424144,T.metal,u)
        m.observe?.(post,'baluster')
      }
    }
  }
  m.observe?.(witness,'gallery','opening','guard','balustrade')
}

// The cable terminates in both rim beams. A single sampled polyline
// controls the sag, each actual socket and the renderer's light pool.
export function suspendTrack(room,bay){
  room.gallery=bay
  const {p,u,w,d}=bay,q=basis(p,u),s=room.stairs
  const n=Math.max(4,Math.round(w/1.214)),lights=room.luminaires
  const course=bay.course=[]
  const z=(room.brief.seed&1?1:-1)*d*.262
  for(let i=0;i<=n;i++){
    const t=i/n,p=q(w*(t-.5),z),h=s.rise-.171-.38*4*t*(1-t)
    course.push({p,h})
    if(i&&i<n)lights.push({kind:'festoon',group:'gallery',p,h:h-.164})
  }
}

export function galleryLights(m,room){
  const witness=m.n
  const {course}=room.gallery,iron=0x29282a
  for(let i=1;i<course.length;i++){
    const {p,h}=course[i],a=course[i-1],y=room.y+h
    m.beam(at(a.p,room.y+a.h),at(p,y),.013,iron,T.solid,6)
    if(i===course.length-1)break
    m.pole(p,y-.073,.084,.034,iron,T.metal,9)
    m.pole(p,y-.101,.041,.028,0xab7953,T.brass,9)
    m.pole(p,y-.169,.071,.063,0xffd29e,T.light,10,.026)
    m.pole(p,y-.215,.046,.026,0xffdc9a,T.light,10,.063)
    m.pole(p,y-.224,.013,.016,0xffe9b5,T.light,7,.026)
  }
  m.observe?.(witness,'bulb')
}
