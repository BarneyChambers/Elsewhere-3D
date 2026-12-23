// Inspect the *delivered* drawing for each ID. Render the encoded URLs
// as well as the packed WebP cells. Distinct markup can have identical
// pixels when a stroke is hidden, out of bounds or forgotten.
import {strict as assert} from 'node:assert'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import sharp from 'sharp'
import {items} from '../src/items.js'
import {stamp,packStamp} from '../src/inventory-art.js'
import {inventoryGear} from '../src/wardrobe/ratings.js'
import {dyes,transfers} from '../src/wardrobe/dyestuff.js'
import {packTile,closestDrawings} from './item-pairs.mjs'

const sheet=readFileSync(new URL('../assets/armory.webp',import.meta.url))
const swatch=await sharp(sheet).ensureAlpha().raw().toBuffer({resolveWithObject:true})
const {width,height}=swatch.info
assert.equal(width,height)
const seen=new Map(),counts={},cards=[],edge=[],tiles=[]
let smallest=Infinity,finest='',vectors=0
function escape(value){
  return String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
}
for(const {id,name,group} of Object.values(items)){
  const art=stamp(id)
  const encoded=art.match(/url\(data:image\/svg\+xml,([^)]+)\)/)
  let drawing
  if(encoded){
    vectors++
    const svg=decodeURIComponent(encoded[1])
    drawing=sharp(Buffer.from(svg),{density:288})
  }else{
    const match=art.match(/var\(--armory\);background-size:(\d+)%;background-position:([\d.]+)% ([\d.]+)%/)
    assert.ok(match,id+' needs an illustration')
    const size=width*100/Number(match[1])
    assert.ok(Number.isInteger(size))
    const from=value=>Math.round((width-size)*value/100)
    drawing=sharp(swatch.data,{raw:{width,height,channels:4}}).extract({left:from(match[2]),top:from(match[3]),width:size,height:size})
  }
  const pixels=await drawing.resize(32,32).ensureAlpha().raw().toBuffer()
  tiles.push(packTile(id,pixels))
  const fingerprint=pixels.toString('base64')
  assert.ok(!seen.has(fingerprint),id+' looks identical to '+seen.get(fingerprint))
  seen.set(fingerprint,id)
  let visible=0,border=0
  for(let i=0;i<1024;i++)if(pixels[4*i+3]>120){
    visible++
    if(i<32||i>=992||i%32===0||i%32===31)border++
  }
  assert.ok(visible>=75,id+' is too small at 32px')
  assert.ok(border<12,id+' is clipped at the edge of its cell')
  if(border)edge.push(id)
  if(visible<smallest){smallest=visible;finest=id}
  counts[group]=(counts[group]??0)+1
  cards.push(`<figure data-id="${escape(id)}" data-group="${escape(group)}">${art}<figcaption>${escape(name)}<small>${escape(id)}</small></figcaption></figure>`)
}
const comparison=[]
function measure(label,list){
  const closest=closestDrawings(list)
  const {first,second,difference}=closest[0]
  assert.ok(difference>0,label+' hides the difference between '+first+' and '+second)
  comparison.push({label,pairs:list.length*(list.length-1)/2,closest})
}
measure('Original colours',tiles)
const swatches=[['Lamp black',dyes.sootDye[1]],['Cream',0xeadbb7]]
const extensive=process.argv.includes('--fabrics')
if(extensive)for(const [name,colour] of Object.values(dyes))if(colour!==dyes.sootDye[1])swatches.push([name,colour])
const fabrics=Object.keys(inventoryGear),samples=new Map()
for(const [label,color] of swatches){
  const patterns=extensive&&label!=='Cream'?['plain',...Object.values(transfers).map(a=>a[1])]:['plain']
  for(const pattern of patterns){
    const samplesForColour=[],list=[]
    for(const id of fabrics){
      const art=packStamp({},id,null,null,{color,pattern})
      const svg=decodeURIComponent(art.match(/url\(data:image\/svg\+xml,([^)]+)\)/)[1])
      const pixels=await sharp(Buffer.from(svg),{density:288}).resize(32,32).ensureAlpha().raw().toBuffer()
      list.push(packTile(id,pixels))
      if(pattern==='plain'&&samples.size<2)samplesForColour.push(art)
    }
    if(samplesForColour.length)samples.set(label,samplesForColour)
    measure(label+(pattern==='plain'?'':' · '+pattern),list)
  }
}
const summary={comparison,items:seen.size,vectors,packed:seen.size-vectors,counts,smallest:{id:finest,pixels:smallest},touchingEdge:edge}
if(process.argv.includes('--json'))console.log(JSON.stringify(summary))
else console.log(`${seen.size} distinct drawings at 32px · ${vectors} inline · ${summary.packed} on the field kit sheet · narrowest is ${finest} at ${smallest} pixels · ${edge.length} touch the edge`)

