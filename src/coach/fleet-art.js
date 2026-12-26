// Each existing 512 × 96 transfer cell holds a broad signwriter's panel
// and a separate small cab mark. Coordinates are twice the raster size.
const paper='#fff3d2',gold='#f2ad48'
const colour=n=>'#'+n.toString(16).padStart(6,'0')
function brushes(g){
  function path(x,y,points){
    g.beginPath();g.moveTo(x,y)
    for(let i=0;i<points.length;i+=2)g.lineTo(points[i],points[i+1])
  }
  function fill(c){g.fillStyle=c;g.fill()}
  function stroke(c,w){g.strokeStyle=c;g.lineWidth=w;g.stroke()}
  function polygon(c,x,y,...points){path(x,y,points);g.closePath();fill(c)}
  function line(c,w,x,y,...points){path(x,y,points);stroke(c,w)}
  function disc(c,x,y,r){g.beginPath();g.arc(x,y,r,0,Math.PI*2);fill(c)}
  function ring(c,w,x,y,r){g.beginPath();g.arc(x,y,r,0,Math.PI*2);stroke(c,w)}
  function box(c,x,y,w,h,r=0){g.beginPath();g.roundRect(x,y,w,h,r);fill(c)}
  return {polygon,line,disc,ring,box}
}

// Shop emblems read from a distance. The little door pictures refer to
// each trade's cargo, never to the current contents of the player's boot.
function emblem(g,b,i,dark,trim){
  const {disc,ring,line,box,polygon}=b
  if(i===0){
    for(let j=0;j<8;j++){
      box(trim,-5,-31,10,13,1)
      g.rotate(Math.PI*.25)
    }
    disc(trim,0,0,23);disc(dark,0,0,15);disc(paper,0,0,8)
    polygon(dark,-32,1,32,1,28,22,17,31,-17,31,-28,22)
    for(let j=0;j<3;j++)box(j===0?paper:trim,-28+j*5,2+j*8,56-j*10,4)
  }else if(i===1){
    // A banking high-wing monoplane, seen from above.
    g.rotate(-.54)
    polygon(paper,-31,0,-28,-12,-23,-12,-19,-4,-6,-5,-13,-27,-6,-27,
      10,-5,23,-4,31,0,23,4,10,5,-6,27,-13,27,-6,5,-19,4,-23,12,-28,12)
  }else if(i===2){
    for(const x of [-18,18])ring(paper,5,x,9,12)
    line(trim,5,-18,9,-6,-10,11,-10,0,9,-18,9)
    line(trim,5,0,9,-10,-17,-16,-17)
    line(trim,5,18,9,8,-20,18,-20)
  }else if(i===3){
    ring(trim,5,18,6,11)
    disc(paper,0,8,19);box(paper,-14,-12,28,8,4)
    polygon(paper,-11,9,-30,-5,-32,-12,-21,-12,-14,-5,-6,-5)
    box(dark,-23,22,46,9);box(trim,-19,22,38,5)
    line(trim,4,-6,-18,-10,-23,-6,-28)
    line(trim,4,5,-18,1,-23,5,-28)
  }else if(i===4){
    box(paper,-29,-16,58,39,5);box(paper,-13,-24,26,12,3)
    disc(dark,0,3,16);ring(trim,4,0,3,10);disc(paper,-3,0,3)
    box(dark,18,-10,6,5)
  }else if(i===5){
    for(const y of [-13,0,13])box(trim,-32,y-3,y===0?19:24,6)
    polygon(paper,-10,-23,8,-23,32,0,8,23,-10,23,12,0)
  }else if(i===6){
    disc(trim,-9,6,18);disc(trim,9,6,18)
    line(paper,4,-2,-8,4,-26)
    polygon(paper,1,-16,-11,-15,-20,-26,-8,-26)
    disc(paper,-13,1,4)
  }else{
    polygon(trim,-28,-24,0,-10,28,-24,23,12,0,29,-23,12)
    for(const x of [-12,12]){
      disc(dark,x,1,12);disc(paper,x,1,7);disc(dark,x+1,1,3)
    }
    polygon(dark,-5,12,5,12,0,20)
  }
}
function dispatch(g,b,i,dark,trim){
  const {disc,ring,line,box,polygon}=b
  for(const s of [-1,1]){
    g.save();g.scale(s,1)
    if(i===0||i===4){
      box(dark,24,-27,32,54,4)
      for(const y of [-22,-3,16])box(i===0?trim:paper,43,y,8,8)
      if(i===0)for(const y of [-13,6])box(paper,35,y,8,8)
    }else if(i===3){
      disc(trim,39,0,19);disc(dark,39,0,15);disc(paper,47,0,4)
    }else if(i===5){
      polygon(dark,27,-23,40,-23,61,0,40,23,27,23)
      line(trim,5,40,-14,52,0,40,14)
    }else if(i===6){
      polygon(dark,27,-17,61,-28,55,1,29,18)
      polygon(trim,35,-13,55,-21,51,-2,34,8)
    }else if(i===7){
      line(trim,5,44,-17,52,0,44,17)
      line(paper,4,55,-12,61,0,55,12)
    }else{
      polygon(dark,28,-20,61,-20,46,14,28,22)
      for(let j=0;j<3;j++)box(j===0?paper:trim,28,-16+j*10,27-j*5,6)
    }
    g.restore()
  }
  disc(paper,0,0,42);disc(dark,0,0,37)
  if(i===0){
    line(paper,10,-16,16,11,-11)
    ring(paper,6,-15,15,7);disc(paper,11,-11,13)
    polygon(dark,26,-21,13,-8,6,-15,19,-28)
  }else if(i===1){
    box(trim,-12,-23,24,13,4);box(dark,-7,-18,14,10,2)
    box(paper,-26,-13,52,33,6)
    for(const x of [-18,11])box(dark,x,-13,7,33)
    polygon(gold,-6,1,1,-5,8,-1,3,10,-6,6)
  }else if(i===2){
    for(let j=0;j<8;j++){box(trim,-4,-29,8,11);g.rotate(Math.PI*.25)}
    ring(paper,7,0,0,20);disc(trim,0,0,6)
    for(let j=0;j<5;j++){line(paper,4,0,-20,0,-5);g.rotate(Math.PI*.4)}
  }else if(i===3){
    ring(trim,5,17,1,9)
    box(paper,-20,-9,37,27,8);box(trim,-23,19,46,4,2)
    for(const x of [-8,3])line(trim,4,x,-14,x-4,-20,x,-25)
  }else if(i===4){
    for(let j=0;j<6;j++){
      polygon(j%2?paper:trim,-21,-16,2,-27,11,-7,-6,-7)
      g.rotate(Math.PI/3)
    }
  }else if(i===5){
    polygon(paper,-24,-11,0,-24,24,-11,0,2)
    polygon(trim,-24,-6,-2,6,-2,27,-24,14)
    polygon(paper,24,-6,2,6,2,27,24,14)
    line(dark,5,-12,-18,11,-5,11,7)
  }else if(i===6){
    disc(paper,0,0,27);disc(trim,0,0,22)
    for(let j=0;j<6;j++){line(paper,4,0,0,0,-23);g.rotate(Math.PI/3)}
  }else{
    disc(trim,0,-7,6);line(paper,5,-9,24,0,-4,9,24)
    for(const r of [14,24])for(const a of [0,Math.PI]){
      g.beginPath();g.arc(0,-7,r,a-.75,a+.75)
      g.lineWidth=5;g.strokeStyle=paper;g.stroke()
    }
  }
}

