import {bundle} from './build.mjs'
import {licenceStyle,studioNotices} from './distribution.mjs'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {contentCatalogue,checkContent} from './content-catalogue.mjs'

const root=new URL('../',import.meta.url)
const read=name=>readFileSync(new URL(name,root),'utf8')
export async function stockStudio(report=null){
  const data=contentCatalogue()
  checkContent(data)
  const fonts=[['Display','anton',400],['Body','barlow-condensed',500],['Body','barlow-condensed',600],['Numbers','ibm-plex-mono',500]]
  const css=fonts.map(([family,name,weight])=>{
    const file='node_modules/@fontsource/'+name+'/files/'+name+'-latin-'+weight+'-normal.woff2'
    const bytes=readFileSync(new URL(file,root)).toString('base64')
    return `@font-face{font-family:${family};font-weight:${weight};font-display:swap;src:url(data:font/woff2;base64,${bytes}) format("woff2")}`
  }).join('\n')
  const sheet=readFileSync(new URL('assets/armory.webp',root)).toString('base64')
  const art=':root{--armory:url(data:image/webp;base64,'+sheet+')}'
  const js=await bundle('tools/stock-studio/view.js')
  return read('tools/stock-studio/index.html')
    .replace('/*CSS*/',()=>css+art+read('tools/stock-studio/screen.css')+licenceStyle)
    .replace('<!--NOTICES-->',()=>studioNotices('game'))
    .replace('<!--PATHS-->',()=>JSON.stringify(report).replaceAll('<','\\u003c'))
    .replace('<!--CATALOGUE-->',()=>JSON.stringify(data).replaceAll('<','\\u003c'))
    .replace('/*APP*/',()=>js.replace(/<\/script/gi,'<\\/script'))
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const html=await stockStudio()
  mkdirSync(new URL('dist/',root),{recursive:true})
  writeFileSync(new URL('dist/Loot tables.html',root),html)
  console.log('Built dist/Loot tables.html')
}
