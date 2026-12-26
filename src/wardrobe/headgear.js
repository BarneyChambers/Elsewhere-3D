import {roll,scale} from '../geo.js'
import {Form,ring,signed} from '../infected-form.js'
import {watchCap} from './watch-cap.js'

// Patterns use infected-head's local eye line. The fitter carries the whole
// result into the appropriate skull frame, including asymmetric details.
const both=[-1,1],black=0x20242a,iron=0x46515a,silver=0xc3cdd0,gold=0xd6aa53,
  ivory=0xf1e8cf,ruby=0xc3392e,leather=0x633f30,glass=0x244454,glint=0x9cd8e1
function head(b,c,helmet){
  const shift=([x,y,z])=>[x,1640+y,z]
  const cracked=b.g.condition.cracked||0
  let chipped=false
  return {
    c,dark:scale(c,.63),light:scale(c,1.23),near:b.lod===0,far:b.lod===2,cracked,
    shell(color,rows,n=14,power=1,caps=3){
      const chip=b.close&&helmet&&!chipped&&cracked>.18&&color===c&&rows.length>=3&&rows[0][1]>70
      const skip=chip&&cracked>.72?(r,k)=>r===1&&k===1:null
      const bands=b.loft('Head',color,rows.map(([y,...row])=>[1640+y,...row]),
        n,b.far?power*.79:power,caps,skip)
      if(!chip)return
      // The crack follows the actual shell sections. A severe hit also
      // knocks the two triangles between the first two courses out.
      chipped=true
      const crack=rows.slice(0,4).map(([y,w,d,x=0,z=0],i)=>{
        const a=(i%2?1.1:.72)*2*Math.PI/bands[0].length
        return shift([x+signed(Math.sin(a),power)*(w+3),y,z+signed(Math.cos(a),power)*(d+3)])
      })
      b.tube('Head',0x302c29,crack,2+cracked*2.3,4)
    },
    pad:(col,x,y,z,...args)=>b.box('Head',col,x,1640+y,z,...args),
    dot:(col,x,y,z,rx,ry=rx,rz=rx)=>b.ball('Head',col,x,1640+y,z,rx,ry,rz,b.lod?6:10),
    cord:(col,r,...points)=>b.tube('Head',col,points.map(shift),r,b.lod?4:6),
    panel:(col,...points)=>b.patch('Head',col,points.map(shift))
  }
}

// The peak bites into the hat at the temples. The tucked lower rim,
// contrasting underside and narrow piping stay visible from below.
function peak(h,c=black,reach=176,y=29,w=93){
  h.shell(c,[[y-8,w*.80,40,0,reach-40,scale(c,.72)],[y-4,w*.91,56,0,reach-53],
    [y+8,w,60,0,reach-69]],12,.74)
}
function badge(h,y,z,col=gold){
  h.panel(col,[-18,y+8,z],[0,y+18,z+2],[18,y+8,z],[13,y-7,z],[0,y-18,z+2],[-13,y-7,z])
  if(h.near){
    h.dot(iron,0,y+1,z+2,8,8,2)
    h.dot(col,0,y+1,z+4,4,4,2)
  }
}
function crown(h,y=27,high=142,w=99,d=124,c=h.c){
  high=Math.max(high,h.far?158:149)
  h.shell(c,[[y,w,d,0,-4,h.dark],[y+9,w+1,d+1,0,-4],[high*.66,w*.92,d*.91,0,-6],
    [high*.91,w*.65,d*.61,0,-9],[high,32,37,0,-12,h.light]],16,.88)
}
function cap(h,reach,high,logo){
  crown(h,30,high)
  peak(h,h.c,reach)
  if(logo)h.pad(logo,0,71,119,63,30,5,.19)
  if(!h.near)return
  h.dot(h.dark,0,high,-12,10,5,10)
  for(const s of both){
    h.cord(h.dark,1.8,[s*56,34,95],[s*54,90,87],[s*36,high*.91,53],[0,high,-4])
    h.dot(h.dark,s*91,72,45,4)
  }
}
function service(h,high,flare,trim,emblem){
  peak(h)
  h.shell(h.c,[[31,98,120,0,-6,black],[68,102,124,0,-5,black],
    [high-27,flare,flare+16,0,10],[high-12,flare+2,flare+17,0,11,trim],
    [high-7,flare+1,flare+16,0,11],[high,flare-12,flare,0,13]])
  if(emblem)badge(h,94,flare+21,trim)
  if(h.far)return
  h.cord(trim,4,[-91,60,59],[-55,53,112],[0,48,123],[55,53,112],[91,60,59])
  for(const s of both)h.dot(trim,91*s,60,59,7)
}
function brim(h,w,d,y,band){
  h.shell(h.c,[[y-9,w,d,0,0,h.dark],[y-4,w,d],[y+12,100,125]],20)
  h.shell(band,[[y+8,102,126,0,-6],[y+31,100,124,0,-6]],16,1,0)
}

