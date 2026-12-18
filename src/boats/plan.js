import {boatIndex,validBoatOrder} from './catalogue.js'
import {boatEquipment} from './equipment.js'
import {clamp,hash,mix,random} from '../../Elsewhere/src/math.js'

// Metres relative to midships at still water. +x starboard, +y up,
// -z towards the bow. Plan data never needs Three or a DOM.
const forms={
  // Beam fractions at the stem, forequarters, stern. Depth of V,
  // stem rake, freeboard / length and bow rise are independent.
  skiff:[.14,.83,.85,.16,.38,.075,.12],flat:[.74,.97,.98,.035,.32,.068,.06],
  round:[.055,.82,.61,.5,.24,.083,.1],rib:[.4,.91,.84,.54,.42,.078,.13],
  dory:[.05,.78,.69,.17,.52,.088,.19],pram:[.58,.95,.93,.15,.48,.08,.07],
  vee:[.05,.79,.93,.48,.43,.079,.18],barge:[.56,.98,.91,.05,.28,.085,.09],
  pontoon:[.94,1,1,.2,.42,.079,.035],deep:[.035,.74,.91,.68,.58,.093,.24],
  pad:[.16,.88,.96,.27,.52,.052,.085],classic:[.06,.85,.77,.37,.29,.078,.09],
  tug:[.29,.95,.79,.48,.18,.11,.19],cat:[.81,.98,.98,.63,.34,.094,.12],
  tunnel:[.88,.98,.96,.41,.59,.057,.07],hydro:[.78,1,.51,.19,.58,.046,.09]
}

function convex(points){
  const sorted=points.slice().sort((a,b)=>a[0]-b[0]||a[1]-b[1])
  function half(list){
    const out=[]
    for(const p of list){
      while(out.length>1){
        const a=out.at(-2),b=out.at(-1)
        if((b[0]-a[0])*(p[1]-a[1])>(b[1]-a[1])*(p[0]-a[0]))break
        out.pop()
      }
      out.push(p)
    }
    return out.slice(0,-1)
  }
  return half(sorted).concat(half(sorted.reverse()))
}

export function hullSection(p,z){
  const rows=p.sections
  if(z<=p.bow)return rows[0]
  if(z>=p.stern)return rows.at(-1)
  const b=rows.findIndex(v=>v.z>=z),a=rows[b-1],c=rows[b],t=(z-a.z)/(c.z-a.z)
  return {z,x:mix(a.x,c.x,t),y:mix(a.y,c.y,t),bottom:mix(a.bottom,c.bottom,t)}
}

function sections(p,r){
  const [stem,fore,aft,v,rake,dry,rise]=forms[p.hull]
  const {length,beam,draft,bow,stern}=p
  const h=p.length*.037+.19
  const crown=r(.89,1.11),width=clamp(fore+r(-.036,.036),stem,1)
  p.v=v*r(.93,1.07)
  p.rake=rake*r(.88,1.12)
  p.freeboard=dry*length*r(.944,1.051)+.098
  p.floor=p.hull==='pontoon'?p.freeboard:Math.max(.044,Math.min(p.freeboard*.44,p.freeboard-h*.49))
  p.sections=[
    [0,stem],[.07,mix(stem,width,.395)],[.16,mix(stem,width,.76)],[.25,width],
    [.36,mix(width,1,.72)],[.47,1],[.61,1],[.76,mix(1,aft,.245)],[.89,mix(1,aft,.58)],[1,aft]
  ].map(([t,f])=>({
    z:mix(bow,stern,t),x:beam*.5*f,
    y:p.freeboard+rise*crown*Math.max(0,1-t*2.2)**2+.034*Math.max(0,t-.73)**2*12,
    bottom:-draft*(.89-.48*Math.max(0,1-t*2.6)**2)
  }))
  const out=p.sections.flatMap(({x,z})=>[[-x,z],[x,z]])
  const motors=p.engines===1?.17:beam*(p.engines===2?.31:.365)
  if(stern<length/2)out.push([-motors,length/2],[motors,length/2])
  p.footprint=convex(out)
}

