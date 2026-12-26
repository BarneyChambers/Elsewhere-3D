import {add,at,bounds,dist,hash,hits,lerp,middle,mix,normal,pad,rect,sub,unit} from './geo.js'
import {T,span} from './mesh.js'
import {installMachine} from './underworld-machinery.js'
import {militaryVehicle} from './military-vehicles.js'
import {commandGantry} from './underworld-command.js'
import {buildShelter} from './venues/bunker.js'
import {reserve} from './underworld-reserves.js'
import {stationStyle} from './station-styles.js'
import {serviceSigns} from './underworld-works.js'

export const works={
  bunker:['CIVIL DEFENCE','DORMITORIES','SHELTER',0x397a62],
  lab:['BIOLOGICAL SURVEY','ISOLATION','COLD STORE',0x228696],
  power:['TRACTION POWER','SWITCHGEAR','SUBSTATION',0xd18b23],
  military:['SIGNALS COMMAND','BARRACKS','ORDNANCE',0x766e47],
  depot:['RAIL FREIGHT','GOODS IN','BONDED STORE',0xb55631],
  drain:['FLOOD CONTROL','PUMP HOUSE','FLOODGATE',0x376aba]
}
const iron=0x263335,cream=0xe5dec5,red=0x99372c,yellow=0xe9ac31,slate=0x59605b
const fire=0xff6229,safe=0x17614f
const mouths=x=>[x-1.5,x+1.5]
// Keep the minus sign, number and SI unit together after Arabic lettering.
const metres=(guide,n)=>(guide.lang==='ar'?'\u200e':'')+n+' m'

// The atlas owns both the site and its grade. The interior uses a local
// frame with x forward along the line and z away from the rails.
export function branchFrame(f){
  const branch=f.underworld.branch,{i,side,portals}=branch
  const u=unit(sub(f.p[i],f.p[i-1])),v=normal(u).map(c=>side*c),origin=portals[0]
  const q=(x,z)=>add(add(origin.p,u,x),v,z)
  return {q,u,v,branch,top:origin.y,mid:origin.y-8,low:origin.y-branch.depth}
}

