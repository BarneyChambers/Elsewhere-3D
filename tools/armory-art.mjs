// Rebuild the one offline sheet with node tools/armory-art.mjs.
// These are drawings in the same ink and palette as clothing and food.
// The turntable and the models held in the world keep their own meshes.
import sharp from 'sharp'
import {fileURLToPath} from 'node:url'
import {readFileSync,writeFileSync} from 'node:fs'
import {inspectAsset} from './asset-formats.mjs'
import {weapons} from '../src/field-kit.js'
import {sidearms} from './armory/sidearms.mjs'
import {longArms} from './armory/long-arms.mjs'
import {tools} from './armory/tools.mjs'
import {field} from './armory/field.mjs'

const tile=112,side=14,edge=6,width=tile*side
const clear={r:0,g:0,b:0,alpha:0}
const file=fileURLToPath(new URL('../assets/armory.webp',import.meta.url))
const check=process.argv.includes('--check')
const drawings=new Map(),cells=[]
for(const catalogue of [sidearms,longArms,tools,field]){
  for(const [number,svg] of Object.entries(catalogue)){
    const id='fw'+number.padStart(3,'0')
    if(!Object.hasOwn(weapons,id)||+number<1||+number>side*side)throw Error('Unknown tile '+id)
    if(drawings.has(id))throw Error('Repeated tile '+id)
    if(!svg||/undefined|NaN|Infinity|<image|<text/.test(svg))throw Error('Invalid drawing '+id)
    drawings.set(id,svg)
  }
}
for(const id of Object.keys(weapons)){
  const svg=drawings.get(id)
  if(!svg)throw Error('Missing inventory art for '+id)
  const slot=Number(id.slice(2))-1
  // Overscan avoids clipping the tips of long diagonals. Keep the same
  // transparent safety border on all 190 cells when the sheet is scaled.
  const ink=await sharp(Buffer.from(svg),{density:216}).trim({threshold:1}).png().toBuffer()
  const input=await sharp(ink).resize(tile-edge*2,tile-edge*2,{fit:'contain',background:clear}).png().toBuffer()
  cells.push({input,left:slot%side*tile+edge,top:Math.floor(slot/side)*tile+edge})
}
const picture=sharp({create:{width,height:width,channels:4,background:clear}}).composite(cells)
  .webp({quality:89,alphaQuality:94,effort:6,smartSubsample:true})
const built=await picture.toBuffer()
inspectAsset('assets/armory.webp',built)
if(check){
  if(!readFileSync(file).equals(built))throw Error('Rebuild the field kit drawings with node tools/armory-art.mjs')
  console.log('Matched '+cells.length+' field kit drawings')
}else{
  writeFileSync(file,built)
  console.log('Painted '+cells.length+' inventory icons · '+Math.round(built.length/1024)+' KiB')
}
