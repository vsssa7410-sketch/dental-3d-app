import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { createXrayMaterial, syncXrayUniforms } from './look.js?v=20261214h';
import { attachLesion, syncLesion, lesionRadius, fillLesion } from './lesion.js?v=20261214h';

const TARGET_SIZE = 2.5;
const CAMERA_HOME = new THREE.Vector3(0, 1.6, 6.2);
const TARGET_HOME = new THREE.Vector3(0, 0.15, 0);
const LAYER_KEYS = ['enamel', 'dentin', 'cementum', 'pulp', 'canals', 'periodontium', 'bone'];

export function createViewer(host, loadingEl) {
    const phone = window.matchMedia('(pointer: coarse)').matches
        || (navigator.deviceMemory && navigator.deviceMemory <= 4)
        || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4);
    let tier = phone ? 'save' : 'studio';
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
    const renderer = new THREE.WebGLRenderer({ antialias: !phone, alpha: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, tier === 'save' ? 1 : 1.25));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.localClippingEnabled = true;
    renderer.setClearColor(0x000000, 0);
    host.appendChild(renderer.domElement);

    const frameEl = document.createElement('img');
    frameEl.className = 'gl-frame';
    frameEl.alt = 'Последний кадр модели';
    frameEl.hidden = true;
    host.appendChild(frameEl);

    const labelRenderer = new CSS2DRenderer();
    labelRenderer.domElement.className = 'label-layer';
    host.appendChild(labelRenderer.domElement);

    scene.add(new THREE.HemisphereLight(0xe7eef8, 0x2a2118, 0.95));
    const key = new THREE.DirectionalLight(0xfff3e4, tier === 'save' ? 1.35 : 1.7);
    key.position.set(4.2, 7.4, 5.2);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0x9ec8ff, 0.4);
    fill.position.set(-5.5, 1.4, 3.2);
    fill.visible = tier !== 'save';
    scene.add(fill);
    const rim = new THREE.DirectionalLight(0xd7b48a, 0.35);
    rim.position.set(0.5, 2.2, -6);
    rim.visible = tier !== 'save';
    scene.add(rim);
    const shadow = new THREE.Mesh(
        new THREE.CircleGeometry(1.2, 40),
        new THREE.MeshBasicMaterial({ color: 0x05070a, transparent: true, opacity: 0.32, depthWrite: false })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = -1.28;
    scene.add(shadow);
    let envTexture = null;
    if (tier === 'studio') {
        import('three/addons/environments/RoomEnvironment.js').then(({ RoomEnvironment }) => {
            if (!alive || tier !== 'studio') return;
            const pmrem = new THREE.PMREMGenerator(renderer);
            envTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
            scene.environment = envTexture;
            pmrem.dispose();
        }).catch((error) => console.warn(error));
    }
    paintTier();

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.09;
    controls.enablePan = false;
    controls.rotateSpeed = 0.85;
    controls.zoomSpeed = 0.85;
    controls.autoRotateSpeed = 0.7;
    controls.minDistance = 2.2;
    controls.maxDistance = 22;
    if ('zoomToCursor' in controls) controls.zoomToCursor = true;
    controls.target.copy(TARGET_HOME);
    camera.position.copy(CAMERA_HOME);

    const draco = new DRACOLoader();
    draco.setDecoderPath(new URL('../vendor/three/examples/jsm/libs/draco/gltf/', import.meta.url).href);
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
    let lookMode = 'studio';
    let shellOpacity = 1;
    let cycleSpec = null;
    let activeCycleId = '';
    let cycleStarted = 0;
    let cyclePhaseId = '';
    let phaseListener = null;
    let exposure = 1.1;
    let splitState = null;
    let lesionState = null;
    let post = null;
    let postFailed = false;
    const lesionGroup = new THREE.Group();
    toothRoot.add(lesionGroup);
    const sliceTarget = new THREE.WebGLRenderTarget(320, 320);
    const sliceCam = new THREE.OrthographicCamera(-1.7, 1.7, 1.7, -1.7, 0.05, 20);
    const sliceRay = new THREE.Raycaster();
    let alive = true;
    let paused = false;
    let visible = true;
    let tween = null;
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
        post?.composer.setSize(w, h);
    }

    function moveCamera(position, target) {
        const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        if (reduce) {
            tween = null;
            camera.position.copy(position);
            controls.target.copy(target);
            controls.update();
            return;
        }
        tween = {
            fromP: camera.position.clone(),
            fromT: controls.target.clone(),
            toP: position.clone(),
            toT: target.clone(),
            start: performance.now(),
            duration: 480
        };
    }

    function frameHome() {
        moveCamera(CAMERA_HOME, TARGET_HOME);
    }

    function frameDirection(vec, distance = 6.1, target = TARGET_HOME) {
        const dir = new THREE.Vector3(vec[0], vec[1], vec[2]);
        if (dir.lengthSq() < 1e-8) return;
        dir.normalize();
        const look = target.clone();
        const position = look.clone().addScaledVector(dir, distance);
        if (Math.abs(dir.y) > 0.9) position.z += 0.45;
        moveCamera(position, look);
    }

    function frameShot(shot = {}) {
        const distance = shot.distance || 6.1;
        const look = shot.lookAt
            ? new THREE.Vector3(shot.lookAt[0], shot.lookAt[1], shot.lookAt[2])
            : TARGET_HOME.clone();
        if (shot.direction) {
            frameDirection(shot.direction, distance, look);
            return;
        }
        if (!shot.camera || shot.camera === 'home') {
            const dir = CAMERA_HOME.clone().sub(TARGET_HOME).normalize();
            moveCamera(look.clone().addScaledVector(dir, distance), look);
            return;
        }
        const axes = currentEntry?.axes;
        if (!axes) {
            moveCamera(look.clone().add(new THREE.Vector3(0, distance * 0.22, distance)), look);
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
        frameDirection(map[shot.camera] || facial, distance, look);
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
        if (Array.isArray(entry.turn)) {
            const x = THREE.MathUtils.degToRad(entry.turn[0] || 0);
            const y = THREE.MathUtils.degToRad(entry.turn[1] || 0);
            const z = THREE.MathUtils.degToRad(entry.turn[2] || 0);
            if (entry.turnOrder === 'x-then-world-z') {
                const qx = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), x);
                const qz = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), z);
                model.quaternion.copy(qz.multiply(qx));
            } else {
                model.quaternion.setFromEuler(new THREE.Euler(x, y, z, entry.turnOrder || 'XYZ'));
            }
        }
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
        if (currentEntry?.segmented) {
            model.traverse((child) => {
                if (!child.isMesh || child.userData.isCap) return;
                const name = child.name || child.parent?.name;
                if (!name) return;
                found[name] = found[name] || [];
                found[name].push(child);
            });
            return found;
        }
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

    function partCenter(mesh) {
        if (!mesh.userData.partCenter) {
            if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
            mesh.userData.partCenter = mesh.geometry.boundingBox.getCenter(new THREE.Vector3());
        }
        return mesh.userData.partCenter;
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
        mesh.userData.layerOpacity = opacity;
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
        clearLesion();
        if (!currentModel) return;
        currentModel.traverse((child) => {
            child.userData.xrayMat?.dispose();
        });
        toothRoot.remove(currentModel);
        disposeObject(currentModel);
        currentModel = null;
    }

    function beautify(model) {
        const retired = new Set();
        model.traverse((child) => {
            if (!child.isMesh || child.userData.isCap) return;
            const source = Array.isArray(child.material) ? child.material[0] : child.material;
            const partName = child.name || child.parent?.name || '';
            const tint = currentEntry?.partColors?.[partName];
            const material = new THREE.MeshPhysicalMaterial({
                color: tint
                    ? new THREE.Color(tint)
                    : currentEntry?.color
                        ? new THREE.Color(currentEntry.color)
                        : (source?.color ? source.color.clone() : new THREE.Color('#f4e7d4')),
                map: source?.map || null,
                normalMap: source?.normalMap || null,
                roughness: 0.32,
                metalness: 0.02,
                clearcoat: 0.55,
                clearcoatRoughness: 0.28,
                sheen: 0.12,
                sheenColor: new THREE.Color('#fff6ea')
            });
            attachLesion(material);
            child.material = material;
            if (source && !retired.has(source)) {
                retired.add(source);
                source.dispose();
            }
        });
    }

    function setLoading(text, visible) {
        if (!loadingEl) return;
        loadingEl.hidden = !visible;
        if (text) loadingEl.textContent = text;
    }

    function load(entry) {
        const token = ++loadToken;
        selectedName = '';
        cycleSpec = null;
        activeCycleId = '';
        cyclePhaseId = '';
        removeModel();
        clearLabels();
        currentEntry = null;
        setLoading('Загрузка модели…', true);
        return new Promise((resolve, reject) => {
            loader.load(`./models/${entry.file}?v=20261215v`, (gltf) => {
                if (token !== loadToken) {
                    disposeObject(gltf.scene);
                    resolve(null);
                    return;
                }
                currentModel = gltf.scene;
                currentEntry = entry;
                toothRoot.add(currentModel);
                orientCrownUp(currentModel, entry);
                fitModel(currentModel);
                try { beautify(currentModel); } catch (error) { console.warn(error); }
                applyTierMaterials();
                createLabels(entry, currentModel);
                applyClip();
                frameHome();
                setLoading('', false);
                requestAnimationFrame(() => {
                    if (token !== loadToken) return;
                    rememberFrame();
                });
                resolve(layerMeshes(currentModel));
            }, (event) => {
                if (!event.lengthComputable || !event.total) return;
                const percent = Math.min(100, Math.round((event.loaded / event.total) * 100));
                setLoading(`Загрузка модели ${percent}%`, true);
            }, (error) => {
                if (token !== loadToken) {
                    resolve(null);
                    return;
                }
                console.error(error);
                currentEntry = null;
                setLoading('Не удалось загрузить модель.', true);
                reject(error);
            });
        });
    }

    const pointer = { x: 0, y: 0, down: false, lastTap: 0 };
    controls.addEventListener('start', () => { tween = null; });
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
        if (dx * dx + dy * dy > 18) {
            rememberFrame();
            return;
        }
        const now = performance.now();
        if (now - pointer.lastTap < 280) {
            pointer.lastTap = 0;
            frameHome();
            return;
        }
        pointer.lastTap = now;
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

    function eachToothMesh(fn) {
        if (!currentModel) return;
        currentModel.traverse((child) => {
            if (!child.isMesh || child.userData.isCap) return;
            fn(child);
        });
    }

    function forceMaterials(mode) {
        eachToothMesh((child) => {
            if (!child.userData.studioMat) child.userData.studioMat = child.material;
            if (mode === 'xray') {
                if (!child.userData.xrayMat) child.userData.xrayMat = createXrayMaterial();
                const point = lesionState?.point || new THREE.Vector3();
                syncXrayUniforms(child.userData.xrayMat, {
                    exposure,
                    kind: lesionState?.kind || '',
                    point,
                    normal: lesionState?.normal,
                    radius: lesionState?.radius || 0.45
                });
                child.material = child.userData.xrayMat;
            } else if (child.userData.studioMat) {
                child.material = child.userData.studioMat;
            }
        });
        applyClip();
        if (mode === 'studio') applyShellOpacity();
        if (mode === 'xray') {
            eachToothMesh((child) => {
                if (child.userData.cap) child.userData.cap.visible = false;
            });
        }
    }

    function showLesionMeshes(xrayPass) {
        lesionGroup.visible = Boolean(lesionState);
        lesionGroup.children.forEach((child) => {
            child.visible = !xrayPass || Boolean(child.userData.keepOnXray);
        });
    }

    function renderViewport(x, y, w, h) {
        if (w < 1 || h < 1) return;
        renderer.setViewport(x, y, w, h);
        renderer.setScissor(x, y, w, h);
        renderer.render(scene, camera);
    }

    function renderFrame() {
        const size = renderer.getSize(new THREE.Vector2());
        const curtain = splitState && splitState.ratio > 0.18 && splitState.ratio < 0.82;
        const wantXray = lookMode === 'xray' || (splitState?.right === 'xray' && splitState.ratio >= 0.82);
        if (!curtain) {
            showLesionMeshes(wantXray);
            syncLesion(wantXray ? null : lesionState);
            forceMaterials(wantXray ? 'xray' : 'studio');
            if (wantXray && post) post.composer.render();
            else renderer.render(scene, camera);
        } else {
            const cut = Math.round(size.x * splitState.ratio);
            const rightXray = splitState.right === 'xray';
            renderer.setScissorTest(true);
            showLesionMeshes(false);
            syncLesion(lesionState);
            forceMaterials('studio');
            renderViewport(0, 0, cut, size.y);
            showLesionMeshes(rightXray);
            syncLesion(rightXray ? null : lesionState);
            forceMaterials(rightXray ? 'xray' : 'studio');
            renderViewport(cut, 0, size.x - cut, size.y);
            renderer.setScissorTest(false);
            renderer.setViewport(0, 0, size.x, size.y);
        }
        labelRenderer.render(scene, camera);
    }

    function clearLesion() {
        while (lesionGroup.children.length) {
            const child = lesionGroup.children[0];
            lesionGroup.remove(child);
            child.geometry?.dispose();
            child.material?.dispose?.();
        }
    }

    function anchorPoint(name) {
        const item = labelItems.find((entry) => entry.name === name);
        if (item) return item.dot.position.clone();
        if (name && /корн|апекс/i.test(name)) return new THREE.Vector3(0, -1.05, 0);
        if (name && /шейк/i.test(name)) return new THREE.Vector3(0, 0.05, 0.55);
        return new THREE.Vector3(0, 0.9, 0.02);
    }

    function faceVector(face) {
        const axes = currentEntry?.axes;
        if (face === 'apex') return new THREE.Vector3(0, -1, 0);
        if (face === 'facial' && axes?.facial) return new THREE.Vector3(...axes.facial).normalize();
        if (face === 'occlusal' || face === 'incisal') return new THREE.Vector3(0, 1, 0);
        if (axes?.occlusal) return new THREE.Vector3(...axes.occlusal).normalize();
        return new THREE.Vector3(0, 1, 0);
    }

    function stickToSurface(origin, normal) {
        if (!currentModel) return origin.clone();
        const ray = new THREE.Raycaster(origin.clone().addScaledVector(normal, 1.6), normal.clone().negate(), 0, 4);
        const hits = ray.intersectObject(currentModel, true).filter((hit) => !hit.object.userData.isCap);
        return hits.length ? hits[0].point.clone() : origin.clone();
    }

    function resolveLesion(spec) {
        const stage = Math.max(0, Math.min(3, Number(spec.stage) || 0));
        const kind = spec.kind || 'chalk';
        const facial = currentEntry?.axes?.facial
            ? new THREE.Vector3(...currentEntry.axes.facial).normalize()
            : new THREE.Vector3(0, 0, 1);
        let normal = faceVector(spec.face);
        let point;
        if (kind === 'wear') {
            normal = new THREE.Vector3(0, 1, 0);
            point = stickToSurface(new THREE.Vector3(0, 0.2, 0), normal);
            point.addScaledVector(normal, -0.5);
        } else if (kind === 'erosion') {
            normal = facial.clone();
            point = stickToSurface(new THREE.Vector3(0, 0.55, 0), normal);
        } else if (kind === 'notch') {
            normal = facial.clone();
            point = spec.anchorName ? anchorPoint(spec.anchorName) : stickToSurface(new THREE.Vector3(0, 0.15, 0), normal);
        } else if (kind === 'apex') {
            normal = new THREE.Vector3(0, -1, 0);
            point = anchorPoint(spec.anchorName || 'Корень');
        } else if (kind === 'crack') {
            normal = new THREE.Vector3(0, 1, 0);
            point = spec.anchorName ? anchorPoint(spec.anchorName) : stickToSurface(new THREE.Vector3(0, 0.2, 0), normal);
        } else {
            normal = new THREE.Vector3(0, 1, 0);
            point = spec.anchorName ? anchorPoint(spec.anchorName) : stickToSurface(new THREE.Vector3(0, 0.2, 0), normal);
        }
        const radius = lesionRadius(kind, stage, spec.scale || 1);
        if (kind === 'cavity' || kind === 'pulp') point.addScaledVector(normal, -radius * 0.35);
        return { kind, stage, point, normal, facial, radius };
    }

    function placeLesion() {
        clearLesion();
        if (!lesionState) {
            syncLesion(null);
            return;
        }
        fillLesion(lesionGroup, lesionState);
        syncLesion(lesionState);
    }

    function setLesion(spec) {
        if (!spec) {
            lesionState = null;
            placeLesion();
            return;
        }
        lesionState = resolveLesion(spec);
        placeLesion();
        if (lookMode === 'xray' || splitState?.right === 'xray') forceMaterials(lookMode === 'xray' ? 'xray' : 'studio');
    }

    function fadeMaterial(material, layerOpacity = 1) {
        if (!material || material.uniforms) return;
        const layer = Number.isFinite(layerOpacity) ? layerOpacity : 1;
        const faded = shellOpacity < 0.98;
        const shown = (faded ? shellOpacity * shellOpacity : 1) * layer;
        material.transparent = shown < 0.99;
        material.opacity = shown;
        material.depthWrite = shown > 0.45;
        if (material.clearcoat !== undefined) material.clearcoat = faded ? 0.02 : 0.55;
        material.needsUpdate = true;
    }

    function applyShellOpacity() {
        eachToothMesh((child) => {
            const layer = child.userData.layerOpacity ?? 1;
            const source = child.userData.studioMat || child.material;
            const list = Array.isArray(source) ? source : [source];
            list.forEach((material) => fadeMaterial(material, layer));
            const cap = child.userData.cap;
            if (!cap) return;
            const caps = Array.isArray(cap.material) ? cap.material : [cap.material];
            caps.forEach((material) => fadeMaterial(material, layer));
        });
    }

    function setShellOpacity(value) {
        shellOpacity = Math.min(1, Math.max(0.15, Number(value) || 1));
        applyShellOpacity();
    }

    function setLook(spec) {
        lookMode = spec?.mode === 'xray' ? 'xray' : 'studio';
        exposure = spec?.exposure ?? exposure;
        if (lookMode === 'xray') ensurePost();
        forceMaterials(lookMode);
    }

    function setSplit(spec) {
        if (!spec) splitState = null;
        else splitState = { ratio: Math.min(0.92, Math.max(0.08, spec.ratio)), right: spec.right || 'xray' };
    }

    function restoreMotion() {
        if (!currentModel) return;
        Object.values(layerMeshes(currentModel)).flat().forEach((mesh) => {
            mesh.scale.setScalar(1);
            if (mesh.userData.basePos) mesh.position.copy(mesh.userData.basePos);
            mesh.userData.motionScale = 1;
            mesh.userData.motionShift = [0, 0, 0];
            const material = mesh.userData.studioMat;
            if (material?.emissive) {
                material.emissive.set('#000000');
                material.emissiveIntensity = 0;
            }
            if (mesh.userData.cycleDimmed) {
                mesh.userData.layerOpacity = 1;
                mesh.userData.cycleDimmed = false;
            }
        });
    }

    function applyMotion() {
        if (!currentModel || !cycleSpec) return;
        const elapsed = ((performance.now() - cycleStarted) % cycleSpec.period) / cycleSpec.period;
        const phase = cycleSpec.phases.find((item) => elapsed >= item.start && elapsed < item.end) || cycleSpec.phases[cycleSpec.phases.length - 1];
        if (phase.id !== cyclePhaseId) {
            cyclePhaseId = phase.id;
            phaseListener?.(phase);
        }
        const ease = cycleSpec.ease ?? 0.2;
        const fitted = currentModel.scale.x || 1;
        Object.entries(layerMeshes(currentModel)).forEach(([name, meshes]) => {
            const targetScale = phase.scale?.[name] ?? 1;
            const targetShift = phase.shift?.[name] || [0, 0, 0];
            const brightList = Array.isArray(phase.bright) ? phase.bright : null;
            const bright = Boolean(brightList?.includes(name));
            meshes.forEach((mesh) => {
                if (!mesh.userData.basePos) mesh.userData.basePos = mesh.position.clone();
                const currentScale = mesh.userData.motionScale ?? 1;
                const nextScale = currentScale + (targetScale - currentScale) * ease;
                mesh.userData.motionScale = nextScale;
                const previous = mesh.userData.motionShift || [0, 0, 0];
                const nextShift = previous.map((value, index) => value + ((targetShift[index] || 0) - value) * ease);
                mesh.userData.motionShift = nextShift;
                const center = partCenter(mesh);
                mesh.scale.setScalar(nextScale);
                mesh.position.copy(mesh.userData.basePos).addScaledVector(center, 1 - nextScale);
                mesh.position.x += nextShift[0] / fitted;
                mesh.position.y += -nextShift[2] / fitted;
                mesh.position.z += nextShift[1] / fitted; // y сцены — верх после поворота Rx(-90)
                const material = mesh.userData.studioMat || mesh.material;
                if (material?.emissive) {
                    material.emissive.set(bright ? '#ffd8bf' : '#000000');
                    material.emissiveIntensity = bright ? 0.62 : 0;
                }
                if (brightList) {
                    mesh.userData.layerOpacity = bright ? 1 : (brightList.length ? 0.5 : 1);
                    mesh.userData.cycleDimmed = true;
                }
            });
        });
    }

    function setCycle(spec) {
        const nextId = spec?.id || '';
        if (nextId === activeCycleId) return;
        restoreMotion();
        activeCycleId = nextId;
        cycleSpec = spec?.phases?.length ? spec : null;
        cycleStarted = performance.now();
        cyclePhaseId = '';
    }

    function setExplode(amount) {
        if (cycleSpec) return false;
        const found = currentModel ? layerMeshes(currentModel) : {};
        const keys = Object.keys(found);
        if (currentEntry?.segmented && keys.length) {
            const origin = new THREE.Vector3();
            let count = 0;
            keys.forEach((key) => found[key].forEach((mesh) => {
                origin.add(partCenter(mesh));
                count += 1;
            }));
            if (count) origin.multiplyScalar(1 / count);
            let reach = 0.001;
            keys.forEach((key) => found[key].forEach((mesh) => {
                reach = Math.max(reach, partCenter(mesh).distanceTo(origin));
            }));
            keys.forEach((key) => {
                found[key].forEach((mesh) => {
                    if (!mesh.userData.basePos) mesh.userData.basePos = mesh.position.clone();
                    const dir = partCenter(mesh).clone().sub(origin);
                    if (dir.lengthSq() < 1e-8) dir.set(0, 1, 0);
                    else dir.normalize();
                    mesh.position.copy(mesh.userData.basePos).addScaledVector(dir, Number(amount) * reach * 0.9);
                });
            });
            return true;
        }
        keys.forEach((key, index) => {
            found[key].forEach((mesh) => {
                if (!mesh.userData.basePos) mesh.userData.basePos = mesh.position.clone();
                mesh.position.copy(mesh.userData.basePos);
                mesh.position.y += (index - (keys.length - 1) / 2) * amount * 0.42;
            });
        });
        return keys.length > 0;
    }

    function setLayerOpacity(map, focus) {
        const found = currentModel ? layerMeshes(currentModel) : {};
        const keys = Object.keys(found);
        if (!keys.length) return false;
        keys.forEach((key) => {
            const base = map?.[key] ?? 1;
            const dim = focus && focus !== key ? 0.22 : 1;
            found[key].forEach((mesh) => setOpacity(mesh, base * dim));
        });
        return true;
    }

    async function ensurePost() {
        if (post || postFailed) return;
        try {
            const [{ EffectComposer }, { RenderPass }, { UnrealBloomPass }, { FilmPass }, { OutputPass }] = await Promise.all([
                import('three/addons/postprocessing/EffectComposer.js'),
                import('three/addons/postprocessing/RenderPass.js'),
                import('three/addons/postprocessing/UnrealBloomPass.js'),
                import('three/addons/postprocessing/FilmPass.js'),
                import('three/addons/postprocessing/OutputPass.js')
            ]);
            const size = renderer.getSize(new THREE.Vector2());
            const composer = new EffectComposer(renderer);
            composer.addPass(new RenderPass(scene, camera));
            const bloom = new UnrealBloomPass(size, 0.2, 0.32, 0.88);
            composer.addPass(bloom);
            try { composer.addPass(new FilmPass(0.25)); } catch (error) { console.warn(error); }
            composer.addPass(new OutputPass());
            post = { composer, bloom };
        } catch (error) {
            console.warn(error);
            postFailed = true;
        }
    }

    function orientSliceCamera() {
        const normal = clipState
            ? new THREE.Vector3(clipState.normal[0], clipState.normal[1], clipState.normal[2]).normalize()
            : new THREE.Vector3(1, 0, 0);
        sliceCam.position.copy(normal).multiplyScalar(4.2);
        sliceCam.up.set(Math.abs(normal.y) > 0.85 ? 0 : 0, Math.abs(normal.y) > 0.85 ? 0 : 1, Math.abs(normal.y) > 0.85 ? 1 : 0);
        sliceCam.lookAt(0, 0.05, 0);
        sliceCam.updateProjectionMatrix();
        sliceCam.updateMatrixWorld();
    }

    function paintSlice(canvas, options = {}) {
        if (!canvas || !currentModel) return;
        const ctx = canvas.getContext('2d');
        const previousMode = lookMode;
        const previousTarget = renderer.getRenderTarget();
        const clear = new THREE.Color();
        renderer.getClearColor(clear);
        const clearAlpha = renderer.getClearAlpha();
        if (options.xray) forceMaterials('xray');
        orientSliceCamera();
        renderer.setRenderTarget(sliceTarget);
        renderer.setClearColor(0x071017, 1);
        renderer.clear();
        renderer.render(scene, sliceCam);
        const pixels = new Uint8Array(320 * 320 * 4);
        renderer.readRenderTargetPixels(sliceTarget, 0, 0, 320, 320, pixels);
        renderer.setRenderTarget(previousTarget);
        renderer.setClearColor(clear, clearAlpha);
        if (options.xray) forceMaterials(previousMode);
        canvas.width = 320;
        canvas.height = 320;
        const image = ctx.createImageData(320, 320);
        for (let y = 0; y < 320; y += 1) {
            const src = (319 - y) * 320 * 4;
            image.data.set(pixels.subarray(src, src + 320 * 4), y * 320 * 4);
        }
        ctx.putImageData(image, 0, 0);
    }

    function pickSlice(canvas, clientX, clientY) {
        if (!canvas || !currentModel) return '';
        const rect = canvas.getBoundingClientRect();
        const ndc = new THREE.Vector2(
            ((clientX - rect.left) / rect.width) * 2 - 1,
            -((clientY - rect.top) / rect.height) * 2 + 1
        );
        orientSliceCamera();
        sliceRay.setFromCamera(ndc, sliceCam);
        const hits = sliceRay.intersectObject(currentModel, true).filter((hit) => !hit.object.userData.isCap);
        if (!hits.length || !labelItems.length) return '';
        const point = hits[0].point;
        let best = '';
        let bestDist = 0.62;
        labelItems.forEach((item) => {
            const dist = item.dot.getWorldPosition(new THREE.Vector3()).distanceTo(point);
            if (dist < bestDist) {
                bestDist = dist;
                best = item.name;
            }
        });
        return best;
    }

    function capture() {
        renderFrame();
        return renderer.domElement.toDataURL('image/jpeg', 0.82);
    }

    function paintTier() {
        const note = document.getElementById('qualityNote');
        if (!note) return;
        note.hidden = tier !== 'save';
    }

    function applyTierMaterials() {
        eachToothMesh((child) => {
            const material = child.userData.studioMat || child.material;
            if (!material || material.uniforms) return;
            material.clearcoat = tier === 'save' ? 0 : 0.28;
            material.sheen = tier === 'save' ? 0 : 0.08;
            material.envMapIntensity = tier === 'save' ? 0.35 : 0.8;
            material.needsUpdate = true;
        });
    }

    function dropTier() {
        if (tier === 'save') return;
        tier = 'save';
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1));
        key.intensity = 1.35;
        fill.visible = false;
        rim.visible = false;
        if (scene.environment) {
            scene.environment.dispose();
            scene.environment = null;
            envTexture = null;
        }
        applyTierMaterials();
        paintTier();
    }

    let frameStamp = performance.now();
    let frameSamples = [];
    let awakeUntil = 0;
    let drawn = 0;
    controls.addEventListener('start', () => { awakeUntil = performance.now() + 1600; });
    controls.addEventListener('change', () => { awakeUntil = performance.now() + 500; });

    function animate() {
        if (!alive) return;
        requestAnimationFrame(animate);
        if (paused || !visible) return;
        const now = performance.now();
        const step = now - frameStamp;
        frameStamp = now;
        if (step > 0 && step < 250) {
            frameSamples.push(1000 / step);
            if (frameSamples.length > 40) frameSamples.shift();
            if (tier === 'studio' && frameSamples.length === 40) {
                const average = frameSamples.reduce((sum, value) => sum + value, 0) / frameSamples.length;
                if (average < 30) {
                    frameSamples = [];
                    dropTier();
                }
            }
        }
        const quiet = tier === 'save' && !cycleSpec && !tween && !controls.autoRotate && now > awakeUntil;
        drawn += 1;
        if (quiet && drawn % 2) return;
        if (tween) {
            const t = Math.min(1, (performance.now() - tween.start) / tween.duration);
            const eased = 1 - (1 - t) ** 3;
            camera.position.lerpVectors(tween.fromP, tween.toP, eased);
            controls.target.lerpVectors(tween.fromT, tween.toT, eased);
            if (t >= 1) tween = null;
        }
        controls.update();
        applyMotion();
        renderFrame();
    }
    animate();

    let resizeTimer = 0;
    const scheduleResize = () => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(resize, 40);
    };
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(scheduleResize) : null;
    observer?.observe(host);
    resize();
    const onHide = () => { paused = document.hidden; };
    document.addEventListener('visibilitychange', onHide);
    let lastFrame = '';
    let lostHandler = null;
    function rememberFrame() {
        if (!alive || paused) return;
        try {
            renderFrame();
            const url = renderer.domElement.toDataURL('image/jpeg', 0.72);
            if (url && url.length > 1000) lastFrame = url;
        } catch (error) {
            console.warn(error);
        }
    }
    renderer.domElement.addEventListener('webglcontextlost', (event) => {
        event.preventDefault();
        paused = true;
        setLoading('', false);
        const shown = Boolean(lastFrame);
        if (shown) {
            frameEl.src = lastFrame;
            frameEl.hidden = false;
        }
        lostHandler?.({ frame: shown });
    });

    return {
        resize,
        load,
        frameHome,
        frameNamed,
        frameDirection,
        frameShot,
        setShellOpacity,
        onLandmark(fn) { listeners.add(fn); },
        setAutoRotate(value) { controls.autoRotate = value; },
        setVisible(value) { visible = Boolean(value); if (visible) { frameStamp = performance.now(); awakeUntil = frameStamp + 500; resize(); } },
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
        setLook,
        setSplit,
        setLesion,
        setExplode,
        setCycle,
        onPhase(fn) {
            phaseListener = fn;
            if (!cycleSpec || !cyclePhaseId) return;
            const phase = cycleSpec.phases.find((item) => item.id === cyclePhaseId);
            if (phase) fn(phase);
        },
        setLayerOpacity,
        paintSlice,
        pickSlice,
        capture,
        entry() { return currentEntry; },
        onContextLost(fn) { lostHandler = fn; },
        destroy() {
            alive = false;
            loadToken += 1;
            frameEl.remove();
            observer?.disconnect();
            document.removeEventListener('visibilitychange', onHide);
            try {
                clearLesion();
                clearLabels();
                removeModel();
                envTexture?.dispose();
                scene.environment = null;
                sliceTarget.dispose();
                dotGeometry.dispose();
                dotMaterial.dispose();
                leaderMaterial.dispose();
                controls.dispose();
                renderer.dispose();
                draco.dispose();
            } catch (error) {
                console.warn(error);
            }
            renderer.domElement.remove();
            labelRenderer.domElement.remove();
        }
    };
}
