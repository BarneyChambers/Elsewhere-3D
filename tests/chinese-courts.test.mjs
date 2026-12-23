import assert from 'node:assert/strict'
import test from 'node:test'
import {World} from '../Elsewhere/src/world.js'
import {enclosedCourt} from '../src/aat-courts.js'
import {courtWall} from '../src/chinese-courts.js'
import {courtEaves,courtOutline,courtProfile,pavedWell} from '../src/chinese-court-roofs.js'
import {weeds} from '../src/flora.js'
import {add,basis,contains,dir,dist,dot,middle,normal,random,sub,unit} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {Space} from '../src/space.js'
import {Land} from '../src/tiles.js'

const origin=[-17546323.612,12564383.819],u=dir(.712),q=basis(origin,u),y=64.72
const ring=[q(-3.832,0),q(3.832,0),q(3.832,5.42),q(-3.832,5.42)]
const f={tags:{'elsewhere:district':'zh/lilong/court','elsewhere:fabric':'1'},holes:[ring]}
const profiles=[
  {lane:'shikumen'},{lane:'village'},{quay:'timber'},{quay:'walkup'},{quarter:{district:'workUnits'}}
].map((a,i)=>courtProfile({...a,seed:37*i}))
const mesh=(Type=Batch)=>({
  base:new Type(origin),near:new Type(origin),solids:[],
  solid(...args){this.solids.push(args)}
})
function points(batch){
  const {data}=batch.bake(),out=[]
  assert.ok(data.every(Number.isFinite))
  for(let i=0;i<data.length;i+=STRIDE)out.push({p:[data[i],data[i+2]],y:data[i+1],t:data[i+8]})
  return out
}

test('the stone floor masks only the paved housing wells and reuses every original pot contact',()=>{
  assert.ok(pavedWell(f))
  assert.ok(!pavedWell({...f,holes:[]}))
  assert.ok(!pavedWell({...f,tags:{'elsewhere:district':'zh/lilong/court'}}))
  for(const code of ['ar/medina/court','zh/lilong/row','zh/quay/shop']){
    assert.ok(!pavedWell({...f,tags:{...f.tags,'elsewhere:district':code}}))
  }
  const original=mesh(),d={plan:'ring',type:'courtyard',year:1874}
  const before=enclosedCourt(original,f,d,y)
  assert.ok(original.solids.length>=4)
  for(const s of profiles){
    const tile=mesh(),layout=mesh(BatchLayout)
    assert.deepEqual(enclosedCourt(tile,f,d,y,true,s),before)
    enclosedCourt(layout,f,d,y,true,s)
    assert.deepEqual(tile.solids,original.solids)
    const pots=points(tile.near)
    assert.ok(pots.some(p=>p.t===T.hedge&&p.y>y+.612))
    assert.ok(pots.some(p=>p.t===T.leaf))
    for(const layer of ['base','near']){
      assert.equal(tile[layer].n,layout[layer].n)
      assert.equal(tile[layer].indices.length,layout[layer].indices.length)
      for(const {p} of points(tile[layer])){
        assert.ok(Math.abs(dot(p,u))<=3.833)
        assert.ok(dot(p,normal(u))>=-.001&&dot(p,normal(u))<=5.421)
      }
    }
  }
})

test('verge tufts and tree-base tufts keep their draws even when a paved well hides them',()=>{
  const clear={near:new Batch(origin),h:()=>y},paved={...clear,near:new Batch(origin),stoneWells:[ring]}
  const a=random(571),b=random(571),loose=[],other=[]
  for(const p of [q(.211,2.35),q(4.966,2.211)]){
    weeds(clear,p,a)
    weeds(paved,p,b)
    weeds(clear,p,a,.467,1.15,3,loose)
    weeds(paved,p,b,.467,1.15,3,other)
  }
  assert.equal(a(),b())
  assert.equal(clear.near.n,2*paved.near.n)
  assert.equal(paved.near.n,8)
  assert.deepEqual(loose.slice(3),other)
  assert.equal(other.length,3)
})

test('both faces of the covered entrance leave the full 1.64 m court passage under its lintel',()=>{
  const len=7.664,wall={
    q:(x,z)=>q(x-len*.5,z),u,len,y,dy:3.3,levels:2,top:y+6.6,passage:true,
    windows:[{x:1.616,w:1.4,h:1.7,base:y+.81,level:0,k:0},{x:len*.5,w:1.4,h:1.7,base:y+4.11,level:1,k:1}]
  }
  for(const s of profiles){
    const tile=mesh()
    courtWall(tile,s,wall)
    const pts=points(tile.base)
    for(const sign of [-1,1])assert.ok(pts.some(({p,t})=>t===T.frosted&&sign*dot(p,normal(u))>.04))
    for(const layer of ['base','near']){
      const p=points(tile[layer]),id=tile[layer].indices
      for(let i=0;i<id.length;i+=3){
        const a=[p[id[i]],p[id[i+1]],p[id[i+2]]]
        if(a.every(pt=>pt.y>=y+2.438))continue
        const x=a.map(pt=>dot(pt.p,u))
        assert.ok(Math.min(...x)>=.82||Math.max(...x)<=-.82)
      }
    }
  }
})

test('the four inward pitches share their mitres and match the skyline at both roof edges',()=>{
  const top=y+6.6
  for(const s of profiles){
    const v=[],ix=[],tile=mesh()
    const point=(p,h)=>v.push({p:sub(p,origin),y:h})-1
    courtEaves(tile,ring,s,top)
    courtOutline(ring,s,top,point,ix)
    assert.equal(ix.length,24)
    const street=points(tile.base)
    for(const a of v){
      const match=b=>dist(a.p,b.p)<.0001&&Math.abs(a.y-b.y)<.0001
      assert.equal(v.filter(match).length,2)
      assert.ok(street.some(match))
    }
    assert.ok(street.some(p=>p.t===(s.work?T.precast:T.greyTile)))
    assert.ok(points(tile.near).every(p=>p.y>top-.553))
  }
})

test('the occupied stone-gate house at Longchuan keeps a walkable route from its street to the well',()=>{
  const d=new Land(new World('Salt-1XQQGTC',{cacheScale:.08})).generate(-133954,44268,0,'explore')
  const id='p0/-321/106/b1icl45s~aba/lot3-4',room=d.rooms.find(t=>t.id===id)
  const space=new Space()
  space.add(d)
  const [a,b,c,e]=room.holes[0],center=middle(a,c),pass=middle(c,e)
  const {data}=d.near
  for(let i=0;i<data.length;i+=STRIDE){
    if(data[i+8]===T.weeds)assert.ok(!contains(add(d.origin,[data[i],data[i+2]]),room.holes[0]))
  }
  const start=add(room.door,unit(sub(room.door,pass)),.861)
  const go=(p,q)=>dist(space.move(p,sub(q,p),room.y),q)
  assert.ok(go(start,center)>1)
  space.open.add(id)
  assert.ok(go(start,center)<.01)
  assert.ok(go(center,start)<.01)
  assert.ok(dist(a,b)>4)
})
