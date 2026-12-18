import {hash,random} from '../../Elsewhere/src/math.js'

// Each shipyard offers a few practical fits for its own class. The
// equipment stream is independent of hull paint and the deck mould.
const packages={
  skiff:['Oars & rope','Market crates','Creek tackle','Camp kit'],
  jon:['Slatted deck','Trap boxes','Camp kit','Creek tackle'],
  punt:['Landing pole','Willow baskets','Camp kit','Glass float'],
  dinghy:['Oars & rope','Camp kit','Market crates','Glass float'],
  rubber:['Shore pack','Dive pair','Inflator & rope','Shore pack'],
  dory:['Lobster pots','Line fishing','Market crates','Lobster pots'],
  pram:['Glass float','Camp kit','Landing pole','Willow baskets'],
  bass:['Twin rods','Casting chair','Live tank','Bait tray'],
  open:['Stern locker','Rod racks','Picnic table','Dive pair'],
  lobster:['Lobster pots','Line fishing','Trap boxes','Lobster pots'],
  canal:['Window boxes','Copper vents','Canal garden','Roof lockers'],
  runabout:['Two-tone seats','Beach picnic','Ski locker','Swim club'],
  taxi:['Water shuttle','Quay shuttle','Harbour express','Island hop'],
  pontoon:['Picnic table','Sun mattress','Cool box','Cocktail rail'],
  netter:['Seine drum','Trap boxes','Seine drum','Line fishing'],
  creek:['River cooler','Mooring line','Camp kit','Deck locker'],
  rib:['Dive pair','Shore pack','Inflator & rope','Bow locker'],
  work:['Davit & cable','Chain drum','Lifting hook','Cargo slings'],
  tow:['Twin wakeboards','Slalom ski','Surf rack','Twin wakeboards'],
  lake:['Picnic table','Sun mattress','Cool box','Cocktail rail'],
  day:['Canvas shade','Deck table','Sun mattress','Umbrella rack'],
  cuddy:['V berth','Tackle locker','Sun mattress','Cool box'],
  sportfish:['Live tank','Rod racks','Bait tray','Outriggers'],
  crab:['Crab creels','Seine drum','Crab creels','Trap boxes'],
  pilot:['Searchlight','Tow line','Navigation tower','Boarding rail'],
  sprint:['Twin rods','Casting chair','Live tank','Bait tray'],
  launch:['Inlaid deck','Wind deflector','Cockpit cover','Twin cowl'],
  ski:['Ski rack','Pylon & rope','Stern locker','Swim club'],
  schooner:['Tan sailcloth','Reefed gaff','Canvas boom','White sailcloth'],
  jetboat:['Rescue cage','Day cage','Rescue cage','Navigation cage'],
  lifeboat:['Recovery cradle','Rescue bags','Dive pair','Recovery cradle'],
  fisher:['Outriggers','Tackle locker','Deep lines','Rod racks'],
  classic:['Inlaid deck','Twin cowl','Wind deflector','Inlaid deck'],
  narrow:['Canal garden','Brass stove','Window boxes','Copper vents'],
  tug:['Tow line','Dock winch','Fender pack','Chain drum'],
  cabin:['V berth','Deck table','Stern locker','Sun mattress'],
  race:['Vent hood','Sprint tips','Fairing vents','Intake scoop'],
  patrol:['Dive pair','Searchlight','Rescue bags','Navigation tower'],
  catfish:['Outriggers','Line fishing','Live tank','Deep lines'],
  cutter:['White sailcloth','Ocean stays','Canvas boom','Tan sailcloth'],
  riverbus:['Solar deck','Solar awning','Solar launch','Solar shuttle'],
  offshore:['Twin intakes','Fairing vents','Sprint tips','Vent hood'],
  flybridge:['Deep lines','Twin outriggers','Rod racks','Outriggers'],
  heritage:['Inlaid deck','Wind deflector','Stern fins','Twin cowl'],
  rapid:['Navigation tower','Dive pair','Shore pack','Searchlight'],
  tunnel:['Sprint tips','Vent hood','Fairing vents','Intake scoop'],
  salvage:['Lifting hook','Cargo slings','Chain drum','Davit & cable'],
  cruiser:['Cocktail rail','Sun mattress','Stern locker','Swim club'],
  record:['Twin intakes','Vent hood','Tail plane','Tail plane'],
  trimaran:['Sprint tips','Twin intakes','Tail plane','Vent hood'],
  bluewater:['Survey launch','Solar tender','Dive pair','Expedition'],
  pursuit:['Searchlight','Dive pair','Navigation tower','Recovery cradle'],
  rescue:['Recovery cradle','Searchlight','Tow line','Rescue bags']
}

export function boatEquipment(order){
  const list=packages[order.key],r=random(hash(order.key+'/gear',order.stamp))
  const variant=r.int(0,list.length-1)
  return {variant,fit:list[variant],port:r()<.5,trim:r.int(0,2),stripe:r.int(0,2)}
}
