import {scale} from './geo.js'

const tile=[0x145456,0x1e5276,0x8c4323,0x38635b]
const wood=[0x613923,0x834829,0x5b3527,0x2e5853]
const lime=[0xf5dfbe,0xe3ca9f,0xffebc9,0xf5dbb4]

// A low flat house borrows shade from the terrace above its entrance.
// On pitched houses the main hall opens under the eaves. Keep the two
// or three bays together, even when one is above the carriage door.
export function villaFinish(f,a){
  const {block,seed,quarter,city}=a
  const roof=f.tags['roof:shape'],flat=!roof||roof==='flat'
  const cold=city.frozen||city.mountain,timber=f.tags['building:material']==='wood'
  const walkup=quarter.form==='walkup'
  const modern=flat&&quarter.form!=='court'||walkup
  const key=((block>>>5)+(seed>>>6)%3)%4
  const stone=scale(lime[key],cold?.897:1)
  return {cold,modern,timber,walkup,flat,stone,wood:wood[key],glaze:tile[(block>>>3)%4]}
}

export function villaFrame(a,w,finish){
  const {levels,cols,len,y,dy,index,top,gap}=w
  const {modern,cold,timber,flat,walkup,wood,stone}=finish
  if(index||gap<.76||len<4.5||dy<3.074||!flat&&levels===1)return
  const {seed,city,variant}=a,step=len/cols
  const phase=(seed>>>6)%3,wing=timber&&!modern&&phase===2&&cols>1
  const bays=walkup?3+variant%2:modern?1+(seed>>>9)%2:wing?Math.min(cols-1,2):cols%2?3:2
  const count=Math.min(cols,bays)
  const offset=wing||modern&&(seed>>>3)%3
  const first=offset?(seed%2?0:cols-count):Math.floor((cols-count)/2)
  const l=first*step+.069,r=(first+count)*step-.069
  const d=Math.min(gap-.157,(cold?.769:city.hot?1.423:1.139)+.109*(variant%3))
  const tiers=modern?5:timber?(phase?4:2):1+variant%2
  const floor=Math.max(1,levels-tiers)
  const low=y+dy*floor-.117,up=flat?(levels===1?1.329:.669)+.238*((seed>>>10)%3):-.062
  const colour=timber&&!modern?wood:stone
  return {l,r,d,low,high:top+up,count,first,floor,colour}
}

// Every corner of the distant silhouette lands on the walkable mesh.
// Only the outer returns, piers and principal courses survive at distance.
export function villaShell(w,plan,finish,quad){
  const {l,r,d,low,high,colour,floor}=plan
  const {q,top,levels,y,dy}=w
  const {timber,modern,wood,flat,glaze}=finish
  const material=timber&&!modern?6:78
  const band=(z,b,t,c,mat)=>quad(q(l,z),q(r,z),b,t,c,mat)
  for(const x of [l,r]){
    quad(q(x,.028),q(x,d),low,high,colour,material)
    const edge=x===l?x+.153:x-.153
    quad(q(x,d),q(edge,d),low,high,colour,material)
  }
  for(let i=floor;i<levels;i++){
    const b=y+i*dy
    band(d+.017,b-.117,b+.077,colour,material)
    band(d-.063,b+.607,b+.707,wood,6)
  }
  if(flat){
    band(d+.017,top-.117,top+.138,colour,material)
    band(d-.084,top+.137,top+.284,glaze)
  }
  band(d+.023,high-.173,high,colour,material)
}

export function villaOutline(a,w,quad,f){
  const finish=villaFinish(f,a),plan=villaFrame(a,w,finish)
  if(plan)villaShell(w,plan,finish,quad)
}
