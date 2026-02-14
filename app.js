// ===== STATE =====
const State = {
  WAITING_TAP: 0,
  LISTENING: 1,
  BLOWN_OUT: 2,
  FALLING: 3,
  CHAIN_REACTION: 4,
  FINALE: 5,
};

let currentState = State.WAITING_TAP;
let audioContext = null;
let analyser = null;
let micStream = null;
let blowStartTime = 0;
let sensitivity = 50;
let musicStartTime = 0; // when music started (performance.now)

// ===== DOM REFS =====
const tapOverlay = document.getElementById('tap-overlay');
const blowInstruction = document.getElementById('blow-instruction');
const scene1 = document.getElementById('scene1');
const scene2 = document.getElementById('scene2');
const mainCandle = document.getElementById('main-candle');
const flameContainer = mainCandle.querySelector('.flame-container');
const smokeContainer = document.getElementById('smoke-container');
const sensitivityControl = document.getElementById('sensitivity-control');
const sensitivitySlider = document.getElementById('sensitivity');
const micBar = document.getElementById('mic-bar');
const micLevel = document.getElementById('mic-level');
const smallCandlesContainer = document.getElementById('small-candles-container');
const heartGlow = document.getElementById('heart-glow');
const finale = document.getElementById('finale');
const floatingNotes = document.getElementById('floating-notes');
const karaoke = document.getElementById('karaoke');
const lyricLine = document.getElementById('lyric-line');
const finaleSong = document.getElementById('finale-song');

// ===== KARAOKE LYRICS (time in seconds from music start) =====
const LYRICS = [
  { t: 6.0, text: "Listen, baby" },
  { t: 8.0, text: "Ain't no mountain high, ain't no valley low" },
  { t: 12.0, text: "Ain't no river wide enough, baby" },
  { t: 16.0, text: "If you need me, call me, no matter where you are" },
  { t: 20.5, text: "No matter how far, don't worry, baby" },
  { t: 23.5, text: "Just call my name, I'll be there in a hurry" },
  { t: 27.5, text: "You don't have to worry, 'cause, baby, there" },
  { t: 31.0, text: "Ain't no mountain high enough" },
  { t: 34.0, text: "Ain't no valley low enough" },
  { t: 38.0, text: "Ain't no river wide enough" },
  { t: 41.0, text: "To keep me from gettin' to you, baby" },
  { t: 45.0, text: "Remember the day I set you free" },
  { t: 48.0, text: "I told you you could always count on me, darlin'" },
  { t: 52.0, text: "From that day on, I made a vow" },
  { t: 56.0, text: "I'll be there when you want me, someway, somehow" },
  { t: 59.5, text: "Oh, baby, there" },
  { t: 61.5, text: "Ain't no mountain high enough" },
  { t: 64.5, text: "Ain't no valley low enough" },
  { t: 68.5, text: "Ain't no river wide enough" },
  { t: 71.0, text: "To keep me from gettin' to you, babe" },
  { t: 77.0, text: "Oh no, darlin'" },
  { t: 79.0, text: "No wind, no rain" },
  { t: 82.0, text: "Or winter's cold" },
  { t: 85.0, text: "Can stop me, baby" },
  { t: 89.0, text: "'Cause you are my goal" },
  { t: 90.5, text: "If you're ever in trouble" },
  { t: 92.0, text: "I'll be there on the double" },
  { t: 93.0, text: "Just send for me, oh baby, ha" },
  { t: 98.0, text: "My love is alive, way down in my heart" },
  { t: 112.0, text: "Although we are miles apart" },
  { t: 116.0, text: "If you ever need a helpin' hand" },
  { t: 120.0, text: "I'll be there on the double just as fast as I can" },
  { t: 124.0, text: "Don't you know that there" },
  { t: 126.0, text: "Ain't no mountain high enough" },
  { t: 129.0, text: "Ain't no valley low enough" },
  { t: 132.0, text: "Ain't no river wide enough" },
  { t: 135.0, text: "To keep me from gettin' to you, babe" },
  { t: 139.0, text: "Don't ya know that there" },
  { t: 141.0, text: "Ain't no mountain high enough" },
  { t: 144.0, text: "Ain't no valley low enough" },
  { t: 147.0, text: "Ain't no river wide enough" },
  { t: 150.0, text: "Ain't no mountain high enough" },
  { t: 153.0, text: "Ain't no valley low enough" },
];

