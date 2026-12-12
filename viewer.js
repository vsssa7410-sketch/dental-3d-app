import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';

const TARGET_SIZE = 2.5;
const CAMERA_HOME = new THREE.Vector3(0, 1.6, 6.2);
const TARGET_HOME = new THREE.Vector3(0, 0.15, 0);
const LAYER_KEYS = ['enamel', 'dentin', 'cementum', 'pulp', 'canals', 'periodontium', 'bone'];

export function createViewer(host, loadingEl) {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.localClippingEnabled = true;
    renderer.setClearColor(0x000000, 0);
    host.appendChild(renderer.domElement);

    const labelRenderer = new CSS2DRenderer();
    labelRenderer.domElement.className = 'label-layer';
    host.appendChild(labelRenderer.domElement);

    scene.add(new THREE.AmbientLight(0xffffff, 1.35));
    const key = new THREE.DirectionalLight(0xffffff, 2.2);
    key.position.set(4, 8, 6);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0x9ec5ff, 0.85);
    fill.position.set(-6, 1, 3);
    scene.add(fill);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = true;
    controls.minDistance = 2.4;
    controls.maxDistance = 14;
    controls.target.copy(TARGET_HOME);
    camera.position.copy(CAMERA_HOME);

    const draco = new DRACOLoader();
    draco.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.6/');
    const loader = new GLTFLoader();
    loader.setDRACOLoader(draco);

    const toothRoot = new THREE.Group();
    scene.add(toothRoot);
    const labelsGroup = new THREE.Group();
    toothRoot.add(labelsGroup);

    const clipPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0.4);
    const dotGeometry = new THREE.SphereGeometry(0.045, 16, 12);
    const dotMaterial = new THREE.MeshBasicMaterial({ color: 0x8eb7ff });
    const leaderMaterial = new THREE.LineBasicMaterial({ color: 0x8eb7ff, transparent: true, opacity: 0.95 });

    let currentModel = null;
    let currentEntry = null;
    let loadToken = 0;
    let labelItems = [];
    let labelsMode = 'off';
    let selectedName = '';
    let showSelectedText = true;
    let clipState = null;
    let running = true;
    const listeners = new Set();

    function emit(name) {
        listeners.forEach((fn) => fn(name));
    }

    function resize() {
        const w = host.clientWidth;
        const h = host.clientHeight;
        if (!w || !h) return;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
        labelRenderer.setSize(w, h);
    }

    function frameHome() {
        camera.position.copy(CAMERA_HOME);
        controls.target.copy(TARGET_HOME);
        controls.update();
    }

    function frameDirection(vec) {
        const dir = new THREE.Vector3(vec[0], vec[1], vec[2]);
        if (dir.lengthSq() < 1e-8) return;
        dir.normalize();
        const target = TARGET_HOME.clone();
        camera.position.copy(target).addScaledVector(dir, 6.1);
        if (Math.abs(dir.y) > 0.9) camera.position.z += 0.45;
        controls.target.copy(target);
        controls.update();
    }

    function frameNamed(cameraName) {
        const axes = currentEntry?.axes;
        if (!axes) {
            frameHome();
            return;
        }
        const facial = axes.facial;
        const mesial = axes.mesial;
        const occlusal = axes.occlusal;
        const map = {
            facial,
            oral: facial.map((n) => -n),
            mesial,
            distal: mesial.map((n) => -n),
            occlusal
        };
        frameDirection(map[cameraName] || facial);
    }

    function orientCrownUp(model, entry) {
        model.rotation.set(0, 0, 0);
        if (entry.crownDown) model.rotation.x = Math.PI;
        model.updateMatrixWorld(true);
    }

    function fitModel(model) {
        model.position.set(0, 0, 0);
        model.scale.set(1, 1, 1);
        model.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(model);
        const size = box.getSize(new THREE.Vector3());
        const center = box.getCenter(new THREE.Vector3());
        const maxDim = Math.max(size.x, size.y, size.z) || 1;
        const scale = TARGET_SIZE / maxDim;
        model.scale.setScalar(scale);
        model.position.copy(center).multiplyScalar(-scale);
        model.updateMatrixWorld(true);
        const fitted = new THREE.Box3().setFromObject(model);
        model.position.sub(fitted.getCenter(new THREE.Vector3()));
        model.updateMatrixWorld(true);
    }

    function disposeObject(object) {
        const geometries = new Set();
        object.traverse((child) => {
            if (child.geometry && !geometries.has(child.geometry)) {
                geometries.add(child.geometry);
                child.geometry.dispose();
            }
            const materials = child.material
                ? (Array.isArray(child.material) ? child.material : [child.material])
                : [];
            materials.forEach((material) => {
                Object.values(material).forEach((value) => {
                    if (value && value.isTexture) value.dispose();
                });
                material.dispose();
            });
        });
    }

    function clearLabels() {
        labelItems.forEach((item) => {
            item.label.element.remove();
            item.line.geometry.dispose();
            item.dot.material.dispose();
        });
        labelItems = [];
        while (labelsGroup.children.length) labelsGroup.remove(labelsGroup.children[0]);
    }

    function styleLabel(div) {
        div.className = 'anatomy-label';
        div.textContent = '';
    }

    function anchorOnSurface(model, pos, nudge) {
        const desired = new THREE.Vector3(pos[0], pos[1], pos[2]);
        const vertex = new THREE.Vector3();
        let best = Infinity;
        const surface = desired.clone();
        model.traverse((child) => {
            if (!child.isMesh || child.userData.isCap) return;
            const attr = child.geometry.getAttribute('position');
            if (!attr) return;
            child.updateWorldMatrix(true, false);
            for (let i = 0; i < attr.count; i += 1) {
                vertex.fromBufferAttribute(attr, i).applyMatrix4(child.matrixWorld);
                const dist = vertex.distanceToSquared(desired);
                if (dist < best) {
                    best = dist;
                    surface.copy(vertex);
                }
            }
        });
        const offset = new THREE.Vector3(...(nudge || [0, 0.4, 0]));
        if (offset.lengthSq() < 1e-6) offset.set(0, 0.45, 0);
        const label = surface.clone().add(offset);
        return { dot: surface.clone().lerp(label, 0.04), label };
    }

    function createLabels(entry, model) {
        clearLabels();
        (entry.landmarks || []).forEach((item) => {
            const { dot: dotPos, label: labelPos } = anchorOnSurface(model, item.pos, item.nudge);
            const div = document.createElement('div');
            styleLabel(div);
            div.textContent = item.name;
            const label = new CSS2DObject(div);
            label.position.copy(labelPos);
            labelsGroup.add(label);
            const dot = new THREE.Mesh(dotGeometry, dotMaterial.clone());
            dot.position.copy(dotPos);
            labelsGroup.add(dot);
            const line = new THREE.Line(
                new THREE.BufferGeometry().setFromPoints([dotPos, labelPos]),
                leaderMaterial
            );
            labelsGroup.add(line);
            labelItems.push({ name: item.name, label, dot, line });
        });
        applyLabelMode();
    }

    function applyLabelMode() {
        labelItems.forEach((item) => {
            const selected = item.name === selectedName;
            const visible = labelsMode === 'all' || (labelsMode === 'selected' && selected);
            item.dot.visible = visible;
            item.line.visible = visible;
            item.label.visible = visible && (labelsMode === 'all' || showSelectedText);
            item.label.element.style.display = item.label.visible ? '' : 'none';
            item.dot.scale.setScalar(selected ? 1.7 : 1);
            item.dot.material.color.set(selected ? 0xd6e6ff : 0x8eb7ff);
        });
    }

    function layerMeshes(model) {
        const found = {};
        model.traverse((child) => {
            if (!child.isMesh || child.userData.isCap) return;
            const name = `${child.name} ${child.parent?.name || ''}`.toLowerCase();
            LAYER_KEYS.forEach((key) => {
                if (name.includes(key)) {
                    found[key] = found[key] || [];
                    found[key].push(child);
                }
            });
        });
        return found;
    }

    function ensureCap(mesh) {
        if (mesh.userData.cap) return mesh.userData.cap;
        const source = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        const materials = source.map((material) => {
            const copy = material.clone();
            copy.side = THREE.BackSide;
            return copy;
        });
        const cap = new THREE.Mesh(mesh.geometry, materials.length === 1 ? materials[0] : materials);
        cap.userData.isCap = true;
        cap.renderOrder = 1;
        mesh.add(cap);
        mesh.userData.cap = cap;
        return cap;
    }

    function applyClip() {
        if (!currentModel) return;
        currentModel.traverse((child) => {
            if (!child.isMesh || child.userData.isCap) return;
            const materials = Array.isArray(child.material) ? child.material : [child.material];
            const cap = child.userData.cap;
            if (!clipState) {
                materials.forEach((material) => {
                    material.clippingPlanes = [];
                    material.needsUpdate = true;
                });
                if (cap) cap.visible = false;
                return;
            }
            clipPlane.normal.set(clipState.normal[0], clipState.normal[1], clipState.normal[2]).normalize();
            clipPlane.constant = clipState.constant;
            materials.forEach((material) => {
                material.clippingPlanes = [clipPlane];
                material.clipShadows = true;
                material.needsUpdate = true;
            });
            const capMesh = ensureCap(child);
            const capMaterials = Array.isArray(capMesh.material) ? capMesh.material : [capMesh.material];
            capMaterials.forEach((material) => {
                material.clippingPlanes = [clipPlane];
                material.needsUpdate = true;
            });
            capMesh.visible = true;
        });
    }

    function setOpacity(mesh, opacity) {
        const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        materials.forEach((material) => {
            material.transparent = opacity < 0.99;
            material.opacity = opacity;
            material.depthWrite = opacity > 0.4;
            material.needsUpdate = true;
        });
        mesh.visible = opacity > 0.02;
    }

    function applyLayers(isolateKey) {
        if (!currentModel) return {};
        const found = layerMeshes(currentModel);
        const named = Object.keys(found);
        if (!named.length) return found;
        currentModel.traverse((child) => {
            if (!child.isMesh || child.userData.isCap) return;
            const key = named.find((item) => found[item].includes(child));
            if (!key) return;
            if (!isolateKey) setOpacity(child, 1);
            else setOpacity(child, key === isolateKey ? 1 : 0.12);
        });
        return found;
    }

    function removeModel() {
        if (!currentModel) return;
        toothRoot.remove(currentModel);
        disposeObject(currentModel);
        currentModel = null;
    }

    function setLoading(text, visible) {
        if (!loadingEl) return;
        loadingEl.hidden = !visible;
        if (text) loadingEl.textContent = text;
    }

    function load(entry) {
        const token = ++loadToken;
        currentEntry = entry;
        selectedName = '';
        removeModel();
        clearLabels();
        setLoading('Загрузка модели…', true);
        return new Promise((resolve, reject) => {
            loader.load(`./models/${entry.file}`, (gltf) => {
                if (token !== loadToken) {
                    disposeObject(gltf.scene);
                    return;
                }
                currentModel = gltf.scene;
                toothRoot.add(currentModel);
                orientCrownUp(currentModel, entry);
                fitModel(currentModel);
                createLabels(entry, currentModel);
                applyClip();
                frameHome();
                setLoading('', false);
                resolve(layerMeshes(currentModel));
            }, undefined, (error) => {
                if (token !== loadToken) return;
                console.error(error);
                setLoading('Не удалось загрузить модель.', true);
                reject(error);
            });
        });
    }

    const pointer = { x: 0, y: 0, down: false };
    renderer.domElement.addEventListener('pointerdown', (event) => {
        pointer.x = event.clientX;
        pointer.y = event.clientY;
        pointer.down = true;
    });
    renderer.domElement.addEventListener('pointerup', (event) => {
        if (!pointer.down || !currentModel) return;
        pointer.down = false;
        const dx = event.clientX - pointer.x;
        const dy = event.clientY - pointer.y;
        if (dx * dx + dy * dy > 18) return;
        const rect = renderer.domElement.getBoundingClientRect();
        const ndc = new THREE.Vector2(
            ((event.clientX - rect.left) / rect.width) * 2 - 1,
            -((event.clientY - rect.top) / rect.height) * 2 + 1
        );
        const raycaster = new THREE.Raycaster();
        raycaster.setFromCamera(ndc, camera);
        const hits = raycaster.intersectObject(currentModel, true).filter((hit) => !hit.object.userData.isCap);
        if (!hits.length || !labelItems.length) return;
        const point = hits[0].point;
        let best = null;
        let bestDist = 0.55;
        labelItems.forEach((item) => {
            const dist = item.dot.getWorldPosition(new THREE.Vector3()).distanceTo(point);
            if (dist < bestDist) {
                bestDist = dist;
                best = item.name;
            }
        });
        if (best) {
            selectedName = best;
            if (labelsMode === 'off') labelsMode = 'selected';
            showSelectedText = true;
            applyLabelMode();
            emit(best);
        }
    });

    function animate() {
        if (!running) return;
        requestAnimationFrame(animate);
        controls.update();
        renderer.render(scene, camera);
        labelRenderer.render(scene, camera);
    }
    animate();

    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(resize).observe(host);
    resize();

    return {
        resize,
        load,
        frameHome,
        frameNamed,
        frameDirection,
        onLandmark(fn) { listeners.add(fn); },
        setAutoRotate(value) { controls.autoRotate = value; },
        setLabelsMode(mode) {
            labelsMode = mode;
            showSelectedText = true;
            applyLabelMode();
        },
        highlight(name, { text = true } = {}) {
            selectedName = name || '';
            showSelectedText = text;
            if (name && labelsMode === 'off') labelsMode = 'selected';
            applyLabelMode();
        },
        setClip(state) {
            clipState = state;
            applyClip();
        },
        applyLayers,
        entry() { return currentEntry; },
        destroy() {
            running = false;
            clearLabels();
            removeModel();
            dotGeometry.dispose();
            dotMaterial.dispose();
            leaderMaterial.dispose();
            controls.dispose();
            renderer.dispose();
            draco.dispose();
        }
    };
}
