import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {centerBox,contains,segDist2} from '../Elsewhere/src/math.js'
import {Game} from '../src/game.js'
import {Land} from '../src/tiles.js'
import {chooseSpawn} from '../src/spawn.js'
import {dist,heading,sub,tile} from '../src/geo.js'
import {publicLevel} from '../src/itinerary.js'
import {mapPlaces} from '../src/map-places.js'
import {markSurvey} from '../src/map-return.js'
import {depositSite,depositSites} from '../src/world-depth/id/client/deposit.js'
import {choiceIntent} from '../src/interaction-choice.js'
import {depositPanel} from '../src/deposit-panel.js'
import {reservationPlace,stillInstalled} from '../src/deposit-location.js'
import {depositBalance} from '../src/world-depth/cash/client/deposit.js'
import {operateDeposit} from '../src/deposit-control.js'
import {fieldAction,fieldLog,noteColours} from '../src/field-log.js'
import {icon} from '../src/icons.js'
import {FieldMap} from '../src/map.js'
import {exportRun,runId} from '../src/saves.js'
import {readBackup,saveLocal} from '../src/run-session.js'
import {input,aimAt} from './fixture.mjs'

function pressDeposit(app,key){
  return operateDeposit(app,app.data.site.serial+'/'+key)
}

// Trace only the map's public Trail marks, using the actual FieldMap
// projection and colours. A waypoint and the player's arrow do not count.
function drawn(g,at){
  const marks=[],ink=[]
  let arc
  const ctx=new Proxy({
    beginPath(){arc=null},
    arc(x,y,r){arc={x,y,r}},
    measureText(text){return {width:8*text.length}},
    fillText(text){if(this.fillStyle===noteColours.Trail)ink.push(text)},
    fill(){if(arc&&this.fillStyle===noteColours.Trail)marks.push({...arc,colour:this.fillStyle})}
  },{get:(o,k)=>o[k]??(()=>{})})
  const nodes={fieldmap:{clientWidth:960,clientHeight:560,getContext:()=>ctx},routestatus:{},mapNote:{}}
  const fields={Path2D:class{moveTo(){}lineTo(){}closePath(){}addPath(){}},document:{getElementById:k=>nodes[k]}}
  const old=new Map(Object.keys(fields).map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]))
  try{
    Object.assign(globalThis,fields)
    const map=new FieldMap({game:g,panelId:'map'})
    map.center=at.slice()
    map.draw()
    return {marks,ink}
  }finally{
    for(const [k,d] of old){
      if(d)Object.defineProperty(globalThis,k,d)
      else delete globalThis[k]
    }
  }
}

const marker=g=>mapPlaces(g,g.p,{},[],null).find(r=>r.name.startsWith('Deposit terminal · '))
const archive=g=>mapPlaces(g,g.p,{},[],null,'journal')
const xyz=(p,y)=>[p[0],y,p[1]]

function load(seed,reverse,saved){
  const world=new World(seed,{cacheScale:.06})
  const cells=[[-1,-1],[-1,0],[0,-1],[0,0]]
  for(const [i,j] of reverse?cells.toReversed():cells)world.chunk(i,j,17)
  const home=world.home.p
  const site=depositSite(world)
  assert.equal(site.ok,true)
  const here=[...site.approach.path,...site.approach.use,site.mount.center]
  const sectors=[...new Map(here.map(p=>[p.map(tile).join(','),p.map(tile)])).values()]
  const g=new Game({...chooseSpawn(world,0,home),seed},{mode:'explore',nonce:0,testKit:false,saved})
  const land=new Land(world)
  for(const [i,j] of reverse?sectors.toReversed():sectors)g.integrate(land.generate(i,j,0,'explore','full',0))
  g.readyAtSpawn(!!saved,!saved)
  const sector=g.space.get(site.mount.center),machine=sector.depositMachine
  const expected=depositSites(world).sites.filter(s=>g.space.get(s.mount.center)).map(s=>s.entity)
  assert.deepEqual([...g.space.depositMachines].map(item=>item.id).sort(),expected.sort())
  assert.equal(machine.id,site.entity)
  assert.deepEqual(machine.site,site)
  const records=world.query(centerBox(home,320),17)
  const feature=id=>{
    const rows=records.filter(f=>f.id===id)
    assert.equal(rows.length,1)
    return rows[0]
  }
  const shop=feature(site.siteId),lot=feature(site.doorId.slice(0,-5))
  const door=feature(site.doorId),path=feature(site.approach.accessId)
  assert.equal(shop.tags.name,site.branch)
  assert.equal(shop.tags.amenity||shop.tags.shop,site.kind)
  assert.equal(shop.id,lot.id+'/business')
  assert.equal(door.id,lot.id+'/door')
  assert.equal(path.id,lot.id+'/access')
  assert.deepEqual(door.p[0],path.p.at(-1))
  assert.deepEqual(door.p[0],site.approach.door)
  assert.ok(contains(shop.p[0],lot.p))
  assert.ok(!contains(machine.p,lot.p))
  assert.ok(lot.p.some((p,i)=>segDist2(site.mount.wall,p,lot.p.at(i-1))<1e-10))
  assert.ok(Math.abs(dist(door.p[0],site.mount.wall)-2.4)<1e-6)
  assert.ok(Math.abs(dist(site.mount.wall,machine.p)-.32)<1e-6)
  assert.deepEqual(xyz(machine.p,world.groundAt(...machine.p)),site.at)
  assert.equal(site.level,0)
  assert.deepEqual(marker(g).p,machine.stand)
  const app={game:g,save(){this.saved=g.snapshot()}}
  g.onPanel=(panelId,data)=>Object.assign(app,{panelId,data})
  return {g,app,machine,site,home}
}

