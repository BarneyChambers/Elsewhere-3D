import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {basis,dir,dot,polygon} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {outsideWall} from '../src/facade-space.js'
import {worksWall} from '../src/works-fronts.js'
import {millHoods} from '../src/chinese-mill-hoods.js'

const p=[-14_979_796.53,5_892_649.191],q=basis(p,dir(-.157))
const style={works:'zh',quarter:{region:'zh',district:'mill',form:'works'},city:{lang:'zh',humid:true},
  tex:T.seam,seed:29,block:0,trim:0xe3e7e1,edge:0x375371,ink:0xb73229,roof:0x346087}
function hall(sign=1){
  const len=38.4,cols=8,y=125.62
  const f=polygon('mill',[p,q(len,0),q(len,19*sign),q(0,19*sign)],{building:'industrial'})
  const windows=Array.from({length:cols},(_,k)=>({x:(k+.5)*len/cols,k,w:2.3,base:y+.81,h:.94,level:0}))
  const cuts=windows.map(o=>({x:o.x,w:o.w,b:.81,h:o.h}))
  const w={...outsideWall(f,0,2,[f]),y,top:y+6.6,cols,windows,glazing:{levels:[cuts]},
    front:false,roof:{},flip:-sign,mid:len/2,dw:1.42,title:'车间',number:24}
  return {w,f}
}
const tile=(w,Mesh=Batch)=>({base:new Mesh(p),near:new Mesh(p),solids:[],fixtures:[],paths:[],
  h:()=>w.y,labels:[],label(...args){this.labels.push(args)}})
const finish=t=>t.exteriorDetails?.forEach(draw=>draw(t))
function points(mesh,w){
  const {data,indices}=mesh.bake(),out=[]
  assert.ok(indices.every(k=>k>=0&&k<data.length/STRIDE))
  assert.ok(data.every(Number.isFinite))
  for(let i=0;i<data.length;i+=STRIDE){
    const d=[data[i],data[i+2]],t=data[i+8]
    assert.ok(Math.hypot(data[i+3],data[i+4],data[i+5])>.999)
    out.push({x:dot(d,w.u),z:dot(d,w.out),h:data[i+1]-w.y,t,ny:data[i+4]})
  }
  return out
}
function spans(t,w){
  const ends=points(t.base,w).filter(g=>g.t===T.enamel)
  return ends.flatMap((g,i)=>i%4?[]:[[Math.min(g.x,ends[i+1].x),Math.max(g.x,ends[i+1].x)]])
}

test('bent rainsheets bridge a pair of real bays while brick and cold yards use short pitched hoods',()=>{
  for(const sign of [-1,1])for(const [a,count] of [
    [style,4],[{...style,tex:T.brick},8],[{...style,city:{lang:'zh',frozen:true}},8]
  ]){
    const {w,f}=hall(sign),t=tile(w),layout=tile(w,BatchLayout),old=structuredClone(w.glazing)
    for(const mesh of [t,layout]){
      assert.equal(millHoods(mesh,f,a,w),true)
      assert.equal(mesh.base.n+mesh.near.n,0)
      finish(mesh)
    }
    assert.deepEqual(w.glazing,old)
    for(const k of ['base','near']){
      assert.equal(t[k].n,layout[k].n)
      assert.equal(t[k].indices.length,layout[k].indices.length)
      for(const o of points(t[k],w)){
        assert.ok(o.x>.45&&o.x<w.len-.45&&o.z>-.001&&o.z<.941)
        assert.ok(o.h>2.233&&o.h<2.945)
        if(o.t===T.seam)assert.ok(o.ny>.69)
        assert.notEqual(o.t,T.light)
      }
    }
    assert.equal(spans(t,w).length,count)
  }
})

test('late factory signs, actual loading bays and skipped glazing stay open through both supports and the full canopy span',()=>{
  const {f,w}=hall()
  w.front=true
  w.factory='paint'
  w.door={}
  w.dock={first:5,last:6}
  w.glazing.levels[0].splice(4,1)
  const t=tile(w)
  millHoods(t,f,style,w)
  w.door.awning={p:w.q(9.6,1.78),span:8.8,depth:1.78}
  finish(t)
  const strips=spans(t,w)
  assert.ok(strips.length)
  for(const [l,r] of strips){
    assert.ok(r<5.2||l>14)
    assert.ok(r<20.45||l>22.75)
    assert.ok(r<23.68||l>28.71)
  }
})

test('an uphill shoulder, traffic, a late street tree or a utility control take precedence over the overhang',()=>{
  for(const obstacle of ['hill','road','tree','fixture']){
    const {f,w}=hall(),t=tile(w)
    w.windows=w.windows.slice(0,2)
    millHoods(t,f,style,w)
    if(obstacle==='hill')t.h=()=>w.y+.26
    if(obstacle==='road')t.paths.push({p:[w.q(-8,.83),w.q(24,-1.2)],tags:{highway:'service'}})
    if(obstacle==='tree')for(const x of [2.4,7.2]){
      const p=w.q(x,.94)
      t.solids.push({a:p,b:p,y:w.y,h:4,r:.14,tree:{}})
    }
    if(obstacle==='fixture')for(const x of [2.4,7.2])t.fixtures.push({p:w.q(x,.69),y:w.y+1.25})
    finish(t)
    assert.equal(t.base.n+t.near.n,0,obstacle)
  }
  const {f,w}=hall()
  for(const [lot,a] of [[{port:true},style],[{airportId:'terminal'},style],
    [{tags:{building:'shed'}},style],[{},{...style,works:'ru'}],[{},{...style,city:{lang:'ar'}}]]){
    assert.equal(millHoods(tile(w),{...f,...lot},a,w),false)
  }
})

test('the sealed clerestory bays stop short of the raised enamel number plate on an even frontage',()=>{
  const {f,w}=hall()
  w.front=true
  const t=tile(w)
  worksWall(t,f,style,w)
  finish(t)
  assert.equal(t.labels.length,2)
  const glass=points(t.base,w).filter(p=>p.t===T.frosted)
  assert.ok(glass.length>0)
  assert.ok(glass.every(g=>Math.abs(g.x-w.mid)>1.26))
  assert.ok(glass.some(g=>Math.abs(g.x-w.mid)<1.48))
})

test('Baiting keeps six playable street panes beside its freight counter and the same near mesh after replay',()=>{
  const land=new Land(new World('Salt-1XQQGTC')),cell=[-117030,46036],id='p1/-954/375/b99pfq0~bb/lot2-1'
  const d=land.generate(...cell,0,'explore')
  const cuts=d.solids.find(s=>s.glazing?.room===id&&s.glazing.wall===0).glazing.levels[0]
  assert.equal(cuts.filter(o=>!o.door).length,6)
  assert.ok(d.doors.some(door=>door.id===id))
  assert.ok(d.labels.some(row=>row.text==='21 号'))
  const late=land.generate(...cell,0,'explore','near')
  assert.deepEqual(late.data,d.near.data)
  assert.deepEqual(late.indices,d.near.indices)
})
