import {kestrelMesh} from './kestrel-mesh.js'
import {Batch,T,norm,STRIDE} from './mesh.js'
import {airframes,liveries} from './airframes.js'
import {clamp,mix,TAU} from './geo.js'

const pearl=0xb0bdc1,steel=0x65727b,rubber=0x202329,chrome=0xc8cdd0,glass=0x214454

// Lathe with an independent vertical offset at each section. Normals and
// joins follow the contour from tapered tail cone to cockpit and nose.
function loft(m,stations,n,c,z=0,stripe){
  for(let i=1;i<stations.length;i++){
    // Keep panel boundaries crisp by splitting only the vertices where
    // paint changes. Normals still interpolate smoothly across each seam.
    function section(j,color){
      const t=j*TAU/n,cy=Math.cos(t),cz=Math.sin(t)
      const pair=[]
      for(let k=0;k<2;k++){
        const index=i-1+k,[x,y,r]=stations[index]
        const l=stations[Math.max(0,index-1)],h=stations[Math.min(stations.length-1,index+1)]
        const normal=norm([(l[2]-h[2]+cy*(l[1]-h[1]))/(h[0]-l[0]),cy,cz])
        pair.push(m.vertex([x,y+cy*r,z+cz*r],normal,x*.34,t*.5,T.metal,color))
      }
      return pair
    }
    let last,paint
    for(let j=1;j<=n;j++){
      const color=stripe?stripe(j,i):c
      const a=last&&paint===color?last:section(j-1,color),b=section(j,color)
      m.indices.push(a[0],b[0],b[1],a[0],b[1],a[1])
      paint=color;last=b
    }
  }
}
function fuselage(m,d,tones,small){
  const [tail,sash,under]=tones,L=d.length,R=d.body/2,Y=d.axis
  const profile=small?[
    [-.494,.43,.012],[-.476,.41,.19],[-.16,.11,.86],[-.09,.02,1],[.175,0,1],
    [.218,-.094,.91],[.284,-.254,.715],[.368,-.249,.67],[.418,-.213,.59],[.445,-.161,.501],[.458,-.14,.03]
  ]:[
    [-.5,.47,.014],[-.475,.43,.15],[-.406,.325,.5],[-.291,.075,.881],[-.217,0,1],
    [.303,0,1],[.373,-.014,.977],[.417,-.122,.839],[.462,-.207,.589],[.487,-.255,.349],
    [.498,-.262,.133],[.5,-.26,.014]
  ]
  const sections=profile.map(([x,y,r])=>[x*L,Y+y*R,r*R])
  loft(m,sections,32,pearl,0,(j,i)=>{
    const a=Math.min(j,33-j)
    return a>=12?under:a===11?sash:a===10||a===9&&i<=3?tail:pearl
  })
  // The glazing follows the curved sections instead of using flat quads
  // floating beyond the fuselage. The front mask wraps around the nose.
  for(const side of [-1,1]){
    function point(x,h,rise){
      let i=1
      while(i<profile.length-1&&profile[i][0]<x)i++
      const a=profile[i-1],b=profile[i],t=clamp((x-a[0])/(b[0]-a[0]))
      const r=R*mix(a[2],b[2],t)+rise
      return [x*L,Y+mix(a[1],b[1],t)*R+r*h,side*r*Math.sqrt(1-h*h)]
    }
    function pane(left,right,low,high,shear=0,pad=.018,tint=glass,offset=0){
      const rows=Math.max(2,Math.ceil((high-low)*R/.3))
      for(const frame of [true,false]){
        const d=frame?pad:0,ext=d/L
        const h1=low-d/R,h2=high+d/R,rise=(frame?.026:.039)+offset
        const steps=Math.ceil((right-left)*L/.46)
        for(let j=0;j<steps;j++){
          for(let k=0;k<rows;k++){
            const y1=mix(h1,h2,k/rows),y2=mix(h1,h2,(k+1)/rows)
            const lo=mix(left-ext,right+ext,j/steps),hi=mix(left-ext,right+ext,(j+1)/steps)
            m.quad(point(lo+k*shear/rows,y1,rise),point(hi+k*shear/rows,y1,rise),
              point(hi+(k+1)*shear/rows,y2,rise),point(lo+(k+1)*shear/rows,y2,rise),
              frame?rubber:tint,frame||tint!==glass?T.metal:T.glass)
          }
        }
      }
    }
    if(small){
      pane(-.074,.033,.044,.785,-.014)
      pane(.053,.224,.044,.785,-.046)
      for(const x of [.041,-.087,.235])m.beam(point(x,-.61,.016),point(x,0,.016),.012,steel,T.metal)
      m.beam(point(.056,-.074,.017),point(.098,-.074,.017),.024,chrome,T.metal)
    }else{
      const h=d.prop?.37:.232
      for(let i=0;i<Math.floor(L*.624);i++){
        const x=.284-i*.846/L
        if(x<-.249)break
        pane(x-.341/L,x,.066,h+.066,0,.024)
      }
      for(const x of [-.276,.329]){
        const half=Math.min(.537/L,.019)
        pane(x-half,x+half,-.411,.544,0,.021,pearl)
        pane(x-.134/L,x+.134/L,.082,.265,0,.02,glass,.045)
        m.beam(point(x-.117/L,-.119,.056),point(x+.117/L,-.119,.056),.029,steel,T.metal)
      }
      pane(.369,.402,.141,.591,-.007)
      pane(.408,.439,.155,.661,-.017)
    }
    // Compound-curved front windows share the exact cross-sections of the
    // nose. The glareshield, top edge and centre post follow the same grid.
    function wind(t,k){
      const a=small?mix(.238,.19,k):mix(.444,.427,k)
      const b=small?mix(.284,.168,k):mix(.48,.431,k)
      const angle=mix(Math.asin(small?mix(.046,.795,k):mix(.158,.651,k)),Math.PI/2,t)
      return point(mix(a,b,t),Math.sin(angle),.037)
    }
    for(let j=0;j<8;j++){
      const a=j/8,b=(j+1)/8
      for(let i=0;i<3;i++){
        const low=i/3,high=(i+1)/3
        m.quad(wind(a,low),wind(b,low),wind(b,high),wind(a,high),glass,T.glass)
        if(j===0||j===7&&side===1){
          const t=j===0?0:1
          m.beam(wind(t,low),wind(t,high),small?.018:.031,steel,T.metal,4)
        }
      }
      for(const edge of [0,1])m.beam(wind(a,edge),wind(b,edge),.017,rubber,T.metal,3)
    }
  }
}
// One gently cambered airfoil per station, with an actual leading edge,
// trailing edge, dihedral and inset control surfaces.
function foil(m,rows,side,color,tips){
  const shape=[[0,0],[.057,.72],[.28,1],[.69,.48],[1,.068],[.69,-.25],[.18,-.31],[.043,-.248]]
  function pt(row,index){
    const [z,x,chord,y,t]=row,[u,v]=shape[index%shape.length]
    return [x-u*chord,y+t*v,z*side]
  }
  for(let i=1;i<rows.length;i++){
    const a=rows[i-1],b=rows[i]
    for(let j=0;j<shape.length;j++){
      const tint=i===rows.length-1?tips:j===0?chrome:j===3?0x77878c:color
      m.quad(pt(a,j),pt(a,j+1),pt(b,j+1),pt(b,j),tint,T.metal)
    }
    if(i===rows.length-1)for(let j=1;j<shape.length-1;j++)m.tri(pt(b,0),pt(b,j),pt(b,j+1),tips,T.metal)
    const mark=pt(a,3),end=pt(b,3)
    m.beam(mark,end,.022,steel,T.solid,3)
    if(i>1)m.beam(mark,pt(a,4),.017,steel,T.solid,3)
  }
}

