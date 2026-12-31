// The same exact installed texts are used for the builds and for the
// independent release check. Keep all package names here, with versions
// from the frozen installation. No external links are needed to read them.
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {atlasNotices,noticeMarkup,verifyNotices} from '../Elsewhere/tools/notices.mjs'

const root=join(import.meta.dirname,'..')
const read=file=>readFileSync(join(root,file),'utf8').replace(/\r\n/g,'\n')
const base=['three','@fontsource/anton','@fontsource/barlow-condensed','@fontsource/ibm-plex-mono']
const extra=['earcut','@fontsource/alfa-slab-one','@fontsource/bebas-neue','@fontsource/special-elite']
const characters='Character models by Grab3D. Motion from the Quaternius Universal Animation Libraries and Kay Lousberg’s KayKit Character Animations.'

export function distributionNotices(product){
  const modules=product==='game'?[...base,...extra]:base
  const entries=modules.map(id=>{
    const path='node_modules/'+id+'/'
    return [id+' '+JSON.parse(read(path+'package.json')).version,read(path+'LICENSE')]
  })
  if(product!=='boats')entries.push(['Characters and motion',characters])
  if(product==='game'||product==='wardrobe')
    entries.push(['Humanoit character creation',read('src/human/humanoit/LICENSE')])
  if(product==='game'){
    entries.push(['fflate 0.8.2',read('src/human/humanoit/fflate.LICENSE')])
    entries.push(['Procedural characters','MakeHuman team · HM08 mesh, rig, weights and morph targets. CC0 1.0 Universal. Source and revisions in docs/Human-engine.md and docs/Human-core.json.'])
    entries.push(['Sound and music',read('assets/audio/credits.txt')],...atlasNotices(join(root,'Elsewhere')))
  }
  return entries
}

export function studioNotices(product){
  return '<dialog id="studio-notices" aria-labelledby="licence-title"><form method="dialog"><button autofocus>Close</button></form>'+
    '<h2 id="licence-title">Credits and licences</h2>'+noticeMarkup(distributionNotices(product))+'</dialog>'
}

export const licenceStyle='.licences pre{display:block;user-select:text;white-space:pre-wrap;overflow-wrap:anywhere;max-height:45vh;overflow:auto;font:13px/1.5 monospace;margin:10px 0}.licences summary{cursor:pointer;padding:8px 0}#studio-notices{max-width:min(720px,92vw);max-height:90vh;overflow:auto}#studio-notices form{float:right}'

const payloads='build release art trips formations buildings districts images rigs townspeople crowd human gear animals scenery audio raster tailor worker atlas'.split(' ')
const allowed=new Set('capture profile visit postcard survival formation motor motorSeed boat benchmark interior'.split(' '))

export function checkEntrypoints(source,links){
  // The siege seed needs strict, single-pass decoding. A direct params.get
  // would replace malformed UTF-8 before the link reader could reject it.
  if(!/import\s*\{[^}]*\breadSiege\b[^}]*\}\s*from\s*['"]\.\/location\.js['"]/.test(source)||
    !/\breadSiege\(\s*location\.search\s*\)/.test(source)||
    !/export function readSiege\(search\)\s*\{[^]*?decodeURIComponent\(name\)\s*!==\s*['"]siege['"]/.test(links))
    throw Error('Stale launch control siege')
  const seen=new Set()
  for(const match of source.matchAll(/\bparams\.(?:get|has)\(([^)]*)\)/g)){
    const key=/^['"](\w+)['"]$/.exec(match[1])?.[1]
    if(!allowed.has(key))throw Error('Unreviewed launch parameter '+match[1])
    seen.add(key)
  }
  for(const key of allowed)if(!seen.has(key))throw Error('Stale launch control '+key)
}

export function checkBundle(html){
  const scripts=[...html.matchAll(/<script\b[^>]*>/gi)].map(m=>m[0])
  const expected=payloads.map(name=>'<script type="application/json" data-payload="'+name+'">')
  expected.push('<script>')
  if(scripts.length!==expected.length||scripts.some((s,i)=>s!==expected[i]))
    throw Error('Unexpected executable or data block in game')
  for(const marker of ['light-report','sourceMappingURL=','__playwright','__coverage__','debugger;'])
    if(html.includes(marker))throw Error('Development marker in game: '+marker)
  for(const [name] of html.matchAll(/\bwindow\.__\w+/g))if(name!=='window.__THREE__')
    throw Error('Unreviewed development global '+name)
}

export function verifyDistribution(){
  checkEntrypoints(read('src/main.js'),read('src/location.js'))
  for(const [product,file] of [['game','Elsewhere 3D'],['motors','Motor Pool'],['boats','Boat Yard'],['wardrobe','Wardrobe']]){
    const html=readFileSync(join(root,'dist',file+'.html'))
    verifyNotices(html,distributionNotices(product))
    if(product==='game')checkBundle(html.toString('utf8'))
    const required=product==='game'?['id="packaged-notices"','id="noticeList"']:['id="studio-notices"','id="show-notices"']
    for(const id of required)if(!html.includes(id))throw Error(file+' has no reader for '+id)
  }
}
