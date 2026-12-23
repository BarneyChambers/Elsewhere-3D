import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {fabricFor} from '../Elsewhere/src/fabric.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {districtLeaf,gateLeaf} from '../src/neighbourhood-doors.js'
import {districtOutline,outsideWall} from '../src/neighbourhood-view.js'
import {exterior,projection} from '../src/neighbourhood-walls.js'
import {estateWall} from '../src/russian-estates.js'
import {estatePlan} from '../src/russian-panels.js'
import {hoursBoard,russianTrade} from '../src/russian-signs.js'
import {doorHandle,doorHeight} from '../src/interaction.js'
import {architecture,massing} from '../src/regions.js'
import {add,centerBox,centroid,dist,sub} from '../src/geo.js'
import {shutterHeight} from '../src/garage-space.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'
import {streetFeatures} from '../src/street-lots.js'

const seed='Salt-1XQQGTC'
const building={id:'a',kind:'area',p:[[0,0],[24.3,0],[24.3,-12],[0,-12]],box:[0,-12,24.3,0],
  tags:{building:'apartments','elsewhere:district':'ru/estate/point'}}
const finish={quarter:{region:'ru',district:'estate',form:'point'},tex:T.precast,block:51,seed:735,
  ink:0x454e49,c:0xb9b9aa,trim:0xeee5d0}
const face={q:(x,z=0)=>[x,z],u:[1,0],out:[0,1],flip:1,front:true,len:24.3,cols:9,index:0,
  levels:14,dy:3.2,mid:12.15,dw:1.42,y:0,top:44.8,gap:2.15,open:true}
const plain={year:1985,structure:'concrete',wear:.31,balcony:'cantilever'}

test('estate series respect the construction record and leave the folded wall and adjacent lot clear',()=>{
  assert.equal(exterior(finish),estateWall)
  for(const quarter of [{region:'zh',district:'gardens',form:'point'},{region:'ru',district:'perimeter',form:'mansion'},
    {region:'ru',district:'exchange',form:'tower'}])assert.notEqual(exterior({quarter}),estateWall)
  const neighbour={...building,id:'b',p:[[8,.2],[10,.2],[10,8],[8,8]],box:[8,.2,10,8]}
  const folded={...building,p:[[0,0],[24.3,0],[24.3,-12],[-3,-12],[-3,4],[3,4],[3,1],[0,1]]}
  for(const gap of [projection(building,face,[neighbour]),projection(folded,face,[folded])]){
    assert(gap<=.86)
    assert.equal(estatePlan(finish,{...face,gap},plain).stacks.length,0)
  }
  const plan=estatePlan(finish,face,plain)
  assert.equal(plan.stacks.length,2)
  assert(plan.stair.rise>1.35)
  assert.equal(estatePlan(finish,face,{...plain,balcony:'none'}).stacks.length,0)
  assert.equal(estatePlan(finish,{...face,pitched:true},plain).stair.rise,0)
  assert(estatePlan(finish,face,{...plain,balcony:'juliet'}).stacks.every(b=>b.depth<.3))
  const slab={...finish,quarter:{...finish.quarter,form:'slab'}}
  assert.equal(estatePlan(slab,{...face,cols:14,len:39},plain).stacks.length,4)
  assert.equal(estatePlan(slab,{...face,index:1},plain).stacks.length,0)
  assert(estatePlan(slab,face,{...plain,year:1959}).stacks[0].width<plan.stacks[0].width)
})

function wallData(a,w,C=Batch){
  const tile={base:new C(),near:new C(),labels:[],label(p,u,y,b,h,text){this.labels.push(text)}}
  estateWall(tile,building,a,w)
  return tile
}

// Test the projected bounds of entire triangles. A rail spanning a pane
// must fail even if both ends sit safely on the neighbouring masonry.
function unobstructed(mesh,cuts,w){
  const {data,indices}=mesh.bake()
  for(let j=0;j<indices.length;j+=3){
    let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity
    for(let k=0;k<3;k++){
      const i=STRIDE*indices[j+k],x=data[i],y=data[i+1],z=data[i+2]
      assert(Number.isFinite(x+y+z)&&z>=-.001&&z<w.gap)
      assert.notEqual(data[i+8],T.grime,'cut-out moss streaks across the parapet')
      x0=Math.min(x0,x);x1=Math.max(x1,x)
      y0=Math.min(y0,y);y1=Math.max(y1,y)
    }
    const bad=cuts.find(h=>x0<h.x+h.w*.5-.001&&x1>h.x-h.w*.5+.001&&y0<h.base+h.h-.001&&y1>h.base+.001)
    assert(!bad,'obstructed '+JSON.stringify(bad)+' by '+[x0,x1,y0,y1])
  }
}

