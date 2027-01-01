import {villageRelief} from './shire-relief.js'
import {innSign,chalkBoard} from './shire-signs.js'
import {signWidth,signHeight} from './label-atlas.js'
import * as THREE from 'three'
import {random,TAU,clamp} from './geo.js'
import {decodeWithin,drawSheets,plainSheet,sheetCanvas} from './image-recovery.js'

// A fir spray branches from the lower UV edge. The wider bases survive
// the first mip levels while the ragged tips stay open against the sky.
function firSpray(c,r){
  const stem=(x,y,u,v,w,shade)=>{
    c.strokeStyle='rgb('+shade+','+shade+','+shade+')'
    c.lineWidth=w
    c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke()
  }
  c.lineCap='round'
  for(let i=0;i<22;i++){
    const t=i/22,y=9+469*t,x=256+10*Math.sin(t*4.6)
    stem(x,y,256+10*Math.sin((t+1/22)*4.6),y+22,13-9*t,107)
    for(const side of [-1,1]){
      // Stagger the twigs and let the outer sprays fan apart. A single
      // comb of parallel strokes makes every branch look like a feather.
      const width=(1-t**1.83)*r(113,226)+15
      const origin=y+r(-4,17),lift=Math.min(477-origin,r(42,154))
      const depth=r(91,184),sweep=r(-.47,.62)
      const point=f=>[x+side*width*f,origin+lift*f*(1+sweep*(1-f))]
      stem(x,origin,...point(1),6.7-4*t,depth)
      for(let k=0;k<18;k++){
        const f=k/18,[a,b]=point(f),reach=r(17,47)*(1-.33*f)
        const d=clamp(reach*r(-.41,1.31),9-b,494-b)
        const shade=Math.floor(depth+r(-31,28)+32*f)
        const u=clamp(a+side*reach*r(.36,1.1),9,503)
        stem(a,b,u,b+d,13-7*f,shade)
        stem(u,b+d,clamp(u+side*r(3,18),6,506),clamp(b+d+r(-9,16),5,505),3.3,shade+17)
      }
    }
  }
}
function weedPatch(c,r){
  // Small bunches fan out from distinct roots. Broad folded blades retain
  // their shape through the first mip levels and leave ground between them.
  for(let i=0;i<13;i++){
    const root=r(101,405),size=r(203,485)*(1-Math.abs(root-256)*.0021)
    const tilt=(root-256)*.41+r(-39,39)
    for(let j=-4;j<=4;j++){
      const x=root+r(-14,14),d=clamp(tilt+16*j+r(-26,26),17-x,495-x)
      const h=size*r(.62,1.06)*(1-.007*j*j),w=r(5.8,14.6)
      const blade=c.createLinearGradient(0,512,0,512-h)
      blade.addColorStop(0,'#37362e')
      blade.addColorStop(.52,r.pick(['#a4a291','#8b8978','#777866']))
      blade.addColorStop(1,r.pick(['#d4d0b7','#c4c7ad','#f1efd9']))
      c.fillStyle=blade;c.beginPath();c.moveTo(x,512)
      c.lineTo(x+d*.22,512-h*.66);c.lineTo(x+d,512-h)
      c.lineTo(x+d*.25+w*.66,512-h*.67);c.lineTo(x+w,512)
      c.fill()
      if(j===0&&i%3===0){
        c.strokeStyle='#c1b69c';c.lineWidth=2.5
        c.beginPath();c.moveTo(x+d,512-h);c.lineTo(x+d*.4,512-h*.76);c.stroke()
        for(let k=0;k<7;k++){
          c.fillStyle=k%2?'#e0cfac':'#c9bb98'
          c.beginPath();c.ellipse(x+d*(1-k*.066)+(k%2?3:-3),512-h+h*k*.024,2.8,7,d*.006+(k%2?.5:-.5),0,TAU);c.fill()
        }
      }
    }
  }
}
function leaf(c,x,y,s,a,color){
  c.save();c.translate(x,y);c.rotate(a);c.scale(s,s)
  c.beginPath();c.moveTo(0,0);c.bezierCurveTo(-.47,-.26,-.59,-.43,-.39,-.73)
  c.lineTo(-.38,-.88);c.lineTo(-.24,-.84);c.lineTo(0,-1.23)
  c.lineTo(.21,-.82);c.lineTo(.4,-.9);c.lineTo(.39,-.71)
  c.bezierCurveTo(.54,-.42,.49,-.21,0,0)
  c.fillStyle=color;c.fill()
  c.beginPath();c.moveTo(.07,.28);c.lineTo(0,-.91)
  c.strokeStyle='#504c37';c.lineWidth=.04;c.stroke()
  c.restore()
}
function ivy(c,r){
  for(let i=0;i<21;i++){
    let x=r(48,464)
    const h=r(146,460)
    for(let y=r(16,74);y<h;y+=r(6,18)){
      x=clamp(x+r(-13,13),40,470)
      c.fillStyle='#514c39';c.fillRect(x,y,3,19)
      const g=r(70,229)|0
      leaf(c,x,y,Math.min(y*.9,r(12,39)*(1-y*.00087)),r(1.9,4.52),'rgb('+g+','+g+','+(g*.91)+')')
    }
  }
}
function litter(c,r){
  for(let i=0;i<630;i++){
    const a=r(0,TAU),s=r(4,23),rad=r(17,230)
    const g=r(66,246)|0
    leaf(c,256+Math.sin(a)*rad,256+Math.cos(a)*rad,s,r(0,TAU),'rgb('+g+','+g*.91+','+g*.77+')')
  }
}
function notice(c,r){
  c.fillStyle='#bcb7a5';c.fillRect(0,0,512,512)
  c.fillStyle='#762d1b';c.fillRect(9,13,494,84)
  c.textAlign='center';c.fillStyle='#eee6da';c.font='600 74px Barlow, sans-serif'
  c.fillText('EVACUATION',256,79,468)
  c.fillStyle='#322f29';c.font='700 41px Barlow, sans-serif';c.fillText('FOLLOW THE SIGNAL',256,150,474)
  for(let j=0;j<14;j++){
    c.fillStyle=j===7?'#8b3423':'#646253'
    c.fillRect(32,186+17*j,r(286,446),r(4,10))
  }
  c.fillStyle='#3e3b35';c.fillRect(28,444,454,4);c.font='600 30px Barlow,sans-serif'
  c.fillText('EMERGENCY RADIO   /   88.4 FM',256,485,465)
  for(let k=0;k<4500;k++){
    c.fillStyle='rgba(62,46,32,'+r(.04,.14)+')'
    c.fillRect(r(0,511),r(0,511),r(2,6),r(2,7))
  }
}
function knit(c,r){
  c.fillStyle='#969999';c.fillRect(0,0,512,512)
  for(let i=0;i<64;i++){
    c.fillStyle=i%2?'#646561':'#c8cac6';c.fillRect(i*8,0,4,512)
    for(let j=0;j<48;j++){
      c.strokeStyle=i%2?'#909390':'#cbcbc6';c.lineWidth=2.45;c.beginPath()
      c.moveTo(i*8+1,j*11);c.lineTo(i*8+4,j*11+7);c.lineTo(i*8+7,j*11);c.stroke()
    }
  }
}
function plaid(c,r){
  c.fillStyle='#9a8d77';c.fillRect(0,0,512,512)
  for(let j=0;j<2;j++){
    for(let x=0;x<512;x+=128)for(const [offset,w,color] of [[0,52,'#302d24'],[62,12,'#2f271e'],[98,6,'#f5d5aa'],[108,8,'#7e3624']]){
      c.fillStyle=color+'ab';c.fillRect(x+offset,0,w,512)
    }
    c.translate(512,0);c.rotate(Math.PI*.5)
  }
  for(let x=0;x<512;x+=3){c.fillStyle='#120f0a40';c.fillRect(x,0,1,512)}
}
function door(c,r){
  c.fillStyle='#817d70';c.fillRect(0,0,512,512)
  for(const x of [33,278])for(const y of [22,224,385]){
    const h=y===22?181:y===224?144:104
    c.fillStyle='#3c413b';c.fillRect(x,y,202,h)
    c.fillStyle='#a89d88';c.fillRect(x+6,y+4,189,h-9)
    c.fillStyle='#736e65';c.fillRect(x+14,y+12,171,h-16)
    if(y===22){
      c.fillStyle='#232e30';c.fillRect(x+17,y+13,165,h-22)
      c.fillStyle='#777568';c.fillRect(x+92,y+10,11,h-19)
      c.fillRect(x+14,y+h*.5,174,7)
    }
  }
  for(let i=0;i<4000;i++){c.fillStyle=r()<.4?'#3832283f':'#e1e2c619';c.fillRect(r(0,512),r(0,512),r(.7,3),r(.6,18))}
}
function grime(c,r){
  for(let i=0;i<2280;i++){
    const angle=r(0,TAU),rad=Math.pow(r(),.64)*211,s=r(1,19)
    c.fillStyle='rgba(112,107,98,'+r(.1,.62)+')'
    c.beginPath();c.ellipse(256+Math.cos(angle)*rad,256+Math.sin(angle)*rad,s,s*r(.3,1.45),angle,0,TAU);c.fill()
  }
}
// Shop and home glazing both sample window layer 15. Use the former
// duplicate at 23 for the fir mask, keeping the 32-layer GPU allocation.
const layers=['brick','tarmac','concrete','paving','gravel','metal','wood','roof','bark','cloth','grass','road','slab','plaster','branch','windows',weedPatch,ivy,litter,notice,knit,plaid,door,firSpray,grime,'poster','clay','siding','tar','crowns','murals','coastal']

