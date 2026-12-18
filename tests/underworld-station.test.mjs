import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3,Triangle,Vector3} from 'three'
import {Game} from '../src/game.js'
import {useDoor,interactionStep} from '../src/interaction.js'
import {CoopWorld} from '../src/coop-world.js'
import {aimAt,flat,world} from './fixture.mjs'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'
import {Batch,T,STRIDE} from '../src/mesh.js'
import {add,basis,centerBox,dir,dist,dot,lerp,mix,normal,rect,sub,tile,tileAt} from '../src/geo.js'
import {entranceStyle} from '../src/underworld-entrance.js'
import {buildStation,stationPath,stationExitPath,stationTrainPath} from '../src/underworld-station.js'

const styles=['brick','tile','deco','palace','concrete','steel','cavern','glass']

function example(style='tile',history='clinic',depth=24,angle=.45){
  const lines=[{id:'west',name:'West',ref:'Q1',colour:'#ac1947',year:1905},
    {id:'sky',name:'Sky',ref:'Q2',colour:'#3e89c1',year:1976}]
  return {version:1,kind:'station',id:'south',name:'South Junction',centre:[0,0],entry:[-36,0],
    ground:0,y:-depth,u:dir(angle),style,year:1905,history,capacity:82000,lines,
    platforms:lines.map((line,i)=>({line,y:-depth-i*12,u:dir(angle+i*1.46),
      open:i?[false,true]:[true,true],next:i?[null,'Crossfield']:['Oak','Holt']}))}
}

function fixture(station,origin=[0,0]){
  const sector={
    origin,key:tileAt(origin),box:centerBox(origin,64),
    base:new Batch(origin),near:new Batch(origin),glass:new Batch(origin),
    underground:[],cutouts:[],metroSites:[],lights:[],labels:[],signs:[],rooms:[],doors:[],solids:[],
    features:[],wrecks:[],heights:new Float32Array(65**2),shore:null,
    h(){return station.ground},
    owns(p){return tileAt(p)===this.key},
    solid(a,b,y,h,door=null,r=.055){this.solids.push({a,b,y,h,door,r})},
    obstacle(p,u,w,d,y,h){
      const ps=rect(p,u,w,d)
      for(let i=0;i<4;i++)this.solid(ps[i],ps[(i+1)%4],y,h)
    },
    label(p,u,y,w,h,text,c,side,style){
      this.labels.push(text)
      this.signs.push({p,u,y,w,h,text,c,side,style})
    }
  }
  buildStation(sector,station)
  if(sector.metroDoors)sector.doors.push(...sector.metroDoors)
  sector.surfaces=sector.underground
  return sector
}

function traverse(space,path){
  let [p,y]=path[0]
  for(let i=1;i<path.length;i++){
    const [a,h]=path[i-1],[b,k]=path[i],steps=Math.ceil(dist(a,b)/.18)
    for(let j=1;j<=steps;j++){
      const target=lerp(a,b,j/steps)
      p=space.move(p,sub(target,p),y,.34,1.74)
      assert.ok(dist(p,target)<.01,`blocked at ${p} on leg ${i} (${a} to ${b})`)
      y=space.ground(p,y)
      assert.ok(Math.abs(y-mix(h,k,j/steps))<.08,`floor ${y} at ${p} on leg ${i} (${h} to ${k})`)
    }
  }
}

test('walk down a street stair, through barriers and down both interchange levels, then back up',()=>{
  const s=example(),tile=fixture(s),space=new Space()
  space.add(tile)
  const path=stationPath(s)
  assert.deepEqual(path[0],[s.entry,s.ground])
  assert.equal(path.at(-1)[1],s.platforms[1].y+.3)
  assert.equal(tile.cutouts.length,1)
  assert.equal(tile.metroSites.length,1)
  assert.ok(tile.metroSites[0].spots.length>=20)
  traverse(space,path)
  traverse(space,path.reverse())
})

