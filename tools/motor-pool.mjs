import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {studyPage} from './study-bundle.mjs'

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
export async function motorPool(){
  await studyPage('Motor Pool.html','tools/motor-pool/view.js','tools/motor-pool/index.html',{},print)
  console.log('Built dist/Motor Pool.html · offline vehicle studio')
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))await motorPool()
