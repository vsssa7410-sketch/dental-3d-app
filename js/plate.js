const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;

export function createPlate(host, hooks = {}) {
    host.innerHTML = `<div class="plate-stage film">
      <canvas class="plate-canvas"></canvas>
      <div class="plate-marks"></div>
      <p class="plate-measure" hidden></p>
    </div>`;
    const stage = host.querySelector(".plate-stage");
    const canvas = host.querySelector(".plate-canvas");
    const marks = host.querySelector(".plate-marks");
    const measure = host.querySelector(".plate-measure");
    const ctx = canvas.getContext("2d", { alpha: false });
    const images = new Map();
    let plate = null;
    let partner = null;
    let view = {
        brightness: 1,
        contrast: 1,
        negative: false,
        labels: true,
        quiz: false,
        order: -1,
        curtain: 1,
        ruler: false
    };
    let scale = 1;
    let panX = 0;
    let panY = 0;
    let drag = null;
    let pinch = null;
    let rule = null;
    let frame = null;
    let seen = "";

    function loadImage(file) {
        if (!file) return Promise.resolve(null);
        if (images.has(file)) return images.get(file);
        const task = new Promise((resolve, reject) => {
            const image = new Image();
            image.onload = () => resolve(image);
            image.onerror = () => reject(new Error(file));
            image.src = file;
        });
        images.set(file, task);
        return task;
    }

    function fit(image) {
        const width = stage.clientWidth || 320;
        const height = stage.clientHeight || 240;
        const ratio = Math.min(width / image.width, height / image.height);
        return {
            width,
            height,
            drawW: image.width * ratio * scale,
            drawH: image.height * ratio * scale,
            left: (width - image.width * ratio * scale) / 2 + panX,
            top: (height - image.height * ratio * scale) / 2 + panY,
            ratio: ratio * scale
        };
    }

    function resetView() {
        scale = 1;
        panX = 0;
        panY = 0;
        draw();
    }

    async function draw() {
        const width = stage.clientWidth || 320;
        const height = stage.clientHeight || 240;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
        canvas.style.width = `${width}px`;
        canvas.style.height = `${height}px`;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = "#070b10";
        ctx.fillRect(0, 0, width, height);
        if (!plate) return;
        const image = await loadImage(plate.file);
        if (!image) return;
        const box = fit(image);
        frame = box;
        const bright = Math.round(view.brightness * 100);
        const contrast = Math.round(view.contrast * 100);
        ctx.filter = `brightness(${bright}%) contrast(${contrast}%)${view.negative ? " invert(1)" : ""}`;
        ctx.drawImage(image, box.left, box.top, box.drawW, box.drawH);
        if (partner && view.curtain < 0.98) {
            const other = await loadImage(partner.file);
            if (other) {
                ctx.save();
                const cut = box.left + box.drawW * view.curtain;
                ctx.beginPath();
                ctx.rect(cut, 0, width - cut, height);
                ctx.clip();
                ctx.drawImage(other, box.left, box.top, box.drawW, box.drawH);
                ctx.restore();
                ctx.filter = "none";
                ctx.fillStyle = "#e7eef2";
                ctx.fillRect(cut - 0.5, box.top, 1, box.drawH);
            }
        }
        ctx.filter = "none";
        paintMarks(box);
        if (rule) paintRule(box);
        if (plate.id !== seen) {
            seen = plate.id;
            hooks.onSeen?.(plate);
        }
    }

    function paintMarks(box) {
        marks.innerHTML = "";
        (plate.points || []).forEach((point, index) => {
            const button = document.createElement("button");
            button.type = "button";
            button.className = "plate-point";
            if (view.order === index) button.classList.add("order");
            if (point.hit === "good") button.classList.add("good");
            if (point.hit === "bad") button.classList.add("bad");
            button.style.left = `${box.left + point.x * box.drawW}px`;
            button.style.top = `${box.top + point.y * box.drawH}px`;
            button.dataset.point = point.id;
            button.setAttribute("aria-label", view.labels && !view.quiz ? point.label : "Точка на кадре");
            if (view.labels && !view.quiz) {
                const name = document.createElement("span");
                name.textContent = point.label;
                button.append(name);
            }
            button.addEventListener("click", (event) => {
                event.stopPropagation();
                hooks.onPoint?.(plate, point);
            });
            marks.append(button);
        });
    }

    function paintRule(box) {
        measure.hidden = false;
        const dx = (rule.x2 - rule.x1) * box.drawW;
        const dy = (rule.y2 - rule.y1) * box.drawH;
        const length = Math.hypot(dx, dy) / box.drawW;
        measure.textContent = `${length.toFixed(2)} ширины кадра. Некалиброванное учебное сравнение.`;
        ctx.strokeStyle = "#e7eef2";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(box.left + rule.x1 * box.drawW, box.top + rule.y1 * box.drawH);
        ctx.lineTo(box.left + rule.x2 * box.drawW, box.top + rule.y2 * box.drawH);
        ctx.stroke();
    }

    function imagePoint(event, box) {
        const rect = canvas.getBoundingClientRect();
        const x = ((event.clientX - rect.left) / rect.width) * (stage.clientWidth || 1);
        const y = ((event.clientY - rect.top) / rect.height) * (stage.clientHeight || 1);
        return {
            x: box.drawW ? (x - box.left) / box.drawW : 0,
            y: box.drawH ? (y - box.top) / box.drawH : 0
        };
    }

    stage.addEventListener("wheel", (event) => {
        event.preventDefault();
        const next = Math.min(4, Math.max(1, scale * (event.deltaY < 0 ? 1.08 : 0.92)));
        scale = next;
        if (scale === 1) {
            panX = 0;
            panY = 0;
        }
        draw();
    }, { passive: false });

    stage.addEventListener("dblclick", () => resetView());

    stage.addEventListener("pointerdown", (event) => {
        if (event.target.closest(".plate-point")) return;
        stage.setPointerCapture(event.pointerId);
        if (view.ruler) {
            const point = imagePoint(event, frame || { left: 0, top: 0, drawW: 1, drawH: 1 });
            rule = { x1: point.x, y1: point.y, x2: point.x, y2: point.y, pointer: event.pointerId };
            return;
        }
        drag = { id: event.pointerId, x: event.clientX, y: event.clientY, panX, panY };
    });

    stage.addEventListener("pointermove", (event) => {
        if (rule && rule.pointer === event.pointerId) {
            const point = imagePoint(event, frame || { left: 0, top: 0, drawW: 1, drawH: 1 });
            rule.x2 = point.x;
            rule.y2 = point.y;
            draw();
            return;
        }
        if (!drag || drag.id !== event.pointerId || scale === 1) return;
        panX = drag.panX + (event.clientX - drag.x);
        panY = drag.panY + (event.clientY - drag.y);
        draw();
    });

    stage.addEventListener("pointerup", (event) => {
        if (rule?.pointer === event.pointerId) rule.pointer = null;
        if (drag?.id === event.pointerId) drag = null;
    });

    stage.addEventListener("pointercancel", () => {
        drag = null;
    });

    let lastTap = 0;
    stage.addEventListener("touchstart", (event) => {
        if (event.touches.length === 2) {
            const [a, b] = event.touches;
            pinch = { dist: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), scale };
            drag = null;
        }
    }, { passive: true });
    stage.addEventListener("touchmove", (event) => {
        if (event.touches.length === 2 && pinch) {
            const [a, b] = event.touches;
            const dist = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
            scale = Math.min(4, Math.max(1, pinch.scale * (dist / pinch.dist)));
            draw();
        }
    }, { passive: true });
    stage.addEventListener("touchend", () => {
        const now = Date.now();
        if (now - lastTap < 280) resetView();
        lastTap = now;
        pinch = null;
    });

    const observer = new ResizeObserver(() => draw());
    observer.observe(stage);

    return {
        async setPlate(next, other = null) {
            plate = next;
            partner = other;
            rule = null;
            measure.hidden = true;
            if (!reduceMotion) resetView();
            else {
                scale = 1;
                panX = 0;
                panY = 0;
            }
            await draw();
        },
        setView(patch) {
            view = { ...view, ...patch };
            if (!view.ruler) {
                rule = null;
                measure.hidden = true;
            }
            draw();
        },
        flash(pointId, kind) {
            const point = plate?.points?.find((item) => item.id === pointId);
            if (!point) return;
            point.hit = kind;
            draw();
            window.setTimeout(() => {
                if (point.hit === kind) point.hit = "";
                draw();
            }, kind === "bad" ? 180 : 420);
        },
        resize: () => draw(),
        destroy() {
            observer.disconnect();
            host.innerHTML = "";
        }
    };
}
