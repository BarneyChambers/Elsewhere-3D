import {stationStyle} from './station-styles.js'
import {poster} from './frontage.js'
import {T} from './mesh.js'
import {at,add,sub,unit,normal,dot,dist2,nearest,TAU,basis,inShape,rect,blocksBoarding} from './geo.js'
import {railPlatform} from './rail-platform.js'

const steel=0x313d3f,trim=0xb7bbb2,lime=0xd7c486,red=0xb3492f,navy=0x2a454e

// Align station furniture to the actual railway or pier segment at this
// entrance. A continuous bearing matters on a curved pier.
function alignment(tile,p,fallback,pier){
  let best=24**2,axis=fallback
  for(const f of tile.fs){
    if(f.kind!=='line'||(pier?f.tags.man_made!=='pier':f.tags.railway!=='rail'))continue
    for(let i=1;i<f.p.length;i++){
      const a=f.p[i-1],b=f.p[i],q=nearest(p,a,b),d=dist2(q,p)
      if(d>=best||dist2(a,b)<.002)continue
      best=d;axis=unit(sub(b,a))
      if(!pier&&dot(normal(axis),sub(q,p))>0)axis=axis.map(n=>-n)
    }
  }
  return axis
}

function boat(tile,origin,u,route){
  const end=dist2(origin,route.p[0])<.1?route.p[1]:route.p.at(-2)
  if(dot(sub(end,origin),u)<0)u=u.map(n=>-n)
  const side=dot(sub(end,origin),normal(u))>0?1:-1
  const p=basis(origin,u)(9.5,5.65*side)
  const q=basis(p,u),m=tile.base,n=tile.near
  const y=tile.h(p)-.032
  const box=(x,z,b,w,h,d,c,t=T.metal,batch=m)=>batch.box(q(x,z),y+b,w,h,d,c,t,u,true)
  const rail=(x,z,b,X,Z,B,r=.034,c=steel)=>n.beam(at(q(x,z),y+b),at(q(X,Z),y+B),r,c,T.metal,6)
  const rim=[[-7,-1.9],[-6.6,-2.25],[3.7,-2.25],[6.2,-1.45],[7.47,0],[6.2,1.45],[3.7,2.25],[-6.6,2.25],[-7,1.9]]
  m.poly(rim.map(([x,z])=>q(x,z)),y+1.46,0x939189,T.metal)
  for(let i=0;i<rim.length;i++){
    const [a,b]=rim[i],[c,d]=rim[(i+1)%rim.length]
    const h=(x,z)=>1.37+.42*Math.max(0,(x-3)/4.5)
    const edge=(x,z,level,scale)=>at(q(x*scale,z*scale),y+level)
    for(const [l0,k0,l1,k1,col] of [[-1.4,.71,.31,.915,0x7b3227],[.31,.915,1.16,.99,navy],[1.16,.99,1.28,1,lime],[1.28,1,1.46,1.012,steel]]){
      m.quad(edge(a,b,l0,k0),edge(c,d,l0,k0),edge(c,d,l1,k1),edge(a,b,l1,k1),col,T.metal)
    }
    rail(a,b,h(a)+.76,c,d,h(c)+.76)
    rail(a,b,h(a)+.41,c,d,h(c)+.41,.021)
    rail(a,b,1.45,a,b,h(a)+.76)
  }
  box(-.77,0,1.46,8.62,2.32,3.26,0xe0dbbf)
  box(-.77,0,1.82,8.66,.21,3.31,red)
  box(-.75,0,3.73,9.19,.176,3.76,navy)
  box(1.36,0,3.91,3.25,1.73,2.9,trim)
  box(1.36,0,5.57,3.64,.14,3.33,navy)
  box(-2.4,0,3.91,1.05,1.87,1.25,red)
  box(-2.4,0,5.63,1.1,.29,1.31,steel)
  box(-2.4,0,5.12,1.06,.24,1.26,trim)
  // Stern companionway, step, porthole, sill, engine louvres and moorings.
  box(-5.123,.37,1.458,.137,2.19,1.046,steel)
  box(-5.21,.37,1.503,.047,2.09,.934,0x4f6c69)
  box(-5.285,.37,1.434,.57,.168,1.22,steel)
  box(-5.22,-.014,2.326,.143,.074,.175,trim)
  box(-5.22,-.124,2.349,.171,.043,.361,0xdab35b)
  n.beam(at(q(-5.213,.371),y+2.947),at(q(-5.26,.371),y+2.947),.29,steel,T.metal,14,.29,true)
  n.beam(at(q(-5.251,.371),y+2.947),at(q(-5.266,.371),y+2.947),.23,0x4a6d75,T.glass,14,.23,true)
  for(let i=0;i<9;i++)box(-5.123,-.884,1.64+i*.069,.115,.037,.91,steel,T.metal,n)
  for(const z of [-1.56,1.56]){
    box(-5.101,z,1.46,.123,2.29,.131,0x868977,T.metal,n)
    box(-5.15,z*.74,3.594,.14,.098,.327,0xffe4a1,T.light,n)
  }
  box(-4.02,0,3.935,1.37,.632,2.02,0xaab2aa)
  for(let j=0;j<7;j++)box(-4.74,0,4.015+j*.071,.143,.037,1.91,steel,T.metal,n)
  for(const s of [-1,1]){
    for(let k=0;k<7;k++){
      const x=-4.41+k*1.21
      box(x,s*1.642,2.33,1.046,1.056,.054,steel)
      box(x,s*1.677,2.42,.924,.884,.027,0x45565b,T.glass)
      box(x,s*1.696,3.091,.962,.038,.028,steel,T.metal,n)
      box(x,s*1.712,2.327,1.08,.038,.189,trim,T.metal,n)
    }
    for(let j=0;j<3;j++){
      box(.37+j,s*1.46,4.42,.884,.9,.03,navy,T.glass)
      box(.37+j,s*1.51,4.376,.918,.064,.11,steel,T.metal,n)
    }
    for(let j=0;j<3;j++)rail(-4.813+j*.43,s*.84,3.91,-4.813+j*.43,s*.84,4.048,.05,navy)
    rail(.081,s*1.54,4.16,3.03,s*1.54,4.16,.039,steel)
    for(const x of [-5.84,4.71]){
      const z=s*2.086
      box(x,z,1.41,.668,.094,.284,steel)
      for(const d of [-.18,.18]){
        n.pole(q(x+d,z),y+1.49,.34,.103,steel,T.metal,7)
        n.pole(q(x+d,z),y+1.816,.053,.142,0x9a9c8a,T.metal,7)
      }
      if(s===-side){
        const drift=Math.sign(x)
        rail(x,z,1.79,x+drift*1.22,z+s*.75,1.048,.026,0x947c62)
        rail(x+drift*1.22,z+s*.75,1.048,x+drift*2.34,z+s*1.12,.929,.026,0x947c62)
      }
    }
    // Striped life rings on both sides of the bridge.
    for(let i=0;i<24;i++){
      const a=TAU*i/24,b=a+TAU/24,z=s*1.577
      rail(.514+Math.cos(a)*.331,z,4.353+Math.sin(a)*.331,.514+Math.cos(b)*.331,z,4.353+Math.sin(b)*.331,.079,i%6<2?0xeae1c7:0xcf4c22)
    }
    for(let j=0;j<7;j++)rail(-6+j*1.6,s*2.23,1.46,-6+j*1.6,s*2.23,2.13)
    for(const x of [-5.83,-2.7,1.4,4.18]){
      const z=s*2.27
      rail(x,z,1.65,x,z,.92,.036,0x696258)
      for(let i=0;i<12;i++){
        const a=TAU*i/12,b=a+TAU/12
        rail(x+Math.cos(a)*.28,z,.95+Math.sin(a)*.28,x+Math.cos(b)*.28,z,.95+Math.sin(b)*.28,.102,0x242523)
      }
    }
    tile.label(q(-.71,1.69*s),u,y+1.485,3.79,.31,route.tags.from+'   /   '+route.tags.to,navy,s)
    box(2.82,s*1.54,5.7,.13,.12,.13,s===1?red:0x4b8678,T.light)
  }
  for(let i=0;i<24;i++){
    const a=TAU*i/24,b=a+TAU/24
    rail(-5.175,-.915+Math.cos(a)*.323,2.929+Math.sin(a)*.323,-5.175,-.915+Math.cos(b)*.323,2.929+Math.sin(b)*.323,.078,i%6<2?0xe9e0c8:0xee5728)
  }
  for(const z of [-.95,0,.95])box(3.55,z,2.4,.12,1,.78,navy,T.glass)
  rail(.49,0,5.68,.49,0,7.78,.062,trim)
  rail(.49,-1,6.53,.49,1,6.53,.041,trim)
  box(.49,0,7.74,.18,.21,.18,red,T.red,n)
  tile.obstacle(p,u,13.15,4.22,y-1.41,3.02)
}

