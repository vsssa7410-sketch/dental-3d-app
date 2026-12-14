const PATHS = {
    anatomy: '<path d="M12 3c2 3 3 5 3 8a3 3 0 0 1-6 0c0-3 1-5 3-8Z"/><path d="M9 14c-2 1-3 3-3 6M15 14c2 1 3 3 3 6"/>',
    layers: '<path d="M12 3 4 7l8 4 8-4-8-4Z"/><path d="M4 12l8 4 8-4"/><path d="M4 17l8 4 8-4"/>',
    section: '<path d="M4 7h16M4 12h10M4 17h16"/><path d="M16 10v8"/>',
    formula: '<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><rect x="14" y="14" width="6" height="6" rx="1"/>',
    occlusion: '<path d="M4 14c2-6 14-6 16 0"/><path d="M7 14v3M12 13v4M17 14v3"/>',
    primary: '<circle cx="8" cy="12" r="3"/><circle cx="16" cy="12" r="4"/>',
    pathology: '<path d="M12 4v16M8 8h8M9 16h6"/>',
    radio: '<rect x="4" y="5" width="16" height="14" rx="2"/><path d="M8 15c1-3 3-4 4-4s3 1 4 4"/>',
    prep: '<path d="M5 18 12 5l7 13"/><path d="M8 18h8"/>',
    exam: '<circle cx="12" cy="12" r="8"/><path d="M12 8v5l3 2"/>',
    progress: '<path d="M5 16a7 7 0 1 1 12 4"/><path d="M12 12l4-2"/>',
    home: '<path d="M4 11 12 4l8 7"/><path d="M7 10v9h10v-9"/>',
    atlas: '<path d="M12 3c2 3 3 5 3 8a3 3 0 0 1-6 0c0-3 1-5 3-8Z"/>'
};

export function icon(name) {
    const body = PATHS[name] || PATHS.atlas;
    return `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
}
