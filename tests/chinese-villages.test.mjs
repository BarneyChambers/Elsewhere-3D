import assert from 'node:assert/strict'
import test from 'node:test'
import {World} from '../Elsewhere/src/world.js'
import {add,basis,centerBox,centroid,dir,dist,dot,normal,sub} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {architecture,massing} from '../src/regions.js'
import {cityRoof} from '../src/city-roofs.js'
import {roofPlan,skyline} from '../src/roofline.js'
import {cottageSurvey} from '../src/attics.js'
import {laneFinish} from '../src/chinese-village-roofs.js'
import {gableEnds} from '../src/chinese-gables.js'
import {tenantIndex} from '../src/venues/sites.js'
import {streetFeatures} from '../src/street-lots.js'
import {Land} from '../src/tiles.js'

const seed='Salt-1XQQGTC',origin=[4653312,-19226496],u=dir(.492),q=basis(origin,u)
const house={id:'lot',p:[q(0,0),q(15,0),q(15,8),q(0,8)],tags:{building:'house','roof:shape':'gabled'}}
const a={lane:'village',seed:65,city:{hot:true},block:3,variant:0,roof:0x373739,c:0xdbd4cb,ink:0x382628}
const tile=C=>({base:new C(origin),near:new C(origin),seed:17})
const vertices=(m,fn)=>{
  const {data,indices}=m.bake()
  assert.ok(data.every(Number.isFinite))
  assert.ok(indices.every(i=>i*STRIDE<data.length))
  for(let i=0;i<data.length;i+=STRIDE)fn([data[i]+origin[0],data[i+2]+origin[1]],data[i+1],data[i+8],data[i+9])
}
function outline(f,a,p,base=7,seed=17,tenant){
  const indices=[],v=[]
  p.finish.outline(f,a,p,seed,base,origin,(x,y,z,c,m)=>v.push({p:add(origin,[x,z]),y,c,m})-1,indices,tenant)
  assert.ok(indices.length&&indices.length%3===0&&indices.every(i=>i>=0&&i<v.length))
  assert.ok(v.every(b=>b.p.every(Number.isFinite)&&Number.isFinite(b.y)&&b.m===78))
  return v
}

test('village lime and the fired ridge agree at a rotated roof across distance bands',()=>{
  const peaks=[]
  for(const city of [{frozen:true},{},{hot:true}]){
    const style={...a,city},p=roofPlan(house)
    p.finish=laneFinish(style,p,{skin:T.greyTile,colour:0x333944})
    const triangles=[]
    skyline(p,7,origin,(x,y,z,c,m)=>triangles.push({x,y,z,c,m})-1,[])
    assert.equal(triangles.filter(t=>t.c===a.c&&t.m===78).length,6)
    const mesh=tile(Batch),layout=tile(BatchLayout)
    for(const t of [mesh,layout])p.finish.ridge(t,p,p,7)
    for(const k of ['base','near'])assert.equal(mesh[k].n,layout[k].n)
    const far=outline(house,a,p),tiles=[]
    vertices(mesh.base,(v,y,t,c)=>{
      if(t===T.clay&&c===a.roof)tiles.push({p:v,y})
      const x=dot(sub(v,origin),u),z=dot(sub(v,origin),normal(u))
      assert.ok(x>=-.108&&x<=15.108&&z>=0&&z<=8)
    })
    const top=far.filter(t=>t.y>7+p.rise+.1&&t.c===a.roof)
    for(const v of top)assert.ok(tiles.some(k=>dist(k.p,v.p)<.0001&&Math.abs(k.y-v.y)<.0001))
    peaks.push(Math.max(...top.map(t=>t.y))-7-p.rise)
  }
  assert.ok(peaks[0]>.3&&peaks[1]>peaks[0]&&peaks[2]>peaks[1]+.2)
})