function ironwork(tile,q,u,y){
  const n=tile.near
  for(const s of [-1,1]){
    for(const z of [.14,1.63,3.23]){
      const a=q(1.38*s,z)
      n.pole(a,y,2.91,.062,steel,T.metal,8)
      n.pole(a,y,1.14,.092,0x4a5149,T.metal,8)
    }
    n.beam(at(q(1.37*s,.14),y+1.08),at(q(1.37*s,3.27),y+1.08),.059,trim,T.metal)
    n.panel(q(1.39*s,1.71),normal(u),y+1.18,2.94,1.32,0x43565a,T.glass)
  }
}

// The service case is still the same searchable locker. Its little
// enamel nameplate uses ordinary label space after the route boards.
function notice(tile,p,u,y,w,h,sign,words,tint){
  const n=tile.near
  if(!words.cabinet)return n.panel(p,u,y,w,h,tint,T.paper)
  const q=d=>add(p,normal(u),d*sign)
  n.panel(p,u,y,w,h,navy,T.enamel)
  n.panel(q(.004),u,y+h*.09,w*.84,h*.435,steel,T.louver)
  n.panel(q(.005),u,y+h*.598,w*.926,h*.34,trim,T.enamel)
  tile.label(q(.01),u,y+h*.623,w*.873,h*.291,words.cabinet,navy,sign,{ink:0xf5f1d4})
}

