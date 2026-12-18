# Planning a journey

Open the field map, select your destination and choose **Route**. On foot the menu offers **Walk**, **Cycle** and **Step-free**. Changing the mode clears the route and keeps the waypoint, so you can try another option. The result shows the travel mode, distance and estimated minutes.

When you mount a pedal bicycle, **Cycle route** uses the permitted riding network, including protected paths and signed contraflow. A motorbike follows driving rules. To preview a bicycle journey without riding, choose **Cycle** on foot.

The step-free option avoids stairs, high kerbs and steep paths. The estimates use the same [access rules and measurements](../Elsewhere/docs/Journeys.md) as the atlas. Use the **World atlas** planner for street journeys beyond 6.2 km.

Blue signs carry the shared cycle track number in both directions. Yellow tactile strips mark the lowered edge of a pavement. Follow the zebra stripes across the carriageway.

## Checking the crossing

Run `node tools/step-free-walk.mjs` to replay the Cape crossings in seed `Survey-db9ebe01`. At each signed crossing, the test follows both paths for 80 m and crosses between them. It returns along the same lines, checking a 90 cm clear width and the physical grade at intervals of 15 cm or less. It also checks nearby doorsteps, opens pedestrian doors and enters and leaves each room. The simulation uses Survival geometry with stationary AI.

The step-free check ends at the pavement. A neighbouring doorway is a separate check of the ordinary walking transition. It may have a raised sill.
