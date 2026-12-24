import test from 'node:test'
import assert from 'node:assert/strict'
import {flat,world} from './fixture.mjs'
import {add,centerBox,dist2,HALF,inShape,line,polygon,rect,tileAt} from '../src/geo.js'
import {domestic,encounters,populate} from '../src/habitats.js'
import {herdAction,juvenile,pasture} from '../src/husbandry.js'
import {finishCare} from '../src/livestock.js'
import {grazeStep} from '../src/shire-herds.js'
import {Space} from '../src/space.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {mapRecords} from '../src/tiles.js'
import {animalLimit,startle} from '../src/wildlife.js'

const tags={landuse:'meadow',meadow:'pasture','elsewhere:village':'english'}
const fold=(p=[0,0],w=114,h=108)=>polygon('field/-4/17bb',rect(p,[1,0],w,h),tags,{surface:'field'})
function sector(i,source,seed=1){
  const d={...flat(i),seed,env:{biome:'grass',temperature:.48},lights:[]}
  d.features=mapRecords(source,centerBox(d.origin,HALF))
  return d
}
const flock=(d,day=1,night=false)=>encounters(d,day,night).find(p=>p.meadow)
const sheep=d=>{
  for(let i=1;i<=64;i++){
    d.seed=i
    if(flock(d)?.kind==='sheep')return d
  }
  assert.fail('No sheep in a clear pasture')
}

test('one sector owns a shire flock across a cropped field, by day and night',()=>{
  const meadow=fold([HALF,0],190),left=sector(0,[meadow]),right=sector(1,[meadow])
  const space=new Space()
  space.add(right);space.add(left)
  assert.equal(right.features[0].surface,'field')
  assert.deepEqual(left.features[0].box,right.features[0].box)
  assert.notDeepEqual(left.features[0].p,right.features[0].p)
  const kinds=new Set()
  for(let s=1;s<=64;s++){
    left.seed=right.seed=s
    assert(!encounters(left,1,false).some(g=>domestic(g.kind)))
    const plan=flock(right)
    assert.deepEqual(flock(right,1,true),plan)
    assert.equal(flock(right,2).kind,plan.kind)
    assert.notEqual(flock(right,2).key,plan.key)
    assert.equal(tileAt(plan.p),right.key)
    assert.equal(plan.meadow,meadow.id)
    kinds.add(plan.kind)
  }
  assert.deepEqual(kinds,new Set(['sheep','dairy-cow']))
  const here=[]
  populate(space,right,flock(right),here,animalLimit)
  assert(here.length>=2&&here.length<=8)
  assert(here.every(a=>tileAt(a.p)===right.key&&pasture(a)===right.key))
  assert(grazeStep(space,here[0],[HALF-1,0]))
  assert(grazeStep(space,here[0],[HALF+1,0]))
  space.remove(left.key)
  assert(!grazeStep(space,here[0],[HALF-1,0]))
})

test('a green, an orchard, a sliver or a submerged meadow cannot acquire a shire herd',()=>{
  const f=fold()
  for(const p of [fold([0,0],11,29),{...f,surface:'block'},
    {...f,tags:{...tags,landuse:'orchard'}},{...f,tags:{...tags,meadow:undefined}}]){
    const d=sector(0,[p])
    new Space().add(d)
    assert(!encounters(d,1,false).some(g=>domestic(g.kind)))
  }
  for(const mask of ['tidal','delta','ocean']){
    const d=sector(0,[f])
    new Space().add(d)
    d.env[mask]=true
    assert(!flock(d))
  }
})

test('grazing stays in the real field, clear of lanes, trains, water, a churchyard and field holes',()=>{
  const f=fold(),pond=rect([16,1],[1,0],8,15)
  f.holes=[rect([-10,24],[1,0],12,16)]
  const source=[f,line('lane',[[-21,-70],[-21,70]],{highway:'residential',width:'5'}),
    line('train',[[28,-70],[28,70]],{railway:'rail'}),
    polygon('brook',pond,{natural:'water'}),
    polygon('church/use',rect([-43,0],[1,0],24,117),{landuse:'religious'})]
  const d=sector(0,source),g=world({mode:'explore'},d)
  g.clock=720
  const plan=flock(sheep(d))
  const stock=g.wildlife.animals
  populate(g.space,d,plan,stock,animalLimit)
  const ids=stock.map(a=>a.id)
  assert(ids.length>=2)
  populate(g.space,d,plan,stock,animalLimit)
  assert.deepEqual(stock.map(a=>a.id),ids)
  assert(stock.every(a=>inShape(a.p,f)&&grazeStep(g.space,a,a.p)))
  for(const p of [[-21,0],[28,0],[16,0],[-43,0],[-10,24],[61,0]])
    assert(!grazeStep(g.space,stock[0],p))
  const a=stock[0]
  a.p=[-14,0];a.yaw=-Math.PI/2
  g.p=[8,-35]
  startle(g,a,[0,0])
  for(let k=0;k<220;k++){
    g.wildlife.update(g,.05)
    assert(grazeStep(g.space,a,a.p))
    assert(a.p[0]>-17.25)
  }
})

test('stocking respects body spacing, terrain grade, solids, the herd cap and repeatable positions',()=>{
  const d=sector(0,[fold()]),space=new Space()
  space.add(d)
  const plan=flock(d)
  const place=(limit,terrain=space)=>{
    const out=[]
    populate(terrain,d,plan,out,limit)
    return out
  }
  const group=place(3)
  assert.equal(group.length,3)
  assert.deepEqual(group.map(a=>a.p),place(3).map(a=>a.p))
  for(const a of group)for(const b of group)if(a!==b)assert(dist2(a.p,b.p)>(a.radius+b.radius)**2)
  assert.deepEqual(place(1),[])
  for(const obstruction of [{solid:()=>true},{room:()=>({})},{water:()=>true},{height:([,z])=>z*.65}])
    assert.deepEqual(place(animalLimit,Object.assign(Object.create(space),obstruction)),[])
})

test('feeding and watering real pasture sheep enables a lamb that returns to the same field after a save',()=>{
  const source=[fold()],d=sector(0,source),g=world({mode:'explore',testKit:false},d)
  g.clock=720
  sheep(d)
  g.wildlife.stream(g)
  const [a,b]=g.wildlife.animals.filter(a=>a.meadow).sort((a,b)=>a.id-b.id)
  g.equip={}
  g.bag={greens:4,cloth:2,water:1}
  for(const adult of [a,b,a]){
    g.p=add(adult.p,[0,1],1.62)
    finishCare(g,adult)
  }
  assert.equal(g.bag.thread,4)
  assert.equal(g.livestock.pastures[d.key],g.day)
  assert(herdAction(g,'pair/'+a.id+'/'+b.id))
  const row=g.livestock.families[0]
  assert.equal(row.kind,'sheep')
  const saved=validateSurvivor(JSON.parse(JSON.stringify(g.snapshot())))
  const restored=world({saved},sector(0,source,d.seed))
  restored.clock+=1440
  restored.wildlife.stream(restored)
  const child=restored.wildlife.animals.find(a=>a.id===row.id)
  assert(juvenile(restored,child))
  assert.equal(child.meadow,source[0].id)
  assert(grazeStep(restored.space,child,child.p))
  assert(dist2(child.p,row.home)<5**2)
  assert.equal(pasture(child),'0:0')
  assert.equal(tileAt(child.p),d.key)
})
