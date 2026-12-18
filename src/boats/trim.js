import {TAU,mix} from '../../Elsewhere/src/math.js'
import {hullSection} from './plan.js'
import {ink,tint} from './finish.js'

function deckLid(m,c,x,y,z,w,d){
  m.box([x,y,z],w,.037,d,ink.iron,'metal',.04)
  m.box([x,y+.027,z],w-.041,.031,d-.041,c.base,'paint',.032)
  if(m.fine){
    for(const s of [-1,1])m.box([x+s*w*.326,y+.051,z-d*.385],.083,.018,.054,c.rail,'metal')
    m.box([x,y+.054,z+d*.357],.094,.024,.042,ink.rubber,'flat')
  }
}

function stretchers(m,c){
  const {p}=m,e=p.equipment
  const width=p.beam*.282,z=p.stern-.472
  const front=p.seats.at(-1).p[2]+(p.layout==='house'?.754:.461),length=z-front
  if(length<.681)return
  const h=p.floor+.388
  for(const s of [-1,1]){
    const x=s*width
    const b=mix(front,z,.5)
    const strap=p.details.includes('rescue')?ink.orange:c.hull
    m.box([x,h-.209,b],.363,.368,length,c.base,'paint',.021)
    m.box([x,h,b],.389,.079,length+.033,strap,'cloth',.04)
    for(let j=0;j<3;j++){
      const q=mix(front,z,(j+.5)/3)
      m.box([x,h+.029,q],.397,.046,.047,ink.linen,'cloth')
      m.box([x-s*.18,h-.158,q],.026,.064,.127,ink.iron,'metal')
    }
    if(m.fine){
      const rail=x+s*.138
      m.tube([[rail,h,front],[rail,h+.219,front+.069],[rail,h+.219,z-.071],[rail,h,z]],.017,c.rail)
    }
  }
  if(e.fit==='Rescue bags'){
    for(const s of [-1,1]){
      const x=s*width
      m.box([x,h+.149,front+.352],.232,.216,.447,ink.orange,'flat',.033)
      m.box([x,h+.262,front+.352],.175,.023,.047,ink.linen)
      m.box([x,h+.262,front+.352],.047,.023,.175,ink.linen)
    }
  }
}

function launchGear(m,c){
  const {p}=m,fit=p.equipment.fit,side=p.equipment.port?-1:1
  const a=p.bow+.18*p.length,b=p.helm.p[2]-1.171
  const small=fit==='Bait tray'||fit==='Creek tackle'
  const row=hullSection(p,mix(a,b,.565))
  const y=row.y+.039
  if(fit==='Sun mattress'||fit==='Beach picnic'){
    const x=side*Math.min(.369,row.x*.405),z=mix(a,b,.468)
    const d=Math.min(1.131,(b-a)*.864)
    if(d<.23)return
    m.box([x,y,z],.486,.072,d,c.seat,'cloth',.038)
    m.box([x,y+.066,z+d*.306],.431,.106,.193,c.accent,'cloth',.046)
    if(fit==='Beach picnic'){
      m.box([-x,y+.072,z],.367,.197,.289,c.wood,'wood',.032)
      m.tube([[-x-.104,y+.156,z],[-x-.096,y+.297,z],[-x+.086,y+.297,z],[-x+.092,y+.144,z]],
        .011,ink.rope,'cloth',6)
    }
  }
  if(fit==='Deck table'){
    const z=mix(a,b,.753),top=p.platform+.671
    m.beam([0,p.floor,z],[0,top,z],.039,c.rail)
    m.box([0,top,z],.487,.047,.436,c.wood,'wood',.037)
    m.box([0,top+.028,z],.435,.018,.371,c.base)
    for(const s of [-1,1])m.beam([s*.119,top+.031,z],[s*.119,top+.134,z],.034,c.accent,'paint',.029)
  }
  if(fit==='V berth'){
    const z=mix(a,b,.572)
    for(const s of [-1,1]){
      const x=s*row.x*.509
      m.beam([x,y+.093,z-.419],[x,y+.223,z-.349],.016,c.rail)
      m.beam([x,y+.223,z-.349],[x,y+.223,z+.369],.016,c.rail)
      m.beam([x,y+.223,z+.369],[x,y+.094,z+.41],.016,c.rail)
    }
  }
  if(fit==='Swim club'||fit==='Ski rack'||fit==='Ski locker'||fit==='Umbrella rack'||small){
    const w=p.beam*.361*side,z=p.helm.p[2]+.451,h=p.freeboard+.071
    const d=small?.953:1.421
    if(fit==='Ski locker')m.box([w,h-.099,z],.192,.196,d+.111,c.wood,'wood',.023)
    if(small){
      m.beam([w,h,z-d*.5],[w,h,z+d*.5],.008,ink.rubber,'flat',.016)
      m.beam([w,h,z+d*.37],[w-.061,h,z+d*.37],.037,ink.steel)
    }else{
      for(const k of [-1,1]){
        const x=w+k*.049
        m.tube([[x,h+.11,z-d*.5],[x,h,z-d*.39],[x,h,z+d*.5]],.027,k===1?c.accent:c.hull,'flat',5)
      }
    }
    for(const k of [-1,1])m.tube([[w-.059,h-.098,z+k*d*.242],
      [w,h+.029,z+k*d*.242],[w+.063,h-.098,z+k*d*.242]],.011,c.rail)
  }
}

