import { fdiInfo } from './content.js?v=20261214e';

function option(id, text) {
    return { id, text };
}

function mcq(partial) {
    return { options: partial.options, answer: partial.answer, ...partial };
}

function otherNames(names, index) {
    const picked = [];
    const step = Math.max(1, Math.floor(names.length / 4));
    for (let hop = 1; picked.length < 3 && hop < names.length; hop += 1) {
        const name = names[(index + hop * step) % names.length];
        if (name !== names[index] && !picked.includes(name)) picked.push(name);
    }
    return picked;
}

export function buildPool(catalog, structures = []) {
    const pool = [];
    catalog.forEach((tooth) => {
        if (tooth.heavy) return;
        const info = fdiInfo(tooth.fdi);
        if (!info) return;
        (tooth.landmarks || []).forEach((mark) => {
            const names = tooth.landmarks.map((item) => item.name);
            const distractors = names.filter((name) => name !== mark.name).slice(0, 3);
            while (distractors.length < 3) distractors.push(['Экватор', 'Контактный пункт', 'Борозда'][distractors.length]);
            const options = [mark.name, ...distractors.slice(0, 3)]
                .map((text, index) => option(String.fromCharCode(97 + index), text));
            pool.push({
                id: `${tooth.id}:${mark.name}`,
                topic: tooth.title,
                type: 'landmark',
                toothId: tooth.id,
                landmark: mark.name,
                prompt: 'Какая структура отмечена на модели?',
                options,
                answer: 'a',
                explain: `Отмечена структура «${mark.name}».`
            });
        });
        if (tooth.axes) {
            const facial = tooth.axes.facialName;
            const oral = tooth.axes.oralName;
            const options = [facial, oral, 'Медиальная', 'Окклюзионная']
                .map((text, index) => option(String.fromCharCode(97 + index), text));
            pool.push({
                id: `${tooth.id}:surface`,
                topic: tooth.title,
                type: 'surface',
                toothId: tooth.id,
                camera: 'facial',
                prompt: 'Какая поверхность обращена к вам?',
                options,
                answer: 'a',
                explain: `Камера стоит со стороны «${facial}».`
            });
        }
        const wrongNumbers = ['11', '23', '36', '46'].filter((code) => code !== info.code).slice(0, 3);
        pool.push({
            id: `${tooth.id}:fdi`,
            topic: 'FDI',
            type: 'fdi',
            toothId: tooth.id,
            prompt: 'Какой номер FDI у зуба на экране?',
            options: [info.code, ...wrongNumbers].map((text, index) => option(String.fromCharCode(97 + index), text)),
            answer: 'a',
            explain: `Эта модель привязана к зубу ${info.code}: ${info.title}.`
        });
        pool.push({
            id: `${tooth.id}:roots`,
            topic: info.title,
            type: 'roots',
            toothId: tooth.id,
            prompt: `Сколько корней типично у зуба ${info.code}?`,
            options: [info.roots, 'всегда 4', 'всегда 0', 'всегда 5'].map((text, index) => option(String.fromCharCode(97 + index), text)),
            answer: 'a',
            explain: `${info.title}: корней ${info.roots}. Каналов ${info.canals}. ${info.anatomy}`
        });
        pool.push({
            id: `${tooth.id}:clinical`,
            topic: info.title,
            type: 'clinical',
            toothId: tooth.id,
            prompt: `Что клинически важно для зуба ${info.code}?`,
            options: [
                option('a', info.clinical),
                option('b', 'У этого зуба нет дентина.'),
                option('c', 'Эмаль покрывает корень до верхушки.'),
                option('d', 'Пульпа расположена снаружи эмали.')
            ],
            answer: 'a',
            explain: info.clinical
        });
    });
    (structures || []).forEach((entry) => {
        const marks = entry.landmarks || [];
        if (marks.length < 2) return;
        const names = marks.map((mark) => mark.name);
        marks.forEach((mark, index) => {
            const part = (entry.parts || []).find((item) => item.title === mark.name);
            const options = [mark.name, ...otherNames(names, index)]
                .map((text, optionIndex) => option(String.fromCharCode(97 + optionIndex), text));
            pool.push({
                id: `${entry.id}:${mark.name}`,
                topic: entry.title,
                type: 'landmark',
                structureId: entry.id,
                landmark: mark.name,
                prompt: 'Какая кость отмечена на модели?',
                options,
                answer: 'a',
                explain: part
                    ? `Отмечена ${part.title}, ${part.latin}. Точка стоит на сетке этой кости.`
                    : `Отмечена кость «${mark.name}». Точка стоит на её сетке.`
            });
        });
    });
    return pool.map(shuffleOptions);
}

function shuffleOptions(question) {
    const correct = question.options.find((item) => item.id === question.answer);
    const items = [...question.options];
    for (let i = items.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [items[i], items[j]] = [items[j], items[i]];
    }
    const options = items.map((item, index) => ({
        id: String.fromCharCode(97 + index),
        text: item.text
    }));
    return {
        ...question,
        options,
        answer: options.find((item) => item.text === correct.text).id
    };
}

