#!/usr/bin/env node
// Exercise the real PWA quiz functions without a browser or external packages.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");
const elements = new Map();
const storage = new Map();
function element(id) {
  if (!elements.has(id)) elements.set(id, {
    value: id === "quiz-limit" ? "10" : id === "quiz-mode" ? "ru-el" : "all",
    innerHTML: "", textContent: "", dataset: {}, style: {},
    classList: { toggle() {}, add() {}, remove() {} },
    setAttribute() {}, querySelectorAll() { return []; },
  });
  return elements.get(id);
}
const context = vm.createContext({
  console, Date, Map, Set, Math, JSON,
  localStorage: {
    getItem: key => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
    removeItem: key => storage.delete(key),
  },
  window: { scrollTo() {} },
  document: {
    getElementById: element,
    querySelectorAll: () => [],
    querySelector: () => element("selector"),
  },
  alert: message => { throw new Error(message); },
  fixture: {
    data: Object.fromEntries(["words", "verbs", "adverbs", "phrases", "professions", "nationalities", "months", "weekdays", "conjugations", "past-conjugations"]
      .map(name => [name, JSON.parse(fs.readFileSync(path.join(root, "data", name + ".json"), "utf8"))])),
    sets: JSON.parse(fs.readFileSync(path.join(root, "data/verb-sets.json"), "utf8")),
    situations: JSON.parse(fs.readFileSync(path.join(root, "data/situations.json"), "utf8")),
  },
});
const source = fs.readFileSync(path.join(root, "app.js"), "utf8");
vm.runInContext(fs.readFileSync(path.join(root, "game-core.js"), "utf8"), context);
vm.runInContext(source.slice(0, source.indexOf('document.addEventListener("click"')), context);
const run = code => vm.runInContext(code, context);
run("state.data = fixture.data; state.verbSets = fixture.sets;");
const expectedVerbs = context.fixture.sets.find(set => set.id === "passive-a2").verbIds.length;
run('state.category = "important-phrases"; state.deck = getDeck("important-phrases");');
assert.ok(run("state.deck.length >= 10"));
assert.ok(run('state.deck.some(card => card.id === "phrase-2026103115")'));
assert.ok(run('state.deck.every(card => card.type === "phrases" && card.important === true)'));
run(`var greeting = state.deck.find(card => card.id === "phrase-72af7a54a5");
     var wellbeing = state.deck.find(card => card.id === "phrase-01e34a099b");`);
for (const direction of ["el-ru", "ru-el"]) assert.equal(run('quizCandidates({card:greeting}, [{card:wellbeing}], ' + JSON.stringify(direction) + ').length'), 0);
for (const direction of ["el-ru", "ru-el", "mixed"]) {
  run(`openCategory("important-phrases"); state.selectedCards = new Set(["phrase-2026103115"]); openQuizSetup(true);`);
  element("quiz-mode").value = direction;
  run("beginQuiz()");
  assert.equal(run("state.quizDeck.length"), 1);
  assert.equal(run("state.quizDeck[0].card.id"), "phrase-2026103115");
  assert.ok(element("quiz-options").innerHTML.includes('data-correct="false"'));
  run("restoreQuiz()");
  assert.equal(run("state.quizDeck[0].card.id"), "phrase-2026103115");
  assert.equal(run("state.quizMode"), direction);
}
const numbers = context.fixture.data.words.filter(card => card.numeralKind);
assert.equal(numbers.filter(card => card.numeralKind === "cardinal").length, 49);
assert.equal(numbers.filter(card => card.numeralKind === "ordinal").length, 49);
assert.ok(numbers.some(card => card.id === "numeral-cardinal-1000000000"));
run('state.category = "numerals"; state.deck = getDeck("numerals");');
assert.equal(run("state.deck.length"), 98);
assert.ok(run('state.deck.every(card => card.partOfSpeech === "numeral")'));
for (const category of ["dictionary", "all", "new", "words"]) {
  run("state.category = " + JSON.stringify(category) + "; state.deck = getDeck(state.category);");
  assert.ok(run('state.deck.every(card => card.partOfSpeech !== "numeral")'), category);
  assert.ok(run('state.deck.some(card => card.type === "words")'), category);
}
// All three quiz modes must filter numbers even in a legacy mixed selection.
for (const kind of ["choice", "self", "write"]) {
  run('state.category = "dictionary"; state.deck = allCards(); state.quizSelectedOnly = false;');
  element("quiz-kind").value = kind;
  run("updateQuizSetup()");
  assert.ok(run('state.quizScope.every(item => item.card.partOfSpeech !== "numeral")'), kind);
  run('state.category = "numerals"; state.deck = getDeck("numerals"); updateQuizSetup();');
  assert.equal(run("state.quizScope.length"), numbers.length, kind);
}
run('state.category = "words"; state.deck = getDeck("words");');
assert.ok(run('state.deck.every(card => card.partOfSpeech !== "numeral")'));
run('state.category = "words"; state.deck = allCards(); state.quizCandidatePool = quizItems(quizMaterialCards(state.deck));');
assert.ok(run('state.quizCandidatePool.every(item => item.card.partOfSpeech !== "numeral")'));
assert.ok(expectedVerbs > 0);
assert.equal(run('getDeck("passive-a2").length'), expectedVerbs);
assert.equal(run('getDeck("passive-a2-forms").length'), expectedVerbs);
assert.equal(run('getDeck("passive-a2").every(card => card.type === "verbs")'), true);
assert.equal(run('getDeck("passive-a2-forms").every(card => card.type === "conjugations")'), true);