// A soft brim buckles beneath its binding. Keep the crown fitted, and
// carry the same turn and trim across all three cuts of a street hat.
function wornBrim(h,b){
  const at=k=>roll(b.seed,6570+k)
  const color=[ruby,leather,h.dark,0x394557,0x51313b][Math.floor(at(0)*5)]
  const width=153+34*at(1),depth=width+11+12*at(2)
  const curl=17+22*at(3),side=at(4)<.5?-1:1,slump=6+13*at(5)
  const rows=[[27,96,118,h.dark],[20,width-5,depth-6,h.dark],[25,width,depth,h.c],[43,98,122,h.c]]
  const bands=rows.map(([y,w,d,c],r)=>ring(b.count(24,14,8),(s,t)=>{
    const turn=s*side
    // The face tips down as the shoulders come forward. Leave room
    // over the eyes even with the brim's lower side turned toward us.
    const fold=curl*Math.max(0,turn)**3+23*Math.max(t,0)**2-slump*(t*.57+turn*turn*.4)+5*s*t
    const edge=r===1||r===2
    const rise=edge?fold:0
    return b.add('Head',c,s*(w-.31*rise),1640+y+rise,t*d-4,.96+.06*t)
  }))
  Form.prototype.loft.call(b,bands,0)
  const top=51+15*at(6),knot=at(7)<.5?1:-1
  h.shell(color,[[39,102,127,0,-4],[top,100,124,0,-5]],16,.88,0)
  // The knot lies flat against the band. A loose tail curls onto the brim.
  if(!h.far)h.panel(color,[knot*103,top,31],[knot*99,42,39],
    [knot*109,39,79],[knot*113,44,66])
  if(h.near)h.shell(color,[[37,5,8,knot*98,45],[(39+top)*.5,10,12,knot*99,42],
    [top+1,7,8,knot*98,41]],6)
}
function felt(h,w,d,high,band){
  h.shell(h.c,[[35,102,125,0,-6],[high-12,91,105,0,-4],[high,76,95,0,-8],
    [high+7,42,76,0,-6,h.dark]],16)
  brim(h,w,d,37,band)
}
function knit(h,high){
  crown(h,16,high,100,129)
  h.shell(h.dark,[[15,101,128,0,-6],[22,106,132,0,-6],[61,104,130,0,-6],
    [67,103,130,0,-6,h.light]],16,.89,0)
  if(!h.near)return
  for(let i=-4;i<=4;i++){
    const x=Math.sin(i*.32),z=Math.cos(i*.32)
    h.cord(h.c,2.6,[x*106,22,z*132-6],[x*105,61,z*131-6])
  }
}
function earPads(h,c,w=34){
  for(const s of both){
    h.dot(black,s*94,-9,-9,24,55,43)
    h.dot(c,s*102,-9,-9,w,48,37)
    if(h.near)h.pad(scale(c,.67),s*(103+w),-8,-10,4,48,20,.14)
  }
}
function drape(h,c,width,depth){
  // An open front keeps the face visible when layered with a mask.
  for(const s of both){
    h.shell(c,[[-156,58,depth*.62,s*(width-40),-27],[-86,43,depth*.69,s*(width-43),-26],
      [15,32,depth*.72,s*(width-31),-16],[87,29,depth*.57,s*(width-48),-13]],10)
  }
  h.shell(h.dark,[[-143,width-10,53,0,-86],[-34,width-22,45,0,-99],[66,width-33,40,0,-82]],12)
}
const hats={
  baseballCap:h=>cap(h,194,146),
  snapback(h){
    cap(h,185,161,ivory)
    h.pad(h.dark,0,71,123,19,20,5,.19,0,.73)
  },
  mechanicCap(h){
    peak(h,h.dark,166,30)
    h.shell(h.c,[[28,97,121],[93,104,128,0,-4],[132,88,104,0,-9],[143,57,64,0,-13]],14,.77)
    h.pad(ivory,0,81,123,104,22,5)
    h.pad(ruby,0,81,127,70,10,4)
  },
  postCap(h){
    cap(h,181,148,ivory)
    h.cord(h.dark,3,[-27,80,121],[0,66,124],[27,80,121])
  },
  contractorCap(h){
    cap(h,169,139,h.dark)
    if(!h.far)for(const x of [-17,0,17])h.pad(h.light,x,71,123,6,19,5,.18,0,-.27)
  },
  visorCap(h){
    h.shell(h.c,[[23,97,119,0,-5],[32,100,124,0,-5],[65,97,121,0,-5]],16,1,0)
    peak(h,h.c,197,24,102)
  },
  beanie:(h,b)=>b.hero||b.performance?watchCap(b,h.c):knit(h,157),
  pomHat(h){
    knit(h,175)
    h.dot(ivory,0,195,-9,42,39,42)
    h.shell(ivory,[[63,105,133,0,-7],[85,103,131,0,-7]],16,.87,0)
  },
  headphones(h){
    h.cord(black,13,[-104,13,-12],[-98,84,-9],[-64,133,-7],[0,149,-5],[64,133,-7],[98,84,-9],[104,13,-12])
    earPads(h,h.c)
  },
  sunHat(h,b){
    crown(h)
    if(b.infectedRig)return wornBrim(h,b)
    // Roll the outer edge under so the wide underside faces down.
    h.shell(h.c,[[23,173,187,0,0,h.dark],[28,187,201],[44,100,125]],20)
    // Match the crown's section and taper, leaving 2–3 mm for the
    // ribbon. The circular felt hat band cuts into the squarer corners.
    h.shell(ruby,[[40,102,127,0,-4],[65,99,123,0,-5]],16,.88,0)
    h.dot(ruby,-103,54,50,24,24,17)
  },
  strawHat(h){
    felt(h,178,197,149,leather)
    if(h.near)for(const s of both)h.cord(leather,2.4,[s*114,35,5],[s*71,-80,55],[0,-139,93])
  },
  bushHat(h){
    felt(h,154,174,157,h.dark)
    h.pad(leather,-114,56,43,46,22,12,0,-.92)
    if(!h.far)h.cord(h.dark,4,[108,48,12],[143,51,10],[142,82,10])
  },
  boonie(h){
    crown(h,34,138,104,127)
    brim(h,149,166,25,h.dark)
    if(h.near)for(let i=-3;i<=3;i++)
      h.pad(h.c,102*Math.sin(i*.38),48,125*Math.cos(i*.38)-6,14,35,6,0,i*.38)
  },
  rainHat(h){
    crown(h,30,151)
    h.shell(h.c,[[21,144,170,0,-9,h.dark],[27,145,172,0,-9],[60,96,116,0,-5]],18,1,0)
    h.shell(h.c,[[-125,120,37,0,-107],[-75,113,40,0,-100],[39,105,44,0,-85]],10)
  },
  ushanka(h){
    crown(h,10,165,114,129)
    h.pad(h.light,0,74,108,163,103,47,.04)
    for(const s of both){
      h.dot(h.c,105*s,-16,-13,36,105,85)
      h.cord(h.dark,6,[103*s,-92,0],[97*s,-147,28])
    }
    badge(h,76,134)
  },
  toque(h){
    h.shell(h.c,[[27,95,119,0,-6,h.dark],[113,99,117,0,-10],[164,116,129,0,-6],
      [203,131,141,0,-3],[232,112,115,0,2],[246,72,80,0,0]],18)
    if(!h.far)for(let i=0;i<10;i++){
      const a=i*Math.PI/5
      h.dot(h.c,103*Math.sin(a),190,111*Math.cos(a),39,52+(i%3)*6,41)
    }
  },
  policeCap(h){
    service(h,151,116,silver,true)
    if(!h.far)for(let i=-3;i<=3;i++)
      h.pad(ivory,99*Math.sin(i*.43),55,124*Math.cos(i*.43)-5,18,15,5,0,i*.43)
  },
  pilotCap:h=>service(h,158,126,gold,true),
  officerCap(h){
    service(h,172,131,gold,true)
    if(h.near)for(const s of both)for(let i=1;i<4;i++)
      h.pad(gold,s*(22+i*10),27,175-i*4,7,5,17,0,s*.54)
  },
  patrolCap(h){
    cap(h,174,153)
    badge(h,81,117)
  },
  kepi:h=>service(h,169,106,silver,true),
  campaignHat(h){
    h.shell(h.c,[[34,99,123,0,-6],[106,94,114,0,-7],[164,76,83],[195,37,41]],12,.72)
    brim(h,177,189,37,leather)
    badge(h,82,115)
  },
  pillbox(h){
    h.shell(h.c,[[42,101,119,-6,-9],[111,109,128,-9,-10],[156,93,108,-14,-8],
      [164,78,95,-18,-8,h.dark]],14)
    h.pad(gold,-36,84,108,74,9,4,0,-.24,.16)
  },
  beret(h){
    h.shell(h.c,[[26,97,121,0,-4,black],[39,99,124,0,-4,black],[63,128,133,26,-6],
      [129,109,116,13,-7],[152,72,72,5,-10]],16)
    h.pad(gold,-62,77,109,21,42,7,0,-.42,.13)
  },
  glengarry(h){
    h.shell(h.c,[[30,98,120,0,-5],[54,101,123,0,-6,ruby],[125,89,109,0,-11],
      [162,35,112,0,-12],[167,12,104,0,-12]],14,.8)
    h.dot(ruby,0,174,-15,19)
    h.pad(h.c,13,-44,-123,26,165,6,.07,0,-.12)
    badge(h,68,117,silver)
  },
  nurseCap(h){
    h.shell(h.c,[[57,107,108,0,-5],[115,114,124,0,-7],[145,96,100,0,-28]],12,.79)
    h.pad(h.c,0,116,106,209,75,22,.18)
    h.pad(ruby,0,118,120,42,14,6,.18)
    h.pad(ruby,0,118,120,14,42,6,.18)
  },
  scrubCap(h){
    crown(h,33,144,102,127)
    h.dot(h.dark,0,45,-133,28,22,22)
    for(const s of both)h.pad(h.c,29*s,7,-130,15,91,6,.17,0,s*.48)
  },
  bandanna(h){
    crown(h,20,139,96,121)
    h.dot(h.dark,61,24,-111,22,21,26)
    for(const s of both)h.pad(h.c,63+21*s,-36,-123,29,150,7,.22,0,s*.28)
  },
  turban(h){
    crown(h,24,169,115,134)
    for(const s of both)h.pad(s>0?h.dark:h.c,s*44,71,112,129,61,34,0,s*.31,s*.41)
    h.pad(h.c,95,-13,-67,32,235,71,-.2,0,.18)
  },
  cowl(h){
    drape(h,h.c,151,163)
    h.shell(h.c,[[30,141,168,0,-18],[115,114,130,0,-31],[159,72,91,0,-61],
      [202,23,27,0,-122]],14)
    h.cord(h.dark,10,[-119,-113,43],[-112,33,74],[-64,74,132],[0,90,144],[64,74,132],[112,33,74],[119,-113,43])
  },
  ghillieHood(h){
    drape(h,h.c,146,157)
    crown(h,40,159,128,156)
    const n=h.far?10:24
    for(let i=0;i<n;i++){
      const a=i*Math.PI*2/n,x=Math.sin(a),z=Math.cos(a),y=z>.63?68:9
      h.pad(i%3===0?h.dark:i%3===1?h.light:h.c,x*130,y,z*149-11,42,88+(i*43%78),22,.24,a,.29*Math.cos(i))
    }
  },
  warCrown(h){
    h.shell(h.c,[[27,104,126],[99,108,136],[126,99,118]],14,.85,0)
    for(let i=0;i<10;i++){
      const x=Math.sin(i*Math.PI/5),z=Math.cos(i*Math.PI/5)
      h.shell(i%2?h.dark:h.c,[[93,24,23,x*98,z*121],[i%2?162:216,3,4,x*120,z*141]],5)
    }
    h.dot(ruby,0,69,133,23,31,10)
  },
  stetson(h){
    felt(h,166,196,172,leather)
    for(const s of both)h.cord(h.c,15,[s*120,35,-108],[s*164,62,-65],[s*178,80,0],[s*165,62,72],[s*127,37,116])
    h.pad(silver,0,59,122,36,24,6)
  },
  fedora(h){
    felt(h,147,172,154,black)
    h.pad(ivory,105,93,-6,11,98,18,.43)
  },
  veil(h){
    h.shell(h.c,[[-338,193,28,0,-182,h.dark],[-163,155,44,0,-148],[9,117,48,0,-108],
      [93,102,76,0,-61],[144,61,39,0,-13]],16,.74)
    h.cord(gold,5,[-88,44,10],[-60,101,73],[0,135,61],[60,101,73],[88,44,10])
    for(let i=-3;i<=3;i++)h.dot(ivory,27*i,136-i*i*7,66,16)
  },
  maidBonnet(h){
    h.cord(black,10,[-90,17,12],[-76,96,38],[-37,131,32],[37,131,32],[76,96,38],[90,17,12])
    for(let i=-5;i<=5;i++){
      const a=i*.256
      h.dot(h.c,107*Math.sin(a),146*Math.cos(a),43,24,26,34)
    }
  },
  clownWig(h){
    for(const s of both)for(let i=0;i<(h.far?3:7);i++)
      h.dot(i%2?h.c:h.dark,(103+28*Math.sin(i*2.4))*s,5+i*18,43*Math.cos(i*2.4),56,56,62)
    h.dot(h.c,0,130,-56,87,57,100)
  },
  foilHat(h){
    h.shell(h.c,[[29,112,133],[43,111,137,0,-7,h.dark],[102,102,118,-5,0],
      [221,40,40,12,0,h.light],[283,8,11,-2,-8]],9)
    for(const s of both){
      h.cord(silver,5,[48*s,157,5],[132*s,284,11])
      h.dot(silver,132*s,284,11,16)
    }
  },
  mortarboard(h){
    crown(h,32,142)
    h.pad(h.c,0,146,0,292,17,292,0,.76)
    h.cord(gold,5,[0,159,0],[173,158,14],[171,23,14])
    h.dot(gold,171,21,14,11,29,11)
  },
  santaHat(h){
    h.shell(h.c,[[50,105,131],[157,76,92,0,-5],[212,45,48,34,-9],[239,23,31,103,-14]],12)
    h.shell(ivory,[[19,111,134],[67,114,136],[77,101,129]],16)
    h.dot(ivory,129,222,-11,39)
  }
}

