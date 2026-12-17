import {add,dist2} from '../../src/geo.js'
import {sit,stand} from '../../src/seating.js'
import {aimAt} from '../../tests/fixture.mjs'

// Exercise real targeting against indexed geometry. This is a point survey,
// separate from the continuous street-to-street walk in indoor-actions.
export function checkControls(game,r,source,grid,report,postcard){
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
