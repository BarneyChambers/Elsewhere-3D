import {Batch,STRIDE,T} from '../mesh.js'
import {basis,dot,normal,scale} from '../geo.js'
import {barrelHeight,viewerCentre,viewerDesign,viewerHeight} from './fit.js'

// The vernacular is the one already used in the room's actual reveals
// and cornice. The small interior flap hangs clear of the viewing tube.
const enamel={
  brick:0x923e29,stone:0x306366,timber:0x78472a,glass:0x315465,panel:0x55786e,
  lantern:0xa02d19,gallery:0x476e53,tile:0x316997,court:0x197e76,veranda:0xa56133
}
export const nickel=design=>design==='panel'||design==='glass'
const pale=0xf0dcb3,black=0x262426,glass=0x142b32
const brass=0xc89646,iron=0x454038
const tau=2*Math.PI
function fitting(m,at,b,y,sign,design,inner,pocket){
  const silver=nickel(design)
  const metal=silver?0xb4bcb5:brass,trim=scale(metal,.62),ink=enamel[design]
  const material=silver?T.metal:T.brass
  const base=pocket?.027:.062
  const v=(x,h,d)=>{
    const p=at(x,b+sign*d)
    return [p[0],y+h,p[1]]
  }
  const patch=(x,h,w,height,d,c,t=T.enamel)=>{
    const a=x-w/2,e=x+w/2,l=h-height/2,z=h+height/2
    m.quad(v(a,l,d),v(e,l,d),v(e,z,d),v(a,z,d),c,t)
  }
  const disc=(x,h,r,d,c,n=10)=>{
    const q=a=>v(x+r*Math.cos(a),h+r*Math.sin(a),d)
    for(let k=1;k<n-1;k++)m.tri(q(0),q(k*tau/n),q((k+1)*tau/n),c)
  }
  const petal=(a,r,w,d,c)=>{
    const p=(x,h)=>v(Math.cos(a)*x-Math.sin(a)*h,Math.cos(a)*h+Math.sin(a)*x,d)
    m.quad(p(.026,0),p(r*.733,-w),p(r,0),p(r*.733,w),c,material)
  }
  if(!inner){
    if(!pocket){
      m.beam(v(0,0,.008),v(0,0,.069),.04,trim,material,10,.032)
      disc(0,0,.033,.069,metal)
      disc(0,0,.025,.07,black)
      disc(0,0,.017,.071,glass)
    }
    patch(-.004,.003,.007,.004,pocket?.034:.072,pale)
    return
  }
  const d=base+.001
  // A sunk base and a turned shoulder keep trim attached on inset as
  // well as flat panels. Apartment escutcheons must fit in their pocket.
  if(!pocket)m.beam(v(0,0,.004),v(0,0,base),.066,iron,material,12,.058)
  disc(0,0,.058,d,trim,12)
  disc(0,0,.053,d+.0006,ink,12)
  const height=d+.0012
  switch(design){
    case 'court':
      for(let k=0;k<8;k++)petal(k*Math.PI/4,k%2?.078:.089,.017,height,k%2?pale:metal)
      break
    case 'tile':
      patch(0,0,.109,.109,height,0xe7e3cb)
      for(let k=0;k<4;k++)petal((k+.5)*Math.PI/2,.072,.016,height+.0005,ink)
      break
    case 'gallery':
      for(let i=-3;i<=3;i++)petal(Math.PI/2+i*.381,.087,.011,height,i%2?metal:pale)
      patch(0,-.042,.093,.015,height,metal)
      break
    case 'lantern':
      for(const side of [-1,1]){
        patch(0,side*.062,.097,.022,height,ink)
        patch(0,side*.072,.118,.006,height+.0005,metal)
        for(const i of [-1,0,1])patch(i*.033,side*.047,.007,.042,height+.0005,metal)
      }
      break
    case 'veranda':
      for(let i=-2;i<=2;i++){
        patch(i*.021,0,.008,.135-Math.abs(i)*.012,height,pale)
        patch(0,i*.024,.109,.006,height+.0005,metal)
      }
      break
    case 'timber':
      for(const side of [-1,1]){
        petal(side*Math.PI/2,.109,.028,height,trim)
        petal(side*Math.PI/2,.092,.019,height+.0005,metal)
        disc(0,side*.068,.005,height+.001,black,6)
      }
      break
    case 'stone':
      for(const side of [-1,1]){
        disc(0,side*.048,.032,height,metal,8)
        disc(0,side*.047,.022,height+.0005,ink,8)
        disc(0,side*.058,.006,height+.001,pale,6)
      }
      break
    case 'glass':
      patch(0,0,.136,.081,height,metal)
      for(const side of [-1,1])patch(side*.054,0,.007,.058,height+.0005,ink)
      break
    case 'panel':
      patch(0,0,.093,.173,height,metal)
      for(let i=0;i<3;i++)patch(0,-.052-i*.01,.054,.004,height+.0005,iron)
      patch(0,.066,.067,.013,height+.0005,ink)
      break
    default:
      patch(0,0,.096,.132,height,trim)
      patch(0,0,.089,.124,height+.0005,ink)
      for(const side of [-1,1])for(const top of [-1,1])patch(side*.036,top*.053,.007,.007,height+.001,metal)
  }
  if(!pocket)m.beam(v(0,0,d+.002),v(0,0,.077),.041,trim,material,12,.034)
  const rim=pocket?.0305:.077
  disc(0,0,.035,rim,metal,12)
  disc(0,0,.029,rim+.0006,black,12)
  disc(0,0,.024,rim+.0011,trim,12)
  disc(0,0,.019,rim+.0016,glass,12)
  patch(-.005,.005,.01,.005,rim+.0024,pale)
  // Pinned dust cover turned to the side. Two holes in the retaining
  // ring and the slotted pivot give scale even in a low-resolution view.
  for(const s of [-1,1])patch(s*.031,0,.003,.004,rim+.001,black)
  const lid=pocket?.031:.071
  patch(.063,.034,.054,.021,lid,trim)
  disc(.091,.006,.038,lid+.0005,trim,10)
  disc(.091,.006,.032,lid+.001,metal,10)
  disc(.091,.006,.023,lid+.0015,ink,10)
  disc(.047,.035,.01,lid+.0015,metal,7)
  patch(.047,.035,.011,.002,lid+.002,black)
}

