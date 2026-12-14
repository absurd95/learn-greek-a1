#!/usr/bin/env node
const assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const root = path.resolve(__dirname, ".."), elements = new Map(), storage = new Map();
function element(id) {
  if (!elements.has(id)) { const classes = new Set(); elements.set(id, { value: id === "quiz-limit" ? "all" : id === "quiz-mode" ? "el-ru" : "all", textContent: "", innerHTML: "", dataset: {}, style: {}, classes,
    classList: { add: n => classes.add(n), remove: n => classes.delete(n), toggle: (n, enabled) => enabled ? classes.add(n) : classes.delete(n) }, setAttribute() {}, querySelectorAll: () => [] }); }
  return elements.get(id);
}
const names = ["words", "verbs", "adverbs", "phrases", "professions", "nationalities", "months", "weekdays", "conjugations", "past-conjugations"];
const fixture = Object.fromEntries(names.map(name => [name, JSON.parse(fs.readFileSync(path.join(root, "data", name + ".json"), "utf8"))]));
const sets = JSON.parse(fs.readFileSync(path.join(root, "data/verb-sets.json"), "utf8"));
const ctx = vm.createContext({ fixture, sets, console, Date, Math, Map, Set, JSON,
  localStorage: { getItem: k => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, v), removeItem: k => storage.delete(k) },
  document: { getElementById: element, querySelectorAll: () => [], querySelector: () => element("selector") }, window: { scrollTo() {} }, alert: m => { throw Error(m); } });