test('a completely obstructed street site keeps its interchange with a sealed hall and no surface cut',()=>{
  const s=example()
  delete s.entry
  s.access='no_street'
  const tile=fixture(s),space=new Space()
  space.add(tile)
  assert.equal(tile.cutouts.length,0)
  assert.ok(tile.labels.includes('NO STREET ACCESS'))
  assert.ok(!tile.labels.some(t=>t.includes('EXIT')))
  assert.ok(space.solid(add(s.centre,s.u,-12),s.y+6.3,.33,1.74))
  const path=stationPath(s)
  assert.equal(path[0][1],s.y+6.3)
  assert.equal(path.at(-1)[1],s.platforms[1].y+.3)
  traverse(space,path)
  traverse(space,path.reverse())
})

// Check street-level geometry independently of the part of the stairwell
// below the pavement. Heights and profile use actual vertices, not colours.
function streetProfile(sector,ground){
  const shape=[]
  for(const batch of [sector.base,sector.near,sector.glass]){
    const {data}=batch
    for(let i=0;i<batch.n*STRIDE;i+=STRIDE)if(data[i+1]>ground+1.74)
      shape.push(data[i],data[i+1],data[i+2])
  }
  return shape
}

test('station entrance guards all four edges except the open stair lane',()=>{
  for(const style of styles){
    const s=example(style),space=new Space(),q=basis(s.entry,[1,0])
    space.add(fixture(s))
    // Sample above the below-ground lining so it cannot mask a missing rail.
    const guarded=(x,z)=>assert.ok(space.solid(q(x,z),s.ground+.45,.33,.45),
      style+' exposed shaft at '+[x,z])
    for(let x=.25;x<8;x+=.5){
      guarded(x,-1)
      guarded(x,3)
    }
    for(let z=-.75;z<3;z+=.5){
      guarded(8,z)
      if(z>1)guarded(0,z)
    }
    const approach=[[q(-1.5,0),s.ground],...stationPath(s).slice(0,3)]
    traverse(space,approach)
    traverse(space,approach.reverse())
  }
})

test('station entrance leaves two metres of headroom through the open threshold',()=>{
  const face=new Triangle()
  for(const style of styles){
    const s=example(style),sector=fixture(s),[x,z]=s.entry
    // Non-colliding signs and trim can still obstruct a first-person view.
    const lane=new Box3(new Vector3(x-1.5,s.ground+.18,z-.34),new Vector3(x+.4,s.ground+2,z+.34))
    for(const mesh of [sector.base,sector.near,sector.glass]){
      const {data,indices}=mesh
      for(let i=0;i<indices.length;i+=3){
        face.a.fromArray(data,indices[i]*STRIDE)
        face.b.fromArray(data,indices[i+1]*STRIDE)
        face.c.fromArray(data,indices[i+2]*STRIDE)
        if(Math.max(face.a.y,face.b.y,face.c.y)<lane.min.y)continue
        assert.ok(!lane.intersectsTriangle(face),style+' blocked threshold')
      }
    }
  }
})

test('station entrance shares the cutout across a seam and builds only in the entry sector',()=>{
  const s=example('steel'),u=[.8,.6],space=new Space()
  s.entry=[62,6]
  s.centre=add(s.entry,u,36)
  const q=basis(s.entry,u),west=fixture(s),east=fixture(s,[128,0])
  assert.deepEqual(west.cutouts,east.cutouts)
  assert.equal(west.cutouts.length,1)
  const hole=west.cutouts[0]
  assert.equal(hole.w,8)
  assert.equal(hole.d,4)
  assert.ok(dist(hole.p,q(4,1))<1e-6&&dist(hole.u,u)<1e-6)
  assert.ok(streetProfile(west,s.ground).length)
  assert.deepEqual(streetProfile(east,s.ground),[])
  assert.ok(!east.solids.some(f=>f.y+f.h>s.ground+.45))
  space.add(east)
  space.add(west)
  assert.ok(space.solid(q(8,1),s.ground+.45))
  const route=[[q(-1.5,0),s.ground],...stationPath(s).slice(0,3)]
  traverse(space,route)
  traverse(space,route.reverse())
})