export function buildBranch(tile,f){
  const frame=branchFrame(f),{q,u,v,branch:b,top,mid,low}=frame
  if(!hits(tile.box,pad(bounds([q(-17,4),q(-17,99),q(69,4),q(69,99)]),1)))return
  const m=tile.base,n=tile.near,owns=(x,z)=>tile.owns(q(x,z))
  const guide=stationStyle(tile,f.underworld.id,b.portals[0].p).words.below
  const terms=serviceSigns[guide.lang]
  const [site,,,colour]=works[b.type]
  const [name,section,store]=terms.sites?.[b.type]??works[b.type]
  const clean=b.type==='lab',wet=b.type==='drain',military=b.type==='military'
  const wall=clean?0xb0b4aa:wet?0x737e79:military?0x808684:0x8a8576,finish=clean?T.wallTile:T.precast
  const ink=clean?0xbdecff:wet?0xbaf8e4:military?0xc2e4ff:0xffdda3
  const box=(x,z,y,w,h,d,c,t=T.metal,batch=m)=>batch.box(q(x,z),y,w,h,d,c,t,u,true)
  let serial=0
  function floor(p,structure,clearance,detail){
    const box=bounds(p),id=b.id+'/floor'+serial++
    if(hits(tile.box,box))tile.underground.push({id,box,p,kind:'metro',stacked:true,
      structure,clearance,branch:b.id,code:b.code,datum:top,site,...(military&&{military}),...(b.type==='bunker'&&{bunker:true,...detail})})
  }
  // One sector owns each static element. Floor polygons also reach the
  // other side of a sector seam so that a step never snaps up to daylight.
  function panel(x,z,y,w,h,text,face,c=iron){
    if(!owns(x,z))return
    const across=face==='e'||face==='w',axis=across?v:u
    const side=b.side*(face==='s'||face==='w'?1:-1),p=q(x,z)
    m.box(p,y-.061,w+.12,h+.122,.12,c,T.enamel,axis,true)
    tile.label(add(p,normal(axis),side*.066),axis,y,w,h,text,c,side,{ink:cream,glow:true})
  }
  function lamp(x,z,y,hot=false,axis=u){
    if(!owns(x,z))return
    const p=q(x,z),tone=hot?fire:ink
    m.box(p,y,1.72,.13,.32,iron,T.metal,axis,true)
    m.box(p,y-.052,1.54,.06,.24,tone,T.light,axis,true)
    tile.lights.push({kind:'strip',metro:true,p,y:y-.14,ink:tone,flicker:hot,signal:hot})
  }
  function fence(a,c,y,h,trim=true){
    const p=middle(a,c),len=dist(a,c)
    if(!tile.owns(p)||len<.01||h<.01)return
    const axis=unit(sub(c,a))
    m.box(p,y,len+.01,h,.19,wall,finish,axis,true)
    tile.solid(a,c,y,h,null,.095)
    if(trim){
      m.box(p,y+.04,len,.41,.209,slate,T.metal,axis)
      m.box(p,y+1.27,len,.23,.207,colour,T.enamel,axis)
      n.box(p,y+1.55,len,.027,.208,cream,T.enamel,axis)
      n.box(p,y+h-.27,len,.17,.32,iron,T.metal,axis)
    }
  }
  // Each edge has a sorted list of actual openings in local metres.
  // Where two rooms meet only one of them lays the common wall.
  function room(a,c,d,e,y,h,edges={},detail){
    const x=(a+d)/2,z=(c+e)/2,w=d-a,l=e-c
    floor(rect(q(x,z),u,w+.014,l+.014),{start:y},h,detail)
    if(owns(x,z)){
      box(x,z,y-.18,w,.18,l,wet?0x536361:0x716e62,clean?T.ceramic:T.slab)
      box(x,z,y+h,w,.14,l,0x615e54,T.concrete)
      if(w>7&&l>5){
        for(const i of [a+.78,d-.78])n.flat(q(i,z),v,y+.009,l-.5,.26,iron,T.drain,l/2,1)
        if(wet)box(x,z,y+.012,w-.35,.02,l-.34,0x416369,T.pool,n)
      }
    }
    function edge(point,start,end,gaps){
      if(gaps===true)return
      let p=start
      for(const [left,right,head=3.2] of gaps??[]){
        fence(point(p),point(left),y,h)
        fence(point(left),point(right),y+head,h-head,false)
        p=right
      }
      fence(point(p),point(end),y,h)
    }
    edge(x=>q(x,c),a,d,edges.n)
    edge(x=>q(x,e),a,d,edges.s)
    edge(z=>q(a,z),c,e,edges.w)
    edge(z=>q(d,z),c,e,edges.e)
  }
  function flight(x,start,end,y,bottom,w){
    const a=q(x,start),c=q(x,end),len=Math.abs(end-start),dir=unit(sub(c,a))
    const centre=middle(a,c),across=normal(dir),h=3.2
    floor(rect(centre,u,w+.012,len+.012),{a,b:c,start:y,end:bottom},h)
    if(!tile.owns(centre))return
    span(m,a,c,across,y-.1,bottom-.1,w,.15,slate,T.concrete)
    span(m,a,c,across,y+h+.15,bottom+h+.15,w,.15,slate,T.concrete)
    const steps=Math.round((y-bottom)/.18)
    for(let j=0;j<steps;j++){
      const t=(j+.5)/steps,p=lerp(a,c,t),level=mix(y,bottom,t)
      m.box(p,level-.24,len/steps+.006,.24,w,slate,T.treadPlate,dir)
      if(!(j%4))n.flat(add(p,dir,len/steps*.39),dir,level+.005,.055,w-.22,yellow,T.mark)
    }
    for(const side of [-1,1]){
      const point=(t,r)=>add(lerp(a,c,t),u,(w/2-r)*side)
      const l=point(0,0),r=point(1,0)
      span(m,l,r,across,y+h+.08,bottom+h+.08,.18,h+.24,wall,finish)
      tile.solid(l,r,bottom-.2,h+y-bottom+.3,null,.09)
      for(const [level,offset,tint] of [[.92,.2,red],[2.81,.23,iron],[2.81,.43,colour]]){
        m.beam(at(point(0,offset),y+level),at(point(1,offset),bottom+level),.062,tint,T.metal,6)
      }
      for(const t of [.02,.25,.5,.75,.98]){
        const k=mix(y,bottom,t)+.92
        n.beam(at(point(t,.2),k),at(point(t,0),k),.036,iron,T.metal,5)
      }
    }
    for(const t of [.2,.68])lamp(x,mix(start,end,t),mix(y,bottom,t)+2.96,t>.5)
  }
  function machine(x,z,y,zone,i,flip=false){
    if(!owns(x,z))return
    const p=q(x,z),axis=flip?[-u[0],-u[1]]:u,large=zone==='plant'||zone==='servers'
    installMachine(tile,b,p,y,axis,zone,i,guide.lang)
    tile.obstacle(p,axis,large?5:3.5,large?3.5:1.8,y,large?4.4:2.4)
  }
  function guards(key,y,points){
    for(const [i,[x,z]] of points.entries()){
      if(!owns(x,z))continue
      const id=b.id+'/'+key+i
      tile.spawns.push({id,p:q(x,z),y,metro:b.id,dormant:hash(id)%3!==0,...(military&&{military})})
    }
  }
  function stripe(a,c,y,width=.095,tint=yellow){
    const p=middle(a,c)
    if(tile.owns(p))m.flat(p,unit(sub(c,a)),y+.041,dist(a,c),width,tint,T.mark)
  }
  const kit={...frame,tile,guide,terms,box,room,guards,fence,lamp,panel,flight,machine,stripe,owns,colour,name,section,store}
  const first=tile.solids?.length
  service(kit)
  lowerWorks(kit)
  if(military)commandGantry(kit)
  if(b.type==='bunker')buildShelter(kit)
  if(tile.solids)for(let i=first;i<tile.solids.length;i++)tile.solids[i].branch=b.id
  for(const [slot,x,z,y] of [['aid',-4,34,mid],['supply',49,62,mid],['arsenal',60,27,low],['relic',60,33,low]])
    reserve(tile,b,slot,q(x,z),y,b.side===1?v:v.map(t=>-t),terms.marks)
  // Every site has a different vertical datum. Only the booked amount
  // below this particular bore determines the reserve class.
  if(owns(26,64.78))panel(26,64.78,mid+2.7,3.63,.51,'↓    '+store+'   '+metres(guide,'−'+(top-low)),'n',red)
}

