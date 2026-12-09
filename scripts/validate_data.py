#!/usr/bin/env python3
"""Validate the static vocabulary database before publishing the PWA."""

from __future__ import annotations

import json
import re
import unicodedata
from collections import Counter
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"
FILES = sorted(DATA.glob("*.json"))
CARD_FILES = [path for path in FILES if path.name not in {"collections.json", "id-aliases.json", "situations.json", "verb-sets.json"}]
ALLOWED_TOPICS = {
    "food", "home", "clothes", "education", "work", "people",
    "city", "transport", "time", "nature", "objects", "other",
}
ALLOWED_PARTS = {"noun", "adjective", "pronoun", "numeral", "other"}
IMPERSONAL_VERBS = {"Βρέχει", "Χιονίζει", "Ψιχαλίζει", "Συμβαίνει"}
EXPECTED_TOPICS = {
    "word-2026080429": "other",       # η συζήτηση
    "word-2026080433": "time",        # το πρωί
    "word-2026080434": "time",        # το βράδυ
    "word-2026080701": "other",       # αρκετός
    "word-829b42a6e1": "work",        # κτηνίατρος
    "word-08ff41980e": "work",        # ξυλουργός
    "word-13b5621ee5": "transport",   # προαστιακός
    "word-2026081106": "transport",   # ηλεκτρικός
    "word-2026081420": "objects",     # χαρτομάντηλο
    "word-2026080731": "city",        # ταβέρνα
    "word-2026082823": "city",        # καφετέρια
    "word-2026080424": "nature",      # σκύλος / σκυλί
}


def normalized(value: str) -> str:
    value = unicodedata.normalize("NFC", value).casefold()
    value = re.sub(r"[.!?;:,]+", "", value)
    return re.sub(r"\s+", " ", value).strip()


def example_has_form(example: str, form: str) -> bool:
    def plain(value: str) -> str:
        return "".join(c for c in unicodedata.normalize("NFD", value.casefold()) if unicodedata.category(c) != "Mn")
    text = plain(example)
    for variant in form.split("/"):
        # Parenthesised endings represent optional letters, e.g. ακούν(ε).
        for candidate in (re.sub(r"\([^)]*\)", "", variant), variant.replace("(", "").replace(")", "")):
            candidate = plain(candidate.strip())
            if candidate and re.search(r"(?<![α-ω])" + re.escape(candidate) + r"(?![α-ω])", text):
                return True
    return False


