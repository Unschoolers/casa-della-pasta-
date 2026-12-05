// The six layers use the same orientation as Three.js r187 point-shadow cameras.
const shadowFunctions = `
uniform highp sampler2DArray casaShadowAtlas;
uniform highp sampler2D casaLightData;
uniform int casaLightCount;
uniform bool casaShadowsEnabled;
varying vec3 vCasaShadowNormal;

// Returns face index and coordinates in that face's camera plane.
vec3 casaCubeFace(vec3 d) {
  vec3 a = abs(d);
  if (a.x >= a.y && a.x >= a.z) {
    return d.x >= 0.0 ? vec3(vec2(-d.z,-d.y)/a.x,0.0) : vec3(vec2(d.z,-d.y)/a.x,1.0);
  }
  if (a.y >= a.z) {
    return d.y >= 0.0 ? vec3(vec2(d.x,d.z)/a.y,2.0) : vec3(vec2(d.x,-d.z)/a.y,3.0);
  }
  return d.z >= 0.0 ? vec3(vec2(d.x,-d.y)/a.z,4.0) : vec3(vec2(-d.x,-d.y)/a.z,5.0);
}

vec3 casaFaceDirection(int face, vec2 p) {
  if (face == 0) return vec3(1.0,-p.y,-p.x);
  if (face == 1) return vec3(-1.0,-p.y,p.x);
  if (face == 2) return vec3(p.x,1.0,p.y);
  if (face == 3) return vec3(p.x,-1.0,-p.y);
  if (face == 4) return vec3(p.x,-p.y,1.0);
  return vec3(-p.x,-p.y,-1.0);
}

// Packed RGBA depth is decoded before comparison, never linearly interpolated.
float casaCompare(int firstLayer, int face, ivec2 pixel, int size, float referenceDepth) {
  if (any(lessThan(pixel,ivec2(0))) || any(greaterThanEqual(pixel,ivec2(size)))) {
    // Reproject taps across cube seams instead of clamping to the original face.
    vec2 p = (vec2(pixel)+0.5)/float(size)*2.0-1.0;
    vec3 neighbor = casaCubeFace(casaFaceDirection(face,p));
    face = int(neighbor.z);
    pixel = clamp(ivec2((neighbor.xy*0.5+0.5)*float(size)),ivec2(0),ivec2(size-1));
  }
  vec4 packedDepth = texelFetch(casaShadowAtlas,ivec3(pixel,firstLayer+face),0);
  float depth = dot(packedDepth,vec4(255.0/256.0,255.0/65536.0,255.0/16777216.0,1.0/16777216.0));
  return step(referenceDepth,depth);
}

float casaFilteredDepth(int layer, vec3 direction, float referenceDepth, int size) {
  vec3 face = casaCubeFace(direction);
  vec2 p = (face.xy*0.5+0.5)*float(size)-0.5;
  ivec2 i = ivec2(floor(p));
  vec2 f = fract(p);
  int k = int(face.z);
  float lo = mix(casaCompare(layer,k,i,size,referenceDepth),casaCompare(layer,k,i+ivec2(1,0),size,referenceDepth),f.x);
  float hi = mix(casaCompare(layer,k,i+ivec2(0,1),size,referenceDepth),casaCompare(layer,k,i+ivec2(1,1),size,referenceDepth),f.x);
  return mix(lo,hi,f.y);
}

float casaPointShadow(vec3 offset, vec4 shadow, vec4 filterData) {
  vec3 a = abs(offset);
  float axisDepth = max(max(a.x,a.y),a.z);
  if (axisDepth < shadow.y || axisDepth > shadow.z) return 1.0;
  float distanceToLight = length(offset);
  vec3 direction = offset/distanceToLight;
  vec3 tangent = normalize(cross(direction,abs(direction.x)>abs(direction.z)?vec3(0.,1.,0.):vec3(1.,0.,0.)));
  vec3 bitangent = cross(direction,tangent);
  float range = shadow.z-shadow.y;
  float depthA = shadow.z/range+shadow.w;
  float depthB = -shadow.y*shadow.z/(range*distanceToLight);
  int size = textureSize(casaShadowAtlas,0).x;
  float radius = filterData.y/float(size);
  float phi = fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(0.06711056,0.00583715))))*PI2;
  float total = 0.0;
  // Five rotated disk samples, each bilinear in depth-comparison space.
  for (int j=0;j<5;j++) {
    float theta = float(j)*2.399963229728653+phi;
    vec2 disk = vec2(cos(theta),sin(theta))*sqrt((float(j)+0.5)/5.0);
    vec3 sampleDirection = direction+(tangent*disk.x+bitangent*disk.y)*radius;
    vec3 v = abs(sampleDirection);
    float dp = depthA+depthB/max(max(v.x,v.y),v.z);
    total += casaFilteredDepth(int(shadow.x),sampleDirection,dp,size);
  }
  return mix(1.0,total*0.2,filterData.z);
}
`;

const directLighting = `
// World-space point data keeps the shader independent of camera/room light counts.
vec3 casaWorldPosition = ((vec4(geometryPosition,1.0)-viewMatrix[3])*viewMatrix).xyz;
for (int casaIndex=0;casaIndex<casaLightCount;casaIndex++) {
  vec4 positionRange = texelFetch(casaLightData,ivec2(0,casaIndex),0);
  vec4 colorDecay = texelFetch(casaLightData,ivec2(1,casaIndex),0);
  vec3 offset = positionRange.xyz-casaWorldPosition;
  float lightDistance = length(offset);
  if (positionRange.w>0.0 && lightDistance>=positionRange.w) continue;
  directLight.direction = normalize(mat3(viewMatrix)*offset);
  directLight.color = colorDecay.rgb*getDistanceAttenuation(lightDistance,positionRange.w,colorDecay.w);
  directLight.visible = any(notEqual(directLight.color,vec3(0.0)));
  if (!directLight.visible) continue;
  if (casaShadowsEnabled && receiveShadow) {
    vec4 shadow = texelFetch(casaLightData,ivec2(2,casaIndex),0);
    if (shadow.x>=0.0) {
      vec4 filterData = texelFetch(casaLightData,ivec2(3,casaIndex),0);
      directLight.color *= casaPointShadow(-offset+vCasaShadowNormal*filterData.x,shadow,filterData);
    }
  }
  RE_Direct(directLight,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);
}
`;

function insert(source:string,anchor:string,addition:string){
  if(source.split(anchor).length!==2)throw new Error('Three.js lighting shader anchor changed: '+anchor);
  return source.replace(anchor,anchor+'\n'+addition);
}

/** Keep the native PBR BRDF, spot shadow, hemisphere, fog and tone mapping. */
export function patchPointLighting(vertex:string,fragment:string){
  return {
    vertex:insert(insert(vertex,'#include <common>','varying vec3 vCasaShadowNormal;'),
      '#include <shadowmap_vertex>','vCasaShadowNormal = transformNormalByInverseViewMatrix(transformedNormal, viewMatrix);'),
    fragment:insert(insert(fragment,'#include <shadowmap_pars_fragment>',shadowFunctions),
      '#include <lights_fragment_begin>',directLighting),
  };
}
