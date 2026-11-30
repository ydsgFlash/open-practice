import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {validateBank,validateCatalog} from '../docs/banks.mjs';
import {blankAnswers,grade,sanitizeProgress} from '../docs/core.mjs';
const load = async name => JSON.parse(await readFile(new URL('../docs/banks/'+name+'.json',import.meta.url)));
const catalog = await load('catalog');
validateCatalog(catalog);
for (const {id} of catalog) {
  const bank = await load(id);
  validateBank(bank);
  for (const q of bank.questions) {
    if (q.type === 'design') continue;
    const answer = ['fill','blanks'].includes(q.type) ? q.answer.map(a=>blankAnswers(a)[0]) : q.answer;
    assert.equal(grade(q,answer),true,q.id);
  }
  console.log(id, bank.papers.length+' 套', bank.questions.length+' 题');
}

const sample = (await load('ds')).questions;
const fill = sample.find(q=>q.type==='fill');
const subjective = sample.find(q=>q.type==='subjective');
assert.equal(grade(fill,[' FIFO ','后入先出']),true);
assert.equal(grade(fill,['LIFO','后进先出']),null);
assert.equal(grade({type:'fill',answer:['1.5','-2']},['+01.500','-02.0']),true);
assert.equal(grade({type:'fill',answer:['1.5','-2']},['1.5','2']),false);
const paraphrase='把新任务放到队尾。每次先处理队首的任务，因此先到先服务。';
assert.equal(grade(subjective,paraphrase),true);
assert.equal(grade(subjective,'新任务不加入队尾。先处理队首，再按提交顺序打印。'),null);
assert.equal(grade(subjective,'放到队尾，先到先服务。'),null);
assert.equal(grade({type:'subjective',answer:'x',rubric:[{point:'keyword',alternatives:[['cat']]}]},'category'),null);
assert.equal(sanitizeProgress({version:1,answers:{q:{status:'pending'}},saved:[]},new Set(['q'])).answers.q.status,'pending');
