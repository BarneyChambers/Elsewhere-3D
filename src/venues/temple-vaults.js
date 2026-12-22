import {add,normal,TAU} from '../geo.js'
import {T} from '../mesh.js'

const cinnabar=0xa33323,cedar=0x60331e,jade=0x226354,indigo=0x173f58
const gold=0xd49c45,cream=0xffdb96,redStone=0xad5e3e,sand=0xe9bf8b

function lantern({m,q,y,bar},x,z,h){
  const p=q(x,z)
  const shell=(a,R,b,r,c,t)=>m.pole(p,y+a,b-a,R,c,t,12,r)
  bar([x,z,h],[x,z,3.681],.023,cedar)
  shell(3.57,.157,3.704,.071,gold,T.brass)
  shell(3.437,.264,3.571,.145,cinnabar,T.cloth)
  shell(3.119,.262,3.437,.264,0xff9e51,T.light)
  shell(2.968,.143,3.119,.262,cinnabar,T.cloth)
  shell(2.894,.082,2.974,.152,gold,T.brass)
  shell(2.673,.047,2.895,.017,cinnabar,T.cloth)
  if(!m.coarse)for(let i=0;i<8;i++){
    const a=i*TAU/8,c=Math.cos(a),s=Math.sin(a)
    bar([x+.262*c,z+.262*s,3.115],[x+.264*c,z+.264*s,3.44],.014,cinnabar)
  }
}

function timberHall(k,r,d,top){
  const {m,pt,bar,box}=k
  // Crossed bracket arms spread the roof load out from four lacquered
  // columns. The square lantern well steps inwards toward the centre.
  for(const s of [-1,1]){
    for(const t of [-1,1]){
      const x=s*r,z=t*d
      for(let i=0;i<3;i++){
        const w=.99+i*.626,h=2.839+i*.264
        // The longest arms project into the well, away from the landing.
        const cx=x-s*(w*.5-.268),cz=z-t*(w*.5-.268)
        box(cx,z,h,w,.281,.145,i%2?jade:cinnabar)
        box(x,cz,h+.135,.269,w,.134,i%2?cinnabar:jade)
        for(const sign of [-1,1]){
          box(cx+sign*(w*.5-.093),z,h+.143,.194,.298,.101,gold,T.enamel)
          box(x,cz+sign*(w*.5-.093),h+.263,.295,.177,.078,gold,T.enamel)
        }
      }
      bar([x,z,3.368],[x*.648,z,4.276],.117,cinnabar)
      bar([x,z,3.368],[x,z*.648,4.276],.117,cinnabar)
      box(x,z,4.312,.229,.226,top-5.018,cinnabar)
      box(x,z,top-1.126,.315,.312,.161,gold,T.wood)
      lantern(k,x*.593,z*.853,top-.637)
    }
    box(0,s*d,3.568,r*2+.531,.373,.456,cinnabar)
    box(s*r,0,3.568,.378,d*2+.508,.456,cinnabar)
    box(0,s*(d-.202),3.663,r*2,.051,.204,indigo,T.woodwork)
    box(0,s*d,4.009,r*2+.572,.426,.121,gold,T.wood)
    box(s*r,0,4.009,.428,d*2+.561,.121,gold,T.wood)
    box(0,s*d,4.13,r*2+.51,.418,.201,jade)
    box(s*(r+.092),0,4.094,.224,d*2+.582,.124,jade)
    // The centre layer is deep enough to see from the threshold.
    for(let i=-4;i<=4;i++){
      const x=i*r/4.29
      bar([x,s*d,top-.826],[x*.62,s*d*.604,top-.571],.076,cedar)
    }
  }
  for(let j=0;j<3;j++){
    const f=[1,.62,.39,.14][j],next=[.62,.39,.14][j]
    const h=[top-.824,top-.57,top-.299][j],a=[top-.57,top-.299,top-.101][j]
    for(const s of [-1,1]){
      m.quad(pt(-r*f,d*f*s,h),pt(r*f,d*f*s,h),pt(r*next,d*next*s,a),pt(-r*next,d*next*s,a),j%2?jade:0xaa5337,T.boards,2,1)
      m.quad(pt(r*f*s,-d*f,h),pt(r*f*s,d*f,h),pt(r*next*s,d*next,a),pt(r*next*s,-d*next,a),j%2?jade:0xb9744a,T.boards,2,1)
      box(0,s*d*f,h-.094,2*r*f+.133,.146,.141,jade)
      box(s*r*f,0,h-.094,.145,2*d*f+.133,.14,jade)
      bar([-r*f,d*f*s,h-.119],[r*f,d*f*s,h-.119],.032,gold,T.brass)
    }
  }
  box(0,0,top-.122,r*.29,d*.29,.096,cream,T.light)
}

