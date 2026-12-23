# Recognise a region from the street

**In development for Alpha · Core · P1 · 23 December 2026**

Hide the interface, street names and signs. From the pavement outside an ordinary shop, a player should be able to tell whether they are in a Chinese, Russian or Arabic-language region. The same should hold from across the river at night. Today the Chinese-language districts can feel interchangeable with other towns, and a player can miss glass skyscrapers entirely.

This is a full rebuild of the procedural building families in these regions. It includes the placement and shape of whole blocks, everyday buildings, the skyline and the details visible at walking speed. Search **Regional architecture** in the [production review](Tools.md) for the seven linked [work items](Production-backlog.json).

## Original skyline · 22 December

The ordinary urban office branch in [the atlas](../Elsewhere/src/blocks.js) used to draw three to eight floors. The game [read the mapped height](../src/regions.js) and [chose a regional wall finish](../src/regional-trim.js). In a Chinese avenue district only one office variant got the glass curtain wall at this step. A later [individual building design](../src/buildings.js) could replace the finish again.

| Sample from seed `Salt-1XQQGTC` | Site | Buildings | Tallest in floors | Regional glass choices |
| --- | --- | ---: | ---: | ---: |
| Chinese · avenue | `p0/70/-93` | 809 | 8 | 20 |
| Chinese · wharf | `p1/-955/376` | 1,838 | 4 | 0 |
| Chinese · lane | `p1/-954/375` | 582 | 6 | 0 |
| Russian · panel | `p0/74/-25` | 880 | 8 | 22 |
| Arabic · large city | `p0/-228/62` | 729 | 8 | 157 |
| Arabic · courtyard town | `p1/-706/268` | 603 | 6 | 0 |

To repeat this baseline, use 3D `72caafba` with atlas `13db9dfd`. Query zoom 19 in a square extending 400 metres each way from each `site` centre. Keep building features with at least three points whose ID starts with the site ID and a slash. Count each ID once. Take levels from `massing`, then count `T.curtain` choices after `localStyle(architecture(world, feature), style, null, {})` on an empty style. These six samples describe regional defaults. They cannot measure the final picture, visibility from a street, or the highest building elsewhere in the world.

### How often does a tall building appear in a broader sample?

On 23 December we counted **161,531 buildings in 270 settlements** on game `fcf80970` and atlas `13db9dfd`. The tallest had eight floors. The 90 Chinese-language sites contained 52,741 buildings, including 553 regional glass choices. Every one of those glass choices was in a city. None of the three language groups had a glass skyscraper in the sample.

| Region | Settlement | Sites | Buildings | Tallest in floors | Regional glass choices | Tallest glass choice in floors |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Chinese | City | 30 | 24,782 | 8 | 553 | 8 |
| Russian | City | 30 | 27,706 | 8 | 714 | 8 |
| Arabic | City | 30 | 25,144 | 8 | 5,216 | 8 |
| Chinese | Town | 30 | 24,835 | 6 | 0 | — |
| Russian | Town | 30 | 24,610 | 6 | 286 | 4 |
| Arabic | Town | 30 | 24,612 | 6 | 0 | — |
| Chinese | Village | 30 | 3,124 | 6 | 0 | — |
| Russian | Village | 30 | 3,359 | 6 | 20 | 4 |
| Arabic | Village | 30 | 3,359 | 6 | 0 | — |

We drew sites before measuring any buildings. Each size and language gets ten sites on each seed, with the six original sites excluded. Each building counts once in its 800-metre square. The groups have equal numbers of sites even where the world has few cities. Use the results to check model coverage. To measure what players actually see, use the approaches in ART-16 and the recognition study in QA-11.

<details>
<summary>Repeat the draw from the game checkout with the matching atlas</summary>

Run this from the root of Elsewhere 3D. Keep the site IDs when comparing building changes. Record any sites that disappear or change language after a generator update.

```sh
node --input-type=module <<'JS'
import {World} from './Elsewhere/src/world.js'
import {site,pitches} from './Elsewhere/src/network.js'
import {languages} from './Elsewhere/src/languages.js'
import {architecture,massing} from './src/regions.js'
import {localStyle} from './src/regional-trim.js'
import {T} from './src/mesh.js'
const seeds=['Salt-1XQQGTC','Halcyon','Elsewhere']
const skip=new Set(['p0/70/-93','p1/-955/376','p1/-954/375','p0/74/-25','p0/-228/62','p1/-706/268'])
const codes=['zh','ru','ar'],draw=[],totals={}
let state=99371426
function cell(t){
  const radius=Math.floor(26646600/pitches[t])
  state^=state<<13;state^=state>>>17;state^=state<<5
  return Math.floor((state>>>0)/4294967296*(2*radius+1))-radius
}
for(const seed of seeds){
  const w=new World(seed,{cacheScale:.16})
  for(const t of [0,1,2]){
    const used=new Set(),count={zh:0,ru:0,ar:0}
    for(let tries=0;codes.some(k=>count[k]<10);tries++){
      if(tries===190000)throw Error('Could not fill sample')
      const i=cell(t),j=cell(t),key=i+'/'+j
      if(used.has(key))continue
      used.add(key)
      const town=site(w,t,i,j)
      if(!town||seed===seeds[0]&&skip.has(town.id))continue
      const lang=languages[town.l].code
      if(!(count[lang]<10))continue
      count[lang]++
      draw.push({seed,t,i,j,lang,id:town.id})
    }
  }
}
console.log(JSON.stringify(draw))
for(const seed of seeds){
  const w=new World(seed,{cacheScale:.16})
  for(const {t,i,j,id,lang} of draw.filter(r=>r.seed===seed)){
    const [x,y]=site(w,t,i,j).p
    const seen=new Set(),r=totals[t+' '+lang]??={sites:0,buildings:0,top:0,glass:0,glassTop:0}
    r.sites++
    for(const f of w.query([x-400,y-400,x+400,y+400],19)){
      if(!f.tags.building||!(f.p?.length>=3)||!f.id.startsWith(id+'/')||seen.has(f.id))continue
      seen.add(f.id)
      const {levels}=massing(f),style={}
      localStyle(architecture(w,f),style,null,{})
      r.buildings++
      r.top=Math.max(r.top,levels)
      if(style.tex===T.curtain){
        r.glass++
        r.glassTop=Math.max(r.glassTop,levels)
      }
    }
  }
}
console.table(totals)
JS
```

