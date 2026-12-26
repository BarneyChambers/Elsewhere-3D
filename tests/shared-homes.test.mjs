import assert from 'node:assert/strict'
import test from 'node:test'
import {World} from '../Elsewhere/src/world.js'
import {Game} from '../src/game.js'
import {checkControls} from '../tools/production/indoor-controls.mjs'
import {Land} from '../src/tiles.js'
import {inBay,livingSpace} from '../src/garage-space.js'
import {residence} from '../tools/interior-samples.js'
import {studyRoom} from '../tools/occupied-study.js'
import {unitAt,flipSwitch,circuitMask} from '../src/room-power.js'
import {roomBatch,roomStock} from '../src/interior.js'
import {walkingGrid,needsApproach,insideFloor} from '../src/floor-space.js'
import {overlap} from '../src/interior-space.js'
import {add,area,dot,normal,roll,sub,tile} from '../src/geo.js'

const plot=i=>studyRoom(98750+i,{use:'apartments',width:22+i%4,depth:21+i%5,levels:5,
  origin:[4518493.33,-685937.08],u:[Math.cos(i),Math.sin(i)],
  context:{density:.98,wealth:.49,rural:false,year:1995}},i%3+1,true)

test('new private wings have actual windows, clear openings, connected furniture and distinct control keys',t=>{
  const roles=new Set(),widths=new Set(),plans=new Set()
  let flats=0,large=0,added=0,near=0,far=0
  for(let i=0;i<72;i++){
    const {room:r,batches:[mesh],installed}=plot(i)
    if(r.store||r.type!=='home')continue
    large++
    const zones=r.zones.filter(z=>z.wing)
    if(zones.length)added++
    const name=r.id+' seed '+(98750+i)
    const grid=walkingGrid(r,r.door)
    assert(grid.walk(r.fittings),name)
    assert(grid.approach(r.switch),name+' switch')
    const keys=r.fixtures.concat(r.containers).map(item=>item.id)
    assert.equal(new Set(keys).size,keys.length,name+' duplicated keys')
    for(const z of zones){
      roles.add(z.role)
      assert(z.door&&grid.approach({p:z.door,u:z.u,w:z.opening,d:.105,entrance:z.door}),name+' entrance')
      const wall=r.walls[z.wall]
      assert(wall,name+' wall')
      const centre=dot(sub(z.p,wall.a),wall.u)
      for(const cut of wall.holes){
        const separation=Math.abs(centre-cut.x)
        assert(Math.abs(separation-(z.w-.105)/2)>cut.w/2+.05,name+' pier')
      }
      const parts=r.fittings.slice(z.first,z.last)
      assert(parts.every(f=>f.wing===z.wing),name+' sequence')
      assert(installed.some(f=>f.selector==='installed.'+z.role),name+' missing geometry '+z.role)
      const has=type=>parts.some(f=>f.type===type)
      if(z.role==='studioApartment'){
        flats++
        widths.add(z.w.toFixed(2))
        const across=Math.abs(dot(parts.find(f=>f.type==='bed').u,z.u))<.01
        plans.add((across?'side':'end')+(has('desk')?'Study':'Lounge'))
        assert(z.switch&&grid.approach(z.switch),name+' local switch')
        const reach=grid.approach(z.switch)
        assert.equal(unitAt(r,reach),z,name+' switch reachable on the private side')
        const offset=Math.abs(dot(sub(z.switch.p,z.door),z.u))
        assert(offset>z.opening/2-.16,name+' clear the walking line')
        if(offset<z.opening/2&&!z.switch.pull){
          assert(Math.abs(dot(normal(z.switch.u),z.u)+1)<1e-6,name+' face into the flat')
          assert(Math.abs(offset-z.opening/2)<.05,name+' mounted on the return')
        }
        assert(z.unit&&z.glazing>0,name+' unit')
        assert(has('bed')&&(has('kitchenette')||has('kitchen'))&&has('bath')&&has('armchair'),name)
        const wet=r.zones.find(b=>b.role==='bathroom'&&b.unit===z.unit)
        assert(wet&&grid.approach({p:wet.door,entrance:wet.door,u:wet.gate,w:wet.opening,d:.105}),name+' bathroom')
        assert(r.finish.fields?.some(f=>f.role==='bathroom'&&overlap(wet,f)),name+' wet floor')
        for(const kind of ['water','stove','seat','bed'])
          assert(r.fixtures.some(f=>f.id.startsWith(z.unit+'/')&&f.type===kind),name+' '+kind)
      }
      if(z.role==='libraryRoom')assert(has('bookcase')&&has('desk'))
      if(z.role==='musicRoom')assert(has('amplifier')&&has('desk'))
      if(z.role==='guestRoom')assert(has('bed')&&has('nightstand'))
      if(z.role==='privateStudy')assert(has('desk'))
      if(z.role==='den')assert(has('armchair'))
    }
    for(const [j,f] of r.fittings.entries()){
      assert(insideFloor(r,f.p,f.u,f.w-.01,f.d-.01),name+' outside '+f.type)
      if(needsApproach(f))assert(grid.approach(f),name+' '+f.type)
      if(f.hob!=null)assert(grid.approach(f,f.hob)&&grid.approach(f,f.sink),name+' kitchen')
      for(let k=0;k<j;k++)assert(!overlap(f,r.fittings[k],-.001),name+' '+f.type+' hits '+r.fittings[k].type)
      if(f.wing&&f.type==='armchair'){
        const landing=add(f.p,normal(f.u),f.d*.5+.438)
        assert(grid.approach({p:landing,u:f.u,w:.8,d:.8,entrance:landing}),name+' chair landing')
      }
    }
    near=Math.max(near,mesh.indices.length/3)
    far=Math.max(far,roomBatch(r,false,null,0,null,{coarse:true}).indices.length/3)
    if(i%19===0)assert.deepEqual(plot(i).room.zones,r.zones)
  }
  t.diagnostic(JSON.stringify({large,flats,added,roles:[...roles],spans:widths.size,plans:[...plans],near,far}))
  assert(large>50&&added>=large*.8&&flats>10,'missing fitted wings on generous blocks')
  assert(roles.size>=6)
  assert(widths.size>15&&plans.size>=3,'vary the sleeping wall and the work or seating plan, not just the finishes')
  assert(near<=65000&&far<=17000)
})

