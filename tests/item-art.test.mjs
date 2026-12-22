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

function local(art,id){
  assert.ok(art.startsWith('<i aria-hidden="true" class="painted"'),id)
  const encoded=art.match(/url\(data:image\/svg\+xml,([^)]+)\)/)?.[1]
  assert.ok(encoded,id)
  assert.doesNotMatch(encoded,/[\s()"']/)
  const svg=decodeURIComponent(encoded)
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
    if(weapons[id])assert.match(art,/var\(--armory\)/,id)
    else local(art,id)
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

test('all wardrobe prints can be told apart on the same jacket',()=>{
  const drawn=patterns.map(pattern=>local(packStamp({fabrics:{jacket:{color:0x776d5c,pattern}}},'jacket'),pattern))
  assert.equal(new Set(drawn).size,patterns.length)
})
