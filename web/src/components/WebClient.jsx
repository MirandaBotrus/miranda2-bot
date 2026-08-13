import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api.js';

const EMOJIS = [
  '😀','😁','😂','🤣','😊','😍','😘','😎',
  '🤔','🙃','😢','😭','😡','👎','😅','🤑',
  '👏','💪','🔥','✨','🎉','❤️','💔','💯',
  '🤝','🤞','🥳','🤯','🤨','😬','😒','🤢',
  '😅','😉','🤗','🤫','🤭','😇','🙌',
  '🤙','💐','🌹','🍀','🎁','⚡','🌟'
];

const PLUGIN_ITEMS = [
  { key: 'antiDelete', label: '🚫 Антиудаление', desc: 'Сохранять удалённые сообщения с пометкой' },
  { key: 'antiDeleteNotify', label: '📨 Уведомление об удалении', desc: 'Присылать тебе в ЛС текст удалённого' },
  { key: 'antiViewOnce', label: '📸 Защита от одноразок', desc: 'Просмотр одноразовых сообщений без ограничений' },
  { key: 'editHistory', label: '✏️ История правки', desc: 'Кнопка «правка» показывает исходный текст изменённого сообщения' },
  { key: 'unread', label: '🙈 Нечиталка', desc: 'Скрыть синие галки и «прослушано»' },
  { key: 'notyping', label: '✍️ Неписалка', desc: 'Не показывать «печатает…» при отправке' },
  { key: 'hideOnline', label: '👻 Скрыть онлайн', desc: 'Не показывать «в сети»' },
  { key: 'hideForwarded', label: '↪ Без «переслано»', desc: 'Убирать пометку пересылки' },
  { key: 'trigger', label: '📢 Триггер всех', desc: 'Любое ТВОЁ сообщение в группе скрыто упоминает всех участников' }
];

