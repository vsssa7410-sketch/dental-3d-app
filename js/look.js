import * as THREE from 'three';
import { LESION_KIND_ID } from './lesion.js?v=20261214h';

const VERT = `
#include <clipping_planes_pars_vertex>
varying vec3 vNormal;
varying vec3 vWorld;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vNormal = normalize(mat3(modelMatrix) * normal);
  vec4 mvPosition = viewMatrix * world;
  #include <clipping_planes_vertex>
  gl_Position = projectionMatrix * mvPosition;
}
`;

const FRAG = `
#include <clipping_planes_pars_fragment>
uniform float exposure;
uniform float lesionKind;
uniform vec3 lesionPoint;
uniform vec3 lesionNormal;
uniform float lesionRadius;
varying vec3 vNormal;
varying vec3 vWorld;
void main() {
  #include <clipping_planes_fragment>
  vec3 viewDir = normalize(cameraPosition - vWorld);
  float ndv = abs(dot(normalize(vNormal), viewDir));
  float edge = pow(1.0 - ndv, 1.55);
  float body = mix(0.16, 0.62, ndv);
  float rad = clamp((edge * 0.9 + body * 0.42) * exposure, 0.0, 1.0);
  if (lesionKind > 0.5) {
    vec3 rel = vWorld - lesionPoint;
    float along = dot(rel, lesionNormal);
    float side = length(rel - lesionNormal * along);
    float dist = length(rel);
    float radius = lesionRadius;
    if (lesionKind < 1.5) {
      float spot = smoothstep(radius, radius * 0.2, dist);
      rad = mix(rad, 0.05, spot);
    } else if (lesionKind < 2.5) {
      if (dist < radius * 0.82) discard;
    } else if (lesionKind < 3.5) {
      if (dist < radius * 0.88) discard;
      float chamber = smoothstep(0.16, 0.02, abs(rel.x)) * smoothstep(0.15, -0.85, rel.y);
      rad = mix(rad, 0.02, chamber);
    } else if (lesionKind < 4.5) {
      float ball = smoothstep(radius, radius * 0.62, dist);
      float ring = smoothstep(0.07, 0.0, abs(dist - radius * 0.92));
      rad = mix(rad, 0.02, ball);
      rad = mix(rad, 0.96, ring);
    } else if (lesionKind < 5.5) {
      float line = smoothstep(0.045, 0.0, side) * smoothstep(radius * 1.8, 0.0, abs(along));
      if (along > -0.02 && side < radius * 0.5) rad = 0.03;
      rad = mix(rad, 0.02, line);
    } else if (lesionKind < 6.5) {
      if (along < 0.05 && along > -radius && side < radius * 0.7) rad = 0.04;
    } else if (lesionKind < 7.5) {
      if (along > 0.0) discard;
      float band = smoothstep(0.12, 0.0, abs(along));
      rad = mix(rad, 0.55, band);
    } else {
      float cup = smoothstep(radius, radius * 0.25, dist) * smoothstep(-radius, 0.05, along);
      rad = mix(rad, 0.06, cup);
    }
  }
  float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
  rad += (grain - 0.5) * 0.035;
  gl_FragColor = vec4(vec3(clamp(rad, 0.0, 1.0)), 1.0);
}
`;

export function createXrayMaterial() {
    return new THREE.ShaderMaterial({
        uniforms: {
            exposure: { value: 1.1 },
            lesionKind: { value: 0 },
            lesionPoint: { value: new THREE.Vector3() },
            lesionNormal: { value: new THREE.Vector3(0, 1, 0) },
            lesionRadius: { value: 0.45 }
        },
        vertexShader: VERT,
        fragmentShader: FRAG,
        clipping: true,
        side: THREE.DoubleSide
    });
}

export function syncXrayUniforms(material, { exposure, kind, point, normal, radius }) {
    if (!material?.uniforms) return;
    material.uniforms.exposure.value = exposure;
    material.uniforms.lesionKind.value = LESION_KIND_ID[kind] || 0;
    if (point) material.uniforms.lesionPoint.value.copy(point);
    if (normal) material.uniforms.lesionNormal.value.copy(normal);
    material.uniforms.lesionRadius.value = radius;
}