def main() -> None:
    sources = {path.name: json.loads(path.read_text()) for path in CARD_FILES}
    collections = json.loads((DATA / "collections.json").read_text())
    aliases = json.loads((DATA / "id-aliases.json").read_text())
    situations = json.loads((DATA / "situations.json").read_text())
    collection_ids = [item["id"] for item in collections]
    assert len(collection_ids) == len(set(collection_ids)), "duplicate collection IDs"
    assert all(item["parent"] in ALLOWED_TOPICS for item in collections), "bad collection parent"
    cards = [card for rows in sources.values() for card in rows]
    for item in sources.get("quantity-drills.json", []) + sources.get("similar-drills.json", []) + sources.get("adverb-drills.json", []) + sources["future-drills.json"]:
        assert item["greek"].count("___") == 1, f"quantity drill needs one blank: {item['id']}"
        choices = item.get("choices", [])
        assert len(choices) >= 2 and len(choices) == len(set(choices)) and choices.count(item["russian"]) == 1, f"invalid quantity drill choices: {item['id']}"
        assert item.get("note"), f"missing quantity explanation: {item['id']}"

    ids = [card["id"] for card in cards]
    duplicate_ids = [key for key, count in Counter(ids).items() if count > 1]
    assert not duplicate_ids, f"duplicate IDs: {duplicate_ids}"

    for name, rows in sources.items():
        keys = [(normalized(card["greek"]), card.get("aspect")) for card in rows]
        duplicates = [key for key, count in Counter(keys).items() if count > 1]
        assert not duplicates, f"normalized duplicates in {name}: {duplicates}"
        for card in rows:
            assert card.get("greek") and card.get("russian"), f"incomplete card: {card.get('id')}"

    themed = sources["words.json"] + sources["professions.json"]
    collection_usage = Counter(collection_id for card in themed for collection_id in card.get("collectionIds", []))
    empty_collections = set(collection_ids) - set(collection_usage)
    assert not empty_collections, f"empty collections: {sorted(empty_collections)}"
    for card in themed:
        assert card.get("topic") in ALLOWED_TOPICS, f"bad topic: {card['id']}"
        assert card.get("partOfSpeech") in ALLOWED_PARTS, f"bad part of speech: {card['id']}"
        assert isinstance(card.get("collectionIds"), list) and card["collectionIds"], f"missing collections: {card['id']}"
        assert len(card["collectionIds"]) == len(set(card["collectionIds"])), f"repeated collection: {card['id']}"
        assert set(card["collectionIds"]) <= set(collection_ids), f"unknown collection: {card['id']}"
    for card in themed:
        if card["partOfSpeech"] != "noun":
            assert "nounForms" not in card, f"noun forms on non-noun: {card['id']}"
            if card["partOfSpeech"] == "numeral":
                assert card.get("numeralKind") in {"cardinal", "ordinal"}, f"bad numeral kind: {card['id']}"
                assert f"numbers-{card['numeralKind']}" in card["collectionIds"], f"bad numeral collection: {card['id']}"
            continue
        forms = card.get("nounForms")
        assert isinstance(forms, list) and forms, f"missing noun forms: {card['id']}"
        assert len({form["key"] for form in forms}) == len(forms), f"duplicate noun form keys: {card['id']}"
        for form in forms:
            assert re.fullmatch(r"[a-z0-9-]+", form["key"]), f"unstable form key: {card['id']}"
            assert form.get("gender") in {"masculine", "feminine", "neuter"}, f"bad noun gender: {card['id']}"
            assert form.get("singular") or form.get("plural"), f"no nominative: {card['id']}"
            assert not form.get("genitiveSingular") or form.get("singular"), f"genitive without singular: {card['id']}"
            assert not form.get("genitivePlural") or form.get("plural"), f"genitive without plural: {card['id']}"
            for name in ["singular", "plural", "genitiveSingular", "genitivePlural"]:
                if name not in form:
                    continue
                value = form[name]
                assert isinstance(value, str) and value == value.strip() and value, f"bad noun form: {card['id']}"
                assert unicodedata.normalize("NFC", value) == value, f"non-NFC noun form: {card['id']}"
                assert not re.match(r"^(ο|η|το|οι|τα|του|της|των)\\s+", value, re.I), f"article inside noun form: {card['id']}"
                assert not re.search(r"[0-9/;·]", value), f"not a noun form: {card['id']}"
    active_ids = set(ids)
    assert not (set(aliases) & active_ids), "retired ID still active"
    assert set(aliases.values()) <= active_ids, "missing alias target"
    for start in aliases:
        seen = set()
        current = start
        while current in aliases:
            assert current not in seen, f"alias cycle: {start}"
            seen.add(current)
            current = aliases[current]
    assert len({item["id"] for item in situations}) == len(situations), "duplicate situation ID"
    for item in situations:
        assert item["cardIds"] and len(item["cardIds"]) == len(set(item["cardIds"])), f"duplicate/empty situation: {item['id']}"
        assert set(item["cardIds"]) <= active_ids, f"unknown card in situation: {item['id']}"
        assert item.get("collectionIds") and len(item["collectionIds"]) == len(set(item["collectionIds"])), f"missing/duplicate situation collections: {item['id']}"
        assert set(item["collectionIds"]) <= set(collection_ids), f"unknown situation collection: {item['id']}"
        assert not any(card_id.startswith("conjugation-") for card_id in item["cardIds"]), f"whole conjugation in situation: {item['id']}"
        situation_cards = [card for card in cards if card["id"] in item["cardIds"] or set(card.get("collectionIds", [])) & set(item["collectionIds"])]
        assert len({card["id"] for card in situation_cards}) == len(situation_cards), f"duplicate situation card: {item['id']}"
        assert len({card["id"].split("-", 1)[0] for card in situation_cards}) >= 2, f"situation does not mix material: {item['id']}"
        types = {card["id"].split("-", 1)[0] for card in situation_cards}
        assert types & {"word", "profession"}, f"situation has no vocabulary for tests: {item['id']}"
        assert "verb" in types, f"situation has no verbs for tests: {item['id']}"
    for card in sources["phrases.json"]:
        if "exampleOnly" in card:
            assert isinstance(card["exampleOnly"], bool), f"bad exampleOnly flag: {card['id']}"
        if "important" in card:
            assert isinstance(card["important"], bool), f"bad important flag: {card['id']}"
        if "sourceId" in card:
            assert card["sourceId"] in active_ids and card["sourceId"] != card["id"], f"bad phrase source: {card['id']}"

    important = [card for card in sources["phrases.json"] if card.get("important")]
    assert len(important) >= 10, "important expressions trainer needs enough phrases"
    assert any(card["id"] == "phrase-2026103115" for card in important), "missing Έχω δίκιο"

    direction_phrases = {card["id"] for card in sources["phrases.json"] if "transport-places" in card.get("collectionIds", [])}
    directions = next(item for item in situations if item["id"] == "directions")
    assert len(direction_phrases & set(directions["cardIds"])) >= 7, "directions lesson needs curated route phrases"

    themed_by_id = {card["id"]: card for card in themed}
    for card_id, expected in EXPECTED_TOPICS.items():
        actual = themed_by_id[card_id]["topic"]
        assert actual == expected, f"topic regression: {card_id}: {actual} != {expected}"

    verbs = {normalized(card["greek"]): card for card in sources["verbs.json"]}
    conjugations = {normalized(card["greek"]): card for card in sources["conjugations.json"]}
    missing = sorted(set(verbs) - set(conjugations))
    assert not missing, f"verbs without conjugation: {missing}"
    verb_sets = json.loads((DATA / "verb-sets.json").read_text())
    assert len({item["id"] for item in verb_sets}) == len(verb_sets), "duplicate verb set ID"
    verbs_by_id = {card["id"]: card for card in sources["verbs.json"]}
    for card in cards:
        assert "example" not in card, f"obsolete singular example field: {card['id']}"
        examples = card.get("examples")
        assert isinstance(examples, list) and examples, f"missing examples: {card['id']}"
        for example in examples:
            assert isinstance(example, dict) and example.get("greek") and example.get("russian"), f"incomplete example: {card['id']}"
            assert not re.search(r"[А-Яа-яЁё]", example["greek"]), f"Russian leaked in Greek example: {card['id']}"
        if card.get("forms"):
            form_examples = card.get("formExamples", {})
            assert set(form_examples) == set(card["forms"]), f"missing form examples: {card['id']}"
            for pronoun, examples in form_examples.items():
                assert isinstance(examples, list) and examples and all(e.get("greek") and e.get("russian") for e in examples), f"incomplete form example: {card['id']} {pronoun}"
                assert all(not re.search(r"[А-Яа-яЁё]", e["greek"]) for e in examples), f"Russian leaked in form example: {card['id']} {pronoun}"
                assert any(example_has_form(e["greek"], card["forms"][pronoun]) for e in examples), f"form missing from example: {card['id']} {pronoun}"
    past_keys = [(card.get("verbId"), card.get("tense")) for card in sources["past-conjugations.json"]]
    future_aspects = {}
    for card in sources["future-conjugations.json"]:
        name, aspect = normalized(card["greek"]), card["aspect"]
        assert name in conjugations and card.get("verbId") in verbs_by_id and normalized(verbs_by_id[card["verbId"]]["greek"]) == name and aspect in {"continuous", "simple"}, f"unknown future verb or aspect: {card['id']}"
        future_aspects.setdefault(name, set()).add(aspect)
        assert set(card["forms"]) == set(card["russianForms"]) == set(conjugations[name]["forms"]), f"incomplete future forms: {card['id']}"
        assert all(variant.strip().startswith("θα ") for form in card["forms"].values() for variant in form.split("/")), f"missing θα: {card['id']}"
    assert all(aspects == {"continuous", "simple"} for aspects in future_aspects.values()), "unpaired future aspects"
    assert len(past_keys) == len(set(past_keys)), "duplicate past verb and tense"
    for card in sources["past-conjugations.json"]:
        assert card.get("verbId") in verbs_by_id, f"unknown past verb: {card['id']}"
        assert card.get("tense") in {"aorist", "imperfect"}, f"bad past tense: {card['id']}"
        assert len(card.get("forms", {})) == (1 if card["greek"] in IMPERSONAL_VERBS else 6) and set(card["forms"]) == set(card.get("russianForms", {})), f"incomplete past forms: {card['id']}"
    for item in verb_sets:
        assert item.get("title") and item.get("description"), f"incomplete verb set: {item['id']}"
        assert item["verbIds"] and len(item["verbIds"]) == len(set(item["verbIds"])), f"duplicate/empty verb set: {item['id']}"
        assert set(item["verbIds"]) <= set(verbs_by_id), f"unknown verb in set: {item['id']}"
        for verb_id in item["verbIds"]:
            table = conjugations[normalized(verbs_by_id[verb_id]["greek"])]
            expected = 1 if table["greek"] in IMPERSONAL_VERBS else 6
            assert len(table.get("forms", {})) == expected and len(table.get("russianForms", {})) == expected, f"incomplete set conjugation: {verb_id}"
    for card in conjugations.values():
        expected_count = 1 if card["greek"] in IMPERSONAL_VERBS else 6
        assert len(card.get("forms", {})) == expected_count, f"bad forms: {card['id']}"
        assert len(card.get("russianForms", {})) == expected_count, f"bad Russian forms: {card['id']}"

    print(
        f"OK: {len(cards)} cards, {len(themed)} themed cards, "
        f"{len(verbs)} verbs, {len(conjugations)} conjugations"
    )


if __name__ == "__main__":
    main()
