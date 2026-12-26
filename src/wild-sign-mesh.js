import {add,at,dir,normal,random,scale,TAU} from './geo.js'
import {T,STRIDE} from './mesh.js'
import {patchView} from './wild-signs.js'
import {drawGatheringMarker,gatheringMarker} from './gather-marker.js'

// These share ordinary placed-object culling and disposal with the garden
// beds. Keep the handful of meshes near the walker, even on long journeys.
export function wildObjects(g,out){
  for(const f of patchView(g))out.push(f)
  if(g.routePlan?.ground==='gather'){
    const stake=gatheringMarker(g)
    if(stake)out.push(stake)
  }
}

const bark=0x755139,pith=0xe7bd82,grass=0x648a39
function blade(m,p,y,u,length,lift,breadth,tone){
  const v=normal(u),q=add(p,u,length*.52),tip=at(add(p,u,length),y+lift)
  const root=at(p,y),ridge=at(q,y+lift*.71+length*.19)
  for(const s of [-1,1]){
    const edge=at(add(q,v,s*breadth),ridge[1]-breadth*.74)
    m.tri(root,ridge,edge,scale(tone,s===1?.76:.92))
    m.tri(edge,ridge,tip,scale(tone,s===1?1:1.2))
  }
}

function flowers(m,p,u,h,r){
  const bud=add(p,u,.05)
  m.beam(at(p,-.022),at(bud,h),.009,0x819333,T.solid,4,.006)
  for(let j=0;j<5;j++){
    const petal=dir(1.257*j)
    const q=at(add(bud,petal,.064),h+r(.01,.03))
    m.tri(at(bud,h),q,at(add(bud,dir(1.257*j+.82),.056),h+.027),j%2?0xffebb3:0xfffcdd)
  }
  m.pole(bud,h,.024,.024,0xffac22,T.solid,6,.014)
}

function thicket(m,crop,r){
  const seed=crop==='pods',reeds=crop==='reeds',low=crop==='leaves'
  const rich=crop==='cloud'||crop==='bramble'||crop==='mulberry'
  const shade=seed?0xb4974f:reeds?0x8f973b:rich?0x53813b:grass
  for(let i=0;i<9;i++){
    const u=dir(i*2.4),p=add([0,0],u,r(.055,.37)),h=r(.26,.42)*(reeds?1.73:seed?1.37:1)
    for(let j=0;j<4;j++){
      const v=dir(i*2.4+j*1.59)
      blade(m,p,-.026,v,r(.1,.23),h*r(.51,low?1.03:.85),low?.105:seed||reeds?.026:.066,scale(shade,r(.85,1.24)))
    }
    if(low)continue
    if(crop==='flowers'){
      if(i%3)flowers(m,p,u,h,r)
      continue
    }
    const q=add(p,u,.09)
    m.beam(at(p,-.025),at(q,h),.012,rich?bark:shade,T.solid,4,.007)
    if(rich){
      const hue=crop==='cloud'?0xff9b18:crop==='bramble'?0x502654:0x962855
      blade(m,q,h,u,.128,.027,.054,0x7d993e)
      for(let j=0;j<3;j++){
        const fruit=add(q,dir(i*2+j*2.1),.037),y=h-.071-j*.011
        m.pole(fruit,y,.043,.017,hue,T.solid,5,.039)
        m.pole(fruit,y+.043,.03,.039,scale(hue,1.37),T.solid,5,.018)
      }
    }else{
      const v=add(q,u,.051)
      m.beam(at(q,h-.021),at(v,h+.119),.028,reeds?0x7d4c28:0xe7c471,T.solid,5,.019,true)
      m.beam(at(v,h+.115),at(add(v,u,.016),h+.165),.01,pith,T.solid,4,.003)
    }
  }
}

