#!/usr/bin/env node
// Exercise the actual quiz logic and persisted state without a browser.
const assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const root = path.resolve(__dirname, ".."), elements = new Map(), storage = new Map();
function element(id) {
  if (!elements.has(id)) {
    const classes = new Set();
    elements.set(id, { value: id === "quiz-limit" ? "10" : id === "quiz-mode" ? "el-ru" : "all", innerHTML: "", textContent: "", dataset: {}, style: {}, classes,
      classList: { add: n => classes.add(n), remove: n => classes.delete(n), toggle: (n, enabled) => enabled ? classes.add(n) : classes.delete(n) },
      setAttribute() {}, querySelectorAll: () => [] });
  }
  return elements.get(id);
}
const files = ["words", "verbs", "adverbs", "phrases", "professions", "nationalities", "months", "weekdays", "conjugations", "past-conjugations"];
const fixture = { data: Object.fromEntries(files.map(name => [name, JSON.parse(fs.readFileSync(path.join(root, "data", name + ".json"), "utf8"))])),
  situations: JSON.parse(fs.readFileSync(path.join(root, "data/situations.json"), "utf8")), sets: JSON.parse(fs.readFileSync(path.join(root, "data/verb-sets.json"), "utf8")) };
fixture.data.phrases.find(card => card.id === "phrase-2026103115").examples = [{ greek: "Έχω δίκιο ή κάνω λάθος;", russian: "Я прав или ошибаюсь?" }];
const ctx = vm.createContext({ console, Date, Math, Map, Set, JSON, fixture,
  localStorage: { getItem: k => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, v), removeItem: k => storage.delete(k) },
  document: { getElementById: element, querySelectorAll: () => [], querySelector: () => element("selector") }, window: { scrollTo() {} },
  alert: m => { throw Error(m); } });
const source = fs.readFileSync(path.join(root, "app.js"), "utf8");
vm.runInContext(fs.readFileSync(path.join(root, "game-core.js"), "utf8"), ctx);
vm.runInContext(source.slice(0, source.indexOf('document.addEventListener("click"')), ctx);
const run = code => vm.runInContext(code, ctx);
run(`state.data = fixture.data; state.verbSets = fixture.sets; state.situations = fixture.situations;
     openCategory("important-phrases"); state.selectedCards = new Set(["phrase-2026103115"]); openQuizSetup(true);`);
