const {test} = require('node:test');
const assert = require('node:assert/strict');
const ts = require('typescript');
function load(file, imports={}) {
  const exports = {};
  const source = require('fs').readFileSync('lib/'+file+'.ts','utf8');
  const {outputText} = ts.transpileModule(source,{compilerOptions:{target:9,module:1}});
  new Function('exports','require',outputText)(exports,key=>imports[key] || {});
  return exports;
}
const form = load('whatsapp-form-context');
const guided = load('mia/flows/guiado-2-opciones');
const {profile} = load('mia/flows/catalogo',{
  '../../whatsapp-form-context':form,'./guiado-2-opciones':guided,
  '../../mia-form-profile':load('mia-form-profile',{'@/lib/whatsapp-form-context':form})
});
const text = '¿Qué estás buscando?: 3 ambientes\nEs un proyecto en pozo, con entrega a fines de 2029. ¿Te sirve?: Sí, busco en pozo\n¿Qué plan de pago te queda mejor?: Anticipo USD 95.000 + cuotas de USD 4.500\n[Origen del anuncio]\nAnticipo USD 95.000 + 30 cuotas de USD 3.888';
const state = guided.start({},['Vidal']);
state.nodes = {...guided.initialNodes,N1:{...guided.initialNodes.N1,body:'Hola {{full_name}}. Consultaste por {{tipologia}} en Belgrano, con anticipo de {{anticipo}} y cuotas de {{cuotas}}. Tenemos opciones en {{pool}}.\n\n¿Para qué buscabas esta unidad?'}};
test('WhatsApp conserva plan, modalidad y entrega sin usar los importes del anuncio',()=>{
  const {whatsAppLeadPatch} = load('whatsapp-lead-enrichment',{'./whatsapp-form-context':form});
  const patch = whatsAppLeadPatch({},text,'abc','2026-12-21');
  assert.equal(patch.meta_properties.cuotas,'USD 4.500');
  const lead = profile({...patch,development_name_text:'sí, busco en pozo'});
  const answer = guided.prompt(state,{...lead,name:'Prueba'});
  for(const token of ['3 ambientes','en pozo','fines de 2029','USD 95.000','USD 4.500','Vidal']) assert.ok(answer.includes(token),answer);
  assert.doesNotMatch(answer,/3.888|sí, busco|30 cuotas/i);
});
test('Meta reconoce campos normalizados y evita frases incompletas',()=>{
  const lead = profile({meta_properties:{meta_field_que_estas_buscando:'2_ambientes',meta_field_que_plan_de_pago_te_queda_mejor:'Anticipo_USD_70.000_+_cuotas_de_USD_3.000'}});
  assert.equal(lead.anticipo,'USD 70.000');
  assert.equal(lead.cuotas,'USD 3.000');
  assert.equal(lead.tipologia,'2 ambientes');
  assert.doesNotMatch(guided.prompt(state,{name:'Prueba'}),/anticipo de|Núñez|\{\{/);
});