vm.runInContext(fs.readFileSync(path.join(root, "game-core.js"), "utf8"), ctx);
const source = fs.readFileSync(path.join(root, "app.js"), "utf8");
vm.runInContext(source.slice(0, source.indexOf('document.addEventListener("click"')), ctx);
const run = code => vm.runInContext(code, ctx);
run('state.data = fixture; state.verbSets = sets; openCategory("past-conjugations"); openQuizSetup()');
assert.equal(element("quiz-past-forms").value, "first");
assert.ok(run('state.quizScope.length > 10 && state.quizScope.every(item => item.card.tense === "aorist" && item.pronoun === firstPersonOrImpersonal(item.card))'));
assert.ok(run('state.quizScope.some(item => item.form === "συνέβη")'));
const lessonAorists = 'αγοράζω:αγόρασα απαντάω:απάντησα αρχίζω:άρχισα βάζω:έβαλα βγαίνω:βγήκα βλέπω:είδα γεννιέμαι:γεννήθηκα γνωρίζω:γνώρισα γράφω:έγραψα γυρίζω:γύρισα διαβάζω:διάβασα δουλεύω:δούλεψα θέλω:θέλησα θυμάμαι:θυμήθηκα κάνω:έκανα κατεβαίνω:κατέβηκα λέω:είπα μαθαίνω:έμαθα μεγαλώνω:μεγάλωσα μπαίνω:μπήκα παντρεύομαι:παντρεύτηκα παραγγέλνω:παράγγειλα παίρνω:πήρα πεθαίνω:πέθανα πηγαίνω:πήγα πλένω:έπλυνα ρωτάω:ρώτησα σκουπίζω:σκούπισα σπουδάζω:σπούδασα συμπληρώνω:συμπλήρωσα συνεχίζω:συνέχισα ταξιδεύω:ταξίδεψα τελειώνω:τελείωσα τρώω:έφαγα φέρνω:έφερα φτάνω:έφτασα φοράω:φόρεσα'.split(' ');
const firstForms = run('state.quizScope.map(item => [item.card.greek, item.form])');
assert.equal(lessonAorists.length, 37);
for (const pair of lessonAorists) {
  const [verb, past] = pair.split(':');
  const forms = firstForms.find(([greek]) => greek.toLowerCase().split(/\s*\/\s*/).includes(verb))?.[1];
  assert.ok(forms?.split(/\s*\/\s*/).includes(past), pair);
}
assert.ok(firstForms.every(([, form]) => !['ήμουν', 'είχα'].includes(form)));
assert.ok(run('eligibleQuizItems(state.quizScope).every(item => item.card.tense === "aorist")'));
assert.ok(run('state.quizScope.some(item => item.form === "γεννήθηκα" && presentHint(item.card) === "γεννιέμαι")'));
for (const form of ["έπιασα", "έσωσα", "έσβησα", "έσπασα", "φόρεσα"]) {
  assert.ok(firstForms.some(([, past]) => past.split(/\s*\/\s*/).includes(form)), form);
}
element("quiz-past-forms").value = "all"; run("updateQuizSetup()");
assert.ok(run('state.quizScope.some(item => item.card.tense === "imperfect" && item.form === "ήμουν") && state.quizScope.some(item => item.card.tense === "imperfect" && item.form === "είχα")'));
element("quiz-past-forms").value = "first"; run("updateQuizSetup()");
run('beginQuiz()');
assert.ok(run('state.quizDeck.length > 0 && state.quizDeck.every(item => item.pronoun === firstPersonOrImpersonal(item.card))'));
run('state.selectedCards = new Set([state.deck.find(card => card.tense === "aorist" && card.forms["εγώ"]).id]); openQuizSetup(true)');
element("quiz-kind").value = "self";
for (const mode of ["el-ru", "ru-el", "mixed"]) {
  element("quiz-mode").value = mode; run("updateQuizSetup(); beginQuiz()");
  assert.equal(run("state.quizDeck.length"), 1);
  assert.ok(!element("quiz-note").textContent.includes("Настоящее:"));
  run('answerSelfQuiz(false); restoreQuiz("self")');
  assert.match(element("quiz-note").textContent, /Настоящее: /);
  const answers = run("progress.practice[quizKey(state.quizDeck[0])].answers");
  run("answerSelfQuiz(true)");
  assert.ok(!element("quiz-note").textContent.includes("Настоящее:"));
  assert.equal(run("progress.practice[quizKey(state.quizDeck[0])].answers"), answers);
}
element("quiz-past-forms").value = "all"; run("updateQuizSetup()");
for (const mode of ["el-ru", "ru-el", "mixed"]) {
  element("quiz-mode").value = mode; run("updateQuizSetup(); beginQuiz()");
  assert.equal(run("state.quizDeck.length"), 6);
  const example = run("state.quizDeck[0].card.formExamples[state.quizDeck[0].pronoun][0]");
  if (mode === "ru-el") { assert.ok(element("quiz-note").classes.has("hidden")); assert.ok(element("quiz-speak-button").classes.has("hidden")); }
  else { assert.ok(element("quiz-note").textContent.includes(example.greek)); assert.ok(!element("quiz-note").textContent.includes(example.russian)); }
  run("answerSelfQuiz(true); restoreQuiz('self')");
  assert.equal(run("state.quizMode"), mode); assert.ok(element("quiz-note").textContent.includes(example.russian));
  assert.equal(run("state.quizDeck.length"), 6);
}
assert.ok(run('Object.keys(progress.practice).every(key => key.startsWith(state.quizDeck[0].card.id + ":"))'));
run(`var pastKey = quizKey(state.quizDeck[0]); var pastCount = progress.practice[pastKey].answers;
     var presentId = fixture.conjugations.find(card => card.greek.toLowerCase() === state.quizDeck[0].card.greek.toLowerCase()).id;
     openCategory("conjugations"); state.selectedCards = new Set([presentId]); openQuizSetup(true);`);