function wing(m,d,tones,small,highTail){
  const [tail,sash]=tones,L=d.length,h=d.wing,b=d.span/2,prop=d.prop
  const chord=small?.198:prop?.184:.232
  const sweep=small?.029:prop?.048:.25
  const tip=h+(small?.19:b*.074)
  for(const s of [-1,1]){
    const station=t=>[t*b,L*(.133-sweep*t),L*chord*(1-(small?.29:.72)*t),mix(h,tip,t),L*.017*(1-.77*t)]
    foil(m,[station(0),station(.24),station(.65),station(.906),station(1)],s,0x8b999e,tail)
    const [,x,w]=station(1)
    if(!prop){
      m.quad([x,tip,b*s],[x-w,tip,b*s],[x-w*.91,tip+L*.046,b*1.036*s],[x-w*.42,tip+L*.046,b*1.036*s],tail,T.metal)
      m.quad([x-w*.42,tip+L*.046,b*1.036*s],[x-w*.91,tip+L*.046,b*1.036*s],[x-w*.894,tip+L*.04,b*1.034*s],[x-w*.357,tip+L*.04,b*1.034*s],sash,T.metal)
      for(const a of [.39,.57,.74]){
        const [z,fore,length,y]=station(a)
        m.beam([fore-length*.44,y-.04,s*z],[fore-length*1.15,y-.1,s*z],.114,chrome,T.metal,6,.026,true)
      }
    }
    m.pole([x-w*.23,b*s],tip,.103,prop?.051:.093,s<0?0xff3131:0x35ef76,T.light,6)
    if(small){
      for(const dx of [-.48,.81])m.beam([.33,.97,s*.46],[dx,h,3.23*s],.043,pearl,T.metal)
      m.beam([.74,h+.034,2.34*s],[1.04,h+.04,2.34*s],.092,0xfff7d8,T.light,7,.107,true)
    }
    const t=highTail?d.height*.962:d.axis+d.body*.24
    foil(m,[[0,-L*.312,L*.169,t,L*.01],[b*.34,-L*.401,L*.089,t+.29,L*.008],
      [b*.365,-L*.406,L*.077,t+.329,L*.006]],s,0x879599,tail)
  }
  const fin=[
    [-.258*L,d.axis],[-.489*L,d.axis+d.body*.218],[-.494*L,d.height],[-.423*L,d.height],
    [-.339*L,d.axis+(d.height-d.axis)*.365]
  ]
  const thickness=x=>Math.max(.029,d.body*.047-(x[1]-d.axis)*.012)
  for(const s of [-1,1]){
    const cap=i=>[...fin[i],thickness(fin[i])*s]
    for(let i=1;i<4;i++)m.tri(cap(0),cap(i),cap(i+1),tail,T.metal)
    const emblem=(a,t)=>[-L*(.45+a*.036-(1-t)*.079),mix(d.axis,d.height,t),s*(thickness([0,mix(d.axis,d.height,t)])+.012)]
    m.quad(emblem(.27,.49),emblem(.92,.54),emblem(.33,.882),emblem(-.28,.789),sash,T.metal)
    m.quad(emblem(.84,.58),emblem(1.09,.62),emblem(.64,.881),emblem(.48,.833),pearl,T.metal)
    m.quad(emblem(.24,.49),emblem(-.22,.53),emblem(-.75,.719),emblem(-.24,.667),pearl,T.metal)
  }
  for(let i=0;i<5;i++){
    const a=fin[i],b=fin[(i+1)%5]
    m.quad([...a,thickness(a)],[...a,-thickness(a)],[...b,-thickness(b)],[...b,thickness(b)],tail,T.metal)
  }
  m.pole([-.456*L,0],d.height,.11,.071,0xff3433,T.red,6)
}

