import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';
import { OrbitControls } from 'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/controls/OrbitControls.js';

const host = document.querySelector('#canvasHost');
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(35, host.clientWidth/host.clientHeight, .1, 100);
camera.position.set(4.5, 3.2, 7.5);
const renderer = new THREE.WebGLRenderer({antialias:true, alpha:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,2));
renderer.setSize(host.clientWidth,host.clientHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
host.appendChild(renderer.domElement);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true; controls.dampingFactor=.06; controls.minDistance=3.5; controls.maxDistance=13;
controls.target.set(0,.15,0);

scene.add(new THREE.HemisphereLight(0xeaf5ff,0x55453a,2.1));
const key = new THREE.DirectionalLight(0xffefd9,3.0); key.position.set(4,7,5); scene.add(key);
const fill = new THREE.DirectionalLight(0x9dc8e5,1.3); fill.position.set(-5,2,-4); scene.add(fill);
const rim = new THREE.PointLight(0xffffff,35,18); rim.position.set(0,4,-3); scene.add(rim);

const tooth = new THREE.Group(); scene.add(tooth);
const mats = {
 enamel:new THREE.MeshPhysicalMaterial({color:0xf4ead5,roughness:.22,clearcoat:.65,clearcoatRoughness:.18}),
 dentin:new THREE.MeshStandardMaterial({color:0xd9a45f,roughness:.55}),
 pulp:new THREE.MeshStandardMaterial({color:0xc95756,roughness:.48,side:THREE.DoubleSide}),
 cementum:new THREE.MeshStandardMaterial({color:0xb9a98b,roughness:.7}),
 root:new THREE.MeshPhysicalMaterial({color:0xe6d6b8,roughness:.38,clearcoat:.18}),
 hidden:new THREE.MeshStandardMaterial({color:0x9baeb4,transparent:true,opacity:.08,roughness:.8})
};
const parts={};
function addMesh(name,geo,mat,parent=tooth){const m=new THREE.Mesh(geo,mat);m.name=name;m.castShadow=true;m.receiveShadow=true;parent.add(m);parts[name]=m;return m;}
function ellipsoid(name,pos,scale,mat,parent=tooth,seg=48){
 const g=new THREE.SphereGeometry(1,seg,seg);const m=addMesh(name,g,mat,parent);m.position.set(...pos);m.scale.set(...scale);return m;
}
// Broad, slightly asymmetric molar crown, modeled from overlapping anatomical lobes.
const crown = new THREE.Group(); tooth.add(crown);
ellipsoid('crown_core',[0,.72,0],[.88,.63,.78],mats.enamel,crown);
ellipsoid('mesiobuccal_cusp',[-.39,1.02,.34],[.39,.38,.34],mats.enamel,crown);
ellipsoid('distobuccal_cusp',[.39,1.00,.34],[.36,.35,.32],mats.enamel,crown);
ellipsoid('mesiolingual_cusp',[-.37,1.02,-.34],[.38,.36,.34],mats.enamel,crown);
ellipsoid('distolingual_cusp',[.38,.98,-.34],[.34,.32,.32],mats.enamel,crown);
// Root cones are tapered lathe meshes with a slight distal curve.
function makeRoot(name,x,z,lean=0){
 const points=[new THREE.Vector2(.29,0),new THREE.Vector2(.27,-.28),new THREE.Vector2(.22,-.72),new THREE.Vector2(.14,-1.2),new THREE.Vector2(.075,-1.58),new THREE.Vector2(.012,-1.82)];
 const geo=new THREE.LatheGeometry(points,40);
 const mesh=addMesh(name,geo,mats.root);mesh.position.set(x,.22,z);mesh.rotation.z=lean;mesh.rotation.x=(z<0?-.06:.06);return mesh;
}
makeRoot('mesiobuccal_root',-.39,.31,-.10);
makeRoot('distobuccal_root',.39,.31,.08);
makeRoot('palatal_root',0,-.34,.02);
// Internal structures as nested translucent anatomical volumes, exposed by section mode.
ellipsoid('dentin_volume',[0,.70,0],[.73,.51,.64],mats.dentin);
const pulpChamber=ellipsoid('pulp_chamber',[0,.65,0],[.36,.30,.34],mats.pulp);
function canal(x,z,lean=0){const p=ellipsoid('root_canal',[x,-.30,z],[.075,.78,.075],mats.pulp);p.rotation.z=lean;return p;}
canal(-.39,.31,-.10);canal(.39,.31,.08);canal(0,-.34,.02);
// Cementum is a thin visual sleeve over root surfaces.
const cementGroup=new THREE.Group();tooth.add(cementGroup);
for(const [x,z] of [[-.39,.31],[.39,.31],[0,-.34]]){
 const sleeve=ellipsoid('cementum_layer',[x,-.55,z],[.305,.88,.305],mats.cementum,cementGroup);
 sleeve.scale.x=.29; sleeve.scale.z=.29;
}
// Fine cervical line ring.
const ringGeo=new THREE.TorusGeometry(.68,.018,10,80);
const ring=addMesh('cervical_margin',ringGeo,new THREE.MeshStandardMaterial({color:0xc8b99c,roughness:.4}));
ring.rotation.x=Math.PI/2;ring.position.y=.24;ring.scale.set(1,.86,1);

// Initial visibility: exterior only.
function setMode(part='whole'){
 const section=part!=='whole';
 crown.visible = !section || part==='enamel';
 parts.dentin_volume.visible = section && (part==='dentin'||part==='pulp');
 parts.pulp_chamber.visible = section && part==='pulp';
 parts.root_canal.visible = section && part==='pulp';
 cementGroup.visible = section && part==='cementum';
 for(const n of ['mesiobuccal_root','distobuccal_root','palatal_root']) parts[n].visible = !section || part==='root'||part==='cementum'||part==='pulp';
 ring.visible = !section;
 // In cutaway mode show a semi-transparent outer shell to preserve orientation.
 if(section && part!=='enamel') {
   crown.traverse(o=>{if(o.isMesh){o.material=mats.hidden;}});
 } else {
   crown.traverse(o=>{if(o.isMesh){o.material=mats.enamel;}});
 }
 document.querySelectorAll('.structure').forEach(b=>b.classList.toggle('selected',b.dataset.part===part));
 const data={
  whole:['Целый зуб','Обзор','Коронка расположена над десной, корень закрепляет зуб в альвеоле. Модель представляет учебную морфологию многокорневого моляра.'],
  enamel:['Эмаль','Твёрдая ткань','Наружная высокоминерализованная ткань коронки. Защищает зуб от механических, химических и температурных воздействий.'],
  dentin:['Дентин','Твёрдая ткань','Основная масса зуба. Пронизан дентинными канальцами и окружает полость зуба.'],
  pulp:['Пульпа','Мягкая ткань','Содержит сосуды, нервы и соединительную ткань. Пульпарная камера продолжается в корневые каналы.'],
  cementum:['Цемент','Ткань корня','Покрывает поверхность корня и участвует в прикреплении волокон периодонта.'],
  root:['Корень','Опора зуба','Корни многокорневого моляра обеспечивают фиксацию зуба. Число и конфигурация корней вариабельны.']
 }[part];
 document.querySelector('#partTitle').textContent=data[0];
 document.querySelector('#partTag').textContent=data[1];
 document.querySelector('#partText').textContent=data[2];
}
document.querySelectorAll('.structure').forEach(b=>b.addEventListener('click',()=>setMode(b.dataset.part)));
let rotating=true;
document.querySelector('#rotateBtn').addEventListener('click',e=>{rotating=!rotating;controls.autoRotate=rotating;e.currentTarget.classList.toggle('active',rotating)});
controls.autoRotate=true;controls.autoRotateSpeed=1.1;
document.querySelector('#sectionBtn').addEventListener('click',()=>setMode(document.querySelector('#partTitle').textContent==='Целый зуб'?'pulp':'whole'));
document.querySelector('#labelsBtn').addEventListener('click',e=>{e.currentTarget.classList.toggle('active');document.querySelector('.viewer-label').style.opacity=e.currentTarget.classList.contains('active')?'1':'0'});
document.querySelector('#resetView').addEventListener('click',()=>{camera.position.set(4.5,3.2,7.5);controls.target.set(0,.15,0);controls.update();setMode('whole')});
function resize(){const w=host.clientWidth,h=host.clientHeight;camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h)}
new ResizeObserver(resize).observe(host);
function animate(){requestAnimationFrame(animate);controls.update();renderer.render(scene,camera)} animate();
