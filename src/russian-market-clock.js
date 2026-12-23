import {add,at,basis,dir,normal,TAU} from './geo.js'
import {T} from './surfaces.js'

const red=0x9f503a,stone=0xe2ceac,trim=0xf1dfb7,slate=0x303d40,patina=0x36685e
const brass=0xd5a54e,bronze=0x8a683a,sides=[-1,1]

// The market clock stands in the existing basin, between its eight
// jets. The four faces surround the same night light and impact column.
export function marketClock(u){
  return (tile,p,y)=>{
    const m=tile.base,n=tile.near,v=normal(u),q=basis(p,u)
    const block=(z,w,h,c,t=T.slab)=>m.box(p,y+z,w,h,w,c,t,u,true)
    const drum=(z,h,r,top,c,t=T.metal)=>m.pole(p,y+z,h,r,c,t,12,top)
    drum(-.13,.334,1.766,1.692,stone,T.slab)
    drum(.19,.243,1.687,1.498,slate,T.slab)
    block(.407,2.439,.281,stone)
    block(.672,2.094,4.956,red,T.brick)
    block(1.107,2.288,.124,trim)
    block(4.946,2.268,.172,trim)
    block(5.609,2.516,.286,stone)
    block(5.88,2.824,.184,slate,T.metal)
    block(6.053,2.641,2.809,red,T.brick)
    block(8.851,2.857,.172,trim)
    block(9.012,3.177,.134,patina,T.metal)
    for(const a of sides)for(const b of sides){
      m.box(q(a*.986,b*.986),y+.724,.344,4.935,.344,trim,T.slab,u)
      m.box(q(a*1.243,b*1.243),y+6.018,.243,2.844,.243,stone,T.slab,u)
    }
    for(const axis of [u,v,[-u[0],-u[1]],[-v[0],-v[1]]]){
      const k=basis(p,axis),pt=(x,z,b)=>at(k(x,z),y+b)
      const band=(x,z,b,w,h,d,c,t)=>n.box(k(x,z),y+b,w,h,d,c,t,axis,true)
      m.panel(k(0,1.057),axis,y+1.876,1.201,2.185,slate,T.louver,1,2)
      m.tri(pt(-.589,1.057,4.061),pt(.589,1.057,4.061),pt(0,1.057,4.581),slate,T.louver)
      for(const s of sides){
        band(s*.583,1.091,1.812,.143,2.273,.148,stone,T.slab)
        n.beam(pt(s*.583,1.093,4.061),pt(0,1.093,4.616),.113,stone,T.slab,5)
        band(s*.203,1.071,1.882,.048,2.397,.047,bronze,T.metal)
      }
      band(0,1.11,1.738,1.413,.158,.213,trim,T.slab)
      for(let i=-2;i<=2;i++)band(i*.381,1.124,5.334,.173,.317,.191,stone,T.slab)
      m.beam(pt(0,1.293,7.452),pt(0,1.394,7.452),1.126,brass,T.brass,20,1.097,true)
      m.panel(k(0,1.409),axis,y+6.444,2.016,2.016,trim,T.clock)
      // Sloping steeple, with a louvred lantern in the shoulder.
      const a=pt(-1.614,1.614,9.116),b=pt(1.614,1.614,9.116)
      m.quad(a,b,pt(.633,.633,10.731),pt(-.633,.633,10.731),patina,T.seam,3,2)
      m.beam(a,pt(-.633,.633,10.731),.037,brass,T.metal,5)
      band(0,1.397,9.435,.901,.088,.134,stone,T.slab)
      n.tri(pt(-.399,1.419,9.512),pt(.399,1.419,9.512),pt(0,1.419,9.978),slate,T.louver)
      for(const s of sides){
        n.beam(pt(s*.431,1.463,9.464),pt(0,1.463,10.026),.038,trim,T.metal,5)
        n.tri(pt(0,1.463,10.026),pt(s*.431,1.463,9.464),pt(0,1.06,10.026),patina,T.seam)
      }
    }
    drum(10.669,.163,.913,.861,patina)
    for(let j=0;j<8;j++){
      const a=add(p,dir(j*TAU/8),.693)
      m.pole(a,y+10.727,1.218,.072,stone,T.slab,6,.064)
    }
    drum(11.038,.123,.477,.416,brass,T.brass)
    drum(11.148,.478,.419,.178,bronze,T.brass)
    drum(11.615,.308,.088,.081,brass)
    drum(11.864,.127,.892,.904,brass,T.brass)
    drum(11.984,1.177,.899,.121,patina)
    drum(13.136,.238,.128,.173,brass,T.brass)
    drum(13.368,.49,.039,.018,bronze)
    const vane=(x,z=0)=>at(q(x*.8,x*.6),y+13.617+z)
    n.beam(vane(-.556),vane(.668),.037,brass,T.brass,4)
    for(const s of sides)n.tri(vane(0),vane(.78),vane(.467,s*.177),brass,T.brass)
    tile.solid(p,p,y,13.87,null,1.36)
    tile.lights.push({p,y:y+7.45,kind:'room'})
  }
}

// A fluted stone flower occupies the smaller bowls. Their rim, water
// access and solid centre are still provided by the common fountain.
export function marketFlower(u){
  return (tile,p,y,radius)=>{
    const m=tile.base,n=tile.near,q=basis(p,u)
    const tier=(z,h,r,b,c,t=T.slab)=>m.pole(p,y+z,h,r,c,t,12,b)
    tier(-.09,.243,1.006,.979,stone)
    tier(.147,.173,.787,.612,slate,T.metal)
    tier(.305,.536,.624,.264,bronze,T.brass)
    tier(.833,.428,.231,.187,patina,T.metal)
    tier(1.257,.372,.223,.028,brass,T.brass)
    const tip=(j,r,h)=>at(q(r*Math.cos(j*TAU/12),r*Math.sin(j*TAU/12)),y+h)
    for(let j=0;j<12;j++){
      const z=j%2?.723:1.178,r=j%2?1.193:.842
      const a=tip(j-.5,.481,z*.842),b=tip(j+.5,.481,z*.842),end=tip(j,r,z+.239)
      m.quad(tip(j,.319,.432),a,end,b,j%2?patina:brass,T.enamel)
      n.beam(a,end,.021,brass,T.brass,4)
      n.beam(b,end,.021,brass,T.brass,4)
      if(j%2===0)continue
      const wave=t=>tip(j,r+(.725*radius-r)*t,(z+.21)*(1-t)+1.876*t*(1-t)+.017)
      for(let i=0;i<6;i++)m.beam(wave(i/6),wave((i+1)/6),.032,0x8cbfc1,T.pool,4)
    }
  }
}
