import {readFileSync,statSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {studioNotices,licenceStyle} from '../distribution.mjs'
import {pack} from '../offline-pack.mjs'
import {studyPage} from '../study-bundle.mjs'
import {motionReference} from './benchmark.mjs'
import {motionData} from './inspect/motion.js'

const root=resolve(import.meta.dirname,'../..')
const name='Human Inspector.html'
export const entry=resolve(root,'dist',name)
const read=(path,encoding)=>readFileSync(resolve(root,path),encoding)
const fonts=[['Display','anton',400],['Narrow','barlow-condensed',600],['Mono','ibm-plex-mono',500]]

export async function inspectorAssets(){
  const reference=await motionReference()
  try{
    const bank={motion:pack(JSON.stringify(motionData(reference)))}
    for(const key of ['core','rig','outfit'])bank[key]=read('assets/human/'+key+'.bin','base64')
    const manifest=Object.entries(bank).map(([id,data])=>{
      const bytes=Buffer.from(data,'base64')
      return {id,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')}
    })
    return {bank,manifest}
  }finally{
    reference.scene.traverse(o=>{o.geometry?.dispose();o.material?.dispose()})
    reference.skeleton.dispose()
  }
}

export async function buildInspector(){
  const assets=await inspectorAssets()
  const faces=fonts.map(([family,id,weight])=>'@font-face{font-family:'+family+';font-weight:'+weight+
    ';src:url(data:font/woff2;base64,'+read('node_modules/@fontsource/'+id+'/files/'+id+'-latin-'+weight+
    '-normal.woff2','base64')+') format("woff2")}').join('')
  const acknowledgements=studioNotices('wardrobe').replace('</dialog>',
    '<p>HM08 mesh, targets, rig and MakeHuman system assets · MakeHuman community · CC0 1.0. '+
    'See docs/Human-core.json and tools/human/outfit-sources.json in the game repository.</p></dialog>')
  await studyPage(name,'tools/human/inspect/app.js','tools/human/inspect/index.html',{},template=>
    template.replace('/*styles*/',()=>faces+read('tools/human/inspect/styles.css','utf8')+licenceStyle)
      .replace('<!--credits-->',()=>acknowledgements)
      .replace('<!--assets-->',()=>JSON.stringify(assets)))
  return entry
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  await buildInspector()
  console.log('Built dist/'+name+' · '+(statSync(entry).size/1048576).toFixed(2)+' MiB offline')
}
