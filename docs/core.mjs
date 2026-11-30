export const practiceStorageKey = id => id==='oop'?'oop-practice-progress-v1':'open-practice:'+id;

export function normalizeOutput(value) {
  return String(value ?? '').replace(/\r\n?/g, '\n').split('\n')
    .map(line => line.trimEnd()).join('\n').trim();
}
export function normalizeCode(value) {
  return String(value ?? '').replace(/\s+/g, '').replace(/;$/, '').trim();
}
// Preserve signs, decimal points, letter case and units in short answers.
function normalizeText(value) {
  return String(value ?? '').normalize('NFC').trim().replace(/\s+/g,' ');
}
function hasTerm(sentence, term) {
  const literal=normalizeText(term).replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  const before=/^[a-z0-9]/i.test(term) ? '(^|[^a-z0-9_])' : '';
  const after=/[a-z0-9]$/i.test(term) ? '($|[^a-z0-9_])' : '';
  return new RegExp(before+literal+after).test(sentence);
}
const uncertainText=/不|没|未|并非|否认|相反|错误|无|除非|如果|是否|假如|[?？]|\b(?:not|never|false|no|without|neither|if|unless)\b|n['’]t\b/i;
export function matchedPoints(input, rubric) {
  const sentences=normalizeText(input).split(/[。！!；;]|\.(?:\s|$)/);
  return rubric.map(point=>sentences.some(sentence=>{
    // An isolated keyword inside a denial or a question is weak evidence.
    if (uncertainText.test(sentence)) return false;
    return point.alternatives.some(group=>group.every(term=>hasTerm(sentence,term)));
  }));
}
function matchesReference(input, answers) {
  const given=normalizeText(input);
  return !!given && answers.some(answer=>given===normalizeText(answer));
}
function matchesRubric(input, rubric) {
  if (!rubric?.length) return false;
  if (uncertainText.test(input)) return false;
  return matchedPoints(input,rubric).every(Boolean);
}
export function blankAnswers(blank) {
  return typeof blank==='string'?[blank]:Array.isArray(blank)?blank:blank.accepted;
}
function decimalKey(input) {
  const match=/^([+-]?)(\d+)(?:\.(\d+))?$/.exec(normalizeText(input));
  if (!match) return null;
  const whole=match[2].replace(/^0+(?=\d)/,''), fraction=(match[3] || '').replace(/0+$/,'');
  const sign=match[1]==='-' && (whole!=='0' || fraction) ? '-' : '';
  return sign+whole+(fraction?'.'+fraction:'');
}
export function gradeBlank(blank, input) {
  const answers=blankAnswers(blank);
  if (matchesReference(input,answers) || matchesRubric(input,blank.rubric)) return true;
  const number=decimalKey(input), expected=answers.map(decimalKey);
  if (!blank.rubric && number!==null && expected.every(value=>value!==null)) return expected.includes(number);
  return null;
}
export function grade(question, input) {
  if (question.ungraded) return null;
  if (question.type === 'choice' || question.type === 'judgment') {
    return Number.isInteger(input) && input === question.answer;
  }
  if (question.type === 'blanks') {
    return Array.isArray(input) && input.length === question.answer.length &&
      question.answer.every((answer, i) => {
        const alternatives = Array.isArray(answer) ? answer : [answer];
        return alternatives.some(item => normalizeCode(item) === normalizeCode(input[i]));
      });
  }
  if (question.type === 'fill') {
    if (!Array.isArray(input) || input.length!==question.answer.length) return null;
    const results=question.answer.map((blank,i)=>gradeBlank(blank,input[i]));
    return results.includes(false) ? false : results.includes(null) ? null : true;
  }
  if (question.type === 'subjective') {
    const alternatives=[question.answer,...(question.accepted || [])];
    return matchesReference(input,alternatives) || matchesRubric(input,question.rubric) ? true : null;
  }
  if (question.type === 'output') {
    const alternatives = [question.answer, ...(question.accepted || [])];
    const given = normalizeOutput(input);
    return alternatives.some(answer => {
      if (question.compact) return given.replace(/\s/g, '') === normalizeOutput(answer).replace(/\s/g, '');
      return normalizeOutput(answer) === given;
    });
  }
  return null;
}
export function freshProgress() {
  return { version: 1, answers: {}, saved: [], review: {}, session: null, updatedAt: 0 };
}
export function sanitizeProgress(data, ids) {
  if (!data || data.version !== 1 || typeof data.answers !== 'object' || !Array.isArray(data.saved)) {
    throw new Error('进度文件格式不正确');
  }
  const output = freshProgress();
  for (const [id, answer] of Object.entries(data.answers || {})) {
    if (!ids.has(id) || !answer || !['correct', 'incorrect', 'reviewed', 'pending'].includes(answer.status)) continue;
    const input = typeof answer.input === 'string' ? answer.input.slice(0, 50000)
      : Number.isInteger(answer.input) ? answer.input
      : Array.isArray(answer.input) ? answer.input.slice(0, 100).map(item => String(item).slice(0, 5000)) : '';
    output.answers[id] = { status: answer.status, input, revealed: !!answer.revealed,
      at: Number.isFinite(answer.at) ? answer.at : 0 };
  }
  output.saved = [...new Set(data.saved.filter(id => ids.has(id)))];
  for (const [id, mark] of Object.entries(data.review || {})) {
    if (ids.has(id) && Number.isFinite(mark?.at) && (mark.due===null || Number.isFinite(mark.due))) {
      output.review[id]={at:mark.at,due:mark.due};
    }
  }
  const session = data.session;
  if (session && Array.isArray(session.ids)) {
    const valid = [...new Set(session.ids.filter(id => ids.has(id)))];
    if (valid.length) output.session = {
      ids: valid, name: String(session.name || '继续练习').slice(0, 120),
      back: /^#(?:papers|wrong|saved|today|exam-history)$/.test(session.back) ? session.back : '#papers',
      queued: Array.isArray(session.queued)?[...new Set(session.queued.filter(id=>valid.includes(id)))]:[],
      began: Number.isFinite(session.began)?session.began:0,
      index: Math.max(0, Math.min(valid.length - 1, Math.floor(Number(session.index) || 0)))
    };
  }
  output.updatedAt = Number.isFinite(data.updatedAt) ? data.updatedAt : 0;
  return output;
}
export function statistics(questions, answers) {
  return questions.reduce((total, question) => {
    const answer = answers[question.id];
    if (answer) total.done++;
    if (answer?.status === 'correct') total.correct++;
    if (answer?.status === 'incorrect') total.incorrect++;
    if (answer?.status === 'pending') total.pending++;
    if (answer?.status === 'reviewed') total.reviewed++;
    return total;
  }, { done: 0, correct: 0, incorrect: 0, reviewed: 0, pending: 0 });
}

