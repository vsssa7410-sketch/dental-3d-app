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

## Модели зубов

| Файлы | Источник | Лицензия |
|---|---|---|
| `models/maxillary_left_central_incisor.glb`, `mandibular_central_incisor_31.glb`, `mandibular_left_canine.glb`, `maxillary_second_premolar.glb`, `mandibular_left_second_premolar.glb`, `mandibular_second_molar.glb`, `maxillary_third_molar.glb`, `primary_*.glb` | University of Dundee, School of Dentistry, коллекция Dundee Tooth Morphology, https://sketchfab.com/DundeeDental | CC BY 4.0. В подписи модели указан университет |
| Остальные GLB в `models/` | Сканы, уже лежавшие в проекте до этой выгрузки | Подпись в `models/manifest.json` |

Отдельной сегментированной модели эмаль/дентин/пульпа с открытой лицензией в проект не добавлено. Если в GLB нет сеток с именами enamel, dentin, cementum, pulp, canals, periodontium, bone, раздел слоёв прямо об этом говорит и показывает схему.

Отдельная микро-КТ моляра с полостью (Melbourne Dental School, CC BY, Sketchfab) не включена: около 2,8 млн треугольников, это слишком тяжело для Telegram. Поражение вырезается на уже загруженном скане: полость, пятно, скол, клин, эрозия, стёртость и очаг у верхушки. Тот же очаг рисуется в рентген-шейдере.

## Снимки

Учебный рентген-снимок с лицензией CC0 или CC BY в проект не вкладывался. Radiopaedia (CC BY-NC-SA) и закрытые архивы не использовались. Ключ плотностей — текстовая схема, не чужой кадр.

## Тексты патологий

Карточки — краткий учебный пересказ, не цитата. Ориентиры: [ВОЗ, Oral health](https://www.who.int/news-room/fact-sheets/detail/oral-health), [MSD Manual, Caries](https://www.msdmanuals.com/professional/dental-disorders/common-dental-disorders/caries). Это не клиническая рекомендация Минздрава и не диагноз.

## Иконки и шрифт

Иконки вкладок и схем — собственные inline SVG. Пакеты Lucide, Tabler и Heroicons целиком не подключались.

Шрифт интерфейса — системный (`Segoe UI`, `system-ui`). Inter/Manrope/Geist не встраивались, чтобы приложение не зависело от загрузки шрифта.

## Проверка

- Главная открывается, в подписи новых зубов есть University of Dundee и CC BY.
- Рентгенология: чипы меняют ракурс и срез, ползунок экспозиции меняет яркость, шторка делит обычный вид и рентген-режим, «Сделать снимок» кладёт кадр с подписью «учебная визуализация».
- Патологии: шкала от пятна до апекса и чипы убыли переключают метку, ползунок стадии меняет размер, шторка делит норму и поражение, кнопка включает рентген-режим.
- Слои: стопка и ползунки прозрачности двигают схему; если отдельной сетки нет, текст об этом остаётся. Раздвижение двигает полосы и, при наличии сеток, сами сетки.
- Сечения: четыре направления, ползунок, автослайдер, окно среза, «Показать как на снимке», клик по окну пишет ближайший ориентир, если он размечен.
- При выключенном CDN three.js приложение не соберёт сцену; локальные GLB и тексты остаются в папке `models`.
