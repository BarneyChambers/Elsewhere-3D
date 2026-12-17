import {Mesh,Vector3,Euler,SphereGeometry} from 'three'
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import {Batch,T} from './mesh.js'
import {TAU} from './geo.js'
import {geometry} from './actors.js'
import {cabins} from './cabin.js'
import {sightHeight} from './coach/mounts.js'
import {charms} from './motor-goods.js'

const brass=0xe7ab49,ivory=0xffeed7
// A shared local pivot keeps the knot fixed on the bottom of each
// differently placed rear-view mirror.
export function mirrorMount(k,plan){
  const {hip,top}=cabins[k]
  if(plan){
    const y=sightHeight(plan)+.149
    const cap=plan.open||plan.single?y:Math.min(y,plan.top-.057)
    return [hip[0]+(plan.single?.502:.417),cap-plan.dy,hip[2]-(plan.single?.372:.276)]
  }
  return [hip[0]+(k===2?.353:.373),top-(k===2?.147:k===3?.082:k===6?.127:k===7?.098:.049),.074]
}

function shape(m,geo,place,color,type){
  const p=geo.attributes.position,idx=geo.index
  const points=Array.from({length:p.count},(_,i)=>place(p.getX(i),p.getY(i),p.getZ(i)))
  const at=i=>points[idx?idx.getX(i):i]
  for(let i=0;i<(idx?.count||p.count);i+=3)m.tri(at(i),at(i+1),at(i+2),color,type,.041,.041)
  geo.dispose()
}

function die(m,side){
  const rot=new Euler(.23*side,.63*side,side===1?.128:-.529)
  const p=(x,y,z)=>new Vector3(x,y,z).applyEuler(rot).add(new Vector3(.007*side,side===1?-.087:-.119,.021*side)).toArray()
  m.beam([0,0,0],p(0,0,0),.00108,ivory,T.solid,6)
  shape(m,new RoundedBoxGeometry(.039,.039,.039,1,.0056),p,0xe13520,T.cloth)
  for(let i=0;i<6;i++){
    const sign=i%2?-1:1,k=i>>1
    const count=[2,5,4,3,1,6][i]
    for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){
      if(a===0&&b===0?!(count%2):!a||!b&&count<6||count===1||count<4&&a!==b)continue
      const point=t=>{
        const xyz=[0,0,0]
        xyz[k]=t*sign
        xyz[(k+1)%3]=a*.0095
        xyz[(k+2)%3]=b*.0095
        return p(...xyz)
      }
      m.beam(point(.0192),point(.0202),.00336,ivory,T.solid,9,.00315,true)
    }
  }
}

function pine(m){
  m.beam([0,0,0],[0,-.068,0],.00083,ivory,T.solid,6)
  m.box([0,0],-.138,.003,.054,.013,0x336239,T.solid,[1,0],true)
  for(let j=0;j<4;j++){
    const w=.015+.0047*j,y=-.056-.016*j
    const a=[0,y,0],b=[0,y-.029,w],c=[0,y-.029,-w]
    m.tri(a,b,c,0x1a6b47);m.tri(a,c,b,0x287d4b)
    m.beam(b,c,.00087,brass,T.metal,5)
    m.beam(a,b,.00077,brass,T.metal,5)
    m.beam(a,c,.00077,brass,T.metal,5)
  }
  const p=i=>{
    const a=i*TAU/10,r=i%2?.0049:.0114
    return [-.003,-.103+r*Math.cos(a),r*Math.sin(a)]
  }
  for(let i=0;i<10;i++)m.tri([-.003,-.103,0],p(i+1),p(i),brass,T.metal)
  m.beam([-.002,-.064,0],[.002,-.064,0],.0026,brass,T.metal,8,.0026,true)
}
function eight(m){
  const centre=-.106
  m.beam([0,0,0],[0,-.083,0],.00093,brass,T.metal,5)
  for(let i=1;i<13;i++)m.beam([0,-.0066*i,0],[0,-.0066*i-.004,0],.00236,brass,T.metal,6,.00188,true)
  shape(m,new SphereGeometry(.026,20,14),(a,b,c)=>[a,b+centre,c],0x171827,T.metal)
  m.beam([-.023,centre,0],[-.0266,centre,0],.0122,ivory,T.solid,24,.012,true)
  for(const d of [-1,1]){
    const p=i=>[-.0268,centre+d*.0038+.0039*Math.sin(i*TAU/12),.0037*Math.cos(i*TAU/12)]
    for(let i=0;i<12;i++)m.beam(p(i),p(i+1),.00139,0x151424,T.solid,5)
  }
}

export function charmGeometry(id){
  const b=new Batch()
  if(id==='dice'){die(b,1);die(b,-1)}
  else if(id==='pine')pine(b)
  else eight(b)
  return geometry(b.bake())
}

export class MirrorCharms{
  constructor(){this.cache=new Map()}
  mount(parent,v,animate,plan){
    if(this.active?.parent!==parent||this.id!==v.charm){
      this.active?.removeFromParent()
      this.active=null;this.id=v.charm
      if(!charms.includes(v.charm))return
      if(!this.cache.has(v.charm))this.cache.set(v.charm,new Mesh(charmGeometry(v.charm),parent.material))
      const prop=this.active=this.cache.get(v.charm)
      const [x,y,z]=mirrorMount(v.model||0,plan)
      prop.position.set(x+.008,y-.034,z)
      parent.add(prop)
    }
    const s=animate&&v.swing
    if(this.active)this.active.rotation.set(-(s?.z||0),.491+(s?.twist||0),s?.x||0,'ZXY')
  }
}
