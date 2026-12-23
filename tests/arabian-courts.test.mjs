import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {add,basis,dir,dist,dot,middle,normal,sub,unit} from '../src/geo.js'
import {enclosedCourt} from '../src/aat-courts.js'
import {arabianCourt,innerFinish} from '../src/arabian-courts.js'
import {inlaidStar} from '../src/arabian-inlay.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'

const center=[-12020717.46,3317074.24],y=639.32
function sample(angle,type,levels){
  const u=dir(angle),v=normal(u),q=basis(center,u)
  const w=type==='riad'?7.3:11.1,h=type==='commercial'?12.8:6.7,a=Math.min(.93,w*.14,h*.14)
  const ring=[q(-w/2,-h/2),q(w/2,-h/2),q(w/2,h/2),q(-w/2,h/2)]
  const district=type==='commercial'?'ar/souk/merchant':'ar/villas/court'
  const tags={building:'house','elsewhere:district':district,'building:levels':String(levels),height:String(levels*3.24)}
  const f={id:'court',holes:[ring],tags},d={type,plan:'ring',year:1894}
  return {f,d,plan:{q,u,v,w,h,a,center,y,width:w-2*a,depth:h-2*a,garden:type==='riad'}}
}

test('courtyard paving sits level on a rotated parcel and every inlay faces upwards',()=>{
  for(const angle of [-1.768,.43,2.947]){
    const mesh=new Batch(center)
    inlaidStar(mesh,center,dir(angle),y,1.46,0x153488,0xb47234,0xe9c674)
    const {data}=mesh.bake()
    for(let j=0;j<data.length;j+=STRIDE){
      assert(Math.abs(data[j+1]-y)<.001&&data[j+4]>.99)
      assert(Math.hypot(data[j],data[j+2])<=1.461)
    }
  }
})

test('private and merchant courtyards retain every original post, planter and fountain collision',()=>{
  for(const type of ['riad','courtyard','commercial']){
    const {f,d}=sample(1.063,type,3)
    const draw=(feature,Mesh=Batch)=>{
      const tile={base:new Mesh(center),near:new Mesh(center),seed:19,solids:[],solid(...args){this.solids.push(args)}}
      enclosedCourt(tile,feature,d,y)
      return tile
    }
    const plain=draw({...f,tags:{...f.tags,'elsewhere:district':'ru/timber/home'}})
    const local=draw(f),layout=draw(f,BatchLayout)
    assert.deepEqual(local.solids,plain.solids)
    assert.deepEqual(local.solids,layout.solids)
    for(const k of ['base','near']){
      assert.equal(local[k].indices.length,layout[k].indices.length)
      assert.equal(local[k].n,layout[k].n)
      assert(local[k].bake().data.every(Number.isFinite))
    }
  }
})

test('merchant linen spans the open well only in a warm upper gallery, above the passage',()=>{
  for(const type of ['riad','courtyard','commercial'])for(const cold of [true,false])for(const levels of [1,2,4]){
    const {f,d,plan}=sample(.572,type,levels)
    const tile={base:new Batch(center),near:new Batch(center),seed:128}
    const finish={...innerFinish(tile,f,d,center),cold}
    arabianCourt(tile,plan,finish)
    const {u,v,w,h}=plan
    let cloth=0
    for(const key of ['base','near']){
      const {data}=tile[key].bake()
      for(let i=0;i<data.length;i+=STRIDE){
        const p=[data[i],data[i+2]],x=dot(p,u),z=dot(p,v),b=data[i+1]-y,material=data[i+8]
        assert(Math.abs(x)<=w*.5+.001&&Math.abs(z)<=h*.5+.001)
        assert(b>0&&b<finish.height)
        if(Math.abs(x)<.82&&z>h*.5-.343)assert(b<.081||b>2.48)
        if(material===T.fret)assert(data[i+7]<=1)
        if(material===T.cloth){assert(b>4.7);cloth++}
      }
    }
    assert.equal(cloth>0,type==='commercial'&&levels>1&&!cold)
  }
})

test('the original riad door and the garden passage still lead into the garden',()=>{
  const block=new Land(new World('Salt-1XQQGTC',{cacheScale:.12})).generate(-93912,25915,0)
  const id='p1/-766/211/bist0ep~babab/lot4-1',room=block.rooms.find(r=>r.id===id)
  const door=block.doors.find(d=>d.id===id),ring=room.holes[0],space=new Space()
  space.add(block)
  assert(space.solid(door.p,room.y,.27))
  space.open.add(id)
  const start=add(door.p,door.out,.697),into=space.move(start,door.out.map(x=>-1.52*x),room.y,.27)
  assert.equal(space.room(into,room.y)?.id,id)
  const entry=middle(ring[2],ring[3]),well=middle(ring[0],ring[2]),u=unit(sub(well,entry))
  assert(!space.solid(entry,room.y,.27))
  const garden=space.move(add(entry,u,-.717),u.map(x=>1.52*x),room.y,.27)
  assert(!space.room(garden,room.y))
  assert(dist(garden,well)<dist(entry,well))
  assert(space.solid(well,room.y,.27))
})
