// The first hundred catalogue numbers belong to the ranged collection.
// Length is the visible profile from the main palm to the tip, in art units.
// Mass, power and timing are game balance values.
const entries=[
  ['Combat knife','Blade','stab',.33,249,58,.342,'A short guard and a blackened point. Quick straight hits.'],
  ['Bowie knife','Blade','cut',.48,349,72,.449,'Brass crosspiece and a swept point. A wider cut.'],
  ['Karambit','Blade','cut',.21,171,49,.278,'A hooked edge and a brass finger ring. Fast returns in close quarters.'],
  ['Butterfly knife','Blade','cut',.19,205,45,.262,'Two pinned handles with worn hinges. Light and quick.'],
  ['Switchblade','Blade','stab',.16,181,46,.265,'A narrow point in a dark case. Fast, short thrusts.'],
  ['Survival knife','Blade','cut',.42,291,64,.387,'A notched spine and a deep green grip. A measured cut.'],
  ['Hunting knife','Blade','stab',.32,261,61,.367,'Antler scales polished smooth by years of use. A quick point.'],
  ['Kitchen knife','Blade','cut',.29,306,57,.355,'A broad kitchen edge. Three white studs in the handle.'],
  ['Meat cleaver','Blade','chop',.81,315,84,.533,'A heavy rectangular blade from a chopping block.'],
  ['Machete','Blade','sweep',.83,596,89,.591,'A rust stain at the heel and a long, sweeping reach.'],
  ['Kukri','Blade','chop',.76,472,93,.563,'A forward bend puts weight behind the chop.'],
  ['Bayonet','Blade','stab',.51,391,75,.428,'A worn olive grip and a long point. Narrow reach.'],
  ['Box cutter','Blade','cut',.12,129,34,.237,'Yellow paint and a short snap-off blade. Very little reach.'],
  ['Straight razor','Blade','cut',.11,158,39,.248,'Ivory scales with a brass pivot. A fast returning edge.'],
  ['Scalpel','Blade','stab',.06,117,33,.221,'A slim silver handle from the clinic. Shortest reach in the case.'],
  ['Fire axe','Axe','chop',2.25,867,143,.868,'Red enamel, an exposed steel cheek and a long two-handed swing.',206],
  ['Woodcutting axe','Axe','chop',1.91,786,128,.79,'An ash handle with a broad, weathered head.',191],
  ['Hatchet','Axe','chop',.94,432,94,.583,'Short enough to swing in a doorway. The head bears a maker’s mark.'],
  ['Tactical tomahawk','Axe','cut',.72,451,82,.506,'A narrow black head on a wrapped grip. A fast returning chop.'],
  ['Pickaxe','Tool','chop',2.36,914,154,.962,'A long haft and a heavy curved head. A deliberate overhead blow.',219],
  ['Ice axe','Tool','chop',.71,551,82,.487,'Blue lacquer and a hooked, notched beak.'],
  ['Baseball bat','Blunt','sweep',1.07,804,99,.647,'A taped knob and a maple barrel. Broad swings push a crowd back.',123],
  ['Cricket bat','Blunt','sweep',1.25,766,105,.693,'A flat willow face and a faded club stripe.',124],
  ['Crowbar','Tool','bash',1.52,679,103,.671,'A chipped red curve. A solid hit with a strong shove.'],
  ['Sledgehammer','Tool','chop',3.03,904,173,1.094,'A forged head with battered faces. Long recovery and tremendous weight.',222],
  ['Claw hammer','Tool','bash',.73,328,73,.456,'A split claw opposite a polished striking face.'],
  ['Ball-peen hammer','Tool','bash',.84,367,79,.493,'The rounded end still carries a smear of copper.'],
  ['Pipe wrench','Tool','bash',1.46,499,98,.637,'A ridged steel jaw on a red cast handle.'],
  ['Adjustable spanner','Tool','bash',.65,302,68,.428,'A silver sliding jaw. Quick, close blows.'],
  ['Metal pipe','Improvised','bash',1.24,662,89,.566,'Stripped from an old radiator. A hollow ring with each impact.'],
  ['Police baton','Blunt','bash',.67,511,69,.401,'A flared rubber grip and a weighted cap.'],
  ['Telescopic baton','Blunt','bash',.52,588,66,.383,'Three graduated bands of dark steel.'],
  ['Tonfa','Blunt','cut',.71,525,76,.447,'A cross grip gives the club a distinctive returning arc.'],
  ['Brass knuckles','Fist weapon','fist',.32,64,55,.308,'Four burnished rings. A heavier close punch.'],
  ['Knuckle gloves','Fist weapon','fist',.39,72,51,.289,'Leather padding over four hard ridges. Short, quick combinations.'],
  ['Stun baton','Electrical','stun',.83,547,54,.599,'Blue charge bands glow at the tip. Prolonged stagger on contact.'],
  ['Shovel','Tool','sweep',1.89,1092,111,.81,'An iron blade below a stamped collar. A long, broad sweep.',245],
  ['Entrenching tool','Tool','chop',1.24,621,96,.632,'A folded steel hinge and a triangular grip.'],
  ['Garden fork','Tool','thrust',1.76,1088,114,.728,'Four tines beneath an oak shaft. Long straight reach.',216],
  ['Screwdriver','Tool','stab',.22,235,49,.294,'Translucent amber ribs on a narrow handle.'],
  ['Tire iron','Tool','bash',.91,462,84,.526,'A turned socket at one end. Swings with a low thud.'],
  ['Golf club','Sporting equipment','sweep',.64,971,78,.556,'A polished club face on a slim metal shaft. A wide arc.',104],
  ['Hockey stick','Sporting equipment','sweep',.87,1274,86,.664,'Striped tape on the blade and shaft. The widest reach in the rack.',222],
  ['Pool cue','Sporting equipment','thrust',.61,1196,71,.513,'A chalked tip and an inlaid butt. Light, straight strikes.',228],
  ['Chainsaw','Powered tool','saw',3.16,794,131,.624,'A battered orange housing. The chain bites in short surges.',218],
  ['Hedge trimmer','Powered tool','saw',2.07,852,101,.493,'Paired teeth under a green motor cover. Brief cutting sweeps.',204],
  ['Broken bottle','Improvised','stab',.24,247,53,.327,'The label is half gone. A short jagged edge.'],
  ['Bicycle chain','Improvised','chain',.94,705,81,.597,'Oily steel links. A long wind-up leads into a broad whipping arc.'],
  ['Frying pan','Improvised','bash',1.31,454,95,.613,'A blackened iron bowl and a brass handle rivet.'],
  ['Fire extinguisher','Improvised','bash',2.78,589,128,.924,'A battered red cylinder. Slow, forceful hits.',211]
]
export const blades=Object.fromEntries(entries.map(([name,category,family,mass,length,power,period,note,grip=0],i)=>{
  const n=i+101
  return ['fw'+n,{name,category,family,mass,power,period,note,length,grip,n,number:n,reach:length*.00089}]
}))
export const meleeWeapons=blades

