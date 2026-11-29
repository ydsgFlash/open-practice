import { grade, freshProgress, sanitizeProgress, statistics } from './core.mjs';
export function startPractice(bank, bankId) {
const root = document.getElementById('main');
const idSet = new Set(bank.questions.map(q => q.id));
const questions = new Map(bank.questions.map(q => [q.id, q]));
const topics = new Map(bank.topics.map(t => [t.id, t]));
const papers = new Map(bank.papers.map(p => [p.id, p]));
const types = { choice:'单选题', judgment:'判断题', output:'输出题', blanks:'程序填空', design:'综合编程' };
const STORAGE = bankId === 'oop' ? 'oop-practice-progress-v1' : 'open-practice:' + bankId;
const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
let progress = freshProgress();
let filter = { type:'all', paper:'all', search:'' };
let activeList = [];
let copyBlocks = [];
let storageWarned = false;
try {
  const value = localStorage.getItem(STORAGE);
  if (value) progress = sanitizeProgress(JSON.parse(value), idSet);
} catch { /* A damaged or unavailable store should not prevent practice. */ }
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
function paperQuestions(paper) { return bank.questions.filter(q => q.paper === paper); }
function topicName(id) { return topics.get(id)?.title || id; }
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
function startSession(ids, name, back='#papers') {
  if (!ids.length) return toast('当前筛选没有可练习的题目');
  progress.session = { ids, name, back, index:0 };
  persist();
  location.hash = '#practice/0';
  if (location.hash === '#practice/0') render();
}
function continuePaper(id) {
  const list = paperQuestions(id), previous = progress.session;
  if (previous && previous.ids.length === list.length &&
      previous.ids.every((q, i) => q === list[i].id)) {
    location.hash = '#practice/' + previous.index;
    return;
  }
  startSession(list.map(q=>q.id), papers.get(id).title);
}
function header(eyebrow, title, subtitle, stats=false) {
  return '<div class="intro-row"><div><p class="page-eyebrow">'+esc(eyebrow)+'</p><h1>'+esc(title)+'</h1><p class="subtitle">'+esc(subtitle)+'</p></div>'+
    (stats ? '<div class="stat-strip"><div><strong>'+bank.papers.length+'</strong><small>份试卷与练习</small></div><div><strong>'+bank.questions.length+'</strong><small>道题逐题解析</small></div></div>' : '')+'</div>';
}
function renderPapers() {
  root.innerHTML = header('Practice by paper','从一套题，开始复习','选择试卷开始练习，作答后查看解析。', true) +
    '<section class="continue-card"><div><p class="overline">'+(progress.session?'上次的练习':'开始今天的练习')+'</p><h2>'+esc(progress.session?.name || bank.papers[0].title)+'</h2><p>'+
    (progress.session ? '第 '+(progress.session.index+1)+' / '+progress.session.ids.length+' 题 · 已自动保存' : paperQuestions(bank.papers[0].id).length+' 道题')+
    '</p></div><div class="motif" aria-hidden="true">{ }</div><button class="button" id="continue-practice">'+(progress.session?'继续练习':'开始练习')+' <span>↗</span></button></section>'+
    '<div class="section-toolbar"><h2>全部试卷与练习</h2><label class="search"><span aria-hidden="true">⌕</span><input id="paper-search" type="search" placeholder="搜索年份或试卷" aria-label="搜索试卷"></label></div>'+
    '<div class="paper-grid" id="paper-grid"></div>';
  showPaperCards('');
  document.getElementById('paper-search').addEventListener('input', e => showPaperCards(e.target.value));
  document.getElementById('continue-practice').onclick = () => {
    if (progress.session) location.hash = '#practice/'+progress.session.index;
    else continuePaper(bank.papers[0].id);
  };
}
function showPaperCards(search) {
  const items = bank.papers.filter(p=>(p.title+p.year).toLowerCase().includes(search.toLowerCase()));
  const grid = document.getElementById('paper-grid');
  grid.innerHTML = items.map((p,index) => {
    const qs = paperQuestions(p.id), stats = statistics(qs,progress.answers);
    const kindCounts = Object.entries(types).map(([type, label]) => {
      const count = qs.filter(q=>q.type===type).length;
      return count ? label+' '+count : '';
    }).filter(Boolean).join(' · ');
    return '<article class="paper-card"><div class="paper-top"><span class="paper-icon" aria-hidden="true">'+(p.id==='ex'?'⌘':'▤')+'</span><span class="small-note">'+esc(p.kind)+'</span></div>'+
      '<h3>'+esc(p.title)+'</h3><div class="paper-details">'+kindCounts+'</div><div class="card-bottom"><span class="card-progress">'+(stats.done ? '已练 '+stats.done+' / '+qs.length : qs.length+' 道题 · 尚未开始')+'</span>'+
      '<button class="start-link" data-paper="'+p.id+'">'+(stats.done?'继续练习':'开始练习')+' <span aria-hidden="true">↗</span></button></div></article>';
  }).join('') || '<div class="empty-state">没有找到对应试卷</div>';
  grid.querySelectorAll('[data-paper]').forEach(button=>button.onclick=()=>continuePaper(button.dataset.paper));
}
function renderTopics() {
  root.innerHTML = header('Practice by topic','按专题，把知识串起来','跨年份集中练习一个知识点。综合题可属于多个专题。') +
    '<div class="topics-grid">'+bank.topics.map(topic=>{
      const qs=bank.questions.filter(q=>q.topics.includes(topic.id));
      const stats=statistics(qs,progress.answers);
      return '<a href="#topic/'+topic.id+'" class="topic-card"><div class="topic-icon" aria-hidden="true">'+esc(topic.icon)+'</div><h3>'+esc(topic.title)+'</h3><p>'+esc(topic.description)+'</p><div class="topic-tail"><span>'+qs.length+' 题'+(stats.done?' · 已练 '+stats.done:'')+'</span><span aria-hidden="true">↗</span></div></a>';
    }).join('')+'</div>';
}
function questionFilters() {
  return '<div class="filters"><select id="type-filter" aria-label="筛选题型"><option value="all">全部题型</option>'+Object.entries(types).map(([id,label])=>'<option value="'+id+'" '+(filter.type===id?'selected':'')+'>'+label+'</option>').join('')+'</select>'+
    '<select id="source-filter" aria-label="筛选试卷"><option value="all">全部试卷</option>'+bank.papers.map(p=>'<option value="'+p.id+'" '+(filter.paper===p.id?'selected':'')+'>'+esc(p.title)+'</option>').join('')+'</select>'+
    '<label class="search filter-search"><span aria-hidden="true">⌕</span><input id="question-search" type="search" placeholder="搜索题干或代码" value="'+esc(filter.search)+'" aria-label="搜索题目"></label></div>';
}
function filterQuestions(list) {
  const search = filter.search.toLowerCase().trim();
  return list.filter(q=>(filter.type==='all'||q.type===filter.type) &&
    (filter.paper==='all'||q.paper===filter.paper) &&
    (!search||(q.title+' '+q.stem+' '+q.code+' '+q.no).toLowerCase().includes(search)));
}
function renderCollection(view, topicId) {
  const topic = topics.get(topicId);
  let title, description, base, eyebrow;
  if (view==='topic') {
    if (!topic) { location.hash='#topics'; return; }
    title=topic.title; eyebrow='Practice by topic'; description=topic.description;
    base=bank.questions.filter(q=>q.topics.includes(topicId));
  } else if (view==='wrong') {
    title='把错过的题，再练一遍'; eyebrow='Review mistakes';
    description='记录最近一次答错的题。重新答对后，自动移出错题本。';
    base=bank.questions.filter(q=>progress.answers[q.id]?.status==='incorrect');
  } else {
    title='收藏夹'; eyebrow='Saved questions'; description='收好需要反复推敲的代码和概念。';
    base=bank.questions.filter(q=>progress.saved.includes(q.id));
  }
  root.innerHTML=header(eyebrow,title,description)+
    '<div class="section-toolbar"><h2 id="collection-count"></h2><button id="practice-filtered" class="button primary">练习当前题目 <span>↗</span></button></div>'+
    questionFilters()+'<div id="question-list" class="question-list"></div>';
  function update() {
    activeList=filterQuestions(base);
    document.getElementById('collection-count').textContent='共 '+activeList.length+' 道题';
    document.getElementById('practice-filtered').disabled=!activeList.length;
    document.getElementById('question-list').innerHTML=activeList.map(q=>{
      const answer=progress.answers[q.id];
      return '<button class="question-row" data-open-question="'+q.id+'"><span class="row-number">'+esc(q.no)+'</span><span class="row-body"><strong>'+esc(q.title)+'</strong><small>'+esc(papers.get(q.paper).title)+' · '+types[q.type]+'</small></span><span class="row-end">'+(answer?.status==='correct'?'已答对':answer?.status==='incorrect'?'待重练':answer?'已查看':'未作答')+' ↗</span></button>';
    }).join('')||'<div class="empty-state"><div class="empty-symbol" aria-hidden="true">'+(view==='wrong'?'✓':'☆')+'</div><h3>'+ (base.length?'没有符合筛选的题目':view==='wrong'?'还没有错题':'还没有收藏题目')+'</h3><p>'+(view==='wrong'?'作答后，答错的题会保存在这里。':'练题时点击题目右上角的星标，即可收藏。')+'</p><a class="button secondary" href="#papers">去选一套题</a></div>';
    document.querySelectorAll('[data-open-question]').forEach(button=>button.onclick=()=>{
      const id=button.dataset.openQuestion;
      startSession(activeList.map(q=>q.id), title, location.hash);
      const index=progress.session.ids.indexOf(id);
      progress.session.index=index;persist();location.hash='#practice/'+index;
    });
  }
  document.getElementById('type-filter').onchange=e=>{filter.type=e.target.value;update();};
  document.getElementById('source-filter').onchange=e=>{filter.paper=e.target.value;update();};
  document.getElementById('question-search').oninput=e=>{filter.search=e.target.value;update();};
  document.getElementById('practice-filtered').onclick=()=>startSession(activeList.map(q=>q.id),title,location.hash);
  update();
}
function currentQuestion() {
  const session=progress.session;
  return session ? questions.get(session.ids[session.index]) : null;
}
function explanationHTML(q,answer) {
  let status=answer.status==='correct'?'回答正确':answer.status==='incorrect'?'这题需要再想一想':'已展开参考解析';
  const className=answer.status==='incorrect'?'bad':answer.status==='reviewed'?'neutral':'';
  let correct = '';
  if (['choice','judgment'].includes(q.type)) {
    const prefix=q.type==='choice'?String.fromCharCode(65+q.answer)+' · ':'';
    correct=prefix+q.options[q.answer];
  } else if (q.type==='blanks') {
    correct=q.answer.map((value,i)=>'[['+(i+1)+']] '+(Array.isArray(value)?value.join(' 或 '):value)).join('\n');
  } else if(q.type==='output') correct=q.answer;
  let html='<section class="feedback" aria-label="作答结果与解析"><div class="feedback-status '+className+'" role="status">'+(answer.status==='correct'?'✓ ':answer.status==='incorrect'?'↺ ':'↳ ')+status+'</div>';
  if(correct) html+='<div class="answer-box"><small>参考答案</small><pre>'+esc(correct)+'</pre></div>';
  if(q.issue) html+='<div class="notice">'+esc(q.issue)+'</div>';
  html+='<div class="explanation">'+q.explanation.map(part=>'<h3>'+esc(part.title)+'</h3><p>'+esc(part.text)+'</p>'+(part.code?codeBox(part.code,'解析中的代码'):'')).join('')+'</div>';
  if(q.reference) html+=codeBox(q.reference,'参考实现');
  if(q.type==='design') html+='<div class="self-check"><button class="button secondary" data-self="correct">我已掌握</button><button class="button secondary" data-self="incorrect">加入错题重练</button></div>';
  html+='</section>';
  return html;
}
function renderPractice(index) {
  const session=progress.session;
  if(!session?.ids.length){location.hash='#papers';return;}
  session.index=Math.max(0,Math.min(session.ids.length-1,Math.floor(Number(index)||0)));
  persist();
  const q=currentQuestion(), paper=papers.get(q.paper), answer=progress.answers[q.id];
  const images=q.images||[];
  copyBlocks=[];
  root.innerHTML='<div class="practice-head"><button class="back-link" id="back-to-list">← 返回选题</button><div class="practice-head-right">'+esc(session.name)+' · '+(session.index+1)+' / '+session.ids.length+'</div></div>'+
    '<div class="practice-layout"><div><article class="question-card"><div class="q-top"><div class="q-label"><span class="type-label">'+types[q.type]+'</span><span>'+esc(paper.year)+' · '+esc(q.no)+'</span></div><button class="bookmark '+(progress.saved.includes(q.id)?'on':'')+'" id="bookmark-question" aria-label="'+(progress.saved.includes(q.id)?'取消收藏':'收藏此题')+'" aria-pressed="'+progress.saved.includes(q.id)+'">'+(progress.saved.includes(q.id)?'★':'☆')+'</button></div>'+
    '<h2>'+esc(q.title)+'</h2><div class="q-stem">'+esc(q.stem)+'</div>'+
    (images.length?'<div class="source-images">'+images.map((img,i)=>'<img src="'+esc(img)+'" alt="'+esc(q.title)+'原题代码，第 '+(i+1)+' 部分" loading="lazy">').join('')+'</div>':'')+
    codeBox(q.code)+answerArea(q,answer)+
    (answer?explanationHTML(q,answer):'')+
    '<div class="topic-tags">'+q.topics.map(t=>'<button class="topic-tag" data-topic="'+t+'">'+esc(topicName(t))+'</button>').join('')+'</div>'+
    '<p class="source-link">题目来源 · '+esc(paper.title)+' · '+esc(q.no)+(q.sourcePage?' · 第 '+esc(q.sourcePage)+' 页':'')+'</p></article>'+
    '<div class="practice-actions"><button class="button secondary" id="previous" '+(session.index===0?'disabled':'')+'>← 上一题</button>'+
    (answer?'<button class="text-btn" id="retry">重新作答</button>':'<span class="tiny-hint">'+(['choice','judgment'].includes(q.type)?'选择后即时解析':q.type==='design'?'对照参考实现自评':'提交后核对解析')+'</span>')+
    '<button class="button primary" id="next">'+(session.index===session.ids.length-1?'查看本轮进度':'下一题 →')+'</button></div></div>'+navigatorHTML(session)+'</div>';
  document.getElementById('back-to-list').onclick=()=>{location.hash=session.back;};
  document.getElementById('bookmark-question').onclick=()=>{
    const at=progress.saved.indexOf(q.id);
    if(at<0)progress.saved.push(q.id);else progress.saved.splice(at,1);
    persist();renderPractice(session.index);refreshSidebar(null);
  };
  root.querySelectorAll('[data-choice]').forEach(el=>el.onclick=()=>{
    if(progress.answers[q.id])return;
    submitAnswer(q,Number(el.dataset.choice));
  });
  root.querySelectorAll('[data-dot]').forEach(el=>el.onclick=()=>{location.hash='#practice/'+el.dataset.dot;});
  root.querySelectorAll('[data-topic]').forEach(el=>el.onclick=()=>{filter={type:'all',paper:'all',search:''};location.hash='#topic/'+el.dataset.topic;});
  document.getElementById('previous').onclick=()=>{location.hash='#practice/'+(session.index-1);};
  document.getElementById('next').onclick=()=>{location.hash=session.index===session.ids.length-1?'#summary':'#practice/'+(session.index+1);};
  document.getElementById('session-summary').onclick=()=>{location.hash='#summary';};
  document.getElementById('retry')?.addEventListener('click',()=>{
    delete progress.answers[q.id];persist();renderPractice(session.index);refreshSidebar(null);
  });
  document.getElementById('submit-answer')?.addEventListener('click',()=>{
    const value=q.type==='blanks'?[...root.querySelectorAll('[data-blank]')].map(el=>el.value):document.getElementById('answer-input').value;
    if(Array.isArray(value)?value.some(x=>!x.trim()):!value.trim())return toast('先填写答案，再核对解析');
    submitAnswer(q,value);
  });
  document.getElementById('reveal-answer')?.addEventListener('click',()=>{
    let input=q.type==='blanks'?[...root.querySelectorAll('[data-blank]')].map(el=>el.value):document.getElementById('answer-input')?.value||'';
    progress.answers[q.id]={status:'reviewed',input,revealed:true,at:Date.now()};
    persist();renderPractice(session.index);refreshSidebar(null);
  });
  root.querySelectorAll('[data-self]').forEach(el=>el.onclick=()=>{
    progress.answers[q.id].status=el.dataset.self;persist();renderPractice(session.index);refreshSidebar(null);
    toast(el.dataset.self==='correct'?'已标记为掌握':'已加入错题本');
  });
}
function answerArea(q,answer) {
  if(['choice','judgment'].includes(q.type)) {
    return '<div class="options" role="group" aria-label="答案选项">'+q.options.map((value,i)=>{
      const selected=answer&&Number(answer.input)===i;
      const state=answer&&i===q.answer?'correct':selected?'incorrect':'';
      return '<button class="option '+state+'" data-choice="'+i+'" aria-disabled="'+!!answer+'"><span class="option-letter">'+(q.type==='choice'?String.fromCharCode(65+i):i===0?'T':'F')+'</span><span class="option-body">'+esc(value)+'</span></button>';
    }).join('')+'</div>';
  }
  const locked=!!answer;
  let html='';
  if(q.type==='blanks') {
    html='<div class="blank-inputs">'+q.answer.map((_,i)=>'<div class="blank-row"><label for="blank-'+i+'">[['+(i+1)+']]</label><input id="blank-'+i+'" data-blank="'+i+'" spellcheck="false" autocomplete="off" value="'+esc(answer?.input?.[i]||'')+'" '+(locked?'readonly':'')+'></div>').join('')+'</div>';
  } else {
    html='<label class="q-input-label" for="answer-input">'+(q.type==='design'?'写下你的实现或思路':'填写输出结果')+'</label><textarea id="answer-input" class="answer-input" spellcheck="false" placeholder="'+(q.type==='design'?'在这里草拟代码，再对照参考实现自评。':'逐行输入程序输出…')+'" '+(locked?'readonly':'')+'>'+esc(answer?.input||'')+'</textarea>';
  }
  if(!locked)html+='<div class="input-actions">'+(q.type!=='design'?'<button class="button primary" id="submit-answer">提交并查看解析</button>':'')+'<button class="button secondary" id="reveal-answer">'+(q.type==='design'?'展开参考实现与解析':'直接看解析')+'</button></div><p class="tiny-hint">'+(q.type==='blanks'?'自动核对忽略空白差异；其他等价实现可对照解析。':q.type==='design'?'此类题按参考实现自评，网页不运行提交代码。':'保留行序，忽略末尾空格；原题的错误会在解析中注明。')+'</p>';
  return html;
}
function submitAnswer(q,input) {
  progress.answers[q.id]={status:grade(q,input)?'correct':'incorrect',input,revealed:false,at:Date.now()};
  persist();renderPractice(progress.session.index);refreshSidebar(null);
  requestAnimationFrame(()=>root.querySelector('.feedback')?.scrollIntoView({block:'nearest',behavior:'smooth'}));
}
function navigatorHTML(session) {
  const qs=session.ids.map(id=>questions.get(id)),stats=statistics(qs,progress.answers);
  return '<aside class="navigator"><h3>本轮答题卡</h3><p class="nav-progress">已练 '+stats.done+' / '+qs.length+' · 答对 '+stats.correct+'</p><div class="thin-bar"><i style="width:'+(stats.done/qs.length*100)+'%"></i></div><div class="nav-dots">'+qs.map((q,i)=>'<button class="nav-dot '+(progress.answers[q.id]?.status||'')+(i===session.index?' current':'')+'" data-dot="'+i+'" title="'+esc(q.no+' '+q.title)+'" aria-label="跳到第 '+(i+1)+' 题" '+(i===session.index?'aria-current="step"':'')+'>'+(i+1)+'</button>').join('')+'</div><div class="nav-legend"><span><i></i>答对</span><span><i class="bad"></i>待重练</span></div><button class="button secondary" id="session-summary">查看本轮进度</button></aside>';
}
function renderSummary() {
  const session=progress.session;
  if(!session){location.hash='#papers';return;}
  const qs=session.ids.map(id=>questions.get(id)),stats=statistics(qs,progress.answers);
  const wrong=qs.filter(q=>progress.answers[q.id]?.status==='incorrect');
  const untouched=qs.filter(q=>!progress.answers[q.id]);
  root.innerHTML=header('Practice progress',session.name,'可继续补完未答题，或集中重练本轮错题。')+
    '<section class="finish-panel"><h2>'+ (untouched.length?'本轮还有 '+untouched.length+' 道未作答':'本轮题目都已练过')+'</h2><div class="metrics"><div><strong>'+stats.done+'/'+qs.length+'</strong><span>已练题目</span></div><div><strong>'+stats.correct+'</strong><span>答对 / 自评掌握</span></div><div><strong>'+stats.incorrect+'</strong><span>待重练</span></div></div><div class="input-actions">'+
    (untouched.length?'<button class="button primary" id="continue-remaining">继续未答题 →</button>':'')+
    (wrong.length?'<button class="button secondary" id="retry-wrong">重练本轮错题</button>':'')+
    '<a class="button secondary" href="#papers">返回全部试卷</a></div>'+
    (stats.reviewed?'<p class="tiny-hint">另有 '+stats.reviewed+' 道题仅查看了解析，未计为答对。</p>':'')+'</section>'+
    '<div class="question-list">'+qs.map((q,i)=>'<button class="question-row" data-result="'+i+'"><span class="row-number">'+esc(q.no)+'</span><span class="row-body"><strong>'+esc(q.title)+'</strong><small>'+types[q.type]+'</small></span><span class="row-end">'+({correct:'✓ 已掌握',incorrect:'↺ 待重练',reviewed:'已查看解析'}[progress.answers[q.id]?.status]||'未作答')+'</span></button>').join('')+'</div>';
  document.getElementById('continue-remaining')?.addEventListener('click',()=>{location.hash='#practice/'+session.ids.indexOf(untouched[0].id);});
  document.getElementById('retry-wrong')?.addEventListener('click',()=>{
    for(const q of wrong) delete progress.answers[q.id];
    startSession(wrong.map(q=>q.id),session.name+' · 错题重练',session.back);
  });
  root.querySelectorAll('[data-result]').forEach(el=>el.onclick=()=>{location.hash='#practice/'+el.dataset.result;});
}
function render() {
  const hash=location.hash.slice(1)||'papers';
  const [view,arg]=hash.split('/');
  copyBlocks=[];
  if(view==='papers')renderPapers();
  else if(view==='topics')renderTopics();
  else if(['topic','wrong','saved'].includes(view))renderCollection(view,arg);
  else if(view==='practice')renderPractice(arg);
  else if(view==='summary')renderSummary();
  else {location.hash='#papers';return;}
  const nav=view==='topic'?'topics':['practice','summary'].includes(view)?null:view;
  refreshSidebar(nav);
  const breadcrumbs={papers:'题库 / 整套练习',topics:'题库 / 专题练习',topic:'专题 / '+topicName(arg),wrong:'复习 / 错题本',saved:'复习 / 收藏夹',practice:'练习 / '+(progress.session?.name||''),summary:'练习 / 本轮进度'};
  document.getElementById('breadcrumb').textContent=breadcrumbs[view]||'Open Practice';
  document.querySelector('.shell').classList.remove('menu-open');
  document.getElementById('menu-btn').setAttribute('aria-expanded','false');
  window.scrollTo(0,0);
  document.title=(view==='practice'?currentQuestion()?.title:view==='topic'?topicName(arg):'Open Practice')+' · '+bank.title;
}
root.addEventListener('click',async event=>{
  const button=event.target.closest('[data-copy]');
  if(!button)return;
  try{await navigator.clipboard.writeText(copyBlocks[Number(button.dataset.copy)]);toast('代码已复制');}
  catch{toast('浏览器限制复制，可在代码块中选择文本复制');}
});
document.getElementById('menu-btn').onclick=()=>{
  const open=document.querySelector('.shell').classList.toggle('menu-open');
  document.getElementById('menu-btn').setAttribute('aria-expanded',String(open));
};
document.getElementById('data-options').onclick=()=>document.getElementById('progress-dialog').showModal();
document.getElementById('export-progress').onclick=()=>{
  const blob=new Blob([JSON.stringify({...progress,bankId},null,2)],{type:'application/json'});
  const url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download=bankId+'-练习进度.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
};
document.getElementById('import-progress').onchange=async e=>{
  const file=e.target.files[0];if(!file)return;
  try{
    if(file.size>4_000_000)throw new Error('进度文件过大');
    const data=JSON.parse(await file.text());
    if ((data.bankId || 'oop') !== bankId) { e.target.value=''; toast('请先切换到这份进度所属的题库'); return; }
    const imported=sanitizeProgress(data,idSet);
    for(const [id,answer] of Object.entries(imported.answers)){
      if(!progress.answers[id]||answer.at>=progress.answers[id].at)progress.answers[id]=answer;
    }
    progress.saved=[...new Set([...progress.saved,...imported.saved])];
    if(imported.session)progress.session=imported.session;
    persist();document.getElementById('progress-dialog').close();render();toast('进度已导入');
  }catch{toast('文件格式不正确，请使用本站导出的进度文件');}
  e.target.value='';
};
document.getElementById('reset-progress').onclick=()=>{
  if(!window.confirm('清空此浏览器的全部作答和收藏？'))return;
  progress=freshProgress();persist();document.getElementById('progress-dialog').close();location.hash='#papers';render();toast('进度已清空');
};
window.addEventListener('hashchange',()=>{filter={type:'all',paper:'all',search:''};render();});
render();
}
