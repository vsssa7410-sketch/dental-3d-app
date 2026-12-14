export function ring(percent, label, size = 92) {
    const value = Math.max(0, Math.min(100, Number(percent) || 0));
    const radius = 36;
    const length = 2 * Math.PI * radius;
    const offset = length * (1 - value / 100);
    return `<div class="ring" style="width:${size}px;height:${size}px" role="img" aria-label="${label}">
      <svg viewBox="0 0 88 88" aria-hidden="true">
        <circle class="ring-track" cx="44" cy="44" r="${radius}"></circle>
        <circle class="ring-value" cx="44" cy="44" r="${radius}" stroke-dasharray="${length.toFixed(2)}" stroke-dashoffset="${offset.toFixed(2)}"></circle>
      </svg>
      <b>${Math.round(value)}%</b>
    </div>`;
}

export function timerRing(seconds, total = 45) {
    const radius = 16;
    const length = 2 * Math.PI * radius;
    const ratio = Math.max(0, Math.min(1, seconds / total));
    const offset = length * (1 - ratio);
    return `<div class="timer" role="timer" aria-label="Осталось ${seconds} секунд">
      <svg viewBox="0 0 40 40" aria-hidden="true">
        <circle class="ring-track" cx="20" cy="20" r="${radius}"></circle>
        <circle id="examArc" class="ring-value" cx="20" cy="20" r="${radius}" stroke-dasharray="${length.toFixed(2)}" stroke-dashoffset="${offset.toFixed(2)}" data-length="${length.toFixed(2)}"></circle>
      </svg>
      <b id="examClock">${seconds}</b>
    </div>`;
}
