// Icon-Satz: Namen, Markup und Zuordnung der Arten.
import test from 'node:test';
import assert from 'node:assert/strict';
import{ic,ICONS,TYPE_IC,typeIc,badgeIc}from '../../icons.js';
import{IT}from '../../plan.js';

test('Jedes Icon liefert ein gültiges, dekoratives SVG mit Größe',()=>{
 for(const n of ICONS){const s=ic(n,18);assert.match(s,/^<svg class="ic" width="18" height="18" viewBox="0 0 24 24"/,n);assert.ok(s.includes('aria-hidden="true"')&&s.endsWith('</svg>'),n);assert.ok(!/<(path|circle) [^>]*d=""/.test(s),n)}
});
test('Unbekannter Name zeigt das Etikett-Icon statt eines Fehlers',()=>{assert.equal(ic('gibt-es-nicht'),ic('tag'))});
test('Alle in TYPE_IC verwendeten Icons existieren',()=>{for(const[k,v]of Object.entries(TYPE_IC))assert.ok(ICONS.includes(v),`${k} → ${v}`)});
test('Jede Plan-Art und jede Buchungsart hat ein eigenes Icon',()=>{
 for(const t of['Flug','Zug','Bus','Mietwagen','Fähre','Transfer','Unterkunft','Restaurantreservierung','Aktivität','Eintrittskarte','Sonstige Buchung',...IT])assert.ok(TYPE_IC[t],t)});
test('Typ-Symbol ist rund gerahmt und maskiert nichts Fremdes',()=>{assert.match(badgeIc('Flug'),/^<span class="tic"><svg/);assert.equal(typeIc('Unbekannt'),ic('tag'))});
