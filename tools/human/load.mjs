import {readFileSync,statSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {packCharacters} from '../character-pack.mjs'
import {licenceStyle,studioNotices} from '../distribution.mjs'
import {studyPage} from '../study-bundle.mjs'

const root=resolve(import.meta.dirname,'../..')
const name='Human Load.html'
export const loadEntry=resolve(root,'dist',name)

export async function loadAssets(){
  const {rigs,townspeople,crowd,report}=await packCharacters()
  const bank={},sizes={},images={}
  const bytes=text=>Buffer.byteLength(text,'base64')
  for(const id of ['core','outfit','rig']){
    bank[id]=readFileSync(resolve(root,'assets/human/'+id+'.bin'),'base64')
    sizes[id]=bytes(bank[id])
  }
  sizes.hiker=bytes(rigs.hiker)
  sizes.townspeople=Object.values(townspeople).reduce((n,data)=>n+bytes(data),0)
  sizes.crowdFrames=bytes(crowd.frames)
  for(const name of ['dermis','fabric']){
    const data=readFileSync(resolve(root,'assets/'+name+'.webp'))
    images[name]='data:image/webp;base64,'+data.toString('base64')
    sizes[name]=data.length
  }
  return {bank,sizes,images,poseDigest:report.crowd.sha256,files:{rigs:{hiker:rigs.hiker},townspeople,crowd}}
}

export async function buildLoad(){
  const data=await loadAssets()
  const credits=studioNotices('wardrobe').replace('</dialog>',
    '<p>HM08 mesh, rig, morph targets and system assets · MakeHuman community · CC0 1.0. '+
    'Sources in docs/Human-core.json and tools/human/outfit-sources.json.</p></dialog>')
  await studyPage(name,'tools/human/load/app.js','tools/human/load/index.html',{},html=>
    html.replace('/*licences*/',()=>licenceStyle)
      .replace('<!--credits-->',()=>credits)
      .replace('<!--assets-->',()=>JSON.stringify(data)))
  return loadEntry
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  await buildLoad()
  console.log('Built dist/'+name+' · '+(statSync(loadEntry).size/1048576).toFixed(2)+' MiB offline')
}
