import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {licenceStyle,studioNotices} from './distribution.mjs'
import {studyPage} from './study-bundle.mjs'

const read=(path,encoding='utf8')=>readFileSync(resolve(import.meta.dirname,'..',path),encoding)
function print(template){
  const fonts=[['Display','anton',400],['Condensed','barlow-condensed',500],['Condensed','barlow-condensed',600],
    ['Condensed','barlow-condensed',700],['Mono','ibm-plex-mono',500]]
  const faces=fonts.map(([family,name,weight])=>{
    const file='node_modules/@fontsource/'+name+'/files/'+name+'-latin-'+weight+'-normal.woff2'
    return '@font-face{font-family:'+family+';font-weight:'+weight+';font-display:swap;src:url(data:font/woff2;base64,'+
      read(file,'base64')+') format("woff2")}'
  }).join('\n')
  return template.replace('/*printing*/',()=>faces+'\n'+read('tools/boat-studio/yard.css')+licenceStyle)
    .replace('<!--licenses-->',()=>studioNotices('boats'))
}
export async function boatStudio(){
  await studyPage('Boat Yard.html','tools/boat-studio/view.js','tools/boat-studio/index.html',{},print)
  console.log('Built dist/Boat Yard.html · offline boat studio')
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))await boatStudio()
