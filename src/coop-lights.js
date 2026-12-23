import {dist2} from './geo.js'
import {populateAt} from './population.js'
import {activeRadius,maxLampRadius,isLamp,lamps} from './camp-light.js'
import {campDimensions} from './camp-plan.js'

// In a browser-led expedition the two camps have separate inventories.
// Send only the lights near the other seat's spawn ring. A guest can
// leave a lamp on this street and walk away from the simulation leader.
// Dedicated rooms already share their actual structures.
const range=populateAt+maxLampRadius+24,limit=96

function nearby(g,peer){
  const lights=[]
  for(const b of g.structures){
    if(activeRadius(b,g.clock,b.y)&&dist2(b.p,peer.p)<=range**2)lights.push(b)
  }
  if(lights.length>limit){
    lights.sort((a,b)=>dist2(a.p,peer.p)-dist2(b.p,peer.p))
    lights.length=limit
  }
  return lights.map(b=>{
    const row=[b.p[0],b.p[1],b.y,Math.atan2(b.u[1],b.u[0]),b.type==='fire'?b.until:0]
    // Keep the original two types byte-compatible. Never accept a
    // peer-supplied footprint or spawn radius.
    if(b.type!=='lantern'&&b.type!=='fire')row.push(b.type)
    return row
  })
}

// A full replacement travels in its own bounded world message. Even a
// full crowd snapshot with receipts and a raid keeps its entire budget.
// Do not advance the baseline if a socket is busy. Empty camps are silent
// unless a previously visible lamp needs to disappear.
export function sendLights(world){
  const {g,peer}=world
  if(g.mode!=='survival')return
  const lights=nearby(g,peer)
  if(!lights.length&&!world.sentLights)return
  const key=JSON.stringify(lights)
  if(key===world.sentLights&&world.elapsed<world.nextLights)return
  const packet={kind:world.host?'snapshot':'intent',seq:world.sent+1,lights}
  if(!world.host)packet.commands=[]
  if(world.send(packet)===false)return
  world.sent++
  world.sentLights=lights.length?key:null
  world.nextLights=world.elapsed+1
}

export function readLights(g,rows){
  if(g.mode!=='survival'||!Array.isArray(rows)||rows.length>limit)return
  const lights=[]
  for(const row of rows){
    if(!Array.isArray(row)||row.length!==5&&row.length!==6)return
    if(row.length===6&&(row[4]!==0||typeof row[5]!=='string'||!isLamp(row[5])||row[5]==='lantern'))return
    for(let i=0;i<5;i++)if(!Number.isFinite(row[i]))return
    const [x,z,y,angle,until]=row,p=[x,z]
    if(y< -12000||y>32000||Math.abs(angle)>Math.PI||until<0||until>1e9+420)return
    // A pose can be a little behind a moving vehicle. Ignore distant
    // samples, including ones still in flight when either survivor travels.
    if(dist2(g.p,p)>(range+32)**2)continue
    const fire=until>0,type=fire?'fire':row[5]??'lantern'
    lights.push({id:'peer/'+type+'/'+lights.length,p,y,type,until,u:[Math.cos(angle),Math.sin(angle)],
      name:'Teammate’s '+(fire?'campfire':lamps[type].name.toLowerCase()),...campDimensions(type)})
  }
  return lights
}
