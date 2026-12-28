// Read only the pinned graphical data from MPFB2. No Blender installation,
// Python add-on, generated scene or machine-specific Blender preferences.
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {dirname,resolve} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {gunzipSync,gzipSync} from 'node:zlib'
import {MeshoptSimplifier} from 'meshoptimizer'
import {parameterTable,revision,sourceTable} from './core-parameters.mjs'
import {compileContacts} from './core-contacts.mjs'
import {repairFolds} from './core-proxies.mjs'
import {surfaceNormals} from '../../src/human/core-surface.js'

const game=fileURLToPath(new URL('../../',import.meta.url))
const data='src/mpfb/data/',targets=data+'targets/',baseFile=data+'3dobjs/base.obj'
const license='CC0-1.0',digest=(bytes,algorithm='sha256')=>createHash(algorithm).update(bytes).digest('hex')
const blob=bytes=>digest(Buffer.concat([Buffer.from('blob '+bytes.length+'\0'),bytes]),'sha1')
const byName=(a,b)=>a<b?-1:a>b?1:0
const bytesOf=a=>Buffer.from(a.buffer,a.byteOffset,a.byteLength)
const sourceName=path=>path.slice(targets.length,-'.target.gz'.length)

// Verify the actual bytes of every input. Use Git's pinned tree for discovery
// so an unreviewed local download cannot become part of an official asset pack.
function openSource(root){
  const tree=execFileSync('git',['-C',root,'ls-tree','-r','-z',revision,'--',
    'LICENSE.md','LICENSE.ASSETS.md',baseFile,targets],{encoding:'utf8',maxBuffer:4*1024*1024})
  const hashes=new Map(tree.split('\0').filter(Boolean).map(line=>{
    const [head,name]=line.split('\t')
    return [name,head.split(' ')[2]]
  }))
  const sources={}
  function read(name,record=true){
    let bytes=readFileSync(resolve(root,name))
    if(blob(bytes)!==hashes.get(name)&&!name.endsWith('.gz'))
      bytes=Buffer.from(bytes.toString().replace(/\r\n/g,'\n'))
    if(blob(bytes)!==hashes.get(name))throw Error('Source differs from reviewed revision: '+name)
    if(record)sources[name]={sha256:digest(bytes),license}
    return bytes
  }
  const statement=read('LICENSE.md').toString()
  if(!statement.includes('Targets and modifiers')||!statement.includes('CC0 1.0 Universal')||
     !read('LICENSE.ASSETS.md').toString().startsWith('# Creative Commons CC0 1.0 Universal'))
    throw Error('Review MPFB2 asset licensing before updating the import')
  delete sources['LICENSE.md']
  delete sources['LICENSE.ASSETS.md']
  const files=[...hashes.keys()].filter(f=>f.startsWith(targets)&&f.endsWith('.target.gz')).sort(byName)
  const excluded=files.filter(f=>/(?:-|\/)(baby|child)(?:[-.])/.test(f))
  return {read,files:files.filter(f=>!excluded.includes(f)),excluded,sources}
}

function smooth(value,low,high){
  const t=Math.min(1,Math.max(0,(value-low)/(high-low)))
  return t*t*(3-2*t)
}

// Attribute error over the entire standing body undervalues the nose,
// eyelids and lips. Weight changes in the facial normals separately and
// hold thin contact folds in place where an expression can expose them.
function facialDetail(mesh){
  const {base,vertex,uv}=mesh
  const expanded=new Float32Array(vertex.length*3),normals=surfaceNormals(mesh,base)
  const attributes=new Float32Array(vertex.length*5)
  const near=new Uint8Array(vertex.length),middle=new Uint8Array(vertex.length),far=new Uint8Array(vertex.length)
  for(let i=0;i<vertex.length;i++){
    const v=vertex[i]*3,p=i*3
    expanded[p]=base[v]
    expanded[p+1]=base[v+1]
    expanded[p+2]=base[v+2]
    const x=Math.abs(base[v]),y=base[v+1],z=base[v+2]
    const mask=smooth(z,.03,.11)*(1-smooth(y,.758,.79))*smooth(y,.57,.63)
    const weight=mask*(.9+.35*smooth(z,.122,.15))
    attributes[i*5]=uv[2*i]
    attributes[i*5+1]=uv[2*i+1]
    for(let c=0;c<3;c++)attributes[i*5+2+c]=normals[p+c]*weight
    const lip=y>.658&&y<.665&&z>.138&&x<.030
    const lid=y>.723&&y<.738&&x>.016&&x<.047&&z>.134
    const nose=y>.68&&y<.701&&z>.147&&x<.021
    if(lip||lid)middle[i]=1
    // A long diagonal across the underside of several toes can collapse
    // when their independent length controls change.
    const sole=y<-.812&&z>.05
    if(lip||lid||nose||sole)near[i]=1
    // Keep one ring across the front of the upper thighs. Spanning
    // both sides of a fitted hem with one triangle pulls it through
    // the cloth on a sprint. Spend the same distance budget here.
    if(y>-.088&&y<-.026&&z>.065&&x<.18)far[i]=1
    // Do not span the open lapel with one long chest triangle.
    if(y>.503&&y<.524&&z>.03&&x<.23)far[i]=1
  }
  return {expanded,attributes,levels:[[10800,3,near],[4350,2,middle],[1750,2.5,far]]}
}