function engines(m,d,tones,small){
  const L=d.length,props=[]
  if(small){
    const h=d.axis-.15*d.body*.5
    m.beam([.435*L,h,0],[.485*L,h,0],.28,tones[0],T.metal,10,.176,true)
    m.beam([.476*L,h,0],[L*.501,h,0],.169,chrome,T.metal,10,.024,true)
    props.push({x:L*.47,y:h,z:0,r:1.024})
    return props
  }
  const r=L*(d.prop?.033:.026)
  for(const s of [-1,1]){
    const z=s*d.span*(d.prop?.16:.203),x=L*(d.prop?.175:.141),h=d.prop?d.wing-.262:d.wing-r*1.042
    m.box([x-r*1.23,z],h,r*2.26,d.wing-h+.34,r*.51,chrome,T.metal)
    loft(m,[[x-3.6*r,h,.53*r],[x-2.64*r,h,.82*r],[x-1.44*r,h,r],[x-.154*r,h,.977*r],[x,h,.883*r]],16,tones[0],z)
    m.beam([x-3.72*r,h,z],[x-3.41*r,h,z],r*.52,steel,T.metal,12,.61*r,true)
    m.beam([x-3.731*r,h,z],[x-3.676*r,h,z],r*.41,rubber,T.solid,12,r*.41,true)
    m.beam([x-r*.164,h,z],[x,h,z],r*.982,chrome,T.metal,16,r*.914,true)
    m.beam([x,h,z],[x+.016,h,z],r*.791,0x1b2028,T.solid,16,r*.771,true)
    if(d.prop){
      m.beam([x+.01,h,z],[x+r*.689,h,z],r*.61,chrome,T.metal,10,r*.089,true)
      props.push({x:x+r*.279,y:h,z,r:r*2.81})
    }else{
      const tip=(a,k)=>[x+.021,h+Math.cos(a)*r*k,z+Math.sin(a)*r*k]
      for(let i=0;i<12;i++){
        const a=TAU*i/12
        m.quad(tip(a,.16),tip(a+.408,.16),tip(a+.594,.741),tip(a+.327,.741),0x475058,T.metal)
      }
      m.beam([x+.018,h,z],[x+.229*r,h,z],r*.226,steel,T.metal,10,r*.077,true)
    }
  }
  return props
}

