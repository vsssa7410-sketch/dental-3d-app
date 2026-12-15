const STORAGE_KEY = 'medatlas-catalog-edits';

export const STRUCTURE_FIELDS = ['title', 'latin', 'english', 'caption', 'system'];
export const TOOTH_FIELDS = ['title', 'caption'];

const LIMITS = {
    title: 80,
    latin: 120,
    english: 120,
    caption: 700,
    system: 40
};

export function loadEdits() {
    try {
        const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
        return {
            structures: raw?.structures && typeof raw.structures === 'object' ? raw.structures : {},
            teeth: raw?.teeth && typeof raw.teeth === 'object' ? raw.teeth : {}
        };
    } catch (error) {
        console.warn(error);
        return { structures: {}, teeth: {} };
    }
}

export function saveEdits(edits) {
    const structures = edits?.structures || {};
    const teeth = edits?.teeth || {};
    try {
        if (!Object.keys(structures).length && !Object.keys(teeth).length) localStorage.removeItem(STORAGE_KEY);
        else localStorage.setItem(STORAGE_KEY, JSON.stringify({ structures, teeth }));
        return true;
    } catch (error) {
        console.warn(error);
        return false;
    }
}

export function countEdits(edits) {
    return Object.keys(edits?.structures || {}).length + Object.keys(edits?.teeth || {}).length;
}

function cleanField(key, value) {
    const text = String(value ?? '').replace(/\s+/g, ' ').trim();
    if (text.length > (LIMITS[key] || 80)) return null;
    return text;
}

export function applyEdits(manifest, edits, systemIds) {
    const allowed = new Set(systemIds);
    const next = { structures: {}, teeth: {} };
    const take = (list, bucket, fields) => {
        (list || []).forEach((entry) => {
            const patch = edits?.[bucket]?.[entry.id];
            if (!patch || typeof patch !== 'object') return;
            const kept = {};
            fields.forEach((key) => {
                if (!Object.prototype.hasOwnProperty.call(patch, key)) return;
                const value = cleanField(key, patch[key]);
                if (value === null) return;
                if (key === 'title' && !value) return;
                if (key === 'system' && !allowed.has(value)) return;
                if ((entry[key] || '') === value) return;
                entry[key] = value;
                kept[key] = value;
            });
            if (Object.keys(kept).length) next[bucket][entry.id] = kept;
        });
    };
    take(manifest.structures, 'structures', STRUCTURE_FIELDS);
    take(manifest.teeth, 'teeth', TOOTH_FIELDS);
    return next;
}

export function patchFromDraft(source, draft, fields, systemIds) {
    const patch = {};
    for (const key of fields) {
        const value = cleanField(key, draft[key]);
        if (value === null) return { error: 'Одно из полей длиннее, чем можно сохранить.' };
        if (key === 'title' && !value) return { error: 'Название нужно оставить.' };
        if (key === 'system' && !systemIds.includes(value)) return { error: 'Такой системы в каталоге нет.' };
        if ((source[key] || '') !== value) patch[key] = value;
    }
    return { patch };
}

export function writeEntry(edits, kind, id, patch) {
    const next = {
        structures: { ...(edits?.structures || {}) },
        teeth: { ...(edits?.teeth || {}) }
    };
    if (patch && Object.keys(patch).length) next[kind][id] = patch;
    else delete next[kind][id];
    const stored = saveEdits(next);
    return { edits: next, stored };
}

export function downloadManifest(manifest) {
    const blob = new Blob([JSON.stringify(manifest, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'manifest.json';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}
