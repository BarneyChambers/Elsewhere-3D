import {at,basis,scale} from './geo.js'
import {T} from './surfaces.js'
import {towerFinish} from './arabian-cladding.js'

// A bank of collectors sits opposite the lift room on a low concrete
// plinth. Keep its two end brackets and the back rail on the street mesh.
function collectors(accent,base,face,detail){
  const {p,u,aspect,width,reach,hand}=accent
  const deck=basis(p,u)
  const point=(x,z,h)=>at(deck(-hand*x*reach*aspect,z*reach*width),base+h)
  const rise=Math.min(.812,reach*aspect*.097)
  const low=z=>point(.163,z,.423),high=z=>point(.731,z,.423+rise)
  face(low(-.463),low(.463),high(.463),high(-.463),0x284960,T.photovoltaic,
    Math.max(1,Math.round(.926*reach*width/1.113)),Math.max(1,Math.round(.568*reach*aspect/1.71)))
  if(!detail)return
  for(const z of [-.419,.419]){
    face(low(z),point(.163,z,.201),point(.731,z,.201),high(z),0x454c57,T.metal)
  }
  face(high(-.463),high(.463),point(.731,.463,.348+rise),point(.731,-.463,.348+rise),0xa0a6a8,T.metal)
}

function plantType(a,warm){
  const pick=((a.block>>>11)+(a.seed>>>15))%5
  if(pick===0)return 'lift'
  if(pick===1)return a.glazed?'lantern':'scoop'
  if(pick===2)return warm?'scoop':'vent'
  if(pick===3)return a.city?.port?'vent':'shade'
  return a.glazed?'lantern':'lift'
}

// The plant room, shaft and awning can move within the existing obstacle.
// Keep its surveyed plinth, high point and all roof circulation unchanged.
const slim=[0,1,2,5,8],broad=[0,1,2,5,7,9],intake=[0,1,2,4,8]
export function officeHood(a,p,u,r,sides,aspect,width,levels){
  const {variant,seed,city={}}=a
  const {trim,edge,ink,glass}=towerFinish(a)
  const height=(2.319+.136*levels+.381*variant)*((seed>>>9)%2?.96:.792)
  const warm=!city.frozen&&(city.arid||city.hot)
  const plant=plantType(a,warm)
  const hand=(seed>>>8)%2?1:-1,reach=r*Math.cos(Math.PI/sides)
  const pad=city.port?0xa8aaa2:warm?0xcebfab:0xb0a79a
  const bands=[[0,r],[.223,r,T.slab,scale(pad,.89)]]
  const tier=(h,w,t,c,offset=0,rise=0)=>bands.push([h*height,w*r,t,c,rise*height,offset*reach])
  const narrow=plant==='lift'||plant==='scoop'
  let frame
  if(plant==='lift'){
    const x=hand*(.322+.032*variant)
    tier(.241/height,.328,T.concrete,pad,x)
    tier(.472,.328,T.limewash,a.glazed?scale(trim,.88):a.c??trim,x)
    tier(.574,.319,T.metal,edge,x)
    tier(.804,.319,T.louver,ink,x)
    tier(.859,.367,T.metal,trim,x)
    tier(.934,.367,T.metal,edge,x)
    tier(1,.34,T.metal,scale(ink,1.46),x)
    if(warm||a.glazed)frame=collectors
  }else if(plant==='scoop'){
    // A shaded air intake with a tilted lip and tall raised back.
    const x=.267
    tier(.147,.346,T.concrete,pad,x)
    tier(.417,.346,T.ashlar,trim,x)
    tier(.491,.379,T.metal,edge,x)
    tier(.616,.375,T.louver,ink,x,.193)
    tier(.697,.422,T.metal,trim,x,.193)
    tier(.785,.388,T.metal,edge,x,.193)
    tier(1,.099,T.metal,ink,.493)
  }else if(plant==='shade'){
    tier(.158,.389,T.concrete,pad)
    tier(.207,.389,T.metal,ink)
    tier(.346,.264,T.ashlar,trim)
    tier(.659,.264,T.screen,edge)
    tier(.779,.396,T.louver,ink)
    tier(.862,.704,T.metal,edge)
    tier(.921,.704,T.metal,trim)
    tier(1,.689,T.metal,scale(glass,.73))
  }else{
    const light=plant==='lantern',w=light?.486+.038*variant:.672
    const x=light?.121*hand:0
    tier(.168,w,T.concrete,pad,x)
    if(light)tier(.229,w,T.metal,edge,x)
    tier(.281,w-.031,T.metal,trim,x)
    tier(.707,w-.031,light?T.curtain:T.louver,light?glass:ink,x)
    tier(.752,w+.017,T.metal,trim,x)
    tier(.817,w+.017,T.metal,edge,x)
    tier(.911,w-.126,T.louver,ink,x)
    tier(1,w-.162,T.metal,light?scale(glass,.81):edge,x)
  }
  const outline=narrow?slim:plant==='vent'?intake:broad
  return {p,u,sides,bands,aspect,width,feature:'fin',outline,
    plant,frame,reach,hand,depthScale:sides===6?Math.cos(Math.PI/6):1}
}
