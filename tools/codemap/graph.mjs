import {parse} from 'acorn'
import {posix,join} from 'node:path'
import {existsSync,readFileSync,statSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {scanMap,checkMaps} from '../../Elsewhere/tools/codemap.mjs'
import {GENERATOR_ID} from '../../Elsewhere/src/revision.js'
import {postcards,collections} from '../../src/postcards.js'
import {git,checkBuildPin} from '../pin.mjs'

const here=fileURLToPath(new URL('../../',import.meta.url))
const script=/\.[cm]?js$/
const readable=/\.(?:[cm]?js|css|html|sh|py|md|txt|LICENSE|yaml|csv|json|sha256)$|(?:^|\/)(?:Dockerfile|\.[\w-]+)$/
const cmp=(a,b)=>a<b?-1:a>b?1:0

// Parse the source itself. Comments, examples and strings containing the word
// "import" are not edges. Keep named definitions and tests at their real lines.
export function analyseJS(text){
  const symbols=[],imports=new Set(),references=new Set()
  const seen=new Set()
  const add=(name,node,kind)=>{
    const line=node.loc.start.line,key=line+' '+name
    if(name && !seen.has(key)){
      seen.add(key)
      symbols.push([name,line,kind])
    }
  }
  const entry=(node,kind)=>{
    if(!node)return
    if(node.type==='VariableDeclaration'){
      for(const d of node.declarations){
        const fn=['ArrowFunctionExpression','FunctionExpression'].includes(d.init?.type)
        add(d.id.name,d,kind||(fn?'function':node.kind))
      }
    }else if(node.type==='ClassDeclaration'||node.type==='FunctionDeclaration'){
      add(node.id?.name,node,kind||(node.type==='ClassDeclaration'?'class':'function'))
    }
  }
  const options={ecmaVersion:'latest',locations:true,allowHashBang:true}
  let ast
  try {ast=parse(text,{...options,sourceType:'module'})}
  catch {ast=parse(text,{...options,sourceType:'script',allowReturnOutsideFunction:true})}
  for(const n of ast.body){
    if(n.source?.value)imports.add(n.source.value)
    if(n.type.startsWith('Export')){
      entry(n.declaration,'export')
      for(const s of n.specifiers||[])add(s.exported?.name,s,'export')
    }else entry(n)
  }
  function visit(n){
    if(!n?.type)return
    if(n.type==='ClassDeclaration'||n.type==='ClassExpression'){
      for(const m of n.body.body){
        if(m.type==='MethodDefinition'&&m.key.name){
          add([n.id?.name,m.key.name].filter(Boolean).join('.'),m,'method')
        }
      }
    }else if(n.type==='ImportExpression'&&typeof n.source.value==='string'){
      imports.add(n.source.value)
    }else if(n.type==='CallExpression'||n.type==='NewExpression'){
      const fn=n.callee.name,arg=n.arguments[0]
      if(typeof arg?.value==='string'){
        if(fn==='require')imports.add(arg.value)
        if(fn==='URL'&&n.arguments[1]?.object?.type==='MetaProperty')references.add(arg.value)
        if(['test','it','describe'].includes(fn))add(arg.value,n,'test')
      }
    }
    for(const v of Object.values(n)){
      if(Array.isArray(v)){for(const item of v)visit(item)}
      else if(v?.type)visit(v)
    }
  }
  visit(ast)
  symbols.sort((a,b)=>a[1]-b[1])
  return {symbols,imports,references}
}

function ancillary(path,text){
  const symbols=[],imports=new Set(),references=new Set()
  const seen=new Set()
  function add(name,line,kind){
    if(name&&!seen.has(name)){seen.add(name);symbols.push([name,line,kind])}
  }
  const ext=posix.extname(path)
  for(const [i,line] of text.split('\n').entries()){
    if(ext==='.py'){
      const m=line.match(/^(?:async )?(class|def) (\w+)/)
      if(m)add(m[2],i+1,m[1])
      const sibling=line.match(/^(?:from|import)\s+(\w+)/)?.[1]
      if(sibling)references.add('./'+sibling+'.py')
    }else if(ext==='.md'){
      add(line.match(/^#{1,4} (.+)/)?.[1],i+1,'section')
      for(const [,spec] of line.matchAll(/\]\(([^)#\s]+)/g)){
        if(!spec.includes(':'))references.add(spec)
      }
    }
    else if(ext==='.css'){
      for(const [,name] of line.split('{')[0].matchAll(/([.#][a-zA-Z][\w-]*)/g))add(name,i+1,'selector')
    }else if(ext==='.html'){
      for(const [,id] of line.matchAll(/\sid="([\w-]+)"/g))add('#'+id,i+1,'element')
      for(const [,file] of line.matchAll(/<(?:script|link)\b[^>]*(?:src|href)="([^"]+)"/g))references.add(file)
    }else if(path==='package.json')add(line.match(/^\s+"([^"]+)":\s*"(?:node |eslint )/)?.[1],i+1,'script')
  }
  return {symbols,imports,references}
}

export function localId(file,specifier){
  if(!specifier.startsWith('.'))return null
  const path=posix.join(posix.dirname(file),specifier)
  return path.replace(/^game\/Elsewhere\//,'atlas/')
}

function revision(dir){
  if(!existsSync(join(dir,'.git')))return {ref:'main',dirty:false}
  return {ref:git(dir,'rev-parse','HEAD'),dirty:!!git(dir,'status','--porcelain','--untracked-files=no')}
}

export function graph(root=here){
  checkBuildPin(root)
  const dirs={atlas:join(root,'Elsewhere'),game:root}
  const maps=[scanMap(dirs.atlas),scanMap(dirs.game)]
  checkMaps(...maps)
  const groups=[],files=[],trails=[],sources=[],revisions={}
  const index=new Map()
  for(const {repo,groups:sections,files:list} of maps){
    revisions[repo]=revision(dirs[repo])
    const offset=groups.length
    groups.push(...sections.map(g=>({...g,repo})))
    for(const {path,kind,group} of list){
      const key=repo+'/'+path
      index.set(key,files.length)
      files.push({repo,path,kind,group:offset+group,imports:[],usedBy:[],refs:[],citedBy:[],packages:[],symbols:[]})
    }
  }
  for(const map of maps)for(const {name,steps,topic,number,status,note,card} of map.trails){
    const route=steps.map(id=>{
      if(!index.has(id))throw Error('Missing step in '+name+' — '+id)
      return index.get(id)
    })
    const visit=card&&postcards.find(p=>p.shelf>=4&&p.title===card)
    if(card&&!visit)throw Error('Missing geography Postcard for '+name)
    trails.push({name,repo:map.repo,steps:route,topic,number,status,note,card,shelf:visit&&collections[visit.shelf]})
  }
  for(const [i,f] of files.entries()){
    const {repo,path}=f
    if(path==='Elsewhere'){f.refs.push(index.get('atlas/CODEMAP.md'));continue}
    const abs=join(dirs[repo],path)
    f.bytes=statSync(abs).size
    // Record binary assets and large data sets without duplicating their contents.
    if(!readable.test(path)||(!script.test(path)&&f.bytes>512*1024))continue
    const text=readFileSync(abs,'utf8').replaceAll('\r\n','\n')
    f.bytes=Buffer.byteLength(text)
    f.lines=text.split('\n').length-(text.endsWith('\n')?1:0)
    sources[i]=text
    let info
    try {info=script.test(path)?analyseJS(text):ancillary(path,text)}
    catch(err){throw Error('Cannot index '+repo+'/'+path+' — '+err.message,{cause:err})}
    f.symbols=info.symbols
    for(const spec of info.imports){
      const id=localId(repo+'/'+path,spec)
      if(!id){f.packages.push(spec);continue}
      if(!index.has(id))throw Error('Unresolved import '+spec+' in '+repo+'/'+path)
      const j=index.get(id)
      if(f.imports.includes(j))continue
      f.imports.push(j)
      files[j].usedBy.push(i)
    }
    for(const spec of info.references){
      const id=localId(repo+'/'+path,spec.startsWith('.')?spec:'./'+spec)
      if(index.has(id)&&!f.imports.includes(index.get(id)))f.refs.push(index.get(id))
    }
    f.packages.sort(cmp)
  }
  // The two offline packers concatenate viewer scripts and collect assets
  // by directory. These are file references, never module import edges.
  const packed=(parent,include)=>{
    const f=files[index.get(parent)]
    files.forEach((item,i)=>{
      if(include(item)&&!f.refs.includes(i)&&!f.imports.includes(i))f.refs.push(i)
    })
  }
  packed('atlas/tools/build.mjs',f=>f.repo==='atlas'&&(f.kind==='Source'||f.kind==='Vendor'))
  packed('game/tools/build.mjs',({repo,path})=>repo==='game'&&(
    /^(?:src\/(?:main|worker|textures-worker|atlas-bridge)\.js|src\/.*\.css|src\/shell\.html|Elsewhere)$/.test(path)||
    /^assets\/(?:[^/]+\.webp|(?:vehicles|characters|gear)\/.*\.glb|scenery\.glb|(?:wildlife|human)\/.*\.bin|audio\/.*|postcards\/.*)$/.test(path)))
  const visits=new Set(postcards.filter(p=>p.shelf>=4).map(p=>p.id))
  packed('game/tools/field-guide.mjs',({repo,path})=>repo==='game'&&(
    path==='tools/field-guide.css'||path.startsWith('assets/guide/')||
    path.startsWith('assets/postcards/')&&visits.has(posix.parse(path).name)))
  packed('game/tools/codemap.mjs',({repo,path})=>repo==='game'&&/^tools\/codemap\/(?:map\.js|map\.css|index\.html)$/.test(path))
  for(const [i,f] of files.entries()){
    f.refs=[...new Set(f.refs.filter(j=>j!==i))]
    for(const j of f.refs)files[j].citedBy.push(i)
  }
  for(const f of files)for(const list of [f.imports,f.usedBy,f.refs,f.citedBy]){
    list.sort((a,b)=>cmp(files[a].path,files[b].path)||a-b)
  }
  return {model:{groups,files,trails,revisions,generator:GENERATOR_ID},sources}
}