element("quiz-kind").value = "self"; element("quiz-mode").value = "el-ru";
run("updateQuizSetup(); beginQuiz(); answerSelfQuiz(true)");
assert.equal(run("progress.practice[pastKey].answers"), run("pastCount"));
assert.ok(run('quizKey(state.quizDeck[0]).startsWith(presentId + ":")'));
run('openCategory("all"); openQuizSetup()'); element("quiz-kind").value = "self"; run("updateQuizSetup()");
assert.ok(run('state.quizScope.every(item => item.card.type !== "past-conjugations")'));
run('openCategory("irregular");'); assert.ok(run("state.deck.length") >= 9);
run('openCategory("irregular-past");'); assert.ok(run("state.deck.length") >= 9);
// Related verbs must not be offered as misleading distractors in any tense.
run(`var fatVerbs = ["verb-2026111009", "verb-2026111010"].map(id => fixture.verbs.find(c => c.id === id));
     var fatPresent = fatVerbs.map(v => fixture.conjugations.find(c => c.greek.toLowerCase() === v.greek.toLowerCase()));
     var fatPast = fatVerbs.map(v => fixture["past-conjugations"].find(c => c.verbId === v.id));`);
for (const direction of ["el-ru", "ru-el"]) for (const [name, type] of [["fatVerbs", "verbs"], ["fatPresent", "conjugations"], ["fatPast", "past-conjugations"]]) {
  assert.equal(run(`quizCandidates({card:{...${name}[0],type:"${type}"}}, [{card:{...${name}[1],type:"${type}"}}], "${direction}").length`), 0);
}
console.log("OK: past forms, directions, examples, restore and independent keys");
storage.set("greek-a1-self-quiz-direction", "ru-el");
run('openCategory("irregular-aorist"); state.selectedCards = new Set(["past-verb-2026091601"]); openQuizSetup(true); updateQuizSetup(); beginQuiz()');
assert.equal(run('state.quizKind'), 'self');
assert.equal(element('quiz-question').textContent, 'Λέω');
assert.ok(!element('quiz-note').textContent.includes('είπα'));
run('answerSelfQuiz(false); restoreQuiz("self")');
assert.match(element('quiz-feedback').textContent, /είπα/);
assert.equal(run("state.quizSpokenText"), "είπα");
assert.equal(storage.get("greek-a1-self-quiz-direction"), "ru-el");
assert.equal(run('state.quizDeck[0].card.id'), 'past-verb-2026091601');
run('openCategory("irregular-aorist"); state.selectedCards = new Set(["past-verb-20261116008"]); openQuizSetup(true); updateQuizSetup(); beginQuiz()');
assert.equal(element('quiz-question').textContent, 'Συμβαίνει');
run('answerSelfQuiz(false); restoreQuiz("self")');
assert.match(element('quiz-feedback').textContent, /συνέβη/);
const required = 'ακούω μένω ανεβαίνω μπαίνω αρέσω παθαίνω αρρωσταίνω παίρνω βάζω παραγγέλνω βγάζω πεθαίνω βγαίνω πέφτω βλέπω πηγαίνω πάω βρίσκω πίνω δίνω πλένω καίω στέλνω κάνω συμβαίνει καταλαβαίνω τρώω κατεβαίνω υπάρχω κλαίω φέρνω λέω φεύγω μαθαίνω φταίω'.split(' ');
const irregular = sets.find(set => set.id === 'irregular');
for (const name of required) {
  const verb = fixture.verbs.find(card => card.greek.toLowerCase() === name);
  assert.ok(verb && irregular.verbIds.includes(verb.id), name);
  assert.ok(fixture['past-conjugations'].some(card => card.verbId === verb.id), name);
}
run('openCategory("dictionary")');
for (const query of ['ΜΠΙΡΑ', 'μπύρα']) {
  assert.ok(run(`state.listQuery = "${query}"; visibleWordList().visible.some(card => card.id === "word-2026081407")`));
}
assert.ok(run('state.listQuery = "γι\' αυτό"; visibleWordList().visible.some(card => card.id === "word-20261118041")'));