function walk(g,point){
  // A long stretch between junctions can exceed 40 s at the slow setting.
  // Allow a metre per second and still fail if the player stops advancing.
  const limit=30*Math.ceil(2+dist(g.p,point))
  let left=dist(g.p,point)
  for(let n=0;dist(g.p,point)>.085;n++){
    if(n&&n%90===0){
      assert.ok(dist(g.p,point)<left-.1,'blocked walk to '+JSON.stringify(point))
      left=dist(g.p,point)
    }
    if(n>limit)assert.fail(JSON.stringify([g.p,point,g.y,g.room?.id]))
    g.camYaw=heading(sub(point,g.p))
    g.time+=1/30
    g.walk({...input,w:true,slow:true},1/30)
    assert.ok(!g.swimming&&!g.dead&&!g.driving&&!g.vault)
  }
  for(let n=0;n<7;n++)g.walk(input,1/30)
  g.updateContext()
  assert.ok(dist(g.p,point)<.19)
}
function focus({g,machine,app}){
  aimAt(g,machine.p,machine.y+1.2)
  assert.equal(g.prompt?.action,'deposit')
  assert.equal(g.interact(false,choiceIntent(g)),true)
  assert.equal(app.panelId,'deposit')
  assert.equal(app.data,machine)
  const ui=depositPanel(g,machine.site)
  assert.ok(ui.includes(icon('pin',24)))
  assert.ok(ui.includes(machine.site.branch))
}
async function trip(seed,reverse){
  const scene=load(seed,reverse),{g,app,machine,site,home}=scene
  assert.deepEqual(g.p,home)
  const pin=marker(g)
  const before=new Set(archive(g).map(o=>o.key))
  assert.ok(markSurvey(g,pin.p,pin.name))
  assert.deepEqual(g.marker,machine.stand)
  const distance=dist(g.p,machine.p)
  assert.ok(distance>1.8)
  assert.equal(pressDeposit({...app,panelId:'deposit',data:machine},'open').reason,'access_denied')
  const here=g.snapshot()
  const denied=pressDeposit({...app,panelId:'deposit',data:machine},'remember')
  assert.equal(denied.reason,'access_denied')
  assert.deepEqual(g.snapshot(),here)
  const original=drawn(g,machine.stand)
  assert.deepEqual(original.marks,[])
  const route=[...site.approach.path,...site.approach.use.slice(1)]
  for(const p of route.slice(1))walk(g,p)
  const level=publicLevel(g),feet=dist(g.p,machine.p)
  assert.equal(level,site.level)
  assert.ok(feet<1.8&&dist(g.p,machine.stand)<.19)
  const listed=mapPlaces(g,g.p,{},[],null).filter(r=>dist(r.p,machine.stand)<.01)
  assert.equal(listed.length,1)
  assert.equal(listed[0].location,'Here')
  assert.deepEqual(archive(g).map(o=>o.key),[...before])
  focus(scene)
  const ui=depositPanel(g,machine.site)
  assert.ok(ui.includes('data-do="deposit:1/remember"')&&ui.includes(icon('book')))
  assert.equal(pressDeposit({...app,online:true},'remember').reason,'access_denied')
  assert.equal(pressDeposit({...app,data:structuredClone(machine)},'remember').reason,'access_denied')
  const full=g.fieldNotes
  g.fieldNotes=Array.from({length:48},(_,i)=>({kind:'Trail',text:'Walk '+i,p:home.slice()}))
  assert.equal(pressDeposit(app,'remember').reason,'journal_full')
  assert.equal(g.fieldNotes.length,48)
  if(full)g.fieldNotes=full
  else delete g.fieldNotes
  // Use the real local checkpoint and refuse the first storage request.
  // Retry while the note is still visible and never duplicate its marker.
  let writes=0
  app.records={put(){return {saved:++writes>1,checkpoint:true,catalogue:true}}}
  app.save=()=>saveLocal(app,g)
  const remember=()=>{
    const result=pressDeposit(app,'remember')
    app.depositNotice=result.message
    return result
  }
  const savedNote=remember()
  assert.ok(savedNote.ok&&savedNote.changed)
  assert.doesNotMatch(savedNote.message,/Saved/)
  assert.equal(remember().checkpoint,savedNote.checkpoint)
  assert.equal(await savedNote.checkpoint,false)
  assert.equal(writes,1)
  assert.equal(app.saved,undefined)
  assert.match(app.depositNotice,/Could not confirm this save/)
  assert.equal(g.fieldNotes.length,1)
  const retry=remember()
  assert.ok(retry.ok&&!retry.changed)
  if(reverse)app.depositNotice='Newer command'
  assert.equal(await retry.checkpoint,true)
  assert.equal(writes,2)
  if(reverse)assert.equal(app.depositNotice,'Newer command')
  else assert.match(app.depositNotice,/Saved in Field notes/)
  assert.deepEqual(app.saved.fieldNotes,g.fieldNotes)
  assert.equal(g.depositAccount,undefined)
  const again=pressDeposit(app,'remember')
  assert.ok(again.ok&&!again.changed&&!again.checkpoint)
  assert.equal(writes,2)
  assert.equal(g.fieldNotes.length,1)
  const opened=pressDeposit(app,'open')
  assert.ok(opened.ok&&opened.changed&&opened.balance.protected===0)
  assert.equal(pressDeposit(app,'open').reason,'account_exists')
  const label='Terminal · '+site.branch
  assert.equal(g.fieldNotes.length,1)
  assert.ok(fieldLog(g).includes(label))
  const note=archive(g).find(o=>o.name.includes(label))
  assert.deepEqual(note.p,machine.stand)
  app.panelId=null
  for(const p of route.slice(0,-1).reverse())walk(g,p)
  assert.ok(dist(g.p,home)<.19)
  assert.ok(markSurvey(g,home,'Departure'))
  const image=drawn(g,machine.stand)
  assert.deepEqual(image.marks,[{x:480,y:280,r:5,colour:noteColours.Trail}])
  const state=g.snapshot()
  const {saved}=await readBackup(new Blob([await exportRun(state)]),()=>true)
  const cold=load(seed,!reverse,saved)
  const h=cold.g
  assert.equal(runId(h),runId(g))
  assert.deepEqual(h.depositAccount,g.depositAccount)
  assert.deepEqual(h.fieldNotes,g.fieldNotes)
  assert.ok(fieldLog(h).includes(label))
  assert.deepEqual(archive(h).find(o=>o.name.includes(label)).p,cold.machine.stand)
  assert.deepEqual(drawn(h,cold.machine.stand),image)
  assert.ok(fieldAction(cold.app,'recallNote',0))
  assert.deepEqual(h.marker,cold.machine.stand)
  for(const p of route.slice(1))walk(h,p)
  focus(cold)
  assert.equal(pressDeposit(cold.app,'open').reason,'account_exists')
  const repeated=pressDeposit(cold.app,'remember')
  assert.ok(repeated.ok&&!repeated.changed)
  assert.deepEqual(h.fieldNotes,saved.fieldNotes)
  assert.deepEqual(image.ink,[label])
  assert.equal(h.fieldNotes.length,1)
}

