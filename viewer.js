import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';

export function createViewer(host, loadingEl) {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
    camera.position.set(0, 1.2, 3.5);
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    host.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 1.2;
    controls.maxDistance = 8;
    controls.target.set(0, 0.6, 0);
    controls.update();

    const hemi = new THREE.HemisphereLight(0xffffff, 0x334455, 1.1);
    scene.add(hemi);
    const key = new THREE.DirectionalLight(0xffffff, 1.4);
    key.position.set(3, 5, 4);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xaaccff, 0.6);
    fill.position.set(-4, -2, -3);
    scene.add(fill);

    const root = new THREE.Group();
    scene.add(root);
    const labelLayer = document.createElement('div');
    labelLayer.className = 'label-layer';
    host.appendChild(labelLayer);

    let current = null;
    let currentEntry = null;
    let meshes = [];
    let clipPlane = null;
    let raycaster = new THREE.Raycaster();
    let onLandmarkCb = () => {};
    let labelsMode = 'off';
    let selectedLandmark = '';
    let autoRotate = false;
    let targetCameraPos = null;

    // --- Подключение DRACOLoader для сжатых моделей ---
    const dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/');
    const loader = new GLTFLoader();
    loader.setDRACOLoader(dracoLoader);
    // -------------------------------------------------

    function resize() {
        const w = host.clientWidth;
        const h = host.clientHeight;
        if (!w || !h) return;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
    }

    function clear() {
        if (current) {
            root.remove(current);
            current.traverse((node) => {
                if (node.geometry) node.geometry.dispose();
                if (node.material) {
                    if (Array.isArray(node.material)) node.material.forEach((m) => m.dispose());
                    else node.material.dispose();
                }
            });
        }
        current = null;
        meshes = [];
        labelLayer.innerHTML = '';
        clipPlane = null;
        renderer.localClippingEnabled = false;
    }

    function normalize(model, entry) {
        const box = new THREE.Box3().setFromObject(model);
        const size = box.getSize(new THREE.Vector3());
        const center = box.getCenter(new THREE.Vector3());
        const maxDim = Math.max(size.x, size.y, size.z) || 1;
        const scale = 2.4 / maxDim;
        model.position.sub(center);
        model.scale.setScalar(scale);
        model.position.multiplyScalar(scale);
        const box2 = new THREE.Box3().setFromObject(model);
        model.position.y -= box2.min.y;
        if (entry?.crownDown) model.rotation.z = Math.PI;
        return model;
    }

    function updateLabels() {
        const w = host.clientWidth;
        const h = host.clientHeight;
        const marks = currentEntry?.landmarks || [];
        if (labelsMode === 'off' || !marks.length) {
            labelLayer.innerHTML = '';
            return;
        }
        labelLayer.innerHTML = '';
        marks.forEach((mark) => {
            if (labelsMode === 'selected' && mark.name !== selectedLandmark) return;
            
            // Берем координаты из манифеста и применяем трансформацию модели
            const v = new THREE.Vector3(...mark.pos);
            v.applyMatrix4(current.matrixWorld); 
            v.project(camera);
            
            // Если точка за камерой, не рисуем подпись
            if (v.z > 1) return;

            const x = (v.x * 0.5 + 0.5) * w;
            const y = (-v.y * 0.5 + 0.5) * h;
            
            const el = document.createElement('div');
            el.className = 'anatomy-label';
            if (mark.name === selectedLandmark) {
                el.classList.add('selected');
            }
            el.textContent = mark.name;
            
            el.style.left = `${x}px`;
            el.style.top = `${y}px`;
            // Сдвигаем подпись ровно над точкой (стрелочка смотрит вниз)
            el.style.transform = 'translate(-50%, -100%)';
            
            labelLayer.appendChild(el);
        });
    }

    function animate() {
        requestAnimationFrame(animate);
        controls.autoRotate = autoRotate;
        controls.autoRotateSpeed = 1.5;
        
        // Плавное движение камеры к выбранному ориентиру
        if (targetCameraPos) {
            camera.position.lerp(targetCameraPos.camera, 0.1);
            controls.target.lerp(targetCameraPos.target, 0.1);
            if (camera.position.distanceTo(targetCameraPos.camera) < 0.01) {
                targetCameraPos = null; // Остановка, когда доехали
            }
        }
        
        controls.update();
        renderer.render(scene, camera);
        updateLabels();
    }
    animate();

    async function load(entry) {
        clear();
        loadingEl.hidden = false;
        loadingEl.textContent = 'Загрузка модели…';
        currentEntry = entry;
        const path = new URL(`./models/${encodeURIComponent(entry.file)}`, import.meta.url).href;
        
        await new Promise((resolve, reject) => {
            loader.load(path, (gltf) => {
                current = normalize(gltf.scene, entry);
                root.add(current);
                meshes = [];
                current.traverse((node) => {
                    if (node.isMesh) {
                        meshes.push(node);
                        if (!node.material) return;
                        const name = (node.name || '').toLowerCase();
                        node.userData.layer = name;
                    }
                });
                const box = new THREE.Box3().setFromObject(current);
                const center = box.getCenter(new THREE.Vector3());
                const size = box.getSize(new THREE.Vector3());
                const dist = Math.max(size.x, size.y, size.z) * 1.6;
                camera.position.set(center.x, center.y + size.y * 0.15, center.z + dist);
                controls.target.copy(center);
                controls.update();
                loadingEl.hidden = true;
                resolve();
            }, undefined, (error) => {
                loadingEl.textContent = 'Не удалось загрузить модель';
                console.error(error);
                reject(error);
            });
        });
        const layers = {};
        meshes.forEach((node) => {
            const key = layerKey(node.name);
            if (!key) return;
            layers[key] = layers[key] || [];
            layers[key].push(node);
        });
        return layers;
    }

    function layerKey(name) {
        const s = (name || '').toLowerCase();
        if (s.includes('enamel')) return 'enamel';
        if (s.includes('dentin')) return 'dentin';
        if (s.includes('cementum')) return 'cementum';
        if (s.includes('pulp')) return 'pulp';
        if (s.includes('canal')) return 'canals';
        if (s.includes('periodont')) return 'periodontium';
        if (s.includes('bone')) return 'bone';
        return null;
    }

    function applyLayers(isolate) {
        meshes.forEach((node) => {
            const key = node.userData.layer;
            if (!key) {
                node.visible = !isolate;
                return;
            }
            node.visible = !isolate || key === isolate;
        });
        const map = {};
        meshes.forEach((node) => {
            const key = layerKey(node.name);
            if (!key) return;
            map[key] = map[key] || [];
            map[key].push(node);
        });
        return map;
    }

    function setClip(clip) {
        if (!clip) {
            renderer.localClippingEnabled = false;
            meshes.forEach((node) => {
                if (node.material) node.material.clippingPlanes = [];
            });
            clipPlane = null;
            return;
        }
        renderer.localClippingEnabled = true;
        clipPlane = new THREE.Plane(new THREE.Vector3(...clip.normal), clip.constant);
        meshes.forEach((node) => {
            if (node.material) node.material.clippingPlanes = [clipPlane];
        });
    }

    function frameDirection(dir) {
        const target = controls.target.clone();
        const distance = camera.position.distanceTo(target);
        const v = new THREE.Vector3(...dir).normalize().multiplyScalar(distance);
        camera.position.copy(target.clone().add(v));
        controls.update();
    }

    function frameNamed(name) {
        const axes = currentEntry?.axes;
        if (!axes) {
            if (name === 'front') frameDirection([0, 0.15, 1]);
            else if (name === 'top') frameDirection([0, 1, 0]);
            else if (name === 'left') frameDirection([-1, 0.15, 0]);
            else if (name === 'right') frameDirection([1, 0.15, 0]);
            else frameHome();
            return;
        }
        if (name === 'facial') frameDirection(axes.facial);
        else if (name === 'oral') frameDirection(axes.occlusal.map((v) => -v));
        else if (name === 'mesial') frameDirection(axes.mesial);
        else if (name === 'distal') frameDirection(axes.mesial.map((v) => -v));
        else if (name === 'occlusal') frameDirection(axes.occlusal);
        else frameHome();
    }

    function frameHome() {
        if (!current) return;
        const box = new THREE.Box3().setFromObject(current);
        const center = box.getCenter(new THREE.Vector3());
        const size = box.getSize(new THREE.Vector3());
        const dist = Math.max(size.x, size.y, size.z) * 1.7;
        camera.position.set(center.x, center.y + size.y * 0.15, center.z + dist);
        controls.target.copy(center);
        controls.update();
    }

    function highlight(name, opts = {}) {
        selectedLandmark = name;
        if (labelsMode === 'off' && name) labelsMode = 'selected';
        
        const mark = currentEntry?.landmarks?.find(m => m.name === name);
        
        if (mark && current) {
            // Берем "сырые" координаты из манифеста и применяем матрицу трансформации
            const rawPos = new THREE.Vector3(...mark.pos);
            const worldPos = rawPos.clone().applyMatrix4(current.matrixWorld);
            
            // Вычисляем, куда поставить камеру (смещение от точки)
            const offset = new THREE.Vector3(0, 0.5, 1.5); 
            const targetCamPos = worldPos.clone().add(offset);
            
            // Запускаем плавное движение
            targetCameraPos = {
                camera: targetCamPos,
                target: worldPos
            };
        }
        
        updateLabels();
    }

    function setLabelsMode(mode) {
        labelsMode = mode || 'off';
        updateLabels();
    }

    function setAutoRotate(on) {
        autoRotate = Boolean(on);
    }

    renderer.domElement.addEventListener('pointerdown', (event) => {
        if (!currentEntry?.landmarks?.length) return;
        const rect = renderer.domElement.getBoundingClientRect();
        const pointer = new THREE.Vector2(
            ((event.clientX - rect.left) / rect.width) * 2 - 1,
            -((event.clientY - rect.top) / rect.height) * 2 + 1
        );
        raycaster.setFromCamera(pointer, camera);
        const hits = raycaster.intersectObjects(meshes, true);
        if (!hits.length) return;
        const point = hits[0].point;
        let best = null;
        let bestDist = Infinity;
        currentEntry.landmarks.forEach((mark) => {
            const v = new THREE.Vector3(...mark.pos);
            v.applyMatrix4(current.matrixWorld); // Используем ту же логику для кликов
            const d = v.distanceTo(point);
            if (d < bestDist) {
                bestDist = d;
                best = mark;
            }
        });
        if (best) onLandmarkCb(best.name);
    });

    return {
        load,
        resize,
        entry: () => currentEntry,
        applyLayers,
        setClip,
        frameHome,
        frameDirection,
        frameNamed,
        highlight,
        setLabelsMode,
        setAutoRotate,
        onLandmark: (cb) => { onLandmarkCb = cb; }
    };
}