if(!process.argv.includes('--json')){
  const pairs=comparison.reduce((sum,row)=>sum+row.pairs,0)
  console.log(comparison.length+' colour and print settings · '+pairs+' pairs compared')
  for(const {label,closest} of comparison.slice(0,extensive?1:3)){
    const pair=closest[0]
    console.log(label+' · closest at 32px · '+pair.first+' and '+pair.second+' · '+pair.difference)
  }
}
if(process.argv.includes('--gallery')){
  const dir=new URL('../dist/',import.meta.url)
  mkdirSync(dir,{recursive:true})
  const to=new URL('Item art.html',dir)
  writeFileSync(to,`<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Elsewhere 3D · Inventory art</title>
<style>
*{box-sizing:border-box}input,select,button{max-width:100%}
:root{color-scheme:dark;--armory:url(data:image/webp;base64,${sheet.toString('base64')});--size:64px}
body{background:#20292d;color:#fff2cf;font:15px system-ui;margin:0}
header{padding:13px;position:sticky;top:0;z-index:1;background:#132025;display:flex;align-items:center;gap:8px;flex-wrap:wrap}
h1{font:700 17px system-ui;margin:0 12px 0 0}input,select,button{padding:7px 9px;font:inherit}
details{margin:10px 14px}summary{cursor:pointer;color:#e7bf83}details p{color:#d1d9d5;line-height:1.5;max-width:70ch}
#pairs{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(220px,100%),1fr));gap:8px}
article{display:flex;border-radius:6px;background:#132b34;overflow:hidden;align-items:stretch}
article span{padding:14px 6px 10px;width:50%;font-size:14px;text-align:center;overflow-wrap:anywhere}
article span+span{border-left:1px solid #ffffff21}
article i{width:32px;height:32px}
.light article{background:#e4dcc1;color:#27221c}
@media(max-height:550px){header{position:static}}
main{display:grid;gap:1px;grid-template-columns:repeat(auto-fill,minmax(max(122px,calc(var(--size) + 20px)),1fr))}
figure{background:#2c383d;padding:12px 6px;text-align:center;margin:0;overflow-wrap:anywhere}
.light figure{background:#e4dcc1;color:#27221c}i{display:block;width:var(--size);height:var(--size);margin:0 auto 8px;background-repeat:no-repeat}
small{display:block;font:12px monospace;opacity:.75;margin-top:4px}output{font-variant-numeric:tabular-nums}
</style>
<header><h1>Elsewhere 3D · Inventory art</h1>
<input type="search" aria-label="Search by name or ID" placeholder="Search by name or ID">
<select aria-label="Group" id="group"><option value="">All groups</option>${Object.keys(counts).map(g=>'<option>'+escape(g)+'</option>').join('')}</select>
<select aria-label="Compare cuts in one colour" id="fabric"><option value="">Original colours</option>
${[...samples.keys()].map(s=>'<option value="'+escape(s)+'">All cuts · '+escape(s)+'</option>').join('')}</select>
<select aria-label="Size" id="size"><option>24px</option><option>32px</option><option selected>64px</option><option>96px</option><option>144px</option></select>
<button aria-pressed="false">Light background</button><output aria-live="polite">${cards.length} items</output></header>
<details><summary>Compare the eight closest pairs at 32 px</summary>
<p>These pairs have the smallest average colour difference on a dark pack cell. Pick one colour for all cuts to check their silhouettes. Groups and search apply to the catalogue below.</p>
<div id="pairs"></div></details>
<main>${cards.join('')}</main>
<script>
const group=document.querySelector('#group'),search=document.querySelector('input'),light=document.querySelector('button')
const cuts=${JSON.stringify(fabrics)},examples=${JSON.stringify(Object.fromEntries(samples))}
const nearby=${JSON.stringify(Object.fromEntries(comparison.filter(r=>samples.has(r.label)||r.label==='Original colours').map(r=>[r.label,r.closest])))}
const fabric=document.querySelector('#fabric'),pairs=document.querySelector('#pairs')
const catalogue=new Map([...document.querySelectorAll('figure')].map(card=>[card.dataset.id,card]))
const initial=cuts.map(id=>catalogue.get(id).querySelector('i').outerHTML)
function drawPairs(){
  pairs.replaceChildren()
  for(const row of nearby[fabric.value||'Original colours']){
    const pair=document.createElement('article')
    for(const id of [row.first,row.second]){
      const source=catalogue.get(id),item=document.createElement('span')
      item.append(source.querySelector('i').cloneNode(),source.querySelector('figcaption').firstChild.textContent)
      pair.append(item)
    }
    pairs.append(pair)
  }
}
function update(){
  let found=0
  const term=search.value.toLowerCase().trim()
  for(const [key,card] of catalogue){
    card.hidden=(fabric.value?!cuts.includes(key):group.value&&card.dataset.group!==group.value)||!card.textContent.toLowerCase().includes(term)
    if(!card.hidden)found++
  }
  document.querySelector('output').value=found+(found===1?' item':' items')
}
fabric.onchange=()=>{
  const art=examples[fabric.value]||initial
  group.disabled=!!fabric.value
  cuts.forEach((id,i)=>{catalogue.get(id).querySelector('i').outerHTML=art[i]})
  drawPairs()
  update()
}
drawPairs()
group.onchange=search.oninput=update
document.querySelector('#size').onchange=e=>document.documentElement.style.setProperty('--size',e.target.value)
light.onclick=()=>light.setAttribute('aria-pressed',String(document.body.classList.toggle('light')))
</script></html>`)
  if(!process.argv.includes('--json'))console.log(fileURLToPath(to))
}
