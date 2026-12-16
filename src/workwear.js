import {BufferAttribute,Vector3} from 'three'
import {deinterleaveAttribute} from 'three/addons/utils/BufferGeometryUtils.js'
import {Batch,STRIDE} from './mesh.js'
import {scale} from './geo.js'

// Millimetre fits taken from the three neutral skins. Keep hardware off the
// hands and soles so the very same contact points are used above every LOD.
const web=0x3b423e,tar=0x252d2e
const mm=xyz=>xyz.map(v=>v*.001)
const band=(b,points,width,tint,depth=4)=>{
  const r=width*.5,l=depth*.5
  let last
  for(const [x,y,z] of points){
    const a=[[x-r,y,z-l],[x+r,y,z-l],[x+r,y,z+l],[x-r,y,z+l]].map(mm)
    if(last)for(let j=0;j<4;j++){
      const k=(j+1)%4
      b.quad(last[j],last[k],a[k],a[j],j%2?scale(tint,.63):tint)
    }
    last=a
  }
}

function hardware(b,x,y,z,w,h,d,tint){
  b.box([x*.001,z*.001],(y-h/2)*.001,w*.001,h*.001,d*.001,tint,undefined,undefined,true)
}

function shell(b){
  // A collapsed, lined hood. The high rim sits against the neck and
  // the centre sags below the two side folds. Avoid a circular tube.
  const hood=[
    [93,1465,58,31,59,0x654329],
    [143,1431,101,0,94,0x874623],
    [153,1432,108,0,119,0xa5612b],
    [161,1446,99,-10,132,0xba712d],
    [166,1460,86,-16,128,0xa75f28],
    [160,1469,78,-19,139,0xc8802e],
    [156,1483,68,-16,133,0xb9702b],
    [154,1494,56,-17,128,0xc0742f],
    [149,1501,49,-9,126,0xd38637],
    [149,1507,48,-8,124,0x845029],
    [144,1505,47,-8,120,0xae652f],
    [112,1465,45,-8,89,0x60392c]
  ]
  let last
  for(const [w,y,drop,z,d,color] of hood){
    const row=[]
    for(let i=0;i<=18;i++){
      const a=(i/18-.5)*Math.PI*1.164,c=Math.max(0,Math.cos(a))
      const crease=Math.sin(a*6.9+y*.017)+.29*Math.cos(a*11.91)
      const sag=.35*c+.65*c*c
      row.push(mm([w*Math.sin(a),y-drop*sag+40*Math.max(0,(y-1450)/60)+8*crease+5*Math.sin(a*2.6),z-d*c+6*crease]))
      if(i&&last)b.quad(last[i-1],last[i],row[i],row[i-1],scale(color,.959+.048*crease))
    }
    last=row
  }
}

