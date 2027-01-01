import test,{before} from 'node:test'
import assert from 'node:assert/strict'
import {pockets,stackSize} from '../src/packing.js'
import {readFileSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {PerspectiveCamera,Scene,ShaderMaterial,Vector4} from 'three'
import {readWorldSave} from '../Elsewhere/src/saves.js'
import {Crowd,library} from '../src/crowd.js'
import {infected} from '../src/horde.js'
import {bounds,rect} from '../src/geo.js'
import {paneKey} from '../src/windows.js'
import {costumeRow} from '../src/infected-costumes.js'
import {infectedRig} from '../src/infected-identity.js'
import {regionHit} from '../src/infected-hit.js'
import {arms} from '../src/injury.js'
import {outfits,occupationRoster,rewards} from '../src/professions.js'
import {attireCode} from '../src/wardrobe/encounters.js'
import {costumes} from '../src/wardrobe/costume-loot.js'
import {detail} from '../src/wardrobe/catalogue.js'
import {eyeHeight,lookThrough,markView,opticFov} from '../src/optics.js'
import {infectedInLens} from '../src/infected-lens.js'
import {occupationGuide,occupationLabel,occupationLink} from '../src/infected-guide.js'
import {noteOccupation,validOccupationBook} from '../src/infected-notes.js'
import {uniformPlate} from '../src/infected-plate.js'
import {makeAnimal} from '../src/habitats.js'
import {keepPrint} from '../src/finds.js'
import {album} from '../src/journal-panel.js'
import {items} from '../src/items.js'
import {takeNearby} from '../src/vicinity.js'
import {checkpoint} from '../src/coop-save.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {exportRun} from '../src/saves.js'
import {world,flat} from './fixture.mjs'

// Use the real animated figures, including their frustum, pose palette and
// visibility budget. No browser, canvas or GPU context is needed.
const crowd=new Crowd(),cam=new PerspectiveCamera(21,16/9,.1,250)
const view={quality:2,origin:[0,0],cam,scene:new Scene(),settings:{blood:true},
  depthMat:{uniforms:{wardrobe:{value:null}}},material:uniforms=>new ShaderMaterial({uniforms}),
  uniforms:{poses:{},soles:{value:Array.from({length:10},()=>new Vector4())}}}
before(async()=>{
  const names=['self','createImageBitmap','GAME_FILES']
  const old=names.map(k=>globalThis[k])
  try{
    globalThis.self=globalThis
    globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}})
    globalThis.GAME_FILES={rigs:Object.fromEntries(library.map(name=>[
      name,gzipSync(readFileSync('assets/characters/'+name+'.glb'),{level:1}).toString('base64')]))}
    await crowd.init(view)
    crowd.live.texture.onUpdate()
  }finally{
    names.forEach((k,i)=>{if(old[i]===undefined)delete globalThis[k];else globalThis[k]=old[i]})
  }
})
function focus(g,z,yaw=0){
  const eye=eyeHeight(g),target=(z.floorY??0)+1.21*z.scale
  g.camYaw=yaw;g.pitch=Math.atan2(eye-target,-z.p[1])
  cam.position.set(0,eye,0)
  cam.rotation.set(-g.pitch,-yaw,0,'YXZ')
  cam.fov=opticFov(66,g.glasses)
  cam.updateProjectionMatrix();cam.updateMatrixWorld()
  g.aim={p:g.p,y:eye,axis:cam.getWorldDirection(cam.up.clone()).toArray(),fov:cam.fov,aspect:cam.aspect}
  crowd.live.texture.clearUpdateRanges()
  crowd.sync(view,g)
  return infectedInLens(g)
}
function scene(walls=[]){
  const g=world({testKit:false},flat(0,0,walls))
  g.readyAtSpawn();g.clock=720
  g.bag.binoculars=1
  assert(lookThrough(g))
  const z=infected('street/front',[0,-19],g.seedInt,false,'MED-10')
  z.attire=attireCode(g.seedInt,z.id,{occupation:z.outfit,infected:true})
  z.gear='ruck'
  g.enemies=[z]
  return {g,z}
}

