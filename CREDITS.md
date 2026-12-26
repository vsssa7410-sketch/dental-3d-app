# Источники и лицензии

Учебная визуализация MedStudy — Dental Atlas. Чужие модели и снимки не выдаются за собственные. Если в подписи нет отдельного файла рентгенограммы, картинка на экране построена шейдером по сетке зуба.

## Движок

| Что | Источник | Версия | Лицензия |
|---|---|---|---|
| three.js, включая EffectComposer, RenderPass, UnrealBloomPass, FilmPass, OutputPass, RoomEnvironment, OrbitControls, GLTFLoader, DRACOLoader, CSS2DRenderer | https://github.com/mrdoob/three.js | 0.160.0, CDN `unpkg.com/three@0.160.0` | MIT |
| Draco decoder | https://github.com/google/draco | 1.5.6, `www.gstatic.com/draco` | Apache-2.0 |
| Telegram Web App script | https://telegram.org/js/telegram-web-app.js | скрипт клиента | Условия Telegram |

Пост-обработка подключается только в рентген-режиме. Если CDN не открылся, остаётся локальный шейдер `js/look.js` (плёнка через шум в шейдере, без bloom).

RoomEnvironment — студийное окружение из примеров three.js. Отдельный HDRI Poly Haven не скачивался: файл в несколько мегабайт тяжёл для Telegram. Свет сцены работает без него.

three-mesh-bvh не подключён. Для одного зуба хватает `Raycaster` из three.js.

Motion One, anime.js и GSAP не подключались. Переходы сделаны на CSS.

## Шейдер рентгена

`js/look.js` — собственный фрагментный шейдер: Fresnel-кромка, толщина по углу взгляда, зерно. Идея кромки совпадает с открытыми примерами three.js (`MeshPhysicalMaterial` transmission) и учебными Fresnel-шейдерами. Это не копия Shadertoy-сцены и не снимок пациента. В интерфейсе подписано «учебная визуализация».

## Череп

