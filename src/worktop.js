import {hash,random,scale} from './geo.js'
import {black,metal,steel,brass,ivory} from './fitting-tools.js'
import {T} from './mesh.js'

// Width includes the handle, lead, plate rail or drip tray. The profile
// stays below the utensils hanging at 1.17 m. Reserve space in metres
// before choosing props so that an under-window sink stays usable.
const width={coffeeMaker:.196,kettle:.35,dishRack:.398,cuttingBoard:.305}

export function counterSpace(f,b){
  const masked=[...(f.windows||[]),[f.sink-.32,f.sink+.32],[f.hob-.34,f.hob+.34]]
  const end=f.w/2-.039,gaps=[]
  let edge=-end
  for(const [lo,hi] of masked.sort((a,b)=>a[0]-b[0])){
    if(lo>edge)gaps.push([edge,Math.min(lo-.035,end)])
    edge=Math.max(edge,hi+.035)
  }
  if(edge<end)gaps.push([edge,end])
  const r=random(hash('on the worktop',b.seed))
  const cooking=b.activity==='cooking'
  const order=['dishRack','kettle','cuttingBoard']
    .map(kind=>[kind,r()+(cooking&&kind==='cuttingBoard'?.51:0)])
  if(b.fittingsYear>=1996)order.push(['coffeeMaker',r()*.72+b.wealth*.55])
  order.sort((a,b)=>b[1]-a[1])
  const kit=[],max=f.w<2.72?1:f.w>3.59&&cooking?3:2
  for(const [kind] of order){
    const w=width[kind],near=kind==='dishRack'?f.sink:kind==='cuttingBoard'?f.hob:r(-end,end)
    let best=Infinity,pick
    for(const gap of gaps){
      const [a,z]=gap
      if(z-a<w)continue
      const distance=Math.abs((a+z)/2-near)
      if(distance<best){best=distance;pick=gap}
    }
    if(!pick)continue
    const [a,z]=pick,offset=Math.min((z-a-w)*.5,r(.012,.074))
    const left=near<(a+z)*.5,x=left?a+w/2+offset:z-w/2-offset
    kit.push({x,w,kind})
    pick[left?0:1]=x+(left?1:-1)*(w/2+.044)
    if(kit.length===max)break
  }
  return kit
}

function kettle(g,c){
  const {pole,rod}=g
  pole(0,0,0,.022,.096,black,T.metal,12)
  pole(0,0,.022,.14,.099,c,T.enamel,13,.079)
  pole(0,0,.162,.023,.077,steel,T.metal,11,.054)
  pole(0,0,.185,.025,.024,black,T.metal)
  rod(-.069,0,.076,-.151,0,.162,.045,c,T.enamel,8,.023)
  rod(-.15,0,.16,-.153,0,.163,.019,black,T.enamel,8,.019,true)
  rod(.063,0,.148,.131,0,.147,.014,metal)
  rod(.131,0,.147,.148,0,.049,.016,metal)
  rod(.148,0,.049,.086,0,.041,.01,metal)
}

function coffeeMaker(g,c){
  const {box,pole,flat}=g
  box(0,0,0,.116,.021,.33,black,T.enamel)
  box(0,-.018,.021,.108,.18,.179,c,T.enamel)
  box(0,.083,.129,.104,.071,.088,c,T.enamel)
  pole(0,-.119,.017,.16,.051,0x8da4a6,T.glass,10)
  pole(0,-.119,.177,.016,.052,black,T.enamel)
  pole(0,.106,.115,.023,.018,steel,T.metal)
  for(const a of [-1,1])pole(a*.026,.049,.201,.004,.011,ivory,T.enamel)
  for(let i=-2;i<=2;i++)flat(i*.016,.114,.022,.008,.09,steel,T.metal)
  pole(0,.106,.023,.066,.027,ivory,T.porcelain,9,.039)
  pole(0,.106,.089,.003,.033,0x573426,T.solid,9)
  box(.045,.106,.046,.027,.009,.013,ivory,T.porcelain)
  box(.054,.106,.045,.009,.032,.013,ivory,T.porcelain)
  box(.045,.106,.077,.027,.009,.013,ivory,T.porcelain)
}

function drainingBoard(g,c,seed){
  const {box,rod}=g
  box(0,0,0,.376,.019,.299,scale(c,.73),T.enamel)
  for(const a of [-1,1]){
    box(0,a*.133,.076,.362,.012,.014,steel,T.metal)
    for(const sign of [-1,1])box(sign*.175,a*.133,.017,.012,.058,.012,steel,T.metal)
  }
  const n=3+((seed>>>0)%4)
  for(let j=0;j<8;j++){
    const x=(j-3.5)*.044
    rod(x,-.133,.078,x,.133,.078,.005,steel,T.metal,5)
    if(j>=n)continue
    const radius=j%2?.093:.108
    rod(x+.025,0,.022+radius,x+.014,0,.022+radius,radius*.61,j%3?ivory:c,
      T.porcelain,12,radius,true)
  }
}

function board(g,wood){
  const {box,pole}=g
  box(0,0,.001,.263,.024,.342,wood,T.wood)
  for(let i=-2;i<=2;i++)g.flat(i*.049,0,.026,.041,.34,scale(wood,i%2?1.07:.93),T.wood)
  // Short handle with a hanging hole at the end.
  box(0,-.196,.001,.066,.024,.069,wood,T.wood)
  pole(0,-.22,.001,.024,.033,wood,T.wood,9)
  pole(0,-.22,.026,.001,.012,metal,T.metal,8)
  for(let i=0;i<7;i++)g.flat((i%3)*.014,.041-i*.015,.028,.098,.002,scale(wood,.65),T.wood,.281)
}

export function appliances(g,f,s){
  for(const {kind,x} of f.worktopKit||[]){
    const start=g.m.n,v=g.subframe(x,kind==='cuttingBoard'?.045:-.074,f.h)
    if(kind==='cuttingBoard')board(v,s.wood)
    if(kind==='kettle')kettle(v,s.modern?steel:s.ink)
    if(kind==='dishRack')drainingBoard(v,s.ink,Math.round(x*1e4))
    if(kind==='coffeeMaker')coffeeMaker(v,s.scheme<3?metal:brass)
    if(g.m.n>start)g.m.observe?.(start,kind)
  }
}