test('record the frontmost visible uniform using the displayed pose, without opening stock or changing a route',()=>{
  const {g,z}=scene()
  assert.equal(infectedInLens(g),null)
  const behind=infected('second',[0,-27],g.seedInt,false,'AGR-10')
  g.enemies.unshift(behind)
  const seen=focus(g,z)
  assert.equal(seen.job,'MED-10')
  assert.equal(seen.preset,102)
  assert.equal(seen.gear,'ruck')
  assert.match(occupationLabel(g,seen,'4×'),/Rare · Flight doctor.*Bonus · Skylark medical roll/)
  const bag=structuredClone(g.bag),before=g.snapshot().enemies,cache=structuredClone(g.cache)
  let writes=0
  g.onSave=()=>writes++
  const marker=g.marker=[9,7],route=g.route={legs:[]}
  assert(markView(g))
  assert.equal(writes,1)
  assert(markView(g))
  assert.equal(writes,1)
  assert.equal(g.route,route);assert.equal(g.marker,marker)
  assert.deepEqual(g.occupationBook,{'MED-10':[1,19,102,'ruck']})
  assert.equal(g.occupationBook[behind.outfit],undefined)
  assert.match(occupationLabel(g,seen,'4×'),/^✓ /)
  assert.deepEqual(g.snapshot().enemies,before)
  assert.deepEqual(g.bag,bag);assert.deepEqual(g.cache,cache)
  g.enemies=[]
  assert.equal(infectedInLens(g),null)
})

test('a wall, closed door, unstreamed ground, smoke, dark, missed reticle or fallen body blocks identification',()=>{
  const {g,z}=scene([{a:[-5,-9],b:[5,-9],y:0,h:3,r:.1,door:'shut'}])
  assert.equal(focus(g,z),null)
  g.space.open.add('shut')
  assert.equal(focus(g,z)?.job,z.outfit)
  assert.equal(focus(g,z,.4),null)
  const get=g.space.get.bind(g.space)
  g.space.get=p=>p[1]>-12&&p[1]<-8?undefined:get(p)
  assert.equal(focus(g,z),null)
  g.space.get=get
  g.effects.obscured=()=>true
  assert.equal(focus(g,z),null)
  delete g.effects.obscured
  // The opening car is parked 34 metres ahead on this empty street.
  z.p=[0,-37];g.glasses=8
  assert.equal(focus(g,z),null)
  z.p=[0,-29];g.glasses=2
  assert.equal(focus(g,z),null)
  g.glasses=8
  assert.equal(focus(g,z)?.job,z.outfit)
  g.clock=1410
  assert(g.dark);assert.equal(focus(g,z),null)
  g.clock=720;z.hp=0
  assert.equal(focus(g,z),null)
  assert.equal(g.occupationBook,undefined)
})

test('a clear pane permits a reading while a repair, observer in front or intervening hillside blocks it',()=>{
  const cut={x:4,w:1.5,b:.81,h:1.7,slot:0}
  const wall={room:'shop',a:[-4,-8],u:[1,0],out:[0,-1],wall:0,y:0,rise:3.14,levels:[[cut]]}
  const {g,z}=scene([{a:wall.a,b:[4,-8],r:.055,y:-.3,h:3.5,glazing:wall}])
  assert.equal(focus(g,z)?.job,z.outfit)
  const key=paneKey(wall,cut,0)
  g.space.patches.set(key,{})
  assert.equal(infectedInLens(g),null)
  g.space.patches.delete(key)
  g.peer={p:[0,-4],y:0,health:100}
  assert.equal(infectedInLens(g),null)
  g.peer.p[0]=2
  assert.equal(infectedInLens(g)?.job,z.outfit)
  g.space.height=p=>p[1]<-10&&p[1]>-15?2:0
  assert.equal(infectedInLens(g),null)
  assert(!g.brokenPanes[key])
})

test('a subterranean sightline stays open on its own platform and stops at the next deck',()=>{
  const tile=flat(),p=rect([0,-8],[1,0],24,28)
  tile.underground=[-16,-24].map(y=>({p,box:bounds(p),id:String(y),structure:{start:y},clearance:4}))
  const g=world({testKit:false},tile),z=infected('station',[0,-12],g.seedInt,false,'TRN-10')
  g.readyAtSpawn();g.y=-24;g.clock=720;g.bag.binoculars=1
  assert(lookThrough(g))
  z.metro='-24';z.floorY=g.y;g.enemies=[z]
  assert.equal(focus(g,z)?.job,z.outfit)
  z.metro='-16';z.floorY=-16
  assert.equal(focus(g,z),null)
  g.y=-16
  assert.equal(focus(g,z)?.job,z.outfit)
})

