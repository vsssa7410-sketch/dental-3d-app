export const CYCLES = {
    cardiac: {
        id: 'cardiac',
        title: 'Сердечный цикл',
        period: 800,
        ease: 0.42,
        phases: [
            {
                id: 'atrial',
                title: 'Систола предсердий',
                span: '0–0,10 с из цикла 0,80 с',
                start: 0,
                end: 0.125,
                scale: { 'atrium-right': 0.84, 'atrium-left': 0.84 }
            },
            {
                id: 'iso-in',
                title: 'Изоволюметрическое сокращение',
                span: '0,10–0,15 с',
                start: 0.125,
                end: 0.1875,
                scale: { 'ventricle-right': 0.94, 'ventricle-left': 0.94 }
            },
            {
                id: 'eject',
                title: 'Изгнание',
                span: '0,15–0,37 с',
                start: 0.1875,
                end: 0.4625,
                scale: { 'ventricle-right': 0.76, 'ventricle-left': 0.74 }
            },
            {
                id: 'iso-out',
                title: 'Изоволюметрическое расслабление',
                span: '0,37–0,43 с',
                start: 0.4625,
                end: 0.5375,
                scale: { 'ventricle-right': 0.9, 'ventricle-left': 0.9 }
            },
            {
                id: 'fill',
                title: 'Наполнение желудочков',
                span: '0,43–0,80 с',
                start: 0.5375,
                end: 1,
                scale: { 'atrium-right': 1.05, 'atrium-left': 1.05, 'ventricle-right': 1.04, 'ventricle-left': 1.04 }
            }
        ]
    },
    conduction: {
        id: 'conduction',
        title: 'Проведение импульса',
        period: 800,
        ease: 0.5,
        phases: [
            {
                id: 'atria',
                title: 'Предсердия',
                span: '0–0,08 с. Синусовый узел отдельной сеткой не размечен',
                start: 0,
                end: 0.1,
                bright: ['atrium-right', 'atrium-left']
            },
            {
                id: 'delay',
                title: 'Задержка перед желудочками',
                span: '0,08–0,18 с',
                start: 0.1,
                end: 0.22,
                bright: ['atrium-right', 'atrium-left']
            },
            {
                id: 'ventricles',
                title: 'Желудочки',
                span: '0,18–0,32 с. Пучок Гиса отдельной сеткой не размечен',
                start: 0.22,
                end: 0.4,
                bright: ['ventricle-right', 'ventricle-left']
            },
            {
                id: 'rest',
                title: 'Пауза',
                span: '0,32–0,80 с',
                start: 0.4,
                end: 1,
                bright: []
            }
        ]
    },
    breathing: {
        id: 'breathing',
        title: 'Дыхание',
        period: 5000,
        ease: 0.06,
        phases: [
            {
                id: 'in',
                title: 'Вдох',
                span: '0–2 с из цикла 5 с',
                start: 0,
                end: 0.4,
                scale: { 'lung-right': 1.12, 'lung-left': 1.12 },
                shift: { diaphragm: [0, -0.24, 0] }
            },
            {
                id: 'out',
                title: 'Выдох',
                span: '2–5 с',
                start: 0.4,
                end: 1,
                scale: { 'lung-right': 0.96, 'lung-left': 0.96 },
                shift: { diaphragm: [0, 0.06, 0] }
            }
        ]
    }
};
