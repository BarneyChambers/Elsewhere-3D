import test from 'node:test'
import assert from 'node:assert/strict'
import {compareRegions} from '../tools/visual-metrics.mjs'

const region={name:'roadside beacon',box:[20,10,12,18],mean:4,changed:.04,detail:2,spikes:.3}
function scene({shift=0,light=true,noise=false,grain=0}={}){
  const width=128,height=72,data=new Uint8Array(width*height*3)
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const pole=x>=23+shift&&x<28+shift&&y>=12&&y<29
    const lit=light&&pole&&y<17
    const i=(y*width+x)*3
    data.set(lit?[245,180,54]:pole?[51,55,63]:[144,152,167],i)
    for(let k=0;k<3;k++)data[i+k]+=grain+(noise&&(x+y)%2?16:0)
  }
  return {width,height,data}
}
const check=options=>compareRegions(scene(),scene(options),[region])[0]
test('a moved prop and a missing effect both fail within their region despite unchanged surroundings',()=>{
  for(const options of [{shift:3},{light:false}]){
    const q=check(options)
    assert.ok(q.failures.includes('changed'))
    assert.ok(q.failures.includes('mean'))
  }
})
test('a flat patch with fine stippling fails the independent local contrast check',()=>{
  assert.ok(check({noise:true}).failures.includes('spikes'))
  assert.deepEqual(check({grain:2}).failures,[])
  assert.deepEqual(check({}).failures,[])
})
test('a missing or malformed sample cannot silently pass',()=>{
  const a=scene()
  for(const regions of [[],[region,region],[{...region,box:[1,1,128,70]}],[{...region,detail:NaN}]])
    assert.throws(()=>compareRegions(a,a,regions))
  assert.throws(()=>compareRegions(a,{...a,width:32},[region]))
  assert.throws(()=>compareRegions(a,{...a,data:a.data.subarray(1)},[region]))
})
