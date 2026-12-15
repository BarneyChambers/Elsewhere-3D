// Offline conversion of pinned CC0 animal rigs. See docs/Art.md for inputs.
// The finished game needs neither Basis, glTF Transform nor an animation mixer
// per animal. All individuals use samples of one pose table per species.
import {NodeIO} from '@gltf-transform/core'
import {ALL_EXTENSIONS} from '@gltf-transform/extensions'
import {MeshoptDecoder,MeshoptSimplifier} from 'meshoptimizer'
import {Matrix4,Quaternion,DataUtils} from 'three'
import {createRequire} from 'node:module'
import {createHash} from 'node:crypto'
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs'
import {resolve,dirname} from 'node:path'
import {gzipSync} from 'node:zlib'
import sharp from 'sharp'

const dir=process.argv[2]
if(!dir)throw Error('Supply a directory of the ten original tevy GLBs')
const dst='assets/wildlife/'
mkdirSync(dst,{recursive:true})
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder})
await MeshoptDecoder.ready
await MeshoptSimplifier.ready
// Three ships this Emscripten CommonJS module inside an ESM package.
const path=resolve(dirname(createRequire(import.meta.url).resolve('three')),'../examples/jsm/libs/basis/basis_transcoder')
const mod={}
Function('require','module','exports','__dirname','__filename',readFileSync(path+'.js','utf8'))(
  createRequire(import.meta.url),mod,{},dirname(path),path+'.js')
const basis=await mod.exports({wasmBinary:readFileSync(path+'.wasm')})
basis.initializeBasis()

async function coat(tex,width){
  const k=new basis.KTX2File(tex.getImage())
  try{
    const w=k.getWidth(),h=k.getHeight(),pixels=Buffer.alloc(w*h*4)
    if(!k.startTranscoding()||!k.transcodeImage(pixels,0,0,0,13,0,-1,-1))throw Error('Could not decode coat')
    return await sharp(pixels,{raw:{width:w,height:h,channels:4}}).removeAlpha()
      .resize({width,withoutEnlargement:true}).jpeg({quality:83,chromaSubsampling:'4:4:4'}).toBuffer()
  }finally{k.close();k.delete()}
}

function bake(root){
  const skin=root.listSkins()[0],bones=skin.listJoints(),bind=skin.getInverseBindMatrices()
  const poses=[],clips={},m=new Matrix4(),inv=new Matrix4()
  for(const clip of root.listAnimations()){
    const name=clip.getName()
    let duration=0
    const tracks=clip.listChannels().map(channel=>{
      const s=channel.getSampler(),t=s.getInput().getArray(),v=s.getOutput()
      const node=channel.getTargetNode(),path=channel.getTargetPath()
      duration=Math.max(duration,t.at(-1))
      if(s.getInterpolation()==='CUBICSPLINE')throw Error('Unexpected spline')
      const get=path==='rotation'?'getRotation':path==='translation'?'getTranslation':'getScale'
      const set=get.replace('get','set'),rest=node[get]().slice()
      let i=0
      return time=>{
        if(time<0){node[set](rest);return}
        while(i<t.length-1&&time>=t[i+1])i++
        const a=v.getElement(i,[])
        if(i<t.length-1&&s.getInterpolation()!=='STEP'){
          const b=v.getElement(i+1,[]),f=Math.max(0,(time-t[i])/(t[i+1]-t[i]))
          if(path==='rotation')Quaternion.slerpFlat(a,0,a,0,b,0,f)
          else for(let j=0;j<a.length;j++)a[j]+=(b[j]-a[j])*f
        }
        node[set](a)
      }
    })
    const frames=Math.ceil(duration*(duration<1?40:duration>3?12:22))
    clips[name]={start:poses.length/(bones.length*16),frames,duration}
    for(let i=0;i<=frames;i++){
      for(const track of tracks)track(i===frames?0:i*duration/frames)
      for(const [j,bone] of bones.entries()){
        inv.fromArray(bind.getElement(j,[]))
        m.fromArray(bone.getWorldMatrix()).multiply(inv)
        for(const x of m.elements)poses.push(DataUtils.toHalfFloat(x))
      }
    }
    for(const track of tracks)track(-1)
  }
  return {clips,bones:bones.length,palette:Uint16Array.from(poses)}
}

