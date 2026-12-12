import * as THREE from 'https://unpkg.com/three@0.160.0/build/three.module.js';
import { OrbitControls } from 'https://unpkg.com/three@0.160.0/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'https://unpkg.com/three@0.160.0/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'https://unpkg.com/three@0.160.0/examples/jsm/loaders/DRACOLoader.js';
import { CSS2DRenderer, CSS2DObject } from 'https://unpkg.com/three@0.160.0/examples/jsm/renderers/CSS2DRenderer.js';

const container = document.getElementById('canvasHost');
if (!container) {
    console.error("Нет canvasHost!");
} else {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x101820);

    const camera = new THREE.PerspectiveCamera(45, container.clientWidth / container.clientHeight, 0.1, 1000);

    // WebGL рендерер
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.appendChild(renderer.domElement);

    // CSS2D рендерер для текста
    const labelRenderer = new CSS2DRenderer();
    labelRenderer.setSize(container.clientWidth, container.clientHeight);
    labelRenderer.domElement.style.position = 'absolute';
    labelRenderer.domElement.style.top = '0';
    labelRenderer.domElement.style.pointerEvents = 'none';
    container.appendChild(labelRenderer.domElement);

    // Свет
    scene.add(new THREE.AmbientLight(0xffffff, 1.5));
    const dirLight = new THREE.DirectionalLight(0xffffff, 2.5);
    dirLight.position.set(5, 10, 7);
    scene.add(dirLight);
    const fillLight = new THREE.DirectionalLight(0xffffff, 1);
    fillLight.position.set(-5, 0, 5);
    scene.add(fillLight);

    // Управление
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.autoRotate = false;

    // Загрузчик
    const dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.6/');
    const loader = new GLTFLoader();
    loader.setDRACOLoader(dracoLoader);

    let currentModel = null;
    let labelsGroup = new THREE.Group();
    scene.add(labelsGroup);

    // === СЛОВАРЬ АНАТОМИЧЕСКИХ СТРУКТУР ===
    // Координаты [x, y, z] подобраны так, чтобы подписи были вплотную к коронке (y от 0 до 1.5)
    const anatomyData = {
        'mandibular_first_molar.glb': [
            { name: 'Медиальный щечный бугорок', pos: [0.8, 1.2, 0.8] },
            { name: 'Дистальный щечный бугорок', pos: [0.5, 1.0, 1.2] },
            { name: 'Медиальный язычный бугорок', pos: [-0.8, 1.2, 0.8] },
            { name: 'Дистальный язычный бугорок', pos: [-0.5, 1.0, 1.2] },
            { name: 'Эмалево-цементная граница', pos: [0, 0.2, 1.2] },
            { name: 'Шейка зуба', pos: [0, -0.3, 1.2] },
            { name: 'Корень', pos: [0, -1.8, 0] }
        ],
        'mandibular_left_central_incisor.glb': [
            { name: 'Режущий край', pos: [0, 1.5, 0] },
            { name: 'Медиальный угол', pos: [-0.8, 1.0, 0.5] },
            { name: 'Дистальный угол', pos: [0.8, 1.0, 0.5] },
            { name: 'Язычная ямка', pos: [0, 0.5, -1.0] },
            { name: 'Шейка зуба', pos: [0, -0.3, 0.8] },
            { name: 'Корень', pos: [0, -1.8, 0] }
        ],
        'maxillary_canine.glb': [
            { name: 'Режущий бугорок', pos: [0, 1.8, 0] },
            { name: 'Медиальный гребень', pos: [-0.8, 1.0, 0.5] },
            { name: 'Дистальный гребень', pos: [0.8, 1.0, 0.5] },
            { name: 'Язычный бугорок', pos: [0, 0.5, -1.0] },
            { name: 'Шейка зуба', pos: [0, -0.3, 0.8] },
            { name: 'Корень', pos: [0, -1.8, 0] }
        ],
        'maxillary_first_premolar.glb': [
            { name: 'Щечный бугорок', pos: [1.0, 1.2, 0.5] },
            { name: 'Язычный бугорок', pos: [-1.0, 1.2, 0.5] },
            { name: 'Медиальная ямка', pos: [0, 1.5, 0] },
            { name: 'Дистальная ямка', pos: [0, 0.8, 1.0] },
            { name: 'Шейка зуба', pos: [0, -0.3, 0.8] },
            { name: 'Корень', pos: [0, -1.8, 0] }
        ]
    };

    // Функция создания подписей для конкретного зуба
    function createLabelsForTooth(filename) {
        // Очищаем старые подписи
        while(labelsGroup.children.length > 0){ 
            labelsGroup.remove(labelsGroup.children[0]); 
        }

        const data = anatomyData[filename];
        if (!data) return;

        data.forEach(item => {
            const div = document.createElement('div');
            div.className = 'anatomy-label';
            div.textContent = item.name;
            div.style.color = '#fff';
            div.style.fontFamily = 'sans-serif';
            div.style.fontSize = '12px'; // Чуть увеличил шрифт
            div.style.background = 'rgba(16, 24, 32, 0.9)';
            div.style.padding = '5px 10px';
            div.style.borderRadius = '4px';
            div.style.border = '1px solid #8ab4f8';
            div.style.pointerEvents = 'none';
            div.style.whiteSpace = 'nowrap';
            div.style.boxShadow = '0 2px 4px rgba(0,0,0,0.5)';
            
            const label = new CSS2DObject(div);
            // Устанавливаем позицию из словаря
            label.position.set(item.pos[0], item.pos[1], item.pos[2]);
            
            // Добавляем тонкую линию от подписи к точке на зубе (визуально связывает)
            // Для простоты мы просто рисуем маленькую точку (сферу) в месте крепления подписи
            const dotGeo = new THREE.SphereGeometry(0.05);
            const dotMat = new THREE.MeshBasicMaterial({ color: 0x8ab4f8 });
            const dot = new THREE.Mesh(dotGeo, dotMat);
            dot.position.copy(label.position);
            labelsGroup.add(dot);

            labelsGroup.add(label);
        });

        labelsGroup.visible = false; // Скрываем по умолчанию
    }

    // Функция загрузки модели
    function loadTooth(filename) {
        if (currentModel) {
            scene.remove(currentModel);
            currentModel = null;
        }

        const loadingEl = document.getElementById('loading');
        if (loadingEl) loadingEl.style.display = 'block';

        loader.load('./models/' + filename, (gltf) => {
            currentModel = gltf.scene;

            // Добавляем модель в сцену
            scene.add(currentModel);

            // 1. Центрируем модель
            const box = new THREE.Box3().setFromObject(currentModel);
            const center = box.getCenter(new THREE.Vector3());
            currentModel.position.sub(center);

            // 2. Масштабируем
            const size = box.getSize(new THREE.Vector3());
            const maxDim = Math.max(size.x, size.y, size.z);
            const scale = 2.5 / maxDim; // Немного уменьшил, чтобы был запас для подписей
            currentModel.scale.set(scale, scale, scale);

            // 3. Ставим камеру БЛИЖЕ (зуб будет крупнее)
            // Дистанция 6 вместо 8, и немного поднимаем камеру
            camera.position.set(0, 2, 6);
            controls.target.set(0, 0.5, 0); // Смотрим чуть выше центра (на коронку)
            controls.update();

            // 4. Создаем подписи
            createLabelsForTooth(filename);
            
            // Масштабируем группу подписей так же, как модель
            labelsGroup.scale.set(scale, scale, scale);
            currentModel.add(labelsGroup);
            labelsGroup.position.set(0, 0, 0);

            if (loadingEl) loadingEl.style.display = 'none';

        }, undefined, (err) => {
            console.error("Ошибка загрузки " + filename, err);
            if (loadingEl) loadingEl.textContent = 'Ошибка загрузки.';
        });
    }

    // Загружаем моляр
    loadTooth('mandibular_first_molar.glb');

    // Анимация
    function animate() {
        requestAnimationFrame(animate);
        controls.update();
        renderer.render(scene, camera);
        labelRenderer.render(scene, camera);
    }
    animate();

    // Адаптация под размер
    window.addEventListener('resize', () => {
        camera.aspect = container.clientWidth / container.clientHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(container.clientWidth, container.clientHeight);
        labelRenderer.setSize(container.clientWidth, container.clientHeight);
    });

    // --- ОБРАБОТКА КНОПОК ---
    window.addEventListener('load', () => {
        // 1. Кнопки выбора зубов
        document.querySelectorAll('.tooth-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                document.querySelectorAll('.tooth-btn').forEach(b => b.classList.remove('active'));
                e.currentTarget.classList.add('active');
                const file = e.currentTarget.dataset.file;
                loadTooth(file);
            });
        });

        // 2. Кнопки структур
        const titleEl = document.getElementById('partTitle');
        const textEl = document.getElementById('partText');

        document.querySelectorAll('.structure').forEach(btn => {
            btn.addEventListener('click', (e) => {
                document.querySelectorAll('.structure').forEach(b => b.classList.remove('selected'));
                e.currentTarget.classList.add('selected');
                const part = e.currentTarget.dataset.part;

                if (titleEl && textEl) {
                    const texts = {
                        'whole': { title: 'Целый зуб', desc: 'Выберите структуру для изучения.' },
                        'enamel': { title: 'Эмаль', desc: 'Самая твердая ткань. Покрывает коронку.' },
                        'dentin': { title: 'Дентин', desc: 'Твердая ткань под эмалью.' },
                        'pulp': { title: 'Пульпа', desc: 'Нервы и сосуды внутри зуба.' },
                        'cementum': { title: 'Цемент', desc: 'Покрывает корень.' },
                        'root': { title: 'Корень', desc: 'Опорная часть зуба.' }
                    };
                    if (texts[part]) {
                        titleEl.textContent = texts[part].title;
                        textEl.textContent = texts[part].desc;
                    }
                }

                // Показ подписей
                if (labelsGroup) {
                    if (part === 'whole') {
                        labelsGroup.visible = false;
                    } else {
                        labelsGroup.visible = true;
                        // Показываем все подписи (для простоты), можно фильтровать по part
                        labelsGroup.children.forEach(child => {
                            child.visible = true;
                        });
                    }
                }
            });
        });

        // 3. Кнопка сброса
        const resetBtn = document.getElementById('resetView');
        if (resetBtn) {
            resetBtn.addEventListener('click', () => {
                camera.position.set(0, 2, 6);
                controls.target.set(0, 0.5, 0);
                controls.update();
            });
        }
    });
}
