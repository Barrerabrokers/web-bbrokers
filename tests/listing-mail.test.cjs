const test = require('node:test');
const assert = require('node:assert/strict');
require.extensions['.ts'] = (m, f) => m._compile(require('typescript').transpileModule(
  require('fs').readFileSync(f, 'utf8'), {compilerOptions:{target:9,module:1}}
).outputText, f);
const {listingDraft, defaultListingTemplate} = require('../lib/listing-mail.ts');
const template = {...defaultListingTemplate, contentBlocks:[], imageUrls:[]};
const lead = {firstName:'Ana', lastName:'Sol', countryCode:'', phone:'', email:''};
test('Cada ficha usa su propia foto y enlace online', () => {
  for (const title of ['Usado', 'Unidad 104']) {
    const pageUrl = 'https://example.com/?valores=' + encodeURIComponent(title) + '#ficha';
    const coverUrl = 'https://example.com/' + encodeURIComponent(title) + '.jpg';
    const draft = listingDraft(template, {title,pageUrl,coverUrl}, lead);
    assert.ok(draft.subject.includes(title));
    assert.match(draft.body, /^Hola Ana,/);
    assert.doesNotMatch(JSON.stringify(draft), /pdf|\{\{/i);
    assert.equal(draft.contentBlocks.at(-1).url,pageUrl);
    assert.deepEqual(draft.imageUrls,[coverUrl]);
  }
});
test('Respeta cambios del editor y escapa el HTML', () => {
  const edited = {...template,subject:'Visita', contentBlocks:[
    {id:'1',type:'text',text:'{{cliente_nombre}}',html:'<p>{{cliente_nombre}}</p>'}
  ]};
  const draft = listingDraft(edited,{title:'A',pageUrl:'https://example.com',coverUrl:'foto'}, {...lead,firstName:'A&B'},'Nota');
  assert.equal(draft.subject,'Visita');
  assert.equal(draft.contentBlocks[0].html,'<p>A&amp;B</p>');
  assert.equal(draft.contentBlocks[1].text,'Nota');
});
