// Hand-painted silhouettes on the two faces of the inn's projecting
// sign. They travel in the shared label atlas, with no extra image fetch
// or per-inn texture. Coordinates are in the painter's 48-unit square.
export function innSign(g,width,name){
  const clay='#bc4428',gold='#dfb65c',cream='#f1dfb2',ink='#17272a'
  g.translate((width-48)/2,0)
  g.lineJoin='round'
  g.lineCap='round'
  g.lineWidth=1
  g.strokeStyle=gold
  g.strokeRect(1.2,1.2,45.6,45.6)
  g.beginPath()
  g.arc(24,19.1,15.7,0,Math.PI*2)
  g.fillStyle=ink;g.fill();g.stroke()
  const line=(x,y,a,b,r=1,col=gold)=>{
    g.beginPath();g.moveTo(x,y);g.lineTo(a,b)
    g.strokeStyle=col;g.lineWidth=r;g.stroke()
  }
  const shape=(d,col=gold)=>{
    g.fillStyle=col;g.fill(new Path2D(d))
  }
  const dot=(x,y,r,c)=>{
    g.fillStyle=c;g.beginPath();g.arc(x,y,r,0,2*Math.PI);g.fill()
  }
  if(name.includes('Hart')||name.includes('Hare')||name.includes('Fox')){
    const deer=name.includes('Hart'),hare=name.includes('Hare')
    if(deer)for(const d of [-1,1]){
      let x=24+d*4,y=15
      for(let j=0;j<3;j++){
        const a=x+(2-j)*d,b=y-2.63
        line(x,y,a,b,1.24)
        line(a,b,a+(2-j*.75)*d,b-.68,1)
        x=a;y=b
      }
    }
    if(hare)shape('M20 16 Q13 5 20 7 L24 15 M25 16 Q26 6 31 7 L29 17',cream)
    shape('M15 11L21 15L27 15L33 11L31 21L24 31L17 21Z',deer||hare?cream:clay)
    shape('M16 18L22 22L24 29L26 22L32 18L24 31Z',deer?gold:cream)
    for(const d of [-1,1])dot(24+3.42*d,19.3,1,ink)
    dot(24,27.4,1.54,ink)
  }else if(name.includes('Fleece')||name.includes('Lamb')){
    for(const x of [18,27])line(x,20,x-1,27,2,cream)
    for(let j=0;j<6;j++)dot(15.8+2.63*j,17+(j===1||j===4?-1:0),4.2,name.includes('Lamb')?cream:gold)
    dot(31.2,17,3.5,ink);dot(33,16.3,.76,cream)
    line(31,14,29,12,1.6,cream)
  }else if(name.includes('Bell')){
    dot(24,26,2.54,gold)
    shape('M14 25C20 22 14 12 24 11C34 12 28 22 34 25Z')
    dot(24,10,1.79,cream)
    line(20,15,19,22,1.46,cream)
  }else if(name.includes('Crown')){
    shape('M14 14L21 19L24 12L27 19L34 14L31 25L17 25Z')
    for(const x of [14,24,34])dot(x,x===24?11:13,1.49,cream)
    line(18,27,30,27,1.4)
  }else if(name.includes('Wheat')){
    for(let i=-1;i<=1;i++){
      const x=24+i*6
      line(24-i*2,28,x,11)
      for(let j=0;j<3;j++)for(const d of [-1,1]){
        const a=x-j*1.03*i
        line(a,14+j*2.6,a+1.64*d,11+j*2.6,1.33,cream)
      }
    }
    line(20,22,28,22,1.7,clay)
  }else if(name.includes('Swan')){
    shape('M13 18Q20 23 26 19C31 17 26 9 32 10L34 12C26 13 39 25 23 26Q15 26 13 18',cream)
    line(17,28,31,28,1.15)
    line(32,11.5,35,13,.94,clay)
    shape('M14 13Q24 13 27 19Q18 25 14 13',gold)
  }else if(name.includes('Mill')){
    shape('M20 13L28 13L31 28L17 28Z',cream)
    shape('M15 14L24 8L33 14Z',clay)
    for(const d of [-1,1])for(const a of [-1,1]){
      line(24,18,24+7*d,18+7*a,1.1,ink)
      line(24+3*d,18+3*a,24+7*d,18+7*a,2.5,gold)
    }
    dot(24,18,1.64,clay)
  }else if(name.includes('Plough')){
    g.beginPath();g.arc(28,21,5,0,2*Math.PI);g.stroke()
    for(const i of [1,-1])line(28+i*5,21,28,21-i*5,.94)
    line(15,12,22,25,1.65,cream);line(18,17,32,17,1.87)
    shape('M13 23L25 22L21 27Z',cream)
  }else{
    shape('M13 14L19 11L22 8L27 10L32 10L35 16L33 21L34 26L29 26L24 31L18 26L14 26L15 21Z',clay)
    shape('M16 13L23 16L30 13L29 21L24 27L19 21Z')
    dot(21,18,1,ink);dot(27,18,1,ink);dot(24,22,1.4,ink)
  }
  g.fillStyle=cream;g.textAlign='center';g.textBaseline='middle'
  g.font='bold 6.9px Georgia,serif'
  g.fillText(name.replace(/^The /,'').toUpperCase(),24,40.21,39)
}

// Small A-board. Fit each line independently so long words never clip
// on hosts without the same serif fonts. Wipe marks stop at the frame.
export function chalkBoard(g,width,dish){
  const cx=width*.5
  g.textAlign='center'
  g.textBaseline='middle'
  g.strokeStyle='#bbbd9e'
  g.lineWidth=.53
  for(const y of [5,38]){
    g.beginPath()
    g.moveTo(2.1,y);g.quadraticCurveTo(cx,y-.64,width-2.1,y+.13);g.stroke()
    for(const s of [-1,1])for(let j=0;j<3;j++){
      g.beginPath();g.ellipse(cx+s*(3.2+j*2),y-1.52,.47,1.25,s*.93,0,Math.PI*2)
      g.fillStyle='#a3c389';g.fill()
    }
  }
  const draw=(words,y,size,col)=>{
    g.font='italic bold '+size+'px Georgia,serif'
    g.fillStyle=col
    g.fillText(words,cx,y,width-3)
  }
  const [first,second]=dish.split(' ')
  draw('Today',11,8,'#e9c576')
  draw(first,21,second?9:8,'#fffce7')
  draw(second||'Lunch',30,9,'#fffce7')
  draw(dish==='Cream Tea'?'Jam & Scones':dish==='Fresh Bread'?'Baked Here':'Served from 12',42.5,5,'#e9c576')
}