test('station entrance architecture regenerates deterministically and varies beyond its paint',()=>{
  const profile=(style,year)=>{
    const s=example(style)
    s.year=s.lines[0].year=year
    return streetProfile(fixture(s),s.ground)
  }
  assert.equal(new Set(styles.map(t=>entranceStyle({...example(t),year:2018}))).size,4)
  const info=fixture(example()).signs.find(s=>s.style?.metro==='name')
  assert.equal(info.text,'South Junction')
  assert.deepEqual(info.style.routes,[['Q1','#ac1947'],['Q2','#3e89c1']])
  const early=profile('brick',1905),late=profile('glass',2016)
  assert.deepEqual(profile('brick',1905),early)
  assert.deepEqual(profile('glass',2016),late)
  assert.notDeepEqual(early,late)
})

test('hall exit boards face returning passengers and point straight through the gates in every style',()=>{
  for(const [i,style] of styles.entries()){
    const s=example(style)
    s.entry=dir(i*Math.PI/4).map(v=>v*36)
    const legend=style==='steel'||style==='glass'?'EXIT / STREET':'STREET / EXIT'
    const board=fixture(s).signs.find(l=>l.text.replace(/\s+/g,' ').includes(legend))
    assert.ok(board,style+' missing '+legend)
    assert.equal(board.text.replace(/\s+/g,' '),'↑ '+legend,style)
    assert.ok(board.side*dot(normal(board.u),sub(s.centre,board.p))>0,style+' board faces away from hall')
  }
})

test('the public arcade opens into role-specific rooms with unobstructed entrances',()=>{
  const s=example(),tile=fixture(s),space=new Space()
  space.add(tile)
  const {spots}=tile.metroSites[0]
  assert.ok(spots.some(v=>v.kind==='clinic'))
  assert.ok(spots.some(v=>v.kind==='storage'))
  const y=s.y+6.3
  for(const door of tile.doors)space.open.add(door.id)
  for(const {p,kind} of spots.filter(f=>Math.abs(f.y-y)<.001&&Math.abs(f.p[1])>7)){
    assert.ok(!space.solid(p,y,.54),kind)
    traverse(space,[[[p[0],Math.sign(p[1])*5.2],y],[p,y]])
  }
  assert.ok(space.project([0,6],y+1.1,[0,16],y+1.1)<1)
  assert.ok(space.project([-11,0],y+1.1,[-7,0],y+1.1)===1)
  assert.ok(space.project([-11,1],y+.8,[-7,1],y+.8)<1)
  assert.ok(tile.labels.some(v=>v.includes(s.name)))
  assert.ok(tile.labels.some(v=>v.includes('Oak')))
  assert.ok(tile.labels.some(v=>v.includes('Crossfield')))
})

test('island ends meet open tracks, a terminal buffers shots, the transfer stays clear between stacked lines',()=>{
  const station=example('palace','evacuation',21,0),sector=fixture(station),space=new Space()
  space.add(sector)
  for(const {u,y,line,open} of station.platforms){
    const q=basis(station.centre,u)
    assert.ok(sector.labels.some(v=>v.includes(line.ref)))
    for(const side of [-1,1]){
      const index=side<0?0:1
      assert.equal(space.project(q(28*side,0),y+1.6,q(35*side,0),y+1.6)===1,open[index])
      assert.ok(space.project(q(28*side,8),y+1.6,q(35*side,8),y+1.6)<1)
      if(!open[index])continue
      traverse(space,[[q(6*side,0),y+.3],[q(30*side,0),y+.3],[q(32*side,0),y]])
      assert.ok(Math.abs(space.ground(q(10,7.7*side),y)-y)<.001||
        sector.metroSites[0].spots.some(f=>f.kind==='train'&&Math.abs(f.y-y-.3)<.001))
    }
  }
  for(const {p,y,kind} of sector.metroSites[0].spots){
    assert.ok(!space.solid(p,y,.43),`blocked ${kind} at ${p}`)
    assert.ok(Math.abs(space.ground(p,y)-y)<.001,`${kind} has no support`)
  }
})

test('an abandoned evacuation train has clear doors, inter-car passage, protected seats and interior spawn points',()=>{
  const s=example('tile','evacuation',18,0),tile=fixture(s),space=new Space()
  space.add(tile)
  const y=s.y+.3
  const seats=tile.metroSites[0].spots.filter(v=>v.y===y&&v.kind==='train')
  assert.ok(seats.length>=4)
  const z=seats[0].p[1],side=Math.sign(z)
  traverse(space,[[[12.6,4*side],y],[[12.6,z],y],[[-12.6,z],y],[[-12.6,4*side],y]])
  assert.ok(space.project([8,z],y+1,[8,z+2*side],y+1)<1)
  assert.ok(space.ceiling([8,z],y)<y+3)
  assert.ok(tile.labels.some(t=>t.includes(s.lines[0].name)))
})