test('an on-foot terminal visit can save its public approach in Field notes and walk back after a cold load',async()=>{
  await trip('0',false)
  await trip('00',true)
})

// Both branches are part of the same generated city. Start at the existing
// public return, follow each route on foot and carry one hold between them.
function loadBranches(seed,reverse,saved){
  const world=new World(seed,{cacheScale:.12}),home=world.home.p
  const sites=[depositSite(world),depositSite(world,2)]
  for(const site of sites)assert.equal(site.ok,true,site.reason)
  const points=sites.flatMap(s=>[...s.approach.path,...s.approach.use,...s.approach.back.path,s.mount.center])
  const cells=[...new Map(points.map(p=>[p.map(tile).join(','),p.map(tile)])).values()]
  const g=new Game({...chooseSpawn(world,0,home),seed},{mode:'explore',nonce:0,testKit:false,saved})
  const land=new Land(world)
  for(const [i,j]of reverse?cells.reverse():cells)g.integrate(land.generate(i,j,0,'explore','full',0))
  g.readyAtSpawn(!!saved,!saved)
  if(!saved)g.bag.coins=40
  const app={game:g,writes:[],save(){this.writes.push(g.snapshot())}}
  g.onPanel=(panelId,data)=>Object.assign(app,{panelId,data})
  const machines=sites.map(site=>[...g.space.depositMachines].find(m=>m.id===site.entity))
  for(const [i,machine]of machines.entries()){
    assert.ok(g.space.depositMachines.has(machine),sites[i].branch)
    assert.deepEqual(machine.site,sites[i])
  }
  assert.notEqual(machines[0].id,machines[1].id)
  return {g,app,machines,sites,home}
}

