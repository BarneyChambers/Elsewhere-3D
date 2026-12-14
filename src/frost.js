// Both grass vertices and surface pixels sample the same world-space drift.
// Repeat at powers of two so all layers match across the 1024 m GPU rebase.
export const frostField=`
float snowDrift(vec2 xz){
 return .53*textureLod(cloud,xz/1024.,0.).r
       +.31*textureLod(cloud,xz/128.,0.).g
       +.16*textureLod(cloud,xz/32.,0.).b;
}
float settled(float depth,float drift,float clearing){
 float dust=depth*1.09+(drift-.5)*.64-.123-clearing;
 return smoothstep(-.105,.224,dust)*smoothstep(.023,.098,depth);
}
`
export const buriedAt=.72
