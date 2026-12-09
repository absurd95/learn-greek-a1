const SOURCES = [
  ["words", "Слова", "λέξη", "./data/words.json"],
  ["verbs", "Глаголы", "ρήμα", "./data/verbs.json"],
  ["adverbs", "Наречия", "τώρα", "./data/adverbs.json"],
  ["phrases", "Фразы", "…", "./data/phrases.json"],
  ["professions", "Профессии", "⚒", "./data/professions.json"],
  ["nationalities", "Национальности", "◎", "./data/nationalities.json"],
  ["months", "Месяцы", "12", "./data/months.json"],
  ["weekdays", "Дни недели", "7", "./data/weekdays.json"],
  ["conjugations", "Спряжения", "εγώ", "./data/conjugations.json"],
  ["past-conjugations", "Прошедшее время · Аорист", "χτες", "./data/past-conjugations.json"],
  ["future-conjugations", "Будущее время", "θα", "./data/future-conjugations.json"]
];
const WORD_TOPICS = [
  ["all", "Все темы", "ΑΩ"], ["food", "Еда и напитки", "🍊"], ["home", "Дом и мебель", "⌂"],
  ["clothes", "Одежда", "◇"], ["education", "Учёба", "✎"], ["work", "Работа и профессии", "⚒"],
  ["people", "Люди", "◎"], ["city", "Город и покупки", "▦"], ["transport", "Транспорт и путешествия", "→"],
  ["time", "Время", "◷"], ["nature", "Природа и погода", "☀"], ["objects", "Предметы", "▣"], ["other", "Прочее", "…"]
];
const PARTS_OF_SPEECH = [["all", "Все"], ["noun", "Существительные"], ["adjective", "Прилагательные"], ["pronoun", "Местоимения"], ["numeral", "Числительные"], ["other", "Другое"]];
const state = { data: {}, collections: [], situations: [], verbSets: [], aliases: {}, deck: [], quizDeck: [], category: "new", wordTopic: null, selectedCollections: new Set(), selectedSituations: new Set(), situationType: "all", wordPartOfSpeech: "all", index: 0, revealed: false, listMode: false, listQuery: "", listSort: "el", expandedConjugations: new Set(), quizDirection: localStorage.getItem("greek-a1-quiz-direction") || "el-ru", quizMode: "el-ru", quizIndex: 0, quizAnswer: null, quizSpokenText: "", answered: false, session: null, quizScope: [] };
state.selectedCards = new Set(); state.selectingCards = false; state.quizCandidatePool = []; state.quizKind = "choice"; state.quizSelectedOnly = false;
const QUIZ_STORAGE = "greek-a1-active-quiz", SELF_QUIZ_STORAGE = "greek-a1-active-self-quiz";
function quizStorage() { return state.quizKind === "self" ? SELF_QUIZ_STORAGE : QUIZ_STORAGE; }
function resetCardSelection() { state.selectedCards.clear(); state.selectingCards = false; }
const IRREGULAR_VERBS = new Set(["conjugation-020", "conjugation-024", "conjugation-025", "conjugation-039", "conjugation-047", "conjugation-048", "conjugation-049", "conjugation-050", "conjugation-051"]);
const saved = JSON.parse(localStorage.getItem("greek-a1-progress") || "{}");
const progress = { favorites: saved.favorites || [], mistakes: saved.mistakes || [], learned: saved.learned || [], practice: saved.practice || {}, games: { articles: saved.games?.articles || {}, stress: saved.games?.stress || {} } };
const $ = (id) => document.getElementById(id);

function saveProgress() { localStorage.setItem("greek-a1-progress", JSON.stringify(progress)); }
const SAVED_SETS_STORAGE = "greek-a1-saved-sets";
function readSavedSets() {
  try {
    const rows = JSON.parse(localStorage.getItem(SAVED_SETS_STORAGE) || "[]");
    if (!Array.isArray(rows)) return [];
    return rows.filter(row => row && typeof row.id === "string" && typeof row.name === "string" &&
      Array.isArray(row.cardIds)).map(row => ({ ...row, cardIds: [...new Set(row.cardIds.filter(id => typeof id === "string"))] }));
  } catch { return []; }
}
function writeSavedSets(rows) {
  try {
    localStorage.setItem(SAVED_SETS_STORAGE, JSON.stringify(rows));
    renderDashboard();
    return true;
  } catch {
    $("saved-set-status").textContent = "Не удалось сохранить набор. Проверьте свободное место и доступ к хранилищу браузера.";
    return false;
  }
}
function savedSetCards(row) {
  const ids = new Set((row?.cardIds || []).map(id => {
    const seen = new Set();
    while (state.aliases[id] && !seen.has(id)) { seen.add(id); id = state.aliases[id]; }
    return id;
  }));
  return [...allCards(), ...questionFormCards(), ...quantityDrillCards(), ...similarDrillCards(), ...adverbDrillCards(), ...futureDrillCards()]
    .filter(card => ids.has(card.id));
}
function selectedSetIds() {
  return [...new Set(state.deck.filter(card => state.selectedCards.has(card.id))
    .flatMap(card => (card.members || [card]).map(member => member.id)))];
}
function saveSelectionSet(targetId = null) {
  const ids = selectedSetIds();
  if (!ids.length) { $("saved-set-status").textContent = "Сначала выберите карточки."; return; }
  const rows = readSavedSets();
  let row = rows.find(item => item.id === targetId);
  if (targetId && !row) { $("saved-set-status").textContent = "Выберите набор для добавления."; return; }
  if (!targetId) {
    const name = $("set-name").value.trim().slice(0, 80);
    if (!name) { $("saved-set-status").textContent = "Введите название набора."; return; }
    row = { id: "set-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 9), name, cardIds: [] };
    rows.push(row);
  }
  row.cardIds = [...new Set([...row.cardIds, ...ids])];
  if (!writeSavedSets(rows)) return;
  $("saved-set-status").textContent = "Сохранён набор «" + row.name + "». Карточек: " + row.cardIds.length;
  $("set-name").value = "";
  renderSelectionControls();
}
function renderSavedSets() {
  const rows = readSavedSets();
  $("saved-sets-list").innerHTML = rows.length ? rows.map(row => {
    const count = savedSetCards(row).length;
    return `<article class="saved-set-row"><label>Название набора<input maxlength="80" data-set-name="${escapeHTML(row.id)}" value="${escapeHTML(row.name)}"></label><p>${count} доступных карточек</p><div class="selection-toolbar"><button data-set-open="${escapeHTML(row.id)}" ${count ? "" : "disabled"}>Открыть и повторить</button><button data-set-rename="${escapeHTML(row.id)}">Переименовать</button><button data-set-delete="${escapeHTML(row.id)}">Удалить набор</button></div></article>`;
  }).join("") : '<p class="note">Сохранённых наборов пока нет.</p>';
  showScreen("saved-sets");
}
function openSavedSet(id) {
  state.savedSetId = id;
  const row = readSavedSets().find(item => item.id === id);
  if (!row) return;
  openCategory("saved-set");
  state.listMode = true;
  $("study-title").textContent = row.name;
  $("study-back-button").dataset.go = "saved-sets";
  renderCard();
}
function removeSavedSetSelection() {
  const rows = readSavedSets();
  const row = rows.find(item => item.id === state.savedSetId);
  if (!row) return;
  const removed = new Set(selectedSetIds());
  row.cardIds = row.cardIds.filter(id => !removed.has(savedSetCards({ cardIds: [id] })[0]?.id));
  if (!writeSavedSets(rows)) return;
  state.deck = savedSetCards(row);
  resetCardSelection();
  renderCard();
}
function migrateProgress() {
  const canonical = key => {
    // IDs can also occur inside form, game and board metric keys.
    const parts = String(key).split(":");
    return parts.map(part => {
      const seen = new Set();
      while (state.aliases[part] && !seen.has(part)) { seen.add(part); part = state.aliases[part]; }
      return part;
    }).join(":");
  };
  const merge = (left, right) => {
    if (!left) return right;
    const latest = (left.lastAt || "") >= (right.lastAt || "") ? left : right;
    return { ...latest, answers: (left.answers || 0) + (right.answers || 0), correct: (left.correct || 0) + (right.correct || 0) };
  };
  const mergedIds = new Set(Object.keys(state.aliases).map(id => canonical(id)));
  for (const key of ["favorites", "mistakes", "learned"]) progress[key] = [...new Set(progress[key].map(canonical))];
  for (const [id, metrics] of Object.entries(progress.practice)) {
    const target = canonical(id);
    if (target === id) continue;
    progress.practice[target] = merge(progress.practice[target], metrics);
    delete progress.practice[id];
  }
  // A retired mistake may have been superseded by a correct canonical result.
  // Keep legacy mistakes with no result and keep any unresolved wrong form.
  progress.mistakes = progress.mistakes.filter(id => {
    if (!mergedIds.has(id)) return true;
    const results = Object.entries(progress.practice).filter(([key]) => key === id || key.startsWith(`${id}:`)).map(([, value]) => value);
    return !results.length || !results.every(result => result.lastCorrect === true);
  });
  for (const metrics of Object.values(progress.games)) for (const [key, value] of Object.entries(metrics)) {
    const target = canonical(key);
    if (target !== key) { metrics[target] = merge(metrics[target], value); delete metrics[key]; }
  }
  // Preserve positions, answers and order even if two historical questions now
  // refer to the same canonical card. Re-running this transformation is safe.
  for (const storage of [QUIZ_STORAGE, SELF_QUIZ_STORAGE, "greek-a1-active-game"]) {
    let session; try { session = JSON.parse(localStorage.getItem(storage)); } catch { continue; }
    if (!session) continue;
    const mapKeys = value => Array.isArray(value) ? value.map(mapKeys) : value && typeof value === "object" ? Object.fromEntries(Object.entries(value).map(([key, item]) => [key, ["keys", "scopeKeys", "candidateKeys", "seen", "used", "selected", "key"].includes(key) ? mapKeys(item) : typeof item === "object" ? mapKeys(item) : item])) : typeof value === "string" ? canonical(value) : value;
    localStorage.setItem(storage, JSON.stringify(mapKeys(session)));
  }
  saveProgress();
}
function allCards() { return SOURCES.flatMap(([key, label]) => (state.data[key] || []).map(card => ({ ...card, ...(key === "past-conjugations" ? { group: card.tense === "imperfect" ? "Παρατατικός · имперфект" : "Αόριστος · аорист" } : {}), type: key, typeLabel: key === "past-conjugations" ? "Прошедшее время" : label }))); }
function questionFormCards() { return (state.data["question-forms"] || []).map(card => ({ ...card, type: "question-forms", typeLabel: "Вопросительные слова" })); }
function quantityDrillCards() { return (state.data["quantity-drills"] || []).map(card => ({ ...card, type: "quantity-drills", typeLabel: "Много и мало" })); }
const QUESTION_FAMILIES = [
  ["ποιος / ποια / ποιο", "кто? / какой?", "word-20261118034", [1,2,3,4,5,6,7]],
  ["ποιανού / ποιανής", "чей? / чья?", "word-2026103198", [8,9]],
  ["πόσος / πόση / πόσο", "сколько?", "word-20261202-posos", [16,17,18,19]]
];
function groupedQuestionCards() {
  const forms = questionFormCards(), used = new Set(), groups = [];
  for (const [greek, russian, wordId, numbers] of QUESTION_FAMILIES) {
    const members = numbers.map(n => forms.find(c => c.id === `question-form-${String(n).padStart(2, "0")}`)).filter(Boolean);
    if (!members.length) continue;
    members.forEach(c => used.add(c.id));
    groups.push({ ...members[0], greek, russian, wordId, members, note: members.map(c => `${c.greek} — ${c.russian}. ${c.examples[0].greek} — ${c.examples[0].russian}`).join("\n") });
  }
  return [...groups, ...forms.filter(c => !used.has(c.id))];
}
function similarDrillCards() { return (state.data["similar-drills"] || []).map(card => ({ ...card, type: "similar-drills", typeLabel: "Похожие слова" })); }
function adverbDrillCards() { return (state.data["adverb-drills"] || []).map(card => ({ ...card, type:"adverb-drills", typeLabel:"Наречия в контексте" })); }
function futureDrillCards() { return (state.data["future-drills"] || []).map(card => ({ ...card, type: "future-drills", typeLabel: "Выбор вида будущего" })); }
const FUTURE_MODES = [["future-drills", "Выбор вида"], ["future-continuous", "Продолженное"], ["future-simple", "Простое"]];
function futureAspect(category) { return category === "future-continuous" ? "continuous" : category === "future-simple" ? "simple" : null; }
function isCloze(type) { return ["quantity-drills", "similar-drills", "adverb-drills", "future-drills"].includes(type); }
const ADVERB_TOPICS = [
  ["all","Все"], ["time","Когда"], ["frequency","Как часто"], ["place","Где"], ["manner","Как"], ["degree","Насколько"]
];
let adverbTopic = "all";
function adverbTopicFor(card) {
  const name = normalizedSearch(card.greek);
  if (/^(ποσο|πολυ|λιγο|πιο|ακριβως|σχεδον$|περιπου|μονο|καθολου|τουλαχιστον|τοις εκατο)/u.test(name)) return "degree";
  if (/^(καθε μερα|καπου καπου|καμια φορα|μερικες φορες|παντα|πολλες φορες|ποτε δεν|ποτε ποτε|σπανια|συνηθως|συχνα|σχεδον παντα|συνεχεια|την τελευταια φορα|την προηγουμενη φορα|για πρωτη φορα)/u.test(name)) return "frequency";
  if (/^(μεσα|κοντα|εξω|εκει|πισω|απεναντι|κατω|μπροστα|μακρια|διπλα|αναμεσα|πανω|ευθεια|δεξια|αριστερα|γυρω απο|πουθενά|πουθενα|που$|καπου)/u.test(name)) return "place";
  if (/^(αμεσως|τοτε|μεχρι|αργοτερα|προσφατα|πριν|σημερα|χτες|την ανοιξη|ακομα|αργα|νωρις|μετα|οταν|ποτε|προπερσι|πρωι|υστερα|κατα τις|αυτ|την περασμενη|τον προηγουμενο|τον περασμενο|περσι|φετος|του χρονου|προχτες|αυριο|μεθαυριο|την προηγουμενη εβδομαδα|την κυριακη)/u.test(name)) return "time";
  return "manner";
}
function adverbPracticeCards(topic = adverbTopic) {
  const pool = adverbDrillCards();
  if (topic === "time" || topic === "place") return pool.filter(card => card.group === topic);
  if (topic === "degree") return quantityDrillCards();
  return [...pool, ...quantityDrillCards()];
}
function renderAdverbTopics() {
  const visible = state.category === "adverbs";
  $("adverb-topics").classList.toggle("hidden", !visible);
  if (!visible) return;
  $("adverb-topic-buttons").innerHTML = ADVERB_TOPICS.map(([id,label]) => `<button type="button" class="secondary" data-adverb-topic="${id}" aria-pressed="${id === adverbTopic}">${label}</button>`).join("");
  const topic = ["frequency","manner","all"].includes(adverbTopic) ? "all" : adverbTopic;
  const [title, examples] = {
    all:["Три набора по контексту","Πότε φεύγεις; — Когда уезжаешь? · πολλή δουλειά — много работы · πάνω από — над"],
    time:["Πότε / ποτέ / τότε","Πότε φεύγεις; — Когда уезжаешь? · Δεν πάω ποτέ. — Я никогда не хожу. · Τότε έμενα εκεί. — Тогда я жил там."],
    place:["Где? С каким предлогом?","πάνω στο τραπέζι — на столе · πάνω από το τραπέζι — над столом"],
    degree:["Много или очень?","πολύ ωραία — очень красиво · πολλή δουλειά — много работы"]
  }[topic];
  $("adverb-practice-title").textContent = title;
  $("adverb-practice-examples").textContent = examples;
  $("adverb-practice-start").textContent = topic === "all" ? "Смешанная практика · 5 заданий" : "Тренировать тему · 5 заданий";
}
function themedWordCards() { return allCards().filter(card => card.type === "words" || card.type === "professions"); }
function getWordTopicDeck(topic = "all", partOfSpeech = "all") {
  return themedWordCards().filter(card => card.partOfSpeech !== "numeral" && (topic === "all" || card.topic === topic) && (partOfSpeech === "all" || card.partOfSpeech === partOfSpeech));
}
function getSelectedWordDeck(partOfSpeech = "all") {
  const ids = state.selectedCollections;
  return themedWordCards().filter(card => card.partOfSpeech !== "numeral" && [...ids].some(id => card.collectionIds?.includes(id)) && (partOfSpeech === "all" || card.partOfSpeech === partOfSpeech));
}
function normalizedSearch(value) { return String(value).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("ru").trim(); }
function sortHead(card) { return card.greek.split(/\s*[/·]\s*/)[0].replace(/^(ο|η|το|οι|τα)\s+/iu, ""); }
function showScreen(id) { document.querySelectorAll(".screen").forEach(el => el.classList.toggle("active", el.id === id)); window.scrollTo({ top: 0, behavior: "smooth" }); }
function shuffle(items) { const copy = [...items]; for (let i = copy.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [copy[i], copy[j]] = [copy[j], copy[i]]; } return copy; }
function escapeHTML(value) { return String(value).replace(/[&<>"']/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" })[character]); }
function translationParts(value) {
  return String(value).toLocaleLowerCase("ru")
    .replace(/\([^)]*\)/g, "")
    .split(/\s*\/\s*|\s*;\s*|\s*,\s*/)
    .map(part => part.replace(/[.!?…]/g, "").trim())
    .filter(Boolean);
}
function translationsOverlap(left, right) {
  const leftParts = translationParts(left);
  const rightParts = translationParts(right);
  return leftParts.some(leftPart => rightParts.some(rightPart => leftPart === rightPart));
}
const CLOSE_MEANINGS = [
  new Set(["word-20261118018", "word-2026103130"]),
  new Set(["adverb-20261118002", "adverb-20261115008"]),
  new Set(["adverb-b47bd7fd69", "adverb-e566258347", "adverb-016463691a"]),
  new Set(["phrase-72af7a54a5", "phrase-01e34a099b", "phrase-5db46833f4", "phrase-9054cd06c7", "phrase-0563dec29b"]),
];
const verbNameIndexes = new WeakMap();
const WEIGHT_VERBS = new Set(["verb-2026111009", "verb-2026111010"]);
function linkedMeanings(left, right) {
  if (CLOSE_MEANINGS.some(group => group.has(left.id) && group.has(right.id))) return true;
  if (!["verbs", "conjugations", "past-conjugations"].includes(left.type) || !["verbs", "conjugations", "past-conjugations"].includes(right.type)) return false;
  const verbs = state.data.verbs || [];
  if (!verbNameIndexes.has(verbs)) verbNameIndexes.set(verbs, new Map(verbs.map(verb => [normalizedSearch(verb.greek), verb.id])));
  const byName = verbNameIndexes.get(verbs);
  const verbId = card => card.verbId || (card.type === "verbs" ? card.id : card.type === "conjugations" ? byName.get(normalizedSearch(card.greek)) : null);
  return WEIGHT_VERBS.has(verbId(left)) && WEIGHT_VERBS.has(verbId(right));
}

