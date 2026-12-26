import {at,basis,hash,normal,random,scale} from './geo.js'
import {militaryVehicle} from './military-vehicles.js'
import {T} from './mesh.js'
import {installMachine} from './underworld-machinery.js'

const steel=0x48524f,shadow=0x242e2c,clay=0xab593b,ochre=0xe7ac3d
const cream=0xded7bc,cement=0xaaa997,armour=0x565d50,oxide=0xad4231
const pair=[-1,1]

// All fixtures on a hardstand use its floor datum. Give occupied crates,
// shelving and the wall returns real cover in the same coordinate frame.
function store(tile,p,y,u,code){
  const {base:m,near:n}=tile,q=basis(p,u),v=normal(u)
  const point=(x,z,h)=>at(q(x,z),y+h)
  function box(x,z,h,w,d,t,c,tex=T.metal,batch=m){
    batch.box(q(x,z),y+h,w,t,d,c,tex,u,h>0)
  }
  const detail=(x,z,h,w,d,t,c,tex)=>box(x,z,h,w,d,t,c,tex,n)
  const block=(x,z,w,d,h,c,t=T.metal)=>{
    box(x,z,-.035,w,d,h+.035,c,t)
    tile.obstacle(q(x,z),u,w,d,y,h)
  }
  const beam=(batch,a,b,r,c=steel,sides=5)=>batch.beam(point(...a),point(...b),r,c,T.metal,sides)
  function bar(x,z,h,w,colour=0xe4f5fa){
    box(x,z,h,w+.24,.44,.178,shadow)
    box(x,z,h-.06,w,.28,.071,colour,T.light)
    for(const s of pair)detail(x+s*w*.412,z,h-.074,.042,.322,.086,steel)
    tile.lights.push({kind:'strip',p:q(x,z),y:y+h-.1,ink:colour})
  }
  function warning(x,z,h,w){
    m.panel(q(x,z),u,y+h,w,.33,shadow,T.enamel)
    for(let a=x-w/2+.03;a<x+w/2-.37;a+=.45)
      n.quad(point(a,z+.008,h),point(a+.2,z+.008,h),point(a+.36,z+.008,h+.33),point(a+.16,z+.008,h+.33),ochre,T.enamel)
  }
  function machine(x,z,axis,zone,i){
    installMachine(tile,{id:tile.key+'/'+code,depth:0,type:'military'},q(x,z),y,axis,zone,i)
    const [w,d,h]=zone==='watch'?[8.4,1.01,4.16]:
      zone==='servers'?[4.73,3.16,4.4]:zone==='bunk'?[3.17,1.25,2.04]:[3.2,1.44,2.4]
    tile.obstacle(q(x,z),axis,w,d,y,h)
  }
  return {m,n,q,u,v,y,point,box,detail,block,bar,beam,warning,machine}
}

