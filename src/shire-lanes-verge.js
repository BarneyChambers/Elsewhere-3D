import {add,at,dir,dist2,gridHash,noise,normal,random,scale,TAU} from './geo.js'
import {T} from './mesh.js'

// A folded ribbon catches the sun on one side of each blade. The lower
// layer of the bank is the existing cutout grass, with only the taller
// sprays and flower heads needing close geometry.
function tuft(n,p,y,tone,height,r){
  const angle=r(0,TAU)
  for(let j=0;j<4;j++){
    const u=dir(angle+j*2.39),v=normal(u),h=height*r(.84,1.36)
    const foot=at(add(p,u,.064),y-.033)
    const mid=add(p,u,h*.317),tip=at(add(p,u,h*r(.48,.71)),y+h)
    const w=r(.008,.019),crease=at(add(mid,u,.011),y+h*.54)
    for(const s of [-1,1]){
      const fold=at(add(mid,v,w*s),y+h*.55)
      const c=scale(tone,s<0?.88:1.19)
      n.tri(foot,fold,crease,c)
      n.tri(crease,fold,tip,scale(c,1.13))
    }
  }
}

function umbels(n,p,y,h,r){
  const u=dir(r(0,TAU)),v=normal(u),c=add(p,u,h*.22),top=y+h
  const fork=at(add(p,u,h*.15),y+h*.72)
  n.beam(at(p,y-.03),fork,.006,0x818c51,T.solid,3,.004)
  for(let i=-1;i<=1;i++){
    const q=add(c,v,i*.094),z=top-Math.abs(i)*r(.058,.095)
    const flower=at(q,z)
    n.beam(fork,flower,.0038,0x94a45d,T.solid,3,.0023)
    // Cow parsley has a loose cluster of smaller, nearly flat heads.
    for(let j=0;j<5;j++){
      const axis=dir(j*TAU/5),across=normal(axis),outer=add(q,axis,.036)
      const a=at(add(outer,across,-.017),z+.012),b=at(add(outer,across,.017),z+.012)
      n.quad(flower,a,at(add(q,axis,.05),z+.016),b,j%2?0xddd8b3:0xf3efdc)
    }
  }
}

function flowers(n,p,y,h,r){
  const petal=r.pick([0xd6a32d,0xf4c643,0xf0e1c9,0xbb6a83])
  for(let j=0;j<3;j++){
    const u=dir(r(0,TAU)),v=normal(u),c=add(p,u,r(.059,.171)),z=y+r(.79,1.02)*h
    const stem=at(c,z)
    n.tri(at(add(p,v,-.008),y-.013),at(add(p,v,.008),y-.013),stem,0x759049)
    for(let i=0;i<4;i++){
      const ray=dir(i*1.57+j),side=normal(ray),a=add(c,ray,.024)
      n.tri(stem,at(add(a,side,-.013),z+.018),at(add(a,side,.013),z+.011),scale(petal,.91+.048*i))
    }
  }
}

// Pitch the last few metres of a dry shoulder beside a stone parapet.
// Flush, unequal slabs shed runoff into the bank without placing a new
// obstacle in the road or continuing the wing wall across a junction.
function threshold(tile,q,start,pitch,tone,r){
  const left=start+.01,right=start+pitch-.01
  const a=q(left,.018),b=q(right,.018),c=q(right,r(.32,.53)),d=q(left,r(.32,.53))
  const top=(p,h)=>at(p,tile.h(p)+h)
  const l=top(a,.04),e=top(b,.04),f=top(c,.063),g=top(d,.063)
  const colour=scale(tone,r(.75,.94)),edge=scale(colour,.63)
  tile.base.quad(l,g,f,e,colour,T.dressedStone)
  tile.base.quad(top(a,-.12),l,e,top(b,-.12),edge,T.dressedStone)
  tile.base.quad(g,top(d,-.12),top(c,-.12),f,edge,T.dressedStone)
  tile.near.quad(l,top(a,-.09),top(d,-.09),g,edge,T.dressedStone)
  tile.near.quad(e,top(b,-.09),top(c,-.09),f,edge,T.dressedStone)
}

export function grassBank(tile,{q,u,out,pitch,seed,room,bridges},cells){
  const n=tile.near
  for(const {j} of cells){
    const r=random(gridHash(seed,j,1231))
    const mid=(j+.5)*pitch,apron=q(mid,.27)
    const bridge=bridges.find(b=>dist2(b.p,apron)<6.82**2)
    if(bridge&&room(apron,.838)===2){
      if(tile.owns(apron))threshold(tile,q,j*pitch,pitch,bridge.tone,r)
      continue
    }
    const x=mid+r(-.24,.24)*pitch
    const p=q(x,r(.38,.92)),lush=noise(seed,p[0]*.17,p[1]*.17)
    if(!tile.owns(p)||r()>.61+lush*.42||room(p,.61)!==2)continue
    const y=tile.h(p),h=r(.163,.36)+lush*.114
    const tone=r.pick([0x697d3c,0x768747,0x728046,0x8b9043,0x596f3b,0x747840])
    // Leave a little wear along the asphalt and let the taller growth
    // resume farther back. A gap in the hedge never becomes a hedge here.
    const w=r(.69,1.11)
    tile.base.panel(p,u,y-.071,w,h+.075,tone,T.weeds)
    n.panel(p,out,y-.092,w*.68,h+.079,scale(tone,.87),T.weeds)
    const back=add(p,out,.19)
    n.panel(back,u,tile.h(back)-.046,w*.8,h*1.17,scale(tone,1.1),T.weeds)
    if(r()<.49)tuft(n,p,y,tone,h,r)
    const choice=r()
    if(choice<.125)umbels(n,p,y,h+r(.19,.34),r)
    else if(choice<.285)flowers(n,p,y,h+.1,r)
    if(r()<.16){
      const chip=q(x,.095),z=tile.h(chip)
      n.tri(at(add(chip,u,-.105),z-.013),at(add(chip,u,.116),z+.012),
        at(add(chip,out,.133),z+.064),0x8c806a,T.dressedStone)
    }
  }
}