function metro(tile,p,u,y,f,words){
  const q=basis(p,u),m=tile.base,n=tile.near
  const w=3.07,c=0x385244
  const footprint=rect(q(0,1.7),u,3.47,3.82)
  if(tile.blocks.some(f=>f.tags.building&&footprint.some(q=>inShape(q,f)))){
    // Restricted pavement has only a pole and direction sign above ground.
    const mark=q(0,.28)
    post(tile,mark,u,y,(f.tags.ref||'M')+'   '+words.metro,c)
    m.box(mark,y+.03,.52,1.36,.37,c,T.metal,u)
    n.box(q(0,.064),y+.98,.41,.347,.079,steel,T.metal,u)
    n.panel(q(0,.018),u,y+1.043,.31,.22,0x7db3ae,T.light)
    notice(tile,q(0,.079),u,y+.156,.378,.564,-1,words,0x959385)
    return
  }
  const box=(x,z,b,w,h,d,color,t=T.metal,batch=m)=>batch.box(q(x,z),y+b,w,h,d,color,t,u,true)
  box(0,1.69,-.31,3.04,.46,3.51,0x7c766c,T.concrete)
  box(0,1.74,2.86,3.39,.24,3.82,steel)
  box(0,1.74,3.1,3.44,.043,3.86,trim)
  box(0,1.74,2.815,1.72,.086,.3,0xf3d998,T.light)
  box(0,3.28,.04,2.86,2.83,.151,0x393f3d,T.concrete)
  for(const s of [-1,1]){
    box(1.385*s,1.7,.06,.219,1.04,3.33,0x57655c,T.concrete)
    box(1.38*s,1.7,.98,.271,.09,3.44,trim)
  }
  ironwork(tile,q,u,y)
  // A recessed, shuttered threshold stays clear of existing pavement.
  box(0,2.49,.141,2.59,2.47,.092,0x212626,T.dark)
  for(let i=0;i<15;i++)box(0,2.41,.18+i*.154,2.54,.144,.095,0x484f49,T.metal,n)
  for(let i=0;i<8;i++)box(0,.18+i*.28,.154,2.48,.013,.04,i===0?lime:steel,T.metal,n)
  const ref=f.tags.ref||'M'
  box(0,.119,2.21,w,.698,.224,c)
  tile.label(q(0,-.002),u,y+2.262,2.89,.59,ref+'   '+words.metro,c,-1)
  for(const s of [-1,1]){
    box(.82*s,.81,.16,.255,.976,.73,0x6f786f)
    box(.82*s,.8,1.087,.275,.112,.75,steel)
    box(.82*s,.68,1.201,.16,.024,.158,0x93e7bc,T.light,n)
    tile.solid(q(.82*s,.81),q(.82*s,.81),y,1.17,null,.186)
  }
  for(const s of [-1,1]){
    poster(m,q(s*.612,2.325),u,y+.705,.913,s===1?2:3,-1)
    poster(m,q(s*.612,3.371),u,y+.705,.913,s===1?1:0)
  }
  tile.obstacle(q(0,1.68),u,w,3.15,y,3.13)
  tile.lights.push({p:q(0,.12),y:y+2.07,kind:'lamp'})
}

function post(tile,p,u,y,text,c){
  const q=basis(p,u),m=tile.base
  m.pole(p,y,3.26,.09,steel,T.metal)
  tile.solid(p,p,y,3.23,null,.162)
  m.pole(p,y,.65,.166,0x666862,T.metal)
  m.box(p,y+2.21,2.93,.839,.17,c,T.metal,u,true)
  m.box(p,y+3.03,3.03,.068,.22,lime,T.metal,u,true)
  for(const s of [-1,1])tile.label(q(0,s*.091),u,y+2.255,2.84,.739,text,c,s)
}

