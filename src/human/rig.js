// HM08 skin and joint landmarks. Indexing includes helpers for proxy garments.
export function decodeRig(input){
  const bytes=ArrayBuffer.isView(input)?new Uint8Array(input.buffer,input.byteOffset,input.byteLength):new Uint8Array(input)
  const check=value=>{if(!value)throw Error('Invalid HM08 skeleton')}
  check(bytes.length>4)
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.length)
  const offset=4+view.getUint32(0,true)
  check(offset<=65536&&offset<bytes.length)
  const meta=JSON.parse(new TextDecoder().decode(bytes.subarray(4,offset)))
  const {joints,count}=meta
  check(meta.format==='HM08-rig/1'&&count===19158&&offset+12*count===bytes.length)
  check(Array.isArray(joints)&&joints.length===53&&joints[0].name==='Root')
  const names=new Set()
  for(const [i,j] of joints.entries()){
    check(typeof j.name==='string'&&!names.has(j.name))
    names.add(j.name)
    check(Number.isInteger(j.parent)&&j.parent<i&&j.parent>=(i?0:-1))
    for(const a of [j.head,j.tail])check(Array.isArray(a)&&(a.length===8||a.length===2)&&
      a.every(v=>Number.isInteger(v)&&v>=0&&v<count))
  }
  const indices=bytes.subarray(offset,offset+4*count)
  const weights=new Float32Array(indices.length)
  for(let i=0;i<indices.length;i+=4){
    let total=0
    for(let j=i;j<i+4;j++){
      check(indices[j]<joints.length)
      const q=view.getUint16(offset+4*count+2*j,true)
      total+=q
      weights[j]=q/65535
    }
    check(total===65535)
  }
  return {...meta,weights,indices}
}
