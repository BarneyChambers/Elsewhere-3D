import {after,test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Texture,BufferGeometry,BufferAttribute} from 'three'
import {generateAppearance} from '../Elsewhere/characters/appearance.js'
import {createLibrary,HumanAvatar} from '../src/human/avatar.js'
import {garmentNormals} from '../src/human/outfit-normals.js'
import {motionReference} from '../tools/human/benchmark.mjs'

const bytes=id=>gunzipSync(readFileSync(new URL('../assets/human/'+id+'.bin',import.meta.url)))
const pack=await createLibrary(bytes,async()=>new Texture())
const {skeleton}=await motionReference('hiker')
after(()=>pack.dispose())
function start(){
  const p=generateAppearance(12345)
  Object.assign(p.style,{hair:'short02',beard:'full',top:'shirt',outer:'jacket',hat:'none'})
  return new HumanAvatar(pack,skeleton).fit(p)
}
const mesh=(a,name)=>a.outfit.group.getObjectByName('HM08 '+name)
const versions=a=>Object.fromEntries(a.outfit.group.children.map(m=>[m.name,m.geometry.attributes.position.version]))

test('pigment, iris and haircut edits leave unrelated fitted batches resident on the GPU',()=>{
  const a=start()
  try{
    const {person}=a,initial=versions(a),mask=a.body.geometry.index.version
    const eye=mesh(a,'eyes').geometry.attributes.color
    const cloth=mesh(a,'cloth').geometry.attributes.color
    const ec=eye.version,cc=cloth.version
    person.style.tone=.19
    a.fit(person)
    assert.deepEqual(versions(a),initial)
    assert.equal(eye.version,ec)
    assert.equal(cloth.version,cc)
    person.style.irisLeft=0x4411ee
    a.fit(person)
    assert.deepEqual(versions(a),initial)
    assert.ok(eye.version>ec)
    assert.equal(cloth.version,cc)
    person.style.hairLength=.97
    a.fit(person)
    assert.ok(mesh(a,'hair').geometry.attributes.position.version>initial['HM08 hair'])
    assert.equal(mesh(a,'cloth').geometry.attributes.position.version,initial['HM08 cloth'])
    assert.equal(a.body.geometry.index.version,mask)
    person.morphs['nose-scale-horiz-decr-incr']=.9
    a.fit(person)
    assert.equal(mesh(a,'cloth').geometry.attributes.position.version,initial['HM08 cloth'])
  }finally{a.dispose()}
})

test('reused avatar follows mutable inputs exactly like a fresh fit across layers, age and anatomical edits',()=>{
  const a=start()
  const {person}=a
  const changes=[
    ['style','irisRight',0x22ff66],['style','topColor',0x448811],['style','pattern','plaid'],
    ['morphs','l-eye-scale-decr-incr',.66],['morphs','nose-scale-horiz-decr-incr',-.82],
    ['style','hairLength',.9],['style','hat','cap'],['state','beardGrowth',.7],['style','outer','none'],
    ['style','bottom','skirt'],['morphs','age',77],['morphs','height',.98],['style','hat','none'],
    ['morphs','muscle',.1],['style','feet','boots'],['style','hair','ponytail01'],['style','beard','none']
  ]
  try{
    for(const [group,key,value] of changes){
      person[group][key]=value
      const fresh=new HumanAvatar(pack,skeleton)
      try{
        const input={neutral:true}
        a.fit(person).update(0,input)
        fresh.fit(person).update(0,input)
        assert.equal(a.body.geometry.drawRange.count,fresh.body.geometry.drawRange.count,key)
        assert.equal(a.clearance,fresh.clearance,key)
        assert.deepEqual(a.outfit.hidden,fresh.outfit.hidden,key)
        for(const m of fresh.outfit.group.children){
          const other=a.outfit.group.getObjectByName(m.name)
          for(const k of ['position','normal','color','hmMotif']){
            const src=m.geometry.attributes[k]?.array,dst=other.geometry.attributes[k]?.array
            assert.ok(!src&&!dst||src&&dst&&Buffer.compare(Buffer.from(src.buffer),Buffer.from(dst.buffer))===0,
              key+' '+m.name+' '+k)
          }
        }
      }finally{fresh.dispose()}
    }
  }finally{a.dispose()}
})

test('contiguous garment normal accumulation matches Three for real folded and split UV panels',()=>{
  const a=start()
  try{
    for(const mesh of a.outfit.group.children){
      const g=mesh.geometry
      const ref=new BufferGeometry().setIndex(g.index)
      ref.setAttribute('position',new BufferAttribute(g.attributes.position.array,3))
      ref.computeVertexNormals()
      const actual=garmentNormals(g.index.array,g.attributes.position.array)
      assert.deepEqual(actual,ref.attributes.normal.array)
      assert.equal(garmentNormals(g.index.array,g.attributes.position.array,actual),actual)
      assert.deepEqual(actual,ref.attributes.normal.array)
      ref.dispose()
    }
  }finally{a.dispose()}
})
