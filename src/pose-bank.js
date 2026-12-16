import {Matrix4} from 'three'
import {compressed} from './files.js'

// Rigid joint matrices have a constant fourth row. The three remaining
// rows retain their exact IEEE-754 words. Store each byte plane across
// time so gzip can exploit the similarity between neighbouring poses.
export function unshuffle(bytes,joints,count,data){
  const stride=joints*16,plane=count*joints*12
  if(bytes.length!==plane*4||data.length<count*stride)throw Error('Invalid crowd data length')
  const words=new Uint32Array(data.buffer,data.byteOffset,data.length)
  let k=0
  for(let c=0;c<stride;c++){
    if(c%4===3){
      if(c%16===15)for(let i=c;i<count*stride;i+=stride)data[i]=1
      continue
    }
    for(let i=c;i<count*stride;i+=stride,k++)
      words[i]=bytes[k]|bytes[plane+k]<<8|bytes[plane*2+k]<<16|bytes[plane*3+k]<<24
  }
}

// A single read at startup populates the same texture as the reference
// baker. The tail remains writable for the live animation slots.
export async function readBank(bank,count,capacity){
  const {names,bind}=bank,joints=names.length
  if(bank.version!==1||bank.count!==count||joints!==24||bind.length!==4||
    bind.some(a=>a.length!==joints*16))throw Error('Invalid crowd layout')
  const rigs=bind.map(a=>{
    const bones=names.map(name=>({name}))
    const boneInverses=names.map((_,j)=>new Matrix4().fromArray(a,j*16))
    return {mesh:{skeleton:{bones,boneInverses}}}
  })
  const height=Math.ceil((count+capacity)/2)
  const data=new Float32Array(joints*32*height)
  const bytes=new Uint8Array(await compressed(bank.frames).arrayBuffer())
  unshuffle(bytes,joints,count,data)
  return {rigs,data}
}
