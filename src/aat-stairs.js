import {fabricFor} from '../Elsewhere/src/fabric.js'
import {stairDesign} from '../Elsewhere/src/stair-concepts.js'
import {T} from './mesh.js'
import {hash,roll,scale} from './geo.js'
import {arc,local} from './stair-frame.js'

// Alternative openings must be accepted as a whole. Each proposal has
// separate dimensions so a failed fit cannot affect the compact return.
export function stairProposals(f,y,levels,rise,seed,hall,business){
  const design=stairDesign(f.tags,hash(f.id+'/joinery',seed),{levels,rise,hall,business})
  const ceiling=hall?Math.max(2.92,rise-.265):2.92
  const base={id:f.id,y,levels,rise,seed,ceiling,design,railing:design.rail}
  const shapes=[],r=k=>roll(design.seed,k)
  const count=Math.ceil(rise/design.section.rise)
  const steps=Math.ceil(count/2),run=steps*design.section.going
  if(!hall&&!f.wing){
    if(design.plan==='straight'){
      const length=count*design.section.going
      shapes.push({...base,kind:'straight',steps:count,half:.672+r(34)*.126,run:length,length})
    }else if(design.plan==='winder'){
      // Keep the going through the turn equal to the straight goings.
      // The four middle steps replace two from each of the straight runs.
      const winders=4,turn=winders*design.section.going*4/Math.PI
      const leg=steps-winders/2,pitch=leg*design.section.going,length=pitch+turn
      shapes.push({...base,kind:'elbow',winders,half:length/2,steps:leg,run:pitch,length,turn,
        core:.139+r(53)*.022})
    }else if(design.plan==='elbow'){
      const turn=1.39+.141*r(35),length=run+turn
      shapes.push({...base,kind:'elbow',half:length/2,steps,run,length,turn})
    }else if(design.plan==='fork'){
      const split=.771+.242*r(36)
      shapes.push({...base,kind:'fork',split,half:split+1.283+r(37)*.183,steps,run,length:run+1.626})
    }else if(design.plan==='wind'){
      const stone=design.frame==='stone'
      const n=Math.ceil(rise/((stone?.173:.199)+.012*r(38)))
      const core=stone?.168+.036*r(40):design.frame==='steel'?.051+.009*r(40):.071+.015*r(40)
      const walkRadius=n*((stone?.218:.199)+.013*r(39))/(2*arc)
      const half=Math.max(1.138,walkRadius+(stone?.557:.491))
      shapes.push({...base,kind:'wind',core,half,walkRadius,steps:n,run:walkRadius*arc*2,length:2*half})
    }
  }
  const n=Math.ceil(rise/.387),pitch=n*.263
  shapes.push({...base,kind:'dogleg',steps:n,half:1.383,run:pitch,length:pitch+1.42})
  return shapes
}

export function dressStair(s,f){
  if(s.kind==='dogleg')finishReturn(s,f)
  const d=s.design
  // Fit the joinery to the accepted opening, never the other way round.
  if(d.chest&&s.kind!=='straight')d.chest=false
  s.abut=abutments(s,f)
  if(d.frame==='timber'&&s.kind!=='wind'){
    const lined=d.side==='lined',duplex=!d.wayfinding
    const upper=s.kind!=='straight',fork=s.kind==='fork'
    s.wallLow=!fork&&!d.chest&&!!(lined||duplex&&(s.abut.right||s.kind==='elbow'&&!d.open))
    s.wallHigh=upper&&!!(lined||duplex&&(!d.open||(s.kind==='elbow'?s.abut.rear:s.abut.left)))
    s.roundStart=!fork&&!s.wallLow&&!d.open&&!d.chest&&(d.section.paint||d.rail==='turned')
  }
  // Measure the ceiling below the upper flight before opening a bay.
  // Keep the full capsule on the dry side of the last supporting wall.
  if(!d.clinic&&!d.chest&&s.kind!=='wind'&&
    (['straight','elbow','fork'].includes(s.kind)||d.open)){
    const pitch=s.rise/(s.run*(s.kind==='straight'?1:2)+(s.winders||0)*s.run/s.steps)
    s.bay=Math.min(s.run-.522,(s.rise-2.278)/pitch)
  }
  return s
}

