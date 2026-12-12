import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// 1. Настройка сцены
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xf0f4f8); // Светлый фон

// 2. Настройка камеры
const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.set(0, 0, 5);

// 3. Настройка рендерера
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(window.devicePixelRatio);
document.getElementById('canvas-container').appendChild(renderer.domElement);

// 4. Освещение
const ambientLight = new THREE.AmbientLight(0xffffff, 1.5); // Мягкий свет
scene.add(ambientLight);

const directionalLight = new THREE.DirectionalLight(0xffffff, 2);
directionalLight.position.set(5, 5, 5);
scene.add(directionalLight);

const backLight = new THREE.DirectionalLight(0xffffff, 1);
backLight.position.set(-5, -5, -5);
scene.add(backLight);

// 5. Управление камерой
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.05;
controls.autoRotate = true; // Автоматическое вращение
controls.autoRotateSpeed = 1.0;

// 6. Загрузчик моделей
const loader = new GLTFLoader();
let currentModel = null;

window.loadModel = function(path, name) {
    const loadingEl = document.getElementById('loading');
    loadingEl.style.display = 'block';
    loadingEl.textContent = `Загрузка: ${name}...`;

    // Удаляем старую модель
    if (currentModel) {
        scene.remove(currentModel);
        currentModel = null;
    }

    loader.load(path, (gltf) => {
        currentModel = gltf.scene;
        
        // Центрируем и масштабируем модель
        const box = new THREE.Box3().setFromObject(currentModel);
        const center = box.getCenter(new THREE.Vector3());
        const size = box.getSize(new THREE.Vector3());
        
        currentModel.position.sub(center); // Центрируем
        
        const maxDim = Math.max(size.x, size.y, size.z);
        const scale = 3 / maxDim; // Подгоняем размер
        currentModel.scale.set(scale, scale, scale);

        scene.add(currentModel);
        loadingEl.style.display = 'none';
        
        // Сбрасываем камеру
        controls.target.set(0, 0, 0);
        camera.position.set(0, 0, 5);
        controls.update();
        
    }, undefined, (error) => {
        console.error('Ошибка загрузки:', error);
        loadingEl.textContent = 'Ошибка загрузки. Проверьте консоль.';
    });
};

// Загружаем моляр по умолчанию
loadModel('models/mandibular_first_molar.glb', 'Моляр');

// 7. Анимация
function animate() {
    requestAnimationFrame(animate);
    controls.update();
    renderer.render(scene, camera);
}
animate();

// 8. Адаптация под размер окна
window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
});