// Draw in leaf-local coordinates before the room records its moving
// vertex range. Two leaves need the plate on the lead runner alone.
export function pocketTrim(m,f,room){
  const design=viewerDesign(room,f)
  if(!design)return
  const at=basis(f.p,f.u),{offset,z}=viewerCentre(f,design)
  const point=(x,d)=>at(offset+x,d)
  for(const sign of [-1,1])fitting(m,point,z,f.y+barrelHeight,sign,design,sign<0,true)
}

function append(model,extra){
  const original=model.attributes.position.data.array,old=model.index.array
  const data=new Float32Array(original.length+extra.data.length)
  data.set(original);data.set(extra.data,original.length)
  const start=original.length/STRIDE
  const indices=data.length/STRIDE>65534?new Uint32Array(old.length+extra.indices.length):
    new Uint16Array(old.length+extra.indices.length)
  indices.set(old)
  for(let i=0;i<extra.indices.length;i++)indices[old.length+i]=start+extra.indices[i]
  return {data,indices}
}

// Keep one hinged mesh and one draw. Only build a variant once per
// existing model, regional mounting and parcel winding, never per address.
export function fittedViewer(view,tile,f,model,geometry){
  if(f.kind!=='home'||tile.garrison||f.store||f.roller)return model
  const room=tile.rooms.find(r=>r.id===f.id)
  const design=viewerDesign(room,f)
  if(!design)return model
  const out=dot(f.out,normal(f.u))>0?1:-1
  const {offset}=viewerCentre(f,design)
  const height=viewerHeight(f,design)
  const key='viewer/'+model.id+'/'+design+'/'+offset+'/'+height+'/'+out
  const cache=view.entranceGeo
  if(cache[key])return cache[key]
  const at=(x,z)=>[f.w/2+offset+x,z],m=new Batch()
  for(const sign of [-1,1])fitting(m,at,0,height,sign,design,out!==sign,false)
  return cache[key]=geometry(append(model,m.bake()))
}

// A leaf can be drawn from 59 m away, far beyond the useful range
// of a small brass fitting. Swap two references on that same mesh at
// walking distance. Neither crossing nor hovering near a boundary
// rebuilds a buffer. Photo mode retains the full fitting at all ranges.
export function syncViewerModel(view,tile,door,distance2,photo,geometry){
  if(door.viewerTrim===false)return
  if(!photo&&distance2>=18**2){
    if(distance2>=23**2&&door.viewerBody&&door.mesh.geometry!==door.viewerBody)
      door.mesh.geometry=door.viewerBody
    return
  }
  if(!door.viewerTrim){
    const model=door.mesh.geometry
    const detailed=fittedViewer(view,tile,door.f,model,geometry)
    if(model===detailed){door.viewerTrim=false;return}
    door.viewerBody=model
    door.viewerTrim=detailed
  }
  if(door.mesh.geometry!==door.viewerTrim)door.mesh.geometry=door.viewerTrim
}
