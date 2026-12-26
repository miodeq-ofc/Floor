// The Floor Timer — samodzielny zegar do wersji planszowej.
// Bez pytań i bez kategorii: dwie połowy po 45 s. Klikasz swoją
// połowę, żeby zacząć, i klikasz ją ponownie, żeby oddać turę.
// Dźwięki (klik, zegar, muzyka) są z oryginalnej strony The Floor Timer.

const DURATION = 45_000;
const SOUND_KEY = 'floor:timer-sound';
const MUSIC_KEY = 'floor:timer-music';
const ICON_PAUSE =
  '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>';
const ICON_PLAY =
  '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 5l12 7-12 7z"/></svg>';
const audioUrl = (file) => new URL('../audio/floor-timer/' + file, import.meta.url).href;
const root = document.getElementById('flt-timer');

if (root) init();

function init() {
  const halves = {
    top: root.querySelector('[data-side="top"]'),
    bottom: root.querySelector('[data-side="bottom"]'),
  };
  const overlay = root.querySelector('#flt-overlay');
  const modalTitle = overlay.querySelector('#flt-modal-title');
  const modalText = overlay.querySelector('#flt-modal-text');
  const modalActions = overlay.querySelector('#flt-modal-actions');
  const pauseBtn = root.querySelector('#flt-pause');
  const resetBtn = root.querySelector('#flt-reset');
  const soundBtn = root.querySelector('#flt-sound');
  const musicBtn = root.querySelector('#flt-music');
  const fullBtn = root.querySelector('#flt-full');

  let leftMs = { top: DURATION, bottom: DURATION };
  let active = null; // czyj zegar teraz leci
  let challenger = null; // kto zaczynał
  let winner = null;
  let over = false;
  let paused = false;
  let timerId = 0;
  let deadline = 0;
  let shown = DURATION / 1000;
  let soundOn = true; // klik i dźwięk końca czasu
  let musicOn = true; // muzyka w tle
  try {
    soundOn = localStorage.getItem(SOUND_KEY) !== 'off';
    musicOn = localStorage.getItem(MUSIC_KEY) !== 'off';
  } catch {}

  const other = (side) => (side === 'top' ? 'bottom' : 'top');
  const secs = (side) => Math.max(0, Math.ceil(leftMs[side] / 1000));
  const roleName = (side) => {
    if (!challenger) return side === 'top' ? 'Wyzywający' : 'Obrońca';
    return side === challenger ? 'Wyzywający' : 'Obrońca';
  };

  /* ---------------- dźwięki z oryginalnej strony ---------------- */
  const clickAudio = new Audio(audioUrl('click.mp3'));
  clickAudio.preload = 'auto';
  clickAudio.volume = 1;

  const clockAudio = new Audio(audioUrl('clock.mp3'));
  clockAudio.preload = 'auto';
  clockAudio.volume = 0.9;

  const musicAudio = new Audio(audioUrl('music.mp3'));
  musicAudio.preload = 'auto';
  musicAudio.loop = true;
  musicAudio.volume = 0.5;

  function playClick() {
    if (!soundOn) return;
    try {
      clickAudio.currentTime = 0;
      clickAudio.play().catch(() => {});
    } catch {}
  }
  function playClock() {
    if (!soundOn) return;
    try {
      clockAudio.currentTime = 0;
      clockAudio.play().catch(() => {});
    } catch {}
  }
  function startMusic() {
    if (!musicOn) return;
    musicAudio.play().catch(() => {});
  }
  function stopMusic() {
    musicAudio.pause();
  }
  function isRunning() {
    return Boolean(active) && !paused && !over;
  }

  /* ---------------- wyświetlanie ---------------- */
  function paint() {
    for (const side of ['top', 'bottom']) {
      const h = halves[side];
      const mine = active === side;
      const winnerSide = over && winner === side;
      const loserSide = over && winner && winner !== side;
      h.classList.toggle('flt-start', active === null && !over);
      h.classList.toggle('flt-active', mine && !paused && !over);
      h.classList.toggle('flt-paused', (challenger !== null && !mine && !over) || paused);
      h.classList.toggle('flt-won', winnerSide);
      h.classList.toggle('flt-lost', loserSide);
      h.setAttribute('aria-label', `${roleName(side)}: ${secs(side)} sekund`);
      h.querySelector('[data-digits]').textContent = String(secs(side));
      h.querySelector('[data-role]').textContent = roleName(side);
      let hint = '';
      if (over) hint = winnerSide ? 'Wygrywa' : 'Koniec czasu';
      else if (paused) hint = 'Pauza';
      else if (!active) hint = 'Kliknij, aby zacząć';
      else if (mine) hint = 'Kliknij, aby oddać turę';
      h.querySelector('[data-hint]').textContent = hint;
    }
    pauseBtn.setAttribute('aria-label', paused ? 'Wznów odliczanie' : 'Pauza');
    pauseBtn.innerHTML = paused ? ICON_PLAY : ICON_PAUSE;
  }

  /* ---------------- odliczanie ---------------- */
  function stopClock() {
    clearInterval(timerId);
    timerId = 0;
  }
  function resumeClock() {
    stopClock();
    if (!isRunning()) return;
    deadline = performance.now() + leftMs[active];
    shown = secs(active);
    timerId = setInterval(onFrame, 100);
  }
  function onFrame() {
    if (!isRunning()) return;
    const remain = Math.max(0, deadline - performance.now());
    leftMs[active] = remain;
    const s = Math.ceil(remain / 1000);
    if (s !== shown) {
      shown = s;
      paint();
    }
    if (remain <= 0) endGame();
  }

  function startTurn(side) {
    active = side;
    paint();
    playClick();
    startMusic();
    resumeClock();
  }

  function tapHalf(side) {
    if (over) {
      openOverModal();
      return;
    }
    if (paused) return;
    if (!active) {
      challenger = side;
      startTurn(side);
      return;
    }
    if (side !== active) return;
    // Kliknięta połowa jest aktywna: oddaj turę przeciwnikowi.
    leftMs[active] = Math.max(0, deadline - performance.now());
    if (leftMs[active] <= 0) {
      endGame();
      return;
    }
    active = other(active);
    startTurn(active);
  }

  function endGame() {
    stopClock();
    if (active) leftMs[active] = 0;
    over = true;
    paused = false;
    winner = active ? other(active) : winner;
    active = null;
    paint();
    stopMusic();
    playClock();
    openOverModal();
  }

  /* ---------------- pauza ---------------- */
  function pauseGame() {
    if (!active || paused || over) return;
    leftMs[active] = Math.max(0, deadline - performance.now());
    stopClock();
    paused = true;
    shown = secs(active);
    paint();
    stopMusic();
    openPauseModal();
  }

  function resumeGame(side) {
    if (!paused || over) return;
    paused = false;
    active = side;
    closeModal();
    paint();
    startMusic();
    resumeClock();
  }

  /* ---------------- reset ---------------- */
  function resetGame(skipConfirm = false) {
    if (!skipConfirm && (challenger || over) && !window.confirm('Zresetować zegary?')) return;
    stopClock();
    leftMs = { top: DURATION, bottom: DURATION };
    active = null;
    challenger = null;
    winner = null;
    over = false;
    paused = false;
    shown = DURATION / 1000;
    stopMusic();
    try {
      musicAudio.currentTime = 0;
      clockAudio.pause();
      clockAudio.currentTime = 0;
    } catch {}
    closeModal();
    paint();
  }

  /* ---------------- nakładki ---------------- */
  function closeModal() {
    overlay.hidden = true;
  }
  function openModal(title, text, buttons) {
    modalTitle.textContent = title;
    modalText.textContent = text;
    modalActions.innerHTML = '';
    for (const btn of buttons) {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'flt-choice' + (btn.variant ? ' ' + btn.variant : '');
      el.innerHTML = btn.html;
      el.addEventListener('click', btn.onClick);
      modalActions.appendChild(el);
    }
    overlay.hidden = false;
  }
  function openPauseModal() {
    const first = active || 'top';
    const order = [first, other(first)];
    openModal('Pauza', 'Wybierz, kto wznawia odliczanie.', [
      ...order.map((side) => ({
        html: `<span>${roleName(side)}</span><small>${secs(side)} s</small>`,
        onClick: () => resumeGame(side),
      })),
      { html: '<span>Od nowa</span>', variant: 'ghost', onClick: () => resetGame(true) },
    ]);
  }
  function openOverModal() {
    if (!winner) return;
    openModal(
      'Czas minął!',
      `Wygrywa ${roleName(winner)}. Na zegarze zostało ${secs(winner)} s.`,
      [
        { html: '<span>Nowa runda</span>', variant: 'primary', onClick: () => resetGame(true) },
        { html: '<span>Pokaż zegary</span>', variant: 'ghost', onClick: closeModal },
      ],
    );
  }

  /* ---------------- dźwięk i pełny ekran ---------------- */
  function paintSound() {
    soundBtn.classList.toggle('off', !soundOn);
    soundBtn.setAttribute('aria-pressed', String(soundOn));
    soundBtn.setAttribute('aria-label', soundOn ? 'Wyłącz dźwięk' : 'Włącz dźwięk');
  }
  soundBtn.addEventListener('click', () => {
    soundOn = !soundOn;
    try {
      localStorage.setItem(SOUND_KEY, soundOn ? 'on' : 'off');
    } catch {}
    if (!soundOn) {
      try {
        clockAudio.pause();
        clockAudio.currentTime = 0;
      } catch {}
    }
    paintSound();
    if (soundOn) playClick();
  });

  function paintMusic() {
    musicBtn.classList.toggle('off', !musicOn);
    musicBtn.setAttribute('aria-pressed', String(musicOn));
    musicBtn.setAttribute('aria-label', musicOn ? 'Wyłącz muzykę' : 'Włącz muzykę');
  }
  musicBtn.addEventListener('click', () => {
    musicOn = !musicOn;
    try {
      localStorage.setItem(MUSIC_KEY, musicOn ? 'on' : 'off');
    } catch {}
    paintMusic();
    if (!musicOn) stopMusic();
    else if (isRunning()) startMusic();
  });

  function isExpanded() {
    return document.fullscreenElement === root || root.classList.contains('flt-full');
  }
  function paintFull() {
    const expanded = isExpanded();
    fullBtn.setAttribute('aria-label', expanded ? 'Zamknij pełny ekran' : 'Pełny ekran');
    fullBtn.classList.toggle('off', expanded);
    root.classList.toggle('flt-full', expanded && !document.fullscreenElement);
    document.documentElement.classList.toggle('flt-lock', expanded);
  }
  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (typeof root.requestFullscreen === 'function') {
        await root.requestFullscreen();
      } else {
        // iPhone Safari nie daje pełnego ekranu dla zwykłych elementów.
        root.classList.toggle('flt-full');
        paintFull();
      }
    } catch {
      root.classList.toggle('flt-full');
      paintFull();
    }
  }
  fullBtn.addEventListener('click', toggleFullscreen);
  document.addEventListener('fullscreenchange', paintFull);

  /* ---------------- zdarzenia ---------------- */
  for (const side of ['top', 'bottom']) {
    const h = halves[side];
    h.addEventListener('click', () => tapHalf(side));
    h.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        tapHalf(side);
      }
    });
  }
  pauseBtn.addEventListener('click', () => {
    if (paused) resumeGame(active || challenger || 'top');
    else pauseGame();
  });
  resetBtn.addEventListener('click', () => resetGame(false));
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    if (isExpanded()) {
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      else {
        root.classList.remove('flt-full');
        paintFull();
      }
    }
  });

  paintSound();
  paintMusic();
  paint();
}
