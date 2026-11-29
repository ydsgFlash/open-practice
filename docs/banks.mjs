const safeId = /^[a-zA-Z0-9][a-zA-Z0-9_-]*$/;
function check(condition, message) {
  if (!condition) throw new Error(message);
}
function ids(rows, name) {
  check(Array.isArray(rows) && rows.length > 0, name + ' 不能为空');
  const seen = new Set();
  for (const row of rows) {
    check(safeId.test(row.id) && typeof row.id === 'string' && !seen.has(row.id), name + ' ID 无效或重复');
    check(typeof row.title === 'string' && row.title.trim(), row.id + ' 缺少标题');
    seen.add(row.id);
  }
  return seen;
}
export function validateCatalog(rows) { ids(rows, '题库目录'); }
export function validateBank(bank) {
  check(bank.version === 1 && typeof bank.title === 'string', '题库标题或版本无效');
  const papers = ids(bank.papers, '试卷'), topics = ids(bank.topics, '专题');
  ids(bank.questions, '题目');
  const used = new Set();
  for (const q of bank.questions) {
    const require = (ok, msg) => check(ok, q.id + '：' + msg);
    require(papers.has(q.paper), '试卷不存在');
    used.add(q.paper);
    require(Array.isArray(q.topics) && q.topics.length && q.topics.every(t => topics.has(t)), '专题不存在');
    require(typeof q.stem === 'string' && q.stem.trim() && q.no != null, '需要题干和题号');
    require(Array.isArray(q.explanation) && q.explanation.length && q.explanation.every(p => typeof p.text === 'string' && p.text.trim()), '需要解析');
    if (q.type === 'choice' || q.type === 'judgment') {
      require(Array.isArray(q.options) && q.options.length >= 2 && q.options.every(v => typeof v === 'string') && Number.isInteger(q.answer) && q.answer >= 0 && q.answer < q.options.length, '选项或答案无效');
      if (q.type === 'judgment') require(q.options.length === 2, '判断题需要两个选项');
    } else if (q.type === 'output') require(typeof q.answer === 'string', '需要输出答案');
    else if (q.type === 'blanks') require(Array.isArray(q.answer) && q.answer.length && q.answer.every((a,i) => typeof q.code === 'string' && q.code.includes('[['+(i+1)+']]') && (typeof a === 'string' || Array.isArray(a) && a.length && a.every(s=>typeof s==='string'))), '空号与答案不匹配');
    else if (q.type === 'design') require(typeof q.reference === 'string' && q.reference.trim(), '需要参考实现');
    else require(false, '未知题型');
  }
  check(used.size === papers.size, '每套试卷至少需要一道题');
}
