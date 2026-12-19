import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {Game} from '../src/game.js'
import {Land} from '../src/tiles.js'
import {chooseSpawn} from '../src/spawn.js'
import {dist,tile,add,facing} from '../src/geo.js'
import {panel} from '../src/panels.js'
import {bindings} from '../src/key-bindings.js'
import {standardRules} from '../src/world-rules.js'
import {metroVisit,enterMetro,openMetroPicker,chooseMetro,selectedMetro} from '../src/underworld-visits.js'

test('Stonview Survival places the infected before the first frame with a safe landing',()=>{
  const key='metro-siege',config=metroVisit(key),w=new World(config.seed)
  assert.equal(config.mode,'survival')
  const g=new Game(chooseSpawn(w,7,config.point),{...config,nonce:7})
  g.firstVisit=key
  const d=new Land(w).generate(...config.point.map(tile),0,'survival')
  g.integrate(d)
  g.readyAtSpawn(false,false)
  assert.ok(enterMetro(g,key))
  assert.ok(g.enemies.length>100)
  assert.ok(g.enemies.every(z=>z.metro))
  const same=g.enemies.filter(z=>Math.abs(z.floorY-g.y)<1)
  assert.ok(same.length>10)
  assert.ok(same.every(z=>dist(z.p,g.p)>=4))
  assert.equal(g.horde.count,g.enemies.length)
  assert.ok(g.space.metro(g.p,g.y))
  assert.throws(()=>enterMetro(g,'metro-modern'),/mode/)
  assert.equal(metroVisit('metro-refuge').mode,'explore')
  assert.equal(metroVisit('unknown'),undefined)
})

for(const [location,bore] of [['lab',11],['bunker',8]])test(location+' starts in third person on the track outside the hidden route',()=>{
  const key='metro-'+location,c=metroVisit(key),w=new World(c.seed)
  const g=new Game(chooseSpawn(w,7,c.point),{...c,nonce:7})
  g.firstVisit=key
  const land=new Land(w)
  const [i,j]=c.point.map(tile),d=land.generate(i,j,0,c.mode)
  g.integrate(d)
  // B-07's approach crosses a sector boundary just before the doorway.
  if(location==='bunker')g.integrate(land.generate(i,j-1,0,c.mode))
  g.readyAtSpawn(false,false)
  assert.ok(enterMetro(g,key))
  assert.equal(g.walkView,false)
  const id='p0/0/0/underworld/'+bore+'/bore0'
  assert.equal(g.space.metro(g.p,g.y).id,id)
  assert.ok(d.underground.some(f=>f.branch===id+'/branch'))
  if(location==='bunker'){
    const sentries=g.enemies.filter(z=>z.metro.startsWith(id+'/')&&z.metro!==id+'/branch'&&
      Math.abs(z.floorY-g.y)<3&&dist(z.p,g.p)<55)
    assert.ok(sentries.length>=8,'Rail guards near the bunker entrance: '+sentries.length)
    assert.ok(g.enemies.some(z=>z.metro===id+'/branch'))
    assert.ok(g.enemies.every(z=>Math.hypot(dist(z.p,g.p),z.floorY-g.y)>=4))
  }else assert.equal(g.enemies.length,0)
})

function picker(){
  return {show(id){this.panelId=id},fitting:{mount(){}},outfit:'female-mechanic',testKit:false}
}

test('only an explicit choice on a fresh metro link opens survivor setup',()=>{
  const params=new URLSearchParams('capture=off&visit=metro-infested&survivor=choose')
  for(const state of [{game:{}},{online:{}},{loading:true},{panelId:'new'}]){
    const app={...picker(),...state}
    assert.equal(openMetroPicker(app,params),false)
    assert.equal(app.link,undefined)
  }
  assert.equal(openMetroPicker(picker(),params,'#seed=Halcyon&x=0&y=0'),false)
  for(const query of ['visit=metro-infested','visit=metro-outbreak&survivor=hiker','visit=flat&survivor=choose',
    'visit=unknown&survivor=choose','visit=toString&survivor=choose'])
    assert.equal(openMetroPicker(picker(),new URLSearchParams(query)),false)
  for(const name of ['street','pavilion','lantern','arcade','lab','bunker','outbreak','siege','refuge','modern',
    'tile','hall','platform','bore','infested','works','train','transfer']){
    const visit='metro-'+name,app=picker(),direct=metroVisit(visit)
    params.set('visit',visit)
    assert.ok(openMetroPicker(app,params))
    assert.equal(app.panelId,'new')
    const run=selectedMetro(app)
    assert.equal(run.visit,visit)
    assert.equal(run.seed,direct.seed)
    assert.equal(run.mode,direct.mode)
    assert.deepEqual(run.point,direct.point)
    assert.ok(run.destination)
    assert.equal(run.nonce,undefined)
    for(const change of [{point:null,link:null},{point:app.point.slice()},{link:{seed:app.seed,point:app.point}},
      {seed:'Other'},{mode:'horde'},{panelId:'pause'},{game:{}},{online:{}}])
      assert.equal(selectedMetro({...app,...change}),undefined)
  }
})

