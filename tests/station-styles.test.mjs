import test from 'node:test'
import assert from 'node:assert/strict'
import {basis,normal,polygon,rect} from '../src/geo.js'
import {Batch,STRIDE,T} from '../src/mesh.js'
import {stationStyle} from '../src/station-styles.js'
import {railPlatform} from '../src/rail-platform.js'
import {terminal} from '../src/terminus.js'
import {ticketBuilding,waystationFront,waystations} from '../src/venues/waystations.js'
import {buildEntrance} from '../src/underworld-entrance.js'

const u=[.8,-.6],p=[0,0],q=basis(p,u)
const languages=[
  ['ru','МЕТРО','СХЕМА ЛИНИЙ','Пересадка','Конечная','ВХОД'],
  ['zh','地铁','线路图','换乘','终点站','入口'],
  ['ar','مترو','خريطة الخطوط','تبديل الخطوط','نهاية الخط','مدخل']
]
function street(lang){
  return {district:{lang},seed:8153,box:[-64,-64,64,64],paths:[],fs:[],blocks:[],fixtures:[],cutouts:[],
    base:new Batch(),near:new Batch(),glass:new Batch(),owns:()=>true,h:([x,z])=>.014*x-.01*z,
    labels:[],lights:[],solids:[],stock:[],obstacles:[],
    label(...args){this.labels.push(args)},solid(...args){this.solids.push(args)},
    loot(...args){this.stock.push(args)},obstacle(...args){this.obstacles.push(args)}}
}
function sameAccess(a,b){
  for(const key of ['fixtures','lights','solids','obstacles','stock','cutouts'])assert.deepEqual(a[key],b[key],key)
  for(const batch of [a.base,a.near,a.glass]){
    const {data,indices}=batch.bake()
    assert(data.every(Number.isFinite)&&indices.every(i=>i<batch.n))
  }
}
function entrance(lang,style){
  const tile=street(lang),line={ref:'S1',name:'Circular',colour:'#1264b5'}
  const s={id:'station',style,year:1942,ground:0,entry:p,name:'Hillside',lines:[line],
    platforms:[{line,next:['Seaside','South']}],u}
  const kit={tile,s,m:tile.base,n:tile.near,style:{colour:0x1264b5},light(...args){tile.lights.push(args)}}
  buildEntrance(kit,q,u)
  return tile
}
const text=d=>d.labels.map(a=>a[5])

test('street information changes language while each station keeps its stairs, route badge and light centres',()=>{
  for(const style of ['brick','palace','glass','concrete']){
    const original=entrance('en',style)
    assert(text(original).includes('METRO'))
    for(const [lang,,info,,,entry] of languages){
      const d=entrance(lang,style),labels=text(d)
      sameAccess(d,original)
      assert(labels.includes(info)&&labels.some(s=>s.endsWith(entry)))
      assert(labels.includes('Seaside')&&labels.includes('South')&&labels.includes('Circular'))
      assert(labels.some(s=>s.includes('1942')))
      assert(!labels.some(s=>/METRO|LINE INFORMATION|ENTRANCE|TRAINS|Opened/.test(s)))
      const badge=d.labels.find(a=>a[8]?.metro==='name')
      assert.equal(badge[5],'Hillside')
      assert.deepEqual(badge[8].routes,[['S1','#1264b5']])
    }
  }
})

