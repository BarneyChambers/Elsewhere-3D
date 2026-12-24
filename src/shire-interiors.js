import {add,at,basis,dot,hash,normal,scale,sub} from './geo.js'
import {T} from './surfaces.js'
import {crossSections} from './ceiling.js'
import {insideFloor} from './floor-space.js'
import {wellOpening} from './stair-frame.js'
import {shireTrusses} from './shire-interiors-vault.js'
import {shireFireplace} from './shire-interiors-hearth.js'
import {tradeFitting} from './shire-interiors-trade.js'

// Wall, painted joinery, upholstery, accent, polished wood and floor.
// In the houses allow the other rooms and the flat upstairs to acquire
// their own paint over time. Trade colours travel through the whole shop.
const houses=[
  [0xe3d5bd,0x738377,0x8c4940,0xb3844d,0x815937,0x997450],
  [0xe5d8b9,0x666e51,0x445f66,0xb35b31,0x825836,0x9c7651],
  [0xddd3bf,0x57717b,0x9f753e,0x813e36,0x705039,0xa98965],
  [0xe4ceb3,0x9f8f76,0x607255,0x953b36,0x77503b,0x99754e],
  [0xe4dbc7,0x7d8864,0x615368,0xc78446,0x815634,0xb18b61]
]
const shops={
  pub:    [0xd5bd95,0x294a40,0x78342c,0xb98a41,0x623c27,0x865938],
  bakery: [0xe8d4ad,0x6c5541,0x7e4838,0xbc6a33,0x936739,0xb1855c],
  coffee: [0xe1d9bf,0x6f897f,0xb2857f,0x9e513b,0x8c6040,0xc1a784],
  florist:[0xd5d0ab,0x466952,0x87545b,0xc08352,0x845f3f,0xa29173],
  grocery:[0xe1cfad,0x456668,0x984639,0xc99341,0x775139,0xad9675]
}
const dye=(room,kind)=>shops[kind]||houses[hash('distemper',room.salt)%houses.length]

export function shireFinish(room){
  if(room.hall||room.gallery||room.office||room.subdivision||room.brief.radial)return
  const kind=room.workplace?.kind||'home'
  if(kind==='home'?room.store||room.type!=='home':!Object.hasOwn(shops,kind))return
  const [paint,,,,wood,color]=dye(room,kind)
  const store=kind!=='home',tap=kind==='pub'
  const seed=hash('flagstones',room.salt)
  const tex=kind==='coffee'||kind==='grocery'?T.ceramic:kind==='florist'?T.terrazzo:
    tap&&seed%3===0?T.parquet:T.fir
  const wall=tap||seed%3===2?T.wainscot:T.limewash
  const stoneWall=!room.level&&(tap||seed%2===0)?seed%room.walls.length:-1
  Object.assign(room.finish,{shire:kind,paint,color,tex,trim:scale(wood,.758),wall,stoneWall,cold:false,
    shade:store||seed%3===0?'lantern':'globe'})
}

export function shirePalette(room,s){
  const [,ink,fabric,spot,wood]=dye(room,room.finish.shire)
  const stone=room.finish.shire==='bakery'||room.salt%4===0
  Object.assign(s,{wood,ink,spot,fabric,cabinets:ink,counter:stone?0xbca788:scale(wood,1.36),
    tile:0xc2c8b8,hardware:0xb28a53,scheme:3,modern:false,stone})
}

export function shireFitting(g,f,room,s,state,coarse){
  if(f.type==='hearth'&&f.plate){
    shireFireplace(g,f,room,s,coarse)
    return true
  }
  if(room.workplace)return tradeFitting(g,f,room,s,state,coarse)
  return false
}

// Existing solved lamp positions, including the narrow stairwell, still
// determine the holes in the joists and each bulb's switch and light pool.
function joists(m,room,c,coarse){
  const y=room.y+(room.stairs?.ceiling||2.92)
  const axis=normal(room.roof?.u||room.street.u)
  const hasWell=room.stairs&&(room.level||0)+1<room.stairs.levels
  const slab=hasWell?{...room,holes:[...(room.holes||[]),wellOpening(room.stairs)]}:room
  const lights=(room.luminaires||[]).filter(l=>l.kind==='panel'||l.kind==='ceiling'||l.kind==='pendant')
  if(!room.workplace&&!lights.some(l=>l.kind==='pendant'))lights.push({p:room.center})
  const frame=(p,u,w)=>{
    // A line just outside a stair opening can still put its wider
    // bearing block into the void. Keep the full width on the slab.
    if(!insideFloor(slab,p,u,w,.221))return
    const v=normal(u)
    for(const lamp of lights){
      const d=sub(lamp.p,p)
      if(Math.abs(dot(d,u))<w*.5+.26&&Math.abs(dot(d,v))<(lamp.kind==='pendant'?.195:.349))return
    }
    const start=m.n
    m.box(p,y-.143,w,.145,.159,c,T.wood,u,true)
    if(!coarse){
      m.box(p,y-.179,w,.039,.122,scale(c,.864),T.wood,u,true)
      if(w>1.28)for(const hand of [-1,1]){
        const end=add(p,u,hand*(w/2-.105))
        m.box(end,y-.214,.205,.216,.206,scale(c,.837),T.wood,u,true)
        const q=basis(end,u)
        m.beam(at(q(0,-.116),y-.119),at(q(0,.116),y-.119),.018,0x453224,T.wood,6,.018,true)
      }
    }
    m.observe?.(start,'beam')
  }
  crossSections(room,axis,3.05,1.391,frame)
}

// Glass saucers in enamel galleries. Keep the light at the base of
// the original service panel, so switching off affects both together.
export function shireCeiling(m,room,s,coarse){
  if(room.shireVault)shireTrusses(m,room,s.trim)
  else joists(m,room,s.trim,coarse)
  for(const l of room.luminaires||[])if(l.kind==='panel'){
    const {p,h}=l,y=room.y+h,brass=0xab8247,start=m.n
    m.pole(p,y+.041,.045,.158,s.trim,T.wood,coarse?7:12,.19,false)
    m.pole(p,y-.029,.07,.104,0xffdfa8,T.light,coarse?7:12,.158)
    if(!coarse){
      m.pole(p,y+.031,.022,.165,brass,T.brass,12,.169,false)
      m.pole(p,y-.046,.023,.052,brass,T.brass,8,.091)
      m.pole(p,y-.063,.019,.017,s.trim,T.wood,6,.026)
    }
    m.observe?.(start,'ceilingFixture')
  }
}
