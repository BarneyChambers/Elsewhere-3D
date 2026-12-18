// The multiplayer build token is a protocol check. Keep the exact file hash
// outside the file it signs and retain the source pair separately for support.
import {verifyPlayerGuide} from './player-help.mjs'
import {registerAssets} from './asset-review.mjs'
import {verifyDistribution} from './distribution.mjs'
import {readFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {atlasDetails,inputs,inventory,revision,sha256,verifyArtifact} from '../Elsewhere/tools/artifact.mjs'
import {GENERATOR_ID,SAVE_SCHEMA} from '../Elsewhere/src/index.js'
import {gameFormat} from '../src/saves.js'
import {checkBuildPin} from './pin.mjs'

const root=fileURLToPath(new URL('..',import.meta.url))
const json=file=>JSON.parse(readFileSync(join(root,file),'utf8'))

// A changed generator (including one with an unchanged wire format) needs
// a checked-in decision. These policies are enforced by the native reader
// and the run-copy prompt. Add a migration before accepting a new policy.
export function checkCompatibility(decision=json('tools/atlas-compatibility.json')){
  const current={generator:GENERATOR_ID,worldFormat:SAVE_SCHEMA,format:gameFormat,
    previous:'original-viewer',local:'separate-copy'}
  for(const [field,value] of Object.entries(current)){
    if(decision?.[field]!==value)throw Error('Review atlas compatibility for '+field+' in tools/atlas-compatibility.json')
  }
  if(typeof decision.review!=='string'||!decision.review.trim())throw Error('Missing atlas compatibility review')
  return decision
}

export function checkAssets(entries,known){
  const files=Array.from(entries)
  const missing=new Set(Object.keys(known))
  for(const [name,bytes] of files){
    if(!missing.delete(name))throw Error('Unexpected asset '+name)
    if(known[name]!==sha256(bytes))throw Error('Changed asset '+name)
  }
  if(missing.size)throw Error('Missing asset '+missing.values().next().value)
  return inventory(files)
}

const short=ref=>ref.slice(0,12)+(ref.endsWith('-modified')?'+local':'')
export function buildLabel({version,channel,source,atlas,build,generator,format}){
  return [version,channel,'game '+short(source),'atlas '+short(atlas),'build '+short(build),'world '+short(generator),format].join(' · ')
}

export function releaseInfo(build,channel='offline',{strict=false}={}){
  const {name,version}=json('package.json')
  const source=revision(root),atlas=revision(join(root,'Elsewhere'))
  const assets=Array.from(inputs(root,'assets'))
  const digest=strict?checkAssets(assets,json('tools/runtime-assets.json')):inventory(assets)
  if(strict)registerAssets(assets)
  const info={name,version,channel,source,atlas,build,generator:GENERATOR_ID,format:gameFormat,
    worldFormat:SAVE_SCHEMA,inventory:digest,lock:sha256(readFileSync(join(root,'pnpm-lock.yaml')))}
  return {...info,label:buildLabel(info)}
}

export function verifyRelease(){
  checkCompatibility()
  verifyDistribution()
  const atlas=join(root,'Elsewhere')
  const pin=checkBuildPin()
  const recorded=json('dist/game-manifest.json')
  const html=readFileSync(join(root,'dist/Elsewhere 3D.html'))
  const start=Buffer.from('data-payload="build">"')
  const offset=html.indexOf(start)
  const id=html.subarray(offset+start.length,offset+start.length+64).toString()
  if(offset<0||!/^[0-9a-f]{64}$/.test(id))throw Error('No game build token in packaged HTML')
  const expected=releaseInfo(id,'offline',{strict:true})
  if(!pin||expected.atlas!==pin||!/^[0-9a-f]{40,64}$/.test(expected.source))
    throw Error('A candidate requires clean Git revisions of the game and atlas')
  verifyArtifact(recorded,expected,html)
  verifyPlayerGuide(expected,readFileSync(join(root,'dist/Start here.html'),'utf8'))
  if(!html.includes('data-payload="release">'+JSON.stringify(expected)+'</script>'))
    throw Error('Game build label differs from the manifest')
  const world=json('Elsewhere/dist/atlas-manifest.json')
  verifyArtifact(world,atlasDetails(atlas,GENERATOR_ID,SAVE_SCHEMA),readFileSync(join(atlas,'Elsewhere.html')))
  return {game:recorded,atlas:world}
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)
  console.log(JSON.stringify(verifyRelease(),null,2))