function shelter(tile,p,u,y,text){
  const m=tile.base,n=tile.near,q=basis(p,u)
  // Narrow concrete hardstanding around the passenger waiting area.
  for(let i=-4;i<=4;i++){
    const x=i*.743,base=tile.h(q(x,.21))
    m.box(q(x,.21),base-.28,.74,.315,2.91,0x918f83,T.slab,u)
    n.box(q(x,-.992),base+.032,.741,.01,.114,lime,T.metal,u)
  }
  for(const s of [-1,1]){
    // A diagonal walk can arrive along either side of the shelter. Turn
    // the bracket around instead of dropping a column on the boarding path.
    const a=[.82,-.82,1.31,-1.12].map(z=>q(s*2.22,z))
      .find(a=>!tile.paths.some(f=>blocksBoarding(f,a,.23)))
    if(!a)continue
    m.pole(a,y-.29,3.48,.104,steel,T.metal)
    m.beam(at(a,y+2.28),at(q(2.22*s,-.54),y+3.02),.077,steel,T.metal)
    m.beam(at(a,y+2.28),at(q(2.22*s,1.84),y+3.02),.062,steel,T.metal)
    tile.solid(a,a,y,3.06,null,.097)
  }
  m.box(q(0,.85),y+3,5.77,.198,3.73,navy,T.metal,u,true)
  n.box(q(0,.76),y+2.94,2.44,.067,.131,0xffecbb,T.light,u,true)
  m.box(q(0,.81),y+2.16,4.63,.835,.146,navy,T.metal,u,true)
  for(const s of [-1,1])tile.label(q(0,.81+s*.079),u,y+2.202,4.53,.75,text,navy,s)
  tile.lights.push({p,y:y+2.81,kind:'lamp'})
}

export function terminal(tile,f,p,street,away){
  const y=tile.h(p),t=f.tags,kind=t.amenity==='ferry_terminal'?'Ferry':t.railway==='subway_entrance'?'Metro':'Rail'
  // A surveyed station label is on the rails. Keep boarding, loot and all
  // physical furniture at its public platform, even across a sector seam.
  if(t.railway==='station'&&f.railStop)return
  const outward=dot(normal(street),away)<0?street.map(k=>-k):street
  const u=f.railStop?.u||(kind==='Metro'?outward:alignment(tile,p,street,kind==='Ferry'))
  const name=t.name||t.ref||kind
  const local=stationStyle(tile,f.railStop?.id||f.id,p)
  const caption=t.name||t.ref||(kind==='Ferry'?local.words.ferry:local.words.rail)
  const point=basis(p,u)
  if(kind==='Ferry'){
    const route=tile.fs.find(r=>r.tags.route==='ferry'&&(dist2(r.p[0],p)<.01||dist2(r.p.at(-1),p)<.01))
    post(tile,point(0,1.54),u,y,caption,navy)
    if(route)boat(tile,p,u,route)
  }else if(kind==='Metro')metro(tile,p,u,y,f,local.words)
  else if(f.railStop)railPlatform(tile,f,p,u,y,local)
  else if(t.railway==='platform')shelter(tile,p,u,y,caption)
  else{
    if(t.station==='subway')return
    if(tile.fs.some(a=>a.id===f.id+'/platform'&&dist2(a.p[0],p)<22**2))return
    post(tile,point(0,1.98),u,y,caption,navy)
  }
  const rail=f.railStop
  const title=rail?'Platform '+rail.number+' · '+name:kind+' departures'+(t.name||t.ref?' · '+name:'')
  tile.fixtures.push({id:f.id,p,type:'transit',y:y+1.34,service:kind,ref:t.ref||rail?.calls[0]?.ref,name:title})
  const locker=t.railway==='platform'?[2.71,-2.71].map(x=>point(x,.58))
    .find(q=>!tile.paths.some(g=>blocksBoarding(g,q,.51))):point(2.71,.58)
  if(!locker)return
  if(kind!=='Ferry'&&!tile.blocks.some(f=>inShape(locker,f))){
    const level=tile.h(locker)
    tile.near.box(locker,level,.67,1.27,.57,0x5e6558,T.metal,u,true)
    tile.near.box(locker,level+1.26,.71,.062,.61,steel,T.metal,u,true)
    for(const sign of [-1,1]){
      notice(tile,add(locker,normal(u),.291*sign),u,level+.31,.49,.734,sign,local.words,0xcfc8b4)
    }
    tile.loot(f.id+'/cache',locker,level+.81,'parts','Station locker')
    tile.obstacle(locker,u,.67,.57,level,1.32)
  }
}

