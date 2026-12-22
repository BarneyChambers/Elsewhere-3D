// Inspect the *delivered* drawing for each ID. Render the encoded URLs
// as well as the packed WebP cells. Distinct markup can have identical
// pixels when a stroke is hidden, out of bounds or forgotten.
import {strict as assert} from 'node:assert'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import sharp from 'sharp'
import {items} from '../src/items.js'
import {stamp} from '../src/inventory-art.js'

const sheet=readFileSync(new URL('../assets/armory.webp',import.meta.url))
const swatch=await sharp(sheet).ensureAlpha().raw().toBuffer({resolveWithObject:true})
const {width,height}=swatch.info
assert.equal(width,height)
const seen=new Map(),counts={},cards=[],edge=[]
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
  cards.push(`<figure data-group="${escape(group)}">${art}<figcaption>${escape(name)}<small>${escape(id)}</small></figcaption></figure>`)
}
const summary={items:seen.size,vectors,packed:seen.size-vectors,counts,smallest:{id:finest,pixels:smallest},touchingEdge:edge}
if(process.argv.includes('--json'))console.log(JSON.stringify(summary))
else console.log(`${seen.size} distinct drawings at 32px · ${vectors} inline · ${summary.packed} on the field kit sheet · narrowest is ${finest} at ${smallest} pixels · ${edge.length} touch the edge`)

if(process.argv.includes('--gallery')){
  const dir=new URL('../dist/',import.meta.url)
  mkdirSync(dir,{recursive:true})
  const to=new URL('Item art.html',dir)
  writeFileSync(to,`<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Elsewhere 3D · Inventory art</title>
<style>
:root{color-scheme:dark;--armory:url(data:image/webp;base64,${sheet.toString('base64')});--size:64px}
body{background:#20292d;color:#fff2cf;font:15px system-ui;margin:0}
header{padding:13px;position:sticky;top:0;background:#132025;display:flex;align-items:center;gap:8px;flex-wrap:wrap}
h1{font:700 17px system-ui;margin:0 12px 0 0}input,select,button{padding:7px 9px;font:inherit}
main{display:grid;gap:1px;grid-template-columns:repeat(auto-fill,minmax(max(122px,calc(var(--size) + 20px)),1fr))}
figure{background:#2c383d;padding:12px 6px;text-align:center;margin:0;overflow-wrap:anywhere}
.light figure{background:#e4dcc1;color:#27221c}i{display:block;width:var(--size);height:var(--size);margin:0 auto 8px;background-repeat:no-repeat}
small{display:block;font:12px monospace;opacity:.75;margin-top:4px}output{font-variant-numeric:tabular-nums}
</style>
<header><h1>Elsewhere 3D · Inventory art</h1>
<input type="search" aria-label="Search by name or ID" placeholder="Search by name or ID">
<select aria-label="Group" id="group"><option value="">All groups</option>${Object.keys(counts).map(g=>'<option>'+escape(g)+'</option>').join('')}</select>
<select aria-label="Size" id="size"><option>24px</option><option>32px</option><option selected>64px</option><option>96px</option><option>144px</option></select>
<button aria-pressed="false">Light background</button><output aria-live="polite">${cards.length} items</output></header>
<main>${cards.join('')}</main>
<script>
const group=document.querySelector('#group'),search=document.querySelector('input'),light=document.querySelector('button')
function update(){
  let found=0
  for(const card of document.querySelectorAll('figure')){
    card.hidden=(group.value&&card.dataset.group!==group.value)||!card.textContent.toLowerCase().includes(search.value.toLowerCase().trim())
    if(!card.hidden)found++
  }
  document.querySelector('output').value=found+(found===1?' item':' items')
}
group.onchange=search.oninput=update
document.querySelector('#size').onchange=e=>document.documentElement.style.setProperty('--size',e.target.value)
light.onclick=()=>light.setAttribute('aria-pressed',String(document.body.classList.toggle('light')))
</script></html>`)
  if(!process.argv.includes('--json'))console.log(fileURLToPath(to))
}
