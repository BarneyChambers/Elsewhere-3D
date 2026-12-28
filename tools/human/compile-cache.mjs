import {randomUUID} from 'node:crypto'
import {existsSync,lstatSync,mkdirSync,readFileSync,renameSync,unlinkSync,writeFileSync} from 'node:fs'
import {dirname,relative,resolve,sep} from 'node:path'
import {parse} from 'acorn'
import {digest,localPath} from './compile-inputs.mjs'

const cacheName='.cache/human-compiler.json'
export const json=value=>Buffer.from(JSON.stringify(value,null,2)+'\n')

// Follow static local imports and re-exports, including the nested garment
// helpers under src/. External packages are covered by the pnpm lock.
export function recipe(root,entry){
  const sources=new Map()
  function visit(name){
    if(sources.has(name))return
    const path=localPath(root,name)
    const source=readFileSync(path,'utf8').replace(/\r\n/g,'\n')
    sources.set(name,digest(source))
    const program=parse(source,{ecmaVersion:'latest',sourceType:'module'})
    for(const node of program.body){
      const specifier=node.source?.value
      if(!specifier?.startsWith('.'))continue
      const file=resolve(dirname(path),specifier)
      visit(relative(root,file).split(sep).join('/'))
    }
  }
  visit(entry)
  return digest(JSON.stringify([...sources]))
}

function output(root,name){
  const path=localPath(root,name)
  let current=root
  for(const segment of name.split('/')){
    current=resolve(current,segment)
    if(lstatSync(current,{throwIfNoEntry:false})?.isSymbolicLink())
      throw Error('Refusing to write through a symbolic link: '+name)
  }
  return {name,path,before:existsSync(path)?readFileSync(path):null}
}
function previous(bytes){
  try{
    const records=JSON.parse(bytes)
    if(records?.version===1)return records.jobs
  }catch{ /* No usable cache. Rebuild using the verified sources. */ }
}

// Stage every result before replacing anything. Rename within one directory,
// keeping the previous bytes for rollback if a later replacement fails.
function install(changes){
  const suffix='.'+randomUUID()+'.tmp',published=[]
  try{
    for(const change of changes){
      mkdirSync(dirname(change.path),{recursive:true})
      const tmp=change.path+suffix
      writeFileSync(tmp,change.after,{flag:'wx'})
      change.tmp=tmp
    }
    for(const change of changes){
      const {path,before,tmp}=change
      if(before?!readFileSync(path).equals(before):existsSync(path))
        throw Error('Output changed while compiling: '+change.name)
      renameSync(tmp,path)
      published.push(change)
    }
  }catch(error){
    for(const {path,tmp,before,after} of published.reverse()){
      if(!readFileSync(path).equals(after))continue
      if(before){
        writeFileSync(tmp,before,{flag:'wx'})
        renameSync(tmp,path)
      }else unlinkSync(path)
    }
    throw error
  }finally{
    for(const {tmp} of changes)if(tmp&&existsSync(tmp))unlinkSync(tmp)
  }
}

export async function runJobs(root,steps,{check=false,force=false}={}){
  const cached=check?null:output(root,cacheName)
  const old=force||check?null:previous(cached.before)
  const jobs={},changes=[],results=[]
  const names=new Set([cacheName])
  for(const {id,inputs,files,build} of steps){
    const key=digest(JSON.stringify(inputs))
    const entries=files.map(name=>{
      if(names.has(name))throw Error('Duplicate output '+name)
      names.add(name)
      return output(root,name)
    })
    const last=old?.[id]
    if(last?.key===key&&entries.every(e=>e.before&&digest(e.before)===last.outputs?.[e.name])){
      jobs[id]=last
      results.push({id,status:'reused',key})
      continue
    }
    const data=await build(),outputs={},changed=[]
    if(Object.keys(data).length!==files.length)throw Error('Unexpected output count for '+id)
    for(const e of entries){
      e.after=data[e.name]
      if(!Buffer.isBuffer(e.after))throw Error('Invalid compiler result '+e.name)
      outputs[e.name]=digest(e.after)
      if(e.before?.equals(e.after))continue
      changes.push(e)
      changed.push(e.name)
    }
    jobs[id]={key,outputs}
    results.push({id,status:changed.length?'updated':check?'verified':'unchanged',changed,key})
  }
  if(check){
    if(changes.length)throw Error('Stale human outputs: '+changes.map(e=>e.name).join(', '))
  }else{
    cached.after=json({version:1,jobs})
    if(!cached.before?.equals(cached.after))changes.push(cached)
    if(changes.length)install(changes)
  }
  return results
}
