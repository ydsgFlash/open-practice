import { practiceStorageKey, sanitizeProgress } from './core.mjs';
import { examStorageKey, examHistoryKey, readExamHistory, packExamHistory } from './exam.mjs';
import { vocabularyStorageKey, mergeReviewMarks } from './review.mjs';
import { validateBank } from './banks.mjs';
import { downloadStudyJson } from './bank-editor.mjs';

const backupFormat = 'open-practice-backup';
const record = value => value && typeof value==='object' && !Array.isArray(value);
const same = (a,b) => JSON.stringify(a)===JSON.stringify(b);
const readBackupState = key => JSON.parse(localStorage.getItem(key));

function backupEntry(item) {
  if (item.kind==='words') return {item, words:readBackupState(vocabularyStorageKey(item.id))};
  const exam=readBackupState(examStorageKey(item.id));
  const snapshot=item.examSnapshot?.startedAt===exam?.startedAt?item.examSnapshot:undefined;
  return {
    item:{...item,examSnapshot:undefined},
    practice:readBackupState(practiceStorageKey(item.id)),
    exam,
    history:readExamHistory(item.id),
    snapshot
  };
}

function validateWordState(state,size) {
  const position=index=>Number.isInteger(index) && index>=0 && index<size;
  const indices=values=>Array.isArray(values) && values.every(position) && new Set(values).size===values.length;
  if (!record(state) || !position(state.index) || !indices(state.known)) throw Error('单词进度无效');
  if (state.review!==undefined && (!record(state.review) || Object.entries(state.review).some(([index,mark])=>
    !position(Number(index)) || !Number.isInteger(mark?.level) || mark.level<0 || mark.level>5 ||
    !Number.isFinite(mark.at) || !Number.isFinite(mark.due)))) throw Error('单词复习计划无效');
  for (const round of [state.round,state.reviewRound ?? null]) {
    if (round===null) continue;
    if (!record(round) || !indices(round.order) || !round.order.length || !indices(round.missed) ||
        !Number.isInteger(round.index) || round.index<0 || round.index>round.order.length ||
        !round.missed.every(index=>round.order.slice(0,round.index+1).includes(index)) ||
        (round.last!==null && (round.index===round.order.length || !record(round.last) ||
          typeof round.last.ok!=='boolean' || typeof round.last.input!=='string'))) {
      throw Error('单词测试记录无效');
    }
  }
}

function validateExam(attempt,bank) {
  const questions=bank.questions;
  if (!record(attempt) || attempt.version!==1 || !same(attempt.questionIds,questions.map(q=>q.id)) ||
      !Number.isInteger(attempt.index) || attempt.index<0 || attempt.index>=questions.length ||
      !Number.isFinite(attempt.startedAt) || attempt.startedAt<=0 ||
      !Number.isFinite(attempt.deadline) || attempt.deadline<=attempt.startedAt ||
      (attempt.submittedAt!==null && (!Number.isFinite(attempt.submittedAt) ||
        attempt.submittedAt<attempt.startedAt)) ||
      !record(attempt.answers) || !Array.isArray(attempt.marked)) throw Error('考试记录无效');
  const byId=new Map(questions.map(question=>[question.id,question]));
  for (const [id,input] of Object.entries(attempt.answers)) {
    const q=byId.get(id);
    const valid=q?.options && ['choice','judgment'].includes(q.type)?
      Number.isInteger(input) && input>=0 && input<q.options.length:
      q && ['blanks','fill'].includes(q.type)?
        Array.isArray(input) && input.length===q.answer.length && input.every(value=>typeof value==='string'):
        q && typeof input==='string';
    if (!valid) throw Error('考试答案与题目不匹配');
  }
  if (attempt.marked.some(id=>!byId.has(id))) throw Error('考试标记无效');
}