// The opaque road sheet has a spare alpha channel. Grow branching
// fractures once, with wrapped brush stamps so mipmaps stay seamless.
// The paths are independent of texture quality and decoded RGB pixels.
function fractures(data,n){
  const r=random(922381),layer=11*n*n*4
  for(let i=layer+3;i<layer+4*n*n;i+=4)data[i]=0
  function line(x,y,heading,steps,width,depth){
    let angle=heading
    for(let i=0;i<steps;i++){
      angle+=r(-.68,.68)+.26*(heading-angle)
      const dx=Math.cos(angle)*r(.004,.014),dy=Math.sin(angle)*r(.004,.014)
      const taps=Math.ceil(n*Math.hypot(dx,dy)*1.6)
      const span=n*width*(1-.79*i/steps)*r(.64,1.31)
      const radius=span+.83
      for(let j=0;j<taps;j++){
        const u=(x+dx*j/taps)*n,v=(y+dy*j/taps)*n
        for(let b=Math.ceil(v-radius);b<=v+radius;b++)for(let a=Math.ceil(u-radius);a<=u+radius;a++){
          const k=layer+4*(((b%n+n)%n)*n+(a%n+n)%n)+3
          const weight=clamp((radius-Math.hypot(u-a,v-b))*1.15)*Math.min(1,span*2.6)
          data[k]=Math.max(data[k],Math.round(255*weight))
        }
      }
      x+=dx;y+=dy
      if(depth&&i>1&&r()<.083)line(x,y,angle+r.pick([-1,1])*r(.64,1.34),r.int(5,22),width*.65,depth-1)
    }
  }
  for(let i=0;i<17;i++)line(r(),r(),r(0,TAU),r.int(22,72),r(.0011,.0031),2)
}

