import * as THREE from 'three'
import {Actor,geometry} from './actors.js'
import {Batch,T} from './mesh.js'
import {MAX_INFECTED} from './horde.js'
import {hash,roll,TAU,clamp,dist2} from './geo.js'

const FRAMES=28,POSES=7
// Bake the original procedural rig once. Every crowd member addresses its own
// joint matrices in the shared texture, including during lunges and knockdowns.
function bakeClips(mat){
  const source=new Actor(1,mat),sk=source.root.skeleton
  const stride=sk.bones.length*16
  const data=new Float32Array(FRAMES*POSES*stride)
  for(let clip=0;clip<POSES;clip++)for(let f=0;f<FRAMES;f++){
    const t=f/FRAMES
    source.phase=t*TAU
    source.run=clip===3?1:clip===2?.54:0
    source.move=clip===1?.65:clip===2||clip===3?1:0
    source.pose({speed:0,attack:clip===4?t:0,stagger:clip===5?t*.63:0,fall:clip===6?f/(FRAMES-1):0},t*2.5,0)
    source.root.updateMatrixWorld(true)
    sk.update()
    data.set(sk.boneMatrices,(clip*FRAMES+f)*stride)
  }
  const poses=new THREE.DataTexture(data,stride/4,FRAMES*POSES,THREE.RGBAFormat,THREE.FloatType)
  poses.needsUpdate=true;source.dispose()
  return poses
}
function distantBody(low){
  const m=new Batch(),bones=[]
  const n=low?5:8
  function body(index,x,z,rows,c,t=T.cloth){
    const k=m.n
    for(const [y,a,b,offset=0] of rows)for(let i=0;i<n;i++){
      const q=i*TAU/n,h=Math.cos(q),v=Math.sin(q)
      m.vertex([x+h*a,y,z+offset+v*b],[h,0,v],i/n,y*2,t,c)
      bones.push(index)
    }
    for(let j=0;j<rows.length-1;j++)for(let i=0;i<n;i++){
      const a=k+n*j+i,b=k+n*j+(i+1)%n
      m.indices.push(a,b,a+n,a+n,b,b+n)
    }
    const end=k+(rows.length-1)*n
    for(let i=2;i<n;i++)m.indices.push(k,k+i,k+i-1,end,end+i-1,end+i)
  }
  const shirt=0x75695c,skin=0x9e9079,pants=0x393b3a
  body(0,0,0,[[.833,.158,.095],[.997,.19,.135]],pants)
  body(1,0,0,[[.928,.203,.137],[1.06,.181,.151],[1.291,.2,.143]],shirt)
  body(2,0,0,[[1.17,.195,.146],[1.408,.241,.146],[1.491,.172,.103]],shirt)
  body(3,0,-.022,[[1.421,.098,.106],[1.62,.069,.067]],skin,T.solid)
  body(4,0,-.054,[[1.536,.068,.091,-.022],[1.64,.1,.103],[1.75,.1,.115],[1.821,.066,.075]],skin,T.solid)
  body(4,0,-.023,[[1.71,.104,.122],[1.789,.101,.117],[1.838,.054,.075]],0x382f27)
  if(!low)body(4,0,-.149,[[1.573,.029,.017],[1.624,.033,.016]],0x56241a,T.solid)
  for(let i=0;i<2;i++){
    const s=i===0?-1:1,base=7+6*i
    body(base,s*.105,0,[[.45,.076,.087,-.026],[.69,.09,.094],[.953,.101,.106]],pants)
    body(base+1,s*.112,0,[[.099,.069,.071],[.349,.077,.081],[.552,.071,.084,-.02]],pants)
    body(base+2,s*.113,-.051,[[.011,.08,.143],[.13,.068,.099,.02],[.166,.055,.067,.065]],0x2f2924)
    body(base+3,s*.251,0,[[1.088,.069,.079],[1.306,.093,.09],[1.452,.081,.083]],shirt)
    body(base+4,s*.268,0,[[.836,.05,.058,-.031],[1.07,.072,.077],[1.159,.066,.071]],low?shirt:skin)
    body(base+5,s*.277,-.057,[[.708,.031,.049],[.827,.043,.062],[.901,.036,.039]],skin,T.solid)
  }
  const geo=geometry(m.bake())
  geo.setAttribute('boneId',new THREE.Uint8BufferAttribute(bones,1))
  return geo
}
function detailedBody(index,mat){
  const a=new Actor(index,mat),g=a.root.geometry.clone(),skin=g.attributes.skinIndex
  g.setAttribute('boneId',new THREE.Uint8BufferAttribute(Array.from({length:skin.count},(_,i)=>skin.getX(i)),1))
  g.deleteAttribute('skinIndex');g.deleteAttribute('skinWeight')
  a.dispose();return g
}
function group(geo,material,lod){
  const mesh=new THREE.InstancedMesh(geo,material,MAX_INFECTED)
  mesh.frustumCulled=false;mesh.count=0
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  if(lod<2)mesh.layers.enable(1)
  mesh.setColorAt(0,new THREE.Color(1,1,1))
  mesh.instanceColor.setUsage(THREE.DynamicDrawUsage)
  return mesh
}
export class Crowd {
  constructor(view){
    view.uniforms.poses={value:bakeClips(view.mat)}
    view.mat.uniforms.poses=view.uniforms.poses
    this.bands=[...Array.from({length:8},(_,k)=>group(detailedBody(k+1,view.mat),view.mat,0)),
      group(distantBody(false),view.mat,1),group(distantBody(true),view.mat,2)]
    for(const b of this.bands)view.scene.add(b)
    this.tint=[new THREE.Color(1.,1.,1.),new THREE.Color(.63,.81,.92),new THREE.Color(.69,.74,.6),new THREE.Color(1.,.68,.54),
      new THREE.Color(.72,.85,.81),new THREE.Color(.52,.53,.56),new THREE.Color(1.,.92,.74),new THREE.Color(.61,.47,.44)]
    this.m=new THREE.Matrix4()
  }
  sync(view,g){
    const q=view.quality,origin=view.origin
    for(const m of this.bands)m.count=0
    const near=[5,9,12][q]**2,mid=[19,29,42][q]**2,limit=[74,94,118][q]**2
    let detailed=0,hits=1
    for(const z of g.enemies){
      const d2=dist2(z.p,g.p)
      if(d2>limit||!g.space.get(z.p))continue
      const group=d2<near&&detailed++<[10,20,32][q]?z.model-1:d2<mid?8:9
      const b=this.bands[group],i=b.count++
      let clip=z.speed>3.4?3:z.speed>1.45?2:z.speed>.12?1:0, f=z.phase/TAU
      if(clip===0)f+=g.time*.26
      if(z.attack>0){clip=4;f=z.attack}
      if(z.stagger>.02){clip=5;f=clamp(z.stagger/.63)}
      if(z.hp<=0){clip=6;f=z.fall}
      const row=clip*FRAMES+clamp(Math.floor((clip<4?f%1:f)*FRAMES),0,FRAMES-1)
      const scale=z.scale,y=g.space.ground(z.p),m=this.m
      m.makeRotationY(-z.yaw)
      const a=m.elements
      a[0]*=scale;a[2]*=scale;a[5]*=scale;a[8]*=scale;a[10]*=scale
      a[3]=row
      a[12]=z.p[0]-origin[0];a[13]=y;a[14]=z.p[1]-origin[1]
      b.setMatrixAt(i,m)
      b.setColorAt(i,this.tint[group>7?z.model-1:0])
      if(d2<144&&hits<10)view.uniforms.soles.value[hits++].set(a[12],y,a[14],1)
    }
    for(const b of this.bands){
      b.visible=b.count>0
      if(!b.count)continue
      b.instanceMatrix.needsUpdate=true;b.instanceColor.needsUpdate=true
    }
  }
}

