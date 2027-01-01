// script.js

const MAX_TIME = 30;
const TIME_BONUS = 2.5;
const SMALL_PENALTY = 5;
const BIG_PENALTY = 10;
const BIG_PENALTY_LEVEL = 5;
const MOVING_LEVEL = 10;
const CATCHES_PER_LEVEL = 5;
const MIN_BALLS = 10;
const MAX_BALLS = 16;
const PLANET_TYPES = 20;
// Cargar las texturas desde el inicio para que ningún planeta aparezca vacío
const PLANET_IMAGES = Array.from({ length: PLANET_TYPES }, (_, i) => {
  const image = new Image();
  image.src = `texturas/planeta-${i + 1}.webp`;
  return image;
});
const COMBO_TIME = 3.5;

const gameArea = document.getElementById("game-area");
const ballsContainer = document.getElementById("balls");
const targetNumberDisplay = document.getElementById("target-number");
const scoreDisplay = document.getElementById("score");
const levelDisplay = document.getElementById("level");
const bestScoreDisplay = document.getElementById("best-score");
const timeBar = document.getElementById("time-bar");
const startMessage = document.getElementById("start-message");
const gameOverMessage = document.getElementById("game-over-message");
const finalScore = document.getElementById("final-score");
const recordMessage = document.getElementById("record-message");
const startButton = document.getElementById("start-button");
const restartButton = document.getElementById("restart-button");
const shareButton = document.getElementById("share-button");
const soundButton = document.getElementById("sound-button");
const statusDisplay = document.getElementById("status");
const ufo = document.getElementById("ufo");
const beam = document.getElementById("beam");
const suction = document.getElementById("suction");
const spot = document.getElementById("spot");
const frameLight = document.getElementById("frame-light");
const frameUfo = document.getElementById("frame-ufo");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const hourMessage = document.getElementById("hour-message");
const cardMessage = document.getElementById("card-message");
const runeRain = document.getElementById("rune-rain");
const cabinet = document.querySelector(".cabinet");
const alienAlert = document.getElementById("alien-alert");
const cardText = document.getElementById("card-text");
const copyButton = document.getElementById("copy-card");
let isHacked = false;
const outerStars = document.getElementById("outer-stars");
const space = document.getElementById("space");
const levelLights = document.querySelectorAll("#level-lights i");
const cockpit = document.querySelector(".window");
const comboDisplay = document.getElementById("combo");
const comboBar = document.getElementById("combo-bar");
const feedback = document.getElementById("feedback");

let score = 0;
let level = 1;
let catches = 0;
let combo = 0;
let bestCombo = 0;
let mistakes = 0;
let movers = [];
let lastPlace;
let comboTime = 0;
let timeLeft = MAX_TIME;
let targetNumber = 0;
let playing = false;
let lastFrame = 0;
let bestScore = Number(readStorage("atrapanumero-record")) || 0;
let soundOn = readStorage("atrapanumero-sonido") !== "no";
let audioContext;
let feedbackTimeout;
let whiteBallCaught = false;

// localStorage puede estar bloqueado en modo privado
function readStorage(key) {
  try {
    return localStorage.getItem(key);
  } catch (err) {
    return null;
  }
}

function writeStorage(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch (err) {
    // Sin almacenamiento el juego funciona igual, solo no guarda
  }
}

