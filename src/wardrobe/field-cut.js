import {limit} from './tailor.js'
import {muscle} from './physique.js'

// Pattern space is in millimetres. Keep the sewn loops at the neck,
// armholes, wrist and boot top. Insert courses only between those loops,
// where the fabric has to change direction across a pressure fold.
const bodyCourses=[910,947,982,1017,1048,1099,1132,1169,1200,1229,1282,1310]
const armCourses=[929,975,1012,1066,1098,1127,1154,1194,1237,1278]
const legCourses=[194,229,267,315,351,403,443,475,503,522,549,575,618,669,726]
// The insulated shell has broad pressure folds and a stiffer forearm.
// Keep its extra rows at the elbow, the draw channel and the vent.
// A pack with armour or tools covers most of the drape.
// Keep the close rows on the exposed knees, elbows and chest.
const courses={arm:armCourses,leg:legCourses,body:bodyCourses,
  loadedBody:[1282],loadedArm:[1066,1098,1127,1154],loadedLeg:[443,475,503,522,549,575],
  parka:[910,947,1048,1099,1169,1229,1282],parkaArm:[975,1066,1098,1127,1154,1194]}
export function refineCut(rows,part,turned=0){
  const extra=courses[part]
  const start=Math.max(rows[0]+22,turned),end=rows.at(-1)-10
  for(const y of extra)if(y>start&&y<end&&rows.every(h=>Math.abs(y-h)>=9))rows.push(y)
  rows.sort((a,b)=>a-b)
}

const curve=(v,a,b)=>{
  const t=limit((v-a)/(b-a))
  return t*t*(3-2*t)
}
// A rolled crease carries a lit ridge on one side and a softer hollow
// on the other. Never use a hard break at the front/back join.
const crease=(d,span)=>muscle(d,span)-.77*muscle(d+span*.96,span*.83)

export function jacketCut(y,u,side,across,back,person,fit){
  const edge=Math.abs(side),lateral=2*u-1
  const rear=back*curve(across,0,.38)
  const waist=muscle(y-1068,219),seat=curve(y,1020,881)
  // A lightly fitted waisted jacket. Leave room across the lower ribs,
  // the abdomen and the tops of the cargo pockets on heavier builds.
  const t=1-.42*person.fat+.16*person.strong
  const bend=(1-.14*rear)*(.62+.38*edge)
  const intake=(waist*(19+3*fit)*t+seat*(13+2*fit))*bend
  // Tension runs from the underarm to the middle of the back. Across
  // the placket, keep a straight grain and quiet button stand.
  const draft=edge*.82+.18*rear
  const pull=muscle(edge-.72,.4)*crease(y-1159-113*edge-23*lateral-38*rear,33)
  const tuck=crease(y-1014-17*side+61*edge-20*rear,31)
  const hem=crease(y-926-13*side-50*edge-17*rear,26)
  const seam=muscle(edge-.832,.095)*muscle(y-1163,181)
  const pleat=rear*muscle(y-1205,156)*crease(edge-.565,.138)
  const ripple=draft*(6.4*tuck+5*hem+4.8*pull)-4.1*seam+4.5*pleat
  const ribs=muscle(y-1276,123)
  const chest=ribs*(1-rear)*muscle(edge-.53,.56)
  const blades=rear*muscle(y-1324,138)*muscle(edge-.56,.5)
  const tail=seat*across**2*(back?-18:8)
  return {
    width:3.2*ribs-intake+ripple,
    depth:7.1*chest+6.8*blades-.84*intake+ripple-4.8*rear*muscle(side,.21)*ribs,
    drop:tail,
    shade:(.94-.088*seam+.019*ripple-.17*muscle(y-1028,106)*draft-.1*blades)*
      (1-(.23+.064*rear)*curve(y,1304+28*edge,1310+28*edge))
  }
}

// The belt holds the shirttails while the oilskin has to swing freely
// below the hip. The side seam uses a shared displacement on both faces.
export function workCut(y,side,across,back,person,coat){
  const edge=Math.abs(side),rear=back*curve(across,0,.4)
  const upper=curve(y,1431,1353),gather=curve(y,coat?884:1007,coat?984:1050)
  const waist=muscle(y-1115,181),hip=muscle(y-976,147)
  const seam=muscle(edge-.831,.094)*muscle(y-1176,180)
  const press=crease(y-1083+side*38-26*rear+(coat?39:-18)*edge,coat?44:25)
  const pleat=crease(y-1019-83*edge-22*side-18*rear,38)
  const drag=crease(y-1177-123*edge+32*side-17*rear,41)*muscle(edge-.68,.44)
  const fold=upper*gather*((coat?5.9:4.3)*press+(coat?4:6.3)*pleat+6*drag-4*seam)*
    (.23+.77*edge+.33*rear)
  const nape=muscle(y-1333,119)
  const blades=nape*rear*muscle(edge-.52,.5)
  const darts=rear*muscle(y-1197,140)*crease(edge-.54,.124)
  const ease=coat?21*waist+11*hip+5*nape:9*waist+2.5*nape
  const intake=upper*gather*ease*(1-.41*person.fat)*(.53+.47*edge)
  return {
    width:fold-intake,
    depth:fold-.68*intake+5.2*blades+4.6*darts+3.7*(1-rear)*nape,
    drop:coat?-4.6*rear*hip:0,
    shade:(.965+.018*fold-.14*seam-.24*hip*gather-.07*blades)*
      (1-(coat?.079:.16)*curve(y,1318+18*edge,1324+18*edge))
  }
}

