import { grade } from './core.mjs';

export const examStorageKey = id => 'open-practice:exam:'+id;

export const examHistoryKey = id => 'open-practice:exam-history:'+id;

export function readExamHistory(id) {
  const store=JSON.parse(localStorage.getItem(examHistoryKey(id)));
  return store?.attempts.map(({attempt,bankIndex})=>({attempt,bank:store.banks[bankIndex]})) ?? [];
}
export function packExamHistory(records) {
  const bankIndices=new Map(), banks=[];
  const attempts=records.map(({attempt,bank})=>{
    const key=JSON.stringify(bank);
    if (!bankIndices.has(key)) {
      bankIndices.set(key,banks.length);
      banks.push(bank);
    }
    return {attempt,bankIndex:bankIndices.get(key)};
  });
  return {banks,attempts};
}
function examDuration(attempt) {
  const elapsed=Math.max(0,Math.floor((attempt.submittedAt-attempt.startedAt)/1000));
  return Math.floor(elapsed/60)+' 分 '+elapsed%60+' 秒';
}

export function examAnswered(input) {
  if (Array.isArray(input)) return input.length>0 && input.every(value=>value.trim());
  return input!==undefined && input!==null;
}

export function examResults(questions, answers) {
  return questions.map(question=>{
    const input=answers[question.id];
    if (question.type==='design' || question.ungraded) return {status:'ungraded',input};
    if (!examAnswered(input)) return {status:'blank',input};
    const score=grade(question,input);
    return {status:score===true?'correct':score===false?'incorrect':'pending',input};
  });
}

