import { initTelegram } from './telegram.js?v=20261227b';
import {
    MODULES, TISSUES, PATHOLOGY, PREP_STEPS, MARGIN_TYPES, OCCLUSION, RADIOLOGY, PRIMARY_ROWS,
    describeLandmark, fdiInfo, permanentRows, primaryRows, curriculumAnswer, searchCards
} from './content.js?v=20261214e';
import { loadProgress, saveProgress, markModule, markTooth, markStructure, recordExam, weakTopics } from './progress.js?v=20261227b';
import { buildPool, createSession, currentQuestion, answerQuestion, nextQuestion, gradeExam, readingSession, readingPool, dossierQuestion, marginQuestion } from './exam.js?v=20261216h';
import { icon } from './js/icons.js';
import { ring, timerRing } from './js/ui.js';
import { SYSTEMS, systemById } from './js/systems.js?v=20261216e';
import { CYCLES } from './js/cycles.js?v=20261216e';
import {
    STRUCTURE_FIELDS, TOOTH_FIELDS, loadEdits, saveEdits, countEdits, applyEdits, patchFromDraft, writeEntry, downloadManifest
} from './js/admin.js?v=20261216f';
import { askTutor, setGeminiKey, setTutorConsent, tutorNote, tutorStatus } from './js/tutor.js?v=20261216d';
import { createPlate } from './js/plate.js?v=20261216j';
import { atlasCarousel, bindAtlasMotion } from './js/atlas-motion.js?v=20261227a';
import { bindInkHome } from './js/ink-figure.js?v=ink-1';
import { inkHome, systemsDeck, systemArt, progressInk, bindSystemSwipe } from './js/ink-ui.js?v=ink-1';
let inkHomeBinding=null, inkSystemIndex=Math.max(0,SYSTEMS.findIndex(item=>item.id==='skeletal')), inkCardIndex=0, inkReturn='', inkPart='';


const panel = document.getElementById('panel');
const viewerEl = document.getElementById('viewer');
const toolsEl = document.getElementById('tools');
const loadingEl = document.getElementById('loading');
const captionEl = document.getElementById('caption');
const titleEl = document.getElementById('title');
const eyebrowEl = document.getElementById('eyebrow');
const backBtn = document.getElementById('backBtn');
const plateHost = document.getElementById('plateHost');
const STUDY_LINE = 'Атлас разбирает учебный пример и не ставит диагноз.';
const DOSSIER_STAGES = [
    { id: 'spot', title: 'Пятно в эмали', tissue: 'Эмаль', lesion: 'caries-initial', stage: 1 },
    { id: 'dentin', title: 'Дентин', tissue: 'Дентин', lesion: 'caries-medium', stage: 2 },
    { id: 'cavity', title: 'Глубокая полость', tissue: 'Дентин полости', lesion: 'caries-deep', stage: 2 },
    { id: 'pulp', title: 'Близко к пульпе', tissue: 'Дентин у пульпы', lesion: 'caries-deep', stage: 3 }
];
const DOSSIER_MARKS = [
    ['caries-medium', 'Кариес'],
    ['fracture', 'Скол'],
    ['wedge', 'Клин'],
    ['apical', 'Очаг у верхушки'],
    ['wear', 'Стираемость']
];
const MARGIN_PAIR = [
    ['chamfer', 'shoulder'],
    ['bevel', 'knife']
];
const NAV_INDEX = [
    ['anatomy', 'Анатомия человека', 'Anatomia humana'],
    ['systems', 'Системы органов', 'Systemata organorum'],
    ['histology', 'Гистология', 'Histologia'],
    ['neuro', 'Нейроанатомия', 'Neuroanatomia'],
    ['physiology', 'Физиология', 'Physiologia'],
    ['clinical', 'Клиническая анатомия', 'Anatomia clinica'],
    ['tutor', 'Преподаватель', 'Praeceptor'],
    ['exam', 'Тестирование', 'Examen'],
    ['favorites', 'Избранное', 'Electa'],
    ['progress', 'Прогресс обучения', 'Progressus']
];

const telegram = initTelegram();
const state = {
    moduleId: 'home',
    systemId: 'dental',
    structureClip: 'off',
    toothId: 'm36',
    landmark: '',
    tissueId: 'enamel',
    labelsOn: false,
    spin: false,
    clipMode: 'horizontal',
    clipValue: 0.15,
    clipOn: true,
    formulaCode: '36',
    dentition: 'permanent',
    jaw: 'all',
    showFormulaModel: false,
    pathologyId: PATHOLOGY[0].id,
    prepId: PREP_STEPS[0].id,
    prepValue: 0.7,
    occlusionId: OCCLUSION[0].id,
    radioId: RADIOLOGY[0].id,
    radioType: 'panoramic',
    plateId: '',
    plateLabels: true,
    plateQuiz: '',
    plateOrder: -1,
    plateNegative: false,
    plateBright: 1,
    plateContrast: 1,
    plateCompare: false,
    plateRuler: false,
    dossierStage: 0,
    dossierLoupe: false,
    dossierCut: false,
    dossierProbe: false,
    dossierFork: '',
    marginPos: 0.42,
    marginQuiz: false,
    marginPick: '',
    faultPick: '',
    faultShown: true,
    primaryIndex: 0,
    showPrimaryModel: false,
    explain: false,
    answer: '',
    isolate: '',
    exposure: 1.15,
    radioSplit: 0.56,
    shot: '',
    lesionStage: 2,
    compare: 0.12,
    radioFinding: '',
    pathXray: false,
    explode: 0.45,
    layerOpacity: Object.fromEntries(TISSUES.map((item) => [item.id, 1])),
    layerDepth: 0.04,
    layerCut: 'peel',
    shellOpacity: 1,
    autoSlice: false,
    sliceXray: false,
    sliceMark: '',
    query: '',
    cycleId: '',
    adminKind: 'structures',
    adminId: '',
    adminNote: '',
    adminQuery: ''
};

let manifest = { teeth: [], structures: [], tutorUrl: '' };
let catalogFile = { teeth: [], structures: [] };
let catalogEdits = { structures: {}, teeth: {} };
let missingModels = new Set();
const heavyReady = new Set();
let plates = [];
let plateApi = null;
let heavyPending = '';
let glLost = false;
let progress = null;
let progressIdentity = null;
let bootState = 'idle';
let platesState = 'loading';
let viewer = null;
let viewToken = 0;
let examPool = [];
let examSession = null;
let examSeconds = 45;
let examDeadline = 0;
let examTimer = null;
let layerMap = {};
const EXAM_LIMIT = 45;
const STUDY_MODULES = ['anatomy', 'layers', 'section', 'formula', 'occlusion', 'primary', 'pathology', 'radio', 'prep'];

