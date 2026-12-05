const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
function load(file, dependencies = {}) {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { exports, require: name => dependencies[name] });
  return exports;
}
const policy = load('lib/development-price-visibility.ts', { './roles': load('lib/roles.ts') });
const development = { slug: 'alpha-place-libertador', priceFrom: 135100, minPriceAvailable: 135100, priceListUrl: 'https://example.com/private-list', units: [{ id: '503', price: 135100, downPayment: 53500, installmentValue: 3400 }] };

test('anonymous and unrecognized roles cannot receive Alpha final prices', () => {
  for (const role of [undefined, null, '', 'customer', 'viewer']) {
    assert.equal(policy.canSeeDevelopmentPrices(development.slug, role), false);
    const view = policy.developmentForPriceViewer(development, role);
    assert.doesNotMatch(JSON.stringify(view), /135100|private-list/);
    assert.equal(view.units[0].downPayment, 53500);
    assert.equal(view.units[0].installmentValue, 3400);
  }
  assert.equal(development.units[0].price, 135100);
});

test('existing authorized agent roles retain complete prices', () => {
  for (const role of ['agent', 'admin', 'marketing']) {
    assert.equal(policy.canSeeDevelopmentPrices(development.slug, role), true);
    assert.equal(policy.developmentForPriceViewer(development, role), development);
    assert.equal(policy.unitForPriceViewer(development.units[0], development.slug, role).price, 135100);
  }
});

test('the Alpha-specific rule preserves other developments', () => {
  const other = { ...development, slug: 'other-project' };
  assert.equal(policy.developmentForPriceViewer(other), other);
});


test('both Alpha developments share the policy and client-share rule', () => {
  for (const slug of ['alpha-place-belgrano', 'alpha-place-libertador']) {
    assert.equal(policy.hasAgentOnlyPrices(slug), true);
    assert.equal(policy.canSeeDevelopmentPrices(slug), false);
    assert.equal(policy.canSeeDevelopmentPrices(slug, 'agent'), true);
  }
  assert.equal(policy.hasAgentOnlyPrices('other-project'), false);
});


test('Beruti redacts all monetary fields for public viewers and preserves agent pricing', () => {
  const beruti = { ...development, slug: 'dome-torre-beruti' };
  for (const role of [undefined, null, '', 'customer', 'viewer']) {
    const view = policy.developmentForPriceViewer(beruti, role);
    assert.equal(policy.canSeeDevelopmentPrices(beruti.slug, role), false);
    assert.doesNotMatch(JSON.stringify(view), /135100|53500|3400|private-list/);
    assert.equal(view.units[0].price, 0);
  }
  for (const role of ['agent','admin','marketing']) {
    assert.equal(policy.developmentForPriceViewer(beruti, role), beruti);
  }
});

test('Dorrego keeps its cash prices internal across public serialization', () => {
  const dorrego = { ...development, slug: 'dorrego-place' };
  const publicView = policy.developmentForPriceViewer(dorrego);
  assert.doesNotMatch(JSON.stringify(publicView), /135100|53500|3400|private-list/);
  assert.equal(policy.canSeeDevelopmentPrices('dorrego-place'), false);
  assert.equal(policy.developmentForPriceViewer(dorrego, 'agent'), dorrego);
});

test('WeSurf exposes only starting price, not individual prices or financing', () => {
 const source = {...development, slug:'we-surf-recoleta',priceFrom:135000,minPriceAvailable:135000};
 const view = policy.developmentForPriceViewer(source);
 assert.equal(view.priceFrom,135000);assert.equal(view.minPriceAvailable,135000);
 assert.doesNotMatch(JSON.stringify(view.units), /135100|53500|3400/);
 assert.equal(view.priceListUrl,undefined);
 assert.equal(policy.developmentForPriceViewer(source,'agent'),source);
});
