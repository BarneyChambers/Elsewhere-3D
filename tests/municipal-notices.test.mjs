import test from 'node:test'
import assert from 'node:assert/strict'
import {basis,dir} from '../src/geo.js'
import {Batch,STRIDE,T} from '../src/mesh.js'
import {municipalNotice,postNotice} from '../src/municipal-notices.js'

const u=dir(-.713),q=basis([41.42,-8.71],u),y=283.139

test('post the public sheet on a clear pier without spanning a post or broken light',()=>{
  const door={x:5,w:1.4,door:true},pane={x:3.34,w:1.33}
  const prints=[]
  const post=(holes,posts)=>postNotice({},(...args)=>prints.push(args[4]),q,u,-1,y,5,1.4,{len:10,holes},posts)
  post([door])
  post([door,pane])
  post([door,pane],[[6,8]])
  post([door,pane],[[0,10]])
  assert.equal(prints.length,3)
  assert(Math.abs(prints[0]-3.69)<1e-9)
  assert(Math.abs(prints[1]-6.31)<1e-9)
  assert(prints[2]>.46&&prints[2]<pane.x-pane.w*.5-.41)
})

test('a known address overrides the local district and a generic street keeps its own paper',()=>{
  assert.equal(municipalNotice({}),undefined)
  const tile={district:{lang:'zh'},base:new Batch(),near:new Batch(),labels:[],
    label(...args){this.labels.push(args)}}
  assert.equal(municipalNotice(tile,'fr'),undefined)
  municipalNotice(tile)(tile,q,u,-1,4,y)
  assert(tile.labels.every(l=>l[7]===-1))
  assert(tile.labels.some(l=>l[5]==='疏散通知'))
  const {data}=tile.base.bake()
  let n=0
  for(let i=0;i<data.length;i+=STRIDE)if(data[i+8]===T.paper){
    assert(data[i+7]>.175&&data[i+7]<.65)
    n++
  }
  assert.equal(n,4)
})
