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
let mode = "test"; // "test", "read" or "listen"
let readIndex = 0;
let fillIndex = 0; // next slot to fill in Listen & Spell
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
    btn.innerHTML = `<span class="chap-icon">${chap.icon || "📖"}</span><span>${chap.title}</span>`;
    btn.onclick = () => {
      if (mode === "read") startReading(chap);
      else if (mode === "listen") startListen(chap);
      else startChapter(chap);
    };
    list.appendChild(btn);
  });
}

// ---------- Test flow ----------
function startChapter(chapter) {
  currentChapter = chapter;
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

// ---------- Reading practice ----------
function startReading(chapter) {
  currentChapter = chapter;
  readIndex = 0;
  showScreen("reading-screen");
  showReadWord();
}

function showReadWord() {
  const { word, hint } = currentChapter.words[readIndex];
  $("read-hint").textContent = hint || "❓";
  $("read-progress").textContent = `${readIndex + 1} / ${currentChapter.words.length}`;

  // One span per letter so we can highlight while spelling
  const wordEl = $("read-word");
  wordEl.innerHTML = "";
  [...word].forEach((ch) => {
    const span = document.createElement("span");
    span.textContent = ch;
    wordEl.appendChild(span);
  });

  $("prev-word-btn").disabled = readIndex === 0;
  $("next-word-btn").disabled = readIndex === currentChapter.words.length - 1;

  speak(word); // say the word as soon as it appears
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
function showResults() {
  const total = wordQueue.length;
  const pct = score / total;
  $("result-emoji").textContent = pct === 1 ? "🏆" : pct >= 0.5 ? "🎉" : "💪";
  $("result-title").textContent = pct === 1 ? "Perfect!" : pct >= 0.5 ? "Great Job!" : "Keep Practicing!";
  $("result-score").textContent = `You spelled ${score} out of ${total} words!`;
  $("result-stars").textContent = "⭐".repeat(Math.max(1, Math.round(pct * 5)));
  burstConfetti(40);
  showScreen("result-screen");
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
$("back-btn").onclick = () => showScreen("chapter-screen");
$("home-btn").onclick = () => showScreen("chapter-screen");
$("play-again-btn").onclick = () =>
  mode === "listen" ? startListen(currentChapter) : startChapter(currentChapter);

$("mode-test").onclick = () => setMode("test");
$("mode-read").onclick = () => setMode("read");
$("mode-listen").onclick = () => setMode("listen");
function setMode(m) {
  mode = m;
  $("mode-test").classList.toggle("selected", m === "test");
  $("mode-read").classList.toggle("selected", m === "read");
  $("mode-listen").classList.toggle("selected", m === "listen");
}

$("listen-back-btn").onclick = () => { speechSynthesis.cancel(); showScreen("chapter-screen"); };
$("listen-replay-btn").onclick = () => speak(wordQueue[wordIndex].word);

$("read-back-btn").onclick = () => { speechSynthesis.cancel(); showScreen("chapter-screen"); };
$("say-word-btn").onclick = () => speak(currentChapter.words[readIndex].word);
$("spell-word-btn").onclick = spellOut;
$("prev-word-btn").onclick = () => { readIndex--; showReadWord(); };
$("next-word-btn").onclick = () => { readIndex++; showReadWord(); };

// Android/Chrome load voices asynchronously — warm the list up and refresh when ready
if ("speechSynthesis" in window) {
  speechSynthesis.getVoices();
  speechSynthesis.onvoiceschanged = () => speechSynthesis.getVoices();
}

loadSpellings();