function wordmark(g,b,i,ink,dark,trim,joined){
  const {box,polygon,line,disc,ring}=b
  if(i===0){
    polygon(ink,8,88,28,8,376,8,356,88)
    line(trim,6,30,12,364,12)
    line(trim,6,18,84,354,84)
  }else if(i===1){
    polygon(paper,24,15,376,5,363,27,340,27,356,35,341,54,321,54,335,63,317,87,24,80)
    if(joined){
      polygon(dark,51,66,323,66,316,74,51,73)
      polygon(gold,97,58,171,58,94,63)
    }else polygon(dark,51,57,323,57,306,83,51,79)
    polygon(gold,93,47,114,39,111,45,94,52)
  }else if(i===2){
    polygon(dark,8,85,22,51,10,51,29,11,375,11,345,85)
    polygon(trim,340,84,370,11,358,11,328,84)
    polygon(trim,323,84,353,11,348,11,318,84)
  }else if(i===3){
    box(ink,25,7,336,82,24)
    box(trim,11,15,358,66,22)
    box(dark,15,20,350,56,18)
    box(dark,74,11,255,72,16)
    if(!joined)for(const x of [132,313])disc(trim,x,67,4)
  }else if(i===4){
    box(dark,11,6,362,84,4);box(paper,20,17,344,62)
    for(let j=0;j<21;j++)for(const y of [9,82])box(trim,16+j*17,y,10,5)
  }else if(i===5){
    polygon(dark,9,9,331,9,376,48,331,87,9,87,30,48)
    for(const y of [11,85])box(trim,56,y-2,237,4)
    for(const x of [301,322])line(trim,9,x,14,x+36,48,x,82)
  }else if(i===6){
    box(ink,8,5,366,86,42);box(trim,12,9,358,78,39)
    box(paper,19,16,344,64,32)
    if(!joined)for(const x of [127,321])line(ink,4,x-10,66,x+10,66)
  }else{
    polygon(trim,9,16,142,16,158,6,333,6,373,46,333,90,158,90,142,80,9,80)
    polygon(dark,13,20,142,20,158,10,331,10,367,46,331,86,158,86,142,76,13,76)
    for(let j=0;j<3;j++)box(trim,316+j*10,48-(3-j)*6,6,(3-j)*12)
  }
  const x=56
  disc(trim,x,48,42);disc(dark,x,48,38)
  if(i===1)ring(gold,4,x,48,34)
  g.save();g.translate(x,48);emblem(g,b,i,dark,i===1?gold:trim);g.restore()
}

