import * as THREE from 'three';

export const LESION_KIND_ID = {
    chalk: 1,
    cavity: 2,
    pulp: 3,
    apex: 4,
    crack: 5,
    notch: 6,
    wear: 7,
    erosion: 8
};

export const lesionUniforms = {
    uLesionOn: { value: 0 },
    uLesionKind: { value: 0 },
    uLesionPoint: { value: new THREE.Vector3() },
    uLesionNormal: { value: new THREE.Vector3(0, 1, 0) },
    uLesionRadius: { value: 0.45 },
    uLesionStage: { value: 2 }
};

const BASE_RADIUS = {
    chalk: 0.46,
    cavity: 0.42,
    pulp: 0.5,
    apex: 0.58,
    crack: 0.34,
    notch: 0.36,
    wear: 0.62,
    erosion: 0.44
};

export function lesionRadius(kind, stage, scale = 1) {
    const base = BASE_RADIUS[kind] || 0.4;
    const grown = base * (0.82 + Math.max(0, Math.min(3, stage)) * 0.16);
    return grown * scale;
}

export function attachLesion(material) {
    if (!material || material.userData?.lesionReady) return;
    material.userData.lesionReady = true;
    const previous = material.onBeforeCompile;
    material.customProgramCacheKey = () => 'atlas-lesion-2';
    material.onBeforeCompile = (shader, renderer) => {
        if (previous) previous(shader, renderer);
        shader.uniforms.uLesionOn = lesionUniforms.uLesionOn;
        shader.uniforms.uLesionKind = lesionUniforms.uLesionKind;
        shader.uniforms.uLesionPoint = lesionUniforms.uLesionPoint;
        shader.uniforms.uLesionNormal = lesionUniforms.uLesionNormal;
        shader.uniforms.uLesionRadius = lesionUniforms.uLesionRadius;
        shader.uniforms.uLesionStage = lesionUniforms.uLesionStage;
        shader.vertexShader = shader.vertexShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vLesionWorld;')
            .replace(
                '#include <project_vertex>',
                'vLesionWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;\n#include <project_vertex>'
            );
        shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', `#include <common>
varying vec3 vLesionWorld;
uniform float uLesionOn;
uniform float uLesionKind;
uniform vec3 uLesionPoint;
uniform vec3 uLesionNormal;
uniform float uLesionRadius;
uniform float uLesionStage;`)
            .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
if (uLesionOn > 0.5) {
  vec3 rel = vLesionWorld - uLesionPoint;
  float along = dot(rel, uLesionNormal);
  float side = length(rel - uLesionNormal * along);
  float dist = length(rel);
  float radius = uLesionRadius;
  if (uLesionKind > 1.5 && uLesionKind < 2.5) {
    if (dist < radius * 0.78 && along > -radius * 0.7) discard;
  } else if (uLesionKind > 2.5 && uLesionKind < 3.5) {
    if (dist < radius * 0.86 && along > -radius * 0.95) discard;
  } else if (uLesionKind > 4.5 && uLesionKind < 5.5) {
    if (along > -0.02 && side < radius * 0.55 && abs(rel.x) < radius * 1.1) discard;
  } else if (uLesionKind > 5.5 && uLesionKind < 6.5) {
    if (along < 0.05 && along > -radius * 0.8 && side < radius * 0.55) discard;
  } else if (uLesionKind > 6.5 && uLesionKind < 7.5) {
    if (along > 0.0) discard;
  } else if (uLesionKind > 7.5 && uLesionKind < 8.5) {
    if (dist < radius * 0.95 && along > -radius * 0.22) discard;
  }
}`)
            .replace('#include <dithering_fragment>', `
if (uLesionOn > 0.5 && uLesionKind < 1.5) {
  float spot = smoothstep(uLesionRadius, uLesionRadius * 0.28, distance(vLesionWorld, uLesionPoint));
  gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.97, 0.96, 0.93), spot);
}
if (uLesionOn > 0.5 && uLesionKind > 1.5 && uLesionKind < 3.5) {
  float edge = smoothstep(uLesionRadius * 0.78, uLesionRadius * 1.15, distance(vLesionWorld, uLesionPoint));
  gl_FragColor.rgb = mix(vec3(0.98, 0.97, 0.94), gl_FragColor.rgb, edge);
}
#include <dithering_fragment>`);
    };
}