let activeUtterance = null;
let speechStartTimer = null;
let speechRequestId = 0;

function setSpeechStatus(message = "") {
  const status = $("speech-status");
  if (status) status.textContent = message;
}

function stopSpeaking() {
  speechRequestId += 1;
  if (speechStartTimer) window.clearTimeout(speechStartTimer);
  speechStartTimer = null;
  activeUtterance = null;
  if ("speechSynthesis" in window && (window.speechSynthesis.speaking || window.speechSynthesis.pending)) window.speechSynthesis.cancel();
  setSpeechStatus();
}

function speakGreek(text) {
  if (!("speechSynthesis" in window) || typeof SpeechSynthesisUtterance === "undefined") {
    setSpeechStatus("Озвучивание не поддерживается этим браузером");
    return;
  }
  const synth = window.speechSynthesis;
  const mustRestart = synth.speaking || synth.pending;
  stopSpeaking();
  const requestId = speechRequestId;
  setSpeechStatus("Готовлю озвучивание…");

  const start = () => {
    speechStartTimer = null;
    if (requestId !== speechRequestId) return;
    const utterance = new SpeechSynthesisUtterance(text);
    const greekVoice = synth.getVoices().find(voice => voice.lang.toLowerCase().startsWith("el"));
    utterance.lang = "el-GR";
    utterance.rate = .82;
    utterance.pitch = 1;
    if (greekVoice) utterance.voice = greekVoice;
    activeUtterance = utterance;
    utterance.onstart = () => setSpeechStatus("Произношу…");
    utterance.onend = () => {
      if (activeUtterance !== utterance) return;
      activeUtterance = null;
      setSpeechStatus();
    };
    utterance.onerror = event => {
      if (activeUtterance !== utterance) return;
      activeUtterance = null;
      if (event.error === "canceled" || event.error === "interrupted") { setSpeechStatus(); return; }
      setSpeechStatus(event.error === "not-allowed" ? "Нажмите ещё раз, чтобы разрешить озвучивание" : "Не удалось запустить озвучивание");
    };
    synth.resume();
    synth.speak(utterance);
  };

  // WebKit может молча отменить новый голос, если speak() вызвать сразу после cancel().
  if (mustRestart) speechStartTimer = window.setTimeout(start, 80);
  else start();
}

if ("speechSynthesis" in window) {
  window.speechSynthesis.getVoices();
  window.speechSynthesis.addEventListener?.("voiceschanged", () => window.speechSynthesis.getVoices(), { once: true });
  document.addEventListener("visibilitychange", () => { if (!document.hidden && activeUtterance) window.speechSynthesis.resume(); });
}

const AORIST_PATTERN_CATEGORY = "aorist-patterns";
const AORIST_PATTERN_IDS = ["aorist-a", "aorist-e", "aorist-ax", "aorist-ix"];
function isAoristRecall(category = state.category) { return category === "irregular-aorist" || category === AORIST_PATTERN_CATEGORY; }
function aoristPatternDeck(cards, ids = AORIST_PATTERN_IDS) {
  const verbs = new Set(state.verbSets.filter(set => ids.includes(set.id)).flatMap(set => set.verbIds));
  return cards.filter(card => card.type === "past-conjugations" && card.tense === "aorist" && verbs.has(card.verbId));
}
function renderAoristGrammar() {
  const cards = allCards(), groups = state.verbSets.filter(set => AORIST_PATTERN_IDS.includes(set.id));
  $("grammar-aorist-groups").innerHTML = groups.map(set => {
    const deck = aoristPatternDeck(cards, [set.id]);
    return `<div><b>${escapeHTML(set.title)}</b><ul>${set.verbIds.map(id => deck.find(card => card.verbId === id)).filter(Boolean).map(card => `<li>${escapeHTML(card.greek)} → <strong>${escapeHTML(card.forms[FIRST_PERSON])}</strong> — ${escapeHTML(card.russian)}</li>`).join("")}</ul></div>`;
  }).join("");
}
function isConjugationCategory(category = state.category) { return Boolean(futureAspect(category)) || category === "conjugations" || category === "past-conjugations" || category === "passive-a2-forms" || category === "irregular-present" || category === "irregular-past"; }
function verbSetDeck(forms = false) {
  const set = state.verbSets.find(item => item.id === "passive-a2");
  const verbs = (state.data.verbs || []).filter(card => set?.verbIds.includes(card.id));
  const names = new Set(verbs.map(card => normalizedSearch(card.greek)));
  return allCards().filter(card => forms ? card.type === "conjugations" && names.has(normalizedSearch(card.greek)) : card.type === "verbs" && set?.verbIds.includes(card.id));
}
function irregularNote(card) {
  const set = state.verbSets.find(item => item.id === "irregular");
  let id = card.verbId || (card.type === "verbs" ? card.id : null);
  if (!id && card.type === "conjugations") id = (state.data.verbs || []).find(verb => normalizedSearch(verb.greek) === normalizedSearch(card.greek))?.id;
  const details = set?.notes?.[id];
  return details ? `Особая модель настоящего: ${details.irregularPresent ? "да" : "нет"}; неправильный аорист: ${details.irregularPast ? "да" : "нет"}. ${details.note || ""}`.trim() : "";
}
function getDeck(category) {
  if (category === "passive-a2" || category === "passive-a2-forms") return verbSetDeck(category.endsWith("-forms"));
  const all = allCards();
  if (category === "future-drills") return futureDrillCards();
  if (futureAspect(category)) return all.filter(card => card.type === "future-conjugations" && card.aspect === futureAspect(category));
  if (category === "saved-set") return savedSetCards(readSavedSets().find(row => row.id === state.savedSetId));
  if (category === "question-forms") return groupedQuestionCards();
  if (category === "similar-drills") return similarDrillCards();
  if (category === "adverb-drills") return adverbDrillCards();
  if (category === "quantity-drills") return quantityDrillCards();
  if (category === AORIST_PATTERN_CATEGORY) return aoristPatternDeck(all);
  if (["irregular", "irregular-present", "irregular-past", "irregular-aorist"].includes(category)) {
    const ids = new Set(state.verbSets.find(item => item.id === "irregular")?.verbIds || []);
    const verbs = all.filter(card => card.type === "verbs" && ids.has(card.id));
    if (category === "irregular") return verbs;
    if (category === "irregular-past" || category === "irregular-aorist") return all.filter(card => card.type === "past-conjugations" && ids.has(card.verbId));
    const names = new Set(verbs.map(card => normalizedSearch(card.greek)));
    return all.filter(card => card.type === "conjugations" && names.has(normalizedSearch(card.greek)));
  }
  if (category === "important-phrases") return all.filter(card => card.type === "phrases" && card.important === true);
  if (category === "numerals") return all.filter(card => card.type === "words" && card.partOfSpeech === "numeral");
  if (category === "words") return all.filter(card => card.type === "words" && card.partOfSpeech !== "numeral");
  if (category === "all") return all.filter(card => card.partOfSpeech !== "numeral");
  if (category === "dictionary") {
    const groups = new Map(groupedQuestionCards().filter(c => c.wordId).map(c => [c.wordId, c]));
    return all.filter(c => (c.type === "words" && c.partOfSpeech !== "numeral") || c.type === "verbs").map(c => groups.has(c.id) ? { ...c, note: [c.note, groups.get(c.id).note].filter(Boolean).join("\n") } : c);
  }
  if (category === "new") return all.filter(card => card.new && card.partOfSpeech !== "numeral");
  if (category === "favorites") return [...all, ...questionFormCards(), ...quantityDrillCards(), ...similarDrillCards(), ...adverbDrillCards(), ...futureDrillCards()].filter(card => progress.favorites.includes(card.id));
  if (category === "mistakes") return [...all, ...questionFormCards(), ...quantityDrillCards(), ...similarDrillCards(), ...adverbDrillCards(), ...futureDrillCards()].filter(card => progress.mistakes.includes(card.id));
  return all.filter(card => card.type === category);
}