function platform(lang,layout){
  const tile=street(lang),metro=layout==='metro'||layout==='post'
  if(layout==='post')tile.blocks.push(polygon('office',rect(q(0,3.5),u,6,1),{building:'yes'}))
  const tags={name:'Lakeside',ref:'L1',railway:metro?'subway_entrance':'platform'}
  const f={id:'town/stop/1',tags,p:[p]}
  if(!metro)f.railStop={id:'town/stop',u,layout,number:'2',size:15,calls:[
    {line:'L1',ref:'L1',direction:'Seaside'},{line:'L2',ref:'L2',direction:'South'}]}
  terminal(tile,f,p,u,normal(u))
  return tile
}
test('platform captions leave service titles, destination boards, supports and station lockers intact',()=>{
  for(const layout of ['interchange','terminus','halt','through']){
    const original=platform('en',layout)
    for(const [lang,,,change,end] of languages){
      const d=platform(lang,layout),labels=text(d),{words}=stationStyle(d,'town/stop',p)
      sameAccess(d,original)
      assert.equal(d.fixtures[0].name,'Platform 2 · Lakeside')
      assert.equal(d.stock[0][0],'town/stop/1/cache')
      assert(labels.includes(words.cabinet))
      assert(labels.some(s=>s.includes('Seaside'))&&labels.some(s=>s.includes('South')))
      if(layout==='interchange')assert(labels.includes(change)&&labels.some(s=>s.includes(words.lines(2))))
      if(layout==='terminus')assert(labels.includes(end))
      if(layout==='halt')assert(labels.includes('Lakeside · '+words.halt))
      assert(!labels.some(s=>/Change here|Terminus|Halt| lines/.test(s)))
    }
  }
  const {lines}=stationStyle(street('ru'),'station',p).words
  assert.deepEqual([1,3,8,11,21].map(lines),['1 линия','3 линии','8 линий','11 линий','21 линия'])
})

test('both sizes of legacy metro sign preserve the working stop and the original unlocalized interface',()=>{
  for(const size of ['metro','post']){
    const original=platform('fr',size)
    assert(text(original).includes('L1   METRO'))
    for(const [lang,metro] of languages){
      const d=platform(lang,size)
      sameAccess(d,original)
      assert(text(d).includes('L1   '+metro))
      assert.equal(d.fixtures[0].service,'Metro')
      const data=d.near.bake().data
      for(let i=8;i<data.length;i+=STRIDE)assert.notEqual(data[i],T.paper)
    }
  }
})

test('a platform fascia receives the same headings, span and real supports as its canopy',()=>{
  const tile=street('en'),panels=[]
  const calls=[{line:'L1',ref:'L1',direction:'South'},{line:'L2',ref:'L2',direction:'West'}]
  const f={tags:{name:'Green Hill'},railStop:{layout:'interchange',number:2,calls,size:14}}
  let canopy
  railPlatform(tile,f,p,u,3,{words:stationStyle(tile,'station',p).words,
    rail(value){canopy=value},board(value){panels.push(value)}})
  assert.equal(canopy.supports.length,4)
  assert.deepEqual(panels.map(a=>a.side),[-1,1])
  for(const a of panels){
    assert.equal(a.title,'2  ·  L1  ·  2 lines')
    assert.equal(a.name,'Green Hill')
    assert.equal(a.z,a.centre+a.side*(a.depth*.5-.145))
    for(const key of ['supports','span','depth','colour','roof','q'])assert.equal(a[key],canopy[key])
  }
  assert.equal(text(tile).filter(s=>s==='Change here').length,2)
  assert.equal(tile.lights.length,1)
})

test('ticket office signs fit each script while the original public room and awning stay in place',()=>{
  const office=waystations.find(m=>m.id==='tickets')
  assert.equal(ticketBuilding({model:office},{lang:'en'}),undefined)
  for(const model of waystations)if(model!==office)assert.equal(ticketBuilding({model},{lang:'ru'}),undefined)
  const front={q,u,flip:1,y:0,top:4.45,len:13,mid:6.5,front:true,dw:1.42}
  const reference={id:'station/buildings/tickets'}
  waystationFront(street('en'),office,front,reference)
  for(const [lang,text,w] of [['en','Ticket office',3.761],['ru','БИЛЕТНАЯ КАССА',3.91],
    ['zh','售票处',1.88],['ar','شباك التذاكر',2.77]]){
    const tile=street(lang),door={id:reference.id}
    waystationFront(tile,office,front,door)
    assert.deepEqual(door,reference)
    assert.equal(tile.labels.length,1)
    const [p,axis,y,width,h,title,,flip,style,route]=tile.labels[0]
    assert.equal(title,text)
    assert.equal(width,w)
    assert.equal(!!style.rtl,lang==='ar')
    assert.equal(!!route,lang!=='en')
    assert(y>2.542&&y+h<3.128)
    assert.deepEqual(p,q(front.mid,reference.awning.depth+.171))
    assert.equal(axis,u)
    assert.equal(flip,1)
  }
  assert.equal(office.title,'Ticket office')
})
