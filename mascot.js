/* Clawd controller. Only verified source sequences are played as frame animations. */
const clawd = (() => {
  const $ = id => document.getElementById(id);
  const pet = $('pet');
  const image = $('clawd');
  if (!pet || !image) return () => {};

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const sequences = Object.freeze({
    idle: { frames: 4, delay: 620, loop: true },
    talking: { frames: 3, delay: 180, loop: true },
    thinking: { frames: 4, delay: 360, loop: true },
    working: { frames: 4, delay: 260, loop: true, fallback: 'working' },
    walking: { frames: 3, delay: 155, loop: true },
    bounce: { frames: 4, delay: 135, loop: false, fallback: 'excited', hold: 1200 },
    spin: { frames: 4, delay: 110, loop: false, fallback: 'excited', hold: 1200 },
    excited: { frames: 4, delay: 145, loop: false, fallback: 'excited', hold: 1000 },
    success: { frames: 4, delay: 190, loop: false, fallback: 'success', hold: 1800 },
    error: { frames: 4, delay: 210, loop: false, fallback: 'error', hold: 1600 }
  });
  const expressions = new Set(['happy','curious','confused','sad','sleeping']);
  const transient = new Set(['happy','curious','excited','success','error','confused','sad']);
  const expressionPath = name => `/mascot/expressions/${name}.png`;
  let frameTimer = 0;
  let stateTimer = 0;
  let movementTimer = 0;
  let currentState = 'idle';
  let roaming = true;
  let lastActivity = Date.now();
  let roamPosition = { x: 0, y: 0 };

  // Preload only the animation frames that actually exist in the source asset set.
  Object.entries(sequences).forEach(([name, config]) => {
    for (let index = 0; index < config.frames; index++) {
      const preload = new Image();
      preload.src = `/mascot/animations/${name}/${index}.png`;
    }
  });

  function stopFrames() {
    if (frameTimer) clearInterval(frameTimer);
    frameTimer = 0;
  }

  function resetMovement() {
    clearTimeout(movementTimer);
    pet.classList.remove('walking');
    pet.style.translate = '0 0';
    roamPosition = { x: 0, y: 0 };
  }

  function playSequence(name) {
    const config = sequences[name];
    if (!config) return false;
    if (reducedMotion.matches) {
      image.src = expressionPath(config.fallback || ({ walking: 'idle', bounce: 'excited', spin: 'excited' }[name] || name));
      return true;
    }
    let frame = 0;
    const render = () => {
      image.src = `/mascot/animations/${name}/${frame}.png`;
      frame++;
      if (frame >= config.frames) {
        if (config.loop) frame = 0;
        else {
          frame = config.frames - 1;
          stopFrames();
          clearTimeout(stateTimer);
          stateTimer = setTimeout(() => set('idle'), config.hold || 1000);
        }
      }
    };
    render();
    if (config.loop || config.frames > 1) frameTimer = setInterval(render, config.delay);
    return true;
  }

  function set(name = 'idle') {
    currentState = name;
    stopFrames();
    clearTimeout(stateTimer);
    resetMovement();
    pet.classList.toggle('work', name === 'working');

    if (expressions.has(name)) {
      image.src = expressionPath(name);
      if (transient.has(name)) stateTimer = setTimeout(() => set('idle'), 4200);
      return;
    }

    if (!sequences[name]) name = 'idle';
    playSequence(name);
  }

  function canRoam() {
    return roaming && !reducedMotion.matches && !document.hidden && !document.querySelector('dialog[open]');
  }

  function moveGently() {
    const x = Math.round((Math.random() - .5) * 18);
    const y = Math.round((Math.random() - .5) * 10);
    roamPosition = { x, y };
    pet.style.translate = `${x}px ${y}px`;
    pet.classList.add('wandering');
    playSequence('walking');
    clearTimeout(movementTimer);
    movementTimer = setTimeout(() => {
      pet.classList.remove('wandering');
      stopFrames();
      if (currentState === 'idle') playSequence('idle');
    }, 1150);
  }

  function activity() {
    lastActivity = Date.now();
    if (currentState === 'sleeping') set('idle');
  }

  const roamTimer = setInterval(() => {
    if (currentState !== 'idle' || !canRoam()) return;
    if (Date.now() - lastActivity > 60000) return set('sleeping');
    if (Math.random() < .72) moveGently();
    else set(Math.random() < .5 ? 'bounce' : 'spin');
  }, 4600);

  pet.addEventListener('click', activity);
  addEventListener('pointerdown', activity, { passive: true });
  addEventListener('keydown', activity);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopFrames();
    else set(currentState);
  });
  reducedMotion.addEventListener?.('change', () => set(currentState));

  set.roam = value => {
    roaming = !!value;
    if (!roaming) resetMovement();
  };
  set.stop = () => {
    stopFrames();
    clearTimeout(stateTimer);
    clearTimeout(movementTimer);
    clearInterval(roamTimer);
  };
  set.getState = () => currentState;
  window.addEventListener('pagehide', set.stop, { once: true });
  set('idle');
  return set;
})();
