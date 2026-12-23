import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {add,bounds,centroid,dist,lerp,middle,sub,unit} from '../src/geo.js'
import {districtPalette} from '../src/district-palette.js'
import {exterior} from '../src/neighbourhood-walls.js'
import {quayWall} from '../src/chinese-waterfront.js'
import {bankFront,landingPlan} from '../src/chinese-banks.js'
import {riverDepth} from '../src/riverbed.js'
import {boatWater} from '../src/boat-water.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'

const area=(id,tags,p)=>({id,tags,p,kind:'area',box:bounds(p)})
const house=area('house',{building:'house'},[[0,0],[14,0],[14,-9],[0,-9]])
const channel=area('cut',{water:'canal'},[[-25,8.6],[32,8.6],[32,11.29],[-25,11.29]])
const wall={q:(x,d=0)=>[x,d],u:[1,0],out:[0,1],y:0,top:9.42,levels:3,dy:3.14,len:14,cols:5,
  open:true,index:0,mid:7,dw:1.42,gap:2.15,flip:1}

test('a rear gallery needs a visible bank, including narrow waterways and inner rings',()=>{
  const survey=(...blocks)=>bankFront({blocks:[house,...blocks]},wall)
  assert.equal(survey(),undefined)
  assert.equal(survey({...channel,tags:{water:'pond'}}),undefined)
  assert.equal(survey({...channel,tags:{water:'river',intermittent:'yes'}}),undefined)
  const far=area('lake',{water:'lake'},[[-11,110],[25,110],[25,129],[-11,129]])
  assert.equal(survey(far),undefined)
  const pier=area('shed',{building:'shed'},[[8,5],[8.3,5],[8.3,6],[8,6]])
  assert.equal(survey(channel,pier),undefined)
  assert.ok(Math.abs(survey(channel).distance-8.6)<1e-6)
  const sea=area('bay',{water:'sea'},[[-40,-40],[40,-40],[40,40],[-40,40]])
  sea.holes=[[[-20,-19],[25,-19],[25,6],[-20,6]]]
  assert.ok(Math.abs(survey(sea).distance-6)<1e-6)
  assert.equal(bankFront({blocks:[channel]},{...wall,open:false}),undefined)
})

test('an otherwise usable bank leaves roads, crossings, loot and sector seams clear',()=>{
  const blocks=[house,channel],site=bankFront({blocks},wall)
  const tile={blocks,fs:blocks,box:[-64,-64,64,64],h:()=>1.2,quays:[],
    solids:[],fixtures:[],spawns:[],scenery:[],containers:[]}
  assert.ok(landingPlan(tile,site,[]))
  const p=[[-20,7.1],[34,7.1]]
  const lane={kind:'line',box:bounds(p),p,tags:{highway:'footway'}}
  assert.equal(landingPlan({...tile,fs:[...blocks,lane]},site,[]),undefined)
  assert.equal(landingPlan({...tile,crossings:[{p,r:1.65,box:bounds(p)}]},site,[]),undefined)
  assert.equal(landingPlan({...tile,solids:[{a:p[0],b:p[1],r:.15}]},site,[]),undefined)
  const containers=[1,7,13].map(x=>({p:[x,7]}))
  assert.equal(landingPlan({...tile,containers},site,[]),undefined)
  assert.equal(landingPlan({...tile,box:[-64,-64,64,9]},site,[]),undefined)
})

test('street and water bays preserve breakable windows, address plates, doors and shutters',()=>{
  const textures=new Set()
  for(const material of ['wood','brick','plaster','concrete'])for(const front of [true,false])for(let i=0;i<8;i++){
    const a={seed:198+i,block:13,pattern:{entrance:i%4,crown:i,columns:i%4,windows:i%6,balcony:i}}
    districtPalette(a,{region:'zh',district:'quay',form:'row'},material)
    assert.equal(exterior(a),quayWall)
    const gap=[.186,.741,.973,1.163,1.167,1.356,1.665,2.15][i],store=front&&i%2===0
    const holes=front?[{x:7,w:1.42,h:2.37,b:0,door:true},{x:11.2,w:3.09,h:2.28,b:0,door:true}]:[]
    const windows=[]
    for(let level=0;level<3;level++)for(let k=0;k<5;k++){
      if(front&&!level&&k>1)continue
      const retail=store&&!level,w=retail||material==='concrete'?2.3:1.58
      const cut={x:(k+.5)*2.8,w,k,h:retail?1.83:1.7,base:level*wall.dy+(retail?.45:.81),level,retail}
      windows.push(cut)
      if(!level)holes.push({...cut,b:cut.base})
    }
    const draw=C=>{
      const tile={near:new C(),base:new C(),blocks:[house,channel],label(){}}
      quayWall(tile,house,a,{...wall,front,gap,open:gap>.73,holes,windows,store,title:'水巷茶庄'})
      return tile
    }
    const mesh=draw(Batch),layout=draw(BatchLayout)
    assert.equal(!!mesh.landingSites,!front&&gap>.73)
    const cuts=windows.concat(holes.filter(h=>h.door).map(h=>({...h,base:0})))
    for(const band of ['base','near']){
      assert.equal(layout[band].n,mesh[band].n)
      assert.equal(layout[band].indices.length,mesh[band].indices.length)
      const {data}=mesh[band].bake()
      for(let j=0;j<data.length;j+=STRIDE){
        const x=data[j],y=data[j+1],z=data[j+2]
        textures.add(data[j+8])
        assert.ok(Number.isFinite(x+y+z)&&z<gap)
        for(const cut of cuts)if(z<.43&&Math.abs(x-cut.x)<cut.w*.5-.002)
          assert.ok(y<=cut.base+.002||y>=cut.base+cut.h-.002)
        if(front&&Math.abs(x-8.185)<.259&&z>.107)assert.ok(y<1.54||y>1.869)
      }
    }
  }
  for(const t of [T.greyTile,T.screen,T.wood,T.light,T.iron,T.fret])assert.ok(textures.has(t))
})