test('all eight specialists keep their own cap, chest and kit at every distance, including through the photo lens',()=>{
  const {g,z}=scene()
  g.glasses=8
  for(const job of Object.keys(rewards)){
    z.outfit=job
    z.attire=attireCode(g.seedInt,z.id,{occupation:job,infected:true})
    for(const [quality,d,photo] of [[0,5,false],[1,17,false],[2,28,true],[2,62,false]]){
      view.quality=quality
      z.p=[0,-d];g.photo=photo
      const seen=focus(g,z)
      assert.equal(seen?.job,d>60?undefined:job)
      const band=crowd.bands.find(b=>b.inFrame)
      assert.equal(crowd.fittings.used,0)
      assert.equal(band.geometry.attributes.crossPose.getW(0),costumeRow(job,infectedRig(z.model)))
      assert.equal(band.count,1)
    }
  }
  // An authoritative substitute suit still takes its normal fitted slot.
  z.p=[0,-5]
  for(const preset of [49,costumes[0].preset]){
    z.attire=attireCode(g.seedInt,z.id,{infected:true,militaryZone:true,preset})
    assert.equal(focus(g,z)?.preset,preset)
    assert.equal(crowd.fittings.used,1)
  }
})

test('a running arm crossing the chest keeps a stable reading while a hand alone gives none',()=>{
  const {g,z}=scene()
  Object.assign(z,{model:4,yaw:Math.PI+.58,speed:3.1,see:true})
  let crossing=0,edge=0
  for(let i=0;i<30;i++){
    z.phase=i*Math.PI/12;g.time=i/45
    for(const offset of [0,.015,-.015]){
      const seen=focus(g,z,offset)
      const front=regionHit(z,g.aim,0,crowd.live,true)
      if(!(front.part&arms))continue
      const core=regionHit(z,g.aim,0,crowd.live,true,true)
      if(core.part){crossing++;assert.equal(seen?.job,z.outfit)}
      else{edge++;assert.equal(seen,null)}
    }
  }
  assert(crossing>0&&edge>0)
})

test('a full street preserves the current crowd and fitting limits and scanning submits no new geometry',()=>{
  for(const [quality,size] of [[0,25],[1,100],[2,250]]){
    const {g,z}=scene()
    view.quality=quality
    for(let i=1;i<size;i++){
      const a=infected('line/'+i,[i%16-7.5,-22-Math.floor(i/16)],g.seedInt)
      a.attire=attireCode(g.seedInt,a.id,{infected:true,occupation:a.outfit})
      g.enemies.push(a)
    }
    assert.equal(focus(g,z)?.job,z.outfit)
    assert.equal(crowd.visibleCount,size)
    assert(crowd.fittings.used<=detail.budgets[quality])
    const before=crowd.bands.map(b=>[b.count,b.fittedCount,b.instanceMatrix.version])
    for(let i=0;i<12;i++)assert.equal(infectedInLens(g)?.job,z.outfit)
    assert.deepEqual(crowd.bands.map(b=>[b.count,b.fittedCount,b.instanceMatrix.version]),before)
    // An unsubmitted body still exists in the simulation.
    crowd.visible.splice(crowd.visible.findIndex(row=>row.z===z),1)
    assert.notEqual(infectedInLens(g)?.job,z.outfit)
  }
})

test('wildlife keeps priority and a bare point on the ground still sets a waypoint',()=>{
  const {g,z}=scene()
  assert(focus(g,z))
  const deer=makeAnimal('roe-deer',[0,-10],0,5)
  deer.y=.48
  g.wildlife.animals.push(deer)
  assert(markView(g))
  assert(g.sightings[deer.kind])
  assert.equal(g.occupationBook,undefined)
  g.wildlife.animals.length=g.enemies.length=0
  g.pitch=.15
  assert(markView(g));assert(g.marker[1]<-8)
})

test('the book, native album and supply links agree after export while a failed print commits nothing',async()=>{
  const {g,z}=scene()
  const seen=focus(g,z)
  assert(seen)
  const jpeg='data:image/jpeg;base64,/9j/'+'A'.repeat(84)
  let saves=0
  g.bag.camera=1
  g.onSave=()=>++saves
  assert(!keepPrint(g,'broken',g,seen))
  assert(!keepPrint(g,jpeg,g,seen,undefined,{}))
  assert(!g.occupationBook)
  assert(keepPrint(g,jpeg,g,seen))
  assert.equal(g.prints[0].subject,z.outfit)
  assert.equal(saves,1)
  const {progress}=await readWorldSave(await exportRun(validateSurvivor(g.snapshot())))
  const h=world({saved:validateSurvivor(progress)})
  h.readyAtSpawn(true)
  assert.deepEqual(h.occupationBook,g.occupationBook)
  const page=occupationGuide({},h)
  assert(page.includes(jpeg));assert.match(page,/1 \/ 200 recorded/)
  assert.match(album(h),/Flight doctor/)
  assert(occupationLink(h,null,'skylark')&&occupationLink(h,null,'ruck'))
  assert(!occupationLink(h,null,'redline'))
  const {personal,shared}=checkpoint(h,true)
  assert(!Object.hasOwn(shared,'occupationBook'))
  assert(!Object.hasOwn(personal,'occupationBook'))
  assert(!Object.hasOwn(checkpoint(h,false).personal,'occupationBook'))
  h.prints=[]
  assert(!occupationGuide({},h).includes(jpeg))
  assert(h.occupationBook[z.outfit])
})

