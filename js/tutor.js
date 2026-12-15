const CONSENT_KEY = 'medatlas-tutor-consent';
const GEMINI_KEY = 'medatlas-gemini-key';
const GEMINI_CONSENT = 'medatlas-gemini-consent';
const GEMINI_MODEL = 'gemini-3.8-flash';
const GEMINI_URL = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;

function readStorage(key) {
    try {
        return localStorage.getItem(key) || '';
    } catch (error) {
        return '';
    }
}

function writeStorage(key, value) {
    try {
        if (value) localStorage.setItem(key, value);
        else localStorage.removeItem(key);
    } catch (error) {
        console.warn(error);
    }
}

function remoteAddress(manifest) {
    const url = String(manifest?.tutorUrl || '').trim();
    if (!/^https:\/\//.test(url)) return null;
    if (/[?&](key|token|api_key|apikey|secret)=/i.test(url)) return null;
    try {
        return new URL(url);
    } catch (error) {
        return null;
    }
}

export function geminiReady() {
    return readStorage(GEMINI_KEY).trim().length >= 10;
}

export function setGeminiKey(value) {
    const key = String(value || '').trim();
    writeStorage(GEMINI_KEY, key.length >= 10 ? key : '');
    if (key.length < 10) writeStorage(GEMINI_CONSENT, '');
}

export function tutorStatus(manifest) {
    const address = remoteAddress(manifest);
    const gemini = geminiReady();
    if (gemini) {
        return {
            mode: 'gemini',
            origin: 'https://generativelanguage.googleapis.com',
            model: GEMINI_MODEL,
            consented: readStorage(GEMINI_CONSENT) === '1'
        };
    }
    return {
        mode: address ? 'remote' : 'local',
        origin: address ? address.origin : '',
        model: '',
        consented: address ? readStorage(CONSENT_KEY) === '1' : false
    };
}

export function setTutorConsent(allowed) {
    const key = geminiReady() ? GEMINI_CONSENT : CONSENT_KEY;
    writeStorage(key, allowed ? '1' : '');
}

export function tutorNote(manifest) {
    const status = tutorStatus(manifest);
    if (status.mode === 'gemini' && status.consented) {
        return 'Вопросы отправляются на бесплатный Gemini 3.8 Flash. Ключ хранится только в этом браузере. На бесплатном тарифе Google может использовать текст вопроса.';
    }
    if (status.mode === 'gemini') {
        return 'Ключ Gemini сохранён в этом браузере. Вопрос уйдёт на бесплатный Gemini 3.8 Flash только после разрешения. На бесплатном тарифе Google может читать текст вопроса.';
    }
    if (status.mode === 'remote' && !status.consented) {
        return `В манифесте указан адрес ${status.origin}. Запрос туда не уходит без согласия. Ключ в приложение не записан.`;
    }
    if (status.mode === 'remote') {
        return `Разрешён запрос на ${status.origin}. Ключ в приложение не записан.`;
    }
    return 'Нейросеть не подключена: ключ Gemini ещё не сохранён. Объяснение собирается из записанных карточек. Ключ из AI Studio остаётся в этом браузере и в файлы проекта не записывается.';
}

function matchingCards(question, cards) {
    const words = String(question || '').toLowerCase().split(/[^a-zа-яё0-9]+/i).filter((word) => word.length > 3);
    const ranked = (cards || []).map((card) => {
        const hay = `${card.title} ${card.text}`.toLowerCase();
        const score = words.reduce((sum, word) => sum + (hay.includes(word) ? 1 : 0), 0);
        return { card, score };
    }).filter((item) => item.score > 0);
    ranked.sort((a, b) => b.score - a.score);
    return ranked.slice(0, 8).map((item) => item.card);
}

function geminiPrompt(question, local, cards) {
    const lines = matchingCards(question, cards).map((card) => `- ${card.title}. ${card.text}`);
    return [
        'Ты преподаватель анатомии в учебном атласе. Отвечай по-русски, коротко, без диагноза пациенту.',
        'Опирайся на карточки ниже. Если нужного факта в них нет, так и напиши и не выдумывай сетки, сосуды и числа.',
        lines.length ? `Карточки атласа:\n${lines.join('\n')}` : `Ближайшая карточка: ${local}`,
        `Вопрос: ${question}`
    ].join('\n\n');
}

async function askGemini(question, local, cards) {
    const key = readStorage(GEMINI_KEY).trim();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 45000);
    try {
        const response = await fetch(GEMINI_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'x-goog-api-key': key
            },
            body: JSON.stringify({
                contents: [{ role: 'user', parts: [{ text: geminiPrompt(question, local, cards) }] }],
                generationConfig: {
                    temperature: 0.2,
                    maxOutputTokens: 512,
                    thinkingConfig: { thinkingLevel: 'LOW' }
                }
            }),
            signal: controller.signal
        });
        const data = await response.json().catch(() => ({}));
        const detail = String(data?.error?.message || '').replace(/AIza[\w-]+/g, '').slice(0, 140);
        if (response.status === 401 || response.status === 403) {
            return `${local} Gemini не принял ключ. Проверьте ключ бесплатного тарифа в AI Studio.`;
        }
        if (response.status === 429) {
            return `${local} Бесплатный лимит Gemini на сегодня исчерпан. Выше текст карточки.`;
        }
        if (!response.ok) {
            return `${local} Gemini не ответил${detail ? `: ${detail}` : '.'}`;
        }
        const remote = (data.candidates?.[0]?.content?.parts || [])
            .filter((part) => part.text && !part.thought)
            .map((part) => part.text)
            .join('')
            .trim();
        if (!remote) return `${local} Gemini не вернул текст. Выше карточка атласа.`;
        return `Ответ Gemini 3.8 Flash, бесплатный тариф. ${remote}`;
    } catch (error) {
        if (error?.name === 'AbortError') return `${local} Gemini не успел ответить. Спросите ещё раз.`;
        return `${local} Браузер не открыл соединение с Google.`;
    } finally {
        clearTimeout(timer);
    }
}

export async function askTutor({ question, cards, manifest, curriculumAnswer }) {
    const asked = String(question || '').trim();
    if (asked.length < 4) return 'Напишите вопрос словами из карточки, хотя бы в четыре буквы.';
    const local = curriculumAnswer(question, cards)
        || 'В записанных карточках атласа нет прямого совпадения.';
    const text = `Ответ из карточек атласа, не из нейросети. ${local}`;
    const status = tutorStatus(manifest);
    if (status.mode === 'gemini') {
        if (!status.consented) return text;
        return askGemini(question, text, cards);
    }
    if (status.mode !== 'remote' || !status.consented) return text;
    try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 12000);
        const response = await fetch(manifest.tutorUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ question }),
            signal: controller.signal
        });
        clearTimeout(timer);
        if (!response.ok) return `${text} Адрес из манифеста не ответил.`;
        const data = await response.json();
        const remote = data.answer || data.text || '';
        if (!remote) return text;
        return `Ответ адреса ${status.origin}. ${remote}`;
    } catch (error) {
        console.warn(error);
        return `${text} Адрес из манифеста недоступен.`;
    }
}
