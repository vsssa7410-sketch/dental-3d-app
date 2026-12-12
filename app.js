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

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.setPixelRatio(window.devicePixelRatio);
    container.appendChild(renderer.domElement);

    // Свет
    scene.add(new THREE.AmbientLight(0xffffff, 1.5));
    const dirLight = new THREE.DirectionalLight(0xffffff, 2);
    dirLight.position.set(5, 5, 5);
    scene.add(dirLight);

    // Управление
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controls.autoRotate = false; // Отключаем автовращение

    // Загрузчик
    const dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.6/');
    const loader = new GLTFLoader();
    loader.setDRACOLoader(dracoLoader);

    let currentModel = null;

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

            // 1. Добавляем модель в сцену
            scene.add(currentModel);

            // 2. Вычисляем bounding box уже в сцене
            const box = new THREE.Box3().setFromObject(currentModel);
            const center = box.getCenter(new THREE.Vector3());
            const size = box.getSize(new THREE.Vector3());

            // 3. Центрируем модель (сдвигаем к 0,0,0)
            currentModel.position.sub(center);

            // 4. Масштабируем модель
            const maxDim = Math.max(size.x, size.y, size.z);
            const scale = 3 / maxDim;
            currentModel.scale.set(scale, scale, scale);

            // 5. Подгоняем камеру под новый bounding box (уже с учётом смещения и масштаба)
            // Пересчитываем box после трансформаций
            const newBox = new THREE.Box3().setFromObject(currentModel);
            const newSize = newBox.getSize(new THREE.Vector3());
            const newCenter = newBox.getCenter(new THREE.Vector3());

            const newMaxDim = Math.max(newSize.x, newSize.y, newSize.z);
            const fov = camera.fov * (Math.PI / 180);
            const fitHeightDistance = newMaxDim / (2 * Math.atan(fov / 2));
            const fitWidthDistance = fitHeightDistance / camera.aspect;
            const distance = 1.5 * Math.max(fitHeightDistance, fitWidthDistance); // 1.5 — запас

            // Ставим камеру на ось Z относительно центра
            camera.position.set(newCenter.x, newCenter.y, newCenter.z + distance);
            controls.target.copy(newCenter);
            controls.update();

            if (loadingEl) loadingEl.style.display = 'none';

        }, undefined, (err) => {
            console.error("Ошибка загрузки " + filename, err);
            if (loadingEl) loadingEl.textContent = 'Ошибка загрузки.';
        });
    }

    // Загружаем моляр по умолчанию
    loadTooth('mandibular_first_molar.glb');

    // Анимация
    function animate() {
        requestAnimationFrame(animate);
        controls.update();
        renderer.render(scene, camera);
    }
    animate();

    // Адаптация под размер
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
                    // Сбрасываем камеру на текущую модель
                    const box = new THREE.Box3().setFromObject(currentModel);
                    const size = box.getSize(new THREE.Vector3());
                    const center = box.getCenter(new THREE.Vector3());
                    const maxDim = Math.max(size.x, size.y, size.z);
                    const fov = camera.fov * (Math.PI / 180);
                    const fitHeightDistance = maxDim / (2 * Math.atan(fov / 2));
                    const fitWidthDistance = fitHeightDistance / camera.aspect;
                    const distance = 1.5 * Math.max(fitHeightDistance, fitWidthDistance);

                    camera.position.set(center.x, center.y, center.z + distance);
                    controls.target.copy(center);
                    controls.update();
                } else {
                    camera.position.set(0, 0, 8);
                    controls.target.set(0, 0, 0);
                    controls.update();
                }
            });
        }
    });
}