test('all 200 plates use the public catalogue and preserve pocket odds, bonus utility and supply links',()=>{
  const {g}=scene(),plates=new Set()
  for(const job of Object.values(outfits)){
    const selected=job.id.slice(0,3)+'.'+job.id
    const page=occupationGuide({selected},g),plate=uniformPlate(job.id)
    assert.doesNotMatch(plate,/NaN|undefined|Infinity|<image|<script/i)
    assert(page.includes(plate))
    plates.add(plate)
    for(const [index,id] of job.loot.entries()){
      assert(occupationLink(g,selected,id))
      assert(page.includes('data-do="findGoods:'+id+'"'))
      assert(page.includes(occupationRoster.weights[index]+'%'))
    }
    if(job.rare){
      const bonus=rewards[job.id]
      assert(occupationLink(g,selected,bonus.id))
      assert(page.includes(items[bonus.id].name))
      assert(page.includes(bonus.note))
    }
  }
  assert.equal(plates.size,200)
})

test('a listed pocket item is a lead, while heavy armour and wearable costumes are explicit visual cues',()=>{
  const {g}=scene(),job='MED-01'
  const seen={job,range:6,preset:102,gear:null},id=outfits[job].loot[1]
  g.shopping=[{kind:'item',id,n:2}]
  assert.match(occupationLabel(g,seen,'4×'),/On list · .*35%/)
  g.bag[id]=2
  assert.doesNotMatch(occupationLabel(g,seen,'4×'),/On list/)
  assert.match(occupationLabel(g,{...seen,preset:49},'4×'),/Heavy armour/)
  const costume=costumes[0]
  seen.preset=costume.preset
  assert.match(occupationLabel(g,seen,'4×'),/Costume · /)
  assert(noteOccupation(g,seen))
  assert(occupationLink(g,null,costume.id))
  assert(!occupationLink(g,null,costumes[1].id))
})

function belongings(g,job,ref=job){
  const z=infected('worker/'+ref,[0,-1.5],g.seedInt,false,job)
  delete z.gear
  g.enemies.push(z)
  g.horde.hurt(z,200)
  g.horde.prune(true)
  return g.drops.find(f=>f.id==='drop/'+z.id)
}

test('all eight recovery stamps require actual receipt, including direct wear, and outlast the items',async()=>{
  const g=world({testKit:false})
  g.readyAtSpawn()
  for(const [job,{id,slot}] of Object.entries(rewards)){
    const f=belongings(g,job)
    const before=g.occupationRewards
    assert.equal(takeNearby(g,f.id,id,1,!!slot),1)
    if(slot)assert.equal(g.equip[slot],id)
    assert.notEqual(g.occupationRewards,before)
    assert.equal(g.occupationRewards.at(-1),job)
    assert.equal(takeNearby(g,f.id,id),0)
    assert(g.give(id,-1))
  }
  assert(!g.occupationBook)
  const first=g.occupationRewards
  const second=belongings(g,'TRN-10','another')
  assert.equal(takeNearby(g,second.id,'departure'),1)
  assert.equal(g.occupationRewards,first)
  const {progress}=await readWorldSave(await exportRun(validateSurvivor(g.snapshot())))
  const h=world({saved:validateSurvivor(progress)})
  assert.deepEqual(h.occupationRewards,Object.keys(rewards))
  const {personal,shared}=checkpoint(h,true)
  assert(!Object.hasOwn(shared,'occupationRewards'))
  assert(!Object.hasOwn(personal,'occupationRewards'))
  assert(!Object.hasOwn(checkpoint(h,false).personal,'occupationRewards'))
  assert.match(occupationGuide({selected:'rare.MED-10'},h),/0 \/ 8 seen · 8 \/ 8 recovered/)
  assert.match(occupationGuide({selected:'rare.MED-10'},h),/★ Skylark medical roll/)
})

