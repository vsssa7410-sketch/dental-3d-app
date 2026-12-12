import * as THREE from 'https://unpkg.com/three@0.160.0/build/three.module.js';
import { OrbitControls } from 'https://unpkg.com/three@0.160.0/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'https://unpkg.com/three@0.160.0/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'https://unpkg.com/three@0.160.0/examples/jsm/loaders/DRACOLoader.js';

// 1. Настройка 3D
const container = document.getElementById('canvasHost');
if (!container) {
    console.error("Нет canvasHost!");
} else {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x101820);

    // Камера: немного отодвинули, чтобы модель влезала целиком
    const camera = new THREE.PerspectiveCamera(45, container.clientWidth / container.clientHeight, 0.1, 1000);
    camera.position.set(0, 0, 8); // Отодвинули камеру назад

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
    controls.autoRotate = true;
    controls.autoRotateSpeed = 1.0;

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
        if(loadingEl) loadingEl.style.display = 'block';

        loader.load('./models/' + filename, (gltf) => {
            currentModel = gltf.scene;
            
            // 1. Центрируем модель
            const box = new THREE.Box3().setFromObject(currentModel);
            const center = box.getCenter(new THREE.Vector3());
            currentModel.position.sub(center);
            
            // 2. Масштабируем (подгоняем под размер камеры)
            const size = box.getSize(new THREE.Vector3());
            const maxDim = Math.max(size.x, size.y, size.z);
            const scale = 3 / maxDim; 
            currentModel.scale.set(scale, scale, scale);

            scene.add(currentModel);
            if(loadingEl) loadingEl.style.display = 'none';
            
            // 3. Сбрасываем камеру, чтобы она смотрела на центр
            controls.target.set(0, 0, 0);
            camera.position.set(0, 0, 8);
            controls.update();
            
        }, undefined, (err) => {
            console.error("Ошибка загрузки " + filename, err);
            if(loadingEl) loadingEl.textContent = 'Ошибка загрузки.';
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
                camera.position.set(0, 0, 8);
                controls.target.set(0, 0, 0);
                controls.update();
            });
        }
    });
}
