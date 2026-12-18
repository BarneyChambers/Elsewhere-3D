import {T} from './mesh.js'
import {roofDeck,terminalCover,terminalPlan} from './terminal-roof.js'
import {add,area,at,basis,centroid,clamp,contains,dist,dot,hash,hits,normal,rect,segDist2,sub,unit} from './geo.js'

const aluminium=0xc3cace,steel=0x59636a,navy=0x1b394e,amber=0xe99c27,glass=0x588490

function door(tile,room,id,p,u,out,store){
  const w=store?1.83:1.42,a=add(p,u,-w/2),b=add(p,u,w/2),y=room.y
  tile.doors.push({id,p,u,out,a,b,y,w,name:room.name,kind:room.type,store})
  tile.solid(a,b,y,2.37,id)
  tile.solid(a,b,y+2.37,room.top-y-2.37)
  for(const foot of [a,b])tile.base.box(foot,y,.13,2.4,.34,steel,T.metal,u)
  tile.base.box(p,y+2.37,w+.1,.12,.34,steel,T.metal,u,true)
}

// An airside opening large enough to roll the aircraft through, a personnel
// door at the service drive, and a clear span curved roof with exposed ribs.
function hangar(tile,f,plan){
  const ps=f.p,p=ps[1],center=centroid(ps)
  if(!tile.owns(center))return
  const u=unit(area(ps)<0?sub(ps[0],ps[2]):sub(ps[2],ps[0]))
  const w=dist(ps[2],ps[0]),d=dist(p,ps[4]),q=basis(p,u)
  const m=tile.base,n=tile.near,y=plan.y+.046,h=clamp(w*.19,6.4,16.8),open=w*.814
  const tone=[0x316476,0x425567,0xa05038,0x51706c][hash(f.id)%4]
  const room={id:f.id,p:ps,box:f.box,y,top:y+h,name:'Hangar '+f.id.split('hangar').at(-1),door:ps[4],u,type:'tools',business:'hangar'}
  tile.rooms.push(room)
  m.flat(center,u,y,w,d,0x9e9d98,T.slab,w/4,d/4)
  door(tile,room,f.id,ps[4],u,normal(u),false)
  for(const s of [-1,1]){
    const x=w*.5*s
    m.wall(q(x,0),q(x,d),y,h,aluminium,T.seam,d/4,h/3)
    m.wall(q(x,d),q(s*.71,d),y,h,aluminium,T.seam,w/8,h/3)
    m.wall(q(x,0),q(open*.5*s,0),y,h,tone,T.seam,w/30,h/3)
    tile.solid(q(x,0),q(x,d),y,h)
    tile.solid(q(x,d),q(s*.71,d),y,h)
    tile.solid(q(x,0),q(open*.5*s,0),y,h)
    for(let i=0;i<=Math.ceil(d/6);i++){
      const z=d*i/Math.ceil(d/6)
      m.box(q(x,z),y,.31,h,.23,tone,T.metal,u)
      if(i===0)continue
      const span=d/Math.ceil(d/6)
      const mid=q(x+.016*s,z-span/2),a=normal(u)
      m.panel(mid,a,y+h*.59,span-.3,h*.23,glass,T.curtain,2.12,1.26)
      n.box(q(x*.92,z),y,.24,h,.28,steel,T.metal,u)
    }
    m.box(q(x,0),y,.37,h,.33,tone,T.metal,u)
    m.box(q(s*open/2,0),y,.21,h,.33,steel,T.metal,u)
    m.pole(q(s*open/2,-.38),y,.94,.117,amber,T.metal,6)
    m.pole(q(s*open/2,-.38),y+.61,.15,.122,navy)
    m.flat(q(s*w*.31,d/2),u,y+.009,.13,d,amber)
    for(let j=0;j<3;j++){
      const foot=q(s*w*.414,d-1.48-1.66*j),c=j===2?0x90392a:steel
      n.box(foot,y,1.52,1.06,1.18,c,T.metal,u)
      n.box(foot,y+1.06,1.6,.078,1.21,aluminium,T.metal,u)
      for(let k=1;k<=4;k++)n.box(add(foot,u,-s*.769),y+k*.2,.03,.05,.72,aluminium,T.metal,u)
      tile.obstacle(foot,u,1.52,1.18,y,1.14)
      if(j===2)tile.loot(f.id+'/chest/'+s,add(foot,u,-s*.73),y+1,'tools','Tool chest',room.id)
    }
  }
  m.box(ps[4],y+2.37,1.45,h-2.37,.16,aluminium,T.seam,u)
  const steps=12,rise=Math.min(h*.48,w*.09)
  room.roof={shape:'hangar',p,w,steps,rise}
  const arch=x=>y+h+rise*(1-(2*x/w)**2)
  for(let j=0;j<steps;j++){
    const a=w*(j/steps-.5),b=a+w/steps,ha=arch(a),hb=arch(b)
    m.quad(at(q(a,-.84),ha),at(q(b,-.84),hb),at(q(b,d+.65),hb),at(q(a,d+.65),ha),tone,T.seam,w/steps/4,d/4)
    for(const z of [0,d]){
      m.quad(at(q(a,z),y+h-.16),at(q(b,z),y+h-.16),at(q(b,z),hb),at(q(a,z),ha),aluminium,T.seam,w/steps/4,1)
      m.beam(at(q(a,z),ha),at(q(b,z),hb),.148,steel,T.metal,5)
    }
    for(let k=0;k<4;k++){
      const z=(k+.2)*d/4
      n.beam(at(q(a,z),ha-.16),at(q(b,z),hb-.16),.089,steel,T.metal,4)
    }
  }
  const high=h-.32
  m.box(p,y+high,w,.49,.5,steel,T.metal,u,true)
  tile.solid(q(-open/2,0),q(open/2,0),y+high,h*.55)
  tile.label(q(0,-.27),u,y+h-.28,Math.min(w*.49,13),1.21,
    plan.zone.tags.ref+'  ·  '+room.name.toUpperCase(),navy,-1)
  for(const x of [-.35,0,.35])n.box(q(w*x,d*.5),y+h-.37,.22,.11,d*.83,0xffebc6,T.light,u,true)
}