// Store exposed mineral fragments in the gravel sheet's spare alpha.
// A chipped facet rises above neutral ground (80), with a darker contact
// lip underneath. The toroidal stamps span the texture's mip seams.
function gravelRelief(data,n){
  const r=random(37639),start=4*n*n*4+3
  for(let i=start;i<start+4*n*n;i+=4)data[i]=80
  for(let i=0;i<1230;i++){
    const x=r()*n,y=r()*n,a=r(0,TAU),c=Math.cos(a),s=Math.sin(a)
    const radius=(.0023+.0202*r()**3)*n,span=radius*1.56
    const width=radius*r(.47,.92),slope=r(-.38,.38),peak=r(58,179)
    const skew=r(-.42,.32),cut=r(.8,1.17)
    for(let v=Math.ceil(y-span);v<=y+span;v++)for(let u=Math.ceil(x-span);u<=x+span;u++){
      const dx=u-x,dz=v-y
      const h=(dx*c+dz*s)/radius,k=(dz*c-dx*s)/width
      const edge=Math.max(Math.abs(h+.19*k),Math.abs(k+skew*h),(.67*h+.74*k)*cut,.78*k-.53*h,-.69*h-.82*k)
      if(edge>1.31)continue
      const id=start+4*(((v%n+n)%n)*n+(u%n+n)%n)
      const z=clamp(.83+.27*(1-edge)+slope*h)*peak
      const cap=clamp((1-edge)*4.1)*z,ring=clamp(1-Math.abs(edge-.99)*3.125)
      const relief=Math.round(clamp(80+cap-ring*68,0,255))
      data[id]=relief>80||data[id]>80?Math.max(data[id],relief):Math.min(data[id],relief)
    }
  }
}

