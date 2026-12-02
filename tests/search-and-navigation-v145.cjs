/* v1.4.5 — precise trait matches and safe, focused UI updates. */
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const Search=require('../card-search.js');

const animal=['Animal'];
const animalKingdom=['Animal Kingdom Pirates'];
const mixed=['Animal','Animal Kingdom Pirates'];
const straw=['Straw Hat Crew','Supernovas'];
assert.equal(Search.matchesTraits(animal,'Animal'),true);
assert.equal(Search.matchesTraits(animal,'Animals'),true);
assert.equal(Search.matchesTraits(animalKingdom,'Animal'),false);
assert.equal(Search.matchesTraits(animalKingdom,'Animals'),false);
assert.equal(Search.matchesTraits(animalKingdom,'Animal Kingdom Pirates'),true);
assert.equal(Search.matchesTraits(mixed,'Animal'),true,'multiple printed tags can independently match');
assert.equal(Search.matchesTraits(straw,'straw hat crew'),true);
assert.equal(Search.matchesTraits(straw,'Supernova'),true,'simple singular matches plural');
assert.equal(Search.matchesTraits(straw,'  Straw Hat Crew,   Supernovas  ','all'),true);
assert.equal(Search.matchesTraits(straw,'Straw Hat Crew, Animal','any'),true);
assert.equal(Search.matchesTraits(straw,'Straw Hat Crew, Animal','all'),false);
assert.equal(Search.matchesTraits(straw,'Straw'),false,'no unexpected substring match');
assert.equal(Search.matchesTraits(straw,''),true,'empty filter means all');
assert.equal(Search.matchesTraits(null,'Animal'),false);
assert.deepEqual(Search.traitTerms('Animal, Animal Kingdom Pirates'),['animal','animal kingdom pirate']);

const app=fs.readFileSync(path.join(__dirname,'..','app.js'),'utf8');
const index=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const styles=fs.readFileSync(path.join(__dirname,'..','styles.css'),'utf8');
const searchScript=index.indexOf('<script src="card-search.js?v=');
const mainScript=index.indexOf('<script src="app.js?v=');
assert.ok(searchScript>=0&&mainScript>searchScript,'trait matcher must load before app on every release');
assert.match(app,/CardSearch\.matchesTraits\(c\.types,f\.trait,f\.traitMode\)/);
assert.ok(!app.includes('t.toLowerCase().includes(x)'), 'old fuzzy trait matching must not remain');
const inventoryHandler=app.match(/if\(e\.target\.id==='inventorySearch'\)\{([\s\S]*?)\n    \}/);
assert.ok(inventoryHandler, 'inventory search input handler exists');
assert.match(inventoryHandler[1],/scheduleSearchPaint\(\)/);
assert.doesNotMatch(inventoryHandler[1],/render\(\)|\.focus\(/, 'typing should not destroy focus or viewport position');
assert.match(app,/if\(state\.view==='inventory'\)\{\s*\/\/ Inventory can contain 5,000/);
assert.match(app,/function paintInventory\(/);
assert.match(app,/const ownedCounts=\(f\.ownedOnly\|\|f\.sort==='owned'\)/);
assert.match(index,/id="scrollTopButton"/);
assert.match(index,/data-action="export-ui-diagnostics"/);
assert.match(app,/if\(action==='export-ui-diagnostics'\)\{exportUiDiagnostics\(\)/);

const diagnostic=app.slice(app.indexOf('  function exportUiDiagnostics(){'),app.indexOf('  function updateBackToTop(){'));
assert.ok(diagnostic.length>100,'diagnostics function exists');
for(const forbidden of ['sync.config','sync.user.email','state.data.entries.map','state.data.decks.map','localStorage','auth.token','session','state.data.locations.map']){
  assert.ok(!diagnostic.includes(forbidden),'diagnostics must not include private data: '+forbidden);
}
assert.match(diagnostic,/publicCatalogResults/);
assert.match(diagnostic,/device:/);
assert.match(diagnostic,/layout:/);
assert.match(styles,/\.deck-studio-layout \.deck-card-pool,\s*\.deck-studio-layout \.deck-workspace\{[\s\S]*?max-height:none/);
assert.match(styles,/\.intel-source-list\{\s*max-height:none/);
assert.match(styles,/#scrollTopButton\[hidden\]\{display:none\}/);
assert.match(styles,/@media\(prefers-reduced-motion:reduce\)/);

console.log('Search, navigation, diagnostics v1.4.5 regressions passed');
