import { initTelegram } from './telegram.js';
import {
    MODULES, TISSUES, PATHOLOGY, PREP_STEPS, MARGIN_TYPES, OCCLUSION, RADIOLOGY, PRIMARY_ROWS,
    describeLandmark, fdiInfo, permanentRows, primaryRows, curriculumAnswer, searchCards
} from './content.js?v=20261214e';
import { loadProgress, saveProgress, markModule, markTooth, markStructure, recordExam, weakTopics } from './progress.js';
import { buildPool, createSession, currentQuestion, answerQuestion, nextQuestion, gradeExam } from './exam.js';
import { icon } from './js/icons.js';
import { ring, timerRing } from './js/ui.js';

const panel = document.getElementById('panel');
const viewerEl = document.getElementById('viewer');
const toolsEl = document.getElementById('tools');
const loadingEl = document.getElementById('loading');
const captionEl = document.getElementById('caption');
const titleEl = document.getElementById('title');
const eyebrowEl = document.getElementById('eyebrow');
const backBtn = document.getElementById('backBtn');

const telegram = initTelegram();
const state = {
    moduleId: 'home',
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
    sliceMark: ''
};

let manifest = { teeth: [], tutorUrl: '' };
let progress = null;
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
    if (progress) saveProgress(telegram.tg, telegram.userId, progress);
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
    if (['anatomy', 'layers', 'section', 'occlusion', 'pathology', 'radio', 'prep'].includes(state.moduleId)) return true;
    if (state.moduleId === 'exam') return Boolean(examSession && currentQuestion(examSession));
    if (state.moduleId === 'formula') return state.showFormulaModel;
    if (state.moduleId === 'primary') return state.showPrimaryModel;
    return false;
}

function show3d(on) {
    viewerEl.hidden = !on;
    toolsEl.hidden = !on;
    if (on) requestAnimationFrame(() => viewer?.resize());
}