function caps(m,r){
  for(let i=0;i<7;i++){
    const u=dir(i*2.4),p=add([0,0],u,.07+i*.062),h=r(.119,.222),w=r(.09,.132)
    m.pole(p,-.025,h-.012,.022,0xf4bf67,T.solid,6,.03,false)
    // Dipped trumpets with a scalloped rolled lip and ridges under the brim.
    const phase=i*1.93,bowl=[],lip=[],edge=[],neck=[],centre=at(p,h-.021)
    const gold=i%3===0?0xf48e16:0xffab21
    for(let j=0;j<12;j++){
      const t=TAU*j/12,v=dir(t),wave=Math.cos(3*t+phase)+.46*Math.sin(5*t-phase)
      const radius=w*(1+.092*wave),lift=w*(.35+.122*wave+.1*Math.sin(t+phase))
      bowl.push(at(add(p,v,radius*.54),h+lift*.66))
      lip.push(at(add(p,v,radius),h+lift))
      edge.push(at(add(p,v,radius*.98),h+lift-.014))
      neck.push(at(add(p,v,.021),h-.049))
    }
    for(let j=0;j<12;j++){
      const k=(j+1)%12
      m.tri(centre,bowl[k],bowl[j],gold)
      m.quad(bowl[j],bowl[k],lip[k],lip[j],0xffb533)
      m.quad(lip[j],lip[k],edge[k],edge[j],0xffce52)
      m.quad(edge[j],edge[k],neck[k],neck[j],j%2?0xf6c16a:0xf5a73d)
    }
    blade(m,p,-.018,dir(i*2.4+1),.18,r(.11,.18),.039,grass)
  }
}

function litter(m,crop,r){
  const salt=crop==='wrack'||crop==='log',wood=salt?0xc9ae84:bark
  const u=dir(r(0,TAU)),v=normal(u)
  for(let i=-1;i<=1;i++){
    const w=crop==='log'&&i===0?.126:.037
    const p=add([0,0],v,i*.142),a=add(p,u,r(-.56,-.37)),b=add(p,u,r(.28,.53))
    m.beam(at(a,w*.4),at(b,w),w,wood,T.wood,6,w*.71,true)
    const tip=add(add(p,v,i===1?.12:-.1),u,r(.07,.23))
    m.beam(at(p,w*.69),at(tip,w+.126),w*.53,wood,T.wood,5,w*.26,true)
    m.beam(at(b,w),at(add(b,u,.009),w),w*.73,pith,T.wood,6,w*.73,true)
  }
  for(let i=0;i<8;i++){
    const axis=dir(i*2.4),p=add([0,0],axis,r(.21,.47))
    if(crop==='cones'||crop==='hazel'){
      const pine=crop==='cones'
      m.pole(p,-.016,.103,.031,0x783b1b,T.bark,6,.064)
      m.pole(p,.087,pine?.086:.052,.065,0xc5873f,T.bark,6,.012)
      if(pine)for(let j=0;j<3;j++)m.pole(p,.031+.032*j,.026,.068,0x593c24,T.bark,6,.049)
    }
    if(crop==='wrack'){
      const q=add(p,axis,-.143)
      m.pole(p,-.02,.066,.079,0x68696b,T.gravel,6,.04)
      m.pole(q,-.02,.053,.053,0xffe7c8,T.solid,6,.021)
      for(let j=0;j<4;j++)blade(m,q,-.016,dir(i+j),.25,.097,.049,j%2?0x7f813a:0x584e25)
    }else blade(m,p,-.016,axis,.163,.09,.063,salt?0xc8a266:0x9d7240)
  }
}

export function drawWildPatch(m,{seed,crop,slope,sample}){
  if(sample)return drawGatheringMarker(m,sample)
  const r=random(seed),start=m.n*STRIDE
  if(crop==='gold')caps(m,r)
  else if(['cones','hazel','sticks','log','wrack'].includes(crop))litter(m,crop,r)
  else thicket(m,crop,r)
  const data=m.data
  for(let i=start;i<m.n*STRIDE;i+=STRIDE)data[i+1]+=data[i]*slope[0]+data[i+2]*slope[1]
}
