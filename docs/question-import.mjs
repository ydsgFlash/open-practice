const questionStart=/^(?:第\s*(\d+)\s*题[：:\s]*|[(（](\d+)[)）]\s*|(\d+)\s*[.．、:：)）](?!\d)\s*)(\S.*)$/;
const sectionStart=/^(?:[一二三四五六七八九十\d]+[、.．]\s*)?(单项选择|单选|多项选择|多选|选择|判断|是非|填空|简答|主观|问答|论述|计算|综合)(?:题)?(?:[（(：:\s]|$)/;
const inlineKey=/^(?:参考答案(?:与解析|及解析)?|答案(?:与解析|及解析)?)[：:]\s*(?=\d)(.*)$/;
const answerSection=/^(?:[一二三四五六七八九十]+[、.．]\s*)?(?:参考答案(?:与解析|及解析)?|答案(?:与解析|及解析)?|参考解答|答题卡)[：:]?$/;
const labelPattern=/(?:[【\[](?:参考)?(答案|解析|解答|详解)[】\]]|(?:^|\s)(?:参考)?(答案|解析|解答|详解)\s*[:：])\s*/g;
const optionPattern=/(?:^|\s)([A-HＡ-Ｈ])[.．、:：)）]\s*/g;
const blankPattern=/_{2,}|＿{2,}|（[ \t　]+）|\([ \t　]+\)/g;
const blankNumber=/\[\[\d+\]\]/g;

function sectionType(label) {
  if (/^多/.test(label)) return 'multiple';
  if (/选/.test(label)) return 'choice';
  if (/判断|是非/.test(label)) return 'judgment';
  if (/填空/.test(label)) return 'fill';
  return 'subjective';
}
function labels(text) {
  const tags=[...text.matchAll(labelPattern)];
  const fields={body:text.slice(0,tags[0]?.index ?? text.length).trim()};
  for (const [i,tag] of tags.entries()) {
    const key=/答案|解答/.test(tag[1] || tag[2])?'answer':'explanation';
    fields[key]=text.slice(tag.index+tag[0].length,tags[i+1]?.index ?? text.length).trim();
  }
  return fields;
}
function takeOptions(text) {
  const tags=[...text.matchAll(optionPattern)];
  if (!tags.length || tags[0][1].normalize('NFKC')!=='A') return {stem:text,options:[],irregular:false};
  const options=tags.map((tag,i)=>text.slice(tag.index+tag[0].length,tags[i+1]?.index ?? text.length).trim());
  const irregular=tags.some((tag,i)=>tag[1].normalize('NFKC')!==String.fromCharCode(65+i)) || options.some(o=>!o);
  return {stem:text.slice(0,tags[0].index).trim(),options,irregular};
}
function choiceIndex(answer,options) {
  const token=answer.trim().normalize('NFKC').toUpperCase();
  const letter=/^([A-H])(?:项|[.。])?$/.exec(token);
  if (letter) {
    const index=letter[1].charCodeAt(0)-65;
    return index<options.length?index:null;
  }
  const index=options.indexOf(answer.trim());
  return index<0?null:index;
}
function convert(record, index) {
  const fields=labels(record.lines.join('\n'));
  const official=record.key || {};
  let answer=fields.answer || official.answer || '';
  const explanation=fields.explanation || official.explanation;
  let {stem,options,irregular}=takeOptions(fields.body);
  const inline=stem.match(/[（(]\s*([A-HＡ-Ｈ]|[√✓×✗])\s*[）)]\s*$/);
  if (inline && (options.length || record.type==='judgment' || /[√✓×✗]/.test(inline[1]))) {
    if (!answer) answer=inline[1];
    stem=stem.slice(0,inline.index).trim()+'（　）';
  }
  let type=record.type, recognized=null;
  if (type==='multiple' || irregular) {
    stem=fields.body;
    type='subjective';
    recognized=answer;
    irregular=true;
  } else if (options.length>=2 || type==='choice') {
    type='choice';
    recognized=choiceIndex(answer,options);
    if (options.length<2) { type='subjective'; stem=fields.body; irregular=true; recognized=answer; }
  } else if (type==='judgment' || /^(?:对|错|正确|错误|[√✓×✗TF])$/i.test(answer)) {
    type='judgment';
    options=['正确','错误'];
    const value=answer.toUpperCase().replace(/[。.!！]$/,'').trim();
    if (/^(?:对|正确|是|[√✓T]|TRUE)$/.test(value)) recognized=0;
    if (/^(?:错|错误|否|[×✗F]|FALSE)$/.test(value)) recognized=1;
  } else if (type==='fill' || stem.search(blankPattern)>=0 || stem.search(blankNumber)>=0) {
    type='fill';
    let count=0;
    stem=stem.replace(/\[\[\d+\]\]|_{2,}|＿{2,}|（[ \t　]+）|\([ \t　]+\)/g,()=>'[['+(++count)+']]');
    const values=answer ? (count>1?answer.split(/[；;、]|\n/).map(s=>s.trim()):[answer]) : [];
    if (!count && !values.length) count=1;
    const blanks=count || values.length;
    if (values.length===blanks && values.every(Boolean)) recognized=values;
    else recognized=Array.from({length:blanks},()=>null);
  } else {
    type='subjective';
    recognized=answer;
  }
  const ungraded=irregular || recognized===null || recognized==='' || (type==='fill' && recognized.includes(null));
  const reference=type==='subjective' && answer?answer:'';
  const warning=irregular?'题目选项需要核对，将按主观题练习。':
    ungraded?'未识别到可判分的答案，可查看原文后自评。':'';
  return {
    id:'q'+(index+1), no:record.no, type, title:'第 '+record.no+' 题', stem:stem || fields.body,
    ...(type==='choice'||type==='judgment'?{options}:{}),
    answer:recognized,
    ...(ungraded?{ungraded:true,issue:warning,...(answer&&!reference?{answerNote:answer}:{})}:{}),
    explanation:[{title:explanation?'原文解析':'导入说明',
      text:explanation || (reference?'参考答案来自导入资料。':ungraded?'导入资料中的答案需要核对。':'原文未提供解析。')}]
  };
}

