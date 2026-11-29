import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {validateBank,validateCatalog} from '../docs/banks.mjs';
import {grade} from '../docs/core.mjs';
const load = async name => JSON.parse(await readFile(new URL('../docs/banks/'+name+'.json',import.meta.url)));
const catalog = await load('catalog');
validateCatalog(catalog);
for (const {id} of catalog) {
  const bank = await load(id);
  validateBank(bank);
  for (const q of bank.questions) {
    if (q.type === 'design') continue;
    const answer = q.type === 'blanks' ? q.answer.map(a=>Array.isArray(a)?a[0]:a) : q.answer;
    assert.equal(grade(q,answer),true,q.id);
  }
  console.log(id, bank.papers.length+' 套', bank.questions.length+' 题');
}