test('crowded blocks keep operable homes within both geometry budgets',t=>{
  let largest=0,distant=0,homes=0
  for(const i of [38,62,94,150,158,254,326,444,662,1334,1382,1518,1670,1782,1806,1966]){
    const {room:r,batches:[m],installed}=residence(i,true)
    assert(r.units?.length>=4,'multi-family regression '+i)
    const far=roomBatch(r,false,null,0,null,{coarse:true})
    const motion=[]
    const near=roomBatch(r,false,null,0,null,{motion})
    assert.equal(near.indices.length,m.indices.length)
    largest=Math.max(largest,m.indices.length/3)
    distant=Math.max(distant,far.indices.length/3)
    for(const z of r.units){
      homes++
      for(const type of ['seat','water','stove','bed','switch'])
        assert(r.fixtures.some(f=>f.type===type&&f.id.startsWith(z.unit+'/')),z.unit+' missing '+type)
      assert(motion.some(p=>p.f.id===z.unit+'/door'&&p.end>p.start))
    }
    for(const key of ['threshold','sink','faucet','refrigerator','peephole','plumbingPipe'])
      assert(installed.filter(x=>x.selector==='installed.'+key&&x.count>0).length>=r.units.length,i+' loses '+key)
  }
  t.diagnostic(JSON.stringify({largest,distant,homes}))
  assert(largest<=65000&&distant<=17000)
})

test('closely spaced bays still fit the budget on double frontages and large courtyards',t=>{
  let homes=0,near=0,far=0
  const floors=[[60291,3],[60102,2],[60096,0],[60015,3],[90987,3,20],[90580,0,20],[111223,3,20],
    [116346,2,20],[116737,1,20],[115822,2,20],[116391,3,20],[116299,3,20],[117430,2,20]]
  for(const [seed,level,min=23] of floors){
    const r=k=>roll(seed,k+1182),angle=r(0)*Math.PI*2
    const {room,batches:[mesh]}=studyRoom(seed,{use:'apartments',width:min+(36-min)*r(1),depth:min+(36-min)*r(2),levels:5,
      origin:[4518493.33,-685937.08],u:[Math.cos(angle),Math.sin(angle)],
      context:{density:.68+r(4)*.32,wealth:r(5),rural:false,year:1944+Math.floor(r(9)*81)}},level)
    for(const flat of room.units){
      const tap=room.fittings.find(f=>f.shower?.wing===flat.unit)?.shower
      assert(tap?.levelEntry,flat.unit+' has no wet-room control')
    }
    homes+=room.units.length
    near=Math.max(near,mesh.indices.length/3)
    far=Math.max(far,roomBatch(room,false,null,0,null,{coarse:true}).indices.length/3)
  }
  t.diagnostic(JSON.stringify({homes,near,far}))
  assert(homes>=96)
  assert(near<=65000&&far<=17000)
})