function renderDashboard() {
  if (!$("grammar-aorist-groups").innerHTML && state.verbSets.some(set => AORIST_PATTERN_IDS.includes(set.id))) renderAoristGrammar();
  const all = allCards();
  const learnedCount = all.filter(card => progress.learned.includes(card.id)).length;
  $("progress-copy").textContent = `${learnedCount} из ${all.length} карточек уже просмотрено`;
  $("progress-bar").style.width = `${all.length ? learnedCount / all.length * 100 : 0}%`;
  const sections = [
    ["daily-review", "Повторить сегодня", "↻", "До 10 заданий"],
    ["new", "Новые", "＋", getDeck("new").length],
    ["dictionary", "Словарь", "Α↔Я", getDeck("dictionary").length],
    ["saved-sets", "Мои наборы", "✓", readSavedSets().length],
    ["passive-a2", "Глаголы на -μαι · A2", "-μαι", getDeck("passive-a2").length],
    ["irregular", "Неправильные глаголы", "ρήμα", getDeck("irregular").length],
    [AORIST_PATTERN_CATEGORY, "Аорист: -ασα / -εσα / -αξα / -ηξα", "-ξα", getDeck(AORIST_PATTERN_CATEGORY).length],
    ["important-phrases", "Важные выражения", "✦", getDeck("important-phrases").length],
    ["question-forms", "Вопросительные слова", "ποιος;", getDeck("question-forms").length],
    ["quantity-drills", "Много и мало · πολύ / πολλά", "πολύ", getDeck("quantity-drills").length],
    ["similar-drills", "Похожие слова", "ουρά", getDeck("similar-drills").length],
    ...SOURCES.filter(([key]) => key !== "future-conjugations").map(([key, label, symbol]) => [key, label, symbol, key === "words" ? themedWordCards().filter(card => card.partOfSpeech !== "numeral").length : getDeck(key).length]),
    ["future-drills", "Будущее время", "θα", "Выбор вида и спряжения"],
    ["numerals", "Числительные", "123", getDeck("numerals").length],
    ["game-articles", "Артикли и род", "ο η το", "2 режима"],
    ["game-stress", "Ударение", "ά", "игра"],
    ["grammar", "Грамматика", "§", "19 тем"]
  ];
  $("category-grid").innerHTML = sections.map(([key, label, symbol, count]) => `<button class="category" data-category="${key}"><span class="symbol">${symbol}</span><strong>${label}</strong><small>${typeof count === "number" ? `${count} карточек` : count}</small></button>`).join("");
  $("resume-quiz").classList.toggle("hidden", !localStorage.getItem("greek-a1-active-quiz"));
  $("resume-self-quiz").classList.toggle("hidden", !localStorage.getItem(SELF_QUIZ_STORAGE));
  $("resume-game").classList.toggle("hidden", !localStorage.getItem("greek-a1-active-game"));
}

function renderWordTopics() {
  const query = normalizedSearch($("collection-search").value);
  $("word-topic-grid").innerHTML = WORD_TOPICS.map(([key, label, symbol]) => {
    const children = state.collections.filter(item => key === "all" ? false : item.parent === key);
    const shown = children.filter(item => themedWordCards().some(card => card.partOfSpeech !== "numeral" && card.collectionIds?.includes(item.id)) &&
      (!query || normalizedSearch(`${item.title} ${label}`).includes(query)));
    if (query && !shown.length) return "";
    const count = getWordTopicDeck(key).length;
    return `<section class="topic-group"><button class="category topic-card" data-word-topic="${key}"><span class="symbol">${symbol}</span><strong>${label}</strong><small>${count} карточек</small></button>${shown.map(item => {
      const size = themedWordCards().filter(card => card.partOfSpeech !== "numeral" && card.collectionIds?.includes(item.id)).length;
      return `<button class="collection-choice" type="button" data-collection="${item.id}" aria-pressed="${state.selectedCollections.has(item.id)}">${escapeHTML(item.title)} <small>${size}</small></button>`;
    }).join("")}</section>`;
  }).join("");
  const selected = getSelectedWordDeck().length;
  $("collection-selection-summary").textContent = state.selectedCollections.size ? `Выбрано подборок: ${state.selectedCollections.size} · ${selected} уникальных карточек` : "Можно выбрать несколько подборок";
  $("open-selected-collections").classList.toggle("hidden", !state.selectedCollections.size);
  showScreen("word-topics");
}

function renderPartOfSpeechFilter() {
  const available = new Set((state.selectedCollections.size ? getSelectedWordDeck() : getWordTopicDeck(state.wordTopic)).map(card => card.partOfSpeech));
  $("word-pos-filter").innerHTML = PARTS_OF_SPEECH.filter(([key]) => key === "all" || available.has(key)).map(([key, label]) => `<button type="button" data-word-pos="${key}" aria-pressed="${state.wordPartOfSpeech === key}">${label}</button>`).join("");
}

function openWordTopic(topic) {
  stopSpeaking();
  state.selectedCollections = new Set(state.collections.filter(item => item.parent === topic || topic === "all").map(item => item.id));
  openSelectedCollections(topic === "all" ? "Все темы" : WORD_TOPICS.find(([key]) => key === topic)?.[1]);
}
function openSelectedCollections(label = "Выбранные подборки") {
  resetCardSelection();
  state.category = "words"; state.wordTopic = "all"; state.wordPartOfSpeech = "all"; state.deck = getSelectedWordDeck(); state.index = 0; state.revealed = false; state.listMode = false; state.listQuery = "";
  $("study-title").textContent = label; $("study-kicker").textContent = "Слова по теме"; $("study-back-button").dataset.go = "word-topics";
  $("word-pos-filter").classList.remove("hidden"); $("situation-type-filter").classList.add("hidden"); renderPartOfSpeechFilter(); $("word-list-search").value = ""; showScreen("study"); renderCard();
}

function situationDeck() {
  const selected = state.situations.filter(item => state.selectedSituations.has(item.id));
  const ids = new Set(selected.flatMap(item => item.cardIds));
  const collections = new Set(selected.flatMap(item => item.collectionIds || []));
  return allCards().filter(card => (ids.has(card.id) || (card.collectionIds || []).some(id => collections.has(id))) &&
    (state.situationType === "all" || card.type === state.situationType));
}
function renderSituations() {
  $("situations-grid").innerHTML = state.situations.map(item => {
    const count = new Set([...item.cardIds, ...allCards().filter(card => (card.collectionIds || []).some(id => (item.collectionIds || []).includes(id))).map(card => card.id)]).size;
    return `<button class="collection-choice" type="button" data-situation="${item.id}" aria-pressed="${state.selectedSituations.has(item.id)}"><strong>${escapeHTML(item.title)}</strong><small>${count} карточек</small></button>`;
  }).join("");
  $("situations-summary").textContent = state.selectedSituations.size ? `${state.selectedSituations.size} ситуаций · ${situationDeck().length} уникальных карточек` : "Выберите занятие";
  $("open-selected-situations").classList.toggle("hidden", !state.selectedSituations.size);
  showScreen("situations");
}
function openSelectedSituations() {
  resetCardSelection();
  state.category = "situations"; state.wordTopic = null; state.situationType = "all"; state.deck = situationDeck(); state.index = 0; state.revealed = false; state.listMode = false; state.listQuery = "";
  $("word-list-search").value = "";
  $("study-title").textContent = state.selectedSituations.size === 1 ? state.situations.find(item => state.selectedSituations.has(item.id)).title : "Выбранные ситуации";
  $("study-kicker").textContent = "Ситуационное занятие"; $("study-back-button").dataset.go = "situations";
  $("word-pos-filter").classList.add("hidden"); $("situation-type-filter").classList.remove("hidden");
  renderSituationFilter(); showScreen("study"); renderCard();
}
function renderSituationFilter() {
  const types = [["all","Все"],["words","Слова"],["verbs","Глаголы"],["adverbs","Наречия"],["phrases","Фразы"],["professions","Профессии"]];
  $("situation-type-filter").innerHTML = types.filter(([key]) => key === "all" || situationDeckForAll().some(card => card.type === key)).map(([key,label]) => `<button type="button" data-situation-type="${key}" aria-pressed="${state.situationType === key}">${label}</button>`).join("");
}
function situationDeckForAll() { const prior = state.situationType; state.situationType = "all"; const cards = situationDeck(); state.situationType = prior; return cards; }

function openCategory(category) {
  if (category === "adverbs") adverbTopic = "all";
  if (category === "daily-review") { openDailyReview(); return; }
  stopSpeaking();
  resetCardSelection();
  state.category = category; state.wordTopic = null; state.selectedCollections.clear(); state.wordPartOfSpeech = "all"; state.deck = getDeck(category); state.index = 0; state.revealed = false; state.listMode = category === "dictionary"; state.listQuery = ""; state.expandedConjugations.clear();
  const title = { "saved-set": "Мой набор", "question-forms": "Вопросительные слова", [AORIST_PATTERN_CATEGORY]: "Аорист: -ασα / -εσα / -αξα / -ηξα", new: "Новые", all: "Все слова", dictionary: "Словарь", favorites: "Избранное", mistakes: "Ошибки", words: "Слова", numerals: "Числительные", verbs: "Глаголы", adverbs: "Наречия", phrases: "Фразы", "important-phrases": "Важные выражения", professions: "Профессии", nationalities: "Национальности", months: "Месяцы", weekdays: "Дни недели", conjugations: "Спряжения", "passive-a2": "Глаголы на -μαι · A2", "passive-a2-forms": "Глаголы на -μαι · A2" }[category];
  $("study-title").textContent  = category === "similar-drills" ? "Похожие слова" : category === "quantity-drills" ? "Много и мало · πολύ / πολλά" : title || (category === "past-conjugations" ? "Прошедшее время · Аорист" : "Неправильные глаголы"); $("study-kicker").textContent = isConjugationCategory(category) ? "Таблицы форм" : category === "dictionary" ? "Быстрый поиск" : "Карточки";
  $("study-back-button").dataset.go = "dashboard"; $("word-pos-filter").classList.add("hidden"); $("situation-type-filter").classList.add("hidden");
  $("word-list-search").value = ""; showScreen("study"); renderCard();
}

function renderCard() {
  renderAdverbTopics();
  const passiveSet = state.category === "passive-a2" || state.category === "passive-a2-forms";
  const irregularSet = ["irregular", "irregular-present", "irregular-past", "irregular-aorist"].includes(state.category);
  const futureMode = FUTURE_MODES.find(([id]) => id === state.category);
  if (futureMode) $("study-title").textContent = `Будущее время · ${futureMode[1]}`;
  $("verb-set-mode").classList.toggle("hidden", !passiveSet && !irregularSet);
  $("verb-set-mode").setAttribute("aria-label", irregularSet ? "Режим неправильных глаголов" : "Режим глаголов на -μαι");
  $("verb-set-description").classList.toggle("hidden", !passiveSet && !irregularSet);
  $("verb-set-mode").innerHTML = (irregularSet ? [["irregular", "Значения"], ["irregular-present", "Настоящее"], ["irregular-past", "Прошедшее"], ["irregular-aorist", "Вспомнить аорист"]] : [["passive-a2", "Значения"], ["passive-a2-forms", "Спряжения"]]).map(([id, label]) => `<button type="button" data-category="${id}" aria-pressed="${state.category === id}">${label}</button>`).join("");
  $("verb-set-description").textContent = (passiveSet || irregularSet) ? state.verbSets.find(item => item.id === (irregularSet ? "irregular" : "passive-a2"))?.description || "" : "";
  if (futureMode) {
    $("verb-set-mode").classList.remove("hidden");
    $("verb-set-mode").setAttribute("aria-label", "Режим будущего времени");
    $("verb-set-mode").innerHTML = FUTURE_MODES.map(([id, label]) => `<button type="button" data-category="${id}" aria-pressed="${state.category === id}">${label}</button>`).join("");
  }
  $("verb-set-mode").querySelectorAll("button").forEach(button => button.setAttribute("aria-pressed", String(button.dataset.category === state.category)));
  const card = state.deck[state.index];
  const viewed = state.deck.filter(item => progress.learned.includes(item.id)).length;
  const practiced = state.deck.filter(item => progress.practice[item.id]?.answers || Object.keys(item.forms || {}).some(pronoun => progress.practice[`${item.id}:${pronoun}`]?.answers)).length;
  $("study-progress").textContent = `${viewed} просмотрено · ${practiced} тренировались · ${state.deck.length} всего`;
  $("study-list-quiz").classList.toggle("hidden", !state.listMode || !card);
  $("empty-state").classList.toggle("hidden", Boolean(card));
  $("word-list-panel").classList.toggle("hidden", !state.listMode || !card);
  $("flashcard").classList.toggle("hidden", !card || state.listMode); $("study-actions").classList.toggle("hidden", !card || state.listMode);
  $("list-toggle").textContent = state.listMode ? "Карточки" : "Показать все";
  $("list-toggle").setAttribute("aria-pressed", String(state.listMode));
  if (!card) return;
  if (state.listMode) { renderWordList(); return; }
  $("card-counter").textContent = `${state.index + 1} / ${state.deck.length}`;
  $("card-kind").textContent = card.group ? `${card.typeLabel} · ${card.group}` : card.typeLabel; $("card-front").textContent = card.greek; $("card-back").textContent = card.russian;
  $("card-back").classList.toggle("hidden", !state.revealed); $("card-hint").classList.toggle("hidden", state.revealed);
  const past = card.type === "verbs" ? (state.data["past-conjugations"] || []).find(item => item.verbId === card.id) : null;
  const pastExample = past?.formExamples?.["εγώ"]?.[0] || past?.formExamples?.["αυτός / αυτή / αυτό"]?.[0];
  const pastLabel = past ? `${past.tense === "imperfect" ? "Имперфект" : "Аорист"}: ${past.forms?.["εγώ"] || past.forms?.["αυτός / αυτή / αυτό"] || ""}${pastExample ? ` — ${pastExample.greek} · ${pastExample.russian}` : ""}` : "";
  $("card-note").textContent = [card.note, irregularSet ? irregularNote(card) : "", pastLabel].filter(Boolean).join("\n"); $("card-note").classList.toggle("hidden", !state.revealed || !$("card-note").textContent);
  $("favorite-button").textContent = progress.favorites.includes(card.id) ? "★" : "☆";
  const table = $("conjugation-table");
  table.innerHTML = card.forms ? Object.entries(card.forms).map(([pronoun, form], index) => `<div class="conjugation-row"><span>${pronoun}</span><strong>${form}</strong><button class="speak-form" type="button" data-form-index="${index}" aria-label="Произнести ${form}" title="Произнести ${form}">🔊</button></div>`).join("") : "";
  table.classList.toggle("hidden", !state.revealed || !card.forms);
}