export function recognizeQuestions(raw) {
  const records=[], keyRows=[];
  let type=null, current=null, inKey=false, unassigned=0;
  for (const row of raw.replace(/^\uFEFF/,'').split(/\r\n?|\n/)) {
    const line=row.trim();
    if (!line) { if (current) current.lines.push(''); continue; }
    const attachedKey=inlineKey.exec(line);
    if (answerSection.test(line) || attachedKey) {
      inKey=true;
      current=null;
      if (attachedKey) keyRows.push(attachedKey[1]);
      continue;
    }
    const section=sectionStart.exec(line);
    if (section && !questionStart.test(line)) {
      type=sectionType(section[1]); current=null;
      if (inKey) keyRows.push({section:true});
      continue;
    }
    if (inKey) { keyRows.push(line); continue; }
    const start=questionStart.exec(line);
    if (start) {
      current={no:start[1] || start[2] || start[3],type,lines:[start[4]]};
      records.push(current);
    } else if (current) current.lines.push(row);
    else if (records.length) unassigned++;
  }
  if (!records.length) return null;
  if (records.length>1500) throw Error('一次最多识别 1500 道题，请拆分资料后导入');
  const answerGroups=new Map();
  let active=null;
  for (const line of keyRows) {
    if (typeof line!=='string') { active=null; continue; }
    const groups=[...line.matchAll(/(?:^|\s)(\d+)\s*[.．、:：)）](?!\d)\s*/g)];
    for (const [i,match] of groups.entries()) {
      const group={lines:[line.slice(match.index+match[0].length,groups[i+1]?.index ?? line.length)]};
      const entries=answerGroups.get(match[1]) || [];
      entries.push(group);
      answerGroups.set(match[1],entries);
      active=group;
    }
    if (!groups.length && active) active.lines.push(line);
  }
  const occurrences=new Map();
  for (const q of records) occurrences.set(q.no,(occurrences.get(q.no) || 0)+1);
  for (const q of records) {
    const entries=answerGroups.get(q.no);
    if (occurrences.get(q.no)!==1 || entries?.length!==1) continue;
    const fields=labels(entries[0].lines.join('\n'));
    q.key={answer:fields.answer || fields.body,explanation:fields.explanation};
  }
  return {questions:records.map(convert),unassigned};
}
