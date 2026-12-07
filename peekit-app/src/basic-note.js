(() => {
  'use strict';

  const FORMATS = [
    ['bold', '굵게', 'B'], ['italic', '기울임', 'I'], ['underline', '밑줄', 'U'],
    ['strikeThrough', '취소선', 'ab'],
    ['insertUnorderedList', '목록',
      '<svg width="17" height="17" viewBox="0 0 20 20" aria-hidden="true"><path d="M7 5h10M7 10h10M7 15h10" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><circle cx="3" cy="5" r="1.2" fill="currentColor"/><circle cx="3" cy="10" r="1.2" fill="currentColor"/><circle cx="3" cy="15" r="1.2" fill="currentColor"/></svg>'],
    // 체크박스(할 일 목록): 목록 항목에 data-check 표시를 달아 만든다.
    ['checklist', '체크박스',
      '<svg width="17" height="17" viewBox="0 0 20 20" aria-hidden="true"><rect x="2.5" y="3" width="5.5" height="5.5" rx="1.2" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M3.8 11.7l1.5 1.5 2.4-3" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M11 5.8h7M11 12h7" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>'],
  ];
  const CHECK_AREA = 28; // 항목 왼쪽 이 폭(px) 안을 누르면 체크가 켜지고 꺼진다.
  const TAGS = new Set(['B', 'STRONG', 'I', 'EM', 'U', 'S', 'STRIKE', 'UL', 'LI', 'BR', 'DIV', 'P']);

  function cleanHtml(html) {
    const template = document.createElement('template');
    template.innerHTML = html;
    for (const element of [...template.content.querySelectorAll('*')].reverse()) {
      if (element.tagName === 'IMG' && /^\d+$/.test(element.dataset.photo ?? '')) {
        const marker = document.createElement('img');
        marker.dataset.photo = element.dataset.photo;
        element.replaceWith(marker);
        continue;
      }
      if (!TAGS.has(element.tagName)) {
        element.replaceWith(...element.childNodes);
        continue;
      }
      for (const attr of [...element.attributes]) {
        const keep = (element.tagName === 'LI' && attr.name === 'data-check' && /^[01]$/.test(attr.value)) ||
          (element.tagName === 'UL' && attr.name === 'data-checklist' && attr.value === '1');
        if (!keep) element.removeAttribute(attr.name);
      }
    }
    return template.innerHTML;
  }
  /** 체크박스 항목을 [{text, done}] 로 뽑는다 (메모 질문·AI 정리에서 쓴다). */
  function checkItems(root) {
    return [...root.querySelectorAll('li[data-check]')]
      .map((li) => ({ text: (li.textContent || '').trim(), done: li.getAttribute('data-check') === '1' }))
      .filter((item) => item.text);
  }

  function editor(note, h, { onChange, onBlur, onImages, onView }) {
    let savedRange;
    const photos = () => [...el.querySelectorAll('img[data-photo]')];
    function selectionRange() {
      const selection = document.getSelection();
      const range = selection.rangeCount && selection.getRangeAt(0);
      return range && el.contains(range.commonAncestorContainer) ? range.cloneRange() : null;
    }
    function insertionRange() {
      const range = selectionRange() || savedRange?.cloneRange();
      if (range && el.contains(range.commonAncestorContainer)) return range;
      const end = document.createRange();
      end.selectNodeContents(el);
      end.collapse(false);
      return end;
    }
    function photoElement(src) {
      return h('img', { src, 'data-photo': '', alt: '첨부 사진', tabindex: '0', draggable: 'false' });
    }
    const sync = (event) => {
      const previous = { text: note.text, basicText: note.basicText, basicHtml: note.basicHtml, photos: note.photos };
      note.photos = photos().map((img, i) => {
        img.dataset.photo = String(i);
        return img.getAttribute('src');
      });
      note.text = el.innerText.trimEnd();
      const copy = el.cloneNode(true);
      copy.querySelectorAll('img').forEach(img => img.removeAttribute('src'));
      note.basicHtml = cleanHtml(copy.innerHTML);
      note.basicText = note.text;
      note.checks = checkItems(el);
      el.classList.toggle('is-empty', !note.text.trim() && !note.photos.length);
      onChange(event, previous);
    };
    const el = h('div', {
      class: 'body basic-editor',
      role: 'textbox',
      contenteditable: 'true',
      'aria-multiline': 'true',
      'aria-label': '메모 내용',
      'data-placeholder': '메모를 작성하세요…',
      oninput: (event) => {
        // 체크된 항목에서 Enter를 치면 새 항목은 체크 안 된 상태로 시작한다.
        if (event.inputType === 'insertParagraph') {
          const node = document.getSelection().anchorNode;
          const li = (node?.nodeType === 1 ? node : node?.parentElement)?.closest?.('li[data-check]');
          if (li && el.contains(li)) li.setAttribute('data-check', '0');
        }
        sync(event);
      },
      onblur: () => { savedRange = selectionRange() || savedRange; onBlur(); },
      onkeyup: () => { savedRange = selectionRange(); },
      onpointerup: () => { savedRange = selectionRange(); },
      onkeydown: e => {
        if (e.target.matches('img[data-photo]') && ['Enter',' '].includes(e.key)) {
          e.preventDefault(); onView(photos().indexOf(e.target));
        }
      },
      onclick: e => {
        if (e.target.matches('img[data-photo]')) { onView(photos().indexOf(e.target)); return; }
        const li = e.target.closest?.('li[data-check]');
        if (li && el.contains(li) && e.clientX - li.getBoundingClientRect().left < CHECK_AREA) {
          li.setAttribute('data-check', li.getAttribute('data-check') === '1' ? '0' : '1');
          sync();
        }
      },
      ondrop: e => {
        if (e.dataTransfer.files.length) return;
        e.preventDefault();
        const text = e.dataTransfer.getData('text/plain');
        if (!text) return;
        const range = document.caretRangeFromPoint(e.clientX, e.clientY); // @pet-tip memo:drag-text 다른 곳에서 선택한 글을 메모 본문의 원하는 위치로 끌어다 놓아
        if (range && el.contains(range.commonAncestorContainer)) {
          const selection = document.getSelection();
          selection.removeAllRanges();
          selection.addRange(range);
        }
        document.execCommand('insertText', false, text);
      },
      onpaste: (e) => { // @pet-tip memo:paste-image 복사한 사진이나 캡처를 붙이려면 메모 본문에 커서를 두고 붙여넣어
        const images = [...(e.clipboardData?.files ?? [])];
        e.preventDefault();
        if (!onImages(images)) {
          const text = e.clipboardData.getData('text/plain');
          if (text.trim() && !note.text.trim() && !note.photos.length && !note.title && !note.keyword) note.fromCopiedText = true;
          document.execCommand('insertText', false, text);
        }
      },
    });
    if (note.basicText === note.text && typeof note.basicHtml === 'string') {
      el.innerHTML = cleanHtml(note.basicHtml);
    } else {
      el.textContent = note.text;
    }
    const shown = new Set();
    for (const marker of photos()) {
      const index = Number(marker.dataset.photo);
      if (!shown.has(index) && /^data:image\//.test(note.photos[index])) {
        marker.replaceWith(photoElement(note.photos[index]));
        shown.add(index);
      } else marker.remove();
    }
    note.photos.forEach((src, index) => {
      if (!shown.has(index) && /^data:image\//.test(src)) el.append(photoElement(src));
    });
    el.classList.toggle('is-empty', !note.text.trim() && !note.photos.length);
    function insertPhotos(sources, range) {
      if (!el.contains(range.commonAncestorContainer)) range = insertionRange();
      range.collapse(false);
      el.focus();
      const selection = document.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      const markup = sources.map(src => photoElement(src).outerHTML).join('');
      document.execCommand('insertHTML', false, markup);
      savedRange = selectionRange();
      sync();
    }
    /** 선택한 줄을 체크박스 목록으로 바꾸고, 이미 체크박스면 일반 줄로 되돌린다. */
    function toggleChecklist() {
      const here = () => {
        const node = document.getSelection().anchorNode;
        return (node?.nodeType === 1 ? node : node?.parentElement)?.closest?.('li');
      };
      let li = here();
      if (li && el.contains(li) && li.hasAttribute('data-check')) {
        const list = li.parentElement;
        list.removeAttribute('data-checklist');
        list.querySelectorAll('li').forEach((item) => item.removeAttribute('data-check'));
        return;
      }
      if (!li || !el.contains(li)) {
        document.execCommand('insertUnorderedList');
        li = here();
      }
      const list = li?.closest('ul');
      if (!list || !el.contains(list)) return;
      list.setAttribute('data-checklist', '1');
      list.querySelectorAll('li').forEach((item) => { if (!item.hasAttribute('data-check')) item.setAttribute('data-check', '0'); });
      // 목록으로 바꾸면 커서가 줄 맨 앞으로 튀므로, 쓰던 줄의 끝으로 되돌린다.
      const caret = document.createRange();
      caret.selectNodeContents(li);
      caret.collapse(false);
      const selection = document.getSelection();
      selection.removeAllRanges();
      selection.addRange(caret);
    }
    const toolbar = h('div', { class: 'basic-format', role: 'group', 'aria-label': '메모 서식' });
    const toggle = h('button', { class: 'basic-format-toggle', type: 'button', 'aria-label': '서식 도구',
      'aria-expanded': 'false', onmousedown: (e) => e.preventDefault(), onclick: () => {
        const expanded = toolbar.toggleAttribute('data-expanded');
        toggle.setAttribute('aria-expanded', String(expanded));
      } }, 'Aa');
    toolbar.append(toggle, ...
      FORMATS.map(([command, label, icon]) => h('button', {
        type: 'button',
        'data-format': true,
        class: 'basic-format-' + command,
        'aria-label': label,
        title: label,
        html: icon,
        onmousedown: (e) => e.preventDefault(),
        onclick: () => {
          el.focus();
          if (command === 'checklist') toggleChecklist();
          else document.execCommand(command);
          sync();
        },
      })));
    function appendPhotos(sources) {
      el.append(...sources.map(photoElement));
      sync();
    }
    return { el, toolbar, insertionRange, insertPhotos, appendPhotos };
  }

  window.BasicNote = { editor };
})();
