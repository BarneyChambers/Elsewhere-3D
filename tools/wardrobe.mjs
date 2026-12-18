import {studioNotices,licenceStyle} from './distribution.mjs'
import {readFileSync} from 'node:fs'
import {pack} from './offline-pack.mjs'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {studyPage} from './study-bundle.mjs'
import {outfits} from '../src/survivor.js'
import {library} from '../src/crowd.js'
import {validateCatalogue} from '../src/wardrobe/wardrobe.js'
import {hasPattern} from '../src/wardrobe/outfit-mesh.js'

const root=resolve(import.meta.dirname,'..')
const read=(name,encoding)=>readFileSync(resolve(root,name),encoding)
export async function wardrobe(cast=false){
  validateCatalogue(hasPattern)
  const rigs=Object.fromEntries([...library,...Object.keys(outfits)].map(name=>
    [name,pack(read('assets/characters/'+name+'.glb'),6)]))
  rigs.dermis='data:image/webp;base64,'+read('assets/dermis.webp','base64')
  rigs.fabric='data:image/webp;base64,'+read('assets/fabric.webp','base64')
  const fonts=[['Display','anton',400],['Narrow','barlow-condensed',600],['Mono','ibm-plex-mono',500]]
  const faces=fonts.map(([name,id,w])=>'@font-face{font-family:'+name+';font-weight:'+w+';src:url(data:font/woff2;base64,'+
    read('node_modules/@fontsource/'+id+'/files/'+id+'-latin-'+w+'-normal.woff2','base64')+') format("woff2")}').join('')
  const file=cast?'Bodies':'Wardrobe'
  const script=cast?'cast':'studio',template=cast?'cast':'index',style=cast?'cast':'styles'
  await studyPage(file+'.html','tools/wardrobe/'+script+'.js','tools/wardrobe/'+template+'.html',{},text=>
    text.replace('/*fonts*/',()=>faces+read('tools/wardrobe/'+style+'.css','utf8')+licenceStyle)
      .replace('<!--rigs-->',()=>JSON.stringify(rigs))
      .replace('<!--credits-->',()=>studioNotices('wardrobe')))
  console.log('Built dist/'+file+'.html · offline clothing studio')
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))await wardrobe(process.argv.includes('--builds'))
