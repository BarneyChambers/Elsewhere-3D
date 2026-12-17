import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {studyPage} from './study-bundle.mjs'
import {NodeIO} from '@gltf-transform/core'
import {gzipSync} from 'node:zlib'
import sharp from 'sharp'

const root=resolve(import.meta.dirname,'..')
const read=(file,format='utf8')=>readFileSync(resolve(root,file),format)

function print(template){
  const fonts=[['Display','anton',400],['Condensed','barlow-condensed',500],['Condensed','barlow-condensed',600],
    ['Condensed','barlow-condensed',700],['Mono','ibm-plex-mono',500]]
  const face=fonts.map(([family,name,weight])=>{
    const file='node_modules/@fontsource/'+name+'/files/'+name+'-latin-'+weight+'-normal.woff2'
    return '@font-face{font-family:'+family+';font-style:normal;font-weight:'+weight+';font-display:swap;src:url(data:font/woff2;base64,'+
      read(file,'base64')+') format("woff2")}'
  }).join('\n')
  const packages=['three',...new Set(fonts.map(([,name])=>'@fontsource/'+name))]
  const licenses=packages.map(name=>read('node_modules/'+name+'/LICENSE')).join('\n\n').replaceAll('--','–')
  return template.replace('/*printing*/',()=>face+'\n'+read('tools/motor-pool/pool.css'))
    .replace('<!--licenses-->',()=>'<!--\n'+licenses+'\n-->')
}
// A rider needs the game skeleton, seated and standing poses and one colour map.
// Leave the rest of the animation bank and the normal map in the game.
const io=new NodeIO()
async function rider(name){
  const document=await io.read(resolve(root,'assets/characters',name+'.glb'))
  const scene=document.getRoot(),map=scene.listMaterials()[0].getBaseColorTexture()
  for(const t of scene.listTextures())if(t!==map)t.dispose()
  map.setImage(await sharp(map.getImage()).resize(1024).jpeg({quality:84}).toBuffer())
  const keep=new Set([scene.listSkins()[0].getInverseBindMatrices()])
  for(const clip of scene.listAnimations()){
    if(!['Driving_Loop','Sitting_Idle_Loop','Idle_Loop'].includes(clip.getName())){clip.dispose();continue}
    for(const s of clip.listSamplers()){keep.add(s.getInput());keep.add(s.getOutput())}
  }
  for(const m of scene.listMeshes())for(const part of m.listPrimitives()){
    keep.add(part.getIndices())
    for(const a of part.listAttributes())keep.add(a)
  }
  for(const a of scene.listAccessors())if(!keep.has(a))a.dispose()
  return gzipSync(await io.writeBinary(document),{level:8}).toString('base64')
}
export async function motorPool(){
  const riders={}
  for(const name of ['hiker','female-mechanic','fisherman'])riders[name]=await rider(name)
  await studyPage('Motor Pool.html','tools/motor-pool/view.js','tools/motor-pool/index.html',
    {'globalThis.MOTOR_RIDERS':JSON.stringify(riders)},print)
  console.log('Built dist/Motor Pool.html · offline vehicle studio')
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))await motorPool()
