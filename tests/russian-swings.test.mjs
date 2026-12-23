import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {weeds} from '../src/flora.js'
import {add,basis,dist,hash,normal,polygon,random,rect} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {siteFeature} from '../src/sites.js'

const centre=[63.4,0],u=[.8,-.6],v=normal(u),q=basis(centre,u)
const seed=new World('Salt-1XQQGTC').s
const parks=['p1/1183/571/bnvu6cl~abbaa','p0/74/-25/b1g6twrv~baababbb','p1/1183/571/b1t4jjlo~aaa']
const ground=([x,z])=>82+.137*(x-centre[0])-.104*z
function court(id,{lang='ru',east=false,park=true,C=Batch}={}){
  const lot=polygon(id+'/use',rect(centre,u,73,57),{leisure:park?'park':'garden'})
  const play=polygon(id+'/play',rect(centre,u,26,16),{leisure:'playground'})
  const tile={seed,ids:new Map([[lot.id,lot]]),district:{lang},base:new C(centre),near:new C(centre),
    h:ground,owns:p=>east?p[0]>=64:p[0]<64}
  siteFeature(tile,play)
  return tile
}

test('the lyre, space rocket and carved horses follow the park and put each shoe into its own slope',()=>{
  for(const [index,id] of parks.entries()){
    assert.equal(hash(id+'/use',seed)%3,index)
    const d=court(id),layout=court(id,{C:BatchLayout})
    const feet=[-1,1].flatMap(s=>[-1,1].map(z=>q(2.5*s,z)))
    const seats=[q(-1,0),q(1,0)],surfaces=new Set()
    let crest=0
    for(const key of ['base','near']){
      const {data,indices}=d[key].bake()
      assert.equal(d[key].n,layout[key].n)
      assert.equal(indices.length,layout[key].indices.length)
      assert(data.every(Number.isFinite)&&indices.every(i=>i<d[key].n))
      for(let i=0;i<data.length;i+=STRIDE){
        const x=data[i]*u[0]+data[i+2]*u[1],z=data[i]*v[0]+data[i+2]*v[1]
        const p=q(x,z),h=data[i+1]-ground(p)
        assert(Math.abs(x)<2.625&&Math.abs(z)<1.124)
        if(h<0)for(let j=feet.length-1;j>=0;j--)if(dist(feet[j],p)<.115)feet.splice(j,1)
        if(h<2.04&&Math.abs(x)<2.2)assert(Math.abs(Math.abs(x)-1)<.362&&Math.abs(z)<.194)
        if(data[i+8]===T.wood)for(let j=seats.length-1;j>=0;j--)
          if(dist(seats[j],p)<.42&&Math.abs(data[i+1]-ground(seats[j])-.592)<.001)seats.splice(j,1)
        if(data[i+1]>85.71)crest++
        surfaces.add(data[i+8])
      }
    }
    assert.equal(feet.length,0)
    assert.equal(seats.length,0)
    assert(crest>5&&surfaces.has([T.brass,T.glass,T.woodwork][index]))
    assert(d.base.n+d.near.n<1800)
  }
})

test('one sector owns the frame while both parts of the sand keep the normal vegetation draw order',()=>{
  const west=court(parks[1]),east=court(parks[1],{east:true})
  assert(west.base.n&&west.near.n)
  assert.equal(east.base.n+east.near.n,0)
  assert.deepEqual(west.playAreas,east.playAreas)
  for(const d of [west,east]){
    const r=random(523),control=random(523),clumps=[],reference=[]
    for(const k of [-2,2,20]){
      const p=add(centre,u,k)
      weeds(d,p,r,.42,.78,2,clumps)
      weeds({h:ground},p,control,.42,.78,2,reference)
    }
    assert.equal(r(),control())
    assert.deepEqual(clumps,reference.slice(4))
    assert.equal(clumps.length,2)
  }
})

test('ordinary playgrounds and non-park swings retain their original frame and vegetation',()=>{
  const generic=court(parks[0],{lang:'en'})
  for(const d of [court(parks[0],{lang:'ja'}),court(parks[1],{park:false})]){
    assert(!d.playAreas)
    assert.deepEqual(d.base.bake(),generic.base.bake())
    assert.equal(d.near.n,0)
  }
})
