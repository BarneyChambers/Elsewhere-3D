import assert from 'node:assert/strict'
import test from 'node:test'
import {World} from '../Elsewhere/src/world.js'
import {basis,dir,dist,dot,hash,lerp,normal,polygon,random,rect,sub} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {weeds} from '../src/flora.js'
import {siteFeature} from '../src/sites.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'

const seed=new World('Stone Jetty 382').s,centre=[63.4,12.7],u=dir(.826),v=normal(u),q=basis(centre,u)
const ground=([x,z])=>112+(x-centre[0])*.096-(z-centre[1])*.089
const parks=['b1s5k2y5~baaaab','buciszo~bbbb','b131ciyp~ababa']
const school='b1s5k2y5~bbaabb'
function site(id,lang='zh',Type=Batch,west=true,match=true){
  const yard=id===school,zone='p0/129/106/'+id
  const tag=!match?{leisure:'garden'}:yard?{amenity:'school'}:{leisure:'park'}
  const lot=polygon(zone+'/use',rect(centre,u,81,58),tag)
  const area=polygon(zone+(yard?'/yard':'/play'),rect(centre,u,yard?57.94:26,yard?15:16),{leisure:'playground'})
  const tile={seed,ids:new Map([[lot.id,lot]]),district:{lang},h:ground,owns:p=>west?p[0]<64:p[0]>=64,
    base:new Type(centre),near:new Type(centre),fixtures:[],solids:[]}
  siteFeature(tile,area)
  assert.deepEqual(tile.solids,[])
  assert.deepEqual(tile.fixtures,[])
  return tile
}

test('park kites, fish, cloud rails and school swings rest on the grade and keep their two clear seat bays',()=>{
  const forms=new Set()
  for(const [i,id] of [...parks,school].entries()){
    const full=site(id),layout=site(id,'zh',BatchLayout)
    if(i<3)assert.equal(hash(full.playAreas[0].id,seed)%3,i)
    const feet=[-1,1].flatMap(x=>[-1,1].map(z=>q(2.5*x,z)))
    const seats=new Set([-1,1])
    let height=0
    for(const k of ['base','near']){
      const {data,indices}=full[k].bake()
      assert.equal(data.length,layout[k].n*STRIDE)
      assert.equal(indices.length,layout[k].indices.length)
      assert(data.every(Number.isFinite)&&indices.every(j=>j<full[k].n))
      for(let j=0;j<data.length;j+=STRIDE){
        const p=[data[j],data[j+2]],x=dot(p,u),z=dot(p,v),h=data[j+1]
        assert(Math.abs(x)<2.62&&Math.abs(z)<1.114)
        height=Math.max(height,h-ground(centre))
        if(h<ground(q(x,z)))for(let b=feet.length-1;b>=0;b--)
          if(dist(q(x,z),feet[b])<.112)feet.splice(b,1)
        if(h-ground(q(x,z))>2.04||Math.abs(x)>2.2)continue
        const side=Math.sign(x),seat=h-ground(q(side,0))
        assert(Math.abs(x-side)<.361&&Math.abs(z)<.191)
        if(k==='base'&&Math.abs(seat-.54)<.00001)seats.delete(side)
      }
    }
    assert(full.base.n+full.near.n<1500)
    assert.equal(feet.length,0)
    assert.equal(seats.size,0)
    assert(height>3.54&&height<4.5)
    forms.add(Math.round(height*1000))
  }
  assert.equal(forms.size,4)
})

test('a neighbouring tile excludes grass from mapped sand without gaining a second swing or losing future draws',()=>{
  for(const id of [school,parks[2]]){
    const west=site(id),east=site(id,'zh',Batch,false)
    assert.deepEqual(east.playAreas,west.playAreas)
    assert.equal(east.base.n+east.near.n,0)
    for(const tile of [west,east]){
      const r=random(777),other=random(777),left=[],right=[]
      for(const z of [-3,2,15]){
        weeds(tile,q(0,z),r,.42,.8,2,left)
        weeds({h:ground},q(0,z),other,.42,.8,2,right)
      }
      assert.equal(r(),other())
      assert.deepEqual(left,right.slice(4))
      assert.equal(left.length,2)
    }
  }
})

test('only Chinese municipal and school sand areas receive these frames',()=>{
  const stock=site(parks[0],'en')
  for(const t of [site(parks[1],'ar'),site(school,'ja'),site(school,'ru'),site(parks[1],'zh',Batch,true,false)]){
    assert.equal(t.playAreas,undefined)
    assert.deepEqual(t.base.bake(),stock.base.bake())
    assert.equal(t.near.n,0)
  }
  const russian=site(parks[0],'ru')
  assert(russian.playAreas&&russian.near.n>0)
  assert.notDeepEqual(russian.base.bake(),site(parks[0]).base.bake())
})

test('the real sloping park at Chang’an has a grass-free approach and exact replay',()=>{
  const world=new World('Azure Tea 4916',{cacheScale:.08}),land=new Land(world)
  const key=[-56003,-13486],d=land.generate(...key,0,'explore'),space=new Space()
  const c=land.generate(...key,0,'explore','coarse'),n=land.generate(...key,0,'explore','near')
  assert.deepEqual(c.detailLayout,[d.near.data.length/STRIDE,d.near.indices.length])
  assert.deepEqual(n,d.near)
  space.add(d)
  const p=[-7168412,-1726226],{data}=n
  for(let j=0;j<data.length;j+=STRIDE)if(data[j+8]===T.weeds){
    assert(dist([data[j]+d.origin[0],data[j+2]+d.origin[1]],p)>3.2)
  }
  const a=[p[0]-1.42,p[1]+.73],b=[p[0]+1.42,p[1]-.73]
  let x=a,y=space.ground(a,world.groundAt(...a))
  for(let i=1;i<=36;i++){
    const next=lerp(a,b,i/36)
    x=space.move(x,sub(next,x),y,.34,1.74)
    assert(dist(x,next)<.017)
    y=space.ground(x,y)
  }
})
