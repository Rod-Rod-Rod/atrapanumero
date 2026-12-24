// script.js

const MAX_TIME = 30;
const TIME_BONUS = 2.5;
const TIME_PENALTY = 10;
const POINTS_PER_LEVEL = 5;
const MIN_BALLS = 10;
const MAX_BALLS = 16;
const PLANET_TYPES = 6;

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
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const hourMessage = document.getElementById("hour-message");
const cardMessage = document.getElementById("card-message");
const square = document.getElementById("square");
const sparkles = document.getElementById("sparkles");
const feedback = document.getElementById("feedback");

let score = 0;
let level = 1;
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
  const numbers = new Set();
  while (numbers.size < amount) {
    const number = getRandomNumber(0, 99);
    // No repetir el objetivo anterior
    if (number !== targetNumber) numbers.add(number);
  }

  const ballNumbers = [...numbers];
  targetNumber = ballNumbers[getRandomNumber(0, ballNumbers.length - 1)];
  targetNumberDisplay.textContent = targetNumber;
  highlightTarget();

  const balls = ballNumbers.map((number) => {
    const ball = document.createElement("button");
    ball.type = "button";
    ball.className = `ball planet-${getRandomNumber(1, PLANET_TYPES)}`;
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

// Al atrapar la bola sin número, todo se cae de la pantalla
async function dropEverything() {
  if (!playing) return;
  playing = false;
  whiteBallCaught = true;
  playSound([392, 330, 262, 196, 131]);

  const pieces = [...document.querySelectorAll(".ball, .box, .window")];
  const falls = reducedMotion.matches ? [] : pieces.map((piece) => piece.animate(
    { transform: ["none", `translateY(130vh) rotate(${getRandomNumber(-60, 60)}deg)`] },
    { duration: 900, delay: Math.random() * 700 + (piece.matches(".window") ? 700 : 0), easing: "cubic-bezier(.5,0,.9,.5)", fill: "forwards" }
  ));
  document.body.style.overflow = "hidden";
  await Promise.all(falls.map((fall) => fall.finished));

  if (Number(readStorage("circunferencia-ruta")) < 2) writeStorage("circunferencia-ruta", 2);
  document.body.style.overflow = "";
  hourMessage.showModal();
  hourMessage.addEventListener("close", () => {
    falls.forEach((fall) => fall.cancel());
    ballsContainer.innerHTML = "";
    startMessage.hidden = false;
    statusDisplay.textContent = "Algo se movió afuera";
    placeSparkles();
  }, { once: true });
}

// Diez brillos se prenden en orden. El 3, el 1 y el 4 rodean y señalan un botón que no se ve
const SPARKLE_AMOUNT = 10;
const POINTING = [1, 3, 4];
const SPARKLE_STEP = 450;
const SPARKLE_CYCLE = SPARKLE_AMOUNT * SPARKLE_STEP + 1200;
let sparkleTimeout;

function placeSparkles() {
  clearTimeout(sparkleTimeout);
  sparkles.innerHTML = "";
  square.hidden = true;

  // En celular no sobra espacio afuera: salen arriba del tablero cuando no se está jugando
  const narrow = innerWidth <= 680;
  if (narrow && playing) return;

  const area = gameArea.getBoundingClientRect();
  const zone = narrow
    ? { left: area.left + 16, top: area.top + 16, width: area.width - 32, height: area.height * 0.32 }
    : { left: 20, top: 20, width: innerWidth - 40, height: innerHeight - 40 };
  const boxes = narrow ? [] : [...document.querySelectorAll(".box, .window")].map((box) => box.getBoundingClientRect());
  const isFree = (x, y, margin) =>
    x >= zone.left && x <= zone.left + zone.width && y >= zone.top && y <= zone.top + zone.height &&
    boxes.every((box) => x < box.left - margin || x > box.right + margin || y < box.top - margin || y > box.bottom + margin);
  const randomPoint = () => ({ x: zone.left + Math.random() * zone.width, y: zone.top + Math.random() * zone.height });
  const near = narrow ? 48 : 75;

  // Buscar un lugar donde quepan el botón y los tres brillos que lo rodean
  let center, around;
  for (let i = 0; i < 400 && !center; i++) {
    const point = randomPoint();
    const turn = Math.random() * Math.PI * 2;
    const points = POINTING.map((_, k) => {
      const angle = turn + (k * Math.PI * 2) / 3;
      return { x: point.x + Math.cos(angle) * near, y: point.y + Math.sin(angle) * near };
    });
    if (isFree(point.x, point.y, 30) && points.every((p) => isFree(p.x, p.y, 12))) {
      center = point;
      around = points;
    }
  }

  if (center) {
    square.style.left = `${center.x}px`;
    square.style.top = `${center.y}px`;
    square.hidden = false;
    const used = [center, ...around];
    for (let number = 1; number <= SPARKLE_AMOUNT; number++) {
      const index = POINTING.indexOf(number);
      let point = around[index];
      let best = -1;
      // Los demás, lo más lejos que se pueda de los que ya están
      for (let i = 0; index < 0 && i < 60; i++) {
        const option = randomPoint();
        const distance = Math.min(...used.map((p) => Math.hypot(p.x - option.x, p.y - option.y)));
        if (isFree(option.x, option.y, 12) && distance > best) {
          point = option;
          best = distance;
        }
      }
      used.push(point);
      const angle = index < 0 ? Math.random() * Math.PI * 2 : Math.atan2(center.y - point.y, center.x - point.x);
      addSparkle(number, point, angle);
    }
  }
  // Tres vueltas y cambian de lugar
  sparkleTimeout = setTimeout(placeSparkles, SPARKLE_CYCLE * 3);
}

function addSparkle(number, point, angle) {
  const sparkle = document.createElement("i");
  sparkle.className = "sparkle";
  sparkle.dataset.number = number;
  sparkle.style.left = `${point.x}px`;
  sparkle.style.top = `${point.y}px`;
  sparkle.style.rotate = `${angle}rad`;
  sparkles.appendChild(sparkle);

  const start = ((number - 1) * SPARKLE_STEP) / SPARKLE_CYCLE;
  const flash = SPARKLE_STEP / SPARKLE_CYCLE;
  const big = reducedMotion.matches ? "scale(1)" : "scale(1.7)";
  sparkle.animate([
    { opacity: 0.3, transform: "scale(1)", offset: 0 },
    { opacity: 0.3, transform: "scale(1)", offset: start },
    { opacity: 1, transform: big, offset: start + flash * 0.4 },
    { opacity: 0.3, transform: "scale(1)", offset: start + flash * 1.6 },
    { opacity: 0.3, transform: "scale(1)", offset: 1 }
  ], { duration: SPARKLE_CYCLE, iterations: Infinity });
}

// Copiar la carta como imagen, para pegarla en el conversor
async function takeCard() {
  if (playing) endGame();
  let copied = true;
  try {
    const card = fetch("carta.png").then((response) => response.blob());
    await navigator.clipboard.write([new ClipboardItem({ "image/png": card })]);
  } catch (err) {
    copied = false;
  }
  if (Number(readStorage("circunferencia-ruta")) < 3) writeStorage("circunferencia-ruta", 3);
  document.getElementById("card-text").textContent = copied
    ? "Te la llevas copiada. No se lee con los ojos."
    : "Guárdala. No se lee con los ojos.";
  playSound([523, 392, 523]);
  cardMessage.showModal();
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
    score++;
    timeLeft = Math.min(timeLeft + TIME_BONUS, MAX_TIME);
    scoreDisplay.textContent = score;

    const newLevel = Math.floor(score / POINTS_PER_LEVEL) + 1;
    const levelUp = newLevel > level;
    level = newLevel;
    levelDisplay.textContent = level;

    showFloatingText(ball, levelUp ? `¡Nivel ${level}!` : `+${TIME_BONUS} s`, "good");
    statusDisplay.textContent = levelUp ? `Subes al nivel ${level}` : "¡Atrapado!";
    catchBall(ball);
    if (levelUp) {
      levelUpEffect();
      updateSpaceColor();
    }
    playSound(levelUp ? [523, 659, 784] : [660, 880]);
    createBalls();
  } else {
    timeLeft -= TIME_PENALTY;
    destroyBall(ball);
    showFloatingText(ball, `−${TIME_PENALTY} s`, "bad");
    statusDisplay.textContent = "¡Planeta destruido!";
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
function catchBall(ball) {
  const x = ball.offsetLeft + ball.offsetWidth / 2;
  const y = ballsContainer.offsetTop + ball.offsetTop;
  ufo.style.left = `${ballsContainer.offsetLeft + x}px`;
  if (reducedMotion.matches) return;

  beam.style.height = `${y + ball.offsetHeight - ufo.offsetHeight / 2}px`;
  beam.animate({ opacity: [0, 1, 1, 0], offset: [0, 0.15, 0.75, 1] }, 650);

  const caught = ball.cloneNode(true);
  caught.className += " caught";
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
    absorbEffect(ufo.offsetLeft + ufo.offsetWidth / 2);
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
function absorbEffect(x) {
  const y = ufo.offsetTop + ufo.offsetHeight / 2;
  ufo.lastElementChild.animate(
    { transform: ["scale(1)", "scale(1.3, 0.85)", "scale(0.92, 1.15)", "scale(1)"] },
    300
  );
  addPiece("wave", x, y, { transform: ["scale(0.3)", "scale(2.6)"], opacity: [1, 0] }, 450);
  addSparks(x, y, 10, 70);
}

// Salto al hiperespacio cuando se sube de nivel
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
  gameArea.style.setProperty("--hue", `${(level - 1) * 50}deg`);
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
  soundButton.textContent = soundOn ? "🔊" : "🔇";
  soundButton.setAttribute("aria-pressed", soundOn);
}

// Actualizar la barra de tiempo
function updateTimeBar() {
  const percentage = Math.max(timeLeft / MAX_TIME, 0);
  timeBar.style.transform = `scaleX(${percentage})`;
  timeBar.className = percentage <= 0.25 ? "low" : percentage <= 0.5 ? "medium" : "";
  gameArea.classList.toggle("danger", percentage > 0 && percentage <= 0.25);
}

// Reducir el tiempo, un poco más rápido en cada nivel
function gameLoop(now) {
  if (!playing) return;

  // El límite evita perder tiempo si se cambia de pestaña
  const seconds = Math.min(Math.max(now - lastFrame, 0) / 1000, 0.25);
  const speed = Math.min(1 + (level - 1) * 0.1, 2);
  lastFrame = now;
  timeLeft -= seconds * speed;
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
  ballsContainer.innerHTML = "";
  finalScore.textContent = score;

  const isRecord = score > bestScore;
  recordMessage.hidden = !isRecord;
  if (isRecord) {
    bestScore = score;
    bestScoreDisplay.textContent = bestScore;
    writeStorage("atrapanumero-record", bestScore);
  }

  playSound(isRecord ? [523, 659, 784, 1047] : [392, 330, 262]);
  statusDisplay.textContent = isRecord ? "¡Nuevo récord!" : "Fin de la misión";
  gameOverMessage.hidden = false;
  if (square.hidden) placeSparkles();
  if (isRecord && !reducedMotion.matches) {
    addSparks(gameArea.clientWidth / 2, gameArea.clientHeight / 2, 60, gameArea.clientHeight / 2);
  }
}

// Iniciar el juego
function startGame() {
  score = 0;
  level = 1;
  timeLeft = MAX_TIME;
  scoreDisplay.textContent = score;
  levelDisplay.textContent = level;
  startMessage.hidden = true;
  gameOverMessage.hidden = true;
  statusDisplay.textContent = "Busca el objetivo";
  updateSpaceColor();
  updateTimeBar();
  createBalls();

  playing = true;
  placeSparkles();
  lastFrame = performance.now();
  requestAnimationFrame(gameLoop);
}

startButton.addEventListener("click", startGame);
document.getElementById("look-button").addEventListener("click", () => hourMessage.close());
document.getElementById("close-card").addEventListener("click", () => cardMessage.close());
square.addEventListener("click", takeCard);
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

bestScoreDisplay.textContent = bestScore;
updateSoundButton();
// En celular la barra del navegador cambia el alto al deslizar: solo importa el ancho
let lastWidth = innerWidth;
addEventListener("resize", () => {
  if (innerWidth === lastWidth) return;
  lastWidth = innerWidth;
  placeSparkles();
});
placeSparkles();
