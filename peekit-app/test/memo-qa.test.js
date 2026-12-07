const test = require('node:test');
const assert = require('node:assert/strict');
const QA = require('../src/memo-qa');

const NOW = new Date(2026, 11, 7, 9, 0).getTime(); // 2026-12-07(월) 09:00
const at = (m, d, h = 0, min = 0) => new Date(2026, m - 1, d, h, min).getTime();
const notes = [
  { id: 'a', title: '저녁 약속', text: '성수역 근처 소담 식당 예약\n7시에 만나기', events: [{ title: '소담 식당 예약', at: at(12, 7, 19) }] },
  { id: 'b', title: '주간 보고서', text: '보고서는 금요일까지 제출\n팀장님께 메일', events: [{ title: '보고서 제출', at: at(12, 11, 18), deadline: true }] },
  { id: 'c', title: '장보기', text: '우유, 계란', checks: [{ text: '우유', done: true }, { text: '계란', done: false }, { text: '빵', done: false }], events: [] },
];

test('메모 질문인지 가려낸다', () => {
  assert.equal(QA.isMemoQuestion('오늘 예약된 곳 어디야?'), true);
  assert.equal(QA.isMemoQuestion('보고서 언제까지 제출해야해?'), true);
  assert.equal(QA.isMemoQuestion('오늘 날씨 알려줘'), false);
  assert.equal(QA.isMemoQuestion('내일 3시에 병원 알람 맞춰줘'), false);
  assert.equal(QA.isMemoQuestion('우유 사기'), false);
});
test('오늘 예약된 곳: 오늘 일정과 장소 줄을 알려준다', () => {
  const r = QA.answer('오늘 예약된 곳 어디야?', notes, NOW);
  assert.equal(r.found, true);
  assert.match(r.text, /소담 식당 예약/);
  assert.match(r.text, /오후 7:00/);
  assert.match(r.text, /성수역/);
  assert.deepEqual(r.sources.map((s) => s.id), ['a']);
});
test('보고서 언제까지: 마감 일정을 알려준다', () => {
  const r = QA.answer('보고서 언제까지 제출해야해?', notes, NOW);
  assert.equal(r.found, true);
  assert.match(r.text, /12월 11일\(금\)/);
  assert.match(r.text, /오후 6:00/);
  assert.match(r.text, /마감/);
  assert.equal(r.sources[0].id, 'b');
});
test('메모에 없는 내용은 지어내지 않고 못 찾았다고 말한다', () => {
  const r = QA.answer('치과 예약은 어디야?', notes.slice(1), NOW);
  assert.equal(r.found, false);
  assert.match(r.text, /찾지 못했어요/);
});
test('오늘 일정이 있어도 낱말이 맞지 않으면 그렇게 말하고 오늘 일정을 보여 준다', () => {
  const r = QA.answer('오늘 병원 어디야?', notes, NOW);
  assert.equal(r.found, false);
  assert.match(r.text, /관련된 메모는 찾지 못했어요/);
  assert.match(r.text, /소담 식당 예약/);
});
test('체크하지 않은 할 일만 알려준다', () => {
  const r = QA.answer('체크 안 한 할 일 뭐야?', notes, NOW);
  assert.equal(r.found, true);
  assert.match(r.text, /계란/);
  assert.match(r.text, /빵/);
  assert.doesNotMatch(r.text, /우유/);
});
test('일정은 없고 본문에만 있으면 그 줄을 보여 준다', () => {
  const r = QA.answer('우유는 어디서 사?', [{ id: 'z', title: '메모', text: '우유는 이마트에서 사기', events: [] }], NOW);
  assert.equal(r.found, true);
  assert.match(r.text, /이마트에서/);
});
test('메모가 하나도 없으면 안내한다', () => {
  const r = QA.answer('보고서 언제까지야?', [], NOW);
  assert.equal(r.found, false);
  assert.match(r.text, /메모가 없어서/);
});
test('기간 말: 오늘·내일·요일·월일', () => {
  const day = (s) => QA.parseScope(s, NOW);
  assert.equal(day('오늘 뭐 있어').from, at(12, 7));
  assert.equal(day('내일').from, at(12, 8));
  assert.equal(day('금요일 일정').from, at(12, 11));
  assert.equal(day('12월 25일 약속').from, at(12, 25));
  assert.equal(day('그냥 질문'), null);
});
test('낱말만 뽑는다', () => {
  assert.deepEqual(QA.contentTokens('보고서는 언제까지 제출해야해?'), ['보고서', '제출해야해']);
});
test('같은 메모에 일정이 둘이어도 질문과 맞는 일정만 보여 준다', () => {
  const one = [{ id: 'm', title: '메모', text: '저녁 예약\n보고서 제출', events: [
    { title: '식당 예약', at: at(12, 7, 19) }, { title: '보고서 제출', at: at(12, 11, 18), deadline: true }] }];
  const r = QA.answer('보고서 언제까지 제출해야해?', one, NOW);
  assert.match(r.text, /보고서 제출/);
  assert.doesNotMatch(r.text, /식당 예약/);
});
