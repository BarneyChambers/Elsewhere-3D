import test from 'node:test'
import assert from 'node:assert/strict'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {basis,contains,dir,dot,middle,normal,polygon,rect} from '../src/geo.js'
import {roofPlan,skyline} from '../src/roofline.js'
import {roofHeight,roofClear} from '../src/roof-height.js'
import {drawShireRoof,shireRoofColour,shireSupport} from '../src/shire-roofs.js'

const origin=[-3712830.554,6918397.391],top=148.72
const covers=['stone','thatch','slate','roof_tiles']
const style={tex:T.limestone,c:0xc4b79f,trim:0xe3ceb2}
function cottage(i,width=11.2,depth=7.42){
  const ps=rect(origin,dir(-2.4+i*.451),width,depth)
  if(i&4)ps.reverse()
  if(i&8)ps.splice(1,0,middle(ps[0],ps[1]))
  return polygon('village/home/'+i,ps,{building:'house','elsewhere:village':'english',
    'roof:material':covers[i%4],'roof:shape':'gabled','roof:colour':'#897963',
    'roof:height':String(Math.min(width,depth)*.54)})
}

function draw(f,plan,M=Batch){
  const tile={base:new M(origin),near:new M(origin)}
  const room={id:f.id,p:f.p,box:f.box,top,roofObstacles:[]}
  drawShireRoof(tile,plan,top,style,room,(p,u,w,d)=>room.roofObstacles.push([p,u,w/2,d/2]))
  return {tile,room}
}

test('the cottage roof belongs only to mapped village gables with a sound rectangular deck',()=>{
  const f=cottage(1)
  assert.equal(shireRoofColour(f),0x897963)
  assert.equal(roofPlan(f).shire.colour,0x897963)
  for(const tags of [{'elsewhere:village':undefined},{'roof:shape':'hipped'},{'roof:material':'metal'},
    {building:'barn'},{building:'church'},{building:'garage'}]){
    assert.equal(roofPlan({...f,tags:{...f.tags,...tags}}).shire,undefined)
  }
  const p=f.p.slice()
  p[3]=[p[3][0]+.27,p[3][1]]
  for(const edit of [{p},{split:true},{holes:[rect(origin,dir(1),1,1)]}]){
    assert.equal(roofPlan({...f,...edit}).shire,undefined)
  }
})

test('the support recipe reproduces every pitch triangle through raised thatch and across the caps',()=>{
  let windows=0
  for(let i=0;i<32;i++){
    const f=cottage(i),plan=roofPlan(f)
    const {room,tile}=draw(f,plan),mesh=tile.base.bake(),points=[],indices=[]
    const replay=structuredClone(room)
    shireSupport(replay,(p,h)=>points.push([...p,h])-1,indices)
    assert.deepEqual(Array.from(mesh.indices.subarray(0,indices.length)),indices)
    const {form}=plan.shire,q=basis(form.p,form.u)
    let area=0
    for(let j=0;j<points.length;j++){
      const [x,z,h]=points[j],offset=STRIDE*j
      assert.equal(mesh.data[offset],Math.fround(x-origin[0]))
      assert.equal(mesh.data[offset+1],Math.fround(top+h))
      assert.equal(mesh.data[offset+2],Math.fround(z-origin[1]))
      assert(mesh.data[offset+4]>0)
    }
    for(let j=0;j<indices.length;j+=3){
      const a=points[indices[j]],b=points[indices[j+1]],c=points[indices[j+2]]
      const projected=((b[1]-a[1])*(c[0]-a[0])-(b[0]-a[0])*(c[1]-a[1]))*.5
      assert(projected>0)
      area+=projected
      const p=[(a[0]+b[0]+c[0])/3,(a[1]+b[1]+c[1])/3]
      if(!contains(p,f.p))continue
      assert(Math.abs(roofHeight(replay,p)-top-(a[2]+b[2]+c[2])/3)<.00002)
    }
    const over=form.cover==='thatch'?.223:.157
    const removed=plan.shire.openings.reduce((sum,d)=>sum+(d.flush?d.half*2*over:0),0)
    assert(Math.abs(area-(4*form.w*(form.d+over)-removed))<.00001)
    if(form.brows){
      const x=form.w*(1/form.brows.count-1)
      const brow=q(x,form.face*(form.d-.12)),plain=q(form.w-.09,form.face*(form.d-.12))
      assert(roofHeight(replay,brow)>roofHeight(replay,plain)+.94)
      assert.equal(roofClear(replay,brow,0),false)
      windows++
    }
  }
  assert(windows>0)
})