function readStudyBackup(raw) {
  let backup;
  try { backup=JSON.parse(raw.replace(/^\uFEFF/,'')); }
  catch { throw Error('无法读取 JSON，请选择从 Open Practice 导出的备份。'); }
  if (backup?.format!==backupFormat) throw Error('请选择全量备份 JSON。单个题库请使用「导入文件」。');
  if (backup.version!==1 || !Array.isArray(backup.entries)) throw Error('备份格式版本不受支持。');
  const seen=new Set();
  for (const entry of backup.entries) {
    const item=entry?.item;
    if (!record(item) || !['quiz','words'].includes(item.kind) ||
        typeof item.id!=='string' || !item.id || item.id.length>10000 ||
        typeof item.title!=='string' || !item.title.trim() || seen.has(item.kind+'\0'+item.id)) {
      throw Error('备份里有无效或重复的资料。');
    }
    seen.add(item.kind+'\0'+item.id);
    try {
      if (item.kind==='words') {
        if (!Array.isArray(item.words) || !item.words.length || item.words.some(word=>
          !record(word) || typeof word.word!=='string' || !word.word.trim() ||
          typeof word.meaning!=='string' || !word.meaning.trim() ||
          typeof word.example!=='string')) throw Error('词表格式无效');
        if (entry.words!=null) validateWordState(entry.words,item.words.length);
        continue;
      }
      validateBank(item.bank);
      const ids=new Set(item.bank.questions.map(question=>question.id));
      if (item.gradingEdits!==undefined && (!record(item.gradingEdits) ||
          Object.entries(item.gradingEdits).some(([id,at])=>!ids.has(id) || !Number.isFinite(at)))) {
        throw Error('改题记录无效');
      }
      if (entry.practice!=null) entry.practice=sanitizeProgress(entry.practice,ids);
      if (entry.snapshot!=null) {
        if (!entry.exam || entry.snapshot.startedAt!==entry.exam.startedAt) throw Error('考试副本与记录不匹配');
        validateBank(entry.snapshot.bank);
      }
      if (entry.exam!=null) validateExam(entry.exam,entry.snapshot?.bank ?? item.bank);
      if (entry.history!==undefined) {
        if (!Array.isArray(entry.history)) throw Error('考试历史无效');
        const attempts = new Set();
        for (const archived of entry.history) {
          validateBank(archived?.bank);
          validateExam(archived.attempt,archived.bank);
          if (!archived.attempt.submittedAt || attempts.has(archived.attempt.startedAt)) throw Error('考试历史无效');
          attempts.add(archived.attempt.startedAt);
        }
      }
    } catch(error) { throw Error('「'+item.title+'」无法恢复。'+error.message); }
  }
  return backup;
}

function contentsMatch(a,b) {
  if (a.kind!==b.kind) return false;
  if (a.kind==='words') return same(a.words,b.words);
  return same({...a.bank,title:''},{...b.bank,title:''}) &&
    same(a.gradingEdits ?? {},b.gradingEdits ?? {});
}

function recordsConflict(a,b) {
  if (a.item.kind==='words') return ['round','reviewRound'].some(key=>
    a.words?.[key] && b.words?.[key] && !same(a.words[key],b.words[key]));
  const archived=new Map((a.history ?? []).map(entry=>[entry.attempt.startedAt,entry]));
  if ((b.history ?? []).some(entry=>archived.has(entry.attempt.startedAt) && !same(archived.get(entry.attempt.startedAt),entry))) return true;
  if (!a.exam || !b.exam) return false;
  // An expired attempt may already have been automatically submitted on either device.
  const finish=exam=>!exam.submittedAt && Date.now()>=exam.deadline?
    {...exam,submittedAt:exam.deadline,automatic:true}:exam;
  return !same(finish(a.exam),finish(b.exam)) || !same(a.snapshot?.bank,b.snapshot?.bank);
}

function mergePractice(local,saved) {
  if (!local || !saved) return local ?? saved;
  const latest=local.updatedAt>=saved.updatedAt?local:saved;
  const answers={...local.answers};
  for (const [id,answer] of Object.entries(saved.answers)) {
    if (!answers[id] || answer.at>answers[id].at) answers[id]=answer;
  }
  return {...latest,answers,review:mergeReviewMarks(local.review,saved.review),saved:[...new Set([...local.saved,...saved.saved])]};
}

function restorePlan(backup,current,builtins) {
  const materials=[...builtins,...current];
  const ids=new Set(materials.map(item=>item.id));
  const items=[];
  const claimed=new Set();
  const writes=new Map();
  let copies=0;
  for (const incoming of backup.entries) {
    const source=incoming.item;
    const nameTaken=title=>materials.some(item=>item.kind===source.kind && item.title===title);
    let title=source.title;
    let target, local;
    for (let suffix=1; nameTaken(title); suffix++) {
      target=materials.find(item=>item.kind===source.kind && item.title===title &&
        !claimed.has(item.id) && (!incoming.snapshot || !builtins.includes(item)) && contentsMatch(item,source));
      local=target && backupEntry(target);
      if (target && !recordsConflict(local,incoming)) break;
      target=null;
      title=source.title+(suffix===1?'（备份）':'（备份 '+suffix+'）');
    }
    if (!target) {
      const base=source.id.startsWith('import:'+source.kind+':')?source.id:'import:'+source.kind+':'+title;
      let id=base;
      for (let suffix=2; ids.has(id); suffix++) id=base+':'+suffix;
      target=source.kind==='quiz'?
        {kind:source.kind,id,title,bank:{...source.bank,title},gradingEdits:source.gradingEdits}:
        {kind:source.kind,id,title,words:source.words};
      if (incoming.snapshot) target.examSnapshot=incoming.snapshot;
      materials.push(target);
      ids.add(id);
      items.push(target);
      local={};
      if (title!==source.title) copies++;
    } else if (incoming.snapshot && !local.exam) {
      target={...target,examSnapshot:incoming.snapshot};
      items.push(target);
    }
    claimed.add(target.id);
    const save=(key,value)=>{ if (value!=null) writes.set(key,JSON.stringify(value)); };
    if (source.kind==='quiz') {
      save(practiceStorageKey(target.id),mergePractice(local.practice,incoming.practice));
      save(examStorageKey(target.id),local.exam ?? incoming.exam);
      const history=new Map([...(local.history ?? []),...(incoming.history ?? [])].map(record=>[record.attempt.startedAt,record]));
      if (history.size) save(examHistoryKey(target.id),packExamHistory([...history.values()]));
    } else {
      const a=local.words,b=incoming.words;
      save(vocabularyStorageKey(target.id),a && b?{
        index:a.index,known:[...new Set([...a.known,...b.known])],round:a.round ?? b.round,
        reviewRound:a.reviewRound ?? b.reviewRound ?? null,review:mergeReviewMarks(a.review,b.review)
      }:a ?? b);
    }
  }
  return {items,writes,copies};
}