// Ease the insulated shell over the same shoulders, but keep its deeper
// lining at the waist. A draw channel holds the broad folds above a
// straighter skirt. Let them disappear before reaching the pocket bags.
export function parkaCut(y,side,across,back,person){
  const fit=workCut(y,side,across,back,person,true)
  const rear=back*curve(across,0,.4)
  const hip=curve(y,988,854),tension=muscle(y-1052,78)
  const dart=muscle(Math.abs(side)-.72,.19)
  const panel=curve(y,1314+32*Math.abs(side),1321+32*Math.abs(side))
  const seam=muscle(y-1047+14*rear-9*side,9)
  const creaseBack=rear*crease(y-862+16*side-131*Math.abs(side),50)
  const ripple=(4.4*crease(y-1087-21*side+22*rear,28)-3.8*seam)*tension+5*creaseBack
  return {
    width:fit.width*.35-hip*(12-5*person.fat)+ripple*.63,
    depth:fit.depth*.72+1.8*hip+ripple-3.6*dart*muscle(y-1201,186),
    drop:fit.drop,
    shade:fit.shade*(1-.148*panel-.087*dart-.21*seam+.02*ripple)
  }
}

// A stretch waistband takes in a sweatshirt much more than the bottom
// of a zip-front fleece. Release the cloth above it in a few oblique folds.
export function knitCut(y,side,across,back,person,id,hem){
  const ski=id==='skiJacket',pullover=id==='hoodie'
  const fit=workCut(y,side,across,back,person,ski)
  const high=y-hem,edge=Math.abs(side),rear=back*curve(across,0,.36)
  const band=curve(high,pullover?79:61,pullover?41:13)
  const waist=(pullover?25:ski?18:10)*band*(1-.41*person.fat)
  const turn=crease(high-73-38*(1-edge)+13*side-16*rear,25)
  const slack=(pullover?5.1:3.7)*turn*(.46+.54*edge)
  return {
    width:fit.width-waist+slack,
    depth:fit.depth-.81*waist+slack,
    drop:fit.drop-5*rear*band,
    shade:fit.shade*(1-.1*band+.018*slack)
  }
}

export function sleeveCut(y,side,out,back,s,id){
  const coat=id==='raincoat'||id==='parka',rolled=id==='rolledShirt'
  const reverse=back*out
  const end=curve(y,904,955)*curve(y,1330,1297)
  // On a bent arm the cloth piles up in front of the elbow, with a
  // longer diagonal pull on the outer forearm. Keep the elbow cap taut.
  const inner=curve(side,.8,-.55)
  const pleat=crease(y-1097+25*side+14*s-14*reverse,20)
  const second=crease(y-1142-30*side-7*s,26)
  const wrist=crease(y-962-18*side+21*reverse,20)
  const fall=crease(y-1205-56*side-31*reverse,36)
  const relief=(1-.73*reverse)*((2.6+3.1*inner)*pleat+4.3*second)+3.3*wrist+3.1*fall
  const intake=(coat?12:rolled?2:4)+3.7*muscle(y-960,119)+1.6*muscle(y-1124,98)
  const yoke=curve(y,1317-34*side,1332-34*side)
  const shoulder=(coat?12:rolled?3:5)*muscle(y-1340,113)*(.7+.3*side)
  const facing=coat?.105:rolled?.15:.23
  return {offset:end*(relief-intake)-shoulder,shade:.94-facing*yoke+end*(relief*.022-.09*inner)}
}

export function trouserCut(y,side,out,back,s,hem,fit){
  const u=curve(y,772,634),lower=curve(y,516,227)
  const ankle=curve(y,hem,hem+64)
  // The rolled cuff stays aligned with the shaft. Remove the excess
  // flare above it and release cloth over the kneecap and calf.
  const peg=(6.8+10.7*lower)*fit*u
  const front=out*(1-back),rear=out*back,patella=muscle(y-519,70)
  const knee=crease(y-460-22*side-11*s,21)+.8*crease(y-493+36*side,24)
  const boot=crease(y-hem-67+19*side+13*rear,20)
  const calf=crease(y-hem-128-33*side+8*s,37)
  const hip=crease(y-666+48*side+20*s-56*rear,34)
  const fold=ankle*(knee*(3.2+2.7*rear-1.45*front)+5*boot+3.6*calf*lower+3*hip)*u
  return {
    width:-peg+fold-3.7*muscle(y-461,73),
    depth:-.79*peg+fold+patella*(front*7.8-rear*3.6),
    shade:.9+fold*.023-.12*rear*patella-.068*lower-.055*front*patella
  }
}
