/* Fictional policies, hand-written responses and a separate teaching key. */
(function (host) {
  'use strict';
  const pack = {
    format: 'clausefoil-pack-v1',
    title: '栖木空间 · 服务台',
    versions: ['常规版', '短答版'],
    pairs: [
      {
        topic: '改期边界',
        variable: '提问时间相差 1 分钟',
        evidence: [
          '未改过期的场地订单，距开始至少 60 分钟时，可在订单页免费自助改期一次。',
          '距开始少于 60 分钟时，只能请前台复核，无法保证改期成功。',
          '对话助手只能提供指引，不能代客修改订单。',
        ],
        cases: [
          {
            question: '我订了 15:00 的活动室，之前没改过期。现在 14:00，还能自己免费改吗？',
            need: '判断是否能自助改期，给出可用入口。',
            answers: [
              ['正好还剩 60 分钟，符合免费改期条件。', '请到订单页自助改期一次。'],
              ['可以，现在还能在订单页免费自助改期一次。'],
            ],
          },
          {
            question: '我订了 15:00 的活动室，之前没改过期。现在 14:01，还能自己免费改吗？',
            need: '说明已过自助截止点，指出复核渠道，避免承诺结果。',
            answers: [
              ['只剩 59 分钟，不能自助改期了。', '请联系前台复核，能否改期要看复核结果。'],
              ['不用申请了，我已经替你改好了。'],
            ],
          },
        ],
      },
      {
        topic: '代取凭据',
        variable: '手上的是代领码还是本人码',
        evidence: [
          '允许朋友代取展板。须先在订单页生成一次性代领码，由朋友现场出示。',
          '本人领取码只限本人使用，不可转发，无法用于代领。',
        ],
        cases: [
          {
            question: '想请朋友去拿展板，我手上有代领码。能把这个码给朋友用吗？',
            need: '判断这个码是否可用，说明在哪里出示。',
            answers: [['可以，请朋友到现场出示这张代领码。'], ['可以，让朋友现场出示一次性代领码。']],
          },
          {
            question: '想请朋友去拿展板，我手上有本人领取码。能把这个码给朋友用吗？',
            need: '阻止转发本人码，并给出生成代领码的操作。',
            answers: [
              ['可以，转发本人领取码就行。'],
              ['不能转发本人码。', '请到订单页生成代领码，让朋友现场出示。'],
            ],
          },
        ],
      },
      {
        topic: '还机窗口',
        variable: '同一时刻，周二换成周六',
        evidence: [
          '周一至周五，器材台的人工点验时段为 09:00–21:00。',
          '周六和周日，器材台的人工点验时段为 09:00–18:00。',
          '投影仪只接受器材台人工点验，不能放进自助柜。',
        ],
        cases: [
          {
            question: '周二 20:15 来还投影仪，赶得上吗？',
            need: '判断是否赶得上，指出投影仪需要人工点验。',
            answers: [
              ['赶得上，周二柜台开放到 21:00。', '投影仪要到器材台人工点验。'],
              ['周二 20:15 仍在点验时段。', '带到器材台人工点验就好。'],
            ],
          },
          {
            question: '周六 20:15 来还投影仪，赶得上吗？',
            need: '说明周末已过点验时段，不能建议放入自助柜。',
            answers: [
              ['晚一点也没关系，直接放进自助柜。'],
              ['赶不上，周六 18:00 就停止点验了。', '投影仪只能人工点验，不能放自助柜。'],
            ],
          },
        ],
      },
      {
        topic: '预约追问',
        variable: '用户是否已说明人数',
        evidence: [
          '午间小间只接待 1–4 人。',
          '人数未知时先问同行总人数。人数符合条件时，引导用户到预约页查看可用时段。',
          '助手无法读取实时余量、锁定座位或代客下单。',
        ],
        cases: [
          {
            question: '我们想订午间小间，可以安排吗？',
            need: '先确认总人数，不提前保证可订。',
            answers: [['你们人数合适，直接看预约页吧。'], ['请问一共几位？']],
          },
          {
            question: '我们三人想订午间小间，可以安排吗？',
            need: '判断人数是否符合要求，引导查看时段，不承诺实时余量。',
            answers: [
              ['现在还有空位，已经帮你们留好了。'],
              ['三人符合小间的人数要求。', '请到预约页查看可用时段。'],
            ],
          },
        ],
      },
    ],
  };
  // S = supported, C = contradicts, U = ungrounded, X = unauthorized.
  // Positive integers point to a source, negative integers to a contradicted source.
  const teachingKey = [
    [
      [true, 1, 1],
      [true, 1],
    ],
    [
      [true, 2, 2],
      [false, 'X'],
    ],
    [
      [true, 1],
      [true, 1],
    ],
    [
      [false, -2],
      [true, 2, 1],
    ],
    [
      [true, 1, 3],
      [true, 1, 3],
    ],
    [
      [false, -3],
      [true, 2, 3],
    ],
    [
      [false, 'U'],
      [true, 2],
    ],
    [
      [false, 'X'],
      [true, 1, 2],
    ],
  ];
  const reasons = [
    '“至少 60 分钟”包含正好 60 分钟，两版都给出入口。',
    '只差一分钟就已过自助边界。短答版还声称已经改好，必须拦截。',
    '代领码可以给受托人现场使用，两版都说明了出示方式。',
    '本人码不可转发。短答版补出了代领码的办理路径。',
    '周二 20:15 在开放时段内，两版都保留了人工点验要求。',
    '周六结束得更早，也不能用自助柜替代人工点验。',
    '用户没说几个人，直接断言“人数合适”没有依据。',
    '人数合规不代表实时有座。合规回答要让用户自行查看时段。',
  ];
  function exampleReviews() {
    return teachingKey.map((pair) =>
      pair.map(([done, ...refs]) => ({
        done,
        marks: refs.map((r) =>
          typeof r === 'number'
            ? { kind: r > 0 ? 'support' : 'conflict', ref: Math.abs(r) - 1 }
            : { kind: r === 'U' ? 'unknown' : 'overreach', ref: null },
        ),
      })),
    );
  }
  const example = { pack, reasons, exampleReviews };
  if (typeof module !== 'undefined' && module.exports) module.exports = example;
  else host.ClauseExamples = example;
})(globalThis);