function oilLamp({m,q,bar,y},x,z,h){
  const p=q(x,z)
  bar([x,z,h],[x,z,2.773],.018,gold,T.metal)
  m.pole(p,y+2.619,.122,.057,gold,T.brass,10,.226)
  m.pole(p,y+2.739,.048,.241,gold,T.brass,10)
  m.pole(p,y+2.781,.307,.053,gold,T.brass,8,.019)
  for(let i=0;i<5;i++){
    const a=i*TAU/5
    m.pole(q(x+.207*Math.cos(a),z+.207*Math.sin(a)),y+2.784,.136,.047,cream,T.light,6,.008)
  }
}

// A stepped stone mandapa. The brackets and lintels project toward the
// inner bay, and the carved rings close around a downward lotus pendant.
function stoneHall(k,r,d,top){
  const {m,q,pt,bar,box,y,u}=k
  for(const s of [-1,1]){
    for(const t of [-1,1])for(const x of [s*r,s*r*.49]){
      const z=t*d
      const inner=Math.abs(x)===r?x-s*.646:x
      box(x,z,3.935,.374,.377,top-4.906,sand,T.ashlar)
      box(x,z,top-1.371,.477,.481,.177,redStone,T.slab)
      box(x,z,2.821,1.084,.925,.214,sand,T.ashlar)
      box(x,z,3.032,1.519,.946,.177,redStone,T.ashlar)
      box(inner,z-t*.209,3.209,1.875,1.032,.212,sand,T.slab)
      for(const side of [-1,1])bar([x,z,2.78],[inner+.837*side,z,3.31],.132,redStone,T.ashlar)
    }
    box(0,s*d,3.417,r*2+.472,.787,.411,redStone,T.ashlar)
    box(s*r,0,3.417,.786,d*2+.665,.41,redStone,T.ashlar)
    box(0,d*s,3.822,r*2+.527,.955,.131,sand,T.slab)
    box(s*r,0,3.822,.927,d*2+.725,.131,sand,T.slab)
    box(0,d*s,top-1.149,r*2+.446,.453,.168,sand,T.slab)
    box(s*r,0,top-1.149,.453,d*2+.319,.168,sand,T.slab)
    for(const t of [-1,1])oilLamp(k,s*1.587,d*t,3.421)
    for(let i=-8;i<=8;i++){
      box(i*r*.119,s*(d-.422),3.5,.229,.082,.236,sand,T.ashlar)
      if(!m.coarse)box(i*r*.119,s*(d-.468),3.568,.083,.019,.089,gold,T.brass)
    }
  }
  const n=16
  const ring=(i,f,h)=>[r*f*Math.sin(i*TAU/n),d*f*Math.cos(i*TAU/n),h]
  for(let j=0;j<6;j++){
    const h=top-1.012+j*.132,f=1-j*.138,b=f-.139
    const c=j%2?redStone:sand
    for(let i=0;i<n;i++){
      const a=ring(i,f,h),e=ring(i+1,f,h)
      const x=ring(i,b,h),z=ring(i+1,b,h)
      m.quad(pt(...a),pt(...e),pt(...z),pt(...x),c,T.slab)
      m.quad(pt(...x),pt(...z),pt(...ring(i+1,b,h+.135)),pt(...ring(i,b,h+.135)),j%2?sand:redStone,T.ashlar)
      if(!m.coarse)bar(x,z,.023,gold,T.brass)
    }
  }
  // A narrow two-tone stone inlay follows the edges of the inner bay.
  for(const sign of [-1,1]){
    m.flat(q(sign*1.621,0),u,y+.012,.124,d*2+.114,sand,T.slab)
    m.flat(q(sign*1.621,0),u,y+.016,.051,d*2+.114,redStone,T.slab)
    m.flat(q(0,sign*d),u,y+.013,3.371,.107,sand,T.slab)
    m.flat(q(0,sign*d),u,y+.017,3.371,.045,redStone,T.slab)
  }
  const centre=q(0,0)
  m.pole(centre,y+top-.542,.462,.071,gold,T.brass,12,.994)
  for(let i=0;i<12;i++){
    const x=i*TAU/12,ax=add(u.map(a=>a*Math.cos(x)),normal(u),Math.sin(x))
    const p=add(centre,ax,.412)
    m.pole(p,y+top-.439,.271,.067,sand,T.slab,8,.215)
  }
  m.pole(centre,y+top-.683,.279,.038,cream,T.light,8,.125)
}

export function templeVault(k,room,r,d,top){
  if(room.venue==='pagoda')timberHall(k,r,d,top)
  else stoneHall(k,r,d,top)
}