for (const category of ["passive-a2", "passive-a2-forms"]) {
  run('state.category = ' + JSON.stringify(category) + '; state.deck = getDeck(state.category); state.quizScope = quizItems(state.deck); state.quizCandidatePool = state.quizScope;');
  const count = category.endsWith("-forms") ? expectedVerbs * 6 : expectedVerbs;
  assert.equal(run("state.quizScope.length"), count);
  assert.equal(run("eligibleQuizItems(state.quizScope).length"), count);
  for (const direction of ["el-ru", "ru-el", "mixed"]) {
    element("quiz-mode").value = direction;
    run("startQuiz(state.quizScope)");
    assert.equal(run("state.quizDeck.length"), 10);
    assert.equal(run("new Set(state.session.keys).size"), 10);
    assert.equal(run("state.quizDeck.every(item => state.quizScope.includes(item))"), true);
    if (category.endsWith("-forms") && direction === "ru-el") {
      assert.equal(element("quiz-question").textContent, run("state.quizDeck[0].russian"));
      assert.equal(run("state.quizAnswer"), run("state.quizDeck[0].form"));
    }
    run("answerQuiz({dataset:{correct:'false'}, classList:{add(){}}})");
    assert.equal(run("progress.practice[quizKey(state.quizDeck[0])].lastCorrect"), false);
    // Reset the selector like a real reload, then restore the recorded mode.
    element("quiz-mode").value = "el-ru";
    run("restoreQuiz()");
    assert.equal(element("quiz-mode").value, direction);
    assert.equal(run("state.answered"), true);
    for (let i = 1; i < 10; i++) {
      run("state.quizIndex = " + i + "; renderQuestion(); answerQuiz({dataset:{correct:'true'},classList:{add(){}}});");
    }
    run("finishQuiz()");
    assert.match(element("quiz-result-score").textContent, /^9 из 10/);
    if (category.endsWith("-forms")) {
      assert.ok(element("quiz-result-errors").innerHTML.includes(run("state.quizDeck[0].form")));
      assert.ok(element("quiz-result-errors").innerHTML.includes(run("state.quizDeck[0].russian")));
    }
    assert.equal(storage.has("greek-a1-active-quiz"), false);
    assert.equal(run("state.quizScope.filter(item => progress.practice[quizKey(item)]?.lastCorrect === false).length >= 1"), true);
    run("var previousKeys = new Set(state.session.seen); startQuiz(state.quizScope.filter(item => !previousKeys.has(quizKey(item))), state.quizScope, [...previousKeys]);");
    assert.equal(run("state.session.keys.some(key => previousKeys.has(key))"), false);
    // Lexical binding is reused between cases.
    run("previousKeys.clear()");
  }
}
const rental = context.fixture.data.conjugations.find(card => card.greek === "Ενοικιάζομαι / νοικιάζομαι");
run(`state.situations = fixture.situations; state.selectedSituations = new Set(["rental"]);
     state.listQuery = "old search"; $("word-list-search").value = "old search"; openSelectedSituations();`);
assert.equal(run("state.listQuery"), "");
assert.equal(element("word-list-search").value, "");
assert.ok(run("state.deck.length") > context.fixture.situations.find(item => item.id === "rental").cardIds.length);
assert.equal(run("new Set(state.deck.map(card => card.id)).size"), run("state.deck.length"));
assert.equal(Object.keys(rental.forms).length, 6);
assert.equal(rental.forms["εμείς"], "ενοικιαζόμαστε / νοικιαζόμαστε");
assert.ok(rental.note.includes("Первое и второе лицо"));
run(`var feels = allCards().find(card => card.type === "verbs" && card.greek === "Νιώθω");
     var senses = allCards().find(card => card.type === "verbs" && card.greek === "Αισθάνομαι");
     var rents = allCards().find(card => card.type === "verbs" && card.greek === "Ενοικιάζω / νοικιάζω");
     var takes = allCards().find(card => card.type === "verbs" && card.greek === "Βγάζω");`);
