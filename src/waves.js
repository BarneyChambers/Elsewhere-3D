import {roll,TAU} from '../Elsewhere/src/math.js'

// One spectrum for the surface mesh and the hull's buoyancy samples. Keep
// directions fixed to the prevailing wind of this world. A turning front
// changes the energy in each train without sweeping its phase over the map.
// Entries are wavelength in metres, offset in radians and calm/storm amplitude.
const spectrum=[
  [43.7, .17,.138,.561],
  [27.3,-.39,.093,.373],
  [18.6, .69,.067,.253],
  [12.1,-1.1,.041,.166],
  [ 8.2,-.19,.032,.113],
  [ 5.4, .42,.019,.072]
]
export const waveCount=spectrum.length
export const waveSharpness=.12
const period=16384
const states=new WeakMap()

function makeSpectrum(seed){
  const heading=TAU*roll(seed,6371)
  const bands=spectrum.map(([length,angle,calm,squall],i)=>{
    const bearing=heading+angle+.12*(roll(seed+738,i)-.5)
    // Integer cycles across a long repeat reduce large absolute positions
    // before multiplication and keep adjacent rebased grids in phase.
    const kx=Math.round(period/length*Math.cos(bearing))*TAU/period
    const kz=Math.round(period/length*Math.sin(bearing))*TAU/period
    const k=Math.hypot(kx,kz)
    return {kx,kz,k,calm,squall,omega:Math.sqrt(9.81*k),phase:TAU*roll(seed+643,i)}
  })
  return {seed,bands}
}
function trains(g){
  const seed=g.seedInt??0
  let state=states.get(g)
  if(state?.seed!==seed){
    state=makeSpectrum(seed)
    states.set(g,state)
  }
  const f=g.localWeather
  const x=f?.wind?.[0]??0,z=f?.wind?.[1]??0
  const storm=f?.storm??0,rain=f?.rain??g.rain??0
  if(state.x!==x||state.z!==z||state.storm!==storm||state.rain!==rain){
    const speed=Math.hypot(x,z)
    const sea=Math.min(1,Math.max(0,(speed-3)/12,.23*rain+.77*storm))
    for(const b of state.bands){
      const alignment=(x*b.kx+z*b.kz)/(b.k*Math.max(.1,speed))
      b.a=b.calm+(b.squall-b.calm)*sea*(.77+.23*alignment)
    }
    state.x=x;state.z=z;state.storm=storm;state.rain=rain
  }
  return state.bands
}
function phase(b,x,z,t){
  return (b.phase+b.kx*(x%period)+b.kz*(z%period)-b.omega*t)%TAU
}

// Renderer supplies reusable Vector4 slots. Its local xz is relative to
// origin, so the shader only evaluates the last few hundred metres.
export function writeWavePhases(g,origin,out){
  const bands=trains(g)
  for(let i=0;i<waveCount;i++){
    const b=bands[i]
    out[i].set(b.kx,b.kz,b.a,phase(b,origin[0],origin[1],g.time??0))
  }
  return out
}

// Positive depth is measured down from the mean surface. Wind fetch and
// the available water column limit displacement at a bank or in a channel.
// Match this envelope in the terrain vertex shader.
export function waveEnvelope(depth,kind){
  if(!(depth>0))return 0
  const fetch=kind==='river'?.064:kind==='lake'?.204:1
  return fetch*Math.min(.25*depth,1-1.6/(1.6+depth))
}

// Height above the mean in metres, east and south slopes at constant
// depth, and vertical velocity in m/s. Reuse out for multiple hull probes.
export function sampleWaves(g,p,depth=100,kind='sea',out={}){
  const envelope=waveEnvelope(depth,kind)
  let h=0,x=0,z=0,vy=0
  if(envelope){
    const bands=trains(g)
    for(let i=0;i<waveCount;i++){
      const b=bands[i]
      const t=phase(b,p[0],p[1],g.time??0)
      const s=Math.sin(t)
      // A weak phase-locked second harmonic sharpens crests, broadens
      // troughs and retains zero mean height over the wave cycle.
      const slope=b.a*Math.cos(t)*(1+4*waveSharpness*s)
      h+=b.a*(s+waveSharpness*(2*s*s-1))
      x+=b.kx*slope
      z+=b.kz*slope
      vy-=b.omega*slope
    }
  }
  out.height=envelope*h
  out.dx=envelope*x
  out.dz=envelope*z
  out.vy=envelope*vy
  return out
}