test('independent flats leave a public way to each threshold and both stair flights even when sealed',t=>{
  const jobs=new Set(),finishes=new Set(),sizes=new Set()
  let divided=0,seen=0,homes=0
  for(let i=0;i<28;i++){
    const {room:r}=plot(i)
    if(r.store||r.type!=='home')continue
    seen++
    if(!r.subdivision)continue
    divided++
    const units=r.units
    assert(units.length>=2)
    assert.equal(new Set(units.map(z=>z.letter)).size,units.length)
    const publicWay=walkingGrid(r,r.door)
    const closed=units.map(z=>({...z,type:'partition',h:2.6}))
    const common=r.fittings.filter(f=>!units.some(z=>z.unit===f.wing))
    assert(publicWay.walk([...closed,...common],[]),r.id+' private shortcut to the stair')
    for(const f of common)assert(!['bed','cot','kitchenette','bath','kitchen','sinkUnit'].includes(f.type),
      r.id+' '+f.type+' in shared circulation')
    const open=walkingGrid(r,r.door)
    assert(open.walk(r.fittings))
    for(const z of units){
      homes++
      jobs.add(z.brief.activity);finishes.add(z.brief.finish);sizes.add(z.brief.rooms)
      const porch=add(z.door,normal(z.u),.78)
      const door=r.pockets.find(p=>p.id===z.unit+'/door')
      assert(door&&publicWay.approach({...door,entrance:porch}),z.unit+' lost public access')
      const privateParts=r.fittings.slice(z.first,z.last)
      assert(privateParts.some(f=>f.type==='kitchenette'||f.type==='kitchen'&&f.w>=2.36))
      for(const type of ['bed','bath','fridge'])
        assert(privateParts.some(f=>f.type===type),z.unit+' missing '+type)
      const entries=r.pockets.filter(p=>p.id.startsWith(z.unit+'/'))
      assert.equal(entries.length,z.brief.rooms+1,z.unit+' entrance, bathroom and all bedrooms')
      assert.equal(new Set(entries.map(f=>f.id)).size,entries.length)
      for(const type of ['seat','water','stove','bed','switch'])
        assert(r.fixtures.some(f=>f.type===type&&f.id.startsWith(z.unit+'/')),z.unit+' missing '+type)
      for(const p of entries)for(const sign of [-1,1])
        assert(open.approach({...p,entrance:add(p.p,p.out,.68*sign)}),p.id+' access '+sign)
    }
  }
  t.diagnostic(JSON.stringify({seen,divided,homes,jobs:jobs.size,finishes:finishes.size,sizes:[...sizes]}))
  assert(seen>=18&&divided>=.75*seen&&homes>=2.5*divided)
  assert(jobs.size>=8&&finishes.size>=3&&sizes.size>=3)
})

test('the same upper stack keeps its entrance, water services and public circulation across tenants',()=>{
  let pairs=0,flats=0,families=0,changes=0
  for(const i of [0,1,4,6,12,19,22,25,26,31,35,36,39,48,52,58,60,65,70]){
    const floor=l=>studyRoom(98750+i,{use:'apartments',width:22+i%4,depth:21+i%5,levels:5,
      origin:[4518493.33,-685937.08],u:[Math.cos(i),Math.sin(i)],
      context:{density:.98,wealth:.49,rural:false,year:1995}},l,true).room
    const b=floor(2),a=floor(1)
    assert.equal(!!a.subdivision,!!b.subdivision,'missing storey '+i)
    if(!a.subdivision)continue
    pairs++
    const estate=r=>r.units.map(z=>[z.slot,z.letter,z.brief.stack,z.p,z.u,z.w,z.d,z.door,z.shaft])
    assert.deepEqual(estate(a),estate(b),'shifted apartment on storey '+i)
    for(const [k,z] of a.units.entries()){
      flats++
      const above=b.units[k]
      const equipment=(r,z)=>r.fittings.slice(z.first,z.last).filter(f=>f.type==='bath'||f.type==='kitchenette'||f.type==='kitchen')
        .map(f=>[f.stack,f.p,f.u,f.w,f.d])
      assert.deepEqual(equipment(a,z),equipment(b,above))
      if(z.brief.activity!==above.brief.activity)changes++
      if(z.brief.rooms>1)families++
    }
  }
  assert(pairs>12&&flats>35&&changes>25&&families>=14)
})