test('both ends of oblique platforms and the carriage door remain reachable across eras and depths',()=>{
  const histories=['fire','derailment','checkpoint','disused','evacuation','horde','barricade','shelter']
  for(let i=0;i<styles.length;i++){
    const s=example(styles[i],histories[i],12.1+i*4.8,i*.83)
    s.capacity=i%2?3300:720
    s.entry=dir(i*.47).map(x=>x*28)
    const tile=fixture(s),space=new Space()
    space.add(tile)
    traverse(space,stationPath(s))
    for(const [j,level] of s.platforms.entries()){
      for(const side of [-1,1])if(level.open[side<0?0:1]){
        const route=stationExitPath(s,j,side)
        traverse(space,route)
        traverse(space,route.reverse())
      }
      const route=stationTrainPath(s,j)
      assert.ok(route.length>1)
      traverse(space,route)
    }
    assert.equal(tile.metroSites[0].spots.filter(f=>f.kind==='throat').length,s.platforms.length*4)
    for(const {p,y,kind} of tile.metroSites[0].spots){
      assert.ok(!space.solid(p,y,.33),styles[i]+' blocked '+kind)
      if(['platform','hall','shelter','throat'].includes(kind)){
        for(let j=0;j<16;j++)assert.ok(!space.solid(add(p,dir(j*Math.PI/8),.635),y,.33),
          styles[i]+' blocked group '+kind+' at '+p)
      }
    }
    for(const mesh of [tile.base.bake(),tile.near.bake()]){
      assert.ok(mesh.data.every(Number.isFinite))
      assert.ok(mesh.indices.every(i=>i<mesh.data.length/10))
    }
  }
})

for(const [seed,centre,levels] of [['Halcyon',[0,0],1],['Survey-5e84131d',[5278,303],3]]){
  test(seed+' street survey, ticket hall, carriage, platforms and portals agree in streamed sectors',()=>{
    const w=new World(seed),land=new Land(w)
    const s=w.query(centerBox(centre,38),19).find(f=>f.underworld?.kind==='station')?.underworld
    assert.equal(s?.platforms.length,levels)
    const game=new Game({seed,town:s.name,p:s.entry,centre:s.centre,yaw:0},{mode:'explore'})
    const space=game.space
    const routes=[stationPath(s)]
    for(let i=0;i<levels;i++){
      for(const side of [-1,1])if(s.platforms[i].open[side<0?0:1])routes.push(stationExitPath(s,i,side))
      routes.push(stationTrainPath(s,i))
    }
    for(const path of routes)for(const [p] of path)if(!space.get(p))game.integrate(land.generate(...p.map(tile),0,'explore'))
    for(const path of routes){
      traverse(space,path)
      traverse(space,path.reverse())
    }
    const sector=space.get(s.centre)
    assert.ok(sector.labels.some(f=>f.text.includes(s.name)))
    const doors=sector.doors.filter(d=>d.metro)
    assert.ok(doors.length>0)
    for(const d of doors){
      game.p=add(d.p,d.out,1.4)
      game.y=d.y
      aimAt(game,d.p,d.y+1.14)
      assert.equal(game.prompt?.item.id,d.id)
      game.interact()
      for(let i=0;i<120&&game.interaction;i++){
        game.time+=1/60
        interactionStep(game,{},1/60)
      }
      assert.ok(space.open.has(d.id),d.id)
      assert.ok(!space.solid(d.p,d.y,.36))
    }
    const loot=sector.containers.filter(c=>c.metro)
    assert.ok(loot.length>0)
    for(const c of loot){
      if(!space.get(c.p))space.add(land.generate(...c.p.map(tile),0))
      assert.ok(!space.solid(c.p,c.y-.14,.36),c.id)
      assert.ok(Math.abs(space.ground(c.p,c.y)-c.y+.14)<.01,c.id)
    }
  })
}

