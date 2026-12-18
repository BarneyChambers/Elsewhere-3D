// Exercise the real streamed geometry with combat time frozen. Counts are
// potential occupants, not a guarantee that the actor budget wakes them all.
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {Game} from '../src/game.js'
import {Land} from '../src/tiles.js'
import {branchFrame} from '../src/underworld-branch.js'
import {useDoor} from '../src/interaction.js'
import {withinReach} from '../src/vicinity.js'
import {dist,lerp,sub,tile} from '../src/geo.js'

function inspect(w,land,f){
  const {q,branch:b,low,top}=branchFrame(f)
  const g=new Game({seed:w.seed,town:w.home.name,p:q(0,0),centre:q(0,0),yaw:0},{mode:'survival',nonce:7})
  const load=p=>{
    if(g.space.get(p))return
    const d=land.generate(...p.map(tile),0,'survival')
    assert.ok(d.base.data.every(Number.isFinite)&&d.near.data.every(Number.isFinite),'Invalid mesh '+d.key)
    g.integrate(d)
  }
  for(let x=-16;x<=68;x+=14)for(let z=0;z<=98;z+=14)load(q(x,z))
  const tiles=[...g.space.sectors.values()]
  const guards=tiles.flatMap(t=>t.spawns.filter(s=>s.metro===b.id))
  const bags=tiles.flatMap(t=>t.containers.filter(r=>r.id.startsWith(b.id+'/reserve/')))
  const doors=tiles.flatMap(t=>t.doors.filter(d=>d.id===b.id+'/security'))
  assert.equal(doors.length,1)
  assert.equal(bags.length,4)
  assert.ok(guards.length>=30)
  assert.equal(new Set(guards.map(s=>s.id)).size,guards.length)
  for(const s of guards){
    assert.ok(g.space.metro(s.p,s.y)&&!g.space.solid(s.p,s.y,.34,1.74),'guard '+s.id)
  }
  const points=[[0,0],[0,36],[5,36],[5,56],[26,56]]
  for(let j=0;j<b.depth/8-1;j++){
    const x=j%2?30:26
    points.push([x,j%2?85:63],[x,j%2?63:85])
  }
  const end=b.depth%16?63:85
  points.push([-6,end],[-6,20],[41,20],[41,30],[45.84,30])
  let samples=0,metres=0
  g.p=q(0,0);g.y=top
  const walk=path=>{
    for(const [x,z] of path){
      const a=g.p,c=q(x,z),len=dist(a,c),n=Math.ceil(len/.146)
      for(let i=1;i<=n;i++){
        const target=lerp(a,c,i/n)
        const y=g.y
        g.p=g.space.move(g.p,sub(target,g.p),y,.33,1.74)
        g.y=g.footing(.033)
        if(dist(g.p,target)>.01||Math.abs(y-g.y)>.2||g.swimming)
          throw Error('Blocked toward '+[x,z]+' at '+[...g.p,y]+' reached '+g.y)
        samples++
      }
      metres+=len
    }
  }
  walk(points)
  assert.ok(Math.abs(g.y-low)<.01)
  assert.ok(g.space.project(g.p,g.y+1.4,q(49,30),low+1.4)<.5)
  assert.ok(useDoor(g,doors[0]))
  const items={}
  for(const z of [27,33]){
    walk([[57,30],[57,z],[59,z]])
    const bag=bags.find(c=>dist(c.p,q(60,z))<.02)
    assert.ok(bag&&withinReach(g,bag),'unreachable case at '+z)
    for(const [key,n] of Object.entries(g.peekLoot(bag)))items[key]=(items[key]||0)+n
    walk([[57,z],[57,30]])
  }
  assert.ok(items.ammo>0)
  assert.equal(!!items.vaultRation,b.depth>=32)
  assert.equal(!!items.vaultSerum,b.depth===40)
  // Come back via the other security gallery and the far track door.
  walk([[41,30],[41,40],[-6,40],[-6,end]])
  walk(points.slice(3,points.findIndex(([x])=>x===-6)).reverse())
  const far=b.portals.length===2?52:0
  walk([[47,56],[47,36],[far,36],[far,0]])
  assert.ok(Math.abs(g.y-b.portals.at(-1).y)<.02)
  return {code:b.code,id:b.id,type:b.type,depth:b.depth,sectors:tiles.length,guards:guards.length,
    metres:Math.round(metres*10)/10,samples,items}
}

const w=new World('Halcyon'),land=new Land(w),city=process.argv.includes('--city')
const branches=w.underworld(w.home).tunnels.filter(f=>f.underworld.branch)
const selection=branches.filter(f=>city||['B-07','L-25'].includes(f.underworld.branch.code))
const results=[]
for(const f of selection){
  try{results.push(inspect(w,land,f))}
  catch(e){
    process.exitCode=1
    results.push({id:f.id,error:String(e)})
    console.error(f.id,e)
  }
  if(results.length%10===0)global.gc?.()
}
assert.ok(city?results.length>0:results.length===2)
console.log(JSON.stringify({generator:GENERATOR_ID,results},null,2))