function service(k){
  const {tile,guide,terms,q,u,v,branch:b,mid:y,room,lamp,panel,flight,machine,guards,box,owns,stripe,colour,name,section}=k
  const {base:m,near:n}=tile,front=[],military=b.type==='military',yard=b.type==='depot'||military
  for(const [i,gate] of b.portals.entries()){
    const x=52*i,h=gate.y
    front.push(mouths(x))
    room(x-1.5,4.99,x+1.5,12,h,3.2,{n:true,s:true})
    flight(x,12,32,h,y,3)
    if(owns(x,5)){
      // The missing cable rack, a pair of lamps and a stencilled hatch
      // number distinguish the gap from a track bay in a torch beam.
      box(x,5.14,h+2.44,3.51,.8,1.41,iron,T.louver)
      box(x,4.49,h+2.38,3.45,.1,.19,yellow,T.metal)
      for(const s of [-1,1]){
        box(x+s*1.47,4.89,h-.15,.23,2.68,.83,iron)
        box(x+s*1.47,4.44,h+.42,.2,1.28,.13,colour,T.enamel)
        for(let j=0;j<4;j++)box(x+s*1.47,4.35,h+.47+j*.32,.19,.13,.06,yellow,T.mark,n)
        m.beam(at(q(x+s*1.43,4.4),h+2),at(q(x+s*1.43,4.28),h+2),.102,fire,T.light,9,.102,true)
      }
      for(let i=0;i<7;i++)box(x-.94+i*.32,5.61,h+.009,.16,.016,.61,iron,T.drain,n)
    }
    panel(x,4.33,h+2.56,2.74,.47,guide.rooms.staff+'   /   '+b.code,'n',red)
    panel(x,5.91,h+2.57,2.17,.43,'↑   '+terms.tracks,'s',safe)
    lamp(x,8,h+2.94,true,v)
    stripe(q(x+1.14,5.4),q(x+1.14,12),h)
    guards('mouth'+i+'-',h,[[x-.69,9.3],[x+.7,11.1]])
  }
  const bays=yard?[14,26,38]:b.type==='drain'?[26]:[14,38]
  for(const x of bays){
    const end=b.type==='bunker'?14:yard?22:18
    front.push(mouths(x))
    room(x-5,end,x+5,32,y,3.8,{s:[[x-5,x+5,3.2]]})
    lamp(x,end+4,y+3.57,x===38,v)
    const bunks=military&&x!==26
    if(military)panel(x,32.18,y+3.28,4.17,.38,(bunks?section:terms.radio)+'   /   0'+(bays.indexOf(x)+1),'s',colour)
    for(const i of [-1,1])machine(x+i*2.4,end+1.3,y,bunks?'bunk':'bay',x+i,b.side===1)
    guards('stores'+x+'-',y,[[x+2,end+5],[x-3,29],[x,30]])
  }
  room(-7,32,59,40,y,4.4,{n:front.sort((a,c)=>a[0]-c[0]),s:[[3,7],[45,49]]})
  for(const x of [5,47]){
    room(x-2,40,x+2,48,y,3.2,{n:true,s:true})
    lamp(x,44,y+2.99,x===47,v)
    panel(x,39.8,y+3.34,3.96,.57,section+'    ↓','n',colour)
    panel(x,48.19,y+3.41,3.53,.54,'↑   '+terms.rail,'s',safe)
  }
  panel(26,39.8,y+1.74,7.57,.91,b.code+'     /     '+name,'n')
  for(let x=-4;x<=56;x+=12){
    lamp(x,36,y+4.17,x===20,v)
    if(!owns(x,36))continue
    box(x,36,y+4.16,.24,.24,8,iron)
    for(const z of [33,39]){
      if(z===33&&front.some(([a,c])=>x>=a-.6&&x<=c+.6))continue
      box(x,z,y,.33,4.2,.39,iron)
      box(x,z,y,.57,.52,.57,yellow)
      tile.obstacle(q(x,z),u,.5,.5,y,4.2)
    }
  }
  for(const z of [34.96,37.04])stripe(q(-6,z),q(58,z),y,.08,colour)
  // A bypass between the two portals runs the full length of the old
  // service platform. The narrow-gauge track ends in timber buffer stops.
  for(const z of [35.39,36.61]){
    if(owns(26,z))m.beam(at(q(-6,z),y+.06),at(q(58,z),y+.06),.065,0x998974,T.metal,5)
  }
  for(let x=-6;x<=58;x++)if(owns(x,36))n.flat(q(x,36),v,y+.015,1.87,.19,0x483b34,T.wood)
  for(const x of [-5.86,57.86])if(owns(x,36)){
    box(x,36,y+.66,.25,.38,2.4,red,T.wood)
    for(const z of [35.39,36.61])box(x,z,y,.18,.9,.21,iron)
    tile.obstacle(q(x,36),v,2.4,.33,y,1.04)
  }
  guards('sidings',y,[[2,34],[8,37],[11,34],[16,35],[21,37],[30,34],[32,38],[42,36],[48,34],[54,38],[47,44]])
  const height=7.4
  room(0,48,52,65,y,height,{n:[[3,7],[45,49]],s:[[24,28]]})
  const xs=yard?[11,41]:[13,39]
  for(const [i,x] of xs.entries())for(const [j,z] of [52,61].entries()){
    // Point both carriers down the long aisle. The live chassis alone owns
    // the collision hull, so the marked bay clears when the vehicle moves.
    if(military&&i!==j){
      if(owns(x,z))militaryVehicle(tile,q(x,z),y,i?[-u[0],-u[1]]:u,'carrier')
    }else machine(x,z,y,'plant',i*2+j,(j===0)===(b.side===1))
    for(const d of [-2.2,2.2])stripe(q(x-3.14,z+d),q(x+3.14,z+d),y,.14,colour)
  }
  for(const x of [2,10,18,26,34,42,50]){
    if(!owns(x,56))continue
    box(x,56.5,y+6.73,.25,.66,17,slate,T.metal)
    box(x,56.5,y+6.63,.53,.12,17,iron)
    for(const z of [48.36,64.64]){
      if(x===26&&z>60)continue
      box(x,z,y,.52,6.8,.56,iron)
      box(x,z,y,.69,1.17,.71,colour,T.enamel)
      tile.obstacle(q(x,z),u,.63,.68,y,6.8)
    }
    for(const z of [52.7,60.1]){
      for(const dx of [-.56,.56])m.pole(q(x+dx,z),y+4.36,2.49,.026,iron,T.metal,5)
      lamp(x,z,y+4.34,(x+Math.floor(z)/4)%3===0)
    }
  }
  for(const z of [54,54.64,58.4])if(owns(26,z)){
    m.beam(at(q(0,z),y+6.18),at(q(52,z),y+6.18),.22,z===54?red:colour,T.rust,9)
    for(let x=2;x<=50;x+=8)n.beam(at(q(x-.11,z),y+6.18),at(q(x+.11,z),y+6.18),.29,iron,T.metal,10)
  }
  panel(.19,56.5,y+2.55,9.4,1.38,name,'e',colour)
  panel(51.81,56.5,y+1.84,6.4,1.06,terms.level+'  01    /    '+b.code,'w')
  for(const x of [24.5,27.5])stripe(q(x,49),q(x,65),y,.12)
  guards('works',y,[[4,53],[3,61],[7,54],[9,58],[14,56],[17,60],[21,54],[25,53],[27,59],[28,51],
    [32,62],[34,57],[35,51],[38,56],[45,59],[48,62],[49,56],[47,52]])
}