// ===== SENSITIVITY =====
sensitivitySlider.addEventListener('input', (e) => {
  sensitivity = parseInt(e.target.value);
});

// ===== PRE-LOAD MUSIC =====
try { finaleSong.load(); } catch (_) { }

// ===== TAP TO START =====
tapOverlay.addEventListener('click', async () => {
  // Fade out overlay
  tapOverlay.style.transition = 'opacity 0.8s';
  tapOverlay.style.opacity = '0';
  setTimeout(() => tapOverlay.classList.add('hidden'), 800);

  // Brighten candle
  gsap.to(flameContainer, { filter: 'brightness(1.3)', duration: 0.8 });

  // Show blow instruction
  blowInstruction.classList.remove('hidden');

  // Show sensitivity + mic bar
  sensitivityControl.classList.add('visible');
  micBar.classList.remove('hidden');

  // Init Audio + Video
  try {
    audioContext = new (window.AudioContext || window.webkitAudioContext)();
    if (audioContext.state === 'suspended') {
      await audioContext.resume();
    }

    // 1. Get Microphone stream for blowing detection
    micStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      }
    });

    const source = audioContext.createMediaStreamSource(micStream);
    analyser = audioContext.createAnalyser();
    analyser.fftSize = 2048;
    analyser.smoothingTimeConstant = 0.3;
    source.connect(analyser);

    // 2. Get Camera stream for the heart shape
    try {
      const videoStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user" } // tries to use front camera
      });
      const videoEl = document.getElementById('camera-feed');
      if (videoEl) {
        videoEl.srcObject = videoStream;
      }
    } catch (vidErr) {
      console.warn("Camera access denied or failed", vidErr);
    }

    currentState = State.LISTENING;
    detectBlow();
  } catch (err) {
    console.warn('Mic failed, enabling click fallback:', err);
    // Fallback: click candle
    currentState = State.LISTENING;
    mainCandle.style.cursor = 'pointer';
    mainCandle.addEventListener('click', () => {
      if (currentState === State.LISTENING) triggerBlowOut();
    });
  }
});

// ===== BLOW DETECTION =====
function detectBlow() {
  if (currentState !== State.LISTENING) return;

  const bufferLength = analyser.fftSize;
  const dataArray = new Float32Array(bufferLength);
  analyser.getFloatTimeDomainData(dataArray);

  // RMS volume
  let sumSquares = 0;
  for (let i = 0; i < bufferLength; i++) {
    sumSquares += dataArray[i] * dataArray[i];
  }
  const rms = Math.sqrt(sumSquares / bufferLength);

  // Update mic level bar
  const displayLevel = Math.min(rms * 500, 100);
  micLevel.style.width = displayLevel + '%';
  micLevel.style.background = displayLevel > 30 ? '#ff6b8a' : '#f8b4c8';

  // Threshold: sensitivity 1-100 maps to 0.085 down to 0.005
  const threshold = 0.085 - (sensitivity * 0.0008);

  if (rms > threshold) {
    if (blowStartTime === 0) {
      blowStartTime = performance.now();
    } else if (performance.now() - blowStartTime > 150) {
      triggerBlowOut();
      return;
    }
  } else {
    blowStartTime = 0;
  }

  requestAnimationFrame(detectBlow);
}

