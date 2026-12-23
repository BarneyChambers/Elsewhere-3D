import test from 'node:test'
import assert from 'node:assert/strict'
import {visitRun,positionVisit} from '../src/benchmark-camera.js'
import {districtVisits} from '../src/district-visits.js'
import {Game} from '../src/game.js'
import {aimAt,advance} from './fixture.mjs'
import {choiceIntent,offeredChoice} from '../src/interaction-choice.js'
import {route} from '../src/stair-frame.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {startingSectors} from '../src/travel-load.js'
import {storeType} from '../src/regional-signs.js'
import {World} from '../Elsewhere/src/world.js'
import {site} from '../Elsewhere/src/network.js'
import {districtFor,maxTowerStoreys} from '../Elsewhere/src/districts.js'
import {architecture,massing} from '../src/regions.js'
import {officeBays,officeWall,towerSkyline} from '../src/commercial-towers.js'
import {cityRoof,distantRoof,raisedRoof} from '../src/city-roofs.js'
import {panorama,panoramaOrigin} from '../src/panorama.js'
import {Land} from '../src/tiles.js'
import {Batch,STRIDE,T} from '../src/mesh.js'
import {add,area,centerBox,centroid,dist,heading,segDist2,inShape,normal,sub,tile,unit,width} from '../src/geo.js'

const cities=[['zh',70,-93],['ru',74,-25],['ar',-228,62]]

test('the same business district reaches the skyline, occupied top floor and breakable curtain wall',t=>{
  const world=new World('Salt-1XQQGTC'),land=new Land(world)
  const silhouettes=new Set()
  for(const [region,i,j] of cities){
    const town=site(world,0,i,j)
    const features=world.query(centerBox(town.p,860),19)
    const towers=features.filter(f=>f.id.startsWith(town.id+'/')&&districtFor(f.tags)?.form==='tower')
    assert(towers.length>=3)
    towers.sort((a,b)=>massing(b).levels-massing(a).levels)
    assert(massing(towers[0]).levels>34)
    const styles=new Set()
    let inspected=false
    for(const f of towers){
      const p=centroid(f.p),a=architecture(world,f,p)
      const {levels,height}=massing(f)
      assert.equal(a.tex,T.curtain)
      assert.equal(a.glazed,true)
      assert.deepEqual(a.quarter,districtFor(f.tags))
      assert.equal(a.quarter.region,region)
      assert(levels>=20&&levels<=maxTowerStoreys)
      assert.equal(+f.tags['building:levels'],levels)
      assert(Math.abs(height-levels*3.18-.24)<1e-6)
      const plan=cityRoof(f,p,a,levels)
      assert(!plan.rise&&!plan.main&&!plan.utility)
      const {accent}=plan
      assert.equal(accent.region,region)
      styles.add(a.variant)
      const vertices=[],faces=[]
      distantRoof(accent,height,p,(x,y,z)=>vertices.push([x,y,z])-1,faces)
      for(const k of faces)assert(k>=0&&k<vertices.length)
      for(const [x,y,z] of vertices){
        assert(inShape([p[0]+x,p[1]+z],f),f.id+' crown over neighbouring roof')
        assert(y>=height&&y<height+60)
      }
      const crown={base:new Batch(p),near:new Batch(p)}
      raisedRoof(crown,accent,height)
      const {data}=crown.base.bake()
      const key=(x,y,z)=>[x,y,z].map(q=>Math.round(q*1e3)).join()
      const skin=new Set()
      for(let k=0;k<data.length;k+=STRIDE)skin.add(key(data[k],data[k+1],data[k+2]))
      // The horizon represents the aerial with two triangles. All other
      // layers must share their corners with the walkable sector.
      const envelope=vertices.slice(0,accent.bands.length*accent.sides)
      for(const v of envelope)assert(skin.has(key(...v.map(Math.fround))),f.id)
      if(levels<30||inspected)continue
      inspected=true
      silhouettes.add([accent.sides,...accent.bands.map(b=>b[1].toFixed(3))].join())
      const sector=land.generate(...p.map(tile),256)
      const room=sector.rooms.find(r=>r.id===f.id)
      assert.deepEqual(room.district,a.quarter)
      assert(Math.abs(room.top-room.y-height)<1e-7)
      const door=sector.doors.find(d=>d.id===f.id)
      assert(segDist2(door.p,door.a,door.b)<1e-8)
      assert(dist(door.p,features.find(b=>b.id===f.id+'/door').p[0])<.01)
      const walls=[]
      towerSkyline(f,a,room.y,height,levels,p,(x,y,z,c,kind,code)=>{
        if(kind>=75&&kind<=77&&!(c>>>8))walls.push({wall:c&255,other:code>>>24})
        return 0
      },[],features)
      assert.equal(walls.length,4)
      const {windows}=room.stairs
      assert.equal(windows.length,levels)
      const slots=new Set()
      for(let level=1;level<windows.length;level++){
        const floor=windows[level]
        for(const [i,panes] of floor.entries())for(const [k,hole] of panes.entries()){
          const slot=hole.slot*STRIDE
          const x=-sector.glass.data[slot+6]/2-1,y=-sector.glass.data[slot+7]/2-1
          assert.equal(x%32,k)
          assert.equal(y%64,level)
          assert.equal((x>>5&15)+16*(y>>6&15),walls[i].wall)
          assert.equal((x>>9)+16*(y>>10),walls[i].other,f.id+' wall '+i)
        }
        const cuts=floor.flat()
        assert(cuts.length>=12)
        for(const hole of cuts){
          assert(hole.w>2.7&&hole.h>2)
          assert(!slots.has(hole.slot))
          slots.add(hole.slot)
          for(let k=0;k<4;k++)assert.equal(sector.glass.data[(hole.slot+k)*STRIDE+8],T.officeGlass)
        }
      }
      const coarse=land.generate(...p.map(tile),256,'coarse')
      assert.deepEqual(coarse.detailLayout,[sector.near.data.length/STRIDE,sector.near.indices.length])
      assert.deepEqual(coarse.rooms.find(r=>r.id===f.id).stairs.windows,windows)
      t.diagnostic(town.name+' · '+towers.length+' towers · sampled '+levels+' storeys and '+slots.size+' upper panes')
    }
    assert(inspected&&styles.size>=2)
  }
  assert.equal(silhouettes.size,cities.length)
})

