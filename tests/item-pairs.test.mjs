import test from 'node:test'
import assert from 'node:assert/strict'
import {closestDrawings,packTile} from '../tools/item-pairs.mjs'
import {inventoryGear} from '../src/wardrobe/ratings.js'
import {trimArt} from '../src/wardrobe/trim-art.js'
import {packStamp} from '../src/inventory-art.js'
import {dyes,transfers} from '../src/wardrobe/dyestuff.js'

function single(id,grey,hidden=0,n=1){
  const rgba=new Uint8Array(4096)
  for(let i=0;i<n;i++)rgba.fill(grey,4*i,4*i+3).set([255],4*i+3)
  rgba[4092]=hidden
  return packTile(id,rgba)
}

test('transparent colour cannot distinguish items and scale follows the drawn area',()=>{
  const [a,b,c]=[single('first',87),single('hidden',87,231),single('lighter',98)]
  assert.deepEqual(closestDrawings([a,b,c],2),[
    {first:'first',second:'hidden',difference:0},
    {first:'first',second:'lighter',difference:11}
  ])
  assert.equal(closestDrawings([single('a',87,0,930),single('b',98,0,930)])[0].difference,11)
  assert.throws(()=>packTile('missing',new Uint8Array(4096)),/Empty/)
  assert.throws(()=>packTile('wrong',new Uint8Array(4095)),/32px/)
})

test('the shortest comparisons are stable when a closer pair arrives late',()=>{
  const tiles=[2,220,182,32,4,187,3].map(n=>single(String(n),n))
  assert.deepEqual(closestDrawings(tiles,3),closestDrawings(tiles,99).slice(0,3))
  assert.deepEqual(closestDrawings(tiles,3).map(row=>row.difference),[1,1,2])
})

test('every cut has distinct art even when every garment is dyed and printed alike',()=>{
  const cuts=new Set(Object.values(inventoryGear))
  for(const key of Object.keys(trimArt))assert(cuts.has(key),key)
  const checked=[{color:dyes.sootDye[1],pattern:'plain'},{color:0xeadbb7,pattern:'plain'},
    ...Object.values(transfers).map(([,pattern])=>({color:dyes.indigoDye[1],pattern}))]
  for(const example of checked){
    const seen=new Map()
    for(const id of Object.keys(inventoryGear)){
      const drawing=packStamp({},id,null,null,example)
      assert(!seen.has(drawing),id+' and '+seen.get(drawing)+' match in '+example.pattern)
      seen.set(drawing,id)
    }
  }
})
