import {packCharacters} from './character-pack.mjs'
import {motorPool} from './motor-pool.mjs'
import {wardrobe} from './wardrobe.mjs'
import {checkBuildPin} from './pin.mjs'
import {recordArtifact} from '../Elsewhere/tools/artifact.mjs'
import {releaseInfo} from './release.mjs'
import {postcards} from '../src/postcards.js'
import {formationCards} from './formation-guide.mjs'
import {build} from 'esbuild'
import {readFileSync,writeFileSync,mkdirSync,readdirSync,existsSync,renameSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {execFileSync} from 'node:child_process'
import {gzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {resolve} from 'node:path'
const root=fileURLToPath(new URL('..',import.meta.url))
const read=name=>readFileSync(resolve(root,name),'utf8').replace(/\r\n/g,'\n')
const file=name=>readFileSync(resolve(root,name)).toString('base64')
const pack=str=>gzipSync(str,{level:8}).toString('base64')
export function bundle(entry){
  return build({absWorkingDir:root,entryPoints:[entry],write:false,format:'iife',target:'es2022',bundle:true,
    minify:true,legalComments:'inline',charset:'utf8',logLevel:'error',plugins:[{
      name:'atlas-global',
      setup(b){b.onLoad({filter:/delaunator\.min\.js$/},({path})=>({
        contents:read(path).replace('"object"==typeof exports','false').replace('"undefined"!=typeof module','false').replace('module.exports=i()','globalThis.Delaunator=i()')
      }))}
    }]}).then(out=>out.outputFiles[0].text)
}
export async function compile({lightingCheck=false}={}){
  checkBuildPin()
  if(!existsSync(resolve(root,'Elsewhere/src/world.js')))throw Error('Missing Elsewhere. Run git submodule update --init --recursive first.')
  // The standalone packer can regenerate revision.js. A game build must
  // never silently repair a pinned or archived copy of the atlas.
  const {syncIdentity}=await import('../Elsewhere/tools/identity.mjs')
  syncIdentity(undefined,true)
  execFileSync(process.execPath,['Elsewhere/tools/build.mjs'],{cwd:root})
  const [worker,game,raster]=await Promise.all([bundle('src/worker.js'),bundle(lightingCheck?'tools/production/light-replay.js':'src/main.js'),bundle('src/textures-worker.js')])
  const original=read('Elsewhere/Elsewhere.html')
  const anchor='const defaultLayers = {'
  if(!original.includes(anchor))throw Error('Check the atlas viewport bridge against this version of Elsewhere')
  const link='new URLSearchParams(cameraHash.slice(1))'
  if(!original.includes(link))throw Error('Check the Elsewhere location reader')
  const copy='const url = location.href;'
  if(!original.includes(copy))throw Error('Check the Elsewhere view link integration')
  const atlas=original.replace(copy,()=>`const url = window.frameElement?.dataset?.link
    ? window.frameElement.dataset.link+'#'+new URLSearchParams({seed:state.seed,x:state.x.toFixed(2),y:state.y.toFixed(2),z:state.z.toFixed(2)})
    : location.href;`).replace(anchor,()=>read('src/atlas-bridge.js')+'\n'+anchor)
    .replace(link,'new URLSearchParams(cameraHash.slice(1) || window.frameElement?.dataset?.viewport || "")')
  const art={picture:'epic',title:'word',kit:'kit',field:'field',depot:'depot',armory:'armory',storage:'storage',pantry:'pantry',
    camp:'camp',aid:'aid',supply:'supply',market:'market',kitchen:'kitchen',keepsakes:'keepsakes',parcels:'parcels',sleeves:'sleeves',touring:'touring',motoring:'motoring',wildlife:'wildlife'}
  const uiImages=new Set(['dusk.webp','sky.webp',...Object.values(art).map(n=>n+'.webp')])
  const images=Object.fromEntries(readdirSync(resolve(root,'assets')).sort().filter(x=>x.endsWith('.webp')&&!uiImages.has(x)).map(n=>[n.slice(0,-5),'data:image/webp;base64,'+file('assets/'+n)]))
  const fonts=[['Anton','anton',400],['Barlow','barlow-condensed',500],['Barlow','barlow-condensed',600],['Barlow','barlow-condensed',700],['Mono','ibm-plex-mono',500],
    ['Slab','alfa-slab-one',400],['Bill','bebas-neue',400],['Type','special-elite',400]]
  const css=fonts.map(([family,name,weight])=>'@font-face{font-family:'+family+';font-weight:'+weight+';font-display:swap;src:url(data:font/woff2;base64,'+file('node_modules/@fontsource/'+name+'/files/'+name+'-latin-'+weight+'-normal.woff2')+') format("woff2")}').join('\n')+
    read('src/ui.css')+read('src/marquee.css')+read('src/inventory.css')+read('src/garage.css')+read('src/tapes.css')+read('src/motor-book.css')+read('src/wildlife.css')+read('src/postcards.css')+read('src/vitals.css')
  const licenses=['three','earcut',...new Set(fonts.map(([,name])=>'@fontsource/'+name))]
    .map(n=>n+'\n'+read('node_modules/'+n+'/LICENSE')).join('\n\n')
  const {rigs,townspeople,crowd,report}=await packCharacters()
  const animals=Object.fromEntries(readdirSync(resolve(root,'assets/wildlife')).sort().filter(n=>n.endsWith('.bin'))
    .map(n=>[n.slice(0,-4),pack(readFileSync(resolve(root,'assets/wildlife/'+n)))]))
  const gear=Object.fromEntries(readdirSync(resolve(root,'assets/gear')).sort().filter(n=>n.endsWith('.glb'))
    .map(n=>[n.slice(0,-4),pack(readFileSync(resolve(root,'assets/gear/'+n)))]))
  const scenery=pack(readFileSync(resolve(root,'assets/scenery.glb')))
  const audio={index:JSON.parse(read('assets/audio/index.json')),action:file('assets/audio/action.mp3'),place:file('assets/audio/place.mp3'),
    engines:file('assets/audio/engines.mp3'),wildlife:file('assets/audio/wildlife.mp3'),tapes:Array.from({length:9},(_,i)=>file('assets/audio/tapes/'+i+'.mp3'))}
  Object.assign(audio.index.cues,JSON.parse(read('assets/audio/engines.json')),JSON.parse(read('assets/audio/wildlife.json')))
  const trips=Object.fromEntries(postcards.map(({id})=>[id,{
    picture:'data:image/webp;base64,'+file('assets/postcards/'+id+'.webp'),
    start:JSON.parse(read('assets/postcards/'+id+'.json'))
  }]))
  // Keep the large, mostly ASCII payloads out of the JavaScript parser.
  // Each independent block can stay one byte per character even if another
  // contains a mix of scripts (place names, credits and street signs).
  const menu=Object.fromEntries(Object.entries(art).map(([k,n])=>[k,file('assets/'+n+'.webp')]))
  const build=createHash('sha256').update(game).update(worker).update(raster).update(css).update(atlas).update(report.sha256).digest('hex')
  const release=releaseInfo(build,lightingCheck?'lighting':process.env.PREVIEW?'preview':'offline')
  const data={build,release,art:menu,trips,formations:formationCards(),images,rigs,townspeople,crowd,gear,animals,scenery,audio,raster,worker:pack(worker),atlas:pack(atlas)}
  const blocks=Object.entries(data).map(([name,values])=>
    '<script type="application/json" data-payload="'+name+'">'+JSON.stringify(values).replaceAll('<','\\u003c')+'</script>'
  ).join('\n')
  const unpack='window.GAME_FILES={};for(const el of document.querySelectorAll("script[data-payload]")){GAME_FILES[el.dataset.payload]=JSON.parse(el.textContent);el.remove()}'
  const html=read('src/shell.html')
    .replace('/*STYLE*/',()=>css).replace('<!--GAME_DATA-->',()=>blocks)
    .replace('/*GAME*/',()=>(unpack+game).replace(/<\/script/gi,t=>'<\\/'+t.slice(2)))
    .replace('<!--THIRD_PARTY-->',()=>'<!--\n'+(licenses+'\n\n'+read('assets/audio/credits.txt')).replaceAll('--','–')+'\n-->')
  mkdirSync(resolve(root,'dist'),{recursive:true})
  if(lightingCheck){
    const target=resolve(root,'dist/Light-checks.html')
    writeFileSync(target,html)
    console.log('Open '+target+'?benchmark=interior&capture=off&interior=stair-timber on High quality.')
    return
  }
  const target=resolve(root,process.env.PREVIEW?'dist/preview.html':'dist/Elsewhere 3D.html')
  if(!process.env.PREVIEW)writeFileSync(resolve(root,'dist/Character-report.json'),JSON.stringify(report,null,2)+'\n')
  writeFileSync(target+'.new',html)
  renameSync(target+'.new',target)
  if(!process.env.PREVIEW)recordArtifact(root,'game-manifest.json',release,html)
  console.log('Built '+target+' · '+(Buffer.byteLength(html)/1048576).toFixed(2)+' MiB · inline WebGL game + atlas')
  if(!process.env.PREVIEW)await Promise.all([motorPool(),wardrobe()])
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))await compile({lightingCheck:process.argv.includes('--lighting-check')})