function esc(value) {
    return String(value ?? '').replace(/[&<>"']/g, (char) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[char]));
}

function tooth() {
    return manifest.teeth.find((item) => item.id === state.toothId) || manifest.teeth[0];
}

function persist() {
    if (progress) saveProgress(telegram.tg, progressIdentity, progress);
}

function foot() {
    return '<p class="foot">Нумерация FDI (ISO 3950). Сроки прорезывания и число корней — типичные учебные значения, не измерения этих сеток. Атлас не ставит диагноз и не заменяет препарирование на фантоме.</p>';
}

function stopClock() {
    if (examTimer) clearInterval(examTimer);
    examTimer = null;
}

function paintClock() {
    const clock = document.getElementById('examClock');
    if (clock) clock.textContent = String(Math.max(examSeconds, 0));
    const arc = document.getElementById('examArc');
    if (!arc) return;
    const length = Number(arc.dataset.length) || 1;
    const ratio = Math.max(0, Math.min(1, examSeconds / EXAM_LIMIT));
    arc.style.strokeDashoffset = String(length * (1 - ratio));
}

function syncClock() {
    examSeconds = Math.max(0, Math.ceil((examDeadline - Date.now()) / 1000));
    paintClock();
    if (examSeconds > 0) return;
    stopClock();
    if (examSession && !examSession.answered) {
        answerQuestion(examSession, '');
        refresh({ keepScroll: true });
    }
}

function startClock() {
    stopClock();
    examDeadline = Date.now() + EXAM_LIMIT * 1000;
    examSeconds = EXAM_LIMIT;
    examTimer = setInterval(syncClock, 200);
}

function wants3d() {
    if (['anatomy', 'layers', 'section', 'occlusion', 'pathology', 'prep'].includes(state.moduleId)) return true;
    if (state.moduleId === 'exam') return Boolean(examSession && currentQuestion(examSession));
    if (state.moduleId === 'formula') return state.showFormulaModel;
    if (state.moduleId === 'primary') return state.showPrimaryModel;
    if (state.moduleId === 'structure') return Boolean(structureFor(state.systemId));
    return false;
}

function closeHeavyGate() {
    const gate = document.getElementById('heavyGate');
    if (gate) gate.hidden = true;
}

function closeGlNote() {
    const note = document.getElementById('glNote');
    if (note) note.hidden = true;
}

function heavySize(entry) {
    if (!entry?.bytes) return 'больше 14 МБ';
    return `${(entry.bytes / 1048576).toFixed(1).replace('.', ',')} МБ`;
}

function openHeavyGate(entry) {
    heavyPending = entry.id;
    const text = document.getElementById('heavyText');
    if (text) {
        text.textContent = `Скан зуба ${entry.fdi}, ${heavySize(entry)}. Файл скачивается только по кнопке ниже. На телефоне такой скан может остановить графику.`;
    }
    const gate = document.getElementById('heavyGate');
    if (gate) gate.hidden = false;
    closeGlNote();
    if (captionEl) captionEl.textContent = entry.caption || '';
}

function show3d(on) {
    viewerEl.hidden = !on;
    toolsEl.hidden = !on;
    plateHost.hidden = true;
    document.getElementById('canvasHost').hidden = false;
    document.querySelector('.app')?.classList.toggle('live', on);
    if (!on) {
        closeHeavyGate();
        closeGlNote();
    }
    viewer?.setVisible?.(on);
    if (on) requestAnimationFrame(() => viewer?.resize());
}

function showFilm() {
    viewerEl.hidden = false;
    toolsEl.hidden = true;
    plateHost.hidden = false;
    document.getElementById('canvasHost').hidden = true;
    viewer?.setVisible?.(false);
    document.querySelector('.app')?.classList.add('live');
    closeHeavyGate();
    closeGlNote();
}

function platesOf(type) {
    return plates.filter((item) => item.type === type);
}

function currentPlate() {
    const list = platesOf(state.radioType);
    return list.find((item) => item.id === state.plateId) || list[0] || null;
}

function ensurePlate() {
    if (!plateApi) plateApi = createPlate(plateHost, {
        onSeen(plate) {
            if (!progress) return;
            markStructure(progress, plate.fdi ? `fdi-${plate.fdi}` : 'film', plate.id);
            persist();
        },
        onPoint(plate, point) {
            if (state.plateQuiz) {
                const correct = point.id === state.plateQuiz;
                plateApi.flash(point.id, correct ? 'good' : 'bad');
                state.answer = correct
                    ? `Узнано: ${point.label}.`
                    : `Это «${point.label}». Искали другую точку.`;
                state.plateQuiz = '';
                refresh({ keepScroll: true });
                return;
            }
            state.answer = point.label;
            const note = document.getElementById('plateNote');
            if (note) note.textContent = point.label;
        }
    });
    return plateApi;
}

const FAV_KEY = 'medatlas-favorites';

function loadFavs() {
    try {
        const raw = JSON.parse(localStorage.getItem(FAV_KEY) || '{}');
        return {
            teeth: Array.isArray(raw.teeth) ? raw.teeth : [],
            structures: Array.isArray(raw.structures) ? raw.structures : []
        };
    } catch (error) {
        console.warn(error);
        return { teeth: [], structures: [] };
    }
}

function saveFavs(favs) {
    try {
        localStorage.setItem(FAV_KEY, JSON.stringify(favs));
    } catch (error) {
        console.warn(error);
    }
}

function isFav(kind, id) {
    return loadFavs()[kind]?.includes(id);
}

function toggleFav(kind, id) {
    const favs = loadFavs();
    const list = new Set(favs[kind] || []);
    if (list.has(id)) list.delete(id);
    else list.add(id);
    favs[kind] = [...list];
    saveFavs(favs);
    return list.has(id);
}

async function ensureViewer() {
    if (!viewer) {
        const mod = await import('./js/viewer.js?v=ink-1');
        viewer = mod.createViewer(document.getElementById('canvasHost'), loadingEl);
        viewer.onContextLost?.(({ frame }) => {
            glLost = true;
            closeHeavyGate();
            const text = document.getElementById('glText');
            if (text) {
                text.textContent = frame
                    ? 'Графика остановилась. На экране последний кадр, который успел нарисоваться. Это не живая модель.'
                    : 'Графика остановилась. Кадр сохранить не удалось.';
            }
            const note = document.getElementById('glNote');
            if (note) note.hidden = false;
        });
        viewer.onLandmark((name) => {
            state.landmark = name;
            state.explain = false;
            state.answer = '';
            if (progress && tooth()) markStructure(progress, tooth().id, name);
            persist();
            refresh({ keepScroll: true });
        });
    }
    return viewer;
}

const LAYER_SCENE = {
    enamel: { depth: 0.04, shot: { camera: 'occlusal', distance: 3.6, lookAt: [0, 0.9, 0] }, tone: 'Снаружи коронки' },
    dentin: { depth: 0.22, shot: { camera: 'occlusal', distance: 3.4, lookAt: [0, 0.55, 0] }, tone: 'Под эмалью' },
    cementum: { depth: 0.38, shot: { camera: 'facial', distance: 4.2, lookAt: [0, -0.15, 0] }, tone: 'Поверхность корня' },
    pulp: { depth: 0.5, shot: { direction: [0.48, 0.1, 1], distance: 4.3, lookAt: [0, 0.28, 0] }, clip: { normal: [0, 0, 1], constant: 0.02 }, tone: 'Полость коронки' },
    canals: { depth: 0.66, shot: { direction: [0.42, -0.06, 1], distance: 4.5, lookAt: [0, -0.4, 0] }, clip: { normal: [0, 0, 1], constant: 0.02 }, tone: 'Внутри корня' },
    periodontium: { depth: 0.82, shot: { camera: 'facial', distance: 5.2, lookAt: [0, -0.45, 0] }, tone: 'Вокруг корня' },
    bone: { depth: 0.96, shot: { camera: 'home', distance: 7.4, lookAt: [0, -0.15, 0] }, tone: 'Стенка лунки' }
};

function peelClip(depth) {
    const height = 1.22 - depth * 2.27;
    return { normal: [0, -1, 0], constant: height };
}

function tissueForDepth(depth) {
    if (depth < 0.14) return 'enamel';
    if (depth < 0.3) return 'dentin';
    if (depth < 0.44) return 'cementum';
    if (depth < 0.58) return 'pulp';
    if (depth < 0.74) return 'canals';
    if (depth < 0.88) return 'periodontium';
    return 'bone';
}

function layerClip() {
    const tissue = TISSUES.find((item) => item.id === state.tissueId) || TISSUES[0];
    const scene = LAYER_SCENE[tissue.id] || LAYER_SCENE.enamel;
    if (state.layerCut === 'tissue' && scene.clip) return scene.clip;
    return peelClip(state.layerDepth);
}

const LESION_DEPTH = [
    ['caries-initial', 'Пятно'],
    ['caries-surface', 'Эмаль'],
    ['caries-medium', 'Дентин'],
    ['caries-deep', 'У пульпы'],
    ['pulpitis', 'Пульпа'],
    ['apical', 'Апекс']
];

const LESION_KIND = {
    'caries-initial': 'chalk',
    'caries-surface': 'cavity',
    'caries-medium': 'cavity',
    'caries-deep': 'cavity',
    pulpitis: 'pulp',
    apical: 'apex',
    fracture: 'crack',
    wedge: 'notch',
    erosion: 'erosion',
    wear: 'wear'
};

const LESION_FACE = {
    'caries-initial': 'occlusal',
    'caries-surface': 'occlusal',
    'caries-medium': 'occlusal',
    'caries-deep': 'occlusal',
    pulpitis: 'occlusal',
    apical: 'apex',
    fracture: 'incisal',
    wedge: 'facial',
    erosion: 'facial',
    wear: 'occlusal'
};

const LESION_SCALE = {
    'caries-surface': 0.72,
    'caries-medium': 1,
    'caries-deep': 1.28,
    pulpitis: 1.2
};

const FILM_SIGN = {
    'caries-initial': 'Тёмное пятно в эмали. На настоящем снимке такое пятно часто ещё не видно, здесь оно отмечено специально.',
    'caries-surface': 'Небольшой очаг просветления в коронке.',
    'caries-medium': 'Просветление в дентине шире, чем вход через эмаль.',
    'caries-deep': 'Крупный тёмный очаг почти у полости зуба.',
    pulpitis: 'Полость доходит до тёмной камеры. Сама пульпа отдельным цветом на снимке не видна.',
    apical: 'Круглый очаг просветления у верхушки и светлое кольцо по краю.',
    fracture: 'Дефект коронки и тёмная линия перелома.',
    wedge: 'Клиновидное просветление у шейки.',
    erosion: 'Чашеобразное просветление на вестибулярной поверхности.',
    wear: 'Коронка укорочена, жевательная поверхность срезана.'
};

const RADIO_FINDINGS = [
    ['', 'Без патологии'],
    ['caries-initial', 'Пятно'],
    ['caries-surface', 'Поверхностный'],
    ['caries-medium', 'Средний кариес'],
    ['caries-deep', 'Глубокий'],
    ['pulpitis', 'Пульпит'],
    ['apical', 'Апекс'],
    ['fracture', 'Перелом'],
    ['wedge', 'Клин'],
    ['erosion', 'Эрозия'],
    ['wear', 'Стираемость']
];

function lesionSpec(lesson, stage = state.lesionStage) {
    if (!lesson) return null;
    return {
        kind: LESION_KIND[lesson.id] || 'chalk',
        stage,
        anchorName: lesson.view.landmark || '',
        face: LESION_FACE[lesson.id] || 'occlusal',
        scale: LESION_SCALE[lesson.id] || 1
    };
}

function pathologyShot(lesson) {
    const face = LESION_FACE[lesson.id];
    if (face === 'apex') return { camera: 'facial', distance: 4.5, lookAt: [0, -0.6, 0] };
    if (face === 'facial') return { camera: 'facial', distance: 3.5, lookAt: [0, 0.2, 0] };
    if (lesson.id === 'fracture') return { camera: 'facial', distance: 3.3, lookAt: [0, 0.75, 0] };
    if (lesson.id === 'wear') return { camera: 'occlusal', distance: 3.4, lookAt: [0, 0.45, 0] };
    return { camera: 'occlusal', distance: 3.15, lookAt: [0, 0.8, 0] };
}

function radioFrame(lesson, finding) {
    if (!finding) return { shot: lesson.shot, clip: lesson.clip };
    const face = LESION_FACE[finding.id];
    if (face === 'apex') return { shot: { camera: 'facial', distance: 4.6, lookAt: [0, -0.55, 0] }, clip: null };
    if (face === 'facial') return { shot: { camera: 'facial', distance: 3.6, lookAt: [0, 0.15, 0] }, clip: null };
    if (lesson.id === 'bitewing') return { shot: { camera: 'facial', distance: 3.1, lookAt: [0, 0.72, 0] }, clip: lesson.clip };
    return { shot: { direction: [1, 0.45, 0.62], distance: 4.2, lookAt: [0, 0.35, 0] }, clip: null };
}

const TISSUE_TONE = {
    enamel: '#f4f0e6',
    dentin: '#e0c39a',
    cementum: '#c8b089',
    pulp: '#e07a62',
    canals: '#c45a48',
    periodontium: '#8fd0c8',
    bone: '#d9d3c7'
};

let sliceLoop = 0;

function clipNormal() {
    const axes = tooth()?.axes;
    if (state.clipMode === 'mesiodistal') return axes?.mesial || [0, 0, 1];
    if (state.clipMode === 'buccolingual') return axes?.facial || [1, 0, 0];
    if (state.clipMode === 'vertical') return axes?.facial || [1, 0, 0];
    return [0, 1, 0];
}

function applySectionClip() {
    if (!viewer) return;
    if (!state.clipOn) {
        viewer.setClip(null);
        return;
    }
    viewer.setClip({ normal: clipNormal(), constant: state.clipValue });
}

function syncCurtain(ratio) {
    const curtain = document.getElementById('curtain');
    if (!curtain) return;
    const split = ratio != null && ratio > 0.18 && ratio < 0.82;
    curtain.hidden = !split;
    if (split) curtain.style.left = `${Math.round(ratio * 100)}%`;
}

function syncViewerChrome() {
    const el = document.getElementById('viewer');
    if (!el) return;
    const xray = state.moduleId === 'pathology' && state.pathXray;
    el.classList.toggle('is-xray', xray);
    el.classList.toggle('film-mode', state.moduleId === 'radio');
    el.dataset.frame = '';
    const tag = document.getElementById('filmTag');
    if (!tag) return;
    if (state.moduleId === 'radio') {
        const plate = currentPlate();
        tag.hidden = !plate;
        tag.textContent = plate ? plate.caption : '';
    } else if (state.moduleId === 'pathology') {
        const lesson = PATHOLOGY.find((item) => item.id === state.pathologyId) || PATHOLOGY[0];
        tag.hidden = false;
        tag.textContent = lesson.title;
    } else if (state.moduleId === 'layers') {
        const tissue = TISSUES.find((item) => item.id === state.tissueId) || TISSUES[0];
        tag.hidden = false;
        tag.textContent = layerMap[tissue.id]?.length ? tissue.title : "Схема: " + tissue.title;
    } else {
        tag.hidden = true;
        tag.textContent = '';
    }
}

function clipStory() {
    const where = state.clipValue > 0.45
        ? 'выше середины модели, ближе к коронке'
        : state.clipValue < -0.25
            ? 'ниже середины модели, ближе к корню'
            : 'около середины модели';
    const names = {
        mesiodistal: 'Срез идёт от медиальной стороны к дистальной',
        buccolingual: 'Срез идёт от вестибулярной стороны к оральной',
        horizontal: 'Срез поперёк оси зуба',
        vertical: 'Срез вдоль вестибулярной поверхности'
    };
    return `${names[state.clipMode] || 'Срез'}. Положение: ${where}. Число ${state.clipValue.toFixed(2)} — единицы сетки, не миллиметры.`;
}

function paintSectionSlice() {
    const canvas = document.getElementById('sliceView');
    if (!canvas || !viewer?.paintSlice) return;
    viewer.paintSlice(canvas, { xray: state.sliceXray });
    const story = document.getElementById('clipStory');
    if (story) story.textContent = clipStory();
    const readout = document.getElementById('clipReadout');
    if (readout) readout.textContent = state.clipValue.toFixed(2);
    const tag = document.getElementById('sliceCoord');
    if (tag) tag.textContent = state.clipValue.toFixed(2);
}

function stopAutoSlice() {
    state.autoSlice = false;
    if (sliceLoop) cancelAnimationFrame(sliceLoop);
    sliceLoop = 0;
}

function tickSlice() {
    if (!state.autoSlice || state.moduleId !== 'section') return;
    state.clipValue = Math.sin(performance.now() / 900) * 0.95;
    state.clipOn = true;
    applySectionClip();
    paintSectionSlice();
    sliceLoop = requestAnimationFrame(tickSlice);
}

function runAutoSlice() {
    if (sliceLoop) cancelAnimationFrame(sliceLoop);
    sliceLoop = requestAnimationFrame(tickSlice);
}

async function showEntry(entry, options, token) {
    if (glLost) {
        show3d(true);
        return null;
    }
    if (entry?.heavy && !heavyReady.has(entry.id)) {
        show3d(true);
        openHeavyGate(entry);
        return null;
    }
    closeHeavyGate();
    closeGlNote();
    const api = await ensureViewer();
    if (token !== viewToken) return api;
    show3d(true);
    let loadedNow = false;
    if (api.entry()?.id !== entry.id) {
        layerMap = await api.load(entry) || {};
        loadedNow = api.entry()?.id === entry.id;
        if (loadedNow && progress && entry.fdi) {
            markTooth(progress, entry.id);
            persist();
        }
    } else {
        layerMap = api.applyLayers(state.isolate || null) || {};
    }
    if (token !== viewToken || !api.entry()) return api;
    captionEl.textContent = options.caption || entry.caption || `${entry.title}, зуб ${entry.fdi}`;
    if (options.frame || loadedNow) {
        if (options.shot) api.frameShot(options.shot);
        else if (options.camera === 'home' || !options.camera) api.frameHome();
        else if (options.direction) api.frameDirection(options.direction);
        else api.frameNamed(options.camera);
    }
    const applyShownClip = () => {
        if (options.clip) api.setClip(options.clip);
        else if (options.section) applySectionClip();
        else api.setClip(null);
    };
    applyShownClip();
    api.setAutoRotate(Boolean(options.spin));
    api.setLabelsMode(options.labels || 'off');
    api.setLook?.(options.look || null);
    api.setSplit?.(options.split ?? null);
    api.setLesion?.(options.lesion || null);
    api.setExplode?.(options.explode || 0);
    api.setLayerOpacity?.(options.opacity || null, options.focus || '');
    applyShownClip();
    api.setShellOpacity?.(options.shellOpacity ?? 1);
    syncCurtain(options.split ? options.split.ratio : null);
    if (options.landmark) api.highlight(options.landmark, { text: options.hideText !== true });
    else api.highlight('');
    api.resize();
    return api;
}

function structuresFor(systemId) {
    return (manifest.structures || []).filter((entry) => entry.system === systemId && !missingModels.has(entry.file));
}

function structureFor(systemId) {
    const list = structuresFor(systemId);
    if (!list.length) return null;
    return list.find((entry) => entry.id === state.structureId) || list[0];
}

function structNormal() {
    if (state.structureClip === 'sagittal') return [1, 0, 0];
    if (state.structureClip === 'frontal') return [0, 0, 1];
    return [0, 1, 0];
}

async function fetchBounded(url, options = {}, timeout = 6500, json = false) {
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    let timer;
    try {
        return await Promise.race([
            fetch(url, { ...options, ...(ctrl ? { signal: ctrl.signal } : {}) }).then(response => { if (!json) return response; if (!response.ok) throw new Error("catalog " + response.status); return response.json(); }),
            new Promise((_, reject) => {
                timer = setTimeout(() => { ctrl?.abort(); reject(new Error('timeout')); }, timeout);
            })
        ]);
    } finally { clearTimeout(timer); }
}
async function confirmFiles(list) {
    const results = await Promise.all((list || []).filter(item => item?.file).map(async item => {
        try {
            const response = await fetchBounded(`./models/${item.file}`, { method: 'HEAD' }, 2500);
            // Network timeout, proxy 403 or unsupported HEAD cannot prove absence.
            return [404, 410].includes(response.status) ? item.file : null;
        } catch (error) { return null; }
    }));
    return results.filter(Boolean);
}

function modelFor(code) {
    const own = manifest.teeth.find((item) => item.fdi === String(code));
    if (own) return { entry: own, kind: 'own' };
    const mirror = manifest.teeth.find((item) => item.mirrorFdi === String(code));
    if (mirror) return { entry: mirror, kind: 'mirror' };
    if (code === '16' || code === '26') {
        const sample = manifest.teeth.find((item) => item.id === 'm16');
        if (sample) return { entry: sample, kind: 'sample' };
    }
    return null;
}

function header() {
    const mod = MODULES.find((item) => item.id === state.moduleId);
    const system = ['system','ink-study'].includes(state.moduleId) ? systemById(state.systemId) : null;
    const structure = state.moduleId === 'structure' ? structureFor(state.systemId) : null;
    if (structure) {
        titleEl.textContent = structure.title;
        eyebrowEl.textContent = 'УЧЕБНАЯ ВИЗУАЛИЗАЦИЯ';
    } else if (system) {
        titleEl.textContent = system.title;
        eyebrowEl.textContent = state.moduleId === 'ink-study' ? 'АТЛАС / УЧЕБНЫЙ РИСУНОК' : system.status === 'text-only' ? 'ТЕКСТ БЕЗ 3D-МОДЕЛИ' : 'МОДЕЛЬ НЕ ПОДКЛЮЧЕНА';
    } else if (state.moduleId === 'structures') {
        titleEl.textContent = systemById(state.systemId)?.title || 'Модели';
        eyebrowEl.textContent = 'ВЫБОР МОДЕЛИ';
    } else if (state.moduleId === 'dental') {
        titleEl.textContent = 'Зубы и челюсти';
        eyebrowEl.textContent = 'МОДЕЛИ ПОДКЛЮЧЕНЫ';
    } else if (state.moduleId === 'admin') {
        titleEl.textContent = state.adminId ? (adminLive(state.adminKind, state.adminId)?.title || 'Запись') : 'Правка каталога';
        eyebrowEl.textContent = 'ТОЛЬКО ЭТОТ БРАУЗЕР';
    } else if (state.moduleId === 'ink-skull') {
        titleEl.textContent = 'Череп'; eyebrowEl.textContent = 'АТЛАС / РИСУНОК';
    } else if (state.moduleId === 'catalog') {
        titleEl.textContent = 'Библиотека'; eyebrowEl.textContent = 'MEDSTUDY';
    } else if (state.moduleId === 'systems') {
        titleEl.textContent = 'Системы органов';
        eyebrowEl.textContent = 'КАТАЛОГ';
    } else if (state.moduleId === 'anatomy-desk') {
        titleEl.textContent = '3D-модели';
        eyebrowEl.textContent = 'ПОДКЛЮЧЁННЫЕ МОДЕЛИ';
    } else if (state.moduleId === 'physiology') {
        titleEl.textContent = 'Физиология';
        eyebrowEl.textContent = 'ЗАПИСАННЫЕ СХЕМЫ';
    } else if (state.moduleId === 'clinical') {
        titleEl.textContent = 'Клиническая анатомия';
        eyebrowEl.textContent = 'СКАНЫ ЗУБОВ';
    } else if (state.moduleId === 'tutor') {
        titleEl.textContent = 'Преподаватель';
        eyebrowEl.textContent = 'КАРТОЧКИ АТЛАСА';
    } else if (state.moduleId === 'favorites') {
        titleEl.textContent = 'Избранное';
        eyebrowEl.textContent = 'ЭТОТ БРАУЗЕР';
    } else if (state.moduleId==='exam'&&!examSession) {
        titleEl.textContent='Практика';eyebrowEl.textContent='MEDSTUDY / ПРОВЕРКА';
    } else if (mod) {
        titleEl.textContent = mod.title;
        eyebrowEl.textContent = 'DENTAL ATLAS';
    } else {
        titleEl.textContent = 'Med Atlas Pro';
        eyebrowEl.textContent = 'MEDSTUDY';
    }
    const home = state.moduleId === 'home';
    document.querySelector('.app')?.classList.toggle('home', home);
    document.querySelector('.app').dataset.view = state.moduleId;
    backBtn.hidden = home;
    telegram.setBackVisible?.(!home);
    const current = navCurrent();
    document.querySelectorAll('[data-nav]').forEach((button) => {
        const on = button.dataset.nav === current;
        button.classList.toggle('on', on);
        button.setAttribute('aria-current', on ? 'page' : 'false');
    });
}

function navCurrent() {
    if (state.moduleId === 'systems') return 'systems';
    if (state.moduleId === 'physiology') return 'physiology';
    if (state.moduleId === 'clinical' || ['pathology', 'radio', 'prep'].includes(state.moduleId)) return 'clinical';
    if (state.moduleId === 'tutor') return 'tutor';
    if (state.moduleId === 'exam') return 'exam';
    if (state.moduleId === 'favorites') return 'favorites';
    if (state.moduleId === 'progress') return 'progress';
    if (state.moduleId === 'system' && state.systemId === 'histology') return 'histology';
    if (state.moduleId === 'system' && state.systemId === 'neuro') return 'neuro';
    if (state.moduleId === 'system') return 'systems';
    if (state.moduleId === 'home' || state.moduleId === 'admin') return 'home';
    if (state.moduleId === 'structure' && state.cycleId) return 'physiology';
    return 'anatomy';
}

function renderTools() {
    if (!wants3d() || state.moduleId === 'exam') {
        toolsEl.innerHTML = state.moduleId === 'exam' && wants3d()
            ? '<button type="button" data-act="reset-cam">Сброс камеры</button>'
            : '';
        return;
    }
    const mark = favTarget();
    const starred = mark ? isFav(mark.kind, mark.id) : false;
    toolsEl.innerHTML = `
      <button type="button" data-act="spin" aria-pressed="${state.spin}" class="${state.spin ? 'on' : ''}"><span class="tool-icon" aria-hidden="true">↻</span>Автоповорот</button>
      <button type="button" data-act="labels" aria-pressed="${state.labelsOn}" class="${state.labelsOn ? 'on' : ''}"><span class="tool-icon" aria-hidden="true">⌖</span>Подписи</button>
      <button type="button" data-act="reset-cam"><span class="tool-icon" aria-hidden="true">⊙</span>Сброс</button>
      ${mark ? `<button type="button" data-act="fav" aria-pressed="${starred}" class="${starred ? 'on' : ''}"><span class="tool-icon" aria-hidden="true">${starred ? '★' : '☆'}</span>${starred ? 'Сохранено' : 'Избранное'}</button>` : ''}`;
}

function favTarget() {
    if (state.moduleId === 'structure') {
        const item = structureFor(state.systemId);
        return item ? { kind: 'structures', id: item.id } : null;
    }
    if (['anatomy', 'layers', 'section', 'occlusion', 'pathology', 'radio', 'prep'].includes(state.moduleId) && tooth()) {
        return { kind: 'teeth', id: tooth().id };
    }
    return null;
}

function surfaces(entry) {
    if (entry?.axes) {
        return [
            ['facial', entry.axes.facialName],
            ['oral', entry.axes.oralName],
            ['mesial', 'Медиальная'],
            ['distal', 'Дистальная'],
            ['occlusal', 'Окклюзионная']
        ];
    }
    return [
        ['home', 'Исходный'],
        ['front', 'Спереди'],
        ['top', 'Сверху'],
        ['left', 'Слева'],
        ['right', 'Справа']
    ];
}

function surfaceButtons(entry) {
    return `<div class="chips">${surfaces(entry).map(([id, label]) =>
        `<button type="button" class="chip" data-act="camera" data-id="${id}">${esc(label)}</button>`).join('')}</div>`;
}

function studyTeeth() {
    return manifest.teeth.filter((item) => item.dentition !== 'primary');
}

function toothChips(list = studyTeeth()) {
    return `<div class="chips">${list.map((item) => {
        const hint = item.heavy ? ' title="Тяжёлый скан, загрузка по кнопке"' : '';
        return `<button type="button" class="chip ${item.id === state.toothId ? 'on' : ''}" data-act="tooth" data-id="${item.id}"${hint}>${esc(item.short)}</button>`;
    }).join('')}</div>`;
}

function explainBox() {
    const status = tutorStatus(manifest);
    const keyForm = status.mode === 'gemini'
        ? `<button type="button" data-act="gemini-forget">Забыть ключ</button>
           <button type="button" data-act="tutor-consent" data-id="${status.consented ? 'no' : 'yes'}">${status.consented ? 'Отозвать отправку вопросов' : 'Разрешить вопросы к Gemini'}</button>`
        : `<form id="geminiForm" class="ask"><input name="key" type="password" autocomplete="off" spellcheck="false" maxlength="200" placeholder="Ключ Gemini из AI Studio"><button type="submit">Сохранить ключ в браузере</button></form>`;
    const remoteConsent = status.mode === 'remote'
        ? `<button type="button" data-act="tutor-consent" data-id="${status.consented ? 'no' : 'yes'}">${status.consented ? 'Отозвать согласие' : 'Разрешить запрос'}</button>`
        : '';
    return `<button type="button" data-act="explain">Объяснить</button>
      ${state.explain ? `<p class="note">${esc(tutorNote(manifest))}</p>
        ${keyForm}
        ${remoteConsent}
        <form id="askForm" class="ask"><input name="q" maxlength="240" placeholder="Вопрос словами из карточки"><button type="submit">Спросить</button></form>
        ${state.answer ? `<p class="note">${esc(state.answer)}</p>` : ''}` : ''}`;
}

function infoCard(info) {
    return `<article class="card">
      <h3>${esc(info.title)}</h3>
      <p><b>Где.</b> ${esc(info.place)}</p>
      <p><b>Функция.</b> ${esc(info.role)}</p>
      <p><b>Гистология.</b> ${esc(info.histo)}</p>
      <p><b>Клиника.</b> ${esc(info.clinical)}</p>
      ${explainBox()}
    </article>`;
}

let searchHits = [];

function norm(value) {
    return String(value ?? '').toLowerCase().replaceAll('ё', 'е').replace(/\s+/g, ' ').trim();
}

function scoreName(field, query) {
    const text = norm(field);
    if (!text || text.length < 2) return 0;
    if (text === query) return 100;
    if (text.startsWith(query)) return 80;
    if (text.split(' ').some((word) => word.startsWith(query))) return 70;
    if (text.includes(query)) return 50;
    return 0;
}

function bestName(fields, query) {
    let best = null;
    fields.forEach((field) => {
        const score = scoreName(field.value, query);
        if (!score) return;
        if (!best || score > best.score) best = { score, via: field.via, value: field.value };
    });
    return best;
}

function findHits(query) {
    const hits = [];
    const add = (hit, fields) => {
        const best = bestName(fields, query);
        if (!best) return;
        hits.push({ ...hit, score: best.score, meta: best.via === 'title' ? (hit.meta || best.value) : best.value });
    };
    SYSTEMS.forEach((item) => {
        add({
            kind: 'system',
            systemId: item.id,
            title: item.title,
            meta: item.latin
        }, [
            { via: 'title', value: item.title },
            { via: 'latin', value: item.latin },
            { via: 'english', value: item.english }
        ]);
    });
    manifest.teeth.forEach((item) => {
        add({
            kind: 'tooth',
            toothId: item.id,
            title: item.title,
            meta: `зуб ${item.fdi}`
        }, [
            { via: 'title', value: item.title },
            { via: 'short', value: item.short },
            { via: 'fdi', value: item.fdi },
            { via: 'fdi', value: item.mirrorFdi }
        ]);
        (item.landmarks || []).forEach((mark) => {
            add({
                kind: 'landmark',
                toothId: item.id,
                landmark: mark.name,
                title: mark.name,
                meta: `ориентир · ${item.title}`
            }, [{ via: 'title', value: mark.name }]);
        });
    });
    plates.forEach((plate) => {
        add({
            kind: 'plate',
            plateId: plate.id,
            title: plate.caption,
            meta: plate.type
        }, [
            { via: 'title', value: plate.caption },
            { via: 'fdi', value: plate.fdi },
            { via: 'type', value: plate.type }
        ]);
    });
    DOSSIER_STAGES.forEach((stage, index) => {
        add({
            kind: 'stage',
            stage: index,
            title: stage.title,
            meta: 'стадия досье'
        }, [{ via: 'title', value: stage.title }]);
    });
    MARGIN_TYPES.forEach((item) => {
        add({
            kind: 'margin',
            marginId: item.id,
            title: item.title,
            meta: 'уступ'
        }, [{ via: 'title', value: item.title }]);
    });
    (manifest.structures || []).forEach((item) => {
        if (missingModels.has(item.file)) return;
        const system = systemById(item.system);
        add({
            kind: 'structure',
            systemId: item.system,
            structureId: item.id,
            title: item.title,
            meta: item.latin || system?.title || ''
        }, [
            { via: 'title', value: item.title },
            { via: 'latin', value: item.latin },
            { via: 'english', value: item.english }
        ]);
        (item.parts || []).forEach((part) => {
            add({
                kind: 'part',
                systemId: item.system,
                structureId: item.id,
                partId: part.id,
                title: part.title,
                meta: part.latin || item.title
            }, [
                { via: 'title', value: part.title },
                { via: 'latin', value: part.latin },
                { via: 'english', value: part.english }
            ]);
        });
    });
    hits.sort((a, b) => b.score - a.score || a.title.length - b.title.length);
    return hits.slice(0, 30);
}

function paintSearch() {
    const box = document.getElementById('searchHits');
    const catalog = document.getElementById('homeCatalog');
    if (!box || !catalog) return;
    const query = norm(state.query);
    const show = query.length >= 2;
    catalog.hidden = show;
    box.hidden = !show;
    if (!show) {
        box.innerHTML = '';
        searchHits = [];
        return;
    }
    searchHits = findHits(query);
    box.innerHTML = searchHits.length
        ? `<div class="grid">${searchHits.map((hit, index) => `<button type="button" class="structure" data-act="find" data-id="${index}"><b>${esc(hit.title)}</b><small>${esc(hit.meta)}</small></button>`).join('')}</div>`
        : '<p class="note">В записанных названиях нет такого совпадения.</p>';
}

function openFind(hit) {
    state.explain = false;
    state.answer = '';
    state.isolate = '';
    state.cycleId = '';
    if (hit.kind === 'system') {
        state.systemId=hit.systemId;state.moduleId='ink-study';
        inkSystemIndex=Math.max(0,SYSTEMS.findIndex(item=>item.id===hit.systemId));
        state.query='';return;
    }
    if (hit.kind === 'plate') {
        state.moduleId = 'radio';
        state.plateId = hit.plateId;
        const plate = plates.find((item) => item.id === hit.plateId);
        if (plate) state.radioType = plate.type;
        return;
    }
    if (hit.kind === 'stage') {
        state.moduleId = 'pathology';
        state.dossierStage = hit.stage;
        const stage = DOSSIER_STAGES[hit.stage];
        if (stage) state.pathologyId = stage.lesion;
        return;
    }
    if (hit.kind === 'margin') {
        state.moduleId = 'prep';
        state.prepId = 'margin';
        return;
    }
    if (hit.kind === 'tooth' || hit.kind === 'landmark') {
        state.systemId = 'dental';
        state.toothId = hit.toothId;
        state.moduleId = 'anatomy';
        state.landmark = hit.kind === 'landmark' ? hit.landmark : '';
        if (hit.kind === 'landmark' && progress) markStructure(progress, hit.toothId, hit.landmark);
        persist();
        return;
    }
    state.systemId = hit.systemId;
    state.structureId = hit.structureId;
    state.moduleId = 'structure';
    state.structureClip = 'off';
    state.explode = 0;
    state.isolate = hit.kind === 'part' ? hit.partId : '';
}

function showSystem(id) {
    const system = systemById(id);
    state.systemId = id;
    const models = structuresFor(id);
    if (system?.id === 'dental') state.moduleId = 'dental';
    else if (models.length > 1) state.moduleId = 'structures';
    else if (models.length === 1) {
        state.structureId = models[0].id;
        state.moduleId = 'structure';
        state.structureClip = 'off';
        state.explode = 0;
    } else state.moduleId = 'system';
}

function systemHasModel(item) {
    if (item.status === 'text-only') return false;
    if (item.id === 'dental') return (manifest.teeth || []).length > 0;
    return structuresFor(item.id).length > 0;
}

function systemLine(item) {
    if (item.status === 'text-only') return 'есть текст, сетки нет';
    return systemHasModel(item) ? '3D открывается' : 'модель не подключена';
}

function renderCatalog() {
    const ready = SYSTEMS.filter((item) => systemHasModel(item)).length;
    const featured = ['skull-bones','heart','respiration','m31'].map(id => {
        const structure = (manifest.structures || []).find(item => item.id === id && !missingModels.has(item.file));
        const dental = (manifest.teeth || []).find(item => item.id === id);
        return structure ? { ...structure, action:'open-structure', subtitle:systemById(structure.system)?.title || 'Анатомия' }
            : dental ? { ...dental, action:'tooth', subtitle:'Стоматология · FDI ' + dental.fdi } : null;
    }).filter(Boolean);
    return `<form id="findForm" class="ask find" role="search">
      <input id="atlasSearch" type="search" maxlength="80" placeholder="Зуб, кадр, стадия, уступ" value="${esc(state.query)}" autocomplete="off" enterkeyhint="search" aria-label="Поиск">
    </form>
    <div id="searchHits" hidden></div>
    <div id="homeCatalog">
      ${atlasCarousel(featured)}
      <div class="atlas-section-line"><span>Библиотека</span><small>${ready} системы с моделями</small></div>
      <div class="home-top">
        <div>
          <p class="home-line">В 3D уже открываются зубы, скелет, сердце и дыхание.</p>
        </div>
        ${ring(Math.round((ready / SYSTEMS.length) * 100), `С 3D-моделями ${ready} из ${SYSTEMS.length} систем`)}
      </div>
      <nav class="index" aria-label="Разделы">${NAV_INDEX.map(([id, title, latin]) => `<button type="button" data-act="nav" data-id="${id}"><b>${title}</b><small>${latin}</small></button>`).join('')}</nav>
    </div>`;
}

function renderHome() { return inkHome(); }
function renderSystems() {
    return `<form id="findForm" class="ask find" role="search"><input id="atlasSearch" type="search" maxlength="80" placeholder="Найти в атласе" value="${esc(state.query)}" autocomplete="off" enterkeyhint="search" aria-label="Поиск"></form>
      <div id="searchHits" hidden></div><div id="homeCatalog">${systemsDeck(SYSTEMS,inkSystemIndex,systemHasModel)}
      <details class="ink-more"><summary>Все разделы и материалы</summary><nav class="index" aria-label="Дополнительные разделы">${NAV_INDEX.map(([id,title,latin])=>`<button type="button" data-act="nav" data-id="${id}"><b>${title}</b><small>${latin}</small></button>`).join('')}</nav></details></div>${foot()}`;
}
function renderInkStudy(){
    const system=systemById(state.systemId);
    if(!system)return renderSystems();
    const available=systemHasModel(system);
    return `<section class="ink-study"><p class="ink-latin">${esc(system.latin)}</p>${systemArt(system.id)}
      <article class="card"><h3>О системе</h3><p>${esc(system.text)}</p><p class="note">${esc(system.missing)}</p></article>
      ${available?`<button class="ink-primary" type="button" data-act="system" data-id="${esc(system.id)}">Открыть в 3D <span>↗</span></button>`:`<p class="note">3D-модель ещё не подключена.</p>`}
      ${system.id==='skeletal'?'<button type="button" class="ink-primary" data-act="ink-skull">Рисунок черепа <span>→</span></button>':''}
      ${system.openModule?`<button type="button" data-act="module" data-id="${esc(system.openModule)}">${esc(system.openLabel)}</button>`:''}</section>${foot()}`;
}
function renderInkSkull(){
  const marks=[['frontal-bone','Лобная кость','Os frontale',274.77,184.93,24,90],['zygomatic-left','Скуловая','Os zygomaticum',371.17,307.56,375,235],['mandible','Нижняя челюсть','Mandibula',270.97,404.73,24,445]];
  const selected=marks.find(m=>m[0]===inkPart);
  return `<figure class="ink-skull-diagram"><div class="ink-skull-figure"><img src="./media/ink/skull-ink.png" alt="Череп, рисунок на основе подлинной модели"><img class="ink-mesh-ghost" aria-hidden="true" alt="" src="./media/ink/skull-ink-1.png"><svg viewBox="0 0 480 520" aria-hidden="true">${marks.map(([id,label,latin,x,y,lx,ly])=>`<path d="M${x} ${y} Q${(x+lx)/2} ${(y+ly)/2} ${lx+46} ${ly+14}" fill="none" stroke="${id===inkPart?'#fff':'#ada89d'}" stroke-width="${id===inkPart?2:1.2}"/><circle cx="${x}" cy="${y}" r="${id===inkPart?5:3}" fill="#f3eddf"/>`).join('')}</svg>
  ${marks.map(([id,label,latin,x,y,lx,ly])=>`<button type="button" class="ink-label ${id===inkPart?'selected':''}" data-act="ink-skull-select" data-id="${id}" style="left:${lx/480*100}%;top:${ly/520*100}%;${id==='zygomatic-left'?'transform:translateX(-35%);':''}" aria-pressed="${id===inkPart}">${label}</button>`).join('')}</div><figcaption>Череп · BodyParts3D, CC BY 4.0</figcaption></figure>
  <article class="card"><h3>${selected?selected[1]:'Выбери структуру'}</h3><p>${selected?selected[2]:'Коснись подписи на рисунке. В 3D можно выделять отдельные кости.'}</p></article><button type="button" class="ink-primary" data-act="open-structure" data-id="skull-bones">Открыть в 3D <span>↗</span></button>${foot()}`;
}
function renderAnatomyDesk(){
 const models=(manifest.structures||[]).filter(entry=>!missingModels.has(entry.file));
 const featured=['skull-bones','heart','respiration','m31'].map(id=>{
 const model=models.find(x=>x.id===id), tooth=(manifest.teeth||[]).find(x=>x.id===id);
 return model?{...model,action:'open-structure',subtitle:systemById(model.system)?.title||'Анатомия'}:tooth?{...tooth,action:'tooth',subtitle:'FDI '+tooth.fdi}:null}).filter(Boolean);
 return `${atlasCarousel(featured)}<h2>Все модели</h2><p class="lead">${models.length} модели тела, ${manifest.teeth.length} сканов зубов. Только реальные файлы.</p><div class="grid">${models.map(entry=>`<button type="button" class="structure" data-act="open-structure" data-id="${esc(entry.id)}"><b>${esc(entry.title)}</b><small>${esc(systemById(entry.system)?.title||'')}</small></button>`).join('')}</div>
 <details class="ink-more"><summary>Все ${manifest.teeth.length} сканов зубов</summary><div class="grid">${manifest.teeth.map(entry=>`<button class="structure" data-act="tooth" data-id="${esc(entry.id)}" type="button"><b>${esc(entry.title)}</b><small>FDI ${esc(entry.fdi)}</small></button>`).join('')}</div></details><div class="wrap"><button type="button" data-act="system" data-id="dental">Стоматологические уроки</button></div>${foot()}`;
}
function renderPhysiology() {
    return `<p class="lead">Три записанные схемы на уже открытых сетках. Масштаб и подсветка не являются записью пациента.</p>
      <div class="grid">
        <button type="button" class="structure" data-act="physio" data-id="heart" data-cycle="cardiac"><b>Сердечный цикл</b><small>0,8 с, четыре камеры</small></button>
        <button type="button" class="structure" data-act="physio" data-id="heart" data-cycle="conduction"><b>Проведение импульса</b><small>по камерам, узлов в архиве нет</small></button>
        <button type="button" class="structure" data-act="physio" data-id="respiration" data-cycle="breathing"><b>Дыхание</b><small>5 с, лёгкие и диафрагма</small></button>
      </div>${foot()}`;
}

function renderClinical() {
    const items = [
        ['pathology', 'Патологии'],
        ['radio', 'Рентгенология'],
        ['prep', 'Препарирование'],
        ['occlusion', 'Окклюзия']
    ];
    return `<p class="lead">Клинические разборы идут по сканам зубов. Отдельной клинической модели тела в библиотеке нет.</p>
      <div class="grid">${items.map(([id, title]) => `<button type="button" class="module" data-act="module" data-id="${id}"><span class="module-copy"><b>${title}</b></span></button>`).join('')}</div>${foot()}`;
}

function renderTutorPage() {
    return `<article class="card">
        <h3>Преподаватель</h3>
        <p>Ответ собирается из карточек атласа. Бесплатный Gemini отвечает только после ключа в этом браузере и отдельного разрешения. Диагноз по этой форме не ставится.</p>
      </article>
      ${explainBox()}${foot()}`;
}

function renderFavorites() {
    const favs = loadFavs();
    const teeth = (manifest.teeth || []).filter((entry) => favs.teeth.includes(entry.id));
    const structures = (manifest.structures || []).filter((entry) => favs.structures.includes(entry.id) && !missingModels.has(entry.file));
    const toothRows = teeth.map((entry) => `<button type="button" class="structure" data-act="tooth" data-id="${esc(entry.id)}"><b>${esc(entry.title)}</b><small>зуб ${esc(entry.fdi || '')}</small></button>`).join('');
    const structureRows = structures.map((entry) => `<button type="button" class="structure" data-act="open-structure" data-id="${esc(entry.id)}"><b>${esc(entry.title)}</b><small>${esc(systemById(entry.system)?.title || '')}</small></button>`).join('');
    if (!toothRows && !structureRows) {
        return `<p class="lead">Избранное пусто. На открытой модели кнопка «В избранное» сохраняет её в этом браузере.</p>${foot()}`;
    }
    return `<p class="lead">Сохранено в этом браузере.</p>
      ${structureRows ? `<h3>Органы и кости</h3><div class="grid">${structureRows}</div>` : ''}
      ${toothRows ? `<h3>Зубы</h3><div class="grid">${toothRows}</div>` : ''}${foot()}`;
}

function renderDental() {
    const opened = Object.keys(progress?.teeth || {}).length;
    const total = manifest.teeth.length || 1;
    return `<section class="hero">
      <div>
        <p class="kicker">Челюстно-лицевая область</p>
        <h2>Сканы зубов</h2>
        <p class="lead">Открыто ${opened} из ${total} моделей. Слои, срезы, патологии и экзамен работают на этих сканах.</p>
      </div>
    </section>
    <div class="grid modules">${MODULES.map((item) => `<button type="button" class="module" data-act="module" data-id="${item.id}">${icon(item.id)}<span class="module-copy"><b>${esc(item.title)}</b><span>${esc(item.text)}</span></span></button>`).join('')}</div>
    ${foot()}`;
}

function renderSystem() {
    const system = systemById(state.systemId);
    if (!system) return renderHome();
    const openable = Boolean(structureFor(system.id));
    return `<article class="card">
      <h3>${esc(system.title)}</h3>
      <p>${esc(system.latin)}. ${esc(system.english)}.</p>
      <p>${esc(system.text)}</p>
      <p class="note">${esc(system.missing)}</p>
      <p>${esc(system.needed)}</p>
      ${system.openModule ? `<div class="wrap"><button type="button" data-act="module" data-id="${esc(system.openModule)}">${esc(system.openLabel)}</button></div>` : ''}
    </article>
    ${openable ? '' : '<p class="note">3D-сцена этой системы не создаётся: файл модели не открылся.</p>'}${foot()}`;
}

function renderStructures() {
    const system = systemById(state.systemId);
    const list = structuresFor(state.systemId);
    return `<p class="lead">${esc(system?.title || 'Модели')}. Открываются только файлы, которые лежат в папке models.</p>
      <div class="grid modules">${list.map((item) => `<button type="button" class="module" data-act="open-structure" data-id="${esc(item.id)}"><span class="module-copy"><b>${esc(item.title)}</b><span>${item.segmented ? 'кости отдельными сетками' : 'одна сетка'}</span></span></button>`).join('')}</div>${foot()}`;
}

function renderStructure() {
    const item = structureFor(state.systemId);
    if (!item) return renderSystem();
    const modes = [['off', 'Целиком'], ['horizontal', 'Горизонтальный'], ['frontal', 'Фронтальный'], ['sagittal', 'Сагиттальный']];
    const parts = item.segmented ? (item.parts || []) : [];
    const cycles = (item.cycles || []).map((id) => CYCLES[id]).filter(Boolean);
    const cycleButtons = cycles.length ? `<div class="chips">${cycles.map((cycle) => `<button type="button" class="chip ${state.cycleId === cycle.id ? 'on' : ''}" data-act="cycle" data-id="${esc(cycle.id)}" aria-pressed="${state.cycleId === cycle.id}">${esc(cycle.title)}</button>`).join('')}</div>
      <p class="note" id="phaseReadout">${state.cycleId ? 'Цикл запускается.' : 'Цикл выключен. Кнопка двигает эти сетки по записанной схеме.'}</p>` : '';
    const partNote = item.cycles
        ? 'Кнопка оставляет одну сетку. Ползунок раздвигает сетки и останавливает цикл. Масштаб и подсветка — учебная схема на записанном расписании, не измеренный объём и не запись пациента.'
        : 'Кнопка оставляет одну кость и ставит на её сетке точку. Это место на сетке, не отдельный бугорок. Ползунок раздвигает сетки от центра и собирает их обратно. Показаны только кости, которые есть в файле.';
    return `${parts.length?`<div class="ink-parts" role="group" aria-label="Выбрать часть модели"><button type="button" class="structure ${!state.isolate?'on':''}" data-act="part" data-id=""><b>Все</b></button>${parts.map(part=>`<button type="button" class="structure ${state.isolate===part.id?'on':''}" data-act="part" data-id="${esc(part.id)}"><b>${esc(part.title)}</b><small>${esc(part.latin)}</small></button>`).join('')}</div>`:''}<article class="card">
      <h3>${esc(item.latin)}. ${esc(item.english)}.</h3>
      <p>${esc(item.caption)}</p>
      <p class="note">${esc(item.source)}. Лицензия ${esc(item.license)}.</p>
    </article>
    ${cycleButtons}
    <div class="chips">${modes.map(([id, label]) => `<button type="button" class="chip ${state.structureClip === id ? 'on' : ''}" data-act="struct-clip" data-id="${id}">${label}</button>`).join('')}</div>
    ${state.structureClip === 'off' ? '' : `<label>Положение плоскости <span id="clipReadout">${state.clipValue.toFixed(2)}</span>
      <input id="clipRange" class="slider" type="range" min="-1.2" max="1.2" step="0.01" value="${state.clipValue}"></label>`}
    ${parts.length ? `<label>Разборка <span id="explodeReadout">${Number(state.explode).toFixed(2)}</span>
      <input id="explodeRange" class="slider" type="range" min="0" max="1" step="0.01" value="${state.explode}" aria-label="Раздвинуть отдельные сетки модели"></label>
      <div class="atlas-reveal" role="group" aria-label="Этапы разборки">
        <button type="button" class="atlas-step" data-explode="0">01 · Вместе</button>
        <button type="button" class="atlas-step" data-explode="0.4">02 · Разборка</button>
        <button type="button" class="atlas-step" data-explode="0.8">03 · Детали</button>
      </div>
      <p class="atlas-model-note">Подлинные отдельные сетки из файла · не гистологические слои</p>

      <p class="note">${partNote}</p>` : '<p class="note">Отдельные части на этой сетке не подписаны и не выбираются. Срез режет всю модель.</p>'}
      ${explainBox()}${foot()}`;
}

function renderAnatomy() {
    const entry = tooth();
    const marks = entry?.landmarks || [];
    const current = marks.find((item) => item.name === state.landmark);
    const info = current ? describeLandmark(current.name) : {
        title: entry?.title || 'Зуб',
        place: 'Наружная поверхность скана: коронка и корень одной сеткой.',
        role: 'Модель нужна, чтобы выучить форму и названия ориентиров.',
        histo: 'Отдельные сетки эмали, дентина и пульпы в этом файле не размечены.',
        clinical: 'Выберите ориентир в списке или нажмите на ближайшую точку модели.'
    };
    return `${toothChips()}${surfaceButtons(entry)}
      <div class="grid">${marks.map((item) => `<button type="button" class="structure ${item.name === state.landmark ? 'on' : ''}" data-act="landmark" data-id="${esc(item.name)}"><b>${esc(item.name)}</b><small>Ориентир на модели</small></button>`).join('')}</div>
      ${marks.length ? '' : '<p class="note">Для этого скана пока нет размеченных ориентиров. Поверхности переключаются кнопками выше, ткани описаны в разделе «Послойное строение».</p>'}
      ${infoCard(info)}${foot()}`;
}

function renderLayers() {
    const entry = tooth();
    const tissue = TISSUES.find((item) => item.id === state.tissueId) || TISSUES[0];
    const hasMesh = Boolean(layerMap[tissue.id]?.length);
    const anyMesh = TISSUES.some((item) => layerMap[item.id]?.length);
    const bands = TISSUES.map((item) => `<button type="button" class="band ${item.id === tissue.id ? 'on' : ''}" data-act="tissue" data-id="${item.id}" style="--swatch:${TISSUE_TONE[item.id]}">
          <b>${esc(item.title)}</b><small>${layerMap[item.id]?.length ? 'Сетка есть' : LAYER_SCENE[item.id].tone}</small>
        </button>`).join('');
    return `${toothChips()}
      <div class="atlas-model-note">${anyMesh ? 'В файле подтверждены отдельные именованные сетки.' : 'СХЕМА + СКАН · Внутренние ткани не сегментированы. Цветные карточки ниже — учебные описания, не 3D-слои.'}</div>
      <p class="lead">Глубина двигает срез по модели: от бугров к верхушке. Прозрачность гасит саму оболочку. Учебная визуализация, не сегментация этого скана.</p>
      <label>Глубина среза <span id="layerReadout">${esc(tissue.title)}</span>
        <input id="layerDepth" class="slider" type="range" min="0" max="1" step="0.01" value="${state.layerDepth}" aria-label="Глубина среза по зубу">
      </label>
      <label>Прозрачность оболочки <span id="shellReadout">${state.shellOpacity.toFixed(2)}</span>
        <input id="shellRange" class="slider" type="range" min="0.2" max="1" step="0.01" value="${state.shellOpacity}" aria-label="Прозрачность оболочки зуба">
      </label>
      ${anyMesh ? `<label>Раздвинуть сетки файла <span id="explodeReadout">${state.explode.toFixed(2)}</span>
        <input id="explodeRange" class="slider" type="range" min="0" max="1" step="0.01" value="${state.explode}">
      </label>` : ''}
      <div class="core">${bands}</div>
      ${hasMesh ? `<div class="wrap"><button type="button" data-act="isolate" data-id="${tissue.id}">Оставить только этот слой</button><button type="button" data-act="isolate" data-id="">Показать все слои</button></div>` : `<p class="note">В файле ${esc(entry?.file || '')} нет отдельной сетки «${esc(tissue.title)}». Ползунок меняет оболочку скана и не называется гистологическим срезом.</p>`}
      ${infoCard(tissue)}${foot()}`;
}

function renderSection() {
    const named = Boolean(tooth()?.axes);
    const modes = [
        ['mesiodistal', named ? 'Продольное' : 'По оси Z'],
        ['buccolingual', named ? 'Поперечное' : 'По оси X'],
        ['horizontal', 'Горизонтальное'],
        ['vertical', named ? 'Вертикальное' : 'По вестибулярной оси']
    ];
    const plane = {
        mesiodistal: 'M40 6 V74',
        buccolingual: 'M8 40 H72',
        horizontal: 'M10 34 H70',
        vertical: 'M40 6 V74'
    }[state.clipMode] || 'M10 34 H70';
    return `${toothChips()}
      <p class="lead">Виртуальный срез настоящей сетки. Второе окно смотрит вдоль плоскости. Внутренние ткани на этих сканах не сегментированы.</p>
      <div class="slicer">
        <svg class="plane" viewBox="0 0 80 80" aria-hidden="true">
          <path d="M30 8 H50 Q66 12 62 30 V48 Q58 72 40 74 Q22 72 18 48 V30 Q14 12 30 8" fill="none" stroke="currentColor" stroke-width="1.6"/>
          <path d="${plane}" stroke="#d7b48a" stroke-width="2.4" stroke-linecap="round"/>
        </svg>
        <div class="dicom">
          <canvas id="sliceView" width="320" height="320" aria-label="Учебный срез модели"></canvas>
          <span class="dicom-tag tl">${esc(tooth()?.fdi || '')}</span>
          <span class="dicom-tag tr">УЧЕБНЫЙ СРЕЗ</span>
          <span class="dicom-tag bl" id="sliceCoord">${state.clipValue.toFixed(2)}</span>
          <span class="dicom-tag br">${state.sliceMark ? esc(state.sliceMark) : 'клик — метка'}</span>
        </div>
      </div>
      <div class="chips">${modes.map(([id, label]) => `<button type="button" class="chip ${state.clipMode === id ? 'on' : ''}" data-act="clip-mode" data-id="${id}">${label}</button>`).join('')}</div>
      <label>Положение плоскости <span id="clipReadout">${state.clipValue.toFixed(2)}</span>
        <input id="clipRange" class="slider" type="range" min="-1.2" max="1.2" step="0.01" value="${state.clipValue}">
      </label>
      <p class="note" id="clipStory">${esc(clipStory())}</p>
      <div class="wrap">
        <button type="button" data-act="clip-reset">Сбросить сечение</button>
        <button type="button" data-act="auto-slice" aria-pressed="${state.autoSlice}">${state.autoSlice ? 'Остановить автослайдер' : 'Автослайдер'}</button>
        <button type="button" data-act="slice-xray" aria-pressed="${state.sliceXray}">${state.sliceXray ? 'Обычный срез' : 'Показать как на снимке'}</button>
      </div>
      <p class="note">${named ? 'Оси взяты из разметки этого зуба.' : 'Анатомические оси этого скана ещё не размечены, поэтому плоскости идут по осям сцены.'} Окно среза — учебная визуализация, не DICOM-файл.</p>
      ${foot()}`;
}

function renderFormula() {
    const rows = state.dentition === 'primary' ? primaryRows() : permanentRows();
    const visible = rows.filter((row, index) => {
        if (state.jaw === 'upper') return index < 2;
        if (state.jaw === 'lower') return index >= 2;
        return true;
    });
    const info = fdiInfo(state.formulaCode);
    const linked = modelFor(state.formulaCode);
    const grids = visible.map((row) => `<div class="fdi ${state.dentition === 'primary' ? 'primary' : ''}">${row.map((code) =>
        `<button type="button" class="${String(code) === state.formulaCode ? 'on' : ''}" data-act="fdi" data-id="${code}">${code}</button>`).join('')}</div>`).join('');
    const modelNote = !linked
        ? 'Отдельной 3D-модели этого номера в библиотеке нет.'
        : linked.kind === 'own'
            ? 'К этому номеру привязан собственный скан.'
            : `В библиотеке есть скан зуба ${linked.entry.fdi}. Его можно открыть как образец формы, это не отдельная сетка номера ${state.formulaCode}.`;
    return `<div class="chips">
        <button type="button" class="chip ${state.dentition === 'permanent' ? 'on' : ''}" data-act="dentition" data-id="permanent">Постоянные</button>
        <button type="button" class="chip ${state.dentition === 'primary' ? 'on' : ''}" data-act="dentition" data-id="primary">Молочные</button>
        <button type="button" class="chip ${state.jaw === 'all' ? 'on' : ''}" data-act="jaw" data-id="all">Обе челюсти</button>
        <button type="button" class="chip ${state.jaw === 'upper' ? 'on' : ''}" data-act="jaw" data-id="upper">Верхняя</button>
        <button type="button" class="chip ${state.jaw === 'lower' ? 'on' : ''}" data-act="jaw" data-id="lower">Нижняя</button>
      </div>
      ${grids}
      ${info ? `<article class="card"><h3>${esc(info.code)} · ${esc(info.title)}</h3>
        <p><b>Тип.</b> ${esc(info.type)}, ${esc(info.dentition)} прикус.</p>
        <p><b>Корни.</b> ${esc(info.roots)}. <b>Каналы.</b> ${esc(info.canals)}</p>
        <p><b>Поверхности.</b> ${esc(info.surfaces)}</p>
        <p><b>Прорезывание.</b> ${esc(info.eruption)}</p>
        <p><b>Особенности.</b> ${esc(info.anatomy)}</p>
        <p><b>Клиника.</b> ${esc(info.clinical)}</p>
        <p class="note">${esc(modelNote)}</p>
        ${linked && linked.kind !== 'own' ? `<button type="button" data-act="show-sample">Показать скан зуба ${esc(linked.entry.fdi)}</button>` : ''}
      </article>` : ''}
      <p class="note">Полных моделей верхней и нижней дуги в библиотеке нет, поэтому формула собрана как интерактивная схема FDI, а не как расставленные в ряд фиктивные зубы.</p>
      ${foot()}`;
}

function renderOcclusion() {
    const item = OCCLUSION.find((lesson) => lesson.id === state.occlusionId) || OCCLUSION[0];
    return `<div class="grid">${OCCLUSION.map((lesson) => `<button type="button" class="structure ${lesson.id === item.id ? 'on' : ''}" data-act="occlusion" data-id="${lesson.id}"><b>${esc(lesson.title)}</b></button>`).join('')}</div>
      <article class="card"><h3>${esc(item.title)}</h3><p>${esc(item.text)}</p></article>
      <p class="note">Скрыть одну челюсть нельзя: второй дуги в файлах нет. Показан нижний первый моляр, у которого размечены бугры и ямки.</p>${foot()}`;
}

function renderPrimary() {
    const row = PRIMARY_ROWS[state.primaryIndex] || PRIMARY_ROWS[0];
    const babies = manifest.teeth.filter((item) => item.dentition === 'primary');
    return `${babies.length ? toothChips(babies) : ''}
      <p class="lead">Сравнение по учебным признакам. Молочные модели — левая сторона, лицензия CC BY, University of Dundee. Зубы 64, 65, 74 и 75 весят от 14 до 24 МБ и скачиваются только после отдельной кнопки.</p>
      <div class="grid">${PRIMARY_ROWS.map((item, index) => `<button type="button" class="structure ${index === state.primaryIndex ? 'on' : ''}" data-act="primary" data-id="${index}"><b>${esc(item.title)}</b></button>`).join('')}</div>
      <article class="card"><h3>${esc(row.title)}</h3>
        <p><b>Молочный.</b> ${esc(row.primary)}</p>
        <p><b>Постоянный.</b> ${esc(row.permanent)}</p>
        <div class="wrap">
          <button type="button" data-act="primary-model">Показать молочный моляр 74</button>
          <button type="button" data-act="tooth" data-id="m36">Показать постоянный моляр 36</button>
        </div>
      </article>${foot()}`;
}

function renderPathology() {
    const stage = DOSSIER_STAGES[state.dossierStage] || DOSSIER_STAGES[0];
    const item = PATHOLOGY.find((lesson) => lesson.id === state.pathologyId) || PATHOLOGY[0];
    const fork = state.dossierFork;
    return `<p class="study-line">${STUDY_LINE}</p>
      <p class="lead">Досье зуба ${esc(tooth()?.fdi || '')}. Кольцо меняет размер очага на этом скане.</p>
      <div class="depth" role="list">${DOSSIER_STAGES.map((step, index) => `<button type="button" class="depth-step ${index === state.dossierStage ? 'on' : ''}" data-act="dossier-stage" data-id="${index}"><b>${index + 1}</b><span>${esc(step.title)}</span></button>`).join('')}</div>
      <p>Ткань: ${esc(stage.tissue)}.</p>
      <div class="chips">${DOSSIER_MARKS.map(([id, title]) => `<button type="button" class="chip ${id === state.pathologyId ? 'on' : ''}" data-act="pathology" data-id="${id}">${esc(title)}</button>`).join('')}</div>
      <div class="wrap">
        <button type="button" data-act="dossier-loupe" aria-pressed="${state.dossierLoupe}">Лупа</button>
        <button type="button" data-act="dossier-cut" aria-pressed="${state.dossierCut}">Срез</button>
        <button type="button" data-act="dossier-probe">Зонд</button>
        <button type="button" data-act="dossier-fork">Развилка</button>
        <button type="button" data-act="path-xray" aria-pressed="${state.pathXray}">${state.pathXray ? 'Обычный свет' : 'Плотность на скане'}</button>
      </div>
      ${state.pathXray ? '<p class="note">Схема плотности, не рентгенограмма.</p>' : ''}
      ${state.dossierProbe ? `<p>Зонд: ${esc(stage.tissue)}. Сетка на слои не сегментирована.</p>` : ''}
      ${state.dossierCut ? `<div class="dicom"><canvas id="sliceView" width="320" height="320" aria-label="Срез через очаг"></canvas></div>` : ''}
      ${fork ? `<div class="stack">
        <p>Три похожих учебных состояния. Выберите одно.</p>
        ${(fork.options || []).map((option) => `<button type="button" data-act="fork-pick" data-id="${option.id}">${esc(option.text)}</button>`).join('')}
        ${fork.result ? `<p>${esc(fork.result)}</p>` : ''}
      </div>` : ''}
      <article class="card"><h3>${esc(item.title)}</h3>
        <p>${esc(item.area)}</p>
        <p>${esc(item.clinical)}</p>
        <p class="note">${esc(item.differential)}</p>
      </article>${foot()}`;
}

function renderRadio() {
    if (platesState === 'loading') return '<p class="lead" role="status">Загружаем каталог снимков…</p>';
    if (platesState === 'error') return '<p class="lead">Не удалось загрузить каталог снимков.</p><button type="button" class="btn primary" data-act="retry-plates">Повторить</button>';
    const types = [
        ['periapical', 'Периапикальный'],
        ['bitewing', 'Прикусной'],
        ['panoramic', 'Панорамный'],
        ['pair', 'Находка и соседний кадр']
    ].filter(([id]) => platesOf(id).length);
    const plate = currentPlate();
    if (!types.length || !plate) {
        return `<p class="study-line">${STUDY_LINE}</p><p class="lead">Открытой рентгенограммы в папке media нет.</p><button type="button" data-act="nav" data-id="clinical">К клинической анатомии</button>`;
    }
    const frames = platesOf(plate.type);
    const steps = plate.read || [];
    const orderLine = state.plateOrder >= 0 && steps[state.plateOrder] ? steps[state.plateOrder] : '';
    const same = frames.filter((item) => item.id !== plate.id);
    return `<p class="study-line">${STUDY_LINE}</p>
      <div class="chips">${types.map(([id, title]) => `<button type="button" class="chip ${id === plate.type ? 'on' : ''}" data-act="radio-type" data-id="${id}">${title}</button>`).join('')}</div>
      <div class="chips">${frames.map((item, index) => `<button type="button" class="chip ${item.id === plate.id ? 'on' : ''}" data-act="plate" data-id="${item.id}">Кадр ${index + 1}</button>`).join('')}</div>
      <div class="wrap">
        <button type="button" data-act="plate-labels" aria-pressed="${state.plateLabels}">${state.plateLabels ? 'Скрыть подписи' : 'Подписи'}</button>
        <button type="button" data-act="plate-order">Порядок</button>
        <button type="button" data-act="plate-quiz">Проверка</button>
        ${same.length ? `<button type="button" data-act="plate-compare" aria-pressed="${state.plateCompare}">Сравнение</button>` : ''}
        <button type="button" data-act="plate-negative" aria-pressed="${state.plateNegative}">Негатив</button>
        <button type="button" data-act="plate-ruler" aria-pressed="${state.plateRuler}">Линейка</button>
        ${plate.fdi ? `<button type="button" data-act="plate-tooth" data-id="${esc(plate.fdi)}">К зубу ${esc(plate.fdi)}</button>` : ''}
      </div>
      <label>Яркость <span id="brightReadout">${state.plateBright.toFixed(2)}</span>
        <input id="plateBright" class="slider" type="range" min="0.4" max="1.8" step="0.02" value="${state.plateBright}">
      </label>
      <label>Контраст <span id="contrastReadout">${state.plateContrast.toFixed(2)}</span>
        <input id="plateContrast" class="slider" type="range" min="0.6" max="1.8" step="0.02" value="${state.plateContrast}">
      </label>
      <p id="plateNote">${esc(orderLine || plate.caption)}</p>
      ${state.plateQuiz ? `<p>Без подписей: нажмите точку «${esc(plate.points.find((point) => point.id === state.plateQuiz)?.label || '')}».</p>` : ''}
      ${state.answer ? `<p>${esc(state.answer)}</p>` : ''}
      <p class="note">${esc(plate.source)}. ${esc(plate.license)}.</p>
      <ol class="list">${steps.map((line) => `<li>${esc(line)}</li>`).join('')}</ol>`;
}

function marginSvg(id) {
    const paths = {
        chamfer: 'M6 8 H34 Q48 8 54 22 H74',
        shoulder: 'M6 8 H36 V24 H74',
        bevel: 'M6 8 H32 V20 L46 28 H74',
        knife: 'M6 10 H40 L70 28'
    };
    return `<svg class="margin-svg" viewBox="0 0 80 36" aria-hidden="true"><path d="${paths[id]}" fill="none" stroke="currentColor" stroke-width="2"/></svg>`;
}

function toothClass(entry) {
    const code = String(entry?.fdi || '');
    const pos = Number(code.slice(-1));
    const primary = Number(code[0]) >= 5;
    if (primary && (pos === 4 || pos === 5)) return 'молочный моляр';
    if (pos <= 2) return 'резец';
    if (pos === 3) return 'клык';
    if (pos <= 5) return 'премоляр';
    return 'моляр';
}

function renderPrep() {
    const entry = tooth();
    const step = PREP_STEPS.find((item) => item.id === state.prepId) || PREP_STEPS[0];
    const heavyWait = entry?.heavy && !heavyReady.has(entry.id);
    const left = state.marginPos < 0.5 ? 'chamfer' : 'bevel';
    const right = state.marginPos < 0.5 ? 'shoulder' : 'knife';
    const near = state.marginPos < 0.5 ? left : right;
    const nearName = MARGIN_TYPES.find((item) => item.id === near);
    const faults = [
        ['undercut', 'Поднутрение'],
        ['thin', 'Тонкий край'],
        ['neck', 'Срез слишком близко к шейке']
    ];
    return `${toothChips(manifest.teeth)}
      <p class="study-line">${STUDY_LINE}</p>
      <p class="antique">Зуб ${esc(entry?.fdi || '')}</p>
      <p class="lead">${esc(toothClass(entry))}. Скан на столе. Отдельного ролика этого класса с открытой лицензией в папке нет, поэтому кнопки «Смотреть» нет.</p>
      ${heavyWait ? '<p>Сначала подтвердите загрузку скана. Ролик и скан до этого не начинаются.</p>' : ''}
      <div class="index">${PREP_STEPS.map((item) => `<button type="button" class="${item.id === step.id ? 'on' : ''}" data-act="prep" data-id="${item.id}"><b>${esc(item.title)}</b></button>`).join('')}</div>
      <article class="card"><h3>${esc(step.title)}</h3><p>${esc(step.text)}</p></article>
      ${step.id === 'occlusal' ? `<p>Учебная толщина: 1,5–2 мм с жевательной поверхности, около 1–1,5 мм по стенке. Это ориентир, не замер сетки.</p>
        <label>Схематический срез <span id="prepReadout">${state.prepValue.toFixed(2)}</span><input id="prepRange" class="slider" type="range" min="-0.2" max="1.15" step="0.01" value="${state.prepValue}"></label>` : ''}
      ${step.id === 'margin' || step.id === 'compare' ? `<label>Нить уступа <span>${state.marginPos.toFixed(2)}</span>
          <input id="marginRange" class="slider" type="range" min="0.08" max="0.92" step="0.01" value="${state.marginPos}">
        </label>
        <div class="thread" aria-hidden="true"><i style="left:${Math.round(state.marginPos * 100)}%"></i></div>
        <div class="wrap">${marginSvg(left)}<span>Слева</span>${marginSvg(right)}<span>Справа</span></div>
        <p>Чертёж ближе к нити: ${state.marginQuiz ? 'имя скрыто' : esc(nearName?.title || '')}. Отдельная коронка не моделируется.</p>
        <button type="button" data-act="margin-quiz">${state.marginQuiz ? 'Имя скрыто' : 'Узнать уступ'}</button>
        ${state.marginQuiz ? `<div class="stack">${MARGIN_TYPES.map((item) => `<button type="button" data-act="margin-pick" data-id="${item.id}">${esc(item.title)}</button>`).join('')}</div>` : ''}
        ${state.marginPick ? `<p>${state.marginPick === near ? `Верно: ${esc(nearName?.title || '')}.` : 'Неверно. Слева и справа два разных контура, имя возвращается к нити.'}</p>` : ''}` : ''}
      ${step.id === 'axial' ? `<div class="stack">
          <p>${state.faultShown ? 'Пометка: поднутрение.' : 'Пометка погасла.'}</p>
          ${faults.map(([id, title]) => `<button type="button" data-act="fault-pick" data-id="${id}">${esc(title)}</button>`).join('')}
          ${state.faultPick ? `<p>${state.faultPick === 'undercut' ? 'Верно: стенка заходит под себя.' : 'Неверно. Верная пометка этого кадра — поднутрение.'}</p>` : ''}
        </div>` : ''}
      ${foot()}`;
}

function practiceCard(){
  const bank=examPool.filter(q=>['roots','clinical'].includes(q.type));
  const size=bank.length+1, index=inkCardIndex%size, q=index?bank[index-1]:null;
  const question=q?.prompt||'Какая кость выделена?', answer=q?q.options.find(o=>o.id===q.answer)?.text||'': 'Нижняя челюсть', explanation=q?.explain||'Непарная кость лицевого отдела черепа. Движется в височно-нижнечелюстных суставах.';
  return `<section class="ink-practice"><h2>Карточки</h2><p class="ink-small">${index+1} / ${size}</p><button class="ink-flip" type="button" data-ink-card aria-label="Перевернуть карточку" aria-pressed="false"><span class="ink-flip-inner"><span class="ink-flip-front" aria-hidden="false"><small>ВОПРОС</small>${q?'':'<img src="./media/ink/practice-mandible-ink.png" alt="Выделенная кость черепа">'}<b>${esc(question)}</b><small>Коснись карточки</small></span><span class="ink-flip-back" aria-hidden="true"><small>ОТВЕТ</small><b>${esc(answer)}</b><span>${esc(explanation)}</span></span></span></button><button type="button" class="ink-primary" data-act="ink-card-next">Следующая <span>→</span></button><p class="ink-small">Самопроверка · результат экзамена не меняется</p></section>`;
}
function renderExam(){
    if(!examSession){
        return `${practiceCard()}<h2>Экзамены</h2><p class="lead">На вопрос 45 секунд. Моляры 64, 65, 74 и 75 в экзамен по зубам не входят.</p>
          <div class="index">
            <button type="button" data-act="exam-start" data-id="teeth"><b>Экзамен по зубам</b><small>восемь вопросов</small></button>
            <button type="button" data-act="exam-start" data-id="skeletal"><b>Экзамен по скелету</b><small>кость и точка</small></button>
            ${platesState === 'ready' ? '<button type="button" data-act="exam-start" data-id="reading"><b>Чтение снимка</b><small>восемь вопросов</small></button>' : platesState === 'loading' ? '<button type="button" disabled><b>Чтение снимка</b><small>Загрузка каталога снимков…</small></button>' : '<button type="button" data-act="retry-plates"><b>Чтение снимка</b><small>Не удалось загрузить · повторить</small></button>'}
            <button type="button" data-act="exam-start" data-id="dossier"><b>Развилка досье</b><small>один вопрос</small></button>
            <button type="button" data-act="exam-start" data-id="margin"><b>Уступ фантома</b><small>один вопрос</small></button>
            ${progress.mistakes.length ? `<button type="button" data-act="exam-retry"><b>Повторить ошибки</b><small>${progress.mistakes.length}</small></button>` : ''}
          </div>${foot()}`;
    }
    const question = currentQuestion(examSession);
    if (!question) {
        const result = gradeExam(examSession);
        if (!examSession.stored) {
            examSession.stored = true;
            recordExam(progress, result);
            persist();
        }
        return `<section class="hero result">
          ${ring(result.percent, `Результат ${result.percent} процентов`, 108)}
          <div>
            <p class="kicker">${esc(result.grade)}</p>
            <h2>${result.score} из ${result.total}</h2>
            <p class="lead">${result.missed.length ? 'Ниже вопросы, которые стоит открыть ещё раз.' : 'Все ответы этой попытки верные.'}</p>
          </div>
        </section>
          ${result.missed.length ? `<h2>Разбор ошибок</h2><ul class="list">${result.missed.map((item) => `<li><b>${esc(item.prompt)}</b> ${esc(item.explain)}</li>`).join('')}</ul>` : ''}
          <div class="wrap"><button type="button" data-act="exam-start" data-id="${esc(examSession.scope || 'teeth')}">Новый экзамен</button>
          ${result.missed.length ? '<button type="button" data-act="exam-retry">Повторить ошибки</button>' : ''}</div>${foot()}`;
    }
    return `<div class="exam-head">
        ${timerRing(examSeconds)}
        <div><p class="kicker">Вопрос ${examSession.index + 1} из ${examSession.items.length}</p><h2>${esc(question.prompt)}</h2></div>
      </div>
      <div class="stack">${question.options.map((item) => {
        let cls = 'opt';
        if (examSession.answered && item.id === question.answer) cls += ' good';
        else if (examSession.answered && item.id === examSession.picked) cls += ' bad';
        return `<button type="button" class="${cls}" data-act="exam-answer" data-id="${item.id}" ${examSession.answered ? 'disabled' : ''}>${esc(item.text)}</button>`;
    }).join('')}</div>
      ${examSession.answered ? `<p class="note">${esc(question.explain)}</p><button type="button" data-act="exam-next">${examSession.index + 1 >= examSession.items.length ? 'К результату' : 'Дальше'}</button>` : ''}`;
}

function renderProgress() {
    const teeth = Object.keys(progress.teeth).length;
    const structures = Object.keys(progress.structures).length;
    const modules = Object.keys(progress.modules).length;
    const openedModules=MODULES.filter(m=>Number(progress.modules[m.id]||0)>0).length;
    const modulesPercent=Math.round(openedModules/Math.max(1,MODULES.length)*100);
    const percent = progress.answered ? Math.round((progress.correct / progress.answered) * 100) : 0;
    const weak = weakTopics(progress);
    return `<section class="hero">
        ${progressInk(modulesPercent,'открытых учебных модулей',openedModules+' / '+MODULES.length)}
        <div class="stats">
          <div class="stat"><b>${teeth}</b><span class="muted">зубов</span></div>
          <div class="stat"><b>${structures}</b><span class="muted">структур</span></div>
          <div class="stat"><b>${modules}</b><span class="muted">модулей</span></div>
        </div>
      </section>
      <article class="card"><h3>Экзамены</h3>
        <p>Верных ответов: ${progress.correct} из ${progress.answered} (${percent}%).</p>
        ${progress.exams.length ? `<ul class="list">${progress.exams.slice(0, 6).map((item) => `<li>${esc(item.grade)}: ${item.score}/${item.total}</li>`).join('')}</ul>` : '<p class="note">Экзамен ещё не пройден.</p>'}
      </article>
      <article class="card"><h3>Слабые темы</h3>
        ${weak.length ? `<ul class="list">${weak.map(([topic, count]) => `<li>${esc(topic)} — ${count}</li>`).join('')}</ul>` : '<p class="note">Ошибок пока нет. Они появятся после экзамена.</p>'}
      </article>
      <p class="note">Прогресс хранится на этом устройстве${telegram.userId ? ` и привязан к Telegram id ${esc(telegram.userId)}` : ''}. Внутри Telegram дополнительно пишется в CloudStorage, если клиент его отдаёт.</p>
      <div class="wrap"><button type="button" data-act="admin">Правка каталога</button></div>${foot()}`;
}

function adminSource(kind, id) {
    const list = kind === 'structures' ? catalogFile.structures : catalogFile.teeth;
    return (list || []).find((entry) => entry.id === id) || null;
}

function adminLive(kind, id) {
    const list = kind === 'structures' ? manifest.structures : manifest.teeth;
    return (list || []).find((entry) => entry.id === id) || null;
}

function adminMatch(entry, query) {
    if (!query) return true;
    return [entry.title, entry.latin, entry.english, entry.fdi, entry.file].some((field) => norm(field).includes(query));
}

function editWord(count) {
    const n = Math.abs(count) % 100;
    const n1 = n % 10;
    if (n > 10 && n < 20) return 'правок';
    if (n1 === 1) return 'правка';
    if (n1 > 1 && n1 < 5) return 'правки';
    return 'правок';
}

function adminHitsHtml() {
    const query = norm(state.adminQuery);
    const structures = (manifest.structures || []).filter((entry) => adminMatch(entry, query));
    const teeth = (manifest.teeth || []).filter((entry) => adminMatch(entry, query));
    const row = (kind, entry, meta) => {
        const edited = Boolean(catalogEdits[kind]?.[entry.id]);
        return `<button type="button" class="structure ${edited ? 'on' : ''}" data-act="admin-open" data-kind="${esc(kind)}" data-id="${esc(entry.id)}"><b>${esc(entry.title)}</b><small>${esc(meta)}${edited ? ' · правка в браузере' : ''}</small></button>`;
    };
    const structureRows = structures.map((entry) => row('structures', entry, `${systemById(entry.system)?.title || entry.system} · ${entry.file}`)).join('');
    const toothRows = teeth.map((entry) => row('teeth', entry, `зуб ${entry.fdi || entry.id} · ${entry.file}`)).join('');
    return `<h3>Органы и кости</h3>
      <div class="grid">${structureRows || '<p class="note">В записанных органах такого совпадения нет.</p>'}</div>
      <h3>Зубы</h3>
      <div class="grid">${toothRows || '<p class="note">В записанных зубах такого совпадения нет.</p>'}</div>`;
}

function renderAdminList() {
    const edits = countEdits(catalogEdits);
    return `<p class="lead">Меняются название, подпись и система у записи, которая уже есть в файле. Новый GLB отсюда не добавляется. Сейчас в браузере ${edits} ${editWord(edits)}.</p>
      <form id="adminFind" class="ask find" role="search">
        <input id="adminFilter" type="search" maxlength="80" placeholder="Название, латынь, номер зуба или имя файла" value="${esc(state.adminQuery)}" autocomplete="off" aria-label="Найти запись каталога">
      </form>
      <div class="wrap">
        <button type="button" data-act="admin-download">Скачать манифест</button>
        <button type="button" data-act="admin-reset-all">Вернуть все записи из файла</button>
      </div>
      <p class="note" id="adminNote">${esc(state.adminNote || 'Правка остаётся в этом браузере. Файл models/manifest.json на диске не меняется. Скачанный JSON можно положить на его место вручную.')}</p>
      <div id="adminHits">${adminHitsHtml()}</div>${foot()}`;
}

function renderAdminForm() {
    const source = adminSource(state.adminKind, state.adminId);
    const live = adminLive(state.adminKind, state.adminId);
    if (!source || !live) return renderAdminList();
    const fields = state.adminKind === 'structures' ? STRUCTURE_FIELDS : TOOTH_FIELDS;
    const input = (name, label) => `<label>${label}<input name="${name}" maxlength="${name === 'title' ? 80 : 120}" value="${esc(live[name] || '')}"${name === 'title' ? ' required' : ''}></label>`;
    const systemField = state.adminKind === 'structures'
        ? `<label>Система<select name="system">${SYSTEMS.map((item) => `<option value="${esc(item.id)}"${item.id === live.system ? ' selected' : ''}>${esc(item.title)}</option>`).join('')}</select></label>`
        : '';
    const absent = state.adminKind === 'structures' && missingModels.has(live.file);
    return `<article class="card">
        <h3>${esc(source.title)}</h3>
        <p>Файл ${esc(source.file)}. Другой файл из этой формы не выбирается.</p>
        <p class="note">${esc(source.source || '')}. Лицензия ${esc(source.license || '')}.</p>
      </article>
      <form id="catalogForm" class="catalog">
        ${input('title', 'Название')}
        ${fields.includes('latin') ? input('latin', 'Латынь') : ''}
        ${fields.includes('english') ? input('english', 'Английский') : ''}
        ${systemField}
        <label>Подпись<textarea name="caption" maxlength="700" rows="5">${esc(live.caption || '')}</textarea></label>
        <div class="wrap">
          <button class="btn primary" type="submit">Сохранить в этом браузере</button>
          <button type="button" data-act="admin-reset-one" data-kind="${esc(state.adminKind)}" data-id="${esc(state.adminId)}">Вернуть запись из файла</button>
          ${absent ? '' : `<button type="button" data-act="admin-show" data-kind="${esc(state.adminKind)}" data-id="${esc(state.adminId)}">Открыть модель</button>`}
        </div>
      </form>
      <p class="note" id="adminNote">${esc(state.adminNote || 'Лицензия и имя файла остаются как в архиве. Сохранение не отправляет данные на сервер.')}</p>${foot()}`;
}

function renderAdmin() {
    return state.adminId ? renderAdminForm() : renderAdminList();
}

function syncCatalog() {
    manifest.structures = JSON.parse(JSON.stringify(catalogFile.structures || []));
    manifest.teeth = JSON.parse(JSON.stringify(catalogFile.teeth || []));
    catalogEdits = applyEdits(manifest, catalogEdits, SYSTEMS.map((item) => item.id));
    const stored = saveEdits(catalogEdits);
    const present = manifest.structures.filter((entry) => !missingModels.has(entry.file));
    examPool = buildPool(manifest.teeth || [], present);
    return stored;
}

function renderPanel(keepScroll) {
    const scroll = panel.scrollTop;
    header();
    const views = {
        home: renderHome, catalog: renderCatalog, 'ink-study':renderInkStudy, 'ink-skull':renderInkSkull, dental: renderDental, system: renderSystem, structures: renderStructures, structure: renderStructure, anatomy: renderAnatomy, layers: renderLayers, section: renderSection,
        formula: renderFormula, occlusion: renderOcclusion, primary: renderPrimary,
        pathology: renderPathology, radio: renderRadio, prep: renderPrep, exam: renderExam, progress: renderProgress, admin: renderAdmin,
        systems: renderSystems, 'anatomy-desk': renderAnatomyDesk, physiology: renderPhysiology, clinical: renderClinical, tutor: renderTutorPage, favorites: renderFavorites
    };
    const retainHome=state.moduleId==='home'&&inkHomeBinding&&panel.querySelector('#inkFigure')&&keepScroll;
    if(!retainHome){
      inkHomeBinding?.destroy();inkHomeBinding=null;
      panel.innerHTML = (views[state.moduleId] || renderHome)();
      if(state.moduleId==='home')inkHomeBinding=bindInkHome(panel,telegram);
    }
    if (['systems','catalog'].includes(state.moduleId)) paintSearch();
    bindSystemSwipe(panel,delta=>{inkSystemIndex=(inkSystemIndex+delta+SYSTEMS.length)%SYSTEMS.length;refresh({keepScroll:true})});
    panel.querySelector('[data-ink-card]')?.addEventListener('click',e=>{const b=e.currentTarget,on=b.getAttribute('aria-pressed')!=='true';b.setAttribute('aria-pressed',String(on));b.querySelector('.ink-flip-front')?.setAttribute('aria-hidden',String(on));b.querySelector('.ink-flip-back')?.setAttribute('aria-hidden',String(!on))});
    bindAtlasMotion(panel);
    const strip=panel.querySelector('.ink-parts'),active=strip?.querySelector('.on');
    if(strip&&active)strip.scrollLeft=Math.max(0,active.offsetLeft-strip.offsetLeft-(strip.clientWidth-active.clientWidth)/2);
    renderTools();
    syncViewerChrome();
    show3d(wants3d());
    if (keepScroll) panel.scrollTop = scroll;
    else {
        panel.scrollTop = 0;
        panel.classList.remove('in');
        void panel.offsetWidth;
        panel.classList.add('in');
    }
}

function bindCycle(item) {
    const cycle = item?.cycles?.includes(state.cycleId) ? CYCLES[state.cycleId] : null;
    if (!cycle) state.cycleId = '';
    viewer?.setCycle(cycle || null);
    viewer?.onPhase((phase) => {
        const readout = document.getElementById('phaseReadout');
        if (!phase) {
            if (readout) readout.textContent = 'Цикл выключен. Кнопка двигает эти сетки по записанной схеме.';
            if (item?.caption) captionEl.textContent = item.caption;
            return;
        }
        const line = `${phase.title}. ${phase.span}`;
        if (readout) readout.textContent = line;
        captionEl.textContent = line;
    });
}

async function present(token) {
    if (state.moduleId === 'radio') {
        const plate = currentPlate();
        if (!plate) { show3d(false); return; }
        showFilm();
        const partner = state.plateCompare
            ? platesOf(plate.type).find((item) => item.id !== plate.id) || null
            : null;
        const api = ensurePlate();
        await api.setPlate(plate, partner);
        api.setView({
            brightness: state.plateBright,
            contrast: state.plateContrast,
            negative: state.plateNegative,
            labels: state.plateLabels,
            quiz: Boolean(state.plateQuiz),
            order: state.plateOrder,
            curtain: state.plateCompare ? 0.5 : 1,
            ruler: state.plateRuler
        });
        captionEl.textContent = plate.caption;
        return;
    }
    if (state.moduleId !== 'structure') viewer?.setCycle(null);
    if (!wants3d()) {
        show3d(false);
        return;
    }
    if (state.moduleId === 'structure') {
        const item = structureFor(state.systemId);
        if (!item) {
            show3d(false);
            return;
        }
        const part = (item.parts || []).find((bone) => bone.id === state.isolate);
        await showEntry(item, {
            frame: true,
            camera: 'direction',
            direction: item.face || [0, 0.22, -1],
            clip: state.structureClip === 'off' ? null : { normal: structNormal(), constant: state.clipValue },
            landmark: state.explode ? '' : (part?.title || ''),
            labels: !state.explode && part ? 'selected' : 'off',
            spin: state.spin,
            explode: item.segmented ? state.explode : 0,
            caption: item.caption
        }, token);
        bindCycle(item);
        if (!state.cycleId) viewer?.setExplode?.(item.segmented ? state.explode : 0);
        if (state.isolate && !state.cycleId) viewer?.applyLayers(state.isolate);
        return;
    }
    const entry = tooth();
    if (state.moduleId === 'anatomy') {
        await showEntry(entry, {
            camera: 'home',
            landmark: state.landmark,
            labels: state.labelsOn ? 'all' : (state.landmark ? 'selected' : 'off'),
            spin: state.spin
        }, token);
        return;
    }
    if (state.moduleId === 'layers') {
        const tissue = TISSUES.find((item) => item.id === state.tissueId) || TISSUES[0];
        const scene = LAYER_SCENE[tissue.id] || LAYER_SCENE.enamel;
        const anyMesh = TISSUES.some((item) => layerMap[item.id]?.length);
        await showEntry(entry, {
            frame: true,
            shot: scene.shot,
            clip: layerClip(),
            labels: 'off',
            spin: state.spin,
            explode: anyMesh ? state.explode : 0,
            opacity: anyMesh ? state.layerOpacity : null,
            focus: tissue.id,
            shellOpacity: state.shellOpacity,
            caption: `${tissue.title}. Срез учебной модели, не отдельная сетка ткани.`
        }, token);
        if (state.isolate) viewer?.applyLayers(state.isolate);
        viewer?.setClip(layerClip());
        viewer?.setShellOpacity?.(state.shellOpacity);
        return;
    }
    if (state.moduleId === 'section') {
        await showEntry(entry, { camera: 'home', section: true, labels: state.labelsOn ? 'all' : 'off', spin: state.spin }, token);
        paintSectionSlice();
        if (state.autoSlice) runAutoSlice();
        return;
    }
    if (state.moduleId === 'occlusion') {
        const lesson = OCCLUSION.find((item) => item.id === state.occlusionId) || OCCLUSION[0];
        const molar = manifest.teeth.find((item) => item.id === 'm36');
        await showEntry(molar, {
            frame: true,
            camera: lesson.camera || 'occlusal',
            landmark: lesson.landmark || '',
            labels: lesson.landmark ? 'selected' : 'off',
            caption: 'Нижний первый моляр, зуб 36'
        }, token);
        return;
    }
    if (state.moduleId === 'pathology') {
        const stage = DOSSIER_STAGES[state.dossierStage] || DOSSIER_STAGES[0];
        const lesson = PATHOLOGY.find((item) => item.id === (state.pathologyId || stage.lesion)) || PATHOLOGY[0];
        const shot = state.dossierLoupe
            ? { camera: 'occlusal', distance: 1.7, lookAt: [0, 0.4, 0] }
            : pathologyShot(lesson);
        await showEntry(entry, {
            frame: true,
            shot,
            labels: 'off',
            caption: state.pathXray
                ? 'Схема плотности, не рентгенограмма.'
                : `${lesson.title}. Учебная метка на скане зуба ${entry.fdi}.`,
            lesion: lesionSpec(lesson, stage.stage),
            clip: state.dossierCut ? { normal: [0, -1, 0], constant: 0.2 } : null,
            look: state.pathXray ? { mode: 'xray', exposure: 1 } : null
        }, token);
        if (state.dossierCut) paintSectionSlice();
        return;
    }
    if (state.moduleId === 'prep') {
        const step = PREP_STEPS.find((item) => item.id === state.prepId) || PREP_STEPS[0];
        const clip = step.id === 'occlusal'
            ? { normal: [0, -1, 0], constant: state.prepValue }
            : step.clip;
        const marks = entry?.landmarks || [];
        await showEntry(entry, {
            frame: true,
            camera: step.id === 'start' ? 'home' : 'occlusal',
            clip,
            landmark: step.id === 'start' && marks[0] ? marks[0].name : '',
            labels: step.id === 'start' && marks.length ? 'selected' : 'off',
            caption: `Фантом зуба ${entry.fdi}. ${step.title}. Не клиническое препарирование.`
        }, token);
        return;
    }
    if (state.moduleId === 'formula' && state.showFormulaModel) {
        const linked = modelFor(state.formulaCode);
        if (!linked) return;
        const kind = linked.kind === 'own' ? `Скан зуба ${linked.entry.fdi}` : `Образец формы: скан зуба ${linked.entry.fdi}, не отдельная модель номера ${state.formulaCode}`;
        await showEntry(linked.entry, { frame: true, camera: 'home', caption: kind, labels: 'off' }, token);
        return;
    }
    if (state.moduleId === 'primary' && state.showPrimaryModel) {
        const target = tooth();
        await showEntry(target, { frame: true, camera: 'home', labels: 'off' }, token);
        return;
    }
    if (state.moduleId === 'exam' && examSession) {
        const question = currentQuestion(examSession);
        if (!question) return;
        if (question.type === 'film') {
            showFilm();
            const plate = plates.find((item) => item.id === question.plateId) || plates[0];
            if (plate) {
                const api = ensurePlate();
                await api.setPlate(plate, null);
                api.setView({
                    labels: Boolean(examSession.answered),
                    quiz: false,
                    order: -1,
                    curtain: 1,
                    ruler: false,
                    brightness: 1,
                    contrast: 1,
                    negative: false
                });
                captionEl.textContent = examSession.answered ? plate.caption : 'Прочитайте кадр и выберите ответ';
            }
            return;
        }
        if (question.structureId) {
            const target = (manifest.structures || []).find((item) => item.id === question.structureId);
            if (!target) return;
            state.isolate = '';
            state.explode = 0;
            await showEntry(target, {
                frame: true,
                camera: 'direction',
                direction: target.face || [0, 0.2, 1],
                landmark: question.landmark,
                hideText: !examSession.answered,
                labels: 'selected',
                explode: 0,
                caption: examSession.answered ? target.title : 'Осмотрите модель и выберите ответ'
            }, token);
            return;
        }
        const target = manifest.teeth.find((item) => item.id === question.toothId) || entry;
        await showEntry(target, {
            frame: true,
            camera: question.camera || 'home',
            landmark: question.type === 'landmark' ? question.landmark : '',
            hideText: !examSession.answered,
            labels: question.type === 'landmark' ? 'selected' : 'off',
            caption: examSession.answered ? target.title : 'Осмотрите модель и выберите ответ'
        }, token);
    }
}

function refresh(options = {}) {
    const token = ++viewToken;
    renderPanel(options.keepScroll);
    return present(token).catch((error) => console.error(error));
}

function tutorCards() {
    const cards = [];
    const entry = tooth();
    const info = entry ? fdiInfo(entry.fdi) : null;
    if (entry && info) {
        cards.push({
            title: entry.title,
            text: `${info.anatomy || ''} ${info.clinical || ''} ${info.canals || ''} ${info.roots || ''}`
        });
    }
    if (state.moduleId === 'radio') {
        const plate = currentPlate();
        if (plate) cards.push({ title: plate.caption, text: `${(plate.read || []).join(' ')} ${STUDY_LINE}` });
    }
    if (state.moduleId === 'prep') {
        const step = PREP_STEPS.find((item) => item.id === state.prepId);
        if (step) cards.push({ title: step.title, text: `${step.text} ${STUDY_LINE}` });
    }
    if (state.moduleId === 'pathology') {
        const stage = DOSSIER_STAGES[state.dossierStage];
        if (stage) cards.push({ title: stage.title, text: `${stage.tissue}. Сетка на слои не сегментирована. ${STUDY_LINE}` });
    }
    if (state.moduleId === 'structure') {
        const item = structureFor(state.systemId);
        if (item) {
            cards.push({ title: item.title, text: `${item.latin || ''} ${item.english || ''} ${item.caption || ''}` });
            (item.parts || []).forEach((part) => {
                const latin = part.latin || '';
                const english = part.english || '';
                const text = english.includes(latin) ? english : [latin, english].filter(Boolean).join(', ');
                cards.push({ title: part.title, text });
            });
        }
    }
    return searchCards([
        ...cards,
        ...PATHOLOGY.map((item) => ({ title: item.title, text: `${item.differential} ${item.diagnosis}` }))
    ]);
}

async function ask(question) {
    return askTutor({
        question,
        cards: tutorCards(),
        manifest,
        curriculumAnswer
    });
}

function openExam(retry, scope = 'teeth') {
    const kept = retry ? (examSession?.scope || 'teeth') : (scope || 'teeth');
    if (!retry && kept === 'reading') {
        examSession = readingSession(plates);
        if (!examSession?.items?.length) {
            examSession = null;
            return;
        }
        startClock();
        return;
    }
    if (!retry && kept === 'dossier') {
        examSession = createSession([dossierQuestion()], { count: 1 });
        examSession.scope = 'dossier';
        startClock();
        return;
    }
    if (!retry && kept === 'margin') {
        examSession = createSession([marginQuestion()], { count: 1 });
        examSession.scope = 'margin';
        startClock();
        return;
    }
    const ids = retry ? progress.mistakes.map((item) => item.id) : null;
    const source = retry
        ? [...examPool, ...readingPool(plates), dossierQuestion(), marginQuestion()]
        : examPool.filter((item) => (scope === 'skeletal' ? item.structureId : !item.structureId && item.type !== 'film'));
    examSession = createSession(source, { count: 8, onlyIds: ids });
    if (examSession) examSession.scope = kept;
    if (!examSession.items.length) {
        examSession = null;
        return;
    }
    startClock();
}

document.body.addEventListener('click', (event) => {
    const target = event.target.closest('[data-act]');
    if (!target) return;
    const { act, id } = target.dataset;
    if (act === 'retry-boot') { boot(); return; }
    if (bootState !== 'ready') return;
    if (act === 'retry-plates') { loadPlates(); return; }
    if (act === 'load-heavy') {
        if (heavyPending) heavyReady.add(heavyPending);
        heavyPending = '';
        closeHeavyGate();
        refresh();
        return;
    }
    if (act === 'skip-heavy') {
        heavyPending = '';
        closeHeavyGate();
        const shown = viewer?.entry();
        if (shown && manifest.teeth.some((item) => item.id === shown.id)) state.toothId = shown.id;
        else if (state.moduleId === 'primary') state.showPrimaryModel = false;
        else if (state.moduleId === 'formula') state.showFormulaModel = false;
        else state.toothId = 'm36';
        refresh();
        return;
    }
    if (act === 'restore-gl') {
        glLost = false;
        closeGlNote();
        try { viewer?.destroy(); } catch (error) { console.warn(error); }
        viewer = null;
        refresh();
        return;
    }
    if (act === 'find') {
        const hit = searchHits[Number(id)];
        if (!hit) return;
        openFind(hit);
        refresh();
        return;
    }
    if(act==='ink-card-next'){inkCardIndex++;refresh({keepScroll:true});return;}
    if(act==='ink-system-prev'||act==='ink-system-next'){
      inkSystemIndex=(inkSystemIndex+(act==='ink-system-next'?1:-1)+SYSTEMS.length)%SYSTEMS.length;refresh({keepScroll:true});return;
    }
    if(act==='ink-study'){state.systemId=id;state.moduleId='ink-study';refresh();return;}
    if(act==='ink-skull'){inkPart='';state.moduleId='ink-skull';refresh();return;}
    if(act==='ink-skull-select'){inkPart=id;refresh({keepScroll:true});return;}
    if (act === 'system') {
        state.explain = false;
        state.answer = '';
        if(state.moduleId==='ink-study')inkReturn='ink-study';
        state.systemId = id;
        state.isolate = '';
        state.cycleId = '';
        showSystem(id);
        refresh();
        return;
    }
    if (act === 'nav') {
        inkReturn='';
        stopClock();
        stopAutoSlice();
        state.cycleId = '';
        state.explain = id === 'tutor';
        state.answer = '';
        if (id !== 'exam') examSession = null;
        if (id === 'home') state.moduleId = 'home';
        else if (id === 'anatomy') state.moduleId = 'anatomy-desk';
        else if (id === 'systems') { state.moduleId = 'systems'; state.query=''; }
        else if(id==='catalog') state.moduleId='catalog';
        else if (id === 'histology') {
            state.systemId = 'histology';
            state.moduleId = 'system';
        } else if (id === 'neuro') {
            state.systemId = 'neuro';
            state.moduleId = 'system';
        } else if (id === 'physiology') state.moduleId = 'physiology';
        else if (id === 'clinical') state.moduleId = 'clinical';
        else if (id === 'tutor') state.moduleId = 'tutor';
        else if (id === 'exam') state.moduleId = 'exam';
        else if (id === 'favorites') state.moduleId = 'favorites';
        else if (id === 'progress') state.moduleId = 'progress';
        refresh();
        return;
    }
    if (act === 'physio') {
        const entry = (manifest.structures || []).find((item) => item.id === id);
        if (!entry || missingModels.has(entry.file)) return;
        state.systemId = entry.system;
        state.structureId = entry.id;
        state.cycleId = target.dataset.cycle || '';
        state.moduleId = 'structure';
        state.structureClip = 'off';
        state.explode = 0;
        state.isolate = '';
        state.spin = false;
        refresh();
        return;
    }
    if (act === 'fav') {
        const mark = favTarget();
        if (mark) toggleFav(mark.kind, mark.id);
        refresh({ keepScroll: true });
        return;
    }
    if (act === 'admin') {
        state.moduleId = 'admin';
        state.adminId = '';
        state.adminNote = '';
        refresh();
        return;
    }
    if (act === 'admin-open') {
        state.moduleId = 'admin';
        state.adminKind = target.dataset.kind === 'teeth' ? 'teeth' : 'structures';
        state.adminId = id;
        state.adminNote = '';
        refresh();
        return;
    }
    if (act === 'admin-reset-one') {
        const kind = target.dataset.kind === 'teeth' ? 'teeth' : 'structures';
        const written = writeEntry(catalogEdits, kind, id, null);
        catalogEdits = written.edits;
        syncCatalog();
        state.adminNote = written.stored
            ? 'Запись снова как в файле.'
            : 'Браузер не записал сброс. После перезагрузки правка может вернуться.';
        refresh({ keepScroll: true });
        return;
    }
    if (act === 'admin-reset-all') {
        catalogEdits = { structures: {}, teeth: {} };
        const stored = syncCatalog();
        state.adminId = '';
        state.adminNote = stored
            ? 'Все правки этого браузера сняты. Каталог снова как в файле.'
            : 'Браузер не записал сброс.';
        refresh();
        return;
    }
    if (act === 'admin-download') {
        downloadManifest(manifest);
        state.adminNote = 'Манифест скачан. Файл в папке models сам не заменился.';
        const note = document.getElementById('adminNote');
        if (note) note.textContent = state.adminNote;
        return;
    }
    if (act === 'admin-show') {
        const kind = target.dataset.kind === 'teeth' ? 'teeth' : 'structures';
        const entry = adminLive(kind, id);
        if (!entry) return;
        if (kind === 'teeth') {
            state.toothId = entry.id;
            state.systemId = 'dental';
            state.moduleId = 'anatomy';
            state.landmark = '';
            state.isolate = '';
        } else if (!missingModels.has(entry.file)) {
            state.isolate = '';
            state.cycleId = '';
            state.systemId = entry.system;
            state.structureId = entry.id;
            state.moduleId = 'structure';
            state.structureClip = 'off';
            state.explode = 0;
        } else return;
        refresh();
        return;
    }
    if (act === 'module' || act === 'tab') {
        stopClock();
        state.moduleId = id;
        state.explain = false;
        state.answer = '';
        if (act === 'module' && progress) markModule(progress, id);
        persist();
        if (id !== 'exam') examSession = null;
        if (id !== 'section') stopAutoSlice();
        if (id !== 'primary' && id !== 'formula') {
            const current = manifest?.teeth.find((item) => item.id === state.toothId);
            if (current?.dentition === 'primary') state.toothId = 'm36';
        }
        refresh();
        return;
    }
    if (act === 'tooth') {
        state.toothId = id;
        state.landmark = '';
        state.isolate = '';
        state.explain = false;
        if (state.moduleId === 'primary') state.showPrimaryModel = true;
        if (['favorites','home','anatomy-desk','catalog'].includes(state.moduleId)) state.moduleId = 'anatomy';
        refresh();
        return;
    }
    if (act === 'landmark') {
        state.landmark = id;
        state.explain = false;
        state.answer = '';
        if (progress) markStructure(progress, state.toothId, id);
        persist();
        refresh({ keepScroll: true });
        return;
    }
    if (act === 'tissue') {
        state.tissueId = id;
        state.explain = false;
        const tissue = TISSUES.find((item) => item.id === id);
        const scene = LAYER_SCENE[id] || LAYER_SCENE.enamel;
        state.layerDepth = scene.depth;
        state.layerCut = scene.clip ? 'tissue' : 'peel';
        if (progress && tissue) markStructure(progress, state.toothId, tissue.title);
        persist();
        refresh({ keepScroll: true });
        return;
    }
    if (act === 'isolate') {
        state.isolate = id;
        viewer?.applyLayers(id || null);
        refresh({ keepScroll: true });
        return;
    }
    if (act === 'camera') {
        const api = viewer;
        if (!api) return;
        if (id === 'home') api.frameHome();
        else if (id === 'front') api.frameDirection([0, 0.15, 1]);
        else if (id === 'top') api.frameDirection([0, 1, 0]);
        else if (id === 'left') api.frameDirection([-1, 0.15, 0]);
        else if (id === 'right') api.frameDirection([1, 0.15, 0]);
        else api.frameNamed(id);
        return;
    }
    if (act === 'spin') {
        state.spin = !state.spin;
        viewer?.setAutoRotate(state.spin);
        refresh({ keepScroll: true });
        return;
    }
    if (act === 'labels') {
        state.labelsOn = !state.labelsOn;
        viewer?.setLabelsMode(state.labelsOn ? 'all' : (state.landmark ? 'selected' : 'off'));
        refresh({ keepScroll: true });
        return;
    }
    if (act === 'reset-cam') {
        const question = state.moduleId === 'exam' ? currentQuestion(examSession) : null;
        const item = question?.structureId
            ? (manifest.structures || []).find((entry) => entry.id === question.structureId)
            : state.moduleId === 'structure' ? structureFor(state.systemId) : null;
        if (item?.face) viewer?.frameDirection(item.face);
        else viewer?.frameHome();
        return;
    }
    if (act === 'open-structure') {
        const fromInkSkull=state.moduleId==='ink-skull';
        if(fromInkSkull)inkReturn='ink-skull';
        const selectedInk=fromInkSkull?inkPart:'';
        const chosen = (manifest.structures || []).find((entry) => entry.id === id);
        if (chosen) state.systemId = chosen.system;
        state.structureId = id;
        state.moduleId = 'structure';
        state.structureClip = 'off';
        state.explode = 0;
        state.isolate = (chosen?.parts||[]).some(part=>part.id===selectedInk)?selectedInk:'';
        state.cycleId = '';
        refresh();
        return;
    }
    if (act === 'part') {
        state.cycleId = '';
        state.isolate = state.isolate === id ? '' : id;
        refresh({ keepScroll: true });
        return;
    }
    if (act === 'cycle') {
        if (state.cycleId === id) state.cycleId = '';
        else {
            state.cycleId = id;
            state.explode = 0;
            state.isolate = '';
            state.spin = false;
        }
        refresh({ keepScroll: true });
        return;
    }
    if (act === 'struct-clip') {
        state.structureClip = id;
        refresh({ keepScroll: true });
        return;
    }
    if (act === 'clip-mode') {
        state.clipMode = id;
        state.clipOn = true;
        refresh({ keepScroll: true });
        return;
    }
    if (act === 'clip-reset') {
        state.clipValue = 0.15;
        state.clipMode = 'horizontal';
        state.clipOn = true;
        refresh({ keepScroll: true });
        return;
    }
    if (act === 'fdi') {
        state.formulaCode = id;
        const info = fdiInfo(id);
        if (info && progress) markStructure(progress, `fdi-${id}`, info.title);
        const linked = modelFor(id);
        state.showFormulaModel = Boolean(linked && linked.kind === 'own');
        if (linked && linked.kind === 'own') state.toothId = linked.entry.id;
        persist();
        refresh({ keepScroll: true });
        return;
    }
    if (act === 'dentition') {
        state.dentition = id;
        state.formulaCode = id === 'primary' ? '55' : '36';
        state.showFormulaModel = id === 'permanent';
        refresh();
        return;
    }
    if (act === 'jaw') {
        state.jaw = id;
        refresh({ keepScroll: true });
        return;
    }
    if (act === 'show-sample') {
        const linked = modelFor(state.formulaCode);
        state.showFormulaModel = Boolean(linked);
        if (linked) state.toothId = linked.entry.id;
        refresh({ keepScroll: true });
        return;
    }
    if (act === 'occlusion') {
        state.occlusionId = id;
        refresh();
        return;
    }
    if (act === 'primary') {
        state.primaryIndex = Number(id);
        refresh({ keepScroll: true });
        return;
    }
    if (act === 'primary-model') {
        const baby = manifest.teeth.find((item) => item.fdi === '74') || manifest.teeth.find((item) => item.dentition === 'primary');
        state.showPrimaryModel = true;
        if (baby) state.toothId = baby.id;
        refresh({ keepScroll: true });
        return;
    }
    if (act === 'pathology') {
        state.pathologyId = id;
        state.dossierFork = '';
        refresh();
        return;
    }
    if (act === 'dossier-stage') {
        state.dossierStage = Number(id);
        const stage = DOSSIER_STAGES[state.dossierStage] || DOSSIER_STAGES[0];
        state.pathologyId = stage.lesion;
        state.lesionStage = stage.stage;
        state.dossierProbe = false;
        refresh();
        return;
    }
    if (act === 'dossier-loupe') {
        state.dossierLoupe = !state.dossierLoupe;
        refresh({ keepScroll: true });
        return;
    }
    if (act === 'dossier-cut') {
        state.dossierCut = !state.dossierCut;
        refresh({ keepScroll: true });
        return;
    }
    if (act === 'dossier-probe') {
        state.dossierProbe = true;
        refresh({ keepScroll: true });
        return;
    }
    if (act === 'dossier-fork') {
        state.dossierFork = {
            answer: 'spot',
            options: [
                { id: 'spot', text: 'Пятно в эмали' },
                { id: 'wedge', text: 'Клиновидный дефект' },
                { id: 'wear', text: 'Стираемость' }
            ],
            result: ''
        };
        refresh({ keepScroll: true });
        return;
    }
    if (act === 'fork-pick') {
        const fork = state.dossierFork;
        if (!fork) return;
        const signs = {
            spot: 'Пятно: меловое изменение эмали без полости.',
            wedge: 'Клин сидит у шейки, не в фиссуре.',
            wear: 'Стираемость плоская, на рабочем крае.'
        };
        state.dossierFork = { options: [], result: signs[id] || signs.spot, answer: fork.answer };
        refresh({ keepScroll: true });
        return;
    }
    if (act === 'radio-type') {
        state.radioType = id;
        state.plateId = platesOf(id)[0]?.id || '';
        state.plateCompare = false;
        state.plateOrder = -1;
        state.answer = '';
        refresh();
        return;
    }
    if (act === 'plate') {
        state.plateId = id;
        state.plateOrder = -1;
        state.answer = '';
        refresh();
        return;
    }
    if (act === 'plate-labels') {
        state.plateLabels = !state.plateLabels;
        refresh({ keepScroll: true });
        return;
    }
    if (act === 'plate-order') {
        const plate = currentPlate();
        const count = plate?.read?.length || 0;
        state.plateOrder = count ? (state.plateOrder + 1) % count : -1;
        refresh({ keepScroll: true });
        return;
    }
    if (act === 'plate-quiz') {
        const plate = currentPlate();
        const point = plate?.points?.[0];
        state.plateLabels = false;
        state.plateQuiz = point?.id || '';
        state.answer = '';
        refresh({ keepScroll: true });
        return;
    }
    if (act === 'plate-compare') {
        state.plateCompare = !state.plateCompare;
        refresh({ keepScroll: true });
        return;
    }
    if (act === 'plate-negative') {
        state.plateNegative = !state.plateNegative;
        refresh({ keepScroll: true });
        return;
    }
    if (act === 'plate-ruler') {
        state.plateRuler = !state.plateRuler;
        refresh({ keepScroll: true });
        return;
    }
    if (act === 'plate-tooth') {
        const linked = modelFor(id);
        if (!linked) return;
        state.toothId = linked.entry.id;
        state.moduleId = 'anatomy';
        state.landmark = '';
        refresh();
        return;
    }
    if (act === 'margin-quiz') {
        state.marginQuiz = !state.marginQuiz;
        state.marginPick = '';
        refresh({ keepScroll: true });
        return;
    }
    if (act === 'margin-pick') {
        state.marginPick = id;
        state.marginQuiz = false;
        refresh({ keepScroll: true });
        return;
    }
    if (act === 'fault-pick') {
        state.faultPick = id;
        state.faultShown = false;
        refresh({ keepScroll: true });
        return;
    }
    if (act === 'radio') {
        state.radioId = id;
        refresh();
        return;
    }
    if (act === 'radio-finding') {
        state.radioFinding = id;
        refresh({ keepScroll: true });
        return;
    }
    if (act === 'prep') {
        state.prepId = id;
        refresh();
        return;
    }
    if (act === 'shot') {
        state.shot = viewer?.capture?.() || '';
        refresh({ keepScroll: true });
        return;
    }
    if (act === 'path-xray') {
        state.pathXray = !state.pathXray;
        refresh({ keepScroll: true });
        return;
    }
    if (act === 'auto-slice') {
        state.autoSlice = !state.autoSlice;
        refresh({ keepScroll: true });
        return;
    }
    if (act === 'slice-xray') {
        state.sliceXray = !state.sliceXray;
        refresh({ keepScroll: true });
        return;
    }
    if (act === 'explain') {
        state.explain = !state.explain;
        refresh({ keepScroll: true });
        return;
    }
    if (act === 'tutor-consent') {
        setTutorConsent(id === 'yes');
        state.answer = '';
        refresh({ keepScroll: true });
        return;
    }
    if (act === 'gemini-forget') {
        setGeminiKey('');
        state.answer = '';
        refresh({ keepScroll: true });
        return;
    }
    if (act === 'exam-start') {
        openExam(false, id || 'teeth');
        refresh();
        return;
    }
    if (act === 'exam-retry') {
        openExam(true);
        refresh();
        return;
    }
    if (act === 'exam-answer') {
        if (!examSession || examSession.answered) return;
        stopClock();
        answerQuestion(examSession, id);
        refresh({ keepScroll: true });
        return;
    }
    if (act === 'exam-next') {
        nextQuestion(examSession);
        if (currentQuestion(examSession)) startClock();
        else stopClock();
        refresh();
    }
});

panel.addEventListener('pointerup', (event) => {
    if (event.target.id !== 'sliceView') return;
    const name = viewer?.pickSlice?.(event.target, event.clientX, event.clientY) || '';
    state.sliceMark = name || 'поверхность без ориентира';
    const tag = document.querySelector('.dicom-tag.br');
    if (tag) tag.textContent = state.sliceMark;
    if (name) viewer.highlight(name);
});

panel.addEventListener('input', (event) => {
    if (event.target.id === 'atlasSearch') {
        state.query = event.target.value;
        paintSearch();
        return;
    }
    if (event.target.id === 'adminFilter') {
        state.adminQuery = event.target.value;
        const box = document.getElementById('adminHits');
        if (box) box.innerHTML = adminHitsHtml();
        return;
    }
    if (event.target.id === 'clipRange') {
        state.clipValue = Number(event.target.value);
        if (state.moduleId === 'structure' && state.structureClip !== 'off') {
            viewer?.setClip({ normal: structNormal(), constant: state.clipValue });
            const readout = document.getElementById('clipReadout');
            if (readout) readout.textContent = state.clipValue.toFixed(2);
        } else {
            state.clipOn = true;
            applySectionClip();
            paintSectionSlice();
        }
    }
    if (event.target.id === 'exposureRange') {
        state.exposure = Number(event.target.value);
        viewer?.setLook?.({ mode: 'xray', exposure: state.exposure });
        const readout = document.getElementById('exposureReadout');
        if (readout) readout.textContent = state.exposure.toFixed(2);
    }
    if (event.target.id === 'radioSplit') {
        state.radioSplit = Number(event.target.value);
        viewer?.setSplit?.({ ratio: state.radioSplit, right: 'xray' });
        syncCurtain(state.radioSplit);
    }
    if (event.target.id === 'compareRange') {
        state.compare = Number(event.target.value);
        viewer?.setSplit?.({ ratio: state.compare, right: state.pathXray ? 'xray' : 'lesion' });
        syncCurtain(state.compare);
    }
    if (event.target.id === 'stageRange') {
        state.lesionStage = Number(event.target.value);
        const lesson = PATHOLOGY.find((item) => item.id === state.pathologyId) || PATHOLOGY[0];
        viewer?.setLesion?.(lesionSpec(lesson));
        const readout = document.getElementById('stageReadout');
        if (readout) readout.textContent = String(state.lesionStage);
    }
    if (event.target.id === 'layerDepth') {
        state.layerDepth = Number(event.target.value);
        state.layerCut = 'peel';
        state.tissueId = tissueForDepth(state.layerDepth);
        viewer?.setClip(peelClip(state.layerDepth));
        const tissue = TISSUES.find((item) => item.id === state.tissueId);
        const readout = document.getElementById('layerReadout');
        if (readout && tissue) readout.textContent = layerMap[tissue.id]?.length ? tissue.title : "Схема: " + tissue.title;
        const tag = document.getElementById('filmTag');
        if (tag && tissue) tag.textContent = layerMap[tissue.id]?.length ? tissue.title : "Схема: " + tissue.title;
        if (tissue) captionEl.textContent = `${tissue.title}. Срез учебной модели, не отдельная сетка ткани.`;
        document.querySelectorAll('.band').forEach((band) => {
            band.classList.toggle('on', band.dataset.id === state.tissueId);
        });
    }
    if (event.target.id === 'shellRange') {
        state.shellOpacity = Number(event.target.value);
        viewer?.setShellOpacity?.(state.shellOpacity);
        const readout = document.getElementById('shellReadout');
        if (readout) readout.textContent = state.shellOpacity.toFixed(2);
    }
    if (event.target.id === 'explodeRange') {
        state.explode = Number(event.target.value);
        if (state.cycleId) {
            state.cycleId = '';
            viewer?.setCycle(null);
            document.querySelectorAll('[data-act="cycle"]').forEach((button) => {
                button.classList.remove('on');
                button.setAttribute('aria-pressed', 'false');
            });
            const readout = document.getElementById('phaseReadout');
            if (readout) readout.textContent = 'Цикл остановлен: сетки раздвигаются.';
        }
        viewer?.setExplode?.(state.explode);
        const readout = document.getElementById('explodeReadout');
        if (readout) readout.textContent = state.explode.toFixed(2);
    }
    if (event.target.id === 'plateBright' || event.target.id === 'plateContrast') {
        if (event.target.id === 'plateBright') state.plateBright = Number(event.target.value);
        else state.plateContrast = Number(event.target.value);
        plateApi?.setView({ brightness: state.plateBright, contrast: state.plateContrast });
        const bright = document.getElementById('brightReadout');
        const contrast = document.getElementById('contrastReadout');
        if (bright) bright.textContent = state.plateBright.toFixed(2);
        if (contrast) contrast.textContent = state.plateContrast.toFixed(2);
    }
    if (event.target.id === 'marginRange') {
        state.marginPos = Number(event.target.value);
        const thread = document.querySelector('.thread i');
        if (thread) thread.style.left = `${Math.round(state.marginPos * 100)}%`;
    }
    if (event.target.id === 'prepRange') {
        state.prepValue = Number(event.target.value);
        viewer?.setClip({ normal: [0, -1, 0], constant: state.prepValue });
        const readout = document.getElementById('prepReadout');
        if (readout) readout.textContent = state.prepValue.toFixed(2);
    }
});

panel.addEventListener('change', (event) => {
    if (event.target.id !== 'layerDepth') return;
    refresh({ keepScroll: true });
});

panel.addEventListener('submit', async (event) => {
    if (event.target.id === 'findForm' || event.target.id === 'adminFind') {
        event.preventDefault();
        return;
    }
    if (event.target.id === 'catalogForm') {
        event.preventDefault();
        const source = adminSource(state.adminKind, state.adminId);
        if (!source) return;
        const fields = state.adminKind === 'structures' ? STRUCTURE_FIELDS : TOOTH_FIELDS;
        const form = new FormData(event.target);
        const draft = Object.fromEntries(fields.map((key) => [key, form.get(key)?.toString() || '']));
        const result = patchFromDraft(source, draft, fields, SYSTEMS.map((item) => item.id));
        if (result.error) {
            state.adminNote = result.error;
            refresh({ keepScroll: true });
            return;
        }
        const written = writeEntry(catalogEdits, state.adminKind, state.adminId, result.patch);
        catalogEdits = written.edits;
        syncCatalog();
        if (!written.stored) state.adminNote = 'Браузер не сохранил правку. Она видна только до перезагрузки.';
        else if (Object.keys(result.patch).length) state.adminNote = 'Запись сохранена в этом браузере. Файл на диске не изменился.';
        else state.adminNote = 'Поля совпадают с файлом. Отдельной правки нет.';
        refresh({ keepScroll: true });
        return;
    }
    if (event.target.id === 'geminiForm') {
        event.preventDefault();
        const key = new FormData(event.target).get('key')?.toString() || '';
        setGeminiKey(key);
        state.answer = key.trim().length >= 10
            ? 'Ключ сохранён в этом браузере. Вопрос уйдёт в Gemini после разрешения.'
            : 'Ключ не сохранён: строка слишком короткая.';
        refresh({ keepScroll: true });
        return;
    }
    if (event.target.id !== 'askForm') return;
    event.preventDefault();
    const question = new FormData(event.target).get('q')?.toString() || '';
    state.answer = 'Собираю объяснение…';
    refresh({ keepScroll: true });
    state.answer = await ask(question);
    refresh({ keepScroll: true });
});

function goHome() {
    inkReturn='';
    if (bootState !== 'ready') { if (bootState === 'error') boot(); return; }
    stopClock();
    stopAutoSlice();
    state.cycleId = '';
    state.moduleId = 'home';
    examSession = null;
    refresh();
}

function goBack() {
    if (bootState !== 'ready') return;
    if(state.moduleId==='home'&&inkHomeBinding?.menuOpen()){inkHomeBinding.closeMenu();return;}
    if(state.moduleId==='ink-skull'){state.moduleId='ink-study';refresh();return;}
    if(state.moduleId==='ink-study'){state.moduleId='systems';refresh();return;}
    if(inkReturn==='ink-skull'&&state.moduleId==='structure'){state.moduleId='ink-skull';inkReturn='';refresh();return;}
    if(inkReturn==='ink-study'&&(['structures','dental'].includes(state.moduleId)||(state.moduleId==='structure'&&structuresFor(state.systemId).length<=1))){state.moduleId='ink-study';inkReturn='';refresh();return;}
    state.cycleId = '';
    if (state.moduleId === 'admin' && state.adminId) {
        state.adminId = '';
        state.adminNote = '';
        refresh();
        return;
    }
    if (state.moduleId === 'structure' && structuresFor(state.systemId).length > 1) {
        state.moduleId = 'structures';
        state.isolate = '';
        state.explode = 0;
        refresh();
        return;
    }
    if (STUDY_MODULES.includes(state.moduleId)) {
        stopClock();
        stopAutoSlice();
        examSession = null;
        state.moduleId = 'dental';
        refresh();
        return;
    }
    goHome();
}

backBtn.addEventListener('click', goBack);
document.getElementById('homeMark').addEventListener('click', goHome);
telegram.bindBack?.(goBack);

function syncProgressIdentity() {
    const identity = telegram.userId || null;
    // Do not mix guest progress with an identified Telegram account.
    if (progress && progressIdentity === identity) return;
    progressIdentity = identity;
    progress = loadProgress(telegram.tg, identity, () => {
        if (progressIdentity !== identity || bootState !== 'ready') return;
        if (state.moduleId === 'progress' || state.moduleId === 'dental' ||
            (state.moduleId === 'exam' && !examSession)) refresh({ keepScroll: true });
    });
    if (bootState === 'ready' && ['progress','dental'].includes(state.moduleId)) refresh({ keepScroll: true });
}
telegram.onAvailable?.(syncProgressIdentity);
async function loadPlates() {
    platesState = 'loading';
    if (state.moduleId === 'radio' || (state.moduleId === 'exam' && !examSession)) refresh({ keepScroll: true });
    try {
        const result = await fetchBounded('./media/plates.json?v=20261216h', {}, 6500, true);
        if (!Array.isArray(result)) throw new Error('plates');
        plates = result;
        if (!state.plateId) state.plateId = plates[0]?.id || '';
        if (plates[0]) state.radioType = plates[0].type;
        platesState = 'ready';
    } catch (error) { platesState = 'error'; }
    if (state.moduleId === 'radio' || (state.moduleId === 'exam' && !examSession)) refresh({ keepScroll: true });
}
async function boot() {
    if (bootState === 'loading' || bootState === 'ready') return;
    bootState = 'loading';
    panel.innerHTML = '<p class="lead" role="status">Загрузка атласа…</p>';
    const rail = document.querySelectorAll('.rail button');
    rail.forEach(button => { button.disabled = true; });
    try {
        const result = await fetchBounded('./models/manifest.json?v=20261216e', {}, 8000, true);
        if (!Array.isArray(result.teeth) || !result.teeth.length || !Array.isArray(result.structures)) {
            throw new Error('manifest');
        }
        manifest = result;
        catalogFile = JSON.parse(JSON.stringify(manifest));
        catalogEdits = loadEdits();
        syncCatalog();
        syncProgressIdentity();
        bootState = 'ready';
        rail.forEach(button => { button.disabled = false; });
        // Render before any remote progress, HEAD probes or radiology catalog.
        refresh();
        requestAnimationFrame(() => {
            confirmFiles(catalogFile.structures).then(missing => {
                if (!missing.length) return;
                missingModels = new Set(missing);
                syncCatalog();
                if (['home','systems','anatomy-desk','structures','favorites'].includes(state.moduleId)) refresh({ keepScroll: true });
            });
            loadPlates();
        });
    } catch (error) {
        console.error(error);
        bootState = 'error';
        panel.innerHTML = '<p class="lead" role="alert">Не удалось загрузить каталог атласа. Проверьте соединение и повторите попытку.</p><button type="button" class="btn primary" data-act="retry-boot">Повторить</button>';
    }
}
boot();