test('Blue Hour apartments share a ground lobby without occupying the private garages',t=>{
  const city=new Land(new World('Salt-1XQQGTC'))
  const sector=city.generate(...[3968279.491496423,-1348942.2283717173].map(tile),0)
  const buildings=sector.rooms.filter(r=>r.garage&&r.brief?.use==='apartments')
  let divided=0,flats=0,notched=0
  for(const r of buildings){
    if(!r.subdivision)continue
    divided++
    if(r.p.length>4)notched++
    const entry=add(r.street.p,normal(r.street.u),.87)
    const walk=walkingGrid(livingSpace(r,r.garage),entry)
    const common=r.fittings.filter(f=>!r.units.some(z=>z.unit===f.wing))
    assert(walk.walk([...common,...r.units.map(z=>({...z,type:'partition',h:2.5}))],[]),r.id)
    for(const z of r.units){
      assert(!inBay(r.garage,z.p,z.u,z.w,z.d),z.unit)
      assert(walk.approach({...z,entrance:add(z.door,normal(z.u),.78)}),z.unit)
      flats++
    }
    assert(!r.fittings.some(f=>inBay(r.garage,f.p,f.u,f.w,f.d)))
  }
  t.diagnostic(JSON.stringify({garages:buildings.length,notched,divided,flats}))
  assert(buildings.length>=8&&divided>=3&&flats>=7&&notched>=1)
})

test('courtyard access preserves daylight and makes use of both wings',t=>{
  let homes=0,inside=0,used=0
  for(const i of [4,9,48,60,65]){
    const {room:r}=plot(i)
    assert(r.holes?.length&&r.subdivision,'courtyard '+i)
    inside+=Math.abs(area(r.p))-r.holes.reduce((n,h)=>n+Math.abs(area(h)),0)
    for(const z of r.units){
      homes++
      used+=z.w*z.d
      assert(z.glazing>0&&insideFloor(r,z.p,z.u,z.w,z.d))
    }
  }
  t.diagnostic(JSON.stringify({homes,share:used/inside}))
  assert(homes>=14&&used/inside>.38)
})

test('shared benches and outerwear can be used without opening a private home',t=>{
  const stands=new Set(),read=new Set()
  let divided=0,benches=0,racks=0,displays=0
  for(let i=0;i<36;i++){
    const {room:r,installed}=plot(i)
    if(!r.subdivision)continue
    divided++
    const common=r.fittings.filter(f=>!f.wing)
    const shut=walkingGrid(r,r.door)
    assert(shut.walk([...common,...r.units.map(z=>({...z,type:'partition',h:2.6}))],[]))
    for(const f of common){
      if(f.type==='mailboxes')assert(shut.approach(f))
      if(f.type==='benchSeat'){
        benches++
        assert(r.fixtures.some(v=>v.type==='seat'&&v.p===f.p&&v.y===r.y+f.seat))
      }else if(f.outerwear){
        racks++
        stands.add(f.type)
        assert.equal(f.type,r.subdivision.reception)
        const box=r.containers.find(v=>v.id===r.stockKeys[f.stock])
        assert(box&&box.kind==='clothes'&&box.p===f.p)
        const before=roomStock(r,{})
        const after=roomStock(r,{[box.id]:{}},before)
        assert.equal(before[f.stock],0)
        assert.equal(after[f.stock],2)
        assert(installed.some(x=>x.selector==='installed.'+f.type))
        if(!read.has(f.type)){
          read.add(f.type)
          const a=roomBatch(r,false,null,0,before),b=roomBatch(r,false,null,0,after)
          assert(a.indices.length>b.indices.length,f.type+' should empty')
        }
      }else continue
      const p=add(f.p,normal(f.u),f.d/2+.438)
      assert(shut.approach(f)&&shut.approach({...f,entrance:p}))
      for(const other of common)if(other!==f)assert(!overlap({p,u:f.u,w:.8,d:.8},other))
    }
    if(r.subdivision.board){
      assert(installed.some(x=>x.selector==='installed.bulletinBoard'&&x.count>0))
      displays++
    }
  }
  t.diagnostic(JSON.stringify({stands:[...stands],divided,benches,racks,displays}))
  assert(divided>=25&&benches>=divided*.58&&racks>=divided*.65&&displays>=divided*.75)
  assert.equal(stands.size,3)
})

