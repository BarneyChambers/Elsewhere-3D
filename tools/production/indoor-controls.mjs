import {pocketPull} from '../../src/pocket-doors.js'
import {useDoor} from '../../src/interaction.js'
import {add,dist2,sub} from '../../src/geo.js'
import {sit,stand} from '../../src/seating.js'
import {aimAt} from '../../tests/fixture.mjs'

// Exercise real targeting against indexed geometry. This is a point survey,
// separate from the continuous street-to-street walk in indoor-actions.
export function checkControls(game,r,source,grid,report,postcard){
  checkPockets(game,r,report,postcard)
  const fixtures=source.fixtures.filter(f=>f.room===r.id)
  const loot=source.containers.filter(f=>f.room===r.id)
  function check(item,p,kind){
    const stats=report.checks[kind]??={checked:0,failed:0}
    stats.checked++
    function fail(reason){
      stats.failed++
      report.errors.push({postcard,room:r.id,kind,id:item?.id,p,reason})
    }
    if(!p||!item)return fail('missing fixture or approach')
    game.p=p;game.y=r.y;game.room=game.space.room(p,r.y)
    if(game.room?.id!==r.id||game.space.solid(p,r.y,.334))return fail('blocked approach')
    aimAt(game,item.p,item.y)
    if(game.prompt?.item?.id!==item.id)return fail(game.prompt?.label||'no prompt')
    if(item.type==='seat'){
      if(!sit(game,item))return fail('cannot sit')
      stand(game)
    }
  }
  if(!r.brief.radial)check(fixtures.find(f=>f.type==='switch'),r.switch&&grid.approach(r.switch),'switch')
  if(r.stairStore)check(loot.find(i=>i.id===r.stairStore.id),grid.approach(r.stairStore),'stairStorage')
  for(const z of r.units||[]){
    check(fixtures.find(f=>f.circuit===z.unit),grid.approach(z.switch),'studioSwitch')
  }
  for(const chair of fixtures){
    if(chair.type!=='seat')continue
    if(chair.stand){
      check(chair,chair.stand,chair.place)
      if(chair.place==='desk')check(loot.find(f=>f.id===chair.unit),chair.stand,'drawers')
    }else{
      const f=r.fittings.find(f=>dist2(f.p,chair.p)<1e-6)
      check(chair,f&&grid.approach(f),f?.type||'seat')
    }
  }
  for(const f of r.fittings){
    if(f.outerwear||f.type==='mailboxes'||f.type==='fridge'&&f.wing)
      check(loot.find(i=>dist2(i.p,f.p)<1e-6),grid.approach(f),f.type)
    if(f.type==='shower'||f.shower){
      const mixer=f.shower||f
      const control=fixtures.find(i=>i.type==='shower'&&dist2(i.p,mixer.p)<.46**2)
      check(control,grid.approach(mixer),mixer.levelEntry?'wetRoom':mixer.fit.kind==='bath'?'showerBath':'shower')
    }
    if(f.hob!=null){
      for(const [type,k] of [['water','sink'],['stove','hob']]){
        const p=add(f.p,f.u,f[k])
        check(fixtures.find(i=>i.type===type&&dist2(i.p,p)<.0001),grid.approach(f,f[k]),k)
      }
    }
    if(f.type==='bed'||f.type==='cot')
      check(fixtures.find(i=>i.type==='bed'&&dist2(i.p,f.p)<1e-6),grid.approach(f),f.type)
  }
}

// Separate the static fixture survey from moving obstructions. Test both
// sides, the parked pull and the real capsule sweep on each streamed floor.
function checkPockets(game,room,report,postcard){
  const start=game.time
  for(const f of room.pockets||[]){
    const stats=report.checks[f.leaves===1?'singleDoor':'doubleDoor']??={checked:0,failed:0}
    const center=add(f.p,f.u,(f.w-f.travel)*.5)
    const point=side=>add(center,f.out,side*.68)
    const clear=side=>{
      const a=point(side),b=point(-side)
      return dist2(game.space.move(a,sub(b,a),f.y,.334),b)<.001
    }
    for(const side of [-1,1]){
      stats.checked++
      function fail(reason){
        stats.failed++
        report.errors.push({postcard,room:room.id,kind:f.role,id:f.id,side,p:game.p,reason})
      }
      game.p=point(side);game.y=f.y;game.room=game.space.room(game.p,game.y)
      game.space.open.delete(f.id)
      delete game.doorTimers[f.id]
      if(game.room!==room||game.space.solid(game.p,f.y,.334)){fail('no clear landing');continue}
      if(clear(side)){fail('closed crossing');continue}
      aimAt(game,f.p,f.y+f.handle)
      if(game.prompt?.item?.id!==f.id){fail('open target');continue}
      if(!useDoor(game,f)){fail('open');continue}
      game.time+=1
      if(!clear(side))fail('open crossing')
      const pull=pocketPull(f,1,side)
      aimAt(game,pull.p,pull.y)
      if(game.prompt?.item?.id!==f.id)fail('close target')
      if(!useDoor(game,f))fail('close')
      game.time+=1
    }
    game.space.open.delete(f.id)
    delete game.doorTimers[f.id]
    game.closingPanels.delete(f.id)
  }
  game.time=start
}
