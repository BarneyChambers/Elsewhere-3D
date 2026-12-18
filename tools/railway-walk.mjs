// Save the output of node Elsewhere/tools/railway-boarding.mjs --inventory
// as a JSON-lines file, then pass it as the first argument. One independent
// Survival session per platform, stationary AI, no browser or pointer input.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {World} from '../Elsewhere/src/world.js'
import {walkConnection} from '../Elsewhere/src/topology.js'
import {centerBox,dist,lerp,sub,tile} from '../src/geo.js'
import {Game} from '../src/game.js'
import {Land} from '../src/tiles.js'
import {departures} from '../src/transit.js'

const [file,...args]=process.argv.slice(2)
const shard=args[0]?.match(/^--shard=(\d+)\/(\d+)$/)
const part=Number(shard?.[1]||1),count=Number(shard?.[2]||1)
assert.ok(file&&(!args.length||args.length===1&&shard)&&Number.isSafeInteger(count)&&part>=1&&part<=count,
  'Expected railway-boarding.jsonl [--shard=1/6]')
const rows=readFileSync(file,'utf8').trim().split(/\r?\n/).map(line=>JSON.parse(line))
  .filter(row=>row.id&&row.p)
assert.ok(rows.length,'No surveyed stations')
const round=n=>Math.round(n*1000)/1000
function inspect(w,land,stop,pad,features){
  const access=features.find(f=>f.id===(pad.railStop?.access||stop.id+'/access'))
  assert.ok(access,'Missing public link')
  const path=walkConnection(access).p.slice()
  if(dist(path[0],pad.p[0])<.01)path.reverse()
  assert.ok(dist(path.at(-1),pad.p[0])<.01,'Detached platform')
  const g=new Game({seed:w.seed,town:stop.id,p:path[0],centre:stop.p,yaw:0},{mode:'survival',nonce:2})
  function load(p){
    if(g.space.get(p))return
    const d=land.generate(...p.map(tile),0,'survival')
    assert.ok(d.base.data.every(Number.isFinite)&&d.near.data.every(Number.isFinite),'Bad mesh in '+d.key)
    g.integrate(d)
  }
  for(let i=1;i<path.length;i++){
    const a=path[i-1],b=path[i],n=Math.ceil(dist(a,b))
    for(let j=0;j<=n;j++){
      const [x,y]=lerp(a,b,j/(n||1))
      for(const dx of [-.45,.45])for(const dy of [-.45,.45])load([x+dx,y+dy])
    }
  }
  g.p=path[0].slice()
  g.y=g.space.ground(g.p)
  let samples=0,metres=0
  function walk(points){
    for(let i=1;i<points.length;i++){
      const a=points[i-1],b=points[i],n=Math.ceil(dist(a,b)/.17)
      for(let j=1;j<=n;j++){
        const q=lerp(a,b,j/n),before=g.p
        g.p=g.space.move(g.p,sub(q,g.p),g.y,.33,1.74)
        g.y=g.footing(.033)
        if(!(dist(g.p,q)<.024&&Math.abs(g.space.ground(q)-g.y)<.65&&!g.swimming))
          throw Error('Walk blocked at '+q.map(round)+' reached '+g.p.map(round))
        samples++
        metres+=dist(before,g.p)
      }
    }
  }
  walk(path)
  g.updateContext()
  const fixture=g.prompt?.item
  assert.ok(g.prompt?.action==='transit'&&fixture?.id===pad.id,'No boarding prompt at '+g.p.map(round))
  const board=departures(w,fixture)
  assert.ok(board.trips.length&&board.id===stop.id,'Missing service')
  if(pad.railStop)for(const call of pad.railStop.calls)
    assert.ok(board.trips.some(t=>t.line===call.line&&t.id===call.next),'Missing call '+call.line)
  walk(path.reverse())
  return {platform:pad.id,services:board.trips.length,samples,metres:round(metres)}
}

let w,land
const totals={stops:0,platforms:0,failed:0,samples:0,metres:0}
for(const [idx,stop] of rows.entries()){
  if(idx%count!==part-1)continue
  const {seed,id,p}=stop
  if(w?.seed!==seed){w=new World(seed);land=new Land(w)}
  const features=w.query(centerBox(p,255),19)
  const pads=features.filter(f=>f.tags.railway==='platform'&&(f.railStop?.id===id||f.id===id+'/platform'))
  const result={idx,seed,id,p,visits:[]}
  if(!pads.length){result.error='Missing platform';totals.failed++}
  for(const pad of pads){
    try{
      const visit=inspect(w,land,stop,pad,features)
      totals.platforms++
      totals.samples+=visit.samples
      totals.metres+=visit.metres
      result.visits.push(visit)
    }catch(e){
      result.visits.push({platform:pad.id,error:e.message})
      totals.failed++
    }
  }
  totals.stops++
  console.log(JSON.stringify(result))
  global.gc?.()
}
totals.metres=round(totals.metres)
console.log(JSON.stringify({totals}))
if(totals.failed||!totals.stops)process.exitCode=1
