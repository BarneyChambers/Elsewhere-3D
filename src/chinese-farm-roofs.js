import {scale} from './geo.js'
import {T} from './surfaces.js'
import {kiln,sailMill} from './chinese-farm-machinery.js'

const ash=0x44484a,iron=0x3a3c3d,chalk=0xddd5bb,wood=0x65402d
const sides=[-1,1]

// The cap rises in short steps over the diagonal rake. Keep its masonry
// outside the supporting profile. Both views use the same break points.
function coping(k,x,z,path,stepped,finish){
  const {roof,trim,c}=finish,steps=[]
  for(let i=1;i<path.length;i++){
    const [a,h]=path[i-1],[b,H]=path[i]
    if(!stepped){
      k.section(x,z,.327,[[a,h-.122],[a,h+.109],[b,H+.109],[b,H-.122]],roof,T.greyTile)
      if(k.n)k.n.beam(k.pt(x+a,z,h+.096),k.pt(x+b,z,H+.096),.073,trim,T.clay,5)
      continue
    }
    const count=Math.max(1,Math.min(5,Math.ceil(Math.abs(H-h)/1.093)))
    for(let j=0;j<count;j++){
      const w=(b-a)/count,l=x+a+j*w,r=l+w
      const top=h+(H-h)*(j+(H>h?1:0))/count+.313
      const previous=steps.at(-1)
      if(previous&&Math.abs(previous.top-top)<.001)previous.r=r
      else steps.push({l,r,top})
    }
  }
  for(let i=0;i<steps.length;i++){
    const {l,r,top}=steps[i],X=(l+r)/2,w=r-l
    if(k.m){
      k.block(X,z,0,w,.224,top,c,T.limewash)
      k.block(X,z,top,w+.194,.43,.153,roof,T.greyTile)
      k.block(X,z,top-.08,w+.058,.316,.08,trim,T.stone)
    }else{
      const pt=(a,d,h)=>k.pt(a,z+Math.sign(z)*d,h)
      for(const d of [-.112,.112])k.face(pt(l,d,0),pt(r,d,0),pt(r,d,top),pt(l,d,top),c,T.limewash)
      k.face(pt(l,.215,top),pt(r,.215,top),pt(r,.215,top+.153),pt(l,.215,top+.153),roof,T.greyTile)
      k.face(pt(l,.215,top+.153),pt(r,.215,top+.153),pt(r,-.215,top+.153),pt(l,-.215,top+.153),roof,T.greyTile)
    }
    for(const s of sides){
      const low=steps[i+s]?.top||0
      if(low>=top)continue
      const end=X+s*(w*.5+.084)
      if(k.m)k.tiers(end,z,[[top+.138,.197,.421],[top+.319,.132,.186,roof,T.greyTile]])
      else{
        const pt=(d,h)=>k.pt(X+s*w*.5,z+d,h)
        k.face(pt(-.112,low),pt(.112,low),pt(.112,top),pt(-.112,top),c,T.limewash)
        k.face(pt(-.195,top),pt(.195,top),pt(.093,top+.319),pt(-.093,top+.319),roof,T.greyTile)
      }
    }
  }
}

// Return the ridge into a saddle at both ends. The raised tips are
// outside walkable roof space. Central skylights and vents stay exposed.
function saddle(k,x,z,h,s,finish){
  const {pt,face}=k,roof=finish.roof
  let last
  for(const [d,a,w] of [[-1.332,.093,.173],[-.282,.178,.152],[.229,.388,.121],[.473,.681,.053]]){
    const y=h+a,b=d<0?h-.199:y-.244
    const row=[pt(x-w,z+s*d,b),pt(x-w,z+s*d,y),pt(x+w,z+s*d,y),pt(x+w,z+s*d,b)]
    if(last){
      for(let j=0;j<4;j++){
        const next=(j+1)%4
        face(last[j],row[j],row[next],last[next],j===1?scale(roof,1.27):roof,T.greyTile)
      }
    }
    last=row
  }
  face(...last,roof,T.clay)
}

