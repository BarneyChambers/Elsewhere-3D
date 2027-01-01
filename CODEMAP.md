# Elsewhere 3D code map

[File guide](#file-guide) · [Change routes](#routes) · [Build and verify](#build-and-verify) · [Atlas code map](https://github.com/BarneyChambers/Elsewhere/blob/main/CODEMAP.md)

The [geography index](https://github.com/BarneyChambers/Elsewhere/blob/main/docs/Feature-map.md) links all 100 features to both projects. Choose **Visits** for their playable Postcards. Use **Code** for the software routes alone.

Run `pnpm codemap` from a recursive checkout and open **dist/Code map.html**. Search by path, symbol, topic or test name. Choose a file to inspect its imports, users and related checks. The index works offline. Opening the exact source revision on GitHub requires a connection.

Start with the [application](src/main.js) for input and screens, [Game](src/game.js) for simulation and saved state, [Land](src/tiles.js) for streamed sectors and [the renderer](src/renderer.js) for the scene. Geographic changes start upstream in [World](https://github.com/BarneyChambers/Elsewhere/blob/main/src/world.js).

To review the effects of an atlas edit, find the source file and select **Impact → 3D**. Expand a row to see a shortest chain of imports. **Links** also lists the scripts and assets assembled by the offline packers. **Tests** separates direct imports from checks suggested by a shared route or system. The map indexes static paths and literal imports. Runtime dispatch between the app, worker and embedded viewer still needs a paired test.

```mermaid
flowchart LR
  Pin["Elsewhere submodule"] --> Atlas["Embedded atlas"]
  Pin --> World["World.query"]
  App["App + Game"] -->|requests| Worker["World worker"]
  Worker --> World
  World --> Land["Land.generate"]
  Land --> Packet["Meshes + obstacles"]
  Packet --> Scene["Renderer"]
  Packet --> Space["Space"]
  Space -->|walkable surfaces| App
  App --> Scene
  App <--> Atlas
  App <--> Slots["Save slots"]
```

## Before changing a sector

- **Location** uses horizontal metres `[east, south]`. [geo.js](src/geo.js) turns these into scene coordinates `[east, elevation, south]`. Use `tile` for negative coordinates as well. Sectors are 128 m wide and centred on multiples of 128 m.
- **Generation** starts at [streetFeatures](src/street-lots.js). [Land.generate](src/tiles.js) shares a zoom 19 query across a three by three region with extra context at the edges. Check a feature once in the middle and again at a sector seam. Keep IDs and ownership stable.
- **Movement** depends on more than the visible mesh. Review [ground materials](src/ground.js), [support levels](src/levels.js), [collision](src/space.js) and the worker packet. Check an approach in both directions, the floor below and the far view. Read [Geography](docs/Geography.md) for playable examples.
- **Inspection** uses the same feature IDs as the atlas. Check the local map with **M**, the inspector with **L** and the embedded atlas with **N**. Test pointer behaviour with [the simulated pointer](tests/game-pointer.test.mjs). Keep automated checks free of pointer lock.

## Systems

- [Private multiplayer](#private-multiplayer)

- [Application and saves](#application-and-saves) · [Atlas and navigation](#atlas-and-navigation) · [Streaming and physics](#streaming-and-physics) · [Rendering and performance](#rendering-and-performance) · [Land and water](#land-and-water)
- [Outer Isles](#outer-isles) · [Seasons and light](#seasons-and-light) · [Military compounds](#military-compounds) · [City levels and stations](#city-levels-and-stations) · [Port and university](#port-and-university) · [Dam and canal quarter](#dam-and-canal-quarter) · [Abbey and old works](#abbey-and-old-works)
- [Passenger travel](#passenger-travel) · [Streets and public spaces](#streets-and-public-spaces) · [Regional architecture](#regional-architecture) · [English villages](#english-villages) · [Interior plans](#interior-plans) · [Flight and airfields](#flight-and-airfields) · [Boats and berths](#boats-and-berths)
- [Movement and interaction](#movement-and-interaction) · [Survivor and animation](#survivor-and-animation) · [Wildlife and vegetation](#wildlife-and-vegetation) · [Survival and health](#survival-and-health) · [Crowds and encounters](#crowds-and-encounters)
- [Companions and objectives](#companions-and-objectives) · [Inventory and crafting](#inventory-and-crafting) · [Shops and deliveries](#shops-and-deliveries) · [Vehicle models](#vehicle-models) · [Driving dynamics](#driving-dynamics)
- [Garage and motoring](#garage-and-motoring) · [Audio and recordings](#audio-and-recordings) · [Interface and photography](#interface-and-photography) · [Postcards and guide](#postcards-and-guide) · [Art and scenery](#art-and-scenery)
- [Build and code map](#build-and-code-map) · [Review and roadmap](#review-and-roadmap)

## Routes

Follow a row from left to right when making a change. These are reading orders. The offline map also shows actual imports and the files that use each module.

| Change | Follow the code | Check it |
| --- | --- | --- |
| Follow a multi-bike collision | [bumper and secondary strikes](src/car-pair.js) → [link captures](src/crash/record.js) → [shared clock and numbered markers](src/crash/pile-up.js) → [seek and play](src/crash/controls.js) → [project the group](src/crash/camera.js) → [draw the vehicles](src/crash/stage.js) | [scene checks](tests/pile-up.test.mjs) · [driving guide](docs/Driving.md) |
| Check a collision with a running target | [fitted running gear](src/coach/plan.js) → [approach and deflection](src/chassis.js) → [sweep the body](src/vehicle-contact.js) → [resolve contact](src/car-impact.js) | [grazes and rebounds](tests/vehicle-sweep.test.mjs) |
| Find the tyre that needs a spare | [travel and load](src/tyres.js) → [loss of pressure](src/tyre-condition.js) → [instruments](src/motor-dash.js) → [repair](src/motor-service.js) | [punctures and three-wheelers](tests/roadside-service.test.mjs) |
| Review a saved checkpoint before copying it | [choose a slot](src/save-menu.js) → [compare records](src/save-status.js) → [recheck the revision](src/run-session.js) → [load local records](src/saves.js) | [review and export](tests/save-menu.test.mjs) · [interrupted slots](tests/save-recovery.test.mjs) · [comparison](tests/save-status.test.mjs) |
| Trace a headlamp or a trailer brake light | [physical lens and steering](src/vehicle-lights.js) → [beam and shadow camera](src/renderer.js) → [light cone](src/lamp-field.js) → [surface light](src/shaders.js) → [ground cover](src/meadow.js) → [airborne spray](src/road-effects.js) | [lens and light placement](tests/vehicle-lights.test.mjs) |
| Collect materials for a recipe | [supply list](src/shopping-panel.js) → [plan walk](src/gather-guide.js) → [next reachable patch](src/gather-walk.js) → [field stake](src/gather-marker.js) → [take supplies](src/trade-school.js) | [approach and trade](tests/gather-walk.test.mjs) · [display](tests/gather-marker.test.mjs) |
| Clip or pin a parked motorbike | [moving hull](src/car-impact.js) → [entering edge and impulse](src/car-pair.js) → [occupied handlebars](src/cycles/hand.js) → [support and bracing](src/cycles/contact.js) → [measured travel](src/crash/record.js) | [clipping and braced poses](tests/shunt.test.mjs) · [reservation and release](tests/hand-bike.test.mjs) · [contact detail](tests/crash-review.test.mjs) |
| Compare three bike impacts | [setup and variants](src/crash/workshop.js) → [private strip and grazes](src/crash/trial.js) → [shared playback](src/crash/controls.js) → [clocks and camera](src/crash/lineup.js) → [vehicle views and readback](src/crash/stage.js) | [strip, clocks and readback](tests/crash-review.test.mjs) |
| Try a street impact at another speed | [contact in the car frame](src/crash/record.js) → [compare fresh vehicles](src/crash/rematch.js) → [apply the same impulse solver](src/car-impact.js) → [select conditions](src/crash/rematch-panel.js) → [overhead paths](src/crash/paths.js) | [impact reconstruction and projection](tests/rematch.test.mjs) |
| Check a dark window next to a building | [check window sky](src/daylight/neighbours.js) → [sky transfer](src/daylight/field.js) → [update the active floor](src/daylight/view.js) → [apply room light](src/daylight/finish.js) | [fields](tests/room-daylight.test.mjs) · [boundaries and dirty regions](tests/room-daylight-view.test.mjs) |
| Track a light through an entrance | [fittings and switches](src/interior-services.js) → [floor map](src/daylight/lamps.js) → [indoor light](src/daylight/finish.js) → [nearby lamps](src/local-lights.js) | [power, walls and thresholds](tests/room-lamps.test.mjs) |
| Review weather and retrace a stamped letter | [stamp record](src/letterbox/book.js) → [three prior tins](src/letterbox/return-map.js) → [find cover](src/letterbox/shelter.js) → [walking distance](src/letterbox/route.js) | [approach and replies](tests/letterbox-field.test.mjs) · [bearings](tests/letterbox-routes.test.mjs) |
| Use and practise a Shift shortcut | [input preferences](src/panels.js) → [sample run](src/shortcut-practice.js) → [current assignments](src/shortcut-list.js) → [resolve input](src/key-bindings.js) → [dispatch](src/main.js) → [dodge direction](src/effort.js) | [real commands](tests/shortcut-list.test.mjs) · [movement and hold options](tests/effort.test.mjs) · [release and refocus](tests/game-pointer.test.mjs) |
| Find a letterbox and stamp the journal | [trail proposal](src/letterbox/sites.js) → [starting points](src/letterbox/scout.js) → [reachable signs](src/letterbox/route.js) → [visible props](src/letterbox/mesh.js) → [intersect bearings](src/letterbox/chart.js) → [instructions](src/letterbox/book.js) → [choices](src/letterbox/play.js) → [progress](src/letterbox/records.js) | [full correspondence](tests/letterbox.test.mjs) · [physical checks](tests/letterbox-routes.test.mjs) · [shared actions](tests/letterbox-authority.test.mjs) |
| Follow a daylight change indoors | [visible floors](src/renderer.js) → [update bounds](src/daylight/view.js) → [floor and partitions](src/daylight/plan.js) → [window and door changes](src/daylight/cuts.js) → [light samples](src/daylight/field.js) → [atlas](src/daylight/layout.js) → [finish and shade](src/daylight/finish.js) | [openings, transfers and thresholds](tests/room-daylight.test.mjs) |
| Compare a controlled set of vehicle impacts | [open tests](src/motor-panel.js) → [choose designs](src/crash/workshop.js) → [private road and weather](src/crash/trial.js) → [same vehicle solver](src/chassis.js) → [compare results](src/crash/panel.js) | [isolated trials](tests/crash-review.test.mjs) · [surface checks](tests/road-grip.test.mjs) |
| Review a parked bike impact | [actual contact](src/car-pair.js) → [substeps](src/chassis.js) → [approach, strike, slide](src/crash/record.js) → [sample poses](src/crash/playback.js) → [shared projection](src/crash/camera.js) → [render both vehicles](src/crash/stage.js) → [distance grid and tracks](src/crash/floor.js) → [scrub and orbit](src/crash/controls.js) | [captures and playback](tests/crash-review.test.mjs) · [vehicle response](tests/shunt.test.mjs) |
| Get out of rain and snow | [check the roof](src/weather-cover.js) → [arcades](src/weather-walks.js) → [nearest shelter](src/weather-guide.js) → [warmth and thirst](src/climate.js) → [dampness](src/garment-care.js) → [weather in view](src/weather-cover-view.js) → [precipitation mix](src/audio.js) | [shelter and exposure](tests/weather-cover.test.mjs) · [seated travel](tests/time-skips.test.mjs) |
| Record an infected occupation | [field glasses](src/optics.js) → [visible subjects](src/infected-lens.js) → [sightings](src/infected-notes.js) → [uniforms](src/infected-plate.js) → [photographs and roles](src/infected-guide.js) → [successful pickup](src/survival.js) | [observations and bonuses](tests/infected-guide.test.mjs) |
| Draw a crowd and earn a Breakout escape | [choices](src/horde-panel.js) → [round](src/horde-series.js) → [lane and signal](src/horde-breakout.js) → [lift or mount](src/game.js) → [nearby infected](src/horde.js) → [escape records](src/horde-panel.js) | [escape and recovery](tests/horde-breakout.test.mjs) · [progress](tests/horde-series.test.mjs) |
| Board, return and walk back to a vehicle | [timetable and payment](src/transit.js) → [journey check](src/passenger/check.js) → [passenger choices](src/passenger/panel.js) → [commit](src/travel-load.js) → [ticket history](src/passenger/stubs.js) → [arrival](src/company.js) → [stand on the same floor](src/passenger/landing.js) → [saved plate](src/map-places.js) → [choose walk](src/map.js) → [approach the vehicle](src/road-trail.js) | [journey checks](tests/passenger-tickets.test.mjs) · [elevated landings](tests/crew-platform.test.mjs) · [parked vehicles](tests/road-walk.test.mjs) · [interruption](tests/travel-load.test.mjs) |
| Frame a vehicle or pair and revisit a print | [open camera](src/photo.js) → [subjects](src/photo-fit.js) → [presets](src/photo-desk.js) → [compare](src/photo-split.js) → [print record](src/photo-stamp.js) → [restore](src/survivor-save.js) | [framing](tests/photo-angle.test.mjs) · [comparisons](tests/photo-comparison.test.mjs) · [context changes](tests/photo-recovery.test.mjs) |
| Exchange materials at a petrol station | [stocked counters](src/forecourt/finder.js) → [stations](src/forecourt/stock.js) → [equipment](src/forecourt/cabinets.js) → [display](src/forecourt/view.js) → [goods](src/forecourt/orders.js) → [return diagnosis](src/forecourt/return.js) → [UI](src/forecourt/sheet.js) → [selection](src/forecourt/commands.js) → [transaction](src/forecourt/exchange.js) → [stock updates](src/forecourt/channel.js) | [supplies](tests/forecourt-parts.test.mjs) · [shared counter](tests/forecourt-coop.test.mjs) · [stock display](tests/forecourt-view.test.mjs) |
| Walk to parts, a donor and back | [storage](src/road-recovery-panel.js) → [inventory](src/road-needs.js) → [select stops](src/road-rescue.js) → [physical reach](src/road-trail.js) → [orders](src/road-counter.js) → [map](src/road-sketch.js) → [controls](src/road-rescue-panel.js) → [restore](src/itinerary.js) → [commit](src/road-recovery.js) | [reach and return](tests/road-walk.test.mjs) · [field work](tests/road-recovery.test.mjs) |
| Wheel a fallen bike to a safe spot | [vehicle interaction](src/game.js) → [approach and grip](src/cycles/lifting.js) → [weight and steering](src/cycles/hand.js) → [seats](src/passenger-motion.js) → [handlebar transitions](src/boarding.js) → [framing](src/renderer.js) | [lift and wheel](tests/hand-bike.test.mjs) · [impacts](tests/shunt.test.mjs) |
| Take a seat and stand up | [transition](src/seating.js) → [feet](src/seat-contact.js) → [seated actor](src/survivor.js) → [camera](src/renderer.js) | [clearance and boots](tests/seat-contact.test.mjs) |
| Find a courtyard gathering in Explore | [field map](src/map-controls.js) → [worker survey](src/world-depth/activities/episodes/courtyard.js) → [folding chairs](src/market.js) → [join, watch or leave](src/courtyard-meeting.js) → [neighbours](src/street-actors.js) | [map search, travel, keyboard choices and save recovery](tests/courtyard-meeting.test.mjs) |
| Review an incoming hit | [direction and amount](src/incoming-hit.js) → [HUD](src/impact-view.js) → [Condition](src/impact-review.js) → [pack and recipe](src/main.js) | [receipt](tests/incoming-hit.test.mjs) · [journal](tests/impact-review.test.mjs) |
| Bake and display a loaf | [work areas](src/bakery/fit.js) → [prices](src/bakery/ticket.js) → [known stores](src/bakery/pantry.js) → [bake or stock](src/bakery/panel.js) → [display](src/bakery/counter.js) | [kitchen, storage and handover](tests/bakery.test.mjs) |
| Find a site on steep ground | [candidate](src/ground-search.js) → [dry approach](src/ground-walk.js) → [preview](src/ground-sketch.js) → [destination](src/relief/survey.js) → [recheck on load](src/itinerary.js) | [real shoulder](tests/ground-contour.test.mjs) · [permissions](tests/post-survey.test.mjs) · [placement](tests/camp-survey.test.mjs) |
| Dry food at camp | [orders](src/camp/panel.js) → [pack and storage](src/camp/rack.js) → [active minutes](src/camp/rack-time.js) → [tray and produce](src/camp/rack-model.js) → [appearance](src/camp/cargo.js) | [trays and transfers](tests/camp-rack.test.mjs) |
| Keep a remote water supply | [local rainfall](src/camp/rain.js) → [barrels](src/household.js) · [water access](src/targeting.js) → [refill](src/survival.js) → [storage](src/survivor-save.js) | [site and weather](tests/camp-rain.test.mjs) · [reach](tests/field-water.test.mjs) |
| Ease towards a roadside marker | [settings](src/road-pace-panel.js) → [throttle](src/road-pace.js) → [arrival](src/pace-arrival.js) → [gauge](src/pace-window.js) → [held input](src/peer-actions.js) | [fuel, route and replay](tests/road-pace.test.mjs) |
| Look out without opening a door | [door viewer](src/door-view/hardware.js) → [aperture](src/door-view/fit.js) → [look](src/door-view/observe.js) → [pointer](src/door-view/drag.js) → [projection](src/door-view/camera.js) → [latch and warning](src/door-view/hud.js) | [door and camera](tests/door-view.test.mjs) · [optics and controls](tests/door-view-render.test.mjs) |
| Climb out of a canal | [quay](src/lowlands.js) → [entry and clearance](src/shore/ladders.js) → [current and landing](src/shore/routes.js) → [movement](src/traversal.js) → [rail grip and fitted rung contact](src/ladder-pose.js) → [interrupted climb](src/survivor-snapshot.js) | [landings](tests/quay-ladder.test.mjs) · [motion](tests/ladder-pose.test.mjs) |
| Leave a track on the road | [ground contact](src/road-grip.js) → [outrigger](src/cycles/contact.js) → [load](src/road-dirt.js) → [trails](src/tyre-transfer.js) → [waterline](src/road-water.js) → [effects](src/road-effects.js) | [grip and slide](tests/bike-surface.test.mjs) · [traces](tests/tyre-transfer.test.mjs) |
| Wear a find in a bedroom | [room](src/household/traces.js) → [shelves](src/household/packing.js) → [clues](src/household/reading.js) → [compare](src/household/comparison.js) → [take and wear](src/household/swap.js) | [geometry](tests/household-art.test.mjs) · [transfers](tests/household-state.test.mjs) |
| Read a conversation | [response phase](src/conversation-pose.js) → [gaze and speech](src/expression.js) → [bottle and bandage](src/grip.js) → [animation](src/survivor.js) | [transitions](tests/conversation-pose.test.mjs) |
| Check a sighted rifle or held tool | [arm reach and finger contact](src/combat-grip.js) → [ready and strike](src/field-pose.js) → [survivor](src/survivor.js) → [sights](src/eye-view.js) | [visible grip](tests/combat-grip.test.mjs) · [camera](tests/eye-view.test.mjs) |
| Frame a survivor in a doorway | [follow camera](src/renderer.js) → [corner clearance and fading](src/room-orbit.js) → [room fixtures](src/interior-services.js) → [interaction ray](src/targeting.js) | [close orbit](tests/eye-view.test.mjs) · [switch reach](tests/shared-homes.test.mjs) · [door choice](tests/door-view.test.mjs) |
| Move around the field map | [map view](src/map.js) → [section controls](src/field-layout.js) → [input projection](src/field-gesture.js) → [movement](src/map-controls.js) → [floor focus](src/bunker-plan.js) | [zoom and pointers](tests/field-gesture.test.mjs) · [controls](tests/field-map.test.mjs) |
| Reach a roadside repair | [panel selection](src/service-panel.js) → [posture and grip](src/service-pose.js) → [tool assembly](src/service-tools.js) → [hand props](src/gear.js) | [hands and contact](tests/service-pose.test.mjs) |
| Read a delivery van | [paint and position](src/coach/fleet-identity.js) → [drawing](src/coach/fleet-art.js) → [transfers](src/coach/finish.js) → [bodywork](src/coach/shader.js) | [scripts and geometry](tests/coach-fleet-identity.test.mjs) |
| Work a local shift | [workshop](src/relief/yard.js) → [slip](src/relief/panel.js) → [gathering](src/trade-school.js) → [order](src/relief/work.js) → [signatures](src/relief/book.js) | [authority and restore](tests/relief-yard.test.mjs) |
| Bring a harvest to a crate | [contents](src/fieldwork.js) → [storage advice](src/camp/garden.js) → [work order](src/camp/harvest.js) → [action](src/camp/work.js) → [expiry](src/food/freshness.js) | [crate transfers](tests/camp-harvest.test.mjs) · [varieties](tests/garden-harvest.test.mjs) |
| Pick a bank and swim there | [approach](src/shore/reading.js) → [alternatives](src/shore/panel.js) → [drift](src/shore/routes.js) → [clearance](src/shore/footing.js) → [steering](src/shore/controls.js) | [movement](tests/shore-approach.test.mjs) · [choices](tests/shore-guide.test.mjs) · [currents](tests/shore-routes.test.mjs) |
| Pursue on a staircase | [movement](src/infected-footwork.js) → [foot support](src/infected-steps.js) → [pose choice](src/crowd.js) → [impact](src/ragdoll-pose.js) | [stair clearance](tests/infected-footwork.test.mjs) |
| Choose a vehicle door | [advice](src/vehicle-access-hud.js) → [clearance](src/vehicle-access.js) → [driver](src/boarding.js) → [passenger](src/passenger.js) → [saddle](src/cycles/mount.js) | [route and authority](tests/vehicle-access.test.mjs) · [rig motion](tests/vehicle-access-rig.test.mjs) · [boarding reversals and return](tests/boarding-continuity.test.mjs) |
| Meet a separated companion | [invitation](src/crew/meet-panel.js) → [choose a site](src/crew/meet-sites.js) → [verify both walks](src/crew/meet-walk.js) → [stair guidance](src/crew/meet-guide.js) → [agree and regroup](src/crew/meet-order.js) | [generated flights](tests/crew-meet-routes.test.mjs) · [shared agreements](tests/crew-meet-authority.test.mjs) |
| Follow a companion through a gate or up a stair | [breadcrumb recording and joining](src/company.js) · [movement and contact](src/partner.js) · [passenger return](src/passenger.js) → [crew synchronisation](src/server-frame.js) | [stairs](tests/stair-play.test.mjs) · [contact](tests/crew-contact.test.mjs) · [recruit and regroup](tests/company.test.mjs) |
| Lay out a camp or district post | [ground check](src/ground-search.js) → [campsite](src/camp/survey.js) → [post](src/relief/survey.js) → [marked trail](src/ground-walk.js) → [restore a pin](src/map-return.js) | [kit and placement](tests/camp-survey.test.mjs) · [pennants](tests/post-survey.test.mjs) |
| Restore a knockdown | [impact](src/vehicle-contact.js) → [floors and stairs](src/ragdoll-surfaces.js) → [carried load and slopes](src/ragdoll-support.js) → [joints](src/ragdoll-pose.js) → [records](src/ragdoll-save.js) → [load](src/infected-save.js) | [surfaces](tests/ragdoll-contact.test.mjs) · [continuity](tests/ragdoll-restore.test.mjs) |
| Hit a parked motorbike | [recoil](src/car-pair.js) → [clearance](src/cycles/contact.js) → [wheel supports](src/cycles/overrun.js) → [contacts](src/road-plume.js) → [sparks and grooves](src/road-effects.js) | [motion](tests/shunt.test.mjs) · [effects](tests/road-plume.test.mjs) |
| Leave a stalled car and return | [choices](src/road-recovery-panel.js) → [work and costs](src/road-recovery.js) → [fuel quantities](src/petrol.js) | [working and refuelling](tests/road-recovery.test.mjs) |
| Plan a stop in Survival | [journal](src/outlook/panel.js) → [twelve hours](src/outlook/projection.js) → [living costs](src/metabolism.js) → [canteen](src/relief/panel.js) | [risks](tests/outlook.test.mjs) · [counter](tests/relief-posts.test.mjs) |
| Move a filled crate | [workbench](src/camp/panel.js) → [lift](src/camp/handling.js) → [clearance](src/camp-plan.js) → [transfer](src/camp/cargo.js) | [movement](tests/camp-moves.test.mjs) · [equipment](tests/camp-art.test.mjs) |
| Check shoe contact | [movement](src/footing.js) → [stair contacts](src/treads.js) | [braking and turns](tests/grounding.test.mjs) |
| Deliver during a wave | [pace](src/horde-rules.js) → [two stops](src/horde-courier.js) → [history](src/horde-timing.js) → [results](src/horde-panel.js) | [courier](tests/horde-courier.test.mjs) · [restore and pacing](tests/horde-pacing.test.mjs) |
| Reunite a driver and a household | [help](src/crew/favours.js) → [meeting](src/crew/ticket.js) → [receipts](src/crew/passbook.js) → [journal](src/crew/ticket-panel.js) | [walking and transit](tests/crew-journey.test.mjs) · [reconnect](tests/crew-authority.test.mjs) |
| Open a post and carry a dispatch | [jobs](src/relief/dispatches.js) → [sites](src/relief/posts.js) → [handover](src/relief/work.js) → [progress](src/relief/book.js) → [map](src/relief/chart.js) → [journal](src/relief/panel.js) | [three circuits and rejoining](tests/relief-posts.test.mjs) |
| Plan a trip within a garrison | [destination](src/map-places.js) → [travel mode](src/itinerary.js) → [local path](src/compound-route.js) → [walk checks](src/walking-route.js) → [resume](src/map-return.js) | [map controls](tests/map-places.test.mjs) · [road and pavement](tests/compound-route.test.mjs) |
| Score a Horde set | [scoring](src/horde-series.js) → [challenges](src/horde-panel.js) → [comparison](src/replay-start.js) | [set history](tests/horde-series.test.mjs) · [winner and replay](tests/after-action.test.mjs) |
| Recover and replay an opening | [store](src/saves.js) → [recovery](src/save-menu.js) → [report](src/after-action-panel.js) → [original draw](src/replay-start.js) → [fresh slot](src/run-session.js) | [checkpoints](tests/save-recovery.test.mjs) · [restarts](tests/after-action.test.mjs) |
| Read tracks and gather wild plants | [trails](src/wild-sign-tracks.js) → [harvest](src/wild-signs.js) → [field models](src/wild-sign-mesh.js) → [journal](src/wild-sign-guide.js) | [gathering](tests/wild-signs.test.mjs) · [tracks](tests/wild-sign-tracks.test.mjs) |
| Follow a night broadcast | [call](src/first-light-story.js) → [appointments](src/first-light-sites.js) → [mission](src/first-light.js) → [crew](src/first-light-panel.js) | [rewards](tests/first-light.test.mjs) · [walking routes](tests/first-light-routes.test.mjs) |
| Restore a neighbourhood story | [picture](src/neighbourhood/plates.js) → [other address](src/neighbourhood/streets.js) → [action](src/neighbourhood/stories.js) → [journal](src/neighbourhood/archive.js) | [gold corners](tests/neighbourhood-stories.test.mjs) |
| Build an island sector | [Atlas · survey](https://github.com/BarneyChambers/Elsewhere/blob/main/src/isle-survey.js) → [tiles](src/tiles.js) → [isles](src/isles.js) → [roads](src/isle-roads.js) → [levels](src/levels.js) | [island routes](tests/isles.test.mjs) |
| Ride between island platforms | [Atlas · rail](https://github.com/BarneyChambers/Elsewhere/blob/main/src/isle-rail.js) → [guideways](src/isle-transit.js) → [vehicles](src/isle-carriages.js) → [boarding](src/transit.js) → [trip](src/train-trip.js) | [return journeys](tests/island-transit.test.mjs) |
| Check a passenger and a pack through a transfer | [S1 test boarding](tests/world-depth-trip-handoff.test.mjs) → [leg and hold](src/world-depth/trip/owner/schema.js) → [pinned itinerary](src/world-depth/trip/contract.js) → [validated reply and choices](src/world-depth/trip/client/receive.js) | [Fares and return offers](tests/world-depth-trip-boundary.test.mjs) · [two S1 legs and reload](tests/world-depth-trip-handoff.test.mjs) |
| Reach a surface train | [Atlas · stop sequence](https://github.com/BarneyChambers/Elsewhere/blob/main/src/rail-platforms.js) → [halt and station shelters](src/rail-platform.js) → [fixture](src/terminus.js) → [departures](src/transit.js) → [approach gradients](src/panels.js) | [direction and arrival](tests/rail-platforms.test.mjs) · [physical survey](tools/railway-walk.mjs) |
| Read an Arabic rail platform | [services and supports](src/rail-platform.js) → [platform clocks and headings](src/arabian-rail.js) → [canopies](src/arabian-rail-roofs.js) | [train access and signs](tests/arabian-rail.test.mjs) |
| Locate a metro entrance in Arabic-speaking streets | [station style](src/station-styles.js) → [network badge](src/arabian-metro.js) → [open gateways and glazed arcades](src/arabian-metro-arches.js) · [vaults and metal pavilions](src/arabian-metro-vaults.js) → [working descent](src/underworld-station.js) | [street signs and access](tests/arabian-metro.test.mjs) |
| Follow station signs from the street | [metro and rail language](src/station-styles.js) → [metro entrance](src/underworld-entrance.js) · [rail platforms](src/rail-platform.js) · [station signs and lockers](src/terminus.js) · [ticket halls and clocks](src/venues/waystations.js) · [Russian station architecture](src/russian-tickets.js) | [regional station details](tests/station-styles.test.mjs) · [Russian ticket halls](tests/russian-tickets.test.mjs) |
| Read departure boards in a ticket hall | [room detail](src/renderer.js) → [local captions](src/ticket-captions.js) → [counters and timetables](src/service-fittings.js) · [type](src/textures.js) | [printed station captions](tests/ticket-captions.test.mjs) |
| Park a household vehicle | [garage plans](src/garage-plans.js) → [garage allocation](src/garage-parking.js) → [tiles](src/tiles.js) → [saves](src/game.js) | [home garages](tests/home-garages.test.mjs) |
| Match an animal to its animated pose | [view](src/wildlife-view.js) → [skinning](src/fauna-skin.js) → [contacts](src/cattle.js) → [wildlife](src/wildlife.js) | [animal interactions](tests/fauna-hits.test.mjs) |
| Load a playable sector | [Atlas · world](https://github.com/BarneyChambers/Elsewhere/blob/main/src/world.js) → [worker](src/worker.js) → [street-lots](src/street-lots.js) → [tiles](src/tiles.js) → [sector-packet](src/sector-packet.js) → [game](src/game.js) → [space](src/space.js) | [world](tests/world.test.mjs) · [sector-packet](tests/sector-packet.test.mjs) · [space-grid](tests/space-grid.test.mjs) |
| Draw the scene | [tiles](src/tiles.js) → [mesh](src/mesh.js) → [renderer](src/renderer.js) → [shaders](src/shaders.js) → [local-lights](src/local-lights.js) → [sector-culling](src/sector-culling.js) | [mesh](tests/mesh.test.mjs) · [render](tests/render.test.mjs) · [sector-culling](tests/sector-culling.test.mjs) |
| Check a late sector reply | [request fields](src/world-depth/stream/owner/schema.js) → [sector lifetime](src/world-depth/stream/contract.js) → [verified reply](src/world-depth/stream/client/receive.js) | [lost view and retained collision](tests/world-depth-stream-boundary.test.mjs) · [two observers](tests/world-depth-stream-occupancy.test.mjs) |
| Trace movement through delayed terrain | [flight path, waiting ground and worker priority](src/sector-stream.js) → [frame timings](src/performance-trace.js) → [journey](tools/stream-journey.mjs) | [motion](tests/stream-journey.test.mjs) · [tile queue](tests/sector-stream.test.mjs) · [reported waits](tests/performance-trace.test.mjs) |
| Trace crowded sectors | [scenery](src/scenery.js) · [label atlas](src/label-atlas.js) · [vehicles](src/vehicles.js) → [timings](src/performance-trace.js) | [sector survey](tools/scene-survey.mjs) · [scenery](tests/scenery.test.mjs) · [trace](tests/performance-trace.test.mjs) |
| Recover after interrupted input | [pointer and buttons](src/game-pointer.js) · [wheel and controller](src/drive-input.js) → [play clock and interruptions](src/play-clock.js) → [focus and screen changes](src/main.js) | [minute replays](tests/play-clock.test.mjs) · [simulated permissions](tests/game-pointer.test.mjs) · [reconnection](tests/gearbox.test.mjs) · [offline camera checks](tools/input-review.mjs) |
| Recover after a stopped session | [failure code](src/runtime.js) → [stop saving](src/run-session.js) → [panel](src/panels.js) · [copy fallback](src/browser-actions.js) | [failure panel](tests/failure-panel.test.mjs) |
| Cancel or retry a local start | [setup draft and load ownership](src/load-control.js) → [startup](src/main.js) · [saved appearance](src/human/live.js) · [activation guards](src/input-keys.js) · [HUD](src/hud.js) · [sector batches](src/sector-stream.js) · [presentation](src/graphics-recovery.js) | [cancelled setup and ownership](tests/load-control.test.mjs) · [appearance lifetime](tests/human-library.test.mjs) · [held keys and double clicks](tests/input-keys.test.mjs) · [interrupted batches](tests/sector-stream.test.mjs) · [cancelled presentation](tests/graphics-recovery.test.mjs) |
| Recover an interrupted frame | [context events](src/main.js) → [graphics recovery](src/graphics-recovery.js) → [restore programs](src/renderer.js) → [first detailed character](src/human/arrival.js) · [outfit materials](src/wardrobe/live.js) | [shader warmup](tests/sector-transforms.test.mjs) · [retained cut buffers](tests/sector-culling.test.mjs) · [double interruption](tests/graphics-recovery.test.mjs) · [offline trip and photo](tools/recovery-smoke.mjs) |
| Type a world seed or start the example | [New game](src/panels.js) → [command](src/main.js) → [visible field and draft](src/load-control.js) → [seed entry and plan](src/world-depth/start.js) → [local](src/worker.js) and [room](tools/terrain-worker.mjs) · [entry checks](tests/world-depth-start.test.mjs) |
| Run the title screen | [shell.html](src/shell.html) → [files](src/files.js) → [main](src/main.js) → [game-pointer](src/game-pointer.js) → [panels](src/panels.js) · [scroll hints](src/panel-focus.js) · [title and pause feedback](src/marquee.css) | [menu focus](tests/panel-focus.test.mjs) · [mouse look after closing a menu](tests/game-pointer.test.mjs) · [gameplay](tests/gameplay.test.mjs) |
| Check a guest invitation before joining | [Room mode](tools/rooms.mjs) → [catalogue response](tools/serve.mjs) → [invitation and code validation](src/main.js) → [lobby and offline setup](src/coop-menu.js) · [layout](src/marquee.css) | [temporary rooms](tests/rooms.test.mjs) · [lobby](tests/coop-session.test.mjs) · [saved worlds](tests/room-persistence.test.mjs) |
| Host or join a private room | [serve](tools/serve.mjs) · [Atlas · shared checks](https://github.com/BarneyChambers/Elsewhere/blob/main/tools/check.cjs) → [rooms](tools/rooms.mjs) → [lobby](src/coop-menu.js) → [main](src/main.js) → [session](src/coop-session.js) → [world](src/coop-world.js) → [other survivor](src/peer-view.js) | [rooms](tests/rooms.test.mjs) · [session](tests/coop-session.test.mjs) · [shared state](tests/coop-world.test.mjs) · [animation](tests/peer-view.test.mjs) |
| Identify a partner and leave a temporary world | [Peer roles](src/coop-session.js) → [marker](src/peer-view.js) · [pause actions](src/coop-menu.js) → [confirmation](src/panels.js) → [export and departure](src/main.js) | [partner and exit controls](tests/coop-session.test.mjs) · [overhead marker](tests/peer-view.test.mjs) |
| Return to a saved multiplayer world | [session](src/coop-session.js) → [checkpoint](src/coop-save.js) → [room clock](src/coop-clock.js) → [safe transfers](src/vehicle-release.js) → [rooms](tools/rooms.mjs) → [SQLite](tools/world-store.mjs) → [snapshots](tools/backup-worlds.mjs) | [validation](tests/coop-save.test.mjs) · [persistence](tests/room-persistence.test.mjs) · [recovery](tests/coop-recovery.test.mjs) · [campaign migration](tests/campaign-resume.test.mjs) · [guest copies](tests/replica-backup.test.mjs) |
| Run the dedicated world | [gateway](tools/dedicated-room.mjs) → [simulation](tools/simulation.mjs) → [engine](tools/world-engine.mjs) → [atlas worker](tools/terrain-worker.mjs) → [shared entities](src/shared-state.js) → [client frames](src/server-frame.js) | [real sockets](tests/dedicated-room.test.mjs) · [engine](tests/world-engine.test.mjs) · [actions](tests/server-actions.test.mjs) · [construction and cars](tests/shared-state.test.mjs) |
| Race two buyers for the last item | [overlapping proposals](src/world-depth/cash/owner/overlap.js) · [checkout](src/stock/checkout.js) → [till](src/trade.js) → [shared counters](src/shared-state.js) → [legacy tickets](tools/world-store.mjs) → [nearby offers](src/server-frame.js) | [stock, till, retry and migration](tests/shared-counter.test.mjs) · [shop visit](tests/market-visit.mjs) · [delayed purchase reply](tests/counter-wire.test.mjs) |
| Check competing claims | [loopback clients](tools/net-sockets.mjs) → [starting saves](tools/net-stage.mjs) → [barricades, car boots and passenger seats](tools/net-contention.mjs) → [online backup](tools/net-recovery.mjs) | [claim decisions](tests/net-contention.test.mjs) · [shared state](tests/shared-state.test.mjs) |
| Verify passenger travel | [socket harness](tools/net-sockets.mjs) → [starting saves](tools/net-stage.mjs) → [road journey](tools/net-road.mjs) → [controller](tools/net-road-control.mjs) → [vehicle inputs](src/server-actions.js) → [client replicas](tools/net-road-replicas.mjs) → [movement history](src/prediction.js) | [steering and braking](tests/net-road-control.test.mjs) · [passengers](tests/shared-state.test.mjs) · [rollback](tests/net-prediction.test.mjs) |
| Save a dedicated room | [capture](src/shared-state.js) → [private channel](tools/checkpoint-service.mjs) → [preparation worker](tools/checkpoint-worker.mjs) → [validation and encoding](tools/checkpoint-codec.mjs) → [optional host crew copy](src/room-ledger.js) → [SQLite transaction](tools/world-store.mjs) → [WAL maintenance](tools/checkpoint-wal.mjs) | [ordering and rollback](tests/shared-state.test.mjs) · [readers and fallback](tests/checkpoint-wal.test.mjs) · [shutdown](tests/dedicated-room.test.mjs) |
| Recover a trapped survivor | [pause](src/panels.js) → [controls](src/main.js) → [recovery](src/recovery.js) → [clearance](src/space.js) → [authority](src/server-actions.js) | [recovery](tests/recovery.test.mjs) |
| Check new starting points | [spawn](src/spawn.js) → [mission](src/relay.js) → [arrival](src/arrival.js) → [route probe](src/walking-route.js) → [choice](src/main.js) | [arrival](tests/arrival.test.mjs) · [seed sample](tools/sample-starts.mjs) |
| Tune a relay after travelling | [journal](src/panels.js) → [candidate and dismount](src/relay.js) → [check both walks](src/arrival.js) → [commit](src/relay.js) | [retuning and blocked paths](tests/relocation.test.mjs) |
| Start from a Postcard | [field-guide](tools/field-guide.mjs) → [postcards](src/postcards.js) → [main](src/main.js) → [game](src/game.js) → [spawn](src/spawn.js) | [field-guide](tests/field-guide.test.mjs) · [postcards](tests/postcards.test.mjs) |
| Follow the first Survival signal | [first walk](src/main.js) → [supplies and live radius](src/relay.js) · [receipts](src/survival.js) → [interactions](src/game.js) → [objective and markers](src/hud.js) · [layout](src/ui.css) | [relay progression](tests/relay.test.mjs) · [pickup groups](tests/quantity.test.mjs) · [marker spacing and prompts](tests/hud-compass.test.mjs) |
| Replay First broadcast | [postcards](src/postcards.js) → [relay](src/relay.js) → [company](src/company.js) → [passenger](src/passenger.js) → [transit](src/transit.js) → [run-session](src/run-session.js) | [survival-expedition](tests/survival-expedition.test.mjs) |
| Build the offline wiki | [Wiki.md](docs/Wiki.md) → [wiki builder](tools/wiki.mjs) → [index.html](tools/wiki/index.html) → [wiki.css](tools/wiki/wiki.css) → [wiki viewer](tools/wiki/wiki.js) → [model bundle](tools/wiki/inspection.mjs) → [model controls](tools/wiki/models.js) · [studio lighting](tools/wiki/materials.js) | [offline article codes and web links](tests/wiki.test.mjs) |
| Save and return | [game](src/game.js) → [snapshot](src/survivor-snapshot.js) → [save ownership](src/run-session.js) · [local confirmations](src/save-status.js) → [saves](src/saves.js) → [worker](src/worker.js) → [Atlas · saves](https://github.com/BarneyChambers/Elsewhere/blob/main/src/saves.js) → [Atlas · revision](https://github.com/BarneyChambers/Elsewhere/blob/main/src/revision.js) | [gameplay](tests/gameplay.test.mjs) · [relocation](tests/relocation.test.mjs) · [Atlas · saves](https://github.com/BarneyChambers/Elsewhere/blob/main/tests/saves.test.js) |
| Stop loading or retry travel | [arrival ownership](src/main.js) → [stage and commit](src/travel-load.js) → [sector queue](src/sector-stream.js) → [progress](src/hud.js) · [destination and retry](src/panels.js) → [atlas view](src/map.js) | [ordered sectors](tests/sector-stream.test.mjs) · [transfer failures](tests/travel-load.test.mjs) · [cancel and retry](tools/loading-review.mjs) |
| Resolve competing menu and map requests | [session ownership](src/run-session.js) → [file and panel changes](src/main.js) · [route cancellation](src/map.js) | [interrupted requests](tools/session-review.mjs) · [embedded world exports](tools/offline-review.mjs) |
| Protect, resume and delete a survivor | [main](src/main.js) → [save menu](src/save-menu.js) → [run-session](src/run-session.js) → [survivor-save](src/survivor-save.js) → [saves](src/saves.js) → [game](src/game.js) | [run-session](tests/run-session.test.mjs) · [save menu](tests/save-menu.test.mjs) · [survivor-save](tests/survivor-save.test.mjs) |
| Open a survivor on a changed map | [copy options](src/run-session.js) → [sector loading](src/main.js) → [floor and street checks](src/recovery.js) → [walking clearance](src/walking-route.js) · [vehicle relocation](src/vehicle-copy.js) · [loose supplies](src/copy-drops.js) | [map copies](tests/map-copy.test.mjs) · [drivers and trailers](tests/vehicle-copy.test.mjs) · [deck supplies](tests/copy-drops.test.mjs) |
| Check a save after a profile switch | [Native backup](src/run-session.js) → [owner visibility](src/world-depth/save/client/visibility.js) → [delayed replies](src/world-depth/save/client/progress.js) · [full and condensed reports](src/world-depth/save/client/fallback.js) | [Reopened crew journals](tests/save-ledger-backup.test.mjs) |
| Identify a survivor and restore a backup | [saved games and file previews](src/panels.js) → [checkpoint labels](src/save-status.js) → [backup names](src/saves.js) → [file selection](src/main.js) → [keyboard focus](src/panel-focus.js) · [player help](src/player-help.js) | [saved cards](tests/save-status.test.mjs) · [backup and restore](tools/help-smoke.mjs) · [menu and save flow](tools/play-smoke.mjs) |
| Validate requests and recover a stalled worker | [files](src/files.js) → [worker-contract](src/worker-contract.js) → [worker](src/worker.js) · [terrain worker](tools/terrain-worker.mjs) · [session-only fields](src/session-state.js) | [request and result contracts](tests/worker-contract.test.mjs) · [worker deadlines](tests/worker-deadline.test.mjs) |
| Advance time in transit | [train-trip](src/train-trip.js) → [transit](src/transit.js) → [game](src/game.js) → [survival](src/survival.js) → [climate](src/climate.js) | [time-skips](tests/time-skips.test.mjs) · [transit](tests/transit.test.mjs) |
| Sleep in a parked car | [main](src/main.js) → [panels](src/panels.js) → [game](src/game.js) → [survival](src/survival.js) → [finds](src/finds.js) | [sleep](tests/sleep.test.mjs) · [time-skips](tests/time-skips.test.mjs) |
| Review map coverage and sector identity | [Atlas · inventory](https://github.com/BarneyChambers/Elsewhere/blob/main/tools/feature-inventory.mjs) → [coverage](docs/Atlas-coverage.json) → [geometry](tools/atlas-geometry.mjs) → [survey](tools/atlas-survey.mjs) | [comparison rules](docs/Atlas-survey.md) · [fixed sites](docs/Atlas-corpus.json) · [recorded sample](docs/Atlas-sample.json) · [mutations](tests/atlas-survey.test.mjs) |
| Reopen a regional survey | [Atlas · saved request](https://github.com/BarneyChambers/Elsewhere/blob/main/src/world-depth/reg/owner/resume.js) · [Atlas · shared records](https://github.com/BarneyChambers/Elsewhere/blob/main/src/world-depth/reg/owner/allocation.js) → [district receiver](src/world-depth/reg/client/receive.js) | [Atlas · restart and cleanup](https://github.com/BarneyChambers/Elsewhere/blob/main/tests/world-depth-reg-resume.test.js) · [regional signs](tests/world-depth-region-signs.test.mjs) |
| Check whether a focused request has identical inputs | [Atlas · reviewed tests](https://github.com/BarneyChambers/Elsewhere/blob/main/tools/check-share/pilot/closures.json) → [Atlas · checkout and tool identity](https://github.com/BarneyChambers/Elsewhere/blob/main/tools/check-share/pilot/identity.py) → [atlas pin](tools/check-atlas.mjs) | [boat equipment through hull plans](tests/boat-catalogue.test.mjs) · [sector packets](tests/sector-packet.test.mjs) |
| Review one local focused result | [Atlas · explicit requests](https://github.com/BarneyChambers/Elsewhere/blob/main/tools/check-share/pilot/cli.py) → [Atlas · frozen invocation](https://github.com/BarneyChambers/Elsewhere/blob/main/tools/check-share/pilot/execute.py) → [Atlas · receipt](https://github.com/BarneyChambers/Elsewhere/blob/main/tools/check-share/pilot/receipt.py) | [Atlas · subscription and expiry checks](https://github.com/BarneyChambers/Elsewhere/blob/main/tests/check-share-pilot.test.js) · [game runner boundary](tests/game-pointer.test.mjs) |
| Return to a postcard flight | [camera](src/formation-cards.js) → [named departure](src/main.js) → [return pose](src/flight.js) → [movement controls](src/hud.js) · [photo hints](src/marquee.css) | [movement and recall](tests/flight.test.mjs) · [flight keys](tests/hud-compass.test.mjs) · [loading](tools/loading-review.mjs) · [photo controls](tools/input-review.mjs) |
| Share an exact world location | [Atlas · view parameters](https://github.com/BarneyChambers/Elsewhere/blob/main/app/view-link.js) → [location reader](src/location.js) → [flight](src/flight.js) · [team](src/expedition.js) · [map](src/map.js) | [flight links](tests/flight-view.test.mjs) · [team links](tests/expedition.test.mjs) · [coordinates](docs/Wiki.md) |
| Preview a seed and choose a start | [New game](src/panels.js) → [link recognition](src/location.js) → [menu camera](src/map.js) → [embedded toolbar](src/atlas-bridge.js) → [start](src/main.js) | [field map](tests/field-map.test.mjs) · [location links](tests/flight-view.test.mjs) · [offline controls](tools/offline-review.mjs) |
| Check the atlas inside the game | [Atlas · viewer](https://github.com/BarneyChambers/Elsewhere/blob/main/app/viewer.js) → [Atlas · embedded mode](https://github.com/BarneyChambers/Elsewhere/blob/main/app/embedded.js) → [build](tools/build.mjs) → [atlas-bridge](src/atlas-bridge.js) → [map](src/map.js) → [inspection](src/inspection.js) | [field-map](tests/field-map.test.mjs) · [world](tests/world.test.mjs) |
| Plan a local trip | [bicycle identity](src/cycles/catalogue.js) → [field map](src/map.js) → [navigation request](src/main.js) → [worker](src/worker.js) → [Atlas · travel modes](https://github.com/BarneyChambers/Elsewhere/blob/main/src/travel-modes.js) | [field map checks](tests/field-map.test.mjs) |
| Follow a train or ferry connection | [Atlas · passenger services](https://github.com/BarneyChambers/Elsewhere/blob/main/src/passenger-services.js) → [atlas bridge](src/atlas-bridge.js) → [itinerary](src/itinerary.js) → [departure signs](src/panels.js) → [tickets](src/transit.js) | [continuation](tests/itinerary.test.mjs) · [three cities](tests/transit-itinerary.test.mjs) · [Survival replay](tools/passenger-journeys.mjs) |
| Park a bicycle and continue on foot | [Atlas · cycle parking](https://github.com/BarneyChambers/Elsewhere/blob/main/src/cycle-parking.js) → [street furniture](src/active-street.js) → [dismount](src/cycles/access.js) → [itinerary](src/itinerary.js) | [stand access](tests/cycle-parking.test.mjs) · [ride to work](tools/cycle-commute.mjs) |
| Cross a busy street | [Atlas · pavements](https://github.com/BarneyChambers/Elsewhere/blob/main/src/active-streets.js) → [roadbed](src/roadbed.js) → [foundation skirts](src/relief.js) → [kerb cuts](src/roadside.js) → [street dressing](src/sites.js) → [tactile paving and cycle signs](src/active-street.js) | [crossing details](tests/active-street.test.mjs) · [physical clearance](tools/step-free-walk.mjs) |
| Inspect a river junction | [Atlas · river approaches](https://github.com/BarneyChambers/Elsewhere/blob/main/src/metro.js) → [tiles](src/tiles.js) → [space](src/space.js) | [Atlas · junction checks](https://github.com/BarneyChambers/Elsewhere/blob/main/tests/river-junctions.test.js) · [road tiles](tests/signals.test.mjs) |
| Walk on a raised surface | [Atlas · grade](https://github.com/BarneyChambers/Elsewhere/blob/main/src/grade.js) → [ground](src/ground.js) → [roadbed](src/roadbed.js) → [levels](src/levels.js) → [space](src/space.js) → [traversal](src/traversal.js) | [ground-surface](tests/ground-surface.test.mjs) · [stairs](tests/stairs.test.mjs) |
| Dress a side lane or service yard | [room openings](src/buildings.js) · [private plots](src/gardens.js) → [wall and route clearance](src/backyards.js) → [yard scenes and paving](src/yard-props.js) → [searchable supplies](src/yard-finds.js) → [inventory](src/items.js) · [sector batches](src/tiles.js) | [walking lanes, seams and detail replay](tests/backyards.test.mjs) |
| Climb onto a planter or other prop | [sector-packet](src/sector-packet.js) → [space](src/space.js) → [traversal](src/traversal.js) → [game](src/game.js) | [prop-climb](tests/prop-climb.test.mjs) · [traversal](tests/traversal.test.mjs) |
| Enter a hillside house | [Atlas · hillside-home](https://github.com/BarneyChambers/Elsewhere/blob/main/src/hillside-home.js) → [hillside](src/hillside.js) → [floor-space](src/floor-space.js) → [treads](src/treads.js) → [space](src/space.js) | [Atlas · elevation](https://github.com/BarneyChambers/Elsewhere/blob/main/tests/elevation.test.js) · [hillside](tests/hillside.test.mjs) |
| Visit an observation tower | [Atlas · arrival and levels](https://github.com/BarneyChambers/Elsewhere/blob/main/src/landmarks.js) → [observation deck](src/observation-deck.js) → [city floors](src/city-levels.js) → [lift](src/transit.js) | [Atlas · tower supports](https://github.com/BarneyChambers/Elsewhere/blob/main/tests/tower-supports.test.js) · [observation deck](tests/observation-deck.test.mjs) |
| Keep the boarding party through a long ride | [Departure promise](src/passenger/panel.js) → [passenger and floor at boarding](src/train-trip.js) → [commit or return](src/travel-load.js) → [ticket](src/transit.js) → [companion arrival](src/game.js) | [Evicted platform and waiting companion](tests/crew-platform.test.mjs) |
| Take a lift and ride S1 | [Atlas · interchange](https://github.com/BarneyChambers/Elsewhere/blob/main/src/interchange.js) → [city-levels](src/city-levels.js) → [monorail](src/monorail.js) → [transit](src/transit.js) → [train-trip](src/train-trip.js) | [Atlas · interchange](https://github.com/BarneyChambers/Elsewhere/blob/main/tests/interchange.test.js) · [interchange](tests/interchange.test.mjs) · [transit](tests/transit.test.mjs) |
| Gather crops in a field | [sites](src/sites.js) → [harvest](src/harvest.js) · [rows](src/furrows.js) → [ground](src/ground.js) → [meadow](src/meadow.js) · [shading](src/shaders.js) | [harvest](tests/harvest.test.mjs) · [fieldwork](tests/fieldwork.test.mjs) |
| Cross a rolling hillside | [Atlas · countryside](https://github.com/BarneyChambers/Elsewhere/blob/main/src/countryside.js) → [Atlas · road section](https://github.com/BarneyChambers/Elsewhere/blob/main/src/road-verge.js) → [roadbed](src/roadbed.js) → [exposure](src/ground-cover.js) → [roots](src/flora.js) → [horizon](src/panorama.js) | [countryside](tests/countryside.test.mjs) |
| Drive a mountain pass | [Atlas · pass grade](https://github.com/BarneyChambers/Elsewhere/blob/main/src/pass-grade.js) → [mountain pass](src/mountain-pass.js) → [roadbed](src/roadbed.js) → [levels](src/levels.js) → [road grip](src/road-grip.js) | [mountain passes](tests/mountain-passes.test.mjs) · [roadbed](tests/roadbed.test.mjs) |
| Clear a platform or tunnel | [choose a start](src/underworld-visits.js) → [open platform exits](src/underworld-platform.js) → [surveyed floor](src/underworld-space.js) → [track groups](src/underworld-tunnel.js) → [guards](src/underworld-encounters.js) → [population and deaths](src/horde.js) → [co-op saves](src/shared-state.js) · [wall contact](src/windows.js) → [animated limbs](src/shaders.js) | [start modes](tests/underworld-visits.test.mjs) · [player proximity and full saves](tests/underworld-encounters.test.mjs) · [track capacity, line of sight and grades](tests/tunnel-packs.test.mjs) · [door and corner contact](tests/windows.test.mjs) |
| Read a bunker floor | [surveyed branch](src/underworld-branch.js) → [shelter](src/venues/bunker.js) → [visible floor geometry](src/minimap.js) → [bunker plan](src/bunker-plan.js) → [field map](src/map.js) | [floor controls and room visibility](tests/bunker-plan.test.mjs) · [underground minimap](tests/underworld-minimap.test.mjs) |
| Descend into a metro | [Atlas · network](https://github.com/BarneyChambers/Elsewhere/blob/main/src/underworld.js) → [sectors](src/tiles.js) → [post clearance](src/streetlights.js) → [station](src/underworld-station.js) → [Atlas · bore sections](https://github.com/BarneyChambers/Elsewhere/blob/main/src/railway-survey.js) → [tunnels](src/underworld-tunnel.js) → [support](src/underworld-space.js) → [encounters](src/underworld-encounters.js) | [street to platform](tests/underworld-access.test.mjs) · [street to street](tests/underworld-journey.test.mjs) · [shared session](tools/underworld-session.mjs) · [fixed ticks](tools/underworld-journey.mjs) · [socket journey](tools/net-journey.mjs) · [route checks](tests/net-journey.test.mjs) · [four seats](tests/net-platform.test.mjs) |
| Walk beneath a roof | [Atlas · contacts](https://github.com/BarneyChambers/Elsewhere/blob/main/src/rock-volume.js) → [cap](src/vaults.js) → [clearance](src/rock-space.js) → [support](src/space.js) → [resume](src/game.js) | [walking and save](tests/vaults.test.mjs) |
| Check the slope beneath a rockslide | [Atlas · erosion](https://github.com/BarneyChambers/Elsewhere/blob/main/src/mass-movement.js) → [Atlas · settlement](https://github.com/BarneyChambers/Elsewhere/blob/main/src/runout.js) → [inspection](src/geomorphology.js) → [clasts](src/talus.js) | [Atlas · mass and gradients](https://github.com/BarneyChambers/Elsewhere/blob/main/tests/mass-movement.test.js) · [playable contact and unload](tests/mass-movement.test.mjs) |
| Walk into a port after the shoreline cuts the street grid | [Atlas · harbour streets](https://github.com/BarneyChambers/Elsewhere/blob/main/src/harbour-blocks.js) → [sector](src/tiles.js) → [walkable ground](src/space.js) | [road grades and shop access](tests/coastal-town.test.mjs) |
| Sight the harbour light | [Atlas · harbour](https://github.com/BarneyChambers/Elsewhere/blob/main/src/coast.js) → [lamp and breakwater](src/harbour-light.js) → [street](src/sites.js) → [horizon](src/panorama.js) → [shading](src/shaders.js) → [night halos](src/weather.js) | [lantern alignment and halo budget](tests/harbour-light.test.mjs) |
| Sound the sea | [Atlas · depth and vents](https://github.com/BarneyChambers/Elsewhere/blob/main/src/bathymetry.js) → [streamed bed](src/seafloor.js) → [space](src/space.js) → [swimming](src/swim.js) → [survey](src/inspection.js) → [shared waves](src/waves.js) → [joined soundings](src/water-columns.js) → [surface and foam](src/water-surface.js) → [reflected camera](src/water-mirror.js) → [hull wakes](src/wake.js) → [bow spray](src/spray.js) → [underwater lens](src/underwater.js) → [water shading](src/shaders.js) → [seams and contact](tests/seafloor.test.mjs) · [buoyancy and phase](tests/waves.test.mjs) · [wake response](tests/wake.test.mjs) · [immersion](tests/underwater.test.mjs) · [column seams](tests/water-columns.test.mjs) · [reflected rays](tests/water-mirror.test.mjs) |
| Inspect a flooded bank or cross a wet sector seam | [shore masks](src/waterscapes.js) · [current](src/water-current.js) → [shared columns](src/water-columns.js) · [water surface](src/water-surface.js) → [shading](src/shaders.js) · [rendering](src/renderer.js) | [banks](tests/waterscapes.test.mjs) · [seams](tests/water-columns.test.mjs) · [motion](tests/water-current.test.mjs) |
| Reflect an inland bank | [shore mask](src/shore.js) · [river datum](src/riverbed.js) → [mirror level, projection and forward travel](src/water-mirror.js) → [High reflection pass](src/renderer.js) → [ripple shading](src/shaders.js) | [Oxbow and canyon projection](tests/water-mirror.test.mjs) · [pass selection](tests/render.test.mjs) |
| Follow a closed shoreline | [Atlas · bed and sill](https://github.com/BarneyChambers/Elsewhere/blob/main/src/closed-water.js) → [terrain](src/relief.js) → [depth](src/riverbed.js) → [navigation](src/shore.js) → [bank sediment](src/geomorphology.js) → [ground and distant shading](src/shaders.js) → [contact](src/space.js) → [swimming](src/swim.js) | [Atlas · seasonal outlines and islands](https://github.com/BarneyChambers/Elsewhere/blob/main/tests/closed-water.test.js) · [bank cover, walk, wade, swim and stream](tests/closed-water.test.mjs) |
| Follow a stepped waterfall | [Atlas · ledges and pool](https://github.com/BarneyChambers/Elsewhere/blob/main/src/falls.js) → [terrain](src/relief.js) → [chutes and spray](src/falls.js) → [outcrops](src/talus.js) | [water and bank meshes](tests/falls.test.mjs) · [depth and footing](tests/fall-ground.test.mjs) · [postcard starts](tests/postcards.test.mjs) |
| Survey a landform | [Atlas · surveys](https://github.com/BarneyChambers/Elsewhere/blob/main/src/landforms.js) → [relief](src/relief.js) → [geomorphology](src/geomorphology.js) → [ground](src/ground.js) → [panorama](src/panorama.js) → [inspection](src/inspection.js) | [geomorphology](tests/geomorphology.test.mjs) |
| Cross a river | [riverbed](src/riverbed.js) → [river-bridges](src/river-bridges.js) → [relief](src/relief.js) → [tiles](src/tiles.js) → [space](src/space.js) → [swim](src/swim.js) · [deck supports](src/levels.js) → [vehicle contact](src/car-impact.js) | [river-crossing](tests/river-crossing.test.mjs) · [bridge supports](tests/bridge-supports.test.mjs) |
| Follow a wash from ground to altitude | [Habitat](src/habitat.js) → [understory](src/understory.js) → [verge cover](src/verge-cover.js) → [loose rock](src/talus.js) → [soil](src/sediment.js) → [ledges](src/ledges.js) → [shrubs and stems](src/flora.js) → [distant roots](src/aerial.js) | [Growth and clearances](tests/habitat.test.mjs) |
| Shape pine boughs and roots | [branch geometry](src/flora.js) → [needle mask](src/textures.js) → [ground shade](src/ground.js) | [canopy profiles and falling trees](tests/tree-impact.test.mjs) |
| Match forest silhouettes to the walking view | [branch geometry](src/flora.js) → [baked views](tools/crowns.mjs) → [survey](src/aerial.js) → [flight shading](src/shaders.js) | [crowns and coverage](tests/aerial.test.mjs) |
| Follow an inland ridge | [Atlas · foothills](https://github.com/BarneyChambers/Elsewhere/blob/main/src/foothills.js) → [relief](src/relief.js) → [aerial](src/aerial.js) → [panorama](src/panorama.js) → [shaders](src/shaders.js) | [sectors](tests/world.test.mjs) · [horizon](tests/panorama.test.mjs) · [crowns](tests/aerial.test.mjs) |
| Look down on the coast | [Atlas · sediment](https://github.com/BarneyChambers/Elsewhere/blob/main/src/sediment.js) → [basins](src/basins.js) → [shore](src/shore.js) → [aerial](src/aerial.js) → [panorama](src/panorama.js) | [sediment](tests/sediment.test.mjs) · [aerial](tests/aerial.test.mjs) |
| Reach a university lecture | [Atlas · university](https://github.com/BarneyChambers/Elsewhere/blob/main/src/university.js) → [university](src/university.js) → [interior](src/interior.js) → [floor-plans](src/floor-plans.js) → [interaction](src/interaction.js) | [university](tests/university.test.mjs) · [interior](tests/interior.test.mjs) |
| Cross Yorkhead Dam | [Atlas · hydropower](https://github.com/BarneyChambers/Elsewhere/blob/main/src/hydropower.js) → [hydropower](src/hydropower.js) → [levels](src/levels.js) → [inspection](src/inspection.js) | [hydropower](tests/hydropower.test.mjs) |
| Board the canal boat | [Atlas · canals](https://github.com/BarneyChambers/Elsewhere/blob/main/src/canals.js) → [lowlands](src/lowlands.js) → [waterbus](src/waterbus.js) → [transit](src/transit.js) → [train-trip](src/train-trip.js) | [Atlas · lowlands](https://github.com/BarneyChambers/Elsewhere/blob/main/tests/lowlands.test.js) · [lowlands](tests/lowlands.test.mjs) |
| Find the cliff stair | [Atlas · abbey](https://github.com/BarneyChambers/Elsewhere/blob/main/src/abbey.js) → [abbey](src/abbey.js) → [levels](src/levels.js) → [inspection](src/inspection.js) → [map](src/map.js) | [abbey](tests/abbey.test.mjs) |
| Walk through a ruined town | [Atlas · ghost](https://github.com/BarneyChambers/Elsewhere/blob/main/src/ghost.js) → [ghost](src/ghost.js) → [street-lots](src/street-lots.js) → [panorama](src/panorama.js) | [ghost](tests/ghost.test.mjs) |
| Follow a driveway from town to a working yard or remote shelter | [Atlas · outskirts](https://github.com/BarneyChambers/Elsewhere/blob/main/src/outskirts.js) → [sector](src/tiles.js) → [outlying parcels](src/outskirts/build.js) → [horizon](src/outskirts/horizon.js) | [outskirts](tests/outskirts.test.mjs) |
| Distinguish a farm store from the main workshop | [paired farm sheds](src/street-lots.js) → [site selection](src/venues/sites.js) → [field buildings](src/venues/field-stations.js) → [workshop bays](src/workshop-plan.js) → [storage racks](src/venues/field-fittings.js) | [paired holdings](tests/farm-stores.test.mjs) |
| Visit a purpose-built landmark | [Building atlas](docs/Building-atlas.md) → [street visits](src/venues/visits.js) → [site selection](src/venues/sites.js) → [walkable buildings](src/buildings.js) · [distant view](src/panorama.js) | [model checks](tests/venues.test.mjs) · [civic](tests/venue-civic.test.mjs) · [services and industry](tests/venue-services.test.mjs) · [shops](tests/venue-shops.test.mjs) · [walk each visit](tools/venue-survey.mjs) |
| Find a school or hospital in an Arabic-speaking city | [city](src/civic-buildings.js) → [courtyard and sunshades](src/venues/arabian-campuses.js) → [entrance](src/venues/arabian-campus-gates.js) · [opening door](src/venues/arabian-campus-door.js) → [roof landmarks](src/venues/arabian-campus-roofs.js) |
| Visit a mosque in an Arabic-speaking city | [city](src/civic-buildings.js) → [Arabic public landmarks](src/arabian-civic.js) → [minaret profiles](src/venues/arabian-minarets.js) · [domes](src/venues/arabian-mosques.js) → [portal](src/venues/arabian-prayer-fronts.js) → [door](src/venues/arabian-prayer-door.js) → [prayer hall](src/venues/prayer-halls.js) |
| Fit a posted porch to an Arabic-speaking household | [gate](src/arabian-houses.js) → [post clearance](src/frontage.js) → [actual garden](src/gardens.js) → [local shades and rain roofs](src/arabian-porticos.js) | [roof and entrance clearance](tests/arabian-porticos.test.mjs) · [winter porch access](tests/arabian-thresholds.test.mjs) |
| Cross a residential threshold in an Arabic-speaking town | [existing door and slab](src/buildings.js) → [fitted trim](src/house-trim.js) → [step, house number and bell](src/arabian-thresholds.js) → [moving leaf](src/arabian-gates.js) · [movement](src/space.js) | [street heights and pier clearance](tests/arabian-thresholds.test.mjs) |
| Rest in an Arabic-speaking town park | [park sites](src/park-plans.js) → [regional court](src/park-courts.js) → [garden planting](src/arabian-park.js) · [bench canopies](src/arabian-park-shelters.js) → [stone inlay](src/arabian-park-paving.js) · [ground mask](src/ground.js) | [Arabic gardens, seats and walks](tests/arabian-parks.test.mjs) |
| Wait at a bus stop in an Arabic-speaking town | [street furniture](src/streets.js) → [local fittings](src/street-fixtures.js) · [nearest frontage](src/street-quarter.js) → [lamps, seats and plaques](src/arabian-street-fittings.js) · [Arabic lamp posts](src/arabian-lamp-columns.js) · [public kerb stones](src/arabian-kerbs.js) · [utility poles](src/arabian-masts.js) · [Arabic bus signs and shelters](src/arabian-transit.js) | [Arabic street furniture](tests/arabian-fixtures.test.mjs) · [lamp columns](tests/arabian-lamp-columns.test.mjs) · [kerb profiles and crossings](tests/arabian-kerbs.test.mjs) · [utility poles](tests/arabian-masts.test.mjs) |
| Walk through an Arabic-speaking market | [square](src/market.js) → [vaulted stalls](src/arabian-market.js) · [cloth canopies](src/arabian-market-shades.js) · [covered walks](src/arabian-eaves.js) · [fountains and clock towers](src/arabian-fountains.js) |
| Find tools in an Arabic-speaking neighbourhood | [mapped store or garden shed](src/local-sheds.js) → [working doors, plant and screens](src/arabian-sheds.js) · [rear stores and search points](src/arabian-garden-sheds.js) | [Arabic tool rooms and garden sheds](tests/arabian-sheds.test.mjs) |
| Enter an Arabic-language courtyard | [inner ring](src/aat-courts.js) → [arcades, citrus and merchant shade](src/arabian-courts.js) · [inlaid stone](src/arabian-inlay.js) | [courtyard access](tests/arabian-courts.test.mjs) |
| Follow a garden villa | [district walls](src/neighbourhood-walls.js) → [villa galleries](src/arabian-villas.js) · [garden screens](src/arabian-boundaries.js) → [roof shades and skyline](src/arabian-villa-forms.js) | [villas and walled gardens](tests/arabian-villas.test.mjs) |
| Follow a commercial boulevard | [district walls](src/neighbourhood-walls.js) → [office podiums](src/arabian-offices.js) · [moving brass doors](src/arabian-lobbies.js) → [tower frames](src/commercial-towers.js) · [folded screens](src/arabian-towers.js) → [rooftop landmarks](src/arabian-crowns.js) | [boulevard offices](tests/arabian-boulevard.test.mjs) |
| Follow a port or hillside street | [district finishes](src/district-palette.js) → [street walls](src/arabian-houses.js) → [merchant galleries](src/arabian-port.js) · [stone arcades](src/arabian-hills.js) · [stepped copings](src/arabian-ridges.js) → [skyline](src/neighbourhood-view.js) | [port and hillside houses](tests/arabian-quarters.test.mjs) |
| Fit a courtyard gate | [household doors](src/neighbourhood-doors.js) → [painted leaves and shutters](src/arabian-gates.js) · [garage controls](src/garages.js) → [garden plots](src/gardens.js) · [screens and letterboxes](src/arabian-boundaries.js) · [breakable spans](src/boundaries.js) | [courtyard gates](tests/arabian-gates.test.mjs) |
| Follow an Arabic-language courtyard street | [Atlas · districts](https://github.com/BarneyChambers/Elsewhere/blob/main/src/districts.js) → [buildings](src/buildings.js) → [courtyard houses](src/arabian-houses.js) · [projecting rooms](src/arabian-bays.js) · [court and market silhouettes](src/arabian-skyline.js) · [souk arcades](src/arabian-souk.js) → [wind towers and terrace screens](src/arabian-roofs.js) → [skyline](src/neighbourhood-view.js) | [Arabic-language streets](tests/arabian-streets.test.mjs) |
| Walk the English high street | [Atlas · villages](https://github.com/BarneyChambers/Elsewhere/blob/main/src/shires.js) → [tiles](src/tiles.js) → [cottages](src/shire-cottages.js) · [shops](src/shire-shops.js) → [walks](src/district-visits.js) | [village](tests/shire-village.test.mjs) · [postcards](tests/district-cards.test.mjs) · [walks](tests/district-walks.test.mjs) |
| Enter a thatched cottage | [roofline](src/roofline.js) → [roof](src/shire-roofs.js) · [casements](src/shire-windows.js) → [interior](src/shire-interiors.js) → [hearth](src/shire-interiors-hearth.js) | [roofs](tests/shire-roofs.test.mjs) · [living rooms](tests/shire-interiors.test.mjs) |
| Cross the parish | [lanes](src/shire-lanes.js) → [bridge](src/shire-bridge.js) → [green](src/shire-green.js) → [church](src/shire-church.js) | [lanes](tests/shire-lanes.test.mjs) · [arches](tests/shire-bridge.test.mjs) · [green](tests/shire-green.test.mjs) · [tower](tests/shire-church.test.mjs) |
| Follow the hedge | [Atlas · field edges](https://github.com/BarneyChambers/Elsewhere/blob/main/src/shire-gardens.js) → [landscape](src/shire-landscape.js) → [gardens](src/shire-gardens.js) · [animals](src/shire-herds.js) | [paddocks](tests/shire-herds.test.mjs) · [gates and gardens](tests/shire-village.test.mjs) |
| Construct a regional house | [Atlas · architecture](https://github.com/BarneyChambers/Elsewhere/blob/main/src/architecture.js) → [regions](src/regions.js) → [district visits](src/district-visits.js) → [district finishes](src/district-palette.js) → [commercial towers](src/commercial-towers.js) → [facade clearance](src/facade-space.js) → [neighbourhood walls](src/neighbourhood-walls.js) · [neighbourhood on the horizon](src/neighbourhood-view.js) → [Chinese housing](src/chinese-housing.js) · [Chinese lane houses](src/chinese-lanes.js) · [Chinese fire walls](src/chinese-gables.js) · [District doors](src/neighbourhood-doors.js) → [balcony fittings](src/balcony-fittings.js) → [tower envelopes](src/tower-envelope.js) → [tower glass](src/tower-glass.js) → [buildings](src/buildings.js) → [house-trim](src/house-trim.js) → [windows](src/windows.js) → [interior](src/interior.js) | [regions](tests/regions.test.mjs) · [compact-homes](tests/compact-homes.test.mjs) · [interior](tests/interior.test.mjs) |
| Enter a Russian apartment block | [panel series and skyline](src/russian-panels.js) → [estate facades](src/russian-estates.js) → [loggias and balcony glazing](src/russian-loggias.js) · [steel entrance doors](src/russian-doors.js) · [Russian addresses, shop signs and gateposts](src/russian-signs.js) · [evacuation sheets](src/russian-notices.js) → [porch supports](src/frontage.js) → [garden plots](src/gardens.js) | [Russian apartment estates](tests/russian-estates.test.mjs) · [apartment reveals](tests/russian-reveals.test.mjs) · [stair cores](tests/russian-cores.test.mjs) · [Russian notices](tests/russian-notices.test.mjs) · [station notice replay](tests/russian-tickets.test.mjs) |
| Follow a Russian timber street | [wall clearance](src/neighbourhood-walls.js) → [timber walls and porch](src/russian-timber.js) → [carved window cases](src/russian-casings.js) · [gable boards and roofline](src/russian-verges.js) · [swept eaves and vaulted attic grilles](src/russian-eaves.js) · [upper galleries](src/russian-upper-bays.js) · [cottage dormers](src/russian-cottages.js) · [stove flues](src/russian-stoves.js) → [hinged doors](src/russian-doors.js) · [distant roofs](src/neighbourhood-view.js) | [Russian timber streets](tests/russian-timber.test.mjs) · [swept and earthen cottage roofs](tests/russian-eaves.test.mjs) · [cottage roof profiles](tests/russian-cottages.test.mjs) |
| Walk a Russian courtyard block | [period and skyline](src/russian-attics.js) · [trading square parapets](src/russian-parapets.js) · [tent roofs over the end bays](src/russian-turrets.js) → [perimeter facades](src/russian-perimeter.js) → [stone lintels and iron balconies](src/russian-windows.js) · [courtyard arches](src/russian-passages.js) → [hall doors](src/russian-doors.js) | [Russian courtyard blocks](tests/russian-perimeter.test.mjs) · [trading square rooflines](tests/russian-parapets.test.mjs) · [corbel and skyline alignment](tests/russian-turrets.test.mjs) |
| Cross a Russian office district | [office and tower dispatch](src/commercial-towers.js) → [steel profiles and crowns](src/russian-crowns.js) · [tower frames](src/russian-tower-frames.js) · [projected tower walls](src/russian-tower-walls.js) · [cast transfers and pressed relief](src/russian-transfer.js) · [glass and stone offices](src/russian-offices.js) · [ministry and infill frames](src/russian-office-bays.js) → [business entrances and plant screens](src/russian-exchange.js) · [skyline](src/neighbourhood-view.js) | [Russian exchange districts](tests/russian-exchange.test.mjs) · [tower silhouettes](tests/russian-tower-frames.test.mjs) · [tower joints and bay clearance](tests/russian-tower-walls.test.mjs) · [transfer and podium clearance](tests/russian-transfer.test.mjs) · [office frames at both distances](tests/russian-office-bays.test.mjs) |
| Survey small Russian apartment streets | [clearance over lower roofs](src/facade-space.js) → [gable edges and stair heads](src/russian-row-roofs.js) · [estate panels](src/russian-panels.js) → [street walls](src/russian-estates.js) → [number plates](src/house-trim.js) · [skyline](src/neighbourhood-view.js) | [Russian rows and walk-ups](tests/russian-rows.test.mjs) |
| Visit a Russian church, school or hospital | [Russian civic sites](src/russian-civic.js) → [church walls and porches](src/russian-churches.js) · [cupolas and bell towers](src/russian-cupolas.js) · [schools and hospitals](src/russian-campuses.js) · [lit roof letters and mosaics](src/russian-campus-roof.js) → [venue geometry](src/venues/structure.js) | [Russian civic buildings](tests/russian-civic.test.mjs) |
| Wait at a Russian bus stop | [street furniture](src/streets.js) → [regional fittings](src/street-fixtures.js) · [nearest frontage](src/street-quarter.js) → [Russian stop signs, canopies and mosaics](src/russian-transit.js) · [lanterns and street plaques](src/russian-streets.js) · [Russian lamp posts](src/russian-lamp-columns.js) · [utility posts](src/russian-masts.js) · [overhead cable clearances](src/street-cables.js) → [boarding pads](src/ground.js) · [place signs](src/sites.js) | [Russian street furniture](tests/russian-streets.test.mjs) · [district lamp columns](tests/russian-lamp-columns.test.mjs) · [utility poles and clearance](tests/russian-masts.test.mjs) · [wire spans and joints](tests/street-cables.test.mjs) |
| Walk through a Russian city park | [planted borders](src/russian-park.js) → [bench canopies](src/russian-park-shelters.js) · [lyre, rocket and rowan paving](src/russian-park-paving.js) · [park swings](src/russian-swings.js) | [Russian parks](tests/russian-parks.test.mjs) · [playground slopes](tests/russian-swings.test.mjs) |
| Trace a Russian avenue | [street verges](src/streets.js) · [courtyard walks](src/grounds.js) · [square planters](src/market.js) → [tree placement](src/flora.js) → [birches and poplars](src/russian-trees.js) · [impact replay](src/tree-impact.js) | [Russian avenue planting](tests/russian-trees.test.mjs) |
| Visit a Russian market | [market layout](src/courtyards.js) → [seller signs](src/market.js) → [regional kiosks](src/russian-market.js) · [samovars and hand tools](src/russian-market-goods.js) · [market clock and fountain](src/russian-market-clock.js) | [Russian market squares](tests/russian-market.test.mjs) |
| Follow a Russian garden frontage | [plot and path edges](src/boundaries.js) → [sawn palings, masonry and ironwork](src/russian-fences.js) · [covered wickets](src/russian-wickets.js) · [house paint](src/russian-verges.js) · [saved breaks](src/breakage.js) | [Russian garden fences](tests/russian-fences.test.mjs) · [gate clearance](tests/russian-wickets.test.mjs) |
| Read a garden exchange sign | [reserve the garden](src/gardens.js) → [localized signs and packaged goods](src/yard-sale.js) · [stock and storage](src/yard-stock.js) | [garden exchange signs](tests/yard-signs.test.mjs) · [approach and saves](tests/attics.test.mjs) |
| Read apartment windows on the skyline | [wall and roof survey](src/panorama.js) → [housing and projections](src/neighbourhood-view.js) → [local bays and floors](src/horizon-windows.js) → [horizon shader](src/shaders.js) | [courtyards, stairs and foundations](tests/horizon-windows.test.mjs) |
| Compare Russian roofs over the market and estate | [regional finishes](src/russian-coverings.js) · [flue banks](src/russian-flues.js) · [folded dormer hoods](src/russian-dormers.js) → [roof plan](src/city-roofs.js) → [street](src/buildings.js) · [roof shapes](src/aat-roofs.js) · [horizon](src/roofline.js) | [materials, equipment and shop roofs](tests/russian-coverings.test.mjs) · [occupied ridge clearances](tests/russian-flues.test.mjs) · [dormer setbacks](tests/russian-dormers.test.mjs) |
| Find a workshop or search a garden store | [regional shed selection](src/local-sheds.js) → [workshop walls and roofs](src/russian-sheds.js) · [swinging doors](src/neighbourhood-doors.js) · [garden stores](src/russian-garden-sheds.js) → [plot placement](src/gardens.js) · [scenery](src/scenery.js) | [Russian sheds and searches](tests/russian-sheds.test.mjs) · [ordinary prop instances](tests/scenery.test.mjs) |
| Enter a Russian shop | [first view of each door](src/renderer.js) → [fitted and regional leaves](src/neighbourhood-doors.js) → [merchant, steel, enamel and painted doors](src/russian-shop-doors.js) · [shop addresses](src/russian-signs.js) · [moving hand](src/interaction.js) | [Russian shop entrances](tests/russian-shop-doors.test.mjs) · [specialist storefronts](tests/shopfronts.test.mjs) |
| Furnish a small flat above a shop | [domestic plan](src/domestic-plan.js) → [clearances and washrooms](src/room-runs.js) → [studio apartments](src/shared-homes.js) → [walking routes](src/interior-space.js) → [breakfast seats](src/fitted-seats.js) → [place settings and pickups](src/interior-props.js) → [door handles](src/interaction.js) | [walk upstairs, store supplies, close the bathroom and resume](tests/upstairs-homes.test.mjs) · [fridge storage](tests/household.test.mjs) · [indoor actions](tests/indoor-actions.test.mjs) |
| Walk a regional factory quarter | [district finishes](src/district-palette.js) → [factory street walls](src/works-fronts.js) · [ventilators and factory glazing](src/works-bays.js) · [mill gable flashings and exhausts](src/chinese-mill-ends.js) · [mill loading eaves](src/chinese-mill-eaves.js) · [pierced parapets and exhausts](src/chinese-mill-screens.js) · [foundry glazing and heating mains](src/russian-foundries.js) → [metal roof sections](src/aat-roofs.js) · [rooftop plant](src/works-roofs.js) · [foundry boilers and lanterns](src/russian-factory-plant.js) · [factory roof lights](src/russian-factory-roofs.js) | [regional industry](tests/works-districts.test.mjs) · [mill gable roof supports](tests/chinese-mill-ends.test.mjs) · [eave and loading clearances](tests/chinese-mill-eaves.test.mjs) · [screen supports and window gaps](tests/chinese-mill-screens.test.mjs) · [foundry clearances and spans](tests/russian-foundries.test.mjs) · [boiler supports](tests/russian-factory-plant.test.mjs) · [glazing and night shifts](tests/russian-factory-roofs.test.mjs) |
| Reconcile a counter receipt | [ledger](src/world-depth/cash/contract.js) → [receipt](src/world-depth/cash/client/sync.js) → [session](src/world-depth/cash/client/release.js) · [journal](src/world-depth/cash/client/secondary.js) → [pending selection](src/world-depth/cash/client/focus.js) | [reconnect and release](tests/world-depth-cash-session.test.mjs) · [two real shops](tests/world-depth-cash-intent.test.mjs) |
| Place a shop and trade | [Atlas · commerce](https://github.com/BarneyChambers/Elsewhere/blob/main/src/commerce.js) → [companies](src/companies.js) → [shop-display](src/shop-display.js) → [counter assortments](src/stock/merchants.js) → [prices](src/stock/prices.js) → [trade](src/trade.js) → [trade-panel](src/trade-panel.js) → [shop selection and current offer](src/stock/counter-selection.js) → [menu](src/panel-command.js) and [host checks](src/server-actions.js) → [confirmed room receipt](src/stock/counter-receipt.js) | [offer replay and selection](tests/counter-selection.test.mjs) · [keyboard focus](tests/panel-focus.test.mjs) · [shops](tests/shops.test.mjs) · [counter sales](tests/merchants.test.mjs) · [appraisal](tests/appraisal.test.mjs) |
| Reveal more controls in Survivor Studio | [tabs](src/wardrobe/editor.js) → [overflow tracking](src/panel-focus.js) → [footer cue](src/wardrobe/studio.css) | [scroll and resize](tests/panel-focus.test.mjs) · [frame fields](tests/survivor-studio.test.mjs) |
| Change body measurements or remove outer clothing | [Survivor studio](docs/Survivor-studio.md) → [controls](src/wardrobe/editor.js) → [saved traits](src/wardrobe/dna.js) → [profile](src/wardrobe/identity.js) → [underwear](src/wardrobe/underwear.js) → [collar fit](src/wardrobe/collar.js) | [survivor codes](tests/dna.test.mjs) · [fitted panels](tests/wardrobe-physique.test.mjs) |
| Remember a survivor for fresh starts and direct visits | [new game](src/main.js) → [appearance](src/wardrobe/identity.js) → [loading retries](src/load-control.js) · [metro visits](src/underworld-visits.js) | [saved look](tests/survivor-studio.test.mjs) · [retry](tests/load-control.test.mjs) · [tunnel setup](tests/underworld-visits.test.mjs) |
| Edit a survivor, compare looks or undo a change | [Survivor studio](docs/Survivor-studio.md) → [controls](src/wardrobe/editor.js) → [layout](src/wardrobe/studio-view.js) → [studio styles](src/wardrobe/studio.css) → [draft and history](src/wardrobe/studio-draft.js) → [live preview](src/fitting.js) | [editing and appearance](tests/survivor-studio.test.mjs) · [camera controls](tests/display-options.test.mjs) |
| Frame a survivor from face to full body | [Survivor studio](docs/Survivor-studio.md) → [editor](src/wardrobe/editor.js) → [preview camera](src/fitting.js) | [framing and reduced motion](tests/display-options.test.mjs) |
| Check boot contact during a walk or sprint | [boot rotation and floor contact](src/walk.js) → [motion clips](src/stride.js) → [planted feet and pivots](src/stride-path.js) → [studio preview](src/fitting.js) · [survivor](src/survivor.js) → [terrain contact](src/footing.js) | [fitted soles and toe flex](tests/walk.test.mjs) · [movement](tests/body-motion.test.mjs) |
| Fit a winged or Jester costume during movement | [stage clothes](src/wardrobe/stagewear.js) → [accessories](src/wardrobe/costume-props.js) · [cap and bells](src/wardrobe/costume-bells.js) · [wings](src/wardrobe/plumage.js) | [posed garments](tests/costume-fit.test.mjs) · [ownership](tests/wardrobe-costumes.test.mjs) |
| Scale menus and the HUD | [display options](src/display-options.js) → [settings](src/panels.js) · [layout and contrast](src/accessibility.css) · [conditions and commands](src/watch-hud.js) · [bearing ribbon and safe area](src/hud.js) · [minimap](src/minimap.js) · [survival meters](src/vitals.js) | [display settings](tests/display-options.test.mjs) · [overlap checks](tests/watch-hud.test.mjs) · [compass](tests/hud-compass.test.mjs) · [minimap](tests/minimap.test.mjs) · [health and supplies](tests/vitals.test.mjs) |
| Restore a settings screen or confirm a reset | [settings and confirmation](src/panels.js) → [navigation and device storage](src/main.js) · [expanded groups and focus](src/panel-focus.js) · [reduced title motion](src/marquee.css) · [score volume](src/audio-mixer.js) | [confirmation and music](tests/display-options.test.mjs) · [restored position](tests/panel-focus.test.mjs) · [sound mix](tests/audio.test.mjs) |
| Trace hit markers and reload cues | [sight and recoil](src/hud.js) → [reticle shapes](src/shell.html) · [sight styles](src/ui.css) · [ammunition](src/vitals.js) · [reload messages](src/vitals.css) | [sight and ammunition](tests/vitals.test.mjs) · [interruptions](tests/field-state.test.mjs) |
| Adjust motion and flash sensitivity | [display options](src/display-options.js) → [menus](src/panels.js) → [camera](src/renderer.js) · [lighting](src/weather.js) · [effects](src/plumes.js) | [display settings](tests/display-options.test.mjs) · [flight](tests/aircraft.test.mjs) · [storm](tests/climate-cycle.test.mjs) · [lens](tests/eye-view.test.mjs) |
| Check hair, beards and headgear in Studio and My portrait | [face and hair](src/wardrobe/portrait.js) · [facial relief](src/wardrobe/face-relief.js) · [hair silhouette](src/wardrobe/hair-relief.js) · [headgear](src/wardrobe/headgear.js) · [knit cap](src/wardrobe/watch-cap.js) → [strand shading](src/wardrobe/weave.js) → [Studio lighting](src/fitting.js) · [wet fabric, moonlight and headlights](src/wardrobe/portrait-light.js) · [scene lighting](src/shaders.js) | [fit and grain](tests/wardrobe-portraits.test.mjs) · [expression](tests/expression.test.mjs) |
| Change the local survivor, hands or clothing at play distance | [live fitting and detail](src/wardrobe/live.js) · [Studio](src/fitting.js) · [pack preview](src/pack-stage.js) → [body assembly](src/wardrobe/outfit-mesh.js) · [face](src/wardrobe/hero-face.js) · [hands](src/wardrobe/hero-hands.js) · [field clothing](src/wardrobe/field-cut.js) · [winter layers](src/wardrobe/winter-shell.js) · [packs](src/wardrobe/pack-fit.js) · [vest](src/wardrobe/load-vest.js) · [surface changes](src/wardrobe/refinish.js) | [close and distant cuts](tests/player-detail.test.mjs) · [cuffs and grip](tests/hero-hands.test.mjs) · [fabric and seams](tests/field-cut.test.mjs) · [outer layers under load](tests/outerwear-fit.test.mjs) |
| Preview or apply Time & weather | [photo](src/photo.js) → [controls](src/sky-controls.js) · [short windows](src/marquee.css) · [text scaling](src/accessibility.css) → [weather](src/climate.js) | [photo controls](tests/photo-recovery.test.mjs) · [weather](tests/climate.test.mjs) |
| Focus My portrait on a moving survivor | [fitted face](src/wardrobe/portrait.js) → [frozen pose](src/photo.js) → [orbit](src/orbit.js) → [lens depth](src/renderer.js) | [eye placement and focus](tests/eye-view.test.mjs) · [obstructions](tests/render.test.mjs) · [photo export](tests/photo-recovery.test.mjs) |
| Update first launch and recovery help | [player topics and limitations](src/player-help.js) → [Field guide](src/panels.js) · [no-script sheet](tools/player-help.mjs) · [wiki](tools/wiki.mjs) → [release check](tools/release.mjs) | [offline text and links](tests/player-help.test.mjs) · [clean-profile walkthrough](tools/help-smoke.mjs) |
| Review player text and test a wider language | [authoring](docs/Language.md) → [named messages](src/message-format.js) · [source reader](tools/text-sources.mjs) → [catalogue](tools/text-catalogue.mjs) · [offline comparison](tools/text-review.mjs) → [preview](tools/build.mjs) | [text and artwork checks](tests/text-catalogue.test.mjs) |
| Keep the glossary and controls current | [actions](src/control-actions.js) · [items](src/items.js) · [world rules](src/world-rules.js) · [recovery topics](src/player-help.js) → [play glossary](src/play-glossary.js) → [guide](src/panels.js) · [return from Credits](src/panel-focus.js) · [offline wiki](tools/wiki.mjs) | [search and labels](tests/play-glossary.test.mjs) · [reading position](tests/panel-focus.test.mjs) |
| Check shortcuts by activity | [actions and contexts](src/control-actions.js) → [bindings](src/key-bindings.js) → [editor](src/key-editor.js) · [input](src/input-keys.js) → [labels](src/control-labels.js) · [searchable field guide](src/control-guide.js) · [panel](src/panels.js) | [key assignments](tests/key-bindings.test.mjs) · [routing](tests/input-keys.test.mjs) · [editor and prompts](tests/key-editor.test.mjs) · [flight controls](tests/aircraft.test.mjs) |
| Adjust tap timing and toggles | [device settings](src/panels.js) → [effort](src/effort.js) · [aim and guard](src/field-state.js) → [commands](src/main.js) · [hints](src/hud.js) | [pursuit and driving](tests/effort.test.mjs) · [focus](tests/field-state.test.mjs) |
| Navigate a menu by keyboard | [input](src/main.js) → [remapped shortcuts](src/input-keys.js) → [focus](src/panel-focus.js) → [menus](src/panels.js) · [inventory](src/inventory.js) · [mouse look after Tab](src/game-pointer.js) · [key dialogs](src/key-editor.js) · [large text](src/accessibility.css) | [forward, reverse and restored focus](tests/panel-focus.test.mjs) · [shortcuts and dropdowns](tests/input-keys.test.mjs) · [mouse return](tests/game-pointer.test.mjs) · [nested dialogs](tests/key-editor.test.mjs) |
| Move a chosen quantity | [pack](src/inventory.js) · [loot](src/panels.js) → [quantity](src/quantity.js) → [capacity](src/transfer-plan.js) → [dedicated checks](src/server-actions.js) | [quantities](tests/quantity.test.mjs) |
| Compare a replacement before looting or crafting | [equipped stats](src/equipment-comparison.js) → [inventory](src/inventory.js) · [nearby storage](src/vicinity.js) · [recipes](src/recipe-panel.js) → [transfer](src/transfer-plan.js) · [reservations](src/coop-world.js) | [inventory](tests/inventory.test.mjs) · [craft quantity](tests/recipe-quote.test.mjs) · [co-op](tests/coop-world.test.mjs) |
| Check close attacks and fire over cover | [attacker](src/horde.js) → [strike pose](src/swipe-contact.js) · [body contacts](src/infected-hit.js) → [local attacks](src/combat.js) · [co-op history](src/shot-network.js) → [warning](src/incoming-hit.js) | [poses](tests/injured-crowd.test.mjs) · [cover](tests/fire-control.test.mjs) · [damage](tests/incoming-hit.test.mjs) |
| Reopen a partial search and finish a stack | [offer](src/interaction-choice.js) → [approach](src/interaction.js) → [reach](src/vicinity.js) → [slot limits](src/packing.js) → [search](src/panels.js) · [pocket layout](src/inventory.css) → [focus and overflow](src/panel-focus.js) | [one or many targets](tests/targeting.test.mjs) · [pickup capacity](tests/inventory.test.mjs) · [keyboard and scrolling](tests/panel-focus.test.mjs) |
| Wear a set from one source | [vicinity](src/vicinity.js) → [set and capacity](src/wardrobe/dressing.js) → [equipment](src/wardrobe/loadout.js) · [inventory](src/inventory.js) · [private reservations](src/coop-world.js) · [dedicated action](src/server-actions.js) | [outfit changes](tests/wear-set.test.mjs) · [reservations](tests/coop-world.test.mjs) · [pack](tests/inventory.test.mjs) |
| Gather wild fruit or salvage cargo | [planting](src/flora.js) → [sites](src/stock/gathering.js) → [regrowth](src/fieldwork.js) · [food](src/food/wild.js) · [fruit models](src/food/picking.js) · [drawings](src/item-art/wild.js) · [street salvage](src/streets.js) → [freight lines](src/stock/specialties.js) | [wild harvests](tests/wild-stock.test.mjs) · [cargo](tests/drop-tables.test.mjs) |
| Tie a field to its harvested crop | [farmland](src/sites.js) → [field profiles](src/stock/gathering.js) → [harvest and regrowth](src/fieldwork.js) · [pressing and milling](src/food/milling.js) · [field drawings](src/item-art/milling.js) | [field stock](tests/field-stock.test.mjs) · [streaming](tests/harvest.test.mjs) |
| Grow a named crop from a packet | [crops and meals](src/food/garden.js) → [fieldwork](src/fieldwork.js) → [crop models](src/food/crop-props.js) · [garden drawings](src/item-art/garden.js) · [dishes and jars](src/item-art/servings.js) | [garden harvest](tests/garden-harvest.test.mjs) · [mixed seeds](tests/fieldwork.test.mjs) |
| Model a provision in the player's hand | [grip and selection](src/food-props.js) → [shared shapes](src/item-models/shapes.js) → [produce](src/food/hand-props.js) · [packaging](src/food/packed.js) · [fresh cuts and hot meals](src/food/dishes.js) · [bowls and pans](src/food/garnish.js) · [dry goods and preserves](src/food/cupboard.js) → [mouth contact](src/grip.js) | [food models](tests/food-models.test.mjs) · [animation](tests/animation.test.mjs) |
| Preserve a harvest | [produce, jars and drying](src/food/preserves.js) · [label palette](src/food/preserve-labels.js) · [pack art](src/item-art/preserves.js) · [3D portions](src/food/preserve-models.js) → [cookbook](src/food/cookbook.js) | [jar reuse and distribution](tests/preserves.test.mjs) |
| Stock a restaurant by its sign | [dishes](src/food/kitchens.js) · [drawings](src/item-art/kitchens.js) · [3D portions](src/food/kitchen-models.js) → [menus and ingredients](src/stock/kitchens.js) → [sales](src/trade.js) | [restaurant menus](tests/kitchens.test.mjs) |
| Add a drink or a small plate | [local menus](src/food/tearoom.js) · [ink drawings](src/item-art/tearoom.js) · [cups and plates](src/food/tea-models.js) → [worktops](src/stock/displays.js) · [sales](src/trade.js) | [café service](tests/tearoom.test.mjs) |
| Supply a regional kitchen | [staples and dishes](src/food/seasonings.js) · [ink drawings](src/item-art/seasonings.js) · [groceries and servings](src/food/market-models.js) → [local and imported groceries](src/stock/regional-food.js) → [supply guide](src/stock/sources.js) | [regional food](tests/regional-food.test.mjs) |
| Stock a pantry and cook a meal | [groceries and recipes](src/food/pantry.js) → [variants](src/recipe-variants.js) · [fixtures](src/stock/fixtures.js) · [inventory drawings](src/item-art/pantry.js) → [held servings](src/food/serving.js) · [nutrition](src/wellbeing.js) | [pantry](tests/pantry.test.mjs) · [batch cooking](tests/craft-plan.test.mjs) |
| Illustrate the field kit | [ink](src/item-art/ink.js) → [layers](tools/armory/plate.mjs) · [sidearms](tools/armory/sidearms.mjs) · [long arms](tools/armory/long-arms.mjs) · [tools](tools/armory/tools.mjs) · [field equipment](tools/armory/field.mjs) → [sheet](tools/armory-art.mjs) | [art coverage](tests/item-art.test.mjs) · [field kit](tests/field-kit.test.mjs) |
| Draw and review inventory items | [items](src/items.js) → [drawing lookup](src/inventory-art.js) · [ink and cloth](src/item-art/ink.js) · [provisions](src/item-art/provisions.js) · [essentials](src/item-art/essentials.js) · [finds](src/item-art/finds.js) · [field kit](tools/armory-art.mjs) → [gallery](tools/item-art.mjs) · [compare cells](tools/item-pairs.mjs) | [all item drawings](tests/item-art.test.mjs) · [similarity](tests/item-pairs.test.mjs) |
| Pack the inventory | [items](src/items.js) → [inventory](src/inventory.js) → [packing](src/packing.js) → [inventory-art](src/inventory-art.js) → [pack-stage](src/pack-stage.js) | [inventory](tests/inventory.test.mjs) · [pack-stage](tests/pack-stage.test.mjs) |
| Set a destination without a pointer | [touch targets](src/game-pointer.js) → [map and routing](src/map.js) → [controls and reader updates](src/map-controls.js) · [shop directory](src/directory-panel.js) → [field survey](src/panels.js) · [layout](src/accessibility.css) | [pan, pin, labels and directions](tests/field-map.test.mjs) · [touch and mouse](tests/game-pointer.test.mjs) · [shop entrances](tests/shops.test.mjs) · [signals and survey](tests/browser-actions.test.mjs) |
| Chart a marina entrance | [Sector records](src/tiles.js) → [harbour marks](src/harbour-chart.js) → [field map](src/map.js) · [minimap](src/minimap.js) | [Claymoor basin](tests/field-map.test.mjs) · [breakwaters](tests/minimap.test.mjs) |
| Read the local minimap | [tiles](src/tiles.js) → [minimap](src/minimap.js) → [hud](src/hud.js) → [panels](src/panels.js) | [minimap](tests/minimap.test.mjs) |
| Take items in hands, use supplies and assign action bar slots | [inventory](src/inventory.js) → [action-bar](src/action-bar.js) → [survival](src/survival.js) → [main](src/main.js) → [hud](src/hud.js) → [survivor-save](src/survivor-save.js) | [action-bar](tests/action-bar.test.mjs) · [hands](tests/hands.test.mjs) · [inventory](tests/inventory.test.mjs) |
| Review the gameplay catalogue | [authoring](docs/Authoring.md) → [variants](src/recipe-variants.js) · [missions and speech](src/mission-rules.js) · [loot](src/local-stock.js) → [catalogue](tools/content-catalogue.mjs) → [validation](tools/content-validation.mjs) | [contracts and crafting](tests/content-catalogue.test.mjs) |
| Prepare for the next night | [local horizon and broken windows](src/night-watch.js) → [shelter and ration shortages](src/stock/night-kit.js) → [night kit panel](src/stock/night-panel.js) → [personal list](src/shopping.js) | [night supplies and host checks](tests/night-kit.test.mjs) |
| Suggest stops for the shopping list | [public locations](src/stock/locations.js) → [stock chances](src/stock/stop-odds.js) → [door and vehicle ranking](src/stock/errands.js) · [shop route and checkout](src/stock/checkout.js) → [supply run](src/shopping-panel.js) | [shopping stops](tests/errands.test.mjs) · [checkout](tests/checkout.test.mjs) |
| Make the next planned batch | [component order](src/material-plan.js) → [inventory checks](src/assembly.js) → [host actions](src/server-actions.js) | [assembly](tests/assembly.test.mjs) |
| Plan a craft from raw materials | [targets](src/shopping.js) → [component batches](src/material-plan.js) → [work order](src/shopping-panel.js) | [material planning](tests/material-plan.test.mjs) |
| Track ingredients and outfits while looting | [shopping list](src/shopping.js) → [target counts and supplies](src/shopping-panel.js) → [shopping guide](src/supply-guide.js) | [shopping list](tests/shopping.test.mjs) |
| Make a recipe from intact objects | [return choices](src/reclaim.js) → [pack limits](src/craft-plan.js) → [confirmation](src/recipe-panel.js) | [crafting from salvage](tests/reclaim.test.mjs) |
| Dismantle a find | [materials and yields](src/salvage.js) → [intact objects](src/item-art/salvage.js) → [pack exchange](src/finds.js) | [salvage](tests/salvage.test.mjs) |
| Address a journal parcel | [shelf eligibility and contents](src/stock/parcels.js) → [reading and collection](src/finds.js) → [directions](src/journal-panel.js) | [parcel routes](tests/parcels.test.mjs) |
| Follow printed clues | [papers and stories](src/papers.js) · [illustrations](src/item-art/papers.js) → [journal entry](src/finds.js) → [Finds](src/journal-panel.js) | [paper sources and parcels](tests/papers.test.mjs) |
| Find parked supplies by model | [vehicle names and public locations](src/stock/road-guide.js) → [source finder](src/stock/sources.js) → [supply guide](src/supply-guide.js) | [parked supplies](tests/road-guide.test.mjs) |
| Assign car boots and cycle luggage | [body and company loads](src/stock/transport.js) → [manifest](src/delivery.js) → [rolls](src/local-stock.js) · [exact rates](tools/drop-tables.mjs) | [vehicle stock](tests/transport-stock.test.mjs) |
| Keep the supply guide in sync with searches | [extra goods](src/stock/extras.js) → [actual rolls](src/local-stock.js) · [delivery vehicles](src/delivery.js) · [tapes](src/recordings.js) → [possible stock](src/stock/sources.js) · [survey](tools/stock-audit.mjs) | [public sources](tests/stock-extras.test.mjs) · [guide](tests/supply-guide.test.mjs) |
| Try on clothing and compare a full set | [trial outfit](src/wardrobe/try-on.js) → [comparison](src/wardrobe/try-on-panel.js) · [viewer](src/item-study.js) → [survivor](src/pack-stage.js) | [outfit previews](tests/try-on.test.mjs) · [posed model](tests/pack-stage.test.mjs) |
| Turn over an item from the pack or supply guide | [inspection controls](src/item-study.js) → [camera, pose and scale](src/item-preview.js) → [world models](src/drop-models.js) | [inventory inspection](tests/item-preview.test.mjs) |
| Find items by name, workplace or outfit | [inventory](src/inventory.js) · [recipes](src/recipe-panel.js) → [supply guide](src/supply-guide.js) · [layout](src/supply-guide.css) → [filters and outfits](src/stock/guide.js) · [public sources](src/stock/sources.js) · [daily signs](src/stock/offers.js) → [nearby entrances](src/stock/locations.js) | [supply guide](tests/supply-guide.test.mjs) · [advertised offers](tests/offers.test.mjs) |
| Arm up before nightfall | [home equipment](src/stock/equipment.js) · [infected drops](src/professions.js) → [searches](src/local-stock.js) · [Vicinity](src/inventory.js) → [pickups](src/survival.js) → [quest tracker](src/weapon-quest.js) → [HUD](src/hud.js) · [map](src/map.js) | [quest progression](tests/weapon-quest.test.mjs) · [directions](tests/hud-compass.test.mjs) · [infected](tests/infected-gear.test.mjs) · [households](tests/stock-sources.test.mjs) |
| Find a first pistol at home | [home layout](src/domestic-plan.js) → [case and dial](src/gun-safe.js) → [address roll and contents](src/stock/home-safe.js) → [stock audit](tools/stock-audit.mjs) | [search, transfer and reload](tests/home-safe.test.mjs) |
| Find field equipment | [Starting loadout](src/field-kit.js) → [stock rules](src/stock/equipment.js) → [location hints](src/stock/locations.js) → [Armoury](src/weapon-room.js) | [field loadout and map leads](tests/equipment-leads.test.mjs) · [shared starts](tests/world-engine.test.mjs) |
| Preview a finish and apply it to one garment | [print panel](src/wardrobe/printing-panel.js) → [item viewer](src/item-study.js) · [material exchange](src/wardrobe/printing.js) → [authority](src/server-actions.js) | [printing](tests/printing.test.mjs) |
| Keep the dye of every copy of a garment | [weave coordinates](src/wardrobe/weave.js) · [fabric choices](src/wardrobe/fabric-picker.js) → [dye groups and quantities](src/wardrobe/fabric-stack.js) → [splitting and merging](src/wardrobe/recovery.js) → [transfers](src/survival.js) · [guest reservations](src/coop-world.js) | [fabric stacks](tests/fabric-stack.test.mjs) |
| Stock work clothes | [Floor plan](src/interior.js) → [wardrobes and uniforms](src/stock/workwear.js) → [fabric](src/wardrobe/recovery.js) → [shared storage](src/coop-world.js) · [checkpoint](src/coop-save.js) | [workplaces and clothing shops](tests/workwear.test.mjs) · [shared drawers](tests/coop-world.test.mjs) |
| Record a keepsake and return to its first find | [collections](src/souvenirs.js) → [progress](src/keepsake-panel.js) · [journal layout](src/keepsakes.css) → [save checks](src/survivor-save.js) · [replication](src/server-frame.js) | [personal records and corrections](tests/keepsakes.test.mjs) |
| Assign a keepsake to a building | [collections](src/souvenirs.js) · [drawings](src/item-art/souvenirs.js) → [ground floors](src/interior.js) · [sealed stores](src/stock/equipment.js) → [guide](src/stock/sources.js) | [origins and saves](tests/souvenirs.test.mjs) |
| Keep a garment's cut and dye on the ground | [dropped fabric and folds](src/item-models/folded.js) → [standalone clothing](src/wardrobe/outfit-mesh.js) · [pack details](src/wardrobe/luggage.js) · [costume cases](src/item-models/costumes.js) · [badge drawings](src/item-art/stagewear.js) | [folded gear](tests/folded-gear.test.mjs) · [dyes](tests/recovered-fabric.test.mjs) |
| Shape a worn household object | [salvage](src/item-models/salvage.js) · [pigments](src/item-models/enamel.js) → [object on the ground](src/drop-models.js) | [ground coverage](tests/loose-goods.test.mjs) |
| Build a venue collectible | [pigments and fittings](src/item-models/enamel.js) · [landmarks](src/item-models/landmarks.js) · [town and country](src/item-models/souvenirs.js) → [floor models](src/drop-models.js) | [distinct silhouettes](tests/loose-goods.test.mjs) |
| Lay out a recording or paper trail | [printed goods](src/item-models/papers.js) · [travel goods and sleeves](src/item-models/finds.js) → [floor models](src/drop-models.js) | [finds on the ground](tests/loose-goods.test.mjs) |
| Leave space for dropped items | [pick a reachable surface](src/stock/placing.js) → [manual drop](src/survival.js) · [loose stack](src/stock/loose.js) | [walls and crowded floors](tests/placing.test.mjs) |
| Drop a stack on the ground | [public stack and label](src/stock/loose.js) → [world placement](src/game.js) · [floor models](src/drop-models.js) · [small parts](src/item-models/shapes.js) · [first aid](src/item-models/care.js) · [materials](src/item-models/supplies.js) · [packed camp](src/item-models/camp.js) → [scene](src/renderer.js) · [vicinity](src/inventory.js) | [loose goods](tests/loose-goods.test.mjs) |
| Put a carried item onto a counter | [object models](src/item-models/objects.js) → [counter dimensions](src/item-models/counter.js) · [table frame](src/interior-props.js) | [counter rotation](tests/table-displays.test.mjs) |
| Place a visible item on a worktop | [table assortments](src/stock/displays.js) → [surface frames](src/interior-props.js) · [models](src/display-models.js) → [pickup](src/survival.js) · [saved stock](src/renderer.js) | [worktop displays](tests/table-displays.test.mjs) · [interiors](tests/interior.test.mjs) |
| Compare loot and review a balance draft | [offline builder](tools/stock-studio.mjs) → [rates and drafts](tools/stock-studio/model.js) · [workspace](tools/stock-studio/index.html) · [controls](tools/stock-studio/view.js) · [style](tools/stock-studio/screen.css) | [loot tables](tests/stock-studio.test.mjs) |
| Set weights, bundles and specialist shelves | [departments](src/stock/specialties.js) → [weighted draws](src/stock/drop-table.js) → [local stock](src/local-stock.js) · [exact rates](tools/drop-tables.mjs) · [district checks](tools/stock-audit.mjs) | [drop tables](tests/drop-tables.test.mjs) |
| Prove that each item can be obtained | [sector checks](tools/stock-audit.mjs) → [available inputs](tools/stock-paths.mjs) · [encounters and transactions](tools/stock-actions.mjs) → [interactive traces](tools/stock-studio/traces.js) | [acquisition paths](tests/stock-paths.test.mjs) |
| Trace a find to its source | [Places](src/places.js) → [fixtures](src/stock/fixtures.js) · [base draws](src/stock/supplies.js) · [equipment and reserves](src/stock/equipment.js) → [local stock](src/local-stock.js) → [first search](src/survival.js) | [source contracts](tests/stock-sources.test.mjs) · [world audit](tools/stock-audit.mjs) |
| Compare fresh search chances | [shelves and fittings](src/stock/shelf-profiles.js) · [quantity distributions](src/stock/search-chances.js) · [guide controls](src/stock/chance-panel.js) → [supply guide](src/supply-guide.js) | [search chances](tests/search-chances.test.mjs) |
| Show role-specific pocket chances | [odds and job locations](src/stock/pocket-guide.js) → [supply guide](src/supply-guide.js) · [search](src/panels.js) | [occupations](tests/professions.test.mjs) |
| Set infected occupations and loot | [Zombie-outfits.json](docs/Zombie-outfits.json) → [professions](src/professions.js) → [outbreak](src/outbreak.js) → [horde](src/horde.js) → [survival](src/survival.js) → [finds](src/finds.js) | [professions](tests/professions.test.mjs) · [infected-gear](tests/infected-gear.test.mjs) |
| Fit and light infected bodies | [infected-identity](src/infected-identity.js) → [infected-form](src/infected-form.js) → [infected-head](src/infected-head.js) → [infected-body](src/infected-body.js) → [fitted face](src/wardrobe/infected-face.js) → [skin and eyes](src/wardrobe/infected-light.js) → [infected-fabric](src/infected-fabric.js) → [crowd](src/crowd.js) → [shaders](src/shaders.js) | [infected-tailoring](tests/infected-tailoring.test.mjs) · [infected portraits](tests/infected-portraits.test.mjs) · [animation](tests/animation.test.mjs) |
| Copy and apply a fitting-room look | [Wardrobe](tools/wardrobe/studio.js) → [transfer dialog](tools/wardrobe/transfer.js) · [markup](tools/wardrobe/index.html) · [styles](tools/wardrobe/styles.css) → [saved outfits](src/wardrobe/wardrobe.js) | [outfit transfer](tests/wardrobe-closet.test.mjs) |
| Fit a rider and open their outfit in the studio | [journal](src/wardrobe/closet.js) → [studio](tools/wardrobe/studio.js) · [survivor](src/survivor.js) → [helmet](src/cycles/helmet.js) → [clothing](src/wardrobe/live.js) | [studio links](tests/wardrobe-closet.test.mjs) · [poses](tests/animation.test.mjs) · [save and co-op](tests/bike-balance.test.mjs) |
| Save and resume infected movement | [horde](src/horde.js) → [infected-save](src/infected-save.js) → [survivor-save](src/survivor-save.js) → [shared-state](src/shared-state.js) | [motion and migrations](tests/infected-save.test.mjs) · [native export](tests/survivor-save.test.mjs) |
| Revisit a wounded infected | [districts](src/population.js) → [encounters](src/horde.js) → [checkpoints](src/shared-state.js) → [observed health and layer](src/horde-wire.js) → [guest handoff](src/coop-world.js) | [retained sectors](tests/underworld-encounters.test.mjs) · [guard transfer](tests/shared-horde.test.mjs) · [wire contract](tests/frame-contract.test.mjs) · [travel, sleep and export](tests/population.test.mjs) · [absent survivors](tests/shared-state.test.mjs) · [handoff](tests/coop-world.test.mjs) |
| Survive from dusk to dawn | [solar crossings](src/climate.js) → [night watch](src/night-watch.js) → [night arrivals](src/night-population.js) → [hearing](src/infected-perception.js) · [pursuit](src/horde.js) · [guest sightings](src/coop-world.js) | [clock, aggression and sprinting](tests/night-watch.test.mjs) · [districts and sleep](tests/night-population.test.mjs) · [sight and sound](tests/pursuit-cues.test.mjs) |
| Drive through a district at speed | [district population](src/population.js) → [roadside encounters](src/road-population.js) · [passing vehicles](src/road-life.js) → [resident paths](src/floor-path.js) · [collision](src/space.js) | [motion and density](tests/road-population.test.mjs) · [chase conditions](tests/getaway.test.mjs) · [room masks](tests/space-grid.test.mjs) |
| Raid Glenfield Military Area | [New game](src/panels.js) → [arrival](src/encounter-visits.js) → [compound](src/military-site.js) · [field map](src/military-chart.js) · [posts](src/military-roster.js) → [guard uniforms](src/wardrobe/encounters.js) → [damage](src/infected-hit.js) → [cases](src/stock/military.js) · [walkthrough](docs/Play.md) | [entry points](tests/encounter-visits.test.mjs) · [raid](tests/military-zone.test.mjs) · [stock](tests/military-stock.test.mjs) · [injuries](tests/injury.test.mjs) |
| Find and inspect a military Command post | [place list](src/map-controls.js) · [prepared stations](src/map-places.js) → [worker](src/worker.js) → [regional lookup](src/military-search.js) → [street lots](src/tiles.js) · [placement](src/military-plan.js) → [survey](src/inspection.js) | [generated Command](tests/map-places.test.mjs) · [preview, inspect and pin](tests/field-map.test.mjs) · [reply bounds](tests/worker-deadline.test.mjs) |
| Start a Survival encounter in an armed vehicle | [entry picker](src/panels.js) → [Survival visit](src/encounter-visits.js) → [vehicle and formation](src/military-encounters.js) → [guard kit](src/military-horde.js) · [outfits](src/wardrobe/encounters.js) · [pursuit](src/horde.js) | [presence, sight lines and checkpoints](tests/encounter-visits.test.mjs) |
| Face 250 infected at Glenfield in Horde mode | [Horde choices](src/panels.js) → [round entry](src/encounter-visits.js) → [opening formation](src/military-horde.js) → [connected spawning](src/horde.js) → [straggler routes](src/horde-detour.js) → [boarding](src/military-encounters.js) → [remaining count](src/mount-hud.js) → [victory and next round](src/game.js) → [occupied vehicle resupply](src/mounted-weapons.js) | [full rounds and save restoration](tests/encounter-visits.test.mjs) · [stragglers and replacements](tests/horde-stragglers.test.mjs) · [weapons](tests/mounted-weapons.test.mjs) |
| Resupply an MX-4 or Kestrel | [armoury cases](src/military-cases.js) → [vehicle supplies](src/stock/military.js) → [location hints](src/stock/locations.js) · [stock audit](tools/stock-audit.mjs) → [spare rounds](src/field-state.js) · [rearming](src/mounted-weapons.js) | [case manifests](tests/military-stock.test.mjs) · [field supplies](tests/military-zone.test.mjs) · [magazines and racks](tests/mounted-weapons.test.mjs) |
| Find the B-40 vault and return to Command | [run identity](src/sector-stream.js) → [terrain](src/tiles.js) → [wing layouts](src/military-wings.js) → [perimeter and routes](src/military-maze-plan.js) → [walls and guards](src/military-maze.js) · [room fittings](src/military-maze-rooms.js) · [staff and service rooms](src/military-interior.js) → [reserves](src/stock/equipment.js) → [floor plan](src/bunker-plan.js) · [lift route](src/minimap.js) → [lift and objectives](src/military-lift.js) | [room access and loot](tests/military-maze.test.mjs) · [floor controls](tests/bunker-plan.test.mjs) · [lift journey](tests/military-lift.test.mjs) |
| Drive a military vehicle | [vehicle yards and fuel](src/military-convoy.js) · [Signals Command](src/underworld-branch.js) → [fleet](src/military-vehicles.js) → [specifications](src/range.js) → [boarding](src/boarding.js) → [running gear](src/vehicle-surface.js) · [handling](src/driver.js) → [service](src/garage.js) · [controls](docs/Driving.md) | [vehicles and cargo](tests/military-vehicles.test.mjs) · [yards and pumps](tests/military-convoy.test.mjs) · [branch placement](tests/underworld-branch.test.mjs) · [underground driving](tests/underworld-motorpool.test.mjs) |
| Fly a Kestrel from the helipad | [pads](src/military-shelters.js) → [airframes](src/airframes.js) → [aircraft](src/aircraft.js) → [flight and landing](src/rotorcraft.js) → [model](src/kestrel-mesh.js) · [camera and rotors](src/aircraft-view.js) · [instruments](src/aircraft-hud.js) → [map](src/airfield-map.js) | [landing clearance](tests/military-shelters.test.mjs) · [handling](tests/rotorcraft.test.mjs) · [rendering](tests/kestrel-view.test.mjs) · [fixed-wing controls](tests/aircraft.test.mjs) |
| Track infected from the MX-4 or Kestrel | [bindings](src/control-actions.js) · [guide](src/control-guide.js) → [input](src/main.js) · [pointer releases](src/game-pointer.js) → [seat controls](src/mount-controls.js) → [tracking](src/mount-aim.js) → [sight](src/mount-camera.js) · [reticle and instruments](src/mount-hud.js) | [gunner controls](tests/mount-controls.test.mjs) · [pointer](tests/game-pointer.test.mjs) |
| Fire a mounted gun, grenade or rocket | [vehicle state](src/mount-core.js) → [simulation](src/game.js) → [fire, heat and rearming](src/mounted-weapons.js) → [hits and penetration](src/mount-impact.js) · [roof cover](src/military-roofs.js) → [blasts](src/effects.js) · [armour](src/infected-hit.js) | [mounted weapons](tests/mounted-weapons.test.mjs) · [cover and damage](tests/mount-impact.test.mjs) |
| Align guns, pods and tracers | [turret clearance](src/coach/clearance.js) · [body](src/coach/plan.js) → [hardpoints](src/mount-layout.js) → [turret and chin gun](src/mount-view.js) · [rocket pods](src/kestrel-mesh.js) → [carrier](src/vehicles.js) · [helicopter](src/aircraft-view.js) → [shot effects](src/mount-traces.js) · [particle batch](src/plumes.js) | [alignment and clearance](tests/mount-view.test.mjs) · [effects and limits](tests/mount-traces.test.mjs) |
| Resume in an armed vehicle | [saved vehicles](src/survivor-snapshot.js) → [checkpoint checks](src/survivor-save.js) · [shared vehicles](src/shared-state.js) → [ammunition, heat and aim](src/mount-core.js) → [restoration](src/game.js) | [solo checkpoints](tests/mounted-weapons.test.mjs) · [shared checkpoints](tests/mount-wire.test.mjs) |
| Confirm mounted fire on a dedicated server | [input](src/server-actions.js) → [seat and trigger expiry](src/mount-wire.js) → [server tick](tools/simulation.mjs) · [world](tools/world-engine.mjs) → [confirmed effects](src/server-frame.js) → [validation](src/frame-contract.js) · [receipt](src/coop-session.js) | [mounted fire over the network](tests/mount-wire.test.mjs) |
| Share a military base | [server terrain](tools/terrain-worker.mjs) → [seats and disconnection](src/shared-state.js) → [replicated vehicles](src/server-frame.js) → [moving collision](src/space.js) · [other pilots](src/peer-view.js) · [browser claims](src/coop-world.js) | [seats and snapshots](tests/shared-state.test.mjs) · [case claims](tests/coop-world.test.mjs) |
| Start Nightfall at Crowood Place | [New game](src/panels.js) → [visit, shelter and bell](src/encounter-visits.js) → [objectives](src/game.js) · [save](src/survivor-save.js) · [field guide](src/player-help.js) | [survive the bell](tests/encounter-visits.test.mjs) · [instructions](tests/player-help.test.mjs) |
| Count down the last light | [solar clock](src/night-watch.js) → [timer](src/watch-hud.js) · [skyline](src/shell.html) · [style](src/night-watch.css) → [bells](src/audio-cues.js) · [captions](src/captions.js) | [transitions, warnings and key hints](tests/watch-hud.test.mjs) |
| Light a campsite | [craft](src/items.js) → [placement](src/camp-plan.js) → [build and pack](src/survival.js) → [coverage](src/camp-light.js) · [expedition lights](src/coop-lights.js) · [map preview](src/minimap.js) · [lantern](src/watch-lantern.js) → [admission](src/horde.js) · [getaway](src/getaway-chase.js) | [placement and light](tests/camp-light.test.mjs) · [guest coverage](tests/coop-world.test.mjs) · [minimap](tests/minimap.test.mjs) |
| Track sounds and disperse a pack | [sound propagation](src/infected-hearing.js) → [evidence and memory](src/infected-perception.js) → [pack calls and shared routes](src/horde.js) → [underground routes](src/underworld-navigation.js) → [search and idle street checks](src/infected-search.js) · [pack steering](src/infected-steering.js) | [sound paths](tests/infected-hearing.test.mjs) · [impulse arrival](tests/infected-reports.test.mjs) · [engine trails and elevation](tests/infected-engines.test.mjs) · [witnesses](tests/infected-witnesses.test.mjs) · [perception](tests/infected-perception.test.mjs) · [interchange routes](tools/underworld-flow.mjs) · [steering](tests/infected-steering.test.mjs) |
| Turn towards a first sighting or a call | [listen and orient](src/infected-perception.js) → [movement and interruptions](src/horde.js) → [directional glance](src/infected-motion.js) · [resume a turn](src/infected-save.js) | [timing, orientation and group response](tests/infected-perception.test.mjs) · [save validation](tests/infected-save.test.mjs) |
| Trace a sound to its source | [strides and actions](src/action-noise.js) · [vehicles](src/vehicle-noise.js) · [impacts](src/impact-noise.js) → [hearing](src/infected-hearing.js) · [shared world](src/shared-state.js) | [actions](tests/action-noise.test.mjs) · [vehicles and seats](tests/vehicle-noise.test.mjs) · [impacts](tests/impact-noise.test.mjs) |
| Trace a stalled pursuer | [guide](docs/Pursuit.md) → [selected actor](tools/pursuit-trace.mjs) → [gate replay](tools/pursuit-gate.mjs) | [reachability and capture](tests/pursuit-trace.test.mjs) |
| Follow a crowd through a bottleneck | [route](tools/pursuit-route.mjs) → [street pursuit](src/horde.js) · [capsule steps](src/infected-steering.js) · [stairs](src/floor-path.js) | [250 tracked approaches](tests/pursuit-route.test.mjs) |
| Keep companions clear of the camera | [walking formation](src/company.js) → [companion movement](src/partner.js) → [camera line](src/renderer.js) · [clothes](src/wardrobe/live.js) · [visibility fade](src/shaders.js) | [formation and passing](tests/company.test.mjs) · [rendering](tests/render.test.mjs) |
| Follow an attack when a seat changes | [reach and target](src/horde.js) → [companion](src/partner.js) · [guest](src/coop-world.js) · [dedicated](src/shared-state.js) | [crew and crowd](tests/crew-contact.test.mjs) · [seat handoff](tests/shared-horde.test.mjs) |
| Recognise a change in pursuit | [sight and alert](src/horde.js) → [nearby calls](src/pursuit-cues.js) → [sound](src/audio-cues.js) · [captions](src/captions.js) · [co-op](src/coop-world.js) · [dedicated](src/server-frame.js) | [sight, sound and replay](tests/pursuit-cues.test.mjs) |
| Hear simultaneous attacks in a crowd | [attention and flank](src/pursuit-cues.js) → [listener perspective](src/audio-space.js) → [cue synthesis](src/audio-cues.js) · [priority and limits](src/audio-mixer.js) → [subtitles](src/captions.js) | [listening](tests/audio-listener.test.mjs) · [priority](tests/audio-mix.test.mjs) |
| Shape a pursuit | [stride and blend](src/infected-motion.js) → [footwork and reach](src/infected-pursuit.js) · [rest and weight](src/infected-rest.js) → [baker and runtime](src/crowd.js) → [preview](tools/wardrobe/preview.js) | [pursuit](tests/infected-pursuit.test.mjs) · [combat](tests/combat-animation.test.mjs) |
| Dress a spawned zombie | [venues](src/wardrobe/sites.js) → [encounters](src/wardrobe/encounters.js) → [weights](src/wardrobe/distributions.js) → [body](src/infected-identity.js) → [portrait](src/wardrobe/portrait.js) → [live](src/wardrobe/live.js) | [identity](tests/infected-identity.test.mjs) · [portraits](tests/wardrobe-portraits.test.mjs) |
| Recover individual clothing | [worn pieces](src/wardrobe/population.js) · [outerwear](src/wardrobe/live.js) → [inventory keys](src/wardrobe/ratings.js) → [physical slots](src/wardrobe/loadout.js) · [headgear drawings](src/wardrobe/head-art.js) · [fixed trim](src/wardrobe/trim-art.js) · [bags and accessories](src/wardrobe/kit-art.js) → [belongings](src/survival.js) → [pickup](src/transfer-plan.js) → [dyes and prints](src/wardrobe/recovery.js) → [fitting](src/wardrobe/gameplay.js) · [shared storage](src/server-frame.js) | [gear](tests/infected-gear.test.mjs) · [fabric, stacks and saves](tests/recovered-fabric.test.mjs) · [accessories and coverage](tests/worn-layers.test.mjs) · [stack warnings](tests/inventory.test.mjs) · [shared pickups](tests/coop-world.test.mjs) · [large inventories](tests/server-actions.test.mjs) |
| Draw infected outfits | [infected-designs](src/infected-designs.js) → [infected-costumes](src/infected-costumes.js) → [infected-motion](src/infected-motion.js) → [crowd](src/crowd.js) → [fitted shadows and reflections](src/wardrobe/live.js) → [shaders](src/shaders.js) → [wound-view](src/wound-view.js) | [infected-costumes](tests/infected-costumes.test.mjs) · [injured-crowd](tests/injured-crowd.test.mjs) · [fitting workers](tests/wardrobe-assembly.test.mjs) |
| Pack character assets | [characters](tools/characters.mjs) → [character pack](tools/character-pack.mjs) → [pose bank](src/pose-bank.js) → [crowd](src/crowd.js) | [character pack](tests/character-pack.test.mjs) · [models](tests/models.test.mjs) |
| Change an animation | [characters](tools/characters.mjs) → [survivor](src/survivor.js) → [body-motion](src/body-motion.js) → [ground motion](src/ground-motion.js) → [footing](src/footing.js) → [stride](src/stride.js) | [models](tests/models.test.mjs) · [body-motion](tests/body-motion.test.mjs) · [animation](tests/animation.test.mjs) |
| Raise fists from a relaxed stance | [arm swing](src/swing.js) · [glove and belt clearance](src/resting-arm.js) → [weight transfer](src/body-motion.js) → [guard](src/fight-pose.js) | [resting and folded arms](tests/body-motion.test.mjs) · [knuckle contact](tests/combat-grip.test.mjs) |
| Track a wild animal | [habitats](src/habitats.js) → [wildlife](src/wildlife.js) → [observations](src/observations.js) → [wildlife-panel](src/wildlife-panel.js) | [wildlife](tests/wildlife.test.mjs) |
| Resolve vehicle impacts with wildlife | [vehicle-contact](src/vehicle-contact.js) → [wildlife-contact](src/wildlife-contact.js) → [wildlife](src/wildlife.js) → [cattle](src/cattle.js) → [cattle-pose](src/cattle-pose.js) → [wildlife-view](src/wildlife-view.js) | [wildlife-contact](tests/wildlife-contact.test.mjs) · [wildlife](tests/wildlife.test.mjs) |
| Change the weather | [climate](src/climate.js) → [weather](src/weather.js) → [frost](src/frost.js) → [traces](src/traces.js) → [sky](src/sky.js) | [climate](tests/climate.test.mjs) · [climate-cycle](tests/climate-cycle.test.mjs) |
| Recognise a business from the pavement | [buildings](src/buildings.js) → [trade details](src/shopfronts.js) · [structure](src/aat-facades.js) → [entrance](src/door-leaf.js) · [lettering](src/textures.js) · [glass](src/shaders.js) → [renderer](src/renderer.js) | [shopfronts](tests/shopfronts.test.mjs) · [render](tests/render.test.mjs) |
| Keep columns out of view and lights clear of café tables | [glazed walls](src/buildings.js) → [district trim](src/worksite.js) → [camera clearance](src/door-leaf.js) → [renderer](src/renderer.js) · [pendants](src/interior-services.js) | [window orbit and tabletop clearance](tests/shop-clearance.test.mjs) · [light circuits](tests/fixture-lighting.test.mjs) |
| Shelter on a wet shopping street | [storefronts](src/buildings.js) → [shop canopies](src/shop-display.js) → [awning runoff](src/awning.js) · [local lights](src/local-lights.js) → [shop lighting](src/shop-light.js) → [shaders](src/shaders.js) · [rain and halos](src/weather.js) → [renderer](src/renderer.js) | [shopfronts](tests/shop-weather.test.mjs) · [render](tests/render.test.mjs) |
| Show warnings with sound muted | [events](src/audio.js) → [caption rules and direction](src/captions.js) → [HUD](src/shell.html) · [settings](src/panels.js) | [caption coverage and warning direction](tests/captions.test.mjs) |
| Locate a sound | [audio-cues](src/audio-cues.js) → [audio-space](src/audio-space.js) → [audio-mixer](src/audio-mixer.js) → [audio](src/audio.js) | [audio](tests/audio.test.mjs) |
| Hear the road and passing vehicles | [wheel loads](src/road-sound.js) → [engine](src/engine-sound.js) → [listener position](src/audio-space.js) → [voice limits](src/audio-mixer.js) | [road and passenger mix](tests/road-sound.test.mjs) · [interruption and resume](tests/audio-mix.test.mjs) |
| Find and enter parked cars, restore saved kerb spaces | [streets](src/streets.js) → [parking](src/parking.js) → [tiles](src/tiles.js) → [vehicles](src/vehicles.js) → [game](src/game.js) | [city-parking](tests/city-parking.test.mjs) |
| Manage saved vehicles and boats | [Motor Pool](tools/motor-pool/view.js) → [gallery](tools/motor-pool/gallery.js) · [Boat Yard](tools/boat-studio/view.js) → [bookmarks](tools/boat-studio/cards.js) | [offline keyboard checks](tools/play-smoke.mjs) · [boat catalogue](tests/boat-studio.test.mjs) |
| Launch a studio build | [Motor Pool](tools/motor-pool/view.js) · [Boat Yard](tools/boat-studio/library.js) → [fragment](src/studio-links.js) → [launch](src/main.js) · [trip choice](src/motor-panel.js) | [studio links](tests/studio-links.test.mjs) · [boat trial](tests/boat-studio.test.mjs) |
| Build a car from a seed | [Motor Pool](tools/motor-pool/view.js) → [body catalogue](src/coach/catalogue.js) → [dimensions](src/coach/plan.js) → [body builders](src/coach/assembly.js) → [paint and wear](src/coach/shader.js) → [fleet](src/coach/pool.js) | [orders](tests/coach-design.test.mjs) · [mesh checks](tests/coach-geometry.test.mjs) |
| Build a motorbike or bicycle | [Motor Pool](tools/motor-pool/view.js) → [bike styles and codes](src/cycles/catalogue.js) → [dimensions](src/cycles/plan.js) → [bike builder](src/cycles/build.js) → [rider preview](tools/motor-pool/rider.js) → [animated GLB](tools/motor-pool/motion.js) | [bike codes and geometry](tests/cycle-design.test.mjs) · [all detail levels](tests/coach-geometry.test.mjs) |
| Reroll a vehicle and keep its history | [fitted shapes](src/coach/selection.js) → [car proportions](src/coach/proportions.js) → [owner history](src/coach/history.js) → [car details](src/coach/personal.js) · [bike details](src/cycles/personal.js) | [portable orders](tests/coach-design.test.mjs) |
| Lift a fallen bike | [balance](src/cycles/balance.js) → [fall and park](src/cycles/parking.js) → [approach and mount](src/cycles/mount.js) → [hands and boots](src/cycles/lifting.js) → [release the pose](src/body-motion.js) → [studio timeline](tools/motor-pool/lift.js) | [fall, clearance, save and co-op checks](tests/bike-balance.test.mjs) · [rig contacts](tests/animation.test.mjs) |
| Ride and park a bike | [street placement](src/cycles/street.js) → [storage and dismount](src/cycles/access.js) → [boarding](src/cycles/mount.js) → [rider pose](src/cycles/rider.js) → [riding](src/cycles/riding.js) → [road contact](src/cycles/contact.js) → [transmission](src/cycles/transmission.js) | [riding and saves](tests/riding.test.mjs) · [rig contacts](tests/animation.test.mjs) |
| Browse the Motor book | [driver’s record and road tests](src/motor-panel.js) → [bike guide](src/cycles/book.js) · [layout and empty results](src/motor-book.css) | [model and test records](tests/motor-book.test.mjs) · [riding](tests/riding.test.mjs) |
| Drive a Motor Pool build | [studio](tools/motor-pool/studio.js) → [Motor Book](src/motor-panel.js) → [delivery](src/exploration-cars.js) → [vehicle surface](src/vehicle-surface.js) → [boarding](src/boarding.js) → [co-op](src/coop-session.js) | [game and room tests](tests/coach-world.test.mjs) |
| Check driving prompts | [controls](src/control-actions.js) → [driving hints](src/hud.js) · [speed limits](src/chassis.js) → [boot and exit](src/game.js) · [gearbox](src/gearbox.js) → [notices](src/survival.js) | [remapped keys and speeds](tests/key-editor.test.mjs) · [transmission changes](tests/gearbox.test.mjs) |
| Drive a car | [drive-input](src/drive-input.js) → [range](src/range.js) → [tuning](src/tuning.js) → [gearbox](src/gearbox.js) → [chassis](src/chassis.js) → [vehicle-contact](src/vehicle-contact.js) → [vehicles](src/vehicles.js) → [cockpit](src/cockpit.js) → [instruments](src/instruments.js) | [gearbox](tests/gearbox.test.mjs) · [handling](tests/handling.test.mjs) · [vehicle-contact](tests/vehicle-contact.test.mjs) · [cockpit](tests/cockpit.test.mjs) |
| Defend an occupied house | [dwellings](src/raider-sites.js) → [groups](src/raids.js) → [perception](src/raider-senses.js) → [decisions](src/raider-ai.js) → [alerts](src/raid-alert.js) | [approach and retreat](tests/raids.test.mjs) · [stealth](tests/raider-senses.test.mjs) · [warning](tests/raid-alert.test.mjs) |
| Draw out a scout or escape a pursuit | [sound](src/infected-perception.js) → [visitor](src/raid-signals.js) → [patrols and pursuit](src/raider-tactics.js) → [navigation](src/raider-route.js) → [floor grid](src/raider-route-grid.js) → [cover](src/raider-cover.js) → [support](src/raider-support.js) | [guest signals](tests/raider-signals.test.mjs) · [search and return](tests/raider-tactics.test.mjs) · [routes](tests/raider-route.test.mjs) · [cover](tests/raider-cover.test.mjs) |
| Hit and wound a raider | [contact](src/raider-hit.js) → [injuries](src/raider-injury.js) → [save](src/raid-state.js) → [movement](src/raider-motion.js) → [pose](src/raider-pose.js) → [wounds](src/raider-wounds.js) | [hits](tests/raider-hit.test.mjs) · [injuries](tests/raider-injury.test.mjs) · [recovery](tests/raider-condition.test.mjs) · [co-op](tests/raider-relay.test.mjs) |
| Intercept a fleeing driver | [road life](src/road-life.js) → [getaway route](src/getaway-route.js) → [infected pursuit](src/getaway-chase.js) → [driver](src/street-actors.js) → [interception](src/getaway.js) → [boarding](src/game.js) | [getaways](tests/getaway.test.mjs) · [occupants](tests/raider-view.test.mjs) |
| Inspect the shared street simulation | [shared streets](https://github.com/BarneyChambers/Elsewhere/blob/main/src/street-life.js) → [tiles](src/tiles.js) → [road life](src/road-life.js) → [street actors](src/street-actors.js) → [vehicles](src/vehicles.js) | [road life and rush hour](tests/road-life.test.mjs) |
| Finish a walk beyond the road | [route projection](src/navigation.js) → [last approach](src/itinerary.js) → [map](src/map.js) → [path and pin](src/hud.js) | [walk to an off-road pin](tests/itinerary.test.mjs) · [on-screen marker](tests/hud-compass.test.mjs) |
| Leave U1 and return on the correct road | [city surfaces](src/city-levels.js) → [tyre height](src/levels.js) → [Field Map](src/map.js) → [drive request](src/itinerary.js) → [worker](src/worker.js) → [Atlas · route planner](https://github.com/BarneyChambers/Elsewhere/blob/main/src/routing.js) → [guidance](src/navigation.js) → [trip history](src/map-return.js) → [saved route](src/survivor-snapshot.js) | [U1 and the street below](tests/upper-drive.test.mjs) · [return controls](tests/field-map.test.mjs) · [road pace](tests/road-pace.test.mjs) |
| Follow a sharp turn while driving | [approach heading](src/game.js) → [turn and recovery](src/navigation.js) → [map cue](src/map.js) | [Marham Road and signed slips](tests/roadbook.test.mjs) · [roundabout lanes](tests/terminal-roundabout.test.mjs) |
| Check road access on both levels | [directed streets](https://github.com/BarneyChambers/Elsewhere/blob/main/src/path.js) → [deck clearance](src/road-clearance.js) → [loaded space](src/space.js) | [read the LINK exchange and survey both ramps](tests/world-depth-link-access.test.mjs) |
| Follow a route or inspect a railway switch | [atlas topology](https://github.com/BarneyChambers/Elsewhere/blob/main/src/topology.js) → [map records](src/tiles.js) → [turnouts](src/sites.js) → [verge placement](src/streetlights.js) → [inspector](src/inspection.js) | [paired geography](tests/world.test.mjs) · [physical signs](tests/streetlights.test.mjs) |
| Match vehicle lanes to traffic signals | [shared rules](https://github.com/BarneyChambers/Elsewhere/blob/main/src/traffic-rules.js) → [signals](src/signals.js) → [sites](src/sites.js) → [shaders](src/shaders.js) | [signals](tests/signals.test.mjs) |
| Match road width, surface and grip | [street-lots](src/street-lots.js) → [road-profile](src/road-profile.js) → [geo](src/geo.js) → [road margins](src/road-edge.js) → [ground](src/ground.js) → [road-grip](src/road-grip.js) → [chassis](src/chassis.js) | [road-profile](tests/road-profile.test.mjs) · [edge continuity](tests/road-edge.test.mjs) · [road-grip](tests/road-grip.test.mjs) · [twelve centres](tools/street-edges.mjs) |
| Shape ground-level motorway crossings and adjacent streets | [Atlas · topology](https://github.com/BarneyChambers/Elsewhere/blob/main/src/topology.js) → [street-lots](src/street-lots.js) → [junctions](src/junctions.js) → [streets](src/streets.js) → [roadside](src/roadside.js) → [ground](src/ground.js) → [aerial](src/aerial.js) | [junctions](tests/junctions.test.mjs) · [street-lots](tests/street-lots.test.mjs) · [road-profile](tests/road-profile.test.mjs) · [river crossings](tests/river-crossing.test.mjs) |
| Keep telegraph poles out of doorways | [doors](src/buildings.js) → [street furniture](src/streets.js) → [collision](src/space.js) | [door and pole clearance](tests/streetlights.test.mjs) |
| Follow snow and paving along a kerb | [town pavements](src/street-lots.js) → [shop approaches](src/shop-aprons.js) · [domestic terraces](src/home-courts.js) → [edge profile](src/road-edge.js) → [kerb stones](src/roadside.js) · [street planting](src/streets.js) → [tree bases](src/flora.js) → [shared boundary shade and paving coverage](src/ground.js) → [terrain shading](src/shaders.js) | [road margins and sector joins](tests/road-edge.test.mjs) · [trees](tests/road-trees.test.mjs) · [rendering](tests/render.test.mjs) |
| Route and drive an urban roundabout | [urban junction survey](https://github.com/BarneyChambers/Elsewhere/blob/main/src/town-circles.js) → [kerb geometry](https://github.com/BarneyChambers/Elsewhere/blob/main/src/circle-layout.js) → [streets and crossings](https://github.com/BarneyChambers/Elsewhere/blob/main/src/circle-streets.js) → [island, signs and markings](src/urban-roundabout.js) → [tyre contact](src/road-grip.js) | [walk and drive](tests/urban-roundabout.test.mjs) |
| Shape street junctions | [tiles](src/tiles.js) → [junctions and shared approaches](src/junctions.js) → [ramp landings](src/junction-ramps.js) → [ground](src/ground.js) → [roadside](src/roadside.js) · [signals](src/signals.js) → [road-grip](src/road-grip.js) | [junctions](tests/junctions.test.mjs) · [signals](tests/signals.test.mjs) · [city parking](tests/city-parking.test.mjs) |
| Time the Meridian circuit | [Atlas · Meridian](https://github.com/BarneyChambers/Elsewhere/blob/main/src/meridian.js) → [tiles](src/tiles.js) → [coast-run](src/coast-run.js) → [road-tests](src/road-tests.js) → [dash](src/hud.js) → [motor-panel](src/motor-panel.js) | [coast-run](tests/coast-run.test.mjs) · [isles](tests/isles.test.mjs) |
| Compare stock speeds and acceleration | [handling-run](src/handling-run.js) → [road-ratings tool](tools/road-ratings.mjs) → [road-ratings](src/road-ratings.js) → [motor-panel](src/motor-panel.js) → [instruments](src/instruments.js) | [motor-book](tests/motor-book.test.mjs) · [gearbox](tests/gearbox.test.mjs) · [cockpit](tests/cockpit.test.mjs) |
| Check town road ends across sectors | [Atlas · fringe](https://github.com/BarneyChambers/Elsewhere/blob/main/src/fringe.js) → [street-lots](src/street-lots.js) → [tiles](src/tiles.js) → [space](src/space.js) → [road-grip](src/road-grip.js) | [Atlas · town-fringe](https://github.com/BarneyChambers/Elsewhere/blob/main/tests/town-fringe.test.js) · [roadbed](tests/roadbed.test.mjs) |
| Measure fuel use and range | [range](src/range.js) → [petrol](src/petrol.js) → [chassis](src/chassis.js) → [motor-dash](src/motor-dash.js) → [motor-panel](src/motor-panel.js) | [petrol](tests/petrol.test.mjs) · [chassis](tests/chassis.test.mjs) |
| Place highway fuel stops and motels | [street-lots](src/street-lots.js) → [highway-stops](src/highway-stops.js) → [forecourt](src/forecourt.js) → [interior](src/interior.js) → [game](src/game.js) | [highway-stops](tests/highway-stops.test.mjs) · [roadside-service](tests/roadside-service.test.mjs) |
| Check a boarding route | [Atlas · gate clearance](https://github.com/BarneyChambers/Elsewhere/blob/main/src/boarding.js) → [airport plan](src/airfield-plan.js) → [bridge](src/airfield.js) → [ground transfer](src/airfield-paint.js) → [map](src/airfield-map.js) | [airfields](tests/airfields.test.mjs) · [Atlas · boarding](https://github.com/BarneyChambers/Elsewhere/blob/main/tests/boarding.test.js) |
| Swap boats in the Boat Yard | [Journal](src/boats/book.js) · [layout](src/boats/book.css) → [selected row](src/boats/preview.js) → [clearance and crew checks](src/boats/launch.js) | [swap advice](tests/boat-book.test.mjs) · [list position](tests/boat-preview.test.mjs) · [trial berth](tests/boat-launch.test.mjs) |
| Mark a public pier from the Boat Yard | [Nearby boats and pier](src/boats/locations.js) → [pier survey](src/boats/landing.js) → [Boat Yard](src/boats/book.js) → [named waypoint](src/map-return.js) → [Field Map](src/map.js) → [step ashore](src/itinerary.js) | [dry return](tests/coast-landing.test.mjs) · [river mouth](tests/coast-channel.test.mjs) |
| Approach a berth under harbour speed | [Controls and HUD](src/boats/controls.js) → [helm motion](src/boats/motion.js) → [contact advice](src/boats/gameplay.js) · [prediction](src/boats/replay.js) → [release](src/boats/berths.js) | [helm hints](tests/boat-controls.test.mjs) · [Claymoor contacts](tests/boat-launch.test.mjs) |
| Brake with a seated crew | [Hull velocity](src/boats/gameplay.js) → [survivor](src/survivor.js) → [ground contact](src/body-motion.js) → [pilot and passenger](src/boats/seating.js) | [seated stops and restarts](tests/boat-view.test.mjs) |
| Sail a generated boat | [Charted sites](https://github.com/BarneyChambers/Elsewhere/blob/main/src/boat-sites.js) → [berth](src/boat-sites.js) → [order](src/boats/catalogue.js) → [hull plan](src/boats/plan.js) → [water](src/boat-water.js) → [motion](src/boats/motion.js) | [clearance](tests/boat-water.test.mjs) · [transferred depths and submerged floors](tests/water-columns.test.mjs) · [driving](tests/boat-motion.test.mjs) |
| Plan a flight | [Atlas · aviation](https://github.com/BarneyChambers/Elsewhere/blob/main/src/aviation.js) → [airfield-plan](src/airfield-plan.js) → [airfield](src/airfield.js) → [aircraft](src/aircraft.js) → [flight-survey](src/flight-survey.js) | [airfields](tests/airfields.test.mjs) · [aircraft](tests/aircraft.test.mjs) · [flight-survey](tests/flight-survey.test.mjs) |
| Compare a fixed flyover with its photograph | [camera](assets/formations/visits.json) → [field guide](tools/formation-guide.mjs) → [horizon depth, sand and snow shading](src/shaders.js) → [flight and exported photos](tools/visual-review.mjs) | [Yardang ridge contrast](tests/aerial.test.mjs) · [regional comparison](tools/visual-metrics.mjs) · [shift and loss fixtures](tests/visual-metrics.test.mjs) |
| Reproduce a procedural scene | [local capture](src/scene-tools.js) → [report](src/scene-report.js) → [validation](tools/scene-validation.mjs) → [replay](tools/scene-replay.mjs) → [layers](tools/scene-layers.mjs) → [inspector](tools/scene-inspector.mjs) | [regression checks](tests/scene-report.test.mjs) · [packaged walkthrough](tools/scene-smoke.mjs) |
| Adapt rendering without hiding targets or cover | [frame timing](src/frame-times.js) → [selected preset](src/display-options.js) → [view](src/renderer.js) · [scenery](src/scenery.js) · [vehicles](src/vehicles.js) · [infected](src/crowd.js) · [peer cues](src/peer-view.js) | [draw range](tests/render.test.mjs) · [doors](tests/sector-transforms.test.mjs) · [street props](tests/scenery.test.mjs) · [vehicles](tests/peer-view.test.mjs) · [target poses](tests/injured-crowd.test.mjs) · [warning sounds](tests/peer-crowd.test.mjs) |
| Diagnose frame time | [benchmark-camera](src/benchmark-camera.js) → [frame-times](src/frame-times.js) → [performance trace](src/performance-trace.js) · [raw trial record](src/world-depth/review/trial.js) → [GPU sample](src/gpu-probe.js) → [sector-stream](src/sector-stream.js) → [panorama bounds](src/mesh.js) → [sector-culling](src/sector-culling.js) → [renderer](src/renderer.js) | [view and mirror cuts](tests/sector-culling.test.mjs) · [frame-times](tests/frame-times.test.mjs) · [trace](tests/performance-trace.test.mjs) · [detail-stream](tests/detail-stream.test.mjs) · [sector-stream](tests/sector-stream.test.mjs) · [terrain wait](tests/terrain-wait.test.mjs) |
| Sit in a furnished flat | [floor materials](src/inlaid-floors.js) → [contact shadows](src/room-style.js) → [interior](src/interior.js) · [seating](src/seating.js) → [camera](src/renderer.js) | [material boundaries](tests/floor-finishes.test.mjs) · [indoor actions](tests/indoor-actions.test.mjs) |
| Walk through a clinic | [places](src/places.js) → [floor-plans](src/floor-plans.js) → [interior](src/interior.js) → [workplace-plan](src/workplace-plan.js) → [medical-plan](src/medical-plan.js) → [medical-fittings](src/medical-fittings.js) → [benchmark-camera](src/benchmark-camera.js) | [workplaces](tests/workplaces.test.mjs) · [workplace views](tests/workplace-views.test.mjs) |
| Stock a supermarket | [shop routing](src/shop-plan.js) → [checkout lanes and aisles](src/supermarket-plan.js) → [searchable fixtures](src/interior.js) → [stock displays](src/supermarket-fittings.js) · [conveyors](src/venues/market-fixtures.js) | [floor coverage and looting](tests/supermarket.test.mjs) · [street venues](tests/venue-shops.test.mjs) |
| Time driving, flight and horde simulation | [update-timings](tools/update-timings.mjs) → [fixture](tests/fixture.mjs) → [game](src/game.js) → [chassis](src/chassis.js) → [aircraft](src/aircraft.js) → [horde](src/horde.js) | [chassis](tests/chassis.test.mjs) · [aircraft](tests/aircraft.test.mjs) · [horde](tests/horde.test.mjs) |
| Rebuild the developer map | [Atlas · codemap](https://github.com/BarneyChambers/Elsewhere/blob/main/tools/codemap.mjs) → [graph](tools/codemap/graph.mjs) → [codemap](tools/codemap.mjs) → [map](tools/codemap/map.js) | [Atlas · codemap](https://github.com/BarneyChambers/Elsewhere/blob/main/tests/codemap.test.js) · [codemap](tests/codemap.test.mjs) |
| Living off the land | [Atlas · field survey](https://github.com/BarneyChambers/Elsewhere/blob/main/app/field-survey.js) → [sectors](src/tiles.js) → [fieldwork](src/fieldwork.js) → [garden props](src/garden-props.js) | [Atlas · field survey](https://github.com/BarneyChambers/Elsewhere/blob/main/tests/field-survey.test.js) · [fieldwork](tests/fieldwork.test.mjs) |
| Survival settings and household supplies | [settings](src/world-rules.js) → [household](src/household.js) → [survival](src/survival.js) → [field log](src/field-log.js) | [household](tests/household.test.mjs) · [field log](tests/field-log.test.mjs) |
| Select an interaction in a crowd | [camera ray](src/targeting.js) → [reachable choices](src/interaction-choice.js) → [prompt](src/hud.js) → [local action](src/game.js) → [dedicated action](src/server-actions.js) | [target selection](tests/targeting.test.mjs) · [reach and transfer](tests/interaction-contact.test.mjs) · [camp reach](tests/camp-contact.test.mjs) |
| Check a level or a health warning | [skill effects](src/skills.js) → [survival](src/survival.js) → [condition rules](src/condition-guide.js) → [journal](src/wellbeing-panel.js) → [risky provisions](src/inventory.js) | [all eight skills](tests/skills.test.mjs) · [conditions](tests/condition-guide.test.mjs) |
| Keep both field note confirmation choices readable at large text sizes | [field log](src/field-log.js) → [paired controls](src/ui.css) | [field note confirmation](tests/field-log.test.mjs) |
| Keep journal tabs steady, jump to Training and return to a wildlife plate | [frame](src/ui.css) → [sections](src/panels.js) → [scroll and focus](src/panel-focus.js) · [training](src/wellbeing-panel.js) → [shortcut](src/main.js) · [plate selection](src/wildlife-panel.js) | [journal views](tests/browser-actions.test.mjs) · [focus](tests/panel-focus.test.mjs) |
| Treat a wound or check a circuit result | [shortcuts](src/action-bar.js) → [supplies](src/survival.js) · [personal actions](src/wellbeing.js) → [journal receipts](src/wellbeing-panel.js) · [cloth wrap availability](src/craft-plan.js) → [tabs](src/panels.js) · [focus and feedback](src/main.js) · [layout](src/ui.css) | [repeat shortcuts](tests/action-bar.test.mjs) · [treatment and exercise](tests/wellbeing.test.mjs) · [fever](tests/condition-guide.test.mjs) |
| Choose treatment and preview recovery | [current effects](src/care.js) → [previews](src/recovery-panel.js) · [journal](src/wellbeing-panel.js) · [pack](src/inventory.js) · [search](src/stock/guide.js) → [commands](src/wellbeing.js) | [recovery](tests/recovery-panel.test.mjs) · [care](tests/care.test.mjs) |
| Stock first aid and treat injuries | [gear and effects](src/care.js) → [supplies](src/survival.js) · [belt](src/action-bar.js) · [journal](src/wellbeing-panel.js) · [drawings](src/item-art/care.js) | [care](tests/care.test.mjs) · [targeting](tests/wellbeing.test.mjs) |
| Keep fresh portions separate | [expiry batches](src/food/freshness.js) → [pack and transfers](src/survival.js) · [cooling](src/household.js) · [two-player receipts](src/coop-world.js) | [freshness](tests/freshness.test.mjs) · [two-player world](tests/coop-world.test.mjs) |
| Choose what to cook next | [cooking choices](src/food/cookbook.js) → [crafting](src/recipe-panel.js) · [condition](src/wellbeing-panel.js) | [cookbook](tests/cookbook.test.mjs) |
| Trace food groups through prepared ingredients | [meals](src/food/nutrition.js) → [recovery](src/wellbeing.js) · [nutrition labels](src/recipe-panel.js) | [nutrition](tests/nutrition.test.mjs) |
| Survivor skills and recovery | [wellbeing](src/wellbeing.js) → [journal](src/wellbeing-panel.js) → [survivor saves](src/survivor-save.js) | [wellbeing](tests/wellbeing.test.mjs) |
| Maintain homes and camp shelters | [shelter watch](src/shelter-care.js) → [ageing](src/facade-age.js) → [room geometry](src/interior.js) → [renderer](src/renderer.js) | [shelter care](tests/shelter-care.test.mjs) |
| Raise pasture families | [livestock](src/livestock.js) → [feed dates](src/food/freshness.js) → [husbandry](src/husbandry.js) → [wildlife](src/wildlife.js) | [families](tests/husbandry.test.mjs) |
| Recover cloth from a spare | [offcuts](src/wardrobe/offcuts.js) → [pocket lots](src/wardrobe/pocket-lots.js) · [exchange](src/wardrobe/unpick.js) · [preview](src/wardrobe/unpick-panel.js) | [unpick](tests/unpick.test.mjs) |
| Make clothing by hand or at a machine | [patterns and tables](src/wardrobe/pattern-book.js) → [stations](src/craft-plan.js) · [recipe book](src/recipe-panel.js) | [sewing](tests/sewing.test.mjs) |
| Add a sewing material | [notions and recipes](src/wardrobe/notions.js) · [pack illustrations](src/item-art/notions.js) · [physical supplies](src/item-models/notions.js) → [shop stock](src/stock/merchants.js) | [sewing materials](tests/notions.test.mjs) |
| Make a clothing dye or transfer | [pigments and patterns](src/wardrobe/dyestuff.js) · [labels](src/item-art/dyestuff.js) · [bottles and sheets](src/item-models/dyestuff.js) → [tailor stock](src/stock/specialties.js) | [dye supplies](tests/dyestuff.test.mjs) |
| Trace a recovered fabric through rain, washing and repair | [textile properties](src/wardrobe/textiles.js) · [insulation](src/wardrobe/ratings.js) → [garment care](src/garment-care.js) · [climate](src/climate.js) | [recovered textiles](tests/textiles.test.mjs) |
| Care for outdoor clothing | [garments](src/garment-care.js) → [exposure](src/climate.js) → [movement](src/pace.js) | [clothing care](tests/garment-care.test.mjs) |
| Follow crafting ingredients and restore the selected recipe after making a batch | [catalogue and history](src/recipe-panel.js) → [craft controls](src/main.js) · [station labels](src/inventory.css) | [craft plans and navigation](tests/craft-plan.test.mjs) |
| Learn and use local trades | [Atlas · field survey](https://github.com/BarneyChambers/Elsewhere/blob/main/app/field-survey.js) → [trade lessons](src/trade-school.js) → [supplies](src/trade-goods.js) → [recipes](src/recipe-panel.js) → [window repair](src/window-repair.js) → [glazing](src/glazing.js) | [trades](tests/trade-school.test.mjs) |
| Edit trail drafts, check JSON and show the check-in radius | [editor and progress](src/trail-library.js) → [journal](src/panels.js) → [preview feedback](src/main.js) · [validation styling](src/ui.css) | [trail drafts](tests/trail-library.test.mjs) |
| Exchange trails and craft add-ons | [Atlas · trail format](https://github.com/BarneyChambers/Elsewhere/blob/main/app/trail-pack.js) → [pack library](src/trail-library.js) → [supplies](src/items.js) → [journal](src/panels.js) | [Atlas · trail editor](https://github.com/BarneyChambers/Elsewhere/blob/main/tests/trail-pack.test.js) · [packs](tests/trail-library.test.mjs) |
| Travel with a second player | [expedition link](src/expedition-link.js) → [teams](src/expedition.js) · [survivor look](src/wardrobe/identity.js) → [game loop](src/main.js) → [renderer](src/renderer.js) | [expeditions](tests/expedition.test.mjs) |
| Balance the full CI test suite | [CI workflow](.github/workflows/atlas-parity.yml) → [game job](.github/actions/game-tests/action.yml) → [file allocation](tools/test-shards.mjs) → [ordered execution](tools/ci-tests.mjs) → [JUnit checks](tools/test-reports.py) → [timing estimates](tools/test-weights.json) | [Test discovery and assignment](tests/test-shards.test.mjs) |
| Batch related game changes | [Batch guide](docs/Batching.md) → [preview, create and check](tools/prepare-batch.mjs) → [atlas reports](tools/atlas-results.mjs) | [Temporary repositories](tests/prepare-batch.test.mjs) · [report checks](tests/atlas-results.test.mjs) |
| Verify both releases | [Atlas · pair](https://github.com/BarneyChambers/Elsewhere/blob/main/tools/pair.mjs) → [check-atlas](tools/check-atlas.mjs) → [pin](tools/pin.mjs) → [build](tools/build.mjs) → [offline pack](tools/offline-pack.mjs) → [Atlas · publish-pair](https://github.com/BarneyChambers/Elsewhere/blob/main/tools/publish-pair.mjs) | [Atlas · pair](https://github.com/BarneyChambers/Elsewhere/blob/main/tests/pair.test.js) · [world](tests/world.test.mjs) |

## Build and verify

Twelve shards check the pinned atlas. The [report lookup](tools/atlas-results.mjs) can reuse all twelve from one successful main push with identical atlas, workflow, toolchain and runner inputs. The [workflow](.github/workflows/atlas-parity.yml) always checks the current pin and game compatibility. The twelve atlas runners and four production runners each run one of the sixteen game shards. Two independent survey jobs replay eight parts, which the survey job verifies and combines. Each fresh shard reports its own JUnit results. A reused shard links back to the original run. The final workflow check requires all shards, the survey, production checks and both package comparisons. Local `--focus` selection uses direct file references and the routes above.

1. Use `git submodule update --init --recursive` in a fresh checkout, `pnpm install --frozen-lockfile` and `pnpm atlas:check`. Follow the [paired instructions](AGENTS.md) for an existing working pair. Never update this checkout to an arbitrary generator revision.
2. Make geography changes in the independent atlas checkout. Build and test it, commit its generator identity and run `node tools/pair.mjs --stage` there. Check the staged gitlink here. The [build guard](tools/pin.mjs) accepts a clean submodule at that candidate.
3. Keep [this map](CODEMAP.md) and [its partner](https://github.com/BarneyChambers/Elsewhere/blob/main/CODEMAP.md) current. Add a new code link under one heading in **File guide** and stage the path. Run `pnpm codemap:check` to check coverage and cross-links. `pnpm codemap` also builds the searchable file. Binary assets can inherit their folder.
4. Run `pnpm guide` for both applications and the field guide. Use explicit `pnpm test` paths for the affected features. CI owns full lint and test coverage. Commit the pin with its adapters, check `pnpm atlas:check` and rebuild the code map to point to the committed lines.
5. In the independent atlas checkout, `node tools/publish-pair.mjs` rehearses the default branches. With authorisation, add `--push`. Check `node tools/pair.mjs --remote` there and `pnpm atlas:check --remote` here. The game uses a single pinned world for both the worker and embedded viewer.

## File guide

Each file has one home below. A link to a folder includes its supporting files. Open the offline code map to search individual paths, definitions and test names.

































































































































































































































### World depth A-PACK.B03

Game rules and checks for A-PACK.B03.

- **Tools** [present](tools/world-depth/pack/client/present.js)
### World depth A-TRIP.B04

Game rules and checks for A-TRIP.B04.

- **Source** [intent](src/world-depth/trip/client/intent.js)
### World depth A-STREAM.B12

Game rules and checks for A-STREAM.B12.

- **Source** [fallback](src/world-depth/stream/client/fallback.js)
### World depth A-STREAM.B09

Game rules and checks for A-STREAM.B09.

- **Source** [release](src/world-depth/stream/client/release.js)
### World depth A-STREAM.B10

Game rules and checks for A-STREAM.B10.

- **Source** [focus](src/world-depth/stream/client/focus.js)
### World depth A-STREAM.B06

Game rules and checks for A-STREAM.B06.

- **Source** [sync](src/world-depth/stream/client/sync.js)
### World depth A-STREAM.B07

Game rules and checks for A-STREAM.B07.

- **Source** [secondary](src/world-depth/stream/client/secondary.js)
### World depth A-STREAM.B03

Game rules and checks for A-STREAM.B03.

- **Source** [present](src/world-depth/stream/client/present.js)
### World depth A-STREAM.B04

Game rules and checks for A-STREAM.B04.

- **Source** [intent](src/world-depth/stream/client/intent.js)
### World depth A-HOST.B12

Game rules and checks for A-HOST.B12.

- **Source** [fallback](src/world-depth/host/client/fallback.js)
### World depth A-HOST.A16

Game rules and checks for A-HOST.A16.

- **Source** [diagnostics](src/world-depth/host/owner/diagnostics.js)
### World depth A-LAB.A12

Game rules and checks for A-LAB.A12.

- **Tools** [overlap](tools/world-depth/lab/owner/overlap.js)
### World depth A-HOST.A15

Game rules and checks for A-HOST.A15.

- **Source** [range](src/world-depth/host/owner/range.js)
### World depth A-LAB.A09

Game rules and checks for A-LAB.A09.

- **Tools** [resume](tools/world-depth/lab/owner/resume.js)
### World depth A-SCENE.K02

Game rules and checks for A-SCENE.K02.

- **Source** [examples](src/world-depth/scene/examples.json)
- **Tests** [world depth scene contract.test](tests/world-depth-scene-contract.test.mjs)
### World depth A-TRIP.B09

Game rules and checks for A-TRIP.B09.

- **Source** [release](src/world-depth/trip/client/release.js)
### World depth A-TRIP.B06

Game rules and checks for A-TRIP.B06.

- **Source** [sync](src/world-depth/trip/client/sync.js)
### World depth A-TRIP.B03

Game rules and checks for A-TRIP.B03.

- **Source** [present](src/world-depth/trip/client/present.js)
### World depth A-INPUT.B06

Game rules and checks for A-INPUT.B06.

- **Source** [sync](src/world-depth/input/client/sync.js)
### World depth A-TRIP.A11

Game rules and checks for A-TRIP.A11.

- **Source** [allocation](src/world-depth/trip/owner/allocation.js)
### World depth A-SCENE.K01

Game rules and checks for A-SCENE.K01.

- **Source** [contract](src/world-depth/scene/contract.js)
### World depth A-TRIP.A08

Game rules and checks for A-TRIP.A08.

- **Source** [limits](src/world-depth/trip/owner/limits.js)
### World depth A-LAB.A11

Game rules and checks for A-LAB.A11.

- **Tools** [allocation](tools/world-depth/lab/owner/allocation.js)
### World depth A-SAVE.A17

Game rules and checks for A-SAVE.A17.

- **Source** [invalidate](src/world-depth/save/owner/invalidate.js)
### World depth A-HOST.A14

Game rules and checks for A-HOST.A14.

- **Source** [repair](src/world-depth/host/owner/repair.js)
### World depth A-TRIP.A10

Game rules and checks for A-TRIP.A10.

- **Source** [events](src/world-depth/trip/owner/events.js)
### World depth A-LAB.A10

Game rules and checks for A-LAB.A10.

- **Tools** [events](tools/world-depth/lab/owner/events.js)
### World depth A-LAB.A08

Game rules and checks for A-LAB.A08.

- **Tools** [limits](tools/world-depth/lab/owner/limits.js)
### World depth A-LAB.A07

Game rules and checks for A-LAB.A07.

- **Tools** [order](tools/world-depth/lab/owner/order.js)
### World depth A-STREAM.A13

Game rules and checks for A-STREAM.A13.

- **Source** [migrate](src/world-depth/stream/owner/migrate.js)
### World depth A-STREAM.A12

Game rules and checks for A-STREAM.A12.

- **Source** [overlap](src/world-depth/stream/owner/overlap.js)
### World depth A-SAVE.B14

Game rules and checks for A-SAVE.B14.

- **Source** [order](src/world-depth/save/client/order.js)
### World depth A-STREAM.A10

Game rules and checks for A-STREAM.A10.

- **Source** [events](src/world-depth/stream/owner/events.js)
### World depth A-STREAM.A09

Game rules and checks for A-STREAM.A09.

- **Source** [resume](src/world-depth/stream/owner/resume.js)
### World depth A-STREAM.A08

Game rules and checks for A-STREAM.A08.

- **Source** [limits](src/world-depth/stream/owner/limits.js) · [bounded sector reads](src/world-depth/stream/owner/allocation.js)
- **Tests** [shared sector records and release ledger](tests/world-depth-stream-allocation.test.mjs) · [A11 replay](evidence/A/A-STREAM.A11/vector.json)
### World depth A-SAVE.B15

Game rules and checks for A-SAVE.B15.

- **Source** [history](src/world-depth/save/client/history.js)
### World depth A-ARC.B12

Game rules and checks for A-ARC.B12.

- **Source** [fallback](src/world-depth/arc/client/fallback.js)
### Journey admission and settlement

Check the host observation and every competing itinerary before ranking a trip. Saved commands retain their original receipts.

- **Source** [Eligible offers](src/world-depth/trip/owner/eligible.js)
- **Tests** [Journey owner](tests/world-depth-trip-owner.test.mjs) · [Neighbouring world](evidence/A/A-TRIP.A03/vector.json)

### World depth A-TRIP.A07

Game rules and checks for A-TRIP.A07.

- **Source** [order](src/world-depth/trip/owner/order.js)
### World depth A-TRIP.A05

Game rules and checks for A-TRIP.A05.

- **Source** [refuse](src/world-depth/trip/owner/refuse.js)
### World depth A-TRIP.A04

Game rules and checks for A-TRIP.A04.

- **Source** [evaluate](src/world-depth/trip/owner/evaluate.js)
### World depth A-TRIP.A02

Game rules and checks for A-TRIP.A02.

- **Source** [read](src/world-depth/trip/owner/read.js)
### World depth A-STREAM.A07

Game rules and checks for A-STREAM.A07.

- **Source** [order](src/world-depth/stream/owner/order.js)
### World depth A-STREAM.A06

Game rules and checks for A-STREAM.A06.

- **Source** [commit](src/world-depth/stream/owner/commit.js)
### World depth A-STREAM.A05

Game rules and checks for A-STREAM.A05.

- **Source** [refuse](src/world-depth/stream/owner/refuse.js)
### World depth A-STREAM.A03

Game rules and checks for A-STREAM.A03.

- **Source** [eligible](src/world-depth/stream/owner/eligible.js)
### World depth A-STREAM.A04

Game rules and checks for A-STREAM.A04.

- **Source** [evaluate](src/world-depth/stream/owner/evaluate.js)
### World depth A-STREAM.A02

Game rules and checks for A-STREAM.A02.

- **Source** [read](src/world-depth/stream/owner/read.js)
### World depth A-ARC.A13

Game rules and checks for A-ARC.A13.

- **Source** [migrate](src/world-depth/arc/owner/migrate.js)

### World depth A-CASH.A11

Game rules and checks for A-CASH.A11.

- **Source** [allocation](src/world-depth/cash/owner/allocation.js)

### World depth A-HOST.B11

Game rules and checks for A-HOST.B11.

- **Source** [progress](src/world-depth/host/client/progress.js)

### World depth A-HOST.B08

Game rules and checks for A-HOST.B08.

- **Source** [visibility](src/world-depth/host/client/visibility.js)

### World depth A-REG.B03

Game rules and checks for A-REG.B03.

- **Source** [present](src/world-depth/reg/client/present.js)

### World depth A-HOST.B05

Game rules and checks for A-HOST.B05.

- **Source** [unavailable](src/world-depth/host/client/unavailable.js)

### World depth A-ARC.B11

Game rules and checks for A-ARC.B11.

- **Source** [progress](src/world-depth/arc/client/progress.js)

### World depth A-ARC.B10

Game rules and checks for A-ARC.B10.

- **Source** [focus](src/world-depth/arc/client/focus.js)

### World depth A-SAVE.A14

Game rules and checks for A-SAVE.A14.

- **Source** [repair](src/world-depth/save/owner/repair.js)

### World depth A-SAVE.A12

Game rules and checks for A-SAVE.A12.

- **Source** [overlap](src/world-depth/save/owner/overlap.js)

### World depth A-SAVE.A13

A local journal import verifies the archived decision writer, retains the original two copies and reopens the saved migration log. A missing or ambiguous format goes back to its original reader. The [private store](tools/world-store.mjs) can match both native survivors with [accepted crew saves](src/room-ledger.js) without replaying an action or exposing the records to the room.

- **Source** [journal copy](src/journal-copy.js)
- **Tests** [journal and room recovery](tests/journal-room.test.mjs)
- **Tests** [fresh profile reader](tests/fixtures/save-boundaries/journal/reopen-room.mjs)
- **Source** [migrate](src/world-depth/save/owner/migrate.js)
- **Tests** [evaluate](tests/fixtures/save-boundaries/journal/evaluate.js)
- **Tests** [order](tests/fixtures/save-boundaries/journal/order.js)
- **Tests** [recovery](tests/fixtures/save-boundaries/journal/recovery.mjs)

### World depth A-REG.A07

Walk all district approaches again after a plot exclusion or entrance obstruction. Return to the original site and check the preserved proposal.

- **Tests** [region order preserved](tests/fixtures/region-order-preserved.json)
- **Tests** [region order walk.test](tests/region-order-walk.test.mjs)

### World depth A-LAB.A03

Game rules and checks for A-LAB.A03.

- **Tools** [eligible](tools/world-depth/lab/owner/eligible.js)

### World depth A-HOST.A12

Game rules and checks for A-HOST.A12.

- **Source** [overlap](src/world-depth/host/owner/overlap.js)

### World depth A-HOST.A11

Game rules and checks for A-HOST.A11.

- **Source** [allocation](src/world-depth/host/owner/allocation.js)

### World depth A-ARC.A12

Game rules and checks for A-ARC.A12.

- **Source** [overlap](src/world-depth/arc/owner/overlap.js)

### World depth A-TRIP.K02

Game rules and checks for A-TRIP.K02.

- **Source** [examples](src/world-depth/trip/examples.json)
- **Tests** [world depth trip contract.test](tests/world-depth-trip-contract.test.mjs)

### World depth A-SAVE.B08

Game rules and checks for A-SAVE.B08.

- **Source** [visibility](src/world-depth/save/client/visibility.js)

### World depth A-SAVE.B11 and B12

Read the current save after late host replies and profile changes. Keep the published checkpoint separate from the request receipt in both report sizes.

- **Source** [reply status](src/world-depth/save/client/progress.js) · [report budget](src/world-depth/save/client/fallback.js)

### World depth A-LAB.A02

Game rules and checks for A-LAB.A02.

- **Tools** [read](tools/world-depth/lab/owner/read.js)

### World depth A-HOST.B10

Game rules and checks for A-HOST.B10.

- **Source** [focus](src/world-depth/host/client/focus.js)

### World depth A-ARC.A11

Game rules and checks for A-ARC.A11.

- **Source** [allocation](src/world-depth/arc/owner/allocation.js)

### World depth A-INPUT.A07

Game rules and checks for A-INPUT.A07.

- **Source** [order](src/world-depth/input/owner/order.js)

### World depth A-INPUT.A05

Game rules and checks for A-INPUT.A05.

- **Source** [refuse](src/world-depth/input/owner/refuse.js)

### World depth A-INPUT.A06

Game rules and checks for A-INPUT.A06.

- **Source** [commit](src/world-depth/input/owner/commit.js)
### World depth A-CASH.B06

Reopen the counter after a lost payment acknowledgement. Reconcile the sale without another charge.

- **Source** [sync](src/world-depth/cash/client/sync.js)
### World depth A-DIRECT.K01

Resolve a contested shuttle at a real lift landing. Keep the payer and world bound through closure, cooldown and restoration.

- **Source** [contract](src/world-depth/direct/contract.js) and [recorded station exchanges](src/world-depth/direct/examples.json)
- **Tests** [Station and shuttle reservations](tests/world-depth-direct-contract.test.mjs)
### World depth A-TRIP.K01

Keep the same guest, fare, cargo and locked S1 stop through two interrupted journeys.

- **Source** [contract](src/world-depth/trip/contract.js) · [boarding input](src/world-depth/trip/owner/schema.js) · [trip reply](src/world-depth/trip/client/receive.js)
- **Tests** [Generated station trip and saved passenger](tests/world-depth-trip-handoff.test.mjs) · [restored fare and reply checks](tests/world-depth-trip-boundary.test.mjs)
### World depth A-STREAM.K02

Game rules and checks for A-STREAM.K02.

- **Source** [examples](src/world-depth/stream/examples.json)
- **Tests** [world depth stream contract.test](tests/world-depth-stream-contract.test.mjs)
### World depth A-SAVE.B05

Game rules and checks for A-SAVE.B05.

- **Source** [unavailable](src/world-depth/save/client/unavailable.js)
### World depth A-SAVE.B09

Game rules and checks for A-SAVE.B09.

- **Source** [release](src/world-depth/save/client/release.js)
### World depth A-CASH.B07

Game rules and checks for A-CASH.B07.

- **Source** [secondary](src/world-depth/cash/client/secondary.js)

### World depth A-CASH.B09 and A-CASH.B10

Release the previous receipt listener before displaying a replacement. Keep a selected purchase bound to the same item through sorting and reconnects.

- **Source** [receipt session](src/world-depth/cash/client/release.js) · [selection and pending command](src/world-depth/cash/client/focus.js)
- **Tests** [receipt delivery and selection](tests/world-depth-cash-session.test.mjs)

### World depth A-HOST.B09

Game rules and checks for A-HOST.B09.

- **Source** [release](src/world-depth/host/client/release.js)

### World depth A-CASH.B02

Reconcile shop inventory and wallets after a lost reply, a room restart or an interrupted trade.

- **Source** [counter binding](src/stock/counter-binding.js)
- **Source** [counter owner](src/stock/counter-owner.js)
- **Source** [room counter](src/stock/room-counter.js)
- **Source** [room receipt](src/stock/room-receipt.js)
- **Source** [bind](src/world-depth/cash/client/bind.js)
- **Source** [counter](src/world-depth/id/client/counter.js)
- **Tests** [host shared checkout](tests/host-shared-checkout.test.mjs)
- **Tests** [world depth cash checkout](tests/world-depth-cash-checkout.test.mjs)
- **Tools** [counter release](tools/counter-release.mjs)

### World depth A-CASH.A09

Game rules and checks for A-CASH.A09.

- **Source** [resume](src/world-depth/cash/owner/resume.js)
### World depth A-ARC.B09

Game rules and checks for A-ARC.B09.

- **Source** [release](src/world-depth/arc/client/release.js)
### World depth A-HOST.A13

Game rules and checks for A-HOST.A13.

- **Source** [migrate](src/world-depth/host/owner/migrate.js)
### World depth A-SAVE.A10

Game rules and checks for A-SAVE.A10.

- **Source** [events](src/world-depth/save/owner/events.js)
### World depth A-SAVE.A11

Game rules and checks for A-SAVE.A11.

- **Source** [allocation](src/world-depth/save/owner/allocation.js)
- **Tests** [Reopen staged changes without repeating a checkpoint receipt](tests/save-owner-lifecycle.test.mjs)
### World depth A-CASH.A10

The event reader emits one fact per changed revision. The [counter test](tests/counter-wire.test.mjs) checks debit and credit against both clients after the host publishes the save.

- **Source** [events](src/world-depth/cash/owner/events.js)

### World depth A-CASH.A12

Two shoppers can hold the same quote. The room rechecks stock and saves the purchase and shop balance together.

- **Source** [Resolve competing ledger proposals](src/world-depth/cash/owner/overlap.js)
- **Tests** [Walk from a generated door to its counter](tests/market-visit.mjs) · [Read the displayed offer](tests/counter-button.mjs) · [Reconcile both seats with the durable shop](tests/counter-wire.test.mjs) · [Shared stock, stale prices and old saves](tests/shared-counter.test.mjs)

### World depth A-CASH.A07

Game rules and checks for A-CASH.A07.

- **Source** [order](src/world-depth/cash/owner/order.js)
- **Tests** [Reopen a reserved order and reconcile the till](tests/world-depth-cash-order.test.mjs)
### World depth A-SAVE.A09

Game rules and checks for A-SAVE.A09.

- **Source** [resume](src/world-depth/save/owner/resume.js)
### World depth A-HOST.B06

Game rules and checks for A-HOST.B06.

- **Source** [sync](src/world-depth/host/client/sync.js)
- **Tests** [Recover one dropped receipt after two guests reach a pack](tests/host-reload-session.test.mjs)
### World depth A-INPUT.B07

Share a verified control prompt across the Field Map, keyboard, controller and world. A late reply cannot redisplay an older action.

- **Source** [Shared prompt](src/world-depth/input/client/secondary.js)
### World depth A-INPUT.B04

Game rules and checks for A-INPUT.B04.

- **Source** [intent](src/world-depth/input/client/intent.js)
### World depth A-STREAM.K01

Game rules and checks for A-STREAM.K01.

- **Source** [contract](src/world-depth/stream/contract.js) · [request fields](src/world-depth/stream/owner/schema.js) · [reply checks](src/world-depth/stream/client/receive.js)
- **Tests** [Sector residency, journal validation and two observers](tests/world-depth-stream-occupancy.test.mjs) · [request and reply checks](tests/world-depth-stream-boundary.test.mjs)

### World depth A-HOST.B07

Game rules and checks for A-HOST.B07.

- **Source** [secondary](src/world-depth/host/client/secondary.js)
### World depth A-LIFE.A17

Follow a resident between home and work, including detail changes, closures and interrupted journeys.

- **Source** [Choose a routine](src/world-depth/life/owner/index.js)
- **Source** [Validate an incoming routine and restore pending journeys](src/world-depth/life/owner/public.js)
- **Tests** [Public routines and generated commutes](tests/world-depth-life-owner.test.mjs)

- **Tests** [Routine A01](tests/role-life/A01.json)
- **Tests** [Routine A02](tests/role-life/A02.json)
- **Tests** [Routine A03](tests/role-life/A03.json)
- **Tests** [Routine A04](tests/role-life/A04.json)
- **Tests** [Routine A05](tests/role-life/A05.json)
- **Tests** [Routine A06](tests/role-life/A06.json)
- **Tests** [Routine A07](tests/role-life/A07.json)
- **Tests** [Routine A08](tests/role-life/A08.json)
- **Tests** [Routine A09](tests/role-life/A09.json)
- **Tests** [Routine A10](tests/role-life/A10.json)
- **Tests** [Routine A11](tests/role-life/A11.json)
- **Tests** [Routine A12](tests/role-life/A12.json)
- **Tests** [Routine A13](tests/role-life/A13.json)
- **Tests** [Routine A14](tests/role-life/A14.json)
- **Tests** [Routine A15](tests/role-life/A15.json)
- **Tests** [Routine A16](tests/role-life/A16.json)

### World depth A-HOST.A10

Game rules and checks for A-HOST.A10.

- **Source** [events](src/world-depth/host/owner/events.js)
### World depth A-HOST.A09

Game rules and checks for A-HOST.A09.

- **Source** [resume](src/world-depth/host/owner/resume.js)
### World depth A-HOST.A08

Game rules and checks for A-HOST.A08.

- **Source** [limits](src/world-depth/host/owner/limits.js)
### World depth A-ARC.A08

Game rules and checks for A-ARC.A08.

- **Source** [limits](src/world-depth/arc/owner/limits.js)
### World depth A-SAVE.B06

Recover a crew checkpoint in a separate profile and reconcile the current host.

- **Source** [Restore a published change](src/world-depth/save/client/sync.js)
- **Source** [Verify a second profile and its pending change](src/world-depth/save/client/secondary.js)
- **Tests** [Cold profiles and room checkpoints](tests/crew-consumer.test.mjs), [a returning guest waiting for a visit and a private host transfer](tests/district-crew.test.mjs)

### World depth A-CASH.A08

Game rules and checks for A-CASH.A08.

- **Source** [limits](src/world-depth/cash/owner/limits.js)
### World depth A-ARC.B08

Game rules and checks for A-ARC.B08.

- **Source** [visibility](src/world-depth/arc/client/visibility.js)
### World depth A-ARC.B07

Game rules and checks for A-ARC.B07.

- **Source** [secondary](src/world-depth/arc/client/secondary.js)
### World depth A-ARC.A10

Game rules and checks for A-ARC.A10.

- **Source** [events](src/world-depth/arc/owner/events.js)
### World depth A-INPUT.B03

Game rules and checks for A-INPUT.B03.

- **Source** [present](src/world-depth/input/client/present.js)
### World depth A-ARC.A09

Game rules and checks for A-ARC.A09.

- **Source** [resume](src/world-depth/arc/owner/resume.js)
### World depth A-SAVE.B04

Game rules and checks for A-SAVE.B04.

- **Source** [intent](src/world-depth/save/client/intent.js)
### World depth A-SAVE.A07

Game rules and checks for A-SAVE.A07.

- **Source** [order](src/world-depth/save/owner/order.js)
### World depth A-CASH.B04

Game rules and checks for A-CASH.B04.

- **Source** [intent](src/world-depth/cash/client/intent.js)
- **Tests** [world depth cash intent.test](tests/world-depth-cash-intent.test.mjs)
### World depth A-INPUT.A04

Game rules and checks for A-INPUT.A04.

- **Source** [evaluate](src/world-depth/input/owner/evaluate.js)
### World depth A-INPUT.A03

Game rules and checks for A-INPUT.A03.

- **Source** [eligible](src/world-depth/input/owner/eligible.js)
### World depth A-INPUT.A02

Game rules and checks for A-INPUT.A02.

- **Source** [read](src/world-depth/input/owner/read.js)

### World depth A-HOST.B02

Game rules and checks for A-HOST.B02.

- **Source** [bind](src/world-depth/host/client/bind.js)
- **Source** [camp](src/world-depth/host/owner/camp.js)
- **Source** [Host checkpoint and pickup receipts](src/world-depth/host/owner/camp-journal.js)
- **Source** [solo camp](src/world-depth/host/owner/solo-camp.js)
- **Source** [Search controls and menu activation](src/panel-command.js)
- **Tests** [camp controls](tests/camp-controls.mjs)
- **Tests** [host camp duel.test](tests/host-camp-duel.test.mjs)
- **Tests** [Dedicated pickup and retry after a storage interruption](tests/host-camp-cold.test.mjs)
- **Tests** [host camp inventory.test](tests/host-camp-inventory.test.mjs)
- **Tests** [host camp solo.test](tests/host-camp-solo.test.mjs)
- **Tests** [world depth host bind.test](tests/world-depth-host-bind.test.mjs)

### World depth A-SAVE.B02

Game rules and checks for A-SAVE.B02.

- **Source** [Host crew checkpoint and private profile copy](src/room-ledger.js)
- **Source** [bind](src/world-depth/save/client/bind.js)
- **Tests** [crew restore room.test](tests/crew-restore-room.test.mjs)
- **Tests** [isolated](tests/fixtures/save-boundaries/isolated.mjs)
- **Tests** [Earlier crew saves for copy and recovery](tests/fixtures/save-boundaries/crew-history.json)
- **Tests** [Dedicated process interruption and room rejoin](tests/fixtures/save-boundaries/crew-room.mjs)
- **Tests** [legacy](tests/fixtures/save-boundaries/legacy.json)
- **Tests** [operations](tests/fixtures/save-boundaries/operations.mjs)
- **Tests** [web store](tests/fixtures/save-boundaries/web-store.mjs)
- **Tests** [writer](tests/fixtures/save-boundaries/writer.mjs)
- **Tests** [save ledger backup.test](tests/save-ledger-backup.test.mjs)
### World depth A-ARC.B05

Game rules and checks for A-ARC.B05.

- **Source** [unavailable](src/world-depth/arc/client/unavailable.js)
### World depth A-CASH.B03

Game rules and checks for A-CASH.B03.

- **Source** [present](src/world-depth/cash/client/present.js)
### World depth A-SAVE.A08

Game rules and checks for A-SAVE.A08.

- **Source** [limits](src/world-depth/save/owner/limits.js)
### World depth A-ARC.B06

Game rules and checks for A-ARC.B06.

- **Source** [sync](src/world-depth/arc/client/sync.js)
### World depth A-HOST.B04

Game rules and checks for A-HOST.B04.

- **Source** [intent](src/world-depth/host/client/intent.js)
### World depth A-CASH.A06

Game rules and checks for A-CASH.A06.

- **Source** [commit](src/world-depth/cash/owner/commit.js)
- **Tests** [world depth cash owners](tests/world-depth-cash-owners.test.mjs)
### World depth A-CASH.A05

Game rules and checks for A-CASH.A05.

- **Source** [refuse](src/world-depth/cash/owner/refuse.js)
### World depth A-CASH.A04

Game rules and checks for A-CASH.A04.

- **Source** [evaluate](src/world-depth/cash/owner/evaluate.js)
### World depth A-ARC.B02

Game rules and checks for A-ARC.B02.

- **Source** [bind](src/world-depth/arc/client/bind.js)
- **Source** [places](src/world-depth/arc/client/places.js)
### World depth A-HOST.B03

Game rules and checks for A-HOST.B03.

- **Source** [present](src/world-depth/host/client/present.js)
### World depth A-HOST.A07

Game rules and checks for A-HOST.A07.

- **Source** [Dedicated camp kit ownership and receipt recovery](src/world-depth/host/owner/room-camp.js)
- **Tests** [Two players at one kit](tests/host-room-camp.test.mjs)
- **Tests** [Dedicated checkpoint before acknowledgement](tests/host-room-wire.test.mjs)
- **Source** [order](src/world-depth/host/owner/order.js)
### World depth A-HOST.A06

Game rules and checks for A-HOST.A06.

- **Source** [commit](src/world-depth/host/owner/commit.js)
### World depth A-HOST.A05

Game rules and checks for A-HOST.A05.

- **Source** [refuse](src/world-depth/host/owner/refuse.js)
### World depth A-ARC.B04

Game rules and checks for A-ARC.B04.

- **Source** [intent](src/world-depth/arc/client/intent.js)
### World depth reopen a surveyed map point at its saved world and lake stage

Game rules and checks for reopen a surveyed map point at its saved world and lake stage.

- **Tests** [world depth native observed](tests/fixtures/world-depth-native-observed.json)
- **Tests** [world depth link observations.test](tests/world-depth-link-observations.test.mjs)
### World depth A-REG.B01

Game rules and checks for A-REG.B01.

- **Source** [receive](src/world-depth/reg/client/receive.js)

### World depth A-REG.B02

Open the Field Map to record a visit. The worker or room verifies the player’s position before adding a private pin. Reopening a save checks the path again in case the entrance has moved. A pin alone grants no travel or service.

- **Source** [Read the capital census](src/world-depth/reg/client/census.js), [place its districts](src/world-depth/reg/client/home.js) and [bind the atlas result](src/world-depth/reg/client/bind.js)
- **Source** [Verify a footprint](src/world-depth/id/client/check-districts.js), [record a visit](src/world-depth/id/client/visited.js) and [confirm it in a room](src/world-depth/id/owner/room-visits.js)
- **Source** [Restore the room map](src/world-depth/id/client/room-map.js), [read return directions](src/world-depth/reg/client/directions.js) and [walk the last stretch](src/world-depth/id/client/district-walk.js)
- **Source** [Measure approaches and verify committed addresses](src/world-depth/reg/client/access.js)
- **Tests** [Original and obstructed public routes](tests/fixtures/district-stops.json)
- **Tests** [District discovery, interrupted requests, refusals and cold returns](tests/world-depth-district-map.test.mjs)

### World depth A-REG.B04

The Field Map matches each request to an independently measured district and a fresh role check. Retries keep their original ID. The player saves only visited positions and the pin. Reopening a save checks the route again.

- **Source** [Keep the original request until the worker or room confirms the measured district](src/world-depth/reg/client/intent.js)
- **Tests** [Recover an open Field Map without repeating a visit](tests/district-reconnect.test.mjs)
- **Tests** [Walk all 28 public approaches and return in each tile order](tests/fixtures/district-circuit.mjs)

### World depth A-REG.B06

A returning host can rebuild a district guide from its saved survey even when the original reply was lost. A late reply must match the same actor, world, revision and measured approach.

- **Source** [Recover a staged survey or inspect an unstaged visit](src/world-depth/reg/client/sync.js)
- **Tests** [Replay regional client exchanges](tests/world-depth-reg-client.test.mjs) and [check each publication phase](evidence/A/A-REG.B06/vector.json)

### World depth A-SAVE.A06

Game rules and checks for A-SAVE.A06.

- **Source** [commit](src/world-depth/save/owner/commit.js)
### World depth A-ARC.A07

Game rules and checks for A-ARC.A07.

- **Source** [order](src/world-depth/arc/owner/order.js)
### World depth resume a fitted commuter after a lost reply or a neighbouring shift

Game rules and checks for resume a fitted commuter after a lost reply or a neighbouring shift.

- **Tests** [resident order](tests/helpers/resident-order.mjs)
### World depth A-LIFE.A16

Game rules and checks for A-LIFE.A16.

- **Source** [diagnostics](src/world-depth/life/owner/diagnostics.js)
### World depth A-LIFE.B14

Game rules and checks for A-LIFE.B14.

- **Source** [order](src/world-depth/life/client/order.js)
### World depth restore a closed shift and retry a household move without paying twice

Game rules and checks for restore a closed shift and retry a household move without paying twice.

- **Tests** [resident range.test](tests/resident-range.test.mjs)
- **Tests** [resident repair.test](tests/resident-repair.test.mjs)
### World depth A-LIFE.A14

Game rules and checks for A-LIFE.A14.

- **Source** [repair](src/world-depth/life/owner/repair.js)
### World depth A-ARC.A06

Game rules and checks for A-ARC.A06.

- **Source** [commit](src/world-depth/arc/owner/commit.js)
### World depth A-ARC.A05

Game rules and checks for A-ARC.A05.

- **Source** [refuse](src/world-depth/arc/owner/refuse.js)
### World depth A-LIFE.A15

Game rules and checks for A-LIFE.A15.

- **Source** [range](src/world-depth/life/owner/range.js)
### World depth recover earlier routines and reconnect the calendar after a time skip

Game rules and checks for recover earlier routines and reconnect the calendar after a time skip.

- **Tests** [clock native rejoin.test](tests/clock-native-rejoin.test.mjs)
- **Tests** [exercise](tests/fixtures/life-precursor/exercise.mjs)
- **Tests** [inputs](tests/fixtures/life-precursor/inputs.json)
- **Tests** [observations](tests/fixtures/life-precursor/observations.json)
- **Tests** [proposed](tests/fixtures/life-precursor/proposed.json)
- **Tests** [writer](tests/fixtures/life-precursor/writer.mjs)
- **Tests** [B01](tests/role-calendar/B01.json)
- **Tests** [B02](tests/role-calendar/B02.json)
- **Tests** [B03](tests/role-calendar/B03.json)
- **Tests** [B04](tests/role-calendar/B04.json)
- **Tests** [B05](tests/role-calendar/B05.json)
- **Tests** [B06](tests/role-calendar/B06.json)
- **Tests** [B07](tests/role-calendar/B07.json)
- **Tests** [world depth life migrate.test](tests/world-depth-life-migrate.test.mjs)
### World depth A-ARC.B03

Game rules and checks for A-ARC.B03.

- **Source** [present](src/world-depth/arc/client/present.js)
### World depth A-SAVE.B03

Game rules and checks for A-SAVE.B03.

- **Source** [present](src/world-depth/save/client/present.js)
### World depth A-LIFE.B12

Game rules and checks for A-LIFE.B12.

- **Source** [fallback](src/world-depth/life/client/fallback.js)
### World depth A-CLOCK.B08

Game rules and checks for A-CLOCK.B08.

- **Source** [index](src/world-depth/clock/client/index.js)
- **Source** [seam](src/world-depth/clock/client/seam.js)
- **Tests** [world depth clock client.test](tests/world-depth-clock-client.test.mjs)
### World depth A-LIFE.A13

Game rules and checks for A-LIFE.A13.

- **Source** [migrate](src/world-depth/life/owner/migrate.js)
### World depth recover a crew, verify a shop quote and retry a pickup once

Game rules and checks for recover a crew, verify a shop quote and retry a pickup once.

- **Tests** [host command read.test](tests/host-command-read.test.mjs)
- **Tests** [save crew authority.test](tests/save-crew-authority.test.mjs)
### World depth A-SAVE.A05

Game rules and checks for A-SAVE.A05.

- **Source** [refuse](src/world-depth/save/owner/refuse.js)
### World depth A-SAVE.A04

Game rules and checks for A-SAVE.A04.

- **Source** [evaluate](src/world-depth/save/owner/evaluate.js)
### World depth A-SAVE.A03

Game rules and checks for A-SAVE.A03.

- **Source** [eligible](src/world-depth/save/owner/eligible.js)
### World depth A-CASH.A03

Game rules and checks for A-CASH.A03.

- **Source** [eligible](src/world-depth/cash/owner/eligible.js)
### World depth A-CASH.A02

Game rules and checks for A-CASH.A02.

- **Source** [read](src/world-depth/cash/owner/read.js)
### World depth A-HOST.A04

Game rules and checks for A-HOST.A04.

- **Source** [evaluate](src/world-depth/host/owner/evaluate.js)
### World depth A-HOST.A03

Game rules and checks for A-HOST.A03.

- **Source** [eligible](src/world-depth/host/owner/eligible.js)
### World depth A-HOST.A02

Game rules and checks for A-HOST.A02.

- **Source** [read](src/world-depth/host/owner/read.js)

### Deposit terminals and protected coins

Start with the local survey in [the ID client](src/world-depth/id/client/deposit.js). The original frontage keeps number 1. Other banks must have a distinct shop, address and reachable public approach. The [sector builder](src/tiles.js) checks each casing and standing position against the finished street. [Space](src/space.js) adds and removes every machine in the packet, including two in the same sector.

The account belongs to the survivor. Both names for a terminal identify the same casing. Buttons belong to the branch that displayed them. A pending deposit can reveal the original public approach on the [Field Map](src/map-places.js) even after the sector unloads. Only the original branch can confirm or cancel its reservation. [Sector checks](tests/world-depth-stream-occupancy.test.mjs) compare the loaded machines against the native survey. [The two walks](tests/deposit-journal.test.mjs) visit both premises, export a reservation, reopen it with reversed sector order and check each receipt.

- **Source** [deposit control](src/deposit-control.js)
- **Source** [loaded machine and original public approach](src/deposit-location.js)
- **Source** [deposit machine](src/deposit-machine.js)
- **Source** [deposit panel](src/deposit-panel.js)
- **Source** [deposit](src/world-depth/cash/client/deposit.js)
- **Source** [deposit](src/world-depth/id/client/deposit.js)
- **Tests** [deposit gameplay.test](tests/deposit-gameplay.test.mjs)
- **Tests** [On-foot terminal visit and saved Field map approach](tests/deposit-journal.test.mjs)
- **Tests** [deposit machine.test](tests/deposit-machine.test.mjs)
- **Tests** [role deposit site.test](tests/role-deposit-site.test.mjs)
- **Tests** [terminal deposit.test](tests/terminal-deposit.test.mjs)
### World depth A-ARC.A04

Game rules and checks for A-ARC.A04.

- **Source** [evaluate](src/world-depth/arc/owner/evaluate.js)
### World depth shop reservations and recovery

Game rules and checks for shop reservations and recovery.

- **Tests** [world depth cash native.test](tests/world-depth-cash-native.test.mjs)
### World depth A-CASH.A01

Game rules and checks for A-CASH.A01.

- **Source** [schema](src/world-depth/cash/owner/schema.js)
### World depth A-ARC.A03

Game rules and checks for A-ARC.A03.

- **Source** [eligible](src/world-depth/arc/owner/eligible.js)
### World depth A-ARC.A02

Game rules and checks for A-ARC.A02.

- **Source** [read](src/world-depth/arc/owner/read.js)
### World depth A-LIFE.B09

Game rules and checks for A-LIFE.B09.

- **Source** [release](src/world-depth/life/client/release.js)
### World depth A-LIFE.B11

Game rules and checks for A-LIFE.B11.

- **Source** [progress](src/world-depth/life/client/progress.js)
### World depth calendar owner

Game rules and checks for calendar owner.

- **Tests** [A01](tests/role-calendar/A01.json)
- **Tests** [A02](tests/role-calendar/A02.json)
- **Tests** [A03](tests/role-calendar/A03.json)
- **Tests** [A04](tests/role-calendar/A04.json)
- **Tests** [A05](tests/role-calendar/A05.json)
- **Tests** [A06](tests/role-calendar/A06.json)
- **Tests** [A07](tests/role-calendar/A07.json)
### World depth A-CLOCK.A08

Game rules and checks for A-CLOCK.A08.

- **Source** [index](src/world-depth/clock/owner/index.js)
- **Source** [public](src/world-depth/clock/owner/public.js)
- **Tests** [world depth clock owner.test](tests/world-depth-clock-owner.test.mjs)
### World depth guest retry and lost acknowledgement

Game rules and checks for guest retry and lost acknowledgement.

- **Tests** [world depth host receive.test](tests/world-depth-host-receive.test.mjs)
### World depth A-HOST.B01

Game rules and checks for A-HOST.B01.

- **Source** [receive](src/world-depth/host/client/receive.js)
### World depth resident continuity

Game rules and checks for resident continuity.

- **Tests** [world depth life recovery.test](tests/world-depth-life-recovery.test.mjs)
### World depth A-LIFE.A12

Game rules and checks for A-LIFE.A12.

- **Source** [overlap](src/world-depth/life/owner/overlap.js)
### World depth A-LIFE.B10

Game rules and checks for A-LIFE.B10.

- **Source** [focus](src/world-depth/life/client/focus.js)
### World depth A-LIFE.A11

Game rules and checks for A-LIFE.A11.

- **Source** [allocation](src/world-depth/life/owner/allocation.js)
### World depth transaction recovery

Game rules and checks for transaction recovery.

- **Tests** [world depth consumer recovery.test](tests/world-depth-consumer-recovery.test.mjs)
### World depth A-SAVE.B01

Game rules and checks for A-SAVE.B01.

- **Source** [receive](src/world-depth/save/client/receive.js)
### World depth A-CASH.B01

Game rules and checks for A-CASH.B01.

- **Source** [receive](src/world-depth/cash/client/receive.js)
### World depth A-CLOCK.B05

Game rules and checks for A-CLOCK.B05.

- **Source** [unavailable](src/world-depth/clock/client/unavailable.js)
### World depth A-ARC.B01

Game rules and checks for A-ARC.B01.

- **Source** [receive](src/world-depth/arc/client/receive.js)
### World depth public seaplane access

Game rules and checks for public seaplane access.

- **Tests** [seaplane pier.test](tests/seaplane-pier.test.mjs)
### World depth portable save links

Game rules and checks for portable save links.

- **Tests** [world depth roundtrip](tests/fixtures/world-depth-roundtrip.json)
- **Tests** [Replay recorded save and station checks across world revisions](tests/survey-replay.mjs)
- **Tests** [world depth save recovery.test](tests/world-depth-save-recovery.test.mjs)
### World depth resident visibility and handoffs

Game rules and checks for resident visibility and handoffs.

- **Tests** [resident secondary](tests/helpers/resident-secondary.mjs)
- **Tests** [resident visibility](tests/helpers/resident-visibility.mjs)
### World depth A-LIFE.B08

Game rules and checks for A-LIFE.B08.

- **Source** [visibility](src/world-depth/life/client/visibility.js)
### World depth A-LIFE.B07

Game rules and checks for A-LIFE.B07.

- **Source** [secondary](src/world-depth/life/client/secondary.js)
### World depth save ledger reader

Game rules and checks for save ledger reader.

- **Tests** [world depth save reader.test](tests/world-depth-save-reader.test.mjs)
### World depth A-SAVE.A02

Game rules and checks for A-SAVE.A02.

- **Source** [read](src/world-depth/save/owner/read.js)
### World depth host command recovery

Game rules and checks for host command recovery.

- **Tests** [host command schema.test](tests/host-command-schema.test.mjs)
### World depth A-HOST.A01

Game rules and checks for A-HOST.A01.

- **Source** [schema](src/world-depth/host/owner/schema.js)
### World depth paid arrival recovery

Game rules and checks for paid arrival recovery.

- **Tests** [role arrival recovery.test](tests/role-arrival-recovery.test.mjs)
### World depth station request recovery

Game rules and checks for station request recovery.

- **Tests** [role destination recovery.test](tests/role-destination-recovery.test.mjs)
- **Tests** [role request recovery.test](tests/role-request-recovery.test.mjs)
### World depth chapter travel through a new household address

Game rules and checks for chapter travel through a new household address.

- **Tests** [world depth arc schema.test](tests/world-depth-arc-schema.test.mjs)
### World depth A-ARC.A01

Game rules and checks for A-ARC.A01.

- **Source** [schema](src/world-depth/arc/owner/schema.js)
### World depth calendar interruption on accessible platforms

Game rules and checks for calendar interruption on accessible platforms.

- **Tests** [world depth clock sync.test](tests/world-depth-clock-sync.test.mjs)
### World depth A-CLOCK.B06

Game rules and checks for A-CLOCK.B06.

- **Source** [sync](src/world-depth/clock/client/sync.js)
### World depth resident acknowledgement and remount

Game rules and checks for resident acknowledgement and remount.

- **Tests** [resident sync](tests/helpers/resident-sync.mjs)
### World depth A-CLOCK.B07

Game rules and checks for A-CLOCK.B07.

- **Source** [secondary](src/world-depth/clock/client/secondary.js)
### World depth A-LIFE.B06

Game rules and checks for A-LIFE.B06.

- **Source** [sync](src/world-depth/life/client/sync.js)
### World depth A-LIFE.A10

Game rules and checks for A-LIFE.A10.

- **Source** [events](src/world-depth/life/owner/events.js)
### World depth A-LIFE.A09

Game rules and checks for A-LIFE.A09.

- **Source** [resume](src/world-depth/life/owner/resume.js)
### World depth A-LIFE.A08

Game rules and checks for A-LIFE.A08.

- **Source** [limits](src/world-depth/life/owner/limits.js)
### World depth station origin and saved boarding recovery

Game rules and checks for station origin and saved boarding recovery.

- **Tests** [role station source.test](tests/role-station-source.test.mjs)
### World depth host calendar admission, retries and expiry in the live weather step

Game rules and checks for host calendar admission, retries and expiry in the live weather step.

- **Tests** [world depth clock bind.test](tests/world-depth-clock-bind.test.mjs)
### World depth A-CLOCK.B02

Game rules and checks for A-CLOCK.B02.

- **Source** [bind](src/world-depth/clock/client/bind.js)
### World depth calendar requests across a save and a lost acknowledgment

Game rules and checks for calendar requests across a save and a lost acknowledgment.

- **Tests** [world depth clock intent.test](tests/world-depth-clock-intent.test.mjs)
### World depth A-CASH.K02

Game rules and checks for A-CASH.K02.

- **Source** [examples](src/world-depth/cash/examples.json)
- **Tests** [world depth cash contract.test](tests/world-depth-cash-contract.test.mjs)
### World depth source families

Inspect a versioned family and its reviewed substitutes before installing an assembly.

- **Source** [roles, motion and low-cost equivalents](src/world-depth/composition/schema.js)
- **Tests** [material differences, rights, missing components and replay](tests/world-depth-content-family.test.mjs)

### World depth A-PACK.K02

Game rules and checks for A-PACK.K02.

- **Tests** [world depth pack contract.test](tests/world-depth-pack-contract.test.mjs)
- **Tools** [examples](tools/world-depth/pack/examples.json)
### World depth A-CLOCK.A07

Game rules and checks for A-CLOCK.A07.

- **Source** [order](src/world-depth/clock/owner/order.js)
### World depth recipe validation and generated placements

Inspect a recipe before publication, check its world and role bindings on return and restore the previous inventory after interruption.

- **Tests** [world depth pack placements.test](tests/world-depth-pack-placements.test.mjs) · [input and reply checks](tests/world-depth-pack-boundaries.test.mjs)
- **Tools** [required input fields](tools/world-depth/pack/owner/schema.js) · [rebuild and check the response](tools/world-depth/pack/client/receive.js)
### World depth A-CLOCK.B04

Game rules and checks for A-CLOCK.B04.

- **Source** [intent](src/world-depth/clock/client/intent.js)
### World depth A-PACK.K01

Game rules and checks for A-PACK.K01.

- **Tools** [contract](tools/world-depth/pack/contract.js)
### World depth Replay station requests after a restore and compare both workers with the public inspector

Game rules and checks for Replay station requests after a restore and compare both workers with the public inspector.

- **Source** [station](src/world-depth/id/client/station.js)
- **Tests** [role generated stations.test](tests/role-generated-stations.test.mjs)
- **Tests** [role secondary publication.test](tests/role-secondary-publication.test.mjs)
- **Tests** [role station workers.test](tests/role-station-workers.test.mjs)
- **Tests** [role sync publication.test](tests/role-sync-publication.test.mjs)
- **Tests** [station observer](tests/station-observer.mjs)
- **Tests** [station recovery](tests/station-recovery.mjs)
### World depth A-ID.B06

Game rules and checks for A-ID.B06.

- **Source** [sync](src/world-depth/id/client/sync.js)
### World depth Verify resident order, tier budgets and contested destinations across restored worlds

Game rules and checks for Verify resident order, tier budgets and contested destinations across restored worlds.

- **Tests** [resident budget.test](tests/resident-budget.test.mjs)
### World depth A-ID.B07

Game rules and checks for A-ID.B07.

- **Source** [secondary](src/world-depth/id/client/secondary.js)
### World depth A-LIFE.A07

Game rules and checks for A-LIFE.A07.

- **Source** [order](src/world-depth/life/owner/order.js)
### World depth A-ARC.K02

Game rules and checks for A-ARC.K02.

- **Source** [examples](src/world-depth/arc/examples.json)
- **Tests** [world depth arc contract.test](tests/world-depth-arc-contract.test.mjs)
### World depth Interruptions during resident promotion, animation and travel

Game rules and checks for Interruptions during resident promotion, animation and travel.

- **Tests** [resident intent](tests/helpers/resident-intent.mjs)
- **Tests** [resident pose](tests/helpers/resident-pose.mjs)
- **Tests** [resident pose recovery.test](tests/resident-pose-recovery.test.mjs)
- **Tests** [world depth life intent.test](tests/world-depth-life-intent.test.mjs)
### World depth A-LIFE.B04

Game rules and checks for A-LIFE.B04.

- **Source** [intent](src/world-depth/life/client/intent.js)
### World depth Resident refusals and return visits

Game rules and checks for Resident refusals and return visits.

- **Tests** [resident denials.test](tests/resident-denials.test.mjs)
### World depth Generated station visibility and re-entry

Game rules and checks for Generated station visibility and re-entry.

- **Tests** [role visibility.test](tests/role-visibility.test.mjs)
### World depth Household transaction recovery

Game rules and checks for Household transaction recovery.

- **Tests** [household market.test](tests/household-market.test.mjs)
### World depth A-ID.B08

Game rules and checks for A-ID.B08.

- **Source** [visibility](src/world-depth/id/client/visibility.js)
### World depth A-LIFE.B05

Game rules and checks for A-LIFE.B05.

- **Source** [unavailable](src/world-depth/life/client/unavailable.js)
### World depth A-LIFE.B03

Game rules and checks for A-LIFE.B03.

- **Source** [present](src/world-depth/life/client/present.js)
### World depth A-CASH.K01

Game rules and checks for A-CASH.K01.

- **Source** [contract](src/world-depth/cash/contract.js)
### World depth A-ID.B05

Game rules and checks for A-ID.B05.

- **Source** [unavailable](src/world-depth/id/client/unavailable.js)
### World depth Calendar, resident and household recovery

Game rules and checks for Calendar, resident and household recovery.

- **Tests** [arc household recovery.test](tests/arc-household-recovery.test.mjs)
- **Tests** [routine owner.test](tests/routine-owner.test.mjs)
- **Tests** [world depth clock presentation.test](tests/world-depth-clock-presentation.test.mjs)
### World depth A-ARC.K01

Game rules and checks for A-ARC.K01.

- **Source** [contract](src/world-depth/arc/contract.js)
### World depth A-CLOCK.A06

Game rules and checks for A-CLOCK.A06.

- **Source** [commit](src/world-depth/clock/owner/commit.js)
### World depth A-CLOCK.A05

Game rules and checks for A-CLOCK.A05.

- **Source** [refuse](src/world-depth/clock/owner/refuse.js)
### World depth A-SAVE.A01

Game rules and checks for A-SAVE.A01.

- **Source** [schema](src/world-depth/save/owner/schema.js)
### World depth A-LIFE.A06

Game rules and checks for A-LIFE.A06.

- **Source** [commit](src/world-depth/life/owner/commit.js)
### World depth A-LIFE.A05

Game rules and checks for A-LIFE.A05.

- **Source** [refuse](src/world-depth/life/owner/refuse.js)
### World depth A-CLOCK.B03

Game rules and checks for A-CLOCK.B03.

- **Source** [present](src/world-depth/clock/client/present.js)
### World depth Frame recovery

Game rules and checks for Frame recovery.

- **Tests** [world depth frame recovery.test](tests/world-depth-frame-recovery.test.mjs)
### World depth A-SEED.06

Use the ordinary seed field for an example world. Check the atlas identity, then bind the complete placement plan to the existing save owner for the selected mode.

- **Source** [Seed entry and plan](src/world-depth/start.js) terrain workers
- **Tests** [Exact seed, example, pin replacement and placement refusal](tests/world-depth-start.test.mjs)

### World depth A-DEF-001.04

Game rules and checks for A-DEF-001.04.

- **Tests** [world depth seed bridge.test](tests/world-depth-seed-bridge.test.mjs)
### World depth A-LIFE.B02

Game rules and checks for A-LIFE.B02.

- **Source** [bind](src/world-depth/life/client/bind.js)
### World depth A-LAB.B01

Game rules and checks for A-LAB.B01.

- **Tools** [receive](tools/world-depth/lab/client/receive.js)
### World depth A-LIFE.A03

Game rules and checks for A-LIFE.A03.

- **Source** [eligible](src/world-depth/life/owner/eligible.js)
### World depth A-LIFE.B01.playback

Game rules and checks for A-LIFE.B01.playback.

- **Source** [routine](src/human/routine.js)
- **Tests** [resident routines.test](tests/resident-routines.test.mjs) · [delivery before and after save](tests/helpers/resident-ack.mjs) · [late routine replies](tests/helpers/resident-progress.mjs) · [session retirement](tests/helpers/resident-release.mjs)
### World depth A-LIFE.B01

Game rules and checks for A-LIFE.B01.

- **Source** [receive](src/world-depth/life/client/receive.js)
### World depth A-REG.K01.integrated

Game rules and checks for A-REG.K01.integrated.

- **Tests** [world depth region signs.test](tests/world-depth-region-signs.test.mjs)
### World depth A-CLOCK.A04

Game rules and checks for A-CLOCK.A04.

- **Source** [evaluate](src/world-depth/clock/owner/evaluate.js)
### World depth A-CLOCK.A03

Game rules and checks for A-CLOCK.A03.

- **Source** [eligible](src/world-depth/clock/owner/eligible.js)
### World depth A-CLOCK.A02

Game rules and checks for A-CLOCK.A02.

- **Source** [read](src/world-depth/clock/owner/read.js)
### World depth A-SAVE.K02

Game rules and checks for A-SAVE.K02.

- **Source** [examples](src/world-depth/save/examples.json)
- **Tests** [world depth save contract.test](tests/world-depth-save-contract.test.mjs)
### World depth A-LIFE.A04

Game rules and checks for A-LIFE.A04.

- **Source** [evaluate](src/world-depth/life/owner/evaluate.js)
- **Tests** [Resident evaluation](tests/resident-evaluation.test.mjs)
### World depth A-SAVE.K01

Game rules and checks for A-SAVE.K01.

- **Source** [contract](src/world-depth/save/contract.js)
- **Tests** [Campaign saves and interrupted restores](tests/world-depth-save-integration.test.mjs)
### World depth A-LIFE.A02

Game rules and checks for A-LIFE.A02.

- **Source** [read](src/world-depth/life/owner/read.js)
### World depth A-CLOCK.B01

Game rules and checks for A-CLOCK.B01.

- **Source** [receive](src/world-depth/clock/client/receive.js)
### World depth A-CLOCK.A01

Game rules and checks for A-CLOCK.A01.

- **Source** [schema](src/world-depth/clock/owner/schema.js)
### World depth A-LIFE.A01

Game rules and checks for A-LIFE.A01.

- **Source** [schema](src/world-depth/life/owner/schema.js)
### World depth A-LIFE.K02

Game rules and checks for A-LIFE.K02.

- **Source** [examples](src/world-depth/life/examples.json)
- **Tests** [world depth life contract.test](tests/world-depth-life-contract.test.mjs)
### World depth A-LIFE.K01

Game rules and checks for A-LIFE.K01.

- **Source** [contract](src/world-depth/life/contract.js)
- **Tests** [commute and return after a reload](tests/resident-commute.test.mjs)
### World depth A-INPUT.B01

Game rules and checks for A-INPUT.B01.

- **Source** [receive](src/world-depth/input/client/receive.js)
### World depth A-ID.B04

Game rules and checks for A-ID.B04.

- **Source** [intent](src/world-depth/id/client/intent.js)
### World depth A-ID.B03

Game rules and checks for A-ID.B03.

- **Source** [present](src/world-depth/id/client/present.js)
### Application and saves

Unpack the inline payloads, claim a save slot or start a separate copy. Validate survivor files and bind the simulation to input, the clock and persistence.

- **Source** [last hits and signals](src/after-action.js) · [end reports](src/after-action-panel.js) · [original opening and score](src/replay-start.js)
- **Tests** [replay and comparison](tests/after-action.test.mjs) · [isolated slots](tests/save-boundaries.test.mjs) · [interrupted writes](tests/save-recovery.test.mjs)
- **Tests** [two simultaneous save connections](tests/save-connections.test.mjs)
- **Source** [shell.html](src/shell.html) · [main](src/main.js) · [files](src/files.js) · [game](src/game.js) · [recovery](src/recovery.js) · [game-pointer](src/game-pointer.js) · [play clock](src/play-clock.js) · [interaction keys](src/interaction-keys.js) · [calendar contract](src/world-depth/clock/contract.js) · [load control](src/load-control.js) · [saves](src/saves.js) · [location](src/location.js) · [studio links](src/studio-links.js) · [spawn](src/spawn.js) · [runtime](src/runtime.js) · [calendar examples](src/world-depth/clock/examples.json)
- **Tests** [calendar exchange](tests/world-depth-clock-contract.test.mjs)
- **Source** [save menu](src/save-menu.js) · [survivor snapshot](src/survivor-snapshot.js) · [browser actions](src/browser-actions.js) · [run-session](src/run-session.js) · [save status](src/save-status.js) · [survivor-save](src/survivor-save.js) · [session-state](src/session-state.js)
- **Source** [world rules](src/world-rules.js)
- **Source** [changed-map vehicle recovery](src/vehicle-copy.js) · [bridge approaches](src/copy-crossing.js) · [deck supplies](src/copy-drops.js)
- **Tests** [map copy landings](tests/map-copy.test.mjs) · [changed river decks](tests/crossing-copy.test.mjs) · [vehicle recovery](tests/vehicle-copy.test.mjs) · [loose supplies](tests/copy-drops.test.mjs)
- **Tests** [gameplay](tests/gameplay.test.mjs) · [studio links](tests/studio-links.test.mjs) · [game-pointer](tests/game-pointer.test.mjs) · [play clock](tests/play-clock.test.mjs) · [interaction keys](tests/interaction-keys.test.mjs) · [load control](tests/load-control.test.mjs) · [relocation](tests/relocation.test.mjs) · [survivor recovery](tests/recovery.test.mjs) · [sleep](tests/sleep.test.mjs) · [world](tests/world.test.mjs) · [run-session](tests/run-session.test.mjs) · [save status](tests/save-status.test.mjs) · [survivor-save](tests/survivor-save.test.mjs) · [save menu](tests/save-menu.test.mjs) · [runtime](tests/runtime.test.mjs) · [browser actions](tests/browser-actions.test.mjs) · [failure panel](tests/failure-panel.test.mjs)

### Private multiplayer

Create a two-player room, join with a URL, reconcile the nearby simulation and draw the other survivor. Hosting packages keep the atlas inside the same pinned game build.

- **Source** [lobby](src/coop-menu.js) · [session](src/coop-session.js) · [shared world](src/coop-world.js) · [camp lights](src/coop-lights.js) · [other player](src/peer-view.js)
- **Source** [online checkpoints](src/coop-save.js) · [campaign time](src/coop-clock.js) · [vacated seats](src/vehicle-release.js)
- **Source** [mounted weapon input and confirmed shots](src/mount-wire.js)
- **Tests** [mounted weapon replication](tests/mount-wire.test.mjs)
- **Source** [dedicated commands](src/server-actions.js) · [authoritative command contract](src/world-depth/host/contract.js) · [replication](src/server-frame.js) · [actor updates](src/frame-contract.js) · [shared simulation](src/shared-state.js) · [authoritative command examples](src/world-depth/host/examples.json)
- **Tests** [authoritative command exchange](tests/world-depth-host-contract.test.mjs)
- **Tools** [worker gateway](tools/dedicated-room.mjs) · [simulation loop](tools/simulation.mjs) · [world engine](tools/world-engine.mjs) · [terrain generator](tools/terrain-worker.mjs) · [room terrain cache](tools/terrain-cache.mjs)
- **Tests** [server commands](tests/server-actions.test.mjs) · [shared entities](tests/shared-state.test.mjs) · [world simulation](tests/world-engine.test.mjs) · [dedicated server](tests/dedicated-room.test.mjs)
- **Tests** [rooms](tests/rooms.test.mjs) · [session](tests/coop-session.test.mjs) · [world](tests/coop-world.test.mjs) · [other player](tests/peer-view.test.mjs)
- **Tests** [checkpoint format](tests/coop-save.test.mjs) · [campaign migration](tests/campaign-resume.test.mjs) · [independent solo copies](tests/replica-backup.test.mjs) · [durable rooms](tests/room-persistence.test.mjs) · [restart and recovery](tests/coop-recovery.test.mjs)
- **Tools** [rooms](tools/rooms.mjs) · [pack](tools/package-server.mjs) · [tunnel](tools/online.mjs) · [load test](tools/relay-benchmark.mjs) · [launcher](Host-online.cmd)
- **Tools** [saved worlds](tools/world-store.mjs) · [daily backup](tools/backup-worlds.mjs) · [isolated restore exercise](tools/net-recovery.mjs)
- **Tools** [room checkpoint channels](tools/checkpoint-service.mjs) · [preparation worker](tools/checkpoint-worker.mjs) · [checkpoint encoding](tools/checkpoint-codec.mjs) · [WAL maintenance](tools/checkpoint-wal.mjs)
- **Tools** [competing claims](tools/net-contention.mjs)
- **Tests** [active readers, coalescing and fallback](tests/checkpoint-wal.test.mjs) · [claim decisions](tests/net-contention.test.mjs)
- **Project** [Dockerfile](deploy/Dockerfile) · [game](deploy/game.yaml) · [ingress](deploy/ingress.yaml)
- **Source** [motion replay](src/prediction.js) · [vehicle rollback](src/vehicle-replay.js) · [passenger motion](src/passenger-motion.js) · [action timeline](src/peer-motion.js) · [vault and seat poses](src/peer-actions.js) · [peer rows](src/peer-wire.js) · [infected deltas](src/horde-wire.js) · [rewind and feedback](src/shot-network.js) · [historical cover](src/shot-cover.js) · [F8 diagnostics](src/network-monitor.js)
- **Tools** [population grid](tools/population-grid.mjs) · [engine benchmark](tools/net-load.mjs) · [socket harness](tools/net-sockets.mjs) · [crowd load fixture](tools/net-horde.mjs) · [isolated packet loss](tools/net-loss.sh) · [Chrome benchmark](tools/net-browser.mjs) · [release verification](tools/check-release.mjs) · [starting saves](tools/net-stage.mjs) · [passenger travel](tools/net-road.mjs) · [virtual driver](tools/net-road-control.mjs) · [driver and passenger replay](tools/net-road-replicas.mjs)
- **Tests** [prediction](tests/net-prediction.test.mjs) · [protocol](tests/network-contract.test.mjs) · [actor updates](tests/frame-contract.test.mjs) · [peer motion](tests/peer-motion.test.mjs) · [crowd presentation](tests/peer-crowd.test.mjs) · [combat](tests/shot-network.test.mjs) · [shared infected](tests/shared-horde.test.mjs) · [road controls](tests/net-road-control.test.mjs)
- **Project** [K3s release](deploy/release.sh)
- **Docs** [Multiplayer](docs/Multiplayer.md) · [implementation and acceptance](docs/Network-checklist.md) · [performance](docs/Network-results.md)

### Atlas and navigation

Open the pinned viewer inside the game. Inspect a named feature, set a waypoint and compare the local map with the original seed and route.

- **Source** [adaptive map tabs](src/field-layout.js) · [field panel sizes](src/field-compact.css) · [tap, drag and pinch](src/field-gesture.js)
- **Tests** [map coordinates and cancellations](tests/field-gesture.test.mjs)
- **Source** [safe standing places](src/ground-search.js) · [bearings and profiles](src/ground-sketch.js) · [verified trails](src/ground-walk.js)
- **Source** [nearby and saved places](src/map-places.js) · [distance and direction](src/map-bearing.js) · [return trips](src/map-return.js) · [local garrison paths](src/compound-route.js)
- **Tests** [keyboard and return trips](tests/map-places.test.mjs) · [military access](tests/compound-route.test.mjs)
- **Source** [atlas-bridge](src/atlas-bridge.js) · [district](src/district.js) · [inspection](src/inspection.js) · [map](src/map.js) · [harbour chart](src/harbour-chart.js) · [map controls](src/map-controls.js) · [navigation](src/navigation.js)
- **Source** [field log](src/field-log.js)
- **Tests** [field log and world settings](tests/field-log.test.mjs)
- **Source** [tactile paving and cycle signs](src/active-street.js)
- **Tools** [step-free pavement replay](tools/step-free-walk.mjs)
- **Source** [passenger itinerary and lift directions](src/itinerary.js)
- **Tests** [upper road and return ramp](tests/upper-drive.test.mjs) · [drive routes, grade and signs](tests/roadbook.test.mjs) · [scheduled changes](tests/itinerary.test.mjs) · [tickets in three cities](tests/transit-itinerary.test.mjs)
- **Tests** [public lift and concourse walks](tests/indoor-route.test.mjs)
- **Tests** [directed U1 lanes, temporary restrictions and street headroom](tests/world-depth-link-access.test.mjs)
- **Tools** [passenger journey replay](tools/passenger-journeys.mjs)
- **Tests** [bicycle stands and dismounts](tests/cycle-parking.test.mjs)
- **Tools** [Clamaumont cycle commute](tools/cycle-commute.mjs)
- **Tests** [field-map](tests/field-map.test.mjs) · [discovery](tests/discovery.test.mjs) · [crossing details](tests/active-street.test.mjs)
- **Docs** [journey planning](docs/Journeys.md)

### Streaming and physics

Request sectors in travel order. Generate the visible streets, pack collision shapes for transfer and integrate them into the loaded world. Use east and south metres until converting to scene coordinates.

- **Source** [geo](src/geo.js) · [worker](src/worker.js) · [worker-contract](src/worker-contract.js) · [world role reader](src/world-depth/id/client/receive.js) · [station role binding](src/world-depth/id/client/bind.js) · [tiles](src/tiles.js) · [sector-stream](src/sector-stream.js) · [sector-packet](src/sector-packet.js) · [space](src/space.js) · [street-lots](src/street-lots.js)
- **Tests** [detail-stream](tests/detail-stream.test.mjs) · [sector-stream](tests/sector-stream.test.mjs) · [terrain-wait](tests/terrain-wait.test.mjs) · [sector-packet](tests/sector-packet.test.mjs) · [sector-transforms](tests/sector-transforms.test.mjs) · [space-grid](tests/space-grid.test.mjs) · [street-lots](tests/street-lots.test.mjs) · [fixture](tests/fixture.mjs) · [worker-deadline](tests/worker-deadline.test.mjs) · [worker-contract](tests/worker-contract.test.mjs) · [stream journeys](tests/stream-journey.test.mjs)

### Rendering and performance

Build mesh batches, prepare texture and label atlases, shade the scene and cull sectors. Follow the distant view and the frame timing probes when investigating stutter.

- **Source** [lens mounts, articulated lamp and shadow camera](src/vehicle-lights.js) · [road and weather lighting](src/lamp-field.js)
- **Tests** [lamp placement, beam range and transitions](tests/vehicle-lights.test.mjs)
- **Source** [scene capture](src/scene-report.js) · [local preview](src/scene-tools.js)
- **Docs** [scene inspection](docs/Scene-inspection.md)
- **Tools** [scene command](tools/scene-inspector.mjs) · [synthetic example](tools/scene-example.mjs) · [scene contract](tools/scene-validation.mjs) · [run capture contract](tools/world-depth/lab/contract.js) · [replay](tools/scene-replay.mjs) · [run capture examples](tools/world-depth/lab/examples.json) · [run capture schema](tools/world-depth/lab/owner/schema.js)
- **Tools** [proposed run](tools/world-depth/lab/owner/evaluate.js) · [refusal and retry](tools/world-depth/lab/owner/refuse.js) · [committed version](tools/world-depth/lab/owner/commit.js) · [scene binding](tools/world-depth/lab/client/bind.js) · [measured result](tools/world-depth/lab/client/present.js) · [pending request](tools/world-depth/lab/client/intent.js)
- **Tests** [run capture exchange](tests/world-depth-lab-contract.test.mjs)
- **Tools** [scene layers](tools/scene-layers.mjs) · [inspector page](tools/scene-view.mjs) · [inspector controls](tools/scene-client.js) · [packaged review](tools/scene-smoke.mjs)
- **Tests** [scene reports](tests/scene-report.test.mjs)
- **Source** [renderer](src/renderer.js) · [indoor orbit](src/room-orbit.js) · [room shadow](src/room-shadow.js) · [local-lights](src/local-lights.js) · [mesh](src/mesh.js) · [textures](src/textures.js) · [image recovery](src/image-recovery.js) · [textures-worker](src/textures-worker.js) · [shaders](src/shaders.js) · [label-atlas](src/label-atlas.js) · [sector-culling](src/sector-culling.js) · [panorama](src/panorama.js) · [graphics recovery](src/graphics-recovery.js)
- **Source** [shared skyline roofs and street fronts](src/horizon-indices.js) · [tower crown frames](src/crown-frames.js)
- **Tests** [roof and facade indexing with horizon culling](tests/horizon-indices.test.mjs) · [tower crown frames](tests/crown-frames.test.mjs)
- **Source** [aerial](src/aerial.js) · [frame-times](src/frame-times.js) · [instance-upload](src/instance-upload.js) · [performance-trace](src/performance-trace.js) · [raw trial record](src/world-depth/review/trial.js) · [benchmark-camera](src/benchmark-camera.js) · [GPU sample](src/gpu-probe.js)
- **Tests** [bounded mesh replay comparisons](tests/mesh-replay.mjs) · [mesh replay diagnostics](tests/mesh-replay.test.mjs)
- **Tests** [render](tests/render.test.mjs) · [image recovery](tests/image-recovery.test.mjs) · [mirror projection](tests/water-mirror.test.mjs) · [mesh](tests/mesh.test.mjs) · [sector-culling](tests/sector-culling.test.mjs) · [shadow replay](tests/lighting-replay.test.mjs) · [panorama](tests/panorama.test.mjs) · [aerial](tests/aerial.test.mjs) · [frame-times](tests/frame-times.test.mjs) · [performance-trace](tests/performance-trace.test.mjs) · [benchmark-camera](tests/benchmark-camera.test.mjs) · [GPU sample](tests/gpu-probe.test.mjs) · [graphics recovery](tests/graphics-recovery.test.mjs)
- **Docs** [Performance.md](docs/Performance.md)
- **Tools** [update-timings](tools/update-timings.mjs) · [scene survey](tools/scene-survey.mjs) · [stream journeys](tools/stream-journey.mjs)

### Outer Isles

Compare the walkable floors, road decks, skyline and one-metre water mask to the same atlas survey. Check the island station and the selected platform level when a passenger changes lines or resumes a save.

- **Source** [isles](src/isles.js) · [spans](src/isle-craft.js) · [roads](src/isle-roads.js) · [landforms](src/isle-landforms.js) · [sea stack profiles](src/sea-stacks.js) · [skyline](src/isle-skyline.js)
- **Source** [halls](src/isle-buildings.js) · [plazas](src/isle-squares.js) · [industry](src/isle-industry.js) · [stadium](src/isle-stadium.js) · [transit](src/isle-transit.js) · [carriages](src/isle-carriages.js)
- **Tests** [sectors and movement](tests/isles.test.mjs) · [services and arrivals](tests/island-transit.test.mjs)

### Floodplains and tidal surveys

Match a wet or dry metre on the walkable terrain to its painted surface. The game clock drives both the shoreline used for movement and the shader. Check the Kaldvik horizon against the same survey as the nearby rock.

- **Source** [waterscapes](src/waterscapes.js) · [current field](src/water-current.js) · [bank cover](src/bank-cover.js) · [fjord](src/fjord.js)
- **Tests** [waterscapes](tests/waterscapes.test.mjs) · [current, helm and swimmer](tests/water-current.test.mjs) · [bank cover](tests/bank-cover.test.mjs) · [fjord](tests/fjord.test.mjs)

### Land and water

Sample the shared height and water surveys, bend road surfaces, blend banks and lay rocks and ground cover. Use the same support surface for walking and swimming.

- **Tests** [river-crossing](tests/river-crossing.test.mjs) · [deck supports and vehicles](tests/bridge-supports.test.mjs)
- **Source** [mountain pass](src/mountain-pass.js) · [riverbed](src/riverbed.js) · [submerged terrain](src/seafloor.js) · [wave spectrum](src/waves.js) · [water surface](src/water-surface.js) · [water mirror](src/water-mirror.js) · [joined columns](src/water-columns.js) · [wake tracks](src/wake.js) · [spray](src/spray.js) · [underwater bed](src/underwater.js) · [river-bridges](src/river-bridges.js) · [ground](src/ground.js) · [relief](src/relief.js) · [roadbed](src/roadbed.js) · [basins](src/basins.js) · [falls](src/falls.js) · [canyons](src/canyons.js) · [geomorphology](src/geomorphology.js) · [rock bands](src/vaults.js) · [passage collision](src/rock-space.js) · [shore](src/shore.js) · [karst](src/karst.js) · [talus](src/talus.js) · [ground-cover](src/ground-cover.js)
- **Source** [meadow](src/meadow.js) · [furrows](src/furrows.js) · [road-profile](src/road-profile.js) · [road margins](src/road-edge.js) · [shop approaches](src/shop-aprons.js) · [private paving](src/home-courts.js)
- **Tests** [road margins](tests/road-edge.test.mjs) · [urban side streets](tests/town-pavements.test.mjs) · [shop approaches](tests/shop-aprons.test.mjs) · [private paving](tests/home-courts.test.mjs)
- **Tools** [street edges in twelve centres](tools/street-edges.mjs)
- **Tests** [ground-surface](tests/ground-surface.test.mjs) · [ocean contacts](tests/seafloor.test.mjs) · [flow through lake sills](tests/overflow.test.mjs) · [water motion](tests/waves.test.mjs) · [wake and spray](tests/wake.test.mjs) · [submerged geometry](tests/underwater.test.mjs) · [bank surveys](tests/water-columns.test.mjs) · [rolling roads](tests/countryside.test.mjs) · [ground-cover](tests/ground-cover.test.mjs) · [roadbed](tests/roadbed.test.mjs) · [mountain passes](tests/mountain-passes.test.mjs) · [basins](tests/basins.test.mjs) · [closed water](tests/closed-water.test.mjs) · [falls](tests/falls.test.mjs) · [fall-ground](tests/fall-ground.test.mjs) · [canyons](tests/canyons.test.mjs) · [geomorphology](tests/geomorphology.test.mjs) · [walkable voids](tests/vaults.test.mjs) · [structural relief](tests/structures.test.mjs) · [worker survey assertions](tests/form-surface.mjs) · [slope movement](tests/mass-movement.test.mjs) · [canyon-ground](tests/canyon-ground.test.mjs) · [karst](tests/karst.test.mjs) · [sediment](tests/sediment.test.mjs) · [meadow](tests/meadow.test.mjs) · [road-profile](tests/road-profile.test.mjs)

### Seasons and light

Advance local weather, snow and light. Inspect sky controls, drifting frost, particles and smoke.

- **Tests** [render state and cache bounds](tests/room-daylight-view.test.mjs)
- **Source** [neighbouring gables and sky blockage](src/daylight/neighbours.js)
- **Source** [aperture state](src/daylight/cuts.js) · [sky transfer](src/daylight/field.js) · [lamp coverage](src/daylight/lamps.js) · [daylight shading](src/daylight/finish.js) · [storey atlas](src/daylight/layout.js) · [room coverage](src/daylight/plan.js) · [near-room light state](src/daylight/view.js)
- **Tests** [windows, openings and update bounds](tests/room-daylight.test.mjs) · [lamp coverage](tests/room-lamps.test.mjs)
- **Source** [rain and exposure](src/weather-cover.js) · [camera precipitation](src/weather-cover-view.js) · [shelter search and directions](src/weather-guide.js) · [covered passages](src/weather-walks.js)
- **Tests** [cabins, travel and roof limits](tests/weather-cover.test.mjs)
- **Source** [climate](src/climate.js) · [weather](src/weather.js) · [sky](src/sky.js) · [sky-controls](src/sky-controls.js) · [frost](src/frost.js) · [effects](src/effects.js) · [plumes](src/plumes.js) · [fire](src/fire.js)
- **Source** [density](src/density.js) · [traces](src/traces.js) · [awning runoff](src/awning.js) · [shop lighting](src/shop-light.js)
- **Tests** [climate](tests/climate.test.mjs) · [climate-cycle](tests/climate-cycle.test.mjs) · [flow-layers](tests/flow-layers.test.mjs) · [rain and storefronts](tests/shop-weather.test.mjs)

### Military compounds

Use the mapped perimeter to place the command post, its support compounds and the outer stations. Check the field map, cover, guards, vehicle bays and supply cases together. Keep the lift, underground floor and return arrows aligned across sector reloads. The MX-4 and Kestrel share gun controls and impact checks. Each vehicle keeps its own ammunition and heat.

- **Source** [survey and lanes](src/military-plan.js) · [regional search](src/military-search.js) · [foundations and paint](src/military-ground.js) · [assembly](src/military-site.js) · [field map and minimap](src/military-chart.js)
- **Source** [wire and cordon](src/military-boundary.js) · [checkpoints](src/military-gates.js) · [barriers and tanks](src/military-cover.js) · [towers](src/military-towers.js) · [vehicle yards and pumps](src/military-convoy.js) · [service vehicles](src/military-vehicles.js)
- **Source** [hangars and command vault](src/military-stores.js) · [tents and landing pads](src/military-shelters.js) · [weather and blast cover](src/military-roofs.js) · [signals equipment](src/underworld-command.js)
- **Source** [Command lift](src/military-lift.js) · [B-40 wing layouts](src/military-wings.js) · [perimeter and routes](src/military-maze-plan.js) · [structure and guards](src/military-maze.js) · [rooms and reserves](src/military-maze-rooms.js) · [staff and service rooms](src/military-interior.js)
- **Source** [guard posts](src/military-roster.js) · [Survival groups and boarding](src/military-encounters.js) · [Glenfield Horde deployment and uniforms](src/military-horde.js) · [searchable cases](src/military-cases.js) · [case contents and vehicle reloads](src/stock/military.js)
- **Source** [mounted weapon state](src/mount-core.js) · [seat controls](src/mount-controls.js) · [tracking and traverse](src/mount-aim.js) · [gunner camera](src/mount-camera.js) · [sight and ammunition display](src/mount-hud.js)
- **Source** [weapon hardpoints](src/mount-layout.js) · [turret and chin gun](src/mount-view.js) · [fire and rearming](src/mounted-weapons.js) · [shot paths and damage](src/mount-impact.js) · [tracers and trails](src/mount-traces.js)
- **Tests** [seat controls](tests/mount-controls.test.mjs) · [mounted fire](tests/mounted-weapons.test.mjs) · [hits and cover](tests/mount-impact.test.mjs) · [moving mounts](tests/mount-view.test.mjs) · [tracer budget](tests/mount-traces.test.mjs)
- **Tests** [driving and cargo](tests/military-vehicles.test.mjs) · [B-40 generation](tests/military-maze.test.mjs) · [lift journey](tests/military-lift.test.mjs)
- **Tests** [full installation](tests/military-zone.test.mjs) · [cover](tests/military-cover.test.mjs) · [towers](tests/military-towers.test.mjs) · [vehicles](tests/military-convoy.test.mjs) · [canvas](tests/military-shelters.test.mjs) · [climate](tests/military-roofs.test.mjs) · [supplies and saves](tests/military-stock.test.mjs)

### City levels and stations

Connect hillside thresholds, stair flights and raised gardens. Keep the arcade and S1 lifts, station deck and upper road on the surveyed floor.

- **Source** [metro field visits](src/underworld-visits.js) · [network board](src/underworld-map.js) · [street openings](src/underworld-cut.js) · [underground contacts](src/underworld-space.js) · [bores](src/underworld-tunnel.js)
- **Source** [metro concourse, train and shelter signs](src/underworld-signs.js)
- **Tests** [local station directions and service records](tests/underworld-signs.test.mjs)
- **Source** [street entrances](src/underworld-entrance.js) · [station circulation](src/underworld-station.js) · [concourse](src/underworld-hall.js) · [restricted shelter](src/underworld-annex.js) · [platform](src/underworld-platform.js) · [carriages](src/underworld-train.js) · [station crowds and stock](src/underworld-encounters.js) · [multi-level pursuit](src/underworld-navigation.js)
- **Source** [service gallery and bunker signs](src/underworld-works.js)
- **Tests** [branch signs, fixed plan names and reserve cases](tests/underworld-works.test.mjs)
- **Source** [trackside passages](src/underworld-branch.js) · [service machinery](src/underworld-machinery.js) · [reserve cases](src/underworld-reserves.js)
- **Tests** [branch traversal](tests/underworld-branch.test.mjs) · [Signals Command vehicles](tests/underworld-motorpool.test.mjs) · [reserve stock](tests/underworld-reserves.test.mjs) · [floor plan](tests/underworld-minimap.test.mjs) · [bunker map and room visibility](tests/bunker-plan.test.mjs) · [map](tests/underworld-map.test.mjs) · [station](tests/underworld-station.test.mjs) · [shelter access](tests/underworld-annex.test.mjs) · [street access](tests/underworld-access.test.mjs) · [Survival visits](tests/underworld-visits.test.mjs) · [graded railway](tests/underworld-tunnel.test.mjs) · [overlapping floors](tests/underworld-space.test.mjs) · [encounters](tests/underworld-encounters.test.mjs) · [tunnel packs](tests/tunnel-packs.test.mjs) · [through journey](tests/underworld-journey.test.mjs)
- **Docs** [Underworld field guide and verification](docs/Underworld.md)
- **Tests** [journey coordination](tests/net-journey.test.mjs) · [station checkpoint](tests/net-platform.test.mjs)
- **Tools** [client aiming](tools/net-defence.mjs) · [station routes](tools/underworld-route.mjs) · [socket journey](tools/net-journey.mjs) · [two-player journey](tools/underworld-journey.mjs) · [dedicated server replay](tools/underworld-session.mjs) · [two-client check](tools/underworld-coop.mjs) · [field atlas](tools/underworld-atlas.mjs) · [map and planner](tools/underworld.html) · [interchange routes](tools/underworld-flow.mjs) · [station audit](tools/underworld-walk.mjs) · [branch audit](tools/underworld-expedition.mjs)
- **Source** [hillside](src/hillside.js) · [city-levels](src/city-levels.js) · [levels](src/levels.js) · [deck and tunnel clearance](src/road-clearance.js) · [monorail](src/monorail.js) · [observation deck](src/observation-deck.js)
- **Tests** [hillside](tests/hillside.test.mjs) · [interchange](tests/interchange.test.mjs) · [road cameras and sight lines](tests/road-clearance.test.mjs) · [observation deck](tests/observation-deck.test.mjs)

### Port and university

Walk quays and customs offices, read berth markings and cargo. Traverse covered campus walks and the rooms around each quad.

- **Source** [utilities](src/utilities.js) · [power-yard](src/power-yard.js) · [water-yard](src/water-yard.js) · [service-yard](src/service-yard.js)
- **Tests** [utilities](tests/utilities.test.mjs) · [power-yard](tests/power-yard.test.mjs) · [water-yard](tests/water-yard.test.mjs) · [service-yard](tests/service-yard.test.mjs)
- **Source** [port](src/port.js) · [freight-yard](src/freight-yard.js) · [university](src/university.js)
- **Tests** [port](tests/port.test.mjs) · [university](tests/university.test.mjs)

### Dam and canal quarter

Resolve crest crossings, the turbine hall, fields below the sea, canal buildings and bridge decks. Sample the W1 loop and its moving waterbus.

- **Source** [hydropower](src/hydropower.js) · [lowlands](src/lowlands.js) · [waterbus](src/waterbus.js)
- **Tests** [hydropower](tests/hydropower.test.mjs) · [lowlands](tests/lowlands.test.mjs)

### Abbey and old works

Build the cliff stair, cloister, hermitage and public interiors. Follow old roads through abandoned homes and industrial shells to the quarry floor.

- **Source** [abbey](src/abbey.js) · [ghost](src/ghost.js)
- **Tests** [abbey](tests/abbey.test.mjs) · [ghost](tests/ghost.test.mjs)

### Settlement edges and remote sites

Follow the atlas parcel from its road gate into the shared building and fuel systems. Sector ownership, water access, utility fixtures and distant silhouettes use the same parcel frame.

- **Source** [parcel routing](src/outskirts/build.js) · [shared fittings and ownership](src/outskirts/site.js) · [power, water and communications](src/outskirts/installations.js) · [camp, ruins and lay-by](src/outskirts/shelters.js) · [homes, trade and road stops](src/outskirts/frontage.js) · [industrial yards and quarries](src/outskirts/industry.js) · [blasted stone and contact edges](src/outskirts/quarry.js) · [distant silhouettes](src/outskirts/horizon.js)
- **Source** [ground wear, pads and wheel tracks](src/outskirts/paint.js) · [workshop cladding](src/outskirts/cladding.js) · [roaming infected and wildlife](src/outskirts/encounters.js)
- **Source** [trail signs and arrival names](src/outskirts/arrival.js)
- **Tests** [site access, supplies and replay](tests/outskirts.test.mjs) · [population, wildlife and route clearance](tests/outskirts-population.test.mjs)

### Passenger travel

Handle station departures and arrival points. Move between timed fast travel and continuous journeys on S1 and W1, including boarding and camera changes.

- **Source** [needs and earlier services](src/passenger/check.js) · [companion clearance](src/passenger/landing.js) · [departure advice](src/passenger/panel.js) · [saved stops and parking](src/passenger/stubs.js)
- **Tests** [costs, risk, stubs and replication](tests/passenger-tickets.test.mjs) · [ticket and station coordinate isolation](tests/role-destination-identity.test.mjs) · [crews on lifts and island platforms](tests/crew-platform.test.mjs)
- **Source** [Russian stair portals](src/russian-metro.js) · [Russian platform roofs and signs](src/russian-rail.js)
- **Tests** [Russian metro and rail stations](tests/russian-stations.test.mjs)
- **Source** [Arabic platform fittings](src/arabian-rail.js) · [rail shelters](src/arabian-rail-roofs.js)
- **Tests** [Arabic rail decks and route signs](tests/arabian-rail.test.mjs)
- **Source** [Arabic ticket halls and clock lanterns](src/arabian-tickets.js)
- **Tests** [ticket hall signs, entrance clearance and skyline](tests/arabian-tickets.test.mjs)
- **Source** [Arabic metro roundels](src/arabian-metro.js) · [entrance arcades](src/arabian-metro-arches.js) · [vaults and pavilions](src/arabian-metro-vaults.js)
- **Tests** [Arabic metro architecture and service access](tests/arabian-metro.test.mjs)
- **Source** [regional station styles](src/station-styles.js) · [Russian station architecture](src/russian-tickets.js)
- **Tests** [regional station signs](tests/station-styles.test.mjs) · [Russian ticket halls and notice replay](tests/russian-tickets.test.mjs)
- **Source** [ticket counter and shared interior lettering](src/ticket-captions.js)
- **Tests** [printed station captions](tests/ticket-captions.test.mjs)
- **Source** [transit](src/transit.js) · [train-trip](src/train-trip.js) · [loading a destination](src/travel-load.js) · [terminus](src/terminus.js) · [rail platforms](src/rail-platform.js)
- **Tests** [transit](tests/transit.test.mjs) · [restored passenger tickets](tests/world-depth-veh-05-revalidate.test.mjs) · [station role recovery](tests/role-stations.test.mjs) · [role requests and stale replies](tests/role-presentation.test.mjs) · [live role recovery](tests/role-live-world.test.mjs) · [interrupted journeys](tests/travel-load.test.mjs) · [touring](tests/touring.test.mjs) · [surface boarding](tests/rail-platforms.test.mjs)
- **Tools** [street to train](tools/railway-walk.mjs)
- **Docs** [surface trains](docs/Railways.md)

### Streets and public spaces

Draw rights of way, roadside furniture, lights, boundaries and gardens. Place special sites, fountains and landmarks with room for foot traffic. Garden boundaries keep the rounded hedge ends and close foliage in separate breakable ranges. Each gate has its own planting seed for matching pots, with soil and rooted plants in the base mesh and rolled rims in the detail mesh. Plots reserve walkable decks and raised beds for garden props and wild planting. Gardens place searches and exchanges in the original order before moving equipment clear of beds and decks. A cramped lot keeps the original search if no better site fits.

- **Tests** [city-parking](tests/city-parking.test.mjs) · [street debris](tests/street-debris.test.mjs)
- **Source** [streets](src/streets.js) · [urban roundabouts](src/urban-roundabout.js) · [approach paving](src/roundabout-paving.js) · [junctions](src/junctions.js) · [ramp landings](src/junction-ramps.js) · [parking](src/parking.js) · [roadside](src/roadside.js) · [streetlights](src/streetlights.js) · [frontage](src/frontage.js) · [local print editions](src/print-editions.js) · [boundaries](src/boundaries.js) · [plots](src/plots.js) · [gardens](src/gardens.js) · [garden-props](src/garden-props.js)
- **Source** [side and rear wall placement](src/backyards.js) · [household work, deliveries and service paving](src/yard-props.js) · [supply positions and contents](src/yard-finds.js)
- **Tests** [yard clearance, detail streaming, supplies and geometry budget](tests/backyards.test.mjs)
- **Source** [road life](src/road-life.js) · [street actors](src/street-actors.js) · [street debris](src/street-debris.js)
- **Tools** [through streets in twelve centres](tools/through-streets.mjs)
- **Tests** [road life](tests/road-life.test.mjs) · [A57 kerbside clearance across a late sector](tests/kerb-passage.test.mjs)
- **Source** [outdoor court measurements and markings](src/pitch-layout.js) · [net, goals and backboards](src/pitch-equipment.js)
- **Tests** [court alignment, slope, sector ownership and access](tests/pitch-layout.test.mjs)
- **Source** [fountains](src/fountains.js) · [landmarks](src/landmarks.js) · [harbour light](src/harbour-light.js) · [sites](src/sites.js) · [worksite](src/worksite.js) · [market](src/market.js) · [market styles](src/market-style.js) · [courtyards](src/courtyards.js) · [grounds](src/grounds.js) · [signals](src/signals.js)
- **Source** [courtyard seats and neighbours](src/courtyard-meeting.js) · [courtyard arrivals from the Field Map](src/world-depth/activities/episodes/courtyard.js)
- **Tests** [courtyard directions, joining and coming back](tests/courtyard-meeting.test.mjs)
- **Tests** [market square paving](tests/square-paving.test.mjs) · [market furniture on slopes](tests/market-footings.test.mjs)
- **Tests** [plots](tests/plots.test.mjs) · [urban roundabouts](tests/urban-roundabout.test.mjs) · [approach paving](tests/roundabout-paving.test.mjs) · [junctions](tests/junctions.test.mjs) · [streetlights](tests/streetlights.test.mjs) · [landmarks](tests/landmarks.test.mjs) · [harbour light](tests/harbour-light.test.mjs) · [courtyards](tests/courtyards.test.mjs) · [specials](tests/specials.test.mjs) · [works](tests/works.test.mjs) · [signals](tests/signals.test.mjs)

### English villages

Follow the English countryside walks from the atlas street plan through the sector meshes to the collision and interaction data.

- **Source** [cottage fronts](src/shire-cottages.js) · [limestone, thatch and stone slates](src/shire-materials.js) · [texture relief](src/shire-relief.js) · [casements](src/shire-windows.js) · [hinged leaves](src/shire-doors.js) · [shop fronts](src/shire-shops.js) · [inn signs and boards](src/shire-signs.js)
- **Source** [roof survey](src/shire-roof-form.js) · [surfaces and support](src/shire-roofs.js) · [stacks and pots](src/shire-roof-flues.js) · [dormers](src/shire-roof-lights.js) · [verges and eaves](src/shire-roof-verges.js)
- **Source** [room finishes](src/shire-interiors.js) · [vault and beams](src/shire-interiors-vault.js) · [hearth](src/shire-interiors-hearth.js) · [local fittings](src/shire-interiors-stock.js) · [shops and bars](src/shire-interiors-trade.js) · [interior details](src/shire-interiors-art.js)
- **Source** [parish church](src/shire-church.js) · [belfry](src/shire-church-tower.js) · [openings and tracery](src/shire-church-stonework.js) · [lancets](src/shire-church-bays.js) · [stained glass](src/shire-church-glass.js) · [lychgate and headstones](src/shire-church-yard.js)
- **Source** [stone bridges](src/shire-bridge.js) · [arch clearance](src/shire-bridge-profile.js) · [voussoirs and piers](src/shire-bridge-vault.js) · [banks and reeds](src/shire-bridge-banks.js)
- **Source** [lanes](src/shire-lanes.js) · [frontage survey](src/shire-lanes-plan.js) · [wildflowers](src/shire-lanes-verge.js) · [pump and seats](src/shire-green.js) · [wayfinding and furniture](src/shire-village.js)
- **Source** [garden walls](src/shire-boundaries.js) · [roadsters](src/shire-bicycle.js) · [kitchen gardens](src/shire-gardens.js) · [roses and ivy](src/shire-planting.js) · [orchards and oaks](src/shire-trees.js) · [pollard willows](src/shire-willow.js) · [lawns and field edges](src/shire-landscape.js) · [five-bar gate](src/shire-field-gate.js) · [sheep and cattle](src/shire-herds.js)
- **Tests** [village](tests/shire-village.test.mjs) · [roofs](tests/shire-roofs.test.mjs) · [interiors](tests/shire-interiors.test.mjs) · [church](tests/shire-church.test.mjs) · [bridge](tests/shire-bridge.test.mjs) · [lanes](tests/shire-lanes.test.mjs) · [green](tests/shire-green.test.mjs) · [herds](tests/shire-herds.test.mjs) · [texture plates](tests/shire-relief.test.mjs) · [foliage](tests/shire-foliage.test.mjs) · [riparian trees](tests/shire-willow.test.mjs) · [roadsters](tests/shire-bicycle.test.mjs)

### Regional architecture

- **Source** [Arabic-language schools and hospitals](src/venues/arabian-campuses.js) · [gateways and emblems](src/venues/arabian-campus-gates.js) · [campus doors](src/venues/arabian-campus-door.js) · [roof landmarks and sun screens](src/venues/arabian-campus-roofs.js)
- **Tests** [Arabic-language school and hospital entrances, shade and roof access](tests/arabian-campuses.test.mjs)
- **Source** [Arabic public landmarks](src/arabian-civic.js) · [mosque domes](src/venues/arabian-mosques.js) · [minarets and lamps](src/venues/arabian-minarets.js) · [portal and arcades](src/venues/arabian-prayer-fronts.js) · [inlaid doors](src/venues/arabian-prayer-door.js)
- **Source** [site selection](src/venues/sites.js) · [structure and silhouette](src/venues/structure.js) · [worship](src/venues/worship.js) · [fronts](src/venues/fronts.js) · [sanctuary fittings](src/venues/sanctuary.js) · [nave fittings](src/venues/naves.js) · [choir vaults](src/venues/choirs.js) · [street visits](src/venues/visits.js)
- **Source** [prayer halls](src/venues/prayer-halls.js) · [fittings](src/venues/prayer-fittings.js) · [domes and arcades](src/venues/prayer-vaults.js) · [temple ceilings](src/venues/temple-vaults.js)
- **Source** [schools and medicine](src/venues/education.js) · [campus canopies](src/venues/campus.js) · [entrance details](src/venues/porticos.js) · [pavilion geometry](src/venues/pavilions.js)
- **Source** [school and hospital plans](src/venues/campus-layout.js) · [teaching equipment](src/venues/academic-rooms.js) · [emergency and play bays](src/venues/care-bays.js)
- **Tests** [campus interiors, seating and circulation](tests/campus-interiors.test.mjs)
- **Source** [public leases](src/venues/leases.js) · [community buildings](src/venues/community.js) · [community rooms](src/venues/community-rooms.js)
- **Source** [sport and recreation](src/venues/sport.js) · [sports equipment](src/venues/sport-rooms.js) · [gymnasium court and spectator deck](src/venues/gymnasium.js) · [basketball fixtures](src/venues/basketball.js) · [gymnasium checks](tests/gymnasium.test.mjs)
- **Source** [works and depots](src/venues/industry.js) · [factory entrances](src/venues/factory-front.js) · [industrial machinery](src/venues/machines.js) · [loading bays and cold storage](src/venues/dispatch.js)
- **Tests** [freight hall approaches, wholesale stock and drawing budgets](tests/dispatch.test.mjs)
- **Source** [hospitality and the cycle showroom](src/venues/hospitality.js) · [hospitality and cycling fixtures](src/venues/guest-fixtures.js)
- **Source** [specialist shops](src/venues/specialty.js) · [shop displays and equipment](src/venues/specialty-fixtures.js)
- **Source** [high street frontages](src/venues/high-street.js) · [markets and produce shops](src/venues/markets.js) · [market counters and equipment](src/venues/market-fixtures.js)
- **Source** [summit and platform sites](src/venues/waystation-sites.js) · [shelters and station buildings](src/venues/waystations.js) · [ticket machines, ferry displays and cabin desk equipment](src/venues/waystation-kit.js)
- **Source** [air freight halls, highway sales counters and motels](src/venues/transport.js)
- **Tests** [farm storage, inventory and sector boundaries](tests/farm-stores.test.mjs)
- **Source** [field stations and renewable power](src/venues/field-stations.js) · [field equipment](src/venues/field-fittings.js)
- **Source** [detached homes, masonry and timber gables](src/venues/homes.js)
- **Source** [fire, police, postal and banking buildings](src/venues/services.js) · [service fittings](src/venues/service-fittings.js) · [opening venue doors](src/venues/doors.js)
- **Source** [shopping mall and atrium](src/venues/mall.js) · [mall shop counters](src/venues/mall-shops.js)
- **Source** [civil defence bunker and refuge fixtures](src/venues/bunker.js) · [explored level and floor controls](src/bunker-plan.js)
- **Source** [Russian farm and field buildings](src/russian-farms.js) · [porches and signs](src/russian-farm-porches.js) · [gables and grain elevators](src/russian-farm-roofs.js)
- **Tests** [Russian farm access, stores and roof geometry](tests/russian-farms.test.mjs)
- **Tests** [windmill sail geometry and horizon](tests/farm-sails.test.mjs)
- **Source** [farmyard buildings and roof profiles](src/venues/farms.js) · [farm doors and porches](src/venues/farm-front.js) · [farm tools](src/venues/farm-tools.js)
- **Tests** [Arabic-language mosque entrances and skyline](tests/arabian-mosques.test.mjs)
- **Source** [regional farm exteriors](src/farm-buildings.js) · [farm and field station door awnings](src/venues/farm-awning.js)
- **Source** [Chinese farm porches and working fronts](src/chinese-farms.js) · [tiled gables](src/chinese-farm-roofs.js) · [sail mills and drying kilns](src/chinese-farm-machinery.js)
- **Source** [Chinese field workshops, greenhouse trim and utility canopies](src/chinese-field-stations.js)
- **Tests** [Chinese station equipment, pierced walls and farm storage](tests/chinese-field-stations.test.mjs)
- **Source** [Chinese farmyard sheds and loading bays](src/chinese-farm-sheds.js)
- **Tests** [Chinese outbuilding doors, deck and loading bay clearance](tests/chinese-farm-sheds.test.mjs)
- **Tests** [Chinese farm roofs, sign clearance and working entrances](tests/chinese-farms.test.mjs)
- **Tests** [farm exterior dispatch, roof and shelter continuity](tests/farm-buildings.test.mjs)
- **Tests** [landmark placements](tests/venues.test.mjs) · [venue geometry and playable door approaches](tests/venue-fixture.mjs) · [civic buildings](tests/venue-civic.test.mjs) · [public services and industry](tests/venue-services.test.mjs) · [high street, hotel floors and malls](tests/venue-shops.test.mjs) · [worship sites and upper galleries](tests/naves.test.mjs)
- **Tools** [tour survey](tools/venue-survey.mjs)
- **Docs** [Building atlas](docs/Building-atlas.md)

Resolve districts, neighbourhood styles and local signs. Turn footprints into urban shells, roof profiles, facades, shopfronts and region-specific details. For street links, `streetStart` in the architectural studies uses the fitted lot and the same entrance placement as the game. The integration test walks into and back out of every study address.

- **Source** [AAT facade](src/aat-facades.js) · [substructure](src/aat-foundations.js) · [masonry](src/aat-masonry.js) · [roof](src/aat-roofs.js) · [terraces](src/aat-terraces.js) · [round dwellings](src/aat-round.js) · [styles](src/aat-styles.js)
- **Source** [court gardens](src/aat-courts.js) · [entrances](src/aat-entrance.js) · [rainwater collection](src/aat-rain.js)
- **Source** [window recesses and household dressing](src/window-dressing.js)
- **Tests** [household panes and study colours](tests/window-dressing.test.mjs)
- **Source** [downpipes and ground staining](src/wall-rain.js)
- **Tests** [rain marks and post shrubs](tests/wall-rain.test.mjs)
- **Tests** [courts](tests/aat-courts.test.mjs) · [entrances](tests/aat-entrance.test.mjs) · [rainwater](tests/aat-rain.test.mjs)
- **Source** [stair fittings](src/aat-stairs.js) · [room layout](src/aat-layouts.js)
- **Tests** [integration](tests/architecture-integration.test.mjs) · [parcel rendering](tests/architecture-pixels.test.mjs) · [render ranges](tests/render-ranges.mjs) · [pixels](tests/architecture-pixels.json) · [facades](tests/aat-facades.test.mjs) · [masonry](tests/aat-masonry.test.mjs) · [terraces](tests/aat-terraces.test.mjs) · [roofs](tests/aat-roofs.test.mjs) · [round dwellings](tests/aat-round.test.mjs) · [interiors](tests/aat-interiors.test.mjs)
- **Tools** [architectural studies](tools/architecture-study.mjs) · [CPU renderer](tools/architecture-render.mjs)
- **Tools** [lab build](tools/architecture-lab.mjs) · [lab controls](tools/architecture-view.js) · [lab layout](tools/architecture-lab.html) · [world addresses](tools/architecture-places.json)
- **Source** [mill window hoods](src/chinese-mill-hoods.js) · [factory street walls](src/works-fronts.js) · [ventilators and factory glazing](src/works-bays.js) · [mill gable flashings and exhausts](src/chinese-mill-ends.js) · [mill loading eaves](src/chinese-mill-eaves.js) · [pierced parapets and exhausts](src/chinese-mill-screens.js) · [foundry glazing and heating mains](src/russian-foundries.js) · [depot intakes](src/arabian-depot-walls.js) · [reflective roof coatings](src/arabian-depot-finish.js) · [rooftop plant](src/works-roofs.js) · [foundry boilers and lanterns](src/russian-factory-plant.js) · [factory roof lights](src/russian-factory-roofs.js)
- **Tests** [window hoods and loading clearances](tests/chinese-mill-hoods.test.mjs) · [regional industry](tests/works-districts.test.mjs) · [mill gable roof supports](tests/chinese-mill-ends.test.mjs) · [eave and loading clearances](tests/chinese-mill-eaves.test.mjs) · [screen supports and window gaps](tests/chinese-mill-screens.test.mjs) · [foundry clearances and spans](tests/russian-foundries.test.mjs) · [boiler supports](tests/russian-factory-plant.test.mjs) · [glazing and night shifts](tests/russian-factory-roofs.test.mjs) · [depot clearances and roof surveys](tests/arabian-depots.test.mjs)
- **Source** [district visits](src/district-visits.js) · [district finishes](src/district-palette.js) · [commercial towers](src/commercial-towers.js) · [facade clearance](src/facade-space.js) · [neighbourhood walls](src/neighbourhood-walls.js) · [neighbourhood on the horizon](src/neighbourhood-view.js) · [Chinese housing](src/chinese-housing.js) · [Chinese lane houses](src/chinese-lanes.js) · [Chinese fire walls](src/chinese-gables.js) · [District doors](src/neighbourhood-doors.js) · [balcony fittings](src/balcony-fittings.js) · [tower envelopes](src/tower-envelope.js) · [tower glass](src/tower-glass.js)
- **Source** [panel series and skyline](src/russian-panels.js) · [estate facades](src/russian-estates.js) · [cross walls and insulated end bays](src/russian-reveals.js) · [repeating stair cores](src/russian-cores.js) · [loggias and balcony glazing](src/russian-loggias.js) · [steel entrance doors](src/russian-doors.js) · [Russian addresses, shop signs and gateposts](src/russian-signs.js) · [evacuation sheets](src/russian-notices.js)
- **Tests** [Russian apartment estates](tests/russian-estates.test.mjs) · [apartment reveals](tests/russian-reveals.test.mjs) · [stair cores](tests/russian-cores.test.mjs) · [Russian notices](tests/russian-notices.test.mjs)
- **Source** [Chinese waterfront galleries](src/chinese-waterfront.js) · [bank survey](src/chinese-banks.js) · [stone landings](src/chinese-landings.js)
- **Tests** [Chinese waterfront](tests/chinese-waterfront.test.mjs)
- **Source** [Covered shopping streets](src/chinese-arcades.js) · [Shophouse galleries and parapets](src/chinese-shophouses.js)
- **Tests** [Chinese retail arcades](tests/chinese-arcades.test.mjs)
- **Source** [timber walls and porch](src/russian-timber.js) · [carved window cases](src/russian-casings.js) · [gable boards and roofline](src/russian-verges.js) · [swept eaves and vaulted attic grilles](src/russian-eaves.js) · [upper galleries](src/russian-upper-bays.js) · [cottage dormers](src/russian-cottages.js) · [stove flues](src/russian-stoves.js)
- **Tests** [Russian timber streets](tests/russian-timber.test.mjs) · [swept and earthen cottage roofs](tests/russian-eaves.test.mjs) · [cottage roof profiles](tests/russian-cottages.test.mjs)
- **Source** [Chinese roof coverings](src/chinese-coverings.js)
- **Tests** [Chinese roof materials and ridge caps](tests/chinese-coverings.test.mjs)
- **Source** [Shikumen stone door surrounds](src/chinese-lane-portals.js)
- **Tests** [Shutter, address and brace clearance](tests/chinese-lane-portals.test.mjs)
- **Source** [Shikumen street gables](src/chinese-lane-gables.js) · [stepped rear and side returns](src/chinese-lane-ends.js)
- **Tests** [Lane roof clearance and distant gable profiles](tests/chinese-lane-gables.test.mjs) · [folded wings and attic vents](tests/chinese-lane-ends.test.mjs)
- **Source** [Lilong hipped ends and upper-storey rain ledges](src/chinese-hip-returns.js)
- **Tests** [Hip support, glazing clearance and distant profiles](tests/chinese-hip-returns.test.mjs)
- **Source** [Chinese village ridges and gables](src/chinese-village-roofs.js) · [loft windows and stove flues](src/chinese-lofts.js)
- **Tests** [Chinese village arrivals and roof clearance](tests/chinese-villages.test.mjs)
- **Source** [Chinese homestead side eaves and reed awnings](src/chinese-village-shades.js)
- **Tests** [Glazing, crop rails, planting and walking clearance](tests/chinese-village-shades.test.mjs)
- **Source** [Russian pressure tanks and cottage air shafts](src/russian-roof-services.js) · [flue banks](src/russian-flues.js) · [folded dormer hoods](src/russian-dormers.js)
- **Tests** [roof service clearance and shared profiles](tests/russian-roof-services.test.mjs) · [occupied ridge clearances](tests/russian-flues.test.mjs) · [dormer setbacks](tests/russian-dormers.test.mjs)
- **Source** [Chinese apartment water tanks and solar heaters](src/chinese-roof-tanks.js)
- **Tests** [Chinese rooftop water services](tests/chinese-roof-tanks.test.mjs)
- **Source** [Chinese apartment balcony frames and upper floors](src/chinese-estate-frames.js)
- **Tests** [Structural lighting, balcony and roof clearance](tests/chinese-estate-frames.test.mjs)
- **Source** [Chinese estate facing tile, balcony bases and transfer courses](src/chinese-estate-wings.js)
- **Tests** [Compound finishes, glazed openings and balcony beams](tests/chinese-estate-wings.test.mjs)
- **Source** [Hipped loggia roofs on earlier Chinese estates](src/chinese-estate-caps.js)
- **Tests** [Roof profile, orientation and terrace access](tests/chinese-estate-caps.test.mjs)
- **Source** [Chinese work-unit landings and enclosed balconies](src/chinese-walkups.js)
- **Tests** [Walkup loggias, windows and shop mezzanines](tests/chinese-walkups.test.mjs)
- **Source** [Tiled entrance hoods on Chinese housing rows](src/chinese-row-doors.js)
- **Tests** [Post bearings, door controls and adjoining panes](tests/chinese-row-doors.test.mjs)
- **Source** [Chinese entrance and landing lights](src/chinese-entry-lights.js)
- **Tests** [Fixture supports and illuminated area](tests/chinese-entry-lights.test.mjs)
- **Source** [Chinese apartment entrances and balcony shades](src/chinese-estate-street.js)
- **Tests** [Garage controls, clear headroom and balcony awnings](tests/chinese-estate-street.test.mjs)
- **Source** [upland and port apartment cisterns](src/arabian-roof-tanks.js)
- **Tests** [Arabic rooftop water fittings and wall taps](tests/arabian-roof-tanks.test.mjs)
- **Source** [Chinese housing skyline](src/chinese-skyline.js) · [street and panorama eaves](src/chinese-eaves.js)
- **Tests** [Chinese housing skyline](tests/chinese-skyline.test.mjs) · [tile and soffit clearance](tests/chinese-soffits.test.mjs)
- **Source** [Chinese bridge parapets](src/chinese-bridges.js) · [stone revetments](src/chinese-revetments.js)
- **Tests** [Chinese bridges](tests/chinese-bridges.test.mjs)
- **Source** [period and skyline](src/russian-attics.js) · [trading square parapets](src/russian-parapets.js) · [tent roofs over the end bays](src/russian-turrets.js) · [perimeter facades](src/russian-perimeter.js) · [stone lintels and iron balconies](src/russian-windows.js) · [courtyard arches](src/russian-passages.js)
- **Tests** [Russian courtyard blocks](tests/russian-perimeter.test.mjs) · [trading square rooflines](tests/russian-parapets.test.mjs) · [corbel and skyline alignment](tests/russian-turrets.test.mjs)
- **Source** [Chinese roof halls and paired shafts](src/chinese-crowns.js)
- **Tests** [Chinese skyline profiles and clearance](tests/chinese-crowns.test.mjs)
- **Source** [Chinese office crowns](src/chinese-towers.js) · [folded frames](src/chinese-tower-frames.js) · [commercial podiums](src/chinese-podiums.js)
- **Tests** [Chinese commercial towers](tests/chinese-towers.test.mjs)
- **Source** [steel profiles and crowns](src/russian-crowns.js) · [tower frames](src/russian-tower-frames.js) · [projected tower walls](src/russian-tower-walls.js) · [cast transfers and pressed relief](src/russian-transfer.js) · [glass and stone offices](src/russian-offices.js) · [ministry and infill frames](src/russian-office-bays.js) · [business entrances and plant screens](src/russian-exchange.js)
- **Tests** [Russian exchange districts](tests/russian-exchange.test.mjs) · [tower silhouettes](tests/russian-tower-frames.test.mjs) · [tower joints and bay clearance](tests/russian-tower-walls.test.mjs) · [transfer and podium clearance](tests/russian-transfer.test.mjs) · [office frames at both distances](tests/russian-office-bays.test.mjs)
- **Source** [Russian gable edges and stair heads](src/russian-row-roofs.js)
- **Tests** [Russian rows and walk-ups](tests/russian-rows.test.mjs)
- **Source** [regional civic buildings](src/civic-buildings.js) · [Chinese civic buildings](src/chinese-civic.js) · [temple fronts](src/chinese-temples.js) · [pagodas and bell pavilions](src/chinese-pagodas.js) · [schools and hospitals](src/chinese-campuses.js)
- **Source** [Chinese rear service galleries](src/chinese-rear.js) · [open yard paving and beds](src/chinese-rear-plan.js)
- **Tests** [Chinese courtyard paving and window clearance](tests/chinese-rear.test.mjs)
- **Source** [Chinese block stores](src/chinese-sheds.js) · [searchable garden tool houses](src/chinese-tool-houses.js)
- **Tests** [Chinese shed bounds, glazing, access and skyline](tests/chinese-sheds.test.mjs)
- **Source** [Chinese street lamps and bench fittings](src/chinese-street-fittings.js) · [lane and riverside lanterns](src/chinese-lantern-posts.js) · [Chinese municipal lamp columns](src/chinese-lamp-columns.js)
- **Tests** [Chinese street lighting, impact and bench clearances](tests/chinese-street-fittings.test.mjs) · [Chinese approach roads and lamp posts](tests/chinese-lamp-columns.test.mjs)
- **Source** [Chinese concrete utility poles and service fittings](src/chinese-utility-poles.js)
- **Tests** [Chinese power line anchors and doorway clearance](tests/chinese-utility-poles.test.mjs)
- **Source** [Chinese metro entrances](src/chinese-metro.js) · [historic station gates](src/chinese-metro-gates.js) · [rail platforms](src/chinese-rail.js) · [folded and tiled station roofs](src/chinese-station-roofs.js)
- **Tests** [Chinese station profiles, signs and return walks](tests/chinese-stations.test.mjs)
- **Source** [Chinese address plates, evacuation sheets and public notices](src/chinese-notices.js)
- **Tests** [Chinese address and notice clearance](tests/chinese-notices.test.mjs)
- **Source** [Chinese bus stop flags and street plans](src/chinese-bus-stops.js) · [open-ended bus shelters](src/chinese-bus-shelters.js) · [screen prints and local adverts](src/chinese-bus-glass.js)
- **Tests** [Chinese bus shelters and boarding routes](tests/chinese-bus-stops.test.mjs)
- **Source** [Chinese railway ticket offices](src/chinese-tickets.js) · [clock crowns and gables](src/chinese-ticket-roofs.js)
- **Tests** [Chinese ticket office sight lines and return walks](tests/chinese-tickets.test.mjs)
- **Source** [Chinese residential courtyards](src/chinese-courts.js) · [inward eaves and skyline](src/chinese-court-roofs.js) · [occupied court approaches](src/chinese-court-passage.js)
- **Tests** [Chinese courtyard entrances and roofs](tests/chinese-courts.test.mjs) · [return trips and saved fixtures](tests/chinese-court-passage.test.mjs)
- **Source** [Chinese estate entrances](src/chinese-gatehouses.js) · [courtyard walls and screens](src/chinese-enclosures.js) · [garden gates and letterboxes](src/chinese-garden-gates.js) · [tile verges and lattice panels](src/chinese-garden-screens.js)
- **Source** [Regional park courts](src/park-courts.js) · [walks and bench clearance](src/park-plans.js) · [Chinese park planting](src/chinese-park-courts.js) · [stone inlays](src/chinese-park-paving.js) · [bench shelters](src/chinese-pavilions.js)
- **Source** [Chinese park and street trees](src/chinese-trees.js)
- **Source** [Chinese market stalls](src/chinese-market.js) · [market sheds, tiled canopies and lantern strings](src/chinese-market-roofs.js)
- **Source** [Chinese market clocks](src/chinese-market-clock.js) · [bronze lotus fountains](src/chinese-market-lotus.js)
- **Source** [Chinese market pergolas](src/chinese-market-pergolas.js) · [tea parasols and ceramics](src/chinese-market-parasols.js)
- **Source** [Chinese market medallions](src/chinese-market-paving.js)
- **Tests** [Chinese market shade](tests/chinese-market-shade.test.mjs) · [Chinese market paving](tests/chinese-market-paving.test.mjs)
- **Tests** [Chinese market stalls](tests/chinese-market.test.mjs) · [Chinese market clocks and fountains](tests/chinese-market-hubs.test.mjs)
- **Source** [Chinese outdoor sports posts and basketball stands](src/chinese-sports.js)
- **Tests** [Chinese court equipment and clear lanes](tests/chinese-sports.test.mjs)
- **Source** [Chinese park and school swings](src/chinese-playgrounds.js)
- **Tests** [Chinese play areas, slope and real crossings](tests/chinese-playgrounds.test.mjs)
- **Tests** [Chinese park courts](tests/chinese-parks.test.mjs) · [Chinese trees and distant foliage](tests/chinese-trees.test.mjs)
- **Tests** [Chinese housing grounds](tests/chinese-grounds.test.mjs) · [Chinese garden gates and fence saves](tests/chinese-garden-gates.test.mjs)
- **Tests** [Chinese temples](tests/chinese-temples.test.mjs) · [Chinese schools and hospitals](tests/chinese-campuses.test.mjs)
- **Source** [Russian park borders](src/russian-park.js) · [Russian park shelters](src/russian-park-shelters.js) · [Russian park paving](src/russian-park-paving.js) · [park swings](src/russian-swings.js)
- **Tests** [Russian parks](tests/russian-parks.test.mjs) · [playground slopes](tests/russian-swings.test.mjs)
- **Source** [Russian civic sites](src/russian-civic.js) · [church walls and porches](src/russian-churches.js) · [cupolas and bell towers](src/russian-cupolas.js) · [schools and hospitals](src/russian-campuses.js) · [lit roof letters and mosaics](src/russian-campus-roof.js)
- **Tests** [Russian civic buildings](tests/russian-civic.test.mjs)
- **Source** [regional fittings](src/street-fixtures.js) · [nearest frontage](src/street-quarter.js)
- **Tests** [approach roads outside built sectors](tests/approach-fixtures.test.mjs) · [roads between towns](tests/approach-links.test.mjs) · [parallel paving at speed limits](tests/approach-pavements.test.mjs)
- **Source** [Russian stop signs, canopies and mosaics](src/russian-transit.js) · [lanterns and street plaques](src/russian-streets.js) · [Russian lamp posts](src/russian-lamp-columns.js) · [utility posts](src/russian-masts.js) · [overhead cable clearances](src/street-cables.js)
- **Tests** [Russian street furniture](tests/russian-streets.test.mjs) · [district lamp columns](tests/russian-lamp-columns.test.mjs) · [utility poles and clearance](tests/russian-masts.test.mjs) · [wire spans and joints](tests/street-cables.test.mjs)
- **Source** [birches and poplars](src/russian-trees.js)
- **Tests** [Russian avenue planting](tests/russian-trees.test.mjs)
- **Source** [regional kiosks](src/russian-market.js) · [samovars and hand tools](src/russian-market-goods.js) · [market clock and fountain](src/russian-market-clock.js)
- **Tests** [Russian market squares](tests/russian-market.test.mjs)
- **Source** [Russian fences and gateposts](src/russian-fences.js) · [covered wickets](src/russian-wickets.js)
- **Source** [distant housing windows and local wall coordinates](src/horizon-windows.js) · [office glazing and views across the street](src/office-windows.js)
- **Source** [Russian standing seam, slate, fired tile, washed earth vaults and patched apartment decks](src/russian-coverings.js)
- **Source** [regional shed selection](src/local-sheds.js) · [Russian workshop walls and roofs](src/russian-sheds.js) · [Russian garden stores](src/russian-garden-sheds.js)
- **Tests** [Russian sheds and searches](tests/russian-sheds.test.mjs)
- **Source** [Russian merchant, steel, enamel and painted shop doors](src/russian-shop-doors.js)
- **Tests** [Russian shop entrances](tests/russian-shop-doors.test.mjs)
- **Tests** [Russian garden fences](tests/russian-fences.test.mjs) · [gate clearance](tests/russian-wickets.test.mjs)
- **Source** [regions](src/regions.js) · [neighbourhoods](src/neighbourhoods.js) · [regional-signs](src/regional-signs.js) · [regional-trim](src/regional-trim.js) · [chinese-rivers](src/chinese-rivers.js) · [chinese-roofs](src/chinese-roofs.js) · [chinese-streets](src/chinese-streets.js) · [medina](src/medina.js)
- **Source** [district roof finishes](src/district-roofs.js) · [Arabic-language roof coverings](src/arabian-coverings.js)
- **Tests** [regional roof materials and street continuity](tests/arabian-coverings.test.mjs)
- **Source** [courtyard houses](src/arabian-houses.js) · [projecting rooms](src/arabian-bays.js) · [court and market silhouettes](src/arabian-skyline.js) · [souk arcades](src/arabian-souk.js) · [market roof arches](src/arabian-market-roofs.js) · [wind towers and terrace screens](src/arabian-roofs.js)
- **Source** [Arabic farm fronts and field signs](src/arabian-farms.js) · [gable screens and farm roofing](src/arabian-farm-roofs.js)
- **Tests** [Arabic farm doors, shelter posts, field machinery and walking surfaces](tests/arabian-farms.test.mjs)
- **Source** [walkup galleries and roof shades](src/arabian-walkups.js)
- **Tests** [walkup screens, openings and skyline](tests/arabian-walkups.test.mjs)
- **Source** [side and rear privacy bays on Arabic streets](src/arabian-lanes.js)
- **Tests** [service lanes, upper apertures and screens](tests/arabian-lanes.test.mjs)
- **Source** [lamps, seats and plaques](src/arabian-street-fittings.js) · [Arabic lamp posts](src/arabian-lamp-columns.js) · [public kerb stones](src/arabian-kerbs.js) · [utility poles](src/arabian-masts.js) · [Arabic bus signs and shelters](src/arabian-transit.js)
- **Tests** [Arabic street furniture](tests/arabian-fixtures.test.mjs) · [lamp columns](tests/arabian-lamp-columns.test.mjs) · [kerb profiles and crossings](tests/arabian-kerbs.test.mjs) · [utility poles](tests/arabian-masts.test.mjs)
- **Source** [Arabic-speaking residential porches](src/arabian-porticos.js)
- **Tests** [porch supports and eaves](tests/arabian-porticos.test.mjs)
- **Source** [Parcel labels, shop tags and waybills](src/parcel-print.js)
- **Tests** [Sloping paper stock and two-sided bicycle plates](tests/parcel-print.test.mjs)
- **Source** [Local civic notices on clear masonry piers](src/municipal-notices.js)
- **Tests** [Fitted notices and local printed stock](tests/municipal-notices.test.mjs)
- **Source** [Arabic-speaking residential thresholds](src/arabian-thresholds.js)
- **Tests** [step corner, plaque and bell clearances](tests/arabian-thresholds.test.mjs) · [Arabic civic, court wing and store notices](tests/arabian-notices.test.mjs)
- **Source** [Arabic town parks](src/arabian-park.js) · [bench canopies](src/arabian-park-shelters.js) · [stone stars and strapwork](src/arabian-park-paving.js)
- **Tests** [Arabic gardens, seats and walks](tests/arabian-parks.test.mjs)
- **Source** [Arabic tool rooms](src/arabian-sheds.js) · [rear garden stores](src/arabian-garden-sheds.js)
- **Tests** [Arabic tool rooms and garden sheds](tests/arabian-sheds.test.mjs)
- **Source** [market vaults](src/arabian-market.js) · [fabric shade](src/arabian-market-shades.js) · [market eaves](src/arabian-eaves.js) · [market fountains](src/arabian-fountains.js)
- **Source** [private and merchant courts](src/arabian-courts.js) · [inlaid stone stars](src/arabian-inlay.js)
- **Tests** [fountains, market traders and crossings](tests/arabian-market.test.mjs) · [covered walks and entrances](tests/arabian-eaves.test.mjs)
- **Tests** [private courtyards and merchant linen](tests/arabian-courts.test.mjs)
- **Source** [Arabic-language villa galleries](src/arabian-villas.js) · [terrace shades and villa silhouettes](src/arabian-villa-forms.js) · [stepped hall ends and rain hoods](src/arabian-headwalls.js)
- **Tests** [villas and walled gardens](tests/arabian-villas.test.mjs) · [hall shutters and roof clearances](tests/arabian-headwalls.test.mjs)
- **Source** [glazed trading offices and roof screens](src/arabian-trading.js)
- **Tests** [souk office screens, apertures and roof access](tests/arabian-trading.test.mjs)
- **Source** [commercial boulevard offices](src/arabian-offices.js) · [bronze doors](src/arabian-lobbies.js) · [tower shades](src/arabian-towers.js) · [tower finishes](src/arabian-cladding.js) · [commercial sun blades](src/arabian-fins.js) · [office lift rooms and wind scoops](src/arabian-office-roofs.js) · [mechanical crowns](src/arabian-crowns.js) · [sky lobby trusses](src/arabian-trusses.js)
- **Tests** [boulevard offices and moving doors](tests/arabian-boulevard.test.mjs) · [tower crowns and screens](tests/arabian-crowns.test.mjs) · [office roof clearances](tests/arabian-office-roofs.test.mjs)
- **Source** [Arabic rooftop gardens, water storage and hillside canopies](src/arabian-terraces.js) · [service-yard stone arches and timber screens](src/arabian-roof-screens.js)
- **Tests** [terrace occupancy, village silhouettes and water storage](tests/arabian-terraces.test.mjs) · [screen apertures and roof access](tests/arabian-roof-screens.test.mjs)
- **Source** [port merchant galleries](src/arabian-port.js) · [shuttered port eaves](src/arabian-port-eaves.js) · [hillside arcades and fanlights](src/arabian-hills.js) · [upper stone loggias](src/arabian-loggias.js) · [stepped wall ends and quoins](src/arabian-ridges.js) · [sloped stone frontages](src/arabian-stone-eaves.js) · [party wall roof profiles](src/arabian-party-roofs.js)
- **Tests** [port and hillside streets](tests/arabian-quarters.test.mjs) · [corner-facing limestone surrounds](tests/arabian-stone-returns.test.mjs) · [stone eaves and roof returns](tests/arabian-stone-eaves.test.mjs) · [coastal hoods and roof bearings](tests/arabian-port-eaves.test.mjs) · [party wall roof contacts](tests/arabian-party-roofs.test.mjs) · [stone gallery clearances](tests/arabian-loggias.test.mjs)
- **Source** [painted doors and garage shutters](src/arabian-gates.js) · [blind arcades on garage ends](src/arabian-carriage-walls.js) · [garden screens and letterboxes](src/arabian-boundaries.js)
- **Tests** [working courtyard gates](tests/arabian-gates.test.mjs) · [garage-end ventilation and access](tests/arabian-carriage-walls.test.mjs)
- **Tests** [Arabic-language streets, access and skyline](tests/arabian-streets.test.mjs) · [market vents and arches](tests/arabian-market-roofs.test.mjs) · [ground and flight silhouettes and bay windows](tests/arabian-skyline.test.mjs)
- **Source** [souq](src/souq.js) · [buildings](src/buildings.js) · [city-finish](src/city-finish.js) · [city-roofs](src/city-roofs.js) · [fascia](src/fascia.js) · [house-trim](src/house-trim.js) · [roof-works](src/roof-works.js) · [roofline](src/roofline.js)
- **Source** [skyline-shapes](src/skyline-shapes.js) · [service-wall](src/service-wall.js) · [windows](src/windows.js) · [glazing](src/glazing.js) · [shop-display](src/shop-display.js) · [shopfronts](src/shopfronts.js)
- **Tests** [regions](tests/regions.test.mjs) · [business districts](tests/business-districts.test.mjs) · [Chinese housing](tests/chinese-housing.test.mjs) · [Chinese lane houses](tests/chinese-lanes.test.mjs) · [district](tests/district.test.mjs) · [local editions](tests/print-editions.test.mjs) · [coastal-town](tests/coastal-town.test.mjs) · [enclaves](tests/enclaves.test.mjs) · [windows](tests/windows.test.mjs)

### Interior plans

- **Source** [kneading](src/bakery/bench.js) · [display case](src/bakery/counter.js) · [shop layout](src/bakery/fit.js) · [cases](src/bakery/joinery.js) · [deck oven](src/bakery/oven.js) · [bakery layout](src/bakery/panel.css) · [menu](src/bakery/panel.js) · [known stores](src/bakery/pantry.js) · [bread display](src/bakery/stock.js) · [recipes](src/bakery/ticket.js)
- **Tests** [ovens, shelves and pantry](tests/bakery.test.mjs)
- **Source** [lens and projection](src/door-view/aperture.js) · [view position](src/door-view/camera.js) · [pointer input](src/door-view/drag.js) · [opening clearance](src/door-view/fit.js) · [door fittings](src/door-view/hardware.js) · [viewer controls](src/door-view/hud.js) · [look through a door](src/door-view/observe.js) · [peephole](src/door-view/viewer.css)
- **Tests** [geometry and input](tests/door-view-render.test.mjs) · [sight lines and threats](tests/door-view.test.mjs)
- **Source** [inspect clothing](src/household/comparison.js) · [household contents](src/household/goods.js) · [live shelves](src/household/packing.js) · [folded garments](src/household/press.js) · [household clues](src/household/reading.js) · [wear on pickup](src/household/swap.js) · [signs of use](src/household/traces.js)
- **Tests** [room stories](tests/household-art.test.mjs) · [changes and co-op](tests/household-state.test.mjs)
- **Docs** [Architecture and interiors handoff](docs/Architecture-handoff.md) · [Fitted floor survey](docs/Interior-fitted.json)

Fit households and workplaces to the walkable polygon and the [shared household brief](https://github.com/BarneyChambers/Elsewhere/blob/main/src/dwellings.js). Check stairs, doorways and the line of sight to each appliance before furnishing the next space.

- **Source** [usable floor](src/interior-space.js) · [wall runs and private rooms](src/room-runs.js) · [homes](src/domestic-plan.js) · [radial dwellings](src/hearth-plan.js) · [offices](src/office-plan.js)
- **Source** [business routing](src/workplace-plan.js) · [service counters, aisles and rooms](src/workplace-space.js) · [clinics](src/medical-plan.js) · [hospitality and civic buildings](src/public-plan.js) · [food and drink](src/food-plan.js) · [retail](src/shop-plan.js) · [workshops and labs](src/workshop-plan.js)
- **Source** [clinical equipment](src/medical-fittings.js) · [shop displays](src/shop-fittings.js) · [public and industrial equipment](src/service-fittings.js)
- **Source** [supermarket floor plan](src/supermarket-plan.js) · [supermarket stock and wayfinding](src/supermarket-fittings.js)
- **Source** [fitting geometry](src/fitting-tools.js) · [bedchambers](src/bedchamber.js) · [kitchens](src/kitchen.js) · [seating](src/sitting-room.js) · [personal collections](src/collections.js) · [workstations](src/workstations.js)
- **Source** [palette](src/room-palette.js) · [partitions](src/partitions.js) · [ceiling](src/ceiling.js) · [services](src/interior-services.js) · [switches and hearths](src/room-power.js)
- **Source** [sliding door fit and occupancy](src/pocket-doors.js) · [tracks, pulls and moving leaves](src/pocket-panels.js)
- **Source** [stacked apartments and public circulation](src/apartment-plan.js) · [per-household fit-out](src/apartment-fittings.js) · [landings, post and service stacks](src/common-hall.js) · [searchable entrance storage](src/hall-storage.js)
- **Source** [studio apartments and side rooms](src/shared-homes.js) · [open galleries](src/gallery.js) · [wet areas](src/inlaid-floors.js) · [chair clearances](src/fitted-seats.js)
- **Source** [padded furniture](src/upholstery.js) · [appliances and utensils](src/worktop.js) · [desk equipment](src/desk-objects.js) · [playable examples](src/field-addresses.js)
- **Tests** [occupied floors](tests/occupied-floors.test.mjs) · [indoor actions](tests/indoor-actions.test.mjs) · [door movement, pursuit and shared access](tests/pocket-doors.test.mjs)
- **Tests** [upstairs privacy, usable drawers and breakfast seats](tests/upstairs-homes.test.mjs)
- **Tests** [live workplaces](tests/workplaces.test.mjs) · [supermarket layouts](tests/supermarket.test.mjs) · [workplace sections](tests/workplace-views.test.mjs) · [reference images](tests/workplace-pixels.json)
- **Tests** [sealed circulation, apartment stacks and furniture access](tests/shared-homes.test.mjs) · [gallery edges](tests/gallery.test.mjs) · [material boundaries](tests/floor-finishes.test.mjs) · [light circuits](tests/fixture-lighting.test.mjs) · [café clearance](tests/shop-clearance.test.mjs)
- **Tests** [counter space](tests/counter-space.test.mjs) · [desks](tests/desk-objects.test.mjs) · [home sections](tests/residential-views.test.mjs) · [reference images](tests/residential-pixels.json)
- **Tests** [mesh evidence](tests/installed-geometry.test.mjs) · [installed examples](tests/installation-witnesses.json) · [playable AAT links](tests/field-visits.test.mjs)
- **Tools** [sample plots](tools/interior-samples.js) · [record examples](tools/installed-study.mjs) · [depth checks](tools/inspection-projection.js) · [world locations](tools/field-visits.mjs)
- **Tools** [field comparison](tools/production/field-checks.js) · [browser checker build](tools/production/browser-interiors.mjs) · [browser worker](tools/production/field-browser.js) · [indoor light replay](tools/production/light-replay.js) · [frame comparison](tools/production/light-compare.js)
- **Tools** [fixture targeting](tools/production/indoor-controls.mjs) · [irregular and high density plots](tools/production/residential-stress.mjs)
- **Tools** [seeded workplace renderer](tools/workplace-study.mjs)
- **Tools** [study bundler](tools/study-bundle.mjs) · [interior build](tools/interiors.mjs) · [viewer](tools/interiors.html) · [controls](tools/interior-view.js) · [fitted parcels](tools/occupied-study.js) · [study lighting](tools/room-renderer.js)

- **Source** [regional captions on room fittings](src/interior-words.js) · [household notices](src/interior-notices.js)
- **Tests** [regional interior lettering and texture recovery](tests/interior-words.test.mjs) · [wall and floor notices](tests/interior-notices.test.mjs) · [interior posters and shelf prints](tests/interior-editions.test.mjs)
- **Source** [floor-path](src/floor-path.js) · [floor-plans](src/floor-plans.js) · [floor-space](src/floor-space.js) · [stair-frame](src/stair-frame.js) · [stairs](src/stairs.js) · [interior](src/interior.js) · [interior-art](src/interior-art.js) · [interior-fixtures](src/interior-fixtures.js) · [door-leaf](src/door-leaf.js)
- **Source** [space for each drop](src/stock/placing.js)
- **Source** [loose stacks](src/stock/loose.js) · [floor models](src/drop-models.js)
- **Source** [small geometry](src/item-models/shapes.js) · [first aid models](src/item-models/care.js) · [supplies and seeds](src/item-models/supplies.js) · [camp bundles](src/item-models/camp.js)
- **Source** [folded clothes](src/item-models/folded.js) · [costume bags](src/item-models/costumes.js) · [case embroidery](src/item-art/stagewear.js)
- **Tests** [folded gear](tests/folded-gear.test.mjs)
- **Source** [salvage shapes](src/item-models/salvage.js)
- **Source** [enamel finishes](src/item-models/enamel.js) · [institutional keepsakes](src/item-models/landmarks.js) · [souvenirs](src/item-models/souvenirs.js)
- **Source** [maps and printed paper](src/item-models/papers.js) · [motoring, music and travel](src/item-models/finds.js)
- **Tests** [surface clearance](tests/placing.test.mjs)
- **Tests** [loose goods and finds](tests/loose-goods.test.mjs)
- **Source** [shapes in common](src/item-models/objects.js) · [countertop shapes](src/item-models/counter.js)
- **Source** [tabletop models](src/display-models.js) · [interior-props](src/interior-props.js) · [interior-stock](src/interior-stock.js) · [furnishings](src/furnishings.js) · [room-style](src/room-style.js) · [attics](src/attics.js) · [halls](src/halls.js) · [seating](src/seating.js) · [loose-props](src/loose-props.js)
- **Tests** [attics](tests/attics.test.mjs) · [interior](tests/interior.test.mjs) · [floor-plans](tests/floor-plans.test.mjs) · [stairs](tests/stairs.test.mjs) · [compact-homes](tests/compact-homes.test.mjs)

### Stairs inside buildings

The [atlas stair rules](https://github.com/BarneyChambers/Elsewhere/blob/main/src/stair-concepts.js) choose a compatible section, finish and preferred plan. Fit the well to the real floor before assigning installed concepts. Start a walk with `?capture=off&visit=stair-timber` or time the same camera with `?capture=off&benchmark=interior&interior=stair-timber`. Try `Interiors.html?aat=300003316` to inspect the starter, then `?capture=off&visit=stair-aat-300003316` to use it in Explore. Run `pnpm test tests/stair-construction.test.mjs tests/stair-pixels.test.mjs tests/stair-play.test.mjs tests/stair-inspection.test.mjs tests/field-visits.test.mjs` after changing the fit, mesh, collision, companion path or player gait.

- **Source** [solid and open steps](src/stair-parts.js) · [timber sections](src/stair-timber.js) · [timber winders](src/stair-turn.js) · [spiral](src/stair-wind.js) · [turret steps](src/stair-turret.js) · [handrails](src/stair-rails.js) · [timber posts](src/stair-balustrade.js)
- **Source** [platforms and lighting](src/stair-landing.js) · [hall and soffit](src/stair-hall.js) · [niches and supports](src/stair-casework.js) · [usable storage and public noticeboards](src/stair-storage.js)
- **Source** [sight lines](src/stair-sections.js) · [surface finishes](src/stair-finishes.js) · [contact shading](src/stair-shade.js) · [camera addresses](src/stair-visits.js)
- **Tools** [stair selections](tools/stair-selection.js) · [inspection cameras](tools/stair-samples.js) · [shared menu](tools/inspection-terms.mjs)
- **Tests** [view and mesh checks](tests/stair-inspection.test.mjs) · [built sections](tests/stair-construction.test.mjs) · [rendered stairs](tests/stair-pixels.test.mjs) · [player and AI routes](tests/stair-play.test.mjs) · [images](tests/stair-pixels.json) · [fitted concept examples](tests/stair-witnesses.json)
- **Tools** [seeded staircase study](tools/stair-study.mjs)

### Boats and berths

- **Source** [Boat Yard pier check and live dry step](src/boats/landing.js)
- **Tests** [navigate surveyed river mouths](tests/coast-channel.test.mjs) · [mark a dry step and reopen the helm](tests/coast-landing.test.mjs)

Choose a craft by harbour, rarity and water type. Survey its hull and boarding gate before launch. Follow the same waves as the water surface.

- **Source** [Share a checked dock label, board a vessel or open departures](src/boats/dock-prompt.js) · [Confirm the current action binding](src/world-depth/input/client/bind.js) · [Restore the accepted edge](src/boats/dock-history.js)
- **Tests** [Competing boats, map labels, keyboard focus and departures](tests/dock-prompt.test.mjs)
- **Source** [catalogue and orders](src/boats/catalogue.js) · [boat plan](src/boats/plan.js) · [rider](src/boats/rig.js) · [berths](src/boat-sites.js) · [clearance](src/boat-water.js) · [hull dynamics](src/boats/motion.js) · [saved boats](src/boats/records.js)
- **Source** [build](src/boats/build.js) · [hull](src/boats/hull.js) · [meshes](src/boats/mesh.js) · [finish](src/boats/finish.js) · [cockpit](src/boats/cockpit.js) · [fittings](src/boats/fittings.js) · [propulsion](src/boats/propulsion.js)
- **Source** [boarding gates](src/boats/berths.js) · [at the helm](src/boats/gameplay.js) · [helm controls](src/boats/controls.js) · [fleet and cameras](src/boats/view.js) · [helm pose](src/boats/seating.js) · [Explore launch](src/boats/launch.js)
- **Tests** [catalogue](tests/boat-catalogue.test.mjs) · [berths](tests/boat-sites.test.mjs) · [water](tests/boat-water.test.mjs) · [motion](tests/boat-motion.test.mjs) · [models](tests/boat-models.test.mjs) · [persistence](tests/boat-records.test.mjs) · [marina journey](tests/helm.test.mjs) · [helm controls](tests/boat-controls.test.mjs) · [rider contacts and camera](tests/boat-view.test.mjs) · [sea trials](tests/boat-launch.test.mjs)
- **Source** [deck equipment](src/boats/equipment.js) · [leisure craft](src/boats/leisure.js) · [racing fairings](src/boats/racing.js) · [rigging](src/boats/rigging.js) · [trim](src/boats/trim.js) · [working boats](src/boats/working.js)
- **Tools** [find a boat by seed and tier](tools/boat-survey.mjs) · [open sea trials](tools/sea-trial.mjs)
- **Source** [surfaces](src/surfaces.js) · [channel](src/boats/channel.js) · [contacts](src/boats/contacts.js) · [crew](src/boats/crew.js) · [replay](src/boats/replay.js) · [replica](src/boats/replica.js)
- **Tools** [boat studio](tools/boat-studio.mjs) · [index](tools/boat-studio/index.html) · [yard](tools/boat-studio/yard.css) · [library](tools/boat-studio/library.js) · [view](tools/boat-studio/view.js) · [camera](tools/boat-studio/camera.js) · [cards](tools/boat-studio/cards.js) · [exports](tools/boat-studio/exports.js) · [render](tools/boat-studio/render.js)
- **Tests** [boat room](tests/boat-room.test.mjs) · [boat network](tests/boat-network.test.mjs) · [boat party](tests/boat-party.test.mjs) · [crew fixture](tests/crew-fixture.mjs) · [boat studio](tests/boat-studio.test.mjs)
- **Source** [journal](src/boats/book.js) · [boat markers](src/boats/locations.js) · [fitting out](src/boats/preview.js) · [Boat Yard sheet](src/boats/book.css)
- **Tests** [journal](tests/boat-book.test.mjs) · [showroom framing](tests/boat-preview.test.mjs)
- **Docs** [Boats](docs/Boats.md) · [at the helm](docs/Helm.md)

### Flight and airfields

Identify a field, grade the runway, assemble the terminal and paint the apron. Fly with the aircraft model, camera, controls and flight instruments.

- **Source** [rotorcraft flight and landing](src/rotorcraft.js) · [Kestrel airframe and rotor assemblies](src/kestrel-mesh.js)
- **Tests** [rotorcraft controls and clearance](tests/rotorcraft.test.mjs) · [Kestrel rendering](tests/kestrel-view.test.mjs)
- **Source** [air-input](src/air-input.js) · [aircraft-hud](src/aircraft-hud.js) · [aircraft-view](src/aircraft-view.js) · [aircraft](src/aircraft.js) · [airfield-buildings](src/airfield-buildings.js) · [airfield-grade](src/airfield-grade.js) · [airfield-map](src/airfield-map.js) · [airfield-paint](src/airfield-paint.js)
- **Source** [airfield-plan](src/airfield-plan.js) · [airfield-skyline](src/airfield-skyline.js) · [airfield](src/airfield.js) · [airframes-mesh](src/airframes-mesh.js) · [airframes](src/airframes.js) · [flight](src/flight.js) · [roof support](src/roof-height.js) · [flight-survey](src/flight-survey.js) · [terminal-roof](src/terminal-roof.js)
- **Source** [terminal roundabouts](src/terminal-roundabout.js)
- **Tests** [aircraft](tests/aircraft.test.mjs) · [airfields](tests/airfields.test.mjs) · [flight](tests/flight.test.mjs) · [flight-survey](tests/flight-survey.test.mjs) · [flight-rooms](tests/flight-rooms.test.mjs) · [flight-view](tests/flight-view.test.mjs)
- **Tests** [terminal roundabouts](tests/terminal-roundabout.test.mjs)

### Movement and interaction

Resolve prompts, travel speed, obstacles and water entry. Check foot placement, window traversal, climbing, sitting and the camera at close range.

- **Source** [one-key alternatives](src/shortcut-list.js) · [controls sampler](src/shortcut-practice.js)
- **Tests** [choices, focus and rehearsal](tests/shortcut-list.test.mjs)
- **Tests** [dry traverses and route restoration](tests/ground-contour.test.mjs)
- **Source** [quay handholds](src/shore/ladders.js)
- **Tests** [landings and cancellation](tests/quay-ladder.test.mjs)
- **Source** [bank request](src/shore/controls.js) · [shoreline clearance](src/shore/footing.js) · [courses and profiles](src/shore/panel.js) · [bank guide styles](src/shore/guide.css) · [depth and footing](src/shore/reading.js) · [currents and landing checks](src/shore/routes.js)
- **Tests** [steps and drops](tests/shore-approach.test.mjs) · [controls and forecast](tests/shore-guide.test.mjs) · [generated crossings](tests/shore-routes.test.mjs)
- **Source** [landing checks](src/vehicle-access.js) · [door advice](src/vehicle-access-hud.js)
- **Tests** [clearance and boarding](tests/vehicle-access.test.mjs) · [cabin poses](tests/vehicle-access-rig.test.mjs) · [boarding continuity](tests/boarding-continuity.test.mjs)
- **Source** [interaction](src/interaction.js) · [pace](src/pace.js) · [traversal](src/traversal.js) · [mantle](src/mantle.js) · [swim](src/swim.js) · [window-entry](src/window-entry.js) · [window-repair](src/window-repair.js) · [climb-pose](src/climb-pose.js)
- **Source** [ground-motion](src/ground-motion.js) · [footing](src/footing.js) · [stride](src/stride.js) · [relaxed arms](src/resting-arm.js) · [foot placement](src/stride-path.js) · [treads](src/treads.js) · [eye-view](src/eye-view.js)
- **Tests** [pace](tests/pace.test.mjs) · [climbing](tests/climbing.test.mjs) · [swim](tests/swim.test.mjs) · [traversal](tests/traversal.test.mjs) · [window-entry](tests/window-entry.test.mjs) · [eye-view](tests/eye-view.test.mjs) · [prop-climb](tests/prop-climb.test.mjs)

### Survivor and animation

Load the selected character and accessories. Blend movement, grip, body contact, expressions, clothing, portraits, impact poses and skin seams.

The wardrobe takes sector metadata through weighted clothing selection and validated equipment slots to fitted geometry. The offline studio renders the same patterns.

- **Source** [interrupted steps and planted feet](src/seat-contact.js)
- **Tests** [posture and interruption](tests/seat-contact.test.mjs)
- **Source** [wet grip and boot placement](src/ladder-pose.js)
- **Tests** [climb and turn](tests/ladder-pose.test.mjs)
- **Source** [conversation, aid and answering](src/conversation-pose.js)
- **Tests** [looks and handoffs](tests/conversation-pose.test.mjs)
- **Source** [repair contact](src/service-panel.js) · [two handed grip](src/service-pose.js) · [held tools](src/service-tools.js)
- **Tests** [repairs and transfer](tests/service-pose.test.mjs)
- **Tests** [load transfer and boot placement](tests/grounding.test.mjs)
- **Docs** [procedural human engine and measurements](docs/Human-engine.md)
- **Tools** [character CPU baseline](tools/human/benchmark.mjs)
- **Tests** [skinned wardrobe measurement](tests/human-baseline.test.mjs)
- **Source** [sparse HM08 targets](src/human/core.js) · [joint data](src/human/rig.js) · [adaptive pose](src/human/pose.js)
- **Assets** [human banks](assets/human/)
- **Docs** [body compiler](docs/Human-core.md) · [MPFB source manifest](docs/Human-core.json)
- **Tools** [body import](tools/human/core.mjs) · [parameter catalogue](tools/human/core-parameters.mjs) · [joint and weight import](tools/human/rig.mjs)
- **Tests** [body controls](tests/human-core.test.mjs) · [adaptive skeleton and banks](tests/human-rig.test.mjs)
- **Source** [surface normals and dirty ranges](src/human/core-surface.js) · [facial action layers](src/human/face.js) · [skin layers](src/human/skin.js)
- **Source** [outfit batches](src/human/outfit.js) · [fitting](src/human/outfit-fit.js) · [materials](src/human/outfit-materials.js) · [bank reader](src/human/outfit-pack.js)
- **Docs** [fitted layers](docs/Human-outfit.md)
- **Tools** [surface checks](tools/human/core-diagnostics.mjs) · [outfit compiler](tools/human/outfit.mjs) · [proxy geometry](tools/human/outfit-geometry.mjs) · [asset selection](tools/human/outfit-pieces.mjs) · [atlas packing](tools/human/outfit-textures.mjs) · [outfit sources](tools/human/outfit-sources.json)
- **Tests** [surface edits](tests/human-core-surface.test.mjs) · [facial actions](tests/human-face.test.mjs) · [skin](tests/human-material.test.mjs) · [fitted parts](tests/human-outfit.test.mjs)
- **Source** [persistent appearance and symptoms](src/human/persistence.js)
- **Docs** [human saves and multiplayer](docs/Human-network.md)
- **Tests** [human persistence and transport](tests/human-persistence.test.mjs)
- **Tools** [anatomical contact constraints](tools/human/core-contacts.mjs) · [reduced body topology](tools/human/core-proxies.mjs)
- **Source** [adaptive equipment](src/human/gear.js) · [equipment anchors](src/human/gear-fit.js) · [coverage projection](src/human/outfit-coverage.js)
- **Tools** [outfit coverage audit](tools/human/outfit-audit.mjs)
- **Tests** [equipment and masks](tests/human-gear.test.mjs)
- **Docs** [adaptive equipment](docs/Human-gear.md)
- **Source** [character library](src/human/library.js) · [skinned avatar](src/human/avatar.js) · [live pose](src/human/live.js) · [game lighting](src/human/lighting.js) · [character shader warmup](src/human/arrival.js) · [inventory mapping](src/human/wardrobe.js)
- **Source** [Humanoit character creation](src/human/creator.js) · [body controls and proportions](src/human/humanoit/parameters.js) · [anatomical sculpt](src/human/humanoit/shape.js) · [relative ageing](src/human/humanoit/age.js)
- **Source** [body fitting and presets](src/human/body-studio.js) · [Humanoit editor and zombie preview](src/human/body-panel.js)
- **Source** [Humanoit face controls and portrait landmarks](src/human/humanoit/face.js)
- **Source** [shared Humanoit proportions for distant and fitted crowds](src/human/humanoit/frame.js)
- **Source** [Humanoit project transfer](src/human/humanoit/project.js)
- **Vendor** [fflate MIT notice](src/human/humanoit/fflate.LICENSE)
- **Vendor** [Humanoit MIT notice](src/human/humanoit/LICENSE)
- **Tests** [player and infected creation](tests/humanoit.test.mjs)
- **Source** [anatomy catalogue](src/human/editor-model.js) · [sculpt controls](src/human/studio.js) · [studio styles](src/human/studio.css)
- **Tests** [avatar lifecycle](tests/human-avatar.test.mjs) · [live character](tests/human-live.test.mjs) · [studio edits](tests/human-studio.test.mjs)
- **Tools** [hair cards and scalp fitting](tools/human/outfit-groom.mjs) · [cuffs and collars](tools/human/outfit-trim.mjs)
- **Source** [nearby characters](src/human/crowd.js) · [crowd pose sampling](src/human/crowd-pose.js)
- **Tools** [crowd CPU measurements](tools/human/crowd-benchmark.mjs)
- **Tests** [promotion through ragdoll](tests/human-crowd.test.mjs)
- **Docs** [crowd rendering and budgets](docs/Human-crowd.md)
- **Source** [drag handles on the skinned mesh](src/human/direct.js)
- **Tools** [offline studio interaction review](tools/human/studio-review.mjs)
- **Tools** [Humanoit builds, infection previews and project transfer review](tools/human/humanoit-review.mjs)
- **Tests** [anatomy gestures](tests/human-direct.test.mjs)
- **Source** [garment detail levels](src/human/outfit-lod.js) · [catalogue tiles](src/human/thumbnails.js)
- **Tools** [garment reduction](tools/human/outfit-lod.mjs) · [thumbnail renderer](tools/human/thumbnails.mjs)
- **Tools** [build the inspector](tools/human/inspect.mjs) · [inspect offline renders](tools/human/inspect-review.mjs) · [control panel](tools/human/inspect/index.html) · [styles](tools/human/inspect/styles.css)
- **Tools** [inspector entry](tools/human/inspect/app.js) · [camera and overlays](tools/human/inspect/stage.js) · [review fixtures](tools/human/inspect/catalogue.js) · [inspection controls](tools/human/inspect/panels.js) · [animation sampling](tools/human/inspect/motion.js) · [contact sheets](tools/human/inspect/sheets.js) · [thumbnail plan](tools/human/inspect/tiles.js)
- **Tests** [inspector and render plans](tests/human-inspect.test.mjs)
- **Docs** [human inspector](docs/Human-inspector.md)
- **Tools** [panelled cap and peak](tools/human/outfit-cap.mjs)
- **Tests** [held props and first-person contacts](tests/human-grip.test.mjs)
- **Source** [soft tissue and contact response](src/human/tissue.js) · [validation](tests/human-tissue.test.mjs) · [field audit](tools/human/tissue-audit.mjs) · [timings and limitations](docs/Human-tissue.md)
- **Tools** [population benchmark](tools/human/load.mjs) · [browser runner](tools/human/load-review.mjs) · [scene](tools/human/load/scene.js) · [application](tools/human/load/app.js) · [interface](tools/human/load/index.html)
- **Tools** [population cases](tools/human/load/plan.js) · [measurements](tools/human/load/measure.js) · [instancing](tools/human/load/material.js) · [contracts](tests/human-load.test.mjs) · [interpretation](docs/Human-load.md)
- **Tests** [town and raider head alignment](tests/street-head.test.mjs)
- **Source** [lamp and riding helmet anchors](src/human/anchors.js) · [moving contact tests](tests/human-anchors.test.mjs)
- **Source** [outfit fit dependencies](src/human/outfit-dirty.js) · [incremental fitting](tests/human-refit.test.mjs) · [hero CPU benchmark](tools/human/hero-benchmark.mjs)
- **Source** [peer fitting queue](src/human/peers.js) · [public appearance and cancellation](tests/human-peers.test.mjs)
- **Source** [studio light rigs](src/human/studio-light.js)
- **Source** [fitted surface normals](src/human/outfit-normals.js) · [animated facial attachments](src/human/face-fit.js) · [time-aligned speech](src/human/face-speech.js) · [lip and lid audit](tools/human/face-audit.mjs)
- **Tests** [eye and jaw motion](tests/human-face-fit.test.mjs) · [speech timing](tests/human-face-speech.test.mjs) · [facial interface](docs/Human-face.md)
- **Source** [skinned sole contact](src/human/soles.js) · [motion compatibility audit](tools/human/motion-audit.mjs) · [motion regression](tests/human-motion.test.mjs)
- **Source** [crew identity and Team avatars](src/human/companions.js) · [integration](tests/human-companions.test.mjs) · [crew and town continuity](docs/Human-companions.md)
- **Source** [clothing attachment surfaces](src/human/gear-surface.js) · [fitted garment trim](src/human/gear-trim.js) · [fitted plate carriers and harnesses](src/human/gear-carrier.js)
- **Tests** [public bank sharing and extension lifetime](tests/human-library.test.mjs)
- **Source** [seat, foot rail and palm contact](src/human/seat-fit.js) · [fitted seated poses](tests/human-seat.test.mjs)
- **Tools** [offline compiler](tools/human/compile.mjs) · [input verification](tools/human/compile-inputs.mjs) · [content cache](tools/human/compile-cache.mjs) · [tests](tests/human-compile.test.mjs) · [setup](docs/Human-compiler.md)
- **Source** [Fitted grasp](src/human/grasp.js) · [Melee hand placement](src/human/handle.js) · [Street and first person review](tools/human/live-review.mjs)
- **Tools** [Batch population](tools/human/population.mjs) · [Population and audit tests](tests/human-batch.test.mjs)
- **Source** [Terrain contacts](src/human/terrain.js) · [Grounding checks](tests/human-terrain.test.mjs) · [Slope and step review](docs/Human-terrain.md)
- **Source** [Optional torso overlap guard](src/human/folds.js)
- **Tests** [Layered exposure, clouding and hair growth](tests/human-condition.test.mjs)
- **Source** [Cabin and boat fitting](docs/Human-vehicle.md) · [vehicle contact solver](src/human/vehicle-fit.js) · [animated seat and helm probes](tests/human-vehicle.test.mjs)
- **Docs** [Extending the human engine](docs/Human-development.md)
- **Source** [Fitted pedals, handlebars and sidecars](src/human/cycle-fit.js)
- **Docs** [Survivor studio](docs/Survivor-studio.md) · [character provenance](docs/Character-provenance.json)
- **Source** [studio draft](src/wardrobe/studio-draft.js) · [studio layout](src/wardrobe/studio-view.js) · [studio styles](src/wardrobe/studio.css)
- **Tests** [survivor studio](tests/survivor-studio.test.mjs)
- **Source** [walking boot angles, Studio contact and gait transitions](src/walk.js)
- **Tests** [walk and sprint cycles with fitted soles](tests/walk.test.mjs) · [planted turns and guard transitions](tests/stride-path.test.mjs)
- **Source** [DNA format](src/dna-format.mjs) · [editor](src/wardrobe/editor.js) · [traits](src/wardrobe/dna.js) · [identity](src/wardrobe/identity.js) · [morph fields](src/wardrobe/morph.js)
- **Source** [physique profiles and fit](src/wardrobe/physique.js) · [panel seams and cut edges](src/wardrobe/panels.js) · [fitted underwear](src/wardrobe/underwear.js) · [fitted collar](src/wardrobe/collar.js) · [torso and neckline](src/wardrobe/bodice.js) · [limb sections](src/wardrobe/limbs.js) · [hands](src/wardrobe/hands.js) · [shoe lasts](src/wardrobe/footwear.js)
- **Source** [survivor face](src/wardrobe/hero-face.js) · [hair and facial hair](src/wardrobe/hero-hair.js) · [close hands](src/wardrobe/hero-hands.js) · [gloves and cuffs](src/wardrobe/glove-fit.js) · [chains and pendants](src/wardrobe/necklace.js)
- **Source** [garment shape and folds](src/wardrobe/field-cut.js) · [outerwear and pockets](src/wardrobe/shell-seams.js) · [winter shells](src/wardrobe/winter-shell.js) · [pack harness](src/wardrobe/pack-fit.js) · [load-bearing vest](src/wardrobe/load-vest.js) · [boot construction](src/wardrobe/work-boot.js) · [tool belt and fittings](src/wardrobe/tool-leather.js) · [cloth finish and weather](src/wardrobe/refinish.js)
- **Source** [garment atlas coordinates](src/wardrobe/fabric.js) · [sewn details](src/wardrobe/stitch.js) · [assembly pool](src/wardrobe/assembly.js) · [fitting worker](src/wardrobe/fit-worker.js) · [mesh transfer](src/wardrobe/mesh-packet.js)
- **Tests** [proportions, seams and movement](tests/wardrobe-physique.test.mjs) · [asynchronous wardrobe assembly](tests/wardrobe-assembly.test.mjs)
- **Tests** [local detail and weather](tests/player-detail.test.mjs) · [close tailoring](tests/field-cut.test.mjs) · [layered outfits](tests/outerwear-fit.test.mjs) · [fingers and gloves](tests/hero-hands.test.mjs)
- **Tests** [DNA and deformation](tests/dna.test.mjs)
- **Tools** [character validation](tools/check-characters.mjs)
- **Source** [venue catchments](src/wardrobe/sites.js)
- **Tests** [portrait and fit](tests/wardrobe-portraits.test.mjs)
- **Tools** [physical poses](tools/wardrobe/physics.js) · [standing pose](tools/wardrobe/stance.js) · [fitting lights](tools/wardrobe/light.js)
- **Tools** [body line-up](tools/wardrobe/cast.js) · [line-up layout](tools/wardrobe/cast.html) · [line-up styles](tools/wardrobe/cast.css)
- **Tests** [physical poses](tests/wardrobe-physics.test.mjs)
- **Source** [catalogue](src/wardrobe/catalogue.js) · [equipment state](src/wardrobe/wardrobe.js) · [ratings](src/wardrobe/ratings.js) · [loadout](src/wardrobe/loadout.js) · [headwear illustrations](src/wardrobe/head-art.js) · [buckles and insignia](src/wardrobe/trim-art.js) · [kit illustrations](src/wardrobe/kit-art.js) · [gameplay](src/wardrobe/gameplay.js) · [journal](src/wardrobe/closet.js)
- **Source** [printing](src/wardrobe/printing.js) · [preview and costs](src/wardrobe/printing-panel.js)
- **Tests** [printing](tests/printing.test.mjs)
- **Source** [per-copy fabric records](src/wardrobe/fabric-stack.js) · [fabric choices](src/wardrobe/fabric-picker.js)
- **Tests** [fabric stacks](tests/fabric-stack.test.mjs)
- **Source** [recovered dyes and prints](src/wardrobe/recovery.js) · [wearing a set](src/wardrobe/dressing.js)
- **Tests** [wearing a set](tests/wear-set.test.mjs)
- **Tests** [transfer and persistence](tests/recovered-fabric.test.mjs) · [specialist equipment and all sources](tests/worn-layers.test.mjs)
- **Source** [encounters](src/wardrobe/encounters.js) · [distributions](src/wardrobe/distributions.js) · [regions](src/wardrobe/regions.js) · [population](src/wardrobe/population.js)
- **Source** [live](src/wardrobe/live.js) · [outfit mesh](src/wardrobe/outfit-mesh.js) · [tailor](src/wardrobe/tailor.js) · [weave](src/wardrobe/weave.js) · [patterns](src/wardrobe/patterns.js)
- **Source** [equipment](src/wardrobe/equipment.js) · [headgear](src/wardrobe/headgear.js) · [knit cap](src/wardrobe/watch-cap.js) · [luggage](src/wardrobe/luggage.js) · [costumes](src/wardrobe/costumes.js)
- **Source** [portraits](src/wardrobe/portrait.js) · [infected face](src/wardrobe/infected-face.js) · [infected skin](src/wardrobe/infected-light.js) · [stage costumes](src/wardrobe/stagewear.js) · [costume accessories](src/wardrobe/costume-props.js) · [bells and cap](src/wardrobe/costume-bells.js) · [wing panels](src/wardrobe/plumage.js) · [costume discoveries](src/wardrobe/costume-loot.js)
- **Source** [facial relief](src/wardrobe/face-relief.js) · [hair relief](src/wardrobe/hair-relief.js) · [portrait lighting](src/wardrobe/portrait-light.js) · [shared swatches](src/wardrobe/portrait-palette.js)
- **Tests** [costume finds, ownership and wear](tests/wardrobe-costumes.test.mjs) · [fit and movement](tests/costume-fit.test.mjs)
- **Tools** [wardrobe](tools/wardrobe.mjs) · [studio](tools/wardrobe/studio.js) · [look transfer](tools/wardrobe/transfer.js) · [preview](tools/wardrobe/preview.js) · [index](tools/wardrobe/index.html) · [styles](tools/wardrobe/styles.css)
- **Tests** [wardrobe core](tests/wardrobe-core.test.mjs) · [outfit mesh](tests/wardrobe-mesh.test.mjs) · [population](tests/wardrobe-population.test.mjs) · [closet](tests/wardrobe-closet.test.mjs)
- **Docs** [Outfit catalogue](docs/Outfits.md) · [Wardrobe](docs/Wardrobe.md) · [equipment data](docs/Wardrobe-data.md) · [population](docs/Wardrobe-population.md)

- **Source** [survivor](src/survivor.js) · [fitting](src/fitting.js) · [body-motion](src/body-motion.js) · [expression](src/expression.js) · [grip](src/grip.js) · [outerwear](src/outerwear.js) · [workwear](src/workwear.js) · [gear](src/gear.js) · [portraits](src/portraits.js)
- **Source** [ragdoll](src/ragdoll.js) · [ragdoll-pose](src/ragdoll-pose.js) · [skin-seams](src/skin-seams.js) · [shelter-eyes](src/shelter-eyes.js)
- **Tests** [animation](tests/animation.test.mjs) · [body-motion](tests/body-motion.test.mjs) · [expression](tests/expression.test.mjs) · [knockdown](tests/knockdown.test.mjs) · [models](tests/models.test.mjs)
- **Tools** [characters](tools/characters.mjs) · [gear](tools/gear.mjs) · [portraits](tools/portraits.mjs) · [retarget](tools/retarget.mjs) · [character pack](tools/character-pack.mjs)
- **Docs** [Art.md](docs/Art.md) · [source-models.sha256](docs/source-models.sha256)
- **Assets** [assets/characters/](assets/characters/) · [assets/gear/](assets/gear/)

### Wildlife and vegetation

Place plants and habitat-specific animals. Draw herds, update behaviour and preserve species observations in the journal.

- **Source** [patches and harvests](src/wild-signs.js) · [reading tracks](src/wild-sign-tracks.js) · [seasonal field models](src/wild-sign-mesh.js) · [field journal](src/wild-sign-guide.js)
- **Tests** [gathering and habitat](tests/wild-signs.test.mjs) · [animal trails](tests/wild-sign-tracks.test.mjs)
- **Source** [planting](src/planting.js) · [flora](src/flora.js) · [habitat](src/habitat.js) · [understory](src/understory.js) · [verge cover](src/verge-cover.js) · [sediment](src/sediment.js) · [ledges](src/ledges.js) · [forest floor](src/forest-floor.js) · [harvest](src/harvest.js) · [habitats](src/habitats.js) · [wildlife](src/wildlife.js) · [wildlife-panel](src/wildlife-panel.js) · [wildlife-view](src/wildlife-view.js) · [wildlife.css](src/wildlife.css) · [livestock](src/livestock.js)
- **Source** [fauna skin](src/fauna-skin.js) · [cattle](src/cattle.js) · [cattle-pose](src/cattle-pose.js) · [observations](src/observations.js) · [wildlife-contact](src/wildlife-contact.js)
- **Tests** [harvest](tests/harvest.test.mjs) · [forest floor](tests/forest-floor.test.mjs) · [habitat](tests/habitat.test.mjs) · [ledges](tests/ledges.test.mjs) · [animal interactions](tests/fauna-hits.test.mjs) · [wildlife](tests/wildlife.test.mjs) · [sheep](tests/sheep.test.mjs) · [cattle](tests/cattle.test.mjs) · [road-trees](tests/road-trees.test.mjs) · [wildlife-contact](tests/wildlife-contact.test.mjs)
- **Tools** [crowns](tools/crowns.mjs) · [wildlife](tools/wildlife.mjs)
- **Assets** [assets/wildlife/](assets/wildlife/)

### Survival and health

Update needs, injuries, vitals, wounds and medical effects. Preserve the state of the survivor across time advances.

- **Tools** [supply trials](tools/supply-trial.mjs) · [terrain and walking](tools/supply/ground.mjs) · [camp and courier decisions](tools/supply/route.mjs) · [accounting](tools/supply/record.mjs) · [96-day results](docs/Supply-trials.md)
- **Source** [action advice](src/damage-guide.js)
- **Source** [contact history](src/incoming-hit.js) · [last hit](src/impact-review.js) · [immediate cue](src/impact-view.js) · [cue placement](src/impact-view.css)
- **Tests** [condition and treatment](tests/impact-review.test.mjs) · [direction and loss](tests/incoming-hit.test.mjs)
- **Source** [drying and relighting](src/camp/rack-time.js) · [catchment](src/camp/rain.js) · [work orders](src/camp/rack.js) · [fire trays](src/camp/rack-model.js)
- **Tests** [drying and shared collection](tests/camp-rack.test.mjs) · [rain collection](tests/camp-rain.test.mjs) · [supply comparison](tests/supply-trial.test.mjs)
- **Source** [vital signs](src/metabolism.js) · [forecasts](src/outlook/projection.js) · [planning and risks](src/outlook/panel.js) · [charts](src/outlook/planner.css)
- **Tests** [forecasts and time costs](tests/outlook.test.mjs)
- **Source** [three circuits](src/relief/dispatches.js) · [receipts and validation](src/relief/book.js) · [post sites](src/relief/posts.js) · [orders and rewards](src/relief/work.js) · [field models](src/relief/pennant.js) · [distance rings](src/relief/chart.js) · [journal](src/relief/panel.js) · [post layout](src/relief/posts.css) · [scenes for letters](src/relief/prints.js)
- **Tests** [handovers and authority](tests/relief-posts.test.mjs)
- **Source** [camp light](src/camp-light.js) · [watch lantern](src/watch-lantern.js)
- **Tests** [camp light](tests/camp-light.test.mjs)
- **Source** [survival](src/survival.js) · [injury](src/injury.js) · [injured-motion](src/injured-motion.js) · [wound-view](src/wound-view.js) · [vitals](src/vitals.js) · [vitals.css](src/vitals.css) · [provisions](src/provisions.js) · [camp contact](src/camp-contact.js) · [camp contact tests](tests/camp-contact.test.mjs) · [camp plan](src/camp-plan.js) · [camp preview](src/camp-preview.js) · [placement tests](tests/camp-plan.test.mjs)
- **Source** [cooking choices](src/food/cookbook.js) · [expiry batches](src/food/freshness.js)
- **Tests** [freshness](tests/freshness.test.mjs)
- **Tests** [cookbook](tests/cookbook.test.mjs)
- **Source** [meal composition](src/food/nutrition.js)
- **Tests** [nutrition](tests/nutrition.test.mjs)
- **Source** [treatment previews](src/recovery-panel.js) · [first aid](src/care.js) · [wellbeing](src/wellbeing.js) · [journal controls](src/wellbeing-panel.js) · [household](src/household.js) · [fieldwork](src/fieldwork.js) · [unfinished work](src/unfinished.js) · [skill effects](src/skills.js) · [condition rules](src/condition-guide.js)
- **Tests** [recovery](tests/recovery-panel.test.mjs) · [care](tests/care.test.mjs) · [wellbeing](tests/wellbeing.test.mjs) · [household](tests/household.test.mjs) · [reachable water](tests/field-water.test.mjs) · [fieldwork](tests/fieldwork.test.mjs) · [unfinished work](tests/unfinished.test.mjs) · [skill effects](tests/skills.test.mjs) · [condition rules](tests/condition-guide.test.mjs)
- **Source** [offcuts](src/wardrobe/offcuts.js) · [pocket lots](src/wardrobe/pocket-lots.js) · [unpick](src/wardrobe/unpick.js) · [unpick preview](src/wardrobe/unpick-panel.js)
- **Tests** [unpick](tests/unpick.test.mjs)
- **Source** [sewing patterns and tables](src/wardrobe/pattern-book.js)
- **Tests** [sewing](tests/sewing.test.mjs)
- **Source** [sewing supplies](src/wardrobe/notions.js) · [notion art](src/item-art/notions.js) · [physical sewing materials](src/item-models/notions.js)
- **Tests** [sewing supplies](tests/notions.test.mjs)
- **Source** [pigments and patterns](src/wardrobe/dyestuff.js) · [dye labels](src/item-art/dyestuff.js) · [bottles and transfers](src/item-models/dyestuff.js)
- **Tests** [dye supplies](tests/dyestuff.test.mjs)
- **Source** [textile properties](src/wardrobe/textiles.js)
- **Tests** [recovered textiles](tests/textiles.test.mjs)
- **Source** [shelter care](src/shelter-care.js) · [shower controls](src/shower.js) · [bath linen](src/bath-linen.js) · [shower fittings](src/shower-fitting.js) · [water spray](src/shower-water.js) · [ageing](src/facade-age.js) · [pasture families](src/husbandry.js) · [outdoor clothing](src/garment-care.js)
- **Tests** [shelter care](tests/shelter-care.test.mjs) · [shower](tests/shower.test.mjs) · [pasture families](tests/husbandry.test.mjs) · [outdoor clothing](tests/garment-care.test.mjs)
- **Source** [direct connection](src/expedition-link.js) · [team controls](src/expedition.js)
- **Tests** [teams and peer messages](tests/expedition.test.mjs)
- **Tests** [injury](tests/injury.test.mjs) · [vitals](tests/vitals.test.mjs) · [time-skips](tests/time-skips.test.mjs)

### Crowds and encounters

Populate a district, animate nearby actors and manage encounters, pursuit and outbreak state. Check occlusion, animations and spatial queries.

- **Source** [lane and escape scoring](src/horde-breakout.js) · [field guide](src/infected-guide.js) · [visible occupations](src/infected-lens.js) · [records and receipt checks](src/infected-notes.js) · [uniform illustrations](src/infected-plate.js)
- **Tests** [signal, lift and escape](tests/horde-breakout.test.mjs) · [recognition and recovery](tests/infected-guide.test.mjs)
- **Source** [stride changes](src/infected-footwork.js) · [stair contacts](src/infected-steps.js)
- **Tests** [stable contacts](tests/infected-footwork.test.mjs)
- **Source** [barriers, kerbs and stairs](src/ragdoll-surfaces.js) · [support for carried equipment](src/ragdoll-support.js) · [knockdown records](src/ragdoll-save.js)
- **Tests** [floor heights](tests/ragdoll-contact.test.mjs) · [resume and settle](tests/ragdoll-restore.test.mjs)
- **Source** [wave caps and missing IDs](src/horde-rules.js) · [walking orders](src/horde-courier.js) · [damage and contact times](src/horde-timing.js)
- **Tests** [two-stop challenges](tests/horde-courier.test.mjs)
- **Tests** [wave restoration and occupied seats](tests/horde-pacing.test.mjs)
- **Source** [last known position and search](src/infected-search.js) · [ten-round sets](src/horde-series.js) · [challenges and results](src/horde-panel.js)
- **Tests** [pursuit and barriers](tests/infected-search.test.mjs) · [round stragglers](tests/horde-stragglers.test.mjs) · [round history and scoring](tests/horde-series.test.mjs)
- **Source** [actors](src/actors.js) · [actor-ray](src/actor-ray.js) · [crowd](src/crowd.js) · [infected-motion](src/infected-motion.js) · [strike pose and reach](src/swipe-contact.js) · [horde](src/horde.js) · [late pursuit routes](src/horde-detour.js) · [infected-save](src/infected-save.js) · [infected-gear](src/infected-gear.js) · [infected-hit](src/infected-hit.js) · [infected-wear](src/infected-wear.js) · [outbreak](src/outbreak.js)
- **Source** [shelves and fittings](src/stock/shelf-profiles.js) · [quantities and uniforms](src/stock/search-chances.js) · [search chance controls](src/stock/chance-panel.js)
- **Tests** [search chances](tests/search-chances.test.mjs)
- **Source** [infected pocket odds](src/stock/pocket-guide.js)
- **Source** [professions](src/professions.js) · [infected-designs](src/infected-designs.js) · [infected-costumes](src/infected-costumes.js) · [infected-kit](src/infected-kit.js) · [infected-form](src/infected-form.js) · [infected-body](src/infected-body.js) · [infected-head](src/infected-head.js) · [infected-fabric](src/infected-fabric.js)
- **Source** [pose bank](src/pose-bank.js)
- **Source** [driver step and hit envelope](src/driver-exit.js)
- **Tests** [door warnings](tests/raider-sign.test.mjs)
- **Source** [occupied door signs](src/raider-sign.js)
- **Tests** [survivor and vehicle contacts](tests/raid-collision.test.mjs)
- **Tests** [Survival starts and save isolation](tests/encounter-visits.test.mjs)
- **Source** [Survival starts](src/encounter-visits.js)
- **Tests** [melee and gunfire between groups](tests/raid-contact.test.mjs)
- **Source** [infected and raider encounters](src/raid-contact.js)
- **Source** [shared encounters](src/raid-channel.js) · [private room encounters](src/raid-relay.js) · [visitor sounds and torch](src/raid-signals.js) · [visitor grenade flight](src/raid-throws.js)
- **Tests** [shared raiders and getaway recovery](tests/raid-network.test.mjs) · [visitor stealth](tests/raider-signals.test.mjs)
- **Source** [holdouts](src/raids.js) · [entrances and guard positions](src/raider-sites.js) · [raider gear](src/raider-kit.js) · [defence and warnings](src/raider-ai.js) · [sight and hearing](src/raider-senses.js) · [team tactics](src/raider-tactics.js) · [falling back under cover](src/raider-support.js) · [suppression and hazards](src/raider-cover.js) · [walking routes](src/raider-route.js) · [obstacles and portals](src/raider-route-grid.js) · [shot contacts](src/raider-hit.js) · [limb injuries](src/raider-injury.js) · [persistence](src/raid-state.js) · [alerts](src/raid-alert.js) · [spoken lines](src/raid-lines.js)
- **Source** [getaway routes](src/getaway-route.js) · [pursuing infected](src/getaway-chase.js) · [carjacking](src/getaway.js) · [raider poses](src/raider-pose.js) · [stride and aiming](src/raider-motion.js) · [raider hit reactions and fragments](src/raider-wounds.js) · [held weapons](src/raider-props.js)
- **Tests** [raider encounters](tests/raids.test.mjs) · [perception](tests/raider-senses.test.mjs) · [squad response](tests/raider-tactics.test.mjs) · [taking cover](tests/raider-cover.test.mjs) · [pursuit routes](tests/raider-route.test.mjs) · [lasting injuries](tests/raider-condition.test.mjs) · [private raid reconciliation](tests/raider-relay.test.mjs) · [house fixture](tests/raid-house.mjs) · [building clearance](tests/raider-sites.test.mjs) · [gear and loot](tests/raider-kit.test.mjs) · [car and driver](tests/getaway.test.mjs) · [getaway chase](tests/getaway-chase.test.mjs) · [combat](tests/raider-hit.test.mjs) · [weapon damage](tests/raider-injury.test.mjs) · [alerts](tests/raid-alert.test.mjs) · [actor presentation](tests/raider-view.test.mjs)
- **Source** [footfalls and actions](src/action-noise.js) · [impacts](src/impact-noise.js) · [vehicle sound](src/vehicle-noise.js) · [sound propagation](src/infected-hearing.js) · [perception](src/infected-perception.js) · [pack steering](src/infected-steering.js)
- **Tests** [actions](tests/action-noise.test.mjs) · [impact positions](tests/impact-noise.test.mjs) · [engine and doors](tests/vehicle-noise.test.mjs) · [perception](tests/infected-perception.test.mjs) · [listener](tests/infected-hearing.test.mjs) · [shots and lures](tests/infected-reports.test.mjs) · [vehicle pursuit](tests/infected-engines.test.mjs) · [witnesses](tests/infected-witnesses.test.mjs) · [pack steering](tests/infected-steering.test.mjs)
- **Source** [visual recognition and local light](src/infected-attention.js)
- **Source** [committed strikes and turns](src/infected-commitment.js)
- **Tests** [swipe timing and stance](tests/infected-commitment.test.mjs)
- **Tests** [glimpses, shadows and witnesses](tests/infected-attention.test.mjs)
- **Docs** [trace guide](docs/Pursuit.md)
- **Tools** [pursuit trace](tools/pursuit-trace.mjs) · [gate replay](tools/pursuit-gate.mjs)
- **Tests** [pursuit trace](tests/pursuit-trace.test.mjs)
- **Tools** [crowd route](tools/pursuit-route.mjs)
- **Tests** [crowd route](tests/pursuit-route.test.mjs)
- **Tests** [crew contacts](tests/crew-contact.test.mjs)
- **Source** [pursuit cues](src/pursuit-cues.js)
- **Tests** [pursuit cues](tests/pursuit-cues.test.mjs)
- **Source** [infected identity](src/infected-identity.js) · [pursuit](src/infected-pursuit.js) · [idle stance](src/infected-rest.js)
- **Tests** [infected identity](tests/infected-identity.test.mjs) · [pursuit](tests/infected-pursuit.test.mjs)
- **Tests** [infected-tailoring](tests/infected-tailoring.test.mjs) · [infected portraits](tests/infected-portraits.test.mjs) · [character pack](tests/character-pack.test.mjs)
- **Source** [watch HUD](src/watch-hud.js) · [night watch styles](src/night-watch.css)
- **Tests** [watch HUD](tests/watch-hud.test.mjs)
- **Source** [night watch](src/night-watch.js) · [night population](src/night-population.js) · [city streets](src/city-population.js) · [road encounters](src/road-population.js)
- **Tests** [city street density and moving sightlines](tests/city-population.test.mjs)
- **Tests** [night watch](tests/night-watch.test.mjs) · [night population](tests/night-population.test.mjs) · [road encounters](tests/road-population.test.mjs)
- **Source** [population](src/population.js) · [pursuit-climb](src/pursuit-climb.js) · [siege](src/siege.js) · [combat](src/combat.js) · [fight-pose](src/fight-pose.js) · [targeting](src/targeting.js) · [fist](src/fist.js) · [swing](src/swing.js) · [nearby choices](src/interaction-choice.js)
- **Source** [field-kit](src/field-kit.js) · [breathing, recoil and reload motion](src/field-motion.js) · [field-pose](src/field-pose.js) · [field-props](src/field-props.js) · [aim, breath control and reload state](src/field-state.js)
- **Source** [inspection controls](src/item-study.js) · [scale and model preview](src/item-preview.js)
- **Tests** [inventory inspection](tests/item-preview.test.mjs)
- **Source** [trial outfit](src/wardrobe/try-on.js) · [comparison](src/wardrobe/try-on-panel.js)
- **Tests** [outfit previews](tests/try-on.test.mjs)
- **Source** [daily shop signs](src/stock/offers.js) · [extra goods](src/stock/extras.js) · [supply guide](src/supply-guide.js) · [supply guide layout](src/supply-guide.css) · [matching and related outfits](src/stock/guide.js) · [item sources](src/stock/sources.js)
- **Tests** [advertised offers](tests/offers.test.mjs) · [public sources](tests/stock-extras.test.mjs) · [sources and supply guide](tests/supply-guide.test.mjs)
- **Source** [household gun safe](src/gun-safe.js) · [household pistol stock](src/stock/home-safe.js)
- **Tests** [gun safe placement, stock and saves](tests/home-safe.test.mjs)
- **Source** [Armoury location hints and nearby sources](src/stock/locations.js)
- **Tests** [starting gear and nearby leads](tests/equipment-leads.test.mjs)
- **Source** [firearm catalogue](src/armory.js) · [melee catalogue](src/melee-kit.js) · [explosives and throwables](src/ordnance.js) · [Armoury and turntable](src/weapon-room.js)
- **Source** [grip and sight positions](src/weapon-design.js) · [mesh construction](src/weapon-mesh.js) · [firearms](src/weapon-model.js) · [melee models](src/melee-model.js) · [ordnance models](src/ordnance-model.js) · [surface and moving parts](src/weapon-finish.js)
- **Source** [fire control](src/fire-control.js) · [support and trigger hand](src/combat-grip.js) · [gun audio](src/audio-fire.js) · [spent cases](src/ejected-cases.js)
- **Tools** [inventory sheet compiler](tools/armory-art.mjs) · [drawing layers](tools/armory/plate.mjs) · [sidearms](tools/armory/sidearms.mjs) · [long arms](tools/armory/long-arms.mjs) · [hand tools](tools/armory/tools.mjs) · [field equipment](tools/armory/field.mjs)
- **Tests** [field motion](tests/field-motion.test.mjs) · [fire control](tests/fire-control.test.mjs) · [melee](tests/melee-kit.test.mjs) · [ordnance](tests/ordnance.test.mjs) · [weapon rendering](tests/weapon-render.test.mjs)
- **Tests** [combat-animation](tests/combat-animation.test.mjs) · [combat](tests/combat.test.mjs) · [hand contacts](tests/combat-grip.test.mjs) · [field-kit](tests/field-kit.test.mjs) · [field-state](tests/field-state.test.mjs) · [horde-neighbors](tests/horde-neighbors.test.mjs) · [horde](tests/horde.test.mjs) · [infected-save](tests/infected-save.test.mjs) · [infected-gear](tests/infected-gear.test.mjs) · [injured-crowd](tests/injured-crowd.test.mjs)
- **Tests** [outbreak](tests/outbreak.test.mjs) · [population](tests/population.test.mjs) · [siege](tests/siege.test.mjs) · [targeting](tests/targeting.test.mjs) · [reach and cancellation](tests/interaction-contact.test.mjs) · [professions](tests/professions.test.mjs) · [infected-costumes](tests/infected-costumes.test.mjs)

### Companions and objectives

Track the local relay, crew, conversations and partner movement, including travel in a vehicle.

- **Source** [routes to finished tins](src/letterbox/return-map.js) · [weather and cover](src/letterbox/shelter.js)
- **Tests** [bearings and field controls](tests/letterbox-field.test.mjs)
- **Source** [letterboxing decisions](src/letterbox/book.js) · [stamp book styles](src/letterbox/book.css) · [bearing chart](src/letterbox/chart.js) · [waymarks and tins](src/letterbox/mesh.js) · [trail actions](src/letterbox/play.js) · [local stamps and stock](src/letterbox/prints.js) · [validation and replies](src/letterbox/records.js) · [physical approaches](src/letterbox/route.js) · [nearby starts](src/letterbox/scout.js) · [valid terrain](src/letterbox/sites.js) · [correspondence](src/letterbox/stories.js)
- **Tests** [field progression](tests/letterbox.test.mjs) · [host and guest actions](tests/letterbox-authority.test.mjs) · [terrain and bearings](tests/letterbox-routes.test.mjs) · [authoring test helpers](tests/letterbox-fixture.mjs)
- **Source** [voices and places](src/crew/meet-story.js) · [agreements](src/crew/meet-record.js) · [shared stops](src/crew/meet-sites.js) · [stair and bank paths](src/crew/meet-walk.js) · [landing cues](src/crew/meet-guide.js) · [orders and movement](src/crew/meet-order.js) · [invitations and profile](src/crew/meet-panel.js)
- **Tests** [arrivals and conversation](tests/crew-meet.test.mjs) · [meeting fixtures](tests/crew-meeting.mjs) · [co-op checks](tests/crew-meet-authority.test.mjs) · [previews](tests/crew-meet-panel.test.mjs) · [stairs and gates](tests/crew-meet-routes.test.mjs)
- **Source** [profession abilities](src/crew/favours.js) · [meeting sites](src/crew/handovers.js) · [service receipts](src/crew/passbook.js) · [dialogue](src/crew/reactions.js) · [service and local answers](src/crew/ticket.js) · [three requests](src/crew/ticket-story.js) · [Crew and boarding pages](src/crew/ticket-panel.js) · [ticket layout](src/crew/ticket.css)
- **Tests** [special actions](tests/crew-favours.test.mjs) · [crew fixtures](tests/crew-party.mjs) · [local and service replies](tests/crew-ticket.test.mjs) · [two transfers](tests/crew-journey.test.mjs) · [two seats and reconnect](tests/crew-authority.test.mjs)
- **Source** [picture folds](src/neighbourhood/plates.js) · [matching doors](src/neighbourhood/streets.js) · [reading and deductions](src/neighbourhood/stories.js) · [neighbourhood stories](src/neighbourhood/editions.js) · [journal state](src/neighbourhood/records.js) · [story index](src/neighbourhood/archive.js) · [subject marks](src/neighbourhood/signet.js) · [story layout](src/neighbourhood/stories.css)
- **Tests** [gold corners](tests/neighbourhood-stories.test.mjs)
- **Source** [First Light progress](src/first-light.js) · [night routes](src/first-light-sites.js) · [radio scripts](src/first-light-story.js) · [crew journal](src/first-light-panel.js)
- **Tests** [mission and reward](tests/first-light.test.mjs) · [reachable sites](tests/first-light-routes.test.mjs)
- **Source** [company](src/company.js) · [last round](src/last-round.js) · [night shift stories](src/round-stories.js) · [reunion](src/reunion.js) · [contact](src/contact.js) · [partner](src/partner.js) · [passenger](src/passenger.js) · [relay](src/relay.js) · [arrival checks](src/arrival.js) · [walking routes](src/walking-route.js)
- **Tests** [company](tests/company.test.mjs) · [last round](tests/last-round.test.mjs) · [reunion](tests/reunion.test.mjs) · [arrival](tests/arrival.test.mjs) · [relay](tests/relay.test.mjs) · [survival-expedition](tests/survival-expedition.test.mjs)

### Inventory and crafting

Define goods and quantities, compute carried mass and stack limits, manage nearby supplies and present inventory, recipes and the workbench.

- **Source** [field options and picking](src/gather-guide.js) · [approach, stops and progress](src/gather-walk.js) · [supplies in the field](src/gather-marker.js)
- **Tests** [marker lifetime and geometry](tests/gather-marker.test.mjs) · [terrain and supplies](tests/gather-walk.test.mjs)
- **Source** [garden to crate](src/camp/harvest.js) · [district shifts](src/relief/yard.js) · [work yard pictures](src/relief/yard-print.js)
- **Tests** [harvest and storage](tests/camp-harvest.test.mjs) · [orders and receipts](tests/relief-yard.test.mjs)
- **Source** [campsite search](src/camp/survey.js) · [pennant siting](src/relief/survey.js)
- **Tests** [ground clearance](tests/camp-survey.test.mjs) · [post trails](tests/post-survey.test.mjs)
- **Source** [moving stock](src/camp/cargo.js) · [irrigation](src/camp/garden.js) · [carrying](src/camp/handling.js) · [changing gear](src/camp/models.js) · [workbench](src/camp/panel.js) · [durability](src/camp/state.js) · [service costs](src/camp/work.js) · [layout](src/camp/workbench.css)
- **Tests** [equipment states](tests/camp-art.test.mjs) · [field care](tests/camp-bench.test.mjs) · [intact loads](tests/camp-moves.test.mjs) · [costs and authority](tests/camp-work.test.mjs)
- **Source** [alternative ingredients](src/recipe-choices.js) · [batch planning](src/recipe-quote.js)
- **Tests** [ingredients and pack capacity](tests/recipe-quote.test.mjs)
- **Source** [keepsake drawings](src/item-art/souvenirs.js) · [first aid drawings](src/item-art/care.js) · [wild foods](src/food/wild.js) · [handfuls and berry clusters](src/food/picking.js) · [wild food drawings](src/item-art/wild.js)
- **Tests** [wild stock](tests/wild-stock.test.mjs)
- **Source** [gathering profiles](src/stock/gathering.js) · [milling](src/food/milling.js) · [drawings of field crops](src/item-art/milling.js)
- **Tests** [field stock](tests/field-stock.test.mjs)
- **Source** [crops and meals](src/food/garden.js) · [crop models](src/food/crop-props.js) · [garden drawings](src/item-art/garden.js) · [kitchen shapes](src/item-art/servings.js)
- **Tests** [garden harvest](tests/garden-harvest.test.mjs)
- **Source** [market produce](src/food/hand-props.js) · [cartons, tins and bottles](src/food/packed.js) · [cuts, cups and cooked dishes](src/food/dishes.js) · [cooked toppings](src/food/garnish.js) · [grains, packets and cakes](src/food/cupboard.js)
- **Tests** [food models](tests/food-models.test.mjs)
- **Source** [dishes](src/food/kitchens.js) · [tableware](src/food/kitchen-models.js) · [menu illustrations](src/item-art/kitchens.js) · [restaurant stock](src/stock/kitchens.js)
- **Tests** [restaurant menus](tests/kitchens.test.mjs)
- **Source** [local menus](src/food/tearoom.js) · [drinks and snacks](src/item-art/tearoom.js) · [cups and plates](src/food/tea-models.js)
- **Source** [preserving recipes](src/food/preserves.js) · [crock and packet labels](src/food/preserve-labels.js) · [preserve drawings](src/item-art/preserves.js) · [preserved food models](src/food/preserve-models.js)
- **Tests** [preserve a harvest](tests/preserves.test.mjs)

- **Source** [regional pantry](src/food/seasonings.js) · [market distribution](src/stock/regional-food.js) · [market art](src/item-art/seasonings.js) · [market models](src/food/market-models.js)
- **Tests** [regional food](tests/regional-food.test.mjs) · [café service](tests/tearoom.test.mjs)
- **Source** [groceries and dishes](src/food/pantry.js) · [pantry art](src/item-art/pantry.js) · [serving models](src/food/serving.js)
- **Tests** [pantry](tests/pantry.test.mjs)
- **Source** [ink and cloth](src/item-art/ink.js) · [provisions](src/item-art/provisions.js) · [essentials](src/item-art/essentials.js) · [finds](src/item-art/finds.js)
- **Tools** [item drawing audit and gallery](tools/item-art.mjs) · [pair comparison](tools/item-pairs.mjs)
- **Tests** [compare pack cells](tests/item-pairs.test.mjs)
- **Tests** [inventory art](tests/item-art.test.mjs)
- **Source** [inventory](src/inventory.js) · [equipment comparison](src/equipment-comparison.js) · [inventory-art](src/inventory-art.js) · [inventory.css](src/inventory.css) · [items](src/items.js) · [goods](src/goods.js) · [packing](src/packing.js) · [pack-stage](src/pack-stage.js) · [vicinity](src/vicinity.js) · [panel focus](src/panel-focus.js) · [quantity](src/quantity.js) · [transfer limits](src/transfer-plan.js)
- **Source** [recipe-panel](src/recipe-panel.js) · [workshop](src/workshop.js) · [finds](src/finds.js) · [action-bar](src/action-bar.js)
- **Source** [weapon quest and directions](src/weapon-quest.js)
- **Tests** [weapon quest](tests/weapon-quest.test.mjs)
- **Source** [night supplies](src/stock/night-kit.js) · [shelter checklist](src/stock/night-panel.js)
- **Tests** [night supply planning](tests/night-kit.test.mjs)

- **Source** [shop route and checkout](src/stock/checkout.js) · [counter selection](src/stock/counter-selection.js) · [confirmed room receipt](src/stock/counter-receipt.js) · [planned craft](src/assembly.js) · [component batches](src/material-plan.js) · [shopping stops](src/stock/errands.js) · [public stock chances](src/stock/stop-odds.js) · [shopping list](src/shopping.js) · [targets and supply counts](src/shopping-panel.js)
- **Tests** [checkout](tests/checkout.test.mjs) · [counter selection](tests/counter-selection.test.mjs) · [planned craft](tests/assembly.test.mjs) · [material planning](tests/material-plan.test.mjs) · [shopping stops](tests/errands.test.mjs) · [shopping list](tests/shopping.test.mjs)
- **Source** [salvage plans](src/reclaim.js) · [batch plans and workbenches](src/craft-plan.js)
- **Tests** [crafting from salvage](tests/reclaim.test.mjs) · [batch plans](tests/craft-plan.test.mjs)
- **Docs** [authoring conventions](docs/Authoring.md)
- **Tools** [gameplay catalogue](tools/content-catalogue.mjs) · [gameplay contracts](tools/content-validation.mjs)
- **Tests** [gameplay contracts](tests/content-catalogue.test.mjs)
- **Source** [recipe variants](src/recipe-variants.js) · [missions, encounters and speech](src/mission-rules.js)
- **Source** [trade recipes](src/trade-goods.js) · [gathering and lessons](src/trade-school.js) · [trail library](src/trail-library.js)
- **Tests** [trade school](tests/trade-school.test.mjs) · [custom packs](tests/trail-library.test.mjs)
- **Tests** [inventory](tests/inventory.test.mjs) · [pack-stage](tests/pack-stage.test.mjs) · [action-bar](tests/action-bar.test.mjs) · [hands](tests/hands.test.mjs) · [panel focus](tests/panel-focus.test.mjs) · [quantity](tests/quantity.test.mjs)

### Shops and deliveries

Choose tenants and stock. Connect household items, deliveries, shop and yard displays, local directories, appraisals and trade panels.

- **Source** [counter assortments](src/stock/merchants.js) · [prices](src/stock/prices.js) · [companies](src/companies.js) · [delivery](src/delivery.js) · [directory-panel](src/directory-panel.js) · [directory-world](src/directory-world.js) · [households](src/households.js) · [shopbook](src/shopbook.js) · [trade](src/trade.js) · [trade-panel](src/trade-panel.js)
- **Source** [staff uniforms and clothing suppliers](src/stock/workwear.js)
- **Tests** [staff and personal wardrobes](tests/workwear.test.mjs)
- **Source** [physical fittings](src/stock/fixtures.js) · [base draws](src/stock/supplies.js) · [specialist equipment and sealed manifests](src/stock/equipment.js)
- **Source** [materials and yields](src/salvage.js) · [salvage illustrations](src/item-art/salvage.js) · [parcel routes](src/stock/parcels.js) · [papers and stories](src/papers.js) · [printed illustrations](src/item-art/papers.js) · [vehicle names and local leads](src/stock/road-guide.js) · [vehicle luggage](src/stock/transport.js) · [collections in the journal](src/keepsake-panel.js) · [collection styles](src/keepsakes.css) · [venue keepsakes](src/souvenirs.js) · [visible items](src/stock/displays.js) · [specialist shelves](src/stock/specialties.js) · [weighted assortments and rates](src/stock/drop-table.js)
- **Tools** [working shelf odds](tools/drop-tables.mjs)
- **Tools** [loot tables builder](tools/stock-studio.mjs) · [rates and drafts](tools/stock-studio/model.js) · [workspace](tools/stock-studio/index.html) · [controls](tools/stock-studio/view.js) · [style](tools/stock-studio/screen.css) · [interactive traces](tools/stock-studio/traces.js)
- **Tests** [loot tables and drafts](tests/stock-studio.test.mjs)
- **Tests** [salvage](tests/salvage.test.mjs) · [parcel routes](tests/parcels.test.mjs) · [paper sources and parcels](tests/papers.test.mjs) · [parked vehicle leads](tests/road-guide.test.mjs) · [vehicle stock and capacities](tests/transport-stock.test.mjs) · [personal collection records](tests/keepsakes.test.mjs) · [keepsakes](tests/souvenirs.test.mjs) · [worktop displays](tests/table-displays.test.mjs) · [weighted stock](tests/drop-tables.test.mjs)
- **Tests** [source and reachability contracts](tests/stock-sources.test.mjs)
- **Source** [Motel bay](src/world-depth/activities/episodes/quiet-hours.js) · [Guest, tuning and payment](src/motel-guest.js) · [Guest and approach identities](src/world-depth/id/client/motel-guest.js)
- **Tests** [Tune the guest’s car and return for one payment](tests/role-quiet-hours.test.mjs)

- **Source** [Private postal survey and searched rack contact](src/world-depth/id/client/parcel.js) · [Searched sorting office label](src/parcel-label.js)
- **Tests** [Two postal searches, Atlas travel and cold retries](tests/role-postal-journey.test.mjs)
- **Tools** [district stock audit](tools/stock-audit.mjs) · [acquisition paths](tools/stock-paths.mjs) · [encounters and transactions](tools/stock-actions.mjs)
- **Tests** [acquisition paths](tests/stock-paths.test.mjs)
- **Source** [products](src/products.js) · [food-props](src/food-props.js) · [local-stock](src/local-stock.js) · [yard-sale](src/yard-sale.js) · [yard-stock](src/yard-stock.js) · [places](src/places.js) · [appraisal](src/appraisal.js)
- **Tests** [garden exchange signs and product labels](tests/yard-signs.test.mjs)
- **Tests** [distant housing windows, foundations and projections](tests/horizon-windows.test.mjs) · [office glass coatings and room coordinates](tests/office-windows.test.mjs)
- **Tests** [Russian roof materials at street level and on the skyline](tests/russian-coverings.test.mjs)
- **Tests** [counter sales](tests/merchants.test.mjs) · [shops](tests/shops.test.mjs) · [shopfronts](tests/shopfronts.test.mjs) · [households](tests/households.test.mjs) · [appraisal](tests/appraisal.test.mjs)

### Vehicle models

The Motor Pool and the game share a seed, a set of vehicle dimensions and three detail levels. Follow a build through its body, glass, lights, equipment and cabin into the street renderer. The original vehicle assets remain available for chassis survey tests.

- **Source** [trade signs](src/coach/fleet-identity.js) · [shop lettering](src/coach/fleet-art.js)
- **Tests** [liveries](tests/coach-fleet-identity.test.mjs)
- **Source** [catalogue](src/coach/catalogue.js) · [plan](src/coach/plan.js) · [design](src/coach/design.js) · [passenger](src/coach/passenger.js) · [special-design](src/coach/special-design.js) · [fittings](src/coach/fittings.js) · [clearance](src/coach/clearance.js) · [mounts](src/coach/mounts.js)
- **Source** [assembly](src/coach/assembly.js) · [mesh](src/coach/mesh.js) · [skin](src/coach/skin.js) · [glass](src/coach/glass.js) · [face](src/coach/face.js) · [coupés](src/coach/coupes.js) · [wheels](src/coach/wheels.js) · [aero](src/coach/aero.js) · [equipment](src/coach/equipment.js) · [bed-cargo](src/coach/bed-cargo.js) · [roof-cargo](src/coach/roof-cargo.js)
- **Source** [heritage](src/coach/heritage.js) · [special](src/coach/special.js) · [options](src/coach/options.js) · [open-wheel](src/coach/open-wheel.js) · [machines](src/coach/machines.js) · [commercial](src/coach/commercial.js) · [payloads](src/coach/payloads.js) · [municipal](src/coach/municipal.js) · [transit](src/coach/transit.js)
- **Source** [proportions](src/coach/proportions.js) · [selection](src/coach/selection.js) · [history](src/coach/history.js) · [personal](src/coach/personal.js) · [service-kit](src/coach/service-kit.js)
- **Source** [finish](src/coach/finish.js) · [shader](src/coach/shader.js) · [pool](src/coach/pool.js)
- **Tests** [coach-decals](tests/coach-decals.test.mjs) · [coach-design](tests/coach-design.test.mjs) · [coach-geometry](tests/coach-geometry.test.mjs) · [coach-world](tests/coach-world.test.mjs)
- **Tools** [Motor Pool build](tools/motor-pool.mjs) · [page](tools/motor-pool/index.html) · [layout](tools/motor-pool/pool.css) · [view](tools/motor-pool/view.js) · [icons](tools/motor-pool/icons.js) · [studio](tools/motor-pool/studio.js) · [camera](tools/motor-pool/camera.js) · [gallery](tools/motor-pool/gallery.js) · [poster](tools/motor-pool/poster.js) · [model](tools/motor-pool/model.js)
- **Source** [catalogue](src/cycles/catalogue.js) · [plan](src/cycles/plan.js) · [build](src/cycles/build.js) · [parts](src/cycles/parts.js) · [motorcycle](src/cycles/motorcycle.js) · [engine](src/cycles/engine.js) · [fairing](src/cycles/fairing.js) · [specialties](src/cycles/specialties.js) · [bicycle](src/cycles/bicycle.js) · [wheels](src/cycles/wheels.js) · [steering](src/cycles/steering.js) · [drive](src/cycles/drive.js) · [luggage](src/cycles/luggage.js) · [instruments](src/cycles/instruments.js)
- **Source** [street](src/cycles/street.js) · [access](src/cycles/access.js) · [book](src/cycles/book.js) · [mount](src/cycles/mount.js) · [rider](src/cycles/rider.js) · [rig](src/cycles/rig.js) · [helmet](src/cycles/helmet.js) · [riding](src/cycles/riding.js) · [contact](src/cycles/contact.js) · [transmission](src/cycles/transmission.js) · [sound](src/cycles/sound.js) · [hud](src/cycles/hud.js)
- **Source** [balance](src/cycles/balance.js) · [parking](src/cycles/parking.js) · [limbs](src/cycles/limbs.js) · [lifting](src/cycles/lifting.js) · [personal](src/cycles/personal.js)
- **Tools** [lift preview](tools/motor-pool/lift.js) · [playback controls](tools/motor-pool/lift-controls.js) · [studio riders](tools/motor-pool/rider.js) · [animation export](tools/motor-pool/motion.js)
- **Tests** [bike-balance](tests/bike-balance.test.mjs) · [cycle-design](tests/cycle-design.test.mjs) · [riding](tests/riding.test.mjs)
- **Docs** [Motor Pool](docs/Motor-pool.md) · [Driving and riding](docs/Driving.md)

- **Tests** [fleet-fit](tests/fleet-fit.test.mjs) · [vehicle-shadows](tests/vehicle-shadows.test.mjs)
- **Source** [vehicles](src/vehicles.js) · [vehicle-shadows](src/vehicle-shadows.js) · [car-models](src/car-models.js) · [classics](src/classics.js) · [range](src/range.js) · [fleet-trim](src/fleet-trim.js) · [coachwork](src/coachwork.js) · [vehicle-electrics](src/vehicle-electrics.js) · [vehicle-finish](src/vehicle-finish.js)
- **Source** [vehicle-style](src/vehicle-style.js) · [vehicle-surface](src/vehicle-surface.js) · [wreck-body](src/wreck-body.js) · [underbody](src/underbody.js) · [cabin](src/cabin.js) · [cockpit](src/cockpit.js) · [instruments](src/instruments.js) · [mirror-charms](src/mirror-charms.js) · [pendant](src/pendant.js)
- **Source** [paint-range](src/paint-range.js) · [boarding](src/boarding.js) · [body-style](src/body-style.js) · [driver](src/driver.js)
- **Tests** [classics](tests/classics.test.mjs) · [fleet](tests/fleet.test.mjs) · [range](tests/range.test.mjs) · [cockpit](tests/cockpit.test.mjs)
- **Tools** [vehicles](tools/vehicles.mjs)
- **Assets** [assets/vehicles/](assets/vehicles/)

### Driving dynamics

Read driver input and solve drivetrain, wheel contact, grip, body movement, collisions, rollover and towing. Trace road effects and moving debris. When a [car](src/car-impact.js), [rider](src/cycles/riding.js) or [caravan](src/tow.js) hits a bicycle, motorbike or sidecar, follow the [two-body impulse](src/car-pair.js) through [frame clearance](src/cycles/contact.js) and [the fall](src/cycles/parking.js). [Shunt tests](tests/shunt.test.mjs) cover the impact and recovery.

- **Source** [shared times, scale and camera](src/crash/lineup.js)
- **Source** [pile-up clock and numbered bike markers](src/crash/pile-up.js)
- **Tests** [shared street scene, repeated hits and secondary impacts](tests/pile-up.test.mjs)
- **Source** [street impact alternatives](src/crash/rematch.js) · [conditions and findings](src/crash/rematch-panel.js) · [overhead camera and lanes](src/crash/paths.js)
- **Tests** [recreate an impact, edit conditions and compare paths](tests/rematch.test.mjs)
- **Source** [driver and loose bike recording](src/crash/record.js) · [pose sampling and splits](src/crash/playback.js) · [metric projection](src/crash/camera.js) · [recorded tracks](src/crash/floor.js) · [preview scene and render targets](src/crash/stage.js) · [Motor book replay page](src/crash/panel.js) · [playback and camera controls](src/crash/controls.js) · [isolated collision strip](src/crash/trial.js) · [comparison setup](src/crash/workshop.js)
- **Tests** [street captures, strip, camera and journal](tests/crash-review.test.mjs)
- **Source** [wheel a bike on foot](src/cycles/hand.js)
- **Tests** [walking, contact and parking](tests/hand-bike.test.mjs)
- **Source** [throttle profiles](src/road-pace.js) · [marker approach](src/pace-arrival.js) · [instrument](src/pace-window.js) · [roadside settings](src/road-pace-panel.js)
- **Tests** [throttle, coast and override](tests/road-pace.test.mjs)
- **Source** [tyre spray](src/road-water.js) · [carried tracks](src/tyre-transfer.js)
- **Tests** [outrigger and slides](tests/bike-surface.test.mjs) · [wet tracks](tests/tyre-transfer.test.mjs)
- **Source** [wheel supports](src/cycles/overrun.js) · [frame and ground contacts](src/road-plume.js)
- **Tests** [cut marks and spray](tests/road-plume.test.mjs)
- **Source** [chassis](src/chassis.js) · [drive-input](src/drive-input.js) · [gearbox](src/gearbox.js) · [tyres](src/tyres.js) · [tyre-condition](src/tyre-condition.js) · [road-grip](src/road-grip.js) · [vehicle-contact](src/vehicle-contact.js) · [car-impact](src/car-impact.js)
- **Source** [car-pair](src/car-pair.js) · [impact](src/impact.js) · [rollover](src/rollover.js) · [topple](src/topple.js) · [lamp-impact](src/lamp-impact.js) · [tree-impact](src/tree-impact.js) · [breakage](src/breakage.js) · [road-debris](src/road-debris.js)
- **Source** [road-dirt](src/road-dirt.js) · [road-effects](src/road-effects.js) · [tow](src/tow.js) · [caravan](src/caravan.js) · [caravan-body](src/caravan-body.js) · [caravan-view](src/caravan-view.js) · [body-contact](src/body-contact.js)
- **Tests** [burnout](tests/burnout.test.mjs) · [chassis](tests/chassis.test.mjs) · [gearbox](tests/gearbox.test.mjs) · [handling](tests/handling.test.mjs) · [breakage](tests/breakage.test.mjs) · [lamp-impact](tests/lamp-impact.test.mjs) · [road-effects](tests/road-effects.test.mjs) · [rollover](tests/rollover.test.mjs)
- **Tests** [shunt](tests/shunt.test.mjs) · [tree-impact](tests/tree-impact.test.mjs) · [swept impacts](tests/vehicle-sweep.test.mjs) · [tyres](tests/tyres.test.mjs) · [vehicle-contact](tests/vehicle-contact.test.mjs) · [road-grip](tests/road-grip.test.mjs)

### Garage and motoring

Locate forecourts, service sites and stored vehicles. Follow car listings, track use and condition, tune cars and run measured driving trials.

- **Source** [physical pump displays](src/forecourt/cabinets.js) · [confirmed station stock](src/forecourt/channel.js) · [exchange commands](src/forecourt/commands.js) · [costs and payment](src/forecourt/exchange.js) · [repair searches](src/forecourt/finder.js) · [order book](src/forecourt/orders.js) · [repairs for saved vehicle](src/forecourt/return.js) · [counter panels](src/forecourt/sheet.js) · [counter layout](src/forecourt/sheet.css) · [pump identity and stock](src/forecourt/stock.js) · [visible cases](src/forecourt/view.js)
- **Tests** [pricing and uses](tests/forecourt-parts.test.mjs) · [displays and searches](tests/forecourt-view.test.mjs) · [shared repairs](tests/forecourt-coop.test.mjs) · [test station and driver](tests/forecourt-fixture.mjs)
- **Source** [supply check](src/road-needs.js) · [counter baskets](src/road-counter.js) · [ground approaches](src/road-trail.js) · [plan and link stops](src/road-rescue.js) · [walk offers](src/road-rescue-panel.js) · [route drawing](src/road-sketch.js)
- **Tests** [service routes and interruptions](tests/road-walk.test.mjs)
- **Source** [parts and fuel](src/road-recovery.js) · [roadside jobs](src/road-recovery-panel.js)
- **Tests** [field service](tests/road-recovery.test.mjs)
- **Source** [garage-panel](src/garage-panel.js) · [garage-plans](src/garage-plans.js) · [garage parking](src/garage-parking.js) · [garage-space](src/garage-space.js) · [garage-stage](src/garage-stage.js) · [garage.css](src/garage.css) · [garage](src/garage.js) · [garages](src/garages.js) · [forecourt](src/forecourt.js)
- **Source** [motor-book.css](src/motor-book.css) · [motor-dash](src/motor-dash.js) · [motor-goods](src/motor-goods.js) · [motor-panel](src/motor-panel.js) · [motor-record](src/motor-record.js) · [motor-service](src/motor-service.js) · [motor-sites](src/motor-sites.js) · [tuning](src/tuning.js)
- **Source** [handling-run](src/handling-run.js) · [road-ratings](src/road-ratings.js) · [road-tests](src/road-tests.js) · [coast-run](src/coast-run.js) · [classifieds-world](src/classifieds-world.js) · [classifieds](src/classifieds.js) · [exploration-cars](src/exploration-cars.js) · [petrol](src/petrol.js) · [highway-stops](src/highway-stops.js)
- **Tests** [exploration-cars](tests/exploration-cars.test.mjs) · [garage](tests/garage.test.mjs) · [home-garages](tests/home-garages.test.mjs) · [coast-run](tests/coast-run.test.mjs) · [motor-book](tests/motor-book.test.mjs) · [roadside-service](tests/roadside-service.test.mjs) · [petrol](tests/petrol.test.mjs) · [highway-stops](tests/highway-stops.test.mjs)
- **Tools** [measure dry-road speeds](tools/road-ratings.mjs)

### Audio and recordings

Resolve sound cues, spatial gain, the environmental sound field, engine audio and recorded music. [Settings](src/panels.js) can retry a blocked output or just the unavailable recordings while [captions](src/captions.js) stay independent. Follow the offline audio production scripts back to the source index.

- **Source** [captions](src/captions.js) · [audio-cues](src/audio-cues.js) · [audio-field](src/audio-field.js) · [audio-mixer](src/audio-mixer.js) · [audio-space](src/audio-space.js) · [audio](src/audio.js) · [engine-sound](src/engine-sound.js) · [road sounds](src/road-sound.js) · [recordings](src/recordings.js) · [tape-player](src/tape-player.js)
- **Source** [tapes-panel](src/tapes-panel.js) · [tapes.css](src/tapes.css)
- **Tests** [captions](tests/captions.test.mjs) · [audio](tests/audio.test.mjs) · [recordings](tests/recordings.test.mjs)
- **Tests** [listener acoustics and priority](tests/audio-listener.test.mjs) · [mix and interruption](tests/audio-mix.test.mjs) · [road sounds](tests/road-sound.test.mjs) · [device fixture](tests/audio-device.mjs)
- **Tools** [bake.py](tools/audio/bake.py) · [calls.py](tools/audio/calls.py) · [engines.py](tools/audio/engines.py) · [export.py](tools/audio/export.py) · [instruments.json](tools/audio/instruments.json) · [instruments.py](tools/audio/instruments.py) · [listen](tools/audio/listen.mjs) · [sources.json](tools/audio/sources.json) · [studio.py](tools/audio/studio.py)
- **Tools** [tapes.py](tools/audio/tapes.py) · [wildlife.py](tools/audio/wildlife.py)
- **Docs** [Audio.md](docs/Audio.md)
- **Assets** [assets/audio/](assets/audio/)

### Interface and photography

Draw the HUD and its panels, control cameras and optics, and save discoveries and prints. The shared style sheets also cover the title screen.

- **Source** [comparison controls](src/photo-desk.js) · [comparison layout](src/photo-desk.css) · [vehicle and portrait framing](src/photo-fit.js) · [comparison images](src/photo-split.js) · [printed views](src/photo-stamp.js)
- **Tests** [composition and recall](tests/photo-angle.test.mjs) · [saved angles and split](tests/photo-comparison.test.mjs)
- **Tests** [minimap](tests/minimap.test.mjs) · [photo recovery](tests/photo-recovery.test.mjs)
- **Source** [control actions](src/control-actions.js) · [key bindings](src/key-bindings.js) · [input keys](src/input-keys.js) · [action contract](src/world-depth/input/contract.js) · [keyboard editor](src/key-editor.js) · [control labels](src/control-labels.js) · [control guide](src/control-guide.js) · [play glossary](src/play-glossary.js) · [action examples](src/world-depth/input/examples.json) · [action schema](src/world-depth/input/owner/schema.js)
- **Tests** [action exchange, shared prompts, delayed replies and restored focus](tests/world-depth-input-contract.test.mjs)
- **Source** [effort](src/effort.js) · [display options](src/display-options.js) · [accessibility.css](src/accessibility.css) · [minimap](src/minimap.js) · [hud](src/hud.js) · [panels](src/panels.js) · [icons](src/icons.js) · [ui.css](src/ui.css) · [marquee.css](src/marquee.css) · [photo](src/photo.js) · [optics](src/optics.js) · [journal-panel](src/journal-panel.js)
- **Source** [orbit](src/orbit.js) · [named messages](src/message-format.js)
- **Tools** [source text](tools/text-sources.mjs) · [text catalogue](tools/text-catalogue.mjs) · [offline text review](tools/text-review.mjs)
- **Tests** [text catalogue](tests/text-catalogue.test.mjs)
- **Docs** [Reviewing player text](docs/Language.md)
- **Tests** [key bindings](tests/key-bindings.test.mjs) · [input keys](tests/input-keys.test.mjs) · [keyboard editor](tests/key-editor.test.mjs) · [play glossary](tests/play-glossary.test.mjs) · [effort](tests/effort.test.mjs) · [display options](tests/display-options.test.mjs) · [hud-compass](tests/hud-compass.test.mjs)

### Postcards and guide

Select a themed starting save and image. Link each stop in the offline field guide to an actual atlas feature and playable visit.

- **Source** [player help](src/player-help.js)
- **Tools** [offline launch sheet](tools/player-help.mjs) · [help walkthrough](tools/help-smoke.mjs)
- **Tests** [player help](tests/player-help.test.mjs)
- **Source** [postcards](src/postcards.js) · [postcards.css](src/postcards.css) · [survey cards](src/formation-cards.js) · [album navigation](src/album-tabs.js) · [building visits](src/building-cards.js) · [district album](src/district-cards.js)
- **Tests** [field-guide](tests/field-guide.test.mjs) · [postcards](tests/postcards.test.mjs) · [district cards](tests/district-cards.test.mjs) · [district walks](tests/district-walks.test.mjs) · [wiki](tests/wiki.test.mjs)
- **Tools** [field-guide](tools/field-guide.mjs) · [field-guide.css](tools/field-guide.css) · [survey cards](tools/formation-guide.mjs) · [building photographs and captions](tools/venue-cards.mjs) · [district photographs and captions](tools/district-cards.mjs)
- **Tools** [wiki builder](tools/wiki.mjs) · [index.html](tools/wiki/index.html) · [wiki.css](tools/wiki/wiki.css) · [wiki viewer](tools/wiki/wiki.js) · [model bundle](tools/wiki/inspection.mjs) · [model controls](tools/wiki/models.js) · [studio lighting](tools/wiki/materials.js)
- **Docs** [Geography.md](docs/Geography.md) · [Wiki.md](docs/Wiki.md) · [Player guide](docs/Play.md) · [Postcard index](docs/Postcards.md)
- **Assets** [assets/postcards/](assets/postcards/) · [assets/guide/](assets/guide/)

### Art and scenery

Turn models into static scene assets, keep asset credits and supply material textures, menu panels, portraits and background art. [Sector culling](src/sector-culling.js) passes the current camera frustum to scenery to filter street props for each reflection, shadow and main view. The [world worker](src/worker.js) also packs bounds for runs of static sector triangles. Each pass can borrow the original vertices and draw a shorter, order-preserving index until the camera moves beyond its safety margin. [The renderer](src/renderer.js) caches nearby room footprints and attaches door meshes within range.

- **Source** [scenery](src/scenery.js)
- **Tests** [scenery](tests/scenery.test.mjs)
- **Tools** [scenery](tools/scenery.mjs)
- **Assets** [assets/](assets/)

### Build and code map

Check the exact Elsewhere commit. Pack the game, workers and atlas into one page or serve a local preview. The [atlas parity workflow](.github/workflows/atlas-parity.yml) checks the worker and map handshakes, rendered parcels, occupied floors, gameplay actions and shipped interior survey. It also watches for an upstream release. [Compatibility decisions](tools/atlas-compatibility.json) bind save handling to the generator and both file formats. [The cross-client test](tests/atlas-integration.test.mjs) opens a native map, finds a business, plans a walk and exchanges the marked route with the game worker. Index both projects and build the interactive code map.

- **Tests** [codemap](tests/codemap.test.mjs) · [batch preparation](tests/prepare-batch.test.mjs) · [CI scheduling](tests/test-shards.test.mjs) · [atlas result trust and fallback](tests/atlas-results.test.mjs) · [artifact](tests/artifact.test.mjs) · [atlas integration](tests/atlas-integration.test.mjs) · [atlas survey](tests/atlas-survey.test.mjs) · [endurance](tests/endurance.test.mjs) · [district replay](tests/district-replay.test.mjs) · [visual metrics](tests/visual-metrics.test.mjs)
- **Tools** [fresh seed round trips](tools/atlas-roundtrip.mjs) · [sample starts](tools/sample-starts.mjs) · [build](tools/build.mjs) · [offline pack](tools/offline-pack.mjs) · [release](tools/release.mjs) · [asset hashes](tools/runtime-assets.json) · [atlas compatibility](tools/atlas-compatibility.json) · [pin](tools/pin.mjs) · [check-atlas](tools/check-atlas.mjs) · [atlas reports](tools/atlas-results.mjs) · [batch preparation](tools/prepare-batch.mjs) · [serve](tools/serve.mjs) · [codemap](tools/codemap.mjs) · [graph](tools/codemap/graph.mjs) · [index.html](tools/codemap/index.html) · [map.css](tools/codemap/map.css) · [play smoke test](tools/play-smoke.mjs) · [resource lifetime](tools/play-lifetime.mjs) · [endurance trial](tools/play-endurance.mjs) · [trial summary](tools/endurance.mjs) · [browser counters](tools/resource-probe.mjs) · [recovery smoke test](tools/recovery-smoke.mjs) · [offline browser sessions](tools/review-session.mjs) · [drag and interrupted input](tools/input-review.mjs) · [delayed results](tools/session-review.mjs) · [interrupted arrivals](tools/loading-review.mjs) · [offline and embedded exports](tools/offline-review.mjs) · [benchmark runs](tools/benchmark-runs.mjs) · [compare timings](tools/compare-timings.mjs) · [asset formats](tools/asset-formats.mjs) · [asset register](tools/asset-review.mjs) · [asset reviews](tools/asset-reviews.json) · [distribution notices](tools/distribution.mjs) · [visual metrics](tools/visual-metrics.mjs) · [visual review](tools/visual-review.mjs)
- **Tools** [test scheduling](tools/test-shards.mjs) · [CI execution](tools/ci-tests.mjs) · [estimates](tools/test-weights.json) · [report validation](tools/test-reports.py)
- **Tools** [map](tools/codemap/map.js) · [atlas survey](tools/atlas-survey.mjs) · [district replay](tools/district-replay.mjs) · [district viewer](tools/district-viewer.mjs) · [district map](tools/district-map.mjs) · [district template](tools/district-view.html) · [geometry](tools/atlas-geometry.mjs) · [last round](tools/last-round-play.mjs)
- **Docs** [AGENTS.md](AGENTS.md) · [README.md](README.md) · [CODEMAP.md](CODEMAP.md) · [Build and review tools](docs/Tools.md) · [Batching](docs/Batching.md)
- **Project** [atlas parity](.github/workflows/atlas-parity.yml) · [game test action](.github/actions/game-tests/action.yml) · [Published pair](.github/workflows/paired.yml) · [Elsewhere](Elsewhere) · [.gitmodules](.gitmodules) · [.gitattributes](.gitattributes) · [.gitignore](.gitignore) · [eslint.config](eslint.config.js) · [package.json](package.json) · [pnpm-lock.yaml](pnpm-lock.yaml) · [pnpm-workspace.yaml](pnpm-workspace.yaml)

### Review and roadmap

Inspect the production catalogue, feature status, screenshots, interior samples and readiness notes. Backlog entries describe proposed work.

- **Tests** [review](tests/review.test.mjs)
- **Tools** [readiness](tools/readiness.mjs) · [catalogue](tools/production/catalogue.mjs) · [changes.json](tools/production/changes.json) · [index.html](tools/production/index.html) · [interiors](tools/production/interiors.mjs) · [review.css](tools/production/review.css) · [review](tools/production/review.js)
- **Docs** [Production-readiness.md](docs/Production-readiness.md) · [Regional architecture](docs/Regional-architecture.md) · [masked routes and votes](docs/Regional-sample.json) · [lifetime trial](docs/Resource-lifetime.md) · [Visual-review.md](docs/Visual-review.md) · [Features.json](docs/Features.json) · [Interior-current.json](docs/Interior-current.json) · [Interior-sample.json](docs/Interior-sample.json) · [Production-backlog.json](docs/Production-backlog.json) · [Zombie-outfits.json](docs/Zombie-outfits.json) · [Atlas survey](docs/Atlas-survey.md) · [Districts](docs/Districts.md) · [corpus](docs/Atlas-corpus.json) · [sample](docs/Atlas-sample.json) · [coverage](docs/Atlas-coverage.json)
- **Assets** [docs/screens/](docs/screens/)
