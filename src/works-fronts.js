import {at,clamp,scale} from './geo.js'
import {T} from './surfaces.js'
import {foundryWall,russianFoundry} from './russian-foundries.js'
import {millEnd} from './chinese-mill-ends.js'
import {depotWall} from './arabian-depot-walls.js'
import {worksBays,worksGable} from './works-bays.js'

const steel=0x303e47,ochre=0xe8a136,paper=0xffedcb
const works={
  zh:{wall:[0xb9caca,0xd8dacf,0x9cb5bb,0xd7d8d1],roof:[0x3069a6,0x245785,0x397695,0x5d899c,0x4475a0],
    ink:[0xba3226,0x185088,0xab2d22,0x2f6465],edge:0x2e5571,trim:0xe2e3d6},
  ru:{wall:[0x9a4a38,0x9b533a,0x8a422d,0xae5e3c],roof:[0x47534b,0x446567,0x5d6b64,0x636a6a,0x6d5346],
    ink:[0x145355,0x762822,0x275476,0x285455],edge:0x7c3828,trim:0xe0c19a},
  ar:{wall:[0xede3c7,0xe5d1ac,0xe7ddca,0xd7bd95],roof:[0xdbd2be,0xc7c6ac,0xb7c4bd,0xe1d4be,0x98b0ac],
    ink:[0x16696c,0x814127,0x174b6e,0x08636c],edge:0x93735b,trim:0xffefc8}
}

// Factory tenants have their own materials and roof plans. Only factory
// district tags reach this finish. Airfields, ports and field sheds keep
// their original equipment, colours and markings.
export function worksFinish(a,material){
  const {seed,block,quarter:{region}}=a
  const f=works[region],brick=material==='brick',metal=material==='metal'
  a.works=region
  a.tex=brick?T.brick:metal?T.seam:region==='ru'&&!material?T.brick:T.precast
  const k=(block+(seed>>>11)%3)%4
  const c=a.tex===T.brick&&region!=='ru'?(region==='ar'?0xc08460:0x985347):
    region==='ru'&&a.tex!==T.brick?(metal?0x85989a:0xb5aa93):f.wall[k]
  a.c=scale(c,.919+((seed>>>13)%13)*.012)
  a.roof=f.roof[(block+(seed>>>3)%2)%5]
  a.trim=f.trim
  a.edge=region==='ru'&&a.tex!==T.brick?0x465e63:f.edge
  a.ink=f.ink[(seed>>>8)%4]
  return a
}

function counter(tile,a,w){
  const {len,q,u,gap,mid,top,y,flip,bay,title,number}=w
  if(w.factory||w.store||!title||len<4.95||gap<.55)return
  const m=tile.base,n=tile.near,ar=a.works==='ar',ru=a.works==='ru'
  const span=Math.min(ru?7.39:6.41,len-.62)
  const x=clamp(mid,span*.5+.22,len-span*.5-.22)
  const reach=Math.min(gap-.14,ar?1.82:ru?.891:1.357)
  const low=y+(bay?2.82:2.573)
  const height=Math.min(top-low-.048,ru?.853:.94)
  if(height<.383)return
  const ink=a.ink,edge=ru?a.trim:ar?0xe9b871:paper
  m.box(q(x,reach*.5),low+.023,span+.237,.128,reach,steel,T.seam,u,true)
  m.box(q(x,reach),low,span,height,.148,ink,T.enamel,u,true)
  m.box(q(x,reach),low+height-.063,span+.173,.093,.231,edge,T.metal,u,true)
  tile.label(q(x,reach+.081),u,low+.054,span-.17,height-.145,title,ink,flip,{ink:paper,rtl:ar})
  const tall=top>low+height+1.24
  if(tall&&number){
    const id=ar?'بوابة '+number:ru?'№ '+number:number+' 号'
    n.box(q(x,.077),low+height+.198,2.366,.804,.138,edge,T.enamel,u,true)
    tile.label(q(x,.156),u,low+height+.24,2.26,.695,id,edge,flip,{ink:steel,rtl:ar})
  }
  for(const s of [-1,1]){
    const side=x+s*(span*.5-.216)
    n.beam(at(q(side,.046),low+height-.117),at(q(side,reach-.08),low+.067),.061,steel,T.metal,4)
    n.box(q(x+s*span*.283,reach*.531),low-.013,.98,.042,.119,paper,T.light,u,true)
  }
  if(!ru&&!ar)n.panel(q(x,reach+.079),u,low+.003,span,.044,ochre,T.metal)
}

function clearPier(w,x,half){
  const {bay,front,mid,dw,dock,len,cols}=w
  if(front&&Math.abs(x-mid)<dw*.5+half+.32)return false
  if(bay&&Math.abs(x-mid-bay.offset)<bay.w*.5+half+.255)return false
  if(dock&&x>dock.first*len/cols-half-.27&&x<dock.last*len/cols+half+.27)return false
  return !w.windows.some(p=>Math.abs(x-p.x)<p.w*.5+half+.147)
}

export function worksWall(tile,f,a,w){
  const {q,len,top,y,u,cols,front,gap}=w
  if(gap<.29||len<3.12)return
  const m=tile.base,n=tile.near,x=len*.5
  const ru=a.works==='ru',ar=a.works==='ar'
  const edge=a.edge,post=ru&&a.tex===T.brick?T.brick:T.slab
  const h=top-y
  // Keep the eave above the highest truck shutter. Store the same solid
  // parts of each pier for a camera looking down a company display.
  const eave=top-((w.bay||w.dock)?.22:.307)
  m.box(q(x,.085),eave,len,.297,.312,ar?a.ink:edge,T.metal,u,true)
  n.panel(q(x,.251),u,eave+.066,len,.092,ar?0xe4b23f:a.trim,T.metal)
  if(h>4.388){
    const cut=y+3.08
    m.panel(q(x,.062),u,cut,len,ru?.248:.279,ru?a.trim:a.ink,T.slab)
    n.panel(q(x,.073),u,cut+.075,len,.039,ar?0xffc950:edge,T.metal)
  }
  for(let i=0;i<=cols;i++){
    const end=!i||i===cols
    if(!end&&(!ru&&i%2||w.factory&&front))continue
    const b=end?.36:ru?.286:.244
    const x=i===0?b*.5:i===cols?len-b*.5:i*len/cols
    if(!clearPier(w,x,b*.5+.041))continue
    const c=ru?edge:ar?a.trim:a.edge
    m.box(q(x,.074),y-.04,b,eave-y+.047,.213,c,post,u)
    n.box(q(x,.094),eave-.255,b+.07,.211,.26,a.trim,T.slab,u)
    n.box(q(x,.086),y,b+.054,.411,.24,scale(edge,.73),T.slab,u)
    if(w.glazing)(w.glazing.piers??=[]).push({x,half:b*.5+.04,low:y-.04,high:eave})
  }
  if(front)counter(tile,a,w)
  if(ru&&russianFoundry(f,a))return foundryWall(tile,a,w)
  worksBays(tile,a,w,f)
  worksGable(tile,a,w)
  if(a.works==='zh'&&w.roof.shell)millEnd(tile,f,a,w)
  if(ar)depotWall(tile,f,a,w)
}
