import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync,existsSync,mkdirSync} from 'node:fs'
import {resolve,dirname,join,relative,sep} from 'node:path'
import {fileURLToPath} from 'node:url'
import {gzipSync} from 'node:zlib'
import {parseOutfit,outfitFormat,sourceCount} from '../../src/human/outfit-pack.js'
import {anchorTable,parseObj,parseBinding,directive,compileItem} from './outfit-geometry.mjs'
import {garments,hairIds,range,facialHair,tailor,hairZones,trimLashes} from './outfit-pieces.mjs'
import {atlas,portrait,iris} from './outfit-textures.mjs'
import {levelBuilder} from './outfit-lod.mjs'
import {baseballCap} from './outfit-cap.mjs'

const root=fileURLToPath(new URL('../..',import.meta.url))
const hash=bytes=>createHash('sha256').update(bytes).digest('hex')
const archive='https://files.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip'
const archiveHash='b542127a8e25547c7c29c19f2d1d2adb9a664c80396ecd694095dbc8028a0107'
const revision='30c159e4632ce72a6c0c6ec9650987cf432608cc'
const manifestName=join(root,'tools/human/outfit-sources.json')

function ingest(system,basePath,verifiedRead){
  const files={},assets=new Map()
  function read(path){
    const key=relative(system,path).split(sep).join('/')
    if(key.startsWith('..')||!/^[-_.a-zA-Z0-9/]+$/.test(key))throw Error('Unsafe asset path '+key)
    const data=verifiedRead?verifiedRead(key):readFileSync(path)
    files[key]=hash(data)
    return data
  }
  const directory=JSON.parse(read(join(system,'packs/makehuman_system_assets.json')))
  function cc0(bytes,label){
    const text=bytes.toString('utf8')
    if(!text.slice(0,2048).includes('explicitly released as CC0'))throw Error('Unverified asset '+label)
    return text
  }
  // Git can check out OBJ as CRLF on Windows. Hash and parse the same
  // canonical LF content used by the body and skeleton compilers.
  const source=Buffer.from(readFileSync(join(basePath,'3dobjs/base.obj'),'utf8').replace(/\r\n/g,'\n'))
  const base=parseObj(cc0(source,'HM08'))
  const asset=id=>{
    const row=directory[id]
    if(row?.license!=='CC0'||row.author!=='makehuman_system')throw Error('Unverified asset '+id)
    assets.set(id,{author:row.author,license:row.license,type:row.type})
    return join(system,row.type,id,id)
  }
  function material(path){
    const mat=cc0(read(path),path)
    return read(join(dirname(path),directive(mat,'diffuseTexture')))
  }
  function sourceItem(id){
    const p=asset(id),clo=cc0(read(p+'.mhclo'),id),dir=dirname(p)
    const obj=parseObj(cc0(read(join(dir,directive(clo,'obj_file'))),id))
    const shape=parseBinding(clo,obj.coords.length)
    return {shape,obj,material:()=>material(join(dir,directive(clo,'material')))}
  }
  return {
    base,sourceItem,
    skin:id=>material(asset(id)+'.mhmat'),
    eye:id=>{asset(id);return material(join(system,'eyes/materials/'+id+'.mhmat'))},
    report:()=>({archive,archiveHash,license:'CC0-1.0',
      inventory:'https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html',
      base:{url:'https://github.com/makehumancommunity/mpfb2/blob/'+revision+'/src/mpfb/data/3dobjs/base.obj',
        sha256:hash(source),license:'CC0-1.0'},
      assets:Object.fromEntries(assets),files})
  }
}

function encode(anchors,records,textures){
  const info={version:outfitFormat,sources:sourceCount,items:records.map(r=>r.info),
    textures:Object.fromEntries(Object.entries(textures).map(([id,v])=>[id,v.length]))}
  const json=Buffer.from(JSON.stringify(info)),header=Buffer.alloc(8)
  header.write('OFT1');header.writeUInt32LE(json.length,4)
  const chunks=[header]
  for(const part of [json,anchors,...records.flatMap(r=>r.arrays),...Object.values(textures)]){
    chunks.push(Buffer.from(part.buffer,part.byteOffset,part.byteLength))
    if(part.byteLength%2)chunks.push(Buffer.alloc(1))
  }
  const data=Buffer.concat(chunks)
  parseOutfit(data)
  const output=gzipSync(data,{level:9})
  output[9]=255
  return output
}