test('no recovery from a bag, a rejected request, a pocket item, another source or a mirrored drop',()=>{
  const g=world({testKit:false})
  g.readyAtSpawn()
  const f=belongings(g,'GAR-10'),id='redline'
  assert.equal(takeNearby(g,f.id,outfits[f.outfit].loot.find(k=>g.cache[f.id][k])),1)
  g.bag={coins:pockets*stackSize('coins')}
  assert.equal(takeNearby(g,f.id,id),0)
  assert(g.give('coins',-99))
  g.coopWorld={requestLoot:()=>true}
  assert.equal(takeNearby(g,f.id,id),0)
  delete g.coopWorld
  assert(g.give(id,1))
  const trade=g.addDrop([0,1],'dropped',null,{[id]:1})
  assert.equal(g.transfer(trade,id),1)
  const mirror=g.addDrop([0,1],'infected','party/mirror',null,0,null,null,'GAR-10')
  assert.equal(g.transfer(mirror,id),1)
  assert(!g.occupationRewards)
  assert(g.cache[f.id][id])
  assert.equal(takeNearby(g,f.id,id),1)
  assert.deepEqual(g.occupationRewards,['GAR-10'])
})

test('a marked specialist leaves an independently recoverable bonus across partial looting, cleanup and reload',async()=>{
  const {g,z}=scene()
  assert(focus(g,z));assert(markView(g))
  const key='drop/'+z.id
  z.p=[0,-1.5]
  g.horde.hurt(z,200)
  for(let i=0;i<60;i++){g.time+=1/30;g.horde.update(1/30)}
  const f=g.drops.find(row=>row.id===key)
  assert.equal(f.kind,'infected')
  const regular=outfits[z.outfit].loot.find(k=>g.cache[key][k])
  assert.equal(takeNearby(g,key,regular),1)
  assert(!g.occupationRewards)
  g.time+=50;g.horde.prune()
  assert.equal(f.kind,'dropped')
  const {progress}=await readWorldSave(await exportRun(validateSurvivor(g.snapshot())))
  const h=world({saved:validateSurvivor(progress)})
  h.readyAtSpawn(true)
  assert.deepEqual(h.occupationBook,g.occupationBook)
  assert(!h.occupationRewards)
  assert.equal(takeNearby(h,key,'skylark'),1)
  assert.equal(takeNearby(h,key,'skylark'),0)
  assert.deepEqual(h.occupationRewards,['MED-10'])
  assert.match(occupationGuide({},h),/1 \/ 8 seen · 1 \/ 8 recovered/)
})

test('locally accepted shared stock and the authoritative seat never mint solo recovery stamps',()=>{
  for(const role of [{serverReplica:true},{seatId:0},{coopWorld:{requestLoot:()=>false}}]){
    const g=world({testKit:false})
    g.readyAtSpawn()
    const f=belongings(g,'PST-10')
    Object.assign(g,role)
    assert.equal(g.wearFrom(f,'routezero'),1)
    assert(g.bag.routezero)
    assert(!g.occupationRewards)
    assert.match(occupationGuide({online:true},g),/available in solo runs/)
  }
})

test('old saves need no new field, bad records fail closed and a private visit grants no stock or server action',()=>{
  const {g,z}=scene(),legacy=g.snapshot()
  assert(!Object.hasOwn(legacy,'occupationBook'))
  validateSurvivor(legacy)
  const invalid=[null,[],{'BAD-01':[1,1,1,null]},{'MED-01':[1,7,1,'skylark']},{'MED-01':[1,91,1,null]},
    {'MED-01':[1,4,2048,null]},{'MED-01':[1,7,1,null,'actor']},JSON.parse('{"__proto__":[1,2,3,null]}')]
  for(const occupationBook of invalid){
    assert(!validOccupationBook(occupationBook))
    assert.throws(()=>validateSurvivor({...legacy,occupationBook}),/infected field guide|survivor data/)
  }
  for(const occupationRewards of [null,{},['MED-01'],['skylark'],['constructor'],['MED-10','MED-10']])
    assert.throws(()=>validateSurvivor({...legacy,occupationRewards}),/specialist rewards/)
  assert(focus(g,z));g.serverReplica=true
  g.onSave=()=>assert.fail('online observations are local')
  assert(markView(g))
  assert.match(occupationGuide({online:true},g),/last for this visit/)
  assert(!g.bag.skylark)
})
