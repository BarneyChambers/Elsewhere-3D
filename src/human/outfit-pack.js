// Outfit v1 stores compact HM08 attachment coordinates and texture atlases.
// This module also runs in the asset audit, without Three or a DOM.
export const outfitFormat=1
export const weightUnit=4096, offsetUnit=100000
export const bodyCount=13380, sourceCount=19158

function check(ok,why){
  if(!ok)throw Error('Invalid human outfit: '+why)
}

export function parseOutfit(input){
  let bytes=input instanceof Uint8Array?input:new Uint8Array(input)
  check(bytes.byteLength>=8&&bytes.byteLength<=32*1024*1024,'pack size')
  if(bytes.byteOffset%2)bytes=new Uint8Array(bytes)
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
  check(view.getUint32(0,false)===0x4f465431,'header')
  const size=view.getUint32(4,true)
  check(size>0&&size<262144&&size+8<bytes.byteLength,'directory size')
  const meta=JSON.parse(new TextDecoder().decode(bytes.subarray(8,size+8)))
  check(meta.version===outfitFormat&&meta.sources===sourceCount,'version or topology')
  let offset=8+size+(size%2)
  function take(Type,n){
    const end=offset+n*Type.BYTES_PER_ELEMENT
    check(Number.isInteger(n)&&n>=0&&end<=bytes.byteLength,'truncated block')
    const out=new Type(bytes.buffer,bytes.byteOffset+offset,n)
    offset=end+end%2
    return out
  }
  const items=Object.create(null),textures=Object.create(null)
  const anchors=take(Uint16Array,sourceCount-bodyCount)
  for(const i of anchors)check(i<bodyCount,'weight anchor')
  const valid=id=>typeof id==='string'&&/^[a-z][A-Za-z0-9-]{0,39}$/.test(id)
  check(Array.isArray(meta.items)&&meta.items.length>0&&meta.items.length<=512,'item directory')
  for(const row of meta.items){
    const {id,slot,map,scale,vertices:n,indices,hidden}=row
    check(valid(id)&&valid(slot)&&valid(map)&&!items[id],'catalogue id')
    check(n>=3&&n<65536&&indices>0&&indices%3===0&&indices<=n*16&&hidden<=bodyCount,id+' dimensions')
    check(Array.isArray(scale)&&scale.length===9&&scale.every((v,i)=>i%3===2?
      Number.isFinite(v)&&v>0&&v<=3:Number.isInteger(v)&&v>=0&&v<sourceCount),id+' scales')
    const ref=take(Uint16Array,3*n),blend=take(Int16Array,2*n),delta=take(Int16Array,3*n)
    const uv=take(Uint16Array,2*n),zone=take(Uint8Array,n)
    const index=take(Uint16Array,indices),mask=take(Uint16Array,hidden)
    for(const i of ref)check(i<sourceCount,id+' binding')
    for(const i of index)check(i<n,id+' triangle')
    for(const i of mask)check(i<bodyCount,id+' mask')
    const lods=[index]
    if(row.indexDeltas){
      check(Array.isArray(row.indexDeltas)&&row.indexDeltas.length===3,id+' LOD count')
      for(const count of row.indexDeltas){
        check(Number.isInteger(count)&&count>0&&count%3===0&&count<=lods.at(-1).length,id+' LOD size')
        const encoded=take(Int16Array,count),reduced=new Uint16Array(count)
        let sum=0
        for(let j=0;j<count;j++){
          sum=(sum+encoded[j])&65535
          check(sum<n,id+' LOD triangle')
          reduced[j]=sum
        }
        lods.push(reduced)
      }
    }
    if(slot==='beard')check(index.length%6===0,id+' card index')
    let lodMasks
    if(row.lodMasks!==undefined){
      check(Array.isArray(row.lodMasks)&&row.lodMasks.length===lods.length,id+' LOD mask count')
      lodMasks=row.lodMasks.map(ids=>{
        check(Array.isArray(ids)&&ids.length<=bodyCount&&ids.every((v,i)=>
          Number.isInteger(v)&&v>=0&&v<bodyCount&&(!i||ids[i-1]<v)),id+' LOD mask')
        return Uint16Array.from(ids)
      })
    }
    items[id]={id,slot,map,scale,vertices:n,ref,blend,delta,uv,zone,index,mask,lods,lodMasks}
  }
  for(const [name,size] of Object.entries(meta.textures)){
    check(valid(name)&&size>=30&&size<16*1024*1024,'texture size')
    const data=take(Uint8Array,size),header=new DataView(data.buffer,data.byteOffset,data.byteLength)
    check(header.getUint32(0,false)===0x52494646&&header.getUint32(8,false)===0x57454250&&
      header.getUint32(4,true)===size-8,name+' WebP')
    textures[name]=data
  }
  for(const {map} of Object.values(items))check(textures[map],'missing texture')
  for(const id of ['youngFemale','youngMale','oldFemale','oldMale'])check(textures[id],'missing skin map '+id)
  check(offset===bytes.byteLength&&items.undershirt&&items.briefs,'required layers or trailing bytes')
  return {items,textures,anchors}
}
