// ---------- Spelling Star: game logic ----------

// Fallback data used only if spellings.json cannot be fetched
// (e.g. when index.html is opened directly via file://)
const FALLBACK_DATA = {
  chapters: [
    {
      title: "Chapter 1: Fruits",
      icon: "🍎",
      words: [
        { word: "APPLE", hint: "🍎" },
        { word: "MANGO", hint: "🥭" },
        { word: "GRAPES", hint: "🍇" }
      ]
    }
  ]
};

const CHEERS = ["Great job! 🎉", "Super! ⭐", "Well done! 👏", "Amazing! 🌟", "You got it! 🥳"];
const TRY_AGAIN = ["Oops, try again! 🙈", "Almost! 💪", "Not that one! 🤔"];
const CONFETTI_EMOJI = ["🎉", "⭐", "🌟", "✨", "🎊", "💛", "💜"];

let chapters = [];
let currentChapter = null;
let mode = "test"; // "test", "read", "listen" or "journey" (guided flow)
let stage = "learn"; // current activity: "learn", "test" or "listen"
let readIndex = 0;
let fillIndex = 0; // next slot to fill in Listen & Spell

// ---------- Progress stars (saved on this device) ----------
const STORE_KEY = "spellingstar-progress";
function getAllStars() {
  try { return JSON.parse(localStorage.getItem(STORE_KEY)) || {}; } catch { return {}; }
}
function getStars(title) {
  return getAllStars()[title] || 0;
}
function setStars(title, n) {
  const all = getAllStars();
  all[title] = Math.max(all[title] || 0, n);
  try { localStorage.setItem(STORE_KEY, JSON.stringify(all)); } catch { /* private mode */ }
}
let wordQueue = [];
let wordIndex = 0;
let score = 0;
let missingIndex = -1;
let missingCount = 0;
let solvedCount = 0;
let locked = false;

const $ = (id) => document.getElementById(id);

// ---------- Load spellings ----------
async function loadSpellings() {
  try {
    const res = await fetch("spellings.json");
    if (!res.ok) throw new Error(res.statusText);
    const data = await res.json();
    chapters = data.chapters;
  } catch {
    chapters = FALLBACK_DATA.chapters;
  }
  renderChapters();
}

// ---------- Screens ----------
function showScreen(id) {
  document.querySelectorAll(".screen").forEach((s) => s.classList.remove("active"));
  $(id).classList.add("active");
}

// ---------- Chapter picker ----------
function renderChapters() {
  const list = $("chapter-list");
  list.innerHTML = "";
  chapters.forEach((chap) => {
    const btn = document.createElement("button");
    btn.className = "chapter-btn";
    const stars = getStars(chap.title);
    const starStr = stars ? "⭐".repeat(stars) : "";
    btn.innerHTML =
      `<span class="chap-icon">${chap.icon || "📖"}</span><span>${chap.title}</span>` +
      `<span class="chap-stars">${starStr}</span>`;
    btn.onclick = () => {
      if (mode === "read") startLesson(chap);
      else if (mode === "listen") startListen(chap);
      else if (mode === "journey") startLesson(chap);
      else if (mode === "slice") startSlice(chap);
      else if (mode === "snake") startSnake(chap);
      else if (mode === "monkey") startMonkey(chap);
      else startChapter(chap);
    };
    list.appendChild(btn);
  });
}

// ---------- Test flow ----------
function startChapter(chapter) {
  currentChapter = chapter;
  stage = "test";
  wordQueue = shuffle([...chapter.words]);
  wordIndex = 0;
  score = 0;
  showScreen("test-screen");
  nextWord();
}

function nextWord() {
  if (wordIndex >= wordQueue.length) {
    showResults();
    return;
  }
  locked = false;
  $("cheer-msg").textContent = "";
  const { word, hint } = wordQueue[wordIndex];
  $("hint").textContent = hint || "❓";
  updateProgress();

  // Pick ONE random letter to hide (ages 6-8: one blank keeps it fun, not frustrating)
  missingIndex = Math.floor(Math.random() * word.length);
  const missingLetter = word[missingIndex];

  // Build letter slots
  const slots = $("word-slots");
  slots.innerHTML = "";
  [...word].forEach((ch, i) => {
    const slot = document.createElement("div");
    slot.className = "slot" + (i === missingIndex ? " missing" : "");
    slot.textContent = ch;
    slot.dataset.index = i;
    slots.appendChild(slot);
  });

  // Build choices: correct letter + 3 distractors
  const choices = shuffle([missingLetter, ...pickDistractors(missingLetter, 3)]);
  const choiceBox = $("letter-choices");
  choiceBox.innerHTML = "";
  choices.forEach((letter) => {
    const btn = document.createElement("button");
    btn.className = "letter-btn";
    btn.textContent = letter;
    btn.onclick = () => onPick(btn, letter, missingLetter);
    choiceBox.appendChild(btn);
  });
}

