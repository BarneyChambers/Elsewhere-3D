import {Color,Mesh,Float32BufferAttribute,MeshStandardMaterial,DoubleSide,Vector3} from 'three'
import {Batch,T} from '../mesh.js'
import {geometry} from '../actors.js'
import {coats} from '../paint-range.js'
import {colours} from '../coach/finish.js'
import {coachPlan} from '../coach/plan.js'
import {isBike} from './catalogue.js'

// Section planes in the head bone's space, in metres from the neck pivot.
// Positive Z looks forwards. A wraparound shield, eye gasket and chin vent
// follow the same sections as the shell. The cross-country peak projects
// well past the visor. All parts share one mesh.
const rubber=0x202228,bright=0xeee7d6
function shell(style,primary,accent){
  const half=style==='cycle'||style==='open',road=style==='cycle',dirt=style==='trail'
  const b=new Batch(),steps=24
  const colour=primary===accent||primary===0x101010?bright:accent
  const tip=dirt?.249:.207
  const lower=half?[]:[
    [-.013,.109,-.069,.167],[.002,.122,-.093,tip-.019],[.045,.137,-.121,tip],
    [.067,.144,-.135,tip-.014],[.074,.145,-.137,.207],[.106,.149,-.14,.206],
    [.139,.148,-.142,.202],[.161,.147,-.14,.191],[.168,.143,-.139,.185]]
  const rings=[...lower,...road?[
    [.147,.109,-.122,.169],[.16,.115,-.137,.183],[.18,.117,-.141,.186],
    [.22,.112,-.122,.178],[.253,.091,-.092,.151],[.274,.059,-.047,.107],
    [.282,.021,.004,.061]
  ]:[
    [.174,.139,-.137,.179],[.201,.136,-.13,.174],[.244,.113,-.109,.153],
    [.275,.083,-.074,.132],[.293,.047,-.032,.089],[.299,.018,.003,.047]
  ]]
  function pt(j,i,expand=0){
    const [y,w,rear,nose]=rings[j],a=i*Math.PI*2/steps
    const u=Math.cos(a),side=Math.sin(a),r=(nose-rear)/2
    const sweep=half?-(1-u)*(.034+(road?.013:.036))*(1-j/(rings.length-1))**2:0
    const brow=!half&&j>3&&j<8?-.014*Math.abs(side):0
    const nape=!half&&j<5?Math.max(0,.536-u)*.041*(1-j/5)**2:0
    const vent=road&&j>1&&j<6&&[1,4,8,11].includes((i+12)%12)
    return [(w+expand)*side,y+sweep+brow+nape+(vent?-.006:0),(rear+nose)/2+(r+expand)*u]
  }
  for(let i=-12;i<12;i++){
    const s=Math.abs(i+.5)
    for(let j=0;j<rings.length-1;j++){
      const nose=!half&&s<5
      const visor=nose&&j>=4&&j<=6
      const edge=nose&&(j===7||j===3)
      const slash=Math.abs(s-(j-lower.length)*.392)<.56
      const paint=s<1||s>11||slash&&j>lower.length?colour:primary
      const vent=road&&j>=2&&j<5&&(s===1.5||s===3.5||s===8.5||s===10.5)
      const c=visor?[0x161d27,0x273848,0x405568][j-4]:
        j===0||edge||vent||!half&&j===2&&s<1?rubber:paint
      b.quad(pt(j,i),pt(j,i+1),pt(j+1,i+1),pt(j+1,i),c,visor?T.metal:T.solid)
    }
    const end=rings.length-1
    b.tri(pt(end,i),pt(end,i+1),[0,rings[end][0]+.001,.029],colour,T.solid)
    if(!half)b.tri(pt(0,i+1),pt(0,i),[0,.011,.019],rubber,T.solid)
    if(style==='road'&&s>8){
      const lip=k=>{
        const [x,y,z]=pt(10,k)
        return [x,y+.012,Math.min(z,-.167+.005*(12-Math.abs(k)))]
      }
      b.quad(pt(10,i+1),pt(10,i),lip(i),lip(i+1),s>11?colour:primary)
      b.quad(lip(i+1),lip(i),pt(9,i),pt(9,i+1),rubber)
    }
    if(s<4&&(dirt||road)){
      const j=dirt?8:2
      const beak=k=>{
        const [x,y,z]=pt(j,k)
        return [x*1.113,y+.015,z+(dirt?.109:.036)*Math.cos(k*.314)]
      }
      b.quad(pt(j,i),pt(j,i+1),beak(i+1),beak(i),s<1?colour:primary)
      b.beam(beak(i),beak(i+1),.004,rubber)
    }
  }
  for(const s of [-1,1]){
    if(!half){
      const cheek=[.133*s,.104,.073]
      b.beam(cheek,[.151*s,.104,.073],.022,rubber,T.solid,10,.022,true)
      b.beam(cheek,[.154*s,.104,.073],.012,0xa39f8e,T.metal,8,.012,true)
      for(let j=0;j<3;j++){
        const a=pt(2,s*(1.42+j*.487),.002),u=pt(1,s*(1.1+j*.487),.002)
        const end=a.map((n,i)=>n*.38+u[i]*.62)
        b.beam(a,end,.004,rubber,T.solid,5)
      }
      b.quad(pt(9,s*1.24,.002),pt(10,s*1.94,.002),
        pt(11,s*2.91,.002),pt(10,s*2.72,.002),rubber)
      b.quad(pt(2,s*4,.002),pt(3,s*4.4,.002),
        pt(4,s*8.4,.002),pt(3,s*6.8,.002),colour)
    }else{
      const jaw=[.073*s,.007,.086]
      for(const z of [-.041,.082])b.beam([s*.096,.151,z],jaw,.006,rubber)
      b.beam(jaw,[0,-.007,.105],.007,rubber)
      if(!road){
        b.beam([s*.087,.107,.009],[s*.123,.107,.009],.066,primary,T.solid,12,.063,true)
        b.beam([s*.121,.102,.009],[s*.128,.102,.009],.021,0xb5b6b6,T.metal,9,.021,true)
      }
    }
  }
  return geometry(b.bake())
}