function foredeck(m,c){
  const {p}=m
  if(p.hull==='cat'){
    const a=mix(p.bow,p.stern,.033),b=p.sections[2].z+.021
    const x=p.beam*.262,h=p.floor+.107
    m.quad([-x,h,a],[x,h,a],[x,h,b],[-x,h,b],ink.iron,'cloth')
    for(const s of [-1,1])m.beam([s*x,h,a],[s*x,h,b],.028,ink.steel)
    if(m.fine){
      for(let i=0;i<=10;i++){
        const q=mix(a,b,i/10)
        m.beam([-x,h+.014,q],[x,h+.014,q],.005,ink.rope,'cloth',.005,4)
      }
      for(let i=0;i<=12;i++){
        const q=mix(-x,x,i/12)
        m.beam([q,h+.017,a],[q,h+.017,b],.006,ink.rope,'cloth',.006,4)
      }
    }
    return
  }
  if(!['centre','bridge','house'].includes(p.layout))return
  const a=p.sections[2],b=p.sections[3]
  const w=Math.min(p.beam*.43,a.x*1.07),z=mix(a.z,b.z,.546),d=(b.z-a.z)*.692
  deckLid(m,c,0,mix(a.y,b.y,.546)+.034,z,w,d)
  if(p.length<8)return
  for(const side of [-1,1]){
    const row=hullSection(p,z)
    const x=side*row.x*.797,h=row.y+.062
    m.box([x,h,z],.148,.043,d,c.rail,'metal',.012)
    for(const k of [-1,1])m.beam([x,h,z+d*k*.269],[x,h+.084,z+d*k*.269],.026,c.rail)
    m.beam([x,h+.084,z-d*.39],[x,h+.084,z+d*.39],.019,c.rail)
  }
}

function polish(m,c){
  const {p}=m,fit=p.equipment.fit,z=p.helm.p[2]
  if(fit==='Inlaid deck'){
    for(const s of [-1,1]){
      const points=p.sections.slice(0,5).map(row=>[s*row.x*.558,row.y+.023,row.z])
      m.tube(points,.013,ink.linen,'flat',5)
    }
  }else if(fit==='Twin cowl'||fit==='Cockpit cover'){
    const h=p.freeboard+.109,a=p.seats.at(-1).p[2]+.392
    const d=p.stern-a-.156
    if(d<.19)return
    for(const s of [-1,1]){
      const x=s*p.beam*.158
      m.loft([[x,h,a+d*.5,.426,d],[x,h+.143,a+d*.383,.317,d*.647],[x,h+.167,a+d*.23,.147,d*.318]],
        fit==='Twin cowl'?c.wood:c.seat,fit==='Twin cowl'?'wood':'cloth',.07)
    }
  }else if(fit==='Wind deflector'){
    for(const s of [-1,1]){
      const x=s*p.beam*.319,h=p.freeboard+.248
      m.quad([x,h,z-.243],[x,h+.267,z-.279],[x,h+.071,z+.183],[x,h,z+.206],ink.glass,'pane')
      m.beam([x,h+.267,z-.279],[x,h+.071,z+.183],.013,c.rail)
    }
  }
}