function visibleWordList() {
  const query = normalizedSearch(state.listQuery);
  const sorted = [...state.deck].sort((left, right) => state.listSort === "ru" ? left.russian.localeCompare(right.russian, "ru") : sortHead(left).localeCompare(sortHead(right), "el", { sensitivity: "base" }));
  const visible = sorted.filter(card => {
    if (!query) return true;
    const conjugation = card.type === "verbs" ? state.data.conjugations?.find(item => normalizedSearch(item.greek) === normalizedSearch(card.greek)) : null;
    const past = card.type === "verbs" ? (state.data["past-conjugations"] || []).find(item => item.verbId === card.id) : null;
    return normalizedSearch(`${card.greek} ${card.russian} ${card.typeLabel} ${card.note || ""} ${Object.values(card.forms || conjugation?.forms || {}).join(" ")} ${Object.values(past?.forms || {}).join(" ")}`).includes(query);
  });
  return { query, sorted, visible };
}
function renderWordList() {
  const { query, sorted, visible } = visibleWordList();
  renderSelectionControls();
  const itemLabel = isConjugationCategory() ? "глаголов" : "карточек";
  $("word-list-summary").textContent = query ? `Найдено: ${visible.length} из ${sorted.length}` : `${sorted.length} ${itemLabel} · по ${state.listSort === "ru" ? "русскому переводу" : "греческому алфавиту"}`;
  $("word-list-empty").classList.toggle("hidden", visible.length > 0);
  $("word-list").innerHTML = visible.map(card => {
    const favorite = progress.favorites.includes(card.id);
    const select = state.selectingCards ? `<label class="card-selection"><input type="checkbox" data-select-card="${escapeHTML(card.id)}" ${state.selectedCards.has(card.id) ? "checked" : ""} aria-label="Выбрать ${escapeHTML(card.greek)}"><span>В тест</span></label>` : "";
    const label = card.group ? `${card.typeLabel} · ${card.group}` : card.typeLabel;
    if (isConjugationCategory()) {
      const expanded = state.expandedConjugations.has(card.id);
      const special = IRREGULAR_VERBS.has(card.id) || state.category === "passive-a2-forms" && /Особая модель|Особые формы/.test(card.note || "");
      const forms = Object.entries(card.forms || {}).map(([pronoun, form], index) => {
        const russian = card.russianForms?.[pronoun] || "";
        return `<div class="conjugation-list-form"><span>${escapeHTML(pronoun)}</span><strong>${escapeHTML(form)}</strong><small>${escapeHTML(russian)}</small><button class="speak-form" type="button" data-list-form-card="${escapeHTML(card.id)}" data-list-form-index="${index}" aria-label="Произнести ${escapeHTML(form)}">🔊</button></div>`;
      }).join("");
      return `<article class="word-list-row conjugation-list-item${expanded ? " expanded" : ""}">${select}<button class="conjugation-list-toggle" type="button" data-conjugation-toggle="${escapeHTML(card.id)}" aria-expanded="${expanded}"><span class="word-list-copy"><span class="word-list-greek"><strong>${escapeHTML(card.greek)}</strong><span>${escapeHTML(card.group || "")}</span>${special ? '<span class="irregular-badge">особый</span>' : ""}</span><span class="conjugation-list-translation">${escapeHTML(card.russian)}</span></span><span class="conjugation-chevron" aria-hidden="true">⌄</span></button><div class="conjugation-list-forms"${expanded ? "" : " hidden"}>${card.note ? `<p class="word-list-note">${escapeHTML(card.note)}</p>` : ""}${state.category.startsWith("irregular") && irregularNote(card) ? `<p class="word-list-note">${escapeHTML(irregularNote(card))}</p>` : ""}${forms}<button class="word-list-favorite" type="button" data-list-favorite="${escapeHTML(card.id)}" aria-label="${favorite ? "Убрать из избранного" : "Добавить в избранное"}">${favorite ? "★" : "☆"}</button></div></article>`;
    }
    const past = card.type === "verbs" ? (state.data["past-conjugations"] || []).find(item => item.verbId === card.id) : null;
    const example = past?.formExamples?.["εγώ"]?.[0] || past?.formExamples?.["αυτός / αυτή / αυτό"]?.[0];
    const pastText = [state.category === "irregular" ? irregularNote(card) : "", past ? `${past.tense === "imperfect" ? "Имперфект" : "Аорист"}: ${past.forms?.["εγώ"] || past.forms?.["αυτός / αυτή / αυτό"] || ""}${example ? ` — ${example.greek} · ${example.russian}` : ""}` : ""].filter(Boolean).join(" · ");
    return `<article class="word-list-row">${select}<div class="word-list-copy"><div class="word-list-greek"><strong>${escapeHTML(card.greek)}</strong><span>${escapeHTML(label)}</span></div><p>${escapeHTML(card.russian)}</p>${card.note ? `<small class="word-list-note">${escapeHTML(card.note)}</small>` : ""}${pastText ? `<small class="word-list-note">${escapeHTML(pastText)}</small>` : ""}</div><div class="word-list-actions"><button class="word-list-speak" type="button" data-list-speak="${escapeHTML(card.id)}" aria-label="Произнести ${escapeHTML(card.greek)}">🔊</button><button class="word-list-favorite" type="button" data-list-favorite="${escapeHTML(card.id)}" aria-label="${favorite ? "Убрать из избранного" : "Добавить в избранное"}">${favorite ? "★" : "☆"}</button></div></article>`;
  }).join("");
}
function renderSelectionControls() {
  $("selection-toggle").setAttribute("aria-pressed", String(state.selectingCards));
  for (const id of ["selection-all", "selection-clear", "selection-quiz"]) $(id).classList.toggle("hidden", !state.selectingCards);
  $("selection-quiz").disabled = !state.selectedCards.size;
  $("selection-summary").textContent = state.selectingCards ? `Выбрано: ${state.selectedCards.size}` : "";
  const rows = readSavedSets(), target = $("set-target").value;
  $("set-target").innerHTML = rows.map(row => `<option value="${escapeHTML(row.id)}">${escapeHTML(row.name)}</option>`).join("");
  if (rows.some(row => row.id === target)) $("set-target").value = target;
  for (const id of ["set-name-label", "selection-save-set"]) $(id).classList.toggle("hidden", !state.selectingCards);
  for (const id of ["set-target-label", "selection-add-set"]) $(id).classList.toggle("hidden", !state.selectingCards || !rows.length);
  $("selection-remove-set").classList.toggle("hidden", !state.selectingCards || state.category !== "saved-set");
  for (const id of ["selection-save-set", "selection-add-set", "selection-remove-set"]) $(id).disabled = !state.selectedCards.size;
}

function toggleFavorite(id) {
  progress.favorites = progress.favorites.includes(id) ? progress.favorites.filter(item => item !== id) : [...progress.favorites, id];
  saveProgress();
  if (state.category === "favorites") state.deck = getDeck("favorites");
  renderCard(); renderDashboard();
}

function move(step) { if (!state.deck.length) return; stopSpeaking(); state.index = (state.index + step + state.deck.length) % state.deck.length; state.revealed = false; renderCard(); }
function reveal() {
  const card = state.deck[state.index]; if (!card) return;
  state.revealed = true;
  if (!progress.learned.includes(card.id)) progress.learned.push(card.id);
  saveProgress(); renderCard(); renderDashboard();
}