function gear(m,d,small,floats,legs=[-1,0,1]){
  const L=d.length
  if(floats){
    for(const s of [-1,1]){
      const z=s*d.body*.85
      loft(m,[[-2.83,.34,.087],[-1.91,.24,.224],[1.56,.24,.245],[2.89,.36,.19],[3.34,.41,.028]],8,chrome,z)
      for(const x of [-1.31,1.46])m.beam([x,.98,z*.42],[x,.4,z],.058,steel,T.metal)
    }
    return
  }
  for(const sign of legs){
    const x=L*(sign?(small?-.041:-.058):.331),z=sign*d.span*(small?.105:.114)
    const r=small?.25:d.prop?.325:sign?.518:.424
    const axis=d.prop?d.axis:d.wing
    m.beam([x,axis,z*(d.prop?.372:.947)],[x,r,z],r*.27,chrome,T.metal,7)
    m.beam([x+.4,axis-.19,z*(d.prop?.372:.916)],[x,r+.259,z],r*.109,steel,T.metal)
    if(!d.prop||!sign)m.box([x+.167,z],r*1.53,r*.58,axis-r*1.72,r*.37,pearl,T.metal)
    for(const i of d.prop?[0]:[-.36,.36]){
      const center=z+r*i
      m.beam([x,r,center-r*.317],[x,r,center+r*.317],r,rubber,T.solid,12,r,true)
      m.beam([x,r,center-r*.333],[x,r,center+r*.333],r*.573,chrome,T.metal,10,r*.573,true)
      m.beam([x,r,center-r*.348],[x,r,center+r*.348],r*.271,steel,T.metal,8,r*.271,true)
    }
    if(!sign)m.beam([x,r*2.12,0],[x+.19,r*2.12,0],.092,0xfff1ca,T.light,7,.118,true)
  }
}

export function airframeMesh(type,paint,floats=false){
  if(type==='kestrel')return kestrelMesh(paint)
  const m=new Batch(),d=airframes[type],tones=liveries[paint],small=type==='lark'
  fuselage(m,d,tones,small)
  wing(m,d,tones,small,type==='prism'||type==='tern')
  // The fixed gear is the last index range. In flight the renderer can
  // share the parked mesh buffers while hiding only this final range.
  const props=engines(m,d,tones,small)
  const hullCount=m.indices.length
  gear(m,d,small,floats)
  return {body:m.bake(),props,hullCount}
}

export function gearMeshes(type){
  const d=airframes[type],result=[]
  for(const side of [-1,0,1]){
    const m=new Batch()
    gear(m,d,false,false,[side])
    const pivot=[d.length*(side?-.058:.331),d.prop?d.axis:d.wing,d.span*.114*side*(d.prop?.372:.947)]
    const data=m.bake()
    for(let i=0;i<data.data.length;i+=STRIDE)for(let j=0;j<3;j++)data.data[i+j]-=pivot[j]
    result.push({data,side,pivot})
  }
  return result
}

export function propellerMesh(){
  const m=new Batch()
  for(let j=0;j<3;j++){
    const a=j*TAU/3
    const pt=(t,w)=>[w*.324,Math.cos(a)*t-Math.sin(a)*w,Math.sin(a)*t+Math.cos(a)*w]
    m.quad(pt(.1,-.036),pt(.917,-.045),pt(.917,.049),pt(.1,.051),rubber,T.metal)
    m.quad(pt(.917,-.045),pt(1,-.029),pt(1,.033),pt(.917,.049),0xffca4e,T.metal)
  }
  return m.bake()
}

export function windsockMesh(){
  const m=new Batch()
  for(let i=0;i<5;i++){
    const a=i/5,b=(i+1)/5
    const pt=t=>[t*3.35,-t*t*.84,0]
    m.beam(pt(a),pt(b),.43-a*.25,i%2?pearl:0xef5029,T.cloth,10,.43-b*.25)
  }
  return m.bake()
}