async function ensureViewer() {
    if (!viewer) {
        const mod = await import('./js/viewer.js?v=20261214h');
        viewer = mod.createViewer(document.getElementById('canvasHost'), loadingEl);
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
    const xray = state.moduleId === 'radio' || (state.moduleId === 'pathology' && state.pathXray);
    el.classList.toggle('is-xray', xray);
    el.dataset.frame = state.moduleId === 'radio' ? state.radioId : '';
    const tag = document.getElementById('filmTag');
    if (!tag) return;
    if (state.moduleId === 'radio') {
        const lesson = RADIOLOGY.find((item) => item.id === state.radioId) || RADIOLOGY[0];
        const finding = PATHOLOGY.find((item) => item.id === state.radioFinding);
        tag.hidden = false;
        tag.textContent = finding ? `${lesson.badge || lesson.title} · ${finding.title}` : (lesson.badge || lesson.title);
    } else if (state.moduleId === 'pathology') {
        const lesson = PATHOLOGY.find((item) => item.id === state.pathologyId) || PATHOLOGY[0];
        tag.hidden = false;
        tag.textContent = lesson.title;
    } else if (state.moduleId === 'layers') {
        const tissue = TISSUES.find((item) => item.id === state.tissueId) || TISSUES[0];
        tag.hidden = false;
        tag.textContent = tissue.title;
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
    const api = await ensureViewer();
    if (token !== viewToken) return api;
    show3d(true);
    let loadedNow = false;
    if (api.entry()?.id !== entry.id) {
        layerMap = await api.load(entry) || {};
        loadedNow = api.entry()?.id === entry.id;
        if (loadedNow && progress) {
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
    titleEl.textContent = mod ? mod.title : 'Dental Atlas';
    eyebrowEl.textContent = mod ? 'DENTAL ATLAS' : 'MEDSTUDY';
    const home = state.moduleId === 'home';
    backBtn.hidden = home;
    telegram.setBackVisible?.(!home);
    document.querySelectorAll('[data-tab]').forEach((button) => {
        const tab = button.dataset.tab;
        const on = tab === 'atlas'
            ? STUDY_MODULES.includes(state.moduleId)
            : state.moduleId === tab;
        button.classList.toggle('on', on);
        button.setAttribute('aria-current', on ? 'page' : 'false');
    });
}

function renderTools() {
    if (!wants3d() || state.moduleId === 'exam') {
        toolsEl.innerHTML = state.moduleId === 'exam' && wants3d()
            ? '<button type="button" data-act="reset-cam">Сброс камеры</button>'
            : '';
        return;
    }
    toolsEl.innerHTML = `
      <button type="button" data-act="spin" class="${state.spin ? 'on' : ''}">Автоповорот</button>
      <button type="button" data-act="labels" class="${state.labelsOn ? 'on' : ''}">Подписи</button>
      <button type="button" data-act="reset-cam">Сброс камеры</button>`;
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
    return `<div class="chips">${list.map((item) =>
        `<button type="button" class="chip ${item.id === state.toothId ? 'on' : ''}" data-act="tooth" data-id="${item.id}">${esc(item.short)}</button>`).join('')}</div>`;
}

function infoCard(info) {
    const tutor = /^https:\/\//.test(manifest.tutorUrl || '');
    return `<article class="card">
      <h3>${esc(info.title)}</h3>
      <p><b>Где.</b> ${esc(info.place)}</p>
      <p><b>Функция.</b> ${esc(info.role)}</p>
      <p><b>Гистология.</b> ${esc(info.histo)}</p>
      <p><b>Клиника.</b> ${esc(info.clinical)}</p>
      <button type="button" data-act="explain">${tutor ? 'Объяснить с ИИ' : 'Объяснить'}</button>
      ${state.explain ? `<p class="note">${esc(`${info.title}. ${info.place} ${info.role} На экзамене начните с места и функции, затем назовите клинический смысл: ${info.clinical}`)}</p>
        <form id="askForm" class="ask"><input name="q" maxlength="240" placeholder="Вопрос по этой структуре"><button type="submit">Спросить</button></form>
        ${state.answer ? `<p class="note">${esc(state.answer)}</p>` : ''}` : ''}
    </article>`;
}

function renderHome() {
    const opened = Object.keys(progress?.teeth || {}).length;
    const total = manifest.teeth.length || 1;
    const examPct = progress?.answered ? Math.round((progress.correct / progress.answered) * 100) : 0;
    return `<section class="hero">
      <div>
        <p class="kicker">Стоматологический факультет</p>
        <h2>Анатомия, которую можно повернуть</h2>
        <p class="lead">Сканы зубов, сечения и экзамен. Открыто ${opened} из ${total} моделей.</p>
        <div class="hero-actions">
          <button type="button" class="btn primary" data-act="tab" data-id="anatomy">Открыть атлас</button>
          <button type="button" class="btn" data-act="tab" data-id="exam">Экзамен</button>
        </div>
      </div>
      ${ring(examPct, `Точность экзаменов ${examPct} процентов`)}
    </section>
    <div class="grid modules">${MODULES.map((item) => `<button type="button" class="module" data-act="module" data-id="${item.id}">${icon(item.id)}<span class="module-copy"><b>${esc(item.title)}</b><span>${esc(item.text)}</span></span></button>`).join('')}</div>
    ${foot()}`;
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
      ${hasMesh ? `<div class="wrap"><button type="button" data-act="isolate" data-id="${tissue.id}">Оставить только этот слой</button><button type="button" data-act="isolate" data-id="">Показать все слои</button></div>` : `<p class="note">В файле ${esc(entry?.file || '')} нет отдельной сетки «${esc(tissue.title)}». Ползунки режут и делают прозрачной наружную поверхность. Цветные кнопки выбирают уровень и камеру.</p>`}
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
      <p class="lead">Сравнение по учебным признакам. Молочные модели — левая сторона, лицензия CC BY, University of Dundee.</p>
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
    const item = PATHOLOGY.find((lesson) => lesson.id === state.pathologyId) || PATHOLOGY[0];
    const depthIndex = LESION_DEPTH.findIndex(([id]) => id === item.id);
    const rest = PATHOLOGY.filter((lesson) => !LESION_DEPTH.some(([id]) => id === lesson.id));
    return `<p class="lead">Поражение вырезано на скане: пятно, полость, скол, клин или очаг у верхушки. Стадия меняет размер. Середина ползунка ставит норму слева и поражение справа.</p>
      <div class="depth" role="list">${LESION_DEPTH.map(([id, label], index) => `<button type="button" class="depth-step ${id === item.id ? 'on' : ''} ${depthIndex > index ? 'done' : ''}" data-act="pathology" data-id="${id}"><b>${index + 1}</b><span>${label}</span></button>`).join('')}</div>
      <div class="chips">${rest.map((lesson) => `<button type="button" class="chip ${lesson.id === item.id ? 'on' : ''}" data-act="pathology" data-id="${lesson.id}">${esc(lesson.title)}</button>`).join('')}</div>
      <label>Стадия <span id="stageReadout">${state.lesionStage}</span>
        <input id="stageRange" class="slider" type="range" min="0" max="3" step="1" value="${state.lesionStage}">
      </label>
      <label>Поражение <input id="compareRange" class="slider" type="range" min="0.08" max="0.92" step="0.01" value="${state.compare}" aria-label="Сравнение нормы и поражения"> Норма</label>
      <div class="wrap">
        <button type="button" data-act="path-xray" aria-pressed="${state.pathXray}">${state.pathXray ? 'Обычный свет' : 'Смотреть в рентген-режиме'}</button>
      </div>
      <article class="card"><h3>${esc(item.title)}</h3>
        <p><b>Ткани.</b> ${esc(item.tissue)}</p>
        <p><b>Область.</b> ${esc(item.area)}</p>
        <p><b>Механизм.</b> ${esc(item.mechanism)}</p>
        <p><b>Клиника.</b> ${esc(item.clinical)}</p>
        <p><b>Диагностика.</b> ${esc(item.diagnosis)}</p>
        <p><b>Отличия.</b> ${esc(item.differential)}</p>
        <p><b>Принцип лечения.</b> ${esc(item.treatment)}</p>
        <p class="note">Сводка по учебным описаниям кариеса, пульпита и некариозных поражений. Источники: ВОЗ, Oral health; MSD Manual, Caries. Это не цитата клинической рекомендации и не диагноз.</p>
      </article>${foot()}`;
}

function renderRadio() {
    const item = RADIOLOGY.find((lesson) => lesson.id === state.radioId) || RADIOLOGY[0];
    const densities = [
        ['#f7f4ee', 'Эмаль'],
        ['#d9c7ae', 'Дентин'],
        ['#cbb896', 'Цемент'],
        ['#efeae2', 'Lamina dura'],
        ['#1c2128', 'Пульпа, канал, воздух'],
        ['#2a241c', 'Очаг просветления']
    ];
    const finding = PATHOLOGY.find((lesson) => lesson.id === state.radioFinding);
    return `<p class="lead">Симулятор просмотра. Шейдер показывает толщину оболочки, а не настоящие плотности. Учебная визуализация, не снимок пациента.</p>
      <div class="chips">${RADIOLOGY.map((lesson) => `<button type="button" class="chip ${lesson.id === item.id ? 'on' : ''}" data-act="radio" data-id="${lesson.id}">${esc(lesson.title)}</button>`).join('')}</div>
      <p class="lead">Находка на снимке</p>
      <div class="chips">${RADIO_FINDINGS.map(([id, label]) => `<button type="button" class="chip ${id === state.radioFinding ? 'on' : ''}" data-act="radio-finding" data-id="${id}">${esc(label)}</button>`).join('')}</div>
      ${finding ? `<p class="note">${esc(FILM_SIGN[finding.id] || '')}</p>` : ''}
      <label>Экспозиция <span id="exposureReadout">${state.exposure.toFixed(2)}</span>
        <input id="exposureRange" class="slider" type="range" min="0.45" max="2.1" step="0.01" value="${state.exposure}">
      </label>
      <label>3D <input id="radioSplit" class="slider" type="range" min="0.12" max="0.88" step="0.01" value="${state.radioSplit}" aria-label="Шторка между обычным видом и рентген-режимом"> Рентген</label>
      <div class="wrap"><button type="button" data-act="shot">Сделать снимок</button></div>
      ${state.shot ? `<figure class="plate"><img src="${state.shot}" alt="Учебная визуализация, стоп-кадр модели"><figcaption>Учебная визуализация. Не рентгенограмма пациента. ${esc(item.title)}.</figcaption></figure>` : ''}
      <article class="card"><h3>${esc(item.title)}</h3><p>${esc(item.text)}</p>
        <div class="density">${densities.map(([color, label]) => `<span><i style="background:${color}"></i>${label}</span>`).join('')}</div>
      </article>
      <p class="note">Ключ плотностей описывает настоящий снимок. Картинка в окне — шейдер three.js по открытым примерам Fresnel. Отдельный файл рентгенограммы с проверенной открытой лицензией сюда не подложен.</p>${foot()}`;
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

function renderPrep() {
    const step = PREP_STEPS.find((item) => item.id === state.prepId) || PREP_STEPS[0];
    return `<div class="grid">${PREP_STEPS.map((item) => `<button type="button" class="structure ${item.id === step.id ? 'on' : ''}" data-act="prep" data-id="${item.id}"><b>${esc(item.title)}</b></button>`).join('')}</div>
      <article class="card"><h3>${esc(step.title)}</h3><p>${esc(step.text)}</p>
        ${step.slider ? `<label>Уровень схематического среза <span id="prepReadout">${state.prepValue.toFixed(2)}</span><input id="prepRange" class="slider" type="range" min="-0.2" max="1.15" step="0.01" value="${state.prepValue}"></label>` : ''}
      </article>
      <div class="grid">${MARGIN_TYPES.map((item) => `<article class="card">${marginSvg(item.id)}<h3>${esc(item.title)}</h3><p>${esc(item.text)}</p></article>`).join('')}</div>
      ${foot()}`;
}

function renderExam() {
    if (!examSession) {
        return `<p class="lead">Восемь вопросов по загруженным зубам. На каждый даётся 45 секунд. Подпись скрыта, точка показывает структуру.</p>
          <div class="wrap"><button type="button" data-act="exam-start">Начать экзамен</button>
          ${progress.mistakes.length ? `<button type="button" data-act="exam-retry">Повторить ошибки (${progress.mistakes.length})</button>` : ''}</div>${foot()}`;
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
          <div class="wrap"><button type="button" data-act="exam-start">Новый экзамен</button>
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
    const percent = progress.answered ? Math.round((progress.correct / progress.answered) * 100) : 0;
    const weak = weakTopics(progress);
    return `<section class="hero">
        ${ring(percent, `Точность ${percent} процентов`)}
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
      <p class="note">Прогресс хранится на этом устройстве${telegram.userId ? ` и привязан к Telegram id ${esc(telegram.userId)}` : ''}. Внутри Telegram дополнительно пишется в CloudStorage, если клиент его отдаёт.</p>${foot()}`;
}

function renderPanel(keepScroll) {
    const scroll = panel.scrollTop;
    header();
    const views = {
        home: renderHome, anatomy: renderAnatomy, layers: renderLayers, section: renderSection,
        formula: renderFormula, occlusion: renderOcclusion, primary: renderPrimary,
        pathology: renderPathology, radio: renderRadio, prep: renderPrep, exam: renderExam, progress: renderProgress
    };
    panel.innerHTML = (views[state.moduleId] || renderHome)();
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

async function present(token) {
    if (!wants3d()) {
        show3d(false);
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
        const lesson = PATHOLOGY.find((item) => item.id === state.pathologyId) || PATHOLOGY[0];
        const target = manifest.teeth.find((item) => item.id === lesson.view.toothId) || entry;
        state.toothId = target.id;
        await showEntry(target, {
            frame: true,
            shot: pathologyShot(lesson),
            labels: 'off',
            caption: `${lesson.title}. Учебная метка на здоровом скане, не отдельная модель болезни.`,
            lesion: lesionSpec(lesson),
            split: { ratio: state.compare, right: state.pathXray ? 'xray' : 'lesion' },
            look: state.pathXray ? { mode: 'xray', exposure: state.exposure } : null
        }, token);
        return;
    }
    if (state.moduleId === 'radio') {
        const lesson = RADIOLOGY.find((item) => item.id === state.radioId) || RADIOLOGY[0];
        const finding = PATHOLOGY.find((item) => item.id === state.radioFinding);
        const frame = radioFrame(lesson, finding);
        const molar = manifest.teeth.find((item) => item.id === (finding?.view.toothId || 'm36'));
        await showEntry(molar, {
            frame: true,
            shot: frame.shot,
            clip: frame.clip,
            caption: `Учебная визуализация. ${lesson.badge}${finding ? `. ${finding.title}` : ''}. Не рентгенограмма пациента.`,
            lesion: lesionSpec(finding),
            look: { mode: 'xray', exposure: state.exposure },
            split: { ratio: state.radioSplit, right: 'xray' }
        }, token);
        return;
    }
    if (state.moduleId === 'prep') {
        const step = PREP_STEPS.find((item) => item.id === state.prepId) || PREP_STEPS[0];
        const molar = manifest.teeth.find((item) => item.id === 'm36');
        const clip = step.slider ? { normal: [0, -1, 0], constant: state.prepValue } : step.clip;
        await showEntry(molar, {
            frame: true,
            camera: 'home',
            clip,
            caption: 'Схема уровня снятия тканей на скане зуба 36, не клиническое препарирование'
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

async function ask(question) {
    const entry = tooth();
    const info = fdiInfo(entry?.fdi);
    const cards = searchCards([
        { title: entry?.title || '', text: `${info?.anatomy || ''} ${info?.clinical || ''} ${info?.canals || ''}` },
        ...PATHOLOGY.map((item) => ({ title: item.title, text: `${item.differential} ${item.diagnosis}` }))
    ]);
    const local = curriculumAnswer(question, cards) || 'В карточках атласа нет прямой формулировки. Откройте ткань или ориентир и спросите словами из карточки.';
    const url = manifest.tutorUrl || '';
    if (!/^https:\/\//.test(url)) return local;
    try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 12000);
        const response = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                question,
                tooth: entry?.fdi || '',
                structure: state.landmark || state.tissueId,
                initData: telegram.tg?.initData || ''
            }),
            signal: controller.signal
        });
        clearTimeout(timer);
        if (!response.ok) return `${local}\n\nСервер объяснений не ответил. Выше текст атласа.`;
        const data = await response.json();
        return data.answer || data.text || local;
    } catch (error) {
        console.warn(error);
        return `${local}\n\nСервер объяснений недоступен. Выше текст атласа.`;
    }
}

function openExam(retry) {
    const ids = retry ? progress.mistakes.map((item) => item.id) : null;
    examSession = createSession(examPool, { count: 8, onlyIds: ids });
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
        viewer?.frameHome();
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
        refresh();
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
    if (act === 'exam-start') {
        openExam(false);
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
    if (event.target.id === 'clipRange') {
        state.clipValue = Number(event.target.value);
        state.clipOn = true;
        applySectionClip();
        paintSectionSlice();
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
        if (readout && tissue) readout.textContent = tissue.title;
        const tag = document.getElementById('filmTag');
        if (tag && tissue) tag.textContent = tissue.title;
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
        viewer?.setExplode?.(state.explode);
        const readout = document.getElementById('explodeReadout');
        if (readout) readout.textContent = state.explode.toFixed(2);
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
    if (event.target.id !== 'askForm') return;
    event.preventDefault();
    const question = new FormData(event.target).get('q')?.toString() || '';
    state.answer = 'Собираю объяснение…';
    refresh({ keepScroll: true });
    state.answer = await ask(question);
    refresh({ keepScroll: true });
});

function goHome() {
    stopClock();
    state.moduleId = 'home';
    examSession = null;
    refresh();
}

backBtn.addEventListener('click', goHome);
document.getElementById('homeMark').addEventListener('click', goHome);
telegram.bindBack?.(goHome);

async function boot() {
    panel.innerHTML = '<p class="lead">Загрузка атласа…</p>';
    try {
        const response = await fetch('./models/manifest.json');
        if (!response.ok) throw new Error('manifest');
        manifest = await response.json();
        progress = await loadProgress(telegram.tg, telegram.userId);
        examPool = buildPool(manifest.teeth);
        refresh();
    } catch (error) {
        console.error(error);
        panel.innerHTML = '<p class="lead">Не удалось прочитать models/manifest.json. Откройте атлас через локальный сервер, не как файл с диска.</p>';
    }
}

boot();
