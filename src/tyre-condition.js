import {clamp} from './geo.js'

// Same ordering as the springs, wheel shaders and contact patches. A
// missing array is four sound tyres, including in saves from older builds.
export const wheels=['Rear left','Rear right','Front left','Front right']
export const codes=['RL','RR','FL','FR']
export const flatCount=v=>v.flats?.reduce((n,x)=>n+(x>0?1:0),0)||0
export function worstTyre(v){
  if(!v.flats)return -1
  let worst=-1
  for(let i=0;i<4;i++)if(v.flats[i]>(v.flats[worst]||0))worst=i
  return worst
}

// Normal contact energy at the nearest wheel. The centre of the bonnet
// and the doors protect the tyres. A hard clip on a corner can tear one.
// No periodic breakdown rolls, passive wear or damage from pedestrians.
export function clipWheel(v,fit,x,z,loss){
  if(v.wreck||loss<9||Math.abs(z)<.34)return -1
  const axle=x>0?1:0
  const distance=Math.abs(fit.axle[axle]-x)
  const side=clamp((Math.abs(z)-.34)/.39)
  const vicinity=clamp(1.35-distance*1.13)
  const corner=clamp((Math.abs(x)-.64)/.91)*.715
  const stress=loss*side*Math.max(vicinity,corner)*(v.trail?.82:1)
  if(stress<9)return -1
  const i=axle*2+(z>0?1:0),flat=v.flats??=[0,0,0,0]
  const first=!flat[i]
  flat[i]=clamp(flat[i]+.22+(stress-9)*.047)
  v.modified=true
  return first?i:-1
}
export function restoreTyre(v,i){
  if(!v.flats?.[i])return false
  v.flats[i]=0
  if(!v.flats.some(Boolean))delete v.flats
  v.modified=true
  // Force parked suspension to settle from the new set of radii.
  delete v.ride
  return true
}
export function restoreTyres(v){
  if(v.flats){
    delete v.flats
    delete v.ride
    v.modified=true
  }
}

// Progress by simulated time, independent of render rate. A slight thrum
// follows wheel travel. Limit transients when the wheel is spinning fast.
export function rollFlat(g,v,metres,dt,fit){
  const flat=v.flats
  if(!flat)return
  let worst=0
  for(let i=0;i<4;i++)if(flat[i]>0){
    flat[i]=Math.min(1,flat[i]+dt*.148)
    if(flat[i]>flat[worst])worst=i
  }
  if(v.airborne||metres<=0)return
  const circumference=2*Math.PI*fit.hub*(1-.21*flat[worst])
  const travel=(v.pulseTravel||0)+metres
  v.pulseTravel=travel%circumference
  if(travel>=circumference&&g.time>=(v.pulseAfter||0)){
    v.pulseAfter=g.time+.084
    g.sound('flatBeat',v.p,.11+flat[worst]*clamp(Math.abs(v.v)/17,.08,.37))
  }
}

const linkedTread=new Map()
export function tread(patch,chains,flat){
  if(chains){
    let next=linkedTread.get(patch)
    if(!next){
      const winter=patch.name==='snow'
      next={...patch,grip:patch.grip*(winter?1.41:.819),drag:patch.drag*(winter?1.068:1.62),bump:patch.bump+.009}
      linkedTread.set(patch,next)
    }
    patch=next
  }
  if(!flat)return patch
  return {...patch,grip:patch.grip*(1-.74*flat),drag:patch.drag+flat*4.3,bump:patch.bump+.014*flat}
}
export function lowered(v,fit,i){
  return v.flats?.[i]?v.flats[i]*fit.hub*.211:0
}
export function springDrop(v,fit,i){
  const drop=lowered(v,fit,i)
  if(!drop||!v.wheelPhases)return drop
  // A tread fold and the smaller effective radius act on the sprung
  // body only. They must never count as a downhill road in the driveline.
  return drop*(1+.138*Math.cos(v.wheelPhases[i]))
}