function save(path,bytes){
  if(existsSync(path)&&readFileSync(path).equals(bytes))return
  mkdirSync(dirname(path),{recursive:true})
  writeFileSync(path,bytes)
}

export async function buildOutfit(system,basePath,verifiedRead){
  const {base,sourceItem,skin,eye,report}=ingest(system,basePath,verifiedRead)
  const levels=await levelBuilder(base.coords)
  const records=[],textures={},pieces={}
  const add=item=>{
    records.push(compileItem(item,base.coords))
    levels(records.at(-1),item)
    pieces[item.id]={asset:item.source??'HM08',...records.at(-1).info}
  }
  const cloth=atlas(1536),hair=atlas(1536)
  const cell=i=>[i%4*384,Math.floor(i/4)*384,384,384]
  for(const [i,recipe] of garments.entries()){
    const source=recipe.id==='cap'?baseballCap(base.coords):sourceItem(recipe.source)
    const tile=await cloth.add(recipe.kind==='jersey'?null:source.material(),cell(i),recipe.kind??'cloth')
    add(tailor({...recipe,...source,map:'cloth',tile},base.coords))
  }
  const wisps=await hair.add(null,cell(11),'wisps')
  for(const [i,id] of hairIds.entries()){
    const source=sourceItem(id)
    const tile=await hair.add(source.material(),cell(i),'hair')
    add({id,source:id,...source,slot:'hair',map:'hair',tile,zone:hairZones(source,id,base.coords,wisps)})
  }
  for(const [i,id] of [...range(12,'eyebrow0'),...range(4,'eyelashes')].entries()){
    const source=sourceItem(id),slot=i<12?'brows':'lashes'
    const tile=await hair.add(source.material(),[i%8*192,1152+Math.floor(i/8)*192,192,192],'brows')
    add({id,source:id,...source,slot,map:'hair',tile,zone:slot==='lashes'?trimLashes(source,base.coords):undefined})
  }
  add({...facialHair(base),id:'beard',slot:'beard',map:'hair',tile:await hair.add(null,cell(10),'whiskers')})
  for(const [i,id] of ['teeth_base','tongue01'].entries()){
    const source=sourceItem(id)
    const tile=await cloth.add(source.material(),cell(14+i),'mouth')
    add({id:i?'tongue':'teeth',source:id,...source,slot:'mouth',map:'cloth',tile,
      zone:(_,p,[a])=>i||a<15060?1:0})
  }
  // The inner eye mesh carries the iris. Its own material adds a wet
  // highlight, avoiding a second transparent draw for the clear cornea.
  add({id:'eyes',source:'high-poly',...sourceItem('high-poly'),slot:'eyes',map:'eyes',
    select:v=>v%532>=256,zone:v=>v>=532?1:0})
  textures.cloth=await cloth.encode()
  textures.hair=await hair.encode()
  textures.eyes=await iris(eye('grey'))
  for(const age of ['young','old'])for(const sex of ['Female','Male'])
    textures[age+sex]=await portrait(skin(age+'_caucasian_'+sex.toLowerCase()))
  const bytes=encode(anchorTable(base.coords),records,textures)
  const manifest={...report(),version:outfitFormat,pieces,
    webp:Object.fromEntries(Object.entries(textures).map(([k,v])=>[k,v.length])),
    packed:{size:bytes.length,sha256:hash(bytes)}}
  return {bytes,manifest}
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  if(!process.argv[2]||!process.argv[3])throw Error('Usage: node tools/human/outfit.mjs <system directory> <mpfb2/src/mpfb/data>')
  const {bytes,manifest}=await buildOutfit(resolve(process.argv[2]),resolve(process.argv[3]))
  const path=join(root,'assets/human/outfit.bin')
  if(process.argv.includes('--check')){
    if(!readFileSync(path).equals(bytes)||JSON.stringify(JSON.parse(readFileSync(manifestName)))!==JSON.stringify(manifest))
      throw Error('Outfit or recorded provenance is stale')
  }else{
    save(path,bytes)
    save(manifestName,Buffer.from(JSON.stringify(manifest,null,2)+'\n'))
  }
  console.log(Object.keys(manifest.pieces).length+' fitted pieces, '+Object.keys(manifest.files).length+
    ' source files, '+bytes.length+' bytes gzip',manifest.webp)
}