// Ribbed open-front aircraft shelter. Separate inner steel and outer skin
// allow the trusswork and the skylight band to read from either entrance.
export function fieldHangar(tile,p,y,u,code){
  const k=store(tile,p,y,u,code),{m,n,q,v,point,box,detail,block,bar,beam,warning,machine}=k
  const ribs=20,back=-13,front=9,metal=code==='04'?0x7b8277:0x969589
  const vertex=(i,z,r=0)=>{
    const angle=i*Math.PI/ribs
    return [-(14-r)*Math.cos(angle),z,2.8+(9.3-r)*Math.sin(angle)]
  }
  const arc=(i,z,r)=>point(...vertex(i,z,r))
  for(let i=0;i<ribs;i++){
    const panel=scale(metal,i%3===0?.93:1)
    m.quad(arc(i,front,0),arc(i+1,front,0),arc(i+1,back,0),arc(i,back,0),panel,T.seam,1.8,5.5)
    m.quad(arc(i,back,.18),arc(i+1,back,.18),arc(i+1,front,.18),arc(i,front,.18),0x626b68,T.seam,1.8,5.5)
    for(const z of [back,front]){
      const shade=z===front?0xbcb8a2:steel
      m.quad(arc(i,z),arc(i+1,z),arc(i+1,z,.52),arc(i,z,.52),shade,T.metal)
      beam(n,vertex(i,z,.55),vertex(i+1,z,.55),.082,shadow,4)
    }
    // Transom panels stop above the two-way freight opening.
    const a=vertex(i,back,.16),b=vertex(i+1,back,.16)
    const edge=x=>Math.abs(x)<6.5?5.1:2.75
    m.quad(point(a[0],back,edge(a[0])),point(b[0],back,edge(b[0])),point(...b),point(...a),
      i%6===0?0x888d82:0x777f76,T.seam,1,2)
    beam(m,vertex(i,back,.35),vertex(i,front,.35),.076,steel,4)
    if(i%2===0)beam(n,vertex(i,back,-.045),vertex(i,front,-.045),.055,0xb7b6a5,4)
    for(let j=0;j<=4;j++){
      const z=back+j*5.5
      beam(m,vertex(i,z,.28),vertex(i+1,z,.28),.125,shadow,4)
      beam(m,vertex(i,z,.94),vertex(i+1,z,.94),.095,steel,4)
      beam(m,vertex(i,z,i%2?.29:.93),vertex(i+1,z,i%2?.93:.29),.063,steel,4)
      beam(n,vertex(i,z,.27),vertex(i,z,.96),.048,0x78857c,4)
    }
  }
  for(const s of pair){
    block(13.69*s,-2,.62,22,2.88,0x928e7f,T.precast)
    block(8.92*s,-12.85,9.21,.3,2.88,armour,T.seam)
    box(s*13.62,-2,.78,.78,22.12,.24,clay,T.enamel)
    for(let j=0;j<=4;j++){
      const z=back+j*5.5
      block(13.16*s,z,.39,.37,2.97,steel)
      detail(12.97*s,z,.11,.18,.54,.47,ochre,T.enamel)
    }
    box(s*7.06,-12.69,2.75,5.52,.32,2.41,0x757e75,T.seam)
    tile.solid(q(s*4.3,-12.79),q(s*9.86,-12.79),y+2.7,2.43,null,.16)
    for(const z of [-10,-3,4])detail(s*13.34,z,1.15,.17,.46,.78,0x414742,T.louver)
    for(const z of [-7.5,3.5]){
      const x=s*5.6
      for(const o of pair)beam(n,[x+o,z,10.16],[x+o,z,9.16],.025,steel)
      bar(x,z,8.98,2.8)
    }
    for(const z of [-6,1.8,6.7])box(s*6.33,z,.012,.139,3.6,.008,cream,T.mark)
    // Cast-in guides and toe boards for parked carriers.
    for(const z of [-10,7.9]){
      block(10*s,z,4,.42,.49,cement,T.precast)
      warning(10*s,z+.217,.109,3.8)
    }
    const x=s*3.95
    for(const z of [-13.36,9.92]){
      m.pole(q(x,z),y,1.05,.114,ochre,T.enamel,8)
      for(const h of [.38,.74])n.pole(q(x,z),y+h,.124,.123,shadow,T.metal,8)
      tile.solid(q(x,z),q(x,z),y,1.07,null,.12)
    }
  }
  box(0,-12.78,5.01,10,.53,.68,steel)
  box(0,8.36,8.34,12,.31,.36,shadow)
  for(const s of pair)beam(m,[5.96*s,8.36,8.44],[5.96*s,8.36,10.46],.082)
  box(0,8.5,7.65,5.78,.25,1.2,armour)
  tile.label(q(0,8.632),u,y+7.74,5.52,.98,'BAY  /  '+code,armour,1,{ink:cream})
  for(const s of pair)bar(s*4.02,8.36,8.21,1.93,0xffdea7)
  // Both cabs face the centre aisle. The player can turn straight
  // through the arch without backing into the guides or the armoury.
  for(const s of pair)militaryVehicle(tile,q(s*9.5,-5.69),y,[-s*u[0],-s*u[1]],'carrier')
  machine(9.5,2.63,v,'ordnance',1)
  // A repair bench and spare casings leave the central lane open.
  machine(-10.14,2.63,v,'servers',0)
  for(const x of [-5.4,5.4]){
    detail(x,-2,.02,.096,17,.009,ochre,T.mark)
    for(let i=-4;i<=4;i++)detail(x,2*i,.032,.35,.075,.009,ochre,T.mark)
  }
}

