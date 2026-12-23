import {scale} from './geo.js'
import {T} from './surfaces.js'

// Interpolate the actual roof section above each end of a vent. A short
// side pitch and the stepped ends of a hayloft need different headroom.
function heightAt(profile,x){
  for(let i=1;i<profile.length;i++){
    const [a,y]=profile[i-1],[b,h]=profile[i]
    if(x>=a&&x<=b)return y+(h-y)*(x-a)/(b-a)
  }
  return 0
}

// Small hexagonal grilles serve the honey loft. Each face uses two
// trapezoids, including in the distant model. The cast rim sits just
// forward of the stone so that its facets stay visible from below.
function comb(k,t,x,z,side,mid,r){
  const point=(s,y,d=.042)=>k.pt(x+s*r,z+side*d,mid+y*r)
  const edge=[[-1,0],[-.5,.866],[.5,.866],[1,0],[.5,-.866],[-.5,-.866]]
  for(const s of [-1,1]){
    const a=point(-1,0),b=point(-.5,.866*s),c=point(.5,.866*s),d=point(1,0)
    k.face(a,b,c,d,t.wood,T.louver,2,1)
    if(k.m)k.m.quad(point(-1,0,.061),point(-.5,.866*s,.061),point(.5,.866*s,.061),point(1,0,.061),
      t.paint,T.screen,6,4)
  }
  if(k.m)for(let i=0;i<6;i++){
    const corner=(j,d)=>point(...edge[j%6],d)
    k.m.quad(corner(i,.003),corner(i,.128),corner(i+1,.128),corner(i+1,.003),t.wood,T.wood)
    k.n.beam(corner(i,.128),corner(i+1,.128),.061,t.stone,T.ashlar,5)
  }
}

function airBrick(k,t,x,z,depth,profile){
  const {wood,paint,stone,id}=t
  // The left press has a timber hoist. The loft hatch and stable monitor
  // occupy the bottom of their gables. Leave their full travel clear.
  if(id==='press'&&x<0||profile.length<3)return
  // Keep the main drying bay at town distance. The narrower second
  // pitch and the two little side grilles only resolve at street scale.
  if(!k.m&&id==='oast'&&x>0)return
  const bottom=id==='stable'?1.218:id==='gambrel'?3.143:.537
  const width=Math.min((profile.at(-1)[0]-profile[0][0])*.286,4.736),r=width*.5
  const top=Math.min(bottom+width*.463,heightAt(profile,-r)-.233,heightAt(profile,r)-.233)
  const h=top-bottom
  if(h<.681)return
  for(const side of [-1,1]){
    const Z=z+side*depth*.5
    if(id==='honey'){
      const R=Math.min(width*.196,h*.499)
      comb(k,t,x,Z,side,bottom+h*.5,R)
      if(k.m)for(const i of [-1,1])comb(k,t,x+i*R*1.763,Z,side,bottom+h*.342,R*.544)
      continue
    }
    const stepped=id==='elevator'||id==='oast'||id==='dairy'||id==='smokehouse'
    const point=(s,y)=>k.pt(x+s*r,Z+side*.042,y)
    if(stepped){
      for(const i of [-1,0,1]){
        const a=i*.671-.263,b=a+.526,high=i?top-h*.346:top
        k.face(point(a,bottom),point(b,bottom),point(b,high),point(a,high),wood,T.louver,1,1)
        if(!k.m)continue
        const centre=x+(a+b)*r*.5,step=(b-a)*r
        k.m.panel(k.q(centre,Z+side*.065),k.u,k.top+bottom,step,high-bottom,paint,T.screen,5,7)
        for(const y of [bottom-.092,high])k.m.box(k.q(centre,Z+side*.074),
          k.top+y,step+.141,.096,.191,stone,T.ashlar,k.u,true)
      }
      continue
    }
    k.face(point(-1,bottom),point(1,bottom),point(1,top),point(-1,top),wood,T.louver,width*.42,1)
    if(!k.m)continue
    const {q,u,m,n}=k,mid=k.top+bottom
    for(const y of [mid-.088,mid+h]){
      m.box(q(x,Z+side*.094),y,width+.209,.092,.209,stone,T.ashlar,u,true)
    }
    const count=width>3?5:3,step=width/count
    for(let j=0;j<count;j++){
      const X=x+(j-(count-1)/2)*step
      const p=d=>q(X,Z+side*d)
      m.panel(p(.073),u,mid+.035,step-.071,h-.063,paint,T.screen,4,Math.ceil(h/.184))
      n.panel(p(.086),u,mid+h*.49,step,h*.514,stone,T.arch)
      for(const s of [-1,1]){
        n.panel(q(X+s*(step*.5-.024),Z+side*.079),u,mid,.048,h,stone,T.ashlar)
      }
    }
  }
}

// Retain the catalogue's structural bays, weather instruments, glass
// sheds and windmill sails. All new masonry lies on the gable ends.
export function farmRoof(k,model,t){
  const {finish,paint,stone,skin,cover}=t
  const pitch=(x,z,d,path,c,tex,wall,material)=>{
    if(tex===T.curtain||tex===T.photovoltaic)return k.cover(x,z,d,path,c,tex,wall,material)
    k.cover(x,z,d,path,cover,skin,finish.c,finish.tex)
    airBrick(k,t,x,z,d,path)
  }
  const block=(x,z,y,w,d,h,c,tex)=>{
    if(tex===T.siding){
      c=finish.c
      tex=finish.tex
    }else if(tex===T.ashlar)c=stone
    k.block(x,z,y,w,d,h,c,tex)
  }
  const drum=(x,z,bands,sides)=>{
    if(model.id==='oast')bands=bands.map(([h,r,c,tex])=>{
      if(tex===T.brick)return [h,r,scale(finish.c,.851),finish.tex]
      if(tex===T.clay)return [h,r,cover,skin]
      if(tex===T.ashlar)return [h,r,stone,tex]
      return [h,r,c,tex]
    })
    k.drum(x,z,bands,sides)
  }
  const tiers=(x,z,bands)=>{
    k.tiers(x,z,bands.map(([y,w,d,c,t])=>[y,w,d,t===T.seam?paint:c,t]))
  }
  model.draw({...k,cover:pitch,block,drum,tiers})
}