// ===== BLOW OUT =====
function triggerBlowOut() {
  currentState = State.BLOWN_OUT;

  // Hide UI
  blowInstruction.classList.add('hidden');
  sensitivityControl.classList.remove('visible');
  micBar.classList.add('hidden');

  // Stop mic only (keep camera running!)
  if (micStream) {
    micStream.getTracks().forEach(t => t.stop());
  }

  // Hide flame
  const flame = flameContainer.querySelector('.flame');
  gsap.to(flame, { opacity: 0, scaleY: 0, duration: 0.15 });
  gsap.to(flameContainer, { filter: 'brightness(0.3)', duration: 0.5 });

  // Smoke
  spawnSmoke();

  // Show Valentine title (Camera is inside this)
  const title = document.getElementById('valentine-title');
  title.classList.remove('hidden');
  gsap.fromTo(title, { opacity: 0, y: -20 }, { opacity: 1, y: 0, duration: 1.2, ease: 'power2.out' });

  // START MUSIC IMMEDIATELY
  musicStartTime = performance.now();
  try {
    finaleSong.currentTime = 0;
    finaleSong.play().catch(() => { });
  } catch (_) { }

  // Start the fall after brief pause
  setTimeout(startFall, 600);

  // At 6 seconds: show karaoke + start lyrics sync
  setTimeout(() => {
    karaoke.classList.remove('hidden');
    startKaraoke();
  }, 6000);
}

// ===== SMOKE =====
function spawnSmoke() {
  for (let i = 0; i < 8; i++) {
    const particle = document.createElement('div');
    particle.className = 'smoke-particle';
    smokeContainer.appendChild(particle);
    gsap.fromTo(particle,
      { x: 0, y: 0, opacity: 0.6, scale: 1 },
      {
        x: (Math.random() - 0.5) * 40,
        y: -(40 + Math.random() * 60),
        opacity: 0, scale: 2 + Math.random(),
        duration: 1 + Math.random() * 0.5,
        delay: i * 0.06, ease: 'power2.out',
        onComplete: () => particle.remove(),
      }
    );
  }
}

// ===== FALL + TRANSITION TO SCENE 2 =====
function startFall() {
  currentState = State.FALLING;

  gsap.to(mainCandle, {
    rotation: 80, y: 100, duration: 0.6, ease: 'power2.in',
    onComplete: () => {
      setTimeout(() => {
        gsap.to(scene1, {
          opacity: 0, duration: 0.4,
          onComplete: () => {
            scene1.classList.add('hidden');
            scene2.classList.remove('hidden');
            gsap.fromTo(scene2, { opacity: 0 }, { opacity: 1, duration: 0.4 });
            startChainReaction();
          }
        });
      }, 200);
    }
  });
}

// ===== HEART PATH =====
function getHeartPoints(numPoints) {
  const path = document.getElementById('heart-path');
  const totalLength = path.getTotalLength();
  const points = [];
  for (let i = 0; i < numPoints; i++) {
    const distance = (i / numPoints) * totalLength;
    const point = path.getPointAtLength(distance);
    points.push({ x: (point.x / 400) * 100, y: (point.y / 400) * 100 });
  }
  return points;
}

function placeSmallCandles() {
  const points = getHeartPoints(40);
  points.forEach((pt, i) => {
    const candle = document.createElement('div');
    candle.className = 'small-candle';
    candle.style.left = pt.x + '%';
    candle.style.top = pt.y + '%';
    candle.innerHTML = '<div class="sc-flame"></div><div class="sc-body"></div><div class="sc-glow"></div>';
    smallCandlesContainer.appendChild(candle);
  });
}

// ===== CHAIN REACTION (must fit within ~4 seconds so heart + animals appear by 6s) =====
function startChainReaction() {
  currentState = State.CHAIN_REACTION;
  placeSmallCandles();

  const candles = document.querySelectorAll('.small-candle');
  const delayPerCandle = 50; // faster: 40 candles * 50ms = 2s total

  candles.forEach((candle, i) => {
    setTimeout(() => {
      lightCandle(candle);
      playTick(i / candles.length);

      // Spawn decorations on every other candle
      if (i % 2 === 0) {
        spawnFloatingHeart(scene2);
        spawnFlower(scene2);
      }
      if (i % 3 === 0) spawnConfettiBurst(scene2);

      if (i === candles.length - 1) {
        setTimeout(startFinale, 300);
      }
    }, i * delayPerCandle);
  });
}

