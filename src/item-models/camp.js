// Packed equipment is inert. None of these pieces has an emissive
// material, a collision footprint, a camp service or a protected radius.
const amber=0xe48625,lens=0xb0c7be,iron=0x2b363a,steel=0x768689,blue=0x407285,pine=0x56663a
const brass=0xc39553,brown=0x704429,wood=0xa26535,board=0xc58e50,linen=0xf2d398
export function campBundle({disc,rod,box,oval},id){
  switch(id){
    case 'wall':
    case 'board':{
      const wall=id==='wall',l=wall?850:611
      for(let i=0;i<4;i++)box(0,42*i,0,l,40,169,i%2?board:wood,wall&&(i===0||i===3)?i===0?.28:-.28:0)
      for(const x of [-1,1]){
        box(x*l*.28,0,0,39,169,wall?278:179,linen)
        for(const z of [-59,59])disc(x*l*.43,168,z,7,4,iron,7,6)
      }
      break
    }
    case 'lantern':
      disc(0,0,0,101,49,0x28746c)
      disc(0,49,0,79,147,lens)
      for(let i=0;i<6;i++){
        const a=i*Math.PI/3
        disc(Math.sin(a)*85,47,Math.cos(a)*85,5,149,brass)
      }
      disc(0,196,0,103,21,iron)
      disc(0,217,0,95,36,0x28746c,49)
      for(const s of [-1,1])rod([s*87,205,0],[s*49,321,0],7,iron)
      rod([-49,321,0],[49,321,0],12,brown)
      break
    case 'markerLamp':
      disc(0,0,0,137,26,iron)
      disc(0,26,0,119,39,0xad4b23)
      disc(0,65,0,92,68,amber,79)
      disc(0,133,0,79,14,iron)
      for(let j=0;j<4;j++)disc(Math.sin(j*Math.PI/2)*94,61,Math.cos(j*Math.PI/2)*94,6,74,steel)
      break
    case 'workLight':
    case 'lightMast':{
      const twin=id==='workLight'
      for(let i=-1;i<=1;i++)rod([-351,24,i*44],[143,52,i*28],18,steel)
      for(const x of [-275,-22])box(x,0,0,33,79,154,twin?brass:blue)
      if(twin){
        box(148,51,0,42,26,362,iron)
        for(const z of [-105,105]){
          box(185,78,z,224,93,184,amber)
          box(185,171,z,209,12,173,iron)
          box(185,183,z,184,4,148,lens)
        }
      }else{
        oval(214,0,0,141,206,lens,12)
        box(222,0,0,53,211,291,blue)
        rod([-332,70,75],[-96,70,75],31,iron)
      }
      break
    }
    case 'fire':
      for(const x of [-1,1]){
        rod([x*-172,35,-116],[x*172,35,116],29,brown)
        rod([x*-140,102,-132],[x*140,102,132],38,wood)
      }
      box(0,4,0,48,144,254,linen)
      box(0,147,0,114,39,76,0xbe392d)
      box(0,186,0,74,2,49,brass)
      break
    case 'coldFire':
      disc(0,0,0,180,39,iron,192,14)
      disc(0,39,0,192,9,steel,192,14)
      disc(0,48,0,177,3,iron,177,14)
      for(let i=0;i<6;i++){
        const a=i*Math.PI/3
        oval(Math.cos(a)*99,46,Math.sin(a)*99,32,23,i%2?0x57514c:0x776e64,7)
      }
      for(const x of [-1,1]){
        rod([x*166,27,0],[x*222,56,0],12,steel)
        rod([x*222,56,-56],[x*222,56,56],13,brown)
      }
      break
    case 'bedroll':
      rod([-272,122,0],[272,122,0],122,pine,122,12)
      for(const s of [-1,1]){
        rod([s*131,122,0],[s*174,122,0],128,brown,128,12)
        for(let i=0;i<5;i++)rod([s*(272+i),122,0],[s*(273+i),122,0],107-i*20,i%2?pine:linen,107-i*20,11)
      }
      break
    case 'stash':
      box(0,0,0,417,248,341,wood)
      for(const x of [-181,181])box(x,0,0,38,252,357,steel)
      for(const y of [0,198])box(0,y,0,422,46,368,board)
      for(const s of [-1,1])rod([-154,204,s*178],[154,41,s*178],19,board,19,5)
      box(0,151,191,38,64,21,iron)
      break
    case 'collector':
      disc(0,0,0,181,349,blue)
      for(const y of [8,158,298,333])disc(0,y,0,187,19,steel)
      disc(0,352,0,161,4,iron)
      rod([0,68,182],[0,68,229],19,brass)
      break
    case 'plot':
      box(0,0,0,372,102,307,brown)
      for(const s of [-1,1]){
        box(0,0,s*158,398,128,26,wood)
        box(s*189,0,0,22,128,299,wood)
      }
      for(let i=-2;i<=2;i++)rod([37*i,107,-95],[37*i,108,97],14,pine)
      box(0,124,0,93,21,117,linen)
      break
    case 'snare':
      box(0,0,0,367,83,237,pine)
      for(const z of [-61,0,61])for(const x of [-121,-54,0,54,121])disc(x,83,z,22,43,iron,3,5)
      for(const x of [-91,91])box(x,0,0,21,132,249,brass)
      break
    default:return false
  }
  return true
}