function cockpit(p,r){
  const {layout,beam,length,stern,bow,floor}=p
  const n=p.type.seats,after=layout==='bench'||layout==='aft'
  const race=layout==='race',bridge=layout==='bridge'
  const wide=n>=2&&!after&&(layout!=='centre'||n>4)&&beam>1.88
  const x=wide?clamp(beam*.191,.337,.58):p.details.includes('furled')?.418:0
  const hood=layout==='house'||layout==='forward'
  const z=after?stern-(layout==='aft'?1.19:.625):
    clamp(length*(hood?-.078:layout==='side'?-.015:.046)+r(-.1,.1),bow+1.52,stern-1.36)
  const platform=bridge?floor+1.89:layout==='aft'?floor+.15:floor
  const height=race?.336:after?.412:.465
  const seats=[]
  function seat(x,z){
    const y=platform+height,reach=race?.68:.485
    seats.push({p:[x,y,z],feet:[x,platform,z-reach],eye:[x,y+(race?.689:.738),z-(race?.124:.061)]})
  }
  seat(x,z)
  if(wide)seat(-x,z)
  const pairs=beam>1.79&&!(after&&n===2)
  let row=1
  while(seats.length<n){
    const two=pairs&&seats.length+1<n
    const forward=layout==='centre'&&!wide&&row===2
    const at=forward?z-1.4:z+row*(layout==='aft'?-1.47:after?-.977:1.03)
    const side=two?Math.min(.55,hullSection(p,at).x*.456):0
    // Keep an occupied forward seat out of the helmsman's line of
    // sight. On narrow benches stagger the passengers, and on the
    // packet boats leave the starboard side clear beside the mast.
    if(forward||layout==='bench'&&!two){
      const clearance=Math.min(hullSection(p,at).x-.263,hullSection(p,at-.485).x-.213)
      const offset=forward?-.479:row===1?.327:-.327
      seat(clamp(offset,-clearance,clearance),at)
    }else if(two&&p.details.includes('furled')){
      seat(-.027,at);seat(-.688,at)
    }else{
      seat(side,at)
      if(two)seat(-side,at)
    }
    row++
  }
  p.seats=seats
  p.helm=seats[0]
  p.platform=platform
  if(layout==='aft'&&p.hull==='barge'){
    // The narrowboat helmsman sits above the cabin, on the aft deck.
    // The passenger saloon below retains its original seat heights.
    for(const point of [p.helm.p,p.helm.feet,p.helm.eye])point[1]+=.682
  }
  p.wheel=[x,p.helm.feet[1]+(race?.615:.783),z-(race?.603:.518)]
  p.tiller=layout==='bench'
  p.boarding=[-1,1].map(s=>[s*(beam*.5-.145),p.hull==='pontoon'?p.freeboard:floor,(bow+stern)*.5])
  const ladderZ=stern-Math.min(.63,length*.154)
  const side=hullSection(p,ladderZ)
  p.ladder=[-side.x,side.y,ladderZ]
  p.roof=platform+(race?1.22:1.665)
  if(p.details.includes('furled'))p.height=length*.855
  else if(p.details.includes('mast')||p.details.includes('radar'))p.height=p.roof+1.11
  else if(['house','bridge'].includes(layout)||p.details.some(t=>['top','roof','tower','arch','cage'].includes(t))||
    !race&&p.details.includes('canopy'))p.height=p.roof+.31
  else p.height=Math.max(p.freeboard+.34,platform+(race?1.31:p.tiller?.67:1.36))
}

export function boatPlan(order){
  if(!validBoatOrder(order))return
  const {key,stamp,scheme}=order
  const type=boatIndex.get(key)
  const {length,drive,details}=type
  const engines=details.includes('triple')?3:details.includes('twin')?2:1
  const overhang=drive==='outboard'||drive==='electric'&&type.layout==='bench'?clamp(length*.096,.37,.81):
    drive==='surface'?.53:drive==='stern'?.376:drive==='jet'?.18:0
  const p={...type,type,order:{key,stamp,scheme},equipment:boatEquipment(order),
    bow:-length*.5,stern:length*.5-overhang,engines,overhang}
  const r=random(hash(key+'/lines',stamp))
  sections(p,r)
  cockpit(p,r)
  // Rated limits in metres per second and metres per second squared.
  // The lower thrust available astern is deliberate.
  p.accel=clamp(.77+14.6*type.kw/type.kg,.87,6.85)
  p.reverse=clamp(type.speed*.234,1.08,5.68)
  if(drive==='electric')p.kWh=type.fuel
  return p
}
