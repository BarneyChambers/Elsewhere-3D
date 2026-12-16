import * as THREE from 'three'
import {paneKey} from './windows.js'
import {random,dist2} from './geo.js'
import {T} from './mesh.js'

// Change just the four material selectors of a broken window. A sector
// streamed in later replays saved breaks once on its first visible frame.
export function syncGlass(tile,g){
  if(!tile.glass||!g.glassVersion||tile.glassVersion===g.glassVersion)return
  tile.glassVersion=g.glassVersion
  const attr=tile.glass.geometry.attributes.surfaceData
  const seen=new Set()
  for(const solid of tile.d.solids){
    const w=solid.glazing
    if(!w||seen.has(w))continue
    seen.add(w)
    for(let i=0;i<w.levels.length;i++)for(const cut of w.levels[i]||[]){
      if(cut.door)continue
      const broken=!!g.brokenPanes[paneKey(w,cut,i)],current=attr.getX(cut.slot)
      if(broken===(current===T.broken))continue
      if(broken)(tile.glassFinish??=new Map()).set(cut.slot,current)
      const finish=broken?T.broken:tile.glassFinish?.get(cut.slot)
      if(finish===undefined)continue
      if(!broken)tile.glassFinish.delete(cut.slot)
      for(let j=0;j<4;j++)attr.setX(cut.slot+j,finish)
      attr.data.addUpdateRange(cut.slot*attr.data.stride,4*attr.data.stride)
      attr.needsUpdate=true
    }
  }
}

// All moving glass shares one transient draw call, including simultaneous
// breaks when the horde crowds a shopfront. Never add obstacles to the map.
const cap=7,perPane=36
export class Splinters{
  constructor(scene){
    const geo=new THREE.BufferGeometry()
    this.position=new THREE.BufferAttribute(new Float32Array(cap*perPane*9),3).setUsage(THREE.DynamicDrawUsage)
    this.color=new THREE.BufferAttribute(new Float32Array(cap*perPane*9),3).setUsage(THREE.DynamicDrawUsage)
    geo.setAttribute('position',this.position)
    geo.setAttribute('color',this.color)
    this.mesh=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({side:THREE.DoubleSide,vertexColors:true,transparent:true,opacity:.78,depthWrite:false}))
    this.mesh.material.forceSinglePass=true
    this.mesh.frustumCulled=false
    this.mesh.visible=false
    scene.add(this.mesh)
  }
  sync(g,origin,light){
    const a=g.shards
    let count=0
    while(a.length&&g.time-a[0].time>1)a.shift()
    for(const e of a){
      if(dist2(g.p,e.p)>64*64)continue
      const r=random(e.seed),age=g.time-e.time
      for(let i=0;i<perPane;i++){
        const t=age-r(0,.077),span=r(.44,.93)
        const x=r(-.28,.28)+r(-.9,.9)*t,z=r(-1.63,1.63)*t
        const y=e.y+r(-.23,.49)+r(.6,2.34)*t-5.83*t*t
        const angle=r(0,6.28)+t*r(6,17),h=r(.039,.192)*Math.min(1,(span-t)*4.7)
        if(t<0||t>span||y<e.y-1.46)continue
        const shade=Math.sin(angle*1.41),s=Math.cos(angle),c=Math.sin(angle)
        const gloss=(.59+shade*.31+s*s*.21)*(.51+light*.87)
        const ax=e.p[0]-origin[0]+e.u[0]*x+e.out[0]*z
        const az=e.p[1]-origin[1]+e.u[1]*x+e.out[1]*z
        for(let j=0;j<3;j++){
          const a=j===0?0:j===1?h:-.24*h,b=j===2?.48*h:0
          const across=s*a+c*b
          this.position.setXYZ(count,ax+across*e.u[0]+a*shade*.4*e.out[0],y+c*a-s*b,az+across*e.u[1]+a*shade*.4*e.out[1])
          this.color.setXYZ(count,gloss*(j===1?1.14:.6),gloss*.92,gloss*1.07)
          count++
        }
      }
    }
    this.mesh.visible=count>0
    if(!count)return
    this.mesh.geometry.setDrawRange(0,count)
    this.position.needsUpdate=this.color.needsUpdate=true
  }
}
