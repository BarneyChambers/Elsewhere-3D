import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'
import {dist,dot,lerp,sub,tile,tileAt} from '../src/geo.js'
import {STRIDE,T} from '../src/mesh.js'
import {addDepositMachine} from '../src/deposit-machine.js'
import {packSectorObstacles,unpackObstacles} from '../src/sector-packet.js'
import {depositSite} from '../src/world-depth/id/client/deposit.js'

function screenVertices(tile,item){
  let count=0
  const {data}=tile.base
  for(let i=0;i<data.length;i+=STRIDE){
    if(data[i+8]!==T.display||data[i+1]<item.y+1.1||data[i+1]>item.y+1.42)continue
    const p=[data[i]+tile.origin[0],data[i+2]+tile.origin[1]]
    if(dist(p,item.p)<.46&&dot([data[i+3],data[i+5]],item.facing)>.99)count++
  }
  return count
}

function checkSector(seed,pass){
  const world=new World(seed,{cacheScale:.21})
  const site=depositSite(world)
  assert.equal(site.ok,true,site.reason)
  const [x,z]=site.mount.center
  const sector=new Land(world).generate(tile(x),tile(z),0,'explore',pass)
  const machine=sector.depositMachine
  // A provider attached after the first survey must stop reuse of the
  // cached local site before a replacement sector can emit a second kiosk.
  Object.defineProperty(world,'roleSource',{get:()=>assert.fail('untrusted external provider'),configurable:true})
  assert.equal(addDepositMachine({world,origin:sector.origin,entrances:[{}]},'explore'),undefined)
  delete world.roleSource
  assert.equal(machine.id,site.entity)
  assert.deepEqual(machine.site,site)
  assert.equal(tileAt(machine.p),sector.key)
  assert.equal(Object.isFrozen(machine),true)
  assert.ok(screenVertices(sector,machine)>=4)

  // The worker serialises collision boxes. Preserve both the ID used to
  // exclude the machine from its own use ray and its solid footprint.
  const transfer=[]
  packSectorObstacles(sector,transfer)
  const packet=structuredClone(sector,{transfer})
  if(packet.solids.boxes)packet.solids=unpackObstacles(packet.solids)
  const {id,p,y,stand}=packet.depositMachine
  assert.equal(packet.solids.filter(w=>w.entity===id).length,4)
  const space=new Space()
  space.add(packet)
  assert.ok(space.insideObstacle(p,y,1.68))
  const eye=space.height(stand)+1.55
  assert.ok(space.cast(stand,eye,p,y+1.24,.025)<.9)
  assert.equal(space.cast(stand,eye,p,y+1.24,.025,id),1)

  const walk=(a,b)=>{
    assert.equal(space.solid(a,space.height(a)),false)
    assert.ok(dist(space.move(a,sub(b,a),space.height(a)),b)<.001)
  }
  const {use,door}=site.approach
  assert.deepEqual(use.at(-1),stand)
  for(let i=1;i<use.length;i++){
    walk(use[i-1],use[i])
    walk(use[i],use[i-1])
  }
  // Approach the ordinary shop door without requiring the shop to be open.
  const turn=site.mount.breakaway
  walk(turn,lerp(turn,door,.6))
}

test('The Explore deposit machine is visible, solid and accessible after worker transfer',()=>{
  checkSector('0','coarse')
  checkSector('00','full')
  checkSector('2','coarse') // Ground lowered by the completed pavement
  checkSector('9','full') // Nearest shop straddles a sector boundary
})

test('Other modes skip the entire terminal survey',()=>{
  const sector={get world(){return assert.fail('survey outside Explore')}}
  for(const mode of [undefined,'survival','horde','near','coarse'])
    assert.equal(addDepositMachine(sector,mode),undefined)
})

test('Two branches on one street keep separate collision, screens and release in both worker passes',()=>{
  const world=new World('00',{cacheScale:.11})
  const a=depositSite(world),b=depositSite(world,2)
  assert.equal(tileAt(a.mount.center),tileAt(b.mount.center))
  const space=new Space(),land=new Land(world)
  let old=[]
  for(const pass of ['coarse','full']){
    const source=land.generate(...a.mount.center.map(tile),0,'explore',pass)
    assert.deepEqual(source.depositMachines.map(m=>m.site),[a,b])
    for(const m of source.depositMachines)assert.ok(screenVertices(source,m)>=4)
    const transfer=[]
    packSectorObstacles(source,transfer)
    const packet=structuredClone(source,{transfer})
    if(packet.solids.boxes)packet.solids=unpackObstacles(packet.solids)
    assert.equal(packet.depositMachine,packet.depositMachines[0])
    space.add(packet)
    assert.equal(space.depositMachines.size,2)
    for(const machine of old)assert.ok(!space.depositMachines.has(machine))
    old=packet.depositMachines
    for(const m of old){
      assert.ok(space.depositMachines.has(m))
      assert.equal(packet.solids.filter(w=>w.entity===m.id).length,4)
      assert.ok(space.insideObstacle(m.p,m.y,1.68))
      const feet=space.height(m.stand)
      assert.ok(!space.solid(m.stand,feet,.33,1.74))
      assert.equal(space.cast(m.stand,feet+1.55,m.p,m.y+1.24,.025,m.id),1)
      assert.ok(space.cast(m.stand,feet+1.55,m.p,m.y+1.24,.025,old.find(other=>other!==m).id)<.9)
    }
  }
  space.remove(tileAt(a.mount.center))
  assert.equal(space.depositMachines.size,0)
})
