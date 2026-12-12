import * as THREE from 'https://unpkg.com/three@0.160.0/build/three.module.js';
import { OrbitControls } from 'https://unpkg.com/three@0.160.0/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'https://unpkg.com/three@0.160.0/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'https://unpkg.com/three@0.160.0/examples/jsm/loaders/DRACOLoader.js';

const container = document.getElementById('canvasHost');
if (!container) {
    console.error("Нет canvasHost!");
} else {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x101820);

    // Камера
    const camera = new THREE.PerspectiveCamera(45, container.clientWidth / container.clientHeight, 0.1, 1000);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.appendChild(renderer.domElement);

    // Свет
    scene.add(new THREE.AmbientLight(0xffffff, 1.2));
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
    controls.minDistance = 0.5;
    controls.maxDistance = 50;

    // Загрузчик
    const dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.6/');
    const loader = new GLTFLoader();
    loader.setDRACOLoader(dracoLoader);

    let currentModel = null;

    // Функция загрузки
    function loadTooth(filename) {
        if (currentModel) {
            scene.remove(currentModel);
            currentModel = null;
        }

        const loadingEl = document.getElementById('loading');
        if (loadingEl) loadingEl.style.display = 'block';

        loader.load('./models/' + filename, (gltf) => {
            currentModel = gltf.scene;

            // 1. Добавляем в сцену, чтобы посчитать рамку
            scene.add(currentModel);

            // 2. Считаем рамку (bounding box)
            const box = new THREE.Box3().setFromObject(currentModel);
            const center = box.getCenter(new THREE.Vector3());
            const size = box.getSize(new THREE.Vector3());

            // 3. ФИЗИЧЕСКИ ПЕРЕМЕЩАЕМ МОДЕЛЬ В ЦЕНТР (0,0,0)
            // Вычитаем центр из позиции модели
            currentModel.position.sub(center);

            // 4. Масштабируем модель (подгоняем под размер, чтобы камера не была слишком далеко)
            const maxDim = Math.max(size.x, size.y, size.z);
            const scale = 3 / maxDim;
            currentModel.scale.set(scale, scale, scale);

            // 5. СБРАСЫВАЕМ КАМЕРУ В ИЗВЕСТНУЮ ПОЗИЦИЮ
            // Так как модель теперь ровно в (0,0,0), мы точно знаем, куда смотреть
            const fov = camera.fov * (Math.PI / 180);
            const distance = (3 / (2 * Math.tan(fov / 2))) * 1.5; // 1.5 — запас
            
            camera.position.set(0, 0, distance);
            controls.target.set(0, 0, 0);
            controls.update();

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
    }
    animate();

    // Адаптация под размер экрана
    window.addEventListener('resize', () => {
        camera.aspect = container.clientWidth / container.clientHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(container.clientWidth, container.clientHeight);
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

        // 2. Кнопки структур (текст)
        const titleEl = document.getElementById('partTitle');
        const textEl = document.getElementById('partText');

        document.querySelectorAll('.structure').forEach(btn => {
            btn.addEventListener('click', (e) => {
                document.querySelectorAll('.structure').forEach(b => b.classList.remove('selected'));
                e.currentTarget.classList.add('selected');
                const part = e.currentTarget.dataset.part;

                if (!titleEl || !textEl) return;

                if (part === 'enamel') {
                    titleEl.textContent = 'Эмаль';
                    textEl.textContent = 'Самая твердая ткань. Покрывает коронку.';
                } else if (part === 'dentin') {
                    titleEl.textContent = 'Дентин';
                    textEl.textContent = 'Твердая ткань под эмалью.';
                } else if (part === 'pulp') {
                    titleEl.textContent = 'Пульпа';
                    textEl.textContent = 'Нервы и сосуды внутри зуба.';
                } else if (part === 'cementum') {
                    titleEl.textContent = 'Цемент';
                    textEl.textContent = 'Покрывает корень.';
                } else if (part === 'root') {
                    titleEl.textContent = 'Корень';
                    textEl.textContent = 'Опорная часть зуба.';
                } else {
                    titleEl.textContent = 'Целый зуб';
                    textEl.textContent = 'Выберите структуру для изучения.';
                }
            });
        });

        // 3. Кнопка сброса
        const resetBtn = document.getElementById('resetView');
        if (resetBtn) {
            resetBtn.addEventListener('click', () => {
                if (currentModel) {
                    const fov = camera.fov * (Math.PI / 180);
                    const distance = (3 / (2 * Math.tan(fov / 2))) * 1.5;
                    camera.position.set(0, 0, distance);
                    controls.target.set(0, 0, 0);
                    controls.update();
                }
            });
        }
    });
}
