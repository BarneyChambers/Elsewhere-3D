import {BatchedMesh,Matrix4} from 'three'
import {assemble} from './assembly.js'
import {stateTable,writeState,columns,colours} from './finish.js'
import {coachPlan} from './plan.js'
import {coachID} from './catalogue.js'
import {plateIndex} from '../motor-record.js'

// A geometry can be unique for every car in a street. Batch by detail and
// transparency, not by make. Three uses multi-draw where available. The row
// index is the instance id after culling and sorting, never the draw number.
class Bin{
  constructor(view,textures,capacity,lod,glass){
    this.states=stateTable(capacity)
    const material=view.material({...textures,coachData:{value:this.states}})
    material.defines.MOTOR=1
    if(glass){
      material.defines.MOTOR_GLASS=material.defines.GLAZING=1
      material.transparent=true;material.depthWrite=false;material.forceSinglePass=true
    }
    this.vertices=glass?4096:lod===2?73728:98304
    this.indices=this.vertices*2
    const mesh=this.mesh=new BatchedMesh(capacity,this.vertices,this.indices,material)
    mesh.name='Motor pool '+lod+(glass?' glass':' solid')
    mesh.frustumCulled=false
    mesh.visible=false
    mesh.layers.enable(5)
    if(lod<2){
      mesh.layers.enable(2)
      if(!glass)mesh.layers.enable(1)
    }
    view.scene.add(mesh)
  }
  put(g,old){
    const mesh=this.mesh
    if(!g){
      if(old)mesh.deleteGeometry(old.shape)
      return
    }
    const n=g.attributes.position.count,k=g.index.count
    if(old){
      const slot=mesh.getGeometryRangeAt(old.shape)
      if(n<=slot.reservedVertexCount&&k<=slot.reservedIndexCount){
        mesh.setGeometryAt(old.shape,g)
        mesh.setVisibleAt(old.row,true)
        g.dispose()
        return old
      }
    }
    if(n>mesh.unusedVertexCount||k>mesh.unusedIndexCount){
      // Deleted ranges become reusable together, rather than moving every
      // vertex on each eviction. Reserve headroom for the next few builds.
      mesh.optimize()
      if(n>mesh.unusedVertexCount||k>mesh.unusedIndexCount){
        this.vertices=Math.ceil(Math.max(this.vertices*1.46,this.vertices+n-mesh.unusedVertexCount))
        this.indices=Math.ceil(Math.max(this.indices*1.46,this.indices+k-mesh.unusedIndexCount))
        mesh.setGeometrySize(this.vertices,this.indices)
      }
    }
    const shape=mesh.addGeometry(g)
    // Install the replacement before releasing the former range. This
    // keeps compacting valid even when a batch contains just one vehicle.
    if(old)mesh.deleteGeometry(old.shape)
    g.dispose()
    return {shape,row:mesh.addInstance(shape)}
  }
  show(handle,visible){
    if(handle)this.mesh.setVisibleAt(handle.row,visible)
  }
  write(handle,matrix,state){
    if(!handle)return
    const {mesh,states}=this,{row}=handle
    mesh.visible=true
    if(matrix)mesh.setMatrixAt(row,matrix)
    const a=states.image.data,base=row*state.length
    for(let i=0;i<state.length;i++)if(a[base+i]!==state[i]){
      a.set(state,base)
      this.dirty=true
      break
    }
  }
  flush(){
    if(this.dirty){this.states.needsUpdate=true;this.dirty=false}
  }
}

export class MotorBand{
  records=new Map()
  identities=new WeakMap()
  frame=0
  state=new Float32Array(columns*4)
  constructor(view,textures,capacity,lod){
    this.capacity=capacity
    this.lod=lod
    this.solid=new Bin(view,textures,capacity,lod,false)
    if(lod<2)this.glass=new Bin(view,textures,capacity,lod,true)
  }
  begin(){
    this.frame++
    this.count=0
    this.solid.mesh.visible=false
    if(this.glass)this.glass.mesh.visible=false
  }
  key(v,wreck){
    const id=coachID(v),kind=wreck?'wreck':v.source?'peer':'local',fleet=!!v.fleet
    const last=this.identities.get(v)
    if(last&&last.id===id&&last.kind===kind&&last.fleet===fleet&&last.model===v.model&&
      last.variant===v.variant&&last.operator===v.operator)return last.key
    const key=[kind,id,v.model,v.variant,v.operator,fleet].join('|')
    this.identities.set(v,{id,kind,model:v.model,variant:v.variant,operator:v.operator,fleet,key})
    return key
  }
  create(key,v,wreck){
    const {solid,glass,records}=this
    let oldest
    if(records.size===this.capacity){
      for(const r of records.values())if(!oldest||r.frame<oldest.frame)oldest=r
      records.delete(oldest.key)
    }
    const p=coachPlan(v,wreck),geom=assemble(p,this.lod)
    const record={key,p,plate:plateIndex(v),frame:-1,matrix:new Matrix4(),active:true,
      solid:solid.put(geom.solid,oldest?.solid),glass:glass?.put(geom.glass,oldest?.glass),
      shadow:{axle:[p.axles[0],p.axles.at(-1)],cycle:p.cycle,sidecar:p.sidecar,z:p.cycle?p.pedal?.094:.182:p.track+p.tyreWidth*.5,centreWheel:p.key==='trike',span:p.L*.5-.46}}
    records.set(key,record)
    return record
  }
  add(key,v,wreck,matrix,options){
    const record=this.records.get(key)??this.create(key,v,wreck)
    if(!record.active){
      record.active=true
      this.solid.show(record.solid,true)
      this.glass?.show(record.glass,true)
    }
    const moved=record.frame<0||!record.matrix.equals(matrix)
    if(moved)record.matrix.copy(matrix)
    record.frame=this.frame
    // The plan is fixed for this record. Scheme and the active coat
    // can still change in place after visiting a workshop.
    const coat=options?.coat
    if(!record.enamel||record.scheme!==v.scheme||record.coat!==coat){
      record.scheme=v.scheme
      record.coat=coat
      record.enamel=colours(record.p,v,coat)
    }
    writeState(this.state,0,record.p,v,options,record.plate,record.enamel)
    this.solid.write(record.solid,moved&&matrix,this.state)
    this.glass?.write(record.glass,moved&&matrix,this.state)
    this.count++
    return record.shadow
  }
  flush(){
    for(const r of this.records.values())if(r.active&&r.frame!==this.frame){
      r.active=false
      this.solid.show(r.solid,false)
      this.glass?.show(r.glass,false)
    }
    this.solid.flush()
    this.glass?.flush()
  }
}
