const memory = new Map();

function keyFor(userId) {
    return `medstudy-atlas:${userId || 'local'}`;
}

function empty() {
    return {
        v: 1,
        teeth: {},
        structures: {},
        modules: {},
        exams: [],
        mistakes: [],
        correct: 0,
        answered: 0
    };
}

function readLocal(userId) {
    try {
        const raw = localStorage.getItem(keyFor(userId));
        if (!raw) return empty();
        const data = JSON.parse(raw);
        return { ...empty(), ...data };
    } catch (error) {
        console.warn(error);
        return empty();
    }
}

function cloudGet(tg, key) {
    return new Promise((resolve) => {
        if (!tg?.CloudStorage?.getItem) {
            resolve(null);
            return;
        }
        tg.CloudStorage.getItem(key, (error, value) => {
            if (error || !value) resolve(null);
            else resolve(value);
        });
    });
}

function cloudSet(tg, key, value) {
    return new Promise((resolve) => {
        if (!tg?.CloudStorage?.setItem) {
            resolve(false);
            return;
        }
        tg.CloudStorage.setItem(key, value, (error) => resolve(!error));
    });
}

export async function loadProgress(tg, userId) {
    const key = keyFor(userId);
    const cached = memory.get(key);
    if (cached) return cached;
    let data = readLocal(userId);
    try {
        const remote = await cloudGet(tg, key);
        if (remote) {
            const parsed = JSON.parse(remote);
            if ((parsed.answered || 0) >= (data.answered || 0)) data = { ...empty(), ...parsed };
        }
    } catch (error) {
        console.warn(error);
    }
    memory.set(key, data);
    return data;
}

export async function saveProgress(tg, userId, data) {
    const key = keyFor(userId);
    memory.set(key, data);
    try {
        localStorage.setItem(key, JSON.stringify(data));
    } catch (error) {
        console.warn(error);
    }
    const payload = JSON.stringify(data);
    if (payload.length < 4000) await cloudSet(tg, key, payload);
}

export function markModule(data, id) {
    data.modules[id] = (data.modules[id] || 0) + 1;
}

export function markTooth(data, toothId) {
    data.teeth[toothId] = data.teeth[toothId] || { opens: 0, structures: [] };
    data.teeth[toothId].opens += 1;
}

export function markStructure(data, toothId, name) {
    const bucket = `${toothId}:${name}`;
    data.structures[bucket] = (data.structures[bucket] || 0) + 1;
    const tooth = data.teeth[toothId] || { opens: 0, structures: [] };
    if (!tooth.structures.includes(name)) tooth.structures.push(name);
    data.teeth[toothId] = tooth;
}

export function recordExam(data, result) {
    data.exams.unshift({
        at: Date.now(),
        score: result.score,
        total: result.total,
        grade: result.grade
    });
    data.exams = data.exams.slice(0, 12);
    data.correct += result.score;
    data.answered += result.total;
    result.missed.forEach((item) => {
        data.mistakes = data.mistakes.filter((saved) => saved.id !== item.id);
        data.mistakes.unshift(item);
    });
    data.mistakes = data.mistakes.slice(0, 30);
}

export function weakTopics(data) {
    const counts = {};
    data.mistakes.forEach((item) => {
        const topic = item.topic || 'Анатомия';
        counts[topic] = (counts[topic] || 0) + 1;
    });
    return Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 5);
}