function quizKey(item) { return item.patternRecall ? `${item.card.id}:pattern-recall` : item.pronoun ? `${item.card.id}:${item.pronoun}` : item.card.id; }
function quizItems(cards, category = state.category) {
  return cards.flatMap(card => {
    if (isConjugationCategory(category) || category === "saved-set" && card.forms) {
      return Object.entries(card.forms || {}).map(([pronoun, form]) =>
        ({ card, pronoun, form, russian: card.russianForms?.[pronoun] })).filter(item => item.russian);
    }
    return (card.members || [card]).map(card => ({ card }));
  });
}
const FIRST_PERSON = "εγώ", IMPERSONAL = "αυτός / αυτή / αυτό";
function firstPersonOrImpersonal(card) {
  return card.forms?.[FIRST_PERSON] ? FIRST_PERSON : Object.keys(card.forms || {}).length === 1 && card.forms[IMPERSONAL] ? IMPERSONAL : null;
}
function presentHint(card) {
  const verb = (state.data.verbs || []).find(verb => verb.id === card.verbId);
  const present = (state.data.conjugations || []).find(table => normalizedSearch(table.greek) === normalizedSearch(verb?.greek || card.greek));
  return present?.forms?.[firstPersonOrImpersonal(present)] || verb?.greek || "";
}
function quizMaterialCards(cards) {
  if (state.category === "saved-set") return cards;
  if (state.category === "numerals") return cards.filter(card => card.type === "words" && card.partOfSpeech === "numeral");
  if (state.category === "situations") return cards.filter(card => ["words", "professions", "verbs", "adverbs"].includes(card.type));
  return cards.filter(card => !(card.type === "words" && card.partOfSpeech === "numeral"));
}
function sameQuizKind(left, right) { return left.card.type === right.card.type && (left.card.type !== "words" && left.card.type !== "professions" || left.card.partOfSpeech === right.card.partOfSpeech && (left.card.partOfSpeech !== "numeral" || left.card.numeralKind === right.card.numeralKind)); }
function quizCandidates(item, pool, direction) {
  const label = candidate => candidate.pronoun ? (direction === "ru-el" ? candidate.form : candidate.russian) : candidate.card[direction === "ru-el" ? "greek" : "russian"];
  const own = normalizedSearch(label(item));
  const seen = new Set([own]);
  return shuffle(pool.filter(candidate => {
    if (quizKey(candidate) === quizKey(item) || !sameQuizKind(item, candidate) || translationsOverlap(item.card.russian, candidate.card.russian) || linkedMeanings(item.card, candidate.card)) return false;
    const value = normalizedSearch(label(candidate));
    if (!value || seen.has(value)) return false;
    seen.add(value); return true;
  }));
}
function quizDirectionAt(index) { return state.quizMode === "mixed" ? (index % 2 ? "ru-el" : "el-ru") : state.quizMode; }
function quizDirectionStorage(kind) { return kind === "self" ? "greek-a1-self-quiz-direction" : "greek-a1-quiz-direction"; }
function savedQuizDirection(kind) { const mode = localStorage.getItem(quizDirectionStorage(kind)); return ["el-ru", "ru-el", "mixed"].includes(mode) ? mode : "el-ru"; }
function eligibleQuizItems(pool, candidates = pool) { return pool.filter(item => isCloze(item.card.type) ? item.card.choices?.length >= 2 : quizCandidates(item, candidates, "el-ru").length && quizCandidates(item, candidates, "ru-el").length); }
function openQuizSetup(selectedOnly = false) {
  const patterns = $("quiz-aorist-patterns");
  const patternMode = state.category === AORIST_PATTERN_CATEGORY;
  patterns.classList.toggle("hidden", !patternMode);
  patterns.querySelectorAll("input").forEach(input => { input.checked = true; });
  if (patternMode) $("quiz-limit").value = "10";
  stopSpeaking(); state.quizSelectedOnly = selectedOnly; state.quizKind = isAoristRecall() || state.category === "saved-set" ? "self" : "choice"; $("quiz-kind").value = state.quizKind;
  if (isCloze(state.category)) $("quiz-kind").value = state.quizKind = "choice";
  $("quiz-mode").value = isAoristRecall() ? "el-ru" : savedQuizDirection(state.quizKind);
  $("quiz-past-forms").value = "first";
  updateQuizSetup();
  showScreen("quiz-setup");
}
function updateQuizSetup() {
  const self = $("quiz-kind").value === "self";
  const daily = state.category === "daily-review";
  const write = $("quiz-kind").value === "write";
  const past = state.category === "past-conjugations";
  const firstOnly = past && $("quiz-past-forms").value === "first";
  $("quiz-past-forms-setting").classList.toggle("hidden", !past);
  const material = (isConjugationCategory() || isAoristRecall() || state.category === "saved-set" ? state.deck : state.deck.filter(card => !["past-conjugations", "future-conjugations"].includes(card.type))).filter(card => !card.exampleOnly &&
    (card.partOfSpeech !== "numeral" || ["numerals", "situations", "saved-set"].includes(state.category)) &&
    (!firstOnly || card.tense === "aorist"));
  const patternMode = state.category === AORIST_PATTERN_CATEGORY;
  const patternIds = patternMode ? Array.from($("quiz-aorist-patterns").querySelectorAll("input:checked"), input => input.value) : [];
  state.quizCandidatePool = patternMode ? aoristPatternDeck(material, patternIds).map(card => ({ card, patternRecall: true })) : quizItems(self ? material : quizMaterialCards(material));
  if (daily) state.quizCandidatePool = dailyItems();
  $("quiz-write-option").hidden = isAoristRecall() || isCloze(state.category);
  if (firstOnly) state.quizCandidatePool = state.quizCandidatePool.filter(item => item.pronoun === firstPersonOrImpersonal(item.card));
  state.quizScope = state.quizSelectedOnly ? state.quizCandidatePool.filter(item => state.selectedCards.has(item.card.id) || state.deck.some(card => state.selectedCards.has(card.id) && card.members?.some(member => member.id === item.card.id))) : state.quizCandidatePool;
  $("quiz-direction-setting").classList.toggle("hidden", write || isAoristRecall() || isCloze(state.category));
  $("quiz-pool-setting").classList.toggle("hidden", daily);
  $("quiz-kind").disabled = isAoristRecall() || isCloze(state.category);
  const eligible = self || write ? state.quizScope.length : eligibleQuizItems(state.quizScope, state.quizCandidatePool).length;
  $("quiz-setup-summary").textContent = `${state.quizSelectedOnly ? "Выбранные карточки. " : ""}${eligible} доступных вопросов из ${state.quizScope.length}${self ? "; самооценка: перевод показывается после ответа." : `; ${state.quizScope.length - eligible} исключено: нет однозначно неверного варианта в разделе.`} Поиск в списке на тест не влияет.`;
}
// Daily review keeps recognition and production apart; older progress stays intact.
function dailyMetricKey(item, direction) { return `daily:${quizKey(item)}:${isCloze(item.card.type) ? "context" : direction}`; }
function dailyItems() {
  const cards = allCards();
  return [...cards.filter(card => (card.type === "words" && card.partOfSpeech !== "numeral") || card.type === "verbs" || card.type === "adverbs").map(card => ({card})),
    ...cards.filter(card => card.type === "past-conjugations" && card.tense === "aorist").flatMap(card => {
      const pronoun = firstPersonOrImpersonal(card);
      return pronoun && card.russianForms?.[pronoun] ? [{card, pronoun, form: card.forms[pronoun], russian: card.russianForms[pronoun]}] : [];
    }), ...[...adverbDrillCards(), ...futureDrillCards(), ...quantityDrillCards()].map(card => ({card}))];
}
function openDailyReview() {
  openCategory("words");
  state.category = "daily-review";
  state.deck = dailyItems().map(item => item.card);
  openQuizSetup();
  $("quiz-limit").value = "10";
  $("quiz-kind").value = "write";
  $("quiz-mode").value = "ru-el";
  $("quiz-pool").value = "all";
  updateQuizSetup();
}
function dueDailyItems(items, direction, now = Date.now()) {
  return items.filter(item => {
    const m = progress.practice[dailyMetricKey(item, direction)];
    if (isCloze(item.card.type) && !m) return progress.practice[quizKey(item)]?.lastCorrect === false;
    return !m || (Date.parse(m.lastAt) || 0) + (m.lastCorrect ? [1,3,7,14,30][Math.min(4, (m.streak || 1) - 1)] * 86400000 : 600000) <= now;
  }).sort((a,b) => Number(isCloze(b.card.type)) - Number(isCloze(a.card.type)) ||
    Number(Boolean(progress.practice[dailyMetricKey(b,direction)])) - Number(Boolean(progress.practice[dailyMetricKey(a,direction)])));
}
function updateMistake(card) {
  const unresolved = Object.entries(progress.practice).some(([key, result]) => (key === card.id || key.startsWith(`${card.id}:`)) && result.lastCorrect === false);
  progress.mistakes = progress.mistakes.filter(id => id !== card.id);
  if (unresolved) progress.mistakes.push(card.id);
}
function saveQuizSession() { localStorage.setItem(quizStorage(), JSON.stringify(state.session)); renderDashboard(); }
function startQuiz(items, scope = state.quizScope, previousSeen = [], mode = $("quiz-mode").value) {
  const limit = state.category === "adverb-drills" ? 5 : $("quiz-limit").value === "all" ? items.length : Number($("quiz-limit").value);
  const candidates = state.quizCandidatePool.length ? state.quizCandidatePool : scope;
  const pool = state.quizKind !== "choice" ? scope : eligibleQuizItems(scope, candidates);
  const allowed = new Set(pool.map(quizKey));
  const selected = (state.category === "daily-review" ? items.filter(item => allowed.has(quizKey(item))) : shuffle(items.filter(item => allowed.has(quizKey(item))))).slice(0, limit);
  const skipped = items.length - items.filter(item => allowed.has(quizKey(item))).length;
  if (!selected.length) { $("quiz-setup-summary").textContent = items.length ? `Нет однозначных вопросов. Исключено: ${skipped}. Расширьте раздел или подборку.` : "Нет карточек для выбранного фильтра. Выберите другой материал или отметьте больше слов."; showScreen("quiz-setup"); return; }
  const recall = isAoristRecall() || isCloze(state.category);
  state.quizMode = state.quizKind === "write" ? "ru-el" : !recall && ["el-ru", "ru-el", "mixed"].includes(mode) ? mode : "el-ru";
  document.querySelector("#quiz .back-button").dataset.go = state.category === "daily-review" ? "dashboard" : state.category === "adverb-drills" ? "adverbs-home" : "study";
  if (!recall && state.quizKind !== "write" && state.category !== "daily-review") localStorage.setItem(quizDirectionStorage(state.quizKind), state.quizMode);
  state.session = { id: `${Date.now()}-${Math.random().toString(36).slice(2)}`, kind: state.quizKind, keys: selected.map(quizKey), scopeKeys: scope.map(quizKey), candidateKeys: candidates.map(quizKey), seen: previousSeen, answers: [], index: 0, mode: state.quizMode, category: state.category, skipped };
  state.quizDeck = selected; state.quizIndex = 0; state.quizScope = scope; saveQuizSession(); showScreen("quiz"); renderQuestion();
}
function beginQuiz() {
  state.quizKind = ["self","write"].includes($("quiz-kind").value) ? $("quiz-kind").value : "choice";
  if (state.category === "daily-review") {
    const direction = state.quizKind !== "write" && $("quiz-mode").value === "el-ru" ? "el-ru" : "ru-el";
    const items = dueDailyItems(shuffle(state.quizScope), direction);
    if (!items.length) { $("quiz-setup-summary").textContent = "На сегодня в этом направлении всё повторено."; return; }
    startQuiz(items, items, [], direction); return;
  }
  const pool = state.quizScope;
  const choice = $("quiz-pool").value;
  const items = pool.filter(item => choice === "all" || (choice === "mistakes" ? progress.practice[quizKey(item)]?.lastCorrect === false : !progress.practice[quizKey(item)]?.answers));
  startQuiz(items, items);
}
function restoreQuiz(kind = "choice") {
  state.quizKind = kind; const storage = quizStorage();
  let savedSession; try { savedSession = JSON.parse(localStorage.getItem(storage)); } catch { return; }
  if (!savedSession?.keys?.length) return;
  if (kind === "choice" && savedSession.kind === "write") state.quizKind = "write";
  const source = isConjugationCategory(savedSession.category) ? allCards().filter(card => ["conjugations", "past-conjugations", "future-conjugations"].includes(card.type)).flatMap(card => Object.entries(card.forms || {}).map(([pronoun, form]) => ({ card, pronoun, form, russian: card.russianForms?.[pronoun] })).filter(item => item.russian)) : [...allCards(), ...questionFormCards(), ...quantityDrillCards(), ...similarDrillCards(), ...adverbDrillCards(), ...futureDrillCards()].map(card => ({ card, patternRecall: savedSession.category === AORIST_PATTERN_CATEGORY }));
  const restoredItems = savedSession.category === "saved-set" ?
    quizItems([...allCards(), ...questionFormCards(), ...quantityDrillCards(), ...similarDrillCards(), ...adverbDrillCards(), ...futureDrillCards()], "saved-set") : source;
  const byKey = new Map((savedSession.category === "daily-review" ? dailyItems() : restoredItems).map(item => [quizKey(item), item]));
  const deck = savedSession.keys.map(key => byKey.get(key));
  if (deck.some(item => !item)) { localStorage.removeItem(storage); alert("Словарь обновился, часть вопросов исчезла. Выберите тему заново."); renderDashboard(); return; }
  savedSession.mode = !isAoristRecall(savedSession.category) && ["el-ru", "ru-el", "mixed"].includes(savedSession.mode) ? savedSession.mode : "el-ru";
  state.session = savedSession; state.quizDeck = deck; state.quizScope = savedSession.scopeKeys.map(key => byKey.get(key)).filter(Boolean); state.quizCandidatePool = (savedSession.candidateKeys || savedSession.scopeKeys).map(key => byKey.get(key)).filter(Boolean); state.quizMode = savedSession.mode; state.quizIndex = savedSession.index;
  state.category = savedSession.category; state.deck = [...new Map(state.quizScope.map(item => [item.card.id, item.card])).values()]; $("quiz-mode").value = savedSession.mode; document.querySelector("#quiz .back-button").dataset.go = "dashboard"; showScreen("quiz"); renderQuestion();
}
function writtenMatch(value, expected) {
  const clean = s => s.normalize("NFC").toLocaleLowerCase("el").replace(/[.!?;·]+$/u, "").trim().replace(/\s+/gu, " ");
  const input = clean(value.trim());
  const variants = expected.split(/\s*[/·]\s*/u).flatMap(form => [form.replace(/\([^)]*\)/gu, ""), form.replace(/[()]/gu, "")]).map(clean).filter(Boolean);
  if (!input) return "wrong";
  if (variants.includes(input)) return "correct";
  const withoutTonos = s => s.normalize("NFD").replace(/\u0301/gu, "");
  return variants.some(s => withoutTonos(s) === withoutTonos(input)) ? "accent" : "wrong";
}
function renderWrittenQuestion(item) {
  const saved = state.session.answers[state.quizIndex];
  const answer = item.pronoun ? item.form : item.card.greek;
  const cue = item.pronoun && item.card.type === "past-conjugations" ? ` · Аорист: ${item.card.greek}` : "";
  state.answered = Boolean(saved); state.quizAnswer = answer; state.quizSpokenText = saved ? answer : "";
  $("quiz-title").textContent = "Вспомни и напиши";
  $("quiz-question").textContent = (item.pronoun ? item.russian : item.card.russian) + cue;
  $("quiz-question").classList.add("quiz-russian-prompt");
  $("quiz-direction").classList.add("hidden"); $("quiz-favorite-button").classList.add("hidden");
  $("quiz-speak-button").classList.toggle("hidden", !saved);
  $("quiz-next").classList.toggle("hidden", !saved);
  $("quiz-counter").textContent = `${state.quizIndex + 1} / ${state.quizDeck.length}`;
  $("quiz-note").textContent = saved ? item.card.note || "" : "";
  $("quiz-note").classList.toggle("hidden", !$("quiz-note").textContent);
  $("quiz-feedback").textContent = !saved ? "" : saved.correct ? `Верно: ${answer}` : saved.written === "accent" ? `Форма верная, проверьте ударение: ${answer}` : `Ответ: ${answer}`;
  $("quiz-options").innerHTML = saved ? "" : '<form id="written-form"><label>Ответ по-гречески <input id="written-answer" autocomplete="off" autocapitalize="off" spellcheck="false" required></label> <button type="submit">Проверить</button> <button type="button" id="written-hint" class="secondary">Показать ответ</button></form>';
}
function submitWritten(value) {
  if (state.answered || state.quizKind !== "write") return;
  const mark = writtenMatch(value, state.quizAnswer);
  answerQuiz({dataset:{correct:String(mark === "correct")},classList:{add(){}}});
  state.session.answers[state.quizIndex].written = mark;
  saveQuizSession(); renderQuestion();
}
function renderQuestion() {
  const item = state.quizDeck[state.quizIndex]; if (!item) return;
  if (isCloze(item.card.type)) {
    state.answered = Boolean(state.session.answers[state.quizIndex]); state.quizAnswer = item.card.russian; state.quizSpokenText = state.answered ? item.card.greek.replace("___", item.card.russian) : "";
    $("quiz-title").textContent = "Выберите подходящую форму"; $("quiz-question").textContent = item.card.greek;
    $("quiz-question").classList.remove("quiz-russian-prompt"); $("quiz-direction").classList.add("hidden");
    $("quiz-speak-button").classList.toggle("hidden", !state.answered); $("quiz-favorite-button").classList.add("hidden");
    $("quiz-counter").textContent = `${state.quizIndex + 1} / ${state.quizDeck.length}`;
    $("quiz-options").innerHTML = shuffle(item.card.choices).map(choice => `<button class="quiz-option" data-correct="${choice === item.card.russian}">${escapeHTML(choice)}</button>`).join("");
    $("quiz-feedback").textContent = state.answered ? (state.session.answers[state.quizIndex].correct ? "Верно!" : `Правильный ответ: ${item.card.russian}`) : "";
    $("quiz-note").textContent = state.answered ? item.card.note : ""; $("quiz-note").classList.toggle("hidden", !state.answered);
    $("quiz-next").classList.toggle("hidden", !state.answered);
    if (state.answered) document.querySelectorAll(".quiz-option").forEach(option => { option.disabled = true; if (option.dataset.correct === "true") option.classList.add("correct"); });
    return;
  }
  if (state.quizKind === "self") { renderSelfQuestion(); return; }
  if (state.quizKind === "write") { renderWrittenQuestion(item); return; }
  $("quiz-favorite-button").classList.add("hidden"); $("quiz-note").classList.add("hidden");
  $("quiz-question").classList.remove("quiz-russian-prompt");
  const direction = quizDirectionAt(state.quizIndex);
  const pool = state.quizCandidatePool.length ? state.quizCandidatePool : state.quizScope;
  const distractors = quizCandidates(item, pool, direction).slice(0, 3);
  const answer = item.pronoun ? (direction === "ru-el" ? item.form : item.russian) : item.card[direction === "ru-el" ? "greek" : "russian"];
  const prompt = item.pronoun ? (direction === "ru-el" ? item.russian : item.form) : item.card[direction === "ru-el" ? "russian" : "greek"];
  state.quizAnswer = answer; state.quizSpokenText = direction === "ru-el" ? "" : prompt;
  $("quiz-direction").classList.add("hidden");
  $("quiz-title").textContent = direction === "ru-el" ? "Выберите слово по-гречески" : "Выберите перевод";
  $("quiz-question").textContent = prompt;
  $("quiz-speak-button").classList.toggle("hidden", !state.quizSpokenText);
  $("quiz-counter").textContent = `${state.quizIndex + 1} / ${state.quizDeck.length}`;
  const optionLabel = candidate => candidate.pronoun ? (direction === "ru-el" ? candidate.form : candidate.russian) : candidate.card[direction === "ru-el" ? "greek" : "russian"];
  $("quiz-options").innerHTML = shuffle([item, ...distractors]).map(candidate => `<button class="quiz-option" data-correct="${quizKey(candidate) === quizKey(item)}">${escapeHTML(optionLabel(candidate))}</button>`).join("");
  state.answered = Boolean(state.session.answers[state.quizIndex]);
  $("quiz-next").classList.toggle("hidden", !state.answered);
  $("quiz-feedback").textContent = state.answered ? (state.session.answers[state.quizIndex].correct ? "Верно!" : `Правильный ответ: ${answer}`) : "";
  if (state.answered) document.querySelectorAll(".quiz-option").forEach(option => { option.disabled = true; if (option.dataset.correct === "true") option.classList.add("correct"); });
}
function answerQuiz(button) {
  if (state.answered) return;
  const item = state.quizDeck[state.quizIndex], key = quizKey(item), correct = button.dataset.correct === "true";
  state.answered = true;
  button.classList.add(correct ? "correct" : "wrong");
  document.querySelectorAll(".quiz-option").forEach(option => { option.disabled = true; if (option.dataset.correct === "true") option.classList.add("correct"); });
  const previous = progress.practice[key] || { answers: 0, correct: 0 };
  progress.practice[key] = { answers: previous.answers + 1, correct: previous.correct + Number(correct), lastCorrect: correct, lastAt: new Date().toISOString() };
  updateMistake(item.card);
  if (state.category === "daily-review") {
    const metric = dailyMetricKey(item, quizDirectionAt(state.quizIndex)), prior = progress.practice[metric];
    progress.practice[metric] = {lastCorrect:correct, lastAt:new Date().toISOString(), streak:correct ? (prior?.streak || 0) + 1 : 0};
  }
  state.session.answers[state.quizIndex] = { key, correct }; state.session.seen = [...new Set([...state.session.seen, key])];
  saveProgress(); saveQuizSession();
  $("quiz-feedback").textContent = correct ? "Верно! Μπράβο!" : `Правильный ответ: ${state.quizAnswer}`;
  if (isCloze(item.card.type)) { state.quizSpokenText = item.card.greek.replace("___", item.card.russian); $("quiz-speak-button").classList.remove("hidden"); $("quiz-note").textContent = item.card.note; $("quiz-note").classList.remove("hidden"); }
  $("quiz-next").classList.remove("hidden"); renderDashboard();
}
function renderSelfQuestion() {
  const item = state.quizDeck[state.quizIndex], answer = state.session.answers[state.quizIndex];
  if (!item) return;
  const greek = item.pronoun ? item.form : item.card.greek;
  const russian = item.pronoun ? item.russian : item.card.russian;
  const aoristRecall = isAoristRecall();
  const reverse = !aoristRecall && quizDirectionAt(state.quizIndex) === "ru-el";
  const recallForm = aoristRecall ? item.card.forms?.[firstPersonOrImpersonal(item.card)] || "" : "";
  const prompt = item.patternRecall ? `${greek} — ${russian}` : reverse ? russian : greek, translation = aoristRecall ? item.patternRecall ? `${greek} → ${recallForm}` : `${recallForm} — ${russian}` : reverse ? greek : russian;
  state.answered = Boolean(answer); state.quizSpokenText = aoristRecall && answer ? recallForm : reverse && !answer ? "" : greek;
  $("quiz-question").classList.toggle("quiz-russian-prompt", reverse);
  $("quiz-title").textContent = "Знаю / Не знаю";
  $("quiz-direction").classList.add("hidden"); $("quiz-question").textContent = prompt;
  $("quiz-counter").textContent = `${state.quizIndex + 1} / ${state.quizDeck.length}`;
  $("quiz-speak-button").classList.toggle("hidden", !state.quizSpokenText);
  const favorite = progress.favorites.includes(item.card.id), favoriteButton = $("quiz-favorite-button");
  favoriteButton.classList.remove("hidden"); favoriteButton.textContent = favorite ? "★" : "☆";
  favoriteButton.setAttribute("aria-label", favorite ? "Убрать из избранного" : "Добавить в избранное");
  $("quiz-options").innerHTML = `<button type="button" class="quiz-self-choice" data-self-answer="true" aria-pressed="${Boolean(answer && answer.correct)}">Знаю</button><button type="button" class="quiz-self-choice" data-self-answer="false" aria-pressed="${Boolean(answer && !answer.correct)}">Не знаю</button>`;
  $("quiz-feedback").textContent = answer ? `${aoristRecall ? "Аорист" : "Перевод"}: ${translation} · самооценка: ${answer.correct ? "знаю" : "не знаю"}` : aoristRecall ? (item.card.forms?.["εγώ"] ? "Вспомните аорист: εγώ." : "Вспомните аорист безличного глагола.") : "Оцените себя — перевод появится после ответа.";
  // Example text is separate from notes so that a reverse prompt cannot reveal
  // the Greek answer (or an example containing it) before self-assessment.
  const examples = item.pronoun ? item.card.formExamples?.[item.pronoun] : item.patternRecall ? item.card.formExamples?.[FIRST_PERSON] : item.card.examples;
  const exampleText = (!aoristRecall && !reverse || answer) ? (examples || []).map(example => [example.greek, answer ? example.russian : ""].filter(Boolean).join(" — ")).join("\n") : "";
  const hint = !aoristRecall && answer?.correct === false && item.card.type === "past-conjugations" ? presentHint(item.card) : "";
  $("quiz-note").textContent = [hint ? `Настоящее: ${hint}` : "", exampleText, answer ? item.card.note || "" : ""].filter(Boolean).join("\n");
  $("quiz-note").classList.toggle("hidden", !$("quiz-note").textContent);
  $("quiz-next").classList.toggle("hidden", !answer);
}
function answerSelfQuiz(correct) {
  const item = state.quizDeck[state.quizIndex];
  if (!item) return;
  const key = quizKey(item);
  const priorAnswer = state.session.answers[state.quizIndex];
  if (priorAnswer && priorAnswer.correct === correct) return;
  const eventId = `${state.session.id}:${state.quizIndex}`;
  const previous = progress.practice[key] || { answers: 0, correct: 0 };
  const delta = Number(correct) - (priorAnswer ? Number(priorAnswer.correct) : 0);
  const isLatest = !priorAnswer || previous.lastEventId === eventId;
  progress.practice[key] = { ...previous, answers: previous.answers + Number(!priorAnswer), correct: previous.correct + delta,
    ...(isLatest ? { lastCorrect: correct, lastAt: new Date().toISOString(), lastSource: "self", lastEventId: eventId } : {}) };
  if (isLatest) {
    updateMistake(item.card);
    if (state.category === "daily-review") {
      const metric = dailyMetricKey(item, quizDirectionAt(state.quizIndex)), prior = progress.practice[metric];
      progress.practice[metric] = {lastCorrect:correct, lastAt:new Date().toISOString(), streak:correct ? (prior?.lastEventId === eventId ? Math.max(1, prior.streak) : (prior?.streak || 0) + 1) : 0, lastEventId:eventId};
    }
  }
  state.session.answers[state.quizIndex] = { key, correct };
  state.session.seen = [...new Set([...state.session.seen, key])];
  saveProgress(); saveQuizSession(); renderSelfQuestion();
}
function relatedClozeItems() {
  const mistakes = new Set(state.session.answers.filter(answer => !answer.correct).map(answer => answer.key));
  const types = new Set(state.quizDeck.filter(item => mistakes.has(quizKey(item)) && isCloze(item.card.type)).map(item => item.card.type));
  const contextKey = card => `${card.type}:${card.russian.toLocaleLowerCase("el")}`;
  const answers = new Set(state.quizDeck.filter(item => mistakes.has(quizKey(item))).map(item => contextKey(item.card)));
  const seen = new Set(state.session.seen);
  return [...quantityDrillCards(), ...similarDrillCards(), ...adverbDrillCards(), ...futureDrillCards()].filter(card => types.has(card.type) && answers.has(contextKey(card)) && !seen.has(card.id)).map(card => ({card}));
}
function finishQuiz() {
  const answers = state.session.answers, correct = answers.filter(answer => answer.correct).length;
  $("quiz-result-score").textContent = state.quizKind === "self" ? `Самооценка: знаю ${correct}, не знаю ${answers.length - correct}` : `${correct} из ${answers.length} · ${Math.round(correct / answers.length * 100)}%${state.session.skipped ? ` · ${state.session.skipped} исключено как неоднозначные` : ""}`;
  const wrong = new Set(answers.filter(a => !a.correct).map(a => a.key));
  const breakdown = {};
  for (const item of state.quizDeck.filter(item => wrong.has(quizKey(item)))) {
    const label = item.card.type === "future-drills" ? "выбор вида будущего" : item.card.type === "future-conjugations" ? item.card.group.toLocaleLowerCase("ru") : item.card.type === "past-conjugations" ? "прошедшее" : item.card.type === "question-forms" ? "вопросительные формы" : item.card.type === "adverb-drills" ? "наречия в контексте" : item.card.type === "quantity-drills" ? "согласование" : item.card.type === "similar-drills" ? "похожие слова" : item.pronoun ? "спряжение" : "лексика";
    breakdown[label] = (breakdown[label] || 0) + 1;
  }
  $("quiz-result-breakdown").textContent = Object.entries(breakdown).length ? "Повторить: " + Object.entries(breakdown).map(([label, count]) => `${label} — ${count}`).join(" · ") : "";
  $("quiz-related").classList.toggle("hidden", !relatedClozeItems().length);
  $("quiz-result-errors").innerHTML = answers.filter(answer => !answer.correct).map(answer => {
    const item = state.quizDeck.find(candidate => quizKey(candidate) === answer.key);
    const greek = item.pronoun ? `${item.pronoun}: ${item.form}` : isAoristRecall(state.session.category) ? `${item.card.greek} → ${item.card.forms?.["εγώ"] || item.card.forms?.["αυτός / αυτή / αυτό"] || ""}` : item.card.greek;
    const russian = item.pronoun ? item.russian : item.card.russian;
    return `<article class="result-error"><strong>${escapeHTML(greek)}</strong> — ${escapeHTML(russian)}${item.card.note ? `<p>${escapeHTML(item.card.note)}</p>` : ""}</article>`;
  }).join("") || (state.quizKind === "self" ? "Вы отметили все слова как знакомые." : "Ошибок нет!");
  $("quiz-retry").textContent = state.quizKind === "self" ? "Повторить незнакомые" : "Повторить ошибки";
  $("quiz-retry").classList.toggle("hidden", correct === answers.length);
  const more = state.quizKind !== "choice" ? state.quizScope : eligibleQuizItems(state.quizScope, state.quizCandidatePool);
  $("quiz-more").classList.toggle("hidden", !more.some(item => !state.session.seen.includes(quizKey(item))));
  localStorage.removeItem(quizStorage()); renderDashboard(); showScreen("quiz-result");
}


