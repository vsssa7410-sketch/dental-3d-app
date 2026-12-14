export function initTelegram() {
    const tg = window.Telegram?.WebApp;
    const root = document.documentElement;
    const apply = () => {
        const height = tg?.viewportStableHeight || tg?.viewportHeight || window.innerHeight;
        if (height) root.style.setProperty('--app-h', `${height}px`);
        const inset = tg?.safeAreaInset || tg?.contentSafeAreaInset;
        if (inset) {
            root.style.setProperty('--sat', `${inset.top || 0}px`);
            root.style.setProperty('--sab', `${inset.bottom || 0}px`);
            root.style.setProperty('--sal', `${inset.left || 0}px`);
            root.style.setProperty('--sar', `${inset.right || 0}px`);
        }
    };
    if (!tg) {
        apply();
        window.addEventListener('resize', apply);
        return { tg: null, userId: null, bindBack() {} };
    }
    tg.ready();
    tg.expand();
    try {
        tg.setHeaderColor('#090c10');
        tg.setBackgroundColor('#090c10');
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
    tg.onEvent?.('safeAreaChanged', apply);
    tg.onEvent?.('contentSafeAreaChanged', apply);
    const id = tg.initDataUnsafe?.user?.id;
    return {
        tg,
        userId: id ? String(id) : null,
        bindBack(handler) {
            if (!tg.BackButton) return;
            tg.BackButton.onClick(handler);
        },
        setBackVisible(visible) {
            if (!tg.BackButton) return;
            if (visible) tg.BackButton.show();
            else tg.BackButton.hide();
        }
    };
}