export function createExamView({root, quizzes, escape, types, codeBox, explanation, toast, retry}) {
  const el=id=>root.querySelector('#'+id);
  const path=(view,item)=>'#'+view+'/'+encodeURIComponent(item.id);
  let timer;
  const stop=()=>clearInterval(timer);

  function read(item) {
    try {
      const attempt=JSON.parse(localStorage.getItem(examStorageKey(item.id)));
      return attempt?.version===1 && attempt.questionIds.join('\n')===item.bank.questions.map(q=>q.id).join('\n') ? attempt : null;
    } catch { return null; }
  }
  function save(item,attempt) {
    try { localStorage.setItem(examStorageKey(item.id),JSON.stringify(attempt)); return true; }
    catch { toast('无法保存考试记录，请检查浏览器存储空间。'); return false; }
  }
  function finishIfDue(item, attempt) {
    if (!attempt || attempt.submittedAt || Date.now()<attempt.deadline) return attempt;
    const submitted={...attempt,submittedAt:attempt.deadline,automatic:true};
    return save(item,submitted) ? submitted : attempt;
  }
  function entry(item) {
    const attempt=finishIfDue(item,read(item));
    if (!attempt || attempt.submittedAt) return '考试模式';
    return '继续考试';
  }
  function examBank(item,attempt) {
    return item.examSnapshot?.startedAt===attempt.startedAt?item.examSnapshot.bank:item.bank;
  }
  function attemptsFor(item) {
    let archive=[];
    try { archive=readExamHistory(item.id); } catch {}
    const latest=finishIfDue(item,read(item));
    if (latest?.submittedAt) {
      archive=[...archive.filter(record=>record.attempt.startedAt!==latest.startedAt),
        {attempt:latest,bank:examBank(item,latest)}];
    }
    return archive;
  }
  function archiveAttempt(item,attempt) {
    if (!attempt) return true;
    try {
      const records=readExamHistory(item.id);
      if (!records.some(record=>record.attempt.startedAt===attempt.startedAt)) {
        records.push({attempt,bank:examBank(item,attempt)});
        localStorage.setItem(examHistoryKey(item.id),JSON.stringify(packExamHistory(records)));
      }
      return true;
    } catch { toast('存储空间不足，无法保留上次考试。'); return false; }
  }
  function history(bankId) {
    const filtered=bankId?quizzes.find(item=>encodeURIComponent(item.id)===bankId):null;
    const rows=(filtered?[filtered]:quizzes).flatMap(item=>attemptsFor(item).map(record=>({item,...record})))
      .sort((a,b)=>b.attempt.submittedAt-a.attempt.submittedAt);
    root.innerHTML='<div class="intro-row"><h1>考试历史</h1></div>'+
      '<div class="filters"><label>题库 <select id="history-bank"><option value="">全部题库</option>'+
      quizzes.map(item=>'<option value="'+encodeURIComponent(item.id)+'" '+(filtered===item?'selected':'')+'>'+escape(item.title)+'</option>').join('')+
      '</select></label></div><div class="study-list">'+(rows.map(({item,attempt,bank})=>{
        const scores=examResults(bank.questions,attempt.answers);
        const score=scores.filter(v=>v.status==='correct').length;
        const total=scores.filter(v=>v.status!=='ungraded').length;
        return '<article class="paper-card study-row"><div><h3>'+escape(bank.title)+'</h3><p class="small-note">'+
          escape(new Date(attempt.submittedAt).toLocaleString('zh-CN',{hour12:false}))+' · 用时 '+examDuration(attempt)+
          '</p></div><div class="study-result"><strong>'+score+' / '+total+'</strong><a class="button secondary" href="'+
          path('exam-result',item)+'/'+attempt.startedAt+'">查看复盘</a></div></article>';
      }).join('') || '<p class="empty-state">交卷后，考试结果会显示在这里。</p>')+'</div>';
    el('history-bank').onchange=event=>{location.hash='#exam-history'+(event.target.value?'/'+event.target.value:'');};
  }
  function setup(item) {
    const attempt=finishIfDue(item,read(item));
    if (attempt && !attempt.submittedAt) { location.hash=path('exam',item); return; }
    const questions=item.bank.questions;
    const scorable=questions.filter(q=>q.type!=='design' && !q.ungraded).length;
    root.innerHTML='<div class="exam-shell"><a class="back-link" href="#papers">← 我的题库</a>'+
      '<div class="question-card exam-setup"><h1>'+escape(item.title)+'</h1><p>考试模式 · '+questions.length+' 题 · '+scorable+
      ' 分。每道可评分题 1 分。</p><p>交卷后统一查看成绩、答案和解析。到时自动交卷，离开页面期间继续计时。</p>'+
      '<form id="exam-form"><label for="exam-minutes">考试时长（分钟）</label><input id="exam-minutes" type="number" min="1" max="300" step="1" value="30" required>'+
      '<button class="button primary">开始考试</button></form>'+
      '<a href="'+path('exam-history',item)+'">考试历史</a>'+
      (attempt?'<div class="input-actions"><a href="'+path('exam-result',item)+'">查看上次成绩</a></div>':'')+'</div></div>';
    el('exam-form').onsubmit=event=>{
      event.preventDefault();
      const previous=finishIfDue(item,read(item));
      if (previous && !previous.submittedAt) { location.hash=path('exam',item); return; }
      const startedAt=Date.now(), minutes=el('exam-minutes').valueAsNumber;
      if (!Number.isInteger(minutes) || minutes<1 || minutes>300) return;
      const session={version:1,startedAt,deadline:startedAt+minutes*60000,
        questionIds:questions.map(q=>q.id),index:0,answers:{},marked:[],submittedAt:null};
      if (archiveAttempt(item,previous) && save(item,session)) location.hash=path('exam',item);
    };
  }
  function questionHTML(q, item) {
    const images=(q.images || []).map(src=>'<img src="'+escape(src)+'" alt="题图" loading="lazy">').join('');
    return '<div class="q-label"><span class="type-label">'+types[q.type]+'</span><span>原题号 '+escape(q.no)+'</span></div>'+
      '<h2>'+escape(q.title)+'</h2><div class="q-stem">'+escape(q.stem)+'</div>'+
      (images?'<div class="source-images">'+images+'</div>':'')+codeBox(q.code,item.bank.codeLabel || '代码');
  }
  function examInput(q,input) {
    if (q.type==='choice' || q.type==='judgment') {
      return '<fieldset class="exam-options"><legend>选择答案</legend>'+q.options.map((option,i)=>
        '<label class="option"><input type="radio" name="exam-option" value="'+i+'" '+(i===input?'checked':'')+'>'+
        '<span class="option-letter">'+String.fromCharCode(65+i)+'</span><span class="option-body">'+escape(option)+'</span></label>').join('')+'</fieldset>';
    }
    if (q.type==='blanks' || q.type==='fill') {
      return '<div class="blank-inputs">'+q.answer.map((_,i)=>'<label class="blank-row"><span>第 '+(i+1)+
        ' 空</span><input data-exam-blank spellcheck="false" value="'+escape(input?.[i] || '')+'"></label>').join('')+'</div>';
    }
    return '<label class="q-input-label" for="exam-text">'+(q.type==='output'?'填写输出结果':'填写答案')+'</label>'+
      '<textarea id="exam-text" class="answer-input" spellcheck="false">'+escape(input ?? '')+'</textarea>'+
      (q.type==='output'?'<label class="exam-no-output"><input id="exam-empty-output" type="checkbox" '+(input===''?'checked':'')+'> 答案为空输出</label>':'');
  }
  function dots(item,attempt,index,scores,indices=item.bank.questions.map((_,i)=>i)) {
    return '<div class="nav-dots">'+indices.map(i=>{
      const q=item.bank.questions[i];
      const answered=examAnswered(attempt.answers[q.id]), marked=attempt.marked.includes(q.id);
      const status=scores?.[i].status;
      const color=({correct:' correct',incorrect:' incorrect',pending:' pending',blank:'',ungraded:' reviewed'})[status] ?? (answered?' exam-answered':'');
      return '<button class="nav-dot'+(i===index?' current':'')+color+
        (marked?' exam-marked':'')+'" data-exam-dot="'+i+'" aria-label="第 '+(i+1)+' 题'+
        (scores?'，'+examLabels[status]:answered?'，已答':'，未答')+(marked?'，已标记':'')+'" '+(i===index?'aria-current="step"':'')+'>'+(i+1)+'</button>';
    }).join('')+'</div>';
  }
  function active(item,attempt) {
    if (attempt.submittedAt) { location.hash=path('exam-result',item); return; }
    const questions=item.bank.questions, q=questions[attempt.index];
    if (!q) { location.hash='#papers'; return; }
    const value=attempt.answers[q.id];
    root.innerHTML='<div class="exam-shell"><div class="exam-top"><div><strong>'+escape(item.title)+
      '</strong><br><span class="small-note">考试模式 · '+(attempt.index+1)+' / '+questions.length+'</span></div>'+
      '<div class="exam-clock"><span>剩余时间</span><output id="exam-clock" role="timer" aria-live="off"></output></div>'+
      '<button class="button primary" id="exam-submit">交卷</button></div>'+
      '<div class="practice-layout"><div><article class="question-card">'+questionHTML(q,item)+
      '<div id="exam-input">'+examInput(q,value)+'</div><div class="question-foot question-tools">'+
      '<button class="tool-action" id="exam-clear">清除本题答案</button>'+
      '<button class="tool-action" id="exam-mark"></button></div></article>'+
      '<div class="practice-actions"><button class="button secondary" id="exam-prev" '+(attempt.index?'':'disabled')+'>← 上一题</button>'+
      '<button class="button secondary" id="exam-next" '+(attempt.index===questions.length-1?'disabled':'')+'>下一题 →</button></div></div>'+
      '<aside class="navigator"><h3>答题卡</h3><p id="exam-count" class="nav-progress"></p><div id="exam-dots"></div>'+
      '<div class="nav-legend"><span><i class="here"></i>当前题</span><span><i class="answered"></i>已答</span><span><i class="flag"></i>已标记</span></div><a class="back-link" href="#papers">返回题库（继续计时）</a></aside></div>'+
      '<dialog id="exam-confirm" aria-labelledby="exam-confirm-title"><h2 id="exam-confirm-title">确认交卷</h2>'+
      '<p id="exam-confirm-count"></p><div class="dialog-actions"><button id="exam-cancel-submit" class="button secondary">继续答题</button>'+
      '<button id="exam-final-submit" class="button primary">确认交卷</button></div></dialog></div>';
    function latest() {
      const stored=finishIfDue(item,read(item));
      if (!stored || stored.startedAt!==attempt.startedAt) { location.hash='#papers'; return null; }
      if (stored.submittedAt) { location.hash=path('exam-result',item); return null; }
      return stored;
    }
    function advance(index) {
      const stored=latest();
      if (stored && save(item,{...stored,index})) {
        stop(); active(item,{...stored,index}); window.scrollTo(0,0);
      }
    }
    function updateCard() {
      const count=questions.filter(q=>examAnswered(attempt.answers[q.id])).length;
      el('exam-count').textContent='已答 '+count+' / '+questions.length;
      el('exam-dots').innerHTML=dots(item,attempt,attempt.index);
      for (const button of root.querySelectorAll('[data-exam-dot]')) button.onclick=()=>advance(Number(button.dataset.examDot));
      const marked=attempt.marked.includes(q.id);
      el('exam-mark').setAttribute('aria-pressed',String(marked));
      el('exam-mark').textContent=marked?'取消标记':'标记本题';
    }
    function updateAnswer(input) {
      const stored=latest();
      if (!stored) return;
      if (input===undefined) delete stored.answers[q.id];
      else stored.answers[q.id]=input;
      if (save(item,stored)) attempt=stored;
      updateCard();
    }
    el('exam-input').oninput=event=>{
      const target=event.target;
      if (target.name==='exam-option') updateAnswer(Number(target.value));
      else if (target.hasAttribute('data-exam-blank')) {
        const values=[...root.querySelectorAll('[data-exam-blank]')].map(input=>input.value);
        updateAnswer(values.some(value=>value.trim())?values:undefined);
      } else {
        const textarea=el('exam-text'), empty=el('exam-empty-output');
        if (empty && target===textarea) empty.checked=false;
        if (empty?.checked) textarea.value='';
        updateAnswer(empty?.checked?'':textarea.value.trim()?textarea.value:undefined);
      }
    };
    el('exam-clear').onclick=()=>{
      el('exam-input').innerHTML=examInput(q,undefined);
      updateAnswer(undefined);
    };
    el('exam-mark').onclick=()=>{
      const stored=latest();
      if (!stored) return;
      stored.marked=stored.marked.includes(q.id)?stored.marked.filter(id=>id!==q.id):[...stored.marked,q.id];
      if (save(item,stored)) attempt=stored;
      updateCard();
    };
    el('exam-prev').onclick=()=>advance(attempt.index-1);
    el('exam-next').onclick=()=>advance(attempt.index+1);
    el('exam-submit').onclick=()=>{
      const stored=latest();
      if (!stored) return;
      const remaining=questions.filter(q=>!examAnswered(stored.answers[q.id])).length;
      el('exam-confirm-count').textContent=remaining?'还有 '+remaining+' 道题未完成。交卷后将锁定作答。':'交卷后将锁定作答。';
      el('exam-confirm').showModal();
    };
    el('exam-cancel-submit').onclick=()=>el('exam-confirm').close();
    el('exam-final-submit').onclick=()=>{
      const stored=latest();
      if (stored && save(item,{...stored,submittedAt:Date.now(),automatic:false})) location.hash=path('exam-result',item);
    };
    function tick() {
      const seconds=Math.max(0,Math.ceil((attempt.deadline-Date.now())/1000));
      const display=el('exam-clock');
      if (!display) { stop(); return; }
      display.textContent=String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0');
      if (!seconds) latest();
    }
    updateCard(); tick();
    timer=setInterval(tick,250);
  }
  const examLabels={correct:'正确',incorrect:'错题',pending:'待核对',blank:'漏答',ungraded:'供自评'};
  function result(item,attempt,current) {
    if (!attempt.submittedAt) { location.hash=path('exam',item); return; }
    const questions=item.bank.questions, scores=examResults(questions,attempt.answers);
    const count=status=>scores.filter(score=>score.status===status).length;
    const total=questions.length-count('ungraded');
    const unfinished=questions.filter(q=>!examAnswered(attempt.answers[q.id])).length;
    root.innerHTML='<div class="exam-shell"><a class="back-link" href="#papers">← 我的题库</a>'+
      '<section class="finish-panel exam-result"><h1>'+escape(item.title)+'</h1><p>'+
      (attempt.automatic?'时间到，已自动交卷':'已交卷')+' · 用时 '+examDuration(attempt)+'</p>'+
      '<div class="metrics"><div><strong id="exam-score">'+count('correct')+' / '+total+'</strong><span>已确认得分</span></div>'+
      '<div><strong>'+unfinished+'</strong><span>未完成</span></div><div><strong>'+count('pending')+'</strong><span>待核对</span></div></div>'+
      (count('ungraded')?'<p class="tiny-hint">'+count('ungraded')+' 道题供自评，不计入总分。</p>':'')+
      (count('pending')?'<p class="tiny-hint">待核对题暂未计入得分，可查看参考答案和解析。</p>':'')+
      '<div class="input-actions"><a class="button secondary" href="'+path('exam-setup',item)+'">再考一次</a>'+
      '<a class="button secondary" href="'+path('exam-history',item)+'">考试历史</a></div></section>'+
      '<div class="filters exam-filters"><label>复盘范围 <select id="exam-filter"><option value="all">全部题目</option>'+
      ['incorrect','blank','pending'].map(status=>'<option value="'+status+'">'+examLabels[status]+'（'+count(status)+'）</option>').join('')+
      '</select></label><button class="button primary" id="exam-retry">重练待复盘题</button></div>'+
      '<div class="practice-layout"><article class="question-card" id="exam-review"></article>'+
      '<aside class="navigator"><h3>逐题回顾</h3><div id="exam-review-dots"></div></aside></div></div>';
    const filter=el('exam-filter'), retryButton=el('exam-retry');
    const currentIds=new Set(current.bank.questions.map(q=>q.id));
    function review(index) {
      const scope=filter.value;
      const indices=scores.flatMap(({status},i)=>scope==='all'||scope===status?[i]:[]);
      const redo=indices.filter(i=>['incorrect','blank','pending'].includes(scores[i].status) && currentIds.has(questions[i].id));
      retryButton.textContent=scope==='all'?'重练待复盘题':'重练筛选结果';
      retryButton.disabled=!redo.length;
      retryButton.onclick=()=>retry(current,redo.map(i=>questions[i].id),current.title+' · 考试重练','#exam-history');
      if (!indices.length) {
        el('exam-review').textContent='这个筛选范围内没有题目。';
        el('exam-review-dots').replaceChildren();
        return;
      }
      if (!indices.includes(index)) index=indices[0];
      const q=questions[index], {status,input}=scores[index];
      const choice=q.type==='choice'||q.type==='judgment';
      const given=choice?q.options[input]:Array.isArray(input)?input.map((answer,i)=>'第 '+(i+1)+' 空 '+(answer || '未作答')).join('\n'):input;
      el('exam-review').innerHTML=questionHTML(q,item)+'<div class="answer-box"><small>第 '+(index+1)+' 题 · '+examLabels[status]+
        ' · 你的答案</small><pre>'+escape(given===''?'（空输出）':given ?? '未作答')+'</pre></div>'+
        (choice?'<div class="q-stem">'+escape(q.options.map((option,i)=>String.fromCharCode(65+i)+'. '+option).join('\n'))+'</div>':'')+
        explanation(q,{status:['correct','incorrect','pending'].includes(status)?status:'reviewed',input,revealed:status==='blank'},false);
      el('exam-review-dots').innerHTML=dots(item,attempt,index,scores,indices);
      for (const button of root.querySelectorAll('[data-exam-dot]')) button.onclick=()=>review(Number(button.dataset.examDot));
    }
    filter.onchange=()=>review();
    review(attempt.index);
  }
  function render(view,id,attemptId) {
    stop();
    const item=quizzes.find(q=>encodeURIComponent(q.id)===id);
    if (!item) { location.hash='#papers'; return; }
    if (view==='exam-setup') { setup(item); return; }
    if (view==='exam-result' && attemptId) {
      const record=attemptsFor(item).find(entry=>String(entry.attempt.startedAt)===attemptId);
      if (!record) { location.hash=path('exam-history',item); return; }
      result({...item,title:record.bank.title,bank:record.bank},record.attempt,item);
      return;
    }
    const attempt=finishIfDue(item,read(item));
    if (!attempt) { location.hash=path('exam-setup',item); return; }
    const bank=examBank(item,attempt);
    const version={...item,title:bank.title,bank};
    if (view==='exam-result') result(version,attempt,item); else active(version,attempt);
  }
  return {entry,render,history,stop};
}
