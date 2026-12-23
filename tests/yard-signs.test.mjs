import test from 'node:test'
import assert from 'node:assert/strict'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {yardSale} from '../src/yard-sale.js'
import {stalls,standStock} from '../src/yard-stock.js'

const districts={ru:'ru/timber/cottage',ar:'ar/villas/house',zh:'zh/gardens/row'}
const homes=[
  [1,'clothes','FREE  CLOTHES','ОДЕЖДА ДАРОМ','ملابس مجانية','衣物赠送'],
  [3,'cuttings','CUTTINGS','РАССАДА','شتلات','花苗'],
  [7,'pantry','FARM  FRESH','С ГРЯДКИ','من المزرعة','农家鲜果'],
  [10,'records','TAPE  SWAP','ОБМЕН КАССЕТ','تبادل الأشرطة','磁带互换'],
  [15,'books','LIBRARY','КНИГИ','تبادل الكتب','图书交换'],
  [51,'luggage']
]
function stand(no,quarter,language='en',C=Batch){
  const id='house/'+no,u=[1,0],out=[0,1],seed=47
  const g={id,u,out,o:[0,0],f:{id,tags:{'elsewhere:district':quarter}},facing:[-1,0],
    front:5.41,wide:13,aim:0,corridor:1.07,left:-6.5,right:6.5,q:(x,z)=>[x,z],reserve:(...args)=>args}
  const world={s:seed,languageAt:()=>({code:language}),terrainAt:()=>({biome:'grass',temperature:.41})}
  const t={seed,world,district:{lang:'zh'},base:new C(),near:new C(),solids:[],yardSpace:[],shadows:[],labels:[],
    h:([x,z])=>x*.031-z*.025,
    label(p,u,y,w,h,text,c,side=-1,style){this.labels.push({p,u,y,w,h,text,c,side,style})},
    obstacle(...args){this.obstacleArgs=args;for(let i=0;i<4;i++)this.solids.push({})},
    loot(id,p,y,kind,name,room,info){this.box={id,p,y,kind,name,room,...info}}}
  yardSale(t,g,()=>true)
  return t
}

test('the address chooses the script for every front-yard exchange, including houses outside mapped districts',()=>{
  for(const [no,kind,english,...titles] of homes){
    const reference=stand(no)
    assert.equal(reference.box.stall,kind)
    assert.equal(reference.box.id,'house/'+no+'/exchange')
    assert.equal(reference.box.name,stalls[kind].name)
    assert.equal(reference.labels[0]?.text,english)
    for(const [i,lang] of ['ru','ar','zh'].entries()){
      const mapped=stand(no,districts[lang]),rural=stand(no,undefined,lang)
      assert.deepEqual(mapped.labels,rural.labels)
      for(const k of ['obstacleArgs','solids','yardSpace','shadows','box'])assert.deepEqual(mapped[k],reference[k])
      assert.deepEqual(standStock(mapped.box,mapped.seed),standStock(reference.box,reference.seed))
      if(kind==='luggage'){
        assert.equal(mapped.labels.length,0)
        continue
      }
      assert.deepEqual(mapped.labels,[{...reference.labels[0],text:titles[i],style:{ink:0xefdeba,rtl:lang==='ar'}}])
    }
  }
})

test('preserve labels, seed packets and cassette sleeves use their own finishes and replay the same mesh layout',()=>{
  for(const [no] of homes){
    const drawn=stand(no,districts.ru),layout=stand(no,districts.ru,'en',BatchLayout)
    for(const key of ['base','near']){
      const {data,indices}=drawn[key].bake()
      assert.ok(data.every(Number.isFinite))
      assert.equal(layout[key].n,drawn[key].n)
      assert.equal(layout[key].indices.length,indices.length)
      for(let j=8;j<data.length;j+=STRIDE)assert.notEqual(data[j],T.paper,'public evacuation notices stay off goods')
    }
    assert.deepEqual(stand(no,districts.ar).near.bake(),drawn.near.bake())
  }
})