// Suppress the original hair or hat under the shell. Retain the original
// index order and clothing draw ranges, including the hiker's pack.
function cover(actor){
  const {geometry:g,skeleton}=actor.mesh
  const bone=skeleton.bones.indexOf(actor.head)
  const {position,skinIndex,skinWeight}=g.attributes
  const original=g.index.array.slice(),open=original.slice(),closed=original.slice()
  const mask=new Uint8Array(position.count),p=new Vector3()
  for(let i=0;i<position.count;i++)for(let j=0;j<4;j++){
    if(skinIndex.getComponent(i,j)!==bone||skinWeight.getComponent(i,j)<.54)continue
    p.fromBufferAttribute(position,i).applyMatrix4(skeleton.boneInverses[bone])
    mask[i]=p.y>.16||p.y>.052&&(p.z<-.064||Math.abs(p.x)>.099)?2:1
  }
  for(let i=0;i<original.length;i+=3){
    const m=Math.min(mask[original[i]],mask[original[i+1]],mask[original[i+2]])
    if(m)closed.fill(0,i,i+3)
    if(m===2)open.fill(0,i,i+3)
  }
  return mode=>{
    g.index.array.set(mode===1?open:mode===2?closed:original)
    g.index.needsUpdate=true
  }
}

export class Helmet{
  constructor(actor,material){
    this.actor=actor
    this.world=material
  }
  fit(v){
    const key=isBike(v)?[v.source||v.id,v.scheme,v.finish].join('/'):''
    if(this.key===key)return
    this.key=key
    this.mesh?.removeFromParent()
    this.mesh?.geometry.dispose()
    this.mesh=null
    this.coverage=null
    if(!key){this.cover?.(0);return}
    const p=coachPlan(v)
    const style=p.pedal?'cycle':p.offroad?'trail':p.cruiser||p.old||p.step||p.form==='classic'?'open':'road'
    this.cover??=cover(this.actor)
    this.coverage=style==='open'||style==='cycle'?'open':'closed'
    this.cover(this.coverage==='open'?1:2)
    const {paint,accent}=colours(p,v,coats[v.finish]?.[1])
    const geo=shell(style,paint,accent)
    if(!this.world){
      const surface=geo.attributes.surfaceData,colour=new Color(),tints=[]
      for(let i=0;i<surface.count;i++)tints.push(...colour.setHex(surface.getY(i)).toArray())
      geo.setAttribute('color',new Float32BufferAttribute(tints,3))
      this.studio??=new MeshStandardMaterial({vertexColors:true,side:DoubleSide,roughness:.41})
    }
    this.mesh=new Mesh(geo,this.world||this.studio)
    if(this.actor.name==='female-mechanic'){
      this.mesh.scale.setScalar(.938)
      this.mesh.position.z=.009
    }
    this.mesh.layers.enable(1);this.mesh.layers.enable(3)
    this.actor.head.add(this.mesh)
  }
  dispose(){
    this.fit(null)
    this.studio?.dispose()
  }
}