for (const direction of ["el-ru", "ru-el"]) {
  assert.equal(run('quizCandidates({card:feels},[{card:senses}], ' + JSON.stringify(direction) + ').length'), 0);
  assert.equal(run('quizCandidates({card:rents},[{card:takes}], ' + JSON.stringify(direction) + ').length'), 0);
}
for (const expression of ["δίπλα σε", "κοντά σε", "μέσα σε", "πάνω σε", "ανάμεσα σε", "πίσω από", "μπροστά από", "απέναντι από", "πάνω από", "κάτω από", "μακριά από", "έξω από"]) {
  assert.ok(context.fixture.data.adverbs.some(card => card.greek.toLowerCase().split(/\s*\/\s*/).includes(expression)), expression + " missing");
}
assert.ok(context.fixture.data.adverbs.some(card => card.greek.includes("πάνω σε") && card.greek.includes("πάνω από")));
assert.ok(context.fixture.data.adverbs.some(card => card.greek.includes("μέσα σε") && card.greek.includes("μέσα από")));
// A single selected word draws distractors from its original section, not from the selection.
run(`openCategory("verbs"); state.selectedCards = new Set([state.deck[0].id]); openQuizSetup(true);`);
assert.equal(run("state.quizScope.length"), 1);
assert.ok(run("state.quizCandidatePool.length") > 1);
assert.equal(run("eligibleQuizItems(state.quizScope, state.quizCandidatePool).length"), 1);
element("quiz-mode").value = "mixed";
run("beginQuiz()");
assert.equal(run("state.quizDeck.length"), 1);
assert.equal(run("state.session.candidateKeys.length"), run("state.quizCandidatePool.length"));
assert.ok(element("quiz-options").innerHTML.includes('data-correct="false"'));
run("restoreQuiz()");
assert.equal(run("state.quizScope.length"), 1);
assert.ok(run("state.quizCandidatePool.length") > 1);
run(`progress.practice[quizKey(state.quizScope[0])] = {answers: 1, correct: 0, lastCorrect: false};`);
element("quiz-pool").value = "unpracticed";
run("beginQuiz()");
assert.match(element("quiz-setup-summary").textContent, /Нет карточек для выбранного фильтра/);
element("quiz-pool").value = "mistakes";
run("beginQuiz()");
assert.equal(run("state.quizDeck.length"), 1);
element("quiz-pool").value = "all";
run(`state.quizScope = state.quizScope.slice(0, 1); state.quizCandidatePool = state.quizScope; beginQuiz();`);
assert.match(element("quiz-setup-summary").textContent, /Нет однозначных вопросов/);
run(`state.category = "passive-a2-forms"; state.deck = getDeck(state.category);
     state.selectedCards = new Set([state.deck[0].id]); openQuizSetup(true);`);
assert.equal(run("state.quizScope.length"), 6);
assert.ok(run("state.quizCandidatePool.length") > 6);
run(`state.category = "numerals"; state.deck = getDeck("numerals");
     state.selectedCards = new Set([state.deck.find(card => card.numeralKind === "cardinal").id]); openQuizSetup(true);`);
assert.ok(run('quizCandidates(state.quizScope[0], state.quizCandidatePool, "el-ru").every(item => item.card.numeralKind === "cardinal")'));
run('state.category = "situations"; state.situations = fixture.situations; state.selectedSituations = new Set(["rental"]); state.situationType = "all"; state.deck = situationDeck();');
assert.ok(run('state.deck.some(card => card.id === "numeral-ordinal-1")'));
assert.ok(run('quizMaterialCards(state.deck).some(card => card.id === "numeral-ordinal-1")'));
run(`state.category = "verbs"; state.deck = getDeck("verbs"); state.selectedCards.clear();
     state.selectedCards.add(state.deck[0].id); state.listQuery = "несуществующий поиск"; renderWordList();`);
assert.equal(run("state.selectedCards.size"), 1);
run(`state.quizCandidatePool = []; state.quizScope = quizItems(state.deck); startQuiz(state.quizScope);
     delete state.session.candidateKeys; saveQuizSession(); restoreQuiz();`);
assert.equal(run("state.quizCandidatePool.length"), run("state.quizScope.length"));
console.log(`OK: both A2 modes, ${expectedVerbs} verbs / ${expectedVerbs * 6} forms, all directions, progress, restore, non-repeating batches and synonym exclusion`);