function lightCandle(candle) {
  const flame = candle.querySelector('.sc-flame');
  const glow = candle.querySelector('.sc-glow');
  gsap.to(flame, { opacity: 1, scale: 1, duration: 0.2, ease: 'back.out(2)', onComplete: () => flame.classList.add('lit') });
  gsap.to(glow, { opacity: 1, duration: 0.3 });
  gsap.fromTo(candle, { scale: 1 }, { scale: 1.15, duration: 0.15, yoyo: true, repeat: 1, ease: 'power2.out' });
}

// ===== TICK SOUND =====
function playTick(progress) {
  if (!audioContext) {
    try { audioContext = new (window.AudioContext || window.webkitAudioContext)(); } catch (_) { return; }
  }
  const osc = audioContext.createOscillator();
  const gain = audioContext.createGain();
  osc.frequency.value = 800 + progress * 600;
  osc.type = 'sine';
  gain.gain.setValueAtTime(0.04, audioContext.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + 0.08);
  osc.connect(gain);
  gain.connect(audioContext.destination);
  osc.start();
  osc.stop(audioContext.currentTime + 0.08);
}

// ===== VALENTINE DECORATIONS =====
function spawnValentineDecoration() {
  const container = scene2;
  const r = Math.random();
  if (r < 0.33) spawnFloatingHeart(container);
  else if (r < 0.66) spawnFlower(container);
  else spawnConfettiBurst(container);
}

function spawnFloatingHeart(container) {
  const heart = document.createElement('div');
  heart.className = 'floating-heart';
  heart.textContent = '\u2764';
  heart.style.left = (10 + Math.random() * 80) + '%';
  heart.style.bottom = (5 + Math.random() * 20) + '%';
  heart.style.fontSize = (1 + Math.random() * 1.5) + 'rem';
  heart.style.animation = `float-heart ${2 + Math.random() * 2}s ease-out forwards`;
  container.appendChild(heart);
  setTimeout(() => heart.remove(), 4000);
}

function spawnFlower(container) {
  const flowers = ['\uD83C\uDF38', '\uD83C\uDF39', '\uD83C\uDF3A', '\uD83C\uDF3B', '\uD83C\uDF37'];
  const flower = document.createElement('div');
  flower.className = 'flower';
  flower.textContent = flowers[Math.floor(Math.random() * flowers.length)];
  flower.style.left = (5 + Math.random() * 90) + '%';
  flower.style.top = (5 + Math.random() * 90) + '%';
  flower.style.fontSize = (1.2 + Math.random() * 1) + 'rem';
  flower.style.animation = `bloom ${1 + Math.random()}s ease-out forwards`;
  container.appendChild(flower);
  setTimeout(() => flower.remove(), 5000);
}

function spawnConfettiBurst(container) {
  const colors = ['#e8758a', '#f8b4c8', '#ff6b8a', '#ffd1dc', '#ff85a2', '#c2185b', '#f06292'];
  // Increased from 12 to 20 particles
  for (let i = 0; i < 20; i++) {
    const confetti = document.createElement('div');
    confetti.className = 'confetti';
    if (Math.random() > 0.5) {
      confetti.textContent = '\u2764';
      confetti.style.fontSize = '0.6rem';
      confetti.style.color = colors[Math.floor(Math.random() * colors.length)];
      confetti.style.width = 'auto';
      confetti.style.height = 'auto';
    } else {
      confetti.style.background = colors[Math.floor(Math.random() * colors.length)];
      confetti.style.borderRadius = Math.random() > 0.5 ? '50%' : '2px';
      confetti.style.width = (4 + Math.random() * 8) + 'px';
      confetti.style.height = (4 + Math.random() * 8) + 'px';
    }
    confetti.style.left = (10 + Math.random() * 80) + '%';
    confetti.style.top = '-10px';
    confetti.style.animation = `confetti-fall ${2 + Math.random() * 2}s ease-in forwards`;
    confetti.style.animationDelay = (Math.random() * 0.5) + 's';
    container.appendChild(confetti);
    setTimeout(() => confetti.remove(), 5000);
  }
}