let gameKind = "articles", gameSession = null, gamePool = [], gameSelection = new Set();
const GAME_STORAGE = "greek-a1-active-game";
const genderLabels = { masculine: "мужского", feminine: "женского", neuter: "среднего" };
const formLabels = { singular: "ед. число", plural: "мн. число", genitiveSingular: "родительный, ед. число", genitivePlural: "родительный, мн. число", lemma: "словарная форма" };
function readGameSettings() {
  return { kind: gameKind, mode: $("game-mode").value, number: $("game-number").value,
    target: $("game-target").value, type: $("game-type").value, material: $("game-material").value,
    limit: $("game-limit").value, includeCases: $("game-cases").checked,
    collectionIds: [...$("game-collections").querySelectorAll("input:checked")].map(input => input.value) };
}
function rawGamePool(settings) {
  return settings.kind === "articles" ? GreekGames.nounEntries(themedWordCards(), settings) : GreekGames.stressEntries(allCards(), settings);
}
function gameMetrics(kind = gameKind) { return progress.games[kind]; }
function gameSetupSummary() {
  const settings = readGameSettings();
  $("game-target-label").classList.toggle("hidden", settings.kind !== "articles" || settings.mode !== "board");
  $("game-limit-label").classList.toggle("hidden", settings.kind === "articles" && settings.mode === "board");
  const pool = GreekGames.filterPractice(rawGamePool(settings), settings, gameMetrics());
  let possible = pool.length > 0;
  if (settings.kind === "articles" && settings.mode === "board")
    possible = (settings.target === "rotate" ? GreekGames.genders : [settings.target]).some(target => GreekGames.buildBoard(pool, target));
  $("game-setup-summary").textContent = possible ? `${pool.length} доступных форм. ${settings.mode === "board" && settings.kind === "articles" ? "В раунде до 10 слов; нужны слова разных родов." : "Без повторов в пределах занятия."}` :
    "Нет подходящих заданий. Расширьте подборку, измените число или выберите весь материал.";
  $("game-start").disabled = !possible;
}
function openGameSetup(kind) {
  stopSpeaking(); gameKind = kind;
  let prior = {}; try { prior = JSON.parse(localStorage.getItem("greek-a1-game-settings-" + kind) || "{}"); } catch {}
  $("game-setup-title").textContent = kind === "articles" ? "Артикли и род" : "Ударение";
  $("game-article-options").classList.toggle("hidden", kind !== "articles");
  $("game-stress-options").classList.toggle("hidden", kind !== "stress");
  for (const [id, value] of Object.entries({ mode: prior.mode || "single", number: prior.number || "singular", target: prior.target || "rotate", type: prior.type || "all", material: prior.material || "all", limit: prior.limit || "10" })) $("game-" + id).value = value;
  $("game-cases").checked = Boolean(prior.includeCases);
  $("game-collections").innerHTML = state.collections.map(item => `<label><input type="checkbox" value="${escapeHTML(item.id)}"${prior.collectionIds?.includes(item.id) ? " checked" : ""}> ${escapeHTML(item.title)}</label>`).join("");
  $("game-instructions").textContent = kind === "articles" ?
    "Артикль в задании скрыт. Во множественном числе οι — общий артикль мужского и женского рода, τα — среднего. Слова общего рода без контекста исключены." :
    "Нажмите на гласную, над которой должен стоять знак ударения. Озвучивание и правильное написание появятся после ответа. В родительном ударение может измениться.";
  gameSetupSummary(); showScreen("game-setup");
}
function gameUnits(settings, pool, used = [], rotation = 0) {
  const usedKeys = new Set(used);
  if (settings.kind === "articles" && settings.mode === "board") {
    const targets = settings.target === "rotate" ? [...GreekGames.genders.slice(rotation % 3), ...GreekGames.genders.slice(0, rotation % 3)] : [settings.target];
    for (const target of targets) {
      const board = GreekGames.buildBoard(pool, target, used);
      if (board) return [{ target, keys: board.entries.map(entry => entry.key) }];
    }
    return [];
  }
  const remaining = GreekGames.shuffle(pool.filter(entry => !usedKeys.has(entry.key)));
  return remaining.slice(0, settings.limit === "all" ? remaining.length : Number(settings.limit)).map(entry => ({ keys: [entry.key] }));
}
function saveGame() { localStorage.setItem(GAME_STORAGE, JSON.stringify(gameSession)); renderDashboard(); }
function startGameUnits(settings, pool, units, used = [], rotation = 0) {
  if (!units.length) { openGameSetup(settings.kind); $("game-setup-summary").textContent = "Подходящие формы закончились. Выберите другую подборку или начните новое занятие."; return; }
  stopSpeaking(); gamePool = pool; gameKind = settings.kind; gameSelection.clear();
  gameSession = { version: 1, settings, scopeKeys: pool.map(entry => entry.key), units, index: 0, answers: [], used, rotation };
  saveGame(); renderGame();
}
function beginGame() {
  const settings = readGameSettings(), pool = GreekGames.filterPractice(rawGamePool(settings), settings, gameMetrics());
  localStorage.setItem("greek-a1-game-settings-" + gameKind, JSON.stringify(settings));
  startGameUnits(settings, pool, gameUnits(settings, pool));
}
function resumeGame() {
  let session; try { session = JSON.parse(localStorage.getItem(GAME_STORAGE)); } catch {}
  if (!session || session.version !== 1 || !["articles", "stress"].includes(session.settings?.kind) ||
      !Array.isArray(session.units) || !session.units.length || !Array.isArray(session.scopeKeys) ||
      !Array.isArray(session.answers) || !Number.isInteger(session.index) || session.index < 0 || session.index >= session.units.length) {
    localStorage.removeItem(GAME_STORAGE); renderDashboard(); return;
  }
  const available = rawGamePool(session.settings), byKey = new Map(available.map(entry => [entry.key, entry]));
  if (session.units.some(unit => !Array.isArray(unit.keys) || unit.keys.some(key => !byKey.has(key)))) {
    localStorage.removeItem(GAME_STORAGE); openGameSetup(session.settings.kind);
    $("game-setup-summary").textContent = "Словарь обновился, часть форм больше недоступна. Результаты сохранены; выберите новое занятие."; return;
  }
  gamePool = session.scopeKeys.map(key => byKey.get(key)).filter(Boolean);
  gameSession = session; gameKind = session.settings.kind; gameSelection = new Set(session.selected || []);
  renderGame();
}
function gameEntry(key) { return gamePool.find(entry => entry.key === key); }
function nounFeedback(entry) {
  const singular = entry.singular ? GreekGames.singularArticles[entry.gender] + " " + entry.singular : "";
  const plural = entry.plural ? (entry.gender === "neuter" ? "τα " : "οι ") + entry.plural : "";
  return [singular, plural].filter(Boolean).join(" → ") + " — " + entry.russian;
}
function renderGame() {
  const session = gameSession, unit = session.units[session.index], answer = session.answers[session.index];
  const board = session.settings.kind === "articles" && session.settings.mode === "board", stress = session.settings.kind === "stress";
  $("game-play-title").textContent = stress ? "Ударение" : "Артикли и род";
  $("game-counter").textContent = board ? `Раунд · ${unit.keys.length} слов` : `${session.index + 1} / ${session.units.length}`;
  $("game-board-check").classList.toggle("hidden", !board || Boolean(answer));
  $("game-next").classList.toggle("hidden", !answer); $("game-feedback").classList.toggle("hidden", !answer);
  $("game-audio").classList.toggle("hidden", !answer || board); $("game-feedback").innerHTML = "";
  if (board) {
    $("game-question").textContent = `Отметьте все слова ${genderLabels[unit.target]} рода`;
    $("game-context").textContent = "Отметьте нужные слова и нажмите «Проверить». Во множественном числе род нельзя определить по одному артиклю οι.";
    $("game-choices").className = "game-board";
    $("game-choices").innerHTML = unit.keys.map((key, index) => {
      const entry = gameEntry(key), row = answer?.rows.find(row => row.key === key);
      return `<button type="button" data-game-tile="${index}" aria-pressed="${answer ? row.selected : gameSelection.has(key)}"${answer ? " disabled" : ""} class="${row ? row.correct ? "correct" : "wrong" : ""}"><strong>${escapeHTML(entry.text)}</strong><small>${entry.number === "plural" ? "мн. число" : "ед. число"}</small>${row ? `<span>${row.correct ? "Верно" : row.expected ? "Пропущено" : "Лишнее"}</span>` : ""}</button>`;
    }).join("");
    if (answer) $("game-feedback").innerHTML = `<b>${answer.correct ? "Все слова отмечены верно!" : "Есть пропущенные или лишние слова."} ${answer.rows.filter(row => row.correct).length} из ${unit.keys.length} решений.</b>` +
      unit.keys.map(key => `<p>${escapeHTML(nounFeedback(gameEntry(key)))}</p>`).join("");
  } else {
    const entry = gameEntry(unit.keys[0]);
    $("game-context").textContent = stress ? formLabels[entry.formName] || "словарная форма" : `${entry.number === "plural" ? "Множественное" : "Единственное"} число. Выберите артикль.`;
    $("game-question").textContent = stress ? "Где поставить ударение?" : entry.text;
    $("game-choices").className = stress ? "stress-word" : "game-options";
    if (stress) $("game-choices").innerHTML = Array.from(entry.plain).map((letter, index) => entry.vowelIndices.includes(index) ?
        `<button type="button" data-game-stress="${index}" aria-label="Буква ${escapeHTML(letter)}, позиция ${index + 1}"${answer ? " disabled" : ""} class="${answer && entry.acceptedIndices.includes(index) ? "correct" : answer && answer.choice === index ? "wrong" : ""}">${escapeHTML(letter)}</button>` :
        `<span>${escapeHTML(letter)}</span>`).join("");
    else {
      const options = entry.number === "plural" ? ["οι", "τα"] : ["ο", "η", "το"];
      $("game-choices").innerHTML = options.map(option => `<button type="button" data-game-article="${option}"${answer ? " disabled" : ""} class="${answer && option === GreekGames.article(entry) ? "correct" : answer && option === answer.choice ? "wrong" : ""}">${option}</button>`).join("");
    }
    if (answer) {
      const spelling = stress ? entry.spellings.join(" / ") : nounFeedback(entry);
      let explanation = "";
      if (stress) {
        const letters = Array.from(entry.text), index = entry.stressIndex;
        const pair = GreekGames.stripStress((letters[index - 1] || "") + letters[index]).toLowerCase();
        if (["αι", "ει", "οι", "υι", "ου", "αυ", "ευ"].includes(pair)) explanation = `В сочетании ${pair} знак ударения стоит над второй буквой.`;
      }
      $("game-feedback").innerHTML = `<b>${answer.correct ? "Верно!" : "Правильный ответ:"}</b><p class="game-correct-word">${escapeHTML(spelling)}</p>${stress ? `<p>${escapeHTML(entry.russian)}</p>` : ""}${explanation ? `<p>${escapeHTML(explanation)}</p>` : ""}${entry.note ? `<p>${escapeHTML(entry.note)}</p>` : ""}`;
    }
  }
  showScreen("game-play");
}
function answerGame(choice) {
  if (!gameSession || gameSession.answers[gameSession.index]) return;
  const unit = gameSession.units[gameSession.index], settings = gameSession.settings;
  let answer;
  if (settings.kind === "articles" && settings.mode === "board") {
    const rows = GreekGames.gradeBoard({ target: unit.target, entries: unit.keys.map(gameEntry) }, [...gameSelection]);
    answer = { correct: rows.every(row => row.correct), rows: rows.map(row => ({ key: row.entry.key, correct: row.correct, selected: row.selected, expected: row.expected })) };
    for (const row of rows) GreekGames.updateMetric(gameMetrics(), GreekGames.metricKey(row.entry, settings, unit.target), row.correct);
  } else {
    const entry = gameEntry(unit.keys[0]), correct = settings.kind === "stress" ? entry.acceptedIndices.includes(Number(choice)) : choice === GreekGames.article(entry);
    answer = { correct, choice: settings.kind === "stress" ? Number(choice) : choice };
    GreekGames.updateMetric(gameMetrics(), GreekGames.metricKey(entry, settings), correct);
  }
  gameSession.answers[gameSession.index] = answer; delete gameSession.selected;
  saveProgress(); saveGame(); renderGame(); $("game-next").focus();
}
function nextGameQuestion() {
  if (!gameSession?.answers[gameSession.index]) return;
  stopSpeaking(); gameSelection.clear();
  if (gameSession.index + 1 < gameSession.units.length) {
    gameSession.index++; delete gameSession.selected; saveGame(); renderGame(); $("game-question").focus(); return;
  }
  finishGame();
}
function finishGame() {
  const session = gameSession;
  session.used = [...new Set([...session.used, ...session.units.flatMap(unit => unit.keys)])];
  const correct = session.answers.filter(answer => answer.correct).length;
  const isBoard = session.settings.kind === "articles" && session.settings.mode === "board";
  $("game-result-score").textContent = isBoard ?
    `${correct} из ${session.units.length} раундов полностью верно · ${session.answers.reduce((n, answer) => n + answer.rows.filter(row => row.correct).length, 0)} из ${session.units.reduce((n, unit) => n + unit.keys.length, 0)} решений` :
    `${correct} из ${session.units.length} · ${Math.round(100 * correct / session.units.length)}%`;
  $("game-result-errors").innerHTML = session.units.flatMap((unit, index) => {
    if (session.answers[index].correct) return [];
    const keys = isBoard ? session.answers[index].rows.filter(row => !row.correct).map(row => row.key) : unit.keys;
    return keys.map(key => {
      const entry = gameEntry(key);
      return `<article class="result-error"><b>${escapeHTML(session.settings.kind === "stress" ? entry.spellings.join(" / ") : nounFeedback(entry))}</b>${session.settings.kind === "stress" ? `<p>${escapeHTML(entry.russian)}</p>` : ""}</article>`;
    });
  }).join("") || "<p>Ошибок нет!</p>";
  $("game-retry").classList.toggle("hidden", correct === session.units.length);
  $("game-more").classList.toggle("hidden", !gameUnits(session.settings, gamePool, session.used, session.rotation + 1).length);
  localStorage.removeItem(GAME_STORAGE); renderDashboard(); showScreen("game-result"); $("game-result-title").focus();
}


