import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {resolve,dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
import {build} from 'esbuild'
import sharp from 'sharp'
import {createServer} from 'node:http'
import {catalogue,outfitRows} from './production/catalogue.mjs'
import {items} from '../src/items.js'
import {writeWiki} from './wiki.mjs'

const root=fileURLToPath(new URL('../',import.meta.url))
const read=path=>readFileSync(resolve(root,path),'utf8').replaceAll('\r\n','\n')
const rows=JSON.parse(read('docs/Production-backlog.json'))
const features=JSON.parse(read('docs/Features.json'))
const changes=JSON.parse(read('tools/production/changes.json'))
const sample=JSON.parse(read('docs/Interior-current.json'))
const draft=JSON.parse(read('docs/Zombie-outfits.json'))
const wardrobe={track:draft.track,weights:draft.weights,rareEvery:draft.rareEvery,outfits:outfitRows(draft,items)}
const audit=catalogue(rows)
for(const id of Object.keys(changes))if(!audit.index.has(id))throw Error('Unknown item '+id)
const {outputFiles:[script]}=await build({
  absWorkingDir:root,entryPoints:['tools/production/review.js'],write:false,bundle:true,
  format:'iife',minify:true,charset:'utf8',target:'es2021',legalComments:'none'
})
const body=read('tools/production/index.html')
const block=data=>JSON.stringify(data).replaceAll('<','\\u003c')
const art=async(name,width)=>'data:image/webp;base64,'+(await sharp(resolve(root,'assets/'+name+'.webp')).resize({width}).webp({quality:86}).toBuffer()).toString('base64')
const fonts=[['Bill','bebas-neue',400],['Condensed','barlow-condensed',600],['Type','ibm-plex-mono',500]]
const styles=fonts.map(([family,name,weight])=>{
  const dir='node_modules/@fontsource/'+name+'/'
  const data=readFileSync(resolve(root,dir+'files/'+name+'-latin-'+weight+'-normal.woff2')).toString('base64')
  return '@font-face{font-family:'+family+';font-weight:'+weight+';font-display:swap;src:url(data:font/woff2;base64,'+data+') format("woff2")}'
}).join('\n')
const licenses=fonts.map(([,n])=>read('node_modules/@fontsource/'+n+'/LICENSE')).join('\n')
const html=body.replace('REPORT_CSS',()=>styles+'\n'+read('tools/production/review.css'))
  .replace('COVER_IMG',await art('epic',1120)).replace('GAME_LOGO',await art('word',368))
  .replace('REPORT_DATA',()=>block({rows,changes,sample,wardrobe,features})).replace('REPORT_SCRIPT',()=>script.text)
  .replace('LICENSES',()=>licenses.replaceAll('--','- -'))
const out=resolve(root,process.argv.slice(2).find(x=>!x.startsWith('--'))||'dist/Elsewhere 3D - Production Review.html')
mkdirSync(dirname(out),{recursive:true})
writeFileSync(out,html)
await writeWiki()
console.log(rows.length+' records · '+audit.categories.size+' categories · '+Object.keys(changes).length+' follow-ups · '+features.length+' features · '+out)
if(process.argv.includes('--serve')){
  const port=Number(process.env.PORT||4175)
  createServer((req,res)=>{
    if(req.url!=='/')return res.writeHead(404).end()
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'})
    res.end(readFileSync(out))
  }).listen(port,'127.0.0.1',()=>console.log('Review at http://127.0.0.1:'+port+'/'))
}
