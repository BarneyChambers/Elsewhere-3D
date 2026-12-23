import assert from 'node:assert/strict'
import test from 'node:test'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {tree} from '../src/flora.js'
import {add,centerBox,dist,inShape,line,middle,point,polygon,rect,tile,unit,sub} from '../src/geo.js'
import {roadContact} from '../src/road-grip.js'
import {homeCourts} from '../src/home-courts.js'
import {flat} from './fixture.mjs'

const district='elsewhere:district'
const plot=polygon('block/use',rect([0,10],[1,0],30,20),{landuse:'residential'})
const home=polygon('block/lot0-2',[[-5,8],[5,8],[5,16],[-5,16]],{building:'house',[district]:'ar/hillside/terrace'})
const road=line('street',[[-28,0],[28,0]],{highway:'residential',sidewalk:'both'})
const way=line(home.id+'/access',[[0,0],[0,8]],{highway:'footway',access:'private'})
const box=centerBox([0,0],64)
function survey({f=home,path=way,site=plot,other=[],street=road,crop=box}={}){
  const fs=[path,street,f,site,...other]
  return homeCourts({fs,ids:new Map(fs.map(f=>[f.id,f])),paths:[street,path],box:crop})
}
const style=(type,building='house')=>({...home,tags:{building,[district]:type}})

test('private stone fronts meet the kerb and follow the outer rear wall, including reversed parcels',()=>{
  for(const p of [home.p,[home.p[1],home.p[0],home.p[3],home.p[2]]]){
    const pads=survey({f:{...home,p}})
    assert.equal(pads.length,2)
    const [front,rear]=pads
    assert(inShape([3,5.4],front)&&inShape([-4,7.96],front))
    assert(!inShape([3,4.6],front))
    assert(inShape([-3,18.3],rear)&&!inShape([0,19],rear))
    assert.equal(front.border,2)
    assert.deepEqual(survey({f:{...home,p},crop:[0,16,25,29]}),[rear])
    assert.deepEqual(survey({f:{...home,p},crop:[-14,0,0,9]}),[front])
  }
})

test('one paved approach matches the scale of the door group and the street',()=>{
  const span=(type,building)=>{
    const pads=survey({f:style(type,building)})
    assert.equal(pads.length,1)
    const [{p}]=pads
    return dist(p[0],p[1])
  }
  assert(span('zh/lilong/row')>9)
  assert.equal(span('ru/perimeter/mansion'),8.8)
  assert(Math.abs(span('ru/estate/slab','apartments')-5.46)<1e-8)
  assert(span('zh/gardens/point','apartments')>7)
  assert.equal(survey({f:style('ar/coastal/merchant')}).length,2)
  for(const type of ['ru/timber/cottage','ru/estate/row','zh/gardens/row','ar/villas/villa',undefined])
    assert.deepEqual(survey({f:style(type)}),[])
})

test('keep private vehicles, commercial doors, terraces beside water and planted beds clear',()=>{
  for(const tags of [{highway:'service',access:'private'},{highway:'footway',access:'customers'},
    {...way.tags,tunnel:'yes'},{...way.tags,bridge:'yes'}])assert.deepEqual(survey({path:{...way,tags}}),[])
  for(const p of [[[0,0],[0,4],[0,8]],[[1,0],[0,8]],[[0,0],[0,16]]])
    assert.deepEqual(survey({path:{...way,p}}),[])
  assert.deepEqual(survey({site:{...plot,tags:{landuse:'retail'}}}),[])
  const [front,back]=survey()
  for(const tags of [{natural:'water'},{leisure:'garden'},{building:'shed'}]){
    const body=polygon('feature',rect([3,17],[1,0],1,1),tags)
    assert.deepEqual(survey({other:[body]}),[front])
  }
  const trunk=point('tree',[3,7],{natural:'tree'})
  assert.deepEqual(survey({other:[trunk]}),[back])
  const hole=rect([2,17],[1,0],1,1)
  assert.deepEqual(survey({site:{...plot,holes:[hole]}}),[front])
  const folded=polygon(plot.id,[[-15,0],[15,0],[15,20],[2,20],[2,16.3],[1,16.3],[1,20],[-15,20]],plot.tags)
  assert.deepEqual(survey({site:folded}),[front])
})

test('the wheel cache respects the stone at both ends of a plot without changing the road',()=>{
  const d={env:{biome:'grassland'},features:[],roads:[road],homeCourts:survey()}
  const space={get:()=>d}
  const grip=(p,winter=false,wet=false)=>roadContact(space,p,winter,wet)
  const setts=grip([0,5])
  assert.equal(setts.name,'asphalt')
  for(const p of [[2,6],[0,18],[-4,7]])for(const wet of [false,true]){
    assert.equal(grip(p,false,wet),setts)
    assert.equal(grip(p,true,wet).name,'snow')
  }
  assert.equal(grip([5.5,6]).name,'grass')
  assert.equal(grip([8,18],false,true).name,'mud')
  assert.notEqual(grip([0,0]),setts)
})

test('a tree growing through a new terrace has a flush well independent of the falling stem',()=>{
  for(const Mesh of [Batch,BatchLayout]){
    const d=Object.assign(flat(),{seed:8301,box,fs:[],blocks:[],shadows:[],homeCourts:survey(),
      env:{biome:'grassland',temperature:.4},base:new Mesh(),near:new Mesh(),h:()=>0,
      solid(a,b,y,h,door,r){this.solids.push({a,b,y,h,door,r})}})
    assert(tree(d,[2,6],'stem',7,'bare',true))
    const {near,m}=d.solids[0].tree
    assert.equal(d.near.n,near+m+20)
    if(Mesh===Batch){
      const {data}=d.near.bake()
      const start=(near+m)*STRIDE
      assert(data[start+1]>.015&&data[start+1]<.025)
      assert(data[start+4*STRIDE+1]>data[start+1])
      assert.equal(data[start+4*STRIDE+8],T.metal)
    }
  }
})

test('a streamed hillside keeps identical private paving across its edge and detail passes',()=>{
  const land=new Land(new World('Salt-1XQQGTC'))
  const [i,j]=[-155904,130282],d=land.generate(i,j,0)
  const coarse=land.generate(i,j,0,'explore','coarse')
  assert(d.homeCourts?.length>10)
  assert.deepEqual(coarse.homeCourts,d.homeCourts)
  const pad=d.homeCourts.find(c=>c.p.some(p=>tile(p[0])===i+1))
  assert(pad)
  const next=land.generate(i+1,j,0)
  assert(next.homeCourts.some(c=>c.p.every((p,k)=>dist(p,pad.p[k])<.00001)))
  const [a,b,c]=pad.p
  assert(inShape(add(middle(a,b),unit(sub(c,b)),.3),pad))
})