test('metro setup keeps customisation, kit and world rules, and unpin restores normal starts',t=>{
  const host={querySelectorAll:()=>[]}
  const original=Object.getOwnPropertyDescriptor(globalThis,'document')
  Object.defineProperty(globalThis,'document',{configurable:true,value:{getElementById:()=>host}})
  t.after(()=>{if(original)Object.defineProperty(globalThis,'document',original);else delete globalThis.document})
  const app=picker()
  assert.ok(openMetroPicker(app,new URLSearchParams('visit=metro-infested&survivor=choose')))
  app.rules={...standardRules,population:0}
  panel(app)
  for(const part of ['Northwick U12 tunnel mouth','Survival','Halcyon','id="editBody"','id="outfit"',
    'id="rule-population"','Infected presence is set to 0%','data-do="unpin"','data-do="begin"'])
    assert.ok(host.innerHTML.includes(part),part)
  assert.match(host.innerHTML,/id="testKit" type="checkbox"\s*>/)
  assert.match(host.innerHTML,/<kbd>7<\/kbd> to equip the Warden rifle, <kbd>T<\/kbd> to fire and <kbd>R<\/kbd> to reload/)
  t.after(()=>bindings.load())
  assert(bindings.assign('slot7',0,'Numpad7').ok)
  panel(app)
  assert.match(host.innerHTML,/<kbd>Num 7<\/kbd> to equip the Warden rifle/)
  assert.doesNotMatch(host.innerHTML,/data-do="mode:|id="seed"|data-do="startSkiff"/)
  app.point=app.link=null
  panel(app)
  assert.match(host.innerHTML,/data-do="mode:explore"/)
  assert.match(host.innerHTML,/id="seed"/)
  assert.doesNotMatch(host.innerHTML,/Northwick U12 tunnel mouth|equip the Warden rifle/)
  assert.match(host.innerHTML,/data-do="metroStart"/)
  assert.match(host.innerHTML,/id="rememberLook"/)
  app.game={}
  panel(app)
  assert.doesNotMatch(host.innerHTML,/data-do="metroStart"/)
  delete app.game
  app.rememberLook=true
  app.mode='explore'
  app.dna={height:.63}
  const dna=app.dna,rules=app.rules
  panel(app)
  assert.match(host.innerHTML,/data-do="metroStart"/)
  for(const state of [{panelId:'home'},{game:{}},{online:{}},{loading:true}]){
    const other={...app,...state}
    assert.equal(chooseMetro(other,'metro-infested'),false)
    assert.equal(other.link,null)
  }
  assert.ok(chooseMetro(app,'metro-infested'))
  assert.equal(selectedMetro(app).mode,'survival')
  assert.ok(app.rememberLook)
  assert.equal(app.dna,dna)
  assert.equal(app.outfit,'female-mechanic')
  assert.equal(app.rules,rules)
  assert.equal(app.testKit,false)
  panel(app)
  assert.doesNotMatch(host.innerHTML,/data-do="metroStart"/)
})

test('Northwick Survival faces into the U12 tunnel at the peaceful bore viewpoint',()=>{
  const key='metro-infested',c=metroVisit(key),w=new World(c.seed)
  assert.equal(c.mode,'survival')
  assert.equal(metroVisit('metro-bore').mode,'explore')
  const g=new Game({...chooseSpawn(w,7,c.point),seed:c.seed},{...c,nonce:7})
  g.firstVisit=key
  const d=new Land(w).generate(...c.point.map(tile),0,c.mode)
  g.integrate(d)
  g.readyAtSpawn(false,false)
  assert.ok(enterMetro(g,key))
  const station=d.metroStops.find(s=>dist(s.centre,c.point)<1),deck=station.platforms[0]
  const side=deck.open[1]?1:-1
  assert.equal(deck.line.ref,'U12')
  assert.deepEqual(g.p,add(station.centre,deck.u,43*side))
  assert.ok(dist(add(g.p,facing(g.yaw),22),add(station.centre,deck.u,65*side))<1e-6)
  assert.ok(g.torch&&!g.walkView&&g.space.metro(g.p,g.y))
  assert.ok(g.enemies.some(z=>z.metro))
  assert.equal(g.horde.count,g.enemies.length)
  assert.ok(g.enemies.every(z=>Math.hypot(dist(z.p,g.p),z.floorY-g.y)>=4))
  const peaceful={space:g.space,mode:'explore',updateContext(){}}
  assert.ok(enterMetro(peaceful,'metro-bore'))
  assert.deepEqual([g.p,g.y,g.camYaw],[peaceful.p,peaceful.y,peaceful.camYaw])
  assert.throws(()=>enterMetro(peaceful,key),/mode/)
})