export async function loadTextures(size=768){
  const bytes=size*size*4
  const data=new Uint8Array(bytes*layers.length)
  const names=[...new Set(layers.filter(n=>typeof n==='string'))]
  const raster=drawSheets(names,size,(name,layer)=>{
    for(let i=0;i<layers.length;i++)if(layers[i]===name)data.set(layer,i*bytes)
  })
  // Stable independent layer seeds keep plant edits out of fabric and paper.
  const painted=(async()=>{
    const failed=[]
    try{await decodeWithin(Promise.allSettled(['32px Bill','28px Slab'].map(async f=>document.fonts?.load(f))))}catch{}
    let c
    try{c=sheetCanvas(size)}catch{}
    for(let index=0;index<layers.length;index++){
      const f=layers[index]
      if(typeof f==='string')continue
      try{
        c.clearRect(0,0,size,size)
        c.save()
        try{c.scale(size/512,size/512);f(c,random(16476+index))}finally{c.restore()}
        data.set(c.getImageData(0,0,size,size).data,index*bytes)
      }catch{
        failed.push(index)
        const mask=f===firSpray||f===weedPatch||f===ivy||f===litter||f===grime
        data.set(plainSheet('',size,mask),index*bytes)
      }
    }
    return failed
  })()
  const [missing,failed]=await Promise.all([raster,painted])
  villageRelief(data,size)
  fractures(data,size)
  gravelRelief(data,size)
  const texture=new THREE.DataArrayTexture(data,size,size,layers.length)
  texture.userData.missing=[...missing,...failed]
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping
  texture.magFilter=THREE.LinearFilter;texture.minFilter=THREE.LinearMipmapLinearFilter
  texture.generateMipmaps=true;texture.anisotropy=4;texture.needsUpdate=true
  return texture
}
export function noiseTexture(){
  const n=256,data=new Uint8Array(n*n*4),r=random(33458)
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const i=(x+y*n)*4
    data[i]=r()*256;data[i+1]=r()*256;data[i+2]=r()*256;data[i+3]=255
  }
  const t=new THREE.DataTexture(data,n,n)
  t.wrapS=t.wrapT=THREE.RepeatWrapping
  t.magFilter=t.minFilter=THREE.LinearFilter
  t.needsUpdate=true
  return t
}
// Station signs share the normal label sheet. Keep the route colours and
// train pictogram legible when a long name needs tighter lettering.
function stationLettering(ctx,width,text,style){
  const ink='#'+style.ink.toString(16).padStart(6,'0')
  const font=' "Segoe UI","Yu Gothic","Microsoft YaHei",Arial,sans-serif'
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=ink
  if(style.metro==='name'){
    // Rail symbol with a divided windscreen, lamps and a splayed track.
    ctx.beginPath();ctx.roundRect(10,6,27,29,6);ctx.fill()
    ctx.fillStyle='#162339'
    ctx.fillRect(13,13,9,11);ctx.fillRect(25,13,9,11)
    ctx.fillRect(16,9,15,2)
    for(const x of [16,31]){ctx.beginPath();ctx.arc(x,29,2.3,0,Math.PI*2);ctx.fill()}
    ctx.strokeStyle=ink;ctx.lineWidth=3
    ctx.beginPath();ctx.moveTo(12,41);ctx.lineTo(18,34);ctx.moveTo(35,41);ctx.lineTo(29,34);ctx.stroke()
    let end=width-5
    for(const [ref,colour] of style.routes.slice().reverse()){
      const w=ref.length>2?39:32
      end-=w
      ctx.fillStyle=colour;ctx.beginPath();ctx.roundRect(end,9,w,30,5);ctx.fill()
      ctx.strokeStyle='#ffffff99';ctx.lineWidth=1;ctx.stroke()
      ctx.fillStyle='#fff';ctx.font='bold 17px'+font
      ctx.fillText(ref,end+w/2,25,w-4);end-=4
    }
    ctx.fillStyle=ink;ctx.font='bold 30px'+font
    ctx.fillText(text,(end+45)/2,24,end-53)
  }else{
    ctx.font='bold '+(style.metro==='badge'?36:32)+'px'+font
    ctx.fillText(text,width/2,25,width-12)
  }
}

