// 바구니·나침반 공용: 새로고침 위치, 주소창 정리, 문의 접수, 동의 '더보기', 바로가기 숨김.
// 페이지마다 다른 값은 문의 폼의 data-type(shop/place)뿐. firebase-config.js 다음에 불러올 것
(() => {
  const $ = id => document.getElementById(id);

  // GA4: 방문 자동 집계 + 전환 2개(문의 접수 generate_lead, 카톡 클릭 kakao_click). page = shop/place
  const GA_ID = 'G-01T4L4ZGVV'; // GA4 측정 ID(G-XXXX). 비어 있으면 GA를 아예 안 불러옴
  const page = location.pathname.split('/').filter(Boolean)[0] || 'home';
  window.dataLayer = window.dataLayer || [];
  window.gtag = function () { dataLayer.push(arguments); };
  if (GA_ID) {
    document.head.appendChild(Object.assign(document.createElement('script'), { async: true, src: 'https://www.googletagmanager.com/gtag/js?id=' + GA_ID }));
    gtag('js', new Date()); gtag('config', GA_ID);
  }
  document.addEventListener('click', e => { if (e.target.closest('a[href*="pf.kakao.com"]')) gtag('event', 'kakao_click', { page }); });

  // 새로고침하면 항상 맨 위에서 시작(브라우저가 이전 스크롤 위치를 되살리지 않게)
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

  // 주소창 정리: /index.html → 폴더 주소, # 표시 지우기(남으면 새로고침마다 그 위치로 감).
  // 파일로 열면 replaceState가 막힐 수 있어 try
  const setUrl = url => { try { history.replaceState(null, '', url); } catch {} };
  if (location.pathname.endsWith('/index.html')) setUrl(location.pathname.slice(0, -10) + location.search + location.hash);
  if (location.hash) {
    const t = $(location.hash.slice(1));
    setUrl(location.pathname + location.search);
    if (t) setTimeout(() => t.scrollIntoView(), 0);
  }
  // 페이지 안 이동은 #을 남기지 않고 스크롤만
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href^="#"]'); if (!a) return;
    const id = a.getAttribute('href').slice(1);
    e.preventDefault();
    if (!id || id === 'top') window.scrollTo({ top: 0, behavior: 'smooth' });
    else $(id)?.scrollIntoView({ behavior: 'smooth' });
  });

  // 아래 고정 버튼(모바일)·오른쪽 아래 바로가기(데스크톱): 문의 칸이 보이면 숨김
  if ($('contact')) new IntersectionObserver(es => ['dock', 'fab'].forEach(id => $(id)?.classList.toggle('hide', es[0].isIntersecting)), { threshold: .1 }).observe($('contact'));

  // 문의 접수 → Hi_Key_Bot /inquiry(Turnstile 캡차 확인 후 RTDB inquiry/에 저장 + 텔레그램 알림). admin이 실시간으로 봄
  const inq = $('inq'); if (!inq) return;
  const msg = $('inqMsg'), btn = inq.querySelector('button[type=submit]');
  const TS_KEY = '0x4AAAAAAGlg3As5dlYNsoph';   // Cloudflare Turnstile 사이트 키(공개값), 비밀 키는 봇 env TURNSTILE_SECRET
  btn.insertAdjacentHTML('beforebegin', `<div class="cf-turnstile" data-sitekey="${TS_KEY}" data-language="ko" data-appearance="interaction-only" style="display:flex;justify-content:center"></div>`);
  document.head.append(Object.assign(document.createElement('script'), { src: 'https://challenges.cloudflare.com/turnstile/v0/api.js', async: true }));
  inq.querySelectorAll('.more-btn').forEach(b => b.onclick = () => {
    const doc = b.parentElement.nextElementSibling, open = doc.hidden;
    doc.hidden = !open; b.textContent = open ? '접기' : '더보기'; b.setAttribute('aria-expanded', open);
  });
  const say = (t, ok) => { msg.textContent = t; msg.className = 'msg ' + (ok ? 'ok' : 'err'); };
  // 봇 의심 판정용 — 버리지 않고 '봇 의심' 상태로 저장(admin에서 따로 봄)
  const opened = Date.now(); let touched = false;
  ['pointerdown', 'keydown', 'touchstart'].forEach(t => inq.addEventListener(t, e => { if (e.isTrusted) touched = true; }, { capture: true, passive: true }));
  inq.onsubmit = async e => {
    e.preventDefault();
    const f = new FormData(inq);
    const name = f.get('name').trim(), phone = f.get('phone').trim(), message = f.get('message').trim();
    const bot = [f.get('website') && '숨은 칸 입력', Date.now() - opened < 3000 && '3초 안에 제출', !touched && '사람 입력 없음'].filter(Boolean).join(', ');
    if (!name) return say('이름을 입력해 주세요.');
    if (!/^[0-9+\-() ]{9,20}$/.test(phone) || phone.replace(/\D/g, '').length < 9) return say('연락처를 확인해 주세요.');
    if (!message) return say('문의 내용을 입력해 주세요.');
    if (!f.get('agree')) return say('(필수) 개인정보 수집·이용에 동의해 주세요.');
    const token = f.get('cf-turnstile-response');
    if (!token) return say('자동 입력 방지 확인이 끝난 뒤 눌러 주세요.');
    btn.disabled = true;   // 전송 중 두 번 눌러 중복 접수되지 않게
    try {
      // 봇 의심이면 저장만 하고 텔레그램 알림은 안 감(서버가 판단)
      const res = await fetch('https://naver-keyword-bot-938928195180.asia-northeast3.run.app/inquiry', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: inq.dataset.type, name, phone, message, ad: !!f.get('ad'), bot, token }),
      });
      if (res.status === 403) return say('자동 입력 방지 확인에 실패했습니다. 다시 눌러 주세요.');
      if (!res.ok) throw new Error(res.status);
      gtag('event', 'generate_lead', { page });
      inq.reset(); say('문의가 접수되었습니다. 빠르게 연락드리겠습니다.', true);
    } catch (err) {
      console.error('문의 저장 실패', err);
      say('접수에 실패했습니다. 잠시 후 다시 시도하거나 카카오톡으로 문의해 주세요.');
    } finally { btn.disabled = false; window.turnstile?.reset(); }   // 토큰은 한 번만 쓸 수 있음
  };
})();