// Paint straps and gaiter seams in bind space, directly on the outer
// surface. Their coordinates follow all four joint weights through a bend.
// The fitting room and the game call the very same material function.
export const workcloth=`
 vec3 workCloth(vec3 dye,vec3 p,float role,bool pack){
   float x=abs(p.x),h=p.y;
   bool mechanic=abs(role)<.5;
   if(pack&&role<.5&&h>.916&&h<1.449){
     float armhole=smoothstep(.92,1.21,h);
     float centre=mix(mechanic?.194:.235,mechanic?.103:.136,armhole);
     float w=abs(x-centre);
     float belt=1.-smoothstep(.013,.017,abs(h-.996));
     float front=smoothstep(mechanic?-.021:.062,mechanic?.025:.14,p.z);
     float back=1.-smoothstep(-.034,.0,p.z);
     float visible=max(max(front,back),smoothstep(1.297,1.354,h));
     float mask=max(belt,(1.-smoothstep(.021,.024,w))*visible);
     mask*=1.-smoothstep(mechanic?.18:.192,mechanic?.206:.216,x);
     float seam=1.-smoothstep(.0005,.002,abs(w-.016));
     vec3 strap=vec3(.139,.158,.15)*(.84+.34*seam+.59*dot(dye,vec3(.25,.59,.16)));
     if(front>.5&&abs(h-1.236)<.016&&w<.023&&(w>.016||abs(h-1.236)>.009))strap=vec3(.51,.411,.257);
     dye=mix(dye,strap,mask);
   }else if(mechanic&&h>.97&&h<1.415&&x<.155){
     bool rear=p.z<-.007;
     float centre=rear?min(.105,abs(h-1.185)*.588):.1+.009*cos((h-1.)*15.);
     float d=abs(x-centre);
     float shoulder=smoothstep(.981,1.042,h)*(1.-smoothstep(.143,.155,x));
     float age=dot(dye,vec3(.26,.58,.16));
     vec3 web=mix(vec3(.322,.207,.133),vec3(.498,.339,.202),age);
     float edge=1.-smoothstep(.001,.0027,abs(d-.012));
     web*=.81+.19*smoothstep(.0,.004,.015-d)+.26*edge*step(.31,fract(h*118.));
     float width=1.-smoothstep(.015,.017,d);
     if(!rear&&abs(h-1.268)<.019&&d<.023){
       if(d>.016||abs(h-1.268)>.014||abs(h-1.268)<.003)web=vec3(.701,.544,.319);
       width=1.;
     }
     if(rear&&x<.028&&abs(h-1.185)<.031){
       web=vec3(.408,.269,.154);
       if(length(vec2(x-.017,abs(h-1.185)-.019))<.0035)web=vec3(.689,.547,.32);
       width=1.;
     }
     dye=mix(dye,web,width*shoulder);
   }
   if(h<.305&&h>.021){
     float high=role>.5?.191:mechanic?.159:.227;
     float welt=abs(h-high);
     float rib=1.-smoothstep(.002,.005,abs(welt-.011));
     vec3 leather=vec3(.235,.186,.138)*(.74+dot(dye,vec3(.24,.48,.15))+.273*rib);
     dye=mix(dye,leather,1.-smoothstep(.014,.018,welt));
     dye*=1.-.32*(1.-smoothstep(.002,.006,abs(h-.038)));
   }
   return dye;
 }
`

function knit(b){
  // Ribbed cap turnover and a salt-faded woven label at the back.
  let last
  for(const [y,w,d,z,tint] of [[1612,112,137,22,tar],[1618,117,144,22,0x343638],
    [1654,111,134,22,0x4b4945],[1659,104,127,22,0x302f2d]]){
    const row=[]
    for(let i=0;i<=20;i++){
      const a=(i-10)*Math.PI/23
      row.push(mm([w*Math.sin(a),y-7*Math.cos(a)-4*Math.sin(a),z-d*Math.cos(a)]))
      if(i&&last)b.quad(last[i-1],last[i],row[i],row[i-1],scale(tint,i%2?1:.83))
    }
    last=row
  }
  hardware(b,21,1628,-117,38,28,6,0x916e4d)
  hardware(b,21,1629,-121,31,14,2,0x594733)
  hardware(b,21,1628,-123,19,4,2,0xe7ba79)
}

function expeditionPack(b){
  for(const s of [-1,1]){
    const strap=[[89,1007,-184],[90,1054,-243],[84,1134,-269],[84,1289,-295],[89,1350,-285],
      [92,1400,-265],[94,1437,-230],[95,1472,-251],[95,1542,-254],
      [94,1554,-234],[93,1569,-204],[92,1571,-156],[91,1548,-91]]
    band(b,strap.map(([x,y,z])=>[s*x,y,z]),27,web,7)
    band(b,strap.map(([x,y,z])=>[s*x+s*8,y,z-4]),1.9,0x847761,1)
    for(const [y,z] of [[1361,-288],[1488,-258]]){
      hardware(b,s*93,y,z,36,27,8,0x937756)
      hardware(b,s*93,y,z-6,25,17,6,tar)
      hardware(b,s*93,y,z-11,28,6,4,0x685239)
    }
  }
  hardware(b,0,1264,-290,93,61,8,0x714834)
  hardware(b,0,1264,-296,77,45,5,0xb48150)
  b.tri(mm([-29,1253,-300]),mm([-9,1278,-300]),mm([13,1253,-300]),web)
  b.tri(mm([2,1253,-300]),mm([15,1271,-300]),mm([31,1253,-300]),0xe9ba79)
}