const patterns = ["aorist-a", "aorist-e", "aorist-ax", "aorist-ix"].map(value => ({ value, checked: true }));
element("quiz-aorist-patterns").querySelectorAll = selector => selector === "input:checked" ? patterns.filter(input => input.checked) : patterns;
run('openCategory("aorist-patterns"); openQuizSetup()');
assert.deepEqual(patterns.map(({value}) => sets.find(set => set.id === value).verbIds.length), [10, 11, 3, 4]);
assert.equal(run("state.quizScope.length"), 28);
assert.equal(element("quiz-limit").value, "10");
assert.equal(run('state.quizScope.filter(item => item.card.forms["εγώ"] === "κοίταξα").length'), 1);
assert.ok(run('state.quizScope.some(item => item.card.forms["εγώ"] === "στενοχώρεσα / στενοχώρησα")'));
patterns.forEach(input => input.checked = input.value === "aorist-e");
run("updateQuizSetup()");
assert.equal(run("state.quizScope.length"), 11);
run('var callCard = state.quizScope.find(item => item.card.forms["εγώ"] === "κάλεσα").card; state.selectedCards = new Set([callCard.id]); state.quizSelectedOnly = true; updateQuizSetup(); beginQuiz()');
assert.equal(run("state.quizDeck.length"), 1);
assert.match(element("quiz-question").textContent, /Καλώ — /);
assert.ok(!element("quiz-note").textContent.includes("Κάλεσα"));
run('answerSelfQuiz(false); restoreQuiz("self")');
assert.match(element("quiz-feedback").textContent, /Καλώ → κάλεσα/);
assert.equal(run("state.quizSpokenText"), "κάλεσα");
assert.ok(run('progress.practice[callCard.id + ":pattern-recall"].lastCorrect === false && !progress.practice[callCard.id + ":εγώ"]'));
run('answerSelfQuiz(true)');
assert.ok(run('progress.practice[callCard.id + ":pattern-recall"].answers === 1'));
console.log("OK: aorist pattern groups, selected cards, hidden answer, pronunciation, restore and isolated progress");

fixture["question-forms"] = JSON.parse(fs.readFileSync(path.join(root, "data/question-forms.json"), "utf8"));
run('openCategory("question-forms"); openQuizSetup()');
assert.equal(run('state.deck.length'), 9);
assert.ok(run('state.deck.some(card => card.greek === "ποιος / ποια / ποιο" && card.members.length === 7)'));
assert.ok(run('state.quizScope.some(item => item.card.greek === "ποιον")'));
assert.ok(run('eligibleQuizItems(state.quizScope).some(item => item.card.greek === "πώς")'));
run('state.selectedCards = new Set(["question-form-04"]); openQuizSetup(true)');
element("quiz-kind").value = "self"; element("quiz-mode").value = "ru-el";
run('updateQuizSetup(); beginQuiz()');
assert.equal(run('state.quizDeck.length'), 1);
assert.ok(element("quiz-speak-button").classes.has("hidden"));
run('answerSelfQuiz(false); restoreQuiz("self")');
assert.match(element("quiz-feedback").textContent, /ποιον/);
assert.ok(run('progress.practice["question-form-04"].lastCorrect === false'));
assert.ok(run('getDeck("mistakes").some(card => card.id === "question-form-04")'));
run('state.listQuery = "ποιον"');
assert.ok(run('visibleWordList().visible.some(card => card.greek === "ποιον")'));
console.log("OK: question forms, selected word, translation choices, reverse self-assessment, search and restore");