function simplify(prim,target,far){
  const raw=Uint32Array.from(prim.getIndices().getArray())
  const pos=prim.getAttribute('POSITION'),uv=prim.getAttribute('TEXCOORD_0')
  const normal=prim.getAttribute('NORMAL'),j=prim.getAttribute('JOINTS_0'),w=prim.getAttribute('WEIGHTS_0')
  const p=Float32Array.from(pos.getArray(),v=>v/32767),tex=Float32Array.from(uv.getArray(),v=>v/65535)
  if(!(pos.getArray() instanceof Int16Array&&uv.getArray() instanceof Uint16Array&&normal.getArray() instanceof Int8Array))
    throw Error('Unexpected mesh packing')
  const lod=(idx,n)=>idx.length<=n*3?idx.slice():MeshoptSimplifier.simplifyWithAttributes(idx,p,3,tex,2,[.11,.11],null,n*3,.095,['Permissive','Prune','RegularizeLight'])[0]
  const a=lod(raw,target),b=lod(a,far)
  const [remap,count]=MeshoptSimplifier.compactMesh(a)
  for(let k=0;k<b.length;k++)b[k]=remap[b[k]]
  // 3 signed shorts, 2 unsigned shorts, 3 normal bytes and 3 skin bytes.
  // Culling and poses use the same bind space in both meshes.
  const v=Buffer.alloc(count*16)
  for(let i=0;i<remap.length;i++){
    if(remap[i]>=count)continue
    const base=remap[i]*16
    for(let d=0;d<3;d++){
      v.writeInt16LE(pos.getArray()[i*3+d],base+d*2)
      v.writeInt8(normal.getArray()[i*3+d],base+10+d)
    }
    for(let d=0;d<2;d++)v.writeUInt16LE(uv.getArray()[i*2+d],base+6+d*2)
    const joints=j.getElement(i,[]),weights=w.getElement(i,[])
    const [first,second]=[0,1,2,3].sort((x,y)=>weights[y]-weights[x])
    v[base+13]=joints[first];v[base+14]=joints[second]
    v[base+15]=Math.round(255*weights[second]/(weights[first]+weights[second]||1))
  }
  return {v,a:Uint16Array.from(a),b:Uint16Array.from(b)}
}

const manifest=[]
for(const [name,n,far,width] of [
  ['hooded-crow',4700,640,512],['bat',1900,400,384],['mountain-hare',5200,800,512],
  ['red-fox',8200,1080,768],['roe-deer',9100,1500,768],['moose',11600,1800,896],
  ['reindeer',12200,1760,896],['pig',8400,1300,640],['dairy-cow',11000,1480,768],['sheep',8700,1380,768]
]){
  const source=resolve(dir,name+'.glb'),root=(await io.read(source)).getRoot()
  const prim=root.listMeshes()[0].listPrimitives()[0]
  const jpg=await coat(prim.getMaterial().getBaseColorTexture(),width)
  const {clips,bones,palette}=bake(root)
  const {v,a,b}=simplify(prim,n,far)
  const header=Buffer.from(JSON.stringify({clips,bones,floats:palette.length,vertices:v.length/16,near:a.length,far:b.length}))
  const h=Buffer.alloc(Math.ceil((4+header.length)/4)*4)
  h.writeUInt32LE(header.length);header.copy(h,4)
  const out=Buffer.concat([h,Buffer.from(palette.buffer),v,Buffer.from(a.buffer),Buffer.from(b.buffer),jpg])
  writeFileSync(dst+name+'.bin',out)
  manifest.push({name,url:'https://tevy.dev/models/'+name+'/v1/lod0.glb',sha256:createHash('sha256').update(readFileSync(source)).digest('hex')})
  console.log(name,a.length/3,b.length/3,Math.round(gzipSync(out).length/1024)+' KiB')
}
writeFileSync(dst+'sources.json',JSON.stringify(manifest,null,2)+'\n')
