import { initTelegram } from './telegram.js';
import {
    MODULES, TISSUES, PATHOLOGY, PREP_STEPS, MARGIN_TYPES, OCCLUSION, RADIOLOGY, PRIMARY_ROWS,
    describeLandmark, fdiInfo, permanentRows, primaryRows, curriculumAnswer, searchCards
} from './content.js';
import { loadProgress, saveProgress, markModule, markTooth, markStructure, recordExam, weakTopics } from './progress.js';
import { buildPool, createSession, currentQuestion, answerQuestion, nextQuestion, gradeExam } from './exam.js';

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
    isolate: ''
};

let manifest = { teeth: [], tutorUrl: '' };
let progress = null;
let viewer = null;
let viewToken = 0;
let examPool = [];
let examSession = null;
let examSeconds = 45;
let examTimer = null;
let layerMap = {};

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

function startClock() {
    stopClock();
    examSeconds = 45;
    examTimer = setInterval(() => {
        examSeconds -= 1;
        const clock = document.getElementById('examClock');
        if (clock) clock.textContent = `${Math.max(examSeconds, 0)} с`;
        if (examSeconds <= 0) {
            stopClock();
            if (examSession && !examSession.answered) answerQuestion(examSession, '');
            refresh({ keepScroll: true });
        }
    }, 1000);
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
        const mod = await import('./viewer.js');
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

async function showEntry(entry, options, token) {
    const api = await ensureViewer();
    if (token !== viewToken) return api;
    show3d(true);
    if (api.entry()?.id !== entry.id) {
        layerMap = await api.load(entry);
        if (progress) markTooth(progress, entry.id);
        persist();
    } else {
        layerMap = api.applyLayers(state.isolate || null);
    }
    if (token !== viewToken) return api;
    captionEl.textContent = options.caption || entry.caption || `${entry.title}, зуб ${entry.fdi}`;
    if (options.camera === 'home' || !options.camera) api.frameHome();
    else if (options.direction) api.frameDirection(options.direction);
    else api.frameNamed(options.camera);
    if (options.clip) api.setClip(options.clip);
    else if (options.section) applySectionClip();
    else api.setClip(null);
    api.setAutoRotate(Boolean(options.spin));
    api.setLabelsMode(options.labels || 'off');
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
    backBtn.hidden = state.moduleId === 'home';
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

function toothChips() {
    return `<div class="chips">${manifest.teeth.map((item) =>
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
    return `<p class="lead">Интерактивный атлас на загруженных сканах зубов. Разделы открывают модели, срезы и учебные карточки.</p>
      <div class="grid">${MODULES.map((item) => `<button type="button" class="module" data-act="module" data-id="${item.id}"><b>${esc(item.title)}</b><span>${esc(item.text)}</span></button>`).join('')}</div>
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
    return `${toothChips()}
      <p class="lead">Карточки описывают ткани. Прозрачность и изоляция включаются только у сетки, в имени которой есть enamel, dentin, cementum, pulp, canals, periodontium или bone.</p>
      <div class="grid">${TISSUES.map((item) => `<button type="button" class="structure ${item.id === state.tissueId ? 'on' : ''}" data-act="tissue" data-id="${item.id}"><b>${esc(item.title)}</b><small>${layerMap[item.id] ? 'Сетка в модели есть' : 'Отдельной сетки нет'}</small></button>`).join('')}</div>
      ${hasMesh ? `<div class="wrap"><button type="button" data-act="isolate" data-id="${tissue.id}">Оставить только этот слой</button><button type="button" data-act="isolate" data-id="">Показать все слои</button></div>` : `<p class="note">В файле ${esc(entry?.file || '')} нет отдельной сетки «${esc(tissue.title)}». На экране наружная поверхность зуба, а не нарисованный слой.</p>`}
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
    return `${toothChips()}
      <p class="lead">Плоскость отсекает геометрию загруженной сетки. Это не прозрачность. Внутренние ткани на этих сканах не сегментированы, поэтому срез показывает наружную форму.</p>
      <div class="chips">${modes.map(([id, label]) => `<button type="button" class="chip ${state.clipMode === id ? 'on' : ''}" data-act="clip-mode" data-id="${id}">${label}</button>`).join('')}</div>
      <label>Положение плоскости <span id="clipReadout">${state.clipValue.toFixed(2)}</span>
        <input id="clipRange" class="slider" type="range" min="-1.2" max="1.2" step="0.01" value="${state.clipValue}">
      </label>
      <div class="wrap"><button type="button" data-act="clip-reset">Сбросить сечение</button></div>
      <p class="note">${named ? 'Оси взяты из разметки этого зуба.' : 'Анатомические оси этого скана ещё не размечены, поэтому плоскости идут по осям сцены.'} Число на ползунке — условные единицы модели, не миллиметры. Модель можно вращать во время среза.</p>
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
    return `<p class="lead">Сравнение по учебным признакам. Рядом нельзя поставить вторую модель: сканов молочных зубов в библиотеке нет.</p>
      <div class="grid">${PRIMARY_ROWS.map((item, index) => `<button type="button" class="structure ${index === state.primaryIndex ? 'on' : ''}" data-act="primary" data-id="${index}"><b>${esc(item.title)}</b></button>`).join('')}</div>
      <article class="card"><h3>${esc(row.title)}</h3>
        <p><b>Молочный.</b> ${esc(row.primary)}</p>
        <p><b>Постоянный.</b> ${esc(row.permanent)}</p>
        <button type="button" data-act="primary-model">Показать постоянный моляр 36</button>
      </article>${foot()}`;
}

function renderPathology() {
    const item = PATHOLOGY.find((lesson) => lesson.id === state.pathologyId) || PATHOLOGY[0];
    return `<div class="grid">${PATHOLOGY.map((lesson) => `<button type="button" class="structure ${lesson.id === item.id ? 'on' : ''}" data-act="pathology" data-id="${lesson.id}"><b>${esc(lesson.title)}</b><small>${esc(lesson.tissue)}</small></button>`).join('')}</div>
      <article class="card"><h3>${esc(item.title)}</h3>
        <p><b>Ткани.</b> ${esc(item.tissue)}</p>
        <p><b>Область.</b> ${esc(item.area)}</p>
        <p><b>Механизм.</b> ${esc(item.mechanism)}</p>
        <p><b>Клиника.</b> ${esc(item.clinical)}</p>
        <p><b>Диагностика.</b> ${esc(item.diagnosis)}</p>
        <p><b>Отличия.</b> ${esc(item.differential)}</p>
        <p><b>Принцип лечения.</b> ${esc(item.treatment)}</p>
      </article>
      <p class="note">Отдельной модели дефекта нет. На экране здоровый скан: точка или срез показывают область, а не форму патологической полости.</p>${foot()}`;
}

function renderRadio() {
    const item = RADIOLOGY.find((lesson) => lesson.id === state.radioId) || RADIOLOGY[0];
    return `<div class="grid">${RADIOLOGY.map((lesson) => `<button type="button" class="structure ${lesson.id === item.id ? 'on' : ''}" data-act="radio" data-id="${lesson.id}"><b>${esc(lesson.title)}</b></button>`).join('')}</div>
      <article class="card"><h3>${esc(item.title)}</h3><p>${esc(item.text)}</p></article>
      <p class="note">Синтетическая картинка здесь не выдаётся за снимок пациента. Сопоставление идёт через срез настоящей сетки и описание плотностей.</p>${foot()}`;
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
        return `<div class="stats"><div class="stat"><b>${result.score}/${result.total}</b><span class="muted">верных</span></div><div class="stat"><b>${result.percent}%</b><span class="muted">процент</span></div><div class="stat"><b>${esc(result.grade)}</b><span class="muted">оценка</span></div></div>
          ${result.missed.length ? `<h2>Ошибки</h2><ul class="list">${result.missed.map((item) => `<li>${esc(item.prompt)} ${esc(item.explain)}</li>`).join('')}</ul>` : '<p class="lead">Ошибок нет.</p>'}
          <div class="wrap"><button type="button" data-act="exam-start">Новый экзамен</button>
          ${result.missed.length ? '<button type="button" data-act="exam-retry">Повторить ошибки</button>' : ''}</div>${foot()}`;
    }
    return `<p class="muted">Вопрос ${examSession.index + 1} из ${examSession.items.length} · <span id="examClock">${examSeconds} с</span></p>
      <h2>${esc(question.prompt)}</h2>
      <div class="grid">${question.options.map((item) => {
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
    return `<div class="stats">
        <div class="stat"><b>${teeth}</b><span class="muted">зубов открыто</span></div>
        <div class="stat"><b>${structures}</b><span class="muted">структур</span></div>
        <div class="stat"><b>${modules}</b><span class="muted">модулей</span></div>
      </div>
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
    show3d(wants3d());
    if (keepScroll) panel.scrollTop = scroll;
    else panel.scrollTop = 0;
}

async function present(token) {
    if (!wants3d()) {
        show3d(false);
        return;
    }
    const entry = tooth();
    if (state.moduleId === 'anatomy' || state.moduleId === 'layers') {
        await showEntry(entry, {
            camera: 'home',
            landmark: state.landmark,
            labels: state.labelsOn ? 'all' : (state.landmark ? 'selected' : 'off'),
            spin: state.spin
        }, token);
        if (state.moduleId === 'layers' && state.isolate) viewer?.applyLayers(state.isolate);
        return;
    }
    if (state.moduleId === 'section') {
        await showEntry(entry, { camera: 'home', section: true, labels: state.labelsOn ? 'all' : 'off', spin: state.spin }, token);
        return;
    }
    if (state.moduleId === 'occlusion') {
        const lesson = OCCLUSION.find((item) => item.id === state.occlusionId) || OCCLUSION[0];
        const molar = manifest.teeth.find((item) => item.id === 'm36');
        await showEntry(molar, {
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
            camera: lesson.view.camera || 'home',
            landmark: lesson.view.landmark || '',
            clip: lesson.view.clip || null,
            labels: lesson.view.landmark ? 'selected' : 'off',
            caption: 'Здоровый скан. Область указана для ориентира, это не модель болезни.'
        }, token);
        return;
    }
    if (state.moduleId === 'radio') {
        const molar = manifest.teeth.find((item) => item.id === 'm36');
        await showEntry(molar, {
            camera: 'facial',
            clip: { normal: [1, 0, 0], constant: 0.05 },
            caption: 'Продольный срез наружной поверхности зуба 36'
        }, token);
        return;
    }
    if (state.moduleId === 'prep') {
        const step = PREP_STEPS.find((item) => item.id === state.prepId) || PREP_STEPS[0];
        const molar = manifest.teeth.find((item) => item.id === 'm36');
        const clip = step.slider ? { normal: [0, -1, 0], constant: state.prepValue } : step.clip;
        await showEntry(molar, {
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
        await showEntry(linked.entry, { camera: 'home', caption: kind, labels: 'off' }, token);
        return;
    }
    if (state.moduleId === 'primary' && state.showPrimaryModel) {
        const molar = manifest.teeth.find((item) => item.id === 'm36');
        await showEntry(molar, { camera: 'home', caption: 'Постоянный нижний первый моляр, зуб 36. Молочный скан не подключён.' }, token);
        return;
    }
    if (state.moduleId === 'exam' && examSession) {
        const question = currentQuestion(examSession);
        if (!question) return;
        const target = manifest.teeth.find((item) => item.id === question.toothId) || entry;
        await showEntry(target, {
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
    return present(token).catch((error) => {
        console.error('Не удалось показать раздел атласа', error);
        if (token !== viewToken) return;
        loadingEl.hidden = true;
        const note = document.createElement('p');
        note.className = 'note';
        note.textContent = 'Не удалось загрузить 3D-модель. Проверьте подключение к интернету и откройте раздел ещё раз.';
        panel.prepend(note);
    });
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
    if (act === 'module') {
        stopClock();
        state.moduleId = id;
        state.explain = false;
        state.answer = '';
        if (progress) markModule(progress, id);
        persist();
        if (id !== 'exam') examSession = null;
        refresh();
        return;
    }
    if (act === 'tooth') {
        state.toothId = id;
        state.landmark = '';
        state.isolate = '';
        state.explain = false;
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
        state.showPrimaryModel = true;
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
    if (act === 'prep') {
        state.prepId = id;
        refresh();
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

panel.addEventListener('input', (event) => {
    if (event.target.id === 'clipRange') {
        state.clipValue = Number(event.target.value);
        state.clipOn = true;
        applySectionClip();
        const readout = document.getElementById('clipReadout');
        if (readout) readout.textContent = state.clipValue.toFixed(2);
    }
    if (event.target.id === 'prepRange') {
        state.prepValue = Number(event.target.value);
        viewer?.setClip({ normal: [0, -1, 0], constant: state.prepValue });
        const readout = document.getElementById('prepReadout');
        if (readout) readout.textContent = state.prepValue.toFixed(2);
    }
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

backBtn.addEventListener('click', () => {
    stopClock();
    state.moduleId = 'home';
    examSession = null;
    refresh();
});
document.getElementById('homeMark').addEventListener('click', () => backBtn.click());

async function boot() {
    panel.innerHTML = '<p class="lead">Загрузка атласа…</p>';
    try {
        const response = await fetch('./manifest.json');
        if (!response.ok) throw new Error('manifest');
        manifest = await response.json();
        progress = await loadProgress(telegram.tg, telegram.userId);
        examPool = buildPool(manifest.teeth);
        refresh();
    } catch (error) {
        console.error(error);
        panel.innerHTML = '<p class="lead">Не удалось прочитать manifest.json. Откройте атлас через локальный сервер, не как файл с диска.</p>';
    }
}

boot();
