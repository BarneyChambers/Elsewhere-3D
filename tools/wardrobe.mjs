import {readFileSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {studyPage} from './study-bundle.mjs'
import {outfits} from '../src/survivor.js'
import {library} from '../src/crowd.js'
import {validateCatalogue} from '../src/wardrobe/wardrobe.js'
import {hasPattern} from '../src/wardrobe/outfit-mesh.js'

const root=resolve(import.meta.dirname,'..')
const read=(name,encoding)=>readFileSync(resolve(root,name),encoding)
export async function wardrobe(){
  validateCatalogue(hasPattern)
  const rigs=Object.fromEntries([...library,...Object.keys(outfits)].map(name=>
    [name,gzipSync(read('assets/characters/'+name+'.glb')).toString('base64')]))
  const fonts=[['Display','anton',400],['Narrow','barlow-condensed',600],['Mono','ibm-plex-mono',500]]
  const faces=fonts.map(([name,id,w])=>'@font-face{font-family:'+name+';font-weight:'+w+';src:url(data:font/woff2;base64,'+
    read('node_modules/@fontsource/'+id+'/files/'+id+'-latin-'+w+'-normal.woff2','base64')+') format("woff2")}').join('')
  const licenses=['three',...fonts.map(f=>'@fontsource/'+f[1])].map(id=>read('node_modules/'+id+'/LICENSE','utf8')).join('\n')
  await studyPage('Wardrobe.html','tools/wardrobe/studio.js','tools/wardrobe/index.html',{},text=>
    text.replace('/*fonts*/',()=>faces+read('tools/wardrobe/styles.css','utf8'))
      .replace('<!--rigs-->',()=>JSON.stringify(rigs))
      .replace('<!--credits-->',()=>'<!-- CC0 Grab3D character rigs and motion. See docs/Art.md.\n'+licenses.replaceAll('--','–')+'\n-->'))
  console.log('Built dist/Wardrobe.html · offline clothing studio')
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))await wardrobe()