test('the street, late-detail replay and skyline agree on every stack and keep the lights outward',()=>{
  const skins=[T.stoneTile,T.thatch,T.roof,T.clay],forms=new Set(),sizes=new Set()
  const gables=new Set()
  for(let i=0;i<64;i++){
    const f=cottage(i,6.2+i%11,5.6+(i%5)*.76),plan=roofPlan(f)
    const {form,flues,openings}=plan.shire
    const {tile,room}=draw(f,plan),layout=draw(f,plan,BatchLayout)
    assert.deepEqual(layout.room,room)
    forms.add(form.cover)
    assert.equal(tile.base.bake().data[8],skins[i%4])
    assert.equal(room.roofObstacles.length,flues.length+openings.length+
      (form.brows?.count||0)*(form.brows?.both?2:1))
    for(const [p] of room.roofObstacles){
      assert(contains(p,f.p))
      assert(!roofClear(room,p,0))
    }
    for(const s of flues)sizes.add(s.pots.length)
    for(const d of openings){
      assert(d.join>0&&d.foot>d.join&&d.z>d.foot)
      assert(d.y+d.height+d.peak<form.rise)
      assert.equal(d.flush,d.z===form.d)
      gables.add(d.flush)
    }
    const points=[],far=[]
    skyline(plan,top,origin,(...v)=>points.push(v)-1,far)
    assert(far.length>0&&far.length%3===0&&far.every(i=>i>=0&&i<points.length))
    assert(points.length<tile.base.n&&points.flat().every(Number.isFinite))
    const peaks=flues.map(s=>top+s.crown+Math.max(...s.pots.map(t=>t.height)))
    for(const h of peaks)assert(points.some(v=>Math.abs(v[1]-h)<.000001))
    let highest=-Infinity
    for(const key of ['base','near']){
      const {data,indices}=tile[key].bake()
      assert.equal(tile[key].n,layout.tile[key].n)
      assert.equal(indices.length,layout.tile[key].indices.length)
      assert(data.every(Number.isFinite)&&indices.every(j=>j<tile[key].n))
      for(let k=0;k<data.length;k+=STRIDE){
        highest=Math.max(highest,data[k+1])
        const n=[data[k+3],data[k+5]]
        assert(Math.abs(Math.hypot(...n,data[k+4])-1)<.00001)
        if(data[k+8]===T.pane)assert(dot(n,[data[k],data[k+2]])>1)
      }
    }
    assert(Math.abs(highest-Math.max(...peaks))<.00002)
  }
  assert.deepEqual(gables,new Set([true,false]))
  assert.equal(forms.size,4)
  assert.equal(sizes.size,3)
})

test('terraced eaves and verges end at the party line even with a doorway vertex or reversed ring',()=>{
  for(let i=0;i<16;i++)for(const [w,d] of [[12,7],[7,12]]){
    const f=cottage(i,w,d)
    f.tags.house='terraced'
    const plan=roofPlan(f),{tile}=draw(f,plan)
    assert.equal(plan.shire.form.row,w>d?'end':'side')
    const u=dir(-2.4+i*.451),v=normal(u)
    for(const batch of [tile.base,tile.near]){
      const {data}=batch.bake()
      for(let k=0;k<data.length;k+=STRIDE){
        const p=[data[k],data[k+2]]
        assert(Math.abs(dot(p,u))<=w*.5+.0001)
        assert(Math.abs(dot(p,v))<=d*.5+.301)
      }
    }
  }
})

test('the rolled eave and cut edge of each thatched ridge meet the settled roof',()=>{
  for(let style=0;style<4;style++){
    const f=cottage(1+4*style),plan=roofPlan(f),{form}=plan.shire
    // Keep each house's own timber frame but exercise every ridge cut.
    form.reed=(form.reed&~3)|style
    const {tile,room}=draw(f,plan),{data}=tile.base.bake()
    const v=normal(form.u),rows=new Map()
    let roll=0
    for(let k=0;k<data.length;k+=STRIDE){
      if(data[k+8]!==T.thatch)continue
      const p=[data[k],data[k+2]],z=dot(p,v)
      roll=Math.max(roll,z-form.d)
      if(z<.263||z>.521||dot([data[k+3],data[k+5]],v)<.99999)continue
      const x=dot(p,form.u)
      if(Math.abs(x)>form.w-.37)continue
      const h=roofHeight(room,[origin[0]+p[0],origin[1]+p[1]])
      const lip=rows.get(x)||{z,heights:[]}
      lip.heights.push(data[k+1]-h)
      rows.set(x,lip)
    }
    assert(roll>.23&&roll<.28)
    assert(rows.size>8)
    const depths=[]
    for(const {z,heights} of rows.values()){
      assert(Math.min(...heights)<0,'the dark return beds into the reed')
      assert(Math.max(...heights)>.033&&Math.max(...heights)<.084)
      depths.push(z)
    }
    const spread=Math.max(...depths)-Math.min(...depths)
    assert(style?spread>.115:spread<.001)
  }
})

test('each side of a chimney has separate horizontal lead steps above both pitches',()=>{
  for(let i=0;i<8;i++){
    const f=cottage(i),plan=roofPlan(f),{form,flues}=plan.shire
    const {tile}=draw(f,plan),{data}=tile.near.bake()
    const v=normal(form.u)
    for(const s of flues)for(const end of [-1,1])for(const side of [-1,1]){
      const width=.016+.5*(s.cross?s.depth:s.width)
      const depth=.016+.5*(s.cross?s.width:s.depth)
      const beds=new Map()
      for(let k=0;k<data.length;k+=STRIDE){
        if(data[k+8]!==T.metal||Math.abs(dot([data[k+3],data[k+5]],form.u))<.99999)continue
        const p=[data[k]-(s.p[0]-origin[0]),data[k+2]-(s.p[1]-origin[1])]
        const x=dot(p,form.u)*end,z=dot(p,v)*side
        if(Math.abs(x-width)>.0001||z<-.0001||z>depth+.0001)continue
        const h=data[k+1],positions=beds.get(h)||[]
        positions.push(z)
        beds.set(h,positions)
      }
      const steps=[...beds.values()].filter(zs=>Math.max(...zs)-Math.min(...zs)>.072)
      assert(steps.length>=2)
    }
  }
})
