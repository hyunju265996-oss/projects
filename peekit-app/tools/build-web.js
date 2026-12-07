// Netlify 같은 정적 호스팅용 웹 미리보기 만들기
//   node tools/build-web.js   → web/index.html
// build-preview.js 가 만든 한 장짜리 HTML은 문자 인코딩 선언(charset)이 없어서,
// 그대로 올리면 브라우저가 한글을 깨뜨려 읽을 수 있다. 맨 앞에 charset을 붙인다.
// doctype은 일부러 붙이지 않는다: 붙이면 표준 모드로 바뀌어 기존 미리보기와 화면이 조금 달라진다.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const out = path.join(ROOT, 'web', 'index.html');
execFileSync(process.execPath, [path.join(__dirname, 'build-preview.js'), out], { stdio: 'inherit' });

const body = fs.readFileSync(out, 'utf8');
if (!/<meta charset/i.test(body.slice(0, 1024))) {
  fs.writeFileSync(out, '<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n' + body);
}
console.log('웹 배포용 파일을 만들었어요: web/index.html');