document.addEventListener("click", event => {
  const adverbFilter = event.target.closest("[data-adverb-topic]")?.dataset.adverbTopic;
  if (adverbFilter && state.category === "adverbs") {
    adverbTopic = adverbFilter;
    resetCardSelection(); state.index = 0; state.revealed = false; stopSpeaking();
    state.deck = getDeck("adverbs").filter(card => adverbTopic === "all" || adverbTopicFor(card) === adverbTopic);
    renderCard();
  }
  if (event.target.closest("#written-hint")) submitWritten("");
  const category = event.target.closest("[data-category]")?.dataset.category; if (category) category === "saved-sets" ? renderSavedSets() : category.startsWith("game-") ? openGameSetup(category.slice(5)) : category === "grammar" ? showScreen("grammar") : category === "words" ? renderWordTopics() : openCategory(category);
  const wordTopic = event.target.closest("[data-word-topic]")?.dataset.wordTopic; if (wordTopic) openWordTopic(wordTopic);
  const collection = event.target.closest("[data-collection]")?.dataset.collection;
  if (collection) { state.selectedCollections.has(collection) ? state.selectedCollections.delete(collection) : state.selectedCollections.add(collection); renderWordTopics(); }
  const situation = event.target.closest("[data-situation]")?.dataset.situation;
  if (situation) { state.selectedSituations.has(situation) ? state.selectedSituations.delete(situation) : state.selectedSituations.add(situation); renderSituations(); }
  const situationType = event.target.closest("[data-situation-type]")?.dataset.situationType;
  if (situationType) { resetCardSelection(); state.situationType = situationType; state.deck = situationDeck(); state.index = 0; state.revealed = false; renderSituationFilter(); renderCard(); }
  const wordPos = event.target.closest("[data-word-pos]")?.dataset.wordPos;
  if (wordPos) {
    resetCardSelection();
    state.wordPartOfSpeech = wordPos; state.deck = getSelectedWordDeck(wordPos); state.index = 0; state.revealed = false; state.listQuery = ""; $("word-list-search").value = ""; renderPartOfSpeechFilter(); renderCard();
  }
  const go = event.target.closest("[data-go]")?.dataset.go; if (go === "saved-sets") renderSavedSets(); else if (go === "adverbs-home") openCategory("adverbs"); else if (go) showScreen(go);
  if (event.target.closest(".quiz-option")) answerQuiz(event.target.closest(".quiz-option"));
  const selfAnswer = event.target.closest("[data-self-answer]");
  if (selfAnswer && state.quizKind === "self") {
    const value = selfAnswer.dataset.selfAnswer;
    answerSelfQuiz(value === "true");
    document.querySelector(`[data-self-answer="${value}"]`)?.focus();
  }
  const formButton = event.target.closest(".speak-form");
  if (formButton) {
    const forms = Object.values(state.deck[state.index]?.forms || {});
    const form = forms[Number(formButton.dataset.formIndex)];
    if (form) speakGreek(form);
  }
  const grammarSpeak = event.target.closest("[data-speak]");
  if (grammarSpeak) speakGreek(grammarSpeak.dataset.speak);
  const grammarImage = event.target.closest("#grammar img");
  if (grammarImage) openImageLightbox(grammarImage);
  const listSpeak = event.target.closest("[data-list-speak]");
  if (listSpeak) {
    const card = state.deck.find(item => item.id === listSpeak.dataset.listSpeak);
    if (card) speakGreek(card.greek);
  }
  const listFavorite = event.target.closest("[data-list-favorite]");
  if (listFavorite) toggleFavorite(listFavorite.dataset.listFavorite);
  const conjugationToggle = event.target.closest("[data-conjugation-toggle]");
  if (conjugationToggle) {
    const id = conjugationToggle.dataset.conjugationToggle;
    state.expandedConjugations.has(id) ? state.expandedConjugations.delete(id) : state.expandedConjugations.add(id);
    renderWordList();
  }
  const listFormButton = event.target.closest("[data-list-form-card]");
  if (listFormButton) {
    const card = state.deck.find(item => item.id === listFormButton.dataset.listFormCard);
    const form = Object.values(card?.forms || {})[Number(listFormButton.dataset.listFormIndex)];
    if (form) speakGreek(form);
  }
});
$("flashcard").addEventListener("click", event => { if (!event.target.closest("button")) reveal(); });
$("flashcard").addEventListener("keydown", event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); reveal(); } });
$("favorite-button").addEventListener("click", () => { const id = state.deck[state.index]?.id; if (id) toggleFavorite(id); });
$("speak-button").addEventListener("click", () => { const text = state.deck[state.index]?.greek; if (text) speakGreek(text); });
$("quiz-speak-button").addEventListener("click", () => { if (state.quizSpokenText) speakGreek(state.quizSpokenText); });
$("quiz-favorite-button").addEventListener("click", () => { const id = state.quizDeck[state.quizIndex]?.card.id; if (id && state.quizKind === "self") { toggleFavorite(id); renderSelfQuestion(); } });
$("previous-button").addEventListener("click", () => move(-1)); $("next-button").addEventListener("click", () => move(1));
$("quiz-button").addEventListener("click", () => openQuizSetup());
$("study-list-quiz").addEventListener("click", () => openQuizSetup());
$("selection-toggle").addEventListener("click", () => { state.selectingCards = !state.selectingCards; renderWordList(); });
$("selection-all").addEventListener("click", () => { visibleWordList().visible.forEach(card => state.selectedCards.add(card.id)); renderWordList(); });
$("selection-clear").addEventListener("click", () => { state.selectedCards.clear(); renderWordList(); });
$("selection-quiz").addEventListener("click", () => openQuizSetup(true));
$("selection-save-set").addEventListener("click", () => saveSelectionSet());
$("selection-add-set").addEventListener("click", () => saveSelectionSet($("set-target").value));
$("selection-remove-set").addEventListener("click", removeSavedSetSelection);
$("saved-sets-list").addEventListener("click", event => {
  const button = event.target.closest("button");
  if (!button) return;
  if (button.dataset.setOpen) { openSavedSet(button.dataset.setOpen); return; }
  const id = button.dataset.setRename || button.dataset.setDelete;
  const rows = readSavedSets(), row = rows.find(item => item.id === id);
  if (!row) return;
  if (button.dataset.setDelete) {
    if (!confirm("Удалить набор «" + row.name + "»?")) return;
    if (writeSavedSets(rows.filter(item => item.id !== id))) renderSavedSets();
  } else {
    const name = button.closest("article").querySelector("input").value.trim().slice(0, 80);
    if (!name) return;
    row.name = name;
    if (writeSavedSets(rows)) renderSavedSets();
  }
});
$("word-list").addEventListener("change", event => { const input = event.target.closest("[data-select-card]"); if (!input) return; input.checked ? state.selectedCards.add(input.dataset.selectCard) : state.selectedCards.delete(input.dataset.selectCard); renderSelectionControls(); });
$("quiz-start").addEventListener("click", beginQuiz);
$("adverb-practice-start").addEventListener("click", () => {
  const items = adverbPracticeCards().map(card => ({card}));
  if (!items.length) return;
  stopSpeaking(); state.category = "adverb-drills"; state.quizKind = "choice";
  state.quizCandidatePool = items; state.deck = items.map(item => item.card);
  $("quiz-limit").value = "5";
  startQuiz(items, items, [], "el-ru");
  document.querySelector("#quiz .back-button").dataset.go = "adverbs-home";
});
$("quiz-options").addEventListener("submit", event => {
  if (event.target.id !== "written-form") return;
  event.preventDefault(); submitWritten($("written-answer").value);
});
$("quiz-kind").addEventListener("change", () => { $("quiz-mode").value = savedQuizDirection($("quiz-kind").value); updateQuizSetup(); });
$("quiz-past-forms").addEventListener("change", updateQuizSetup);
$("quiz-aorist-patterns").addEventListener("change", updateQuizSetup);
$("quiz-mode").addEventListener("change", () => localStorage.setItem(quizDirectionStorage($("quiz-kind").value), $("quiz-mode").value));
$("quiz-next").addEventListener("click", () => { stopSpeaking(); if (state.quizIndex + 1 >= state.quizDeck.length) finishQuiz(); else { state.quizIndex += 1; state.session.index = state.quizIndex; saveQuizSession(); renderQuestion(); } });
$("quiz-retry").addEventListener("click", () => startQuiz(state.quizDeck.filter(item => state.session.answers.some(answer => answer.key === quizKey(item) && !answer.correct)), state.quizScope, state.session.seen, state.session.mode));
$("quiz-related").addEventListener("click", () => {
  const items = relatedClozeItems();
  if (!items.length) return;
  const seen = state.session.seen;
  state.category = items[0].card.type; state.deck = items.map(item => item.card); state.quizKind = "choice";
  state.quizCandidatePool = items; $("quiz-limit").value = "10";
  startQuiz(items, items, seen, "el-ru");
  document.querySelector("#quiz .back-button").dataset.go = "dashboard";
});
$("quiz-more").addEventListener("click", () => { const prior = state.session.seen; const seen = new Set(prior); $("quiz-limit").value = "10"; startQuiz(state.quizScope.filter(item => !seen.has(quizKey(item))), state.quizScope, prior, state.session.mode); });
$("quiz-topics").addEventListener("click", () => FUTURE_MODES.some(([id]) => id === state.category) ? openCategory(state.category) : state.category === "adverb-drills" ? openCategory("adverbs") : state.category === "words" ? renderWordTopics() : showScreen("dashboard"));
$("resume-quiz").addEventListener("click", () => restoreQuiz("choice"));
$("resume-self-quiz").addEventListener("click", () => restoreQuiz("self"));
$("open-selected-collections").addEventListener("click", () => openSelectedCollections());
$("open-situations").addEventListener("click", renderSituations);
$("open-selected-situations").addEventListener("click", openSelectedSituations);
$("collection-search").addEventListener("input", renderWordTopics);
$("word-list-sort").addEventListener("change", event => { state.listSort = event.target.value; renderWordList(); });
$("list-toggle").addEventListener("click", () => { state.listMode = !state.listMode; stopSpeaking(); renderCard(); });
$("word-list-search").addEventListener("input", event => { state.listQuery = event.target.value.trim(); renderWordList(); });
$("grammar-search").addEventListener("input", event => {
  const query = event.target.value.trim().toLocaleLowerCase("ru");
  let visible = 0;
  document.querySelectorAll("[data-grammar-card]").forEach(card => {
    const matches = !query || card.textContent.toLocaleLowerCase("ru").includes(query);
    card.classList.toggle("hidden", !matches);
    if (matches) visible += 1;
  });
  $("grammar-no-results").classList.toggle("hidden", visible > 0);
});

