import { practiceStorageKey, sanitizeProgress } from './core.mjs';

export const studyDay = 24*60*60*1000;
export const vocabularyStorageKey = id=>'open-practice:words:'+id;

export function questionReviewQueue(item, now=Date.now()) {
  let progress;
  try {
    const stored=JSON.parse(localStorage.getItem(practiceStorageKey(item.id)));
    progress=sanitizeProgress(stored,new Set(item.bank.questions.map(q=>q.id)));
  } catch { return []; }
  const items=[];
  for (const question of item.bank.questions) {
    const answer=progress.answers[question.id];
    const editedAt=item.gradingEdits?.[question.id] ?? 0;
    const status=answer?.at>=editedAt?answer.status:null;
    const review=progress.review[question.id];
    const due=review?.at>=editedAt && review.due!==null && review.due<=now;
    if (status==='incorrect') items.push({id:question.id,priority:0});
    else if (status==='pending' || status==='reviewed') items.push({id:question.id,priority:1});
    else if (due) items.push({id:question.id,priority:2});
  }
  return items.sort((a,b)=>a.priority-b.priority).map(item=>item.id);
}

export function readVocabularyProgress(id) {
  try {
    return {...{index:0,known:[],round:null,reviewRound:null,review:{}},
      ...JSON.parse(localStorage.getItem(vocabularyStorageKey(id)))};
  } catch { return {index:0,known:[],round:null,reviewRound:null,review:{}}; }
}
export function wordReviewQueue(list, progress=readVocabularyProgress(list.id), now=Date.now()) {
  const mastered=new Set(progress.known);
  const missed=new Set([...(progress.round?.missed ?? []),...(progress.reviewRound?.missed ?? [])]);
  const indices=list.words.flatMap((_,index)=>{
    const review=progress.review[index];
    if (review ? review.due>now : !mastered.has(index) && !missed.has(index)) return [];
    return [{index,priority:(review?review.level===0:missed.has(index))?0:1,due:review?.due ?? 0}];
  });
  return indices.sort((a,b)=>a.priority-b.priority || a.due-b.due).map(entry=>entry.index);
}
export function recordWordReview(progress,index,correct) {
  const now=Date.now(), previous=progress.review[index];
  const intervals=[0,1,3,7,14,30];
  const level=correct?Math.min((previous?.level ?? 0)+1,intervals.length-1):0;
  progress.review[index]={level,at:now,due:now+intervals[level]*studyDay};
}

export function mergeReviewMarks(local={},saved={}) {
  const merged={...local};
  for (const [id,entry] of Object.entries(saved)) {
    if (!merged[id] || entry.at>merged[id].at) merged[id]=entry;
  }
  return merged;
}