const ICONS = {
  chat: <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />,
  users: (<><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></>),
  user: (<><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></>),
  search: (<><circle cx="11" cy="11" r="7" /><path d="M21 21l-4.3-4.3" /></>),
  smile: (<><circle cx="12" cy="12" r="10" /><path d="M8 14s1.5 2 4 2 4-2 4-2" /><line x1="9" y1="9" x2="9.01" y2="9" /><line x1="15" y1="9" x2="15.01" y2="9" /></>),
  clip: <path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" />,
  send: (<><line x1="22" y1="2" x2="11" y2="13" /><polygon points="22 2 15 22 11 13 2 9 22 2" /></>),
  mic: (<><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" /><path d="M19 10v2a7 7 0 0 1-14 0v-2" /><line x1="12" y1="19" x2="12" y2="23" /><line x1="8" y1="23" x2="16" y2="23" /></>),
  moon: <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />,
  sun: (<><circle cx="12" cy="12" r="5" /><line x1="12" y1="1" x2="12" y2="3" /><line x1="12" y1="21" x2="12" y2="23" /><line x1="4.22" y1="4.22" x2="5.64" y2="5.64" /><line x1="18.36" y1="18.36" x2="19.78" y2="19.78" /><line x1="1" y1="12" x2="3" y2="12" /><line x1="21" y1="12" x2="23" y2="12" /><line x1="4.22" y1="19.78" x2="5.64" y2="18.36" /><line x1="18.36" y1="5.64" x2="19.78" y2="4.22" /></>),
  lock: (<><rect x="3" y="11" width="18" height="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></>),
  back: (<><line x1="19" y1="12" x2="5" y2="12" /><polyline points="12 19 5 12 12 5" /></>),
  sliders: (<><line x1="4" y1="21" x2="4" y2="14" /><line x1="4" y1="10" x2="4" y2="3" /><line x1="12" y1="21" x2="12" y2="12" /><line x1="12" y1="8" x2="12" y2="3" /><line x1="20" y1="21" x2="20" y2="16" /><line x1="20" y1="12" x2="20" y2="3" /><line x1="1" y1="14" x2="7" y2="14" /><line x1="9" y1="8" x2="15" y2="8" /><line x1="17" y1="16" x2="23" y2="16" /></>),
  copy: (<><rect x="9" y="9" width="13" height="13" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></>),
  pin: (<><path d="M12 17v5" /><path d="M9 3h6l1 7 2 2H6l2-2z" /></>),
  edit: <path d="M17 3a2.8 2.8 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5z" />,
  info: (<><circle cx="12" cy="12" r="10" /><line x1="12" y1="16" x2="12" y2="12" /><line x1="12" y1="8" x2="12.01" y2="8" /></>),
  x: (<><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></>),
  reply: (<><polyline points="9 14 4 9 9 4" /><path d="M20 20v-7a4 4 0 0 0-4-4H4" /></>),
  star: <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />,
  trash: (<><polyline points="3 6 5 6 21 6" /><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" /></>),
  forward: (<><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" /><polyline points="12 15 12 3" /><polyline points="8 7 12 3 16 7" /></>)
};

function Icon({ name, size = 20, strokeWidth = 2 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth={strokeWidth}
      strokeLinecap="round" strokeLinejoin="round">
      {ICONS[name]}
    </svg>
  );
}

const CSS = `
.wcx-outer{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;font-family:'Segoe UI',system-ui,Helvetica,Arial,sans-serif;
--outer-bg:linear-gradient(180deg,#008069 0,#008069 127px,#d1d7db 127px);
--panel:#fff;--border:#e4e6e9;--head:linear-gradient(90deg,#00a884,#008069);--head-text:#eafff7;
--search:#f0f2f5;--text:#111b21;--muted:#667781;--hover:#f5f6f6;--active:#00a5f3;--active-text:#fff;
--chatbg:#efeae2;--bubin:#fff;--bubout:#d9fdd3;--bubtext:#303030;--bar:#f0f2f5;--input:#fff;--pop:#fff;
--time:#8696a0;--scroll:rgba(0,0,0,.18);--empty:linear-gradient(180deg,#f7f9fa,#eef2f4);--empty-title:#41525d;
--shadow:0 6px 32px rgba(0,0,0,.28);}
.wcx-outer.dark{--outer-bg:#0c1317;--panel:#111b21;--border:#222d34;--head:#202c33;--head-text:#e9edef;
--search:#202c33;--text:#e9edef;--muted:#8696a0;--hover:#202c33;--active:#2a3942;--active-text:#e9edef;
--chatbg:#0b141a;--bubin:#202c33;--bubout:#005c4b;--bubtext:#e9edef;--bar:#202c33;--input:#2a3942;--pop:#233138;
--time:#8696a0;--scroll:rgba(255,255,255,.15);--empty:#111b21;--empty-title:#e9edef;
--shadow:0 6px 32px rgba(0,0,0,.5);}
.wcx-app{position:relative;width:min(1680px,100%);height:calc(100vh - 38px);min-height:480px;display:flex;background:var(--panel);border-radius:12px;overflow:hidden;box-shadow:var(--shadow);}
.wcx-left{width:34%;min-width:300px;max-width:440px;display:flex;flex-direction:column;border-right:1px solid var(--border);background:var(--panel);}
.wcx-lhead{height:60px;display:flex;align-items:center;justify-content:space-between;padding:0 14px;background:var(--head);color:var(--head-text);}
.wcx-hbtns{display:flex;gap:6px;align-items:center;}
.wcx-hbtn{border:none;background:transparent;color:inherit;font-size:17px;padding:8px 10px;border-radius:10px;cursor:pointer;transition:background .15s;display:flex;align-items:center;}
.wcx-hbtn:hover{background:rgba(255,255,255,.15);}
.wcx-hbtn.on{background:rgba(255,255,255,.28);}
.wcx-search{position:relative;padding:8px 12px;background:var(--panel);border-bottom:1px solid var(--border);}
.wcx-search .sic{position:absolute;left:22px;top:50%;transform:translateY(-50%);color:var(--muted);}
.wcx-search-in{width:100%;box-sizing:border-box;border:none;outline:none;background:var(--search);border-radius:10px;padding:9px 14px 9px 38px;font-size:14px;color:var(--text);}
.wcx-list{flex:1;overflow-y:auto;}
.wcx-row{display:flex;gap:12px;padding:10px 12px;cursor:pointer;align-items:center;transition:background .12s;}
.wcx-row:hover{background:var(--hover);}
.wcx-row.active,.wcx-row.active:hover{background:var(--active);}
.wcx-row.active .wcx-name,.wcx-row.active .wcx-date,.wcx-row.active .wcx-prev,.wcx-row.active .wcx-typing{color:var(--active-text);}
.wcx-ava{border-radius:50%;object-fit:cover;background:#dfe5e7;}
.wcx-ava-fb{display:flex;align-items:center;justify-content:center;border-radius:50%;background:#dfe5e7;color:#667781;}
.wcx-info{flex:1;min-width:0;}
.wcx-top{display:flex;justify-content:space-between;gap:8px;}
.wcx-name{font-weight:500;font-size:15.5px;color:var(--text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.wcx-date{font-size:12px;color:var(--muted);}
.wcx-prev{display:block;margin-top:2px;font-size:13.5px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.wcx-right{flex:1;display:flex;flex-direction:column;background:var(--chatbg);}
.wcx-empty{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:24px;background:var(--empty);border-bottom:6px solid #00a884;}
.wcx-empty h2{color:var(--empty-title);font-weight:300;font-size:32px;margin:20px 0 12px;}
.wcx-empty p{color:var(--muted);font-size:14px;line-height:1.6;margin:0;}
.wcx-lock{margin-top:32px;color:var(--muted);font-size:13px;display:flex;align-items:center;gap:6px;}
.wcx-back{display:none;border:none;background:transparent;color:inherit;cursor:pointer;padding:6px;border-radius:50%;align-items:center;justify-content:center;}
.wcx-rhead{height:60px;display:flex;align-items:center;gap:10px;padding:0 16px;background:var(--head);color:var(--head-text);}
.wcx-rname{color:inherit;font-weight:500;font-size:15px;}
.wcx-rsub{color:rgba(255,255,255,.85);font-size:12px;margin-top:1px;}
.wcx-hactions{margin-left:auto;display:flex;gap:2px;}
.wcx-hicon{border:none;background:transparent;color:inherit;padding:6px;border-radius:8px;cursor:pointer;display:flex;align-items:center;}
.wcx-hicon:hover{background:rgba(255,255,255,.15);}
.wcx-pinbar{display:flex;align-items:center;gap:8px;padding:6px 12px;background:var(--bar);color:var(--muted);font-size:12.5px;border-bottom:1px solid var(--border);max-width:100%;box-sizing:border-box;overflow:hidden;}
.wcx-msgs{flex:1;overflow-y:auto;padding:18px 7% 10px;display:flex;flex-direction:column;gap:3px;background-color:var(--chatbg);}
.wcx-day{align-self:center;margin:10px 0 6px;background:var(--pop);color:var(--muted);font-size:12px;padding:5px 12px;border-radius:8px;box-shadow:0 1px .5px rgba(0,0,0,.13);}
.wcx-bub{position:relative;max-width:68%;padding:6px 9px 8px;border-radius:10px;box-shadow:0 1px .5px rgba(0,0,0,.13);font-size:14.2px;color:var(--bubtext);animation:wcxIn .18s ease;}
.wcx-bub.in{background:var(--bubin);align-self:flex-start;}
.wcx-bub.out{background:var(--bubout);align-self:flex-end;}
.wcx-bub.sel{outline:2px solid #00a884;}
.wcx-bub.t-in::before{content:'';position:absolute;top:0;left:-8px;border-right:8px solid var(--bubin);border-bottom:8px solid transparent;}
.wcx-bub.t-out::after{content:'';position:absolute;top:0;right:-8px;border-left:8px solid var(--bubout);border-bottom:8px solid transparent;}
.wcx-sender{font-size:12.5px;font-weight:600;margin-bottom:2px;}
.wcx-del{color:#e7766b;font-size:12.5px;font-style:italic;margin-bottom:2px;}
.wcx-quote{background:rgba(128,128,128,.15);border-left:3px solid #00a884;border-radius:6px;padding:4px 8px;margin-bottom:4px;font-size:12.5px;color:var(--muted);max-width:100%;overflow:hidden;}
.wcx-media{max-width:100%;border-radius:8px;display:block;margin-bottom:4px;}
.wcx-text{white-space:pre-wrap;word-break:break-word;}
.wcx-time{float:right;margin:8px 0 0 10px;font-size:11px;color:var(--time);display:inline-flex;align-items:center;gap:3px;}
.wcx-ticks{font-size:12px;letter-spacing:-2px;}
.wcx-bar{position:relative;display:flex;align-items:center;gap:6px;padding:8px 12px;background:var(--bar);}
.wcx-replybar{display:flex;align-items:center;gap:8px;padding:6px 12px;background:var(--bar);color:var(--muted);font-size:12.5px;border-top:1px solid var(--border);}
.wcx-icon{border:none;background:transparent;color:var(--muted);cursor:pointer;padding:7px;border-radius:50%;transition:background .15s;display:flex;align-items:center;}
.wcx-icon:hover{background:rgba(128,128,128,.15);}
.wcx-icon.rec{color:#e0483e;background:rgba(224,72,62,.12);}
.wcx-rec{display:flex;align-items:center;gap:6px;color:#e0483e;font-weight:600;font-size:13px;min-width:52px;}
.wcx-recdot{width:10px;height:10px;border-radius:50%;background:#e0483e;animation:wcxBlink 1s infinite;}
.wcx-in{flex:1;border:none;outline:none;border-radius:999px;padding:11px 18px;font-size:14px;background:var(--input);color:var(--text);}
.wcx-send{border:none;width:44px;height:44px;border-radius:50%;background:linear-gradient(135deg,#00a884,#008069);color:#fff;cursor:pointer;box-shadow:0 2px 8px rgba(0,128,105,.4);display:flex;align-items:center;justify-content:center;}
.wcx-send:hover{transform:scale(1.07);}
.wcx-pop{position:absolute;bottom:58px;left:10px;background:var(--pop);border-radius:14px;box-shadow:0 8px 28px rgba(0,0,0,.25);padding:8px;z-index:40;animation:wcxPop .16s ease;}
.wcx-menu button{display:flex;gap:10px;align-items:center;border:none;background:transparent;padding:10px 16px;border-radius:10px;font-size:14px;color:var(--text);cursor:pointer;white-space:nowrap;}
.wcx-menu button:hover{background:var(--hover);}
.wcx-emoji{display:grid;grid-template-columns:repeat(8,34px);gap:2px;max-height:220px;overflow-y:auto;padding:4px;}
.wcx-emoji button{border:none;background:transparent;font-size:21px;cursor:pointer;border-radius:8px;padding:3px;}
.wcx-emoji button:hover{background:var(--hover);transform:scale(1.15);}
.wcx-badge{min-width:20px;height:20px;padding:0 6px;border-radius:10px;background:#25d366;color:#fff;font-size:12px;font-weight:600;display:flex;align-items:center;justify-content:center;}
.wcx-typing{color:#00a884;font-size:13.5px;font-style:italic;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.wcx-toast{position:fixed;bottom:18px;left:50%;transform:translateX(-50%);background:#e0483e;color:#fff;padding:10px 16px;border-radius:12px;z-index:100;}
.wcx-drawer{position:absolute;top:0;right:0;bottom:0;width:330px;max-width:92%;background:var(--panel);z-index:70;display:flex;flex-direction:column;box-shadow:-10px 0 30px rgba(0,0,0,.3);animation:wcxSlide .18s ease;}
.wcx-drawer-head{display:flex;align-items:center;justify-content:space-between;padding:12px 16px;background:var(--head);color:var(--head-text);font-weight:600;}
.wcx-drawer-body{flex:1;overflow-y:auto;padding:10px;}
.wcx-plug{display:flex;align-items:flex-start;gap:10px;padding:10px;border-radius:10px;}
.wcx-plug:hover{background:var(--hover);}
.wcx-plug-info{flex:1;min-width:0;}
.wcx-plug-info strong{display:block;font-size:14px;color:var(--text);}
.wcx-plug-info p{margin:2px 0 0;font-size:12px;color:var(--muted);}
.wcx-switch{position:relative;display:inline-block;width:40px;height:22px;min-width:40px;}
.wcx-switch input{opacity:0;width:0;height:0;}
.wcx-switch span{position:absolute;inset:0;background:#9aa5ad;border-radius:11px;transition:.15s;cursor:pointer;}
.wcx-switch span::before{content:'';position:absolute;width:18px;height:18px;border-radius:50%;background:#fff;top:2px;left:2px;transition:.15s;}
.wcx-switch input:checked + span{background:#00a884;}
.wcx-switch input:checked + span::before{transform:translateX(18px);}
.wcx-modal{position:absolute;inset:0;background:rgba(0,0,0,.45);z-index:90;display:flex;align-items:center;justify-content:center;}
.wcx-modal-card{background:var(--panel);border-radius:14px;max-width:440px;width:92%;max-height:72%;overflow-y:auto;padding:16px;color:var(--text);}
.wcx-modal-card h3{margin:0 0 8px;font-size:16px;}
.wcx-modal-card .m{color:var(--muted);font-size:13px;margin:4px 0;}
.wcx-rrow{display:flex;justify-content:space-between;gap:8px;padding:6px 0;border-bottom:1px solid var(--border);font-size:13px;color:var(--text);}
.wcx-gi-desc{background:var(--hover);border-radius:10px;padding:10px;font-size:13px;color:var(--text);margin:8px 0;white-space:pre-wrap;}
.wcx-gi-row{display:block;width:100%;text-align:left;border:none;background:var(--hover);color:var(--text);padding:10px 12px;border-radius:10px;cursor:pointer;font-size:13px;margin:6px 0;}
.wcx-gi-title{font-size:12px;color:var(--muted);margin:12px 0 6px;text-transform:uppercase;letter-spacing:.4px;}
.wcx-gi-part{display:flex;gap:10px;align-items:center;padding:8px 4px;border-bottom:1px solid var(--border);}
.wcx-gi-admin{display:inline-block;font-size:11px;color:#00a884;background:rgba(0,168,132,.12);padding:2px 8px;border-radius:8px;margin-top:2px;}
.wcx-gi-leave{display:block;width:100%;border:none;background:rgba(224,72,62,.12);color:#e0483e;padding:12px;border-radius:10px;cursor:pointer;font-size:14px;margin:16px 0;}
.wcx-gi-sep{height:1px;background:var(--border);margin:12px 0;}
.wcx-flash{box-shadow:0 0 0 3px #00a884 !important;}
@keyframes wcxIn{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
@keyframes wcxPop{from{opacity:0;transform:scale(.92)}to{opacity:1;transform:none}}
@keyframes wcxBlink{0%,100%{opacity:1}50%{opacity:.25}}
@keyframes wcxSlide{from{opacity:0;transform:translateX(24px)}to{opacity:1;transform:none}}
.wcx-list::-webkit-scrollbar,.wcx-msgs::-webkit-scrollbar,.wcx-emoji::-webkit-scrollbar,.wcx-drawer-body::-webkit-scrollbar,.wcx-modal-card::-webkit-scrollbar{width:6px;}
.wcx-list::-webkit-scrollbar-thumb,.wcx-msgs::-webkit-scrollbar-thumb,.wcx-emoji::-webkit-scrollbar-thumb,.wcx-drawer-body::-webkit-scrollbar-thumb,.wcx-modal-card::-webkit-scrollbar-thumb{background:var(--scroll);border-radius:3px;}
@media (max-width:760px){
  .wcx-outer{align-items:stretch;justify-content:stretch;}
  .wcx-app{width:100%;height:100%;min-height:0;border-radius:0;box-shadow:none;}
  .wcx-left{width:100%;max-width:none;}
  .wcx-right{display:none;}
  .wcx-outer.haschat .wcx-left{display:none;}
  .wcx-outer.haschat .wcx-right{display:flex;}
  .wcx-back{display:flex;}
  .wcx-msgs{padding:12px 4%;}
  .wcx-bub{max-width:84%;}
  .wcx-drawer{width:100%;max-width:none;}
  .wcx-bar{padding-bottom:calc(8px + env(safe-area-inset-bottom));}
}
`;

function waToken() {
  return (
    localStorage.getItem('miranda_guest_token') ||
    localStorage.getItem('wa_panel_token') ||
    localStorage.getItem('miranda_token') ||
    ''
  );
}

function fmtTime(ts) {
  if (!ts) return '';
  return new Date(ts).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
}

function fmtDate(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  if (d.toDateString() === new Date().toDateString()) return fmtTime(ts);
  return d.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: '2-digit' });
}

function dayLabel(ts) {
  const d = new Date(ts);
  const now = new Date();
  const yest = new Date(now.getTime() - 864e5);
  if (d.toDateString() === now.toDateString()) return 'Сегодня';
  if (d.toDateString() === yest.toDateString()) return 'Вчера';
  return d.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function fmtRec(sec) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function mediaUrl(m) {
  const parts = (m.mediaPath || '').split(/[\\/]/);
  const file = parts.pop();
  const bot = parts.pop();
  return `/api/media/${bot}/${file}?token=${encodeURIComponent(waToken())}`;
}

function receiptText(st) {
  if (st >= 5) return 'прослушано';
  if (st >= 4) return 'прочитано';
  if (st >= 3) return 'получено';
  return 'отправлено';
}

function Avatar({ jid, isGroup, size }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <div className="wcx-ava-fb" style={{ width: size, height: size, minWidth: size, fontSize: size / 2 }}>
        {isGroup ? '👥' : '👤'}
      </div>
    );
  }
  return (
    <img
      className="wcx-ava"
      src={`/api/client/avatar?jid=${encodeURIComponent(jid)}&token=${encodeURIComponent(waToken())}`}
      onError={() => setFailed(true)}
      alt=""
      style={{ width: size, height: size, minWidth: size }}
    />
  );
}

function Illustration() {
  return (
    <svg width="340" height="200" viewBox="0 0 320 190">
      <ellipse cx="170" cy="105" rx="140" ry="70" fill="#DAF7F3" />
      <rect x="150" y="55" width="120" height="76" rx="10" fill="#fff" stroke="#00a884" strokeWidth="3" />
      <rect x="140" y="131" width="140" height="8" rx="4" fill="#00a884" />
      <circle cx="210" cy="93" r="16" fill="#25D366" />
      <path d="M202 93 l6 6 l12 -12" stroke="#fff" strokeWidth="3" fill="none" />
      <rect x="70" y="50" width="44" height="80" rx="10" fill="#fff" stroke="#00a884" strokeWidth="3" />
      <rect x="78" y="66" width="28" height="4" rx="2" fill="#00a884" />
      <rect x="78" y="76" width="20" height="4" rx="2" fill="#8ED9EF" />
      <rect x="78" y="90" width="24" height="4" rx="2" fill="#8ED9EF" />
    </svg>
  );
}

function presenceText(p, isGroup) {
  if (!p) return isGroup ? 'группа' : 'личная переписка';
  switch (p.status) {
    case 'available': return 'в сети';
    case 'composing': return 'печатает…';
    case 'recording': return 'записывает…';
    default: return 'не в сети';
  }
}

function VoicePlayer({ src, transcript, transcribing, onTranscribe }) {
  const audioRef = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [cur, setCur] = useState(0);
  const [dur, setDur] = useState(0);
  const [rate, setRate] = useState(1);
  const [open, setOpen] = useState(false);

  const bars = useMemo(() => {
    let seed = 7;
    for (let i = 0; i < src.length; i++) seed = (seed * 31 + src.charCodeAt(i)) % 9973;
    const arr = [];
    for (let i = 0; i < 27; i++) {
      seed = (seed * 137 + 71) % 9973;
      arr.push(5 + (seed % 17));
    }
    return arr;
  }, [src]);

  function toggle() {
    const a = audioRef.current;
    if (!a) return;
    if (playing) a.pause();
    else a.play();
  }

  function seek(e) {
    const a = audioRef.current;
    if (!a || !dur) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    a.currentTime = ratio * dur;
    setCur(a.currentTime);
  }

  function cycleRate() {
    const next = rate === 1 ? 1.5 : rate === 1.5 ? 2 : 1;
    setRate(next);
    if (audioRef.current) audioRef.current.playbackRate = next;
  }

  const progress = dur ? cur / dur : 0;

  return (
    <div style={{ maxWidth: 260 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <button onClick={toggle} title={playing ? 'Пауза' : 'Слушать'}
          style={{ border: 'none', background: 'transparent', color: 'inherit', cursor: 'pointer', padding: 4, display: 'flex', alignItems: 'center' }}>
          {playing ? (
            <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></svg>
          ) : (
            <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
          )}
        </button>

        <div onClick={seek} title="Перемотать"
          style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 2, height: 30, cursor: 'pointer' }}>
          {bars.map((h, i) => (
            <span key={i} style={{ width: 2, borderRadius: 1, background: 'currentColor', opacity: i / bars.length <= progress ? 1 : 0.35, height: h, display: 'block' }} />
          ))}
        </div>

        <button onClick={cycleRate} title="Скорость"
          style={{ border: 'none', background: 'rgba(128,128,128,.25)', color: 'inherit', fontSize: 10.5, borderRadius: 10, padding: '3px 7px', cursor: 'pointer' }}>
          {rate}x
        </button>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 2 }}>
        <span style={{ fontSize: 11, color: 'var(--time)' }}>{fmtRec(Math.floor(cur))} / {fmtRec(Math.floor(dur))}</span>
      </div>

      <button
        onClick={() => {
          if (transcript) setOpen((v) => !v);
          else onTranscribe();
        }}
        style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--muted)', marginTop: 4, cursor: 'pointer', border: 'none', background: 'transparent', padding: 0 }}>
        {transcribing ? 'Расшифровка…' : transcript ? (open ? '▾ Скрыть расшифровку' : '▸ Расшифровка') : '▸ Расшифровка'}
      </button>

      {transcript && open ? (
        <div style={{ fontSize: 12.5, color: 'var(--muted)', marginTop: 4, whiteSpace: 'pre-wrap' }}>{transcript}</div>
      ) : null}

      <audio ref={audioRef} src={src}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        onTimeUpdate={(e) => setCur(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setDur(e.currentTarget.duration || 0)}
        style={{ display: 'none' }} />
    </div>
  );
}