function onPick(btn, letter, correct) {
  if (locked) return;
  if (letter === correct) {
    locked = true;
    score++;
    playSound(true);
    btn.classList.add("correct-fly");
    cheer(CHEERS[Math.floor(Math.random() * CHEERS.length)]);

    // After the fly animation, drop the letter into the slot with a pop
    setTimeout(() => {
      const slot = document.querySelector(`.slot[data-index="${missingIndex}"]`);
      slot.classList.remove("missing");
      slot.classList.add("filled");
      burstConfetti(18);
      updateScore();
    }, 450);

    setTimeout(() => {
      wordIndex++;
      nextWord();
    }, 1700);
  } else {
    playSound(false);
    btn.classList.add("wrong");
    btn.disabled = true;
    cheer(TRY_AGAIN[Math.floor(Math.random() * TRY_AGAIN.length)]);
  }
}

function cheer(msg) {
  const el = $("cheer-msg");
  el.textContent = msg;
  el.classList.remove("show");
  void el.offsetWidth; // restart animation
  el.classList.add("show");
}

function updateProgress() {
  const total = wordQueue.length;
  let stars = "";
  for (let i = 0; i < total; i++) stars += i < wordIndex ? "⭐" : "☆";
  $("progress-stars").textContent = stars;
}

function updateScore() {
  $("score-badge").textContent = `⭐ ${score}`;
}

// ---------- Listen & Spell (dictation) ----------
function startListen(chapter) {
  currentChapter = chapter;
  stage = "listen";
  wordQueue = shuffle([...chapter.words]);
  wordIndex = 0;
  score = 0;
  showScreen("listen-screen");
  nextListenWord();
}

function nextListenWord() {
  if (wordIndex >= wordQueue.length) {
    showResults();
    return;
  }
  locked = false;
  fillIndex = 0;
  $("listen-cheer").textContent = "";
  const { word, hint } = wordQueue[wordIndex];
  $("listen-hint").textContent = hint || "❓";
  $("listen-score").textContent = `⭐ ${score}`;

  let stars = "";
  for (let i = 0; i < wordQueue.length; i++) stars += i < wordIndex ? "⭐" : "☆";
  $("listen-progress").textContent = stars;

  // Empty slots — the child cannot see the word, only hear it
  const slots = $("listen-slots");
  slots.innerHTML = "";
  [...word].forEach((_, i) => {
    const slot = document.createElement("div");
    slot.className = "slot missing";
    slot.dataset.index = i;
    slots.appendChild(slot);
  });

  // Scrambled tiles of the word's own letters
  const tiles = $("listen-tiles");
  tiles.innerHTML = "";
  shuffle([...word]).forEach((letter) => {
    const btn = document.createElement("button");
    btn.className = "letter-btn";
    btn.textContent = letter;
    btn.onclick = () => onTileTap(btn, letter, word);
    tiles.appendChild(btn);
  });

  speak(word); // dictate the word
}

function onTileTap(btn, letter, word) {
  if (locked) return;
  if (letter === word[fillIndex]) {
    playSound(true);
    btn.classList.add("used");
    const slot = document.querySelector(`#listen-slots .slot[data-index="${fillIndex}"]`);
    slot.textContent = letter;
    slot.classList.remove("missing");
    slot.classList.add("filled");
    fillIndex++;

    if (fillIndex >= word.length) {
      locked = true;
      score++;
      $("listen-score").textContent = `⭐ ${score}`;
      cheerAt("listen-cheer", CHEERS[Math.floor(Math.random() * CHEERS.length)]);
      burstConfetti(20);
      speak(word); // confirm by saying the finished word
      setTimeout(() => {
        wordIndex++;
        nextListenWord();
      }, 1800);
    }
  } else {
    playSound(false);
    btn.classList.add("wrong");
    cheerAt("listen-cheer", TRY_AGAIN[Math.floor(Math.random() * TRY_AGAIN.length)]);
    setTimeout(() => btn.classList.remove("wrong"), 500);
  }
}

function cheerAt(id, msg) {
  const el = $(id);
  el.textContent = msg;
  el.classList.remove("show");
  void el.offsetWidth;
  el.classList.add("show");
}

// ---------- Slice mode ----------
let sliceIndex = 0; // next letter of the word to slice

function startSlice(chapter) {
  currentChapter = chapter;
  stage = "slice";
  wordQueue = shuffle([...chapter.words]);
  wordIndex = 0;
  score = 0;
  showScreen("slice-screen");
  nextSliceWord();
}