function restoreStudyBackup(db,backup,builtins) {
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('materials','readwrite');
    const store=tx.objectStore('materials');
    const request=store.getAll();
    const originals=new Map();
    let plan,failure;
    request.onsuccess=()=>{
      try {
        plan=restorePlan(backup,request.result,builtins);
        for (const item of plan.items) store.put(item);
        for (const [key,value] of plan.writes) {
          const prior=localStorage.getItem(key);
          if (prior===value) continue;
          localStorage.setItem(key,value);
          originals.set(key,prior);
        }
      } catch(error) {
        failure=error;
        tx.abort();
      }
    };
    tx.oncomplete=()=>resolve(plan.copies);
    tx.onabort=()=>{
      try {
        for (const [key,value] of originals) {
          if (value===null) localStorage.removeItem(key);
          else localStorage.setItem(key,value);
        }
        reject(Error(failure?.name==='QuotaExceededError'?'设备存储空间不足，恢复未完成。':'恢复未完成。请检查本机存储后重试。'));
      } catch { reject(Error('恢复中断，请保留原始备份文件。')); }
    };
  });
}

export function connectBackup({db,builtins,readMaterials,refresh}) {
  const dialog=document.getElementById('backup-dialog');
  const picker=document.getElementById('backup-file');
  const restore=document.getElementById('restore-backup');
  const download=document.getElementById('download-backup');
  const close=document.getElementById('close-backup');
  const status=document.getElementById('backup-status');
  let backup,busy=false;

  function setBackupBusy(value) {
    busy=value;
    picker.disabled=download.disabled=close.disabled=value;
    restore.disabled=value || !backup;
  }
  document.getElementById('open-backup').onclick=()=>{
    document.getElementById('progress-dialog').close();
    backup=null;
    picker.value='';
    status.textContent='';
    setBackupBusy(false);
    dialog.showModal();
  };
  close.onclick=()=>dialog.close();
  dialog.addEventListener('cancel',event=>{ if (busy) event.preventDefault(); });
  download.onclick=async()=>{
    setBackupBusy(true);
    try {
      const entries=[...builtins,...await readMaterials()].map(backupEntry);
      const savedAt=new Date().toISOString();
      downloadStudyJson({format:backupFormat,version:1,savedAt,entries},
        'OpenPractice-backup-'+savedAt.slice(0,10)+'.json');
    } catch { status.textContent='无法导出备份，请检查本机存储。'; }
    finally { setBackupBusy(false); }
  };
  picker.onchange=async()=>{
    const file=picker.files[0];
    backup=null;
    status.textContent='';
    if (!file) { setBackupBusy(false); return; }
    setBackupBusy(true);
    try {
      const raw=await new Promise((resolve,reject)=>{
        const reader=new FileReader();
        reader.onload=()=>resolve(reader.result);
        reader.onerror=()=>reject(Error('无法读取文件。'));
        reader.readAsText(file,'UTF-8');
      });
      backup=readStudyBackup(raw);
      const quizzes=backup.entries.filter(entry=>entry.item.kind==='quiz').length;
      const exams=backup.entries.reduce((count,entry)=>count+Number(!!entry.exam)+(entry.history?.length ?? 0),0);
      status.textContent='可恢复 '+quizzes+' 套题库、'+(backup.entries.length-quizzes)+' 张词表和 '+exams+' 份考试记录。';
    } catch(error) { status.textContent=error.message; }
    finally { picker.value=''; setBackupBusy(false); }
  };
  restore.onclick=async()=>{
    if (!backup || busy) return;
    setBackupBusy(true);
    try {
      if (!db) throw Error('当前浏览器无法访问本机资料库。');
      const copies=await restoreStudyBackup(db,backup,builtins);
      backup=null;
      await refresh();
      status.textContent='恢复完成。'+(copies?'有 '+copies+' 份资料或记录作为「备份」副本保留。':'');
    } catch(error) { status.textContent=error.message; }
    finally { setBackupBusy(false); }
  };
}
