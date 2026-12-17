import {M,rubber,iron,steel,white,ivory,signs} from './mesh.js'

// Kit is centred over the structural rails. Civilian racks end behind
// the light bar, leaving both the flashing lenses and the doors clear.
function base(m,p,x,l,z){
  for(const s of signs){
    const u=x+l*s*.356
    m.box(u,p.roof+.082,0,.065,.061,z*2,iron,M.steel)
    for(const t of signs)m.box(u,p.roof-.018,z*.789*t,.126,.204,.082,rubber,M.rubber)
    m.box(x,p.roof+.124,s*z,l,.066,.061,iron,M.steel)
  }
}
function locker(m,x,y,z,l,w,h,c){
  m.block(x,y+h*.5,z,l,h,w,.052,c,M.steel,.034)
  m.block(x,y+h*.72,z,l+.026,.029,w+.026,.048,rubber,M.rubber)
  if(!m.near)return
  for(const s of signs){
    m.box(x,y+h*.357,z+w*.504*s,l*.314,.047,.041,iron,M.steel)
    for(const d of signs){
      const a=x+d*l*.311
      m.box(a,y+h+.006,z,.042,.021,w,iron,M.steel)
      m.box(a,y+h*.496,z+s*w*.501,.041,h,.047,iron,M.steel)
      m.box(a,y+h*.579,z+s*(w*.5+.023),.056,.064,.029,steel,M.steel)
    }
  }
}
function floodlight(m,x,y,z,d){
  m.beam([x,y-.233,z],[x,y-.047,z],.039,iron,M.steel)
  m.beam([x-.122*d,y,z],[x+.053*d,y,z],.087,rubber,M.rubber,10,.142)
  m.beam([x+.05*d,y,z],[x+.072*d,y,z],.119,ivory,M.head,10,.108)
  if(m.near)for(let i=-1;i<=1;i++)m.box(x+.081*d,y+.059*i,z,.027,.011,i?.204:.242,iron,M.steel)
}
// Field observation hatch with a faceted splash shield, narrow view
// ports and a hinged overhead cover. The existing hatch is its base.
function lookout(m,p,x){
  const h=p.roof
  m.beam([x,h+.022,0],[x,h+.291,0],.468,0xaeaeae,M.paint,10,.417)
  m.beam([x,h+.289,0],[x,h+.421,0],.409,0x233135,M.glass,10,.393)
  m.beam([x,h+.42,0],[x,h+.492,0],.444,white,M.paint,10,.417)
  m.beam([x,h+.49,0],[x,h+.535,0],.327,0xbcbcbc,M.paint,10,.301)
  for(let i=0;i<10;i++){
    const a=i*Math.PI*.2
    m.box(x+.387*Math.cos(a),h+.35,.387*Math.sin(a),.092,.159,.096,white,M.paint)
  }
  if(m.near)m.box(x-.216,h+.541,0,.051,.051,.261,iron,M.steel)
}
export function serviceKit(m,p){
  const {roof,formCut:i,roofW:w}=p
  const {x,l,field}=p.payload.duty
  if(field&&i===1){lookout(m,p,x);return}
  const z=w*.843
  base(m,p,x,l,z)
  if(i===1){
    locker(m,x,roof+.109,0,l*.946,z*1.791,.326,0x494d4f)
    for(const s of signs)m.box(x,roof+.231,s*z*.909,l*.436,.036,.031,0xebad39,M.reflector)
  }else if(i===2){
    const col=field?0x62654a:0xb85930
    for(const s of signs){
      const offset=s*z*.464
      locker(m,x,roof+.107,offset,l*.893,z*.796,s===1?.201:.273,s===1?0x484541:col)
      m.box(x,roof+.232,s*z,l,.038,.041,iron,M.steel)
      for(const d of [-1,0,1])m.box(x+d*l*.478,roof+.193,s*z,.045,.135,.044,iron,M.steel)
    }
    if(field){
      const u=x-l*.329
      m.beam([u,roof+.502,-z*.9],[u,roof+.502,z*.9],.142,0x817457,M.fabric,9)
      for(const s of signs)m.beam([u,roof+.502,z*.49*s],[u,roof+.502,z*.59*s],.151,iron,M.fabric,9)
    }
  }else{
    const a=x-l*.383,b=x+l*.383
    for(const s of signs){
      const t=s*z*.747
      m.bar([a,roof+.094,t],[a,roof+.342,t],.059,.059,iron,M.steel)
      m.bar([a,roof+.342,t],[b,roof+.104,t],.044,.046,steel,M.steel)
      floodlight(m,a,roof+.393,t,field?1:-1)
    }
    m.box(a,roof+.31,0,.072,.08,z*1.61,iron,M.steel)
    if(field){
      m.block(b,roof+.239,0,.344,.284,z*.981,.051,0xbbbbba,M.paint)
      m.beam([b,roof+.369,0],[b,roof+.541,0],.208,0x666c59,M.matte,9,.174)
      m.beam([b,roof+.535,0],[b,roof+.619,0],.181,0x898878,M.matte,9,.088)
      for(const s of signs)m.beam([b,roof+.111,s*z],[b-.184,roof+1.07,s*z*1.19],.023,iron,M.steel,5,.008)
    }else{
      m.block(b,roof+.162,0,.132,.114,z*1.443,.026,iron,M.steel)
      for(let j=-2;j<=2;j++)m.box(b+.071,roof+.161,j*z*.292,.028,.078,z*.238,ivory,M.head)
    }
  }
}