function nextSliceWord() {
  if (wordIndex >= wordQueue.length) {
    showResults();
    return;
  }
  locked = false;
  sliceIndex = 0;
  $("slice-cheer").textContent = "";
  const { word, hint } = wordQueue[wordIndex];
  $("slice-hint").textContent = hint || "❓";
  $("slice-score").textContent = `⭐ ${score}`;

  let stars = "";
  for (let i = 0; i < wordQueue.length; i++) stars += i < wordIndex ? "⭐" : "☆";
  $("slice-progress").textContent = stars;

  // The word to copy, shown on top; the next letter to slice pulses
  const row = $("slice-word");
  row.innerHTML = "";
  [...word].forEach((ch, i) => {
    const slot = document.createElement("div");
    slot.className = "slot" + (i === 0 ? " next" : "");
    slot.textContent = ch;
    slot.dataset.index = i;
    row.appendChild(slot);
  });

  spawnAlphabet();
  speak(word);
}

function spawnAlphabet() {
  const area = $("slice-area");
  area.innerHTML = "";
  "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("").forEach((letter, i) => {
    const el = document.createElement("div");
    el.className = "slice-letter";
    el.textContent = letter;
    el.dataset.idx = i;
    placeLetter(el);
    el.style.animationDelay = -(Math.random() * 3).toFixed(2) + "s";
    area.appendChild(el);
  });
}

// A-Z in neat rows by default; scattered when "Mix the letters" is ticked
function placeLetter(el) {
  if ($("slice-random").checked) {
    el.style.left = 2 + Math.random() * 86 + "%";
    el.style.top = 4 + Math.random() * 78 + "%";
  } else {
    const i = parseInt(el.dataset.idx);
    const perRow = 7; // 4 rows: 7+7+7+5
    const row = Math.floor(i / perRow);
    const col = i % perRow;
    const cols = row === 3 ? 5 : perRow;
    const left = 50 + (col - (cols - 1) / 2) * 13;
    el.style.left = left + "%";
    el.style.top = 6 + row * 23 + "%";
  }
}

function onSliceHit(el) {
  if (locked || el.classList.contains("sliced")) return;
  const now = Date.now();
  if (now - (parseInt(el.dataset.cooldown) || 0) < 600) return;
  el.dataset.cooldown = now;

  const word = wordQueue[wordIndex].word;
  const letter = el.textContent;

  if (letter === word[sliceIndex]) {
    playSound(true);
    el.classList.add("sliced");
    const slot = document.querySelector(`#slice-word .slot[data-index="${sliceIndex}"]`);
    slot.classList.remove("next");
    slot.classList.add("done");
    sliceIndex++;
    const nextSlot = document.querySelector(`#slice-word .slot[data-index="${sliceIndex}"]`);
    if (nextSlot) nextSlot.classList.add("next");

    // Respawn so repeated letters (like the two P's in APPLE) stay available
    setTimeout(() => {
      el.classList.remove("sliced");
      placeLetter(el);
    }, 700);

    if (sliceIndex >= word.length) {
      locked = true;
      score++;
      $("slice-score").textContent = `⭐ ${score}`;
      cheerAt("slice-cheer", CHEERS[Math.floor(Math.random() * CHEERS.length)]);
      burstConfetti(22);
      speak(word);
      setTimeout(() => {
        wordIndex++;
        nextSliceWord();
      }, 1700);
    }
  } else {
    playSound(false);
    el.classList.add("bad");
    setTimeout(() => el.classList.remove("bad"), 450);
  }
}

// Swipe / slice gesture with a glowing trail
function setupSliceGestures() {
  const area = $("slice-area");
  let slicing = false;
  let lastX = 0, lastY = 0;

  const hitTest = (x, y) => {
    const el = document.elementFromPoint(x, y);
    const letter = el && el.closest(".slice-letter");
    if (letter) onSliceHit(letter);
  };

  const addTrail = (x, y) => {
    const dot = document.createElement("div");
    dot.className = "trail-dot";
    dot.style.left = x + "px";
    dot.style.top = y + "px";
    document.body.appendChild(dot);
    dot.addEventListener("animationend", () => dot.remove());
  };

  area.addEventListener("pointerdown", (e) => {
    slicing = true;
    lastX = e.clientX;
    lastY = e.clientY;
    hitTest(e.clientX, e.clientY);
    addTrail(e.clientX, e.clientY);
  });

  area.addEventListener("pointermove", (e) => {
    if (!slicing) return;
    // Sample along the swipe so fast moves don't skip over letters
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    const dist = Math.hypot(dx, dy);
    const steps = Math.max(1, Math.floor(dist / 14));
    for (let i = 1; i <= steps; i++) {
      const x = lastX + (dx * i) / steps;
      const y = lastY + (dy * i) / steps;
      hitTest(x, y);
      addTrail(x, y);
    }
    lastX = e.clientX;
    lastY = e.clientY;
  });

  ["pointerup", "pointercancel", "pointerleave"].forEach((ev) =>
    area.addEventListener(ev, () => { slicing = false; })
  );
}

