import test from 'node:test'
import assert from 'node:assert/strict'
import {add,dist2,inShape,hash} from '../src/geo.js'
import {world} from './fixture.mjs'
import {house} from './raid-house.mjs'
import {findPosts,holdouts,claimedHome} from '../src/raider-sites.js'

test('only reachable dwellings become holdouts, independent of load order',()=>{
  const seed=hash('Unit'),site=holdouts(house(),seed)[0]
  assert.match(site.id,/^raid\/[a-z0-9]{1,7}\/[a-z0-9]{1,7}$/)
  assert.equal(site.id,holdouts(house(),seed)[0].id)
  assert.equal(holdouts(house('willow/2'),seed).length,0)
  for(const change of [
    d=>{d.doors=[]},
    d=>{d.rooms[0].store=true},
    d=>{d.rooms[0].business='retail'},
    d=>{d.rooms[0].type='food'},
    d=>{d.rooms[0].ghost='village'}
  ]){
    const d=house()
    change(d)
    assert.deepEqual(holdouts(d,seed),[])
  }
  const a=house('willow/5'),b=house('willow/8')
  a.doors.push(...b.doors)
  a.rooms.push(...b.rooms)
  assert.deepEqual(holdouts(a,seed).map(s=>s.id),[site.id])
  a.doors.reverse()
  assert.deepEqual(holdouts(a,seed).map(s=>s.id),[site.id])
})

test('posts are separated, inside the right room, watching a usable entrance',()=>{
  const d=house(),g=world({},d)
  const site=holdouts(d,g.seedInt)[0],posts=findPosts(g.space,site)
  assert.equal(posts.length,4)
  for(const [i,p] of posts.entries()){
    assert.equal(g.space.room(p,site.y),site.room)
    assert.ok(!g.space.solid(p,site.y,.34,1.84))
    assert.ok(dist2(p,site.p)>1.7**2)
    assert.ok(posts.slice(0,i).every(q=>dist2(p,q)>1.44**2))
  }
  assert.ok(posts.some(p=>g.space.cast(p,1.32,add(site.p,site.door.out,3),1.3,.05,site.door)>.99))
  assert.deepEqual(findPosts(g.space,site),posts)
})

test('never squeeze guards into a new base, a cupboard or a blocked vestibule',()=>{
  const d=house(),g=world({},d),site=holdouts(d,g.seedInt)[0]
  assert.ok(!claimedHome(g,site))
  g.homePin={p:[0,-22]}
  assert.ok(claimedHome(g,site))
  g.homePin=null
  g.structures.push({type:'bedroll',p:[1.3,-21],y:0})
  assert.ok(claimedHome(g,site))
  g.structures[0].p=[1.3,3]
  assert.ok(!claimedHome(g,site))
  const p=findPosts(g.space,site)[0]
  assert.ok(inShape(p,site.room))
  site.room.fittings=[{p,u:[1,0],w:18,h:2,d:21}]
  assert.deepEqual(findPosts(g.space,site),[])
})

test('a crew cannot move into a saved escort destination or an unclaimed radio rendezvous',()=>{
  const d=house(),g=world({},d),site=holdouts(d,g.seedInt)[0]
  g.partner={home:{p:[4,-13],y:0},joined:true}
  assert.ok(claimedHome(g,site))
  g.partner.home={p:[80,-33],y:0}
  g.partner.post={p:[0,-14],y:0}
  assert.ok(!claimedHome(g,site))
  g.partner.joined=false
  assert.ok(claimedHome(g,site))
  g.partner.post.y=-16
  assert.ok(!claimedHome(g,site))
})