export function createSession(pool, { count = 8, onlyIds = null } = {}) {
    let source = pool;
    if (onlyIds?.length) {
        const wanted = new Set(onlyIds);
        source = pool.filter((item) => wanted.has(item.id));
    }
    const copy = [...source];
    for (let i = copy.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return {
        items: copy.slice(0, count),
        index: 0,
        score: 0,
        missed: [],
        answered: false,
        picked: null
    };
}

export function currentQuestion(session) {
    return session.items[session.index] || null;
}

export function answerQuestion(session, optionId) {
    const question = currentQuestion(session);
    if (!question || session.answered) return null;
    session.answered = true;
    session.picked = optionId;
    const correct = optionId === question.answer;
    if (correct) session.score += 1;
    else session.missed.push(question);
    return { correct, explain: question.explain };
}

export function nextQuestion(session) {
    session.index += 1;
    session.answered = false;
    session.picked = null;
    return currentQuestion(session);
}

export function readingPool(plates) {
    const questions = [];
    (plates || []).forEach((plate) => {
        (plate.points || []).forEach((point) => {
            const others = (plate.points || []).filter((item) => item.id !== point.id).map((item) => item.label);
            const distractors = [...others, 'Канал, который на этом кадре не отмечен', 'Прицельный замер длины корня', 'Эмаль светлее дентина на bitewing'].filter((text) => text !== point.label).slice(0, 3);
            questions.push(shuffleOptions(mcq({
                id: `film:${plate.id}:${point.id}`,
                topic: 'Чтение снимка',
                type: 'film',
                plateId: plate.id,
                prompt: `Точка ${point.order || ''} на панорамном кадре. Что на ней разобрано?`,
                options: [point.label, ...distractors].map((text, index) => option(String.fromCharCode(97 + index), text)),
                answer: 'a',
                explain: `На кадре отмечено: ${point.label}.`
            })));
        });
    });
    if (plates?.[0]) {
        questions.push(shuffleOptions(mcq({
            id: 'film:measure',
            topic: 'Чтение снимка',
            type: 'film',
            plateId: plates[0].id,
            prompt: 'Что делает линейка на панорамном кадре?',
            options: [
                option('a', 'Сравнивает доли кадра. Это не калиброванный замер, как на прицельном.'),
                option('b', 'Даёт длину корня в миллиметрах.'),
                option('c', 'Считает число каналов.'),
                option('d', 'Заменяет периапикальный снимок.')
            ],
            answer: 'a',
            explain: 'Панораму не измеряют как прицельный снимок. Линейка показывает долю ширины кадра.'
        })));
        questions.push(shuffleOptions(mcq({
            id: 'film:side',
            topic: 'Чтение снимка',
            type: 'film',
            plateId: plates[0].id,
            prompt: 'С чего начинают чтение панорамы?',
            options: [
                option('a', 'Со стороны пациента, затем ряды, полость носа и пазуха.'),
                option('b', 'С измерения каждого корня линейкой.'),
                option('c', 'С поиска верхушек, как на прикусном.'),
                option('d', 'С диагноза пациента.')
            ],
            answer: 'a',
            explain: 'Сначала сторона и ряды. Прикусной снимок верхушки не ищет, панорама не заменяет прицельный замер. Атлас не ставит диагноз.'
        })));
    }
    return questions;
}

export function readingSession(plates) {
    const session = createSession(readingPool(plates), { count: 8 });
    if (session) session.scope = 'reading';
    return session;
}

export function dossierQuestion() {
    return shuffleOptions(mcq({
        id: 'dossier:fork',
        topic: 'Досье',
        type: 'dossier',
        toothId: 'm36',
        prompt: 'Очаг в фиссуре, полость ещё не открыта. Какое учебное состояние ближе?',
        options: [
            option('a', 'Пятно в эмали'),
            option('b', 'Клиновидный дефект у шейки'),
            option('c', 'Стираемость рабочего края'),
            option('d', 'Очаг у верхушки корня')
        ],
        answer: 'a',
        explain: 'Пятно сидит в фиссуре без полости. Клин у шейки, стираемость на крае, очаг у верхушки за корнем.'
    }));
}

export function marginQuestion() {
    return shuffleOptions(mcq({
        id: 'prep:chamfer',
        topic: 'Уступ',
        type: 'margin',
        toothId: 'm36',
        prompt: 'Нить ближе к левому контуру. Какой профиль у него на чертеже фантома?',
        options: [
            option('a', 'Шамфер'),
            option('b', 'Плечо'),
            option('c', 'Плечо со скосом'),
            option('d', 'Нож-видный край')
        ],
        answer: 'a',
        explain: 'Слева шамфер, закруглённый переход. Справа на этом положении нити — плечо. Это чертёж, не клинический распил.'
    }));
}

export function gradeExam(session) {
    const total = session.items.length || 1;
    const percent = Math.round((session.score / total) * 100);
    let grade = 'Нужно повторить';
    if (percent >= 90) grade = 'Отлично';
    else if (percent >= 75) grade = 'Хорошо';
    else if (percent >= 60) grade = 'Удовлетворительно';
    return { score: session.score, total: session.items.length, percent, grade, missed: session.missed };
}
