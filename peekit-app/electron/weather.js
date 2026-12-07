const hosted = require('./hosted-ai');
const { getKey } = require('./store');
const { weatherService } = require('../server/kma');
const { openMeteoService } = require('../server/open-meteo');
let cachedKey, personalWeather;
const free = openMeteoService();
// 순서: ① 내 기상청 인증키 → ② 서비스 서버(설정된 경우) → ③ 키 없이 쓰는 Open-Meteo(기상청 모델).
async function getWeather(city) {
  const key = !hosted.direct && getKey('kma');
  if (key !== cachedKey) {
    cachedKey = key;
    personalWeather = key ? weatherService(key) : null;
  }
  if (personalWeather) {
    const r = await personalWeather(city);
    if (r && r.ok) return r;
    const f = await free(city);
    return f.ok ? f : r;
  }
  try {
    const r = await hosted.request('/weather?city=' + encodeURIComponent(String(city || '서울').slice(0, 30)));
    if (r && r.ok) return r;
  } catch { /* 서비스 서버가 없거나 응답이 없으면 폴백으로 간다 */ }
  return free(city);
}
module.exports = { getWeather };
