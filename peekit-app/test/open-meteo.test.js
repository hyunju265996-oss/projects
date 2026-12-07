const test = require('node:test');
const assert = require('node:assert/strict');
const { openMeteoService, parseOpenMeteo } = require('../server/open-meteo');

const sample = {
  current: { temperature_2m: 3.4, weather_code: 3 },
  daily: {
    time: ['2026-12-07', '2026-12-08'], weather_code: [3, 61],
    temperature_2m_max: [6.1, 8], temperature_2m_min: [-1.2, 2], precipitation_probability_max: [20, 80],
  },
};
const reply = (body, ok = true) => async () => ({ ok, status: ok ? 200 : 500, json: async () => body });

test('Open-Meteo 응답을 앱이 쓰는 날씨 모양으로 바꾼다', () => {
  const r = parseOpenMeteo(sample, '서울');
  assert.equal(r.ok, true);
  assert.equal(r.place, '서울');
  assert.deepEqual(r.now, { temp: 3.4, code: 3 });
  assert.deepEqual(r.today, { min: -1.2, max: 6.1, pop: 20, code: 3 });
  assert.deepEqual(r.tomorrow, { min: 2, max: 8, pop: 80, code: 61 });
});
test('강수확률이 없으면 pop은 null이다', () => {
  const body = structuredClone(sample);
  delete body.daily.precipitation_probability_max;
  assert.equal(parseOpenMeteo(body, '부산').today.pop, null);
});
test('필요한 값이 없으면 오류를 던진다', () => {
  assert.throws(() => parseOpenMeteo({ current: {}, daily: {} }, '서울'));
});
test('기상청 모델을 먼저 요청하고 도시 접미사를 정리한다', async () => {
  const urls = [];
  const get = openMeteoService(async (url) => { urls.push(String(url)); return reply(sample)(); });
  const r = await get('서울특별시');
  assert.equal(r.ok, true);
  assert.equal(r.place, '서울');
  assert.match(urls[0], /models=kma_seamless/);
  assert.match(urls[0], /timezone=Asia%2FSeoul/);
});
test('기상청 모델이 실패하면 기본 모델로 다시 시도한다', async () => {
  let calls = 0;
  const get = openMeteoService(async (url) => { calls++; return String(url).includes('kma_seamless') ? reply({}, false)() : reply(sample)(); });
  const r = await get('제주');
  assert.equal(r.ok, true);
  assert.equal(calls, 2);
});
test('지원하지 않는 지역은 안내 문구를 돌려준다', async () => {
  const r = await openMeteoService(async () => assert.fail('요청하면 안 돼요'))('없는도시');
  assert.equal(r.ok, false);
  assert.match(r.error, /지원 지역/);
});
test('같은 도시는 잠시 동안 다시 요청하지 않는다', async () => {
  let calls = 0;
  const get = openMeteoService(async () => { calls++; return reply(sample)(); });
  await get('대전'); await get('대전');
  assert.equal(calls, 1);
});
