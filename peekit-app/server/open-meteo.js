// 인증키가 없을 때 쓰는 날씨 폴백. Open-Meteo는 키 없이 쓸 수 있고, 한국은 기상청(KMA) 모델 자료를 우선 쓴다.
// 반환 모양은 server/kma.js의 weatherService와 같다: { ok, place, source, now:{temp,code}, today, tomorrow }
const coords = new Map(Object.entries({
  서울:[37.5665,126.978], 부산:[35.1796,129.0756], 대구:[35.8714,128.6014], 인천:[37.4563,126.7052], 광주:[35.1595,126.8526],
  대전:[36.3504,127.3845], 울산:[35.5384,129.3114], 세종:[36.48,127.289], 수원:[37.2636,127.0286], 성남:[37.42,127.1267],
  고양:[37.6584,126.832], 용인:[37.2411,127.1776], 부천:[37.5034,126.766], 안양:[37.3943,126.9568], 안산:[37.3219,126.8309],
  화성:[37.1996,126.8312], 평택:[36.9921,127.1129], 파주:[37.76,126.7802], 강릉:[37.7519,128.8761], 춘천:[37.8813,127.7298],
  원주:[37.3422,127.9202], 청주:[36.6424,127.489], 충주:[36.991,127.9259], 천안:[36.8151,127.1139], 전주:[35.8242,127.148],
  목포:[34.8118,126.3922], 여수:[34.7604,127.6622], 순천:[34.9506,127.4872], 경주:[35.8562,129.2247], 포항:[36.019,129.3435],
  창원:[35.2281,128.6811], 김해:[35.2285,128.8894], 진주:[35.1801,128.1076], 제주:[33.4996,126.5312], 서귀포:[33.2541,126.56],
}));
const round = (v) => (Number.isFinite(Number(v)) ? Math.round(Number(v) * 10) / 10 : null);

function normalizePlace(city) {
  return String(city || '서울').trim().replace(/(?:특별자치시|특별자치도|특별시|광역시|시)$/, '') || '서울';
}
/** Open-Meteo 응답 → 앱이 쓰는 날씨 모양. 필요한 값이 없으면 Error. */
function parseOpenMeteo(data, place) {
  const cur = data?.current, d = data?.daily;
  const temp = Number(cur?.temperature_2m);
  if (!Number.isFinite(temp) || !Array.isArray(d?.time) || d.time.length < 2) throw Error('bad shape');
  const day = (i) => {
    const min = Number(d.temperature_2m_min?.[i]), max = Number(d.temperature_2m_max?.[i]);
    if (!Number.isFinite(min) || !Number.isFinite(max)) throw Error('bad day');
    const pop = d.precipitation_probability_max?.[i];
    return { min, max, pop: Number.isFinite(Number(pop)) && pop !== null ? Math.round(Number(pop)) : null, code: Number(d.weather_code?.[i] ?? 0) };
  };
  return { ok: true, place, source: 'Open-Meteo(기상청 모델)', now: { temp, code: Number(cur.weather_code ?? 0) }, today: day(0), tomorrow: day(1) };
}
function openMeteoService(provider = fetch) {
  const cache = new Map();
  async function load(place, [lat, lon], model) {
    const url = new URL('https://api.open-meteo.com/v1/forecast');
    const q = { latitude: lat, longitude: lon, current: 'temperature_2m,weather_code',
      daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max', timezone: 'Asia/Seoul', forecast_days: 2 };
    if (model) q.models = model;
    url.search = new URLSearchParams(Object.entries(q).map(([k, v]) => [k, String(v)]));
    const res = await provider(url, { signal: AbortSignal.timeout(10000), redirect: 'error' });
    if (!res.ok) throw Error('http ' + res.status);
    return parseOpenMeteo(await res.json(), place);
  }
  return async (city) => {
    const place = normalizePlace(city);
    const at = coords.get(place);
    if (!at) return { ok: false, error: '지원 지역: ' + [...coords.keys()].join(', ') };
    const hit = cache.get(place);
    if (hit && hit.until > Date.now()) return hit.value;
    let value;
    try { value = await load(place, at, 'kma_seamless'); }
    catch { try { value = await load(place, at, ''); } catch { value = { ok: false, error: '날씨를 가져오지 못했어요. 인터넷 연결을 확인하고 잠시 뒤에 다시 물어봐 주세요.' }; } }
    cache.set(place, { until: Date.now() + (value.ok ? 600000 : 30000), value });
    return value;
  };
}
module.exports = { openMeteoService, parseOpenMeteo, normalizePlace, coords };