test('coarse and refined horizons retain four glass faces per office tower and split the crown lights',()=>{
  const world=new World('Salt-1XQQGTC'),land=new Land(world)
  const town=site(world,0,70,-93),origin=panoramaOrigin(town.p)
  const towers=world.query(centerBox(town.p,860),19)
    .filter(f=>f.id.startsWith(town.id+'/')&&districtFor(f.tags)?.form==='tower')
  for(const resolution of [0,1024]){
    const {colour,position,indices,slope}=panorama(land,origin,resolution)
    const count=new Map(),bays=new Set()
    for(let k=3;k<colour.length;k+=4){
      const kind=colour[k]
      if(kind<75||kind>79)continue
      count.set(kind,(count.get(kind)||0)+1)
      if(kind===75){
        if(colour[k-2]>0)bays.add(colour[k-2])
        for(let j=1;j<=3;j++)assert(slope[k-j]>0)
        assert(slope[k]>=0)
      }
    }
    assert.equal(count.get(75),towers.length*16)
    assert.deepEqual(bays,new Set(towers.map(f=>massing(f).levels)))
    assert(count.get(78)>towers.length*16)
    assert(count.get(79)>towers.length*8)
    assert(position.every(Number.isFinite))
    for(let i=0;i<indices.length;i+=3){
      const kind=colour[indices[i]*4+3]
      if(kind<75||kind>79)continue
      assert.equal(colour[indices[i+1]*4+3],kind)
      assert.equal(colour[indices[i+2]*4+3],kind)
    }
  }
})

test('outer steel, bronze and lantern profiles share their corners across the streaming boundary',()=>{
  const world=new World('Salt-1XQQGTC')
  for(const [region,i,j] of cities){
    const town=site(world,0,i,j),all=world.query(centerBox(town.p,860),19)
    const towers=all.filter(f=>f.id.startsWith(town.id+'/')&&districtFor(f.tags)?.form==='tower')
    for(const f of towers){
      const p=centroid(f.p),a=architecture(world,f,p)
      const {height,levels,dy}=massing(f)
      const tile={base:new Batch(p),near:new Batch(p),blocks:all}
      const sign=area(f.p)>0?-1:1
      for(let k=0;k<4;k++){
        const l=f.p[k],r=f.p[(k+1)%4],len=dist(l,r),u=unit(sub(r,l))
        const q=(x,d=0)=>add(add(l,u,x),normal(u),d*sign)
        officeWall(tile,f,a,{q,u,out:normal(u).map(x=>x*sign),len,cols:officeBays(len),levels,y:0,top:height,dy})
      }
      const {data}=tile.base.bake(),near=new Set()
      const key=(x,y,z)=>[x,y,z].map(Math.fround).join()
      for(let k=0;k<data.length;k+=STRIDE)near.add(key(data[k],data[k+1],data[k+2]))
      const far=[],indices=[]
      towerSkyline(f,a,0,height,levels,p,(x,y,z,c,mat)=>far.push({x,y,z,mat})-1,indices,all)
      const profiles=far.filter(v=>v.mat>=78&&v.y>0)
      assert(profiles.length>30&&profiles.length<2800,region+' '+profiles.length)
      const adjacent=all.filter(g=>g.id!==f.id&&g.tags.building&&g.kind==='area'&&massing(g).levels>=2)
      const blocking=new Set()
      for(const {x,y,z} of profiles){
        assert(y>5&&y<=height+.5,'protect the ground floor and stop at the crown')
        assert(near.has(key(x,y,z)),f.id)
        const pt=[x+p[0],z+p[1]]
        for(const g of adjacent)if(inShape(pt,g)&&massing(g).height>=y)blocking.add(g.id)
      }
      assert.deepEqual([...blocking],[],f.id)
    }
  }
})

