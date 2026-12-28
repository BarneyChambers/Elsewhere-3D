import {readFile,writeFile} from 'node:fs/promises'
import {createRequire} from 'node:module'
import {pathToFileURL} from 'node:url'
import sharp from 'sharp'
import {launchReview} from '../../Elsewhere/tools/check.cjs'
import {thumbnailTiles,tileColumns,tileSize} from '../../src/human/thumbnails.js'
import {buildInspector} from './inspect.mjs'
import {openInspector} from './inspect-review.mjs'

const destination=new URL('../../assets/human/thumbnails.webp',import.meta.url)
const side=tileColumns*tileSize
const budget=160*1024

export async function verifyThumbnails(image){
  if(image.length>budget)throw Error('Oversized human thumbnail sheet')
  const {width,height,format}=await sharp(image).metadata()
  if(width!==side||height!==side||format!=='webp')throw Error('Invalid human thumbnail sheet')
  const pixels=await sharp(image).removeAlpha().raw().toBuffer()
  for(const [i,tile] of thumbnailTiles.entries()){
    const ox=(i%tileColumns)*tileSize,oy=Math.floor(i/tileColumns)*tileSize
    let foreground=0
    for(let y=oy;y<oy+tileSize;y++)for(let x=ox;x<ox+tileSize;x++){
      const k=(y*side+x)*3
      if(Math.abs(pixels[k]-35)+Math.abs(pixels[k+1]-67)+Math.abs(pixels[k+2]-74)>32)foreground++
    }
    if(foreground<tileSize*tileSize*.025)throw Error('Empty thumbnail '+tile.group+'/'+tile.id)
  }
  return {width,height,tiles:thumbnailTiles.length,bytes:image.length}
}

export async function renderThumbnails(browser){
  const context=await browser.newContext({offline:true,serviceWorkers:'block',viewport:{width:1280,height:800}})
  const report={errors:[],network:[]}
  try{
    const page=await openInspector(context,report)
    const png=Buffer.from(await page.evaluate(()=>window.humanInspector.thumbnails()),'base64')
    if(report.errors.length||report.network.length)throw Error(JSON.stringify(report))
    const base=sharp(png).resize(side,side,{kernel:'lanczos3'}).removeAlpha()
    for(const quality of [90,85,80,75,70,65]){
      const output=await base.clone().webp({quality,smartSubsample:true,effort:5}).toBuffer()
      if(output.length>budget)continue
      const info=await verifyThumbnails(output)
      await writeFile(destination,output)
      return {...info,quality}
    }
    throw Error('Thumbnail sheet exceeds the WebP budget')
  }finally{await context.close()}
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  if(process.argv.includes('--check'))console.log(await verifyThumbnails(await readFile(destination)))
  else{
    await buildInspector()
    const {chromium}=createRequire(import.meta.url)('playwright')
    const browser=await launchReview(chromium,{channel:process.env.ELSEWHERE_BROWSER||'chrome',headless:true})
    try{console.log(await renderThumbnails(browser))}
    finally{await browser.close()}
  }
}
