import { practiceStorageKey, grade, freshProgress, sanitizeProgress, statistics, blankAnswers, gradeBlank, matchedPoints } from './core.mjs';
import { createExamView, examStorageKey, examHistoryKey } from './exam.mjs';
import { downloadStudyJson } from './bank-editor.mjs';
import { showWords } from './words.mjs';
import { questionReviewQueue, wordReviewQueue, readVocabularyProgress, studyDay, mergeReviewMarks } from './review.mjs';
export function startPractice(quizzes, wordLists, openImport, manageBank) {
const root = document.getElementById('main');
const shell=document.querySelector('.shell');
const menuButton=document.getElementById('menu-btn');
function setMenuOpen(open) {
  shell.classList.toggle('menu-open',open);
  menuButton.setAttribute('aria-expanded',String(open));
  menuButton.setAttribute('aria-label',open?'收起导航':'展开导航');
}
let bank, bankId, idSet, questions, papers, STORAGE, progress, gradingEdits;
const wordState={id:'',mode:'cards'};
try { wordState.id=localStorage.getItem('open-practice:last-words') || ''; } catch {}
const types = { choice:'单选题', judgment:'判断题', output:'输出题', blanks:'程序填空', fill:'填空题', subjective:'主观题', design:'综合编程' };
const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const exam=createExamView({root,quizzes,escape:esc,types,codeBox,explanation:explanationHTML,toast,retry:retryQuestions});


let filter = { type:'all', search:'' };
const hasBlanks = q => q.type==='blanks' || q.type==='fill';
let activeList = [];
let copyBlocks = [];
let storageWarned = false;
function discardObsoleteAnswers(answers) {
  for (const [id,at] of Object.entries(gradingEdits)) {
    if (answers[id] && answers[id].at<at) delete answers[id];
  }
}
function useBank(item) {
  bank=item.bank; bankId=item.id; gradingEdits=item.gradingEdits || {};
  questions=new Map(bank.questions.map(q=>[q.id,q]));
  idSet=new Set(questions.keys());
  papers=new Map(bank.papers.map(p=>[p.id,p]));
  STORAGE=practiceStorageKey(bankId);
  progress=freshProgress();
  try {
    const value=localStorage.getItem(STORAGE);
    if (value) progress=sanitizeProgress(JSON.parse(value),idSet);
    discardObsoleteAnswers(progress.answers);
    localStorage.setItem('open-practice:last-quiz',bankId);
  } catch {}
}
let initial=new URLSearchParams(location.search).get('bank');
try { initial ||= localStorage.getItem('open-practice:last-quiz') || localStorage.getItem('portable-bank'); } catch {}
useBank(quizzes.find(q=>q.id===initial) || quizzes[0]);
function persist() {
  progress.updatedAt = Date.now();
  try { localStorage.setItem(STORAGE, JSON.stringify(progress)); }
  catch { if (!storageWarned) { toast('浏览器无法保存进度，可在「管理进度」导出备份'); storageWarned = true; } }
}
function toast(message) {
  const el = document.getElementById('toast');
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.remove('show'), 2600);
}
function highlight(code) {
  const regex = /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|\b(class|struct|public|private|protected|virtual|override|const|static|int|float|double|char|bool|void|return|if|else|for|while|new|delete|using|namespace|template|typename|try|catch|throw|friend|explicit|noexcept|nullptr|auto|true|false|enum|default|switch|case)\b|\b(\d+(?:\.\d+)?)\b/g;
  let last = 0, result = '';
  for (const match of code.matchAll(regex)) {
    result += esc(code.slice(last, match.index));
    const category = match[1] ? 'comment' : match[2] ? 'string' : match[3] ? 'key' : 'number';
    result += '<span class="tk-' + category + '">' + esc(match[0]) + '</span>';
    last = match.index + match[0].length;
  }
  return result + esc(code.slice(last));
}
function codeBox(code, label=bank.codeLabel || '代码') {
  if (!code) return '';
  const index = copyBlocks.push(code) - 1;
  return '<div class="codebox"><div class="code-label"><span>'+esc(label)+'</span><button class="copy-btn" data-copy="'+index+'">复制代码</button></div><pre><code>'+highlight(code)+'</code></pre></div>';
}
function refreshSidebar(view) {
  document.querySelectorAll('[data-nav]').forEach(el => {
    const selected = el.dataset.nav === view;
    el.classList.toggle('active', selected);
    if (selected) el.setAttribute('aria-current','page'); else el.removeAttribute('aria-current');
  });
  const stats = statistics(bank.questions, progress.answers);
  document.getElementById('all-progress').textContent = stats.done + ' / ' + bank.questions.length;
  document.getElementById('all-progress-bar').style.width = (stats.done / bank.questions.length * 100) + '%';
  document.getElementById('wrong-count').textContent = stats.incorrect || '';
  document.getElementById('saved-count').textContent = progress.saved.length || '';
}
function startSession(ids, name, back='#papers', retry=false) {
  if (!ids.length) return toast('当前筛选没有可练习的题目');
  progress.session = { ids, name, back, index:0, queued:retry?[...ids]:[], began:Date.now() };
  persist();
  location.hash = '#practice/0';
  if (location.hash === '#practice/0') render();
}
function retryQuestions(item,ids,name,back) {
  useBank(item);
  startSession(ids,name,back,true);
}
function sessionAnswer(id) {
  return progress.session?.queued?.includes(id)?undefined:progress.answers[id];
}
function recordPractice(q,answer) {
  const session=progress.session;
  const fresh=session.queued?.includes(q.id);
  const mark=progress.review[q.id];
  if (mark?.due!=null && answer.status==='correct') {
    const markedThisRound=!fresh || mark.at>=session.began;
    progress.review[q.id]={at:answer.at,due:markedThisRound?answer.at+2*studyDay:null};
  }
  session.queued=session.queued?.filter(id=>id!==q.id) ?? [];
  progress.answers[q.id]=answer;
  persist();
}
function renderToday() {
  const quizRows=quizzes.map(item=>({item,queue:questionReviewQueue(item)})).filter(row=>row.queue.length);
  const wordRows=wordLists.map(item=>{
    const state=readVocabularyProgress(item.id), round=state.reviewRound;
    const remaining=round?round.order.length-round.index:0;
    return {item,count:remaining || wordReviewQueue(item,state).length,resume:remaining>0};
  }).filter(row=>row.count);
  const section=(title,rows)=>'<section class="study-section"><h2>'+title+'</h2><div class="study-list">'+
    (rows.join('') || '<p class="small-note">暂时没有待复习内容。</p>')+'</div></section>';
  root.innerHTML=header('今日复习','优先重练错题和待核对题，再复习到期的标记题和单词。')+
    section('题目',quizRows.map(({item,queue},i)=>
      '<article class="paper-card study-row"><div><h3>'+esc(item.title)+'</h3><p class="small-note">'+queue.length+
      ' 道待复习</p></div><button class="button secondary" data-today-quiz="'+i+'">复习 '+Math.min(queue.length,10)+' 道</button></article>'))+
    section('单词',wordRows.map(({item,count,resume})=>
      '<article class="paper-card study-row"><div><h3>'+esc(item.title)+'</h3><p class="small-note">'+count+
      ' 个待复习</p></div><a class="button secondary" href="#word-review/'+encodeURIComponent(item.id)+'">'+
      (resume?'继续复习':'复习 '+Math.min(count,12)+' 个')+'</a></article>'));
  root.querySelectorAll('[data-today-quiz]').forEach(button=>button.onclick=()=>{
    const {item,queue}=quizRows[Number(button.dataset.todayQuiz)];
    retryQuestions(item,queue.slice(0,10),item.title+' · 今日复习','#today');
  });
}
function header(title,subtitle) {
  return '<div class="intro-row"><div><h1>'+esc(title)+'</h1><p class="subtitle">'+esc(subtitle)+'</p></div></div>';
}
function renderBanks() {
  root.innerHTML='<div class="collection-heading"><h1>我的题库</h1><span>'+quizzes.length+' 套题库</span></div>'+
    '<div class="paper-grid">'+quizzes.map((item,i)=>{
      const imported=item.id.startsWith('import:quiz:');
      const examLabel=exam.entry(item);
      return '<article class="paper-card"><header class="bank-head"><span class="book-cover"><svg class="ui-icon" aria-hidden="true" focusable="false"><use href="#i-book"/></svg></span><div>'+
        '<h2>'+esc(item.title)+'</h2><p class="small-note">'+(imported?'本机导入':'内置题库')+' · '+item.bank.questions.length+' 道题</p></div>'+
        '<button class="button secondary" data-manage-bank="'+i+'">管理题库</button>'+'</header>'+
        '<div class="bank-actions"><button class="mode-link" data-bank="'+i+'"><svg class="ui-icon" aria-hidden="true" focusable="false"><use href="#i-pen"/></svg><span><strong>刷题模式</strong><small>逐题查看解析</small></span><svg class="ui-icon" aria-hidden="true" focusable="false"><use href="#i-right"/></svg></button>'+
        '<a class="mode-link" href="#exam-setup/'+encodeURIComponent(item.id)+'"><svg class="ui-icon" aria-hidden="true" focusable="false"><use href="#i-clock"/></svg><span><strong>'+examLabel+'</strong><small>'+
        (examLabel==='继续考试'?'回到本次计时作答':'限时作答，交卷看分')+'</small></span><svg class="ui-icon" aria-hidden="true" focusable="false"><use href="#i-right"/></svg></a></div></article>';
    }).join('')+'</div>';
  root.querySelectorAll('[data-bank]').forEach(button=>button.onclick=()=>{
    useBank(quizzes[Number(button.dataset.bank)]);
    const ids=bank.questions.map(q=>q.id), session=progress.session;
    if (session && session.ids.length===ids.length && session.ids.every((id,i)=>id===ids[i])) {
      if (session.back==='#papers' && session.name!==bank.title) { session.name=bank.title; persist(); }
      location.hash='#practice/'+session.index;
    } else startSession(ids,bank.title);
  });
  root.querySelectorAll('[data-manage-bank]').forEach(button=>button.onclick=()=>{
    manageBank(quizzes[Number(button.dataset.manageBank)]);
  });
}
function questionFilters() {
  return '<div class="filters"><select id="type-filter" aria-label="筛选题型"><option value="all">全部题型</option>'+Object.entries(types).map(([id,label])=>'<option value="'+id+'" '+(filter.type===id?'selected':'')+'>'+label+'</option>').join('')+'</select>'+
    '<label class="search filter-search"><span aria-hidden="true">⌕</span><input id="question-search" type="search" placeholder="搜索题干或代码" value="'+esc(filter.search)+'" aria-label="搜索题目"></label></div>';
}
function filterQuestions(list) {
  const search = filter.search.toLowerCase().trim();
  return list.filter(q=>(filter.type==='all'||q.type===filter.type) &&
    (!search||(q.title+' '+q.stem+' '+q.code+' '+q.no).toLowerCase().includes(search)));
}
function renderCollection(view) {
  let title,description,base;
  if (view==='wrong') {
    title='把错过的题，再练一遍';
    description='记录最近一次答错的题。重新答对后，自动移出错题本。';
    base=bank.questions.filter(q=>progress.answers[q.id]?.status==='incorrect');
  } else {
    title='收藏夹'; description='这里显示当前题库里收藏的题目。';
    base=bank.questions.filter(q=>progress.saved.includes(q.id));
  }
  root.innerHTML=header(title,description)+
    '<div class="section-toolbar"><h2 id="collection-count"></h2><button id="practice-filtered" class="button primary">练习当前题目 <span>↗</span></button></div>'+
    questionFilters()+'<div id="question-list" class="question-list"></div>';
  function update() {
    activeList=filterQuestions(base);
    document.getElementById('collection-count').textContent='共 '+activeList.length+' 道题';
    document.getElementById('practice-filtered').disabled=!activeList.length;
    document.getElementById('question-list').innerHTML=activeList.map(q=>{
      const answer=progress.answers[q.id];
      return '<button class="question-row" data-open-question="'+q.id+'"><span class="row-number">'+esc(q.no)+'</span><span class="row-body"><strong>'+esc(q.title)+'</strong><small>'+esc(papers.get(q.paper).title)+' · '+types[q.type]+'</small></span><span class="row-end">'+(answer?.status==='correct'?'已答对':answer?.status==='incorrect'?'待重练':answer?.status==='pending'?'待核对':answer?'已查看':'未作答')+' ↗</span></button>';
    }).join('')||'<div class="empty-state"><div class="empty-symbol" aria-hidden="true">'+(view==='wrong'?'✓':'☆')+'</div><h3>'+ (base.length?'没有符合筛选的题目':view==='wrong'?'还没有错题':'还没有收藏题目')+'</h3><p>'+(view==='wrong'?'作答后，答错的题会保存在这里。':'练题时点击题目右上角的星标，即可收藏。')+'</p><a class="button secondary" href="#papers">去选题库</a></div>';
    document.querySelectorAll('[data-open-question]').forEach(button=>button.onclick=()=>{
      const id=button.dataset.openQuestion;
      startSession(activeList.map(q=>q.id), title, location.hash);
      const index=progress.session.ids.indexOf(id);
      progress.session.index=index;persist();location.hash='#practice/'+index;
    });
  }
  document.getElementById('type-filter').onchange=e=>{filter.type=e.target.value;update();};
  document.getElementById('question-search').oninput=e=>{filter.search=e.target.value;update();};
  document.getElementById('practice-filtered').onclick=()=>startSession(activeList.map(q=>q.id),title,location.hash);
  update();
}
function currentQuestion() {
  const session=progress.session;
  return session ? questions.get(session.ids[session.index]) : null;
}
function explanationHTML(q,answer,showSelf=true) {
  const status={correct:'回答正确',incorrect:'这题需要再想一想',pending:'待核对 · 有内容未能自动确认',reviewed:'已展开参考解析'}[answer.status];
  const className=answer.status==='incorrect'?'bad':['pending','reviewed'].includes(answer.status)?'neutral':'';
  let correct = '';
  if (['choice','judgment'].includes(q.type)) {
    const prefix=q.type==='choice'?String.fromCharCode(65+q.answer)+' · ':'';
    if (!q.ungraded) correct=prefix+q.options[q.answer];
  } else if (hasBlanks(q)) {
    correct=q.answer.map((value,i)=>'[['+(i+1)+']] '+(value==null?'未识别到答案':blankAnswers(value).join(' 或 '))).join('\n');
  } else if (q.type==='output' || q.type==='subjective') correct=q.type==='output' && q.answer===''?'（空输出）':q.answer;
  let html='<section class="feedback" aria-label="作答结果与解析"><div class="feedback-status '+className+'" role="status">'+(answer.status==='correct'?'✓ ':answer.status==='incorrect'?'↺ ':'↳ ')+status+'</div>';
  if (q.answerNote) correct=q.answerNote;
  if(correct) html+='<div class="answer-box"><small>参考答案</small><pre>'+esc(correct)+'</pre></div>';
  if (q.type==='fill' && !q.ungraded && !answer.revealed && Array.isArray(answer.input)) {
    const results=q.answer.map((blank,i)=>gradeBlank(blank,answer.input[i]));
    html+='<p class="tiny-hint">'+results.map((result,i)=>
      '第 '+(i+1)+' 空：'+(result===true?'符合答案':result===false?'数值不符':'待核对')).join(' · ')+'</p>';
  }
  if (q.type==='subjective' && q.rubric?.length) {
    const points=matchedPoints(answer.input,q.rubric);
    html+='<div class="answer-box"><small>采分点</small><ul>'+q.rubric.map((item,i)=>
      '<li>'+esc(item.point)+(answer.status==='pending'?(points[i]?'（检测到相关表述）':'（请核对）'):'')+'</li>').join('')+'</ul></div>';
  }
  if(q.issue) html+='<div class="notice">'+esc(q.issue)+'</div>';
  html+='<div class="explanation">'+q.explanation.map(part=>'<h3>'+esc(part.title)+'</h3><p>'+esc(part.text)+'</p>'+(part.code?codeBox(part.code,'解析中的代码'):'')).join('')+'</div>';
  if(q.reference) html+=codeBox(q.reference,'参考实现');
  if (showSelf && (q.ungraded || q.type==='design' || q.type==='subjective' || q.type==='fill')) html+='<div class="self-check"><button class="button secondary" data-self="correct">我已掌握</button><button class="button secondary" data-self="incorrect">加入错题重练</button></div>';
  html+='</section>';
  return html;
}
function renderPractice(index) {
  const session=progress.session;
  if(!session?.ids.length){location.hash='#papers';return;}
  session.index=Math.max(0,Math.min(session.ids.length-1,Math.floor(Number(index)||0)));
  persist();
  const q=currentQuestion(), paper=papers.get(q.paper), answer=sessionAnswer(q.id);
  const images=q.images||[];
  const mark=progress.review[q.id];
  const marked=mark?.due!=null && mark.at>=(gradingEdits[q.id] ?? 0) &&
    (!session.queued?.includes(q.id) || mark.at>=session.began);
  copyBlocks=[];
  const saved=progress.saved.includes(q.id);
  root.innerHTML='<div class="practice-head"><button class="back-link" id="back-to-list">← 返回选题</button>'+
    '<div class="practice-head-right">刷题模式 <strong>'+(session.index+1)+' / '+session.ids.length+'</strong></div></div>'+
    '<div class="practice-layout"><div><article class="question-card"><div class="q-label"><span class="type-label">'+types[q.type]+'</span><span>原题号 '+esc(q.no)+'</span></div>'+
    '<h2>'+esc(q.title)+'</h2><div class="q-stem">'+esc(q.stem)+'</div>'+
    (images.length?'<div class="source-images">'+images.map((img,i)=>'<img src="'+esc(img)+'" alt="'+esc(q.title)+'原题代码，第 '+(i+1)+' 部分" loading="lazy">').join('')+'</div>':'')+
    codeBox(q.code)+answerArea(q,answer)+(answer?explanationHTML(q,answer):'')+
    '<footer class="question-foot"><div class="question-tools">'+
    '<button type="button" class="tool-action" id="bookmark-question" aria-label="'+(saved?'取消收藏':'收藏此题')+'" aria-pressed="'+saved+'"><svg class="ui-icon" aria-hidden="true"><use href="#i-saved"/></svg>'+(saved?'已收藏':'收藏')+'</button>'+
    '<button type="button" class="tool-action" id="mark-unsure" aria-pressed="'+marked+'"><svg class="ui-icon" aria-hidden="true"><use href="#i-flag"/></svg>没把握</button>'+
    '<span id="confidence-status" class="small-note" role="status">'+(marked?'已加入复习安排':'')+'</span></div>'+
    '<p class="source-link">题目来源 · '+[paper.year,paper.title].filter(Boolean).map(esc).join(' · ')+(q.sourcePage?' · 第 '+esc(q.sourcePage)+' 页':'')+'</p></footer></article>'+
    '<div class="practice-actions"><button class="button secondary" id="previous" '+(session.index===0?'disabled':'')+'>← 上一题</button>'+
    (answer?'<button class="text-btn" id="retry">重新作答</button>':'<span class="tiny-hint">'+(['choice','judgment'].includes(q.type)?'选择后即时解析':q.type==='design'?'对照参考实现自评':'提交后核对解析')+'</span>')+
    '<button class="button secondary" id="next">'+(session.index===session.ids.length-1?'查看本轮进度':'下一题 →')+'</button></div></div>'+navigatorHTML(session)+'</div>';
  document.getElementById('back-to-list').onclick=()=>{location.hash=session.back;};
  document.getElementById('mark-unsure').onclick=event=>{
    const button=event.currentTarget, next=button.getAttribute('aria-pressed')!=='true', now=Date.now();
    progress.review[q.id]={at:now,due:next?now+(answer?.status==='correct'?2*studyDay:0):null};
    persist();
    button.setAttribute('aria-pressed',String(next));
    document.getElementById('confidence-status').textContent=next?'已加入复习安排':'已取消标记';
  };
  document.getElementById('bookmark-question').onclick=()=>{
    const at=progress.saved.indexOf(q.id);
    if(at<0)progress.saved.push(q.id);else progress.saved.splice(at,1);
    persist();renderPractice(session.index);refreshSidebar('papers');
  };
  root.querySelectorAll('[data-choice]').forEach(el=>el.onclick=()=>{
    if(sessionAnswer(q.id))return;
    submitAnswer(q,Number(el.dataset.choice));
  });
  root.querySelectorAll('[data-dot]').forEach(el=>el.onclick=()=>{location.hash='#practice/'+el.dataset.dot;});
  document.getElementById('previous').onclick=()=>{location.hash='#practice/'+(session.index-1);};
  document.getElementById('next').onclick=()=>{location.hash=session.index===session.ids.length-1?'#summary':'#practice/'+(session.index+1);};
  document.getElementById('session-summary').onclick=()=>{location.hash='#summary';};
  document.getElementById('retry')?.addEventListener('click',()=>{
    delete progress.answers[q.id];persist();renderPractice(session.index);refreshSidebar('papers');
  });
  document.getElementById('submit-answer')?.addEventListener('click',()=>{
    const value=hasBlanks(q)?[...root.querySelectorAll('[data-blank]')].map(el=>el.value):document.getElementById('answer-input').value;
    if(Array.isArray(value)?value.some(x=>!x.trim()):!value.trim())return toast('先填写答案，再核对解析');
    submitAnswer(q,value);
  });
  document.getElementById('reveal-answer')?.addEventListener('click',()=>{
    let input=hasBlanks(q)?[...root.querySelectorAll('[data-blank]')].map(el=>el.value):document.getElementById('answer-input')?.value||'';
    recordPractice(q,{status:'reviewed',input,revealed:true,at:Date.now()});renderPractice(session.index);refreshSidebar('papers');
  });
  root.querySelectorAll('[data-self]').forEach(el=>el.onclick=()=>{
    recordPractice(q,{...progress.answers[q.id],status:el.dataset.self,at:Date.now()});renderPractice(session.index);refreshSidebar('papers');
    toast(el.dataset.self==='correct'?'已标记为掌握':'已加入错题本');
  });
}
function answerArea(q,answer) {
  if(['choice','judgment'].includes(q.type)) {
    return '<div class="options" role="group" aria-label="答案选项">'+q.options.map((value,i)=>{
      const selected=answer&&Number(answer.input)===i;
      const state=answer&&!q.ungraded&&i===q.answer?'correct':selected&&!q.ungraded?'incorrect':'';
      return '<button class="option '+state+'" data-choice="'+i+'" aria-disabled="'+!!answer+'"><span class="option-letter">'+(q.type==='choice'?String.fromCharCode(65+i):i===0?'T':'F')+'</span><span class="option-body">'+esc(value)+'</span>'+(state||selected?'<small class="option-result">'+(state==='correct'?'✓ 正确答案':state==='incorrect'?'× 你的选择':'你的选择')+'</small>':'')+'</button>';
    }).join('')+'</div>';
  }
  const locked=!!answer;
  let html='';
  if(hasBlanks(q)) {
    html='<div class="blank-inputs">'+q.answer.map((_,i)=>'<div class="blank-row"><label for="blank-'+i+'">[['+(i+1)+']]</label><input id="blank-'+i+'" data-blank="'+i+'" spellcheck="false" autocomplete="off" value="'+esc(answer?.input?.[i]||'')+'" '+(locked?'readonly':'')+'></div>').join('')+'</div>';
  } else {
    html='<label class="q-input-label" for="answer-input">'+(q.type==='design'?'写下你的实现或思路':q.type==='subjective'?'写下你的答案':'填写输出结果')+'</label><textarea id="answer-input" class="answer-input" spellcheck="false" placeholder="'+(q.type==='design'?'在这里草拟代码，再对照参考实现自评。':q.type==='subjective'?'用自己的话回答…':'逐行输入程序输出…')+'" '+(locked?'readonly':'')+'>'+esc(answer?.input||'')+'</textarea>';
  }
  if(!locked)html+='<div class="input-actions">'+(q.type!=='design'?'<button class="button primary" id="submit-answer">提交并查看解析</button>':'')+'<button class="button secondary" id="reveal-answer">'+(q.type==='design'?'展开参考实现与解析':'直接看解析')+'</button></div><p class="tiny-hint">'+(q.type==='blanks'?'自动核对忽略空白差异；其他等价实现可对照解析。':q.type==='design'?'对照参考实现自评。':q.type==='subjective'||q.type==='fill'?'系统按等价答案和已配置的采分点判断。待核对时可对照参考答案自评。':'按原顺序输入各行，行末空格可省略。')+'</p>';
  return html;
}
function submitAnswer(q,input) {
  const result=grade(q,input);
  recordPractice(q,{status:result===true?'correct':result===false?'incorrect':'pending',input,revealed:false,at:Date.now()});renderPractice(progress.session.index);refreshSidebar('papers');
  requestAnimationFrame(()=>root.querySelector('.feedback')?.scrollIntoView({block:'nearest',behavior:'smooth'}));
}
function navigatorHTML(session) {
  const qs=session.ids.map(id=>questions.get(id)),stats=statistics(qs,Object.fromEntries(qs.map(q=>[q.id,sessionAnswer(q.id)])));
  return '<aside class="navigator"><h3>本轮答题卡</h3><p class="nav-progress">已练 '+stats.done+' / '+qs.length+' · 答对 '+stats.correct+'</p><div class="thin-bar"><i style="width:'+(stats.done/qs.length*100)+'%"></i></div><div class="nav-dots">'+qs.map((q,i)=>'<button class="nav-dot '+(sessionAnswer(q.id)?.status||'')+(i===session.index?' current':'')+'" data-dot="'+i+'" title="'+esc(q.no+' '+q.title)+'" aria-label="跳到第 '+(i+1)+' 题，'+({correct:'答对',incorrect:'待重练',reviewed:'已查看解析',pending:'待核对'}[sessionAnswer(q.id)?.status]||'未作答')+'" '+(i===session.index?'aria-current="step"':'')+'>'+(i+1)+'</button>').join('')+'</div><div class="nav-legend"><span><i class="here"></i>当前题</span><span><i class="yes"></i>答对</span><span><i class="bad"></i>待重练</span><span><i class="review"></i>待核对 / 已查看</span></div><button class="button secondary" id="session-summary">查看本轮进度</button></aside>';
}
function renderSummary() {
  const session=progress.session;
  if(!session){location.hash='#papers';return;}
  const qs=session.ids.map(id=>questions.get(id)),stats=statistics(qs,Object.fromEntries(qs.map(q=>[q.id,sessionAnswer(q.id)])));
  const wrong=qs.filter(q=>sessionAnswer(q.id)?.status==='incorrect');
  const untouched=qs.filter(q=>!sessionAnswer(q.id));
  root.innerHTML=header(session.name,'可继续补完未答题，或集中重练本轮错题。')+
    '<section class="finish-panel"><h2>'+ (untouched.length?'本轮还有 '+untouched.length+' 道未作答':'本轮题目都已练过')+'</h2><div class="metrics"><div><strong>'+stats.done+'/'+qs.length+'</strong><span>已练题目</span></div><div><strong>'+stats.correct+'</strong><span>答对 / 自评掌握</span></div><div><strong>'+stats.incorrect+'</strong><span>待重练</span></div></div><div class="input-actions">'+
    (untouched.length?'<button class="button primary" id="continue-remaining">继续未答题 →</button>':'')+
    (wrong.length?'<button class="button secondary" id="retry-wrong">重练本轮错题</button>':'')+
    '<a class="button secondary" href="'+esc(session.back)+'">返回'+({'#today':'今日复习','#exam-history':'考试历史'}[session.back]||'选题')+'</a></div>'+
    (stats.pending?'<p class="tiny-hint">'+stats.pending+' 道题待核对，可点题号查看参考答案。</p>':'')+
    (stats.reviewed?'<p class="tiny-hint">另有 '+stats.reviewed+' 道题仅查看了解析，未计为答对。</p>':'')+'</section>'+
    '<div class="question-list">'+qs.map((q,i)=>'<button class="question-row" data-result="'+i+'"><span class="row-number">'+esc(q.no)+'</span><span class="row-body"><strong>'+esc(q.title)+'</strong><small>'+types[q.type]+'</small></span><span class="row-end">'+({correct:'✓ 已掌握',incorrect:'↺ 待重练',reviewed:'已查看解析',pending:'待核对'}[sessionAnswer(q.id)?.status]||'未作答')+'</span></button>').join('')+'</div>';
  document.getElementById('continue-remaining')?.addEventListener('click',()=>{location.hash='#practice/'+session.ids.indexOf(untouched[0].id);});
  document.getElementById('retry-wrong')?.addEventListener('click',()=>{
    startSession(wrong.map(q=>q.id),session.name+' · 错题重练',session.back,true);
  });
  root.querySelectorAll('[data-result]').forEach(el=>el.onclick=()=>{location.hash='#practice/'+el.dataset.result;});
}
function render() {
  const hash=location.hash.slice(1)||'papers';
  const [view,arg,attemptId]=hash.split('/');
  copyBlocks=[];
  exam.stop();
  const examRoute=['exam','exam-setup','exam-result'].includes(view);
  shell.classList.toggle('exam-page',examRoute);
  setMenuOpen(false);
  if (examRoute) {
    exam.render(view,arg,attemptId);
    window.scrollTo(0,0);
    return;
  }
  if(view==='papers')renderBanks();
  else if(view==='today')renderToday();
  else if(view==='exam-history')exam.history(arg);
  else if(view==='words')showWords(root,wordLists,wordState,toast);
  else if(view==='word-review') {
    const item=wordLists.find(list=>encodeURIComponent(list.id)===arg);
    if (!item) { location.hash='#today'; return; }
    showWords(root,[item],{id:item.id,mode:'test'},toast,true);
  }
  else if(['wrong','saved'].includes(view))renderCollection(view);
  else if(view==='practice')renderPractice(arg);
  else if(view==='summary')renderSummary();
  else {location.hash='#papers';return;}
  const sessionNav={'#today':'today','#exam-history':'exam-history'}[progress.session?.back]||'papers';
  const nav=['practice','summary'].includes(view)?sessionNav:view==='word-review'?'today':view;
  refreshSidebar(nav);
  const breadcrumbs={today:'今日复习','word-review':'单词复习','exam-history':'考试历史',papers:'我的题库',words:'我的词汇表',wrong:bank.title+' / 错题本',saved:bank.title+' / 收藏夹',practice:progress.session?.name,summary:'本轮进度'};
  document.getElementById('breadcrumb').textContent=breadcrumbs[view]||'Open Practice';
  window.scrollTo(0,0);
}
root.addEventListener('click',async event=>{
  const button=event.target.closest('[data-copy]');
  if(!button)return;
  try{await navigator.clipboard.writeText(copyBlocks[Number(button.dataset.copy)]);toast('代码已复制');}
  catch{toast('浏览器限制复制，可在代码块中选择文本复制');}
});
menuButton.onclick=()=>setMenuOpen(!shell.classList.contains('menu-open'));
document.querySelector('.sidebar-backdrop').onclick=()=>setMenuOpen(false);
document.getElementById('sidebar').addEventListener('click',event=>{
  if (event.target.closest('a')) setMenuOpen(false);
});
document.addEventListener('keydown',event=>{
  if (event.key==='Escape' && shell.classList.contains('menu-open')) {
    setMenuOpen(false);
    menuButton.focus();
  }
});
const privacyButton=document.getElementById('open-privacy');
const privacyDialog=document.getElementById('privacy-dialog');
privacyButton.onclick=()=>{
  if (shell.classList.contains('menu-open')) {
    setMenuOpen(false);
    menuButton.focus();
  }
  privacyDialog.showModal();
  privacyDialog.scrollTop=0;
};
document.getElementById('data-options').onclick=()=>{
  setMenuOpen(false);
  document.getElementById('progress-dialog').showModal();
};
document.getElementById('export-progress').onclick=()=>{
  downloadStudyJson({...progress,bankId},'OpenPractice-progress.json');
};
document.getElementById('import-progress').onchange=async e=>{
  const file=e.target.files[0];if(!file)return;
  try{
    if(file.size>4_000_000)throw new Error('进度文件过大');
    const data=JSON.parse(await file.text());
    if ((data.bankId || 'oop') !== bankId) { e.target.value=''; toast('请先切换到这份进度所属的题库'); return; }
    const imported=sanitizeProgress(data,idSet);
    discardObsoleteAnswers(imported.answers);
    for(const [id,answer] of Object.entries(imported.answers)){
      if(!progress.answers[id]||answer.at>=progress.answers[id].at)progress.answers[id]=answer;
    }
    progress.saved=[...new Set([...progress.saved,...imported.saved])];
    progress.review=mergeReviewMarks(progress.review,imported.review);
    if(imported.session)progress.session=imported.session;
    persist();document.getElementById('progress-dialog').close();render();toast('进度已导入');
  }catch{toast('文件格式不正确，请使用本站导出的进度文件');}
  e.target.value='';
};
document.getElementById('reset-progress').onclick=()=>{
  if(!window.confirm('清空当前题库的全部作答和收藏？'))return;
  progress=freshProgress();persist();document.getElementById('progress-dialog').close();location.hash='#papers';render();toast('进度已清空');
};
window.addEventListener('hashchange',()=>{filter={type:'all',search:''};render();});
render();
return {
refresh(item) {
  if (bankId===item.id) useBank(item);
  render();
},
remove(item) {
  if (bankId===item.id) useBank(quizzes[0]);
  let message='题库已删除';
  try {
    localStorage.removeItem(practiceStorageKey(item.id));
    localStorage.removeItem(examStorageKey(item.id));
    localStorage.removeItem(examHistoryKey(item.id));
  } catch { message='题库已删除，但浏览器未能清除作答记录'; }
  render();
  toast(message);
},
select(item) {
  if (item.kind==='quiz') { useBank(item); location.hash='#papers'; }
  else { wordState.id=item.id; wordState.mode='cards'; try { localStorage.setItem('open-practice:last-words',item.id); } catch {} location.hash='#words'; }
  render();
}};
}
