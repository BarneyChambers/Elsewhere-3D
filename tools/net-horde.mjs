// Loopback load fixture. Only the benchmark runners redirect workers here.
import {Worker as NativeWorker,isMainThread,getEnvironmentData,setEnvironmentData} from 'node:worker_threads'

// Intercept only the benchmark gateway while importing it. The server
// package never imports this module or accepts fixture commands.
export async function stressHorde(players,count){
  if(![250,500,1000].includes(count))throw Error('Choose 250, 500 or 1000 infected')
  const {registerHooks}=await import('node:module')
  const gateway=new URL('./dedicated-room.mjs',import.meta.url).href
  setEnvironmentData('stressHorde',{players,count})
  return registerHooks({resolve(specifier,context,next){
    if(context.parentURL===gateway&&specifier==='node:worker_threads')
      return {url:import.meta.url,shortCircuit:true}
    return next(specifier,context)
  }})
}

export class Worker extends NativeWorker{
  constructor(url,options){
    if(url.href!==new URL('./simulation.mjs',import.meta.url).href)throw Error('Unexpected stress worker')
    super(new URL(import.meta.url),options)
  }
}

if(!isMainThread){
  const {players,count}=getEnvironmentData('stressHorde')
  const {WorldEngine}=await import('./world-engine.mjs')
  const {infected,Flow}=await import('../src/horde.js')
  const {dist2}=await import('../src/geo.js')
  const {step}=WorldEngine.prototype
  WorldEngine.prototype.step=function(dt,inputs){
    if(inputs.size===players){
      WorldEngine.prototype.step=step
      const games=[...this.games.values()],g=this.games.get('host')
      const flow=new Flow(),live=new Map()
      flow.update(g,true)
      for(const game of games)for(const z of game.enemies)if(z.hp>0)live.set(z.id,z)
      // Keep natural spawns. Fill the shortfall once on open, reachable
      // ground, then let normal ownership, combat and persistence take over.
      const crowd=[...live.values()]
      for(let i=0;crowd.length<count&&i<20000;i++){
        const angle=i*2.399963,radius=24+(i*137%401)/401*38
        const p=[g.p[0]+radius*Math.sin(angle),g.p[1]+radius*Math.cos(angle)]
        const k=flow.index(p)
        if(k<0||flow.cost[k]===65535||!g.space.get(p)||g.space.water(p)||g.space.room(p)||
          g.space.solid(p,g.space.height(p),.43,1.8))continue
        if(games.some(v=>dist2(v.p,p)<12**2)||crowd.some(z=>dist2(z.p,p)<1.25**2))continue
        const z=infected('stress/'+i,p,g.seedInt,true)
        g.enemies.push(z)
        crowd.push(z)
      }
      if(crowd.length<count)throw Error('Insufficient reachable spawn positions')
    }
    return step.call(this,dt,inputs)
  }
  await import('./simulation.mjs')
}
