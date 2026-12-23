import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3,MeshBasicMaterial} from 'three'
import {NodeIO} from '@gltf-transform/core'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {library} from '../src/crowd.js'
import {items} from '../src/items.js'
import {guideItems} from '../src/stock/guide.js'
import {ItemPreview,studyFabric,frameItem,ruler,orbit} from '../src/item-preview.js'
import {itemStudyState,studyDetails,studyButton,endItemStudy} from '../src/item-study.js'

const io=new NodeIO()
const doc=await io.read('assets/characters/'+library[0]+'.glb')
for(const image of doc.getRoot().listTextures())image.dispose()
const {scene}=await new GLTFLoader().parseAsync(new Uint8Array(await io.writeBinary(doc)).buffer,'')
const skeleton=scene.getObjectByProperty('isSkinnedMesh',true).skeleton
const shared=new MeshBasicMaterial()
const view={player:{mesh:{skeleton}},mat:shared,floorFinish:shared,foldedMaterial:shared}
const coat='found_chefJacket'
const blue={color:0x195388,pattern:'check'},ivory={color:0xf3e9c8,pattern:'plain'}

test('every guide entry can be inspected at any aspect with its real model centred and its bounds visible',()=>{
  const gallery=new ItemPreview(),g={bag:{}},point=new Vector3()
  let released=0
  const rows=guideItems()
  assert.equal(rows.length,Object.keys(items).length)
  for(const {id} of rows){
    gallery.load(view,g,id)
    const {item,camera,pose}=gallery
    item.geometry.addEventListener('dispose',()=>released++)
    assert.equal(gallery.scene.children.length,1)
    assert.equal(released,rows.findIndex(row=>row.id===id))
    assert.match(studyDetails(g,id),/Not carried/)
    assert.ok(studyButton(g,id).includes('studyItem:'+id))
    const {min,max}=item.geometry.boundingBox
    for(const [w,h] of [[320,460],[1440,730],[776,282]]){
      const span=frameItem(camera,item,pose,w/h)
      assert.ok(span>0&&Number.isFinite(span),id)
      const centre=item.geometry.boundingBox.getCenter(point).applyMatrix4(item.matrixWorld).project(camera)
      assert.ok(Math.abs(centre.x)+Math.abs(centre.y)<1e-5,id)
      for(const x of [min.x,max.x])for(const y of [min.y,max.y])for(const z of [min.z,max.z]){
        point.set(x,y,z).applyMatrix4(item.matrixWorld).project(camera)
        assert.ok(Math.abs(point.x)<.88&&Math.abs(point.y)<.88&&Math.abs(point.z)<1,id)
      }
      for(const zoom of [.6,1,4]){
        const {length,label}=ruler(w,span/zoom)
        assert.ok(length>0&&length<=Math.min(132,w*.28),id)
        const [n,unit]=label.split(' ')
        assert.ok(Math.abs(length-Number(n)*{m:1,cm:.01,mm:.001}[unit]*w*zoom/span)<1e-4,id)
      }
      orbit(pose,.56,-1.37)
    }
  }
  let target=0
  gallery.target.addEventListener('dispose',()=>target++)
  gallery.dispose()
  assert.equal(target,1)
  assert.equal(released,rows.length)
  assert.deepEqual(gallery.scene.children,[])
  assert.deepEqual(g.bag,{})
})

test('inspection follows the visible search or carried order and rejects stale requests',()=>{
  const game={bag:{[coat]:1,cell:2,curry:1},order:[null,'cell','cell:1','camera',coat,'__proto__']}
  const app={game,selected:coat,panelId:'pack'}
  const before=structuredClone(app)
  const state=itemStudyState(app,coat)
  assert.deepEqual(state.ids,['cell',coat,'curry'])
  assert.equal(state.index,1)
  assert.equal(itemStudyState(app,'cell'),undefined)
  assert.equal(itemStudyState(app,'constructor'),undefined)
  state.index=2
  assert.deepEqual(app,before)
  app.panelId='supplies'
  app.supplyPage={id:'camera',query:'camera',inspectIds:['camera','filmFlash']}
  assert.equal(itemStudyState(app,'curry'),undefined)
  const browse=itemStudyState(app,'camera')
  assert.deepEqual(browse.ids,['camera','filmFlash'])
  assert.equal(browse.query,'camera')
  browse.ids.pop()
  assert.equal(app.supplyPage.inspectIds.length,2)
  app.supplyPage.list=true
  assert.equal(itemStudyState(app,'camera'),undefined)
  let freed=0
  app.itemStudy={dispose:()=>freed++}
  endItemStudy(app);endItemStudy(app)
  assert.equal(freed,1)
})

test('a second chef jacket in a locker uses that dye before pickup, even with an identical cut in the pack',()=>{
  const source={id:'case',name:'Kitchen locker'}
  const g={bag:{[coat]:1},fabrics:{[coat]:blue},cache:{case:{[coat]:1,cell:1}},storedFabrics:{case:{[coat]:ivory}}}
  const snapshot=structuredClone(g)
  const app={panelId:'loot',data:source,game:g}
  assert.equal(itemStudyState(app,'camera'),undefined)
  assert.deepEqual(itemStudyState(app,coat).ids,[coat,'cell'])
  assert.equal(itemStudyState(app,coat).source,source)
  assert.deepEqual(studyFabric(g,coat),blue)
  assert.deepEqual(studyFabric(g,coat,source),ivory)
  assert.notEqual(studyButton(g,coat),studyButton(g,coat,source))
  assert.match(studyDetails(g,coat,'',source),/Kitchen locker/)
  const preview=new ItemPreview()
  preview.load(view,g,coat)
  const dye=preview.item.geometry.attributes.dye.array
  preview.load(view,g,coat,source)
  assert.notDeepEqual(preview.item.geometry.attributes.dye.array,dye)
  assert.deepEqual(g,snapshot)
  const pose={...preview.pose}
  orbit(preview.pose,317,-409,22)
  assert.ok(Math.abs(preview.pose.yaw)<=Math.PI*2&&Math.abs(preview.pose.pitch)<=Math.PI*2)
  assert.equal(preview.pose.zoom,4)
  orbit(preview.pose,0,0,.001)
  assert.equal(preview.pose.zoom,.6)
  preview.reset()
  assert.deepEqual(preview.pose,pose)
  preview.dispose()
})

test('a cancelled or failed readback leaves the world render state, target and lighting intact',()=>{
  const a=new ItemPreview(),g={bag:{}}
  a.load(view,g,'cell')
  let target='world',alpha=.8,calls=0
  const v={gl:{
    getRenderTarget:()=>target,getClearAlpha:()=>alpha,
    setRenderTarget:value=>target=value,setClearAlpha:value=>alpha=value,
    render:()=>calls++,readRenderTargetPixels:()=>{throw Error('lost context')}
  },uniforms:{inPack:{value:.3}}}
  const canvas={clientWidth:10,clientHeight:10,isConnected:false}
  assert.equal(a.paint(v,canvas),undefined)
  assert.equal(calls,0)
  canvas.isConnected=true
  a.image={width:16,height:16}
  assert.throws(()=>a.paint(v,canvas),/lost context/)
  assert.equal(calls,1)
  assert.equal(alpha,.8)
  assert.equal(target,'world')
  assert.equal(v.uniforms.inPack.value,.3)
  a.dispose()
})