`models/visible_human_male_skull.glb` — уменьшенная сетка Visible Human Male Skull, NIH 3D, запись [3DPX-012260](https://3d.nih.gov/entries/3DPX-012260), автор Kristen Browne. Лицензия на записи NIH 3D: CC BY. В файле одна сетка `VHM_Skull_0_NIH3D`, около 164 тыс. треугольников, 12,7 МБ. Это учебная визуализация по КТ, не снимок пациента и не разделённые кости черепа. Полная опубликованная сетка той же записи тяжелее и в атлас не входила.

`models/bodyparts3d_skull_bones.glb` — 23 отдельные кости черепа и подъязычная кость из уменьшенных сеток BodyParts3D 4.0 (PARTOF, 99%). BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International. [Лицензия](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html). 129 486 треугольников, 2,5 МБ. Слуховые косточки и содержимое глазниц в файл не входили. Это учебная визуализация одной сегментации взрослого, не скан пациента.

`models/bodyparts3d_vertebral_column.glb` — 24 позвонка и крестец из тех же уменьшенных сеток BodyParts3D 4.0. Та же подпись и лицензия CC BY 4.0. 70 086 треугольников, 1,4 МБ. Копчик и межпозвоночные диски в файл не входили.

`models/bodyparts3d_rib_cage.glb` — 24 ребра, рукоятка, тело и мечевидный отросток грудины из тех же сеток BodyParts3D 4.0. Та же подпись и лицензия CC BY 4.0. 178 876 треугольников, 3,1 МБ. Рёберные хрящи в файл не входили.

`models/bodyparts3d_bony_pelvis.glb` — правая и левая тазовые кости и крестец из тех же сеток BodyParts3D 4.0. Та же подпись и лицензия CC BY 4.0. 14 628 треугольников, 271 КБ. Подвздошная, седалищная и лобковая в источнике не разделены. Копчик в файл не входил.

`models/bodyparts3d_upper_limb.glb` — ключицы, лопатки, плечевые, лучевые и локтевые кости обеих сторон из тех же сеток BodyParts3D 4.0. Та же подпись и лицензия CC BY 4.0. 67 190 треугольников, 1,2 МБ. Кости кисти в файл не входили.

`models/bodyparts3d_lower_limb.glb` — бедренные кости, надколенники, большеберцовые и малоберцовые кости обеих сторон из тех же сеток. Та же подпись и лицензия CC BY 4.0. 12 544 треугольника, 230 КБ. Кости стопы вынесены в отдельный файл.

`models/bodyparts3d_hand.glb` — 54 кости обеих кистей: запястье, пясть и фаланги. Та же подпись и лицензия CC BY 4.0. 19 948 треугольников, 439 КБ. Кисти в файле стоят рядом, не на ширине плеч. Сесамовидных костей нет.

`models/bodyparts3d_foot.glb` — 52 кости обеих стоп: предплюсна, плюсна и фаланги. Та же подпись и лицензия CC BY 4.0. 30 328 треугольников, 637 КБ. Стопы в файле стоят рядом, не на ширине таза. Сесамовидных костей нет.

`models/bodyparts3d_heart.glb` — правое и левое предсердия, правый и левый желудочки, лёгочный ствол из тех же сеток BodyParts3D 4.0. Та же подпись и лицензия CC BY 4.0. 72 370 треугольников, 1,4 МБ. Клапаны и узлы проводящей системы в файл не входили. Общие куски стенки предсердия и желудочка оставлены у желудочка. Масштаб в сердечном цикле и подсветка проведения — учебная схема на записанном расписании, не запись одного сердца.

`models/bodyparts3d_respiration.glb` — правое и левое лёгкие, трахея и диафрагма из тех же сеток. Та же подпись и лицензия CC BY 4.0. 188 268 треугольников, 3,5 МБ. Гортань и бронхи отдельными сетками не входили, доли лёгкого собраны в одну сетку стороны. Сдвиг диафрагмы в дыхательном цикле схематический.

## Модели зубов

| Файлы | Источник | Лицензия |
|---|---|---|
| `models/maxillary_left_central_incisor.glb`, `mandibular_central_incisor_31.glb`, `mandibular_left_canine.glb`, `maxillary_second_premolar.glb`, `mandibular_left_second_premolar.glb`, `mandibular_second_molar.glb`, `maxillary_third_molar.glb`, `primary_*.glb` | University of Dundee, School of Dentistry, коллекция Dundee Tooth Morphology, https://sketchfab.com/DundeeDental | CC BY 4.0. В подписи модели указан университет |
| Остальные GLB в `models/` | Сканы, уже лежавшие в проекте до этой выгрузки | Подпись в `models/manifest.json` |

Отдельной сегментированной модели эмаль/дентин/пульпа с открытой лицензией в проект не добавлено. Если в GLB нет сеток с именами enamel, dentin, cementum, pulp, canals, periodontium, bone, раздел слоёв прямо об этом говорит и показывает схему.

Отдельная микро-КТ моляра с полостью (Melbourne Dental School, CC BY, Sketchfab) не включена: около 2,8 млн треугольников, это слишком тяжело для Telegram. Поражение вырезается на уже загруженном скане: полость, пятно, скол, клин, эрозия, стёртость и очаг у верхушки. Тот же очаг рисуется в рентген-шейдере.

## Снимки

`media/pano-wisdom.jpg` — панорамная рентгенограмма, ретенированные третьи моляры у подростка. Автор: Coronation Dental Specialty Group. Страница файла: https://commons.wikimedia.org/wiki/File:Basic_panoramic_radiograph.jpg. Лицензия CC BY 3.0. На кадре разобраны правая сторона пациента, верхний и нижний ряды, полость носа, верхнечелюстная пазуха и ретенированный верхний третий моляр. Канал нижней челюсти и мыщелок отдельной точкой не отмечены: их край на этом файле не читается уверенно.

`media/pano-hypodontia.jpg` — панорамная рентгенограмма при нехватке зубов. Источник: Kitakawa et al., Incontinentia pigmenti presenting as hypodontia in a 3-year-old girl: a case report, Journal of Medical Case Reports 2009, 3:116, https://doi.org/10.1186/1752-1947-3-116. Файл: https://commons.wikimedia.org/wiki/File:Orthopantomogram_Bloch-Sulzberger_syndrome.jpg. Лицензия CC BY 2.0. На кадре разобраны метка R, ряды с промежутками, полость носа и мыщелок. Это другой человек, не парный кадр к предыдущему снимку.

Прицельный снимок, прикусной снимок и пара «находка и соседний кадр того же человека» с лицензией CC0, CC BY или общественным достоянием в проект не входили. Файлы CC BY-SA и CC BY-NC не брались. Кнопок этих классов нет.

Микрофотографий эмали, дентина, цемента и пульпы с такой лицензией в проект не входило. Ползунок гистологии меняет оболочку скана и не называется срезом.

Ролика препарирования с лицензией CC0, CC BY или общественным достоянием, где в кадре виден один класс зуба, в проект не входило. Лекция ВМС США 1990 года о принципах коронок — слайд-фильм на много классов и не подписана ни одним зубом. Кнопки «Смотреть» нет.

## Шрифты

`fonts/CormorantGaramond-Medium.ttf` — Cormorant Garamond, антиква для названий. SIL Open Font License 1.1, https://github.com/CatharsisFonts/Cormorant.

`fonts/BarlowCondensed-Regular.ttf` и `fonts/BarlowCondensed-Medium.ttf` — Barlow Condensed, узкий гротеск для кнопок и цифр. SIL Open Font License 1.1, https://github.com/jpt/barlow.

## Тексты патологий

Карточки — краткий учебный пересказ, не цитата. Ориентиры: [ВОЗ, Oral health](https://www.who.int/news-room/fact-sheets/detail/oral-health), [MSD Manual, Caries](https://www.msdmanuals.com/professional/dental-disorders/common-dental-disorders/caries). Это не клиническая рекомендация Минздрава и не диагноз.

## Иконки и шрифт

Иконки вкладок и схем — собственные inline SVG. Пакеты Lucide, Tabler и Heroicons целиком не подключались.

Крупные названия набраны Cormorant Garamond, кнопки и цифры — Barlow Condensed. Оба файла лежат в `fonts/`, лицензия SIL OFL. Системный Segoe UI больше не используется.

## Проверка

- Главная открывается, в подписи новых зубов есть University of Dundee и CC BY.
- Рентгенология показывает только файлы из `media/`. Шейдер Fresnel в этом разделе не подписывается рентгенограммой. В досье кнопка «Плотность на скане» подписана «схема плотности, не рентгенограмма».
- Патологии: шкала от пятна до апекса и чипы убыли переключают метку, ползунок стадии меняет размер, шторка делит норму и поражение, кнопка включает рентген-режим.
- Слои: стопка и ползунки прозрачности двигают схему; если отдельной сетки нет, текст об этом остаётся. Раздвижение двигает полосы и, при наличии сеток, сами сетки.
- Сечения: четыре направления, ползунок, автослайдер, окно среза, «Показать как на снимке», клик по окну пишет ближайший ориентир, если он размечен.
- При выключенном CDN three.js приложение не соберёт сцену; локальные GLB и тексты остаются в папке `models`.

## Кадры карусели Atlas Cobalt (новый интерфейс)

- atlas-preview-skull-bones.png, atlas-preview-heart.png, atlas-preview-respiration.png: кадры существующих GLB BodyParts3D 4.0, © The Database Center for Life Science, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), [источник и лицензия](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html). Рендеринг камерой атласа, обрезка прозрачных полей; геометрия не изменена.
- atlas-preview-m31.png: кадр существующей учебной GLB-модели зуба 31, University of Dundee, School of Dentistry, [Dundee Tooth Morphology](https://sketchfab.com/DundeeDental), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Рендеринг камерой атласа, обрезка прозрачных полей; геометрия не изменена.
- Кадры прежних сканов без явной лицензии не добавлялись в карусель. Существующий каталог и все GLB оставлены как есть.