// ---------- Snake mode ----------
const SNAKE_COLS = 15;
const SNAKE_ROWS = 11;
const SNAKE_TICK_MS = 300;
let snake = [];
let snakeDir = { x: 1, y: 0 };
let snakePendingDir = null;
let snakeTimer = null;
let snakeLetterIndex = 0;
let snakeFood = []; // {ch, x, y, el}

function startSnake(chapter) {
  currentChapter = chapter;
  stage = "snake";
  wordQueue = shuffle([...chapter.words]);
  wordIndex = 0;
  score = 0;
  showScreen("snake-screen");
  nextSnakeWord();
}

function stopSnake() {
  if (snakeTimer) { clearInterval(snakeTimer); snakeTimer = null; }
}

function nextSnakeWord() {
  stopSnake();
  if (wordIndex >= wordQueue.length) {
    showResults();
    return;
  }
  locked = false;
  snakeLetterIndex = 0;
  $("snake-cheer").textContent = "";
  const { word, hint } = wordQueue[wordIndex];
  $("snake-hint").textContent = hint || "❓";
  $("snake-score").textContent = `⭐ ${score}`;

  let stars = "";
  for (let i = 0; i < wordQueue.length; i++) stars += i < wordIndex ? "⭐" : "☆";
  $("snake-progress").textContent = stars;

  const row = $("snake-word");
  row.innerHTML = "";
  [...word].forEach((ch, i) => {
    const slot = document.createElement("div");
    slot.className = "slot" + (i === 0 ? " next" : "");
    slot.textContent = ch;
    slot.dataset.index = i;
    row.appendChild(slot);
  });

  snake = [{ x: 7, y: 5 }, { x: 6, y: 5 }, { x: 5, y: 5 }];
  snakeDir = { x: 1, y: 0 };
  snakePendingDir = null;
  spawnSnakeFood();
  renderSnake();
  speak(word);
  snakeTimer = setInterval(snakeStep, SNAKE_TICK_MS);
}

// The next needed letter plus a few distractors, on free cells
function spawnSnakeFood() {
  const area = $("snake-area");
  snakeFood.forEach((f) => f.el.remove());
  snakeFood = [];
  const word = wordQueue[wordIndex].word;
  const needed = word[snakeLetterIndex];
  const distractors = pickDistractors(needed, 4);
  [needed, ...distractors].forEach((ch) => {
    let x, y, clash;
    do {
      x = Math.floor(Math.random() * SNAKE_COLS);
      y = Math.floor(Math.random() * SNAKE_ROWS);
      clash =
        snake.some((s) => Math.abs(s.x - x) <= 1 && Math.abs(s.y - y) <= 1) ||
        snakeFood.some((f) => Math.abs(f.x - x) <= 1 && Math.abs(f.y - y) <= 1);
    } while (clash);
    const el = document.createElement("div");
    el.className = "snake-food";
    el.textContent = ch;
    positionCell(el, x, y);
    area.appendChild(el);
    snakeFood.push({ ch, x, y, el });
  });
}

function positionCell(el, x, y) {
  el.style.left = (x * 100) / SNAKE_COLS + "%";
  el.style.top = (y * 100) / SNAKE_ROWS + "%";
  el.style.width = 100 / SNAKE_COLS + "%";
  el.style.height = 100 / SNAKE_ROWS + "%";
}

function renderSnake() {
  const area = $("snake-area");
  area.querySelectorAll(".snake-seg").forEach((s) => s.remove());
  snake.forEach((seg, i) => {
    const el = document.createElement("div");
    el.className = "snake-seg" + (i === 0 ? " head" : "");
    if (i === 0) el.textContent = "🙂";
    positionCell(el, seg.x, seg.y);
    area.appendChild(el);
  });
}