async function meshFromOBJ(text){
  if(!text.startsWith('#')||!text.includes('CC0')||!text.includes('basemesh hm08'))throw Error('Expected CC0 HM08 mesh')
  const positions=[],tex=[],vertex=[],uv=[],index=[],map=new Map()
  let body=false
  for(const line of text.split(/\r?\n/)){
    if(line.startsWith('v '))positions.push(...line.slice(2).trim().split(/\s+/).map(n=>Number(n)/10))
    if(line.startsWith('vt '))tex.push(line.slice(3).trim().split(/\s+/).map(Number))
    if(line.startsWith('g '))body=line.trim()==='g body'
    if(!body||!line.startsWith('f '))continue
    const face=line.slice(2).trim().split(/\s+/).map(corner=>{
      if(!map.has(corner)){
        const [v,t]=corner.split('/').map(Number)
        if(!Number.isInteger(v)||v<1||v>positions.length/3||tex[t-1]?.length!==2)throw Error('Invalid OBJ corner '+corner)
        map.set(corner,vertex.length)
        vertex.push(v-1)
        uv.push(...tex[t-1])
      }
      return map.get(corner)
    })
    if(face.length!==4||new Set(face).size!==4)throw Error('Expected a non-degenerate quad')
    index.push(face[0],face[1],face[2],face[0],face[2],face[3])
  }
  if(!vertex.length||vertex.length>65535||positions.length/3>65535||!positions.every(Number.isFinite)||!uv.every(Number.isFinite))
    throw Error('Invalid HM08 topology')
  const base=new Float32Array(positions),seams=new Uint16Array(vertex),coords=new Float32Array(uv)
  const lods=[new Uint16Array(index)],errors=[0]
  const mesh={base,vertex:seams,uv:coords,lods,errors}
  const {expanded,attributes,levels}=facialDetail(mesh)
  await MeshoptSimplifier.ready
  for(const [triangles,w,locks] of levels){
    // Use a subset of already-mapped vertices, so every level shares one
    // correspondence table, one skin and identical target displacements.
    const [reduced,error]=MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(index),expanded,3,
      attributes,5,[.03,.03,w,w,w],locks,triangles*3,.07,['RegularizeLight','Prune','PreserveFolds'])
    if(!reduced.length||reduced.length>=lods.at(-1).length)throw Error('LOD reduction stalled')
    lods.push(Uint16Array.from(reduced))
    errors.push(error)
  }
  mesh.repairs=repairFolds(mesh)
  return mesh
}

function parseTarget(bytes,vertexCount,path){
  const rows=[]
  let previous=-1
  for(const line of gunzipSync(bytes).toString().split('\n')){
    if(!line||line[0]==='#')continue
    const items=line.trim().split(/\s+/),id=Number(items[0])
    if(items.length!==4||!Number.isInteger(id)||id<=previous||id>=vertexCount)throw Error('Invalid target row in '+path)
    previous=id
    // MPFB stores decimetres to three decimal places. Each tick is 0.1 mm.
    const row=[id]
    for(let k=1;k<4;k++){
      const value=Number(items[k])*1000,q=Math.round(value)
      if(!Number.isFinite(q)||Math.abs(value-q)>1e-6||Math.abs(q)>32767)throw Error('Displacement out of range in '+path)
      row.push(q)
    }
    if(row[1]||row[2]||row[3])rows.push(row)
  }
  return rows
}

