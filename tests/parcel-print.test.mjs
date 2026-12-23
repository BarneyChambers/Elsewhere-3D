import assert from 'node:assert/strict'
import test from 'node:test'
import {add,dir,normal,rect} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {parcelUV} from '../src/parcel-print.js'
import {bicycleStand} from '../src/active-street.js'
import {yardScene} from '../src/yard-props.js'

const p=[-8061424.948,26480786.471],u=dir(1.113),out=normal(u)
const ground=([x,z])=>3.24+.086*(x-p[0])-.147*(z-p[1])
const site=(lang,Mesh=Batch)=>({
  district:lang&&{lang},base:new Mesh(p),near:new Mesh(p),labels:[],solids:[],shadows:[],h:ground,
  obstacle(...args){this.solids.push(args)},solid(...args){this.solids.push({args})},
  label(...args){this.labels.push(args)}
})

test('a rotated waybill follows all four ground heights and changes only its paper crop',()=>{
  const pts=rect(p,u,.245,.351)
  for(const lang of [undefined,'en','ar','ru','zh']){
    const tile=site(lang),m=tile.near,local=parcelUV(tile).length>0
    assert.equal(local,['ar','ru','zh'].includes(lang))
    const draw=(mesh,...uv)=>mesh.drape(tile,p,u,.031,.245,.351,0xeec2af,T.paper,...uv)
    const original=new Batch(p),layout=new BatchLayout(p)
    draw(original)
    draw(m,...parcelUV(tile))
    draw(layout,...parcelUV(tile))
    const {data,indices}=m.bake(),before=original.bake()
    assert.equal(layout.n,m.n)
    assert.equal(layout.indices.length,indices.length)
    assert.deepEqual(indices,before.indices)
    for(let i=0;i<data.length;i++){
      if(i%STRIDE!==7||!local)assert.equal(data[i],before.data[i])
      else assert.equal(data[i],Math.fround(.18+.463*before.data[i]))
    }
    for(let i=0;i<4;i++)assert.equal(data[i*STRIDE+1],Math.fround(ground(pts[i])+.031))
  }
})

test('three cartons and three slips carry only body type on a local delivery trolley',()=>{
  const en=site('en'),ar=site('ar')
  for(const tile of [en,ar])yardScene(tile,{p,u,out},'dispatch',{ink:0x245981},938)
  assert.deepEqual(ar.solids,en.solids)
  const a=ar.near.bake(),b=en.near.bake()
  assert.deepEqual(a.indices,b.indices)
  let paper=0
  for(let i=0;i<a.data.length;i+=STRIDE){
    const slip=a.data[i+8]===T.paper
    for(let j=0;j<STRIDE;j++){
      if(slip&&j===7){
        assert(a.data[i+j]>.175&&a.data[i+j]<.65)
        paper++
      }else assert.equal(a.data[i+j],b.data[i+j])
    }
  }
  assert.equal(paper,24)
})

test('the bicycle rack keeps its service loops and both lines on either face of the blue plate',()=>{
  const f={id:'cycle',p:[p],bikeStand:{centre:p,u,side:-1}}
  let initial
  for(const [lang,name] of [[undefined,'BIKES'],['ar','دراجات'],['ru','ВЕЛО'],['zh','自行车']]){
    const tile=site(lang)
    bicycleStand(tile,f)
    initial??=tile
    assert.deepEqual(tile.solids,initial.solids)
    assert.equal(tile.solids.length,3)
    const pole=add(add(p,out,-1.39),u,1.5),y=ground(pole)
    const {data}=tile.base.bake()
    let post=0,board=0
    for(let i=0;i<data.length;i+=STRIDE){
      if(data[i+1]<y+2.4)continue
      const depth=Math.abs((data[i]+p[0]-pole[0])*u[0]+(data[i+2]+p[1]-pole[1])*u[1])
      if(data[i+1]<y+2.5)post=Math.max(post,depth)
      else board=Math.max(board,depth)
    }
    assert(post>.04&&board>post&&board<tile.solids.at(-1).args[5])
    for(const side of [-1,1]){
      const labels=tile.labels.filter(l=>l[7]===side)
      assert.deepEqual(labels.map(l=>l[5]),['P',name])
      for(const [pos,axis,b,w,h] of labels){
        const lift=((pole[0]-pos[0])*u[0]+(pole[1]-pos[1])*u[1])*side
        assert(lift>board+.002&&lift<board+.01)
        assert.deepEqual(axis,out)
        assert(w<.65&&b>y+2.02&&b+h<y+2.87)
      }
      assert(labels[1][2]+labels[1][4]<labels[0][2])
    }
  }
})