const id='p1/683/-149/b13y6jz4~babbaa/lot4-2'

test('the two passes replay the same stone flight, house and river access in 清陵',()=>{
  const land=new Land(new World('Salt-1XQQGTC'))
  const sector=pass=>land.generate(83791,-18269,0,'explore',pass)
  const d=sector('full'),coarse=sector('coarse')
  assert.deepEqual(coarse.detailLayout,[d.near.data.length/STRIDE,d.near.indices.length])
  assert.deepEqual(coarse.quays,d.quays)
  assert.deepEqual(coarse.doors,d.doors)
  assert.deepEqual(coarse.containers,d.containers)
  const near=sector('near')
  assert.deepEqual(near.data,d.near.data)
  assert.deepEqual(near.indices,d.near.indices)
  const space=new Space()
  space.add(d)
  const door=d.doors.find(f=>f.id===id),from=add(door.p,door.out,.64),to=add(door.p,door.out,-.64)
  const through=()=>space.move(from,sub(to,from),door.y)
  assert.ok(dist(through(),to)>.5)
  space.open.add(id)
  assert.ok(dist(through(),to)<.001)
  assert.equal(space.room(through(),door.y).id,id)

  const [deck,head,flight,berth]=['deck','head','stairs','berth'].map(n=>d.quays.find(s=>s.id===id+'/7/landing/'+n))
  const [a,b,,c]=deck.p,u=unit(sub(b,a)),v=unit(sub(c,a))
  const start=flight.structure.start,end=flight.structure.end
  assert.ok(start-end>3)
  assert.equal(deck.structure.start,start)
  assert.equal(berth.structure.start,end)
  const step=add(a,u,1.34),turn=middle(a,head.p[1])
  const route=[add(step,v,-.44),add(step,v,1.37),add(turn,v,1.37),centroid(head.p),centroid(berth.p)]
  const walk=(p,q)=>{
    const count=Math.ceil(dist(p,q)/.084)
    let prev=p
    for(let i=1;i<=count;i++){
      const next=lerp(p,q,i/count),y=space.ground(prev,start),h=space.ground(next,y)
      assert.ok(Math.abs(h-y)<.43)
      assert.ok(!space.solid(next,h)&&!space.water(next,h))
      assert.ok(dist(space.move(prev,sub(next,prev),y),next)<.001)
      prev=next
    }
  }
  for(let i=1;i<route.length;i++){
    walk(route[i-1],route[i])
    walk(route[i],route[i-1])
  }
  assert.ok(Math.abs(space.ground(centroid(flight.p),start)-(start+end)*.5)<.001)
  const edge=middle(berth.p[2],berth.p[3]),water=add(edge,v,.56)
  assert.ok(riverDepth(d,water)>0&&space.water(water,end))
  assert.equal(boatWater(space,water).kind,'river')
  const post=add(add(berth.p[2],u,-.194),v,-.179)
  assert.ok(space.solid(post,end,.05,.45))
})

test('a coastal landing meets the sea in 西城 while inland quay houses in 龙浦 stay dry',()=>{
  const d=new Land(new World('Halcyon')).generate(-168695,152137,0,'explore')
  const deck=d.quays.find(s=>s.id.endsWith('/landing/deck'))
  const space=new Space()
  space.add(d)
  const edge=middle(deck.p[2],deck.p[3]),v=unit(sub(deck.p[2],deck.p[1]))
  const p=add(edge,v,-.21),y=deck.structure.start
  assert.equal(space.ground(p,y),y)
  assert.ok(!space.water(p,y))
  assert.equal(boatWater(space,add(edge,v,.56)).kind,'sea')
  const inland=new Land(new World('Salt-1XQQGTC')).generate(-51783,149735,0,'explore','coarse')
  assert.ok(inland.rooms.filter(r=>r.district?.district==='quay').length>40)
  assert.ok(!inland.quays?.some(q=>q.id.endsWith('/landing/deck')))
})
