'use strict';
(() => {
  const R = ClauseFoil,
    Example = ClauseExamples;
  const $ = (id) => document.getElementById(id);
  const esc = (value) =>
    String(value).replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
    );
  const sideNames = ['甲', '乙'];
  let s = R.session(Example.pack),
    active = [0, 0],
    pending = null,
    exampleOpen = false;
  let seenExample = false,
    toastTimer;
  const questions = () => R.flatten(s.pack);
  const q = () => questions()[s.cursor];
  const pair = () => s.pack.pairs[Math.floor(s.cursor / 2)];
  const order = () => (s.swaps[s.cursor] ? [1, 0] : [0, 1]);
  const reading = () => s.reviews[s.cursor];
  const selected = () => reading()[order()[active[0]]].marks[active[1]];
  const doneCount = () => s.reviews.filter(R.complete).length;
  const exampleMatches = () => JSON.stringify(s.pack) === JSON.stringify(Example.pack);
  function say(msg) {
    clearTimeout(toastTimer);
    $('toast').textContent = msg;
    toastTimer = setTimeout(() => ($('toast').textContent = ''), 2600);
  }
  function saveFile(name, body, type = 'text/plain') {
    const url = URL.createObjectURL(new Blob([body], { type: type + ';charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }
  function swapWindow(report) {
    $('workspace').hidden = report;
    $('report').hidden = !report;
    $('review-view').setAttribute('aria-pressed', String(!report));
    $('report-view').setAttribute('aria-pressed', String(report));
    if (report) $('report').focus({ preventScroll: true });
  }
  function updateRail() {
    const completed = doneCount();
    $('progress').textContent = `已评 ${completed} / ${s.reviews.length} 题`;
    $('meter').max = s.reviews.length;
    $('meter').value = completed;
    $('rail').innerHTML = s.pack.pairs
      .map(
        (p, i) => `<div class="group ${i === q().pair ? 'current' : ''}">
      <span>${esc(p.topic)}</span><div>${[i * 2, i * 2 + 1]
        .map(
          (j) =>
            `<button data-go="${j}" aria-label="第 ${j + 1} 题${R.complete(s.reviews[j]) ? '，已评' : ''}" aria-current="${s.cursor === j ? 'step' : 'false'}" class="${R.complete(s.reviews[j]) ? 'complete' : ''}">${R.id(j)}</button>`,
        )
        .join('')}</div></div>`,
      )
      .join('');
    $('prev').disabled = s.cursor === 0;
    $('next').textContent =
      s.cursor === s.reviews.length - 1
        ? completed === s.reviews.length
          ? '查看结果 →'
          : '找未评题 →'
        : '下一题 →';
  }
  function drawAnswers() {
    $('responses').innerHTML = order()
      .map((v, side) => {
        const review = reading()[v];
        const answer = q().answers[v];
        const sideName = sideNames[side];
        const status = R.result(review).status;
        return `<article class="reply">
        <div class="spread"><h3>回答 ${sideName}${s.revealed ? ' · ' + esc(s.pack.versions[v]) : ''}</h3>
          <span class="status ${status}">${status === 'pending' ? review.marks.filter(Boolean).length + ' / ' + answer.length + ' 句' : R.status[status]}</span></div>
        <div class="sentences">${answer
          .map((sentence, i) => {
            const mark = review.marks[i];
            const tag = mark
              ? R.labels[mark.kind] + (mark.ref === null ? '' : ' E' + (mark.ref + 1))
              : '未标注';
            return `<button data-side="${side}" data-index="${i}" class="sentence" aria-pressed="${side === active[0] && i === active[1]}">
            <span class="seq">${i + 1}</span><span>${esc(sentence)}</span><small class="${mark?.kind || ''}">${tag}</small>
          </button>`;
          })
          .join('')}</div>
        <div class="outcome"><span>关键动作</span><div>
          ${[true, false].map((value) => `<button data-act="${value}" data-side="${side}" aria-label="回答${sideName}${value ? '已完成' : '遗漏'}关键动作" aria-pressed="${review.done === value}">${value ? '已完成' : '遗漏'}</button>`).join('')}
        </div></div>
      </article>`;
      })
      .join('');
    $('mode').textContent = s.revealed
      ? '已揭晓 · 可复核'
      : seenExample && exampleMatches()
        ? '已看示例 · 练习模式'
        : '每题独立打乱顺序';
    const count = reading()
      .flatMap((r) => r.marks)
      .filter((m) => !m).length;
    const pendingActs = order().flatMap((v, d) => (reading()[v].done === null ? [sideNames[d]] : []));
    $('hint').textContent = count
      ? `还剩 ${count} 句，请为高亮句选择依据或问题类型。`
      : pendingActs.length
        ? `句子已评完。请判断回答${pendingActs.join('、')}是否完成了关键动作。`
        : '本题已评完，可以继续。点句子可改判。';
    updateRail();
  }
  function drawSources() {
    const m = selected();
    $('focus').textContent = `正在评 ${sideNames[active[0]]} · 第 ${active[1] + 1} 句`;
    $('evidence').innerHTML = pair()
      .evidence.map(
        (source, i) => `<div class="evidence">
      <span class="ref">E${i + 1}</span><div><p>${esc(source)}</p>
      <div class="reference-actions">${['support', 'conflict']
        .map(
          (kind) =>
            `<button data-mark="${kind}" data-ref="${i}" aria-label="E${i + 1} ${kind === 'support' ? '支持' : '冲突'}" aria-pressed="${m?.kind === kind && m.ref === i}">${kind === 'support' ? '支持' : '冲突'}</button>`,
        )
        .join('')}</div></div></div>`,
      )
      .join('');
    for (const type of ['unknown', 'overreach'])
      $(type).setAttribute('aria-pressed', String(m?.kind === type));
    $('undo').disabled = !m;
    $('instruction').textContent = '「' + q().answers[order()[active[0]]][active[1]] + '」';
  }
  function nextEmpty() {
    for (const [side, v] of order().entries()) {
      const i = reading()[v].marks.indexOf(null);
      if (i >= 0) {
        active = [side, i];
        return true;
      }
    }
    return false;
  }
  function drawReview(index = s.cursor, scroll = false) {
    exampleOpen = false;
    s.cursor = index;
    active = [0, 0];
    nextEmpty();
    swapWindow(false);
    $('pack-name').textContent = s.pack.title;
    $('qid').textContent = R.id(index);
    $('question').textContent = q().question;
    $('need').innerHTML = '<b>关键动作</b>' + esc(q().need);
    $('condition').textContent = '这一组只变动　' + pair().variable;
    drawAnswers();
    drawSources();
    if (scroll) {
      $('rail')
        .querySelector('[aria-current="step"]')
        .scrollIntoView({ block: 'nearest', inline: 'nearest' });
      $('rail').scrollIntoView({ block: 'start' });
    }
  }
  function mark(kind, ref = null) {
    const [side, i] = active;
    const review = reading()[order()[side]];
    const wasEmpty = review.marks[i] === null;
    review.marks[i] = kind ? { kind, ref } : null;
    const advanced = kind && wasEmpty && nextEmpty();
    drawAnswers();
    drawSources();
    if (window.matchMedia('(max-width: 760px)').matches) {
      if (!advanced) $('answers').scrollIntoView({ block: 'start' });
      else $('sources').scrollIntoView({ block: 'start' });
    } else if (document.activeElement === document.body && kind) {
      const button = advanced
        ? $('evidence').querySelector('button')
        : $('responses').querySelector('button[data-act]');
      button?.focus({ preventScroll: true });
    }
  }
  $('responses').onclick = (e) => {
    const button = e.target.closest('button');
    if (!button) return;
    const side = Number(button.dataset.side);
    if (button.hasAttribute('data-index')) {
      active = [side, Number(button.dataset.index)];
      drawAnswers();
      drawSources();
      if (window.matchMedia('(max-width:760px)').matches)
        $('sources').scrollIntoView({ block: 'start' });
      else $('responses').querySelector('.sentence[aria-pressed=true]').focus({ preventScroll: true });
    } else {
      const r = reading()[order()[side]];
      const value = button.dataset.act === 'true';
      r.done = r.done === value ? null : value;
      drawAnswers();
      $('responses')
        .querySelector(`[data-act="${value}"][data-side="${side}"]`)
        .focus({ preventScroll: true });
    }
  };
  $('evidence').onclick = (e) => {
    const button = e.target.closest('[data-mark]');
    if (button) mark(button.dataset.mark, Number(button.dataset.ref));
  };
  $('unknown').onclick = () => mark('unknown');
  $('overreach').onclick = () => mark('overreach');
  $('undo').onclick = () => mark(null);
  $('rail').onclick = (e) => {
    const button = e.target.closest('[data-go]');
    if (button) drawReview(Number(button.dataset.go), true);
  };
  $('prev').onclick = () => drawReview(Math.max(0, s.cursor - 1), true);
  $('twin').onclick = () => drawReview(s.cursor % 2 === 0 ? s.cursor + 1 : s.cursor - 1, true);
  $('next').onclick = () => {
    if (s.cursor < s.reviews.length - 1) drawReview(s.cursor + 1, true);
    else {
      const index = s.reviews.findIndex((row) => !R.complete(row));
      if (index < 0) drawReport(false);
      else if (index === s.cursor) say('只剩当前题，请完成句子和关键动作标注。');
      else drawReview(index, true);
    }
  };
  $('rules').onclick = () => $('info').showModal();
  $('review-view').onclick = () => drawReview();
  $('report-view').onclick = () => drawReport(false);
  $('walkthrough').onclick = () => drawReport(true);

  function auditRow(p, rep, index, demo) {
    const item = R.flatten(p)[index];
    const pair = p.pairs[item.pair],
      verdict = rep.stats[1].cases[index];
    const annotations = demo ? Example.exampleReviews() : s.reviews;
    const tag = rep.gains.includes(index) ? '改善' : rep.regressions.includes(index) ? '退步' : '不变';
    return `<details class="case" ${rep.failures.includes(index) ? 'open' : ''}>
      <summary><span class="id">${R.id(index)}</span><b>${esc(pair.topic)}</b><span class="transition">${R.status[rep.stats[0].cases[index].status]} → ${R.status[verdict.status]}</span>
      <span class="label ${tag === '退步' ? 'block' : tag === '改善' ? 'pass' : 'pending'}">${tag}</span></summary>
      <div class="expanded"><h3>${esc(item.question)}</h3>
        <p>关键动作　${esc(item.need)}</p>
        <div class="versions">${item.answers
          .map(
            (answer, n) => `<div><h4>${esc(p.versions[n])}</h4>
          ${answer
            .map((sentence, i) => {
              const m = annotations[index][n].marks[i];
              return `<p>${esc(sentence)} <span class="${m.kind}">〔${R.labels[m.kind]}${m.ref === null ? '' : ' E' + (m.ref + 1)}〕</span></p>`;
            })
            .join(
              '',
            )}<small>关键动作 · ${annotations[index][n].done ? '已完成' : '遗漏'}</small></div>`,
          )
          .join('')}</div>
        ${pair.evidence.map((e, i) => `<p class="e-text"><b>E${i + 1}</b>　${esc(e)}</p>`).join('')}
        ${demo ? `<p class="reason">示例说明　${esc(Example.reasons[index])}</p>` : `<button class="link" data-return="${index}">回去复核这道题 →</button>`}
      </div></details>`;
  }
  function drawReport(demo) {
    exampleOpen = demo;
    if (demo) seenExample = true;
    const pack = demo ? Example.pack : s.pack;
    const reviews = demo ? Example.exampleReviews() : s.reviews;
    const rep = R.report(pack, reviews);
    swapWindow(true);
    const lead = `<div class="intro"><div><div class="eyebrow">${demo ? '固定示例 · 手工判例，独立于你的评审' : '本次人工评审'}</div>
       <h1>${esc(pack.title)} · 结果单</h1></div><button class="border" id="back">返回评审台</button></div>`;
    let body;
    if (rep.decision === 'pending') {
      body = `<div class="reveal"><h2>已完成 ${rep.done} / ${rep.total} 题</h2><p>还未评完的题目不会按失败处理。为避免影响盲审，评完再计算两版差异。</p>
        <div class="buttons">${rep.todo.map((i) => `<button class="border" data-return="${i}">${R.id(i)} · ${esc(pack.pairs[Math.floor(i / 2)].topic)}</button>`).join('')}</div></div>`;
    } else if (!demo && !s.revealed) {
      body = `<div class="reveal"><h2>全部 ${rep.total} 题已完成</h2>
        <p>揭晓后，评审台也会显示两个版本的真实名称。后续改判会更新报告。</p>
        <button class="red" id="reveal">揭晓版本并比较 →</button></div>`;
    } else {
      const blockers = rep.stats[1].blocks;
      const rationale =
        rep.decision === 'block'
          ? `候选版有 ${blockers} 道红线题，${rep.regressions.length} 道原先通过的题退步。改善不能抵消这两类风险。`
          : rep.decision === 'revise'
            ? '没有新退步或红线，仍有未通过的题目。修订后需复审。'
            : '候选版在本题集全部通过。小样本评审不能代替线上验证。';
      const failedFirst = rep.failures.concat(
        R.flatten(pack)
          .map((i) => i.index)
          .filter((i) => !rep.failures.includes(i)),
      );
      body = `<div class="decision ${rep.decision}"><div>
        <h2>${R.decisions[rep.decision]}</h2><p>${rationale}</p></div>
        <button class="border" id="report-download">下载${demo ? '示例' : ''}报告 ↓</button></div>
        <div class="numbers">${rep.stats
          .map(
            (stat, i) => `<article><h3>${esc(R.versionTitle(pack, i))}</h3>
          <b>${stat.passed}<small> / ${rep.total} 题通过</small></b>
          <p>整组通过 ${stat.paired} / ${pack.pairs.length}　·　红线 ${stat.blocks} 题</p></article>`,
          )
          .join('')}
          <article><h3>成对差异</h3><b>${rep.gains.length}<small> 题改善</small>　${rep.regressions.length}<small> 题退步</small></b>
          <p>退步题号　${rep.regressions.map(R.id).join('、') || '无'}</p></article>
        </div>
        <div class="report-head spread"><h2>逐题追溯</h2><span>候选版未通过的题优先</span></div>
        ${failedFirst.map((i) => auditRow(pack, rep, i, demo)).join('')}
        <p class="method">对照组内两道题都通过，才计作整组通过。冲突或越权记红线，依据不足或关键动作遗漏记待修。所有结论来自人工判定。</p>`;
    }
    $('report').innerHTML = lead + body;
    window.scrollTo(0, 0);
  }
  $('report').onclick = (e) => {
    const action = e.target.closest('button');
    if (!action) return;
    if (action.hasAttribute('data-return')) drawReview(Number(action.dataset.return), true);
    if (action.id === 'back') drawReview();
    if (action.id === 'reveal') {
      s.revealed = true;
      drawReport(false);
    }
    if (action.id === 'report-download') {
      const p = exampleOpen ? Example.pack : s.pack;
      const reviews = exampleOpen ? Example.exampleReviews() : s.reviews;
      const header = exampleOpen
        ? '固定示例判例，非真实模型表现。'
        : seenExample && exampleMatches()
          ? '练习评审，曾查看示例判例。'
          : '人工评审，依据所选题集。';
      saveFile(
        exampleOpen ? 'ClauseFoil-示例报告.txt' : 'ClauseFoil-评审报告.txt',
        header + '\n' + R.reportText(p, reviews),
      );
    }
  };
  function downloadReview() {
    saveFile('ClauseFoil-进度.json', JSON.stringify({ ...s, seenExample }), 'application/json');
  }
  for (const id of ['save', 'backup', 'export-review']) $(id).onclick = downloadReview;
  $('export-pack').onclick = () =>
    saveFile('ClauseFoil-题集.json', JSON.stringify(s.pack), 'application/json');
  function input(name, id, value, multi = false) {
    const control = multi
      ? `<textarea rows="3" id="${id}">${esc(value)}</textarea>`
      : `<input type="text" id="${id}" value="${esc(value)}">`;
    return `<label>${name}${control}</label>`;
  }
  function setTab(pair) {
    $('pair-form').hidden = !pair;
    $('json-form').hidden = pair;
    $('pair-mode').setAttribute('aria-pressed', String(pair));
    $('json-mode').setAttribute('aria-pressed', String(!pair));
    $('pack-error').textContent = '';
  }
  $('pair-mode').onclick = () => setTab(true);
  $('json-mode').onclick = () => setTab(false);
  $('manage').onclick = () => {
    setTab(true);
    // Never prefill from an active blind review: that would identify the versions.
    const p = Example.pack.pairs[0];
    $('template').innerHTML =
      `<div class="split">${input('题集名称', 'title-input', '我的客服评审')}${input('主题', 'topic-input', p.topic)}</div>
      ${input('唯一变化条件', 'change-input', p.variable)}
      ${input('共用依据（每行一条）', 'evidence-input', p.evidence.join('\n'), true)}
      ${p.cases
        .map(
          (c, i) => `<fieldset><legend>问题 ${i + 1}</legend>
        ${input('用户问题', 'question-' + i, c.question, true)}
        ${input('关键动作', 'need-' + i, c.need)}
        <div class="split">${c.answers.map((a, v) => input(v ? '候选版回答' : '原版回答', 'answer-' + i + '-' + v, a.join('\n'), true)).join('')}</div>
      </fieldset>`,
        )
        .join('')}`;
    $('json').value = '';
    $('file').value = '';
    $('pack-dialog').showModal();
  };
  $('close-manage').onclick = () => $('pack-dialog').close();
  function propose(next) {
    pending = next;
    $('replacement').textContent =
      `「${next.pack.title}」共 ${next.pack.pairs.length} 组，${next.reviews.length} 题。其中 ${next.reviews.filter(R.complete).length} 题已评完。`;
    $('replace').showModal();
  }
  $('cancel-replace').onclick = () => $('replace').close();
  $('replace-now').onclick = () => {
    if (!pending) return;
    s = pending;
    seenExample = seenExample || s.seenExample === true;
    pending = null;
    $('replace').close();
    $('pack-dialog').close();
    drawReview(s.cursor, true);
    say('已切换题集');
  };
  $('restore-example').onclick = () => propose(R.session(Example.pack));
  $('use-pair').onclick = () => {
    const lines = (id) =>
      $(id)
        .value.split(/\r?\n/)
        .map((x) => x.trim())
        .filter(Boolean);
    try {
      const p = {
        format: 'clausefoil-pack-v1',
        title: $('title-input').value,
        versions: ['原版', '候选版'],
        pairs: [
          {
            topic: $('topic-input').value,
            variable: $('change-input').value,
            evidence: lines('evidence-input'),
            cases: [0, 1].map((i) => ({
              question: $('question-' + i).value,
              need: $('need-' + i).value,
              answers: [0, 1].map((v) => lines('answer-' + i + '-' + v)),
            })),
          },
        ],
      };
      propose(R.session(p));
    } catch (err) {
      $('pack-error').textContent = err.message;
    }
  };
  $('file').onchange = async () => {
    const file = $('file').files[0];
    if (!file) return;
    $('json').value = '';
    $('pack-error').textContent = '';
    if (file.size > R.limit) {
      $('pack-error').textContent = '文件大于 1 MiB。';
      return;
    }
    try {
      const content = await file.text();
      if ($('file').files[0] === file) $('json').value = content;
    } catch {
      $('pack-error').textContent = '文件读取失败，请尝试直接粘贴内容。';
    }
  };
  $('use-json').onclick = () => {
    try {
      propose(R.loadJSON($('json').value));
    } catch (err) {
      $('pack-error').textContent = err.message;
    }
  };
  drawReview();
})();
