import assert from 'node:assert/strict'
import test from 'node:test'
import {World} from '../Elsewhere/src/world.js'
import {coastalPlaces} from '../Elsewhere/src/coast.js'
import {tile,basis,dist,centroid,middle,unit,sub,add,tileAt} from '../src/geo.js'
import {Land} from '../src/tiles.js'
import {Game} from '../src/game.js'
import {chooseSpawn} from '../src/spawn.js'
import {onObservationDeck} from '../src/levels.js'
import {departures,landingName,changeLevel} from '../src/transit.js'
import {action} from '../src/server-actions.js'
import {validateSurvivor} from '../src/survivor-save.js'

for(const [seed,height] of [['Survey-ad0c9d70',365],['barney',177]]){
  test(seed+' tower has two separate lift stops, a guarded outlook and an open plaza',()=>{
    const world=new World(seed),land=new Land(world)
    const site=world.landmarkSites(coastalPlaces(world).find(t=>t.id==='bay')).find(f=>f.type==='observation_tower')
    const {arrival:p,viewing,design}=site.feature
    const {elevation:y,deck,lift,floor,shaft}=viewing
    assert.equal(viewing.height,height)
    if(height===365)assert.ok(dist(site.p,[-58918.694,288676.424])<.001)
    const q=basis(site.p,design.axis),posts=site.parts.filter(f=>f.tags.man_made==='column')
    const sectorPoints=[p,site.p,...floor,...posts.map(f=>centroid(f.p))]
    const sectors=[...new Map(sectorPoints.map(a=>[tileAt(a),a])).values()].map(a=>land.generate(...a.map(tile),0,'explore'))
    const start={...chooseSpawn(world,4,p),seed}
    const load=saved=>{
      const g=new Game(start,{mode:'explore',nonce:4,saved})
      for(const s of sectors)g.integrate(structuredClone(s))
      g.readyAtSpawn(!!saved,!saved)
      return g
    }
    const g=load(),s=g.space
    const lifts=sectors.flatMap(d=>d.fixtures).filter(f=>f.id===lift)
    assert.equal(lifts.length,2)
    assert.deepEqual(lifts.map(l=>l.level),[0,1])
    assert.equal(g.prompt?.item?.id,lift)
    assert.equal(g.prompt.item.level,0)
    assert.equal(onObservationDeck(g),false)
    assert.equal(s.publicFloor(p,g.y),undefined)
    assert.ok(s.solid(add(shaft,unit(sub(p,shaft)),1.2),g.y,.33))
    assert.equal(posts.length,4)
    for(const post of posts){
      const a=post.p[0]
      assert.ok(s.solid(a,s.height(a)+1,.2))
    }
    for(let x=-12;x<=12;x+=.25)for(const a of [q(x,0),q(0,x)]){
      assert.ok(!s.solid(a,s.height(a),.34))
      assert.ok(s.ground(a)<y-100)
    }
    assert.ok(changeLevel(g,g.prompt.item,1))
    assert.equal(g.y,y)
    assert.equal(onObservationDeck(g),true)
    assert.ok(!changeLevel(g,lifts[0],1))
    assert.equal(s.ground(p,y),y)
    for(const [i,a] of floor.entries()){
      const b=floor[(i+1)%4],mid=middle(a,b)
      assert.ok(s.solid(mid,y,.38))
      for(const point of [mid,a]){
        const inner=add(point,unit(sub(site.p,point)),1.4)
        assert.equal(s.publicFloor(inner,y).id,deck)
        assert.equal(s.ground(inner,y),y)
        assert.ok(!s.solid(inner,y,.34))
      }
    }
    g.updateContext()
    assert.equal(g.prompt.item.level,1)
    assert.ok(landingName(1,g.prompt.item).includes(String(height)))
    assert.deepEqual(departures(world,g.prompt.item).trips,[])
    const snapshot=g.snapshot()
    validateSurvivor(snapshot)
    assert.equal(snapshot.floor.id,deck)
    const resumed=load(snapshot)
    assert.equal(resumed.y,y)
    assert.equal(resumed.prompt.item.level,1)
    assert.ok(!action(resumed,{cmd:'lift',source:lift,k:'-1'}))
    assert.ok(action(resumed,{cmd:'lift',source:lift,k:'0'}))
    assert.equal(resumed.y,resumed.space.height(p))
    assert.equal(onObservationDeck(resumed),false)
    resumed.p=q(-7,0)
    assert.ok(!action(resumed,{cmd:'lift',source:lift,k:'1'}))
  })
}