test('walk from a 高湾 shop to floor 52, resume on its landing and take the stairs back to the street',()=>{
  const seed='Salt-1XQQGTC',id='p0/70/-93/b1hzebm~abaabba/lot4-1'
  const land=new Land(new World(seed)),mode='explore',nonce=973120
  const blocks=startingSectors([3725788,-4977659]).map(p=>land.generate(...p,0,mode,'coarse'))
  const {stairs:s}=blocks.flatMap(b=>b.rooms).find(r=>r.id===id)
  const door=blocks.flatMap(b=>b.doors).find(d=>d.id===id)
  const outside=add(door.p,door.out,1.72),lobby=add(door.p,door.out,-1.02)
  function arrive(saved){
    const spawn={seed,town:'高湾',p:(saved?.p??outside).slice(),yaw:heading(sub(door.p,outside))}
    const game=new Game(spawn,{mode,nonce,saved})
    game.integrateRing(structuredClone(blocks))
    game.readyAtSpawn(!!saved)
    return game
  }
  let g=arrive()
  function step(w=false){
    const {y}=g,p=g.p.slice()
    advance(g,1/30,{w},30)
    assert(dist(p,g.p)<.2&&Math.abs(y-g.y)<.15&&!g.flight&&!g.dead)
  }
  function walk(p){
    for(let i=0;i<300;i++){
      if(dist(g.p,p)<.086)return
      g.camYaw=heading(sub(p,g.p))
      step(true)
    }
    assert.fail('Blocked near '+p+' at '+g.y)
  }

  assert(!g.room&&dist(g.p,outside)<.02)
  aimAt(g,door.p,door.y+1.17)
  advance(g,.36,{},30)
  assert.equal(offeredChoice(g)?.item?.id,id)
  g.interact(false,choiceIntent(g))
  advance(g,1.3,{},30)
  assert(g.space.open.has(id))
  walk(lobby)
  assert.equal(g.room?.id,id)
  for(const direction of [1,-1]){
    const points=route(s,direction)
    for(let i=1;i<=51;i++){
      for(const p of points)walk(p)
      advance(g,.25,{},30)
      const level=direction>0?i:51-i
      assert.equal(g.room?.id,level?id+'/level/'+level:id)
      assert(Math.abs(g.y-s.y-level*s.rise)<.025)
    }
    if(direction>0){
      const before=g,state=validateSurvivor(g.snapshot(),seed)
      g=arrive(state)
      assert.equal(g.room?.level,51)
      assert(dist(before.p,g.p)<.12&&Math.abs(before.y-g.y)<.025)
    }
  }
  walk(lobby)
  walk(outside)
  advance(g,.25,{},30)
  assert(!g.room&&dist(outside,g.p)<.15)
})

test('street and skyline visits open on the surveyed approaches at noon and midnight',()=>{
  for(const [lang,i,j] of cities)for(const kind of ['district','skyline']){
    const key=kind+'-'+lang,options=visitRun(key),world=new World(options.seed)
    const {point:p,seed}=options,town=site(world,0,i,j)
    assert.equal(options.mode,'explore')
    assert.equal(options.benchmark,undefined)
    const range=dist(p,town.p)
    if(kind==='district')assert(range<230)
    else assert(range>400&&range<800)
    const land=new Land(world)
    const game=new Game({seed,p:p.slice(),town:town.name,centre:town.p,yaw:0},options)
    for(const [x,z] of startingSectors(p))game.integrate(land.generate(x,z,0,'explore'))
    game.readyAtSpawn()
    for(const night of [false,true]){
      const link=key+(night?'-night':'')
      positionVisit(game,link)
      const fresh=visitRun(link)
      assert.deepEqual(game.p,p)
      assert.notEqual(game.p,fresh.point)
      assert.equal(game.clock,night?0:720)
      assert(game.walkView&&game.street)
      if(kind==='skyline'){
        assert.equal(game.street,districtVisits.get(link).street)
        const road=game.space.road(p)
        assert(road.d>width(road.feature.tags)*.5+.6)
        const start=game.p.slice()
        advance(game,1.5,{w:true},30)
        assert(dist(start,game.p)>3.6&&dist(game.p,town.p)<range)
      }
      assert.equal(game.room,null)
      assert(!game.space.solid(game.p,game.y,.51))
      assert.equal(game.climateControl.sky,'Clear')
    }
    assert.notEqual(storeType(lang,'police'),storeType(lang,'shop'))
    assert.notEqual(storeType(lang,'office'),storeType(lang,'fire_station'))
    game.mode='survival'
    assert.throws(()=>positionVisit(game,key),/Explore/)
  }
  assert.equal(visitRun('district-ru?x=1'),undefined)
  assert.equal(visitRun('skyline-zh-night-extra'),undefined)
})
