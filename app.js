import * as THREE from 'https://unpkg.com/three@0.160.0/build/three.module.js';
import { OrbitControls } from 'https://unpkg.com/three@0.160.0/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'https://unpkg.com/three@0.160.0/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'https://unpkg.com/three@0.160.0/examples/jsm/loaders/DRACOLoader.js';

const container = document.getElementById('canvasHost');
if (!container) {
    console.error("Ошибка: Элемент с id='canvasHost' не найден!");
} else {
    // 1. Сцена
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x101820);

    const camera = new THREE.PerspectiveCamera(45, container.clientWidth / container.clientHeight, 0.1, 1000);
    camera.position.set(0, 0, 5);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.setPixelRatio(window.devicePixelRatio);
    container.appendChild(renderer.domElement);

    // 2. Свет
    scene.add(new THREE.AmbientLight(0xffffff, 1.5));
    const dirLight = new THREE.DirectionalLight(0xffffff, 2);
    dirLight.position.set(5, 5, 5);
    scene.add(dirLight);

    // 3. Управление
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controls.autoRotate = true;
    controls.autoRotateSpeed = 1.0;

    // 4. Загрузчик
    const dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.6/');
    const loader = new GLTFLoader();
    loader.setDRACOLoader(dracoLoader);

    let currentModel = null;
    let currentPart = 'whole';

    // Функция загрузки
    function loadTooth(part) {
        const loadingEl = document.getElementById('loading');
        loadingEl.style.display = 'block';
        loadingEl.textContent = 'Загрузка...';

        // Удаляем старую модель
        if (currentModel) {
            scene.remove(currentModel);
            currentModel = null;
        }

        // В реальном проекте здесь можно менять путь к файлу в зависимости от part
        // Например: './models/molar_' + part + '.glb'
        // Пока грузим один и тот же моляр для всех кнопок
        loader.load('./models/mandibular_first_molar.glb', (gltf) => {
            currentModel = gltf.scene;
            
            // Центрируем
            const box = new THREE.Box3().setFromObject(currentModel);
            const center = box.getCenter(new THREE.Vector3());
            currentModel.position.sub(center);
            
            // Масштабируем
            const size = box.getSize(new THREE.Vector3());
            const maxDim = Math.max(size.x, size.y, size.z);
            const scale = 3 / maxDim;
            currentModel.scale.set(scale, scale, scale);

            // Если выбрана не "целая" часть, можно менять прозрачность или цвет (для демо)
            if (part !== 'whole') {
                currentModel.traverse((child) => {
                    if (child.isMesh) {
                        // Делаем материал полупрозрачным, чтобы имитировать разрез
                        child.material.transparent = true;
                        child.material.opacity = 0.6;
                    }
                });
            }

            scene.add(currentModel);
            loadingEl.style.display = 'none';
            currentPart = part;
        }, undefined, (error) => {
            console.error('Ошибка загрузки:', error);
            loadingEl.textContent = 'Ошибка загрузки.';
        });
    }

    // --- Обработчики кнопок ---
    document.querySelectorAll('.structure').forEach(btn => {
        btn.addEventListener('click', (e) => {
            // Убираем выделение со всех кнопок
            document.querySelectorAll('.structure').forEach(b => b.classList.remove('selected'));
            // Добавляем выделение на нажатую
            e.currentTarget.classList.add('selected');

            const part = e.currentTarget.dataset.part;
            
            // Меняем текст в заголовке
            const titleEl = document.getElementById('partTitle');
            const textEl = document.getElementById('partText');
            
            if (part === 'enamel') {
                titleEl.textContent = 'Эмаль';
                textEl.textContent = 'Самая твердая ткань в организме. Покрывает коронку зуба.';
            } else if (part === 'dentin') {
                titleEl.textContent = 'Дентин';
                textEl.textContent = 'Твердая ткань, составляющая основную массу зуба.';
            } else if (part === 'pulp') {
                titleEl.textContent = 'Пульпа';
                textEl.textContent = 'Рыхлая соединительная ткань, содержащая нервы и сосуды.';
            } else if (part === 'cementum') {
                titleEl.textContent = 'Цемент';
                textEl.textContent = 'Покрывает корень зуба, обеспечивая прикрепление к кости.';
            } else if (part === 'root') {
                titleEl.textContent = 'Корень';
                textEl.textContent = 'Часть зуба, находящаяся в костной ткани челюсти.';
            } else {
                titleEl.textContent = 'Целый зуб';
                textEl.textContent = 'Вращайте модель пальцем или мышью. Выберите анатомическую структуру, чтобы изучить её.';
            }

            // Перезагружаем модель с новым "состоянием"
            loadTooth(part);
        });
    });

    // Кнопка сброса вида
    document.getElementById('resetView').addEventListener('click', () => {
        camera.position.set(0, 0, 5);
        controls.target.set(0, 0, 0);
        controls.update();
    });

    // Загружаем по умолчанию
    loadTooth('whole');

    // Анимация
    function animate() {
        requestAnimationFrame(animate);
        controls.update();
        renderer.render(scene, camera);
    }
    animate();

    // Адаптация
    window.addEventListener('resize', () => {
        camera.aspect = container.clientWidth / container.clientHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(container.clientWidth, container.clientHeight);
    });
}
