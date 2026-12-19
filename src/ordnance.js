// Save keys follow the displayed field collection. All values are game
// balance. The original Orchard grenade remains a separate legacy item.
const rows=[
  ['Fragmentation grenade','Explosive',.23,'blast',168,5.6,1.42,'A broad burst after a short bounce.'],
  ['Concussion grenade','Explosive',.25,'concuss',52,6.4,1.08,'Knocks a crowd off balance with a rolling pressure wave.'],
  ['Impact grenade','Explosive',.21,'impact',148,4.4,1.86,'Bursts on the first solid contact.'],
  ['Incendiary grenade','Incendiary',.29,'fire',22,3.8,4.8,'Spreads a low patch of flame. Water puts it out.'],
  ['Thermite grenade','Incendiary',.34,'fire',39,2.15,6.4,'A concentrated bright pool that lasts longer.'],
  ['Molotov cocktail','Incendiary',.37,'fire',17,4.2,3.6,'Glass breaks on contact and a wide pool burns briefly.'],
  ['Flashbang','Disorientation',.18,'flash',0,7.8,1.06,'A sharp pulse interrupts nearby infected without damaging them.'],
  ['Smoke grenade','Concealment',.26,'smoke',0,4.4,11,'Smoke breaks the line of sight of raiders and infected.'],
  ['Tear gas grenade','Riot control',.27,'gas',0,4.2,7.6,'Haze stalls infected until it disperses.'],
  ['Stinger grenade','Riot control',.24,'stun',0,5.3,1.19,'A concussive thump pushes the front row back.'],
  ['Anti-personnel mine','Mine',.54,'proximity',160,4.4,90,'Settles on the ground and reacts to approaching infected or raiders.'],
  ['Anti-vehicle mine','Mine',.83,'vehicle',210,5.2,90,'Triggers near a vehicle and damages its condition.'],
  ['Directional mine','Mine',.59,'directional',184,6.1,90,'Responds to infected or raiders in the forward arc.'],
  ['Bounding mine','Mine',.68,'bound',171,5.4,90,'Leaps from the ground when an infected or a raider approaches.'],
  ['Demolition charge','Demolition',.65,'charge',193,5.8,2.64,'A compact charge with a short audible countdown.'],
  ['Satchel charge','Demolition',.88,'charge',221,6.9,3.95,'A heavy canvas pack with a wide blast.'],
  ['Breaching charge','Demolition',.48,'breach',143,3.7,1.78,'A short blast can force a nearby closed door.'],
  ['Dynamite','Explosive',.34,'blast',178,5.1,2.31,'A long bouncing arc before a sharp burst.'],
  ['Plastic explosive charge','Explosive',.51,'charge',212,4.8,3.14,'A powerful compact blast with a slower countdown.'],
  ['Remote-detonated charge','Explosive',.62,'remote',202,5.9,90,'Use its action slot again after it lands to trigger it. Expires after 90 seconds.'],
  ['Timed explosive charge','Explosive',.58,'charge',183,6.3,6,'Emits countdown clicks for six seconds after landing.'],
  ['Rifle grenade','Launched explosive',.33,'lob',154,4.7,2.7,'A quick arc ending in a compact burst.'],
  ['Explosive mortar shell','Launched explosive',.76,'lob',207,6.4,2.9,'A high arc ending in a wide impact.'],
  ['Anti-tank rocket','Launched explosive',.89,'rocket',234,4.3,1.7,'A fast, straight flight that also damages vehicles.'],
  ['High-explosive artillery shell','Launched explosive',1.02,'lob',239,7,2.84,'The heaviest throw, with a large, slow-fading blast.']
]
export const ordnance=Object.fromEntries(rows.map(([name,category,mass,kind,power,radius,length,note],i)=>
  ['fw'+(151+i),{name,category,mass,kind,power,radius,length,note,
    planted:category==='Mine'||kind==='charge'||kind==='remote'||kind==='breach',
    zone:kind==='smoke'||kind==='gas'||kind==='fire'}]))
