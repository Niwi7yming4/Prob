const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = path.resolve("public/safety-quiz");
const built = path.resolve("docs/safety-quiz");
const environment = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(built, "bank.js"), "utf8"), environment);
const bank = environment.window.smtBank;
environment.module = { exports: {} };
vm.runInNewContext(fs.readFileSync(path.join(built, "pilot.js"), "utf8"), environment);
const { formalOrder, compatible } = environment.module.exports;

assert.equal(bank.booklets.length, 4);
assert.equal(bank.practice.length, 2);
assert.equal(bank.exposures[bank.defaultExposure], -4);
assert(bank.practice.every(group => group.length === 8 && group.every(row => row[2] === true)));
const positions = Object.values(bank.items).map(item => item.position);
assert.equal(new Set(positions).size, 64);
assert(positions.every(position => /^CS[1-5]-R\d+$/.test(position)));
const practice = bank.practice.flat().map(row => row[0]);
assert.equal(new Set(practice).size, 16);
for (const book of bank.booklets) {
  const order = formalOrder(book, bank.items, 1210);
  assert(compatible(order, bank.items));
  assert.equal(new Set(order.map(row => row[0])).size, 48);
  assert.equal(order.filter(row => row[2]).length, 34);
  assert.equal(order.filter(row => bank.items[row[0]].truth === 1).length, 24);
  assert(order.every(row => !practice.includes(row[0])));
  for (const light of [0, 1]) {
    const group = order.filter(row => row[1] === light);
    assert.equal(group.length, 24);
    assert.equal(group.filter(row => row[2]).length, 17);
  }
}
for (const filename of ["index.html", "pilot.css", "pilot.js", "bank.js", "image-source.csv", "prepare_images.py", "GPL-3.0.txt",
  ...Object.values(bank.items).flatMap(item => Object.values(item.files))]) {
  assert(fs.readFileSync(path.join(built, filename)).equals(fs.readFileSync(path.join(source, filename))), filename);
}
console.log("SMT pilot: four validated booklets, independent practice items and synchronized Pages assets.");
