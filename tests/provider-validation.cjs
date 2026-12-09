/* global __dirname */
// Run: node --test tests/provider-validation.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const Module = require('node:module');
const path = require('node:path');
require.extensions['.ts'] = (loaded, filename) => {
  const compiled = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  loaded._compile(compiled, filename);
};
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
const {
  ALL_DAPITAN_BARANGAYS,
  DAPITAN_BARANGAYS,
  HOUSE_RULES,
  createDapitanAddress,
} = loadTypeScript('../src/constants/dapitan.ts');
const valid = () => ({
  name: 'Test listing', roomName: 'Room 1', area: 'Potol',
  address: 'Tambak Street, Potol, Dapitan City',
  specificLocation: 'Tambak Street', houseRules: [], quietHoursStart: '',
  additionalHouseRules: '', description: 'Test description',
  rent: '3500', deposit: '3500', lease: '6',
  availableFrom: '2026-12-01', availableUntil: '2027-11-30', minRent: '3200',
  minDeposit: '3000', minLease: '6', maxLease: '12', moveUntil: '2026-12-07',
  weights: ['34', '33', '33'],
});
test('valid listing passes complete review', () => {
  assert.equal(validateListing(valid(), 'review'), '');
});
test('barangays are unique and alphabetized and addresses use fixed Dapitan City', () => {
  assert.equal(DAPITAN_BARANGAYS.length, 50);
  assert.deepEqual(
    [...DAPITAN_BARANGAYS].sort((a, b) => a.localeCompare(b)),
    [...DAPITAN_BARANGAYS],
  );
  assert.equal(
    createDapitanAddress('Potol', 'Tambak Street'),
    'Tambak Street, Potol, Dapitan City',
  );
  assert.equal(createDapitanAddress('Potol', ''), 'Potol, Dapitan City');
  assert.equal(ALL_DAPITAN_BARANGAYS, 'All barangays in Dapitan City');
  assert.equal(HOUSE_RULES.length, 16);
});
test('invalid and legacy areas cannot pass listing validation', () => {
  assert.match(validateListing({ ...valid(), area: 'Dapitan City' }, 'review'), /barangay/);
  assert.match(validateListing({ ...valid(), area: 'Dipolog City' }, 'review'), /barangay/);
});
test('impossible dates and availability ending before its start are rejected', () => {
  assert.ok(validateListing({ ...valid(), availableFrom: '2026-02-30' }, 'terms'));
  assert.ok(validateListing({ ...valid(), availableUntil: '2026-11-30' }, 'terms'));
  assert.ok(validateListing({ ...valid(), availableFrom: '2027-12-01' }, 'terms'));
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
  for (const weights of [['40','20','39'], ['101','-1','0'], ['40.5','19.5','40']])
    assert.ok(validateListing({ ...valid(), weights }, 'agent'));
  assert.equal(validateListing({ ...valid(), weights: ['100','0','0'] }, 'agent'), '');
});
test('final review validates all steps, including edited earlier fields', () => {
  assert.ok(validateListing({ ...valid(), address: ' ' }, 'review'));
  assert.ok(validateListing({ ...valid(), rent: 'abc' }, 'review'));
  assert.ok(validateListing({ ...valid(), moveUntil: '2027-12-01' }, 'review'));
});