// A service void along a parallel outside wall can be closed off neatly.
// Ends have to overlap the whole flight. A corner, cut-out, courtyard or
// oblique boundary must never receive a long, unsupported wall return.
function abutments(s,f){
  const result={left:0,right:0,rear:0}
  if(s.kind==='wind')return result
  const {half:w,length:l}=s
  for(const ring of [f.p,...(f.holes||[])]){
    const ps=ring.map(p=>local(s,p))
    for(let i=0;i<ps.length;i++){
      const [x,z]=ps[i],[a,b]=ps[(i+1)%ps.length]
      if(Math.abs(z-b)<.001&&Math.min(x,a)<0&&Math.max(x,a)>l){
        const gap=Math.abs(z)-w
        if(gap>0&&gap<.69)result[z<0?'left':'right']=gap
      }
      if(Math.abs(x-a)<.001&&Math.min(z,b)<-w&&Math.max(z,b)>w&&x>l&&x<l+.69)result.rear=x-l
    }
  }
  return result
}
function finishReturn(s,f){
  const d=f.tags&&fabricFor(f.tags)
  if(d){
    const key=hash(f.id+'/return',s.seed)
    const target=d.year<1870?.191:.174
    const steps=Math.min(Math.floor(s.run/.234),Math.ceil(s.rise/(target*2)))
    s.steps=Math.max(s.steps,steps)
    s.run=Math.max(s.steps*.233,s.run-.156*roll(key,1))
    s.half-=roll(key,2)*(d.type==='apartments'?.061:.132)
  }
  if(s.design.eye){
    s.gap=.114+.062*roll(s.design.seed,41)
    s.kind='well'
  }
}


// Timber selection, enamel and textile colours vary per address. Wear
// dulls the finish. Keep the same flight and landing stock on all levels.
export function stairFinish(s){
  const {frame,rail,seed,year,clinic,wayfinding,wear,trim,runner,glazed}=s.design
  const choose=(n,colors)=>colors[Math.floor(roll(seed,n)*colors.length)]
  const oak=scale(choose(61,[0xb2875e,0xa57951,0x956642,0xbd956c,0x896044]),1-.117*wear)
  const dark=scale(oak,.47),metal=choose(62,[0x303439,0x293138,0x333d41,0x453936])
  const accent=clinic?0x226873:choose(63,[0x286264,0x853734,0x385778,0x4b6259,0x9c5128])
  const edge=trim==='brass'||runner?0xd5a54f:trim==='marine'?0xc3cfd1:0x899698
  const stone=choose(64,[0xcdbb9e,0xcbc4af,0x99897a,0xb7ab9d])
  const solid=frame==='masonry'||frame==='stone'||frame==='precast'
  const timber=frame==='timber',steel=frame==='steel',cane=frame==='cane'
  const pale=clinic?0xe4ede8:solid?0xead9bc:0xe8d3ac
  const skin=steel?T.metal:frame==='precast'?T.terrazzo:solid?T.slab:frame==='folded'?T.banister:T.wood
  const tread=steel?scale(metal,1.7):frame==='precast'?0xb0bab8:solid?stone:cane?0xd6a458:oak
  const string=steel?metal:solid?scale(tread,.86):dark
  const paint=s.design.section.paint
  const enamel=choose(67,[0xf4f0e6,0xe4e3da,0xeeeae1,0xe5e3db])
  const under=choose(68,[0xdbd2c1,0xcfc5ae,0xdfd7c3,0xd9d0bf])
  const grip=rail==='metal'?(wayfinding?0xced0c8:metal):cane?0xb17a3e:dark
  const post=rail==='metal'?metal:rail==='parapet'?pale:cane?0xd5aa69:dark
  const riser=glazed?accent:timber&&year<1960&&roll(seed,65)>.49?pale:solid?scale(pale,.96):scale(tread,.8)
  return {oak,dark,metal,accent,edge,pale,skin,tread,string,grip,post,riser,steel,solid,timber,cane,
    paint,enamel,under,joinery:paint?enamel:scale(oak,.811),handle:scale(oak,.722),
    textile:choose(66,[0x9d3033,0x164d4e,0x8c4228,0x233f68,0xa0342f])}
}
