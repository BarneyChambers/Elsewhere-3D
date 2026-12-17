import {bodies as cars} from '../../src/coach/catalogue.js'
import {schemes} from '../../src/paint-range.js'
import {catalogueBuild} from './gallery.js'

const ink='#152b32',paper='#f4f2ea',orange='#ff5d32',slate='#465960'
const indexColours=['#37618b','#269a95','#cf4322','#98565b','#75833b','#8967a9','#cb8611','#3b4c5b']
const pad=68,tile=396,step=294,cols=10,top=265
const width=2*pad+tile*cols
function marks(c,x,y,colour){
  c.fillStyle=colour
  for(let i=0;i<2;i++){
    const dx=x+i*16
    c.beginPath()
    c.moveTo(dx,y);c.lineTo(dx+12,y);c.lineTo(dx+23,y-21);c.lineTo(dx+11,y-21)
    c.closePath();c.fill()
  }
}
function heading(c,seed,bodies,categories){
  const right=width-pad
  c.fillStyle=ink;c.fillRect(0,0,width,162)
  c.font='89px Display';c.fillStyle=paper;c.fillText('ELSEWHERE 3D',pad,121)
  const brand=c.measureText('ELSEWHERE 3D').width+pad
  c.fillStyle=orange;c.fillText('MOTOR POOL',brand+31,121)
  c.textAlign='right';c.font='59px Display';c.fillStyle=paper
  c.fillText(bodies.length+(bodies[0].kind==='motorbike'?' MOTORBIKES':bodies[0].kind==='bicycle'?' BICYCLES':' BODY STYLES'),right,82)
  c.font='500 28px Mono';c.fillStyle='#c6d1ce'
  c.fillText(seed?'SEED    /    '+seed:'FACTORY SELECTION',right,126,2150)
  c.textAlign='left'
  const span=(width-2*pad)/categories.length
  for(const [i,group] of categories.entries()){
    const x=pad+i*span,range=bodies.filter(b=>b.group===group)
    const first=bodies.indexOf(range[0])+1
    marks(c,x,224,indexColours[i])
    c.font='700 35px Condensed';c.fillStyle=ink
    const label=group.toUpperCase()
    c.fillText(label,x+57,226)
    const offset=c.measureText(label).width+x+80
    c.font='500 23px Mono';c.fillStyle=slate
    c.fillText(String(first).padStart(2,'0')+'–'+String(first+range.length-1),offset,224)
  }
  c.fillStyle='#98a49e';c.fillRect(pad,256,right-pad,2)
}

function caption(c,x,y,i,body,entry,p,seed,categories){
  const colour=indexColours[categories.indexOf(body.group)]
  c.fillStyle=colour;c.fillRect(x+14,y+221,7,47)
  c.font='600 31px Condensed';c.fillStyle=ink
  c.fillText(body.name,x+36,y+242,tile-123)
  c.textAlign='right'
  c.font='500 20px Mono';c.fillStyle=slate
  c.fillText(String(i+1).padStart(2,'0'),x+tile-17,y+241)
  c.textAlign='left'
  const detail=seed?p.design.name:'Seed '+entry.seed
  c.font='500 17px Mono'
  c.fillText(p.era+' / '+detail+' / '+schemes[entry.order.scheme].name,x+36,y+268,tile-52)
  c.fillStyle='#c0c5bb';c.fillRect(x+14,y+step-1,tile-28,1.5)
}

// A single WebGL context, one reusable car and a 2D print surface. Let the
// browser repaint and let the player cancel between batches on small devices.
export async function poster(studio,seed,progress,bodies=cars){
  const categories=[...new Set(bodies.map(b=>b.group))]
  await document.fonts.ready
  const canvas=document.createElement('canvas')
  const bottom=top+Math.ceil(bodies.length/cols)*step
  canvas.width=width;canvas.height=bottom+96
  const c=canvas.getContext('2d',{alpha:false})
  if(!c)throw new Error('The print surface could not be created.')
  c.fillStyle=paper;c.fillRect(0,0,width,canvas.height)
  heading(c,seed,bodies,categories)
  for(const [i,body] of bodies.entries()){
    if(i%3===0){
      if(!progress(i))return
      await new Promise(resolve=>setTimeout(resolve,0))
    }
    const x=pad+i%cols*tile,y=top+Math.floor(i/cols)*step
    const entry=catalogueBuild(seed,body.key)
    const p=studio.set(entry.order)
    studio.draw(504,280,p.cycle?1.124:-.952,p.cycle?.165:.206,p.cycle?.861:.814)
    c.drawImage(studio.gl.domElement,x+(tile-504)/2,y-25)
    caption(c,x,y,i,body,entry,p,seed,categories)
  }
  c.fillStyle=ink;c.fillRect(0,bottom+28,width,68)
  c.fillStyle=paper;c.font='500 23px Mono'
  c.fillText('MOTOR POOL   /   '+(seed?'CATALOGUE    →    APPLY SEED':'CHOOSE BODY    →    APPLY SEED    →    CHOOSE PAINT'),pad,bottom+70)
  c.textAlign='right'
  c.fillText('ELSEWHERE 3D   /   EXPLORATION    →    SHIFT + V',width-pad,bottom+70)
  if(progress(bodies.length))return canvas
}
