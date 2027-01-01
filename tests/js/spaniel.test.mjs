// Home: the orb is a cocker spaniel whose face follows the home's mood.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import path from "node:path";
import fs from "node:fs";

const SRC = fs.readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../custom_components/hearth/frontend/hearth-home.js"), "utf8");
const dog = SRC.slice(SRC.indexOf("const SPANIEL"), SRC.indexOf("</svg>`", SRC.indexOf("const SPANIEL")));

test("the orb button holds the spaniel", () => {
  assert.match(SRC, /<button class="orb" data-act="orb"[^>]*>\$\{SPANIEL\}<\/button>/);
  for (const part of ["dog-ear left", "dog-ear right", "dog-nose", "dog-collar", "e-open", "e-happy", "e-sleep", "m-pant", "m-flat", "m-sad", "dog-zzz"]) assert.ok(dog.includes(part), part);
  assert.ok(dog.includes('aria-hidden="true"'), "the button already carries the label");
});

test("every mood has a face", () => {
  for (const p of ["thriving", "happy", "tired", "worried", "night"]) assert.ok(SRC.includes(`[data-persona=${p}] .dog`), p);
  assert.ok(SRC.includes("[data-mood=alert] .dog"));
});
