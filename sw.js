const CACHE = "greek-a1-v65";
const ASSETS = ["./","./index.html","./styles.css","./app.js","./game-core.js","./manifest.webmanifest","./icons/icon.svg","./icons/icon-192.png","./icons/icon-512.png","./icons/icon-maskable-512.png","./data/words.json","./data/verbs.json","./data/adverbs.json","./data/phrases.json","./data/professions.json","./data/nationalities.json","./data/months.json","./data/weekdays.json","./data/conjugations.json","./data/collections.json","./data/id-aliases.json","./data/situations.json","./data/verb-sets.json","./assets/grammar/grammar-hero.webp","./assets/grammar/01-greetings-mood.webp","./assets/grammar/02-gender-endings.webp","./assets/grammar/03-final-nu.webp","./assets/grammar/04-pronouns.webp","./assets/grammar/05-names.webp","./assets/grammar/06-professions.webp","./assets/grammar/07-nationalities.webp","./assets/grammar/08-mood-scale.webp","./assets/grammar/09-numbers.webp","./assets/grammar/10-eimai.webp","./assets/grammar/11-movement.webp","./assets/grammar/12-conjugation-types.webp","./assets/grammar/13-time.webp","./assets/grammar/14-duration.webp","./assets/grammar/15-until.webp","./assets/grammar/17-motion-prepositions.webp","./assets/grammar/18-apo-gia.webp","./assets/grammar/19-months-weather.webp","./assets/grammar/20-weather-dialog.webp","./assets/grammar/21-weekdays-routine.webp","./assets/grammar/22-thousands.webp","./assets/grammar/23-duration-phrases.webp","./assets/grammar/24-frequency-scale.webp"];
ASSETS.push("./data/past-conjugations.json");
ASSETS.push("./data/question-forms.json");
ASSETS.push("./data/quantity-drills.json");
ASSETS.push("./data/similar-drills.json");
ASSETS.push("./data/adverb-drills.json");
ASSETS.push("./data/future-conjugations.json", "./data/future-drills.json");
self.addEventListener("install", event => event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS)).then(() => self.skipWaiting())));
self.addEventListener("activate", event => event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith("greek-a1-") && key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim())));
self.addEventListener("fetch", event => {
  if (event.request.method !== "GET" || new URL(event.request.url).origin !== self.location.origin) return;
  event.respondWith(caches.open(CACHE).then(async cache => {
    const cached = await cache.match(event.request);
    if (cached) return cached;
    try { return await fetch(event.request); }
    catch {
      if (event.request.mode === "navigate") return (await cache.match("./index.html")) || Response.error();
      return Response.error();
    }
  }));
});
