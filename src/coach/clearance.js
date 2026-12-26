// Dimensions shared by the payload builders, camera, delivery clearance
// and walkable surfaces. No mesh generation is necessary on the server.
export const sentinelRing={forward:.54,height:.72,top:1}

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
    case 'sightseeing':lift(p.formCut?Math.max(roof+.029,p.top+1.49):p.top+1.18,p.top+.36);break
    case 'trolley':lift(roof+[.46,.36,.32,.644][p.formCut],roof+[.424,.327,.142,.604][p.formCut]);break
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
    case 'racer':lift(Math.max(p.hip[1]+.935,p.racingTail+.021,p.racingScreen+.023),p.racingTail);break
    case 'dragster':lift(Math.max(p.hip[1]+.973,p.design.index?1.45+p.design.index*.097:0),.706);break
    case 'hillclimb':if(kit.wings)lift(roof+.486);break
    case 'monster':rig.width=p.track+p.tyreWidth*.54;break
    default:
      if(kit.wings&&p.wagon)rig.top=Math.max(roof+[.462,.382,.299,.119][kit.spoiler],rig.top)
      if(p.fins)rig.top=Math.max(p.tail+p.finHeight,rig.top)
      if(p.key==='desert'&&kit.rollbar)rig.top=Math.max(roof+.269,rig.top)
  }
  if(key==='speedster'){
    if(p.formCut===1)rig.top=Math.max(rig.top,p.top+.101)
    if(kit.wings)rig.top=Math.max(rig.top,p.tail+.483)
  }
  if(p.ramAir)rig.top=Math.max(rig.top,(p.open?p.top:roof)+.216)
  if(key==='military'||key==='sheriff'){
    const field=key==='military'
    const span=p.crown-p.cabEnd,i=p.formCut
    const height=field?[p.design.index%2?.307:.106,.568,.661,.62][i]:[.211,.453,.392,.541][i]
    const l=span*(field?.856:.439),x=p.cabEnd+span*(field?.5:.257)
    if(i&&l>.626&&!p.legacy&&(!p.street||roof+height<2.356)){
      rig.duty={x,l,field,height}
      rig.top=Math.max(rig.top,roof+height)
    }else if(!p.street)rig.top=Math.max(rig.top,roof+(field?p.design.index%2?.307:.106:.211))
  }
  // The aerial is flexible. Keep it out of the solid collision envelope.
  if(p.key==='military'&&p.troopBed)rig.deck=Math.max(rig.deck,sill-.427)
  return rig
}

// A player standing on the vehicle should see the same roof or load
// underfoot as the one rendered. The regular roof rack is independent.
export function cargoHeight(p,x,z){
  const {rear,R,crown,cabEnd,kit,roof}=p
  const duty=p.payload.duty
  if(duty){
    if(duty.turret&&Math.hypot(x-sentinelRing.forward,z)<.434)return roof+sentinelRing.top
    const along=Math.abs(x-duty.x)
    if(duty.field&&p.formCut===1)return Math.hypot(x-duty.x,z)<.43?roof+.528:undefined
    if(along<duty.l*.5&&Math.abs(z)<p.roofW*.883){
      if(p.formCut===3)return roof+(x<duty.x?.382:duty.field&&Math.abs(z)<.25?.52:.173)
      if(p.formCut===2&&duty.field&&x<duty.x-duty.l*.25)return roof+.634
      return roof+(p.formCut===2?z>0?.314:.38:.439)
    }
  }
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
