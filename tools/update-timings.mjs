// node tools/update-timings.mjs
// Fixed game time on preloaded test terrain isolates the simulation from
// sector generation, streaming, rendering, audio playback and presentation.
import assert from 'node:assert/strict'
import {world,flat,input} from '../tests/fixture.mjs'
import {boardAircraft} from '../src/aircraft.js'
import {airframes} from '../src/airframes.js'
import {facing} from '../src/geo.js'

const hz=90,warmup=3*hz,samples=7*hz
function exercise(mode){
  const chase=mode==='horde',flight=mode==='flight'
  const tile=flat()
  if(flight)tile.planes=[{id:'plane',type:'lark',paint:0,p:[0,0],u:facing(0),yaw:0}]
  const g=world({mode:chase?'horde':'explore',benchmark:chase},tile)
  if(!chase)for(let i=-1;i<=1;i++)for(let j=-5;j<=1;j++)if(i||j)g.integrate(flat(i,j))
  g.readyAtSpawn()
  if(flight){
    boardAircraft(g,g.planes.get('plane'))
    g.pilot.v=airframes.lark.rotate+1
  }else if(!chase){
    g.vehicles.car={id:'car',p:[0,0],u:facing(0),y:0,yaw:0,model:0,v:16,hp:100,fuel:95,modified:true}
    g.driving='car';g.reindex()
  }
  const keys={...input,w:!chase}
  const times=new Float64Array(samples)
  for(let step=0;step<warmup+samples;step++){
    const t=step/hz
    keys.rise=flight&&t<4
    keys.d=!chase&&t>=3&&t<(flight?4.2:3.3)
    keys.a=!chase&&t>=5&&t<(flight?6.2:5.3)
    const start=performance.now()
    g.update(1/hz,keys)
    const elapsed=performance.now()-start
    if(step>=warmup)times[step-warmup]=elapsed
    // Reject fast no-ops such as waiting for terrain or an empty wave.
    if(chase)assert.equal(g.horde.count,250)
    else if(flight)assert(g.pilot.airborne&&!g.pilot.waiting)
    else assert(g.driving&&g.speed>1)
  }
  const distance=Math.round(Math.hypot(...g.p))
  if(chase)assert.equal(g.horde.alerted,250)
  else assert(distance>150&&Number.isFinite(distance))
  times.sort()
  const quantile=f=>Number(times[Math.floor(samples*f)].toFixed(4))
  return {mode,...(chase?{pursuing:g.horde.alerted}:{displacementMetres:distance}),
    medianMs:quantile(.5),p95Ms:quantile(.95),p99Ms:quantile(.99)}
}

console.log(JSON.stringify({measure:'CPU only, Game.update on preloaded flat terrain',
  node:process.version,hz,warmup,samples,results:['drive','flight','horde'].map(exercise)},null,2))
