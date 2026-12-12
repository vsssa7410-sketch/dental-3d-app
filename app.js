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
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2)); // Ограничиваем пиксельрейт для производительности
    container.appendChild(renderer.domElement);

    // Освещение (сделаем его более объемным)
    scene.add(new THREE.AmbientLight(0xffffff, 1.2));
    const dirLight = new THREE.DirectionalLight(0xffffff, 2.5);
    dirLight.position.set(5, 10, 7);
    scene.add(dirLight);
    
    const fillLight = new THREE.DirectionalLight(0xffffff, 1);
    fillLight.position.set(-5, 0, 5);
    scene.add(fillLight);

    // Управление
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;      // Плавное торможение
    controls.dampingFactor = 0.08;      // Сила торможения
    controls.autoRotate = false;        // Отключаем автоматическое вращение
    controls.enableZoom = true;         // Разрешаем зум
    controls.zoomSpeed = 1.0;           // Скорость зума
    controls.minDistance = 1;           // Минимальное приближение
    controls.maxDistance = 50;          // Максимальное отдаление

    // Загрузчик
    const dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.6/');
    const loader = new GLTFLoader();
    loader.setDRACOLoader(dracoLoader);

    let currentModel = null;

    // Универсальная функция для настройки камеры под объект
    function fitCameraToObject(object) {
        if (!object) return;

        // Вычисляем bounding box (рамку) объекта
        const box = new THREE.Box3().setFromObject(object);
        
        // Получаем размеры и центр
        const size = box.getSize(new THREE.Vector3());
        const center = box.getCenter(new THREE.Vector3());

        // Вычисляем максимальный размер (по какой оси объект самый длинный)
        const maxDim = Math.max(size.x, size.y, size.z);
        
        // Вычисляем FOV камеры в радианах
        const fov = camera.fov * (Math.PI / 180);
        
        // Вычисляем расстояние, необходимое для того, чтобы объект влез по высоте
        let distance = maxDim / (2 * Math.tan(fov / 2));
        
        // Учитываем аспект экрана (чтобы на широких экранах объект не обрезался)
        const fitWidth = distance / camera.aspect;
        distance = Math.max(distance, fitWidth);

        // Добавляем отступ (1.4 = 40% запаса вокруг объекта)
        distance *= 1.4; 

        // Ставим камеру на ось Z относительно центра объекта
        camera.position.set(center.x, center.y, center.z + distance);
        
        // Направляем камеру точно в центр объекта
        controls.target.copy(center);
        
        // Обновляем контроллеры
        controls.update();
    }

    // Функция загрузки модели
    function loadTooth(filename) {
        // Удаляем старую модель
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

            // ВАЖНО: Мы больше не двигаем модель. 
            // Мы просто говорим камере смотреть туда, где она находится.
            fitCameraToObject(currentModel);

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
        controls.update(); // Обязательно для damping
        renderer.render(scene, camera);
    }
    animate();

    // Адаптация под размер экрана
    window.addEventListener('resize', () => {
        camera.aspect = container.clientWidth / container.clientHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(container.clientWidth, container.clientHeight);
        
        // При ресайзе подгоняем камеру заново, чтобы модель не обрезалась
        if (currentModel) fitCameraToObject(currentModel);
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

        // 3. Кнопка сброса (возвращает камеру в идеальное положение)
        const resetBtn = document.getElementById('resetView');
        if (resetBtn) {
            resetBtn.addEventListener('click', () => {
                if (currentModel) {
                    fitCameraToObject(currentModel);
                }
            });
        }
    });
}