test('gable walls keep full height while a lower end parapet follows the hip with the same reservation',()=>{
  const f={...house,tags:{...house.tags,'roof:shape':'hipped'}}
  const style={...a,seed:198}
  const gables=gableEnds(house,style,roofPlan(house)),hips=gableEnds(f,style,roofPlan(f))
  assert.equal(hips.length,2)
  for(const [i,wall] of hips.entries()){
    assert.ok(Math.max(...wall.levels)<1.2&&Math.min(...wall.levels)>.55)
    assert.ok(Math.max(...gables[i].levels)>roofPlan(house).rise)
    assert.equal(wall.moon,false)
    for(const key of ['p','u','out','span'])assert.deepEqual(wall[key],gables[i][key])
  }
})

test('lifted loft tiles meet the slope and leave the surveyed obstacle bounds unchanged',()=>{
  const p=roofPlan(house)
  p.finish=laneFinish(a,p,{skin:T.greyTile,colour:0x30383c},true)
  for(const wide of [false,true])for(const sign of [-1,1]){
    const out=normal(u).map(x=>sign*x)
    const d={p:q(4,1),half:wide?1.85:.83,u,out,wide,y0:.252,edge:.79,apex:wide?.122:.311,slope:.64}
    d.returnAt=(d.edge+d.apex)/d.slope
    const draw=t=>p.finish.dormer(t,d,7,T.greyTile,p.finish.colour,{},p)
    const mesh=tile(Batch),layout=tile(BatchLayout)
    draw(mesh)
    draw(layout)
    const valley=[]
    for(const k of ['base','near']){
      assert.equal(mesh[k].n,layout[k].n)
      vertices(mesh[k],(v,y,skin)=>{
        const x=dot(sub(v,d.p),u),z=dot(sub(v,d.p),out)
        assert.ok(Math.abs(x)<d.half+.091&&z<=.175&&z>=-d.returnAt-.175)
        if(skin===T.greyTile&&z<-.25){
          assert.ok(Math.abs(y-7-d.y0+z*d.slope)<.0001)
          valley.push(x)
        }
      })
    }
    assert.ok(Math.max(...valley)-Math.min(...valley)>d.half*1.99)
  }
})

test('Yunshan keeps the three real loft lights, flue and return coordinates in all atlas passes',()=>{
  const world=new World(seed,{cacheScale:.09}),id='p2/1113/-4600/bvbuvhp~a/lot11-1'
  const sector=new Land(world).generate(36354,-150207,0,'explore')
  const room=sector.rooms.find(r=>r.id===id)
  const box=centerBox(room.p[0],122)
  let first
  for(const z of [14,16,19]){
    const fs=streetFeatures(world,box,z),f=fs.find(g=>g.id===id)
    const style=architecture(world,f),p=cityRoof(f,centroid(f.p),style,massing(f).levels)
    const tenant=tenantIndex(fs).get(id),survey=cottageSurvey(f,p,world.s,tenant)
    assert.equal(survey.lights.length,3)
    const footprint=survey.lights.map(d=>[add(d.p,d.out,-d.returnAt/2),d.u,(d.half*2+.18)/2,(d.returnAt+.35)/2])
    const {chimney}=survey
    footprint.push([chimney.p,p.u,(chimney.w+.138)/2,.675/2])
    assert.deepEqual(footprint,room.roofObstacles)
    const far=outline(f,style,p,room.top,world.s,tenant)
    if(first)assert.deepEqual(far,first)
    first=far
    const crest=Math.max(...far.map(v=>v.y))
    assert.ok(crest>room.top+p.rise+chimney.height)
    assert.ok(crest<room.top+p.rise+chimney.height+Math.max(...chimney.pots)+.112)
    assert.ok(outline(f,style,p,room.top,world.s,{shop:'books'}).length<far.length)
    const t=tile(Batch)
    p.finish.stack(t,p,room.top,chimney)
    for(const k of ['base','near'])vertices(t[k],(v,y)=>{
      const x=dot(sub(v,chimney.p),p.u),z=dot(sub(v,chimney.p),normal(p.u))
      assert.ok(Math.abs(x)<=(chimney.w+.138)/2&&Math.abs(z)<=.675/2&&y<=crest+.06)
    })
  }
})