// ===== FINALE =====
function startFinale() {
  currentState = State.FINALE;

  // Heart glow
  heartGlow.classList.remove('hidden');
  gsap.fromTo(heartGlow, { opacity: 0 }, { opacity: 1, duration: 1 });

  // Sparkles
  spawnSparkles();

  // Big decoration burst — increased numbers significantly!
  for (let i = 0; i < 10; i++) setTimeout(() => spawnConfettiBurst(scene2), i * 150);
  for (let i = 0; i < 25; i++) setTimeout(() => spawnFlower(scene2), i * 100);
  for (let i = 0; i < 30; i++) setTimeout(() => spawnFloatingHeart(scene2), i * 120);

  // Show musicians (GIFs)
  finale.classList.remove('hidden');
  gsap.fromTo('#musicians', { opacity: 0, scale: 0.5 }, {
    opacity: 1, scale: 1, duration: 1, ease: 'elastic.out(1, 0.5)',
  });

  startFloatingNotes();
  startContinuousDecorations();
}

// ===== SPARKLES =====
function spawnSparkles() {
  const container = scene2;
  const cx = container.offsetWidth / 2;
  const cy = container.offsetHeight / 2;
  for (let i = 0; i < 30; i++) {
    const s = document.createElement('div');
    s.className = 'sparkle';
    s.style.left = (cx + (Math.random() - 0.5) * 200) + 'px';
    s.style.top = (cy + (Math.random() - 0.5) * 200) + 'px';
    s.style.animationDelay = (Math.random() * 0.5) + 's';
    s.style.width = s.style.height = (3 + Math.random() * 4) + 'px';
    s.style.background = `hsl(${340 + Math.random() * 30}, 80%, ${65 + Math.random() * 20}%)`;
    container.appendChild(s);
    setTimeout(() => s.remove(), 1500);
  }
}

// ===== CONTINUOUS DECORATIONS =====
function startContinuousDecorations() {
  function loop() {
    if (currentState !== State.FINALE) return;
    // Always spawn hearts and flowers, sometimes confetti too
    spawnFloatingHeart(scene2);
    spawnFlower(scene2);
    if (Math.random() > 0.5) spawnConfettiBurst(scene2);
    // Sped up loop: 200-500ms instead of 400-1000ms
    setTimeout(loop, 200 + Math.random() * 300);
  }
  loop();
}

// ===== FLOATING NOTES =====
function startFloatingNotes() {
  const notes = ['\u266A', '\u266B', '\u266C', '\u2669'];
  const container = floatingNotes;
  function spawn() {
    if (currentState !== State.FINALE) return;
    const n = document.createElement('div');
    n.className = 'music-note';
    n.textContent = notes[Math.floor(Math.random() * notes.length)];
    n.style.left = (20 + Math.random() * 60) + '%';
    n.style.bottom = (20 + Math.random() * 30) + '%';
    n.style.fontSize = (1 + Math.random() * 1.5) + 'rem';
    n.style.color = `hsla(${340 + Math.random() * 30}, 80%, ${55 + Math.random() * 25}%, 0.8)`;
    container.appendChild(n);
    setTimeout(() => n.remove(), 3000);
    setTimeout(spawn, 300 + Math.random() * 500);
  }
  spawn();
}

// ===== KARAOKE =====
let currentLyricIndex = -1;

function startKaraoke() {
  updateKaraoke();
}

function updateKaraoke() {
  const elapsed = (performance.now() - musicStartTime) / 1000; // seconds since music started

  // Find which lyric line we should show
  let targetIndex = -1;
  for (let i = LYRICS.length - 1; i >= 0; i--) {
    if (elapsed >= LYRICS[i].t) {
      targetIndex = i;
      break;
    }
  }

  if (targetIndex !== currentLyricIndex && targetIndex >= 0) {
    currentLyricIndex = targetIndex;

    // Fade out, change text, fade in
    lyricLine.classList.remove('visible');
    setTimeout(() => {
      lyricLine.textContent = LYRICS[targetIndex].text;
      lyricLine.classList.add('visible');
    }, 300);
  }

  // Keep checking
  if (currentLyricIndex < LYRICS.length - 1) {
    requestAnimationFrame(updateKaraoke);
  }
}