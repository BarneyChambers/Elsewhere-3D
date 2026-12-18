# Planning a journey

Open the field map, select your destination and choose **Route**. On foot the menu offers **Walk**, **Cycle**, **Step-free** and **Transit**. Changing the mode clears the route and keeps the waypoint, so you can try another option.

When you mount a pedal bicycle, **Cycle route** uses the permitted riding network, including protected paths and signed contraflow. A motorbike follows driving rules. To preview a bicycle journey without riding, choose **Cycle** on foot.

The step-free option avoids stairs, high kerbs and steep paths. The estimates use the same [access rules and measurements](../Elsewhere/docs/Journeys.md) as the atlas. Use the **World atlas** planner for street journeys beyond 6.2 km.

Blue signs carry the shared cycle track number in both directions. Yellow tactile strips mark the lowered edge of a pavement. Follow the zebra stripes across the carriageway.

## Leaving a bicycle

Choose **Park and walk** to ride to a public stand and walk the last few streets. At the blue parking sign, stop by the steel loops and dismount normally. The bike stays upright on the apron. Your directions switch to the walk. A dismount at a different place keeps the ride active.

In `Survey-db9ebe01` a folding bicycle stands near [299556.08, −27560.83] on Avenue des Érables. Set a waypoint at [298268.72, −27592.02] for Castille & Fils. Ride 1.59 km to Rue de Châteaille and walk 138 m to the door. The estimate includes 30 seconds to park.

Run `node tools/cycle-commute.mjs` to replay the trip with the actual folding bicycle. The check follows the route headings, applies tyre and rider collision, dismounts, opens the shop and checks the walk. Traffic and AI stay still during the check.

Choose **Cycle then transit** when you want to ride to a station or port. The step-free option checks the paths after parking. Follow the pink route to the stand, dismount, then walk to the departure sign. You can pick up your bicycle at the same stand on the way back.

Run `node tools/cycle-commute.mjs --ferry` to try a different journey in `Port-7`. A hybrid bicycle at [225604.85, −4105.42] takes you to a stand near the port. Walk 348 m to the ferry, take the 62 minute crossing and walk 102 m to the shop at [211185.62, 18702.28]. The replay checks that the same bicycle remains parked on the departure bank.

## Making a connection

Choose **Transit** for surface trains and passenger ferries, or **Transit · step-free paths** to check each approach. Select the service names under the map for platform numbers, directions and times. You can also plan a journey in the world atlas and choose **Follow route**.

Follow the dashed path to the first platform. At the departure sign, choose the stop marked **Planned route**. The game checks the actual ticket, so a different service or destination ends the planned changes. After arrival the next walk appears automatically. Your final destination stays pinned throughout.

The estimate includes average waiting time. Your game clock advances by the minutes quoted on the ticket when you board. Your backpack travels with you. Parked vehicles stay behind. Saving keeps the destination. After loading a game, plan the remaining journey from your current location.

Run `node --test tests/itinerary.test.mjs tests/transit-itinerary.test.mjs` to check the planned tickets in three cities. Run `node tools/passenger-journeys.mjs` to replay the walks and platform changes with Survival collision and stationary AI.

In Halcyon the transfer uses the gap beside a parked car on a narrow street. The parking survey checks the corners of the angled vehicle and can straighten it to leave a 90 cm passage. In `Survey-5e84131d` the destination is a rear apartment wing. The path through the shared garden ends at the opening in the middle of the entrance wall. The test opens the door, enters the room and walks back out.

## Checking the crossing

Run `node tools/step-free-walk.mjs` to replay the Cape crossings in seed `Survey-db9ebe01`. At each signed crossing, the test follows both paths for 80 m and crosses between them. It returns along the same lines, checking a 90 cm clear width and the physical grade at intervals of 15 cm or less. It also checks nearby doorsteps, opens pedestrian doors and enters and leaves each room. The simulation uses Survival geometry with stationary AI.

The step-free check ends at the pavement. A neighbouring doorway is a separate check of the ordinary walking transition. It may have a raised sill.