// One source in this revision includes an entire transformed body. Even a
// single regional slider then displaces the face and feet. Estimate this
// grid point from its own two extremes, preserving the nonlinear midpoint
// deviation measured at the three immediately adjacent body profiles.
const brokenCorner='female-old-minmuscle-minweight-maxcup-averagefirmness'
function repairCorner(read,source,vertexCount,originalRows){
  if(source.sha256!=='1f6608ced3b970e01fc13903687670e33c0109c82bd949b6f6b1da7da0a0a834'||originalRows!==19156)
    throw Error('Reinspect the repaired torso target on source changes')
  const sum=new Int32Array(vertexCount*3),inputs=[]
  function include(name,weight){
    const path=targets+'breast/'+name+'.target.gz'
    inputs.push(path)
    for(const [i,x,y,z] of parseTarget(read(path,false),vertexCount,path)){
      sum[3*i]+=weight*x
      sum[3*i+1]+=weight*y
      sum[3*i+2]+=weight*z
    }
  }
  function endpoints(name,w){
    include(name.replace('averagefirmness','minfirmness'),w)
    include(name.replace('averagefirmness','maxfirmness'),w)
  }
  endpoints(brokenCorner,5)
  for(const [from,to,w] of [['old','young',1],['minmuscle','averagemuscle',2],['minweight','averageweight',2]]){
    const key=brokenCorner.replace(from,to)
    include(key,2*w)
    endpoints(key,-w)
  }
  const rows=[]
  for(let i=0;i<sum.length;i+=3){
    const x=Math.round(sum[i]/10),y=Math.round(sum[i+1]/10),z=Math.round(sum[i+2]/10)
    if(x||y||z)rows.push([i/3,x,y,z])
  }
  source.repair={method:'endpoint midpoint plus adjacent curvature (age 1, muscle 2, weight 2)',originalRows,inputs}
  return rows
}

// A few anatomical modifiers move only a helper cage. Transfer a bounded
// portion of its movement to the existing pelvic garment support. Do not
// draw the helper cage. Preserve each original helper delta separately.
function garmentSupport(rows,base,support){
  const projected=[]
  for(const [i] of support){
    if(rows.some(r=>r[0]===i))continue
    let sum=0,dy=0,dz=0
    for(const [j,x,y,z] of rows){
      const r2=(base[i*3]-base[j*3])**2+(base[i*3+1]-base[j*3+1])**2+(base[i*3+2]-base[j*3+2])**2
      const w=Math.max(0,1-r2/.007225)**3
      sum+=w
      dy+=w*y
      dz+=w*(z+Math.sign(base[j*3])*x*.6)
    }
    const y=Math.round(26*Math.tanh(dy/(sum+3)/200))
    const z=Math.round(38*Math.tanh(dz/(sum+3)/110))
    if(y||z)projected.push([i,0,y,z])
  }
  return projected
}

// Store the four columns separately and delta-code adjacent values. The
// gzip envelope then sees long runs of similar values even on dense macros.
function columnDeltas(rows){
  const data=new Int16Array(rows.length*4)
  for(let c=0;c<4;c++){
    let prev=0
    for(let i=0;i<rows.length;i++){
      const v=rows[i][c]
      data[c*rows.length+i]=v-prev
      prev=v
    }
  }
  return bytesOf(data)
}

function packer(mesh,adult){
  const meta={revision,adult,counts:[],detail:[],macro:[],expression:[],fit:[]}
  const byContent=new Map(),blocks=[]
  if(!adult){
    const {base,vertex,uv,lods,contacts}=mesh
    meta.shape=[base.length/3,vertex.length,...lods.map(a=>a.length)]
    meta.contacts=contacts.map(c=>[c.name,c.rows.length/6])
    blocks.push(...[base,uv,vertex,...lods,...contacts.map(c=>c.rows)].map(bytesOf))
  }
  function add(rows){
    const bytes=columnDeltas(rows),hash=digest(bytes)
    if(!byContent.has(hash)){
      byContent.set(hash,meta.counts.length)
      meta.counts.push(rows.length)
      blocks.push(bytes)
    }
    return byContent.get(hash)
  }
  function encode(){
    const json=Buffer.from(JSON.stringify(meta))
    const head=Buffer.alloc(12+Math.ceil(json.length/4)*4)
    head.write('HM08')
    head.writeUInt32LE(1,4)
    head.writeUInt32LE(json.length,8)
    json.copy(head,12)
    const bytes=Buffer.concat([head,...blocks]),output=gzipSync(bytes,{level:9})
    output[9]=255
    return {output,summary:{sha256:digest(output),bytes:output.length,rawBytes:bytes.length,
      uniqueTargets:meta.counts.length,entries:meta.counts.reduce((a,b)=>a+b,0)}}
  }
  return {meta,add,encode}
}