function branchVisit(scene,n,restored=false){
  const {app,g,sites,machines}=scene
  const machine=machines[n],site=sites[n]
  if(!restored){
    const route=[...site.approach.path,...site.approach.use.slice(1)]
    for(const p of route.slice(1))walk(g,p)
  }
  assert.ok(dist(g.p,site.mount.stand)<.19)
  focus({app,g,machine})
}

function branchExit({g,app,sites,home},n){
  app.panelId=null
  const {use,back}=sites[n].approach
  for(const p of [...use.slice(0,-1).reverse(),...back.path.slice(1)])walk(g,p)
  assert.ok(dist(g.p,home)<.2)
}

for(const seed of ['0','00'])test('Two street terminals share the balance and keep reservations local on '+seed,async()=>{
  const first=loadBranches(seed,false)
  const [a,b]=first.sites
  const apply=(scene,key,expected=true)=>{
    const {app}=scene
    const count=app.writes.length
    const result=pressDeposit(app,key)
    assert.equal(result.ok,true,key+' '+result.reason)
    assert.equal(result.changed,expected,key)
    assert.equal(app.writes.length,count+Number(expected))
    return result
  }
  const refuse=(scene,key,reason)=>{
    const {app,g}=scene
    const before=g.snapshot(),n=app.writes.length
    const result=pressDeposit(app,key)
    assert.equal(result.reason,reason,key)
    assert.deepEqual(result.events,[])
    assert.equal(result.changed,false)
    assert.deepEqual(g.snapshot(),before)
    assert.equal(app.writes.length,n)
  }
  branchVisit(first,0)
  apply(first,'open')
  apply(first,'amount~10',false)
  apply(first,'reserve~0~10')
  const held=structuredClone(first.g.depositAccount)
  assert.equal(held.reservation.siteId,a.siteId)
  assert.equal(first.g.bag.coins,30)
  branchExit(first,0)
  branchVisit(first,1)
  const away=depositPanel(first.g,b)
  assert.match(away,/original terminal/)
  assert.ok(away.includes(a.branch)&&away.includes(b.branch))
  assert.ok(away.includes('Terminal 1')&&away.includes('Terminal 2'))
  assert.ok(away.includes('data-do="deposit:2/locate~1"'))
  const where=mapPlaces(first.g,first.g.p,{},[],null)
  assert.ok(where.some(row=>row.name.includes(a.branch)&&row.name.includes('on hold')&&dist(row.p,a.mount.stand)<.001))
  assert.ok(where.some(row=>row.name.includes(b.branch)&&!row.name.includes('on hold')&&dist(row.p,b.mount.stand)<.001))
  assert.doesNotMatch(depositPanel(first.g,b),/deposit:(cancel|confirm|reserve)~/)
  refuse(first,'confirm~1','wrong_terminal')
  refuse(first,'cancel~1','wrong_terminal')
  refuse(first,'reserve~1~5','pending_deposit')
  assert.deepEqual(first.g.depositAccount,held)
  const {saved}=await readBackup(new Blob([await exportRun(first.g.snapshot())]),()=>true)
  const next=loadBranches(seed,true,saved)
  const {g,app}=next
  assert.deepEqual(g.depositAccount,held)
  branchVisit(next,1,true)
  refuse(next,'confirm~1','wrong_terminal')
  refuse(next,'locate~0','stale_choice')
  refuse(next,'locate~01','stale_choice')
  const original=next.machines[0],here=next.machines[1]
  const originSector=g.space.get(original.p)
  assert.ok(stillInstalled(g,original)&&stillInstalled(g,here))
  assert.equal(stillInstalled(g,structuredClone(here)),false)
  const balance=depositBalance(g)
  assert.equal(reservationPlace(g,a,balance),undefined)
  const place=reservationPlace(g,b,balance)
  assert.deepEqual(place.stand,original.stand)
  assert.equal(place.siteId,a.siteId)
  const account=g.depositAccount
  g.depositAccount={...account,away:[original.id]}
  assert.equal(reservationPlace(g,b,depositBalance(g)),undefined)
  assert.doesNotMatch(depositPanel(g,b),/Mark original terminal/)
  refuse(next,'locate~1','stale_choice')
  g.depositAccount=account
  if(originSector!==g.space.get(here.p)){
    // A known approach can be marked with the original branch unloaded.
    g.space.remove(originSector.key)
    assert.equal(g.space.depositMachines.has(original),false)
    assert.equal(stillInstalled(g,original),false)
    assert.deepEqual(reservationPlace(g,b,balance),place)
    assert.ok(g.space.depositMachines.has(here))
  }
  apply(next,'locate~1')
  assert.deepEqual(g.marker,original.stand)
  assert.notDeepEqual(g.marker,original.p)
  assert.deepEqual(g.depositAccount,held)
  apply(next,'locate~1',false)
  refuse(next,'confirm~1','wrong_terminal')
  if(!g.space.get(original.p))g.space.add(originSector)
  branchExit(next,1)
  branchVisit(next,0)
  const committed=apply(next,'confirm~1')
  assert.equal(committed.balance.protected,10)
  assert.match(depositPanel(g,a),/Receipt #1 · Terminal 1/)
  refuse(next,'locate~1','stale_choice')
  assert.equal(committed.balance.available,30)
  apply(next,'confirm~1',false)
  branchExit(next,0)
  branchVisit(next,1)
  refuse(next,'confirm~1','stale_choice')
  apply(next,'amount~5',false)
  apply(next,'reserve~2~5')
  assert.equal(g.depositAccount.reservation.siteId,b.siteId)
  assert.equal(g.bag.coins,25)
  apply(next,'cancel~3')
  assert.equal(g.bag.coins,30)
  apply(next,'amount~20',false)
  apply(next,'reserve~4~20')
  const second=apply(next,'confirm~5')
  assert.equal(second.balance.protected,30)
  assert.match(depositPanel(g,b),/Receipt #3 · Terminal 2/)
  assert.equal(second.balance.available,10)
  assert.equal(g.bag.coins,10)
  const records=g.depositAccount.receipts
  assert.deepEqual(records.map(r=>[r.sink,r.amount,r.state]),[[a.entity,10,'commit'],[b.entity,5,'cancel'],[b.entity,20,'commit']])
  assert.deepEqual(g.depositAccount.settlements.map(r=>r.reservation.siteId),[a.siteId,b.siteId,b.siteId])
  const old=app.data
  g.space.remove(g.space.get(old.p).key)
  assert.equal(g.space.depositMachines.has(old),false)
  assert.equal(g.space.depositMachines.has(next.machines[0]),!!g.space.get(a.mount.center))
  refuse(next,'confirm~5','access_denied')
  const restored=(await readBackup(new Blob([await exportRun(g.snapshot())]),()=>true)).saved
  assert.deepEqual(restored.depositAccount,g.depositAccount)
})

test('A reserve button from the first branch cannot bind to a second terminal at the same account revision',()=>{
  const scene=loadBranches('00',false)
  const {app,g,sites}=scene
  branchVisit(scene,0)
  assert.ok(pressDeposit(app,'open').ok)
  const ui=depositPanel(g,sites[0])
  const key=ui.match(/data-do="deposit:([^"]*reserve~0~35)"/)?.[1]
  assert.ok(key)
  branchExit(scene,0)
  branchVisit(scene,1)
  const before=g.snapshot(),writes=app.writes.length
  const stale=operateDeposit(app,key)
  assert.equal(stale.ok,false)
  assert.equal(stale.reason,'stale_choice')
  assert.deepEqual(stale.events,[])
  assert.equal(app.writes.length,writes)
  assert.deepEqual(g.snapshot(),before)
})
