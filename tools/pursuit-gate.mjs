// A small, deterministic capture, independent of terrain streaming or FPS.
//   node tools/pursuit-gate.mjs --save gate.json
//   node tools/pursuit-gate.mjs --replay gate.json
import {readFileSync,writeFileSync} from 'node:fs'
import {Game} from '../src/game.js'
import {infected} from '../src/horde.js'
import {flat} from '../tests/fixture.mjs'
import {PursuitTrace} from './pursuit-trace.mjs'

export function gateReplay({seed='Yard',id='gate/1',width=1.12,offset=1.35,angle=0,open=60,hz=30,ticks=210}={}){
  if(typeof seed!=='string'||!seed||typeof id!=='string'||!id||!Number.isFinite(width)||width<.8||width>4||
     !Number.isFinite(offset)||Math.abs(offset)>6||!Number.isInteger(ticks)||ticks<1||ticks>1800||
     !Number.isInteger(open)||open<0||open>ticks||!Number.isInteger(hz)||hz<10||hz>120||!Number.isFinite(angle))throw Error('Invalid gate replay')
  const c=Math.cos(angle),s=Math.sin(angle),point=(x,z=-3)=>[x*c-z*s,x*s+z*c]
  const tile=flat(),gate='yard',a=point(offset-width/2),b=point(offset+width/2)
  tile.solids=[{a:point(-180),b:a},{a,b,door:gate},{a:b,b:point(180)}].map(s=>({...s,y:0,h:2.8,r:.08}))
  tile.doors=[{id:gate,p:point(offset),a,b,out:[-s,c],u:[c,s],w:width,y:0}]
  const g=new Game({seed,town:'Yard',p:[0,0],centre:[0,0],yaw:0},{mode:'horde'})
  g.integrate(tile)
  g.space.blocked.add(gate)
  const z=infected(id,point(0,-6),g.seedInt,true)
  g.enemies=[z]
  const trace=new PursuitTrace(id,ticks)
  for(let i=0;i<ticks;i++){
    if(i===open){g.space.blocked.delete(gate);g.space.open.add(gate);g.navVersion++}
    g.time+=1/hz;g.horde.update(1/hz)
    const row=trace.sample(g)
    row.clipping=g.space.solid(z.p,row.y,.29)
  }
  return {fixture:{seed,id,width,offset,angle,open,hz,ticks},...trace.report()}
}

export function gateCapture(flag,file){
  if(flag&&(!['--save','--replay'].includes(flag)||!file))throw Error('Expected --save or --replay and a path')
  const capture=flag==='--replay'?JSON.parse(readFileSync(file,'utf8')):null
  if(flag==='--replay'&&(!capture?.fixture||!Array.isArray(capture.samples)))throw Error('Missing gate fixture')
  const result=gateReplay(capture?.fixture)
  if(flag==='--save')writeFileSync(file,JSON.stringify(result),{flag:'wx'})
  return result
}

if(import.meta.main)console.log(JSON.stringify(gateCapture(...process.argv.slice(2))))