// Register one line of display type and one smaller line under it. Keep
// Arabic joined and use the same RTL order on either side of a shelter.
function pressType(ctx,width,text,{edition,ink,strap,head,cycle}){
  const ar=edition==='ar',ru=edition==='ru'
  const paper='#'+ink.toString(16).padStart(6,'0')
  ctx.textAlign='center';ctx.textBaseline='middle'
  ctx.direction=ar?'rtl':'ltr'
  ctx.strokeStyle=ctx.fillStyle=paper
  ctx.lineWidth=1
  ctx.strokeRect(1.5,1.5,width-3,45)
  const centre=width*.5
  for(const side of [-1,1]){
    const start=centre+side*(centre-4),length=-side*Math.min(13,width*.138)
    if(ru){
      ctx.fillRect(start,4,length*1.3,2)
      ctx.fillRect(start,42,length*1.3,2)
    }else if(ar){
      ctx.beginPath()
      ctx.moveTo(start,5)
      ctx.quadraticCurveTo(start+length*.06,11,start+length,5)
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(start,43)
      ctx.quadraticCurveTo(start+length*.06,37,start+length,43)
      ctx.stroke()
    }else{
      for(const y of [4,43]){
        ctx.fillRect(start,y,length,1.4)
        ctx.fillRect(start,y,side*-1.4,y<24?8:-8)
      }
    }
  }
  if(cycle){
    ctx.save()
    ctx.translate(ar?25:width-25,24)
    if(ar)ctx.scale(-1,1)
    // Two wire wheels, chainring and a diamond frame on the shop plate.
    for(const x of [-11,11]){
      ctx.beginPath();ctx.arc(x,4,8,0,TAU)
      ctx.lineWidth=1.8;ctx.stroke()
    }
    ctx.lineWidth=1.7
    ctx.beginPath()
    ctx.moveTo(-11,4);ctx.lineTo(-4,-5);ctx.lineTo(0,4)
    ctx.lineTo(-11,4);ctx.lineTo(0,4);ctx.lineTo(7,-6)
    ctx.lineTo(-4,-5);ctx.lineTo(-5.6,-8.5)
    ctx.moveTo(-9,-8.5);ctx.lineTo(-2,-8.5)
    ctx.moveTo(11,4);ctx.lineTo(5,-11);ctx.lineTo(10,-11)
    ctx.stroke()
    ctx.restore()
    width-=45
    if(ar)ctx.translate(45,0)
  }
  const x=width*.5
  ctx.font=ar?'bold 23px Arial,sans-serif':ru?'italic 900 23px "Arial Narrow",Arial,sans-serif':'900 21px "Songti SC","SimSun",serif'
  ctx.fillText(head||text,x,ar?17:18,width-13)
  ctx.font=ar?'bold 13px Arial,sans-serif':'bold 11px Arial,sans-serif'
  ctx.fillText(strap,x,35,width-24)
  const gap=Math.min(ctx.measureText(strap).width*.5+5,x-9)
  for(const side of [-1,1])ctx.fillRect(x+side*gap,35,side*(x-gap-8),1)
}

