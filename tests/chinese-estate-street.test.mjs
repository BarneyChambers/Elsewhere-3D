import assert from 'node:assert/strict'
import test from 'node:test'
import {basis,dir,dot,normal,sub} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {shutterHeight} from '../src/garage-space.js'
import {entranceCap,garageHead,lowerGallery} from '../src/chinese-estate-street.js'
import {gardenBays} from '../src/chinese-housing.js'

const p=[4419854.4736,-2136472.4466],u=dir(-.413),v=normal(u),q=basis(p,u)
const y=436,dy=3.193
const wall={front:true,u,q,y,dy,index:0,levels:15,top:y+15*dy,len:18,cols:6,mid:9,dw:1.42,gap:2.15}
const fit=(older,seed)=>({
  quarter:{region:'zh',district:older?'workUnits':'gardens',form:older?'walkup':'point'},
  city:{hot:!!(seed%2)},seed,block:932+seed,variant:1,c:0xbda97d,ink:0x434349
})
function build(draw,slope=.13){
  const h=pt=>y+dot(sub(pt,p),v)*slope
  const parts=Mesh=>({base:new Mesh(p),near:new Mesh(p),h})
  const m=parts(Batch),layout=parts(BatchLayout)
  draw(m)
  draw(layout)
  const vertices=[]
  for(const k of ['base','near']){
    const {data,indices}=m[k].bake()
    assert.equal(layout[k].n*STRIDE,data.length)
    assert.equal(layout[k].indices.length,indices.length)
    for(let i=0;i<data.length;i+=STRIDE){
      const point=[data[i],data[i+2]]
      vertices.push([dot(point,u),data[i+1]-y,dot(point,v),data[i+8]])
    }
  }
  return vertices
}

test('both shutter hands preserve the controls, moving screen and existing clearance over the garage drive',()=>{
  for(const side of [-1,1])for(const older of [false,true]){
    const bay={offset:6.6*side,w:3.979},w={...wall,bay}
    const plan=gardenBays(fit(older,1),w)
    const draw=(m,frame=w)=>garageHead(m,frame,plan,3.152)
    const pts=build(draw)
    assert.ok(pts.length)
    const center=w.mid+bay.offset
    for(const [x,h,z] of pts){
      assert.ok(x>.19&&x<w.len-.19&&z>.021&&z<.716)
      const sx=x-center,edge=Math.abs(sx)-bay.w*.5
      assert.ok(Math.abs(x-w.mid)>1.576)
      assert.ok(h<dy-.18)
      if(h>shutterHeight){
        assert.ok(h-z*.13>=shutterHeight)
        assert.ok(h>=shutterHeight+.259)
      }else{
        assert.ok(edge>.003&&edge<.111)
        const button=-side*(bay.w*.5+.268)
        assert.ok(Math.abs(sx-button)>.151)
        assert.ok(z<.2)
      }
    }
    assert.equal(build(draw,.59).length,0)
    for(const patch of [{gap:.532},{dy:2.92},{bay:null},{bay:{...bay,offset:3.691*side}}]){
      assert.equal(build(m=>draw(m,{...w,...patch})).length,0)
    }
  }
})

test('the perforated lobby band stays above the plate and below the overlying balcony slab',()=>{
  const scheme=gardenBays(fit(false,7),wall)
  const pts=build(m=>entranceCap(m,wall,scheme,3.152,1.193))
  assert.ok(pts.some(t=>t[3]===T.fret))
  for(const [x,h,z] of pts){
    assert.ok(h>2.787&&h<dy-.125)
    assert.ok(z>=-.001&&z<1.193&&Math.abs(x-wall.mid)<1.576)
  }
})

test('lower retrofits tuck behind the laundry and leave each openable sash clear on short and long blocks',()=>{
  for(const older of [true,false])for(let seed=0;seed<14;seed++){
    const a=fit(older,seed),w={...wall,levels:older?4:13,gap:seed%2?.86:2.15}
    const plan=gardenBays(a,w)
    assert.ok(plan.stacks.length)
    for(const bay of plan.stacks){
      const pts=build(tile=>lowerGallery(tile,a,w,plan,bay,1))
      assert.ok(pts.some(t=>t[3]===T.seam))
      assert.equal(pts.some(t=>t[3]===T.fret),!older)
      for(const [x,h,z] of pts){
        assert.ok(z>.11&&z<plan.depth+.015&&z<w.gap)
        assert.ok(x>bay.left+.17&&x<bay.right-.17)
        assert.ok(h>dy&&h<(w.levels-1)*dy-.09)
        const rise=h%dy
        assert.ok(rise<.65||rise>2.59)
        if(rise<.65)assert.ok(z<plan.depth-.057)
      }
    }
  }
})