// Preserve an ordinary in-progress test while starting a self-assessment.
element("quiz-kind").value = "choice"; run("beginQuiz()");
const ordinary = storage.get("greek-a1-active-quiz"); assert.ok(ordinary);
run("openQuizSetup(true)"); element("quiz-kind").value = "self"; run("updateQuizSetup(); beginQuiz()");
assert.equal(run("state.quizDeck.length"), 1);
assert.equal(element("quiz-question").textContent, "Έχω δίκιο.");
assert.ok(!element("quiz-feedback").textContent.includes("Я прав"));
assert.match(element("quiz-note").textContent, /Έχω δίκιο ή κάνω λάθος/);
assert.doesNotMatch(element("quiz-note").textContent, /Я прав или ошибаюсь/);
assert.equal(storage.get("greek-a1-active-quiz"), ordinary);
run("answerSelfQuiz(false)");
assert.match(element("quiz-feedback").textContent, /Я прав/);
assert.match(element("quiz-note").textContent, /Я прав или ошибаюсь/);
assert.ok(!element("quiz-note").classes.has("hidden"));
assert.equal(run('progress.practice["phrase-2026103115"].answers'), 1);
assert.equal(run('progress.practice["phrase-2026103115"].correct'), 0);
assert.equal(run('progress.practice["phrase-2026103115"].lastSource'), "self");
assert.ok(run('progress.mistakes.includes("phrase-2026103115")'));
run("answerSelfQuiz(true); answerSelfQuiz(true)");
assert.equal(run('progress.practice["phrase-2026103115"].answers'), 1);
assert.equal(run('progress.practice["phrase-2026103115"].correct'), 1);
assert.ok(!run('progress.mistakes.includes("phrase-2026103115")'));
run("restoreQuiz('self')");
assert.equal(run("state.answered"), true);
assert.match(element("quiz-feedback").textContent, /самооценка: знаю/);
assert.equal(storage.get("greek-a1-active-quiz"), ordinary);
run("answerSelfQuiz(false); finishQuiz()");
assert.match(element("quiz-result-score").textContent, /Самооценка: знаю 0, не знаю 1/);
assert.equal(storage.has("greek-a1-active-self-quiz"), false);
assert.equal(storage.get("greek-a1-active-quiz"), ordinary);
run("startQuiz(state.quizDeck.filter(item => state.session.answers.some(a => a.key === quizKey(item) && !a.correct)), state.quizScope, state.session.seen)");
assert.equal(run("state.quizDeck[0].card.id"), "phrase-2026103115");
assert.ok(storage.has("greek-a1-active-self-quiz"));
// A later result from a different session remains the latest result after correcting an older answer.
run(`answerSelfQuiz(false); restoreQuiz("choice"); answerQuiz({dataset:{correct:"true"},classList:{add(){}}}); restoreQuiz("self"); answerSelfQuiz(true);`);
assert.equal(run('progress.practice["phrase-2026103115"].lastCorrect'), true);
assert.notEqual(run('progress.practice["phrase-2026103115"].lastSource'), "self");
// Self mode has no distractor requirement, works for a one-card deck and respects filters.
run(`openCategory("verbs"); state.deck = state.deck.slice(0,1); openQuizSetup();`);
element("quiz-kind").value = "self"; run("updateQuizSetup()");
assert.match(element("quiz-setup-summary").textContent, /1 доступных вопросов из 1/);
element("quiz-pool").value = "unpracticed"; run("beginQuiz(); answerSelfQuiz(false)");
assert.equal(run("state.quizDeck.length"), 1);
run("openQuizSetup();"); element("quiz-kind").value = "self"; element("quiz-pool").value = "mistakes"; run("updateQuizSetup(); beginQuiz()");
assert.equal(run("state.quizDeck.length"), 1);
// Subsequent batches stay inside the originally requested error filter.
run(`openCategory("verbs"); state.deck = state.deck.slice(0, 20); state.deck.forEach((card, i) => {
       progress.practice[card.id] = {answers: 1, correct: i < 15 ? 0 : 1, lastCorrect: i >= 15};
     }); openQuizSetup();`);
element("quiz-kind").value = "self"; element("quiz-pool").value = "mistakes";
run("updateQuizSetup(); beginQuiz()");
assert.equal(run("state.quizScope.length"), 15);
assert.equal(run("state.quizDeck.length"), 10);
run(`for (var i = 0; i < state.quizDeck.length; i++) { state.quizIndex = i; answerSelfQuiz(true); }
     finishQuiz(); var seenBatch = new Set(state.session.seen); startQuiz(state.quizScope.filter(item => !seenBatch.has(quizKey(item))), state.quizScope, [...seenBatch]);`);
assert.equal(run("state.quizDeck.length"), 5);
assert.ok(run("state.quizDeck.every(item => state.quizScope.includes(item) && !seenBatch.has(quizKey(item)))"));
// Each selected conjugation produces six independently scored forms.
element("quiz-pool").value = "all";
run(`openCategory("passive-a2-forms"); state.selectedCards = new Set([state.deck[0].id]); openQuizSetup(true);`);
element("quiz-kind").value = "self"; run("updateQuizSetup(); beginQuiz(); answerSelfQuiz(false)");
assert.equal(run("state.quizScope.length"), 6);
assert.ok(run("quizKey(state.quizDeck[0]).includes(':')"));
assert.equal(run("progress.practice[quizKey(state.quizDeck[0])].lastSource"), "self");
// Situational phrases remain selectable in self-assessment, even though ordinary situational tests exclude them.
run(`state.selectedSituations = new Set(["rental"]); openSelectedSituations(); state.selectedCards = new Set(["phrase-2026103115"]);
     state.selectedCards = new Set([state.deck.find(card => card.type === "phrases").id]); openQuizSetup(true);`);
