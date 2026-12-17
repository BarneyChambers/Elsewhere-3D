// All choices fit into an optional 24 bits in a build code. Keep the
// order and radices stable, even on vehicles that can't wear a given part.
const switchable=['Factory','Fitted','Removed']
export const fittings=[
  ['carrier','Roof load',['Factory','Bare roof','Rack','Travel bags','Canoe','Surfboards','Spare tyre','Spotlights','Ladder','Pop-top']],
  ['payload','Bed load',['Factory','Empty','Tool chest','Crates','Canvas tilt','Timber','Drums','Spare tyres']],
  ['metal','Rim finish',['Factory','Silver','Gold','Bronze','Graphite','Cream','Black','Crimson']],
  ['guard','Bull bar',switchable],['spot','Fog lamps',switchable],['scoop','Scoop',switchable],
  ['visor','Sun visor',switchable],['spare','Rear spare',switchable],['rollbar','Roll bar',switchable],
  ['sunroof','Sunroof',switchable],['aerial','Aerial',switchable],['arches','Arches',['Factory','Flared','Flush']]
]
export function fittingCode(spec){
  let code=0
  for(const [k,,choices] of fittings)code=code*choices.length+(spec[k]||0)
  return code?'x'+code.toString(16).padStart(6,'0'):''
}
export function unpackFittings(value,spec){
  let code=parseInt(value,16)
  for(let j=fittings.length-1;j>=0;j--){
    const [k,,choices]=fittings[j],n=choices.length
    if(code%n)spec[k]=code%n
    code=Math.floor(code/n)
  }
  return code===0
}
const lamps=['police','pursuit','sheriff','rescue','medic','patrol','taxi','cab']
export function fits(p){
  const {key,form,open,bed,panel,high,rugged,truck,sport,wagon}=p
  const regular=!p.brass&&!p.single&&!['military','buggy','bubble','cart','formula'].includes(form)&&!p.bus
  const light=regular&&!high
  const glass=light&&!open&&!lamps.includes(key)&&!['hearse','targa','hillclimb','stock'].includes(key)
  const standard=regular&&!sport&&form!=='pontoon'&&key!=='surf'&&key!=='plough'
  return {
    metal:true,
    carrier:glass&&!sport&&key!=='monster'&&p.crown-p.cabEnd>.479,
    payload:bed,rollbar:bed,
    guard:standard&&!['tuner','rally'].includes(key),spot:standard,
    visor:regular&&!open&&!sport&&!p.fins,
    spare:light&&wagon&&!['hearse','brake','hillclimb','rally','woodie'].includes(key),
    sunroof:glass&&!panel&&!p.raised,
    aerial:light&&!open&&!sport,
    scoop:light&&p.F-p.front>.568&&!panel,
    arches:light&&!rugged&&!p.fins&&form!=='pontoon'&&!truck&&!['lowrider','stepside','hillclimb'].includes(key)
  }
}
const metals=[0,0xc5c7c8,0xdab355,0xb67a49,0x565658,0xeee6cf,0x2d2d32,0xb02c27]
export function outfit(p,r){
  const {key,kit,order,design}=p,spec=order.spec||{},options=fits(p)
  if(spec.metal)kit.rim=metals[spec.metal]
  for(const k of ['guard','spot','scoop','spare','rollbar','sunroof','aerial']){
    if(options[k]&&spec[k])kit[k]=spec[k]===1
  }
  if(options.visor&&spec.visor)p.visor=spec.visor===1
  if(options.arches&&spec.arches){
    const flare=spec.arches===1?.096:.002
    p.track+=(flare-p.fender)*.85
    p.fender=flare
  }
  if(p.bed){
    let load=kit.cargo===1||key==='dually'?2:kit.cargo===3&&key!=='desert'?3:1
    if(!p.street&&load===1&&r()<.33)load=key==='desert'?7:r.pick([4,5,6,7])
    kit.payload=spec.payload||load
    if(kit.payload===4||kit.payload===5)kit.rollbar=false
  }
  let carrier=1
  if(options.carrier){
    if(key==='plumber')carrier=8
    else if(key==='camper')carrier=[9,3,9,5][design.index]
    else if(key==='surf')carrier=[5,9,4,5][design.index]
    else if(kit.rack)carrier=p.rugged?r.pick([3,3,7,6]):r.pick([2,3,3,4,5])
    else if(!p.street&&['suv','woodie','estate','mpv','minibus'].includes(key)&&r()<.24)carrier=r.pick([3,4,5])
    if(spec.carrier)carrier=spec.carrier
    if(spec.sunroof===1&&!spec.carrier)carrier=1
  }else if(key==='rescue')carrier=8
  kit.carrier=carrier
  kit.rack=carrier>1
  if(kit.rack||!options.sunroof)kit.sunroof=false
  if(kit.rack||p.open)kit.aerial=false
  if(kit.rack&&p.wagon&&spec.wing==null)kit.wings=false
  // Store conservative clearance including brackets, lashings and the
  // pop-up tent. The upgrade rack has its own mount above factory cargo.
  p.roofLoad=[0,0,.194,.454,.543,.366,.471,.417,.308,.786][carrier]
}