fixture["quantity-drills"] = JSON.parse(fs.readFileSync(path.join(root, "data/quantity-drills.json"), "utf8"));
run('openCategory("quantity-drills"); state.selectedCards = new Set(["quantity-drill-02"]); openQuizSetup(true); beginQuiz()');
assert.equal(run('state.quizDeck.length'), 1);
assert.match(element("quiz-question").textContent, /___ δουλειά/);
assert.ok(element("quiz-note").classes.has("hidden"));
assert.ok(element("quiz-speak-button").classes.has("hidden"));
assert.match(element("quiz-options").innerHTML, /πολλή/);
run('answerQuiz({dataset:{correct:"false"},classList:{add(){}}}); restoreQuiz("choice")');
assert.match(element("quiz-note").textContent, /πολλή δουλειά/);
assert.equal(run('state.quizSpokenText'), "Έχω πολλή δουλειά.");
assert.ok(run('getDeck("mistakes").some(card => card.id === "quantity-drill-02")'));
assert.ok(run('progress.practice["quantity-drill-02"].lastCorrect === false'));
console.log("OK: quantity cloze, one selected item, answer explanation, audio and restore");
run('openCategory("dictionary"); state.listQuery = "ποιον"');
assert.ok(run('visibleWordList().visible.some(card => card.id === "word-20261118034" && card.note.includes("Ποιοι ήρθαν;"))'));
run('openCategory("question-forms"); state.selectedCards = new Set(["question-form-01"]); openQuizSetup(true)');
assert.equal(run('state.quizScope.length'), 7);
fixture["similar-drills"] = JSON.parse(fs.readFileSync(path.join(root, "data/similar-drills.json"), "utf8"));
run('openCategory("similar-drills"); state.selectedCards = new Set(["similar-drill-1"]); openQuizSetup(true); beginQuiz()');
assert.equal(run('state.quizDeck.length'), 1);
assert.match(element("quiz-options").innerHTML, /ούρα/);
run('answerQuiz({dataset:{correct:"false"},classList:{add(){}}}); restoreQuiz("choice")');
assert.match(element("quiz-note").textContent, /очереди/);
assert.equal(run('state.quizSpokenText'), "Περιμένω στην ουρά του ταμείου.");
assert.ok(run('progress.practice["similar-drill-1"].lastCorrect === false'));
assert.ok(run('getDeck("past-conjugations").some(card => card.forms?.["αυτός / αυτή / αυτό"] === "έβρεξε")'));
console.log("OK: grouped question lookup and selection, similar-word drill and restore, rain aorist");

assert.equal(run('writtenMatch("εβρεξε", "έβρεξε")'), "accent");
assert.equal(run('writtenMatch("ήρθανε", "ήρθαν(ε) / ήρθαν")'), "correct");
assert.equal(run('writtenMatch("βρέχει", "έβρεξε")'), "wrong");
run('openDailyReview(); state.quizScope = state.quizScope.filter(i => i.form === "έβρεξε"); beginQuiz()');
assert.equal(run('state.quizKind'), "write");
assert.match(element("quiz-question").textContent, /Аорист: Βρέχει/);
run('submitWritten("εβρεξε"); restoreQuiz("choice")');
assert.match(element("quiz-feedback").textContent, /ударение/);
assert.equal(run('dueDailyItems(state.quizDeck, "ru-el").length'), 0);
assert.equal(run('dueDailyItems(state.quizDeck, "el-ru").length'), 1);
assert.equal(run('dueDailyItems(state.quizDeck, "ru-el", Date.now() + 601000).length'), 1);
run('openCategory("quantity-drills"); state.selectedCards = new Set(["quantity-drill-02"]); openQuizSetup(true); beginQuiz(); answerQuiz({dataset:{correct:"false"},classList:{add(){}}}); finishQuiz()');
assert.ok(run('relatedClozeItems().some(item => item.card.id === "quantity-review-01")'));
assert.match(element("quiz-result-breakdown").textContent, /согласование/);
run('openCategory("question-forms"); openQuizSetup(); $("quiz-pool").value = "mistakes"; progress.practice["question-form-04"] = {lastCorrect:false}; beginQuiz()');
assert.deepEqual(Array.from(run('state.quizScope.map(quizKey)')), ["question-form-04"]);
run('var table = fixture["past-conjugations"].find(c => c.forms["εγώ"] && c.forms["εσύ"]); progress.practice[table.id + ":εγώ"] = {lastCorrect:false}; progress.practice[table.id + ":εσύ"] = {lastCorrect:true}; updateMistake(table)');
assert.ok(run('progress.mistakes.includes(table.id)'));
console.log("OK: written answers, daily direction and scheduling, fresh contexts, filtered batches and unresolved form errors");