</details>

## New district plan · 23 December

[The district planner](../Elsewhere/src/districts.js) chooses one programme per block using the settlement, land use, slope, water, growth and distance to the centre. The atlas records the region, district and building form on each participating parcel in `elsewhere:district`. The small map packet, exports and walkable sectors consume the same decision. The construction record continues to specify materials, footprint, foundation and roof.

During redevelopment, inherited frontages hold their place beside tram stops, harbours and older courts. Existing shops, terraces and workshops can keep their floors and circulation. Larger plots can take a new court, slab or residential tower. Office groups require a commercial block near the centre with at least three eligible sites. Each of these must have a frontage and depth of at least 14 metres, an area of at least 265 square metres and centres at least 24 metres apart. In the first version the tallest building in each group had 30–34 occupied storeys. [The game](../src/commercial-towers.js) adds the mechanical crown and fits the façade to the working windows.

We repeated the draw above with generator `573696051d64`. Among **157,996 buildings**, 783 were glass offices of 20 or more storeys. Each of the 62 eligible cities contained a cluster of at least three, including at least one reaching 30 storeys. The 180 smaller settlements had no skyscrapers.

| City sample | Cities with a cluster out of 30 | Glass towers ≥20 storeys | Of those, ≥30 storeys |
| --- | ---: | ---: | ---: |
| Chinese | 30 | 381 | 113 |
| Russian | 12 | 141 | 47 |
| Arabic | 20 | 261 | 87 |

For the new counts, use the same draw and group the deduplicated parcels by town. Count `building:material=glass` with `building:levels` of at least 20 and 30. [The game test](../tests/business-districts.test.mjs) also checks three original reference cities outside this draw. It compares crown vertices, the street door and each glass opening up to the top floor. The route visibility and independent recognition studies below are separate checks.

The new world changes some addresses and floor plans. Use the matching older build for native backups. To try a local run on the new map, accept a separate copy and check your location and supplies. Multiplayer peers need the same build.

### Office avenues and approaches

Start a fresh Explore walk from the local game. The links use port 4173. If you started the game on another port, keep the query string and use your local address. Each link places the player on a pavement, facing the business district. The clock and clear weather start frozen.