// Resolve the combo beat once, at wind-up. Gameplay, hit pause and the
// retargeted arm tracks share these times at every simulation rate.
export function weaponMove(style,kind){
  const {family:f,mass,period,power}=style
  const last=kind==='turn',counter=kind==='riposte',back=kind==='return'
  const point=f==='stab'||f==='thrust'||f==='fist'
  const broad=f==='sweep'||f==='chain'||f==='saw'
  const heavy=f==='chop'||f==='bash'
  const end=Math.max(.26,period*(counter?.84:last?1.29:back?1.07:1))
  const hit=Math.max(.105,end*(counter?.29:f==='chain'?.54:f==='saw'?.28:heavy?.449:broad?.416:.382))
  const cost=Math.ceil((4.7+period*10+mass*1.21)*(counter?.53:last?1.18:1))
  const damage=power*(counter?1.68:last?1.31:back?1.07:1)
  const stagger=f==='stun'?1.42:.185+period*.25+(heavy?.14:0)
  const clip=last&&!point&&!heavy?'C':back?'B':'A'
  const peak=clip==='A'?.547:clip==='B'?.451:.097
  return {hand:-1,hit,end,cost,damage,clip,peak,thrust:point,hold:.023+Math.min(.046,mass*.019),
    push:(heavy?.59:point?.16:.33)+mass*.134,stun:stagger,
    cone:point?.78:broad?.41:.599,limit:point||f==='stun'?1:broad?(last?4:3):heavy&&last?2:1}
}
