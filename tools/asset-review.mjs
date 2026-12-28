// A technical register, not a grant of rights. Source and processed hashes
// identify different files. Only explicit, matching review entries carry over.
import {execFileSync} from 'node:child_process'
import {readFileSync,mkdirSync,writeFileSync,existsSync} from 'node:fs'
import {join,resolve,basename} from 'node:path'
import {pathToFileURL} from 'node:url'
import {inputs,sha256} from '../Elsewhere/tools/artifact.mjs'
import {inspectAsset} from './asset-formats.mjs'

const root=join(import.meta.dirname,'..')
const read=file=>readFileSync(join(root,file),'utf8')
const gear={pack:'hiking-backpack',roll:'rolled-sleeping-bag',lamp:'rugged-camping-flashlight',fire:'unlit-campfire-log-pile',stash:'wooden-camp-chuck-box'}
const briefing='docs/Art.md'
const motion=['UAL1.glb','UAL2_Standard.glb','UAL2.zip','Rig_Medium_MovementAdvanced.glb','kaykit.zip']
const tools={armory:'armory-art.mjs',coastal:'crowns.mjs --exotics',crowns:'crowns.mjs'}
const signedReview=r=>r&&['approved','rejected','pending'].includes(r.status)&&r.reviewer?.trim()&&
  /^\d{4}-\d\d-\d\d$/.test(r.date)&&r.evidence?.trim()&&/^[a-f0-9]{64}$/.test(r.sha256)

function authorship(){
  const text=read(briefing)
  const links=new Map([...text.matchAll(/- \[([^\]]+\.glb)\]\((https:[^)]+)\)/g)].map(m=>[m[1],m[2]]))
  const sources=new Map()
  for(const line of read('docs/source-models.sha256').trim().split(/\r?\n/)){
    const [sha256,file]=line.trim().split(/\s+/)
    if(!/^[a-f0-9]{64}$/.test(sha256)||!file||sources.has(file))throw Error('Invalid source record '+file)
    sources.set(file,{file,sha256,origin:links.get(file)||briefing+'#motion'})
  }
  const models=names=>names.map(n=>{
    if(!sources.has(n))throw Error('Missing original model '+n)
    return sources.get(n)
  })
  const props=[...sources.keys()].filter(name=>!motion.includes(name)&&
    !Object.values(gear).includes(name.replace('.glb',''))&&!existsSync(join(root,'assets/vehicles',name))&&
    !existsSync(join(root,'assets/characters',name)))
  const fauna=JSON.parse(read('assets/wildlife/sources.json'))
  const material=new Map([...text.matchAll(/\]\(\.\.\/assets\/([^/()]+\.webp)\).*?\]\((https:\/\/polyhaven\.com\/a\/[^)]+)\)/g)].map(m=>[m[1],m[2]]))
  const art=(credit,origin,transformation,inputs=[],destination='game')=>({credit,origin,transformation,inputs,destination})
  return path=>{
    const name=basename(path),id=name.split('.')[0]
    if(path==='assets/human/thumbnails.webp')return art('MakeHuman Team and contributors · CC0 1.0',
      'tools/human/thumbnails.mjs','Render non-private fitted portraits and garment swatches for Survivor Studio')
    if(path==='assets/human/outfit.bin')return art('MakeHuman Team and contributors · CC0 1.0',
      'tools/human/outfit-sources.json','Compile fitted proxy attachments, opacity masks and shared WebP atlases')
    if(path.startsWith('assets/human/'))return art('MakeHuman Team · CC0 1.0',
      id==='rig'?'tools/human/rig.mjs':'docs/Human-core.json',
      id==='rig'?'Fit anatomical landmarks and normalize the four strongest influences':'Quantize sparse HM08 targets and simplify body levels',
      [],id==='core-adult'?'optional adult extension':'game')
    if(path.startsWith('assets/characters/'))return art('Grab3D, Quaternius, Kay Lousberg',briefing+'#survivors-and-infected','Retarget motion, simplify and check skin, joints, contact and pose bounds',models([name,...motion]),'game and studios')
    if(path.startsWith('assets/vehicles/'))return art('Mint',briefing+'#vehicles','Two bands, +X forward, scaled to metre reference',models([name]),'survey reference only')
    if(path.startsWith('assets/gear/'))return art('Mint','tools/gear.mjs','Simplify, resize colour texture and centre on ground',models([gear[id]+'.glb']))
    if(name==='scenery.glb')return art('Mint','tools/scenery.mjs','Fit colliders and merge sheets for streets, furnishings and gardens',models(props))
    if(path.startsWith('assets/audio/'))return art('See individual recording credits','assets/audio/credits.txt',
      name.endsWith('.mp3')?'Edited, mixed and encoded for offline playback':'Track metadata, cue offsets or notices')
    if(path.startsWith('assets/wildlife/')){
      if(name==='sources.json')return art('Tevy',path,'Source registry',[],'build evidence')
      const item=fauna.find(f=>f.name===id)
      if(!item?.url||!/^[a-f0-9]{64}$/.test(item.sha256))throw Error('Missing wildlife source '+id)
      return art('Tevy','tools/wildlife.mjs','Bake poses, two bands, packed skin and JPEG coat',[item])
    }
    if(path.startsWith('assets/postcards/districts/'))return art('Elsewhere 3D project','tools/district-cards.mjs','Street and skyline walks photographed at noon and midnight in the offline game')
    if(path.startsWith('assets/postcards/'))return art('Elsewhere 3D project','src/postcards.js',
      name.endsWith('.json')?'Start state with mode applied by tripState':'In-game postcard capture')
    if(path.startsWith('assets/venues/'))return art('Elsewhere 3D project','tools/venue-cards.mjs','Building approaches and interiors photographed in the offline game')
    if(path.startsWith('assets/formations/'))return art('Elsewhere 3D project','tools/formation-guide.mjs','Survey location and view plate')
    if(path.startsWith('assets/guide/'))return art('Elsewhere 3D project','tools/field-guide.mjs','Guide illustration',[],'field guide')
    if(material.has(name))return art('Poly Haven',material.get(name),'Convert diffuse map to WebP')
    if(tools[id])return art('Elsewhere 3D project','tools/'+tools[id],'Render procedural sheet to WebP')
    if(name==='fabric.webp')return art('OpenAI image generation',briefing+'#garment-panels','Pack four generated fabric, skin and effects sheets as WebP',[],'game and studios')
    if(name==='dermis.webp')return art('OpenAI image generation',briefing+'#close-portrait-surface','Convert generated face atlas to WebP',[],'game and studios')
    if(id.startsWith('face-'))return art('Grab3D','tools/portraits.mjs','Bake bind-space facial texture',models([id.slice(5)+'.glb']))
    if(name==='sleeves.webp')return art('Unconfirmed','tests/recordings.test.mjs','Music sleeve sheet. Obtain original artwork record.')
    if(name.endsWith('.webp')&&text.includes('../assets/'+name))return art('See illustration record',briefing+'#illustration-and-texture-generation','Generated or edited illustration to WebP')
    throw Error('Missing provenance for '+path)
  }
}