function snakeStep() {
  if (locked) return;
  if (snakePendingDir) { snakeDir = snakePendingDir; snakePendingDir = null; }
  const head = snake[0];
  const nx = (head.x + snakeDir.x + SNAKE_COLS) % SNAKE_COLS; // walls wrap around
  const ny = (head.y + snakeDir.y + SNAKE_ROWS) % SNAKE_ROWS;
  snake.unshift({ x: nx, y: ny });

  const word = wordQueue[wordIndex].word;
  const hit = snakeFood.find((f) => f.x === nx && f.y === ny);

  if (hit && hit.ch === word[snakeLetterIndex]) {
    playSound(true); // correct letter: snake grows (tail not removed)
    const slot = document.querySelector(`#snake-word .slot[data-index="${snakeLetterIndex}"]`);
    slot.classList.remove("next");
    slot.classList.add("done");
    snakeLetterIndex++;
    const nextSlot = document.querySelector(`#snake-word .slot[data-index="${snakeLetterIndex}"]`);
    if (nextSlot) nextSlot.classList.add("next");

    if (snakeLetterIndex >= word.length) {
      locked = true;
      stopSnake();
      score++;
      $("snake-score").textContent = `⭐ ${score}`;
      cheerAt("snake-cheer", CHEERS[Math.floor(Math.random() * CHEERS.length)]);
      burstConfetti(22);
      speak(word);
      setTimeout(() => { wordIndex++; nextSnakeWord(); }, 1700);
    } else {
      spawnSnakeFood();
    }
  } else if (hit) {
    playSound(false); // wrong letter: no harm, it just moves elsewhere
    hit.el.classList.add("bad-flash");
    setTimeout(() => hit.el.classList.remove("bad-flash"), 450);
    let x, y, clash;
    do {
      x = Math.floor(Math.random() * SNAKE_COLS);
      y = Math.floor(Math.random() * SNAKE_ROWS);
      clash =
        snake.some((s) => s.x === x && s.y === y) ||
        snakeFood.some((f) => f.x === x && f.y === y);
    } while (clash);
    hit.x = x; hit.y = y;
    positionCell(hit.el, x, y);
    snake.pop();
  } else {
    snake.pop();
  }
  renderSnake();
}

function setSnakeDir(dx, dy) {
  if (dx === -snakeDir.x && dy === -snakeDir.y) return; // no reversing into yourself
  snakePendingDir = { x: dx, y: dy };
}

const SNAKE_DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

function setupSnakeControls() {
  document.addEventListener("keydown", (e) => {
    if (!$("snake-screen").classList.contains("active")) return;
    const key = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right" }[e.key];
    if (!key) return;
    e.preventDefault();
    setSnakeDir(...SNAKE_DIRS[key]);
  });

  document.querySelectorAll(".dpad-btn").forEach((btn) => {
    btn.onclick = () => setSnakeDir(...SNAKE_DIRS[btn.dataset.dir]);
  });

  // Swipe on the board also steers
  const area = $("snake-area");
  let sx = 0, sy = 0;
  area.addEventListener("pointerdown", (e) => { sx = e.clientX; sy = e.clientY; });
  area.addEventListener("pointerup", (e) => {
    const dx = e.clientX - sx, dy = e.clientY - sy;
    if (Math.hypot(dx, dy) < 24) return;
    if (Math.abs(dx) > Math.abs(dy)) setSnakeDir(Math.sign(dx), 0);
    else setSnakeDir(0, Math.sign(dy));
  });
}

// ---------- Jumping monkey mode ----------
const FRUIT_EMOJI = ["🍎", "🍌", "🍇", "🍊", "🥭", "🍓", "🍍", "🍒"];
const MONKEY_GRAVITY = 1500;   // px/s^2
const MONKEY_JUMP_V = 640;     // px/s
const FRUIT_HEIGHT = 115;      // fruit centre height above the ground, px
let monkeyY = 0;               // monkey feet height above ground, px
let monkeyVY = 0;
let monkeyRAF = null;
let monkeyLetterIndex = 0;
let monkeyFruits = [];         // {ch, x, el}
let monkeyLastTs = 0;
let monkeySpawnAt = 0;
let monkeySpawnCount = 0;

function startMonkey(chapter) {
  currentChapter = chapter;
  stage = "monkey";
  wordQueue = shuffle([...chapter.words]);
  wordIndex = 0;
  score = 0;
  showScreen("monkey-screen");
  nextMonkeyWord();
}

function stopMonkey() {
  if (monkeyRAF) { cancelAnimationFrame(monkeyRAF); monkeyRAF = null; }
}