element("quiz-kind").value = "self"; run("updateQuizSetup(); beginQuiz()");
assert.equal(run("state.quizDeck[0].card.type"), "phrases");
// Reverse self-assessment hides the Greek answer and speech until either response.
run(`openCategory("important-phrases"); state.selectedCards = new Set(["phrase-2026103115"]); openQuizSetup(true);`);
element("quiz-kind").value = "self"; element("quiz-mode").value = "ru-el";
run("updateQuizSetup(); beginQuiz()");
assert.ok(!element("quiz-direction-setting").classes.has("hidden"));
assert.match(element("quiz-question").textContent, /Я прав/);
assert.ok(!element("quiz-feedback").textContent.includes("Έχω"));
assert.ok(element("quiz-note").classes.has("hidden"));
assert.ok(element("quiz-speak-button").classes.has("hidden"));
assert.equal(run("state.quizSpokenText"), "");
assert.equal(storage.get("greek-a1-self-quiz-direction"), "ru-el");
assert.equal(storage.get("greek-a1-quiz-direction"), "el-ru");
run("answerSelfQuiz(false)");
assert.match(element("quiz-feedback").textContent, /Έχω δίκιο/);
assert.ok(!element("quiz-speak-button").classes.has("hidden"));
assert.equal(run("state.quizSpokenText"), "Έχω δίκιο.");
const countBeforeCorrection = run('progress.practice["phrase-2026103115"].answers');
run("answerSelfQuiz(true); restoreQuiz('self')");
assert.equal(run('progress.practice["phrase-2026103115"].answers'), countBeforeCorrection);
assert.equal(run("state.quizMode"), "ru-el");
assert.match(element("quiz-feedback").textContent, /Έχω δίκιο/);
assert.ok(!element("quiz-speak-button").classes.has("hidden"));
// Legacy self sessions without a direction open as Greek to Russian.
const legacy = JSON.parse(storage.get("greek-a1-active-self-quiz")); delete legacy.mode;
storage.set("greek-a1-active-self-quiz", JSON.stringify(legacy)); run("restoreQuiz('self')");
assert.equal(run("state.quizMode"), "el-ru");
assert.equal(element("quiz-question").textContent, "Έχω δίκιο.");
// Reverse form questions use the specific Russian and Greek form.
run(`openCategory("passive-a2-forms"); state.selectedCards = new Set([state.deck[0].id]); openQuizSetup(true);`);
element("quiz-kind").value = "self"; element("quiz-mode").value = "ru-el";
run("updateQuizSetup(); beginQuiz()");
run(`state.quizDeck[0].card.formExamples = { [state.quizDeck[0].pronoun]: [{greek: "Παράδειγμα με τη μορφή.", russian: "Пример с формой."}] }; renderQuestion();`);
assert.equal(element("quiz-question").textContent, run("state.quizDeck[0].russian"));
assert.ok(element("quiz-speak-button").classes.has("hidden"));
assert.ok(element("quiz-note").classes.has("hidden"));
run("answerSelfQuiz(true)");
assert.equal(run("state.quizSpokenText"), run("state.quizDeck[0].form"));
assert.ok(element("quiz-feedback").textContent.includes(run("state.quizDeck[0].form")));
assert.match(element("quiz-note").textContent, /Παράδειγμα με τη μορφή.*Пример с формой/s);
// Mixed alternates per question; subsequent batches retain direction even if the setup changes.
run(`openCategory("verbs"); state.deck = state.deck.slice(0, 12); openQuizSetup();`);
element("quiz-kind").value = "self"; element("quiz-mode").value = "mixed";
run("updateQuizSetup(); beginQuiz()");
assert.equal(element("quiz-question").textContent, run("state.quizDeck[0].card.greek"));
run("state.quizIndex = 1; renderQuestion()");
assert.equal(element("quiz-question").textContent, run("state.quizDeck[1].card.russian"));
assert.ok(element("quiz-speak-button").classes.has("hidden"));
run("answerSelfQuiz(false)");
element("quiz-mode").value = "el-ru";
run("startQuiz([state.quizDeck[1]], state.quizScope, state.session.seen, state.session.mode)");
assert.equal(run("state.quizMode"), "mixed");
// Correction of an older migrated answer must not overwrite a later event.
run(`var canonicalId = fixture.data.verbs[0].id; state.aliases = {"retired-test": canonicalId};
     progress.practice = {"retired-test": {answers: 1, correct: 0, lastCorrect: false, lastAt: "2020", lastEventId: "migrated:0"},
       [canonicalId]: {answers: 1, correct: 1, lastCorrect: true, lastAt: "2021", lastEventId: "later:0"}};
     localStorage.setItem(SELF_QUIZ_STORAGE, JSON.stringify({id: "migrated", kind: "self", category: "verbs", mode: "el-ru", keys: ["retired-test", canonicalId], scopeKeys: ["retired-test", canonicalId], candidateKeys: [canonicalId], seen: ["retired-test"], answers: [{key:"retired-test", correct:false}], index: 0}));
     migrateProgress(); restoreQuiz("self"); answerSelfQuiz(true);`);
