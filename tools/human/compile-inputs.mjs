// Only the selected CC0 data files enter the build. The reviewed inventory
// doubles as the input lock. Changes to output sizes or recipes do not grant
// a new asset permission to enter a release.
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {createReadStream,existsSync,mkdirSync,mkdtempSync,readFileSync,realpathSync,
  renameSync,rmSync,writeFileSync} from 'node:fs'
import {basename,dirname,join,relative,resolve,sep} from 'node:path'
import {Unzip,UnzipInflate} from 'three/addons/libs/fflate.module.js'
import {revision} from './core-parameters.mjs'

export const digest=bytes=>createHash('sha256').update(bytes).digest('hex')
const sorted=object=>Object.entries(object).sort(([a],[b])=>a<b?-1:a>b?1:0)
export const archiveHash='b542127a8e25547c7c29c19f2d1d2adb9a664c80396ecd694095dbc8028a0107'
const inventoryHash='6f39633879b6f97908bf866abac333e61c0f39d185faa0b55f7c28ea3a8d0b19'
const directory='packs/makehuman_system_assets.json'
const data='src/mpfb/data/',base=data+'3dobjs/base.obj',targets=data+'targets/'
const rig=data+'rigs/standard/',skeleton=rig+'rig.game_engine.json',weights=rig+'weights.game_engine.json'

export function localPath(root,name){
  if(!/^[-\w.]+(?:\/[-\w.]+)*$/.test(name)||name.split('/').some(s=>s.endsWith('.')))
    throw Error('Unsafe asset path '+name)
  return resolve(root,name)
}

function read(root,name){
  const path=localPath(root,name)
  if(relative(root,realpathSync.native(path)).split(sep).join('/')!==name)
    throw Error('Redirected source path '+name)
  return readFileSync(path)
}

export function lockSystem(manifest){
  const {files,assets}=manifest
  const key=digest(JSON.stringify({assets:sorted(assets),files:sorted(files)}))
  if(manifest.license!=='CC0-1.0'||manifest.archiveHash!==archiveHash||key!==inventoryHash)
    throw Error('Review the approved MakeHuman CC0 source inventory before changing it')
  return {files,assets,key}
}

function systemFile(lock,name,bytes){
  if(!Object.hasOwn(lock.files,name)||digest(bytes)!==lock.files[name])
    throw Error('System source differs from the reviewed archive: '+name)
  if(name===directory){
    const rows=JSON.parse(bytes)
    for(const [id,asset] of Object.entries(lock.assets)){
      const row=rows[id]
      if(row?.license!=='CC0'||row.author!=='makehuman_system'||row.type!==asset.type)
        throw Error('Unverified system asset '+id)
    }
  }else if(!name.endsWith('.png')&&!bytes.subarray(0,2048).toString().includes('explicitly released as CC0'))
    throw Error('Missing CC0 declaration in '+name)
  return bytes
}

export function verifySystem(root,lock){
  const system=realpathSync.native(root)
  const reader=name=>{
    if(!Object.hasOwn(lock.files,name))throw Error('Unreviewed system source '+name)
    return systemFile(lock,name,read(system,name))
  }
  for(const name of Object.keys(lock.files))reader(name)
  return reader
}

// Verify the whole download before extracting anything. Stream the archive
// again to materialise only the locked paths. Never trust a member's own
// destination, mode, declared owner or uncompressed contents.
export async function prepareSystem(archive,destination,lock){
  const hash=createHash('sha256')
  for await(const chunk of createReadStream(archive))hash.update(chunk)
  if(hash.digest('hex')!==archiveHash)throw Error('Unexpected MakeHuman CC0 archive SHA-256')
  if(existsSync(destination)){
    verifySystem(destination,lock)
    return
  }
  const parent=dirname(resolve(destination))
  const stage=mkdtempSync(join(parent,'.makehuman-'))
  try{
    const remaining=new Set(Object.keys(lock.files))
    const zip=new Unzip(file=>{
      if(!Object.hasOwn(lock.files,file.name))return
      if(!remaining.has(file.name))throw Error('Duplicate system source '+file.name)
      const path=localPath(stage,file.name),chunks=[]
      file.ondata=(error,bytes,last)=>{
        if(error)throw error
        chunks.push(bytes)
        if(!last)return
        const verified=systemFile(lock,file.name,Buffer.concat(chunks))
        mkdirSync(dirname(path),{recursive:true})
        writeFileSync(path,verified,{flag:'wx'})
        remaining.delete(file.name)
      }
      file.start()
    })
    zip.register(UnzipInflate)
    for await(const chunk of createReadStream(archive))zip.push(chunk)
    zip.push(new Uint8Array(),true)
    if(remaining.size)throw Error('Missing system source '+remaining.values().next().value)
    if(existsSync(destination))throw Error('Destination appeared during extraction')
    renameSync(stage,destination)
  }finally{
    if(dirname(stage)===parent&&basename(stage).startsWith('.makehuman-')&&existsSync(stage))
      rmSync(stage,{recursive:true})
  }
}

// Match Git's canonical blob bytes, including the object prefix. An
// unattended check never fetches missing objects or follows replacements.
function git(root,...args){
  return execFileSync('git',['-C',root,...args],{encoding:'utf8',maxBuffer:4*1024*1024,
    env:{...process.env,GIT_NO_LAZY_FETCH:'1',GIT_NO_REPLACE_OBJECTS:'1'}})
}
export function verifyMPFB(root){
  const source=realpathSync.native(root)
  if(git(source,'rev-parse','HEAD').trim()!==revision)throw Error('Expected detached MPFB2 revision '+revision)
  const names=['LICENSE.md','LICENSE.ASSETS.md',base,skeleton,weights]
  const tree=git(source,'ls-tree','-rz',revision,'--',...names,targets)
  const hashes={},text={}
  for(const line of tree.split('\0')){
    if(!line)continue
    const [header,name]=line.split('\t')
    if(!names.includes(name)&&name!==targets+'target.json'&&name!==targets+'macrodetails/macro.json'&&
      (!name.endsWith('.target.gz')||/(?:-|\/)(baby|child)[-.]/.test(name)))continue
    const [mode,type,id]=header.split(' ')
    if(!/^100(?:644|755)$/.test(mode)||type!=='blob')throw Error('Unexpected source mode '+name)
    let bytes=read(source,name)
    if(!name.endsWith('.gz')){
      const lf=bytes.toString('utf8').replace(/\r\n/g,'\n')
      bytes=Buffer.from(lf)
      if(names.includes(name))text[name]=lf
    }
    const blob=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex')
    if(id!==blob)throw Error('Modified MPFB2 data at '+name)
    hashes[name]=digest(bytes)
  }
  const license=text['LICENSE.md']
  if(!['The base mesh and proxies','Targets and modifiers','Rigs, poses and expressions','CC0 1.0 Universal']
    .every(s=>license?.includes(s))||!text['LICENSE.ASSETS.md']?.startsWith('# Creative Commons CC0 1.0 Universal')||
    !text[base]?.includes('explicitly released as CC0')||!text[skeleton]||JSON.parse(text[weights]).license!=='CC0')
    throw Error('Missing MPFB2 graphical asset declaration')
  const evidence=names.slice(0,3).map(name=>hashes[name])
  const core=sorted(hashes).filter(([name])=>name.startsWith(targets))
  return {revision,base:hashes[base],evidence,core:digest(JSON.stringify(core)),rig:[hashes[skeleton],hashes[weights]]}
}
