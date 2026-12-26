let selected = 0;
const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const safe = (value) => String(value ?? '').replace(/[&<>"']/g, v => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[v]);
export function atlasCarousel(items) {
    if (!items.length) return '';
    selected = ((selected % items.length) + items.length) % items.length;
    return '<section class="atlas-feature" role="region" aria-label="Избранные 3D-модели">' +
      '<div class="atlas-feature-head"><div class="atlas-edition">ОБЪЁМНАЯ АНАТОМИЯ / 01</div><h2>Изучай в объёме.</h2><p>Поверни. Рассмотри. Разбери на части.</p></div>' +
      '<div class="atlas-deck" aria-label="Листай модели">' +
      items.map((item, index) => '<article class="atlas-model-card" data-card="'+index+'" data-action="'+safe(item.action)+'" data-model="'+safe(item.id)+'"><div class="atlas-card-meta"><span>3D · МОДЕЛЬ '+String(index+1).padStart(2,'0')+'</span><span class="atlas-dot"></span></div><img draggable="false" alt="" src="./media/atlas-preview-'+safe(item.id)+'.png"><div class="atlas-card-copy"><small>'+safe(item.subtitle)+'</small><h3>'+safe(item.title)+'</h3></div></article>').join('') +
      '</div><div class="atlas-carousel-controls"><button class="atlas-arrow" type="button" data-carousel-step="-1" aria-label="Предыдущая модель">←</button><div class="atlas-pagination" aria-live="polite"></div><button class="atlas-arrow" type="button" data-carousel-step="1" aria-label="Следующая модель">→</button></div>' +
      '<button class="atlas-open" type="button" data-atlas-open><span>Открыть в 3D</span><span class="atlas-open-mark" aria-hidden="true">↗</span></button><div class="atlas-preview-credit">Кадры 3D: BodyParts3D · University of Dundee · CC BY 4.0</div></section>';
}
// Activate a completed touch directly; browsers can suppress the compatibility
// click immediately after a swipe. Mouse and keyboard still use native click.
function bindTouchButton(button) {
    let touch=null, lastTouch=-Infinity;
    button.addEventListener('pointerdown',e=>{if(e.pointerType==='touch')touch={id:e.pointerId,x:e.clientX,y:e.clientY};});
    button.addEventListener('pointercancel',()=>{touch=null;});
    button.addEventListener('pointerup',e=>{
        if(!touch || touch.id!==e.pointerId)return;
        const valid=Math.hypot(e.clientX-touch.x,e.clientY-touch.y)<12;
        touch=null;
        if(!valid)return;
        lastTouch=performance.now();
        button.click();
    });
    button.addEventListener('click',e=>{
        if(e.detail>0 && performance.now()-lastTouch<650){e.preventDefault();e.stopImmediatePropagation();}
    },true);
}
export function bindAtlasMotion(panel) {
    const deck=panel.querySelector('.atlas-deck');
    if(deck){
        const cards=[...deck.querySelectorAll('.atlas-model-card')], n=cards.length;
        const open=panel.querySelector('[data-atlas-open]');
        const pager=panel.querySelector('.atlas-pagination');
        const update=(delta=0)=>{
            selected=(selected+delta+n)%n;
            cards.forEach((card,i)=>{
                const dist=(i-selected+n)%n;
                const slot=dist===0?'center':dist===1?'right':dist===n-1?'left':'back';
                card.dataset.slot=slot;
                card.setAttribute('aria-hidden',i===selected?'false':'true');
            });
            const c=cards[selected];
            open.dataset.act=c.dataset.action;
            open.dataset.id=c.dataset.model;
            open.setAttribute('aria-label','Открыть 3D: '+c.querySelector('h3').textContent);
            pager.innerHTML='<span>'+String(selected+1).padStart(2,'0')+' / '+String(n).padStart(2,'0')+'</span><span class="atlas-pips" aria-hidden="true">'+cards.map((_,i)=>'<i class="'+(i===selected?'active':'')+'"></i>').join('')+'</span>';
        };
        update();
        panel.querySelectorAll('[data-carousel-step]').forEach(btn=>{bindTouchButton(btn);btn.addEventListener('click',()=>update(Number(btn.dataset.carouselStep)));});
        let down=false,start=0,last=0;
        deck.addEventListener('pointerdown',e=>{
            if(e.button!==0 && e.pointerType==='mouse')return;
            down=true;start=last=e.clientX;
            deck.setPointerCapture?.(e.pointerId);
        });
        deck.addEventListener('pointermove',e=>{
            if(!down)return;
            last=e.clientX;
            if(!reduce())deck.style.setProperty('--swipe',Math.max(-55,Math.min(55,(last-start)*.42))+'px');
        });
        const finish=e=>{
            if(!down)return; const dx=last-start;down=false;
            deck.style.removeProperty('--swipe');
            if(e.type==='pointercancel')return;
            if(Math.abs(dx)>25)update(dx<0?1:-1);
            else {const rect=deck.getBoundingClientRect(), pos=(e.clientX-rect.left)/rect.width;if(pos<.22)update(-1);else if(pos>.78)update(1);}
        };
        deck.addEventListener('pointerup',finish);deck.addEventListener('pointercancel',finish);
    }
    const slider=panel.querySelector('#explodeRange');
    if(slider){
        const steps=[...panel.querySelectorAll('[data-explode]')];
        let frame=0;
        const paint=()=>steps.forEach(btn=>btn.setAttribute('aria-pressed',String(Math.abs(Number(slider.value)-Number(btn.dataset.explode))<.035)));
        slider.addEventListener('input',paint); slider.addEventListener('pointerdown',()=>cancelAnimationFrame(frame));paint();
        steps.forEach(btn=>btn.addEventListener('click',()=>{
            cancelAnimationFrame(frame);
            const start=Number(slider.value), end=Number(btn.dataset.explode), t0=performance.now();
            const render=(now)=>{
                if(!slider.isConnected)return;
                const t=reduce()?1:Math.min(1,(now-t0)/360);
                slider.value=(start+(end-start)*(1-(1-t)**3)).toFixed(2);
                slider.dispatchEvent(new Event('input',{bubbles:true}));
                if(t<1)frame=requestAnimationFrame(render);
            };
            render(t0);
        }));
    }
    const ranges=panel.querySelectorAll('input[type=range]');
    for(const input of ranges){
      const paint=()=>input.style.setProperty('--fill',((Number(input.value)-Number(input.min||0))/(Number(input.max||100)-Number(input.min||0))*100)+'%');
      input.addEventListener('input',paint); paint();
    }
}
