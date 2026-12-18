import {DataTexture,FloatType,RGBAFormat,Vector3} from 'three'

// A street can fill many more than eight parking spaces. The first 32 rows
// index 8 m squares. The last twelve store three texels per vehicle. Each
// square holds up to four nearby records, in the fleet's near-first order.
// Keep this texture local to the renderer, independent of world generation.
const side=32,grid=side*side,limit=128,rad=3.625
export class VehicleShadows{
  constructor(){
    this.data=new Float32Array(4*grid+12*limit)
    this.record=new Float32Array(12)
    this.texture=new DataTexture(this.data,side,this.data.length/(4*side),RGBAFormat,FloatType)
    this.texture.needsUpdate=true
    this.anchor=new Vector3()
    this.count=0
  }
  begin(origin,p){
    this.omitted=0
    const x=Math.round((p[0]-origin[0])/8)*8,z=Math.round((p[1]-origin[1])/8)*8
    this.dirty=x!==this.anchor.x||z!==this.anchor.y
    this.anchor.set(x,z,this.anchor.z)
    this.count=0
  }
  add(x,y,z,v,fit){
    const dx=x-this.anchor.x,dz=z-this.anchor.y
    if(dx*dx+dz*dz>123*123)return
    if(this.count>=limit){this.omitted++;return}
    const a=this.record,i=4*grid+12*this.count++
    a[0]=x;a[1]=z;a[2]=v.u[0];a[3]=v.u[1]
    a[4]=y;a[5]=v.pitch||0;a[6]=fit?.cycle&&!fit.sidecar?0:v.bank||0;a[7]=fit?.centreWheel||fit?.sidecar?-fit.z:fit?.z??.929
    if(fit?.cycle&&v.tip){
      // The chassis now lies to one side of the contact line. Encode
      // that span in the otherwise unused single-track width channel.
      a[4]=v.y
      a[5]=(v.pitch||0)*.43
      a[7]=fit.z+Math.abs(Math.sin(v.tip))*1.15
      a[6]=v.tip
    }
    a[8]=fit?.axle[0]??0;a[9]=fit?.axle[1]??0
    a[10]=fit?Math.max(-a[8]+.135,a[9]+.135,fit.span||0):1.245
    a[11]=fit?.cycle?-fit.z:fit?Math.abs(a[7])*.69:.623
    // Compare the same precision the shader will see. An idle street
    // keeps the previous upload, even with fractional axle positions.
    if(!this.dirty)for(let j=0;j<12;j++){
      if(a[j]!==this.data[i+j]){this.dirty=true;break}
    }
    if(this.dirty)this.data.set(a,i)
  }
  finish(){
    if(!this.dirty&&this.count===this.anchor.z)return
    this.cellOmissions=0
    this.anchor.z=this.count
    if(!this.count)return
    const a=this.data
    a.fill(0,0,grid*4)
    for(let k=0;k<this.count;k++){
      const id=grid+3*k,x=a[id*4]-this.anchor.x,z=a[id*4+1]-this.anchor.y
      const r=Math.max(rad,a[id*4+10]+1.804)
      const left=Math.max(0,16+Math.floor((x-r)/8)),right=Math.min(31,16+Math.floor((x+r)/8))
      const top=Math.max(0,16+Math.floor((z-r)/8)),bottom=Math.min(31,16+Math.floor((z+r)/8))
      for(let j=top;j<=bottom;j++)for(let i=left;i<=right;i++){
        const s=(j*side+i)*4
        let slot=s
        while(slot<s+4&&a[slot])slot++
        if(slot<s+4)a[slot]=id
        else this.cellOmissions++
      }
    }
    this.texture.needsUpdate=true
  }
}