function seating(tile,room,p,u,ref){
  const q=basis(p,u),m=tile.near,y=room.y
  for(const s of [-1,1]){
    const x=s*4.3
    m.box(q(x,0),y+.29,3.78,.13,.28,steel,T.metal,u)
    for(let i=-2;i<=2;i++){
      const a=x+i*.76
      m.box(q(a,0),y+.42,.71,.12,.59,navy,T.metal,u)
      m.box(q(a,-.27),y+.51,.71,.55,.12,navy,T.metal,u)
      m.box(q(a+.365,0),y+.42,.048,.29,.47,steel,T.metal,u)
    }
    for(const k of [-1,1])m.box(q(x+k*1.28,0),y,.12,.31,.56,steel,T.metal,u)
    tile.obstacle(q(x,0),u,3.84,.64,y,1.06)
    const bag=q(x+.92,.72)
    m.box(bag,y,.53,.71,.31,s===1?0xa55736:0x466260,T.cloth,u)
    m.box(bag,y+.71,.26,.071,.06,0x272d2f,T.metal,u)
    tile.loot(room.id+'/luggage/'+ref+'/'+s,bag,y+.53,'bag','Abandoned luggage',room.id)
  }
}

function checkIn(tile,room,p,u,ref){
  const q=basis(p,u),m=tile.base,n=tile.near,y=room.y
  for(const s of [-1,1]){
    const x=5.6*s
    m.box(q(x,0),y,4.4,1,.91,navy,T.metal,u)
    m.box(q(x,0),y+1,4.6,.116,1.04,0xd6d9d5,T.metal,u)
    tile.obstacle(q(x,0),u,4.4,.96,y,1.12)
    m.box(q(x,0),y+2.15,4.28,.78,.19,navy,T.metal,u,true)
    for(const sign of [-1,1]){
      m.box(q(x+sign*1.84,0),y+1,.071,1.42,.07,aluminium,T.metal,u)
      const desk=q(x+sign,0)
      n.box(desk,y+1.07,.13,.34,.08,steel,T.metal,u)
      n.box(desk,y+1.26,.53,.37,.069,0x171e24,T.metal,u)
      tile.label(q(x,-sign*.104),u,y+2.22,3.82,.63,'CHECK-IN  '+ref,navy,-sign)
    }
    tile.loot(room.id+'/desk/'+ref+'/'+s,q(x,0),y+1.02,'parts','Check-in desk',room.id)
  }
}

function terminalDoor(tile,room,e,u,p,out){
  const m=tile.base,y=room.y,ref=e.gate?.tags.ref,main=!ref
  const w=main?17:6.4,height=room.top-y
  if(tile.owns(p)){
    door(tile,room,e.gate?.id||room.id,p,u,out,true)
    m.box(p,y+2.37,1.86,height-2.37,.18,steel,T.metal,u)
    const edge=add(p,out,main?4:1.32)
    m.box(edge,y+3.41,w,.38,main?8.7:3,aluminium,T.metal,u,true)
    m.box(add(edge,out,main?4.31:1.42),y+3.47,w,.23,.15,amber,T.metal,u)
    for(const s of [-1,1]){
      const col=add(add(p,u,s*w*.435),out,main?6.94:2.21)
      m.pole(col,y,3.42,.128,steel,T.metal,8)
      tile.solid(col,add(col,u,.03),y,3.42,null,.134)
    }
    const board=add(p,out,main?8.43:2.88)
    tile.label(board,u,y+3.79,main?12:4.5,main?1.82:1.38,main?room.name.toUpperCase():'GATE  '+ref,navy,-1)
    tile.label(add(p,out,-.17),u,y+2.49,4.41,.81,main?'EXIT':'GATE  '+ref,navy,1)
  }
  const pos=add(p,out,main?-9:-5.4)
  if(tile.owns(pos)&&rect(pos,u,17,4).every(pt=>contains(pt,room.p))){
    if(main)checkIn(tile,room,pos,u,'T'+e.ref)
    else seating(tile,room,pos,u,ref)
  }
}

