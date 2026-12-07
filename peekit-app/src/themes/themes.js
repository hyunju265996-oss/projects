/* 테마 모음 — 팀원마다 자기 테마를 src/themes/<이름>/ 폴더에 만들어 여기에 등록한다.
 * 테마 하나 = 색·글꼴(theme.css) + 메모지 색 목록 + AI 비서 캐릭터 + 데스크톱 펫(species) 을 한 묶음으로.
 * 자세한 방법은 hk06-docs/docs/THEMES.md 참고. */
(function (root) {
  'use strict';
  const list = [];
  // Sample the finished portrait so transparent cutout margins do not tint the theme.
  async function paletteFromPortrait(source) {
    const image = await root.Cutout.loadImage(source);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 40;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(image, 0, 0, 40, 40);
    const { data } = ctx.getImageData(0, 0, 40, 40);
    const bins = new Map();
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 160) continue;
      const rgb = [data[i], data[i+1], data[i+2]];
      const key = rgb.map(v => v >> 5).join('-');
      const bin = bins.get(key) || { n:0, sum:[0,0,0] };
      bin.n++;
      rgb.forEach((v,j) => { bin.sum[j] += v; });
      bins.set(key, bin);
    }
    const samples = Array.from(bins.values(), ({ n, sum }) => {
      const rgb = sum.map(v => Math.round(v/n));
      const spread = Math.max(...rgb) - Math.min(...rgb);
      return { rgb, score:n * (spread > 30 ? 3 : 1) };
    }).sort((a,b) => b.score - a.score);
    const main = samples[0]?.rgb || [118,141,130];
    const second = samples.find(s => Math.hypot(...s.rgb.map((v,i) => v-main[i])) > 85)?.rgb || main;
    const mix = (a,b,part) => a.map((v,i) => Math.round(v*(1-part)+b[i]*part));
    const hex = rgb => '#' + rgb.map(v => v.toString(16).padStart(2,'0')).join('');
    const ink = hex(mix(main,[31,34,35],0.84));
    const tint = (rgb,amount) => hex(mix(rgb,[255,255,255],amount));
    const shades = [main,second,mix(main,second,0.5),mix(second,[100,100,100],0.3)];
    const noteColors = shades.map((rgb,i) => ({ id:'portrait-'+i, name:['대표색','보조색','중간색','차분한 색'][i],
      bg:tint(rgb,0.83-i*0.025), tab:tint(rgb,0.55-i*0.045), tape:tint(rgb,0.55-i*0.045), ink }));
    return { id:'portrait', character:'custom', noteColors, sectionColors:noteColors.map(c => ({bg:c.tab,ink})),
      tokens:{ ink, muted:hex(mix(main,[62,65,65],0.8)), paper:tint(main,0.9), surface:tint(second,0.97),
        line:tint(main,0.65), sage:tint(main,0.38), action:hex(mix(main,[25,29,30],0.63)), 'sage-light':tint(main,0.84) } };
  }
  const MemoThemes = {
    paletteFromPortrait,
    /**
     * @param {object} t
     * @param {string} t.id          고유 이름 (영문). <html data-theme-pack="id"> 로 CSS가 적용된다
     * @param {string} t.name        화면에 보일 이름
     * @param {string} [t.author]    만든 사람
     * @param {string[]} [t.preview] 설정 화면 미리보기 색 3~5개
     * @param {{id:string,name:string,bg:string,tab?:string,ink?:string,tape?:string}[]} [t.noteColors] 메모지 색 (없으면 기본 노란 메모지)
     * @param {string[]} [t.paperShapes] 메모지 모양 이름 목록 (theme.css 의 [data-paper] 와 짝)
     * @param {string} [t.character] 이 테마의 AI 비서 캐릭터 id (characters.js 의 CHARS)
     * @param {string} [t.petSpecies] 데스크톱 펫 species id (pet/assets/species/<id>)
     */
    register(t) {
      if (!t || !t.id || list.some((x) => x.id === t.id)) return;
      list.push(t);
    },
    list: () => list.slice(),
    get: (id) => list.find((x) => x.id === id) || list[0],
  };
  // 기본 테마: 세이지 그린 디자인과 기본 캐릭터
  MemoThemes.register({ id: 'default', name: '기본 (세이지)', author: '팀 공통', preview: ['#ddebe1', '#f8eaa5', '#f0c9c4', '#cfdfdc', '#4a644c'], character: root.Chars.defaultId, petSpecies: root.Chars.defaultId });
  root.MemoThemes = MemoThemes;
})(typeof self !== 'undefined' ? self : this);
