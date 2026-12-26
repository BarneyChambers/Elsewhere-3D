import {World} from '../../Elsewhere/src/world.js'
import {readFileSync} from 'node:fs'
import {Game} from '../../src/game.js'
import {Land} from '../../src/tiles.js'
import {chooseSpawn} from '../../src/spawn.js'
import {tile,dist,heading,sub,tileKey} from '../../src/geo.js'
import {walkingRoute} from '../../src/walking-route.js'
import {validateSurvivor} from '../../src/survivor-save.js'
import {standardRules} from '../../src/world-rules.js'
import {input as blankInput} from '../../src/play-clock.js'

export const input=blankInput()
export const starts=['farm','orchard','horsetail','fish','ponor','briar','hollow']

// Fixed openings, using the same positions and nonce as the four playable
// postcards. Starting unvisited characters keeps the ordinary starter gear.
export function getStart(name){
  if(!starts.includes(name))throw Error('Unknown start '+name)
  if(name==='briar')return {seed:'Briar-AFCQWT',p:[11945503.376,6504345.685],nonce:1}
  if(name==='hollow')return {seed:'Hollow-18PWFT0',p:[-3721091.5,8773036.3],nonce:47}
  if(name==='farm')return {seed:'Halcyon',p:[-1978491,-815105],nonce:1}
  const {seed,nonce,p}=JSON.parse(readFileSync(new URL('../../assets/postcards/'+name+'.json',import.meta.url),'utf8'))
  return {seed,nonce,p}
}

// Use fresh copies of real gameplay data so cached doors and vehicles cannot
// leak from one supply strategy to the next. No renderer or terrain shortcuts.
export function terrain(name,rules=standardRules){
  const {seed,p,nonce}=getStart(name)
  const world=new World(seed),land=new Land(world),base={...chooseSpawn(world,nonce,p),seed},data=new Map()
  function populate(g){
    const [i,j]=g.p.map(tile),near=[]
    for(const [k,d] of g.space.sectors){
      const [x,z]=d.origin.map(tile)
      if(Math.abs(i-x)>2||Math.abs(j-z)>2)g.unload(k,false)
    }
    for(let x=i-1;x<=i+1;x++)for(let z=j-1;z<=j+1;z++){
      const k=tileKey(x,z)
      if(g.space.sectors.has(k))continue
      if(!data.has(k)){
        const d=land.generate(x,z,0,'survival')
        for(const key of ['base','glass','near'])delete d[key]
        data.set(k,d)
        if(data.size>47)data.delete(data.keys().next().value)
      }
      const d=data.get(k)
      near.push(structuredClone(d))
    }
    if(!near.length)return
    near.sort((a,b)=>dist(a.origin,g.p)-dist(b.origin,g.p))
    g.integrateRing(near)
  }
  function load(saved){
    const g=new Game(base,{mode:'survival',nonce,testKit:false,saved,rules:{...rules,population:0}})
    g.traffic.active=false
    populate(g)
    g.readyAtSpawn(!!saved)
    if(!g.ready)throw Error('No start')
    return g
  }
  function reload(g){
    const source=validateSurvivor(JSON.parse(JSON.stringify(g.snapshot())))
    const next=load(source)
    if(dist(next.p,g.p)>.4||next.clock!==g.clock)throw Error('Could not resume')
    return next
  }
  return {load,reload,populate,seed,nonce}
}
// The planner chooses a short path. Only Game.update moves the character.
// Stop a leg on immersion to let the normal bank guide handle it.
export function walk(g,to,inside=(p)=>dist(p,to)<1.2,{limit=1200,retries=2,run=false,hz=30}={}){
  const step=motion=>g.update(1/hz,{...input,w:motion,run:motion&&run})
  for(let trial=0;trial<retries&&!inside(g.p,g.y)&&!g.dead;trial++){
    const {points}=walkingRoute(g.space,g.p,g.y,to,inside,limit)
    if(!points)return false
    for(const point of points.slice(1)){
      for(let i=0;i<hz*.65&&dist(g.p,point)>.32&&!g.dead;i++){
        g.camYaw=heading(sub(point,g.p))
        step(true)
      }
      if(g.swimming||g.dead||dist(g.p,point)>1.2||inside(g.p,g.y))break
    }
    for(let n=0;n<Math.round(hz*.21)&&!g.dead;n++)step(false)
  }
  return inside(g.p,g.y)
}

// Follow the bends of a validated sketch with normal walking inputs.
// Sending its corners back through the eight-direction town grid can
// discard an entire approach across sloping ground.
export function followSketch(g,plan,hz=30){
  const step=w=>g.update(1/hz,{...input,w})
  for(const p of plan.points.slice(1)){
    const ticks=Math.ceil(hz*(1+dist(g.p,p)*1.7))
    for(let i=0;i<ticks&&dist(g.p,p)>.18&&!g.dead&&!g.swimming;i++){
      g.camYaw=heading(sub(p,g.p))
      step(true)
    }
    if(g.dead||g.swimming||dist(g.p,p)>.24)break
  }
  for(let i=0;i<hz*.32&&!g.dead;i++)step(false)
  return !g.dead&&!g.swimming&&dist(g.p,plan.p)<.49
}