fixture["adverb-drills"] = JSON.parse(fs.readFileSync(path.join(root, "data/adverb-drills.json"), "utf8"));
run('openCategory("adverbs")');
assert.equal(run('adverbTopicFor(state.deck.find(card => card.greek === "Σχεδόν πάντα"))'), "frequency");
assert.equal(run('adverbTopicFor(state.deck.find(card => card.greek === "κοντά σε"))'), "place");
assert.equal(run('adverbTopicFor(state.deck.find(card => card.greek === "πολύ"))'), "degree");
assert.equal(run('adverbPracticeCards("time").length'), 6);
assert.equal(run('adverbPracticeCards("place").length'), 7);
assert.ok(run('adverbPracticeCards("degree").every(card => card.type === "quantity-drills")'));
run('state.category = "adverb-drills"; var drills = adverbPracticeCards("time").map(card => ({card})); state.quizKind = "choice"; state.quizCandidatePool = drills; startQuiz(drills, drills, [], "el-ru")');
assert.equal(run('state.quizDeck.length'), 5);
run('state.quizCandidatePool = drills; startQuiz([drills[0]], [drills[0]], [], "el-ru"); answerQuiz({dataset:{correct:"false"},classList:{add(){}}}); restoreQuiz("choice"); finishQuiz()');
assert.match(element("quiz-note").textContent, /Πότε/);
assert.ok(run('relatedClozeItems().some(item => item.card.id === "adverb-drill-2")'));
assert.ok(run('dueDailyItems(dailyItems(), "ru-el").some(item => item.card.id === "adverb-drill-1")'));
console.log("OK: adverb topic filters, five-question practice, new contexts and daily review");

for (const name of ["future-conjugations", "future-drills"]) fixture[name] = JSON.parse(fs.readFileSync(path.join(root, "data", name + ".json"), "utf8"));
element("quiz-pool").value = "all";
for (const aspect of ["continuous", "simple"]) {
  run(`openCategory("future-${aspect}"); openQuizSetup()`);
  const tables = fixture["future-conjugations"].filter(card => card.aspect === aspect);
  const forms = tables.reduce((count, card) => count + Object.keys(card.forms).length, 0);
  assert.equal(run("state.deck.length"), tables.length);
  assert.equal(run("state.quizScope.length"), forms);
  assert.ok(run(`state.quizScope.every(item => item.card.aspect === "${aspect}" && item.form.startsWith("θα "))`));
  assert.equal(run('state.quizScope.filter(item => item.card.greek === "Βρέχει").length'), 1);
  assert.equal(run('eligibleQuizItems(state.quizScope).length'), forms);
}
run('openCategory("future-simple"); state.selectedCards = new Set(["future-simple-5"]); openQuizSetup(true); $("quiz-kind").value = "self"; $("quiz-mode").value = "ru-el"; $("quiz-limit").value = "all"; updateQuizSetup(); beginQuiz()');
assert.equal(run("state.quizDeck.length"), 6);
assert.ok(!element("quiz-question").textContent.includes("θα"));
run('answerSelfQuiz(false); restoreQuiz("self")');
assert.match(element("quiz-feedback").textContent, /θα αργήσ/);
run('openCategory("future-drills"); openQuizSetup(); beginQuiz()');
assert.match(element("quiz-question").textContent, /___/);
run('answerQuiz({dataset:{correct:"false"},classList:{add(){}}}); restoreQuiz("choice")');
assert.ok(element("quiz-note").textContent);
assert.ok(!run('state.quizSpokenText.includes("___")'));
console.log("OK: future aspects, six-person selection, weather, reverse self-assessment and cloze restore");
