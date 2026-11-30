import {examResults} from '../docs/exam.mjs';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {validateBank,validateCatalog} from '../docs/banks.mjs';
import {recognizeQuestions} from '../docs/question-import.mjs';
import {parseMaterial} from '../docs/materials.mjs';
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

const recognized=recognizeQuestions(`一、单项选择题
1. 适合排队的是哪种结构？
A. 栈 B. 队列
二、判断题
2．栈先进先出。
三、填空题
3. 队列按___顺序操作。
四、简答题
4. 为什么？
5. 无答案的题。
参考答案：1. B 2. ×
3. 先进先出
4. 因为先进入的元素最先离开。`);
assert.deepEqual(recognized.questions.map(q=>q.type),['choice','judgment','fill','subjective','subjective']);
assert.deepEqual(recognized.questions.map(q=>q.answer),[1,1,['先进先出'],'因为先进入的元素最先离开。','']);
assert.equal(recognized.questions[4].ungraded,true);
const fromText=parseMaterial(JSON.stringify({title:'原始卷',questions:recognized.questions}),'直接导入.json');
assert.equal(fromText.bank.questions.length,5);
assert.equal(grade(fromText.bank.questions[4],'随便答'),null);
const ambiguous=recognizeQuestions('1. 第一部分的问题\n一、判断题\n1. 编号重复的题。\n参考答案\n1. 对');
assert.equal(ambiguous.questions.filter(q=>q.ungraded).length,2);

const results=examResults([
  {id:'q1',type:'choice',answer:0},
  {id:'q2',type:'judgment',answer:1},
  {id:'q3',type:'subjective',answer:'expected'},
  {id:'q4',type:'design'},
  {id:'q5',type:'output',answer:''},
  {id:'q6',type:'fill',answer:['one','two']},
  {id:'q7',type:'judgment',answer:1,ungraded:true}
],{q1:0,q3:'different',q4:'a draft',q5:'',q6:['one','']});
assert.deepEqual(results.map(result=>result.status),['correct','blank','pending','ungraded','correct','blank','ungraded']);
