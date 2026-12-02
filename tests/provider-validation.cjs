/* global __dirname */
// Run: node --test tests/provider-validation.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const Module = require('node:module');
const path = require('node:path');
function loadTypeScript(relativePath) {
  const filename = path.resolve(__dirname, relativePath);
  const compiled = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  const loaded = new Module(filename, module);
  loaded.filename = filename;
  loaded.paths = module.paths;
  loaded._compile(compiled, filename);
  return loaded.exports;
}
const { validateListing } = loadTypeScript('../src/features/provider/validation.ts');
const valid = () => ({
  name: 'Test listing', area: 'Test city', address: 'Test address', description: 'Test description',
  quiet: '22:00', rent: '3500', deposit: '3500', lease: '6', moveIn: '2026-12-01',
  availableFrom: '2026-12-01', availableUntil: '2027-11-30', minRent: '3200',
  minDeposit: '3000', minLease: '6', maxLease: '12', moveUntil: '2026-12-07',
  weights: ['40', '20', '20', '20'],
});
test('valid listing passes complete review', () => {
  assert.equal(validateListing(valid(), 'review'), '');
});
test('impossible dates and move-in outside availability are rejected', () => {
  for (const moveIn of ['2026-02-30', '2026-11-30', '2027-12-01'])
    assert.ok(validateListing({ ...valid(), moveIn }, 'terms'));
});
test('private floors cannot exceed public terms', () => {
  assert.ok(validateListing({ ...valid(), minRent: '3501' }, 'agent'));
  assert.ok(validateListing({ ...valid(), minDeposit: '3501' }, 'agent'));
});
test('preferred lease must fit private boundaries', () => {
  assert.ok(validateListing({ ...valid(), minLease: '7' }, 'agent'));
  assert.ok(validateListing({ ...valid(), maxLease: '5' }, 'agent'));
});
test('weights require nonnegative integer values totaling 100', () => {
  for (const weights of [['40','20','20','19'], ['101','-1','0','0'], ['40.5','19.5','20','20']])
    assert.ok(validateListing({ ...valid(), weights }, 'agent'));
  assert.equal(validateListing({ ...valid(), weights: ['100','0','0','0'] }, 'agent'), '');
});
test('final review validates all steps, including edited earlier fields', () => {
  assert.ok(validateListing({ ...valid(), address: ' ' }, 'review'));
  assert.ok(validateListing({ ...valid(), rent: 'abc' }, 'review'));
  assert.ok(validateListing({ ...valid(), moveUntil: '2027-12-01' }, 'review'));
});
