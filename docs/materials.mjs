import { validateBank } from './banks.mjs';

const wordHeaders = ['word','term','english','单词','词条','英文'];
const meaningHeaders = ['meaning','definition','translation','释义','词义','中文','翻译'];
const exampleHeaders = ['example','sentence','例句'];
const clean = value => typeof value === 'string' ? value.trim() : '';

function vocabulary(title, rows) {
  if (!rows.length) throw Error('词汇表至少需要一个单词');
  const seen = new Map();
  const words = [];
  for (const [i,row] of rows.entries()) {
    const word = clean(row?.word), meaning = clean(row?.meaning), example = clean(row?.example);
    if (!word || !meaning) throw Error('第 '+(i+1)+' 个词条缺少单词或释义');
    const key = JSON.stringify([word,meaning,example]);
    if (!seen.has(key)) { words.push({word,meaning,example}); seen.set(key,true); }
  }
  return {kind:'words',title,words};
}

// Read quoted CSV/TSV, including separators, doubled quotes and newlines inside cells.
function splitTable(text, separator) {
  const rows = [];
  let row = [], field = '', quoted = false, closed = false;
  for (let i=0; i<=text.length; i++) {
    const ch = i===text.length ? '\n' : text[i];
    if (quoted) {
      if (ch!=='"') field += ch;
      else if (text[i+1]==='"') { field += '"'; i++; }
      else { quoted=false; closed=true; }
    } else if (ch===separator || ch==='\n') {
      row.push(field.trim()); field=''; closed=false;
      if (ch==='\n') { if (row.some(Boolean)) rows.push(row); row=[]; }
    } else if (ch==='"' && !field.trim() && !closed) { quoted=true; field=''; }
    else if (closed && ch.trim()) throw Error('表格引号后应为分隔符，请检查第 '+(rows.length+1)+' 行');
    else field+=ch;
  }
  if (quoted) throw Error('表格中的双引号没有闭合');
  return rows;
}

function readWordTable(text, title, name) {
  text=text.replace(/\r\n?/g,'\n');
  const first=text.split('\n').find(line=>line.trim()) || '';
  const separator=first.includes('\t')?'\t':first.includes(',')?',':first.includes('，')?'，':null;
  let rows;
  if (separator) rows=splitTable(text,separator);
  else if (/\.txt$/i.test(name)) {
    rows=text.split('\n').filter(line=>line.trim()).map((line,i)=>{
      const pair=line.trim().match(/^(.+?)(?:\s+[-–—]\s+|\s{2,}|\s+(?=[\u3400-\u9fff]))(.+)$/);
      if (!pair) throw Error('第 '+(i+1)+' 行需要用 Tab 或逗号隔开单词和释义');
      return pair.slice(1);
    });
  } else throw Error('未识别到两列，请用逗号或 Tab 分隔单词和释义');
  const firstRow=(rows[0] || []).map(s=>s.toLowerCase());
  const w=firstRow.findIndex(s=>wordHeaders.includes(s));
  const m=firstRow.findIndex(s=>meaningHeaders.includes(s));
  const hasHeader=w>=0 && m>=0;
  const e=hasHeader?firstRow.findIndex(s=>exampleHeaders.includes(s)):2;
  if (hasHeader) rows.shift();
  return vocabulary(title,rows.map((r,i)=>{
    if (!hasHeader && r.length>3) throw Error('第 '+(i+1)+' 行超过三列。含逗号的释义请用双引号括起');
    return {word:r[hasHeader?w:0],meaning:r[hasHeader?m:1],example:r[e]};
  }));
}

export function parseMaterial(raw,name) {
  const text=raw.replace(/^\uFEFF/,'').trim();
  const filename=name.replace(/\.[^./]+$/,'') || '我的资料';
  if (!text) throw Error('文件为空');
  if (!/\.json$/i.test(name) && !/^[{\[]/.test(text)) return readWordTable(text,filename,name);
  let data;
  try { data=JSON.parse(text); } catch { throw Error('JSON 无法解析，请检查引号、换行和逗号'); }
  const title=clean(data?.title) || filename;
  if (Array.isArray(data?.questions)) {
    const bank={...data,version:data.version ?? 1,title};
    const paper='source';
    bank.papers ??= [{id:paper,title,year:'',kind:''}];
    bank.topics ??= [];
    bank.questions=bank.questions.map((q,i)=>({
      ...q,id:q?.id ?? 'q'+(i+1),paper:q?.paper ?? bank.papers[0]?.id,no:q?.no ?? String(i+1),
      title:q?.title ?? '第 '+(i+1)+' 题',topics:q?.topics ?? [],
      explanation:typeof q?.explanation==='string'?[{title:'解析',text:q.explanation}]:q?.explanation
    }));
    validateBank(bank);
    return {kind:'quiz',title,bank};
  }
  const words=Array.isArray(data)?data:data?.words;
  if (Array.isArray(words)) return vocabulary(title,words);
  if (data?.answers) throw Error('这是作答记录，请在「管理进度」中导入');
  throw Error('JSON 需要包含 questions（题库）或 words（词汇表）');
}

export function openMaterialStore() {
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open('open-practice-materials',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('materials',{keyPath:'id'});
    req.onerror=()=>reject(req.error);
    req.onsuccess=()=>resolve(req.result);
  });
}
export function allMaterials(db) {
  return new Promise((resolve,reject)=>{
    const req=db.transaction('materials').objectStore('materials').getAll();
    req.onsuccess=()=>resolve(req.result); req.onerror=()=>reject(req.error);
  });
}
export function saveMaterial(db,item,previous=null) {
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('materials','readwrite');
    const store=tx.objectStore('materials'), request=store.getAll();
    let repeated=false, issue='';
    request.onsuccess=()=>{
      const rows=request.result;
      const sameName=rows.find(row=>row.kind===item.kind && row.title===item.title && row.id!==previous?.id);
      if (previous && JSON.stringify(rows.find(row=>row.id===previous.id))!==JSON.stringify(previous)) {
        issue='题库已在其他页面更新，请刷新后重试';
      } else if (sameName) {
        if (!previous && JSON.stringify(sameName.bank ?? sameName.words)===JSON.stringify(item.bank ?? item.words)) {
          Object.assign(item,sameName);
          repeated=true;
        } else issue='已有同名资料，请使用不同的名称';
      } else if (previous) {
        store.put(item);
      } else {
        const base='import:'+item.kind+':'+item.title;
        const occupied=new Set(rows.map(row=>row.id));
        item.id=base;
        for (let suffix=2; occupied.has(item.id); suffix++) item.id=base+':'+suffix;
        store.add(item);
      }
      if (issue) tx.abort();
    };
    tx.oncomplete=()=>resolve(repeated);
    tx.onabort=()=>reject(Error(issue || '保存失败，请检查设备可用空间'));
  });
}

export function deleteMaterial(db,id) {
  return new Promise((resolve,reject)=>{
    const transaction=db.transaction('materials','readwrite');
    transaction.objectStore('materials').delete(id);
    transaction.oncomplete=()=>resolve();
    transaction.onabort=()=>reject(Error('无法删除本地题库，请重试'));
  });
}