function nextMonkeyWord() {
  stopMonkey();
  if (wordIndex >= wordQueue.length) {
    showResults();
    return;
  }
  locked = false;
  monkeyLetterIndex = 0;
  monkeyY = 0;
  monkeyVY = 0;
  monkeySpawnCount = 0;
  monkeySpawnAt = 0;
  monkeyLastTs = 0;
  monkeyFruits.forEach((f) => f.el.remove());
  monkeyFruits = [];
  $("monkey-cheer").textContent = "";
  const { word, hint } = wordQueue[wordIndex];
  $("monkey-hint").textContent = hint || "❓";
  $("monkey-score").textContent = `⭐ ${score}`;

  let stars = "";
  for (let i = 0; i < wordQueue.length; i++) stars += i < wordIndex ? "⭐" : "☆";
  $("monkey-progress").textContent = stars;

  const row = $("monkey-word");
  row.innerHTML = "";
  [...word].forEach((ch, i) => {
    const slot = document.createElement("div");
    slot.className = "slot" + (i === 0 ? " next" : "");
    slot.textContent = ch;
    slot.dataset.index = i;
    row.appendChild(slot);
  });

  speak(word);
  monkeyRAF = requestAnimationFrame(monkeyLoop);
}

function monkeyJump() {
  if (monkeyY <= 0) {
    monkeyVY = MONKEY_JUMP_V;
    monkeyY = 1;
  }
}

function spawnMonkeyFruit() {
  const area = $("monkey-area");
  const word = wordQueue[wordIndex].word;
  const needed = word[monkeyLetterIndex];
  // Every second fruit carries the needed letter so a miss is never fatal
  const ch = monkeySpawnCount % 2 === 0 ? needed : pickDistractors(needed, 1)[0];
  monkeySpawnCount++;

  const el = document.createElement("div");
  el.className = "monkey-fruit";
  el.innerHTML =
    `<div class="fruit-emoji">${FRUIT_EMOJI[Math.floor(Math.random() * FRUIT_EMOJI.length)]}</div>` +
    `<div class="fruit-letter">${ch}</div>`;
  const groundH = area.clientHeight * 0.13;
  el.style.bottom = groundH + FRUIT_HEIGHT - 40 + "px";
  const x = area.clientWidth + 30;
  el.style.left = x + "px";
  area.appendChild(el);
  monkeyFruits.push({ ch, x, el, cooldown: 0 });
}

function monkeyLoop(ts) {
  monkeyRAF = requestAnimationFrame(monkeyLoop);
  if (!monkeyLastTs) { monkeyLastTs = ts; monkeySpawnAt = ts + 600; return; }
  const dt = Math.min(0.05, (ts - monkeyLastTs) / 1000);
  monkeyLastTs = ts;
  if (locked) return;

  const area = $("monkey-area");
  const W = area.clientWidth;

  // Monkey physics
  if (monkeyY > 0 || monkeyVY > 0) {
    monkeyVY -= MONKEY_GRAVITY * dt;
    monkeyY = Math.max(0, monkeyY + monkeyVY * dt);
    if (monkeyY === 0) monkeyVY = 0;
  }
  $("monkey-player").style.transform = `translateY(${-monkeyY}px)`;

  // Spawn fruits
  if (ts >= monkeySpawnAt) {
    spawnMonkeyFruit();
    monkeySpawnAt = ts + 1500;
  }

  // Move fruits + collisions
  const speed = W / 4.2; // crosses the screen in ~4 seconds
  const monkeyCX = W * 0.12 + 34;
  const word = wordQueue[wordIndex].word;

  for (let i = monkeyFruits.length - 1; i >= 0; i--) {
    const f = monkeyFruits[i];
    f.x -= speed * dt;
    f.el.style.left = f.x + "px";

    if (f.x < -70) {
      f.el.remove();
      monkeyFruits.splice(i, 1);
      continue;
    }

    // Close enough sideways, and monkey high enough in its jump?
    const inX = Math.abs(f.x + 24 - monkeyCX) < 46;
    const inY = monkeyY + 60 > FRUIT_HEIGHT - 35 && monkeyY < FRUIT_HEIGHT + 45;
    if (!inX || !inY) continue;

    if (f.ch === word[monkeyLetterIndex]) {
      playSound(true);
      f.el.classList.add("got");
      const gone = f.el;
      setTimeout(() => gone.remove(), 500);
      monkeyFruits.splice(i, 1);

      const slot = document.querySelector(`#monkey-word .slot[data-index="${monkeyLetterIndex}"]`);
      slot.classList.remove("next");
      slot.classList.add("done");
      monkeyLetterIndex++;
      const nextSlot = document.querySelector(`#monkey-word .slot[data-index="${monkeyLetterIndex}"]`);
      if (nextSlot) nextSlot.classList.add("next");
      monkeySpawnCount = 0; // next spawn carries the newly needed letter

      if (monkeyLetterIndex >= word.length) {
        locked = true;
        score++;
        $("monkey-score").textContent = `⭐ ${score}`;
        cheerAt("monkey-cheer", CHEERS[Math.floor(Math.random() * CHEERS.length)]);
        burstConfetti(22);
        speak(word);
        setTimeout(() => { wordIndex++; nextMonkeyWord(); }, 1700);
      }
    } else if (ts - f.cooldown > 800) {
      f.cooldown = ts;
      playSound(false);
      f.el.classList.add("bad-flash");
      const flash = f.el;
      setTimeout(() => flash.classList.remove("bad-flash"), 450);
    }
  }
}

