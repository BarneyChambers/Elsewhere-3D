// Dimensions shared by the payload builders, camera, delivery clearance
// and walkable surfaces. No mesh generation is necessary on the server.
export function payload(p){
  const {R,rear,w,roof,arch,hub,cargoTop,bedY,sill,key,kit}=p
  const a=R+.042,b=rear-.089,h=hub+arch+.128
  const rig={a,b,h,top:Math.max(roof,cargoTop),width:w,deck:bedY}
  const lift=(value,deck=value)=>{
    rig.top=Math.max(rig.top,value)
    rig.deck=deck
  }
  if(kit.rack&&!p.open)rig.top=Math.max(rig.top,roof+p.roofLoad)
  if(p.bed&&kit.payload===4)lift(roof+.092,roof+.074)
  if(p.bed&&kit.payload===5){
    const z=w-(key==='stepside'?.112:0)-.149
    const r=(z-.079)/Math.max(2,Math.round(z/.133))
    const top=bedY+.116+r*5.52
    lift(Math.max(sill+.516,top),top)
  }
  if(p.bed&&kit.payload===6)lift(bedY+.846,bedY+.811)
  if(p.bed&&kit.payload===7)lift(bedY+p.radius*2+.104,bedY+p.radius*2)
  if(p.bus)rig.deck=roof
  if(p.box)rig.deck=cargoTop
  if(p.rig)rig.deck=h+.022
  if(p.troopBed)rig.deck=bedY
  if(p.open&&!kit.rollbar&&!p.high)rig.top=Math.min(rig.top,p.top+.116)
  switch(key){
    case 'prototype':rig.top=Math.max(rig.top,roof+.204,p.tail+.614);break
    case 'citybus':case 'double':case 'tourbus':lift(roof+.262,roof);break
    case 'sightseeing':lift(p.top+1.18,p.top+.36);break
    case 'trolley':lift(roof+.47,roof+.418);break
    case 'jeepney':lift(roof+.396,roof+.084);break
    case 'tanker':
      rig.radius=Math.min(w*.886,(b-a)*.341)
      lift(h+rig.radius*2+.338,h+rig.radius*2)
      break
    case 'mixer':
      rig.radius=Math.min(w*.876,(b-a)*.251)
      lift(h+rig.radius*2+.277,h+rig.radius*2+.154)
      break
    case 'fire':lift(cargoTop+.34,cargoTop+.163);break
    case 'ladder':lift(roof+1.004,roof+.812);break
    case 'airport':
      rig.landing=roof+.931
      rig.rail=p.design.index===1?1.069:.871
      lift(rig.landing+rig.rail+.059,h+.021)
      break
    case 'convoy':lift(cargoTop);break
    case 'plough':lift(h+.969,h+.812);break
    case 'linesman':lift(roof+.579,roof+.434);break
    case 'wrecker':lift(h+1.42,h+.331);break
    case 'carrier':lift(roof+.284,h+.153);break
    case 'sweeper':rig.width=w+.298;lift(roof+.403,roof+.114);break
    case 'refuse':lift(cargoTop+.134,cargoTop);break
    case 'tractor':lift(roof+.345,h+.116);break
    case 'tipper':lift(h+1.05,h+.893);break
    case 'logs':
      rig.pole=roof+.167
      rig.count=p.design.index===2?5:p.design.index===0?3:4
      rig.radius=Math.min((w-.087)/rig.count,(rig.pole-h)*.24)
      rig.bundle=h+rig.radius*(p.design.index===3?5.436:3.73)+.119
      lift(Math.max(rig.pole+.044,rig.bundle+.026),rig.bundle)
      break
    case 'motorhome':lift(cargoTop+.364,cargoTop);break
    case 'food':rig.width=w+.428;break
    case 'ambulance':lift(cargoTop+.228,cargoTop);break
    case 'reefer':lift(cargoTop+.109,cargoTop);break
    case 'dragster':lift(Math.max(p.hip[1]+.973,p.design.index?1.45+p.design.index*.097:0),.706);break
    case 'hillclimb':if(kit.wings)lift(roof+.486);break
    case 'monster':rig.width=p.track+p.tyreWidth*.54;break
    default:
      if(kit.wings&&p.wagon)rig.top=Math.max(roof+[.462,.382,.299,.119][kit.spoiler],rig.top)
      if(p.fins)rig.top=Math.max(p.tail+p.finHeight,rig.top)
      if(p.key==='desert'&&kit.rollbar)rig.top=Math.max(roof+.269,rig.top)
  }
  // The aerial is flexible. Keep it out of the solid collision envelope.
  if(p.key==='military'&&p.troopBed)rig.deck=Math.max(rig.deck,sill-.427)
  return rig
}

// A player standing on the vehicle should see the same roof or load
// underfoot as the one rendered. The regular roof rack is independent.
export function cargoHeight(p,x,z){
  const {rear,R,crown,cabEnd,kit,roof}=p
  if(p.bed&&x<rear){
    const a=R+.116,b=rear-.024,l=b-a
    if(kit.payload===2&&x>b-.496)return p.sill+.136
    if(kit.payload===3&&x>b-Math.min(.68,l*.716)-.046)return p.bedY+.459
    if(kit.payload===4)return roof+.053-.154*(z/p.w)**2
    if(kit.payload===5||kit.payload===6)return p.payload.deck
    if(kit.payload===7&&x>b-2*p.radius-.062)return p.bedY+2*Math.min(.439*l,p.radius)+.023
  }
  if(!kit.rack||x<cabEnd||x>crown||Math.abs(z)>p.roofW*.859)return
  const u=(x-cabEnd)/(crown-cabEnd)
  if(kit.carrier===9)return roof+.251+(p.design.index%2?u:1-u)*.48
  if(kit.carrier===3&&Math.abs(u-.5)<.388)return roof+.389
  if(kit.carrier===4&&Math.abs(z)<.426)return roof+.421
  if(kit.carrier===5)return roof+.192
  if(kit.carrier===6&&Math.hypot(x-(crown+cabEnd)/2,z)<p.radius)return roof+.158+Math.min(p.tyreWidth,.252)
  if(kit.carrier===8)return roof+.256
  return roof+.132
}
