// MedStudy Ink: adapted from user-approved V6. Actual app actions are data-act routes.
const esc=s=>String(s??'').replace(/[&<>"']/g,v=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[v]);
const menuRows=[
 ['systems','Атлас','Системы органов','M5 8 Q14 4 22 12 Q31 4 40 8 L40 37 Q30 33 22 42 Q14 34 5 37 Z M22 12 L22 42'],
 ['anatomy','3D-модели','Реальные анатомические сетки','M22 4 L42 15 L42 36 L22 47 L2 36 L2 15 Z M2 15 L22 26 L42 15 M22 26 L22 47'],
 ['exam','Практика','Карточки и проверка','M7 5 L35 3 L39 40 L10 45 Z M14 16 L29 15 M15 25 L30 24 M16 34 L27 33'],
 ['progress','Прогресс','Твой путь','M4 5 L4 42 L42 42 M10 34 L19 22 L27 26 L39 10 M31 10 L39 10 L39 18']
];
export function inkHome(){return `<section class="ink-main" aria-label="MedStudy"><div class="ink-shell">
        <div class="ink-figure-stage">
          <canvas id="inkFigure" tabindex="0" role="button" aria-label="Живой рисованный персонаж. Коснитесь, потяните или нажмите Enter." data-pose="idle">Рисованный персонаж MedStudy</canvas>
        </div>
        <button id="inkPull" type="button" class="ink-pull" aria-label="Потянуть или открыть меню" aria-expanded="false" aria-controls="inkMenu">
          <svg class="ink-pull-line" viewBox="0 0 42 100" aria-hidden="true"><path d="M20 0 Q19 22 22 40 T20 75" stroke="#f8f8f5" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M22 0 Q24 32 21 55" stroke="#b1b1ad" stroke-width=".8" fill="none" stroke-linecap="round"/></svg>
          <span class="ink-pull-knob" aria-hidden="true"><svg viewBox="0 0 44 64"><path d="M22 5 C18 10 5 26 6 40 C7 53 16 59 23 58 C36 56 41 45 37 34 C32 22 25 15 22 5Z" fill="#050505" stroke="#fff" stroke-width="2.1" stroke-linejoin="round"/><path d="M20 15 Q8 32 11 42 Q13 50 21 52 M27 21 L31 33 M33 40 Q33 47 28 51" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/></svg><i>ТЯНИ!</i></span>
        </button>
      </div>
      <div id="inkMenu" class="ink-menu" role="dialog" aria-modal="true" aria-labelledby="inkMenuTitle" hidden>
<div class="ink-scroll"><div class="ink-sheet"><header class="ink-menu-head"><span>MEDSTUDY</span><button type="button" data-ink-close aria-label="Закрыть меню">×</button></header>
<h2 id="inkMenuTitle">Навигация</h2><p class="ink-note">Листай, изучай, повторяй.</p>
<nav class="ink-menu-links" aria-label="Разделы">${menuRows.map(([id,title,sub,svg],i)=>`<button type="button" data-act="nav" data-id="${id}" style="--row:${i}"><span class="ink-id"><small>0${i+1}</small><svg viewBox="0 0 46 50" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${svg}"/></svg></span><span class="ink-link-copy"><b>${title}</b><small>${sub}</small></span><span class="ink-link-arrow" aria-hidden="true">→</span></button>`).join('')}</nav>
</div><button class="ink-roll" type="button" data-ink-close aria-label="Потянуть вверх, чтобы свернуть"></button><span class="ink-roll-hint" aria-hidden="true">Потянуть вверх</span></div></div></section>`;}
export const INK_ART={
  "muscular": {
    "image": "muscular-schematic.svg",
    "title": "Скелетная мышца",
    "type": "Условная учебная схема",
    "source": "https://openstax.org/books/anatomy-and-physiology-2e/pages/10-2-skeletal-muscle"
  },
  "nervous": {
    "image": "nervous-schematic.svg",
    "title": "Мультиполярный нейрон",
    "type": "Условная учебная схема",
    "source": "https://openstax.org/books/anatomy-and-physiology-2e/pages/12-2-nervous-tissue"
  },
  "reproductive": {
    "image": "reproductive-schematic.svg",
    "title": "Матка и придатки",
    "type": "Условная учебная схема",
    "source": "https://openstax.org/books/anatomy-and-physiology-2e/pages/27-2-anatomy-and-physiology-of-the-ovarian-reproductive-system"
  },
  "lymphatic": {
    "image": "lymphatic-schematic.svg",
    "title": "Лимфатический узел",
    "type": "Условная учебная схема",
    "source": "https://openstax.org/books/anatomy-and-physiology-2e/pages/21-1-anatomy-of-the-lymphatic-and-immune-systems"
  },
  "senses": {
    "image": "senses-schematic.svg",
    "title": "Глаз · условный разрез",
    "type": "Условная учебная схема",
    "source": "https://openstax.org/books/anatomy-and-physiology-2e/pages/14-1-sensory-perception"
  },
  "histology": {
    "image": "histology-schematic.svg",
    "title": "Однослойный эпителий",
    "type": "Условная учебная схема",
    "source": "https://openstax.org/books/anatomy-and-physiology-2e/pages/4-2-epithelial-tissue"
  },
  "neuro": {
    "image": "neuro-schematic.svg",
    "title": "Головной мозг · вид сбоку",
    "type": "Условная учебная схема",
    "source": "https://openstax.org/books/anatomy-and-physiology-2e/pages/13-2-the-central-nervous-system"
  },
  "dental": {
    "image": "dental-schematic.svg",
    "title": "Двухкорневой зуб · условный разрез",
    "type": "Условная учебная схема",
    "source": "https://openstax.org/books/anatomy-and-physiology-2e/pages/23-3-the-mouth-pharynx-and-esophagus"
  },
  "integumentary": {
    "image": "integumentary-schematic.svg",
    "title": "Кожа · слои",
    "type": "Условная учебная схема",
    "source": "https://openstax.org/books/anatomy-and-physiology-2e/pages/5-1-layers-of-the-skin"
  },
  "skeletal": {
    "image": "skeleton-ink.png",
    "title": "Скелет",
    "type": "BodyParts3D · CC BY 4.0",
    "source": "https://lifesciencedb.jp/bp3d/"
  },
  "cardiovascular": {
    "image": "heart-ink.png",
    "title": "Сердце",
    "type": "BodyParts3D · CC BY 4.0",
    "source": "https://lifesciencedb.jp/bp3d/"
  },
  "respiratory": {
    "image": "lungs-ink.png",
    "title": "Лёгкие и трахея",
    "type": "BodyParts3D · CC BY 4.0",
    "source": "https://lifesciencedb.jp/bp3d/"
  },
  "digestive": {
    "image": "gut-small-intestine.png",
    "title": "Тонкая кишка",
    "type": "Условная учебная схема",
    "source": "https://openstax.org/books/anatomy-and-physiology-2e/pages/23-6-the-small-and-large-intestines"
  },
  "urinary": {
    "image": "urinary-ureter.png",
    "title": "Мочеточник",
    "type": "Условная учебная схема",
    "source": "https://openstax.org/books/anatomy-and-physiology-2e/pages/25-2-gross-anatomy-of-urine-transport"
  },
  "endocrine": {
    "image": "endo-adrenal.png",
    "title": "Надпочечник",
    "type": "Условная учебная схема",
    "source": "https://openstax.org/books/anatomy-and-physiology-2e/pages/17-6-the-adrenal-glands"
  }
};
export function systemArt(id){
 const a=INK_ART[id];if(!a)return '<div class="ink-art-pending" role="note">Рисунок пока не добавлен.<br><small>Учебная информация ниже.</small></div>';
 const mesh=a.image.endsWith('-ink.png'),mc=mesh?'mesh-ink':a.image.endsWith('.svg')?'schematic-ink':'paper-ink';
 const base=`<img draggable="false" alt="${esc(a.title)}" src="./media/ink/${a.image}">`;
 const art=mesh?`<div class="ink-mesh-stack">${base}<img class="ink-mesh-ghost" aria-hidden="true" alt="" src="./media/ink/${a.image.replace('.png','-1.png')}"><img class="ink-mesh-ghost g2" aria-hidden="true" alt="" src="./media/ink/${a.image.replace('.png','-2.png')}"></div>`:base;
 return `<figure class="ink-anatomy-art ${mc}">${art}<figcaption>${esc(a.title)} · ${esc(a.type)} · <a href="${esc(a.source)}" target="_blank" rel="noopener noreferrer">Источник</a></figcaption></figure>`;
}
export function systemsDeck(list,selected,hasModel){let i=Math.max(0,Math.min(list.length-1,selected));const s=list[i];return `<section class="ink-system-deck" aria-label="Перелистывание систем">
<div class="ink-system-top"><span>АТЛАС / ${String(i+1).padStart(2,'0')}</span><span>${i+1} / ${list.length}</span></div>
<div class="ink-system-page" data-ink-swipe><h2>${esc(s.title)}</h2><p class="ink-latin">${esc(s.latin)}</p>${systemArt(s.id)}</div>
<div class="ink-pager"><button type="button" data-act="ink-system-prev" aria-label="Предыдущая система">←</button><span>Листай системы</span><button type="button" data-act="ink-system-next" aria-label="Следующая система">→</button></div>
<button class="ink-primary" type="button" data-act="ink-study" data-id="${esc(s.id)}">Изучить <span>→</span></button>
<p class="ink-small">${hasModel(s)?'Доступны настоящие 3D-модели':'Тема без подключённой 3D-модели'}</p>
</section>`;}
const shape='M168 24C147 24 134 42 134 63C134 81 145 94 156 99L152 112C120 117 101 128 95 151L79 249Q77 261 88 263L101 262L119 176L119 250L124 297L138 399L159 399L168 268L176 399L197 399L212 297L217 250L217 176L235 262L248 263Q259 261 257 249L241 151Q235 119 184 112L181 99C194 90 202 79 202 63C202 42 189 24 168 24Z';
export function progressInk(percent,label='точность ответов',count=null){const p=Math.max(0,Math.min(100,Number(percent)||0));const y=399-3.75*p;return `<figure class="ink-progress-art" aria-label="${esc(label)}: ${p} процентов"><svg viewBox="0 0 336 425" role="img"><defs><clipPath id="progressPerson"><path d="${shape}"/></clipPath><clipPath id="progressFill"><rect class="ink-progress-fill" x="0" y="${y}" width="336" height="${Math.max(0,399-y)}"/></clipPath></defs><path d="${shape}" stroke="#d7d1c5" stroke-width="1.5" fill="none"/><g clip-path="url(#progressPerson)"><g clip-path="url(#progressFill)">${Array.from({length:124},(_,i)=>`<path d="M75 ${28+3.1*i} Q166 ${31+3.1*i+Math.sin(i*.7)*3} 261 ${25+3.1*i}" fill="none" stroke="#f1eddf" stroke-width="1.5" stroke-linecap="round"/>`).join('')}</g></g></svg><figcaption><b>${count===null?p+'%':esc(count)}</b><span>${esc(label)}</span></figcaption></figure>`;}
export function bindSystemSwipe(panel,step){const node=panel.querySelector('[data-ink-swipe]');if(!node)return;let p=null;node.addEventListener('pointerdown',e=>{if(e.button!==0)return;p={id:e.pointerId,x:e.clientX,y:e.clientY};node.setPointerCapture?.(e.pointerId)});node.addEventListener('pointerup',e=>{if(!p||p.id!==e.pointerId)return;const dx=e.clientX-p.x,dy=e.clientY-p.y;p=null;if(Math.abs(dx)>40&&Math.abs(dx)>Math.abs(dy))step(dx<0?1:-1)});node.addEventListener('pointercancel',()=>p=null);}
