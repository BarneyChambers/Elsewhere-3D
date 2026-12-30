import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {chooseSpawn} from '../src/spawn.js'
import {tile,dist} from '../src/geo.js'
import {Game} from '../src/game.js'
import {choiceIntent} from '../src/interaction-choice.js'
import {mapPlaces} from '../src/map-places.js'
import {depositSite} from '../src/world-depth/id/client/deposit.js'
import {depositBalance} from '../src/world-depth/cash/client/deposit.js'
import {operateDeposit,leaveDeposit} from '../src/deposit-control.js'
import {depositPanel} from '../src/deposit-panel.js'
import {backupBody,readBackup,saveLocal} from '../src/run-session.js'
import {validateSurvivor} from '../src/survivor-save.js'

function pressDeposit(app,key){
  return operateDeposit(app,app.data.site.serial+'/'+key)
}

const active=()=>true
const html=app=>depositPanel(app.game,app.data.site)
const read=async body=>(await readBackup(new Blob([body]),active)).saved
const backup=app=>backupBody(app,null,active)

function arrive(world,site,saved){
  const {stand,center}=site.mount
  const start={...chooseSpawn(world,0,stand),seed:world.seed}
  const game=new Game(start,{mode:'explore',nonce:0,saved})
  const sector=new Land(world).generate(...center.map(tile),0,'explore','coarse')
  game.integrate(sector)
  game.readyAtSpawn(!!saved,!saved)
  if(!saved){
    game.p=stand.slice()
    game.y=game.space.height(stand)
    game.camYaw=game.yaw=Math.atan2(center[0]-stand[0],stand[1]-center[1])
    game.pitch=0
    game.bag.coins=100
  }
  const writes=[]
  const records={put(state){
    writes.push(structuredClone(validateSurvivor(state)))
    return {saved:true,checkpoint:true,catalogue:true}
  }}
  const app={game,records,writes,sector,save(){this.write=saveLocal(this,game)}}
  game.onPanel=(id,item)=>{app.panelId=id;app.data=item}
  focus(app)
  return app
}

function focus(app){
  const {game:g,sector}=app
  g.updateContext()
  assert.equal(g.prompt?.action,'deposit')
  assert.equal(g.interact(false,choiceIntent(g)),true)
  assert.equal(app.panelId,'deposit')
  assert.equal(app.data,sector.depositMachine)
  const place=mapPlaces(g,g.p,{},[],null).find(p=>p.name.includes('Deposit terminal'))
  assert.ok(place&&dist(place.p,app.data.stand)<.001)
}

async function click(app,action,changes=true){
  assert.ok(html(app).includes('data-do="deposit:'+app.data.site.serial+'/'+action+'"'),action)
  const before=app.writes.length
  const reply=pressDeposit(app,action)
  assert.equal(reply.ok,true,reply.reason)
  assert.equal(reply.changed,changes)
  if(changes)assert.equal(await app.write,true)
  assert.equal(app.writes.length,before+Number(changes))
}

function refuse(app,key,reason='access_denied'){
  const before=JSON.stringify([app.game.bag,app.game.depositAccount,app.writes])
  const result=pressDeposit(app,key)
  assert.equal(result.reason,reason)
  assert.deepEqual(result.events,[])
  assert.equal(result.changed,false)
  assert.equal(JSON.stringify([app.game.bag,app.game.depositAccount,app.writes]),before)
}

for(const seed of ['0','00'])test('Walk up, reserve, exit and restore one deposit on '+seed,async()=>{
  const world=new World(seed,{cacheScale:.08})
  const site=depositSite(world)
  const app=arrive(world,site)
  const {game:g,data}=app
  assert.equal(Object.hasOwn(g.snapshot(),'depositAccount'),false)
  assert.ok(html(app).includes(site.branch))
  app.online={}
  refuse(app,'open')
  app.online=null
  g.guest=true
  refuse(app,'open')
  g.guest=false
  g.serverReplica=true
  g.roadSeat='front'
  assert.ok(!mapPlaces(g,g.p,{},[],null).some(p=>p.name.includes('Deposit terminal')))
  refuse(app,'open')
  delete g.roadSeat
  delete g.serverReplica
  assert.match(depositPanel(g,data.site,'Try a smaller amount'),/role="alert">Try a smaller amount/)
  const here=g.p
  g.p=[here[0]+5,here[1]]
  refuse(app,'open')
  g.p=here
  const look=g.camYaw
  g.camYaw+=Math.PI
  refuse(app,'open')
  g.camYaw=look
  await click(app,'open')
  await click(app,'amount~20',false)
  await click(app,'reserve~0~20')
  await click(app,'confirm~1')
  assert.deepEqual(depositBalance(g),{ok:true,pocket:80,available:80,protected:20,pending:null,revision:2})
  await click(app,'reserve~2~35')
  assert.equal(g.bag.coins,45)
  leaveDeposit(g)
  app.panelId=null
  refuse(app,'confirm~3')
  focus(app)
  assert.match(html(app),/35 coins reserved/)
  const corrupted=structuredClone(g.snapshot())
  corrupted.depositAccount.pending[0].amount=40
  assert.throws(()=>validateSurvivor(corrupted),/deposit account/i)
  const held=await read(await backup(app))
  assert.equal(held.depositAccount.revision,3)
  assert.equal(held.bag.coins,45)
  g.space.remove(app.sector.key)
  assert.equal(g.space.depositMachines.size,0)
  refuse(app,'confirm~3')

  const reopened=arrive(new World(seed,{cacheScale:.08}),site,held)
  assert.notEqual(reopened.data,data)
  assert.match(html(reopened),/Confirm 35 coins/)
  await click(reopened,'confirm~3')
  const result=depositBalance(reopened.game)
  assert.deepEqual(result,{ok:true,pocket:45,available:45,protected:55,pending:null,revision:4})
  assert.equal(pressDeposit(reopened,'confirm~3').changed,false)
  assert.equal(reopened.writes.length,1)
  assert.equal(reopened.game.depositAccount.receipts.length,2)
  assert.match(html(reopened),/Receipt #2/)
  await click(reopened,'reserve~4~35')
  // A delayed acknowledgement reads the earlier receipt. It must never
  // consume the new reservation, even for another identical amount.
  const heldAgain=structuredClone(reopened.game.depositAccount)
  const retry=pressDeposit(reopened,'confirm~3')
  assert.equal(retry.ok,true)
  assert.equal(retry.changed,false)
  assert.deepEqual(retry.events,[])
  assert.deepEqual(reopened.game.depositAccount,heldAgain)
  assert.equal(reopened.writes.length,2)
  refuse(reopened,'confirm~1','stale_choice')
  await click(reopened,'cancel~5')
  assert.equal(reopened.game.bag.coins,45)
  const restored=await read(await backup(reopened))
  assert.deepEqual(depositBalance(restored),{...result,revision:6})
  assert.equal(restored.depositAccount.receipts.at(-1).state,'cancel')
})
