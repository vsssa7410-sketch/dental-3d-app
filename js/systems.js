export const SYSTEMS = [
    {
        id: 'dental',
        title: 'Зубы и челюстно-лицевая область',
        latin: 'Dentes et regio maxillofacialis',
        english: 'Teeth and maxillofacial region',
        status: 'ready',
        text: '26 сканов постоянных и молочных зубов. Слои эмали отдельными сетками не размечены.',
        missing: '',
        needed: ''
    },
    {
        id: 'skeletal',
        title: 'Скелетная система',
        latin: 'Systema skeletale',
        english: 'Skeletal system',
        status: 'ready',
        text: 'Целый череп по КТ, кости черепа, позвоночный столб, грудная клетка, таз, конечности, кисти и стопы отдельными сетками.',
        missing: 'Слуховых косточек, глазничного содержимого, копчика, рёберных хрящей и сесамовидных костей в этих наборах нет. Подвздошная, седалищная и лобковая сращены в одну тазовую кость. Межпозвоночные диски не размечены.',
        needed: 'Следующие кости и суставы добавляются только своим GLB с именами сеток.'
    },
    {
        id: 'muscular',
        title: 'Мышечная система',
        latin: 'Systema musculare',
        english: 'Muscular system',
        status: 'awaiting-models',
        text: 'Скелетные мышцы, группы, сухожилия и фасции.',
        missing: 'Отдельных мышечных сеток в проекте нет.',
        needed: 'GLB с отдельными мешами мышц. Без такой сегментации разборка и слои будут пустыми.'
    },
    {
        id: 'nervous',
        title: 'Нервная система',
        latin: 'Systema nervosum',
        english: 'Nervous system',
        status: 'awaiting-models',
        text: 'Периферические нервы, ганглии и сплетения.',
        missing: 'Сеток нервов нет. Головной мозг вынесен в нейроанатомию.',
        needed: 'GLB нервов с именами стволов. Капиллярное сплетение и выдуманные ветви не подставляются.'
    },
    {
        id: 'cardiovascular',
        title: 'Сердечно-сосудистая система',
        latin: 'Systema cardiovasculare',
        english: 'Cardiovascular system',
        status: 'ready',
        text: 'Сердце: четыре камеры и лёгочный ствол. На модели запускаются учебный сердечный цикл и схема проведения импульса по камерам.',
        missing: 'Клапаны, узлы проводящей системы и сосудистое русло отдельными сетками не размечены.',
        needed: 'Отдельные сетки клапанов и узлов, если они появятся в открытом архиве. Капиллярное русло целиком в сцену не входит.'
    },
    {
        id: 'respiratory',
        title: 'Дыхательная система',
        latin: 'Systema respiratorium',
        english: 'Respiratory system',
        status: 'ready',
        text: 'Трахея, оба лёгких и диафрагма. На модели запускается учебный дыхательный цикл.',
        missing: 'Гортань, бронхи и носовая полость отдельными сетками не размечены. Доли лёгкого собраны в одну сетку стороны.',
        needed: 'Отдельные сетки гортани и бронхов, если нужна разборка дыхательных путей.'
    },
    {
        id: 'digestive',
        title: 'Пищеварительная система',
        latin: 'Systema digestorium',
        english: 'Digestive system',
        status: 'awaiting-models',
        text: 'Глотка, пищевод, желудок, кишечник, печень и поджелудочная железа.',
        missing: 'Зубы есть в соседнем разделе. Глотки, пищевода и органов брюшной полости в models нет.',
        needed: 'GLB органов пищеварения. Ротовая полость не заменяется сканом одного зуба.'
    },
    {
        id: 'urinary',
        title: 'Мочевыделительная система',
        latin: 'Systema urinarium',
        english: 'Urinary system',
        status: 'awaiting-models',
        text: 'Почки, мочеточники, мочевой пузырь и мочеиспускательный канал.',
        missing: 'Моделей почек и мочевых путей нет.',
        needed: 'GLB мочевыделительных органов с лицензией CC0, CC BY, MIT или BSD.'
    },
    {
        id: 'reproductive',
        title: 'Репродуктивная система',
        latin: 'Systemata genitalia',
        english: 'Reproductive system',
        status: 'awaiting-models',
        text: 'Мужские и женские репродуктивные органы.',
        missing: 'Моделей нет.',
        needed: 'Два отдельных GLB: мужской и женский. Один универсальный силуэт не используется.'
    },
    {
        id: 'endocrine',
        title: 'Эндокринная система',
        latin: 'Systema endocrinum',
        english: 'Endocrine system',
        status: 'awaiting-models',
        text: 'Железы внутренней секреции.',
        missing: 'Отдельных моделей желёз нет.',
        needed: 'GLB гипофиза, щитовидной железы, надпочечников и других желёз. Точки на схеме без сетки не считаются моделью.'
    },
    {
        id: 'lymphatic',
        title: 'Лимфатическая система',
        latin: 'Systema lymphoideum',
        english: 'Lymphatic system',
        status: 'awaiting-models',
        text: 'Лимфатические сосуды, узлы и органы.',
        missing: 'Моделей лимфатических структур нет.',
        needed: 'GLB селезёнки, тимуса, узлов и крупных стволов. Полная капиллярная сеть не рисуется без исходной сетки.'
    },
    {
        id: 'integumentary',
        title: 'Покровная система',
        latin: 'Integumentum commune',
        english: 'Integumentary system',
        status: 'awaiting-models',
        text: 'Кожа, эпидермис, дерма, подкожная клетчатка, волосы и ногти.',
        missing: 'Сетки кожи нет. Прозрачность оболочки зуба — не модель кожи.',
        needed: 'Сегментированный GLB покровов. Ползунок прозрачности зуба сюда не переносится.'
    },
    {
        id: 'senses',
        title: 'Органы чувств',
        latin: 'Organa sensuum',
        english: 'Sense organs',
        status: 'awaiting-models',
        text: 'Глаз, ухо, обоняние и вкус.',
        missing: 'Моделей глаза и уха нет.',
        needed: 'Отдельные GLB глазного яблока и височной кости с ухом.'
    },
    {
        id: 'histology',
        title: 'Гистология',
        latin: 'Histologia',
        english: 'Histology',
        status: 'text-only',
        text: 'Отдельных микроскопических моделей нет. Тексты тканей зуба уже открываются в атласе.',
        missing: 'Нет срезов, клеток и микропрепаратов в 3D.',
        needed: 'Модели тканей или лицензионные микрофотографии. Пока доступен только текстовый разбор тканей зуба.',
        openModule: 'layers',
        openLabel: 'Открыть ткани зуба'
    },
    {
        id: 'neuro',
        title: 'Нейроанатомия',
        latin: 'Neuroanatomia',
        english: 'Neuroanatomy',
        status: 'awaiting-models',
        text: 'Головной мозг, спинной мозг, отделы и проводящие пути.',
        missing: 'Модели мозга нет.',
        needed: 'Сегментированный GLB мозга с именами долей, ствола, мозжечка и желудочков.'
    }
];

export function systemById(id) {
    return SYSTEMS.find((item) => item.id === id) || null;
}