function lowerWorks(k){
  const {tile,guide,terms,q,u,v,branch:b,low:y,mid,room,lamp,panel,flight,machine,guards,box,owns,stripe,colour,store}=k
  const count=b.depth/8-1,exit=count%2?83:61
  for(let i=0;i<count;i++){
    const reverse=i%2,last=i===count-1,x=reverse?30:26,h=mid-8*(i+1),z=reverse?61:83
    flight(x,reverse?83:65,reverse?65:83,h+8,h,4)
    const left=last?-8:24,right=last?x+2:32
    const openings=last?[[-8,-4],[x-2,x+2]]:[[24,32]]
    room(left,z,right,z+4,h,3.2,{
      n:reverse?last?[[-8,-4]]:[]:openings,
      s:reverse?[[last?x-2:24,right]]:[]
    })
    lamp(x,z+2,h+2.91,!last)
    panel(x,z+(reverse?.19:3.81),h+1.47,3.34,.61,
      'B'+(i+2)+'     /    '+(last?terms.security:'−'+(16+i*8)+' m'),reverse?'s':'n',last?red:iron)
    guards('turn'+i+'-',h,[[x-1,z+1],[x+1,z+3]])
  }
  room(-8,44,-4,exit,y,3.2,{n:true,s:true})
  for(let z=48;z<exit;z+=8)lamp(-6,z,y+2.96,z%16===0,v)
  for(const x of [-5,4,12,20])lamp(x,exit+2,y+2.93,x===12)
  panel(-7.8,exit+2,y+1.54,3.04,.65,terms.security+'     '+b.code,'e',red)
  panel(-6,exit+3.8,y+1.67,3.12,.49,terms.stairs+'    /    '+metres(guide,26),'n',safe)
  for(const z of [exit+.64,exit+3.36])stripe(q(-5,z),q(24,z),y,.09,red)
  guards('patrol',y,[[-6,49],[-5,55],[1,exit+1],[10,exit+2],[18,exit+3]])
  // The return run passes beneath the live service floor. The intake
  // gallery and the security vestibule have two separate approaches.
  room(-14,16,4,44,y,5.6,{s:[[-8,-4]],e:[[18,22],[38,42]]},{planName:'Intake'})
  for(const z of [20,30,40])lamp(-6,z,y+5.31,z===30)
  panel(-6,16.17,y+2.2,9.13,1.23,store+'   /   '+b.code,'s',colour)
  for(const x of [-11,1])machine(x,30,y,'plant',x===1?5:4)
  guards('intake',y,[[-10,41],[-6,37],[1,38],[-7,29],[-6,25],[-10,22],[-3,18],[1,22]])
  const military=b.type==='military',bypass=military||b.type==='bunker'||b.type==='power'
  room(4,18,36,22,y,3.2,{w:true,e:true,s:[[14,18]]})
  room(4,38,36,42,y,3.2,{w:true,e:true,n:bypass?[[24,28]]:[]})
  room(9,22,31,bypass?38:35,y,4.8,{n:[[9,31,3.2]],s:bypass?[[9,31,3.2]]:[]})
  for(const x of [13,27])machine(x,30,y,military?'servers':'plant',x===13?6:7,military&&x===27)
  for(const x of [8,16,24,32]){
    lamp(x,20,y+2.96,x===16)
    lamp(x,40,y+2.96,x===32)
  }
  for(const z of [24,33])lamp(20,z,y+4.55,z===33)
  guards('inner',y,[[5,20],[12,21],[16,25],[19,29],[21,31],[24,34],[30,20],[28,19],
    [7,40],[14,39],[19,41],[28,40],[33,39]])
  for(const z of [20,40]){
    panel(3.83,z,y+3.39,3.67,.5,z===20?'01   /   '+terms.intake:'02   /   '+terms.exhaust,'w',colour)
    panel(36.18,z,y+3.38,3.58,.53,'↑   '+terms.back,'e',safe)
    stripe(q(4,z-.97),q(36,z-.97),y)
    stripe(q(4,z+.97),q(36,z+.97),y)
  }
  room(36,16,47,44,y,5.2,{w:[[18,22],[38,42]],e:[[29.16,30.84,2.35]],
    s:b.type==='bunker'?[[40.66,42.34,2.35]]:[]},{planName:'Security hall'})
  const p=q(47,30),a=q(47,29.16),c=q(47,30.84),id=b.id+'/security'
  const first=tile.solids?.length
  room(47,21,63,39,y,5.2,{w:true},{planName:'Secure store',refuge:id})
  if(tile.owns(p)){
    const doors=tile.metroDoors??=[]
    doors.push({id,p,a,b:c,u:v,out:[-u[0],-u[1]],w:1.68,y,name:b.code+'   SECURITY',kind:'metro',metro:true,store:false})
    tile.solid(a,c,y,2.35,id)
    for(const z of [28.88,31.12]){
      box(47,z,y,.66,2.73,.47,iron)
      for(let j=0;j<5;j++)box(46.65,z,y+.21+j*.46,.06,.17,.46,yellow,T.mark)
    }
    box(47,30,y+2.36,.67,.39,2.64,iron)
  }
  panel(46.78,30,y+2.91,5.83,.77,terms.restricted+'    /    '+b.code,'w',red)
  panel(47.24,30,y+2.91,3.64,.55,'↑    '+guide.exit,'e',safe)
  if(military){
    // Both surveyed sides must face the consoles towards the blast door.
    const axis=v.map(t=>-t*b.side),p=q(62.4,30)
    if(tile.owns(p)){
      installMachine(tile,b,p,y,axis,'watch',0,guide.lang)
      tile.obstacle(p,axis,8.4,.96,y,4.16)
    }
    panel(62.57,30,y+4.25,7.86,.66,store+'    /    '+b.code,'w',colour)
    lamp(60.91,30,y+4.94,false,v)
  }else panel(62.82,30,y+2.42,9.56,1.14,store+'    /    '+b.code,'w',colour)
  for(const z of [20,30,40])lamp(41.5,z,y+4.97,z===30,v)
  for(const z of [24,36])for(const x of [51,56,60]){
    machine(x,z,y,military?x===51?'bunk':'ordnance':'bay',x+(z===24?0:3),(z===24)===(b.side===1))
    lamp(x,z+(z===24?2.34:-2.34),y+4.94,x===51,v)
  }
  for(const z of [27,33]){
    for(const t of [-1,1])stripe(q(58,z+t),q(61.5,z+t),y,.19)
    if(!military&&owns(62.3,z))box(62.3,z,y,.77,2.1,2.4,slate,T.louver)
  }
  if(b.type==='bunker'&&tile.solids)for(let i=first;i<tile.solids.length;i++)tile.solids[i].refuge=id
  guards('watch',y,[[39,18],[40,23],[43,26],[38,28],[41,33],[43,37],[39,41],[44,42]])
  guards('detail',y,[[49,28],[50,32],[54,30],[55,27],[56,34],[58,32],[60,30]])
  if(b.depth>=32)guards('red',y,[[49,26],[50,34],[52,28],[53,32],[57,28],[58,30]])
  if(b.depth===40)guards('black',y,[[40,26],[44,24],[45,31],[43,33],[44,39],[39,36],[51,30],[56,32]])
}
