import { test } from "node:test";
import assert from "node:assert/strict";
import { namePrefix, wantsKeySuffix, buildName, cleanPlace } from "../assets/js/wizard/naming.js";

test("the rule's prefix and key suffix", () => {
  assert.equal(namePrefix("SE-JKP-Plats-ABCD"), "SE-JKP-");
  assert.equal(wantsKeySuffix("SE-JKP-Plats-ABCD"), true);
  assert.equal(wantsKeySuffix("SE-XXX-Plats"), false);
  assert.equal(namePrefix(""), "");
});
test("names are built from the place and the key", () => {
  assert.equal(buildName("SE-JKP-Plats-ABCD", " Ekebåck  Norra ", "5c1eaa"), "SE-JKP-EkebåckNorra-5C1E");
  assert.equal(buildName("SE-JKP-Plats-ABCD", "Ekebåck", null), "SE-JKP-Ekebåck");
  assert.equal(buildName("", "Taberg", "5c1e"), "Taberg");
  assert.equal(cleanPlace("Taberg!? 2"), "Taberg2");
  assert.equal(buildName("SE-JKP-Plats-ABCD", "", "5c1e"), "");
});
test("the key suffix is opt-in: only when the owner ticks it", () => {
  assert.equal(buildName("SE-JKP-Plats", "Taberg", "5c1eaa"), "SE-JKP-Taberg");
  assert.equal(buildName("SE-JKP-Plats", "Taberg", "5c1eaa", true), "SE-JKP-Taberg-5C1E");
  assert.equal(buildName("SE-JKP-Plats-ABCD", "Taberg", "5c1eaa", false), "SE-JKP-Taberg");
});
