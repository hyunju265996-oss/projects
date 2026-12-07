/* 챗에게 물어보기: 내 메모에서 답을 찾는다.
 * 네트워크 없이 메모(제목·본문·체크박스·일정)만 보고 답하므로, 메모에 없는 내용은 지어내지 않고 "찾지 못했어요"라고 말한다.
 * 답에는 항상 근거가 된 메모를 함께 돌려줘서 눌러 열어 볼 수 있다. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MemoQA = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const DAY = 86400000;
  const WEEK = ['일', '월', '화', '수', '목', '금', '토'];
  // 질문의 뼈대일 뿐 메모 내용을 가리키지 않는 말
  const STOP = new Set(['오늘', '내일', '모레', '어제', '이번', '다음', '이번주', '다음주', '알려줘', '알려', '말해줘', '보여줘', '찾아줘', '줘', '뭐야', '뭐였지', '뭐지',
    '뭐', '어디야', '어디', '어디에', '어디였지', '언제', '언제까지', '까지', '부터', '있어', '있나', '있지', '있었지', '해야해', '해야', '야해', '나한테', '내가', '내', '나',
    '메모', '메모에', '중에', '좀', '한번', '다시', '그거', '그게', '이거', '저거', '무슨', '몇', '시간', '날짜', '며칠', '장소', '곳', '예정', '일정', '마감',
    '기한', '무엇', '누구', '얼마', '알려주세요', '해줘', '해', '좀만', '있는', '있던', '된', '한', '할', '해야지', '적어', '적은', '써', '쓴', '우리', '저', '제',
    '체크', '체크박스', '체크한', '체크안', '체크하지', '할일', '남은', '안한', '못한', '아직']);
  const PARTICLE = /(?:은|는|이|가|을|를|에|의|도|로|으로|와|과|에서|에게|한테|만|이나|나|이랑|랑|이야|야|인가|인지|였지|이었지)$/;
  const PLACE_RE = /(장소|위치|주소|예약|식당|카페|병원|호텔|숙소|극장|공항|터미널|\b[가-힣A-Za-z0-9]+(?:역|점|관|센터|빌딩|타워|공원|학교|회사|사무실)\b|@|에서\s|으로\s*가)/;
  const DATE_RE = /(\d{1,2}\s*월|\d{1,2}\s*일|\d{1,2}\s*[:시]\s*\d{0,2}|오전|오후|저녁|아침|내일|모레|오늘|이번\s*주|다음\s*주|월요일|화요일|수요일|목요일|금요일|토요일|일요일|까지|마감|\d{4}[-./]\d{1,2}[-./]\d{1,2})/;
  const TODO_RE = /(할\s*일|체크|남은\s*일|안\s*한|못\s*한|해야\s*할)/;
  const BLOCK_RE = /(알람|메모해|적어\s*줘|맞춰|등록|추가해|만들어)/;

  const startOfDay = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const two = (n) => String(n).padStart(2, '0');
  function dayLabel(t) { const d = new Date(t); return `${d.getMonth() + 1}월 ${d.getDate()}일(${WEEK[d.getDay()]})`; }
  function clock(t) {
    const d = new Date(t), h = d.getHours(), m = d.getMinutes();
    return `${h < 12 ? '오전' : '오후'} ${h % 12 || 12}:${two(m)}`;
  }
  const whenLabel = (e) => `${dayLabel(e.at)} ${e.allDay ? '종일' : clock(e.at)}`;

  /** 날씨·메모 만들기 요청이 아니라, 메모에 대한 질문처럼 보이는지 */
  function isMemoQuestion(text) {
    const t = String(text || '').trim();
    if (!t || BLOCK_RE.test(t)) return false;
    if (/(날씨|기온|우산|미세먼지)/.test(t)) return false;
    return /[?？]\s*$/.test(t) || /(어디|언제|며칠|몇\s*시|뭐였|뭐야|뭐지|무엇|누구|얼마|무슨|있어\s*\?*$|있나|맞아|알려\s*줘|말해\s*줘|찾아\s*줘|보여\s*줘)/.test(t);
  }

  /** "오늘", "내일", "12월 25일", "금요일", "이번 주" 같은 기간을 {from,to,label} 로 */
  function parseScope(q, now) {
    const today = startOfDay(now);
    const one = (t, label) => ({ from: t, to: t + DAY - 1, label });
    if (/모레/.test(q)) return one(today + 2 * DAY, '모레');
    if (/내일/.test(q)) return one(today + DAY, '내일');
    if (/어제/.test(q)) return one(today - DAY, '어제');
    if (/오늘/.test(q)) return one(today, '오늘');
    const md = q.match(/(\d{1,2})\s*월\s*(\d{1,2})\s*일/);
    if (md) {
      const base = new Date(now);
      let d = new Date(base.getFullYear(), Number(md[1]) - 1, Number(md[2]));
      if (d.getTime() < today - 183 * DAY) d = new Date(base.getFullYear() + 1, Number(md[1]) - 1, Number(md[2]));
      return one(d.getTime(), `${md[1]}월 ${md[2]}일`);
    }
    const wd = q.match(/(일|월|화|수|목|금|토)요일/);
    if (wd) {
      const today0 = new Date(today).getDay();
      const diff = (WEEK.indexOf(wd[1]) - today0 + 7) % 7 + (/다음\s*주/.test(q) ? 7 : 0);
      return one(today + diff * DAY, `${wd[1]}요일`);
    }
    if (/다음\s*주/.test(q)) {
      const toMonday = (8 - new Date(today).getDay()) % 7 || 7;
      return { from: today + toMonday * DAY, to: today + (toMonday + 7) * DAY - 1, label: '다음 주' };
    }
    if (/이번\s*주/.test(q)) {
      const toSunday = (7 - new Date(today).getDay()) % 7;
      return { from: today, to: today + (toSunday + 1) * DAY - 1, label: '이번 주' };
    }
    return null;
  }

  /** 질문에서 메모 내용을 가리키는 낱말만 뽑는다. */
  function contentTokens(q) {
    const out = [];
    for (let raw of String(q).replace(/[?？!.,~"'“”‘’()[\]]/g, ' ').split(/\s+/)) {
      if (!raw || /^\d+$/.test(raw)) continue;
      if (/^\d{1,2}(월|일|시)/.test(raw) || /요일$/.test(raw)) continue;
      let t = raw;
      if (t.length > 2 && PARTICLE.test(t)) t = t.replace(PARTICLE, '');
      if (t.length < 2 || STOP.has(t) || STOP.has(raw)) continue;
      out.push(t);
    }
    return [...new Set(out)];
  }
  // 어미가 붙은 말(제출해야해, 예약된)은 앞 두 글자로도 찾는다.
  function stems(t) { return t.length >= 3 ? [t, t.slice(0, 2)] : [t]; }
  function hits(hay, tokens) {
    let n = 0;
    for (const t of tokens) if (stems(t).some((s) => hay.includes(s))) n += t.length >= 3 ? 1.2 : 1;
    return n;
  }
  const hayOf = (n) => [n.title, n.keyword, n.text, ...(n.events || []).map((e) => e.title), ...(n.checks || []).map((c) => c.text)].filter(Boolean).join('\n').toLowerCase();
  const titleOf = (n) => (n.title || n.keyword || String(n.text || '').split('\n')[0] || '메모').trim().slice(0, 30) || '메모';

  function bestLines(note, tokens, regex, limit = 2) {
    const lines = String(note.text || '').split(/\n+/).map((l) => l.trim()).filter(Boolean);
    return lines.map((l) => ({ l, s: hits(l.toLowerCase(), tokens) + (regex && regex.test(l) ? 1 : 0) }))
      .filter((x) => x.s > 0 && (!regex || regex.test(x.l) || hits(x.l.toLowerCase(), tokens) > 0))
      .sort((a, b) => b.s - a.s).slice(0, limit).map((x) => x.l.slice(0, 80));
  }

  /**
   * 질문에 답한다.
   * @param {string} question
   * @param {{id:string,title?:string,keyword?:string,text?:string,checks?:{text:string,done:boolean}[],events?:{title:string,at:number,allDay?:boolean,done?:boolean,deadline?:boolean}[]}[]} notes
   * @param {number} now 현재 시각(ms)
   * @returns {{found:boolean,text:string,sources:{id:string,title:string}[]}}
   */
  function answer(question, notes, now = Date.now()) {
    const q = String(question || '').trim();
    const live = (notes || []).filter((n) => (n.text || '').trim() || (n.title || '').trim() || (n.events || []).length);
    const scope = parseScope(q, now);
    const tokens = contentTokens(q);
    const where = /(어디|장소|곳|위치|주소)/.test(q);
    const whenAsk = /(언제|까지|마감|기한|며칠|몇\s*시|날짜|일정)/.test(q);
    const todo = TODO_RE.test(q);
    const sources = new Map();
    const use = (n) => { if (!sources.has(n.id)) sources.set(n.id, { id: n.id, title: titleOf(n) }); };
    const done = (found, text) => ({ found, text, sources: [...sources.values()].slice(0, 4) });
    if (!live.length) return done(false, '아직 저장된 메모가 없어서 찾아볼 게 없어요.');

    // 1) 할 일(체크박스)
    if (todo) {
      const rows = [];
      for (const n of live) for (const c of n.checks || []) {
        if (!c.done && (!tokens.length || hits((c.text + ' ' + hayOf(n)).toLowerCase(), tokens) > 0)) rows.push({ n, c });
      }
      if (rows.length) {
        rows.slice(0, 8).forEach(({ n }) => use(n));
        return done(true, `아직 체크하지 않은 할 일이 ${rows.length}개 있어요.\n` + rows.slice(0, 8).map(({ n, c }) => `· ${c.text} (${titleOf(n)})`).join('\n'));
      }
      return done(false, '체크하지 않은 할 일을 찾지 못했어요. 메모에서 체크박스 버튼으로 할 일을 만들 수 있어요.');
    }

    const events = [];
    for (const n of live) for (const e of n.events || []) if (!e.done) events.push({ n, e });
    const noteScore = new Map(live.map((n) => [n.id, hits(hayOf(n), tokens)]));
    const matchesTokens = ({ n, e }) => !tokens.length || hits(String(e.title).toLowerCase(), tokens) > 0 || (noteScore.get(n.id) || 0) > 0;

    // 2) 날짜가 정해진 질문 (오늘 예약된 곳, 내일 일정 …) 과 시각을 묻는 질문
    let pool = [];
    let scopeMiss = false;
    if (scope) {
      const inScope = events.filter(({ e }) => e.at >= scope.from && e.at <= scope.to);
      pool = inScope.filter(matchesTokens);
      if (!pool.length && tokens.length && inScope.length) scopeMiss = true;
    } else if (tokens.length && (whenAsk || where)) {
      pool = events.filter(matchesTokens).sort((a, b) => Math.abs(a.e.at - now) - Math.abs(b.e.at - now) || a.e.at - b.e.at);
      const future = pool.filter(({ e }) => e.at >= startOfDay(now));
      if (future.length) pool = future.sort((a, b) => a.e.at - b.e.at);
    }
    // 일정 제목에 질문 낱말이 직접 들어 있으면 그 일정만 보여 준다(같은 메모의 다른 일정은 뺀다).
    if (tokens.length) {
      const direct = pool.filter(({ e }) => hits(String(e.title).toLowerCase(), tokens) > 0);
      if (direct.length) pool = direct;
    }
    if (pool.length) {
      pool = pool.slice(0, 6);
      const rows = pool.map(({ n, e }) => {
        use(n);
        let line = `· ${whenLabel(e)} ${e.title}${e.deadline ? ' (마감)' : ''} — ${titleOf(n)}`;
        if (where) {
          const place = bestLines(n, tokens, PLACE_RE, 1)[0];
          if (place && !line.includes(place)) line += `\n   → ${place}`;
        }
        return line;
      });
      const head = scope ? `${scope.label}${tokens.length ? ' 관련 ' : ' '}일정은 ${pool.length}개예요.` :
        pool.length === 1 ? '메모에서 찾은 일정이에요.' : `메모에서 찾은 일정 ${pool.length}개예요.`;
      return done(true, head + '\n' + rows.join('\n'));
    }

    // 3) 일정은 없지만 본문에 적혀 있는 경우: 해당 줄을 그대로 보여 준다
    const ranked = live.map((n) => ({ n, s: noteScore.get(n.id) || 0 })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s).slice(0, 3);
    if (ranked.length) {
      const regex = where ? PLACE_RE : whenAsk ? DATE_RE : null;
      const rows = [];
      for (const { n } of ranked) {
        const lines = bestLines(n, tokens, regex, 2);
        if (!lines.length) continue;
        use(n);
        rows.push(`‘${titleOf(n)}’ 메모에는 이렇게 적혀 있어요.\n` + lines.map((l) => `· ${l}`).join('\n'));
      }
      if (rows.length) return done(true, (scopeMiss ? `${scope.label}에 맞는 일정은 없지만, ` : '') + rows.join('\n'));
    }

    if (scope) {
      const any = events.filter(({ e }) => e.at >= scope.from && e.at <= scope.to);
      if (any.length) {
        any.slice(0, 5).forEach(({ n }) => use(n));
        return done(false, `‘${tokens.join(' ')}’와 관련된 메모는 찾지 못했어요. ${scope.label} 일정은 이래요.\n` +
          any.slice(0, 5).map(({ n, e }) => `· ${whenLabel(e)} ${e.title} — ${titleOf(n)}`).join('\n'));
      }
      return done(false, `${scope.label}${tokens.length ? ` ‘${tokens.join(' ')}’ 관련` : ''} 일정이나 메모를 찾지 못했어요.`);
    }
    return done(false, tokens.length ? `메모에서 ‘${tokens.join(' ')}’와 관련된 내용을 찾지 못했어요. 다른 낱말로 물어봐 주세요.` : '무엇을 찾을지 조금 더 알려 주세요. 예: “보고서 언제까지 제출해야 해?”');
  }

  return { answer, isMemoQuestion, parseScope, contentTokens };
});
