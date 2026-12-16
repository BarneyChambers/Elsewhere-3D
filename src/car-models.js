import {classics} from './classics.js'
// Tuning is in metres, seconds, radians and kg. A light saloon is quick to
// settle. The van carries more weight over its front wheels, and a pickup
// changes character when there is cargo over its rear axle.
export const cars=[
  {name:'Sedan',max:55,kg:1220,drive:.18,launch:13.4,power:5.87,inertia:1.86,cg:.51,front:.539,grip:1.04,roof:1.39,halfWidth:.877,spring:13.75},
  {name:'Estate',max:53.5,kg:1450,drive:.79,launch:13.1,power:5.04,inertia:2.05,cg:.578,front:.579,grip:1,roof:1.44,halfWidth:.874,spring:12.2},
  {name:'Cargo van',max:42.5,kg:2130,drive:.69,launch:8.72,power:3.22,inertia:2.58,cg:.843,front:.624,grip:.921,roof:1.92,halfWidth:.839,spring:10.13},
  {name:'Pickup',max:47.5,kg:1840,drive:.14,launch:11.46,power:4.49,inertia:2.16,cg:.724,front:.562,grip:.979,roof:1.84,halfWidth:.851,spring:11.64},
  ...classics.map(v=>v.tune)
]
