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
        return normalize(data);
    } catch (error) {
        console.warn(error);
        return empty();
    }
}

function normalize(data) {
    const base = empty();
    const source = data && typeof data === 'object' ? data : {};
    return {
        ...base,
        ...source,
        teeth: source.teeth && typeof source.teeth === 'object' ? source.teeth : {},
        structures: source.structures && typeof source.structures === 'object' ? source.structures : {},
        modules: source.modules && typeof source.modules === 'object' ? source.modules : {},
        exams: Array.isArray(source.exams) ? source.exams : [],
        mistakes: Array.isArray(source.mistakes) ? source.mistakes : []
    };
}

function mergeProgress(local, remote) {
    const a = normalize(local);
    const b = normalize(remote);
    const teeth = { ...a.teeth };
    Object.entries(b.teeth).forEach(([id, tooth]) => {
        const prev = teeth[id] || { opens: 0, structures: [] };
        const structures = [...new Set([...(prev.structures || []), ...(tooth.structures || [])])];
        teeth[id] = { opens: Math.max(prev.opens || 0, tooth.opens || 0), structures };
    });
    const structures = { ...a.structures };
    Object.entries(b.structures).forEach(([id, count]) => {
        structures[id] = Math.max(structures[id] || 0, count || 0);
    });
    const modules = { ...a.modules };
    Object.entries(b.modules).forEach(([id, count]) => {
        modules[id] = Math.max(modules[id] || 0, count || 0);
    });
    const exams = [];
    const seenExam = new Set();
    [...b.exams, ...a.exams].sort((left, right) => (right.at || 0) - (left.at || 0)).forEach((item) => {
        const stamp = item.at || `${item.score}-${item.total}`;
        if (seenExam.has(stamp)) return;
        seenExam.add(stamp);
        exams.push(item);
    });
    const mistakes = [];
    const seenMistake = new Set();
    [...b.mistakes, ...a.mistakes].forEach((item) => {
        if (!item?.id || seenMistake.has(item.id)) return;
        seenMistake.add(item.id);
        mistakes.push(item);
    });
    return {
        v: 1,
        teeth,
        structures,
        modules,
        exams: exams.slice(0, 12),
        mistakes: mistakes.slice(0, 30),
        correct: Math.max(a.correct || 0, b.correct || 0),
        answered: Math.max(a.answered || 0, b.answered || 0)
    };
}

function fitCloud(data) {
    const copy = normalize(JSON.parse(JSON.stringify(data)));
    let payload = JSON.stringify(copy);
    while (payload.length >= 4000 && (copy.exams.length > 1 || copy.mistakes.length > 1)) {
        if (copy.exams.length > 1) copy.exams.pop();
        else copy.mistakes.pop();
        payload = JSON.stringify(copy);
    }
    return payload.length < 4000 ? payload : null;
}

// Keep durable local progress available immediately. Never overwrite an unknown
// cloud value when Telegram's bridge times out or returns an error.
const cloudSessions = new Map();
const CLOUD_TIMEOUT = 1800;
function cloudReady(tg) {
    try { return Boolean(tg?.CloudStorage && tg.isVersionAtLeast?.('6.9')); }
    catch (error) { return false; }
}
function cloudGet(tg, key) {
    return new Promise((resolve) => {
        let settled = false;
        const finish = (result) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            resolve(result);
        };
        const timer = setTimeout(() => finish({ ok: false }), CLOUD_TIMEOUT);
        try {
            tg.CloudStorage.getItem(key, (error, value) =>
                finish(error ? { ok: false } : { ok: true, value: value || null }));
        } catch (error) { finish({ ok: false }); }
    });
}
function cloudSet(tg, key, value) {
    return new Promise((resolve) => {
        let settled = false;
        const finish = (ok) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            resolve(ok);
        };
        const timer = setTimeout(() => finish(false), CLOUD_TIMEOUT);
        try { tg.CloudStorage.setItem(key, value, (error) => finish(!error)); }
        catch (error) { finish(false); }
    });
}
function writeLocal(key, data) {
    memory.set(key, data);
    try { localStorage.setItem(key, JSON.stringify(data)); }
    catch (error) { console.warn(error); }
}
function mergePending(base, live, remote) {
    const merged = mergeProgress(live, remote);
    // Keep increments made while the remote read was pending, on top of
    // the same preexisting max/union merge (not an overwrite or guest merge).
    const add = (before, current, other) =>
        Math.max(Number(before) || 0, Number(other) || 0) +
        Math.max(0, (Number(current) || 0) - (Number(before) || 0));
    for (const [id, item] of Object.entries(live.teeth || {})) {
        merged.teeth[id].opens = add(base.teeth[id]?.opens, item.opens, remote.teeth?.[id]?.opens);
    }
    for (const kind of ['structures', 'modules']) {
        for (const [id, count] of Object.entries(live[kind] || {})) {
            merged[kind][id] = add(base[kind][id], count, remote[kind]?.[id]);
        }
    }
    merged.correct = add(base.correct, live.correct, remote.correct);
    merged.answered = add(base.answered, live.answered, remote.answered);
    return merged;
}
function enqueueCloud(session, data) {
    if (session.status !== 'ready') return;
    const payload = fitCloud(data);
    if (!payload) return;
    session.queue = session.queue.then(async () => {
        if (session.status !== 'ready') return;
        if (!await cloudSet(session.tg, session.key, payload)) session.status = 'offline';
    }).catch(() => { session.status = 'offline'; });
}
export function loadProgress(tg, userId, onUpdate) {
    const key = keyFor(userId);
    const data = memory.get(key) || readLocal(userId);
    writeLocal(key, data);
    if (!userId || !cloudReady(tg) || cloudSessions.has(key)) return data;
    const base = normalize(JSON.parse(JSON.stringify(data)));
    const session = { tg, key, status: 'pending', dirty: false, queue: Promise.resolve() };
    cloudSessions.set(key, session);
    cloudGet(tg, key).then((result) => {
        if (!result.ok) { session.status = 'offline'; return; }
        try {
            if (result.value) {
                const raw = JSON.parse(result.value); if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("invalid cloud progress"); const remote = normalize(raw);
                Object.assign(data, mergePending(base, data, remote));
                writeLocal(key, data);
            }
            session.status = 'ready';
            if (session.dirty) enqueueCloud(session, data);
        } catch (error) {
            session.status = 'offline';
            return;
        }
        try { onUpdate?.(data); } catch (error) { console.warn(error); }
    });
    return data;
}
export function saveProgress(tg, userId, data) {
    const key = keyFor(userId);
    writeLocal(key, data);
    const session = cloudSessions.get(key);
    if (!session) return;
    if (session.status === 'pending') session.dirty = true;
    else enqueueCloud(session, data);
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
