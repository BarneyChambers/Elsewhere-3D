import {stationStyle} from './station-styles.js'
import {at,basis,blocksBoarding,hash} from './geo.js'
import {T} from './mesh.js'

// The platform axis always puts passengers to the right of the track.
// Follow the same surveyed length and tactile edge on sloping ground.
function hardstanding(tile,q,u,span){
  const m=tile.base,n=tile.near
  const surface=(x,z,h)=>{const p=q(x,z);return at(p,tile.h(p)+h)}
  for(let i=0;i<span;i++){
    const a=i-span/2,b=a+1
    const strip=(z,w,h,c,batch=m)=>batch.quad(surface(a,z,h),surface(a,z+w,h),
      surface(b,z+w,h),surface(b,z,h),c,T.slab,.5,w*.5)
    strip(-1.55,3.1,.045,i%2?0x9e9b90:0xa5a197)
    strip(-1.54,.36,.067,0xe6bc57)
    strip(-.93,.082,.063,0xf6f1d5,n)
    for(let j=0;j<5;j++){
      const p=q(a+.1+j*.2,-1.36)
      n.box(p,tile.h(p)+.066,.061,.021,.27,0xf1cd74,T.slab,u)
    }
    for(const z of [-1.55,1.55]){
      const x=z<0?a:b,y=z<0?b:a
      m.quad(surface(x,z,-.26),surface(x,z,.046),surface(y,z,.046),surface(y,z,-.26),0x737369,T.slab)
    }
  }
}

const trim=0xe7e1ce,steel=0x363d3c
const liveries=[0x2e5560,0x355c46,0x33486d,0x753e3c,0x584069]
export function railPlatform(tile,f,p,u,y,local=stationStyle(tile,f.railStop.id||f.id,p)){
  const {layout,number,calls,size}=f.railStop
  const {words,rail,board}=local
  const q=basis(p,u),m=tile.base,n=tile.near
  hardstanding(tile,q,u,size)
  const hub=layout==='interchange',end=layout==='terminus',halt=layout==='halt'
  const colour=liveries[hash(calls[0].line)%liveries.length]
  // A short branch halt has a lean-to canopy set back from its exposed
  // edge. The larger interchange can take two pairs of canopy supports.
  const span=Math.min(size-1,hub?11.8:end?8.6:halt?4.2:6.2)
  const depth=halt?2.05:3.15,centre=halt?.29:0,roof=q(0,centre)
  const clear=p=>!tile.paths.some(g=>blocksBoarding(g,p,.29))
  const supports=rail||board?[]:null
  const columns=span>9?[-.44,-.18,.18,.44]:[-.41,.41]
  for(const ratio of columns){
    const x=ratio*span
    const z=[.97,-.78,1.32,-1.18].find(z=>clear(q(x,z)))
    if(z==null)continue
    const foot=q(x,z),base=tile.h(foot)
    if(supports)supports.push({x,z,foot,base})
    m.pole(foot,base-.08,y+3.23-base,.074,steel,T.metal,8)
    m.pole(foot,base,.48,.115,colour,T.metal,8)
    tile.solid(foot,foot,base,3.08,null,.115)
    for(const s of [-1,1])n.beam(at(foot,y+2.37),at(q(x,centre+s*depth*.4),y+3.08),.055,steel,T.metal,6)
  }
  // A double-sided, illuminated destination strip is legible from the
  // street as well as the train. Keep the entire entrance at head height.
  const canopy=supports&&{tile,f,p,u,y,q,m,n,hub,end,halt,colour,span,depth,centre,roof,supports,words}
  if(rail)rail(canopy)
  else{
    m.box(roof,y+3.07,span,.18,depth,steel,T.metal,u,true)
    m.box(roof,y+3.25,span+.07,.042,depth+.05,trim,T.metal,u,true)
  }
  const directions=calls.map(c=>c.direction).join(' / ')
  const station=f.tags.name||f.tags.ref||words.rail
  const name=halt?station+' · '+words.halt:station
  const title=[number,calls[0].ref,hub?words.lines(calls.length):directions].filter(Boolean).join('  ·  ')
  for(const side of [-1,1]){
    const z=centre+(depth*.5-.145)*side
    if(board)board({...canopy,side,z,name,title})
    else{
      m.box(q(0,z),y+2.23,span-.12,.94,.135,colour,T.metal,u,true)
      m.box(q(0,z),y+2.18,span-.04,.05,.19,trim,T.metal,u,true)
      tile.label(q(0,z+.072*side),u,y+2.25,span-.36,.47,title,colour,side,null,true)
      tile.label(q(0,z+.072*side),u,y+2.78,span-.42,.32,name,colour,side)
    }
    n.box(q(0,centre+side*depth*.19),y+3.045,span*.57,.065,.103,0xffefbf,T.light,u)
  }
  if(hub){
    // Split long lists across the two lines of the hanging departure
    // board. Read either face from the platform, below the fascia.
    const split=Math.ceil(calls.length/2)
    m.box(p,y+2.17,span-.6,.78,.12,steel,T.metal,u,true)
    for(const side of [-1,1])for(const [i,row] of [calls.slice(0,split),calls.slice(split)].entries()){
      tile.label(q(0,.063*side),u,y+2.58-i*.37,span-.8,.33,
        row.map(c=>c.direction).join(' · '),steel,side,null,true)
    }
  }
  if(end||hub){
    // Gable boards identify the end of a service and the connections at
    // larger stations. A through platform leaves both ends open.
    for(const side of [-1,1]){
      const face=[-u[1],u[0]],x=side*span*.5
      m.box(q(x,0),y+2.49,2.69,.62,.12,colour,T.metal,face,true)
      tile.label(q(x+.064*side,0),face,y+2.54,2.57,.51,hub?words.change:words.terminus,colour,-side)
    }
  }
  tile.lights.push({p,y:y+2.98,kind:'lamp'})
}