// Generar un número aleatorio entre min y max
function getRandomNumber(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

// Revolver una lista como si fueran cartas
function shuffle(list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = getRandomNumber(0, i);
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

// Los números del 0 al 99 salen de una baraja: no se repiten hasta que se acaba
let deck = [];

function dealNumbers(amount) {
  const hand = deck.splice(0, amount);
  if (hand.length < amount) {
    const rest = Array.from({ length: 100 }, (_, number) => number).filter((number) => !hand.includes(number));
    deck = shuffle(rest);
    hand.push(...deck.splice(0, amount - hand.length));
  }
  return shuffle(hand);
}

// Buscar un lugar libre; si no hay, usar el más alejado de las demás pelotas
function findPosition(positions, width, height, minDistance) {
  let best;
  let bestDistance = -1;

  for (let i = 0; i < 200; i++) {
    const x = Math.random() * width;
    const y = Math.random() * height;
    const distance = Math.min(...positions.map((pos) => Math.hypot(x - pos.x, y - pos.y)));

    if (distance >= minDistance) return { x, y };
    if (distance > bestDistance) {
      best = { x, y };
      bestDistance = distance;
    }
  }

  return best;
}

// Crear las pelotas con números aleatorios
function createBalls() {
  ballsContainer.innerHTML = "";

  // Generar números únicos, con más pelotas en cada nivel
  const amount = Math.min(MIN_BALLS + level - 1, MAX_BALLS);
  const ballNumbers = dealNumbers(amount);
  // Hay más tipos que planetas en pantalla: nunca salen dos iguales
  const planetTypes = shuffle(Array.from(PLANET_IMAGES, (image, i) => i + 1));

  const balls = ballNumbers.map((number, i) => {
    const ball = document.createElement("button");
    ball.type = "button";
    ball.className = `ball planet-${planetTypes[i]}`;
    ball.style.setProperty("--delay", `${-Math.random() * 8}s`);
    ball.textContent = number;
    ball.addEventListener("click", () => checkBall(ball, number));
    ballsContainer.appendChild(ball);
    return ball;
  });

  // Usar el tamaño real de la pelota, que cambia en móviles
  const ballSize = balls[0].offsetWidth;
  const width = ballsContainer.clientWidth - ballSize;
  const height = ballsContainer.clientHeight - ballSize;
  const positions = [];

  balls.forEach((ball) => {
    const position = findPosition(positions, width, height, ballSize + 10);
    positions.push(position);
    ball.style.setProperty("--x", position.x / width);
    ball.style.setProperty("--y", position.y / height);
  });

  // El objetivo es cualquiera que no haya quedado cerca del anterior
  const places = positions.map((position) => ({ x: position.x / width, y: position.y / height }));
  const far = ballNumbers.map((number, i) => i).filter((i) =>
    !lastPlace || Math.hypot(places[i].x - lastPlace.x, places[i].y - lastPlace.y) > 0.25
  );
  const options = far.length ? far : ballNumbers.map((number, i) => i);
  const chosen = options[getRandomNumber(0, options.length - 1)];
  targetNumber = ballNumbers[chosen];
  lastPlace = places[chosen];
  targetNumberDisplay.textContent = targetNumber;
  highlightTarget();

  startMoving(balls, positions);

  // La bola del anuncio de mi portafolio: solo sale si alguien vino a buscarla
  if (score >= 3 && !whiteBallCaught && readStorage("circunferencia-ruta") >= 1) {
    const position = findPosition(positions, width, height, ballSize + 4);
    const ball = document.createElement("button");
    ball.type = "button";
    ball.className = "ball white-ball";
    ball.setAttribute("aria-label", "Bola sin número");
    ball.style.setProperty("--x", position.x / width);
    ball.style.setProperty("--y", position.y / height);
    ball.addEventListener("click", dropEverything);
    ballsContainer.appendChild(ball);
    statusDisplay.textContent = "¿Y esa bola?";
  }
}

// Desde el nivel 10 los planetas viajan y rebotan entre ellos
function startMoving(balls, positions) {
  movers = [];
  if (level < MOVING_LEVEL || reducedMotion.matches) return;

  const speed = Math.min(28 + (level - MOVING_LEVEL) * 4, 60);
  movers = balls.map((ball, i) => {
    const angle = Math.random() * Math.PI * 2;
    return { ball, x: positions[i].x, y: positions[i].y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed };
  });
}

function movePlanets(seconds) {
  movers = movers.filter((mover) => !mover.ball.disabled);
  if (!movers.length) return;

  const size = movers[0].ball.offsetWidth;
  const width = ballsContainer.clientWidth - size;
  const height = ballsContainer.clientHeight - size;

  movers.forEach((a) => {
    a.x += a.vx * seconds;
    a.y += a.vy * seconds;
  });

  // Si dos chocan, se separan e intercambian su impulso
  movers.forEach((a, i) => {
    for (const b of movers.slice(i + 1)) {
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const distance = Math.hypot(dx, dy) || 1;
      const overlap = size + 6 - distance;
      if (overlap <= 0) continue;
      const nx = dx / distance;
      const ny = dy / distance;
      a.x -= (nx * overlap) / 2;
      a.y -= (ny * overlap) / 2;
      b.x += (nx * overlap) / 2;
      b.y += (ny * overlap) / 2;
      const push = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
      if (push <= 0) continue;
      a.vx -= push * nx;
      a.vy -= push * ny;
      b.vx += push * nx;
      b.vy += push * ny;
    }
  });

  movers.forEach((a) => {
    if (a.x < 0 || a.x > width) a.vx = a.x < 0 ? Math.abs(a.vx) : -Math.abs(a.vx);
    if (a.y < 0 || a.y > height) a.vy = a.y < 0 ? Math.abs(a.vy) : -Math.abs(a.vy);
    a.x = Math.min(Math.max(a.x, 0), width);
    a.y = Math.min(Math.max(a.y, 0), height);
    a.ball.style.setProperty("--x", a.x / width);
    a.ball.style.setProperty("--y", a.y / height);
  });
}

// Aciertos seguidos: desde 3 valen doble y desde 6 valen triple
function getMultiplier() {
  return combo >= 6 ? 3 : combo >= 3 ? 2 : 1;
}

function updateCombo() {
  const multiplier = getMultiplier();
  gameArea.dataset.combo = multiplier;
  comboDisplay.hidden = multiplier === 1;
  comboDisplay.textContent = `x${multiplier}`;
  comboBar.style.transform = `scaleX(${combo ? Math.max(comboTime / getComboTime(), 0) : 0})`;
}

function resetCombo() {
  combo = 0;
  comboTime = 0;
  updateCombo();
}

// Al atrapar la bola sin número, todo se cae de la pantalla
async function dropEverything() {
  if (!playing) return;
  playing = false;
  whiteBallCaught = true;
  playSound([392, 330, 262, 196, 131]);

  const pieces = [...document.querySelectorAll(".ball, .box, .window, .cabinet")];
  const falls = reducedMotion.matches ? [] : pieces.map((piece) => piece.animate(
    { transform: ["none", `translateY(130vh) rotate(${piece === cabinet ? 8 : getRandomNumber(-60, 60)}deg)`] },
    { duration: 900, delay: Math.random() * 700 + (piece.matches(".window") ? 700 : piece.matches(".cabinet") ? 1300 : 0), easing: "cubic-bezier(.5,0,.9,.5)", fill: "forwards" }
  ));
  document.body.style.overflow = "hidden";
  await Promise.all(falls.map((fall) => fall.finished));

  if (Number(readStorage("circunferencia-ruta")) < 2) writeStorage("circunferencia-ruta", 2);
  // Ya no se ve: se regresa a su lugar escondido para que la página no quede más grande
  cabinet.style.visibility = "hidden";
  falls.forEach((fall) => fall.cancel());
  document.body.style.overflow = "";
  hourMessage.showModal();
  hourMessage.addEventListener("close", () => {
    cabinet.style.visibility = "";
    ballsContainer.innerHTML = "";
    startMessage.hidden = false;
    statusDisplay.textContent = "Algo se movió afuera";
  }, { once: true });
}

// Cielo de 30 estrellas fijas, solo afuera para que adentro no confundan
const STAR_AMOUNT = 30;
const FLASH_ORDER = [3, 4, 10];
const FLASH_TIME = 750;
const skySeed = Math.random() * 2 ** 32;
let stars = [];
let realStar;

// Mismo cielo mientras no se recargue, aunque cambie el ancho
function seededRandom(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Polvo de estrellas chiquitas, regado al azar
function paintDust() {
  const random = seededRandom(skySeed + 1);
  const scale = Math.min(devicePixelRatio, 2);
  const width = space.clientWidth;
  const height = space.clientHeight;
  const canvas = document.createElement("canvas");
  canvas.width = width * scale;
  canvas.height = height * scale;
  const context = canvas.getContext("2d");
  context.scale(scale, scale);
  const colors = ["#fff", "#fff", "#9fd8ff", "#8f86ff", "#999"];
  for (let i = 0; i < (width * height) / 4000; i++) {
    context.fillStyle = colors[Math.floor(random() * colors.length)];
    context.beginPath();
    context.arc(random() * width, random() * height, 0.5 + random() * 0.8, 0, Math.PI * 2);
    context.fill();
  }
  const image = `url(${canvas.toDataURL()})`;
  document.querySelectorAll(".dust").forEach((dust) => (dust.style.backgroundImage = image));
}

function placeStars() {
  paintDust();
  const random = seededRandom(skySeed);
  const sky = outerStars.getBoundingClientRect();
  const boxes = [...document.querySelectorAll(".cabinet")].map((box) => box.getBoundingClientRect());
  const isIn = (x, y, box, margin) =>
    x > box.left - margin && x < box.right + margin && y > box.top - margin && y < box.bottom + margin;

  const isFree = (x, y) => !boxes.some((box) => isIn(x, y, box, 18));

  outerStars.innerHTML = "";
  stars = [];
  const points = [];
  for (let i = 0; i < STAR_AMOUNT; i++) {
    let best;
    let bestDistance = -1;
    // De varias opciones, la que quede más separada de las demás
    for (let j = 0; j < 60; j++) {
      const x = sky.left + 18 + random() * (sky.width - 36);
      const y = sky.top + 18 + random() * (sky.height - 36);
      if (!isFree(x, y)) continue;
      const distance = Math.min(1e6, ...points.map((p) => Math.hypot(p.x - x, p.y - y)));
      if (distance > bestDistance) {
        best = { x, y };
        bestDistance = distance;
      }
    }
    // En pantallas muy chicas caben menos sin encimarse
    if (!best || bestDistance < 32) continue;
    points.push(best);
    addStar(best, 13 + random() * 7);
  }

  realStar = stars[Math.floor(random() * stars.length)];
}

function addStar(point, size) {
  const box = outerStars.getBoundingClientRect();
  const star = document.createElement("button");
  star.type = "button";
  star.className = "star";
  star.setAttribute("aria-label", "Estrella");
  star.style.left = `${((point.x - box.left) / box.width) * 100}%`;
  star.style.top = `${((point.y - box.top) / box.height) * 100}%`;
  star.style.setProperty("--size", `${size}px`);
  star.appendChild(document.createElement("i"));
  // Todas se sienten como botón, solo una hace algo
  star.addEventListener("click", () => {
    if (star === realStar) takeCard();
  });
  outerStars.appendChild(star);
  stars.push(star);
}

// Cada tanda empieza igual: el cielo se apaga, brilla todo junto y luego van diez brillos.
// El 3, el 4 y el 10 siempre son la misma estrella
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function flashSky() {
  while (true) {
    outerStars.classList.add("dark");
    await wait(1400);
    outerStars.classList.remove("dark");
    stars.forEach((star) => flash(star, 0.6));
    await wait(1500);

    const others = stars.filter((star) => star !== realStar).sort(() => Math.random() - 0.5);
    for (let number = 1; number <= 10; number++) {
      const star = FLASH_ORDER.includes(number) ? realStar : others.pop();
      if (star) flash(star, 1);
      await wait(FLASH_TIME);
    }
    await wait(1200);
  }
}

function flash(star, power) {
  const grow = reducedMotion.matches ? 1 : 1 + 1.8 * power;
  const options = { duration: 700, easing: "ease-out" };
  star.firstChild.animate([
    { opacity: 0.8, transform: "scale(1)" },
    { opacity: 1, transform: `scale(${grow})`, offset: 0.35 },
    { opacity: 0.8, transform: "scale(1)" }
  ], options);
  star.animate([{ opacity: 0 }, { opacity: power, offset: 0.35 }, { opacity: 0 }], { ...options, pseudoElement: "::before" });
}

// Copiar la carta como imagen, para pegarla en el conversor. Solo cuando la persona lo pide
let copyFailed = false;

async function copyCard() {
  // Si el navegador no dejó copiar, el botón solo cierra para que nadie se quede atrapado
  if (copyFailed) return cardMessage.close();
  try {
    const card = fetch("carta.png").then((response) => response.blob());
    await navigator.clipboard.write([new ClipboardItem({ "image/png": card })]);
  } catch (err) {
    copyFailed = true;
    cardText.textContent = "Tu navegador no dejó copiarla. Guárdala con una captura.";
    copyButton.textContent = "Seguir";
    return;
  }
  cardMessage.close();
  showShareFeedback("Carta copiada");
}

async function takeCard() {
  if (isHacked) return;
  isHacked = true;
  if (playing) endGame();
  if (Number(readStorage("circunferencia-ruta")) < 3) writeStorage("circunferencia-ruta", 3);
  copyFailed = false;
  cardText.textContent = "No se lee con los ojos.";
  copyButton.textContent = "Copiar carta";

  // Primero falla la pantalla y la nave avisa en su idioma
  const lastStatus = statusDisplay.textContent;
  const messages = document.querySelectorAll("#game-area .message");
  messages.forEach((message) => (message.inert = true));
  gameArea.scrollIntoView({ block: "nearest" });
  cabinet.classList.add("hacked");
  statusDisplay.innerHTML = '<svg class="runes" viewBox="0 0 176 24" role="img" aria-label="Alerta"><use href="#runes"/></svg>';
  const stopAlert = showAlienAlert();
  playSound([659, 659, 440, 440, 659, 659, 440, 440, 659, 659, 440, 440]);
  await wait(1900);

  // Luego los símbolos toman la pantalla
  stopAlert();
  statusDisplay.textContent = "Señal intervenida";
  const stopRain = startRuneRain();
  playSound([196, 185, 208, 175, 196, 165, 220, 131]);
  await wait(1600);

  playSound([523, 392, 523]);
  cardMessage.show();
  cardMessage.addEventListener("close", async () => {
    cabinet.classList.remove("hacked");
    statusDisplay.textContent = lastStatus;
    await runeRain.animate({ opacity: [1, 0] }, 400).finished;
    stopRain();
    messages.forEach((message) => (message.inert = false));
    isHacked = false;
  }, { once: true });
}

addEventListener("keydown", (event) => {
  if (event.key === "Escape" && cardMessage.open) cardMessage.close();
});

copyButton.addEventListener("click", copyCard);

// Alerta de la nave: un renglón de símbolos que no deja de cambiar
function showAlienAlert() {
  const line = document.getElementById("alert-line");
  line.innerHTML = Array.from({ length: 7 }, (_, i) => `<path transform="translate(${i * 26})" d="${RUNES[i]}"/>`).join("");
  alienAlert.hidden = false;
  const timer = setInterval(() => {
    line.children[getRandomNumber(0, 6)].setAttribute("d", RUNES[getRandomNumber(0, RUNES.length - 1)]);
  }, reducedMotion.matches ? 400 : 80);

  if (!reducedMotion.matches) {
    gameArea.animate({
      transform: ["none", "translateX(-12px) skewX(4deg)", "translateX(8px)", "translateX(-4px) skewX(-3deg)", "none"],
      filter: ["none", "saturate(3) hue-rotate(60deg)", "contrast(1.8)", "saturate(2)", "none"]
    }, { duration: 500, easing: "steps(5)" });
  }
  return () => {
    clearInterval(timer);
    alienAlert.hidden = true;
  };
}

// Lluvia de símbolos de la nave, los mismos que están grabados en el tablero
const RUNES = [
  "M18 10a8 8 0 1 1-16 0a8 8 0 1 1 16 0M10 9v2",
  "M4 2v16M4 10c8 0 12-4 12-8M4 10c6 0 9 3 9 8",
  "M2 18L10 2l8 16M10 10v8",
  "M7 4a8 8 0 1 0 10 10M13 2h6v6",
  "M4 2h12L4 18h12M7 10h6",
  "M5 18V6a5 5 0 0 1 10 0v4a5 5 0 0 1-8 4",
  "M6 2v6l-4 4 4 6M14 2v6l4 4-4 6"
];
const RUNE_SIZE = 20;

// Cada símbolo se dibuja una sola vez por color y luego solo se copia
function drawRuneSprites(color, scale) {
  return RUNES.map((path) => {
    const sprite = document.createElement("canvas");
    sprite.width = sprite.height = RUNE_SIZE * scale;
    const context = sprite.getContext("2d");
    context.scale(scale * 0.8, scale * 0.8);
    context.translate(2, 2);
    context.lineWidth = 2;
    context.lineCap = context.lineJoin = "round";
    context.strokeStyle = color;
    context.stroke(new Path2D(path));
    return sprite;
  });
}

function startRuneRain() {
  const scale = Math.min(devicePixelRatio, 2);
  const width = gameArea.clientWidth;
  const height = gameArea.clientHeight;
  const context = runeRain.getContext("2d");
  runeRain.width = width * scale;
  runeRain.height = height * scale;
  runeRain.hidden = false;
  context.scale(scale, scale);

  const trail = drawRuneSprites("#e02c3e", scale);
  const head = drawRuneSprites("#ffd9db", scale);
  const randomRune = () => getRandomNumber(0, RUNES.length - 1);
  const rows = Math.ceil(height / RUNE_SIZE);
  const newDrop = (row) => ({ row, speed: 8 + Math.random() * 14, length: getRandomNumber(8, 22) });
  // Dos gotas por columna para que nunca se vacíe
  const columns = Array.from({ length: Math.ceil(width / RUNE_SIZE) }, () => ({
    runes: Array.from({ length: rows }, randomRune),
    drops: [newDrop(-Math.random() * rows), newDrop(-rows - Math.random() * rows)]
  }));
  // Con animaciones reducidas cae despacio
  const pace = reducedMotion.matches ? 0.25 : 1;

  let frame;
  let last = performance.now();
  const draw = (now) => {
    frame = requestAnimationFrame(draw);
    const seconds = Math.min((now - last) / 1000, 0.1);
    if (seconds < 0.03) return;
    last = now;
    context.clearRect(0, 0, width, height);

    columns.forEach(({ runes, drops }, i) => {
      // Los símbolos cambian solos mientras caen
      if (Math.random() < 0.5 * pace) runes[getRandomNumber(0, rows - 1)] = randomRune();
      drops.forEach((drop, n) => {
        drop.row += drop.speed * seconds * pace;
        const bottom = Math.floor(drop.row);
        for (let d = 0; d < drop.length; d++) {
          const row = bottom - d;
          if (row < 0 || row >= rows) continue;
          context.globalAlpha = 1 - d / drop.length;
          context.drawImage((d ? trail : head)[runes[row]], i * RUNE_SIZE, row * RUNE_SIZE, RUNE_SIZE, RUNE_SIZE);
        }
        if (bottom - drop.length > rows) drops[n] = newDrop(-Math.random() * rows * 0.5);
      });
    });
  };
  frame = requestAnimationFrame(draw);

  return () => {
    cancelAnimationFrame(frame);
    runeRain.hidden = true;
  };
}

// Hacer que el objetivo salte cuando cambia
function highlightTarget() {
  if (reducedMotion.matches) return;
  targetNumberDisplay.animate(
    [{ transform: "scale(1.5)" }, { transform: "scale(1)" }],
    { duration: 300, easing: "ease-out" }
  );
}

// Revisar si la pelota tocada es la correcta
function checkBall(ball, number) {
  if (!playing) return;

  if (number === targetNumber) {
    const lastMultiplier = getMultiplier();
    combo++;
    bestCombo = Math.max(bestCombo, combo);
    comboTime = getComboTime();
    updateCombo();
    const multiplier = getMultiplier();
    const bonus = Number(getTimeBonus().toFixed(1));
    const comboUp = multiplier > lastMultiplier;
    score += multiplier;
    catches++;
    updateLevelLights();
    timeLeft = Math.min(timeLeft + getTimeBonus(), getMaxTime());
    scoreDisplay.textContent = score;

    const newLevel = Math.floor(catches / CATCHES_PER_LEVEL) + 1;
    const levelUp = newLevel > level;
    level = newLevel;
    levelDisplay.textContent = level;

    showFloatingText(ball, multiplier > 1 ? `x${multiplier}  +${bonus} s` : `+${bonus} s`, "good");
    statusDisplay.textContent = multiplier > 1 ? `¡Combo x${multiplier}!` : "¡Atrapado!";
    if (levelUp && level === BIG_PENALTY_LEVEL) statusDisplay.textContent = `Fallar ya cuesta ${BIG_PENALTY - upgrades.armor} s`;
    if (levelUp && level === MOVING_LEVEL) statusDisplay.textContent = "¡Los planetas se mueven!";
    catchBall(ball, !levelUp);
    if (levelUp) {
      levelUpEffect();
      updateSpaceColor();
    }
    playSound(levelUp ? [523, 659, 784] : comboUp ? [660, 880, 1109, 1319] : [660 + multiplier * 60, 880 + multiplier * 80]);
    createBalls();
  } else {
    const penalty = (level >= BIG_PENALTY_LEVEL ? BIG_PENALTY : SMALL_PENALTY) - upgrades.armor;
    const isProtected = shields > 0;
    mistakes++;
    if (isProtected) {
      shields--;
    } else {
      timeLeft -= penalty;
      resetCombo();
    }
    destroyBall(ball);
    showFloatingText(ball, isProtected ? "Escudo" : `−${penalty} s`, isProtected ? "good" : "bad");
    statusDisplay.textContent = isProtected ? `Escudo usado, quedan ${shields}` : "¡Planeta destruido!";
    shakeGameArea();
    playSound([140, 95, 60]);
  }

  updateTimeBar();
  if (timeLeft <= 0) endGame();
}

// Mostrar un texto que sube desde la pelota
function showFloatingText(ball, message, type) {
  const text = document.createElement("span");
  text.className = `floating-text ${type}`;
  text.textContent = message;

  // Dejar espacio en los bordes para que no se corte
  const x = ball.offsetLeft + ball.offsetWidth / 2;
  text.style.left = `${Math.min(Math.max(x, 60), gameArea.clientWidth - 60)}px`;
  text.style.top = `${ballsContainer.offsetTop + Math.max(ball.offsetTop, 30)}px`;
  text.addEventListener("animationend", () => text.remove());
  gameArea.appendChild(text);
}

// El ovni se mueve sobre el planeta y lo absorbe con el rayo
function catchBall(ball, withSparks = true) {
  const x = ball.offsetLeft + ball.offsetWidth / 2;
  const y = ballsContainer.offsetTop + ball.offsetTop;
  ufoTarget = ballsContainer.offsetLeft + x;
  catchUntil = performance.now() + 600;
  if (reducedMotion.matches) return;

  beam.style.height = `${y + ball.offsetHeight - ufo.offsetHeight / 2}px`;
  beam.animate({ opacity: [0, 1, 1, 0], offset: [0, 0.15, 0.75, 1] }, 650);

  const caught = ball.cloneNode(true);
  caught.className += " caught";
  // Sin número, para que no se confunda con los que faltan
  caught.textContent = "";
  caught.style.left = `${ballsContainer.offsetLeft + ball.offsetLeft}px`;
  caught.style.top = `${y}px`;
  gameArea.appendChild(caught);

  // Primero tiembla, luego se estira y se encoge hasta entrar al ovni
  const end = ufo.offsetTop + ufo.offsetHeight / 2 - ball.offsetHeight / 2 - y;
  caught.animate([
    { transform: "none" },
    { transform: "translateX(-4px) scale(1.12, 0.9)", offset: 0.1 },
    { transform: "translateX(4px) scale(0.9, 1.15)", offset: 0.22, easing: "ease-in" },
    { transform: `translateY(${end * 0.6}px) scale(0.55, 1.1) rotate(8deg)`, offset: 0.75 },
    { transform: `translateY(${end}px) scale(0.05) rotate(20deg)` }
  ], 600).onfinish = () => {
    caught.remove();
    absorbEffect(ufoX, withSparks);
  };
}

// Poner una pieza de efecto que se borra al terminar
function addPiece(className, x, y, keyframes, duration) {
  const piece = document.createElement("span");
  piece.className = `piece ${className}`;
  piece.style.left = `${x}px`;
  piece.style.top = `${y}px`;
  gameArea.appendChild(piece);
  piece.animate(keyframes, { duration, easing: "ease-out" }).onfinish = () => piece.remove();
}

// Lanzar chispas de colores en todas direcciones
function addSparks(x, y, amount, reach) {
  for (let i = 0; i < amount; i++) {
    const angle = Math.random() * Math.PI * 2;
    const distance = reach * (0.4 + Math.random() * 0.6);
    addPiece(`spark planet-${getRandomNumber(1, PLANET_TYPES)}`, x, y, {
      transform: ["scale(1)", `translate(${Math.cos(angle) * distance}px, ${Math.sin(angle) * distance}px) scale(0.2)`],
      opacity: [1, 1, 0]
    }, 500 + Math.random() * 500);
  }
}

// El ovni se sacude y brilla al tragarse el planeta
function absorbEffect(x, withSparks) {
  const y = ufo.offsetTop + ufo.offsetHeight / 2;
  ufo.lastElementChild.animate(
    { transform: ["scale(1)", "scale(1.3, 0.85)", "scale(0.92, 1.15)", "scale(1)"] },
    300
  );
  if (!withSparks) return;
  addPiece("wave", x, y, { transform: ["scale(0.3)", "scale(2.6)"], opacity: [1, 0] }, 450);
  addSparks(x, y, 10, 70);
}

// Salto al hiperespacio cuando se sube de nivel
// Luces del tablero: una por cada planeta atrapado en el nivel
function updateLevelLights() {
  levelLights.forEach((light, i) => light.classList.toggle("on", i < catches % CATCHES_PER_LEVEL));
}

function levelUpEffect() {
  const x = gameArea.clientWidth / 2;
  const y = gameArea.clientHeight / 2;
  const banner = document.createElement("span");
  banner.className = "level-banner";
  banner.textContent = `NIVEL ${level}`;
  gameArea.appendChild(banner);
  banner.animate({
    transform: ["scale(0.3)", "scale(1)", "scale(1)", "scale(1.8)"],
    opacity: [0, 0.9, 0.9, 0]
  }, 1100).onfinish = () => banner.remove();

  if (reducedMotion.matches) return;
  addPiece("warp", x, y, { transform: ["scale(0.1)", "scale(2.5)"], opacity: [0, 0.9, 0] }, 900);
}

// Cada nivel tiene su propio color de espacio
function updateSpaceColor() {
  document.documentElement.style.setProperty("--hue", `${(level - 1) * 50}deg`);
}

// El planeta equivocado explota en pedazos
function destroyBall(ball) {
  ball.disabled = true;
  ball.classList.add("destroyed");
  if (reducedMotion.matches) return;

  const size = ball.offsetWidth;
  const x = ballsContainer.offsetLeft + ball.offsetLeft + size / 2;
  const y = ballsContainer.offsetTop + ball.offsetTop + size / 2;
  const planetType = [...ball.classList].find((name) => name.startsWith("planet-"));

  addPiece("explosion", x, y, { transform: ["scale(0.3)", "scale(2.4)"], opacity: [1, 0] }, 400);

  const amount = 14;
  for (let i = 0; i < amount; i++) {
    const angle = (i / amount) * Math.PI * 2 + Math.random() * 0.4;
    const distance = size * (0.8 + Math.random() * 1.2);
    const moveX = Math.cos(angle) * distance;
    const moveY = Math.sin(angle) * distance;
    const scale = 0.6 + Math.random() * 0.8;
    addPiece(`shard ${planetType}`, x, y, {
      transform: [
        `scale(${scale})`,
        `translate(${moveX}px, ${moveY}px) rotate(${getRandomNumber(-360, 360)}deg) scale(${scale * 0.4})`
      ],
      opacity: [1, 1, 0]
    }, 500 + Math.random() * 300);
  }
}

function shakeGameArea() {
  gameArea.classList.remove("wrong");
  void gameArea.offsetWidth; // Reinicia la animación
  gameArea.classList.add("wrong");
}

// Tocar las notas una detrás de otra
function playSound(notes) {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!soundOn || !AudioContextClass) return;

  audioContext = audioContext || new AudioContextClass();
  if (audioContext.state === "suspended") audioContext.resume();

  notes.forEach((frequency, i) => {
    const start = audioContext.currentTime + i * 0.08;
    const oscillator = audioContext.createOscillator();
    const volume = audioContext.createGain();
    oscillator.type = "triangle";
    oscillator.frequency.value = frequency;
    volume.gain.setValueAtTime(0.15, start);
    volume.gain.exponentialRampToValueAtTime(0.001, start + 0.15);
    oscillator.connect(volume).connect(audioContext.destination);
    oscillator.start(start);
    oscillator.stop(start + 0.15);
  });
}

function updateSoundButton() {
  soundButton.querySelector("use").setAttribute("href", soundOn ? "#icon-sound" : "#icon-mute");
  soundButton.setAttribute("aria-pressed", soundOn);
}

// Actualizar la barra de tiempo
function updateTimeBar() {
  const percentage = Math.max(timeLeft / getMaxTime(), 0);
  timeBar.style.transform = `scaleX(${percentage})`;
  timeBar.className = percentage <= 0.25 ? "low" : percentage <= 0.5 ? "medium" : "";
  gameArea.classList.toggle("danger", percentage > 0 && percentage <= 0.25);
}

// Reducir el tiempo, un poco más rápido en cada nivel
function gameLoop(now) {
  if (!playing) return;

  // El límite evita perder tiempo si se cambia de pestaña
  const seconds = Math.min(Math.max(now - lastFrame, 0) / 1000, 0.25);
  const speed = Math.min(1 + (level - 1) * getAcceleration(), 3);
  lastFrame = now;

  timeLeft -= seconds * speed;
  movePlanets(seconds);
  comboTime -= seconds;
  if (combo && comboTime <= 0) resetCombo();
  else updateCombo();
  updateTimeBar();

  if (timeLeft <= 0) {
    endGame();
  } else {
    requestAnimationFrame(gameLoop);
  }
}

// Finalizar el juego
function endGame() {
  playing = false;
  gameArea.classList.remove("danger");
  resetCombo();
  ballsContainer.innerHTML = "";
  finalScore.textContent = score;

  const isRecord = score > bestScore;
  recordMessage.textContent = isRecord ? "Nuevo récord" : `Tu récord: ${bestScore}`;
  recordMessage.classList.toggle("new", isRecord);
  document.getElementById("final-level").textContent = level;
  document.getElementById("final-catches").textContent = catches;
  document.getElementById("final-combo").textContent = bestCombo;
  document.getElementById("final-accuracy").textContent = `${Math.round((catches / (catches + mistakes || 1)) * 100)}%`;
  if (isRecord) {
    bestScore = score;
    bestScoreDisplay.textContent = bestScore;
    writeStorage("atrapanumero-record", bestScore);
  }

  bank += Math.round(catches * (1 + upgrades.collector * 0.2));
  writeStorage("atrapanumero-planetas", bank);
  drawOffer();

  playSound(isRecord ? [523, 659, 784, 1047] : [392, 330, 262]);
  statusDisplay.textContent = isRecord ? "¡Nuevo récord!" : "Fin de la misión";
  gameOverMessage.hidden = false;
  if (isRecord && !reducedMotion.matches) {
    addSparks(gameArea.clientWidth / 2, gameArea.clientHeight / 2, 60, gameArea.clientHeight / 2);
  }
}

// Mejoras: se compran con los planetas atrapados y se quedan guardadas
const UPGRADE_COSTS = [30, 80, 160];
const OFFER_SIZE = 3;
const SHUFFLE_COST = 10;
const UPGRADES = {
  tank: { name: "Tanque", effect: "+3 s al empezar" },
  beam: { name: "Rayo", effect: "+0.2 s por acierto" },
  combo: { name: "Racha", effect: "+0.5 s para seguirla" },
  shield: { name: "Escudo", effect: "+1 fallo perdonado" },
  brake: { name: "Freno", effect: "El tiempo acelera menos" },
  armor: { name: "Blindaje", effect: "Fallar quita 1 s menos" },
  launch: { name: "Despegue", effect: "Empiezas con +1 de racha" },
  collector: { name: "Imán", effect: "+20% de planetas" }
};
const upgrades = readUpgrades();
const upgradesMessage = document.getElementById("upgrades-message");
const upgradesList = document.getElementById("upgrades-list");
const shuffleButton = document.getElementById("shuffle-upgrades");
let bank = Number(readStorage("atrapanumero-planetas")) || 0;
let shields = 0;
let previousMessage;

function readUpgrades() {
  let saved = {};
  try {
    saved = JSON.parse(readStorage("atrapanumero-mejoras")) || {};
  } catch (err) {
    // Si lo guardado está dañado se empieza de cero
  }
  return Object.fromEntries(Object.keys(UPGRADES).map((key) => [
    key,
    Math.min(Math.max(Math.floor(Number(saved[key])) || 0, 0), UPGRADE_COSTS.length)
  ]));
}

function getMaxTime() {
  return MAX_TIME + upgrades.tank * 3;
}

function getTimeBonus() {
  return TIME_BONUS + upgrades.beam * 0.2;
}

function getComboTime() {
  return COMBO_TIME + upgrades.combo * 0.5;
}

function getAcceleration() {
  return 0.1 - upgrades.brake * 0.015;
}

// La oferta se guarda para que recargar la página no la cambie
let offer = [];
try {
  offer = JSON.parse(readStorage("atrapanumero-oferta")).filter((key) => key in UPGRADES);
} catch (err) {
  // Sin oferta guardada se saca una nueva
}

// Sacar mejoras al azar, primero las que no estaban en la oferta anterior
function drawOffer() {
  const available = shuffle(Object.keys(UPGRADES).filter((key) => upgrades[key] < UPGRADE_COSTS.length));
  const fresh = available.filter((key) => !offer.includes(key));
  const repeated = available.filter((key) => offer.includes(key));
  offer = [...fresh, ...repeated].slice(0, OFFER_SIZE);
  writeStorage("atrapanumero-oferta", JSON.stringify(offer));
  showOffer();
}

// Una fila por mejora: icono, qué hace, nivel y precio
function showOffer() {
  upgradesList.innerHTML = offer.length ? "" : "<li class=\"complete\">Ya tienes todas las mejoras</li>";
  offer.forEach(addUpgradeRow);
  updateUpgrades();
}

function addUpgradeRow(key) {
  const { name, effect } = UPGRADES[key];
  const row = document.createElement("li");
  row.innerHTML = `
    <svg class="icon" aria-hidden="true"><use href="#icon-${key}"/></svg>
    <div><b>${name}</b><small>${effect}</small></div>
    <span class="steps">${"<i></i>".repeat(UPGRADE_COSTS.length)}</span>
    <button type="button" class="buy"></button>`;
  row.dataset.key = key;
  row.querySelector("button").addEventListener("click", () => buyUpgrade(key));
  upgradesList.appendChild(row);
}

function buyUpgrade(key) {
  const cost = UPGRADE_COSTS[upgrades[key]];
  if (cost === undefined || bank < cost) return;
  bank -= cost;
  upgrades[key]++;
  writeStorage("atrapanumero-planetas", bank);
  writeStorage("atrapanumero-mejoras", JSON.stringify(upgrades));
  playSound([523, 784, 1047]);
  updateUpgrades();
}

function updateUpgrades() {
  document.getElementById("bank").textContent = bank;
  let canBuy = false;
  upgradesList.querySelectorAll("li[data-key]").forEach((row) => {
    const owned = upgrades[row.dataset.key];
    const cost = UPGRADE_COSTS[owned];
    const button = row.querySelector("button");
    const name = UPGRADES[row.dataset.key].name;
    row.querySelector(".steps").setAttribute("aria-label", `Nivel ${owned} de ${UPGRADE_COSTS.length}`);
    row.querySelectorAll(".steps i").forEach((step, i) => step.classList.toggle("owned", i < owned));
    button.disabled = cost === undefined || bank < cost;
    button.innerHTML = cost === undefined ? "Máx" : `<svg class="icon" aria-hidden="true"><use href="#icon-planet"/></svg>${cost}`;
    button.setAttribute("aria-label", cost === undefined ? `${name} al máximo` : `Mejorar ${name} por ${cost} planetas`);
    if (!button.disabled) canBuy = true;
  });
  document.querySelectorAll(".upgrades-button").forEach((button) => button.classList.toggle("available", canBuy));
  shuffleButton.disabled = bank < SHUFFLE_COST || !offer.length;
}

document.querySelectorAll(".upgrades-button").forEach((button) => button.addEventListener("click", () => {
  previousMessage = button.closest(".message");
  previousMessage.hidden = true;
  upgradesMessage.hidden = false;
}));

document.getElementById("close-upgrades").addEventListener("click", () => {
  upgradesMessage.hidden = true;
  previousMessage.hidden = false;
});

shuffleButton.innerHTML = `Cambiar <svg class="icon" aria-hidden="true"><use href="#icon-planet"/></svg>${SHUFFLE_COST}`;
shuffleButton.setAttribute("aria-label", `Cambiar la oferta por ${SHUFFLE_COST} planetas`);
shuffleButton.addEventListener("click", () => {
  if (bank < SHUFFLE_COST) return;
  bank -= SHUFFLE_COST;
  writeStorage("atrapanumero-planetas", bank);
  playSound([392, 523, 659]);
  drawOffer();
});

if (offer.length) showOffer();
else drawOffer();

// Iniciar el juego
function startGame() {
  score = 0;
  level = 1;
  catches = 0;
  updateLevelLights();
  bestCombo = 0;
  mistakes = 0;
  resetCombo();
  combo = upgrades.launch;
  comboTime = combo ? getComboTime() : 0;
  timeLeft = getMaxTime();
  shields = upgrades.shield;
  scoreDisplay.textContent = score;
  levelDisplay.textContent = level;
  startMessage.hidden = true;
  gameOverMessage.hidden = true;
  statusDisplay.textContent = "Busca el objetivo";
  updateSpaceColor();
  updateTimeBar();
  createBalls();

  playing = true;
  lastFrame = performance.now();
  requestAnimationFrame(gameLoop);
}

startButton.addEventListener("click", startGame);
document.getElementById("look-button").addEventListener("click", () => hourMessage.close());
restartButton.addEventListener("click", startGame);

soundButton.addEventListener("click", () => {
  soundOn = !soundOn;
  writeStorage("atrapanumero-sonido", soundOn ? "si" : "no");
  updateSoundButton();
  playSound([660]);
});

// Función para compartir el juego con mensaje personalizado
shareButton.addEventListener("click", () => {
  const gameUrl = "https://rod-rod-rod.github.io/atrapanumero/";

  // Mensajes personalizados con el puntaje y reto
  const messages = [
    `¡Conseguí ${score} puntos en "Atrapa el Número"! ¿Puedes superarme?`,
    `Mi récord en "Atrapa el Número": ${score} puntos. ¡Te reto a que lo superes!`,
    `¡${score} puntos en "Atrapa el Número"! ¿Crees que puedes hacerlo mejor?`,
    `¡Logré ${score} puntos! ¿Tienes la velocidad para superarme en "Atrapa el Número"?`,
    `Desafío completado: ${score} puntos en "Atrapa el Número". ¡Ahora es tu turno!`
  ];
  
  const randomMessage = messages[getRandomNumber(0, messages.length - 1)];
  const fullMessage = `${randomMessage}\n\n¡Juega aquí! ${gameUrl}`;

  if (navigator.share) {
    navigator.share({
      title: "Atrapa el Número - Desafío",
      text: randomMessage,
      url: gameUrl
    }).catch((error) => {
      // AbortError es cuando la persona cierra el menú de compartir
      if (error.name !== "AbortError") copyMessage(fullMessage);
    });
  } else {
    copyMessage(fullMessage);
  }
});

// Copiar el mensaje si el navegador no puede compartir
async function copyMessage(message) {
  try {
    await navigator.clipboard.writeText(message);
    showShareFeedback("¡Mensaje copiado! Pégalo donde quieras para retar a tus amigos.");
  } catch (err) {
    prompt("Copia este mensaje y compártelo para retar a tus amigos:", message);
  }
}

// Mostrar feedback de compartir
function showShareFeedback(message) {
  clearTimeout(feedbackTimeout);
  feedback.textContent = message;
  feedback.classList.add("visible");
  feedbackTimeout = setTimeout(() => feedback.classList.remove("visible"), 4000);
}

// El ovni va hacia donde apunta el mouse y estira su luz hasta ahí
const SUCTION_HEIGHT = 128;
let ufoX = gameArea.clientWidth / 2;
let ufoTarget = ufoX;
let aim = null;
let catchUntil = 0;
let lastUfoFrame = 0;
let ufoState = "";

function aimUfo(event) {
  const box = gameArea.getBoundingClientRect();
  aim = { x: event.clientX - box.left - gameArea.clientLeft, y: event.clientY - box.top - gameArea.clientTop };
}

gameArea.addEventListener("pointermove", aimUfo);
gameArea.addEventListener("pointerdown", aimUfo);
gameArea.addEventListener("pointerleave", () => (aim = null));

// El brillo del metal sigue al mouse
addEventListener("pointermove", (event) => {
  if (event.pointerType !== "mouse") return;
  const box = gameArea.parentElement.getBoundingClientRect();
  frameLight.style.transform = `translate(${event.clientX - box.left}px, ${event.clientY - box.top}px)`;
});

function moveUfo(now) {
  requestAnimationFrame(moveUfo);
  const seconds = Math.min((now - lastUfoFrame) / 1000, 0.1);
  lastUfoFrame = now;

  const catching = now < catchUntil;
  const aiming = playing && aim !== null;
  const half = ufo.offsetWidth / 2;
  if (aiming && !catching) ufoTarget = aim.x;
  const target = Math.min(Math.max(ufoTarget, half), gameArea.clientWidth - half);

  // Se acerca con inercia; cuando atrapa, llega casi de golpe
  const before = ufoX;
  ufoX += (target - ufoX) * (1 - Math.exp(-seconds * (catching ? 30 : 7)));
  if (Math.abs(target - ufoX) < 0.1) ufoX = target;

  const center = ufo.offsetHeight / 2 + ufo.offsetTop;
  let length = SUCTION_HEIGHT;
  let angle = 0;
  if (aiming) {
    const dx = aim.x - ufoX;
    const dy = Math.max(aim.y - center, 48);
    length = Math.hypot(dx, dy);
    angle = -Math.atan2(dx, dy);
  }

  // Si nada cambió no se toca la página
  const state = [ufoX.toFixed(1), length.toFixed(0), angle.toFixed(3), aiming, catching, half].join();
  if (state === ufoState) return;
  ufoState = state;

  const tilt = reducedMotion.matches ? 0 : Math.min(Math.max((target - before) * 0.08, -16), 16);
  ufo.style.transform = `translateX(${ufoX}px)`;
  ufo.lastElementChild.style.transform = `rotate(${tilt}deg)`;
  frameUfo.style.transform = `translateX(${cockpit.offsetLeft + gameArea.offsetLeft + gameArea.clientLeft + ufoX}px)`;
  suction.style.height = `${length}px`;
  suction.style.transform = `rotate(${angle}rad)`;
  if (aiming) spot.style.transform = `translate(${aim.x}px, ${Math.max(aim.y, center + 48)}px) rotate(${angle}rad)`;
  gameArea.classList.toggle("aiming", aiming);
  gameArea.classList.toggle("catching", catching);
}

requestAnimationFrame(moveUfo);

bestScoreDisplay.textContent = bestScore;
updateSoundButton();
// En celular la barra del navegador cambia el alto al deslizar: las estrellas solo se mueven si cambia el ancho
let lastWidth = innerWidth;
addEventListener("resize", () => {
  if (innerWidth === lastWidth) return;
  lastWidth = innerWidth;
  placeStars();
});
placeStars();
flashSky();
