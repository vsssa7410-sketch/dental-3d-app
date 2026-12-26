// External Telegram bridge may be delayed or throw on an old client.
// The page can hydrate without it; late bridge readiness uses its own identity.
export function initTelegram() {
    const root = document.documentElement;
    let tg = null, userId = null, backHandler = null, backVisible = false;
    const subscribers = new Set();
    function safely(fn) { try { return fn(); } catch (error) { return undefined; } }
    function apply() {
        const height = safely(() => tg?.viewportStableHeight || tg?.viewportHeight) || window.innerHeight;
        if (height) root.style.setProperty('--app-h', String(height) + 'px');
        const inset = safely(() => tg?.safeAreaInset || tg?.contentSafeAreaInset);
        if (inset) for (const [attr,side] of [['sat','top'],['sab','bottom'],['sal','left'],['sar','right']]) {
            root.style.setProperty('--' + attr, String(inset[side] || 0) + 'px');
        }
    }
    function attach() {
        const next = window.Telegram?.WebApp;
        if (!next || next === tg) return;
        tg = next;
        const id = safely(() => tg.initDataUnsafe?.user?.id);
        userId = id ? String(id) : null;
        safely(() => tg.ready?.()); safely(() => tg.expand?.());
        safely(() => tg.setHeaderColor?.('#090c10')); safely(() => tg.setBackgroundColor?.('#090c10'));
        safely(() => tg.disableVerticalSwipes?.());
        apply();
        for (const name of ['viewportChanged','safeAreaChanged','contentSafeAreaChanged']) safely(() => tg.onEvent?.(name, apply));
        if (backHandler) safely(() => tg.BackButton?.onClick?.(backHandler));
        safely(() => backVisible ? tg.BackButton?.show?.() : tg.BackButton?.hide?.());
        for (const fn of subscribers) safely(() => fn());
    }
    window.addEventListener('resize', apply);
    document.getElementById('telegramWebApp')?.addEventListener('load', attach);
    attach(); apply();
    return {
        get tg() { return tg; }, get userId() { return userId; },
        onAvailable(fn) { subscribers.add(fn); },
        bindBack(handler) { backHandler = handler; safely(() => tg?.BackButton?.onClick?.(handler)); },
        setBackVisible(visible) {
            backVisible = Boolean(visible);
            safely(() => backVisible ? tg?.BackButton?.show?.() : tg?.BackButton?.hide?.());
        }
    };
}