function loft(k,id,x,z,h,span,finish){
  if(!k.m||h<1.882)return
  const {m,n,u,q,pt,top}=k,s=Math.sign(z),{trim}=finish
  const hoist=id==='gambrel',store=id==='press'||hoist,vent=id==='stable'||id==='smokehouse'
  const width=store?Math.min(3.045,span*.28):vent?Math.min(3.382,span*.346):Math.min(1.922,span*.183)
  const height=Math.min(h*.411,hoist?2.393:1.199),y=top+h*.231
  const Z=z+s*.079
  m.box(q(x,Z),y,width,height,.15,store?wood:iron,store?T.boards:T.louver,u)
  for(const j of [-1,0,1]){
    n.box(q(x+j*width*.478,Z+s*.098),y-.034,.099,height+.068,.097,trim,T.wood,u)
    n.box(q(x,Z+s*.103),y+(j+1)*height*.5-.051,width+.147,.102,.111,trim,T.wood,u)
  }
  if(store){
    for(const a of sides)n.beam(pt(x+a*width*.432,Z+s*.145,y-top+.063),
      pt(x,Z+s*.145,y-top+height-.071),.059,trim,T.wood,4)
    if(hoist){
      const level=y-top+height+.49
      m.beam(pt(x,z,level),pt(x,z+s*1.093,level),.139,wood,T.wood,4)
      n.beam(pt(x,z+s*.873,level),pt(x,z+s*.873,level-1.096),.023,iron,T.metal,5)
      n.beam(pt(x-.08,z+s*.873,level-1.093),pt(x+.08,z+s*.873,level-1.093),.061,iron,T.metal,6)
    }
  }
  if(!store&&id!=='stable'){
    for(const side of sides){
      const panelWidth=Math.min(span*.121,width*.46)
      n.panel(q(x+side*(width+panelWidth+.285)*.5,Z),u,y+.147,panelWidth,height*.623,
        trim,vent?T.louver:T.fret,panelWidth*3,2)
    }
  }
}

function gable(k,id,x,d,path,finish){
  const top=Math.max(...path.map(p=>p[1])),peaks=path.filter(p=>p[1]===top)
  const width=path.at(-1)[0]-path[0][0],full=path.length>=3
  const stepped=full&&finish.stepped
  for(const s of sides){
    const z=s*(d*.5+.098)
    coping(k,x,z,path,stepped,finish)
    if(!full)continue
    if(!stepped&&id!=='stable')for(const [a,h] of peaks)saddle(k,x+a,s*d*.5,h,s,finish)
    loft(k,id,x+peaks.reduce((v,p)=>v+p[0],0)/peaks.length,s*(d*.5+(stepped?.207:0)),top,width,finish)
  }
}

function greenhouse(k,x,d,path){
  if(!k.n)return
  const {pt,n}=k,[[a,h],[b,H]]=path
  for(let j=-3;j<=3;j++){
    const z=d*j*.163
    n.beam(pt(x+a,z,h+.056),pt(x+b,z,H+.054),.057,chalk,T.metal,4)
  }
  for(let i=1;i<=3;i++){
    const q=i/4
    n.beam(pt(x+a+(b-a)*q,-d*.5,h+(H-h)*q+.045),pt(x+a+(b-a)*q,d*.5,h+(H-h)*q+.045),.034,iron,T.metal,4)
  }
}

export function farmRoof(k,model,finish){
  const {id}=model
  // The original workshop specifies each bay, pitch, chimney position,
  // mill radius and tank footprint. Only replace its architectural dress.
  const local={...k,m:null,n:null,millSails:false,cover(x,z,d,path,c,t){
    if(t===T.curtain){
      k.cover(x,z,d,path,c,t,0x648a86,T.frosted)
      greenhouse(k,x,d,path)
      return
    }
    k.cover(x,z,d,path,finish.roof,finish.skin,finish.c,T.limewash)
    gable(k,id,x,d,path,finish)
  }}
  if(id==='oast'){
    local.drum=(x,z,bands)=>kiln(k,x,z,bands[0][1],bands[1][0])
    local.block=()=>{} // the old rotating kiln vane
  }
  if(id==='mill')local.drum=(x,z,bands)=>sailMill(k,x,z,bands[0][1])
  if(id==='gambrel'||id==='elevator'||id==='stable'){
    local.tiers=(x,z,[[y,w,d],[h]])=>{
      const end=id==='gambrel'
      k.tiers(x,z,[[y-.039,w,d],[y+.095,w,d,wood,T.wood],[y+.193,w*1.071,d*1.014,ash,T.greyTile],
        [h-.269,w*.266,d*(end?.38:.978),finish.roof,T.greyTile],[h,.181,d*(end?.32:.976),ash,T.clay]])
      if(end)k.block(x,z,y-.88,w*.954,d*.947,.861,iron,T.louver)
    }
  }
  if(id==='dairy'&&k.m)local.drum=(x,z,bands,n)=>{
    k.drum(x,z,bands,n)
    k.m.beam(k.pt(x,z,6.622),k.pt(x,0,6.622),.14,iron,T.metal,7)
    if(z>0)k.m.beam(k.pt(x,0,1.178),k.pt(x,0,6.65),.119,iron,T.metal,7)
  }
  model.draw(local)
}