function setupMonkeyControls() {
  document.addEventListener("keydown", (e) => {
    if (!$("monkey-screen").classList.contains("active")) return;
    if (e.code === "Space" || e.key === "ArrowUp") {
      e.preventDefault();
      monkeyJump();
    }
  });
  $("monkey-area").addEventListener("pointerdown", monkeyJump);
  $("monkey-jump-btn").onclick = monkeyJump;
}

// ---------- Learn stage (word cards) ----------
function startLesson(chapter) {
  currentChapter = chapter;
  stage = "learn";
  readIndex = 0;
  showScreen("reading-screen");
  showReadWord();
}

function showReadWord() {
  const { word, hint, sentence } = currentChapter.words[readIndex];
  $("read-hint").textContent = hint || "❓";
  $("read-progress").textContent = `${readIndex + 1} / ${currentChapter.words.length}`;
  $("read-sentence").textContent = sentence || "";

  // One span per letter so we can highlight while spelling
  const wordEl = $("read-word");
  wordEl.innerHTML = "";
  [...word].forEach((ch) => {
    const span = document.createElement("span");
    span.textContent = ch;
    wordEl.appendChild(span);
  });

  $("prev-word-btn").disabled = readIndex === 0;
  const last = readIndex === currentChapter.words.length - 1;
  $("next-word-btn").textContent = last ? "Finish ✅" : "Next ➡️";

  // Say the word, then its sentence
  speak(word, { onend: () => sentence && speak(sentence, { rate: 0.85 }) });
}

function finishLearn() {
  speechSynthesis.cancel();
  const text = `You read all ${currentChapter.words.length} words!`;
  if (mode === "journey") {
    setStars(currentChapter.title, 1);
    showStageResult({
      emoji: "🌟",
      title: "Reading Done!",
      text,
      starsText: "⭐☆☆",
      nextLabel: "Start Spelling Test ✏️",
      nextAction: () => startChapter(currentChapter)
    });
  } else {
    showStageResult({ emoji: "🌟", title: "Reading Done!", text, starsText: "⭐" });
  }
}

// ---------- Speech (Web Speech API — built into the browser) ----------
function getVoice() {
  const voices = speechSynthesis.getVoices();
  // Prefer an English child-friendly voice if available
  return (
    voices.find((v) => /en[-_](GB|US|IN)/i.test(v.lang) && /female|zira|hazel|susan/i.test(v.name)) ||
    voices.find((v) => v.lang.toLowerCase().startsWith("en")) ||
    null
  );
}

function speak(text, { rate = 0.8, onend } = {}) {
  if (!("speechSynthesis" in window)) return;
  speechSynthesis.cancel(); // stop anything still talking
  const utter = new SpeechSynthesisUtterance(text);
  utter.rate = rate;   // slower than normal — easier for kids
  utter.pitch = 1.1;   // slightly higher, friendlier
  const voice = getVoice();
  if (voice) utter.voice = voice;
  if (onend) utter.onend = onend;
  speechSynthesis.speak(utter);
}

// Spell the word letter by letter, highlighting each letter as it is spoken
function spellOut() {
  const { word } = currentChapter.words[readIndex];
  const spans = $("read-word").children;
  let i = 0;

  const sayNext = () => {
    if (i > 0) spans[i - 1].classList.remove("speaking-letter");
    if (i >= word.length) {
      speak(word); // finish by saying the whole word
      return;
    }
    spans[i].classList.add("speaking-letter");
    speak(word[i], { rate: 0.9, onend: sayNext });
    i++;
  };
  sayNext();
}

// ---------- Results ----------
let nextStageAction = null;

function showStageResult({ emoji, title, text, starsText, nextLabel, nextAction }) {
  $("result-emoji").textContent = emoji;
  $("result-title").textContent = title;
  $("result-score").textContent = text;
  $("result-stars").textContent = starsText;
  const nextBtn = $("next-stage-btn");
  if (nextLabel) {
    nextBtn.style.display = "block";
    nextBtn.textContent = nextLabel;
    nextStageAction = nextAction;
  } else {
    nextBtn.style.display = "none";
    nextStageAction = null;
  }
  burstConfetti(40);
  showScreen("result-screen");
}