export async function buildCore(root){
  if(new Uint8Array(Uint16Array.of(1).buffer)[0]!==1)throw Error('Asset compiler needs a little-endian CPU')
  const {read,files,sources,excluded}=openSource(root)
  const mesh=await meshFromOBJ(read(baseFile).toString())
  mesh.contacts=compileContacts(mesh)
  const groups=JSON.parse(read(targets+'target.json'))
  const macros=JSON.parse(read(targets+'macrodetails/macro.json'))
  const profiles=[...new Set(files.filter(f=>f.includes('/expression/units/')).map(f=>sourceName(f).split('/')[2]))].sort()
  const table=parameterTable(groups,macros,profiles)
  const controlAxes=new Map(profiles.map(name=>[name,'race']))
  for(const [axis,{parts}] of Object.entries(macros.macrotargets))
    for(const {low,high} of parts)for(const value of [low,high])if(value)controlAxes.set(value,axis)
  const core=packer(mesh,false),optional=packer(mesh,true),seen=new Set()
  const support=parseTarget(read(targets+'pelvis/bulge-incr.target.gz'),mesh.base.length/3,'garment support')
  for(const path of files){
    const key=sourceName(path),control=table.targets.get(key),name=key.split('/').at(-1)
    const pack=control?.adult||key.startsWith('breast/')?optional:core
    let rows=parseTarget(read(path),mesh.base.length/3,path)
    const source=sources[path]
    if(name===brokenCorner)rows=repairCorner(read,source,mesh.base.length/3,rows.length)
    if(key.startsWith('breast/')&&rows.length>4000)throw Error('Unexpected whole-body target '+path)
    const slot=pack.add(rows)
    Object.assign(source,{pack:pack===core?'core':'core-adult',slot})
    if(control){
      seen.add(key)
      const {id,sign}=control
      pack.meta.detail.push([slot,id,sign])
      Object.assign(source,{modifier:id,sign})
      if(key.startsWith('genitals/')){
        const fit=garmentSupport(rows,mesh.base,support)
        if(!fit.length)throw Error('Missing garment envelope for '+key)
        source.fitSlot=pack.add(fit)
        pack.meta.fit.push([source.fitSlot,id,sign])
      }
    }else if(key.startsWith('expression/units/')){
      const profile=key.split('/')[2]
      pack.meta.expression.push([slot,name,profile])
      Object.assign(source,{expression:name,profile})
    }else{
      const parts=name.replace(/^universal-/,'').split('-')
      const signature=parts.map(p=>controlAxes.get(p)).join(',')
      if(!Object.values(macros.combinations).some(list=>list.join(',')===signature))
        throw Error('Unclassified dependency in '+path)
      pack.meta.macro.push([slot,...parts])
      source.dependencies=parts
    }
  }
  if(seen.size!==table.targets.size)throw Error('A detail modifier is missing its target')
  const main=core.encode(),adult=optional.encode()
  const manifest={format:1,repository:'https://github.com/makehumancommunity/mpfb2',revision,
    license,licenseEvidence:'LICENSE.md section C and LICENSE.ASSETS.md',author:'MakeHuman Team',
    units:'metres, Y up, +Z forward, original HM08 order',stepMetres:.0001,
    controls:'Elsewhere/characters/modifiers.js',categories:Object.keys(groups),parameters:table.modifiers.length,
    detailGroups:Object.values(groups).reduce((n,g)=>n+g.categories.length,0),
    detailTargets:seen.size,macroTargets:core.meta.macro.length+optional.meta.macro.length,
    expressionTargets:core.meta.expression.length,
    vertices:mesh.base.length/3,renderVertices:mesh.vertex.length,
    contacts:Object.fromEntries(core.meta.contacts),
    lods:mesh.lods.map((indices,i)=>({triangles:indices.length/3,vertices:new Set(indices).size,error:mesh.errors[i],repairs:mesh.repairs[i]})),
    packs:{core:main.summary,'core-adult':adult.summary},excludedJuvenileTargets:excluded.length,sources}
  return {main:main.output,adult:adult.output,table:sourceTable(table.modifiers),manifest}
}

function save(file,bytes,check){
  if(typeof bytes==='string')bytes=Buffer.from(bytes)
  if(existsSync(file)&&readFileSync(file).equals(bytes))return
  if(check)throw Error('Stale human asset '+file)
  mkdirSync(dirname(file),{recursive:true})
  writeFileSync(file,bytes)
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  const args=process.argv.slice(2)
  const [root,atlas]=args.filter(a=>!a.startsWith('--'))
  if(!root)throw Error('Usage: node tools/human/core.mjs ../mpfb2 [../Elsewhere] [--check]')
  const {main,adult,table,manifest}=await buildCore(resolve(root)),check=args.includes('--check')
  save(resolve(atlas||resolve(game,'Elsewhere'),'characters/modifiers.js'),table,check||!atlas)
  save(resolve(game,'assets/human/core.bin'),main,check)
  save(resolve(game,'assets/human/core-adult.bin'),adult,check)
  save(resolve(game,'docs/Human-core.json'),JSON.stringify(manifest,null,2)+'\n',check)
  const {sources,...summary}=manifest
  console.log(JSON.stringify(summary,null,2))
}