assert.equal(run("progress.practice[canonicalId].answers"), 2);
assert.equal(run("progress.practice[canonicalId].correct"), 2);
assert.equal(run("progress.practice[canonicalId].lastEventId"), "later:0");
// The source dialogue is view-only; its short sourced utterances remain selectable.
run(`openCategory("phrases"); state.selectedCards = new Set(["phrase-2026111000", state.deck.find(c => c.sourceId === "phrase-2026111000").id]); openQuizSetup(true);`);
for (const kind of ["choice", "self"]) {
  element("quiz-kind").value = kind; run("updateQuizSetup()");
  assert.ok(run('state.quizScope.every(item => item.card.id !== "phrase-2026111000")'));
  assert.ok(run('state.quizScope.some(item => item.card.sourceId === "phrase-2026111000")'));
}
// Static UI invariant: mode selector belongs to quiz setup, not game setup.
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
assert.ok(html.indexOf('id="quiz-kind"') > html.indexOf('id="quiz-setup"'));
assert.ok(html.indexOf('id="quiz-kind"') < html.indexOf('id="quiz"'));
// Named sets survive storage, accept cards from other sections, and restore mixed forms.
run('openCategory("dictionary"); state.selectedCards = new Set([state.deck[0].id]);');
element("set-name").value = "Мой урок";
run('saveSelectionSet(); var setId = readSavedSets()[0].id;');
assert.equal(run("readSavedSets().length"), 1);
run('openCategory("adverbs"); state.selectedCards = new Set([state.deck[0].id]); saveSelectionSet(setId); saveSelectionSet(setId);');
assert.equal(run("readSavedSets()[0].cardIds.length"), 2);
run('openCategory("past-conjugations"); state.selectedCards = new Set([state.deck[0].id]); saveSelectionSet(setId); openSavedSet(setId); openQuizSetup();');
element("quiz-kind").value = "self";
element("quiz-pool").value = "all";
run("updateQuizSetup(); beginQuiz()");
assert.ok(run('state.quizScope.some(item => item.pronoun)'));
assert.ok(run('state.quizScope.some(item => item.card.type === "adverbs")'));
const setQuestions = run("state.quizDeck.length");
run('restoreQuiz("self")');
assert.equal(run("state.quizDeck.length"), setQuestions);
run('openSavedSet(setId); state.selectedCards = new Set([state.deck[0].id]); removeSavedSetSelection();');
assert.equal(run("readSavedSets()[0].cardIds.length"), 2);
run('var previousSetIds = readSavedSets()[0].cardIds; state.aliases[previousSetIds[0]] = state.data.words[0].id;');
assert.ok(run('savedSetCards(readSavedSets()[0]).some(card => card.id === state.data.words[0].id)'));
run('delete state.aliases[previousSetIds[0]];');
run('openCategory("verbs"); state.selectedCards = new Set([state.deck[0].id]);');
element("set-name").value = "Другой набор";
run("saveSelectionSet()");
assert.equal(run("readSavedSets().length"), 2);
assert.equal(run("readSavedSets()[0].cardIds.length"), 2);
assert.equal(run("readSavedSets()[1].cardIds.length"), 1);
storage.set("greek-a1-saved-sets", "invalid-json");
assert.equal(run("readSavedSets().length"), 0);
// The entertainment situation combines themed words and explicitly linked verbs.
run('state.selectedSituations = new Set(["entertainment"]); state.situationType = "all";');
assert.ok(run('situationDeck().some(card => card.id === "word-entertainment-20270101-thriller")'));
assert.ok(run('situationDeck().some(card => card.id === "verb-entertainment-20270101-fun")'));
assert.ok(run('situationDeck().some(card => card.id === "verb-8d84ba6d0b")'));
// Family vocabulary appears in the existing meeting situation through its collection.
run('state.selectedSituations = new Set(["meeting"]); state.situationType = "all";');
assert.ok(run('situationDeck().some(card => card.id === "word-familylesson-20270101-brother")'));
assert.ok(run('situationDeck().some(card => card.id === "word-familylesson-20270101-aunt")'));
console.log("OK: self assessment, correction, independent sessions, filters, forms, situational phrases and saved sets");
