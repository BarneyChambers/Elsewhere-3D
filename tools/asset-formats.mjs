import {gunzipSync} from 'node:zlib'
import {parseOutfit} from '../src/human/outfit-pack.js'
import {decodeRig} from '../src/human/rig.js'
import {decodeCore} from '../src/human/core.js'

// Import limits for the encodings consumed by the game. The manifest is
// still authoritative for exact bytes. These diagnostics identify bad exports
// before a replacement digest is admitted to the inventory.
const limit={webp:1024**2,mp3:2*1024**2,glb:8*1024**2,bin:600*1024,json:64*1024,txt:64*1024}
const finite=n=>Number.isFinite(n)
const integer=n=>Number.isSafeInteger(n)&&n>0

function check(condition,reason){
  if(!condition)throw Error(reason)
}

function webp(b){
  check(b.length>=30&&b.toString('ascii',0,4)==='RIFF'&&b.readUInt32LE(4)===b.length-8&&
    b.toString('ascii',8,12)==='WEBP','WebP container')
  const format=b.toString('ascii',12,16)
  let width,height
  if(format==='VP8 '){
    check(b.readUIntLE(23,3)===0x2a019d,'VP8 frame')
    width=b.readUInt16LE(26)&16383;height=b.readUInt16LE(28)&16383
  }else if(format==='VP8X'){
    check(!(b[20]&2),'animated WebP')
    width=b.readUIntLE(24,3)+1;height=b.readUIntLE(27,3)+1
  }else if(format==='VP8L'){
    check(b[20]===47,'lossless WebP')
    const n=b.readUInt32LE(21)
    width=(n&16383)+1;height=((n>>>14)&16383)+1
  }else throw Error('unsupported image encoding')
  check(width&&height&&Math.max(width,height)<=4096&&width*height<=8*1024**2,'texture dimensions')
  return {format:format.trim(),width,height}
}

const meshLimits={
  characters:[42000,1.3,2.3],gear:[7000,.05,1.2],vehicles:[13000,1,2.6],scenery:[120000,1,4]
}

function model(path,b){
  check(b.toString('ascii',0,4)==='glTF'&&b.readUInt32LE(4)===2&&b.readUInt32LE(8)===b.length&&
    b.toString('ascii',16,20)==='JSON','glTF 2.0 header')
  const end=20+b.readUInt32LE(12),doc=JSON.parse(b.toString('utf8',20,end))
  check(doc.asset.version==='2.0'&&doc.buffers.length===1&&!doc.buffers[0].uri&&
    !doc.images?.some(i=>i.uri)&&b.toString('ascii',end+4,end+8)==='BIN\0','expected embedded geometry and textures')
  const start=end+8,length=b.readUInt32LE(end)
  check(length+start===b.length&&doc.buffers[0].byteLength<=length,'geometry buffer length')
  const kind=path.endsWith('/scenery.glb')?'scenery':path.split('/')[1]
  check(meshLimits[kind],'unknown model family')
  const [cap,lo,hi]=meshLimits[kind]
  function unpack(i,vertex){
    const a=doc.accessors[i],v=doc.bufferViews[a.bufferView]
    const bytes=vertex?12:2,stride=v.byteStride??bytes,offset=a.byteOffset??0,base=v.byteOffset??0
    check(integer(a.count)&&a.count<1000000&&a.componentType===(vertex?5126:5123)&&
      a.type===(vertex?'VEC3':'SCALAR')&&!a.sparse&&!a.normalized,'unsupported mesh accessor')
    check(v.buffer===0&&Number.isInteger(offset)&&offset>=0&&Number.isInteger(base)&&base>=0&&
      integer(v.byteLength)&&integer(stride)&&stride>=bytes&&offset+(a.count-1)*stride+bytes<=v.byteLength&&
      base+v.byteLength<=length,'mesh view bounds')
    return {offset:start+base+offset,stride,count:a.count}
  }
  let vertices=0,triangles=0,y0=Infinity,y1=-Infinity
  for(const mesh of doc.meshes)for(const primitive of mesh.primitives){
    const p=unpack(primitive.attributes.POSITION,true),indices=unpack(primitive.indices,false)
    check((primitive.mode??4)===4&&indices.count%3===0,'expected indexed triangles')
    vertices+=p.count;triangles+=indices.count/3
    check(triangles<=cap&&vertices<=200000,'geometry budget')
    for(let i=0,o=p.offset;i<p.count;i++,o+=p.stride){
      const x=b.readFloatLE(o),y=b.readFloatLE(o+4),z=b.readFloatLE(o+8)
      check(finite(x)&&finite(y)&&finite(z)&&Math.max(Math.abs(x),Math.abs(z))<20,'non-finite or oversized mesh')
      y0=Math.min(y0,y);y1=Math.max(y1,y)
    }
    for(let i=0,o=indices.offset;i<indices.count;i++,o+=indices.stride)check(b.readUInt16LE(o)<p.count,'triangle index outside mesh')
  }
  check(triangles>0&&Math.abs(y0)<=.035&&y1>=lo&&y1<=hi,'vertical scale or ground pivot')
  if(kind==='characters')check(doc.skins?.length&&doc.animations?.length,'missing rig or animation bank')
  return {format:'glb/2',vertices,triangles,height:y1-y0,ground:y0,units:'m',up:'Y',forward:kind==='vehicles'?'+X':undefined}
}

