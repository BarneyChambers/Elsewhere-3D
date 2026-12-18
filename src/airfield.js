import {fieldPlan} from './airfield-plan.js'
import {airframes} from './airframes.js'
import {T} from './mesh.js'
import {add,at,basis,centroid,contains,dist,hits,lerp,normal,pad,segDist2,segments,sub,unit,width} from './geo.js'

const trim=0xe2e3df,steel=0x525d66,glass=0x43798c,orange=0xe89624,blue=0x174561

function edgeLamp(tile,p,y,c){
  if(!tile.owns(p))return
  tile.base.box(p,y+.044,.37,.126,.37,c,T.light)
  tile.near.box(p,y,.44,.062,.44,steel,T.metal)
}

function runway(tile,f,y){
  const a=f.p[0],b=f.p.at(-1),u=unit(sub(b,a)),v=normal(u),len=dist(a,b),w=width(f.tags),q=basis(a,u)
  const count=Math.ceil(len/29)
  for(let i=0;i<=count;i++){
    const x=len*i/count
    for(const s of [-1,1])edgeLamp(tile,q(x,s*(w*.5+.68)),y,i<3||i>count-3?0xffbb4a:0xfff7dd)
  }
  for(const end of [0,len]){
    for(let i=-4;i<=4;i++)edgeLamp(tile,q(end,i*w*.112),y,0x56ff9e)
    const p=q(end===0?9:end-9,w*.5+4)
    if(!tile.owns(p))continue
    const ref=f.tags.ref?.split('/')[end===0?0:1]
    tile.base.box(p,y+.23,2.56,.94,.23,0x9b3629,T.metal,v,true)
    tile.label(add(p,u,.126),v,y+.3,2.44,.8,ref,0x9b3629,-1)
    tile.label(add(p,u,-.126),v,y+.3,2.44,.8,ref,0x9b3629,1)
    for(const s of [-1,1])tile.base.pole(add(p,v,s*.89),y,.24,.05,steel)
  }
}

function taxi(tile,f,plan){
  const {y}=plan,w=width(f.tags)
  segments(f,pad(tile.box,w),(a,b,u,v,start,end,len)=>{
    const count=Math.ceil(len/26)
    for(let i=0;i<count;i++){
      const x=(i+.5)*len/count
      if(x<start||x>end)continue
      for(const s of [-1,1]){
        const p=add(add(a,u,x),v,s*(w*.5+.32))
        if(plan.runways.some(r=>segDist2(p,r.p[0],r.p.at(-1))<(width(r.tags)*.5+1)**2))continue
        edgeLamp(tile,p,y,0x4195fa)
      }
    }
    for(const sign of [-1,1]){
      const p=sign<0?a:b
      const r=plan.runways.find(r=>r.p.some(t=>dist(t,p)<.2))
      if(!r)continue
      const x=add(add(p,u,-sign*(width(r.tags)*.5+5.64)),v,-sign*(w*.5+1.94))
      if(!tile.owns(x))continue
      tile.base.box(x,y+.165,3.76,.679,.19,steel,T.metal,v,true)
      tile.label(add(x,u,-sign*.104),v,y+.19,3.68,.62,f.tags.ref+'    '+r.tags.ref,0xab362c,sign)
      for(const side of [-1,1])tile.base.pole(add(x,v,side*1.43),y,.25,.054,steel)
    }
  })
}

// The terminal, two fixed pivots and the labelled head are atlas geometry.
// Only the telescopic sleeve adapts to the actual nose-in aircraft.
export function boardingBridge(tile,{gate,plane,outward:u,boarding}){
  if(boarding?.boardingPath!=='bridge')return
  const [wall,first,last]=boarding.p
  const m=tile.base,dim=airframes[plane.type],y=plane.y
  if(!tile.owns(lerp(first,last,.5)))return
  const h=Math.max(4.01,dim.axis+.5)
  function span(a,b,outer){
    const axis=unit(sub(b,a)),w=dist(a,b),p=lerp(a,b,.5)
    m.box(p,y+h-1.57,w,.5,outer+.29,steel,T.metal,axis,true)
    m.box(p,y+h-1.08,w,2.33,outer,glass,T.curtain,axis)
    m.box(p,y+h+1.24,w,.24,outer+.23,trim,T.metal,axis)
    for(let j=0;j<=w;j+=2.37){
      m.box(add(a,axis,j),y+h-1.25,.11,2.63,outer+.13,trim,T.metal,axis)
    }
    tile.solid(a,b,y+h-1.55,3.1,null,(outer+.41)/2)
  }
  m.box(lerp(wall,first,.5),y+h-1.37,dist(wall,first)+.08,2.77,3.61,trim,T.metal,u,true)
  tile.solid(wall,first,y+h-1.37,2.77,null,1.81)
  span(first,last,3.41)
  for(const pt of [first,last]){
    m.pole(pt,y+h-1.52,3.12,2.26,trim,T.metal,10)
    m.pole(pt,y+h+1.59,.21,2.31,blue,T.metal,10)
    m.pole(pt,y,h-1.5,.37,steel,T.metal,7)
    tile.solid(pt,add(pt,u,.03),y,h-1.5,null,.38)
  }
  if(plane.route?.pushback){
    const dock=add(add(plane.p,u,-dim.length*.33),normal(u),-dim.body*.5-2.58)
    span(last,dock,3.05)
    const portal=add(dock,normal(u),2.22)
    m.box(dock,y+h-1.36,2.16,2.96,4.18,trim,T.metal,u)
    m.box(portal,y+h-1.32,1.91,2.86,.52,steel,T.metal,u)
    m.box(portal,y+h-1.12,1.59,2.29,.59,blue,T.solid,u)
  }
  tile.label(add(last,normal(u),-2.31),u,y+h-.58,2.51,1.09,gate.tags.ref,blue,-1)
}

