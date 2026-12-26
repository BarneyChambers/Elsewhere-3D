// Per storey, two light states for a short dissolve, one finish sheet,
// sixteen horizon directions packed four to a texel and three rows per
// 96 aperture records. Three storeys fit in one 96 by 2043 RGBA8 atlas.
export const side=96,area=side*side,rows=7*side+9,storeys=3
export const bytes=side*rows*4
