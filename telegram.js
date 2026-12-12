export function initTelegram() {
    const tg = window.Telegram?.WebApp;
    const apply = () => {
        const h = tg?.viewportStableHeight || tg?.viewportHeight;
        if (h) document.documentElement.style.setProperty('--app-h', `${h}px`);
    };
    if (!tg) {
        apply();
        return { tg: null, userId: null };
    }
    tg.ready();
    tg.expand();
    try {
        tg.setHeaderColor('#071018');
        tg.setBackgroundColor('#071018');
    } catch (error) {
        console.warn(error);
    }
    try {
        tg.disableVerticalSwipes?.();
    } catch (error) {
        console.warn(error);
    }
    apply();
    tg.onEvent?.('viewportChanged', apply);
    const id = tg.initDataUnsafe?.user?.id;
    return { tg, userId: id ? String(id) : null };
}
