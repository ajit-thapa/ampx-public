// Home: a neon cocker spaniel beside the orb; the clock chart lives on Energy.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import path from "node:path";
import fs from "node:fs";

const SRC = fs.readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../custom_components/hearth/frontend/hearth-home.js"), "utf8");
const dog = SRC.slice(SRC.indexOf("const SPANIEL"), SRC.indexOf("</svg>`", SRC.indexOf("const SPANIEL")));

test("the orb is the orb again and the spaniel sits beside it", () => {
  assert.match(SRC, /<button class="orb" data-act="orb"[^>]*><\/button>/);
  assert.match(SRC, /<button class="pet" id="home-pet" data-act="pet"[^>]*>[\s\S]{0,120}\$\{SPANIEL\}\$\{RUNNER\}/);
  for (const part of ["dog-ear left", "dog-ear right", "dog-collar", "e-open", "e-happy", "e-sleep", "m-pant", "m-flat", "m-sad", "dog-zzz"]) assert.ok(dog.includes(part), part);
});

test("the clock chart lives on Energy, not Home", () => {
  const home = SRC.slice(SRC.indexOf('<section id="home">'), SRC.indexOf('<section id="energy"'));
  assert.ok(!home.includes('id="plan-ring"'));
  assert.match(SRC.slice(SRC.indexOf('<section id="energy"')), /id="energy-ring"[\s\S]{0,600}id="plan-ring"/);
});

test("it runs when tapped, then settles, and stays put under reduced motion", () => {
  assert.match(SRC, /petRun\(\)/);
  assert.match(SRC, /@media\(prefers-reduced-motion:no-preference\)\{[^\n]*\.pet\[data-run\]/);
});

test("every mood has a face", () => {
  for (const p of ["thriving", "happy", "tired", "worried", "night"]) assert.ok(SRC.includes(`.pet[data-persona=${p}] .dog`), p);
  assert.ok(SRC.includes(".pet[data-mood=alert] .dog"));
});

test("a whole spaniel: sitting body, curly ears, jointed legs, eyes that follow the pointer", () => {
  for (const part of ["dog-body", "dog-tail", "dog-look", "m-smile", "m-shut"]) assert.ok(dog.includes(part), part);
  const run = SRC.slice(SRC.indexOf("const RUNNER"), SRC.indexOf("</svg>`", SRC.indexOf("const RUNNER")));
  assert.equal((run.match(/class="run-shin/g) || []).length, 4, "four legs, each with a knee");
  assert.match(SRC, /petLook\(/);
});

test("every painted layer the dog uses is shipped", () => {
  const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../custom_components/hearth/frontend/dog");
  const used = new Set([...SRC.matchAll(/\$\{DOG_ART\}([a-z-]+\.webp)/g)].map(m => m[1]));
  assert.ok(used.size >= 11);
  for (const f of used) assert.ok(fs.existsSync(path.join(dir, f)), f);
});

test("the dog sits on the page's own background, in either theme", () => {
  const rule = SRC.match(/\n\.pet\{([^}]*)\}/)[1];
  assert.match(rule, /background:none/);
  assert.match(rule, /color:var\(--ink\)/);
});