// Taper the open ends inside the scanned cloth. A wrist is markedly
// flatter across than it is deep, especially on the mechanic's rig.
function cuff(b,axis,rings){
  const lateral=new Vector3(0,0,1).cross(axis).normalize()
  const depth=axis.clone().cross(lateral),v=new Vector3()
  let last
  for(const [origin,width,d,tint] of rings){
    const row=[]
    for(let i=0;i<=12;i++){
      const a=i*Math.PI/6
      row.push(v.copy(origin).addScaledVector(lateral,Math.cos(a)*width*.001).addScaledVector(depth,Math.sin(a)*d*.001).toArray())
      if(i&&last)b.quad(last[i-1],last[i],row[i],row[i-1],scale(tint,.95+.047*Math.sin(a*5.3)))
    }
    last=row
  }
}
function bands(b,name,sk,bind){
  const hiker=name==='hiker',mechanic=name==='female-mechanic'
  const position=joint=>new Vector3().setFromMatrixPosition(sk.boneInverses[sk.bones.findIndex(k=>k.name===joint)].clone().invert())
  for(const side of ['Left','Right']){
    const s=side==='Left'?1:-1
    const elbow=position(side+'ForeArm'),wrist=position(side+'Hand')
    const axis=elbow.clone().sub(wrist).normalize()
    const [x,y,z,w,d]=hiker?[-8,-7,-2,48,53]:mechanic?[7,5,-1,26,35]:[-4,-3,1,56,66]
    wrist.add(new Vector3(s*x*.001,y*.001,z*.001))
    const at=h=>wrist.clone().addScaledVector(axis,h*.001)
    const trim=mechanic?0x76543c:hiker?0x724524:0xb37c31
    cuff(b,axis,[
      [at(28),w-15,d-15,tar],[at(32),w+1,d+1,tar],[at(39),w+2,d+2,trim],
      [at(63),w+5,d+5,mechanic?0x483528:0x343536],[at(69),w+6,d+6,trim],
      [at(73),w-12,d-11,tar]
    ])
    if(mechanic&&s<0){
      const v=at(49),wx=v.x*1000-14,wy=v.y*1000-10,wz=v.z*1000+28
      hardware(b,wx,wy,wz,35,32,13,0x9e8666)
      hardware(b,wx,wy,wz+7,29,24,5,tar)
    }
    bind(side+'ForeArm')
  }
}

export function fitWorkwear(mesh,name){
  const sk=mesh.skeleton,geo=mesh.geometry
  const b=new Batch(),ranges=[]
  const bone=n=>sk.bones.findIndex(k=>k.name===n)
  function bind(joint,dye=false){
    ranges.push({index:bone(joint),end:b.n,dye})
  }
  bands(b,name,sk,bind)
  if(name==='hiker'){shell(b);bind('Spine',true)}
  if(name==='fisherman'){knit(b);bind('Head')}
  const empty=b.indices.length+geo.index.count
  if(name==='hiker'){expeditionPack(b);bind('Spine01')}
  const {data,indices}=b.bake()
  const base=geo.attributes.position.count,count=base+data.length/STRIDE
  if(!geo.attributes.wearRegion)geo.setAttribute('wearRegion',new BufferAttribute(new Float32Array(base*4),4))
  for(const [key,old] of Object.entries(geo.attributes)){
    const src=old.isInterleavedBufferAttribute?deinterleaveAttribute(old):old
    const array=new src.array.constructor(count*src.itemSize)
    array.set(src.array)
    geo.setAttribute(key,new BufferAttribute(array,src.itemSize,src.normalized))
  }
  // The scan UVs occupy the unit square. A negative U marks a fitted
  // surface, whose dye fits in the unused clothing mask of these vertices.
  // This avoids a second material and an additional draw for every item.
  const {position,normal,uv,skinIndex,skinWeight,wearRegion}=geo.attributes
  let i=base
  for(const {index,end,dye} of ranges)for(;i<base+end;i++){
    const v=(i-base)*STRIDE,x=data[v],y=data[v+1],z=data[v+2],c=data[v+9]
    position.setXYZ(i,x,y,z)
    normal.setXYZ(i,data[v+3],data[v+4],data[v+5])
    uv.setXY(i,dye?-11:-10,0)
    wearRegion.setXYZW(i,(c>>16&255)/255,(c>>8&255)/255,(c&255)/255,dye?1:0)
    skinIndex.setXYZW(i,index,0,0,0)
    skinWeight.setXYZW(i,1,0,0,0)
  }
  const Index=count>65535?Uint32Array:Uint16Array
  const next=new Index(geo.index.count+indices.length)
  next.set(geo.index.array)
  for(let j=0;j<indices.length;j++)next[geo.index.count+j]=base+indices[j]
  geo.setIndex(new BufferAttribute(next,1))
  geo.computeBoundingSphere()
  const select=pack=>geo.setDrawRange(0,pack?next.length:empty)
  select(false)
  return select
}
