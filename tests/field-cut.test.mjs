import {test} from 'node:test'
import assert from 'node:assert/strict'
import {refineCut,jacketCut,workCut,sleeveCut,trouserCut} from '../src/wardrobe/field-cut.js'
import {bodyTypes,physique} from '../src/wardrobe/physique.js'
import {shellPrint} from '../src/wardrobe/fabric.js'

test('extra cloth rows leave cuffs, turned sleeves and matching shoulder loops untouched',()=>{
  const cuff=[1066,1072,1083,1096,1119]
  const sleeve=[...cuff,1141,1170,1217,1297,1326,1360,1395,1422,1463]
  refineCut(sleeve,'arm',1128)
  assert.deepEqual(sleeve.slice(0,cuff.length),cuff)
  assert(sleeve.slice(cuff.length).every(y=>y>1128))
  assert(sleeve.includes(1237))
  const shoulder=[1322,1353,1384,1408,1430,1449,1466]
  const rows=[852,858,866,895,934,962,998,1033,1063,1084,1113,1151,1187,1214,1243,1269,1296,...shoulder]
  refineCut(rows,'body')
  assert.deepEqual(rows.slice(-shoulder.length),shoulder)
  assert.deepEqual(rows.slice(0,3),[852,858,866])
  const leg=[192,199,206,252,298,332,377,425,465,491,511,532,556,595,641,699,745,775,794,813,997]
  refineCut(leg,'leg')
  assert.deepEqual(leg.slice(0,3),[192,199,206])
  for(const list of [sleeve,rows,leg]){
    const sorted=[...new Set(list)].sort((a,b)=>a-b)
    assert.deepEqual(list,sorted)
  }
})

test('tailored front and back widths meet at both side seams for every build',()=>{
  for(const build of Object.keys(bodyTypes)){
    const body=physique(73,false,null,build)
    for(const s of [-1,1])for(let y=817;y<1454;y+=9){
      const at=rear=>jacketCut(y,s<0?0:1,s,0,rear,body,.08)
      assert.equal(at(0).width,at(1).width)
      assert(Math.abs(at(0).drop-at(1).drop)<1e-10)
      for(const coat of [true,false]){
        const front=workCut(y,s,0,0,body,coat),back=workCut(y,s,0,1,body,coat)
        assert.equal(front.width,back.width)
        assert(Math.abs(front.drop-back.drop)<1e-10)
        assert(Number.isFinite(front.depth)&&front.shade>.35&&back.shade>.35)
      }
      for(const g of ['fieldJacket','rolledShirt','raincoat']){
        const a=sleeveCut(y,s,0,0,s,g),d=sleeveCut(y,s,0,1,s,g)
        assert.equal(a.offset,d.offset)
      }
    }
  }
})

test('articulated knees release the cloth in front without broadening either hip',()=>{
  for(const s of [-1,1]){
    const at=(y,back)=>trouserCut(y,0,1,back,s,192,1)
    assert(at(522,0).depth>at(522,1).depth+6)
    assert(Math.abs(at(838,0).width)<.001)
    assert(at(239,0).width<at(528,0).width)
  }
})

for(const hero of [true,false])test('the long oilskin keeps an uninterrupted grain on the '+(hero?'detailed':'Performance')+' mesh',()=>{
  for(const u of [0,.125,.22,.5,.68,.875,1]){
    const angle=(u-.5)*Math.PI,across=u===0||u===1?0:Math.cos(angle)
    const panel=back=>{
      const samples=[],b={hero,performance:!hero,print:(i,x,y)=>samples.push([x,y])}
      for(let y=1466;y>675;y-=8)shellPrint(b,0,u,Math.sin(angle),across,y,676,back,true,false)
      for(let i=1;i<samples.length;i++)assert(samples[i][1]>samples[i-1][1])
      return samples
    }
    const front=panel(0),back=panel(1)
    if(u===0||u===1)assert.deepEqual(front,back)
  }
})