test('a clinic door blocks movement and sight until the shared native door action is saved and replayed',()=>{
  const s=example('tile','clinic',24,0)
  function game(saved){
    const {solids,doors,underground}=fixture(s)
    const g=world({mode:'explore',nonce:3,saved},{...flat(),solids,doors,underground})
    const door=doors.find(d=>d.metro&&d.name==='FIRST AID')
    assert.ok(door)
    g.p=add(door.p,door.out,1.54)
    g.y=door.y
    g.ready=true
    return {g,door}
  }
  const {g,door}=game(),peer=game().g
  const guest=new CoopWorld(peer,{host:false,send(){}})
  const pass=game=>game.space.project(g.p,door.y+1.2,add(door.p,door.out,-1),door.y+1.2)
  assert.ok(pass(g)<1&&pass(peer)<1)
  assert.ok(g.space.solid(door.p,door.y))
  aimAt(g,door.p,door.y+1.12)
  assert.equal(g.prompt?.item.id,door.id)
  assert.ok(useDoor(g,door))
  assert.equal(pass(g),1)
  assert.equal(g.space.solid(door.p,door.y),false)
  const actor=x=>({p:x.p,y:x.y,name:'Transit',paused:false})
  guest.update(.13,actor(g))
  const host=new CoopWorld(g,{host:true,send:packet=>guest.receive(JSON.parse(JSON.stringify(packet)))})
  host.update(.13,actor(peer))
  assert.equal(pass(peer),1)
  const resumed=game(JSON.parse(JSON.stringify(g.snapshot()))).g
  assert.ok(resumed.space.open.has(door.id))
  assert.equal(pass(resumed),1)
  assert.ok(useDoor(g,door))
  assert.ok(pass(g)<1)
})

test('modern screen barriers shelter passengers but leave the abandoned train doors accessible',()=>{
  const station=example('glass','evacuation',22,0)
  station.platforms[0].line.year=2008
  const sector=fixture(station),space=new Space()
  space.add(sector)
  const y=station.y+.3
  for(const side of [-1,1]){
    assert.ok(space.solid([8.49,6.11*side],y,.25))
    assert.ok(!space.solid([12.4,6.11*side],y,.25))
  }
  traverse(space,stationTrainPath(station,0))
  assert.ok(sector.labels.some(l=>l.includes('STREET')))
  assert.ok(sector.labels.some(l=>l.includes('U')||l.includes('Q1')))
})

test('high-contrast exit boards and platform numbers face both approaches under the suspended ceiling',()=>{
  for(const style of ['glass','steel']){
    const s=example(style,'evacuation',20,0)
    s.year=s.lines[0].year=2009
    s.lines[1].year=2016
    const sector=fixture(s)
    for(const [index,level] of s.platforms.entries()){
      const over=sector.signs.filter(l=>l.y>level.y+2.6&&l.y<level.y+4.1)
      assert.deepEqual(new Set(over.filter(l=>l.text.includes('EXIT')&&!l.style.glow&&l.style.ink<0x303030)
        .map(l=>l.side)),new Set([-1,1]))
      assert.ok(over.some(l=>l.text===level.line.ref+'  ·  '+String(index+1).padStart(2,'0')))
    }
  }
})

test('ceramic vaults line the trackways, keeping the transfer aperture clear of overhead tiles',()=>{
  const s=example('tile','disused',20,0),sector=fixture(s)
  const {data}=sector.base.bake(),near=sector.near.bake().data
  let panels=0,posters=0
  for(let i=0;i<data.length;i+=STRIDE){
    if(data[i+8]!==T.wallTile||data[i+4]>-.1||data[i+1]<s.y+3||data[i+1]>s.y+5.4)continue
    assert.ok(Math.abs(data[i])>5.3||Math.abs(data[i+2])>5.3)
    panels++
  }
  for(let i=8;i<near.length;i+=STRIDE)if(near[i]===T.bill)posters++
  assert.ok(panels>40&&posters>=16)
})

test('a derailed single tram leaves clearance around the tilted nose on the way to the doors',()=>{
  const station=example('palace','derailment',16,0),space=new Space()
  station.capacity=700
  space.add(fixture(station))
  const path=stationTrainPath(station,0)
  traverse(space,path)
  traverse(space,path.reverse())
})