// A curved lens clipped at the temples. An opaque reflected strip reads
// through fog and shadows without a separate transparent draw pass.
function visor(h,lo,hi,w,z,c=glass,rim=black){
  h.shell(rim,[[lo,w-12,43,0,z-53],[lo+14,w,54,0,z-52],
    [hi,w,51,0,z-50]],14,.69)
  h.shell(c,[[lo+7,w-18,37,0,z-39],[lo+19,w-6,48,0,z-43],
    [hi-6,w-5,47,0,z-41]],14,.67)
  if(h.near){
    h.cord(glint,2.4,[-w*.72,hi-15,z-3],[-w*.42,hi-14,z+6],[w*.24,hi-13,z+7])
    h.pad(glint,-w*.51,(hi+lo)*.5,z+4,5,(hi-lo)*.42,3,0,-.22,-.42)
    if(h.cracked>.24){
      const y=lo+(hi-lo)*.41
      h.cord(silver,2,[.43*w,hi-5,z+6],[.21*w,y+10,z+9],[.38*w,y,z+8],[-.13*w,lo+9,z+3])
      h.cord(iron,2,[.21*w,y+10,z+9],[.07*w,y+4,z+9],[-.14*w,y+17,z+9])
    }
  }
}
function sideGuard(h,c=h.c){
  for(const s of both){
    h.shell(c,[[-79,21,47,s*85,-14],[-41,31,73,s*88,-10],
      [36,32,94,s*84,-11],[76,21,74,s*82,-11]],9,.72)
    if(!h.far)h.dot(iron,s*117,4,16,8,19,19)
  }
  h.shell(c,[[-78,91,47,0,-81],[9,113,55,0,-80],[69,93,50,0,-78]],12,.8)
}
function chinGuard(h,c=h.c,jut=153){
  h.shell(c,[[-126,69,77,0,jut-100,h.dark],[-103,92,107,0,jut-103],
    [-67,105,123,0,jut-123],[-53,108,116,0,jut-120]],12,.81)
  if(h.near)for(const y of [-98,-84,-70])h.pad(black,0,y,jut+1,66,6,8,.16)
}
function battle(h,rise=159,brim=130){
  crown(h,24,rise,113,brim)
  sideGuard(h)
  h.shell(h.dark,[[20,116,brim+5,0,-5],[32,117,brim+5,0,-5]],16,.89,0)
}
function rails(h){
  if(h.far)return
  for(const s of both){
    h.pad(black,s*112,45,-25,14,24,125,-.13)
    if(h.near)for(let k=-2;k<3;k++)
      h.pad(iron,s*122,45+2*k,-25+20*k,7,20,12,-.13)
  }
}
function work(h){
  crown(h,33,161,104,130)
  h.shell(h.c,[[24,126,153,0,16,h.dark],[31,128,154,0,16],[47,103,131,0,0]],16)
  h.cord(h.light,13,[0,44,122],[0,111,96],[0,159,34],[0,160,-37],[0,112,-100],[0,44,-131])
  if(h.near)for(const s of both)
    h.cord(h.light,6,[58*s,49,105],[58*s,111,77],[58*s,137,12],[58*s,108,-85],[58*s,46,-114])
}
function faceCage(h,c){
  for(const y of h.far?[-87]:[-102,-58,-22])h.cord(c,5.5,[-94,y,36],[-97,y,112],[-58,y,160],[58,y,160],[97,y,112],[94,y,36])
  for(const s of both)h.cord(c,6,[s*55,-111,154],[s*55,-22,161],[s*98,23,99])
}
function sealed(h,w,high,depth,lo,hi,lens){
  h.shell(h.c,[[-159,w*.77,depth*.78,0,0,h.dark],[-102,w*.95,depth*.98],
    [-2,w,depth],[high*.55,w*.996,depth*.94],[high*.92,w*.71,depth*.72],
    [high,w*.45,depth*.41]],16,.79)
  visor(h,lo,hi,w*.93,depth+31,lens)
}
const helmets={
  hardHat:h=>work(h),
  minerHelmet(h){
    work(h)
    h.shell(black,[[61,108,129,0,-4],[86,106,127,0,-4]],16,.87,0)
    h.dot(black,0,72,135,49,49,37)
    h.dot(ivory,0,72,164,36,36,15)
    h.dot(0xffee9c,0,72,177,19,19,5)
  },
  fireHelmet(h){
    work(h)
    h.shell(h.c,[[7,143,171,0,-31,h.dark],[17,146,172,0,-31],[37,112,133,0,-13]],18)
    h.shell(black,[[-151,139,43,0,-117],[-63,127,51,0,-110],[17,113,57,0,-108]],12,.7)
    h.pad(gold,0,94,142,85,111,17,-.09)
    h.pad(ruby,0,94,154,68,91,8,-.09)
    h.pad(ivory,0,94,160,14,61,8,-.09)
    h.pad(ivory,0,94,160,47,14,8,-.09)
    for(const s of both)h.pad(0xe9ed78,94*s,72,46,21,42,78,.19,0,-.23*s)
  },
  custodian(h){
    crown(h,41,229,103,122)
    brim(h,119,146,28,black)
    h.shell(silver,[[213,54,71],[228,37,44],[242,14,16]],10)
    badge(h,91,119,silver)
  },
  combatHelmet(h){
    battle(h)
    if(h.far)return
    for(const s of both)
      h.cord(h.dark,8,[s*101,-29,33],[s*67,-87,43],[s*34,-110,63],[0,-111,69])
  },
  tacticalHelmet(h){
    battle(h,164,134)
    rails(h)
    h.pad(iron,0,77,118,53,56,17,-.24)
    h.pad(black,0,71,130,31,36,10,-.24)
  },
  nvgHelmet(h){
    battle(h,167,137)
    rails(h)
    h.pad(iron,0,68,141,41,82,73)
    h.pad(black,0,30,169,152,28,46)
    for(const s of both)for(const i of [0,1]){
      const x=s*(28+52*i)
      h.cord(black,25,[x,0,102],[x,0,198-i*20])
      h.dot(0x3c7866,x,0,201-i*20,20,20,6)
      if(h.near)h.dot(glint,x-5,6,208-i*20,5)
    }
  },
  heavyHelmet(h){
    battle(h,182,149)
    h.shell(h.dark,[[24,125,153],[62,121,149]],14,.83,0)
    for(const s of both)h.pad(h.c,98*s,-34,40,53,131,86,.19,0,-.19*s)
    h.pad(black,0,59,149,109,36,17)
  },
  riotHelmet(h){
    battle(h,174,145)
    visor(h,-113,46,124,168,0x456576)
    for(const s of both)h.dot(silver,121*s,28,25,14,21,21)
    h.shell(ivory,[[69,110,140,0,-6],[82,109,137,0,-6]],16,.87,0)
  },
  flightHelmet(h){
    battle(h,171,139)
    earPads(h,black)
    visor(h,-38,57,111,151)
    h.dot(iron,0,-68,119,61,51,43)
    h.cord(black,17,[0,-79,149],[-47,-131,150],[-108,-151,113],[-139,-169,33])
  },
  maritimeHelmet(h){
    battle(h,151,137)
    rails(h)
    h.pad(black,107,49,19,52,40,99)
    h.dot(ivory,107,49,71,20,16,8)
    h.pad(silver,0,85,121,86,20,7,-.32)
  },
  jumpHelmet(h){
    battle(h,159,137)
    h.shell(h.dark,[[46,116,138,0,-3],[77,110,135,0,-3]],16,.85,0)
    h.pad(black,0,65,137,63,41,16)
    for(const s of both)h.cord(black,11,[s*95,-18,3],[s*60,-89,39],[0,-116,68])
    h.dot(h.c,0,-108,71,42,22,27)
  },
  tankerHelmet(h){
    crown(h,29,143)
    earPads(h,h.dark,39)
    for(const x of [-68,-23,23,68]){
      const top=149-.006*x*x
      h.cord(h.c,21,[x,41,106],[x,top-31,79],[x,top,-9],[x,top-49,-101],[x,8,-118])
    }
    h.cord(iron,6,[112,-25,5],[85,-66,104],[31,-68,124])
    h.dot(black,23,-68,125,20,12,12)
  },
  eodHelmet(h){
    sealed(h,161,214,171,-89,98,0x3c514e)
    h.shell(h.dark,[[-173,195,201],[-149,199,209],[-112,170,185]],16,.85)
    for(const s of both){
      h.pad(h.c,s*155,13,23,55,165,164)
      h.dot(black,s*185,44,63,12,29,29)
      h.pad(silver,s*124,132,95,49,18,59,.04,0,-s*.59)
    }
    h.pad(black,0,-121,174,138,48,22)
    if(h.near)for(let i=-4;i<=4;i++)h.pad(iron,i*14,-121,188,6,33,7)
  },
  hazmatHood(h){
    sealed(h,134,172,138,-97,63,0x48686b)
    h.shell(h.c,[[-195,196,182],[-177,190,181],[-102,129,140]],14,.83)
    h.dot(black,0,-98,162,53,43,35)
    h.dot(silver,0,-98,193,35,32,13)
    for(const s of both)h.dot(iron,68*s,-95,162,31,34,30)
  },
  powerHelmet(h){
    sealed(h,127,174,149,-36,41,0x465857)
    for(const s of both){
      h.pad(h.dark,111*s,-28,45,56,147,126,.16,0,-.22*s)
      h.pad(black,73*s,-73,134,52,109,61,-.21,0,-.54*s)
      h.pad(glint,79*s,-59,167,9,72,5,-.21,0,-.54*s)
      h.cord(h.light,17,[56*s,47,137],[59*s,122,106],[52*s,166,31],[53*s,166,-45])
    }
    h.pad(h.dark,0,-92,158,61,78,34)
  },
  spaceHelmet(h){
    sealed(h,157,207,166,-116,119,0xa86926)
    h.shell(iron,[[-164,164,176],[-145,173,181],[-127,158,171]],18)
    h.shell(silver,[[-151,178,185],[-139,177,184]],18,1,0)
    for(const s of both){
      h.dot(h.c,145*s,4,-6,43,86,71)
      h.dot(iron,182*s,4,-6,12,46,44)
      h.pad(h.dark,133*s,95,83,62,54,86)
      h.dot(ivory,133*s,95,128,22,20,6)
    }
    if(!h.far)h.pad(0xf5cd7e,-75,37,197,14,99,7,0,-.16,-.48)
  },
  gridiron(h){
    battle(h,173,144)
    faceCage(h,silver)
    h.cord(ivory,13,[0,32,138],[0,122,111],[0,173,36],[0,173,-32],[0,116,-119],[0,9,-139])
    for(const s of both){
      h.dot(ivory,s*113,15,-10,8,41,43)
      h.dot(h.dark,s*119,15,-10,5,15,16)
    }
  },
  hockeyHelmet(h){
    battle(h,151,135)
    faceCage(h,black)
    peak(h,h.c,154,24,110)
    if(!h.far)for(const x of [-30,0,30])h.cord(iron,4,[x,27,143],[x,-14,161],[x,-113,159])
    h.dot(h.c,0,-104,117,69,33,47)
  },
  motoHelmet(h){
    battle(h,166,142)
    peak(h,h.c,226,46,117)
    visor(h,-38,27,108,151,0xb26c24)
    chinGuard(h,h.c,191)
    for(const s of both)h.pad(ivory,s*106,4,-14,27,54,159,.13)
  },
  raceHelmet(h){
    sealed(h,124,169,146,-47,42,0x282630)
    chinGuard(h,h.c,168)
    h.shell(ivory,[[83,120,143],[101,116,138]],16,.82,0)
    h.pad(black,0,93,142,124,19,9,-.22)
  },
  climbingHelmet(h){
    crown(h,26,146,106,129)
    for(const s of both){
      h.cord(black,6,[s*100,39,-18],[s*86,-45,22],[s*46,-103,57],[0,-112,59])
      for(let i=0;i<3;i++)h.dot(iron,97*s,70,48-i*47,11,21,13)
    }
  },
  rescueHelmet(h){
    battle(h,152,129)
    peak(h,h.c,167,31)
    h.pad(ivory,0,82,122,83,34,6,-.23)
    h.pad(ruby,0,82,127,11,27,7,-.23)
    h.pad(ruby,0,82,127,26,10,7,-.23)
    h.dot(iron,-118,47,22,21,19,59)
    h.dot(ivory,-118,47,78,15,15,7)
  },
  skiHelmet(h){
    battle(h,163,131)
    earPads(h,black,22)
    for(const x of [-48,-16,16,48])h.pad(black,x,148-.006*x*x,54,9,11,55,-.37)
  },
  bikeHelmet(h){
    crown(h,27,154,106,136)
    h.shell(h.c,[[35,101,134,0,-20],[77,109,157,0,-44],[137,74,127,0,-51]],14)
    for(const x of [-46,0,46])h.cord(black,12,[x,81,108],[x,145,44],[x,148,-29],[x,123,-115])
    for(const s of both)h.cord(black,5,[s*101,49,5],[s*78,-67,44],[0,-108,62])
  },
  weldingHelmet(h){
    crown(h)
    h.shell(h.c,[[-144,91,54,0,89],[-47,118,89,0,85],[99,118,84,0,62],[125,104,71,0,42]],10,.57)
    h.pad(black,0,3,167,178,98,28,-.13)
    h.pad(0x29433a,0,3,182,144,66,11,-.13)
  },
  scrapHelmet(h){
    h.shell(h.c,[[-121,114,134],[-66,106,149],[92,114,138],[142,86,109]],9,.6)
    h.pad(black,0,-3,148,192,39,15)
    h.pad(leather,0,68,144,219,19,8,0,0,.13)
    for(const x of [-83,-55,28,75])h.pad(black,x,-69,149,11,52,9,0,0,.21)
    for(const s of both)h.pad(h.dark,116*s,3,-3,15,242,103,.22)
    h.cord(iron,8,[-86,84,-93],[-97,202,-92],[97,202,-92],[86,84,-93])
  },
  greatHelm(h){
    h.shell(h.c,[[-148,118,145],[-122,123,148],[63,120,146],[139,112,137],[169,89,111]],14,.79)
    h.shell(h.dark,[[38,125,153],[54,124,151]],14,.79,0)
    h.pad(black,0,1,146,214,25,13)
    h.pad(gold,0,1,156,26,277,11)
    h.pad(gold,0,41,155,199,13,10)
    for(const s of both){
      if(!h.far)for(let i=0;i<4;i++)h.pad(black,s*(32+i*16),-58-i%2*15,150-i*2,8,42,12,0,s*.23)
      h.dot(gold,109*s,44,94,9)
    }
  },
  kabuto(h){
    battle(h,166,135)
    for(let i=0;i<4;i++){
      const width=122+17*i
      h.shell(i%2?h.c:h.dark,[[-48-i*42,width+15,98,0,-62],[-2-i*42,width,89,0,-66]],14,.74)
      for(const s of both)h.pad(h.c,s*(width-27),-19-i*42,43,79,41,45,0,s*.59,s*.14)
    }
    peak(h,h.c,166,37)
    h.dot(0x7c241e,0,-72,111,83,58,43)
    h.pad(black,0,-81,153,79,15,7)
    for(const s of both){
      h.panel(gold,[s*7,79,138],[s*93,136,132],[s*199,258,100],[s*148,134,128],[s*35,48,142])
      h.cord(gold,8,[0,61,145],[s*123,135,132],[s*194,248,104])
    }
    h.dot(gold,0,86,139,37,37,17)
  },
  nasalHelm(h){
    crown(h,28,178,107,132)
    h.shell(gold,[[13,111,135],[49,110,134]],16,.94,0)
    h.pad(h.c,0,-14,136,27,123,14)
    h.cord(gold,9,[0,42,128],[0,116,99],[0,174,39],[0,175,-34],[0,112,-104],[0,39,-136])
    for(const s of both){
      h.pad(h.dark,98*s,-36,9,23,158,80,.06,0,-s*.12)
      h.dot(gold,61*s,31,113,8)
    }
  }
}