let lightboxReturnFocus;
function openImageLightbox(source) {
  lightboxReturnFocus = source;
  $("image-lightbox-image").src = source.currentSrc || source.src;
  $("image-lightbox-image").alt = source.alt;
  $("image-lightbox-caption").textContent = source.closest("figure")?.querySelector("figcaption")?.textContent || source.alt;
  $("image-lightbox").classList.remove("hidden");
  document.body.style.overflow = "hidden";
  $("image-lightbox-close").focus();
}
function closeImageLightbox() {
  $("image-lightbox").classList.add("hidden");
  $("image-lightbox-image").removeAttribute("src");
  document.body.style.overflow = "";
  lightboxReturnFocus?.focus();
}
$("image-lightbox-close").addEventListener("click", closeImageLightbox);
$("image-lightbox").addEventListener("click", event => { if (event.target === $("image-lightbox")) closeImageLightbox(); });
document.addEventListener("keydown", event => { if (event.key === "Escape" && !$("image-lightbox").classList.contains("hidden")) closeImageLightbox(); });

let installPrompt;
window.addEventListener("beforeinstallprompt", event => { event.preventDefault(); installPrompt = event; $("install-button").classList.remove("hidden"); });
$("install-button").addEventListener("click", async () => { if (!installPrompt) return; installPrompt.prompt(); await installPrompt.userChoice; installPrompt = null; $("install-button").classList.add("hidden"); });

$("resume-game").addEventListener("click", resumeGame);
$("game-start").addEventListener("click", beginGame);
$("game-setup").addEventListener("change", gameSetupSummary);
$("game-board-check").addEventListener("click", () => answerGame());
$("game-next").addEventListener("click", nextGameQuestion);
$("game-audio").addEventListener("click", () => {
  if (!gameSession?.answers[gameSession.index]) return;
  speakGreek(gameEntry(gameSession.units[gameSession.index].keys[0]).text);
});
$("game-choices").addEventListener("click", event => {
  if (!gameSession || gameSession.answers[gameSession.index]) return;
  const tile = event.target.closest("[data-game-tile]");
  if (tile) {
    const key = gameSession.units[gameSession.index].keys[Number(tile.dataset.gameTile)];
    gameSelection.has(key) ? gameSelection.delete(key) : gameSelection.add(key);
    gameSession.selected = [...gameSelection]; saveGame();
    tile.setAttribute("aria-pressed", String(gameSelection.has(key))); return;
  }
  const stress = event.target.closest("[data-game-stress]");
  if (stress) answerGame(Number(stress.dataset.gameStress));
  const article = event.target.closest("[data-game-article]");
  if (article) answerGame(article.dataset.gameArticle);
});
$("game-retry").addEventListener("click", () => {
  const prior = gameSession;
  startGameUnits(prior.settings, gamePool, prior.units.filter((unit, index) => !prior.answers[index].correct), prior.used, prior.rotation);
});
$("game-more").addEventListener("click", () => {
  const prior = gameSession, settings = { ...prior.settings, limit: "10" };
  startGameUnits(settings, gamePool, gameUnits(settings, gamePool, prior.used, prior.rotation + 1), prior.used, prior.rotation + 1);
});
$("game-settings").addEventListener("click", () => openGameSetup(gameKind));

if ("serviceWorker" in navigator) window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js"));

async function loadCardData(path) {
  try {
    const response = await fetch(path);
    if (!response.ok) throw new Error();
    return await response.json();
  } catch {
    throw new Error(`Не удалось загрузить ${path.split("/").pop()}.`);
  }
}
Promise.all([...SOURCES.map(async ([key,,, path]) => [key, await loadCardData(path)]), ...[["future-drills", "./data/future-drills.json"], ["adverb-drills", "./data/adverb-drills.json"], ["similar-drills", "./data/similar-drills.json"], ["quantity-drills", "./data/quantity-drills.json"], ["question-forms", "./data/question-forms.json"], ["collections", "./data/collections.json"], ["aliases", "./data/id-aliases.json"], ["situations", "./data/situations.json"], ["verbSets", "./data/verb-sets.json"]].map(async ([key, path]) => [key, await loadCardData(path)])]).then(entries => { const data = Object.fromEntries(entries); state.collections = data.collections; state.aliases = data.aliases; state.situations = data.situations; state.verbSets = data.verbSets; delete data.verbSets; delete data.collections; delete data.aliases; delete data.situations; state.data = data; migrateProgress(); renderDashboard(); }).catch(error => { $("category-grid").innerHTML = `<div class="empty">${escapeHTML(error.message)} Подключитесь к интернету и обновите страницу.</div>`; });
