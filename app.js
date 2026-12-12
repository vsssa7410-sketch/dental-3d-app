import * as THREE from 'https://unpkg.com/three@0.160.0/build/three.module.js';
import { OrbitControls } from 'https://unpkg.com/three@0.160.0/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'https://unpkg.com/three@0.160.0/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'https://unpkg.com/three@0.160.0/examples/jsm/loaders/DRACOLoader.js';
import { CSS2DRenderer, CSS2DObject } from 'https://unpkg.com/three@0.160.0/examples/jsm/renderers/CSS2DRenderer.js';

const container = document.getElementById('canvasHost');
if (!container) {
    console.error('Нет canvasHost!');
} else {
    const TARGET_SIZE = 2.5;
    const CAMERA_HOME = new THREE.Vector3(0, 2, 6);
    const TARGET_HOME = new THREE.Vector3(0, 0.5, 0);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x101820);

    const width = container.clientWidth || 1;
    const height = container.clientHeight || 1;
    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 1000);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.localClippingEnabled = true;
    container.appendChild(renderer.domElement);

    const labelRenderer = new CSS2DRenderer();
    labelRenderer.setSize(width, height);
    labelRenderer.domElement.style.position = 'absolute';
    labelRenderer.domElement.style.inset = '0';
    labelRenderer.domElement.style.pointerEvents = 'none';
    labelRenderer.domElement.style.zIndex = '1';
    container.appendChild(labelRenderer.domElement);

    scene.add(new THREE.AmbientLight(0xffffff, 1.5));
    const dirLight = new THREE.DirectionalLight(0xffffff, 2.5);
    dirLight.position.set(5, 10, 7);
    scene.add(dirLight);
    const fillLight = new THREE.DirectionalLight(0xffffff, 1);
    fillLight.position.set(-5, 0, 5);
    scene.add(fillLight);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.autoRotate = false;
    controls.minDistance = 2.2;
    controls.maxDistance = 16;
    frameCamera();

    const dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.6/');
    const loader = new GLTFLoader();
    loader.setDRACOLoader(dracoLoader);

    const toothRoot = new THREE.Group();
    scene.add(toothRoot);

    const labelsGroup = new THREE.Group();
    toothRoot.add(labelsGroup);

    const dotGeometry = new THREE.SphereGeometry(0.045, 16, 12);
    const dotMaterial = new THREE.MeshBasicMaterial({ color: 0x8ab4f8 });
    const leaderMaterial = new THREE.LineBasicMaterial({
        color: 0x8ab4f8,
        transparent: true,
        opacity: 0.9
    });

    const clipPlane = new THREE.Plane(new THREE.Vector3(1, 0, 0), 0);

    let currentModel = null;
    let currentFile = null;
    let loadToken = 0;
    let labelsWanted = false;
    let sectionOn = false;

    // В этих GLB коронка верхних зубов смотрит вниз (корень — в челюсть).
    // Нижние моляр и резец уже стоят коронкой вверх.
    const crownDownFiles = new Set([
        'maxillary_canine.glb',
        'maxillary_first_premolar.glb'
    ]);

    // Координаты pos сняты с сетки уже вписанной модели: центр в (0,0,0),
    // высота 2.5, коронка на +Y. Ось +X — щёчная у моляра и премоляра.
    // У резца медиальная сторона −X, у клыка медиальная +X.
    // +Z смотрит к камере: у резца и клыка это губная сторона, −Z — язычная.
    // nudge сдвигает только текст, точка остаётся на анатомической зоне,
    // поэтому линии расходятся в разные стороны и не пересекаются.
    const anatomyData = {
        // Нижний первый моляр: 5 бугорков, борозда между щёчными (+X) и язычными (−X).
        // +Z — медиально (более широкий корень), −Z — дистально.
        'mandibular_first_molar.glb': [
            { name: 'Медиальный щечный бугорок', pos: [0.153, 1.182, 0.382], nudge: [1.2, 0.72, 0.2] },
            { name: 'Дистальный щечный бугорок', pos: [0.332, 1.25, -0.005], nudge: [1.45, 0.0, 0.0] },
            { name: 'Дистальный бугорок', pos: [0.346, 1.204, -0.378], nudge: [1.15, -0.6, -0.1] },
            { name: 'Медиальный язычный бугорок', pos: [-0.59, 1.195, 0.052], nudge: [-1.15, 0.65, 0.05] },
            { name: 'Дистальный язычный бугорок', pos: [-0.32, 1.171, -0.437], nudge: [-1.35, -0.02, -0.05] },
            { name: 'Медиальная ямка', pos: [-0.22, 0.912, 0.225], nudge: [0.32, 1.14, 0.08] },
            { name: 'Дистальная ямка', pos: [-0.11, 0.942, -0.141], nudge: [-1.2, -0.5, -0.05] },
            { name: 'Шейка зуба', pos: [0.739, 0.4, -0.011], nudge: [0.85, -0.4, 0.12] },
            { name: 'Эмалево-цементная граница', pos: [-0.663, 0.4, 0.083], nudge: [-0.85, -0.5, 0.1] },
            { name: 'Корень', pos: [0.204, -1.25, 0.004], nudge: [0.2, -0.48, 0.12] }
        ],
        // Нижний резец. Режущий край идёт по X, губная сторона +Z, язычная −Z.
        // Медиальный угол острее и выше, поэтому он на −X.
        'mandibular_left_central_incisor.glb': [
            { name: 'Режущий край', pos: [0.073, 1.25, 0.32], nudge: [0.0, 0.55, 0.05] },
            { name: 'Медиальный угол', pos: [-0.331, 1.069, 0.386], nudge: [-0.95, 0.28, 0.08] },
            { name: 'Дистальный угол', pos: [0.332, 1.051, 0.227], nudge: [0.95, 0.22, 0.05] },
            { name: 'Язычный бугорок', pos: [-0.097, 0.288, -0.359], nudge: [-0.9, 0.05, -0.15] },
            { name: 'Шейка зуба', pos: [-0.007, 0.369, 0.499], nudge: [0.9, -0.05, 0.15] },
            { name: 'Корень', pos: [-0.013, -1.25, -0.49], nudge: [0.15, -0.42, 0.1] }
        ],
        // Верхний клык. Вершина одна. Более короткий скат (+X) — медиальная фасетка,
        // длинный (−X) — дистальная. Язычный бугорок — валик у шейки на −Z.
        'maxillary_canine.glb': [
            { name: 'Режущий бугорок', pos: [0.045, 1.25, -0.117], nudge: [0.0, 0.55, 0.0] },
            { name: 'Медиальная фасетка', pos: [0.244, 1.073, 0.012], nudge: [1.0, 0.18, 0.05] },
            { name: 'Дистальная фасетка', pos: [-0.187, 0.986, -0.111], nudge: [-1.0, 0.16, 0.0] },
            { name: 'Язычный бугорок', pos: [0.036, 0.485, -0.435], nudge: [-0.85, -0.05, -0.25] },
            { name: 'Шейка зуба', pos: [-0.057, 0.257, 0.412], nudge: [0.95, -0.05, 0.12] },
            { name: 'Корень', pos: [0.005, -1.25, 0.334], nudge: [0.15, -0.42, 0.08] }
        ],
        // Верхний первый премоляр. Щёчный бугорок выше и лежит на +X, язычный на −X.
        // Более длинный скат щёчного бугорка уходит на +Z — это дистальная сторона.
        'maxillary_first_premolar.glb': [
            { name: 'Щечный бугорок', pos: [0.32, 1.25, -0.047], nudge: [1.05, 0.35, 0.0] },
            { name: 'Язычный бугорок', pos: [-0.375, 1.108, 0.014], nudge: [-1.05, 0.32, 0.0] },
            { name: 'Медиальная ямка', pos: [-0.037, 0.92, -0.094], nudge: [-0.35, 1.05, -0.15] },
            { name: 'Дистальная ямка', pos: [0.068, 0.95, 0.257], nudge: [1.15, 0.02, 0.15] },
            { name: 'Шейка зуба', pos: [0.557, 0.467, -0.024], nudge: [0.75, -0.15, 0.15] },
            { name: 'Корень', pos: [0.177, -1.25, 0.092], nudge: [0.2, -0.42, 0.1] }
        ]
    };

    const structureTexts = {
        whole: { title: 'Целый зуб', tag: 'Обзор', desc: 'Выберите структуру для изучения.' },
        enamel: { title: 'Эмаль', tag: 'Коронка', desc: 'Самая твердая ткань. Покрывает коронку.' },
        dentin: { title: 'Дентин', tag: 'Твёрдая ткань', desc: 'Твердая ткань под эмалью.' },
        pulp: { title: 'Пульпа', tag: 'Полость зуба', desc: 'Нервы и сосуды внутри зуба.' },
        cementum: { title: 'Цемент', tag: 'Корень', desc: 'Покрывает корень.' },
        root: { title: 'Корень', tag: 'Опорная часть', desc: 'Опорная часть зуба.' }
    };

    function frameCamera() {
        camera.position.copy(CAMERA_HOME);
        controls.target.copy(TARGET_HOME);
        controls.update();
    }

    function resize() {
        const w = container.clientWidth;
        const h = container.clientHeight;
        if (!w || !h) return;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
        labelRenderer.setSize(w, h);
    }

    // Поворот на 180° вокруг X: коронка уходит на +Y, щёчная/язычная стороны (ось X) остаются.
    function orientCrownUp(model, filename) {
        model.rotation.set(0, 0, 0);
        if (crownDownFiles.has(filename)) {
            model.rotation.x = Math.PI;
        }
        model.updateMatrixWorld(true);
    }

    // Сначала модель в сцене, потом Box3. Поворот не сбрасываем: его задаёт orientCrownUp.
    // Масштаб меняет центр, если сдвигать объект до scale: position не масштабируется,
    // поэтому сдвиг = -center * scale, затем ещё раз по уже повёрнутому bbox.
    function fitModel(model) {
        model.position.set(0, 0, 0);
        model.scale.set(1, 1, 1);
        model.updateMatrixWorld(true);

        const box = new THREE.Box3().setFromObject(model);
        const size = box.getSize(new THREE.Vector3());
        const center = box.getCenter(new THREE.Vector3());
        const maxDim = Math.max(size.x, size.y, size.z);
        const scale = maxDim > 0 ? TARGET_SIZE / maxDim : 1;

        model.scale.setScalar(scale);
        model.position.copy(center).multiplyScalar(-scale);
        model.updateMatrixWorld(true);

        const fitted = new THREE.Box3().setFromObject(model);
        const fittedCenter = fitted.getCenter(new THREE.Vector3());
        model.position.sub(fittedCenter);
        model.updateMatrixWorld(true);
    }

    function disposeHierarchy(object) {
        object.traverse((child) => {
            if (child.geometry) child.geometry.dispose();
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
        for (let i = labelsGroup.children.length - 1; i >= 0; i -= 1) {
            const child = labelsGroup.children[i];
            labelsGroup.remove(child);
            if (child.geometry && child.geometry !== dotGeometry) child.geometry.dispose();
        }
    }

    function setLabelsVisible(visible) {
        labelsWanted = visible;
        labelsGroup.visible = visible;
        labelsGroup.traverse((obj) => {
            if (!obj.isCSS2DObject) return;
            obj.visible = visible;
            obj.element.style.display = visible ? '' : 'none';
        });
        document.getElementById('labelsBtn')?.classList.toggle('active', visible);
    }

    function applyClipping(object, enabled) {
        object.traverse((child) => {
            if (!child.isMesh) return;
            const materials = Array.isArray(child.material) ? child.material : [child.material];
            materials.forEach((material) => {
                material.clippingPlanes = enabled ? [clipPlane] : [];
                material.clipShadows = enabled;
                material.needsUpdate = true;
            });
        });
    }

    function styleLabel(div) {
        div.className = 'anatomy-label';
        div.style.color = '#fff';
        div.style.fontFamily = 'sans-serif';
        div.style.fontSize = '12px';
        div.style.background = 'rgba(16, 24, 32, 0.9)';
        div.style.padding = '5px 10px';
        div.style.borderRadius = '4px';
        div.style.border = '1px solid #8ab4f8';
        div.style.pointerEvents = 'none';
        div.style.whiteSpace = 'nowrap';
        div.style.boxShadow = '0 2px 4px rgba(0,0,0,0.5)';
    }

    // pos уже лежит на нужной вершине. Подпись уходит по nudge, а не по лучу
    // из центра зуба: иначе соседние бугорки получают почти один и тот же вынос
    // и линии пересекаются.
    function anchorOnSurface(model, pos, nudge) {
        const desired = new THREE.Vector3(pos[0], pos[1], pos[2]);
        const vertex = new THREE.Vector3();
        let bestDist = Infinity;
        const surface = desired.clone();

        model.traverse((child) => {
            if (!child.isMesh) return;
            const attr = child.geometry.getAttribute('position');
            if (!attr) return;
            const matrix = child.matrixWorld;
            for (let i = 0; i < attr.count; i += 1) {
                vertex.fromBufferAttribute(attr, i).applyMatrix4(matrix);
                const dist = vertex.distanceToSquared(desired);
                if (dist < bestDist) {
                    bestDist = dist;
                    surface.copy(vertex);
                }
            }
        });

        const offset = new THREE.Vector3(nudge[0], nudge[1], nudge[2]);
        if (offset.lengthSq() < 1e-6) offset.set(0, 0.4, 0);
        const label = surface.clone().add(offset);
        const dot = surface.clone().lerp(label, 0.05);

        return { dot, label };
    }

    function createLabelsForTooth(filename, model) {
        clearLabels();
        const data = anatomyData[filename];
        if (!data) return;

        data.forEach((item) => {
            const { dot: dotPos, label: labelPos } = anchorOnSurface(model, item.pos, item.nudge || [0, 0.4, 0]);

            const div = document.createElement('div');
            styleLabel(div);
            div.textContent = item.name;

            const label = new CSS2DObject(div);
            label.position.copy(labelPos);
            labelsGroup.add(label);

            const dot = new THREE.Mesh(dotGeometry, dotMaterial);
            dot.position.copy(dotPos);
            labelsGroup.add(dot);

            const line = new THREE.Line(
                new THREE.BufferGeometry().setFromPoints([dotPos, labelPos]),
                leaderMaterial
            );
            labelsGroup.add(line);
        });

        setLabelsVisible(labelsWanted);
    }

    function removeCurrentModel() {
        if (!currentModel) return;
        toothRoot.remove(currentModel);
        disposeHierarchy(currentModel);
        currentModel = null;
    }

    function loadTooth(filename) {
        if (!filename || filename === currentFile) return;
        const token = ++loadToken;
        currentFile = filename;

        removeCurrentModel();
        clearLabels();

        const loadingEl = document.getElementById('loading');
        if (loadingEl) {
            loadingEl.textContent = 'Загрузка модели…';
            loadingEl.style.display = 'block';
        }

        loader.load('./models/' + filename, (gltf) => {
            if (token !== loadToken) {
                disposeHierarchy(gltf.scene);
                return;
            }

            currentModel = gltf.scene;
            toothRoot.add(currentModel);
            orientCrownUp(currentModel, filename);
            fitModel(currentModel);
            applyClipping(currentModel, sectionOn);
            frameCamera();
            createLabelsForTooth(filename, currentModel);

            if (loadingEl) loadingEl.style.display = 'none';
        }, undefined, (err) => {
            if (token !== loadToken) return;
            console.error('Ошибка загрузки ' + filename, err);
            currentFile = null;
            if (loadingEl) {
                loadingEl.style.display = 'block';
                loadingEl.textContent = 'Ошибка загрузки.';
            }
        });
    }

    function animate() {
        requestAnimationFrame(animate);
        controls.update();
        renderer.render(scene, camera);
        labelRenderer.render(scene, camera);
    }
    animate();

    window.addEventListener('resize', resize);
    if (typeof ResizeObserver !== 'undefined') {
        new ResizeObserver(resize).observe(container);
    }

    document.querySelectorAll('.tooth-btn').forEach((btn) => {
        btn.addEventListener('click', (event) => {
            document.querySelectorAll('.tooth-btn').forEach((item) => item.classList.remove('active'));
            event.currentTarget.classList.add('active');
            loadTooth(event.currentTarget.dataset.file);
        });
    });

    const titleEl = document.getElementById('partTitle');
    const textEl = document.getElementById('partText');
    const tagEl = document.getElementById('partTag');

    document.querySelectorAll('.structure').forEach((btn) => {
        btn.addEventListener('click', (event) => {
            document.querySelectorAll('.structure').forEach((item) => item.classList.remove('selected'));
            event.currentTarget.classList.add('selected');
            const part = event.currentTarget.dataset.part;
            const info = structureTexts[part];
            if (info) {
                if (titleEl) titleEl.textContent = info.title;
                if (textEl) textEl.textContent = info.desc;
                if (tagEl) tagEl.textContent = info.tag;
            }
            setLabelsVisible(part !== 'whole');
        });
    });

    document.getElementById('resetView')?.addEventListener('click', frameCamera);

    document.getElementById('labelsBtn')?.addEventListener('click', () => {
        setLabelsVisible(!labelsWanted);
    });

    const rotateBtn = document.getElementById('rotateBtn');
    const sectionBtn = document.getElementById('sectionBtn');
    sectionBtn?.addEventListener('click', () => {
        sectionOn = !sectionOn;
        sectionBtn.classList.toggle('active', sectionOn);
        rotateBtn?.classList.toggle('active', !sectionOn);
        controls.autoRotate = false;
        if (currentModel) applyClipping(currentModel, sectionOn);
    });
    rotateBtn?.addEventListener('click', () => {
        sectionOn = false;
        controls.autoRotate = false;
        rotateBtn.classList.add('active');
        sectionBtn?.classList.remove('active');
        if (currentModel) applyClipping(currentModel, false);
    });

    setLabelsVisible(false);
    loadTooth('mandibular_first_molar.glb');
}