function history(){
  const commits=new Map()
  if(!existsSync(join(root,'.git')))return commits
  const log=execFileSync('git',['log','--format=revision %H %cs','--name-only','--','assets'],
    {cwd:root,encoding:'utf8',windowsHide:true,maxBuffer:16*1024**2})
  let revision,date
  for(const line of log.split(/\r?\n/)){
    if(line.startsWith('revision '))[,revision,date]=line.split(' ')
    else if(line&&revision&&!commits.has(line))commits.set(line,{revision,date})
  }
  return commits
}

export function reviewsFor(row,reviews){
  const matches=reviews.filter(r=>r.path===row.path)
  for(const record of matches)if(!signedReview(record))throw Error('Invalid review record for '+row.path)
  const current=matches.filter(r=>r.sha256===row.sha256).at(-1)
  if(current?.status==='rejected')throw Error('Rejected asset '+row.path+' · '+current.evidence)
  return {status:current?.status||'pending',history:matches}
}

export function registerAssets(entries,{withHistory=false}={}){
  const identify=authorship(),revisions=withHistory?history():new Map()
  const reviews=JSON.parse(read('tools/asset-reviews.json'))
  if(reviews.format!=='elsewhere-asset-reviews/1'||!Array.isArray(reviews.records))throw Error('Invalid asset review file')
  const records=[]
  let bytes=0,humanBytes=0
  for(const [path,b] of entries){
    const details=inspectAsset(path,b)
    const row={path,sha256:sha256(b),bytes:b.length,details,...identify(path)}
    row.provenanceId=path+'@'+row.sha256
    row.lastCommitInCheckout=revisions.get(path)
    row.review=reviewsFor(row,reviews.records)
    if(path.startsWith('assets/human/'))humanBytes+=b.length
    bytes+=b.length
    records.push(row)
  }
  if(humanBytes>7*1024**2)throw Error('Character banks exceed 7 MiB')
  if(bytes-humanBytes>96*1024**2)throw Error('Inventory exceeds the 96 MiB asset budget')
  const pending=records.filter(x=>x.review.status!=='approved').length
  return {format:'elsewhere-asset-register/1',bytes,pending,records:records.sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0)}
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  const report=registerAssets(inputs(root,'assets'),{withHistory:true})
  mkdirSync(join(root,'dist'),{recursive:true})
  writeFileSync(join(root,'dist/asset-register.json'),JSON.stringify(report,null,2)+'\n')
  console.log(report.records.length+' assets · '+report.bytes+' bytes · '+report.pending+' pending review')
  if(process.argv.includes('--require-approval')&&report.pending)throw Error('Missing approvals. See dist/asset-register.json.')
}
