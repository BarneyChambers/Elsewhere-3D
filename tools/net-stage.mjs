import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {Game} from '../src/game.js'
import {SharedState} from '../src/shared-state.js'
import {WorldEngine} from './world-engine.mjs'
import {openWorldStore} from './world-store.mjs'

// Install ordinary generated, validated saves in the disposable world
// before starting the gateway. The live run only uses client commands.
export async function stageRoom(worldDir,game,players,position,setup,prepareClients){
  const state=new SharedState(game)
  const engine=new WorldEngine(game,{bind:(role,g)=>state.bind(role,g)})
  const room=randomBytes(16).toString('hex')
  const store=openWorldStore(worldDir,1,true)
  try{
    for(let i=0;i<players;i++){
      const role=i===0?'host':i===1?'guest':'guest'+i
      const profile={name:'Player '+i,outfit:i?'fisherman':'hiker'}
      if(!i){assert(store.create(room,game,profile));store.invites(room,players)}
      store.load(room,role,profile)
      const {p,yaw}=position(i)
      const start=await engine.terrain.ask('start',{point:p})
      const saved=new Game({...start,p:p.slice(),yaw:yaw??start.yaw},{...game,outfit:profile.outfit}).snapshot()
      const g=await engine.add(role,profile,saved)
      state.sync()
      setup(g,i)
    }
    const {personal,shared}=state.checkpointGroup()
    assert.equal(store.commitWorld(room,0,personal,shared),1)
    if(prepareClients)await prepareClients(engine.terrain)
    return room
  }finally{engine.close();store.close()}
}