test('balcony screens, repairs and stair hoods clear the playable windows, shop door and roller',()=>{
  for(const [form,floors,fabric] of [['point',14,plain],['slab',9,{...plain,renovated:true}],
    ['walkup',5,{...plain,year:1962}],['walkup',4,{...plain,balcony:'juliet',structure:'masonry'}]]){
    const a={...finish,quarter:{...finish.quarter,form}}
    for(const store of [false,true]){
      const w={...face,store,dw:store?1.83:1.42,type:'cafe',fabric,levels:floors,top:face.dy*floors,windows:[]}
      const cuts=[{x:w.mid,w:w.dw,h:2.37,base:0}]
      if(!store){
        w.bay={w:3.93,offset:-9.56}
        cuts.push({x:w.mid+w.bay.offset,w:w.bay.w,h:shutterHeight,base:0})
      }
      for(let level=0;level<floors;level++)for(let k=0;k<w.cols;k++){
        const x=(k+.5)*2.7,retail=store&&!level,width=retail?2.2:1.68
        if(!level&&cuts.some(c=>Math.abs(c.x-x)<(c.w+width)*.5+.24))continue
        w.windows.push({x,w:width,k,level,retail,h:retail?1.83:1.7,base:level*w.dy+(retail?.45:.81)})
      }
      const layout=wallData(a,w,BatchLayout),tile=wallData(a,w)
      for(const band of ['base','near']){
        assert.equal(layout[band].n,tile[band].n)
        assert.equal(layout[band].indices.length,tile[band].indices.length)
        unobstructed(tile[band],cuts.concat(w.windows),w)
      }
      assert(tile.labels.includes(store?'КАФЕ':'ПОДЪЕЗД № 1'))
      if(fabric.balcony==='juliet')assert.equal(tile.weatherGlass,undefined)
      else{
        assert(tile.weatherGlass.length>0)
        for(const pane of tile.weatherGlass){
          const [p,,y]=pane
          assert(p[1]>.235&&p[1]<w.gap)
          assert(y>=(store?2:1)*w.dy)
          assert.equal(pane[6],T.stairGlass)
        }
      }
    }
  }
})

test('a steel leaf swings about the normal hinge, with the pull on both faces',()=>{
  const door={id:building.id,w:1.42,tags:building.tags,entrance:'modern',a:[0,0],u:[1,0],out:[0,1],y:0}
  for(const skip of [{store:true},{w:1.83},{roller:true},{entrance:'grille'},{venueLeaf:'hotel'},{shopfront:'dining'}])
    assert.equal(districtLeaf({...door,...skip}),undefined)
  const kinds=new Set(Array.from({length:42},(_,i)=>districtLeaf({...door,id:'block/'+i})))
  assert.equal(kinds.size,3)
  for(const key of kinds){
    const {data}=gateLeaf(key)
    for(const side of [-1,1]){
      const {p:[x,z],y}=doorHandle(door,0,side)
      let low=false,high=false
      for(let i=0;i<data.length;i+=STRIDE){
        const [a,b,c]=data.subarray(i,i+3)
        assert(a>=0&&a<=1.421&&b>=0&&b<=doorHeight+.001&&Math.abs(c)<.141)
        if(Math.hypot(a-x,c-z)>.024)continue
        if(b<y-.11)low=true
        if(b>y+.11)high=true
      }
      assert(low&&high)
    }
  }
})