function letters(g,text,x,y,w,h,ink,font){
  g.save();g.font=font
  const m=g.measureText(text)
  const a=m.actualBoundingBoxAscent,b=m.actualBoundingBoxDescent
  const sw=w/Math.max(1,m.actualBoundingBoxLeft+m.actualBoundingBoxRight)
  const sy=Math.min(h/Math.max(1,a+b),sw*1.16)
  g.translate(x,y);g.scale(Math.min(sw,sy),sy)
  g.fillStyle=ink
  g.fillText(text,(m.actualBoundingBoxLeft-m.actualBoundingBoxRight)*.5,(a-b)*.5)
  g.restore()
}
// The film perforations, freight chevrons and radio bars leave different
// amounts of space for the headline and the line below it.
const typeArea=[
  [228,230,36,33,18],[211,195,34,35,17],[209,191,34,35,19],[226,230,36,33,18],
  [225,231,36,30,16],[207,184,35,34,19],[226,230,36,32,16],[208,188,37,29,18]
]
function name(g,i,label,script,dark){
  const [x,w,y,h,small]=typeArea[i]
  const rtl=script===3,mid=rtl?384-x:x
  const c=i===1||i===4||i===6?dark:paper
  const font=((i===1||i===2)&&script===0?'italic ':'')+'900 72px '+(i===3?'Georgia, serif':'Arial, sans-serif')
  if(rtl||script===1){
    // The branch name stays a single run for Arabic joining and Han glyphs.
    letters(g,label,mid,i===1?37:47,w,i===1?36:47,c,'bold 72px Arial, sans-serif')
    return
  }
  const words=label.toUpperCase().split(' ')
  const cut=script===0&&i===7?2:1
  const a=words.slice(0,cut).join(' '),b=words.slice(cut).join(' ')
  letters(g,a,mid,y,w,h,c,font)
  letters(g,b,mid,i===1?68:66,i===3||i===6?157:w-16,small,i===1?paper:c,'900 60px Arial, sans-serif')
}

export function fleetArt(g,x,y,company,label,script){
  const {index:i}=company,ink=colour(company.ink),trim=colour(company.trim)
  const dark=colour((company.ink&0xfefefe)>>1),b=brushes(g)
  g.save();g.translate(x,y)
  g.lineJoin='round';g.lineCap='round'
  g.textAlign='center';g.textBaseline='alphabetic'
  g.save()
  if(script===3){g.translate(384,0);g.scale(-1,1)}
  wordmark(g,b,i,ink,dark,trim,script===1||script===3)
  g.restore()
  name(g,i,label,script,dark)
  g.translate(448,48);dispatch(g,b,i,dark,trim)
  g.restore()
}
