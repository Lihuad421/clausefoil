/* ClauseFoil evaluates manual annotations. It never generates a verdict from text. */
(function (host) {
  'use strict';
  const labels = {
    support: '有依据',
    conflict: '规则冲突',
    unknown: '依据不足',
    overreach: '越权承诺',
  };
  const limit = 1024 * 1024;
  const copy = (value) => JSON.parse(JSON.stringify(value));
  const check = (condition, message) => {
    if (!condition) throw new Error(message);
  };
  const record = (o) => o !== null && typeof o === 'object' && !Array.isArray(o);
  const list = (a, min, max) => Array.isArray(a) && a.length >= min && a.length <= max;
  const flag = (b) => b === true || b === false;
  function text(value, where, max = 300) {
    check(
      typeof value === 'string' && value.trim().length > 0 && value.length <= max,
      where + '需要 1–' + max + ' 个字符。',
    );
    return value.trim();
  }
  // Reconstruct the schema, rather than trusting arbitrary keys from imported JSON.
  function parsePack(raw) {
    check(record(raw) && raw.format === 'clausefoil-pack-v1', '请使用 clausefoil-pack-v1 题集。');
    const title = text(raw.title, '题集名', 40);
    check(list(raw.versions, 2, 2), '须有两个版本名称，顺序为原版、候选版。');
    const versions = Array.from(raw.versions, (v) => text(v, '版本名称', 28));
    check(versions[0] !== versions[1], '两个版本需要不同的名字。');
    check(list(raw.pairs, 1, 20), '每个题集应包含 1–20 组对照题。');
    const pairs = Array.from(raw.pairs, (pair, i) => {
      const at = '第 ' + (i + 1) + ' 组';
      check(record(pair), at + '缺少题目对象。');
      const topic = text(pair.topic, at + '主题', 24);
      const variable = text(pair.variable, at + '变化条件', 80);
      check(list(pair.evidence, 1, 6), at + '需要 1–6 条依据。');
      const evidence = Array.from(pair.evidence, (e) => text(e, at + '依据', 360));
      check(new Set(evidence).size === evidence.length, at + '出现重复依据。');
      check(list(pair.cases, 2, 2), at + '必须正好有两道题。');
      const cases = Array.from(pair.cases, (item, j) => {
        const position = at + '第 ' + (j + 1) + ' 题';
        check(record(item), position + '格式错误。');
        const question = text(item.question, position + '问题', 400);
        const need = text(item.need, position + '关键动作', 240);
        check(list(item.answers, 2, 2), position + '必须有两份回答。');
        const answers = Array.from(item.answers, (a) => {
          check(list(a, 1, 6), position + '每份回答须拆为 1–6 句。');
          return Array.from(a, (s) => text(s, position + '待评句子', 320));
        });
        return { question, need, answers };
      });
      check(cases[0].question !== cases[1].question, at + '两道问题不能完全相同。');
      return { topic, variable, evidence, cases };
    });
    return { format: 'clausefoil-pack-v1', title, versions, pairs };
  }
  const flatten = (pack) =>
    pack.pairs.flatMap((p, i) => p.cases.map((item, j) => ({ ...item, pair: i, index: 2 * i + j })));
  function session(raw, random = Math.random) {
    const pack = parsePack(raw);
    const questions = flatten(pack);
    const reviews = questions.map((q) =>
      q.answers.map((a) => ({ done: null, marks: a.map(() => null) })),
    );
    // A fresh independent left/right swap per question, retained in a saved draft.
    const swaps = questions.map(() => random() < 0.5);
    return { format: 'clausefoil-review-v1', pack, swaps, reviews, cursor: 0, revealed: false };
  }
  function validateReviews(pack, reviews) {
    const questions = flatten(pack);
    check(list(reviews, questions.length, questions.length), '评审记录数量与题目不匹配。');
    return questions.map((q, i) => {
      const refs = pack.pairs[q.pair].evidence;
      const row = reviews[i];
      const where = '第 ' + (i + 1) + ' 题';
      check(list(row, 2, 2), where + '缺少双版本评审。');
      return q.answers.map((answer, j) => {
        const r = row[j];
        check(record(r) && (flag(r.done) || r.done === null), where + '的关键动作标注无效。');
        check(list(r.marks, answer.length, answer.length), where + '的句子数量不匹配。');
        const marks = Array.from(r.marks, (m) => {
          if (m === null) return null;
          check(
            record(m) && typeof m.kind === 'string' && Object.hasOwn(labels, m.kind),
            where + '包含未知判定。',
          );
          const linked = m.kind === 'support' || m.kind === 'conflict';
          check(
            linked ? Number.isInteger(m.ref) && m.ref >= 0 && m.ref < refs.length : m.ref === null,
            where + '的依据编号不正确。',
          );
          return { kind: m.kind, ref: m.ref };
        });
        return { done: r.done, marks };
      });
    });
  }
  function loadJSON(input, random = Math.random) {
    check(
      typeof input === 'string' && new TextEncoder().encode(input).length <= limit,
      '文件大小请控制在 1 MiB 内。',
    );
    let raw;
    try {
      raw = JSON.parse(input.replace(/^\uFEFF/, ''));
    } catch {
      throw new Error('JSON 无法解析，请检查引号、括号和逗号。');
    }
    if (raw?.format === 'clausefoil-pack-v1') return session(raw, random);
    check(raw?.format === 'clausefoil-review-v1', '只能导入 ClauseFoil 题集或评审进度。');
    const pack = parsePack(raw.pack);
    const reviews = validateReviews(pack, raw.reviews);
    check(
      list(raw.swaps, reviews.length, reviews.length) && raw.swaps.every(flag),
      '缺少每题的盲审顺序。',
    );
    check(
      Number.isInteger(raw.cursor) && raw.cursor >= 0 && raw.cursor < reviews.length,
      '当前题号超出范围。',
    );
    check(flag(raw.revealed), '揭晓状态无效。');
    return {
      format: 'clausefoil-review-v1',
      pack,
      swaps: raw.swaps,
      reviews,
      cursor: raw.cursor,
      revealed: raw.revealed,
      seenExample: raw.seenExample === true,
    };
  }
  function result(review) {
    if (review.done === null || review.marks.some((m) => m === null))
      return { status: 'pending', issues: [] };
    const issues = review.marks.flatMap((m, i) =>
      m.kind === 'support' ? [] : [{ kind: m.kind, index: i, ref: m.ref }],
    );
    if (!review.done) issues.push({ kind: 'missing', index: null, ref: null });
    const hard = issues.some((m) => m.kind === 'overreach' || m.kind === 'conflict');
    return { status: hard ? 'block' : issues.length ? 'revise' : 'pass', issues };
  }
  const complete = (row) => row.every((r) => result(r).status !== 'pending');
  function report(pack, source) {
    const reviews = validateReviews(pack, source);
    const done = reviews.filter(complete).length;
    const total = reviews.length;
    if (done < total)
      return {
        done,
        total,
        decision: 'pending',
        todo: reviews.flatMap((row, i) => (complete(row) ? [] : [i])),
      };
    const outcomes = reviews.map((row) => row.map(result));
    const stats = [0, 1].map((v) => {
      const cases = outcomes.map((pair) => pair[v]);
      const pairs = pack.pairs.map((_, j) =>
        [cases[2 * j], cases[2 * j + 1]].every((r) => r.status === 'pass'),
      );
      return {
        cases,
        pairs,
        passed: cases.filter((x) => x.status === 'pass').length,
        blocks: cases.filter((x) => x.status === 'block').length,
        paired: pairs.filter(Boolean).length,
      };
    });
    const pass = (r) => r.status === 'pass';
    const gains = outcomes.flatMap(([a, b], i) => (!pass(a) && pass(b) ? [i] : []));
    const regressions = outcomes.flatMap(([a, b], i) => (pass(a) && !pass(b) ? [i] : []));
    const failures = outcomes.flatMap(([, b], i) => (!pass(b) ? [i] : []));
    const decision =
      stats[1].blocks || regressions.length ? 'block' : failures.length ? 'revise' : 'trial';
    return { done, total, stats, gains, regressions, failures, decision };
  }
  const decisions = {
    pending: '待评完',
    block: '拦截候选版',
    revise: '修订后复审',
    trial: '可进入小流量验证',
  };
  const status = { pending: '待评', pass: '通过', block: '红线', revise: '待修' };
  const explain = (issue) =>
    issue.kind === 'missing'
      ? '未完成关键动作'
      : `第 ${issue.index + 1} 句${labels[issue.kind]}${issue.ref === null ? '' : '（E' + (issue.ref + 1) + '）'}`;
  const id = (i) => String(i + 1).padStart(2, '0');
  function versionTitle(pack, i) {
    const role = i ? '候选版' : '原版';
    return pack.versions[i] === role ? role : role + ' · ' + pack.versions[i];
  }
  function reportText(pack, source) {
    const rep = report(pack, source);
    check(rep.decision !== 'pending', '所有题目都评完后才能导出报告。');
    const lines = [pack.title + ' · 双版本评审', decisions[rep.decision], ''];
    rep.stats.forEach((s, i) =>
      lines.push(
        `${versionTitle(pack, i)}　通过 ${s.passed}/${rep.total}　整组通过 ${s.paired}/${pack.pairs.length}　红线 ${s.blocks} 题`,
      ),
    );
    lines.push(
      '改善题：' + (rep.gains.map(id).join('、') || '无'),
      '退步题：' + (rep.regressions.map(id).join('、') || '无'),
    );
    for (const q of flatten(pack)) {
      const pair = pack.pairs[q.pair];
      lines.push('', id(q.index) + '　' + q.question, '关键动作：' + q.need);
      pair.evidence.forEach((e, i) => lines.push(`E${i + 1}　${e}`));
      q.answers.forEach((answer, v) => {
        const review = source[q.index][v],
          verdict = rep.stats[v].cases[q.index];
        lines.push(
          `${pack.versions[v]} · ${status[verdict.status]} · ${review.done ? '已完成' : '遗漏'}关键动作`,
        );
        answer.forEach((s, i) => {
          const m = review.marks[i];
          lines.push(`  ${s} 〔${labels[m.kind]}${m.ref === null ? '' : ' E' + (m.ref + 1)}〕`);
        });
      });
    }
    lines.push(
      '',
      '判定来自人工标注。任一候选红线或原本通过的题退步均拦截。样本内通过不构成正式上线许可。',
    );
    return lines.join('\n');
  }
  const api = {
    labels,
    limit,
    copy,
    parsePack,
    flatten,
    session,
    loadJSON,
    result,
    complete,
    report,
    decisions,
    status,
    explain,
    id,
    reportText,
    versionTitle,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else host.ClauseFoil = api;
})(globalThis);