test('public halls, wet services and family fittings use indexed geometry in normal room batches',()=>{
  const selectors=new Set()
  for(const i of [0,1,6,11,21,22,25,31,39,51,52,62,67]){
    const {room:r,installed,batches:[m]}=plot(i)
    if(!r.subdivision)continue
    const names=new Set(installed.map(x=>x.selector.slice('installed.'.length)))
    for(const key of names)selectors.add(key)
    const parts=r.fittings
    for(const name of ['corridor','threshold','peephole','plumbingPipe','pipeFitting'])
      assert(names.has(name),r.id+' '+name)
    assert.equal(names.has('wainscot'),r.subdivision.lining==='panel')
    assert.equal(names.has('dryingRack'),parts.some(f=>f.type==='airer'))
    assert.equal(names.has('bunkBed'),parts.some(f=>f.berth))
    assert(r.pockets.every(p=>p.name))
    for(const z of r.units){
      const entry=r.pockets.find(p=>p.id===z.unit+'/door')
      assert.equal(entry.name,(z.role==='apartment'?'Flat ':'Studio ')+z.letter)
      assert(r.finish.fields.some(f=>f.unit===z.unit&&f.role==='living'))
    }
    assert(m.indices.length/3<65000)
    assert.deepEqual(roomBatch(r),m)
  }
  for(const i of [0,1,6,11,22]){
    const {room:r,installed}=studyRoom(98750+i,{use:'apartments',width:22+i%4,depth:21+i%5,levels:5,
      context:{density:.98,wealth:.49,rural:false,year:1995}},0,true)
    if(!r.subdivision)continue
    for(const record of installed)selectors.add(record.selector.slice('installed.'.length))
    assert(r.subdivision.lobby)
    const bank=r.fittings.find(f=>f.type==='mailboxes')
    if(bank)assert.equal(bank.letters.length,r.units.length)
  }
  for(const key of ['entranceHall','mailbox','dryingRack','wainscot','bunkBed'])
    assert(selectors.has(key),key)
})

test('landings stay lit when a tenant switches off their flat and the common switch leaves neighbours alone',()=>{
  for(const i of [0,1,9,11,19,25]){
    const {room:r}=plot(i)
    const units=r.units
    assert(r.subdivision&&units.length>1)
    const lamps=r.luminaires.filter(l=>l.group==='corridor')
    assert(lamps.length>0&&lamps.every(l=>!l.circuit&&!unitAt(r,l.p)))
    for(const z of units){
      const lights=r.luminaires.filter(l=>l.circuit===z.unit)
      assert(lights.some(l=>l.group==='living'),z.unit+' living room')
      assert(lights.some(l=>l.group==='bathroom'),z.unit+' bathroom')
      const game={room:r,clock:0,sound:()=>{},message:assert.fail}
      flipSwitch(game,r.fixtures.find(f=>f.circuit===z.unit&&f.type==='switch'))
      assert.equal(circuitMask(game,r),z.bit)
      flipSwitch(game,r.fixtures.find(f=>f.id===r.id+'/lighting'))
      assert.equal(circuitMask(game,r),z.bit)
      assert(game.unlit[r.id])
    }
  }
})