test('Малинка keeps the same stair vent, real panes, signs, shutter and accessible front doors across mesh passes',()=>{
  const world=new World(seed),land=new Land(world),space=new Space()
  const t=land.generate(31001,-10537,0,'explore')
  const coarse=land.generate(31001,-10537,0,'explore','coarse')
  assert.deepEqual(coarse.detailLayout,[t.near.data.length/STRIDE,t.near.indices.length])
  assert.deepEqual(coarse.glass,t.glass)
  assert(t.labels.some(l=>l.text==='ПОДЪЕЗД № 1'))
  for(const title of ['ПИЦЦЕРИЯ','КЛИНИКА','СЕТЬ','ВОДА','РЕЖИМ РАБОТЫ','СР–ПН 12:00–15:00','18:00–22:30'])
    assert(t.labels.some(l=>l.text===title),title)
  assert(!t.labels.some(l=>/\p{Script=Han}|[a-z]|«$/iu.test(l.text)))
  assert(!t.omittedSigns)
  const box=centerBox(t.origin,141),lots=streetFeatures(world,box),far=streetFeatures(world,box,16)
  const id='p0/74/-25/budbxa7~baabaaaaa/lot1-0'
  const f=lots.find(g=>g.id===id),a=architecture(world,f),p=centroid(f.p)
  const low=far.find(g=>g.id===id)
  assert.deepEqual(low.p,f.p)
  const {height,levels,dy}=massing(f)
  const vertices=[],indices=[]
  districtOutline(low,architecture(world,low),0,height,levels,p,(...v)=>vertices.push(v)-1,indices,far)
  assert(indices.every(i=>i>=0&&i<vertices.length))
  const roof=vertices.filter(v=>v[1]>height+1)
  assert(roof.length>=4)
  const tile={base:new Batch(p),near:new Batch(p)}
  const front=outsideWall(f,0,levels,lots)
  estateWall(tile,f,a,{...front,dy,y:0,top:height,windows:[],fabric:fabricFor(f.tags)})
  const {data}=tile.base.bake()
  for(const [x,y,z] of roof){
    let error=Infinity
    for(let j=0;j<data.length;j+=STRIDE)
      error=Math.min(error,Math.hypot(x-data[j],y-data[j+1],z-data[j+2]))
    assert(error<.001,'street and skyline stair vents disagree by '+error)
  }
  const room=t.rooms.find(r=>r.id===id)
  assert.equal(room.stairs.windows.length,levels)
  let last=0
  for(const r of t.rooms)for(const w of r.stairs?.windows||[])for(const cuts of w)for(const cut of cuts||[]){
    assert.equal(t.glass.data[cut.slot*STRIDE+8],T.pane)
    last=Math.max(last,cut.slot)
  }
  const screen=t.glass.data.findIndex((v,i)=>i%STRIDE===8&&v===T.stairGlass)
  assert(screen>last*STRIDE)
  space.add(t)
  for(const key of [id,id+'/garage','p0/74/-25/budbxa7~baabaabb/lot0-6']){
    const door=t.doors.find(d=>d.id===key)
    if(!door.roller)assert(dist(door.p,lots.find(g=>g.id===key+'/door').p[0])<.01)
    const start=add(door.p,door.out,1.35),end=add(door.p,door.out,-.85)
    assert(space.solid(door.p,door.y))
    space.open.add(key)
    assert(!space.solid(door.p,door.y))
    assert(dist(space.move(start,sub(end,start),door.y),end)<.02)
    assert.equal(space.room(end,door.y).id,door.room||door.id)
    space.blocked.add(key)
    assert(space.solid(door.p,door.y))
  }
})

test('Russian trade signs and enamel hours boards follow the actual tenant',()=>{
  assert.equal(russianTrade('shoes'),'ОБУВЬ')
  assert.equal(russianTrade('doctors'),'КЛИНИКА')
  assert.equal(russianTrade('restaurant',{name:'Траттория «Уралогорск»'}),'ТРАТТОРИЯ')
  assert.equal(russianTrade('restaurant',{cuisine:'pizza'}),'ПИЦЦЕРИЯ')
  const slot={centre:3.6,w:.73}
  const signs=text=>{
    const lines=[]
    const tile={base:new Batch(),label(p,u,y,w,h,line){lines.push(line)}}
    hoursBoard(tile,{opening_hours:text},face,slot)
    if(!lines.length)assert.equal(tile.base.n,0)
    return lines
  }
  assert.deepEqual(signs('24/7'),['РЕЖИМ РАБОТЫ','КРУГЛОСУТОЧНО'])
  assert.deepEqual(signs('Mo-Th 15:00-23:00; Fr-Sa 14:00-01:30'),['РЕЖИМ РАБОТЫ','ПН–ЧТ 15:00–23:00','ПТ–СБ 14:00–01:30'])
  assert.deepEqual(signs('PH off'),[])
  assert.deepEqual(signs(),[])
})