// A major terminal can be over a kilometre long. Emit its shell by facade
// module, and clip its deck/roof to each sector so unloading the central tile
// never makes an entire concourse disappear. Keep a common room and door ID.
function terminal(tile,f,plan,crop){
  if(!hits(tile.box,f.box))return
  const m=tile.base,y=plan.y+.064,levels=+f.tags['building:levels']||1,h=5.4+levels*3.21
  const clipped=crop(f.p,tile.box),ref=f.tags.ref||'1',main=plan.byId.get(f.id+'/door')
  const layout=terminalPlan(f),{ring,axis}=layout
  const room={id:f.id,p:f.p,box:f.box,door:main?.p[0],u:axis,type:'parts',name:'Terminal '+ref+'  ·  '+plan.zone.tags.ref,y,top:y+h,store:true,business:'terminal'}
  if(clipped.length>2){
    room.roof={shape:'terminal'}
    tile.rooms.push(room)
    m.poly(clipped,y,0xd7d6c8,T.terrazzo,[],1,axis)
    m.poly(clipped,y+h,roofDeck,T.seam,[],4,axis)
  }
  const doors=[]
  for(const entry of [main,...plan.gates.filter(g=>g.terminalId===f.id)]){
    if(!entry)continue
    const p=entry.p[0]
    let nearest=Infinity,index
    for(let i=0;i<ring.length;i++){
      const a=ring[i],b=ring[(i+1)%ring.length],d=segDist2(p,a,b)
      if(d<nearest&&dist(a,b)>3.7){index=i;nearest=d}
    }
    if(index!==undefined)doors.push({index,p,gate:entry===main?null:entry,ref})
  }
  for(let i=0;i<ring.length;i++){
    const a=ring[i],b=ring[(i+1)%ring.length],u=unit(sub(b,a)),out=[u[1],-u[0]],len=dist(a,b)
    const gates=doors.filter(e=>e.index===i)
    for(const e of gates)e.x=clamp(dot(sub(e.p,a),u),1.6,len-1.6)
    gates.sort((a,b)=>a.x-b.x)
    const q=basis(a,u)
    function wall(start,end){
      if(end<=start)return
      const count=Math.ceil((end-start)/8),w=(end-start)/count
      for(let j=0;j<count;j++){
        const x=start+(j+.5)*w,p=q(x,0)
        if(!tile.owns(p))continue
        const l=q(x-w/2,0),r=q(x+w/2,0)
        tile.solid(l,r,y,h,null,.125)
        m.wall(l,r,y+.48,h-1.42,glass,T.curtain,w/3.2,(h-1.42)/3.1)
        m.box(p,y-.12,w,.61,.4,0xa6aaa4,T.precast,u)
        m.box(p,y+h-.95,w,.98,.88,aluminium,T.metal,u,true)
        m.box(q(x,-.43),y+h-.97,w,.13,.06,amber,T.solid,u,true)
        m.box(l,y,.22,h,.61,steel,T.metal,u)
        if(w>3)m.box(q(x,-.16),y+.45,.092,h-.98,.17,steel,T.metal,u)
        for(let k=1;k<levels;k++)m.box(p,y+3.6*k,w,.34,.36,aluminium,T.metal,u)
        if(j%2===0&&w>4){
          const yoke=q(x,2.9)
          if(contains(yoke,f.p)){
            m.pole(yoke,y,h,.24,aluminium,T.metal,8)
            tile.solid(yoke,add(yoke,u,.026),y,h,null,.246)
            for(const s of [-1,1])m.beam(at(yoke,y+h-3),at(add(yoke,u,s*3.8),y+h),.119,steel,T.metal)
          }
        }
      }
    }
    let last=0
    for(const entry of gates){
      if(entry.x-last<.93)continue
      wall(last,entry.x-.915)
      terminalDoor(tile,room,entry,u,q(entry.x,0),out)
      last=entry.x+.915
    }
    wall(last,len)
  }
  terminalCover(tile,layout,y+h)
}
export function airportBuilding(tile,f,crop){
  const kind=f.tags.aeroway
  if(!f.airportId||!['hangar','terminal'].includes(kind))return false
  const plan=tile.airports?.find(p=>p.zone.id===f.airportId)
  if(!plan)return false
  if(kind==='hangar')hangar(tile,f,plan)
  else terminal(tile,f,plan,crop)
  return true
}
