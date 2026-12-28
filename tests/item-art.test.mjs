import test from 'node:test'
import assert from 'node:assert/strict'
import {stamp,packStamp} from '../src/inventory-art.js'
import {items} from '../src/items.js'
import {weapons} from '../src/field-kit.js'
import {garments,patterns} from '../src/wardrobe/catalogue.js'
import {inventoryGear} from '../src/wardrobe/ratings.js'
import {foodArt} from '../src/item-art/provisions.js'
import {essentialArt} from '../src/item-art/essentials.js'
import {findArt} from '../src/item-art/finds.js'
import {icon} from '../src/icons.js'
import {sidearms} from '../tools/armory/sidearms.mjs'
import {longArms} from '../tools/armory/long-arms.mjs'
import {tools} from '../tools/armory/tools.mjs'
import {field} from '../tools/armory/field.mjs'

function local(art,id){
  assert.ok(art.startsWith('<i aria-hidden="true" class="painted"'),id)
  const encoded=art.match(/url\(data:image\/svg\+xml,([^)]+)\)/)?.[1]
  assert.ok(encoded,id)
  assert.doesNotMatch(encoded,/[\s()"']/)
  return localSvg(decodeURIComponent(encoded),id)
}
function localSvg(svg,id){
  assert.match(svg,/^<svg [^>]+>.*<\/svg>$/)
  assert.doesNotMatch(svg,/<(?:image|script|foreignObject|style)\b|\bon\w+=|NaN|undefined|null|href="(?!#)|url\((?!#)/i,id)
  const refs=[...svg.matchAll(/\bid="(\w+)"/g)].map(m=>m[1])
  assert.equal(new Set(refs).size,refs.length,id)
  for(const ref of svg.matchAll(/(?:href="|url\()#(\w+)/g))assert.ok(refs.includes(ref[1]),id+' / '+ref[1])
  return svg
}

test('every item has a distinct drawing with local colours, masks and no icon fallback',()=>{
  const unique=new Map()
  for(const id of Object.keys(items)){
    const art=stamp(id)
    assert.equal(stamp(id,'drop'),art,id)
    if(weapons[id]){
      assert.ok(art.startsWith('<i aria-hidden="true" class="painted"'),id)
      assert.match(art,/var\(--armory\)/,id)
    }else local(art,id)
    assert.ok(!unique.has(art),id+' duplicates '+unique.get(art))
    unique.set(art,id)
  }
  assert.equal(unique.size,Object.keys(items).length)
  assert.equal(stamp('retired','drop'),icon('drop'))
  for(const table of [foodArt,essentialArt,findArt]){
    for(const id of Object.keys(table))assert.ok(items[id]||['key','torch','story','map','car','timetable','clock'].includes(id),id)
  }
})

test('the stored colour, cut and named bag badge survive every drawing path',()=>{
  const g={fabrics:{}}
  for(const [id,cut] of Object.entries(inventoryGear)){
    g.fabrics[id]=garments[cut]
    assert.equal(packStamp(g,id),stamp(id),id)
    g.fabrics[id]={color:garments[cut].color^0xffffff,pattern:garments[cut].pattern}
    assert.notEqual(packStamp(g,id),stamp(id),id)
    local(packStamp(g,id),id)
    g.fabrics[id]=garments[cut]
    assert.equal(packStamp(g,id),stamp(id),id)
  }
  for(const rack of [['routezero','postbag'],['flightbag','satchel'],['skylark','found_slingBag']]){
    for(const id of rack){
      assert.ok(inventoryGear[id],id)
      g.fabrics[id]={color:0x884466,pattern:'check'}
    }
    assert.equal(new Set(rack.map(id=>packStamp(g,id))).size,rack.length)
  }
})

test('every field kit drawing uses the same ink and is packed at its permanent number',()=>{
  const ids=new Set(),images=new Set()
  const example=local(stamp('apple'),'apple')
  for(const group of [sidearms,longArms,tools,field])for(const [n,svg] of Object.entries(group)){
    const id='fw'+n.padStart(3,'0')
    assert.ok(Object.hasOwn(weapons,id),id)
    assert.ok(!ids.has(id)&&!images.has(svg),id)
    ids.add(id)
    images.add(svg)
    localSvg(svg,id)
    for(const tint of ['#ffeac1','#2c241f','#fff2c4'])assert.ok(svg.includes(tint)&&example.includes(tint),id)
    const match=stamp(id).match(/background-size:1400%;background-position:([\d.]+)% ([\d.]+)%/)
    assert.ok(match,id)
    const col=Math.round(Number(match[1])*13/100),row=Math.round(Number(match[2])*13/100)
    assert.equal(1+col+row*14,Number(n),id)
  }
  assert.deepEqual(ids,new Set(Object.keys(weapons)))
})

test('all wardrobe prints can be told apart on the same jacket',()=>{
  const drawn=patterns.map(pattern=>local(packStamp({fabrics:{jacket:{color:0x776d5c,pattern}}},'jacket'),pattern))
  assert.equal(new Set(drawn).size,patterns.length)
})
