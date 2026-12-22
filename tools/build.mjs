import {distributionNotices,licenceStyle} from './distribution.mjs'
import {noticeMarkup} from '../Elsewhere/tools/notices.mjs'
import {packCharacters} from './character-pack.mjs'
import {motorPool} from './motor-pool.mjs'
import {boatStudio} from './boat-studio.mjs'
import {wardrobe} from './wardrobe.mjs'
import {checkBuildPin} from './pin.mjs'
import {recordArtifact} from '../Elsewhere/tools/artifact.mjs'
import {playerGuide} from './player-help.mjs'
import {releaseInfo,checkCompatibility} from './release.mjs'
import {postcards} from '../src/postcards.js'
import {venueCards} from './venue-cards.mjs'
import {formationCards} from './formation-guide.mjs'
import {build} from 'esbuild'
import {readFileSync,writeFileSync,mkdirSync,readdirSync,existsSync,renameSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {execFileSync} from 'node:child_process'
import {pack} from './offline-pack.mjs'
import {createHash} from 'node:crypto'
import {resolve} from 'node:path'
const root=fileURLToPath(new URL('..',import.meta.url))
const read=name=>readFileSync(resolve(root,name),'utf8').replace(/\r\n/g,'\n')
const file=name=>readFileSync(resolve(root,name)).toString('base64')
export function bundle(entry,textPreview){
  return build({absWorkingDir:root,entryPoints:[entry],write:false,format:'iife',target:'es2022',bundle:true,
    minify:true,legalComments:'inline',charset:'utf8',logLevel:'error',plugins:[...(textPreview?[textPreview.plugin]:[]),{
      name:'atlas-global',
      setup(b){b.onLoad({filter:/delaunator\.min\.js$/},({path})=>({
        contents:read(path).replace('"object"==typeof exports','false').replace('"undefined"!=typeof module','false').replace('module.exports=i()','globalThis.Delaunator=i()')
      }))}
    }]}).then(out=>out.outputFiles[0].text)
}
export async function compile({lightingCheck=false,textPreview}={}){
  const source=file=>textPreview?.files.get(file)??read(file)
  checkBuildPin()
  checkCompatibility()
  if(!existsSync(resolve(root,'Elsewhere/src/world.js')))throw Error('Missing Elsewhere. Run git submodule update --init --recursive first.')
  const {checkContent}=await import('./content-catalogue.mjs')
  checkContent()
  // The standalone packer can regenerate revision.js. A game build must
  // never silently repair a pinned or archived copy of the atlas.
  const {syncIdentity}=await import('../Elsewhere/tools/identity.mjs')
  syncIdentity(undefined,true)
  execFileSync(process.execPath,['Elsewhere/tools/build.mjs'],{cwd:root})
  const [worker,game,raster,tailor]=await Promise.all([
    bundle('src/worker.js',textPreview),bundle(lightingCheck?'tools/production/light-replay.js':'src/main.js',textPreview),
    bundle('src/textures-worker.js',textPreview),bundle('src/wardrobe/fit-worker.js',textPreview)])
  const original=read('Elsewhere/Elsewhere.html')
  const anchor='const defaultLayers = {'
  if(!original.includes(anchor))throw Error('Check the atlas viewport bridge against this version of Elsewhere')
  const link='new URLSearchParams(cameraHash.slice(1))'
  if(!original.includes(link))throw Error('Check the Elsewhere location reader')
  if(!original.includes('const url = shareViewLink('))throw Error('Check the Elsewhere view link integration')
  const atlas=original.replace(anchor,()=>read('src/atlas-bridge.js')+'\n'+anchor)
    .replace(link,'new URLSearchParams(cameraHash.slice(1) || window.frameElement?.dataset?.viewport || "")')
  const art={picture:'epic',title:'word',kit:'kit',field:'field',depot:'depot',armory:'armory',storage:'storage',pantry:'pantry',
    camp:'camp',aid:'aid',supply:'supply',market:'market',kitchen:'kitchen',keepsakes:'keepsakes',parcels:'parcels',sleeves:'sleeves',touring:'touring',motoring:'motoring',wildlife:'wildlife'}
  const uiImages=new Set(['dusk.webp','sky.webp',...Object.values(art).map(n=>n+'.webp')])
  const images=Object.fromEntries(readdirSync(resolve(root,'assets')).sort().filter(x=>x.endsWith('.webp')&&!uiImages.has(x)).map(n=>[n.slice(0,-5),'data:image/webp;base64,'+file('assets/'+n)]))
  const fonts=[['Anton','anton',400],['Barlow','barlow-condensed',500],['Barlow','barlow-condensed',600],['Barlow','barlow-condensed',700],['Mono','ibm-plex-mono',500],
    ['Slab','alfa-slab-one',400],['Bill','bebas-neue',400],['Type','special-elite',400]]
  const css=fonts.map(([family,name,weight])=>'@font-face{font-family:'+family+';font-weight:'+weight+';font-display:swap;src:url(data:font/woff2;base64,'+file('node_modules/@fontsource/'+name+'/files/'+name+'-latin-'+weight+'-normal.woff2')+') format("woff2")}').join('\n')+
    source('src/ui.css')+source('src/marquee.css')+source('src/inventory.css')+source('src/garage.css')+source('src/tapes.css')+source('src/motor-book.css')+source('src/boats/book.css')+source('src/wildlife.css')+source('src/postcards.css')+source('src/vitals.css')+
    source('src/wardrobe/studio.css')+source('src/accessibility.css')
  const licenses=noticeMarkup(distributionNotices('game'))
  const compare=process.argv.includes('--parts')||process.env.GITHUB_JOB==='candidate'
  const {rigs,townspeople,crowd,report,reference}=await packCharacters({retain:compare})
  const animals=Object.fromEntries(readdirSync(resolve(root,'assets/wildlife')).sort().filter(n=>n.endsWith('.bin'))
    .map(n=>[n.slice(0,-4),pack(readFileSync(resolve(root,'assets/wildlife/'+n)))]))
  const gear=Object.fromEntries(readdirSync(resolve(root,'assets/gear')).sort().filter(n=>n.endsWith('.glb'))
    .map(n=>[n.slice(0,-4),pack(readFileSync(resolve(root,'assets/gear/'+n)))]))
  const scenery=pack(readFileSync(resolve(root,'assets/scenery.glb')))
  const audio={index:JSON.parse(read('assets/audio/index.json')),action:file('assets/audio/action.mp3'),place:file('assets/audio/place.mp3'),
    engines:file('assets/audio/engines.mp3'),wildlife:file('assets/audio/wildlife.mp3'),
    calls:file('assets/audio/calls.mp3'),tapes:Array.from({length:9},(_,i)=>file('assets/audio/tapes/'+i+'.mp3'))}
  Object.assign(audio.index.cues,JSON.parse(read('assets/audio/engines.json')),JSON.parse(read('assets/audio/wildlife.json')),
    JSON.parse(read('assets/audio/calls.json')))
  const trips=Object.fromEntries(postcards.map(({id})=>[id,{
    picture:'data:image/webp;base64,'+file('assets/postcards/'+id+'.webp'),
    start:JSON.parse(read('assets/postcards/'+id+'.json'))
  }]))
  // Keep the large, mostly ASCII payloads out of the JavaScript parser.
  // Each independent block can stay one byte per character even if another
  // contains a mix of scripts (place names, credits and street signs).
  const menu=Object.fromEntries(Object.entries(art).map(([k,n])=>[k,file('assets/'+n+'.webp')]))
  const build=createHash('sha256').update(game).update(worker).update(raster).update(tailor).update(css).update(licenceStyle).update(licenses).update(atlas).update(report.sha256).digest('hex')
  const release=releaseInfo(build,textPreview?'language-preview':lightingCheck?'lighting':process.env.PREVIEW?'preview':'offline')
  const data={build,release,art:menu,trips,formations:formationCards(),buildings:venueCards(),images,rigs,townspeople,crowd,gear,animals,scenery,audio,raster,tailor,worker:pack(worker),atlas:pack(atlas)}
  if(textPreview)data.language=textPreview.language
  const blocks=Object.entries(data).map(([name,values])=>
    '<script type="application/json" data-payload="'+name+'">'+JSON.stringify(values).replaceAll('<','\\u003c')+'</script>'
  ).join('\n')
  // Split a platform mismatch by build input without logging the assets themselves.
  if(compare){
    const digest=value=>createHash('sha256').update(value).digest('hex')
    const parts={game,worker,raster,tailor,css,licenceStyle,licenses,atlas,characters:JSON.stringify(report)}
    for(const [name,value] of Object.entries(parts)){
      const buf=Buffer.from(value)
      console.log('Build input',name,buf.length,digest(buf))
      const sections=[]
      for(let i=0;i<buf.length;i+=8192)sections.push(digest(buf.subarray(i,i+8192)).slice(0,8))
      console.log('Build ranges',name,sections.join(' '))
    }
    for(const [i,c] of report.characters.entries())console.log('Character input',i,digest(JSON.stringify(c)))
    console.log('Crowd input',JSON.stringify(report.crowd))
    const sample=reference.slice()
    for(const limit of [0,1e-20,1e-16,1e-14,1e-12,1e-10,1e-9,1e-8,1e-7,1e-6,1e-5,1e-4,1e-3,.01,.1,1,10]){
      let changes=0
      for(let i=0;i<reference.length;i++){
        const v=reference[i]
        sample[i]=Math.abs(v)<=limit?0:v
        if(!Object.is(sample[i],v))changes++
      }
      console.log('Pose threshold',limit,changes,digest(sample))
    }
    for(const precision of [1e9,1e8,1e7,1e6,1e5]){
      for(let i=0;i<reference.length;i++)sample[i]=Math.round(reference[i]*precision)/precision||0
      console.log('Pose precision',precision,digest(sample))
    }
    for(const card of data.formations){
      const {model,walk,headingIn,spacing,runout,centre,camera}=card
      console.log('Formation input',model,JSON.stringify({walk,headingIn,spacing,runout,centre,camera}),digest(JSON.stringify(card)))
    }
    for(const line of blocks.split('\n')){
      const name=line.split('>',1)[0].split('"')[3]
      console.log('Payload',name,Buffer.byteLength(line),digest(line))
    }
  }
  const unpack='window.GAME_FILES={};for(const el of document.querySelectorAll("script[data-payload]")){GAME_FILES[el.dataset.payload]=JSON.parse(el.textContent);el.remove()}'
  const html=source('src/shell.html')
    .replace('/*STYLE*/',()=>css+licenceStyle).replace('<!--GAME_DATA-->',()=>blocks)
    .replace('/*GAME*/',()=>(unpack+game).replace(/<\/script/gi,t=>'<\\/'+t.slice(2)))
    .replace('<!--THIRD_PARTY-->',()=>'<template id="packaged-notices">'+licenses+'</template>')
  mkdirSync(resolve(root,'dist'),{recursive:true})
  if(textPreview){
    const target=resolve(root,'dist/Language preview.html')
    writeFileSync(target,html.replace('<html lang="en">','<html lang="en-XA">').replace('<title>','<title>Language QA · '))
    console.log('Built '+target+' · open with ?capture=off')
    return
  }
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
  if(!process.env.PREVIEW){
    writeFileSync(resolve(root,'dist/Start here.html'),playerGuide(release))
    recordArtifact(root,'game-manifest.json',release,html)
  }
  console.log('Built '+target+' · '+(Buffer.byteLength(html)/1048576).toFixed(2)+' MiB · inline WebGL game + atlas')
  if(!process.env.PREVIEW)await Promise.all([motorPool(),boatStudio(),wardrobe(),wardrobe(true)])
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))await compile({lightingCheck:process.argv.includes('--lighting-check')})
