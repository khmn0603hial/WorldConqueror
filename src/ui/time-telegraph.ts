export const timeTelegraph = () => `<div class="clock-controls telegraph-controls">
  <div class="time-telegraph" role="group" aria-label="시간 속도 전령기">
    <div class="telegraph-scale">${[1, 2, 3, 4, 5].map((n) => `<button data-time-speed="${n}" aria-label="시간 ${n}단계" aria-pressed="${n === 3}">${n}</button>`).join('')}</div>
    <input id="time-speed" type="range" min="1" max="5" step="1" value="3" aria-label="시간 속도 레버 · 왼쪽 느리게 오른쪽 빠르게">
    <span class="telegraph-arm" aria-hidden="true"></span><span class="telegraph-pivot" aria-hidden="true"></span>
  </div><div class="telegraph-play"><button id="toggle-clock" disabled aria-label="건설 시간 재생">▶</button><button id="tick-once" disabled title="6시간 진행">+6h</button></div>
</div>`;