// Twin blast leaves sit open in their runners. A side escape behind the
// bunks keeps the cache from becoming a dead end during a pursuit.
export function commandVault(tile,p,y,u,code){
  const {m,n,q,v,point,box,detail,block,bar,beam,warning,machine}=store(tile,p,y,u,code)
  const rear=u.map(x=>-x),sun=0xffd994,slate=0x626965
  const rand=random(hash(tile.key+'/headwall',tile.seed))
  block(0,-10.85,21.56,1.2,5.63,cement,T.precast)
  box(0,-1.37,5.32,22.12,20.26,1.18,cement,T.precast)
  tile.obstacle(q(0,-1.37),u,22.59,20.64,y+5.32,1.41)
  tile.obstacle(q(0,7.63),u,18.69,3.2,y+5.22,2.19)
  box(0,-1.37,6.49,22.59,20.64,.24,slate,T.slab)
  box(0,7.63,5.22,18.3,2.84,1.99,0x9e9d8f,T.precast)
  box(0,7.63,7.19,18.69,3.2,.22,0x797d72,T.concrete)
  block(10.31,-1.54,1.12,17.8,5.63,cement,T.precast)
  block(-10.31,-8.68,1.12,3.63,5.63,cement,T.precast)
  block(-10.31,1.33,1.12,12.02,5.63,cement,T.precast)
  box(-10.31,-5.77,2.79,1.12,2.22,2.53,cement,T.precast)
  tile.solid(q(-10.31,-6.91),q(-10.31,-4.63),y+2.78,2.58,null,.56)
  m.panel(q(-10.89,-5.78),v,y+2.81,2.2,.36,oxide,T.enamel)
  // Render both faces of an angled concrete wing, including the darker
  // coping. Horizontally tapered cheeks leave a wide, readable silhouette.
  for(const s of pair){
    const toe=x=>s*x
    const outer=h=>toe(14.63-h*.49),inside=h=>toe(8.64-h*.09)
    const top=6.79
    const corner=(side,h,z)=>point(side(h),z,h)
    for(const z of [8.92,4.41]){
      const a=corner(inside,0,z),b=corner(outer,0,z),c=corner(outer,top,z),d=corner(inside,top,z)
      m.quad(...(s*(z-6)>0?[a,b,c,d]:[b,a,d,c]),0x97978b,T.precast,1.94,2.23)
    }
    for(const side of [outer,inside]){
      const a=corner(side,0,8.92),b=corner(side,0,4.41),c=corner(side,top,4.41),d=corner(side,top,8.92)
      m.quad(...((s>0)===(side===outer)?[a,b,c,d]:[b,a,d,c]),0x848577,T.precast,1.39,2.23)
    }
    m.quad(corner(inside,top,8.92),corner(outer,top,8.92),corner(outer,top,4.41),corner(inside,top,4.41),slate,T.slab,1.25,1.5,[0,1,0])
    // Register a filled footprint so spawn and save recovery also
    // reject a point entirely inside the concrete shell.
    tile.obstacle(q(toe(11.3),6.67),u,5.6,4.34,y,top)
    block(s*8.97,6.36,2.34,2.33,5.34,cement,T.precast)
    // Track recess, split doors, hinges and survey numbers painted onto
    // the leaves. The cold centre of the room is visible between them.
    block(s*5.39,6.56,5.7,.85,5.26,shadow)
    box(s*5.39,7.04,.12,5.38,.24,4.95,slate,T.seam)
    for(const dx of [-2.51,2.51])box(s*5.39+dx,7.205,.06,.15,.18,5.07,steel)
    for(const h of [.44,4.74])box(s*5.39,7.22,h,5.16,.21,.14,steel)
    for(const h of [1.11,2.59,4.13]){
      box(s*7.91,7.45,h,.65,.38,.29,shadow)
      n.pole(q(s*7.84,7.64),y+h-.07,.43,.092,0x838076,T.metal,7)
      detail(s*3.16,7.21,h,.49,.22,.14,steel)
    }
    // A broken stencil rather than a floating sign. Leave the narrow
    // gap at the top and bottom of each figure.
    for(const offset of pair){
      m.panel(q(s*5.39+offset*.71,7.18),u,y+1.69,.31,1.95,oxide,T.enamel)
      for(const h of [1.42,3.65])m.panel(q(s*5.39+offset*.394,7.18),u,y+h,.64,.29,oxide,T.enamel)
    }
    warning(s*5.39,7.173,.66,4.6)
    for(let i=0;i<9;i++){
      const x=s*rand(3.46,7.6)
      n.panel(q(x,7.172),u,y+rand(.94,1.06),rand(.02,.12),rand(.24,1.6),0x4c5148,T.rust)
    }
    tile.label(q(s*10.4,8.933),u,y+2.03,2.81,.71,s>0?'RESERVE':'RESTRICTED',
      s>0?steel:oxide,1,{ink:cream})
    box(s*9.42,8.97,1.04,.41,.13,.59,steel)
    detail(s*9.42,9.049,1.39,.29,.03,.14,s>0?0x9fdebf:0xff6334,T.light)
    for(let j=0;j<5;j++)detail(s*9.42,9.049,1.11+j*.05,.29,.026,.027,shadow)
    box(s*4.64,9.09,5.75,3.03,.21,.89,shadow)
    box(s*4.64,9.21,5.82,2.85,.082,.74,slate,T.louver)
    for(let i=0;i<2;i++)box(s*(4.74+i*1.78),4.81,6.68,1.4,2.66,1.05,slate,T.louver)
    box(s*5.64,4.81,7.69,3.66,2.83,.14,steel)
    // External extraction duct and roof grille.
    m.pole(q(s*8.4,-7.9),y+6.63,1.22,.46,steel,T.metal,12)
    n.pole(q(s*8.4,-7.9),y+7.68,.58,.413,shadow,T.louver,12)
    m.pole(q(s*8.4,-7.9),y+8.23,.16,.62,slate,T.metal,12)
    for(const z of [7.39,-2.71,-9.61]){
      box(s*5.52,z,5.01,6.79,.43,.31,steel)
      if(z!==7.39)bar(s*5.52,z,4.89,2.7)
    }
    // A protected overhead pipe run with collars, valves and downpipes.
    const x=8.36*s
    beam(m,[x,-9.86,4.5],[x,5.39,4.5],.23,slate,10)
    for(let i=-3;i<=2;i++){
      beam(n,[x,i*2.45-.1,4.5],[x,i*2.45+.1,4.5],.272,steel,10)
      detail(x,2.45*i,4.72,.091,.092,.69,steel)
    }
    for(const z of [-1.08,3.42])machine(8.45*s,z,v,'bunk',s>0?1:0)
    machine(s*6.8,-8.55,rear,s>0?'servers':'ordnance',s>0?0:1)
    for(let j=-4;j<=3;j++){
      const z=j*1.78
      detail(s*2.58,z,.013,.127,1.47,.004,ochre,T.mark)
    }
    for(const x of [3.53,7.3]){
      m.pole(q(s*x,9.76),y,1.17,.154,steel,T.metal,9)
      for(const h of [.41,.88])n.pole(q(s*x,9.76),y+h,.24,.163,ochre,T.enamel,9)
      tile.solid(q(s*x,9.76),q(s*x,9.76),y,1.18,null,.16)
    }
  }
  box(0,7.41,4.93,16.35,.83,.35,steel)
  tile.solid(q(-8,7.42),q(8,7.42),y+4.91,2.42,null,.42)
  bar(0,7.81,4.87,3.82,sun)
  box(0,9.08,5.58,5.26,.12,1.05,shadow)
  tile.label(q(0,9.15),u,y+5.68,5.09,.85,'COMMAND   /   '+code,steel,1,{ink:cream,glow:true})
  machine(0,-9.57,rear,'watch',0)
  for(const z of [-6.27,-1.6,3.18]){
    box(0,z,5.12,7.92,.39,.24,steel)
    bar(0,z,4.99,3.12)
  }
  // Floor chevrons lead up to the single sealed command reserve.
  for(const s of pair)for(const z of [-5.34,-4.81]){
    const edge=x=>point(x*s,z+Math.abs(x)*.43,.021)
    n.quad(edge(0),edge(1.41),point(s*1.41,z+.82,.021),point(0,z+.213,.021),ochre,T.mark,1,1,[0,1,0])
  }
}