function frames(h,width,height,drop,lens,round=false){
  const y=-drop
  for(const s of both){
    const path=round?Array.from({length:11},(_,i)=>[Math.sin(i*.2*Math.PI),Math.cos(i*.2*Math.PI)]):
      [[-1,1],[.93,1],[1,.51],[.86,-.83],[.34,-1],[-.74,-1],[-1,-.46],[-1,1]]
    const rim=path.map(([u,v])=>[s*(39+u*width),y+height*v,104-12*u])
    if(lens)h.panel(lens,...rim.slice(0,-1))
    h.cord(h.c,lens?3.6:2.7,...rim)
    h.cord(h.c,3,[s*(39+width),y+height*.75,91],[s*84,y+6,61],[s*90,15,-14],[s*88,-3,-28])
    if(lens&&h.near)h.cord(glint,1.5,[s*28,y+height*.7,111],[s*48,y+height*.7,105])
  }
  h.cord(h.c,3,[-39+width,y+3,116],[0,y+8,120],[39-width,y+3,116])
}
function goggles(h,c,y,w){
  h.shell(h.c,[[-12,102,121,0,-11],[16,103,124,0,-11]],16,.93,0)
  visor(h,y,35,w,136,c,h.c)
}
function mask(h,y,width,z){
  h.shell(h.c,[[-117,width*.61,33,0,76,h.dark],[-71,width,49,0,z-52],[-43,width,56,0,z-56],
    [y,width*.97,42,0,z-52]],14,.75)
  for(const s of both)h.cord(h.dark,4,[width*s*.76,y-9,93],[s*84,1,12],[s*86,-22,-4],[width*s*.66,-86,88])
}
function roundLens(h,c){
  for(const s of both){
    h.dot(h.c,47*s,-1,103,43,43,28)
    h.dot(c,47*s,-1,122,35,35,15)
    if(h.near)h.dot(glint,47*s-9,10,136,9,6,3)
  }
}
function cartridges(h,size){
  for(const s of both){
    h.cord(iron,size,[s*42,-72,114],[s*89,-75,146])
    h.cord(black,size*.85,[s*86,-75,143],[s*104,-76,155])
    if(h.near)for(let i=-1;i<2;i++)h.pad(iron,106*s,-76+11*i,158,42,6,6,0,.84*s)
  }
}
function festival(h){
  h.shell(h.c,[[-123,33,27,0,82],[-84,66,41,0,89],[-13,89,59,0,81],[67,86,62,0,67],
    [105,57,53,0,54]],16,.81)
  for(const s of both){
    h.dot(black,s*38,1,128,29,19,12)
    h.dot(ivory,s*38,-1,139,10,7,3)
  }
}
const faces={
  spectacles:h=>frames(h,27,17,2,0),
  readers:h=>frames(h,25,12,11,0,true),
  shades:h=>frames(h,33,21,1,0x1b2734),
  aviators(h){
    frames(h,32,25,6,0x433834,true)
    h.pad(h.c,0,12,119,27,4,4)
  },
  safetyGlasses(h){
    frames(h,34,20,3,0x729595)
    h.pad(h.c,0,18,109,146,9,9)
  },
  tacticalGoggles:h=>goggles(h,0x455445,-33,99),
  snowGoggles:h=>goggles(h,0xcd7322,-39,107),
  dustGoggles(h){
    h.shell(h.c,[[-11,99,113,0,-6],[18,99,117,0,-6]],16,.92,0)
    roundLens(h,0x82613d)
    h.pad(leather,0,5,118,24,15,9)
  },
  diveMask(h){
    goggles(h,0x366783,-42,94)
    h.dot(black,0,-33,135,24,30,20)
  },
  surgicalMask(h){
    mask(h,-16,74,130)
    if(h.near)for(const y of [-38,-54,-70,-86])
      h.cord(h.light,2,[-51,y+5,120],[0,y,131],[51,y+5,120])
  },
  camoWrap(h){
    h.shell(h.c,[[-167,103,109],[-138,106,117],[-102,93,111],[-45,92,137],[-22,91,124]],16,.88)
    h.cord(h.dark,9,[-72,-72,62],[-26,-91,109],[24,-87,113],[75,-59,76])
  },
  balaclava(h){
    crown(h,16,139,97,121)
    sideGuard(h,h.c)
    mask(h,-13,81,129)
    h.shell(h.c,[[-151,98,102],[-75,97,108,0,-7],[-20,94,101,0,-10]],14)
  },
  hockeyMask(h){
    festival(h)
    for(const s of both){
      h.pad(ruby,s*48,-36,133,8,56,6,0,s*.41,-.68*s)
      if(!h.far)for(const y of [-84,-65,-46])for(const x of [10,26])h.pad(black,x*s,y,133,9,11,9)
    }
    h.panel(ruby,[-28,44,135],[28,44,135],[0,23,141])
  },
  cultMask(h){
    festival(h)
    h.shell(h.c,[[-157,7,11,0,218],[-84,39,57,0,146],[-18,47,44,0,108]],10,.74)
    for(const s of both)h.shell(iron,[[47,27,26,68*s,80],[123,22,21,112*s,85],[187,4,5,129*s,44]],8)
    h.pad(gold,0,64,132,10,66,6)
  },
  clownMask(h){
    festival(h)
    for(const s of both){
      h.panel(0x37516f,[s*14,17,139],[s*64,14,130],[s*53,77,125])
      h.panel(0x37516f,[s*21,-15,141],[s*52,-14,134],[s*44,-43,136])
      h.dot(ruby,s*62,-48,120,18,15,9)
    }
    h.dot(ruby,0,-34,151,32,31,32)
    h.cord(ruby,12,[-55,-62,123],[-36,-81,137],[0,-89,141],[36,-81,137],[55,-62,123])
    h.cord(black,5,[-50,-64,135],[-31,-79,149],[0,-85,152],[31,-79,149],[50,-64,135])
  },
  regulator(h){
    h.dot(h.c,0,-68,130,41,33,29)
    h.dot(silver,0,-68,154,27,24,8)
    h.cord(black,11,[23,-62,138],[82,-78,148],[159,-116,86],[178,-139,-36],[100,-137,-151])
  },
  gasMask(h){
    mask(h,-13,80,139)
    roundLens(h,0x354c47)
    cartridges(h,43)
    h.dot(iron,0,-69,140,33,33,21)
    h.dot(black,0,-69,159,21,21,6)
    for(const s of both)h.cord(h.c,8,[s*73,22,97],[s*87,39,22],[s*80,85,-65])
  },
  scbaMask(h){
    mask(h,-3,85,149)
    visor(h,-55,43,98,150,0x477380)
    h.dot(iron,0,-71,155,40,37,29)
    h.cord(h.c,17,[0,-71,171],[-64,-112,184],[-143,-158,125],[-191,-171,19],[-143,-154,-141])
  },
  halfMask(h){
    mask(h,-18,73,141)
    cartridges(h,33)
    h.pad(silver,0,-64,143,29,32,12)
  }
}
export const headgear=Object.fromEntries(Object.entries({...hats,...helmets,...faces})
  .map(([id,draw])=>[id,(b,g)=>draw(head(b,g.color,Object.hasOwn(helmets,id)),b)]))