| Starting street | Noon | Midnight |
| --- | --- | --- |
| 建设南路 · 高湾 | [Walk in](http://127.0.0.1:4173/?capture=off&visit=skyline-zh) | [After dark](http://127.0.0.1:4173/?capture=off&visit=skyline-zh-night) |
| проспект Верхновск · Малинка | [Walk in](http://127.0.0.1:4173/?capture=off&visit=skyline-ru) | [After dark](http://127.0.0.1:4173/?capture=off&visit=skyline-ru-night) |
| طريق وادي السرو · بئر الجبل | [Walk in](http://127.0.0.1:4173/?capture=off&visit=skyline-ar) | [After dark](http://127.0.0.1:4173/?capture=off&visit=skyline-ar-night) |

With atlas `b577f6796e6b` we kept the existing centres and surveyed commercial blocks along their approaches. The planner looks for long road frontages, limits the number of satellite groups and favours gaps in the skyline. A narrow building can only carry a shorter crown. The leading address can reach 56 occupied floors. Neighbours step down to 20–27 floors. A fourth tower is possible on a large Chinese office block.

We repeated the 270-site draw in the same 800 m square per settlement. The roundabout build (`76180ce2600f`) and this build each contained 157,975 buildings with the same IDs and footprints. The 116,459 homes also kept their material, use, district and storey count. None of the 180 smaller towns and villages gained a skyscraper.

| City sample | Glass offices of 20+ floors before → after | Of those, 30+ floors before → after | Tallest now |
| --- | ---: | ---: | ---: |
| Chinese | 381 → 429 | 113 → 144 | 52 |
| Russian | 141 → 165 | 47 → 55 | 46 |
| Arabic | 261 → 265 | 87 → 88 | 49 |

A second test used a wider area around the 62 eligible cities plus the three reference cities. We picked ten routes per city from the road network alone. Each starts near one of ten equally spaced bearings on a 900 m ring, with a rotation derived from the seed and town ID. The pedestrian route heads towards the connected street node near the centre. All 650 routes, including their start and end points, stayed identical across the two builds.

The player walked the routes in Explore with normal movement and streamed collision. We sampled the eye position and heading every five metres. A sightline counted if it lasted for three samples in a row at least 400 m from the city centre. The check requires a glass tower within 1,120 m, within 36.5° of the direction of travel, at least 2.58° high and 0.86° wide. Four of seven horizontal rays must each clear more than 19 m of façade above other buildings. Average exposed height must also reach 19 m.

| Region | Routes | Earlier noon | New noon | New midnight |
| --- | ---: | ---: | ---: | ---: |
| Chinese | 310 | 224 | 296 | 296 |
| Russian | 130 | 91 | 121 | 121 |
| Arabic | 210 | 200 | 208 | 208 |
| All | 650 | 515 | 625 | 625 |

All 65 cities reached eight qualifying routes out of ten in both runs, up from 41 at noon. One route in 景洲 lost its early view. Its first qualifying sample moved from 439 m to 395 m from the centre. The player brushed water briefly on one route in Соколово in both builds. All routes finished. [A separate test](../tests/business-districts.test.mjs) walks through a shop in 高湾, climbs to floor 52, resumes a save and walks back out.

These counts measure lines of sight. The building test ignores foliage, fog, illumination, fine foreground objects and hills between the observer and the tower. It produces the same result by day and by night at the same positions. Visual recognition still needs the independent review below.

## Street studies

### Chinese apartment compounds

From the skyline, look for a break of daylight between the roof and the high frames above the outer bays. From the pavement, follow the paired balcony stacks down to a deep shared entrance. Cooling units live in separate service bays. A leased ground floor carries its own sign and has extra headroom. At the older walk-ups the balconies are shallower, with metal rails, individual rain hoods and drying poles. The entrance has room for a community notice case where it can fit beside a door or shutter.

[Shanghai's account of renewal in Caoyang](https://english.shanghai.gov.cn/en-Latest-WhatsNew/20260826/91351b42bf4e415e9c4cc5af82f50dfe.html) informed the mix of shared structures and household alterations in the older blocks. The settlements, buildings and addresses in the game are fictional.

Try `Salt-1XQQGTC` in 高湾 at 9 柳林巷, then look along 江桥街 at number 22. The [wall tests](../tests/chinese-housing.test.mjs) check the entrance and stairs, clear window openings, clearance at folded walls and the position of the frame as distant housing comes into view.

### Chinese lane houses and village streets

At 318 和平大街 in 白亭, a stone surround rises above the opening. Its broad lintel carries a carved pediment, and the brass knockers move with the door. Walk the row to see the timber balconies, louvred shutters and laundry rails. The lane takes cues from [Shanghai's account of shikumen houses](https://english.shanghai.gov.cn/en-ScenicSpots/20231211/98e70b4d4c54401895104e4dee9f16d8.html).

At 114–118 松关南路 in 柳城, look above the white walls for grey tiled roofs. Stepped walls rise past the roof on some houses. Each follows an exposed gable, including where a house folds around a yard. The references for this fictional village include [the forms of Huizhou houses](https://www.93.gov.cn/review/lxjc/cyzs/1041654438368854220.shtml) and [a regional photo study](https://m.ahjjjc.gov.cn/android/p/42294.html).

The [lane tests](../tests/chinese-lanes.test.mjs) compare the stone caps at both distances, the real window cuts and both faces of the moving door. Both views use the parcel and door after the existing [street clearance pass](../src/street-lots.js). When a lane needs widening the game can move the threshold back relative to the raw atlas point. At 29 朝阳大道 in 柳城 the difference is about 94 cm.

Follow the loading road in a mill district. [Enamel eaves](../src/chinese-mill-eaves.js) run above the industrial doors, including on flat-roofed sheds. Where the ground climbs into the frame, the builder leaves the bay clear. [Test the gate and the wall](../tests/chinese-mill-eaves.test.mjs) from both sides.

### Russian courtyards, market streets and timber towns

In Малинка, start with **Neighbourhood park** and follow the path from the star bed to the surrounding flats. On the [precast blocks](../src/russian-panels.js), compare the sheltered ground floor with the repeating recessed loggias and the service rooms on the roof. Cross to **High windows** for a commercial skyline. The upper glazing follows the office floors, and the paired tower views share the height and crown plan with the street.

In Степанино, start at **Merchant row**. Look at the height of the shop openings, the rhythm of the brick piers and the dates above the windows. In Липовский, compare **Market clock** with **Back gardens**. The service lane behind the shopfronts has garden gates and sheds. Farther out, [timber houses](../src/russian-timber.js) use painted boards and shaped surrounds. Follow the slope of a roof over two wings and compare the colours on the gable and the roof itself.

On seed `Salt-1XQQGTC` in Липовский, face 106° from `18579295.79, 8961950.45`. Look up at the date 1885. The [two copper tents](../src/russian-turrets.js) on this building sit on corbels above the outer window bays. A louvred opening and six folded ribs rise to a small brass finial. Look behind them from a higher floor for the unobstructed tile roof. The [same eave and crest positions](../tests/russian-turrets.test.mjs) survive at three map scales. On other roofs look for the [separate chimney heads](../src/russian-flues.js) over a shared stack. The [distant window material](../src/horizon-windows.js) carries pale lintels, pilasters and a heavier base course across the street.

### Arabic courtyards, ports and hillside streets

In بئر الجبل, **Wind tower** starts near the market. Compare the open head of the wind tower with the deeper window hoods and [screens of the houses](../src/arabian-houses.js). Take **Gold ribs** to follow the bronze-coloured ribs of a glazed office from its entrance to the crown. In سوق السرو, **Blue doorway** leads to a much smaller terrace with a shaded roof. In برج الرمل, **Friday square** faces the dome and minarets across an open forecourt.

On ordinary streets look up the sides of buildings as well as at their entrances. [Upland gables](../src/arabian-stone-eaves.js) carry the layered stone up the sloping end. [Port galleries](../src/arabian-port-eaves.js) shade an upper room beneath the ridge. Their width depends on the space beside the house. Check an open corner, a shared wall and a narrow passage separately.

On a paved approach road, follow the [alternating stone kerbs](../src/arabian-kerbs.js) into a residential street. The darker stones become less frequent. A ramp or a crossing interrupts the run. At a change in speed limit the road can have two identifiers while the footway still has one. The [parallel pavement check](../tests/approach-pavements.test.mjs) keeps these stones beside their own road and leaves independent paths open.

### Shared structures and services

A passenger still needs to find the platform, and a shop shutter needs room to open in every district. The [rail](../src/arabian-rail.js) and [metro](../src/arabian-metro.js) buildings keep their transport connections. Industrial buildings use a shared [loading layout](../src/works-fronts.js) with different roof equipment. Look for raised ducts in manufacturing districts in Chinese cities, tall stacks in Russian foundries and tilted collector banks over Arabic depots. A site needs a suitable roof and free space around the equipment. [Check the actual roof plan](../src/works-roofs.js) before counting a missing fixture.

Revisit a daylight arrival at midnight from **Postcards → Districts**. Choose the same card, change the time and select **Walk here**. The 36 photographs lead to 18 generated starting positions. Each visit creates a new Explore run. The [arrival tests](../tests/district-cards.test.mjs) check the street and save for each time of day.

## What changes

**WLD-12 · Plan the neighbourhood first.** Elsewhere should choose districts, lot sizes, building use, setbacks and heights together. Elsewhere 3D should read that same plan for the footprint, silhouette, entrance and details. Mix eras along believable boundaries. A tram corridor can support an office cluster, a merchant street can keep its narrow frontages, and the next block can open into an apartment court. Keep the choice stable across visits and tile boundaries.

Treat language as a starting point for a local design. Select references by landscape, era, settlement size and use. Involve reviewers familiar with the places depicted. The following examples guide modelling and leave room for several distinct local traditions in each region.

| Work item | From across the district | At the front door and around the back |
| --- | --- | --- |
| ART-13 · Chinese-language regions | Staggered groups of residential towers around shared gardens, stepped glass offices over busy retail podiums, dense courtyard lanes and lower waterfront blocks | Deep shop bays, gated courts, balcony enclosures, service balconies, shaded arcades, tiled eaves, canal steps and village workshops |
| ART-14 · Russian-language regions | Perimeter blocks enclosing older courts, apartment estates with long slabs and point towers, contemporary infill, industrial sheds and timber towns | Recessed communal entrances, glazed balconies, passage arches, raised bases, service lanes, garden fences and pitched roofs |
| ART-15 · Arabic-language regions | Distinct coastal port blocks, compact inland courts, stepped stone hillside towns and contemporary commercial centres | Deep window reveals, privacy screens, shaded arcades, terraces, rooftop services, narrow market passages and working courtyards |

Inventory every generated model used in those zones. Review ordinary houses, flats, stores, schools, clinics, workplaces, factories, civic and religious buildings, villages and outbuildings. Include rear elevations, rooflines and the spaces between buildings. Track any remaining shared model and explain why it belongs there. A recolour, a sign swap or an isolated monument cannot close a family.

**ART-16 · Give glass towers a place on the route.** Put clusters in major Chinese business districts and appropriate modern centres elsewhere. Preserve low-rise neighbourhoods. Each planned high-rise core should have at least three glass towers of 20 or more storeys, including one of at least 30. Vary height, footprint, setbacks and crown. Give the glass visible panel divisions, sky reflections, depth at corners, readable lobbies and varied lit floors after dark. Keep the silhouettes and glazing legible as distant meshes give way to walkable buildings.

For every sampled high-rise core, draw ten ordinary approach routes before looking at the result. Walk or drive them at the default view distance without flying or teleporting. On at least eight routes a player should see and recognise a glass skyscraper before entering the core, both by day and by night. Save the failed approaches too.

**WLD-13 · Keep it playable.** Compare atlas parcels, heights and door positions with the walkable view and distant mesh. Travel from a street to a shop, then into housing and up accessible floors. Check loot, locks, shutters, roof access, interiors, collision, pursuit, light and shadow. Load older saves and revisit after streaming out. Measure frame time and memory in the dense centre and compare with the existing release budgets.

## QA-11 · Can people tell where they are?

1. Reserve unseen seeds and randomly draw ordinary routes before capturing any images. For each region collect 20 street views and 20 skyline views, evenly divided between day and night. Include suburbs and small settlements alongside centres. Match weather and camera settings between regions.
2. Mask text, the map, the interface and unique landmarks. Give the 120 shuffled images to five independent reviewers. Ask them to choose the region or mark it unknown, then name the visual cues they used.
3. Require at least **90 correct identifications out of 100 for each region at each distance**. Unknown answers count as misses. Publish separate night and day results, a breakdown of which regions were confused and the seeds and routes behind the misses. Rework weak families and repeat on fresh seeds.

### First masked study

**AI preflight only · game `83e4b935`.** This study predates the later work on apartment elevations, pitched roofs and public streets. Five separate sessions of the same AI model reviewed the same 120 photographs in different orders. The model can share biases across sessions. The five-person review is still open.

Four unseen seeds supplied 20 streets and 20 skylines per region. The draw used city centres, town centres, their edges and villages. Each row below covers ten different views and 50 guesses per time of day. We selected roads before inspecting building styles. Four unsuitable approaches used the first preselected alternative in the same group. Frames used a 53° field of view, clear weather, hidden text and interface, and routes screened for nearby named landmarks. Vegetation and snow remained visible.

| Region | View | Noon / 50 | Midnight / 50 | Combined / 100 |
| --- | --- | ---: | ---: | ---: |
| Chinese | Street | 45 | 39 | 84 |
| Chinese | Skyline | 45 | 36 | 81 |
| Russian | Street | 47 | 45 | 92 |
| Russian | Skyline | 45 | 42 | 87 |
| Arabic | Street | 48 | 50 | 98 |
| Arabic | Skyline | 38 | 43 | 81 |

| True region | Chose Chinese | Chose Russian | Chose Arabic | Unknown |
| --- | ---: | ---: | ---: | ---: |
| Chinese | 165 | 11 | 14 | 10 |
| Russian | 3 | 179 | 9 | 9 |
| Arabic | 0 | 9 | 179 | 12 |

Thirty-five frames received at least one wrong or unknown answer. A majority missed eleven. Three of those looked out onto water or woodland and offered little architecture. They still count. Village streets and skylines scored 119/120 overall, while Chinese town and city edges scored 53/80. The hardest inhabited views showed repeating apartment blocks at night, shallow loggias and long groups of similar pitched roofs. Recheck the whole neighbourhood from an approach road as well as the individual building.

Keep the original frames and route IDs together. Use a new draw for the next pass to avoid teaching reviewers the answers. The original draw has SHA-256 digest `e6fd17bbacbc6bca6bc746c632a0ad1c4db0c29435832274cf8b452c7c09ffc5`.

### Second masked study

**AI preflight · game `4b85e519`.** On a new set of 120 routes, five separate sessions of the same model produced 531 correct answers in 600 attempts. Three of the six groups reached 90. The five-person review remains open. The routes changed between studies, so the difference in scores cannot isolate the effect of the intervening releases.

| Region | View | Noon / 50 | Midnight / 50 | Combined / 100 |
| --- | --- | ---: | ---: | ---: |
| Chinese | Street | 50 | 41 | 91 |
| Chinese | Skyline | 49 | 45 | 94 |
| Russian | Street | 36 | 50 | 86 |
| Russian | Skyline | 44 | 34 | 78 |
| Arabic | Street | 50 | 45 | 95 |
| Arabic | Skyline | 48 | 39 | 87 |

| True region | Chose Chinese | Chose Russian | Chose Arabic | Unknown |
| --- | ---: | ---: | ---: | ---: |
| Chinese | 185 | 8 | 1 | 6 |
| Russian | 2 | 164 | 17 | 17 |
| Arabic | 1 | 9 | 182 | 8 |

Village views received 119 correct identifications in 120 answers, centres 218 in 240 and outskirts 194 in 240. The largest gaps were night views above Russian neighbourhoods and day views from their streets. All five sessions recognised route 008, where individual metal school letters survived the drawn text mask. Counting those five as misses would lower the Russian skyline score to 73. Mask physical letters as well as painted signs for the next study.

We selected roads before seeing the images. One blocked route used its first alternate from the same group. The draw has SHA-256 digest `9a534b27a8740475add8f35ec754afaa97d240df041b0a299957c2c238b4a3f2`. Cameras used clear weather and a 53° field of view with the map and interface hidden. We kept snow, terrain and vegetation.

<details>
<summary>Revisit the 23 scenes with misses, including the 14 that a majority missed</summary>

Coordinates are in metres. Altitude is absolute, yaw and pitch use degrees. Each score counts correct identifications out of five. The listed cameras refer to the tested revision.

| Route | Region | View | Time | Correct | Seed | X | Y | Altitude | Yaw | Pitch |
| --- | --- | --- | --- | ---: | --- | ---: | ---: | ---: | ---: | ---: |
| 007 | Russian | skyline | Midnight | 2 | `Survey-d8257a483bd4` | 15200060.867 | 8077351.701 | 1374.169 | 48.533 | -12 |
| 012 | Russian | street | Noon | 0 | `Survey-d8257a483bd4` | -12478930.794 | 24095805.973 | 3.975 | -71.491 | 4 |
| 015 | Chinese | street | Midnight | 0 | `Survey-d8257a483bd4` | -24337897.162 | -9070813.3 | 154.357 | -34.794 | 4 |
| 022 | Russian | skyline | Noon | 3 | `Survey-d8257a483bd4` | 22219726.487 | 23117187.877 | 140.012 | 39.377 | -12 |
| 036 | Russian | skyline | Noon | 2 | `Survey-46bdcd92a884` | 10272731.875 | -11338222.203 | 388.629 | 70.319 | -12 |
| 038 | Arabic | skyline | Midnight | 4 | `Survey-46bdcd92a884` | 13096970.063 | 21604619.795 | 62.528 | 106.053 | -12 |
| 047 | Russian | skyline | Midnight | 2 | `Survey-46bdcd92a884` | 15699609.945 | -14319433.496 | 1366.425 | -81.601 | -12 |
| 051 | Chinese | skyline | Midnight | 4 | `Survey-46bdcd92a884` | 10028173.435 | 24555065.723 | 423.885 | 101.632 | -12 |
| 052 | Arabic | skyline | Noon | 3 | `Survey-46bdcd92a884` | 12166988.544 | -2556449.679 | 227.35 | 6.069 | -12 |
| 053 | Arabic | skyline | Midnight | 0 | `Survey-46bdcd92a884` | -21174532.643 | -375122.972 | 248.407 | -18.876 | -12 |
| 058 | Russian | skyline | Noon | 4 | `Survey-46bdcd92a884` | 9399614.455 | -9364155.362 | 291.841 | -137.78 | -12 |
| 066 | Arabic | street | Midnight | 0 | `Survey-93f5637f3347` | -5411698.811 | -26545880.597 | 139.139 | -96.262 | 4 |
| 069 | Chinese | street | Midnight | 1 | `Survey-93f5637f3347` | -7100560.197 | -22479363.997 | 6.008 | -82.214 | 4 |
| 072 | Russian | street | Noon | 0 | `Survey-93f5637f3347` | -24859550.845 | -25874761.799 | 4.03 | 38.454 | 4 |
| 074 | Russian | skyline | Midnight | 3 | `Survey-93f5637f3347` | -5174867.239 | -19202114.29 | 238.133 | -145.141 | -12 |
| 082 | Arabic | skyline | Midnight | 4 | `Survey-93f5637f3347` | 18144661.13 | 10859123.632 | 176.557 | 69.987 | -12 |
| 098 | Russian | skyline | Midnight | 2 | `Survey-b1beff16f878` | -22840308.155 | 861717.065 | 300.955 | 144.903 | -12 |
| 100 | Chinese | skyline | Midnight | 4 | `Survey-b1beff16f878` | -11571788.812 | 17879471.642 | 405.568 | 41.69 | -12 |
| 106 | Russian | street | Noon | 1 | `Survey-b1beff16f878` | -6328660.612 | 6916693.136 | 3.981 | -168.702 | 4 |
| 107 | Chinese | skyline | Noon | 4 | `Survey-b1beff16f878` | 20000082.94 | 1000609.132 | 1717.269 | -100.35 | -12 |
| 109 | Chinese | skyline | Midnight | 2 | `Survey-b1beff16f878` | 16629670.021 | -8036324.973 | 295.993 | -83.61 | -12 |
| 110 | Russian | skyline | Midnight | 0 | `Survey-b1beff16f878` | 1129049.774 | 25105690.347 | 482.377 | -83.743 | -12 |
| 113 | Arabic | skyline | Midnight | 1 | `Survey-b1beff16f878` | 252423.342 | 10819971.419 | 182.669 | -93.56 | -12 |

</details>

### Why two streets had no buildings

Every reviewer missed routes 012 and 072. Both are island harbours. The old map cut the grid at the waterline and left one street with no residential blocks. A different roof or shop front could never reach those cameras.

The [harbour planner](../Elsewhere/src/harbour-blocks.js) now looks for a dry block on the remaining street or the landing road, including space for pavements on both sides. [Short service links](../Elsewhere/src/harbour-access.js) connect inhabited side streets while preserving the public promenade. The ordinary district and building rules then apply. The [3D replay](../tests/coastal-town.test.mjs) checks the road surface at one-metre intervals and walks across a real shop threshold in each town.

| Route and site | Footprints before | Footprints after | Shops after | Sampled shop doors reached on foot |
| --- | ---: | ---: | ---: | ---: |
| 012 · Малиново · `p1/-795/1535` | 0 | 900 | 98 | 10/10 |
| 072 · Северовка · `p1/-1584/-1648` | 0 | 356 | 42 | 10/10 |

Use the seeds in the second study and compare generators `b577f6796e6b` and `484846db7a13`. At zoom 18 query a square extending 1.3 town radii each way. Keep features whose IDs begin with the town ID and a slash. Count `building` tags and `/business` IDs separately. Route from the town centre to the doors of the ten nearest businesses with a five-centimetre snap limit.

Across 723 coastal settlements, 35 lacked residential or landmark blocks. The planner recovered 32 and left three without enough room for a safe connection. The other 688 kept the same street shapes, block IDs, uses and centres. A separate case in Österyd protects an existing school. The new road turns around the grounds and the original gate still connects to the high street. These checks describe street access and building supply. The recognition scores above still refer to the old map.

### Third masked study

**AI preflight · game `5afe89ac`.** Five separate sessions of the same model saw 120 new photographs in different orders. They identified 547 of 600 correctly. Four of the six groups reached 90. The five-person review remains open. Shared model biases and changes of route between studies limit comparisons.

| Region | View | Noon / 50 | Midnight / 50 | Combined / 100 |
| --- | --- | ---: | ---: | ---: |
| Chinese | Street | 43 | 50 | 93 |
| Chinese | Skyline | 45 | 49 | 94 |
| Russian | Street | 47 | 42 | 89 |
| Russian | Skyline | 45 | 34 | 79 |
| Arabic | Street | 50 | 43 | 93 |
| Arabic | Skyline | 50 | 49 | 99 |

| True region | Chose Chinese | Chose Russian | Chose Arabic | Unknown |
| --- | ---: | ---: | ---: | ---: |
| Chinese | 187 | 6 | 1 | 6 |
| Russian | 3 | 168 | 20 | 9 |
| Arabic | 0 | 3 | 192 | 5 |

Village views received 120 correct answers in 120, centres 226 in 240 and outskirts 201 in 240. 39 of the 53 misses were on the outskirts.

Before opening the images we recorded the routes and their alternates. The draw has SHA-256 digest `da40d2c4e77a69e7958eb174bea072af06a5b949326048c13e4ee9e4bf274bc0`. We used 116 first choices, 4 first alternates and 0 second alternates. All cameras used a 53° field of view, clear weather, noon or midnight and a 1440 × 810 frame. We hid the interface and text and excluded views towards named landmarks. After a byte-for-byte rebuild of the original worker and game we removed the physical school, metro and interior lettering from the review copy only. Snow, vegetation and terrain remained.

Midnight above Russian streets was the hardest group, with 34 correct answers in 50. Twenty of the 200 answers for Russian views placed them in the Arabic region. All five sessions mentioned a dome on route 004. On 066 they described flat roofs and mistook vents for wind towers. On the Chinese industrial approach at 047, wide concrete yards and a plain loading bay dominated the view. On the Arabic road at 068, snow and trees obscured most of the town. A single ambiguous route can cost five answers. We use those locations to inspect the geometry and keep new draws separate for evaluation.

<details>
<summary>Revisit the 18 scenes with misses, including the 10 that a majority missed</summary>

All positions and absolute altitudes are in metres. Angles are in degrees. Scores count correct answers out of five on the tested revision.

| Route | Region | View | Time | Correct | Seed | X | Y | Altitude | Yaw | Pitch |
| --- | --- | --- | --- | ---: | --- | ---: | ---: | ---: | ---: | ---: |
| 004 | Russian | skyline | Noon | 0 | `Survey-d653f1e6b7bb` | 15339405.345 | 20934698.266 | 533.475 | -42.71 | -12 |
| 012 | Chinese | street | Noon | 4 | `Survey-d653f1e6b7bb` | -7752091.663 | 8292208.544 | 234.748 | 98.389 | 4 |
| 018 | Russian | street | Midnight | 1 | `Survey-d653f1e6b7bb` | -6008984.282 | 20328820.482 | 204.761 | -91.235 | 4 |
| 019 | Russian | skyline | Midnight | 2 | `Survey-d653f1e6b7bb` | -22587775.229 | -12777069.613 | 32.443 | -102.399 | -12 |
| 041 | Arabic | skyline | Midnight | 4 | `Survey-c34a687a3328` | -18190031.776 | 8319737.66 | 758.446 | -10.596 | -12 |
| 042 | Russian | street | Midnight | 1 | `Survey-c34a687a3328` | -6332864.891 | 4823841.905 | 123.965 | -14.092 | 4 |
| 044 | Russian | street | Noon | 3 | `Survey-c34a687a3328` | -96949.661 | -10076373.533 | 349.056 | -126.068 | 4 |
| 047 | Chinese | street | Noon | 1 | `Survey-c34a687a3328` | -20440076.704 | 18303885.884 | 190.092 | 99.769 | 4 |
| 066 | Russian | skyline | Midnight | 0 | `Survey-62c31d8ef3ed` | -15010693.705 | 19964330.598 | 258.695 | -170.16 | -12 |
| 068 | Arabic | street | Midnight | 0 | `Survey-62c31d8ef3ed` | -989850.713 | -25405666.862 | 3.971 | 67.605 | 4 |
| 069 | Chinese | skyline | Noon | 1 | `Survey-62c31d8ef3ed` | 10508245.043 | -25375310.138 | 263.541 | -32.777 | -12 |
| 075 | Arabic | street | Midnight | 3 | `Survey-62c31d8ef3ed` | 5400268.649 | -11260781.873 | 1795.499 | -179.874 | 4 |
| 093 | Russian | street | Noon | 4 | `Survey-2f5b6c58dcea` | -15130439.37 | 3735217.227 | 338.1 | 12.746 | 4 |
| 097 | Russian | skyline | Midnight | 0 | `Survey-2f5b6c58dcea` | 9093973.163 | 26420816.487 | 231.125 | 97.245 | -12 |
| 098 | Chinese | street | Noon | 3 | `Survey-2f5b6c58dcea` | -12832172.167 | 18165655.219 | 327.521 | -109.438 | 4 |
| 100 | Chinese | skyline | Midnight | 4 | `Survey-2f5b6c58dcea` | -2813095.232 | -24660926.633 | 48.329 | -52.407 | -12 |
| 105 | Chinese | skyline | Noon | 4 | `Survey-2f5b6c58dcea` | -12971800.696 | 23060085.112 | 642.816 | -67.852 | -12 |
| 109 | Russian | skyline | Midnight | 2 | `Survey-2f5b6c58dcea` | -12480366.933 | -11716730.526 | 583.237 | -143.004 | -12 |

</details>

### Fourth masked study

**AI preflight · game `ef3d15d0`.** Five separate sessions of the same model saw 120 new photographs in different orders. They identified 588 of 600 correctly. All six groups reached at least 90 out of 100. The five-person review remains open. Shared model biases and changes of route between studies limit comparisons.

| Region | View | Noon / 50 | Midnight / 50 | Combined / 100 |
| --- | --- | ---: | ---: | ---: |
| Chinese | Street | 49 | 50 | 99 |
| Chinese | Skyline | 50 | 50 | 100 |
| Russian | Street | 47 | 47 | 94 |
| Russian | Skyline | 45 | 50 | 95 |
| Arabic | Street | 50 | 50 | 100 |
| Arabic | Skyline | 50 | 50 | 100 |

| True region | Chose Chinese | Chose Russian | Chose Arabic | Unknown |
| --- | ---: | ---: | ---: | ---: |
| Chinese | 199 | 1 | 0 | 0 |
| Russian | 0 | 189 | 11 | 0 |
| Arabic | 0 | 0 | 200 | 0 |

The model identified 120 of 120 village views, 240 of 240 central views and 228 of 240 views on the outskirts.

Before looking at the images we recorded the routes and their alternates. The draw has SHA-256 digest `5367270c207ca0f54220601ce6e3b2c770d80cfa68975610aaf076fd88dad879`. We used 114 first choices, 6 first alternates and 0 second alternates. All cameras used a 53° field of view, clear weather, noon or midnight and a 1440 × 810 frame. We hid the interface and text and excluded views towards named landmarks. After a byte-for-byte rebuild of the original worker and game we removed the physical school, metro and interior lettering from the review copy only. Snow, vegetation and terrain remained.

Four photographs account for the 12 misses. Eleven were Russian views mistaken for Arabic ones. All five reviewers picked the Arabic region on route 066. Parallel vaults and pale walls filled the nearest block. The survey found 11 houses in the first 180 metres, all in a Russian cottage district. Routes 002 and 092 cross savanna. Three reviewers on each route mentioned the tree silhouettes, paving or a square vent. The nearest surveyed cottage on 002 lay 171 metres away. On route 099 one reviewer took a row of Chinese residential towers for a Russian slab estate.

This is the first of the four AI studies to reach the numerical target in all six groups. Route selection and visibility vary by draw. Keep the scores tied to the tested build. For the player trial, reserve fresh seeds and include warm-climate outskirts as well as the colder housing estates.

The [route archive](Regional-sample.json) records all 120 positions, site and street IDs, masked frame hashes and votes in reviewer order. Route IDs run from 000 to 119 before shuffling. Each camera lists east and south in metres, absolute altitude in metres, then yaw and pitch in degrees. The time values `day` and `night` mean 720 and 0 minutes after midnight. A value of 1 under `alternate` marks a replacement drawn before capture. For each region, distance and time, the ten scenes include four centres, four edges and two villages.

<details>
<summary>Revisit the four scenes with misses, including the three that a majority missed</summary>

All positions and absolute altitudes are in metres. Angles are in degrees. Scores count correct answers out of five on the tested revision.

| Route | Region | View | Time | Correct | Seed | X | Y | Altitude | Yaw | Pitch |
| --- | --- | --- | --- | ---: | --- | ---: | ---: | ---: | ---: | ---: |
| 002 | Russian | street | Midnight | 2 | `Survey-554294837158` | 7277742.38 | 24631681.526 | 170.229 | -97.794 | 4 |
| 066 | Russian | skyline | Noon | 0 | `Survey-b9954f978ad0` | -25313903.099 | -10589145.335 | 152.865 | 65.73 | -12 |
| 092 | Russian | street | Noon | 2 | `Survey-cad824e92050` | 16645497.324 | 22655653.328 | 1080.341 | 89.165 | 4 |
| 099 | Chinese | street | Noon | 4 | `Survey-cad824e92050` | 5549412.273 | 5751146.951 | 1109.246 | 65.252 | 4 |

</details>