function tractor(tile,p,u,y,key,count){
  if(!tile.owns(p))return
  const q=basis(p,u),m=tile.base,n=tile.near
  m.box(p,y+.22,2.98,.72,1.41,orange,T.metal,u,true)
  m.box(q(.44,0),y+.93,1.28,1.17,1.39,glass,T.glass,u)
  m.box(q(.44,0),y+2.1,1.43,.11,1.51,trim,T.metal,u,true)
  n.pole(q(.56,.41),y+2.22,.17,.083,0xffb539,T.light,6)
  for(const s of [-1,1]){
    m.box(q(.44+s*.61,0),y+.94,.082,1.16,1.42,trim,T.metal,u)
    n.box(q(1.51,s*.46),y+.65,.065,.18,.27,0xfcefcd,T.light,u)
  }
  tile.obstacle(p,u,3,1.48,y,2.17)
  for(let j=0;j<=count;j++){
    const x=-3.4*j
    if(j){
      m.box(q(x,0),y+.36,2.78,.23,1.62,steel,T.metal,u,true)
      m.box(q(x,0),y+.59,2.59,1.23,1.54,trim,T.seam,u)
      m.box(q(x,0),y+.85,2.63,.72,1.56,blue,T.metal,u)
      m.box(q(x,0),y+1.82,2.77,.07,1.63,trim,T.metal,u)
      m.box(q(x+1.71,0),y+.33,.91,.091,.12,steel,T.metal,u)
      tile.obstacle(q(x,0),u,2.83,1.62,y,1.86)
      if(j===1)tile.loot(key+'/bags',q(x,-.77),y+1,'bag','Luggage cart')
    }
    for(const s of [-1,1])for(const t of [-1,1]){
      const a=q(x+s*.97,t*.7)
      m.beam(at(a,y+.324),at(q(x+s*.97,t*.84),y+.324),.324,0x202027,T.solid,8,.324,true)
      n.beam(at(a,y+.324),at(q(x+s*.97,t*.86),y+.324),.174,trim,T.metal,6,.174,true)
    }
  }
}

function watch(tile,plan){
  const f=plan.terminals[0]||plan.byId.get(plan.zone.id+'/office')
  if(!f)return
  const tower=plan.zone.aviation.control==='towered',p=centroid(f.p)
  if(!tile.owns(p)||!contains(p,f.p))return
  const m=tile.base,y=plan.y+(plan.terminals.length?5.41+3.21*Number(f.tags['building:levels']||1):3.6)
  const height=tower?23:5,r=tower?3.1:.084
  m.pole(p,y,height,r,0x9ba7ac,T.metal,10,r*.87)
  let h=y+height
  if(tower){
    m.pole(p,h-1,2,4.39,trim,T.metal,10,6.9)
    m.pole(p,h+1,.77,7.22,blue,T.metal,10)
    m.pole(p,h+1.77,3.94,5.46,glass,T.glass,10,6.3)
    m.pole(p,h+5.71,.68,6.96,trim,T.metal,10)
    m.pole(p,h+6.39,.82,6.68,steel,T.metal,10,4.7)
    const point=i=>[p[0]+Math.cos(i*Math.PI/5)*5.46,p[1]+Math.sin(i*Math.PI/5)*5.46]
    for(let i=0;i<10;i++){
      const pt=point(i)
      m.beam(at(pt,h+1.77),at(lerp(p,pt,1.155),h+5.79),.116,steel,T.metal)
      m.pole(lerp(p,pt,.65),h+6.72,3.51+(i%3)*1.6,.085,steel,T.metal)
    }
    h+=7
  }
  for(let i=0;i<6;i++)m.pole(p,h+i*.73,.73,tower?.27:.088,i%2?0xff583f:trim,T.metal,6)
  m.pole(p,h+4.38,.28,.21,0xff472d,T.red,6)
}

function windsock(tile,plan){
  const f=plan.runways[0]
  if(!f)return
  const a=f.p[0],b=f.p.at(-1),u=unit(sub(b,a)),v=normal(u)
  const p=add(lerp(a,b,.32),v,-width(f.tags)*.5-14)
  if(!tile.owns(p))return
  const m=tile.base,y=tile.h(p)
  m.pole(p,y,.22,.94,0xb7afa4,T.concrete)
  for(let j=0;j<8;j++)m.pole(p,y+j*.92,.92,.082,j%2?0xec5335:trim,T.metal,6)
  tile.solid(p,add(p,u,.04),y,7.36,null,.083)
  ;(tile.socks??=[]).push({p,y:y+7.38})
}

export function airfield(tile){
  for(const zone of tile.fs){
    if(zone.tags.aeroway!=='aerodrome'||!zone.aviation?.runways||zone.aviation.status==='disused')continue
    const plan=fieldPlan(tile.world,zone)
    if(!plan)continue
    ;(tile.airports??=[]).push(plan)
    for(const plane of plan.planes)if(tile.owns(plane.p))(tile.planes??=[]).push(plane)
    if(zone.aviation.surface==='water')continue
    const box=pad(tile.box,42)
    for(const f of plan.runways)if(hits(box,f.box))runway(tile,f,plan.y)
    for(const f of plan.taxis)if(hits(box,f.box))taxi(tile,f,plan)
    watch(tile,plan)
    windsock(tile,plan)
    for(const bay of plan.bays)if(bay.gate){
      const {plane,gate,outward}=bay
      boardingBridge(tile,bay)
      if(airframes[plane.type].prop)continue
      const u=outward,v=normal(u)
      const p=add(add(plane.p,u,-airframes[plane.type].length*.38),v,10.4)
      tractor(tile,p,v,plan.y,gate.id,1)
    }
  }
}
