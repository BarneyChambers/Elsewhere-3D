// node tools/step-free-walk.mjs
// Replay the nine signed crossings around the Cape in a Survival game
// with static AI. No browser, user profile or pointer input is needed.
import assert from 'node:assert/strict'
import {World,roadGraph,pathfind} from '../Elsewhere/src/index.js'
import {Game} from '../src/game.js'
import {Land} from '../src/tiles.js'
import {add,centerBox,dist,GRID,lerp,segDist2,SIZE,sub,tile} from '../src/geo.js'

const seed='Survey-db9ebe01',p=[298804.16,-27695.88]
const w=new World(seed),land=new Land(w)
const fs=w.query(centerBox(p,660),17)
const signs=fs.filter(f=>f.cycleSign),axes=[]
const opts={mode:'wheelchair',maxSnap:.02,groundAt:w.groundAt.bind(w)}
const graph=roadGraph(fs,opts),bike=roadGraph(fs,{mode:'cycle'})
const g=new Game({seed,town:'Cape',p,centre:p,yaw:0},{mode:'survival',nonce:2})
const errors=[]
let checks=0,metres=0,maxGrade=0
function load(p){
  if(g.space.get(p))return
  const d=land.generate(...p.map(tile),0,'survival')
  assert.ok(d.base.data.every(Number.isFinite)&&d.near.data.every(Number.isFinite),'Bad mesh in '+d.key)
  g.integrate(d)
}
function walk(start,end,id){
  const span=dist(start,end),n=Math.ceil(span/.15)
  g.p=start.slice()
  g.y=g.space.ground(g.p)
  let problem
  for(let j=1;j<=n;j++){
    const q=lerp(start,end,j/n),prev=g.y
    g.p=g.space.move(g.p,sub(q,g.p),g.y,.45,1.55)
    g.y=g.footing(.05)
    const rise=Math.abs(g.y-prev)*n/span
    maxGrade=Math.max(maxGrade,rise)
    if(!problem&&(dist(g.p,q)>.02||g.space.solid(q,g.y,.45,1.55)||g.swimming||rise>.0501)){
      errors.push({id,q,actual:g.p,grade:rise})
      problem=true
    }
    checks++
  }
  metres+=span
}

for(const sign of signs){
  const id=sign.id.replace(/\/guide$/,'/link'),link=fs.find(f=>f.id===id)
  const [a,,b]=link.p,u=sign.cycleSign.u
  const pairs=[a,b].map(v=>[add(v,u,-40),add(v,u,40)])
  axes.push(...pairs)
  for(const [start,end] of pairs){
    for(let j=0;j<=80;j++){
      const [x,y]=lerp(start,end,j/80)
      for(const dx of [-10,10])for(const dy of [-10,10])load([x+dx,y+dy])
    }
  }
  const crossing=pathfind(graph,pairs[0][0],pairs[1][1],opts)
  assert.ok(crossing?.ways.includes(id),id)
  for(const [from,to] of [pairs[1],pairs[1].slice().reverse()]){
    const trip=pathfind(bike,from,to,opts)
    assert.ok(trip&&Math.abs(trip.metres-80)<.01,id)
    assert.ok(trip.ways.every(way=>fs.some(f=>f.id===way&&f.tags.ref===sign.tags.ref)))
  }
  for(const [from,to] of [[a,b],...pairs]){
    walk(from,to,id)
    walk(to,from,id)
  }
}

let seams=0
for(const sector of g.space.sectors.values())for(const axis of [[1,0],[0,1]]){
  const neighbour=g.space.get(add(sector.origin,axis,SIZE))
  if(!neighbour)continue
  const stride=GRID+1
  for(let i=0;i<=GRID;i++){
    const a=axis[0]?i*stride+GRID:GRID*stride+i
    const b=axis[0]?i*stride:i
    if(sector.heights[a]!==neighbour.heights[b])errors.push({sector:sector.key,axis,i})
  }
  seams++
}
const posts=signs.filter(f=>g.space.get(f.p[0])?.solids.some(s=>s.sign===f.id)).length
let doors=0,entrances=0,garages=0,maxStep=0
for(const sector of g.space.sectors.values())for(const d of sector.doors){
  if(!axes.some(([a,b])=>segDist2(d.p,a,b)<7.9**2))continue
  const p=add(d.p,d.out,1),sill=add(d.p,d.out,.53)
  assert.ok(g.space.get(p)&&g.space.get(sill))
  const step=Math.max(Math.abs(g.space.height(p)-d.y),Math.abs(g.space.height(sill)-d.y))
  maxStep=Math.max(maxStep,step)
  if(step>.2)errors.push({door:d.id,step})
  doors++
  // Garage access uses a vehicle. Check the grade here, and the walk
  // into each ordinary building through its own open door below.
  if(d.roller){garages++;continue}
  g.space.open.add(d.id)
  const inside=g.space.move(p,d.out.map(n=>-2*n),d.y)
  const back=g.space.move(inside,d.out.map(n=>2*n),d.y)
  if(g.space.room(inside)?.id!==(d.room??d.id)||dist(back,p)>.02)errors.push({door:d.id,p,inside,back})
  else entrances++
}
console.log(JSON.stringify({seed,signs:signs.length,posts,seams,checks,metres,maxGrade,doors,entrances,garages,maxStep,errors}))
assert.equal(signs.length,9)
assert.equal(posts,signs.length)
assert.ok(seams>0)
assert.ok(doors>=40&&entrances>=30)
assert.deepEqual(errors,[])
