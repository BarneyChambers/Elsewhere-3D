import {at,basis,scale} from './geo.js'
import {T} from './mesh.js'

const rubber=0x20272a,chrome=0xb8c0b7,white=0xfff4db
const services={bunker:0xaa693d,power:0xe89926,lab:0x268477,depot:0x396d99,drain:0x518261,military:0x717451}
const cases={
  aid:['First aid','MED',.66,.4,.29,0xb83e30],
  supply:['Field supplies','SUPPLY',.88,.48,.38],
  relic:['Expedition reserve','RESERVE',1.04,.56,.52,0x255d63],
  arsenal:['Armoury','ARMS',1.28,.58,.44,0x344250]
}

// Stencils are part of the lid. The symbols stay visible from the stairs
// and when a busy station's sign atlas has no room for the serial plate.
function stencil(m,slot,q,u,y,d,ink){
  const r=d*.26
  const mark=(x,z,w,h)=>m.flat(q(x*r,z*r),u,y,w*r,h*r,ink,T.enamel)
  const point=(x,z)=>at(q(x*r,z*r),y)
  const tip=(x,z,w,h)=>m.tri(point(x-w,z),point(x+w,z),point(x,z-h),ink,T.enamel)
  if(slot==='aid'){
    mark(0,0,2,.62)
    for(const s of [-1,1])mark(0,s*.655,.62,.69)
  }else if(slot==='supply'){
    for(const x of [-.55,.55]){
      mark(x,.16,.31,1)
      tip(x,-.34,.42,.58)
    }
    mark(0,.86,2,.19)
  }else if(slot==='relic'){
    tip(0,0,1,1)
    tip(0,0,-1,-1)
    for(const side of [-1,1])mark(1.29*side,0,.18,1.64)
  }else{
    for(const x of [-.66,0,.66]){
      mark(x,.12,.36,1.24)
      mark(x,.93,.43,.19)
      tip(x,-.5,.18,.56)
    }
  }
}

// p is on the floor. Positive normal(u) faces the approach. Physical
// protection and guards belong to the room, never to the search target.
export function reserve(tile,branch,slot,p,y,u,marks){
  if(!tile.owns(p))return
  const {id,depth,type,code}=branch
  const [name,mark,w,d,h,shell=services[type]]=cases[slot]
  const final=slot==='relic'||slot==='arsenal',deep=final&&depth>=32
  const ink=deep?depth===40?0xffcb52:0x74f0d3:slot==='supply'?0xffc96e:white
  const m=tile.base,n=tile.near,q=basis(p,u),z=d*.5
  const box=(batch,x,b,a,l,t,f,c,tex=T.metal)=>batch.box(q(x,a),y+b,l,t,f,c,tex,u)

  // Moulded case, two skids, a proud gasket and the gasket's overlap.
  box(m,0,.027,0,w,h-.121,d,shell)
  box(m,0,h-.094,0,w+.018,.026,d+.014,rubber)
  box(m,0,h-.068,0,w+.01,.068,d+.008,scale(shell,1.22),T.enamel)
  for(const s of [-1,1]){
    const x=s*w*.34
    box(m,x,0,0,.105,.037,d-.03,rubber)
    box(m,x,.031,0,.067,h-.013,d+.026,rubber)
    box(m,x,h+.018,0,.043,.005,d+.024,ink,T.enamel)
    box(n,x,h-.137,z+.022,.089,.133,.023,chrome)
    box(n,x,h-.117,z+.039,.06,.081,.012,rubber)
    box(n,x,h-.095,z+.04,.073,.02,.018,deep?ink:chrome,T.brass)
    for(const a of [-1,1]){
      // Corner protectors and the two ends of each folding grip.
      box(n,s*(w*.5-.022),.027,a*(z-.021),.064,h-.145,.06,scale(shell,.61))
      box(n,s*(w*.5+.008),h*.4,a*d*.2,.024,.065,.035,chrome)
      n.pole(q(x,a*d*.38),y+h+.023,.007,.012,chrome,T.metal,6)
    }
    box(n,s*(w*.5+.02),h*.4,0,.017,.03,d*.43,rubber)
  }

  stencil(m,slot,q,u,y+h+.004,d,ink)
  const plate=w*.46
  box(m,0,h*.24,z+.006,plate+.03,h*.3,.021,rubber)
  tile.label(q(0,z+.02),u,y+h*.27,plate,h*.24,code+'  '+(marks?.[slot]??mark),rubber,1,{ink,glow:deep})
  if(final){
    // One to four illuminated seal bars. The last two grades mark the
    // deep reserve and use the same colour as the case's locking straps.
    const bars=depth/8-1
    for(let i=0;i<bars;i++){
      const x=(i-(bars-1)*.5)*.06
      box(n,x,h*.155,z+.008,.049,.018,.02,ink,deep?T.light:T.enamel)
    }
    for(const s of [-1,1])for(const x of [.417,.456]){
      box(n,s*w*x,h,0,.026,.02,d*.72,scale(shell,.76))
    }
  }
  const title=slot==='relic'&&depth===40?'Trauma reserve':name
  tile.loot(id+'/reserve/'+slot,p,y+h*.65,'crate',title+' · '+code,null,
    {metro:true,stock:slot,reserve:type,depth})
}