function wheelhouseDoor(m,c){
  const {p}=m
  const z=Math.min(p.stern-.217,p.seats.at(-1).p[2]+.519)+.049
  const y=p.floor
  const x=p.helm.p[0]>.22?-.376:.418
  m.box([x,y+.423,z],.559,.846,.058,c.hull,'paint',.019)
  m.box([x,y+.454,z+.035],.464,.706,.022,c.base,'paint')
  for(const s of [-1,1]){
    const u=x+s*.274
    m.beam([u,y+.051,z],[u,y+1.569,z-.141],.027,c.rail)
  }
  m.box([x+.161,y+.703,z+.076],.164,.039,.043,ink.iron,'metal')
  if(m.fine)for(let i=0;i<5;i++)m.box([x,y+.22+i*.043,z+.052],.349,.013,.018,ink.iron,'metal')
}

function equipmentMarks(m,c){
  const {p}=m,fit=p.equipment.fit
  if(fit==='Navigation tower'||fit==='Navigation cage'||fit==='Survey launch'||fit==='Expedition'){
    const z=p.helm.p[2]+.311,y=p.roof+.093
    for(const s of [-1,1]){
      const x=p.beam*.19*s
      m.beam([x,y,z],[x,y+.118,z],.017,c.rail)
      m.box([x,y+.143,z],.135,.071,.123,ink.iron,'metal',.019)
      m.box([x,y+.144,z-.066],.107,.053,.016,ink.linen,'lamp')
    }
  }
  if(fit==='Rescue cage'||fit==='Shore pack'||fit==='Inflator & rope'){
    const x=p.beam*.272,z=p.stern-.51,h=p.floor+.104
    m.box([x,h,z],.277,.237,.303,fit==='Shore pack'?0x687d59:ink.orange,'cloth',.052)
    for(const s of [-1,1])m.box([x+s*.063,h+.107,z],.04,.03,.25,ink.black)
    if(fit==='Inflator & rope')m.ring([x,h+.138,z],[0,1,0],.079,.016,ink.rope,'cloth')
  }
  if(fit==='Fender pack'||fit==='Boarding rail'||fit==='Bow locker'){
    for(const side of [-1,1]){
      const x=side*p.beam*.286,z=p.helm.p[2]-.418
      const y=p.freeboard+.262
      m.tube([[x,p.floor,z-.37],[x,y,z-.369],[x,y,z+.393],[x,p.floor,z+.39]],.021,c.rail)
      if(fit==='Fender pack')for(let i=0;i<3;i++)m.ring([x,y-.14,z+(i-1)*.238],[1,0,0],.101,.031,ink.black,'flat',14)
    }
  }
  if(fit==='Dock winch'||fit==='Chain drum'||fit==='Davit & cable'){
    const x=p.beam*.211,z=p.stern-1.321,y=p.floor
    for(let i=0;i<6;i++){
      const a=TAU*i/6
      const q=[x+.144*Math.cos(a),y+.047,z+.144*Math.sin(a)]
      m.ring(q,[0,1,0],.073,.019,ink.iron,'metal',8)
    }
  }
}

export function trim(m,c){
  if(!m.near)return
  const {p}=m
  if(p.layout==='race')return
  foredeck(m,c)
  if(p.length>=10&&p.details.includes('rescue')||p.key==='pursuit')stretchers(m,c)
  if(p.layout==='house')wheelhouseDoor(m,c)
  if(p.hull==='classic')polish(m,c)
  launchGear(m,c)
  equipmentMarks(m,c)
}