// Keep labels in one draw call. Trim unused rows (most sectors have
// only a few signs), rasterise with the aspect ratio of the actual board.
export function makeLabels(labels){
  const c=document.createElement('canvas')
  c.width=signWidth;c.height=signHeight+Math.max(...labels.map(l=>l.y))
  const ctx=c.getContext('2d')
  for(let j=0;j<labels.length;j++){
    const {text,c:color,aspect,style,x,y,span:pixels}=labels[j]
    const width=48*aspect,r=random(3871+j*95)
    ctx.save()
    ctx.translate(x,y);ctx.scale(pixels/width,1)
    ctx.beginPath();ctx.rect(0,0,width,48);ctx.clip()
    ctx.fillStyle='#'+color.toString(16).padStart(6,'0')
    ctx.fillRect(0,0,width,48)
    if(style?.chalk){
      chalkBoard(ctx,width,text)
      ctx.restore()
      continue
    }
    if(style?.inn){
      innSign(ctx,width,text)
      ctx.restore()
      continue
    }
    if(style?.edition){
      pressType(ctx,width,text,style)
      ctx.restore()
      continue
    }
    if(style?.metro){
      stationLettering(ctx,width,text,style)
      ctx.restore()
      continue
    }
    if(style&&typeof style==='object'){
      const accent='#'+style.ink.toString(16).padStart(6,'0')
      ctx.strokeStyle=accent
      ctx.lineWidth=1.33
      ctx.strokeRect(3,2,width-6,44)
      ctx.textBaseline='middle';ctx.textAlign='center'
      ctx.fillStyle=style.glow?'#fff5dc':accent
      ctx.direction=style.rtl?'rtl':'ltr'
      if(style.glow){ctx.shadowColor=accent;ctx.shadowBlur=4}
      if(style.subtitle){
        ctx.font='bold 27px Georgia,serif'
        ctx.fillText(text,width*.5,17.5,width-26)
        ctx.font='bold 12px Arial,sans-serif'
        ctx.fillText(style.subtitle,width*.5,36,width-42)
        const gap=ctx.measureText(style.subtitle).width*.5+10
        if(width>2*gap+72)for(const s of [-1,1]){
          ctx.fillRect(width*.5+gap*s,35,s*Math.min(width*.22,width*.5-gap-17),1)
        }
      }else if(style.local){
        ctx.font='bold 26px "Nirmala UI","Yu Gothic","Microsoft YaHei",Arial,sans-serif'
        ctx.fillStyle='#fff0cf'
        ctx.fillText(style.local,width*.5,17.5,width-22)
        ctx.direction='ltr'
        ctx.shadowBlur=0
        ctx.font='bold 12px Arial,sans-serif'
        ctx.fillStyle=accent
        ctx.fillText(text.toUpperCase(),width*.5,37,width-32)
      }else if(style.vertical){
        const glyphs=Array.from(text),step=(width-12)/glyphs.length
        ctx.font='bold '+Math.min(36,step*.882)+'px "Yu Gothic","Microsoft YaHei",sans-serif'
        for(let i=0;i<glyphs.length;i++){
          ctx.save();ctx.translate(6+step*(i+.5),24);ctx.rotate(-Math.PI*.5)
          ctx.fillText(glyphs[i],0,1.5,36)
          ctx.restore()
        }
      }else{
        ctx.font='bold 31px "Nirmala UI","Microsoft YaHei",Arial,sans-serif'
        ctx.fillText(text,width*.5,25,width-21)
      }
      ctx.restore()
      continue
    }
    const accent=style===1||style===3?'#ffcb65':'#fff0c9'
    const face=style===1?'27px Slab, Georgia, serif':style===3?'italic bold 33px Georgia, serif':style===4?'43px Bill, Impact, sans-serif':style===2?'38px Bill, Impact, sans-serif':'bold 30px Arial, sans-serif'
    const title=style===3||style===1?text:text.toUpperCase()
    ctx.font=face;ctx.textAlign='center';ctx.textBaseline='middle'
    const padding=style?Math.min(17,width*.12):3
    const span=Math.min(width-2*padding,ctx.measureText(title).width)
    if(style){
      ctx.strokeStyle=accent
      if(style<=2){
        ctx.lineWidth=1.25;ctx.strokeRect(4,3,width-8,42)
        if(style===1){ctx.lineWidth=.65;ctx.strokeRect(7,6,width-14,36)}
      }
      if(span+90<width){
        const length=(width-span)*.5-44
        for(const side of [-1,1]){
          ctx.save();ctx.translate(width*.5,24);ctx.scale(side,1)
          ctx.fillStyle=accent
          ctx.fillRect(span*.5+23,0,length,1.5)
          ctx.translate(span*.5+14,0);ctx.rotate(Math.PI*.25)
          ctx.fillRect(-3,-3,6,6)
          ctx.restore()
        }
      }
    }
    ctx.fillStyle='#0f120c77';ctx.fillText(title,width*.5+1.6,27.1,span)
    ctx.fillStyle=accent;ctx.fillText(title,width*.5,25.6,span)
    ctx.fillStyle='#16221539'
    for(let k=0;k<Math.floor(width*.61);k++)ctx.fillRect(r(1,width),r(0,47),r(.5,5),r(.4,1.35))
    ctx.restore()
  }
  const t=new THREE.CanvasTexture(c)
  t.anisotropy=4;return t
}