function showResults() {
  const total = wordQueue.length;
  const pct = score / total;
  const scoreText = `You spelled ${score} out of ${total} words!`;

  if (mode === "journey" && stage === "test") {
    setStars(currentChapter.title, 2);
    showStageResult({
      emoji: pct === 1 ? "🏆" : "🎉",
      title: pct === 1 ? "Perfect!" : "Great Job!",
      text: scoreText,
      starsText: "⭐⭐☆",
      nextLabel: "Start Listen & Spell 👂",
      nextAction: () => startListen(currentChapter)
    });
  } else if (mode === "journey") {
    setStars(currentChapter.title, 3);
    showStageResult({
      emoji: "🏆",
      title: "Lesson Mastered!",
      text: scoreText,
      starsText: "⭐⭐⭐",
      nextLabel: null
    });
  } else {
    // Standalone modes: the classic result screen
    showStageResult({
      emoji: pct === 1 ? "🏆" : pct >= 0.5 ? "🎉" : "💪",
      title: pct === 1 ? "Perfect!" : pct >= 0.5 ? "Great Job!" : "Keep Practicing!",
      text: scoreText,
      starsText: "⭐".repeat(Math.max(1, Math.round(pct * 5))),
      nextLabel: null
    });
  }
}

// ---------- Helpers ----------
function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function pickDistractors(correct, n) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("").filter((c) => c !== correct);
  return shuffle(alphabet).slice(0, n);
}

// ---------- Confetti ----------
function burstConfetti(count) {
  const layer = $("confetti-layer");
  for (let i = 0; i < count; i++) {
    const piece = document.createElement("span");
    piece.className = "confetti";
    piece.textContent = CONFETTI_EMOJI[Math.floor(Math.random() * CONFETTI_EMOJI.length)];
    piece.style.left = Math.random() * 100 + "vw";
    piece.style.animationDuration = 1.5 + Math.random() * 1.5 + "s";
    piece.style.fontSize = 1 + Math.random() * 1.2 + "rem";
    layer.appendChild(piece);
    piece.addEventListener("animationend", () => piece.remove());
  }
}

// ---------- Sounds (WebAudio, no files needed) ----------
let audioCtx = null;
function playSound(isCorrect) {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const notes = isCorrect ? [523, 659, 784] : [220, 180];
    notes.forEach((freq, i) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.15, audioCtx.currentTime + i * 0.12);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + i * 0.12 + 0.25);
      osc.connect(gain).connect(audioCtx.destination);
      osc.start(audioCtx.currentTime + i * 0.12);
      osc.stop(audioCtx.currentTime + i * 0.12 + 0.3);
    });
  } catch { /* sound is optional */ }
}

// ---------- Wire up buttons ----------
function goHome() {
  speechSynthesis.cancel();
  stopSnake();
  stopMonkey();
  renderChapters(); // refresh stars
  showScreen("chapter-screen");
}
$("back-btn").onclick = goHome;
$("home-btn").onclick = goHome;

const MODES = ["test", "read", "listen", "journey", "slice", "snake", "monkey"];
MODES.forEach((m) => {
  $("mode-" + m).onclick = () => setMode(m);
});
function setMode(m) {
  mode = m;
  MODES.forEach((x) => $("mode-" + x).classList.toggle("selected", x === m));
}

$("play-again-btn").onclick = () => {
  if (stage === "learn") startLesson(currentChapter);
  else if (stage === "test") startChapter(currentChapter);
  else if (stage === "slice") startSlice(currentChapter);
  else if (stage === "snake") startSnake(currentChapter);
  else if (stage === "monkey") startMonkey(currentChapter);
  else startListen(currentChapter);
};
$("next-stage-btn").onclick = () => nextStageAction && nextStageAction();

$("slice-back-btn").onclick = goHome;
setupSliceGestures();

$("snake-back-btn").onclick = goHome;
setupSnakeControls();

$("monkey-back-btn").onclick = goHome;
setupMonkeyControls();
$("slice-random").onchange = () =>
  document.querySelectorAll(".slice-letter").forEach(placeLetter);

$("listen-back-btn").onclick = goHome;
$("listen-replay-btn").onclick = () => speak(wordQueue[wordIndex].word);

$("read-back-btn").onclick = goHome;
$("say-word-btn").onclick = () => speak(currentChapter.words[readIndex].word);
$("spell-word-btn").onclick = spellOut;
$("prev-word-btn").onclick = () => { readIndex--; showReadWord(); };
$("next-word-btn").onclick = () => {
  if (readIndex >= currentChapter.words.length - 1) finishLearn();
  else { readIndex++; showReadWord(); }
};

// Android/Chrome load voices asynchronously — warm the list up and refresh when ready
if ("speechSynthesis" in window) {
  speechSynthesis.getVoices();
  speechSynthesis.onvoiceschanged = () => speechSynthesis.getVoices();
}

loadSpellings();