function wildlife(b){
  const n=b.readUInt32LE(0)
  check(n>0&&n<16384&&n+4<b.length,'wildlife header')
  const {clips,bones,floats,vertices,near,far}=JSON.parse(b.toString('utf8',4,n+4))
  check([bones,floats,vertices,near,far].every(integer)&&bones<=64&&vertices<=10000&&floats<=120000&&
    floats%(16*bones)===0&&near%3===0&&far%3===0&&near<=40000&&far<near,'wildlife geometry or pose budget')
  const samples=floats/(16*bones)
  check(Object.keys(clips).length&&Object.values(clips).every(c=>Number.isInteger(c.start)&&c.start>=0&&
    integer(c.frames)&&c.start+c.frames<=samples&&finite(c.duration)&&c.duration>0),'wildlife clips')
  const start=Math.ceil((n+4)/4)*4+floats*2,indices=start+vertices*16,end=indices+2*(near+far)
  check(end+4<=b.length&&b.readUInt16BE(end)===0xffd8&&b.readUInt16BE(b.length-2)===0xffd9,'missing wildlife coat')
  for(let i=start;i<indices;i+=16)check(b[i+13]<bones&&b[i+14]<bones,'wildlife joint')
  for(let i=indices;i<end;i+=2)check(b.readUInt16LE(i)<vertices,'wildlife triangle')
  return {format:'wildlife',bones,vertices,near:near/3,far:far/3,samples}
}

const humanLimits={core:[4096,20],'core-adult':[256,2],rig:[100,1],outfit:[3072,16]}
export function inspectHuman(path,b){
  if(path==='assets/human/thumbnails.webp'){
    const image=webp(b)
    check(image.width===1024&&image.height===1024&&b.length<=160*1024,'HM08 catalogue preview')
    return image
  }
  const name=path.slice('assets/human/'.length,-4)
  check(path.endsWith('.bin')&&Object.hasOwn(humanLimits,name),'unknown HM08 bank')
  const [packed,raw]=humanLimits[name]
  check(b.length<=packed*1024,'compressed HM08 budget')
  const bytes=gunzipSync(b,{maxOutputLength:raw*1024**2})
  const details={format:'human/'+name,unpacked:bytes.length}
  if(name==='outfit'){
    const {items,textures}=parseOutfit(bytes)
    const sheets=Object.fromEntries(Object.entries(textures).map(([id,data])=>[id,webp(Buffer.from(data))]))
    return {...details,items:Object.keys(items).length,sheets}
  }
  if(name==='rig'){
    const {count,joints,sources}=decodeRig(bytes)
    return {...details,vertices:count,bones:joints.length,sources}
  }
  if(name==='core-adult'){
    const size=bytes.readUInt32LE(8)
    check(bytes.toString('ascii',0,4)==='HM08'&&bytes.readUInt32LE(4)===1&&
      size<bytes.length-12&&JSON.parse(bytes.toString('utf8',12,12+size)).adult===true,'expected optional adult bank')
    return details
  }
  const {base,lods,modifiers}=decodeCore(bytes)
  return {...details,vertices:base.length/3,triangles:lods.map(a=>a.length/3),controls:modifiers.length}
}

export function inspectAsset(path,b){
  try{
    if(path.startsWith('assets/human/'))return inspectHuman(path,b)
    const ext=path.split('.').at(-1)
    check(Object.hasOwn(limit,ext),'unsupported asset format')
    check(b.length>0&&b.length<=limit[ext],'asset byte budget')
    if(ext==='glb')return model(path,b)
    if(ext==='webp')return webp(b)
    if(ext==='bin')return wildlife(b)
    if(ext==='mp3'){
      check(b.length>10&&b.toString('ascii',0,3)==='ID3','expected ID3 audio')
      const n=b.subarray(6,10).reduce((s,x)=>s*128+x,0)+10
      check(n+4<=b.length&&b[n]===255&&(b[n+1]&224)===224,'invalid MPEG frame')
    }else{
      const text=new TextDecoder('utf-8',{fatal:true}).decode(b)
      if(ext==='txt')check(text.trim(),'empty notice')
      if(ext==='json'){
        const record=JSON.parse(text)
        check(record&&typeof record==='object'&&Object.keys(record).length,'empty catalogue')
        // tripState supplies the mode selected by the player. Twelve original
        // postcard fixtures deliberately leave this field out.
        if(path.startsWith('assets/postcards/'))check(record.format==='elsewhere3d/2'&&(record.mode===undefined||record.mode==='explore')&&
          typeof record.seed==='string'&&record.seed.length>0&&record.p?.length===2&&record.p.every(finite),'postcard location')
      }
    }
    return {format:ext}
  }catch(error){throw Error(path+': '+error.message,{cause:error})}
}