// The lift fits between the right-hand bunks and the server cabinets.
// Its real call panel and the upper landing remain on the concrete pad.
export function commandLift(tile,f,p,y,u){
  const v=normal(u),q=basis(p,u),m=tile.base,n=tile.near,z=-4.786
  const coal=0x20292b,steel=0x57696a,teal=0x226c6b,cyan=0xa7fbef,amber=0xf5b944
  const box=(x,b,h,w,t,d,c,tex=T.metal,batch=m)=>batch.box(q(x,z+b),y+h,w,t,d,c,tex,u,true)
  box(9.64,0,0,.264,4.2,4.018,coal,T.seam)
  for(const s of [-1,1]){
    box(9.473,s*.622,.045,.154,2.83,1.203,steel,T.seam)
    box(9.375,s*.091,.118,.067,2.632,.061,coal)
    box(9.442,s*1.384,.009,.356,3.038,.221,teal)
    box(9.248,s*1.384,.274,.041,2.446,.063,cyan,T.light)
    for(let j=0;j<5;j++)box(9.385,s*.629,.161+j*.07,.036,.032,.866,coal,T.metal,n)
    for(let j=0;j<3;j++)m.flat(q(8.741-j*.781,z+s*1.329),u,y+.017,.582,.09,cyan,T.light)
  }
  box(9.391,0,2.898,.337,.251,3.086,steel)
  box(9.232,0,3.207,.113,.788,3.808,teal)
  tile.label(q(9.164,z),v,y+3.271,3.587,.654,'B-40  /  LIFT  ↓',teal,1,{ink:cyan,glow:true})
  box(9.394,1.732,.882,.344,1.006,.443,coal)
  box(9.209,1.732,1.279,.04,.224,.333,cyan,T.light)
  for(const s of [-1,1])box(9.193,1.732+s*.072,1.012,.037,.087,.081,amber,T.enamel,n)
  for(let i=-6;i<=6;i++)box(9.205,i*.228,2.948,.035,.123,.121,i%2?amber:coal,T.enamel,n)
  // The blade sign is legible from the black reserve and the front door.
  box(7.465,.383,3.742,3.037,.486,.114,teal)
  tile.label(q(7.465,z+.448),u,y+3.775,2.93,.398,'B-40   ›   LIFT',teal,1,{ink:cyan,glow:true})
  for(const x of [6.21,8.72])n.pole(q(x,z+.383),y+4.215,1.102,.032,steel,T.metal,5)
  tile.obstacle(q(9.518,z),u,.599,4.016,y,4.217)
  tile.lights.push({kind:'strip',p:q(8.941,z),y:y+3.29,ink:cyan})
  tile.fixtures.push({id:f.id+'/maze/lift/up',type:'commandLift',p:q(9.124,z+1.732),
    y:y+1.28,name:'Lift  ·  B-40 reserve',landing:q(7.416,z),out:[-u[0],-u[1]]})
}