export default function WebClient() {
  const [chats, setChats] = useState([]);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [active, setActive] = useState(null);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showEmoji, setShowEmoji] = useState(false);
  const [showAttach, setShowAttach] = useState(false);
  const [showPlugins, setShowPlugins] = useState(false);
  const [plugins, setPlugins] = useState(null);
  const [sending, setSending] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recSec, setRecSec] = useState(0);
  const [presences, setPresences] = useState({});
  const [contacts, setContacts] = useState({});
  const [lidMap, setLidMap] = useState({});
  const [pins, setPins] = useState([]);
  const [stars, setStars] = useState([]);
  const [starsView, setStarsView] = useState(false);
  const [transcripts, setTranscripts] = useState({});
  const [transcribing, setTranscribing] = useState(null);
  const [showOrig, setShowOrig] = useState({});
  const [showGroup, setShowGroup] = useState(false);
  const [groupInfo, setGroupInfo] = useState(null);
  const [groupMedia, setGroupMedia] = useState([]);
  const [chatMenu, setChatMenu] = useState(null);
  const [msgMenu, setMsgMenu] = useState(null);
  const [selIds, setSelIds] = useState([]);
  const [deleteFor, setDeleteFor] = useState(null);
  const [fwdOpen, setFwdOpen] = useState(false);
  const [fwdIds, setFwdIds] = useState([]);
  const [fwdTargets, setFwdTargets] = useState([]);
  const [hiddenMode, setHiddenMode] = useState(false);
  const [hiddenChats, setHiddenChats] = useState([]);
  const [passModal, setPassModal] = useState(null);
  const [passInput, setPassInput] = useState('');
  const [infoMsg, setInfoMsg] = useState(null);
  const [receipts, setReceipts] = useState([]);
  const [dark, setDark] = useState(localStorage.getItem('wcx-theme') === 'dark');

  const bottomRef = useRef(null);
  const msgsRef = useRef(null);
  const nearBottomRef = useRef(true);
  const imgRef = useRef(null);
  const videoRef = useRef(null);
  const docRef = useRef(null);
  const recRef = useRef(null);
  const pressRef = useRef(null);
  const bubbleSuppress = useRef(false);
  const chatPressRef = useRef(null);
  const suppressClickRef = useRef(false);

  const loadChats = useCallback(async () => {
    try {
      const data = await api(`/api/client/chats?filter=${filter}`);
      setChats(data.chats || []);
    } catch (e) { setError(e.message); }
  }, [filter]);

  const loadMessages = useCallback(async () => {
    if (!active) return;
    try {
      const data = await api(`/api/client/messages?chat=${encodeURIComponent(active)}&limit=120`);
      setMessages(data.messages || []);
      api('/api/client/read', { method: 'POST', body: { jid: active, ts: Date.now() } }).catch(() => {});
    } catch (e) { setError(e.message); }
  }, [active]);

  const loadPins = useCallback(async () => {
    if (!active) return;
    try {
      const d = await api(`/api/client/pins?chat=${encodeURIComponent(active)}`);
      setPins(d.pins || []);
    } catch {}
  }, [active]);
  
  async function doUnpin(msgId) {
    try {
      await api('/api/client/pin', { method: 'POST', body: { jid: active, id: msgId, unpin: true } });
      loadPins();
    } catch (e) { setError(e.message); }
  }
  
  async function loadStars() {
    try {
      const d = await api(`/api/client/stars?chat=${encodeURIComponent(active)}`);
      setStars(d.stars || []);
    } catch {}
  }

  useEffect(() => {
    loadChats();
    const t = setInterval(loadChats, 5000);
    return () => clearInterval(t);
  }, [loadChats]);

  useEffect(() => {
    loadMessages();
    const t = setInterval(loadMessages, 3000);
    return () => clearInterval(t);
  }, [loadMessages]);

  useEffect(() => { loadPins(); }, [loadPins]);

  useEffect(() => {
    if (!active) return;
    api('/api/client/presence', { method: 'POST', body: { jid: active } }).catch(() => {});
  }, [active]);

  useEffect(() => {
    const t = setInterval(async () => {
      try {
        const d = await api('/api/client/presence-all');
        setPresences(d.presence || {});
      } catch {}
    }, 4000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    async function pull() {
      try {
        const d = await api('/api/client/contacts');
        setContacts(d.contacts || {});
        setLidMap(d.lidMap || {});
      } catch {}
    }
    pull();
    const t = setInterval(pull, 15000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    loadPlugins();
  }, []);
  useEffect(() => {
    nearBottomRef.current = true;
    setSelIds([]);
    setMsgMenu(null);
    setReplyToSafe(null);
    setEditIdSafe(null);
    setText('');
    requestAnimationFrame(() => bottomRef.current?.scrollIntoView());
  }, [active]);

  useEffect(() => {
    if (!nearBottomRef.current) return;
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    if (!recording) return;
    const started = Date.now();
    const t = setInterval(() => setRecSec(Math.floor((Date.now() - started) / 1000)), 500);
    return () => clearInterval(t);
  }, [recording]);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(''), 2500);
    return () => clearTimeout(t);
  }, [notice]);

  useEffect(() => {
    if (!error) return;
    const t = setTimeout(() => setError(''), 3500);
    return () => clearTimeout(t);
  }, [error]);

  const [replyTo, setReplyToSafe] = useState(null);
  const [editId, setEditIdSafe] = useState(null);

    function onMsgsScroll() {
    const el = msgsRef.current;
    if (!el) return;
    nearBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    setMsgMenu(null);
  }

  function digitsOf(jid) {
    return String(jid || '').split('@')[0].split(':')[0];
  }

  function resolveName(digits) {
    const lidJid = `${digits}@lid`;
    const phoneFromLid = lidMap[lidJid] || lidMap[digits];
    const candidates = [
      contacts[lidJid],
      contacts[phoneFromLid],
      contacts[`${digits}@s.whatsapp.net`],
      contacts[`${digits}@c.us`]
    ];
    return candidates.find(Boolean) || null;
  }

  function nameOf(jid) {
    return resolveName(digitsOf(jid)) || digitsOf(jid);
  }

  function renderText(str) {
    return String(str || '').replace(/@(\d{5,20})/g, (all, d) => {
      const name = resolveName(d);
      return name ? `@${name}` : all;
    });
  }

  function senderColor(jid) {
    let h = 0;
    const s = String(jid || '');
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360;
    return `hsl(${h}, 65%, 55%)`;
  }

  function toggleTheme() {
    setDark((v) => {
      localStorage.setItem('wcx-theme', v ? 'light' : 'dark');
      return !v;
    });
  }

  async function loadPlugins() {
    try {
      const d = await api('/api/plugins');
      setPlugins(d.plugins || {});
    } catch (e) { setError(e.message); }
  }

  async function togglePlugin(key) {
    const cur = plugins || {};
    const next = { ...cur, [key]: !cur[key] };
    setPlugins(next);
    try {
      await api('/api/plugins', { method: 'POST', body: { [key]: next[key] } });
    } catch (e) { setError(e.message); }
  }

  // ---------- Меню чатов ----------
  function chatDown(e, c) {
    const timer = setTimeout(() => {
      setChatMenu(c.jid);
      suppressClickRef.current = true;
      chatPressRef.current = null;
    }, 450);
    chatPressRef.current = { x: e.clientX, y: e.clientY, timer };
  }

  function chatMove(e) {
    const p = chatPressRef.current;
    if (!p) return;
    if (Math.abs(e.clientX - p.x) > 12 || Math.abs(e.clientY - p.y) > 12) {
      clearTimeout(p.timer);
    }
  }

  function chatUp() {
    const p = chatPressRef.current;
    if (!p) return;
    clearTimeout(p.timer);
    chatPressRef.current = null;
  }

  async function toggleChatPin(c) {
    setChatMenu(null);
    try {
      await api('/api/client/chat/pinned', { method: 'POST', body: { jid: c.jid, pinned: !c.pinned } });
      loadChats();
    } catch (e) { setError(e.message); }
  }

  async function deleteChatClick(c) {
    setChatMenu(null);
    if (!confirm(`Удалить чат «${c.name}» и всю переписку в веб-клиенте?`)) return;
    try {
      await api('/api/client/chat/delete', { method: 'POST', body: { jid: c.jid } });
      if (active === c.jid) setActive(null);
      setNotice('🗑 Чат удалён');
      loadChats();
    } catch (e) { setError(e.message); }
  }

  async function unhideChatClick(c) {
    setChatMenu(null);
    try {
      await api('/api/client/chat/unhide', { method: 'POST', body: { jid: c.jid } });
      setNotice('👁 Чат показан');
      setHiddenChats((h) => h.filter((x) => x.jid !== c.jid));
      loadChats();
    } catch (e) { setError(e.message); }
  }

  async function tryOpenHidden(pass) {
    if (!pass) return false;
    try {
      const d = await api(`/api/client/hidden?pass=${encodeURIComponent(pass)}`);
      if ((d.chats || []).length) {
        setHiddenChats(d.chats);
        setHiddenMode(true);
        setSearch('');
        setNotice('🔒 Скрытые чаты');
        return true;
      }
    } catch {}
    return false;
  }

  async function passConfirm() {
    const p = passInput.trim();
    if (!p) return;
    if (passModal?.mode === 'hide') {
      try {
        await api('/api/client/chat/hide', { method: 'POST', body: { jid: passModal.jid, pass: p } });
        setNotice('🙈 Чат скрыт');
        loadChats();
      } catch (e) { setError(e.message); }
    } else {
      const ok = await tryOpenHidden(p);
      if (!ok) setError('Неверный пароль или нет скрытых чатов');
    }
    setPassModal(null);
    setPassInput('');
  }

  // ---------- Выделение сообщений ----------
  function bubbleDown(e, m) {
    const timer = setTimeout(() => {
      bubbleSuppress.current = true;
      setSelIds((ids) => (ids.includes(m.id) ? ids : [...ids, m.id]));
      setMsgMenu(m);
      pressRef.current = null;
    }, 450);
    pressRef.current = { x: e.clientX, y: e.clientY, timer };
  }

  function bubbleMove(e) {
    const p = pressRef.current;
    if (!p) return;
    if (Math.abs(e.clientX - p.x) > 12 || Math.abs(e.clientY - p.y) > 12) {
      clearTimeout(p.timer);
    }
  }

  function bubbleUp(e, m) {
    const p = pressRef.current;
    if (!p) return;
    clearTimeout(p.timer);
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    if (dx > 60 && Math.abs(dy) < 50) {
      bubbleSuppress.current = true;
      setReplyToSafe({ id: m.id, senderJid: m.senderJid, text: m.text || '(медиа)' });
      setEditIdSafe(null);
    }
    pressRef.current = null;
  }

  function selectedMsgs() {
    return messages.filter((m) => selIds.includes(m.id));
  }

  function startReply(m) {
    setReplyToSafe({ id: m.id, senderJid: m.senderJid, text: m.text || '(медиа)' });
    setEditIdSafe(null);
    setSelIds([]);
  }

  async function doCopy() {
    const txt = selectedMsgs().map((m) => m.text || '').filter(Boolean).join('\n');
    try {
      await navigator.clipboard.writeText(txt);
      setNotice('📋 Скопировано');
    } catch {
      setError('Не удалось скопировать');
    }
    setSelIds([]);
  }

  async function doStar() {
    try {
      for (const id of selIds) {
        await api('/api/client/star', { method: 'POST', body: { jid: active, id } });
      }
      setNotice('⭐ В избранное');
      loadStars();
    } catch (e) { setError(e.message); }
    setSelIds([]);
  }

  async function doPin() {
    try {
      for (const id of selIds) {
        await api('/api/client/pin', { method: 'POST', body: { jid: active, id } });
      }
      setNotice('📌 Закреплено');
      loadPins();
    } catch (e) { setError(e.message); }
    setSelIds([]);
  }

  async function doInfo(m) {
    setInfoMsg(m);
    setSelIds([]);
    try {
      const d = await api(`/api/client/receipts?msg=${encodeURIComponent(m.id)}`);
      setReceipts(d.receipts || []);
    } catch {
      setReceipts([]);
    }
  }

  function startEdit(m) {
    setEditIdSafe(m.id);
    setText(m.text || '');
    setSelIds([]);
  }

  async function doDelete(mode) {
    const ids = deleteFor || [];
    setDeleteFor(null);
    for (const id of ids) {
      try {
        await api('/api/client/delete', { method: 'POST', body: { jid: active, id, mode } });
      } catch (e) { setError(e.message); }
    }
    setNotice(mode === 'all' ? '🗑 Удалено у всех' : '🗑 Удалено у меня');
    setSelIds([]);
    loadMessages();
  }

  function openForward() {
    setFwdIds([...selIds]);
    setFwdTargets([]);
    setFwdOpen(true);
  }

  async function doForward() {
    setFwdOpen(false);
    try {
      await api('/api/client/forward', {
        method: 'POST',
        body: { ids: fwdIds, targets: fwdTargets }
      });
      setNotice('↪ Переслано');
    } catch (e) { setError(e.message); }
    setSelIds([]);
  }

  async function unstar(id) {
    try {
      await api('/api/client/star', { method: 'POST', body: { jid: active, id, unstar: true } });
      loadStars();
    } catch (e) { setError(e.message); }
  }

  async function transcribe(m) {
    setTranscribing(m.id);
    try {
      const d = await api('/api/client/transcribe', { method: 'POST', body: { id: m.id } });
      setTranscripts((t) => ({ ...t, [m.id]: d.text }));
      loadMessages();
    } catch (e) { setError(e.message); }
    setTranscribing(null);
  }

  // ---------- Профиль группы ----------
  async function openGroup() {
    if (!activeChat?.isGroup) return;
    setStarsView(false);
    setShowGroup(true);
    try {
      const d = await api(`/api/client/groupinfo?chat=${encodeURIComponent(active)}`);
      setGroupInfo(d.ok ? d : null);
    } catch {
      setGroupInfo(null);
    }
    try {
      const m = await api(`/api/client/media?chat=${encodeURIComponent(active)}&limit=60`);
      setGroupMedia(m.media || []);
    } catch {
      setGroupMedia([]);
    }
    loadStars();
  }

  async function groupAction(action, jid, value) {
    try {
      await api('/api/client/groupaction', { method: 'POST', body: { chat: active, action, jid, value } });
      setNotice('✅ Готово');
      openGroup();
    } catch (e) { setError(e.message); }
  }

  async function goToPin(msgId) {
    let list = messages;
    if (!list.some((m) => m.id === msgId)) {
      try {
        const d = await api(`/api/client/messages?chat=${encodeURIComponent(active)}&limit=1000`);
        list = d.messages || [];
        setMessages(list);
      } catch {}
    }
    setTimeout(() => {
      const el = document.querySelector(`[data-mid="${msgId}"]`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.classList.add('wcx-flash');
        setTimeout(() => el.classList.remove('wcx-flash'), 1200);
      }
    }, 200);
  }

  // ---------- Отправка ----------
  async function send() {
    if (!active || recording) return;

    if (editId) {
      if (!text.trim()) return;
      try {
        await api('/api/client/edit', { method: 'POST', body: { jid: active, id: editId, text: text.trim() } });
        setEditIdSafe(null);
        setText('');
        loadMessages();
      } catch (e) { setError(e.message); }
      return;
    }

    if (!text.trim()) return;
    nearBottomRef.current = true;

    try {
      await api('/api/client/send', {
        method: 'POST',
        body: { jid: active, text: text.trim(), quoteId: replyTo?.id || undefined }
      });
      setText('');
      setReplyToSafe(null);
      setShowEmoji(false);
      setShowAttach(false);
      loadMessages();
    } catch (e) { setError(e.message); }
  }

  async function toggleRec() {
    if (recording) { recRef.current?.stop(); return; }
    if (!active) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      const chunks = [];
      rec.ondataavailable = (e) => chunks.push(e.data);
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks, { type: 'audio/webm;codecs=opus' });
        const b64 = await new Promise((resolve, reject) => {
          const r = new FileReader();
          r.onload = () => resolve(String(r.result).split(',')[1]);
          r.onerror = reject;
          r.readAsDataURL(blob);
        });
        setRecording(false);
        setRecSec(0);
        try {
          await api('/api/client/send-media', {
            method: 'POST',
            body: { jid: active, kind: 'audio', data: b64, mimetype: 'audio/ogg; codecs=opus' }
          });
          loadMessages();
        } catch (e) { setError(e.message); }
      };
      rec.start();
      recRef.current = rec;
      setRecording(true);
      setRecSec(0);
    } catch (e) { setError(`Нет доступа к микрофону: ${e.message}`); }
  }

  async function onFile(kind, file) {
    if (!file || !active) return;
    setSending(true);
    try {
      const b64 = await new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result).split(',')[1]);
        r.onerror = reject;
        r.readAsDataURL(file);
      });
      await api('/api/client/send-media', {
        method: 'POST',
        body: { jid: active, kind, data: b64, fileName: file.name, mimetype: file.type }
      });
      setShowAttach(false);
      loadMessages();
    } catch (e) { setError(e.message); }
    setSending(false);
  }

  const shownChats = chats.filter((c) =>
    (c.name || '').toLowerCase().includes(search.toLowerCase())
  );

  const visibleChats = (hiddenMode ? hiddenChats : shownChats).filter((c) =>
    (c.name || '').toLowerCase().includes(hiddenMode ? search.toLowerCase() : '')
  );

  const activeChat = chats.find((c) => c.jid === active);

  return (
    <div className={`wcx-outer ${dark ? 'dark' : ''} ${active ? 'haschat' : ''}`}>
      <style>{CSS}</style>

      <div className="wcx-app">
        <div className="wcx-left">
          <div className="wcx-lhead">
            <button
              className="wcx-hbtn"
              title={hiddenMode ? 'Выйти из скрытых' : 'Скрытые чаты'}
              onClick={() => {
                if (hiddenMode) setHiddenMode(false);
                else setPassModal({ mode: 'open' });
              }}
              style={{ padding: 0 }}>
              <Avatar jid="me" isGroup={false} size={40} />
            </button>
            <div className="wcx-hbtns">
              <button title="Все" className={`wcx-hbtn ${filter === 'all' ? 'on' : ''}`} onClick={() => setFilter('all')}><Icon name="chat" size={18} /></button>
              <button title="Группы" className={`wcx-hbtn ${filter === 'groups' ? 'on' : ''}`} onClick={() => setFilter('groups')}><Icon name="users" size={18} /></button>
              <button title="Лички" className={`wcx-hbtn ${filter === 'private' ? 'on' : ''}`} onClick={() => setFilter('private')}><Icon name="user" size={18} /></button>
              <button title={dark ? 'Светлая тема' : 'Тёмная тема'} className="wcx-hbtn" onClick={toggleTheme}><Icon name={dark ? 'sun' : 'moon'} size={18} /></button>
              <button title="Плагины" className="wcx-hbtn" onClick={() => { setShowPlugins((v) => !v); if (!plugins) loadPlugins(); }}><Icon name="sliders" size={18} /></button>
            </div>
          </div>

          <div className="wcx-search">
            <span className="sic"><Icon name="search" size={16} /></span>
            <input
              className="wcx-search-in"
              placeholder={hiddenMode ? 'Поиск в скрытых' : 'Поиск или новый чат'}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !hiddenMode) tryOpenHidden(search.trim());
              }}
            />
          </div>

          {hiddenMode ? (
            <div style={{ padding: '6px 12px', background: 'rgba(0,168,132,.15)', color: '#00a884', fontSize: 12.5, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span>🔒 Скрытые чаты</span>
              <button className="wcx-icon" onClick={() => setHiddenMode(false)}><Icon name="x" size={14} /></button>
            </div>
          ) : null}

          {chatMenu ? (
            <div style={{ position: 'fixed', inset: 0, zIndex: 44 }} onClick={() => setChatMenu(null)} />
          ) : null}

          <div className="wcx-list">
            {visibleChats.map((c) => {
              const isActive = active === c.jid;
              return (
                <div
                  key={c.jid}
                  className={`wcx-row ${isActive ? 'active' : ''}`}
                  style={{ position: 'relative' }}
                  onClick={() => {
                    if (suppressClickRef.current) {
                      suppressClickRef.current = false;
                      return;
                    }
                    setChatMenu(null);
                    setActive(c.jid);
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setChatMenu(c.jid);
                  }}
                  onPointerDown={(e) => chatDown(e, c)}
                  onPointerMove={chatMove}
                  onPointerUp={chatUp}>
                  <Avatar jid={c.jid} isGroup={c.isGroup} size={49} />
                  <div className="wcx-info">
                    <div className="wcx-top">
                      <span className="wcx-name">{c.pinned ? '📌 ' : ''}{c.name}</span>
                      <span className="wcx-date" style={c.unread ? { color: '#25d366' } : {}}>{fmtDate(c.lastTs)}</span>
                    </div>
                    <div className="wcx-top" style={{ marginTop: 2 }}>
                      {presences[c.jid] === 'composing' ? (
                        <span className="wcx-typing">печатает…</span>
                      ) : presences[c.jid] === 'recording' ? (
                        <span className="wcx-typing">записывает…</span>
                      ) : (
                        <span className="wcx-prev">{c.lastText || 'нет сообщений'}</span>
                      )}
                      {c.unread ? <span className="wcx-badge">{c.unread}</span> : null}
                    </div>
                  </div>

                  {chatMenu === c.jid ? (
                    <div
                      className="wcx-menu"
                      style={{ position: 'absolute', top: 46, right: 8, zIndex: 45, background: 'var(--pop)', borderRadius: 14, boxShadow: '0 8px 28px rgba(0,0,0,.25)', padding: 8 }}
                      onClick={(e) => e.stopPropagation()}>
                      <button onClick={(e) => { e.stopPropagation(); toggleChatPin(c); }}>
                        {c.pinned ? '📌 Открепить' : '📌 Закрепить'}
                      </button>
                      {hiddenMode ? (
                        <button onClick={(e) => { e.stopPropagation(); unhideChatClick(c); }}>👁 Показать</button>
                      ) : (
                        <button onClick={(e) => { e.stopPropagation(); setChatMenu(null); setPassModal({ mode: 'hide', jid: c.jid }); }}>🙈 Скрыть чат</button>
                      )}
                      <button onClick={(e) => { e.stopPropagation(); deleteChatClick(c); }}>🗑 Удалить чат</button>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>

        <div className="wcx-right" style={{ minWidth: 0 }}>
          {!active ? (
            <div className="wcx-empty">
              <Illustration />
              <h2>Миранда Web</h2>
              <p>Отправляй и получай сообщения, не выходя из панели.<br />Свайп вправо — ответ, долгое нажатие — выбор.</p>
              <span className="wcx-lock"><Icon name="lock" size={13} />Сообщения хранятся локально на твоём сервере</span>
            </div>
          ) : (
            <>
              <div className="wcx-rhead">
                <button className="wcx-back" title="Назад" onClick={() => setActive(null)}><Icon name="back" size={20} /></button>
                <Avatar jid={active} isGroup={activeChat?.isGroup} size={40} />
                <div
                  style={{ minWidth: 0, cursor: activeChat?.isGroup ? 'pointer' : 'default' }}
                  title={activeChat?.isGroup ? 'Информация о группе' : ''}
                  onClick={() => activeChat?.isGroup && openGroup()}>
                  <div className="wcx-rname" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {activeChat?.name || active}
                  </div>
                  <div className="wcx-rsub">
                    {selIds.length
                      ? `выбрано: ${selIds.length}`
                      : presenceText(presences[active] ? { status: presences[active] } : null, activeChat?.isGroup)}
                  </div>
                </div>

                <div className="wcx-hactions">
                  {selIds.length ? (
                    <button className="wcx-hicon" title="Отмена" onClick={() => setSelIds([])}>
                      <Icon name="x" size={18} />
                    </button>
                  ) : null}
                </div>
              </div>

              {pins[0] ? (
                <div className="wcx-pinbar">
                  <span>📌</span>
                  <span
                    title="Перейти к сообщению"
                    onClick={() => goToPin(pins[0].msgId)}
                    style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', cursor: 'pointer' }}>
                    {nameOf(pins[0].sender)}: {(pins[0].text || '').slice(0, 80)}
                    {(pins[0].text || '').length > 80 ? '…' : ''}
                  </span>
                  <button className="wcx-icon" title="Открепить" onClick={() => doUnpin(pins[0].msgId)}>
                    <Icon name="x" size={14} />
                  </button>
                </div>
              ) : null}

              <div
                className="wcx-msgs"
                ref={msgsRef}
                onScroll={onMsgsScroll}
                onClick={() => setMsgMenu(null)}
              >
                {messages.map((m, i) => {
                  const prev = messages[i - 1];
                  const tail = !prev || prev.senderJid !== m.senderJid || Boolean(prev.fromMe) !== Boolean(m.fromMe);
                  const newDay = !prev || new Date(prev.ts).toDateString() !== new Date(m.ts).toDateString();
                  const senderName = !m.fromMe && activeChat?.isGroup ? (resolveName(digitsOf(m.senderJid)) || digitsOf(m.senderJid)) : null;

                  return (
                    <div key={m.id} style={{ display: 'contents' }}>
                      {newDay ? <div className="wcx-day">{dayLabel(m.ts)}</div> : null}
                      <div
                        data-mid={m.id}
                        className={`wcx-bub ${m.fromMe ? 'out' : 'in'} ${tail ? (m.fromMe ? 't-out' : 't-in') : ''} ${selIds.includes(m.id) ? 'sel' : ''}`}
                        onPointerDown={(e) => bubbleDown(e, m)}
                        onPointerMove={bubbleMove}
                        onPointerUp={(e) => bubbleUp(e, m)}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          bubbleSuppress.current = true;
                          setSelIds((ids) => (ids.includes(m.id) ? ids : [...ids, m.id]));
                          setMsgMenu(m);
                        }}
                        onClick={() => {
                          if (bubbleSuppress.current) {
                            bubbleSuppress.current = false;
                            return;
                          }
                          if (selIds.length) {
                            setSelIds((ids) =>
                              ids.includes(m.id) ? ids.filter((x) => x !== m.id) : [...ids, m.id]
                            );
                          }
                        }}>
                        {senderName && tail ? (
                          <div className="wcx-sender" style={{ color: senderColor(m.senderJid) }}>{senderName}</div>
                        ) : null}

                        {m.quoteId ? (
                          <div className="wcx-quote">
                            <strong style={{ color: senderColor(m.quoteSender) }}>{nameOf(m.quoteSender)}</strong>
                            <div>{m.quoteText}</div>
                          </div>
                        ) : null}

                        {m.kind === 'image' && m.mediaPath ? (
                          <img className="wcx-media" src={mediaUrl(m)} alt=""
                            style={{ maxWidth: '100%', width: 'auto', height: 'auto' }} />
                        ) : null}
                        {m.kind === 'video' && m.mediaPath ? (
                          <video className="wcx-media" controls src={mediaUrl(m)}
                            style={{ maxWidth: '100%', width: 'auto', height: 'auto' }} />
                        ) : null}
                        {m.kind === 'audio' && m.mediaPath ? (
                          <VoicePlayer
                            src={mediaUrl(m)}
                            transcript={m.transcript || transcripts[m.id]}
                            transcribing={transcribing === m.id}
                            onTranscribe={() => transcribe(m)}
                          />
                        ) : null}
                        {m.text ? <span className="wcx-text">{renderText(m.text)}</span> : null}

                        {m.edited && m.origText && plugins?.editHistory ? (
                          <div style={{ marginTop: 4 }}>
                            <button
                              onClick={() =>
                                setShowOrig((s) => ({ ...s, [m.id]: !s[m.id] }))
                              }
                              style={{
                                border: 'none',
                                background: 'rgba(128,128,128,.18)',
                                color: 'inherit',
                                fontSize: 11,
                                borderRadius: 10,
                                padding: '3px 8px',
                                cursor: 'pointer'
                              }}
                            >
                              ✏️ {showOrig[m.id] ? 'скрыть исходный' : 'правка'}
                            </button>
                            {showOrig[m.id] ? (
                              <div
                                style={{
                                  marginTop: 4,
                                  fontSize: 12.5,
                                  color: 'var(--muted)',
                                  background: 'rgba(128,128,128,.12)',
                                  borderRadius: 6,
                                  padding: '4px 8px',
                                  whiteSpace: 'pre-wrap',
                                  textDecoration: 'line-through'
                                }}
                              >
                                {m.origText}
                              </div>
                            ) : null}
                          </div>
                        ) : null}

                        <span className="wcx-time">
                          {m.deleted ? <span title="сообщение удалено">🚫</span> : null}
						  {m.once ? <span title="одноразовое сообщение">📸</span> : null}
                          {m.fromMe ? (
                            <span className="wcx-ticks" style={{ color: m.status >= 4 ? '#53bdeb' : 'inherit' }}>✓✓</span>
                          ) : null}
                          {fmtTime(m.ts)}
                        </span>

                        {msgMenu?.id === m.id ? (
                          <div
                            className="wcx-menu"
                            style={{ position: 'absolute', top: 34, right: 6, zIndex: 45, background: 'var(--pop)', borderRadius: 12, boxShadow: '0 8px 28px rgba(0,0,0,.3)', padding: 6, minWidth: 180 }}
                            onClick={(e) => e.stopPropagation()}>
                            <button onClick={() => { setMsgMenu(null); openForward(); }}>↪️ Переслать</button>
                            {selIds.length === 1 ? (
                              <>
                                <button onClick={() => { setMsgMenu(null); startReply(m); }}>↩️ Ответить</button>
                                <button onClick={() => { setMsgMenu(null); doCopy(); }}>📋 Копировать</button>
                                <button onClick={() => { setMsgMenu(null); doStar(); }}>⭐ В избранное</button>
                                <button onClick={() => { setMsgMenu(null); doPin(); }}>📌 Закрепить</button>
                                {m.fromMe ? (
                                  <button onClick={() => { setMsgMenu(null); startEdit(m); }}>✏️ Изменить</button>
                                ) : null}
                                <button onClick={() => { setMsgMenu(null); doInfo(m); }}>ℹ️ Информация</button>
                                <button onClick={() => { setMsgMenu(null); setDeleteFor([...selIds]); }}>🗑 Удалить</button>
                              </>
                            ) : (
                              <>
                                <button onClick={() => { setMsgMenu(null); doCopy(); }}>📋 Копировать</button>
                                <button onClick={() => { setMsgMenu(null); setDeleteFor([...selIds]); }}>🗑 Удалить</button>
                              </>
                            )}
                          </div>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
                <div ref={bottomRef} />
              </div>

              {replyTo ? (
                <div className="wcx-replybar">
                  <Icon name="reply" size={14} />
                  <span style={{ flex: 1, minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    Ответ: {nameOf(replyTo.senderJid)} — {replyTo.text}
                  </span>
                  <button className="wcx-icon" onClick={() => setReplyToSafe(null)}><Icon name="x" size={16} /></button>
                </div>
              ) : null}

              {editId ? (
                <div className="wcx-replybar">
                  <Icon name="edit" size={14} />
                  <span>Редактирование сообщения</span>
                  <button className="wcx-icon" onClick={() => { setEditIdSafe(null); setText(''); }}><Icon name="x" size={16} /></button>
                </div>
              ) : null}

              <div className="wcx-bar">
                {showEmoji ? (
                  <div className="wcx-pop wcx-emoji">
                    {EMOJIS.map((e) => <button key={e} onClick={() => setText((t) => t + e)}>{e}</button>)}
                  </div>
                ) : null}
                {showAttach ? (
                  <div className="wcx-pop wcx-menu">
                    <button onClick={() => imgRef.current?.click()}>📷 Фото</button>
                    <button onClick={() => videoRef.current?.click()}>🎬 Видео</button>
                    <button onClick={() => docRef.current?.click()}>📄 Документ</button>
                  </div>
                ) : null}
                <input type="file" accept="image/*" style={{ display: 'none' }} ref={imgRef} onChange={(e) => { onFile('image', e.target.files?.[0]); e.target.value = ''; }} />
                <input type="file" accept="video/*" style={{ display: 'none' }} ref={videoRef} onChange={(e) => { onFile('video', e.target.files?.[0]); e.target.value = ''; }} />
                <input type="file" style={{ display: 'none' }} ref={docRef} onChange={(e) => { onFile('document', e.target.files?.[0]); e.target.value = ''; }} />
                <button className="wcx-icon" title="Смайлы" onClick={() => { setShowEmoji((v) => !v); setShowAttach(false); }}><Icon name="smile" /></button>
                <button className="wcx-icon" title="Прикрепить" onClick={() => { setShowAttach((v) => !v); setShowEmoji(false); }}><Icon name="clip" /></button>
                {recording ? <span className="wcx-rec"><span className="wcx-recdot" />{fmtRec(recSec)}</span> : null}
                <input className="wcx-in" placeholder={editId ? 'Новый текст...' : 'Сообщение'} value={text} disabled={recording} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && send()} />
                <button className={`wcx-icon ${recording ? 'rec' : ''}`} title={recording ? 'Остановить и отправить' : 'Голосовое'} onClick={toggleRec}><Icon name="mic" /></button>
                <button className="wcx-send" style={{ opacity: sending || recording ? 0.5 : 1 }} disabled={sending || recording} onClick={send}>
                  <Icon name={editId ? 'edit' : 'send'} size={18} />
                </button>
              </div>
            </>
          )}
        </div>

        {showPlugins ? (
          <div className="wcx-drawer">
            <div className="wcx-drawer-head">
              <span>🧩 Плагины</span>
              <button className="wcx-hbtn" onClick={() => setShowPlugins(false)}>✕</button>
            </div>
            <div className="wcx-drawer-body" style={{ overflowX: 'hidden' }}>
              {!plugins ? (
                <p className="wcx-plug-info" style={{ padding: 12 }}>Загрузка…</p>
              ) : (
                PLUGIN_ITEMS.map((it) => (
                  <div className="wcx-plug" key={it.key}>
                    <div className="wcx-plug-info">
                      <strong>{it.label}</strong>
                      <p>{it.desc}</p>
                    </div>
                    <label className="wcx-switch">
                      <input type="checkbox" checked={Boolean(plugins[it.key])} onChange={() => togglePlugin(it.key)} />
                      <span></span>
                    </label>
                  </div>
                ))
              )}
            </div>
          </div>
        ) : null}

        {showGroup ? (
          <div className="wcx-drawer" style={{ width: 400, maxWidth: '100%' }}>
            <div className="wcx-drawer-head">
              <span>Информация о группе</span>
              <button className="wcx-hbtn" onClick={() => setShowGroup(false)}>✕</button>
            </div>

            <div className="wcx-drawer-body" style={{ overflowX: 'hidden' }}>
              {!groupInfo ? (
                <p style={{ color: 'var(--muted)', padding: 12 }}>Загрузка…</p>
              ) : starsView ? (
                <>
                  <button className="wcx-gi-row" onClick={() => setStarsView(false)}>← Назад к профилю</button>
                  <div className="wcx-gi-title">Избранное ({stars.length})</div>
                  {stars.length === 0 ? (
                    <p style={{ color: 'var(--muted)', fontSize: 13 }}>Пока пусто. Выдели сообщение и нажми ⭐.</p>
                  ) : (
                    stars.map((s) => (
                      <div key={s.id} style={{ padding: '8px 4px', borderBottom: '1px solid var(--border)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                          <strong style={{ color: senderColor(s.senderJid), fontSize: 13 }}>{nameOf(s.senderJid)}</strong>
                          <span style={{ color: 'var(--muted)', fontSize: 11 }}>{fmtDate(s.ts)} {fmtTime(s.ts)}</span>
                        </div>
                        {s.kind === 'image' && s.mediaPath ? (
                          <img src={mediaUrl(s)} alt="" style={{ maxWidth: '100%', borderRadius: 6, margin: '4px 0' }} />
                        ) : null}
                        {s.kind === 'audio' && s.mediaPath ? (
                          <audio controls src={mediaUrl(s)} style={{ maxWidth: '100%' }} />
                        ) : null}
                        {s.text ? (
                          <div style={{ fontSize: 13, color: 'var(--text)', marginTop: 4, whiteSpace: 'pre-wrap' }}>{s.text}</div>
                        ) : null}
                        <button className="wcx-icon" title="Убрать из избранного" onClick={() => unstar(s.id)}>⭐</button>
                      </div>
                    ))
                  )}
                </>
              ) : (
                <>
                  <div style={{ textAlign: 'center', padding: '8px 0 12px' }}>
                    <div style={{ display: 'inline-block' }}><Avatar jid={active} isGroup size={96} /></div>
                    <div style={{ fontSize: 18, fontWeight: 600, color: 'var(--text)', marginTop: 8 }}>{groupInfo.subject}</div>
                    <div style={{ fontSize: 13, color: 'var(--muted)' }}>Группа · {groupInfo.participants.length} участников</div>
                    {groupInfo.created ? (
                      <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                        Создана {new Date(groupInfo.created * 1000).toLocaleDateString('ru-RU')}
                      </div>
                    ) : null}
                  </div>

                  {groupInfo.desc ? <p className="wcx-gi-desc">{groupInfo.desc}</p> : null}

                  {groupInfo.invite ? (
                    <button className="wcx-gi-row"
                      onClick={() => navigator.clipboard?.writeText(groupInfo.invite).then(() => setNotice('🔗 Ссылка скопирована'))}>
                      🔗 Скопировать ссылку приглашения
                    </button>
                  ) : null}

                  <div className="wcx-gi-sep" />

                  <button className="wcx-gi-row" onClick={() => { setStarsView(true); loadStars(); }}>
                    ⭐ Избранное ({stars.length})
                  </button>

                  <div className="wcx-gi-sep" />

                  {groupMedia.length ? (
                    <>
                      <div className="wcx-gi-title">Медиа ({groupMedia.length})</div>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 4, maxWidth: '100%' }}>
                        {groupMedia.map((mm) => (
                          <img key={mm.id} src={mediaUrl(mm)} alt=""
                            style={{ width: '100%', minWidth: 0, maxWidth: '100%', aspectRatio: '1 / 1', objectFit: 'cover', borderRadius: 6, display: 'block' }} />
                        ))}
                      </div>
                    </>
                  ) : null}

                  <div className="wcx-gi-sep" />

                  <div className="wcx-gi-title">Участники ({groupInfo.participants.length})</div>

                  {groupInfo.participants.map((p) => (
                    <div className="wcx-gi-part" key={p.jid}>
                      <Avatar jid={p.jid} isGroup={false} size={40} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 14, color: 'var(--text)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {p.name || nameOf(p.jid)}
                        </div>
                        {p.admin ? (
                          <span className="wcx-gi-admin">{p.admin === 'superadmin' ? 'создатель' : 'админ'}</span>
                        ) : null}
                      </div>
                      {groupInfo.meAdmin ? (
                        <div style={{ display: 'flex', gap: 4 }}>
                          <button className="wcx-icon" title={p.admin ? 'Снять админа' : 'Сделать админом'}
                            onClick={() => groupAction(p.admin ? 'demote' : 'promote', p.jid)}>⭐</button>
                          <button className="wcx-icon" title="Исключить" onClick={() => groupAction('kick', p.jid)}>🗑</button>
                        </div>
                      ) : null}
                    </div>
                  ))}

                  <button className="wcx-gi-leave" onClick={() => groupAction('leave')}>Выйти из группы</button>
                </>
              )}
            </div>
          </div>
        ) : null}

        {infoMsg ? (
          <div className="wcx-modal" onClick={() => setInfoMsg(null)}>
            <div className="wcx-modal-card" onClick={(e) => e.stopPropagation()}>
              <h3>ℹ️ Информация о сообщении</h3>
              <p className="m">{infoMsg.text || '(медиа)'}</p>
              <p className="m">От: {nameOf(infoMsg.senderJid)} • {fmtDate(infoMsg.ts)} {fmtTime(infoMsg.ts)}</p>
              {infoMsg.fromMe ? <p className="m">Статус: {receiptText(infoMsg.status || 0)}</p> : null}
              {infoMsg.fromMe ? (
                <>
                  <h3 style={{ marginTop: 12 }}>Квитанции</h3>
                  {receipts.length === 0 ? (
                    <p className="m">Пока нет данных.</p>
                  ) : (
                    receipts.map((r) => (
                      <div className="wcx-rrow" key={r.userJid}>
                        <span>{nameOf(r.userJid)}</span>
                        <span style={{ color: r.status >= 4 ? '#53bdeb' : 'inherit' }}>{receiptText(r.status)}</span>
                      </div>
                    ))
                  )}
                </>
              ) : null}
              <div style={{ marginTop: 12, textAlign: 'right' }}>
                <button className="wcx-hbtn" style={{ background: 'var(--hover)', color: 'var(--text)' }} onClick={() => setInfoMsg(null)}>Закрыть</button>
              </div>
            </div>
          </div>
        ) : null}

        {deleteFor ? (
          <div className="wcx-modal" onClick={() => setDeleteFor(null)}>
            <div className="wcx-modal-card" style={{ maxWidth: 320 }} onClick={(e) => e.stopPropagation()}>
              <h3>Удалить {deleteFor.length > 1 ? `(${deleteFor.length})` : 'сообщение'}?</h3>
              <button className="wcx-gi-row" onClick={() => doDelete('me')}>🗑 Удалить у меня</button>
              <button className="wcx-gi-row" style={{ color: '#e0483e' }} onClick={() => doDelete('all')}>🚫 Удалить у всех</button>
              <button className="wcx-gi-row" onClick={() => setDeleteFor(null)}>Отмена</button>
            </div>
          </div>
        ) : null}

        {fwdOpen ? (
          <div className="wcx-modal" onClick={() => setFwdOpen(false)}>
            <div className="wcx-modal-card" onClick={(e) => e.stopPropagation()}>
              <h3>↪ Переслать ({fwdIds.length})</h3>
              <div style={{ maxHeight: 300, overflowY: 'auto' }}>
                {chats.map((c) => {
                  const on = fwdTargets.includes(c.jid);
                  return (
                    <div key={c.jid} className="wcx-gi-part" style={{ cursor: 'pointer' }}
                      onClick={() => setFwdTargets((t) => (on ? t.filter((x) => x !== c.jid) : [...t, c.jid]))}>
                      <Avatar jid={c.jid} isGroup={c.isGroup} size={40} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 14, color: 'var(--text)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{c.name}</div>
                      </div>
                      <span style={{ width: 22, height: 22, borderRadius: '50%', border: `2px solid ${on ? '#00a884' : 'var(--muted)'}`, background: on ? '#00a884' : 'transparent', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13 }}>
                        {on ? '✓' : ''}
                      </span>
                    </div>
                  );
                })}
              </div>
              <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
                <button className="wcx-gi-row" disabled={!fwdTargets.length}
                  style={{ opacity: fwdTargets.length ? 1 : 0.5 }} onClick={doForward}>
                  Переслать
                </button>
                <button className="wcx-gi-row" onClick={() => setFwdOpen(false)}>Отмена</button>
              </div>
            </div>
          </div>
        ) : null}

        {passModal ? (
          <div className="wcx-modal" onClick={() => setPassModal(null)}>
            <div className="wcx-modal-card" style={{ maxWidth: 320 }} onClick={(e) => e.stopPropagation()}>
              <h3>{passModal.mode === 'hide' ? '🙈 Скрыть чат' : '🔒 Открыть скрытые чаты'}</h3>
              <p className="m" style={{ color: 'var(--muted)', fontSize: 13 }}>
                {passModal.mode === 'hide'
                  ? 'Задай пароль. Чат исчезнет из списка. Открыть: введи пароль в поиск или нажми на аватарку сверху.'
                  : 'Введи пароль от скрытых чатов.'}
              </p>
              <input className="wcx-in" type="password" placeholder="Пароль" value={passInput}
                onChange={(e) => setPassInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && passConfirm()}
                autoFocus />
              <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
                <button className="wcx-gi-row" onClick={passConfirm}>Готово</button>
                <button className="wcx-gi-row" onClick={() => { setPassModal(null); setPassInput(''); }}>Отмена</button>
              </div>
            </div>
          </div>
        ) : null}
      </div>

      {notice ? <div className="wcx-toast" style={{ background: '#008069' }}>{notice}</div> : null}
      {error ? <div className="wcx-toast">{error}</div> : null}
    </div>
  );
}