test('a letterbox bank and an angled landing both leave the actual pull side usable with all neighbours closed',()=>{
  for(const seed of [2284,2798,3594,5356]){
    const r=i=>roll(seed,1198+i),a=r(3)*Math.PI*2,levels=3+Math.floor(r(4)*3)
    for(let j=0;j<levels;j++){
      const {room,door}=studyRoom(seed,{use:'apartments',origin:[-5464359.443657584,836366.0530256118],
        u:[Math.cos(a),Math.sin(a)],levels,width:14+12*r(5),depth:14+12*r(6),
        context:{density:.68+.32*r(7),wealth:r(8),rural:false,year:1944+Math.floor(r(9)*81)}},j)
      // The converted top pair shares a single home across a gallery.
      if(j&&room.gallery)continue
      assert(room.subdivision,seed+' missing plan')
      const {units}=room,entry=j?room.door:add(room.door,door.out,-.87)
      const grid=walkingGrid(livingSpace(room,room.garage),entry)
      const closed=units.map(z=>({...z,type:'partition',h:2.6}))
      const common=room.fittings.filter(f=>!f.wing)
      assert(grid.walk([...closed,...common],[]))
      for(const z of units)assert(grid.approach({...z,entrance:add(z.door,normal(z.u),.78)}),z.unit)
    }
  }
})

test('play both sides of the Blue Hour bedroom doors beside the washroom',()=>{
  const start={seed:'Salt-1XQQGTC',p:[3968279.491496423,-1348942.2283717173],yaw:0}
  const g=new Game(start,{mode:'explore',nonce:47})
  const data=new Land(new World(start.seed)).generate(...start.p.map(tile),0)
  g.integrate(data)
  g.readyAtSpawn(false)
  const base=data.rooms.find(r=>r.id==='p0/74/-25/b1g6twrv~babaaba/lot3-3')
  const room=g.space.level(base,1)
  assert(room.subdivision)
  assert(room.pockets.some(f=>f.role==='bedroom'))
  const grid=walkingGrid(room,room.door)
  assert(grid.walk(room.fittings))
  const report={checks:{},errors:[]}
  checkControls(g,room,room,grid,report,'bluehour')
  assert.deepEqual(report.errors,[])
  assert.equal(report.checks.mailboxes?.checked,1)
  assert.equal(report.checks[room.subdivision.reception]?.checked,1)
  assert.equal(report.checks.benchSeat?.checked,1)
})

test('larger flats actually fit a living group, dining seats and a fitted kitchen behind their own front door',t=>{
  let complete=0,home=0,table=0,paired=0,full=0,studio=0
  for(let i=0;i<40;i++){
    const {room:r}=plot(i)
    if(!r.subdivision)continue
    for(const z of r.units){
      if(z.brief.rooms===1){studio++;continue}
      home++
      const fs=r.fittings.slice(z.first,z.last)
      const sofa=fs.find(f=>f.type==='couch'&&f.group==='living')
      const pair=fs.some(f=>f.type==='coffeeTable'&&f.group==='living')
      const meal=fs.find(f=>f.type==='table'&&f.group==='dining')
      const cook=fs.find(f=>f.type==='kitchen'&&f.w>=2.36)
      if(sofa&&pair)paired++
      if(meal?.chairs>=2)table++
      if(cook)full++
      if(sofa&&pair&&meal?.chairs>=2)complete++
    }
  }
  t.diagnostic(JSON.stringify({home,studio,paired,table,complete,full}))
  assert(home>45&&studio>25&&paired>home*.57&&table>home*.43&&complete>home*.25&&full>home*.25)
})

test('an existing studio tenant keeps their work or collection after the neighbours move in',()=>{
  const start={seed:'Salt-1XQQGTC',p:[10.348199007958826,135.59859704339453],yaw:0}
  const g=new Game(start,{mode:'explore',nonce:47})
  const data=new Land(new World(start.seed)).generate(...start.p.map(tile),0)
  g.integrate(data)
  g.readyAtSpawn(false)
  const base=data.rooms.find(r=>r.id==='p0/0/0/ward/2t~bbaaabb/lot1-0')
  for(const [level,activity,feature] of [[2,'music','microphone'],[3,'records','recordPlayer']]){
    const r=g.space.level(base,level),z=r.units[0],installed=[]
    assert.equal(z.brief.activity,activity)
    const fixtures=r.fittings.slice(z.first,z.last)
    assert(fixtures.some(f=>f.activity===activity&&f.type===(activity==='music'?'desk':'bookcase')),activity)
    assert(r.luminaires.some(f=>f.kind==='accent'&&f.circuit===z.unit))
    roomBatch(r,false,null,0,null,{installed})
    assert(installed.some(f=>f.selector==='installed.'+feature))
  }
})