export function syncLesion(state) {
    lesionUniforms.uLesionOn.value = state ? 1 : 0;
    if (!state) return;
    lesionUniforms.uLesionKind.value = LESION_KIND_ID[state.kind] || 0;
    lesionUniforms.uLesionPoint.value.copy(state.point);
    lesionUniforms.uLesionNormal.value.copy(state.normal);
    lesionUniforms.uLesionRadius.value = state.radius;
    lesionUniforms.uLesionStage.value = state.stage;
}

function basic(color) {
    const material = new THREE.MeshBasicMaterial({ color });
    material.polygonOffset = true;
    material.polygonOffsetFactor = -1;
    material.polygonOffsetUnits = -1;
    return material;
}

function place(mesh, point, normal, lift) {
    mesh.position.copy(point).addScaledVector(normal, lift);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal.clone().normalize());
    mesh.raycast = () => {};
    return mesh;
}

export function fillLesion(group, state) {
    const { kind, point, normal, radius, facial } = state;
    const add = (mesh) => {
        mesh.raycast = () => {};
        group.add(mesh);
        return mesh;
    };
    if (kind === 'chalk') {
        const disk = place(new THREE.Mesh(new THREE.SphereGeometry(radius * 0.48, 28, 18), basic(0xfffdf8)), point, normal, radius * 0.04);
        disk.scale.set(1, 0.22, 1);
        add(disk);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.52, radius * 0.07, 12, 32), basic(0xb9a48a));
        ring.position.copy(point).addScaledVector(normal, radius * 0.04);
        ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal.clone().normalize());
        add(ring);
        return;
    }
    if (kind === 'cavity' || kind === 'pulp') {
        const bowl = place(
            new THREE.Mesh(new THREE.SphereGeometry(radius * 0.92, 28, 20), new THREE.MeshBasicMaterial({ color: 0xd8b27a, side: THREE.BackSide })),
            point,
            normal,
            -radius * 0.18
        );
        add(bowl);
        const floor = place(new THREE.Mesh(new THREE.SphereGeometry(radius * 0.48, 22, 16), basic(0x24140e)), point, normal, -radius * 0.42);
        add(floor);
        if (kind === 'pulp') {
            const pulp = place(new THREE.Mesh(new THREE.SphereGeometry(radius * 0.36, 20, 16), basic(0xff4b38)), point, normal, -radius * 0.78);
            add(pulp);
            const light = new THREE.PointLight(0xff5a3c, 1.4, 3.2);
            light.position.copy(pulp.position);
            group.add(light);
        }
        return;
    }
    if (kind === 'apex') {
        const face = facial.clone().normalize();
        const bone = new THREE.Mesh(
            new THREE.SphereGeometry(0.92, 24, 18),
            new THREE.MeshBasicMaterial({ color: 0xe6d9c8, transparent: true, opacity: 0.95 })
        );
        bone.scale.set(1.25, 0.95, 0.5);
        bone.position.copy(point).addScaledVector(face, -0.32);
        bone.userData.keepOnXray = true;
        add(bone);
        const hole = new THREE.Mesh(
            new THREE.SphereGeometry(radius * 0.9, 28, 20),
            new THREE.MeshBasicMaterial({ color: 0x1a120e, transparent: true, opacity: 0.72, depthWrite: false })
        );
        hole.position.copy(point);
        hole.renderOrder = 3;
        hole.userData.keepOnXray = true;
        add(hole);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(radius * 1.02, 0.035, 12, 36), basic(0xfffaf4));
        ring.position.copy(point);
        ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), face);
        ring.renderOrder = 4;
        ring.userData.keepOnXray = true;
        add(ring);
        return;
    }
    if (kind === 'crack') {
        const line = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.05, 0.04), basic(0x140e0b));
        line.position.copy(point);
        line.position.y -= 0.28;
        add(line);
        const dentin = place(new THREE.Mesh(new THREE.BoxGeometry(radius * 1.3, radius * 0.7, radius * 0.8), basic(0xd7b07a)), point, normal, -0.02);
        add(dentin);
        return;
    }
    if (kind === 'notch') {
        const dentin = place(new THREE.Mesh(new THREE.ConeGeometry(radius * 0.85, radius * 0.7, 4), basic(0xd2ae74)), point, normal, -radius * 0.12);
        add(dentin);
        return;
    }
    if (kind === 'wear') {
        const table = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 0.92, 0.07, 28), basic(0xd9ad5c));
        table.position.copy(point);
        add(table);
        return;
    }
    if (kind === 'erosion') {
        const cup = place(new THREE.Mesh(new THREE.SphereGeometry(radius, 28, 18), basic(0xe3c27a)), point, normal, -radius * 0.08);
        cup.scale.set(1.2, 0.38, 1.05);
        add(cup);
    }
}
