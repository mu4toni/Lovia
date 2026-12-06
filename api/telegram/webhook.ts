import type { VercelRequest, VercelResponse } from '@vercel/node';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import crypto from 'crypto';

async function trackEvent(
  distinctId: string,
  event: string,
  properties?: Record<string, any>
): Promise<void> {
  const apiKey = (process.env.POSTHOG_API_KEY || '').trim();
  if (!apiKey || !distinctId || !event) return;
  const host = (process.env.POSTHOG_HOST || 'https://eu.i.posthog.com').trim().replace(/\/+$/, '');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1000);
  try {
    await fetch(`${host}/capture/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        api_key: apiKey,
        event,
        distinct_id: distinctId,
        properties: { ...(properties || {}), env: 'production' },
        timestamp: new Date().toISOString(),
      }),
      signal: controller.signal,
    });
  } catch {
    // Ignore analytics errors/timeouts
  } finally {
    clearTimeout(timer);
  }
}

const FORCE_REPLY_PREFIX = '📅 Напишите напоминание на ';

const GAME_CARDS_WIDGET_HTML = `<style>
*{box-sizing:border-box}
body{margin:0;padding:10px 12px env(safe-area-inset-bottom);font-family:system-ui,sans-serif;color:var(--tg-theme-text-color)}
.h{display:flex;justify-content:space-between;align-items:center;margin-bottom:8px}
.t{font-weight:700;font-size:15px}
.s{font-size:12px;color:var(--tg-theme-hint-color)}
.row{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;perspective:900px;margin:8px 0}
.c{aspect-ratio:3/4;position:relative;cursor:pointer;transition:opacity .25s,transform .25s}
.c.dim{opacity:.45;transform:scale(.95);pointer-events:none}
.in{width:100%;height:100%;position:relative;transform-style:preserve-3d;transition:transform .55s cubic-bezier(.22,1,.36,1)}
.c.fl .in{transform:rotateY(180deg)}
.f{position:absolute;inset:0;backface-visibility:hidden;border-radius:14px;border:1.5px solid var(--tg-theme-section-separator-color);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:8px;text-align:center}
.bk{background:var(--tg-theme-secondary-bg-color)}
.fr{background:var(--tg-theme-bg-color);transform:rotateY(180deg);border-color:var(--tg-theme-button-color);font-size:12px;font-weight:700}
.box{padding:10px;border-radius:12px;background:var(--tg-theme-secondary-bg-color);font-size:13px;line-height:1.4}
.acts{display:flex;gap:6px;margin-top:8px}
.b{flex:1;padding:8px;border:none;border-radius:10px;font-size:13px;font-weight:600;background:var(--tg-theme-button-color);color:var(--tg-theme-button-text-color)}
.b2{background:var(--tg-theme-bg-color);color:var(--tg-theme-text-color);border:1px solid var(--tg-theme-section-separator-color)}
</style>
<div class="h"><div class="t">3 карты судьбы ❤️</div><div class="s" id="st">Выполнено: 0</div></div>
<div class="row" id="g"></div>
<div class="box" id="bx">Нажмите на любую карту, чтобы открыть задание дня</div>
<script>
const W=window.TelegramWidget,$=id=>document.getElementById(id);
const D=[
 ['3 комплимента','Скажите друг другу 3 конкретные вещи, за которые благодарны сегодня.'],
 ['Ужин при свечах','Выключите верхний свет и поужинайте вместе без телефонов.'],
 ['Фото-охота','Сделайте по 2 милых фото друг друга до конца вечера.'],
 ['Маленький сюрприз','Порадуйте партнёра мелочью до 300 ₽ без предупреждения.'],
 ['Прогулка с чаем','Возьмите термос с горячим чаем и пройдитесь 30 минут.'],
 ['Монетка','Разыграйте скучное бытовое дело на сегодня в камень-ножницы-бумага.'],
 ['Киновечер','Каждый загадывает по фильму — тяните жребий и смотрите под пледом.'],
 ['Блиц-вопросы','Задайте друг другу по 3 неожиданных вопроса о мечтах и воспоминаниях.']
];
let h=[],p=null,ok=0,dn=0;
function deal(){h=[...D].sort(()=>Math.random()-.5).slice(0,3);p=null;dn=0;draw();}
function draw(){
 $('st').textContent='Выполнено: '+ok;
 $('g').innerHTML=h.map((c,i)=>'<div class="c'+(p===i?' fl':'')+(p!==null&&p!==i?' dim':'')+'" data-i="'+i+'"><div class="in"><div class="f bk">❤️<br><span class="s">Карта '+(i+1)+'</span></div><div class="f fr">'+c[0]+'</div></div></div>').join('');
 $('g').querySelectorAll('.c').forEach(el=>el.onclick=()=>{
  if(p!==null)return;p=+el.dataset.i;if(W)W.HapticFeedback.impactOccurred('light');draw();
 });
 if(p===null){$('bx').innerHTML='Нажмите на любую карту, чтобы открыть задание дня';}
 else{
  const c=h[p];
  $('bx').innerHTML='<b>'+c[0]+'</b><br>'+c[1]+'<div class="acts"><button class="b" id="go">'+(dn?'Выполнено ✓':'Выполнить')+'</button><button class="b b2" id="nw">Новые карты</button></div>';
  $('go').onclick=()=>{if(dn)return;dn=1;ok++;if(W)W.HapticFeedback.notificationOccurred('success');draw()};$('nw').onclick=()=>deal();
 }
}
if(W)W.ready();
deal();
</script>`;

const GAME_CARDS_DECK: ReadonlyArray<readonly [string, string]> = [
  ['3 комплимента', 'Скажите друг другу 3 конкретные вещи, за которые благодарны сегодня.'],
  ['Ужин при свечах', 'Выключите верхний свет и поужинайте вместе без телефонов.'],
  ['Фото-охота', 'Сделайте по 2 милых фото друг друга до конца вечера.'],
  ['Маленький сюрприз', 'Порадуйте партнёра мелочью до 300 ₽ без предупреждения.'],
  ['Прогулка с чаем', 'Возьмите термос с горячим чаем и пройдитесь 30 минут.'],
  ['Монетка', 'Разыграйте скучное бытовое дело на сегодня в камень-ножницы-бумага.'],
  ['Киновечер', 'Каждый загадывает по фильму — тяните жребий и смотрите под пледом.'],
  ['Блиц-вопросы', 'Задайте друг другу по 3 неожиданных вопроса о мечтах и воспоминаниях.'],
];

function dealGameHand(): [number, number, number] {
  const indices = GAME_CARDS_DECK.map((_, idx) => idx);
  for (let i = indices.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [indices[i], indices[j]] = [indices[j], indices[i]];
  }
  return [indices[0], indices[1], indices[2]];
}

function buildGameInlinePayload(
  hand: [number, number, number],
  pickedIdx: number | null,
  doneCount: number,
  isDone: boolean
): { text: string; reply_markup: { inline_keyboard: Array<Array<Record<string, unknown>>> } } {
  const handKey = hand.join(',');
  const header = `❤️ <b>3 карты судьбы</b>  ·  Выполнено: <b>${doneCount}</b>`;

  if (pickedIdx === null || pickedIdx < 0 || pickedIdx > 2) {
    return {
      text: `${header}\n\nНажмите на любую карту, чтобы открыть задание дня:`,
      reply_markup: {
        inline_keyboard: [
          [
            { text: '❤️ Карта 1', callback_data: `game:p:${handKey}:0:${doneCount}` },
            { text: '❤️ Карта 2', callback_data: `game:p:${handKey}:1:${doneCount}` },
            { text: '❤️ Карта 3', callback_data: `game:p:${handKey}:2:${doneCount}` },
          ],
          [{ text: '🔄 Перетасовать', callback_data: `game:new:${doneCount}` }],
        ],
      },
    };
  }

  const card = GAME_CARDS_DECK[hand[pickedIdx]] || GAME_CARDS_DECK[0];
  return {
    text:
      `${header}\n\n` +
      `🃏 <b>Карта ${pickedIdx + 1}: ${escapeHtml(card[0])}</b>\n` +
      `${escapeHtml(card[1])}`,
    reply_markup: {
      inline_keyboard: [
        [
          isDone
            ? { text: '✅ Выполнено ✓', callback_data: 'cal:noop' }
            : {
                text: '✅ Выполнить',
                callback_data: `game:ok:${handKey}:${pickedIdx}:${doneCount + 1}`,
              },
          { text: '🔄 Новые карты', callback_data: `game:new:${doneCount}` },
        ],
      ],
    },
  };
}

async function sendCardsGame(
  botToken: string,
  chatId: number | string
): Promise<'widget' | 'inline_fallback'> {
  const widgetRes = await callTelegramApi(botToken, 'sendWidget', {
    chat_id: chatId,
    html: GAME_CARDS_WIDGET_HTML,
    caption: '❤️ 3 карты судьбы — вытяните задание дня',
  });

  if (widgetRes?.ok === true) {
    return 'widget';
  }

  // Fallback на интерактивную версию игры на Inline-кнопках, если sendWidget недоступен
  const hand = dealGameHand();
  const payload = buildGameInlinePayload(hand, null, 0, false);
  await callTelegramApi(botToken, 'sendMessage', {
    chat_id: chatId,
    text: payload.text,
    parse_mode: 'HTML',
    reply_markup: payload.reply_markup,
  });
  return 'inline_fallback';
}

const MONTH_NAMES_RU = [
  'Январь',
  'Февраль',
  'Март',
  'Апрель',
  'Май',
  'Июнь',
  'Июль',
  'Август',
  'Сентябрь',
  'Октябрь',
  'Ноябрь',
  'Декабрь',
];

const WEEKDAYS_RU = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

interface CalendarReminderItem {
  title: string;
  dueTime: string | null;
  status: string;
}

interface CalendarMonthView {
  y: number;
  m: number;
  sel: string;
  dots: Set<number>;
  items: CalendarReminderItem[];
}

interface UserCoupleContext {
  actorId: string;
  user: {
    id: string;
    name?: string | null;
    telegram_id?: number | null;
    couple_id?: string | null;
    timezone_offset?: number | null;
    notifications_enabled?: boolean | null;
  } | null;
  couple: {
    id: string;
    space_type?: string | null;
    user1_id: string;
    user2_id?: string | null;
    status: string;
  } | null;
}

/**
 * Инициализация Supabase-клиента с SERVICE_ROLE (как в api/db.ts)
 */
function getSupabaseAdmin(): SupabaseClient | null {
  let supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '';
  if (!supabaseUrl.startsWith('http://') && !supabaseUrl.startsWith('https://')) {
    supabaseUrl = 'https://uwbdtisxjzmnzkodiexo.supabase.co';
  }

  const supabaseKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.VITE_SUPABASE_SERVICE_ROLE_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    '';

  if (!supabaseUrl || !supabaseKey) {
    return null;
  }

  return createClient(supabaseUrl, supabaseKey);
}

/**
 * Единый вызов Telegram Bot API
 */
async function callTelegramApi(
  botToken: string,
  method: string,
  payload: Record<string, unknown>
): Promise<any> {
  try {
    const res = await fetch(`https://api.telegram.org/bot${botToken}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const json: any = await res.json().catch(() => null);
    if (!json || json.ok !== true) {
      const desc = String(json?.description || res.status);
      if (!desc.toLowerCase().includes('message is not modified')) {
        console.warn(`[telegram/webhook] ${method} failed:`, desc);
      }
    }
    return json;
  } catch (err) {
    console.warn(`[telegram/webhook] ${method} network error:`, err);
    return null;
  }
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function formatDateParts(year: number, monthIndex: number, day: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function formatDateDisplayRu(dateStr: string): string {
  const parsed = parseIsoDate(dateStr);
  if (!parsed) return dateStr;
  return `${String(parsed.d).padStart(2, '0')}.${String(parsed.m + 1).padStart(2, '0')}.${parsed.y}`;
}

function getLocalTodayParts(timezoneOffsetMin = 0): { y: number; m: number; d: number; dateStr: string } {
  const shifted = new Date(Date.now() + timezoneOffsetMin * 60 * 1000);
  const y = shifted.getUTCFullYear();
  const m = shifted.getUTCMonth();
  const d = shifted.getUTCDate();
  return { y, m, d, dateStr: formatDateParts(y, m, d) };
}

function parseIsoDate(dateStr: string): { y: number; m: number; d: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) return null;
  const y = Number(match[1]);
  const month1 = Number(match[2]);
  const d = Number(match[3]);
  if (month1 < 1 || month1 > 12 || d < 1 || d > 31) return null;
  const check = new Date(Date.UTC(y, month1 - 1, d));
  if (
    check.getUTCFullYear() !== y ||
    check.getUTCMonth() !== month1 - 1 ||
    check.getUTCDate() !== d
  ) {
    return null;
  }
  return { y, m: month1 - 1, d };
}

/**
 * Поиск пользователя tg_${tgUserId} и его активной пары
 */
async function findUserAndActiveCouple(
  supabase: SupabaseClient,
  tgUserId: number | string
): Promise<UserCoupleContext> {
  const actorId = `tg_${tgUserId}`;

  let { data: user } = await supabase
    .from('users')
    .select('id, name, telegram_id, couple_id, timezone_offset, notifications_enabled')
    .eq('id', actorId)
    .maybeSingle();

  if (!user && /^\d+$/.test(String(tgUserId))) {
    const { data: userByTgId } = await supabase
      .from('users')
      .select('id, name, telegram_id, couple_id, timezone_offset, notifications_enabled')
      .eq('telegram_id', Number(tgUserId))
      .maybeSingle();
    user = userByTgId;
  }

  const effectiveActorId = user?.id || actorId;
  let couple: UserCoupleContext['couple'] = null;

  if (user?.couple_id) {
    const { data: coupleById } = await supabase
      .from('couples')
      .select('id, space_type, user1_id, user2_id, status')
      .eq('id', user.couple_id)
      .neq('status', 'dissolved')
      .maybeSingle();
    if (coupleById) {
      couple = coupleById;
    }
  }

  if (!couple) {
    const { data: coupleByMember } = await supabase
      .from('couples')
      .select('id, space_type, user1_id, user2_id, status')
      .or(`user1_id.eq.${effectiveActorId},user2_id.eq.${effectiveActorId}`)
      .neq('status', 'dissolved')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (coupleByMember) {
      couple = coupleByMember;
    }
  }

  return { actorId: effectiveActorId, user: user || null, couple };
}

/**
 * Загрузка данных месяца и напоминаний на выбранный день для Inline-календаря
 */
async function loadCalendarMonthView(
  supabase: SupabaseClient,
  coupleId: string,
  year: number,
  monthIndex: number,
  selectedDate?: string
): Promise<CalendarMonthView> {
  const normalizedMonth = new Date(Date.UTC(year, monthIndex, 1));
  const y = normalizedMonth.getUTCFullYear();
  const m = normalizedMonth.getUTCMonth();
  const daysInMonth = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();

  const firstDayStr = formatDateParts(y, m, 1);
  const lastDayStr = formatDateParts(y, m, daysInMonth);

  let sel = firstDayStr;
  if (selectedDate) {
    const parsedSel = parseIsoDate(selectedDate);
    if (parsedSel && parsedSel.y === y && parsedSel.m === m) {
      sel = formatDateParts(parsedSel.y, parsedSel.m, parsedSel.d);
    }
  }

  const { data: reminders, error } = await supabase
    .from('reminders')
    .select('title, due_date, due_time, status')
    .eq('couple_id', coupleId)
    .gte('due_date', firstDayStr)
    .lte('due_date', lastDayStr)
    .order('due_time', { ascending: true, nullsFirst: false })
    .order('created_at', { ascending: true });

  if (error) {
    console.warn('[telegram/webhook] loadCalendarMonthView query error:', error.message);
  }

  const dots = new Set<number>();
  const items: CalendarReminderItem[] = [];

  for (const row of reminders || []) {
    const rowDate = typeof row.due_date === 'string' ? row.due_date.slice(0, 10) : '';
    const parsed = parseIsoDate(rowDate);
    if (!parsed || parsed.y !== y || parsed.m !== m) continue;

    dots.add(parsed.d);

    if (rowDate === sel) {
      const dueTime =
        typeof row.due_time === 'string' && /^\d{1,2}:\d{2}/.test(row.due_time.trim())
          ? row.due_time.trim().slice(0, 5)
          : null;
      const title = String(row.title || '').replace(/\s+/g, ' ').trim();
      if (title) {
        items.push({
          title,
          dueTime,
          status: String(row.status || 'pending'),
        });
      }
    }
  }

  return { y, m, sel, dots, items };
}

/**
 * Сборка текста и inline_keyboard для интерактивного календаря на кнопках
 */
function buildInlineCalendarPayload(
  view: CalendarMonthView,
  baseUrl: string
): { text: string; reply_markup: { inline_keyboard: Array<Array<Record<string, unknown>>> } } {
  const monthTitle = `${MONTH_NAMES_RU[view.m]} ${view.y}`;
  const selectedParsed = parseIsoDate(view.sel);
  const selectedDay = selectedParsed?.d ?? 1;

  const lines: string[] = [
    `📅 <b>Календарь Lovia — ${monthTitle}</b>`,
    '',
    `📌 <b>Планы на ${formatDateDisplayRu(view.sel)}:</b>`,
  ];

  if (view.items.length === 0) {
    lines.push('<i>Нет запланированных дел</i>');
  } else {
    const visible = view.items.slice(0, 8);
    for (const item of visible) {
      const prefix = item.status === 'completed' ? '✅' : '•';
      const timeStr = item.dueTime ? `<b>${escapeHtml(item.dueTime)}</b> — ` : '';
      lines.push(`${prefix} ${timeStr}${escapeHtml(item.title)}`);
    }
    if (view.items.length > visible.length) {
      lines.push(`<i>…и ещё ${view.items.length - visible.length}</i>`);
    }
  }

  const keyboard: Array<Array<Record<string, unknown>>> = [];

  // Шапка навигации по месяцам
  keyboard.push([
    { text: '‹', callback_data: `cal:m:-1:${view.y}:${view.m}` },
    { text: monthTitle, callback_data: 'cal:noop' },
    { text: '›', callback_data: `cal:m:1:${view.y}:${view.m}` },
  ]);

  // Дни недели
  keyboard.push(WEEKDAYS_RU.map((wd) => ({ text: wd, callback_data: 'cal:noop' })));

  // Сетка чисел месяца (7 колонок)
  const firstWeekday = (new Date(Date.UTC(view.y, view.m, 1)).getUTCDay() + 6) % 7;
  const daysInMonth = new Date(Date.UTC(view.y, view.m + 1, 0)).getUTCDate();

  let row: Array<Record<string, unknown>> = [];
  for (let i = 0; i < firstWeekday; i++) {
    row.push({ text: ' ', callback_data: 'cal:noop' });
  }

  for (let d = 1; d <= daysInMonth; d++) {
    const dateKey = formatDateParts(view.y, view.m, d);
    const hasDot = view.dots.has(d);
    const isSel = d === selectedDay;
    let label = String(d);
    if (isSel && hasDot) {
      label = `[${d}•]`;
    } else if (isSel) {
      label = `[${d}]`;
    } else if (hasDot) {
      label = `${d}•`;
    }

    row.push({ text: label, callback_data: `cal:d:${dateKey}` });

    if (row.length === 7) {
      keyboard.push(row);
      row = [];
    }
  }

  if (row.length > 0) {
    while (row.length < 7) {
      row.push({ text: ' ', callback_data: 'cal:noop' });
    }
    keyboard.push(row);
  }

  // Кнопки действий
  keyboard.push([
    { text: '➕ Напоминание', callback_data: `cal:add:${view.sel}` },
    { text: '✨ Открыть Lovia', web_app: { url: baseUrl } },
  ]);

  return {
    text: lines.join('\n'),
    reply_markup: { inline_keyboard: keyboard },
  };
}

/**
 * Отправка Inline-календаря на кнопках в чат
 */
async function sendInlineCalendar(
  botToken: string,
  supabase: SupabaseClient | null,
  chatId: number | string,
  tgUserId: number | string,
  baseUrl: string
): Promise<void> {
  if (!supabase) {
    await callTelegramApi(botToken, 'sendMessage', {
      chat_id: chatId,
      text: 'Сервис временно недоступен. Попробуйте чуть позже.',
    });
    return;
  }

  const context = await findUserAndActiveCouple(supabase, tgUserId);
  if (!context.couple) {
    await callTelegramApi(botToken, 'sendMessage', {
      chat_id: chatId,
      text: 'Сначала создайте или подключите пару в Lovia',
    });
    return;
  }

  const tzOffset = typeof context.user?.timezone_offset === 'number' ? context.user.timezone_offset : 0;
  const today = getLocalTodayParts(tzOffset);
  const view = await loadCalendarMonthView(supabase, context.couple.id, today.y, today.m, today.dateStr);
  const payload = buildInlineCalendarPayload(view, baseUrl);

  await callTelegramApi(botToken, 'sendMessage', {
    chat_id: chatId,
    text: payload.text,
    parse_mode: 'HTML',
    reply_markup: payload.reply_markup,
  });
}

/**
 * Извлечение времени (HH:MM) и заголовка из текста пользователя
 * Примеры: "Ужин в 20:00" -> { title: "Ужин", dueTime: "20:00" }
 *          "20:00 Ужин" -> { title: "Ужин", dueTime: "20:00" }
 */
function parseReminderInput(rawText: string): { title: string; dueTime: string | null } {
  const normalized = rawText.replace(/\s+/g, ' ').trim();
  const timeRegex = /(?:(?:^|\s)(?:в|к|на|at)\s+)?(\d{1,2}):(\d{2})(?=$|[\s.,!?)-])/i;
  const match = timeRegex.exec(normalized);

  if (!match) {
    return { title: normalized, dueTime: null };
  }

  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) {
    return { title: normalized, dueTime: null };
  }

  const dueTime = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
  const before = normalized.slice(0, match.index).trim();
  const after = normalized.slice(match.index + match[0].length).replace(/^[\s.,:-]+/, '').trim();
  const title = [before, after].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();

  return { title, dueTime };
}

/**
 * Извлечение чистого username/chat_id канала
 * Поддерживает форматы: @channel, channel, -1001234567890, https://t.me/channel, t.me/channel
 */
function normalizeChannelChatId(raw: string): string {
  let clean = raw.trim();
  if (!clean) return '';
  clean = clean.replace(/^(?:https?:\/\/)?t\.me\//i, '');
  clean = clean.replace(/^\/+|\/+$/g, '');
  if (clean.startsWith('@') || clean.startsWith('-')) {
    return clean;
  }
  if (/^\d+$/.test(clean)) {
    return `-100${clean}`;
  }
  return `@${clean}`;
}

/**
 * Получение ссылки на канал для подписки
 */
function getChannelUrl(): string {
  if (process.env.REQUIRED_CHANNEL_URL) {
    return process.env.REQUIRED_CHANNEL_URL.trim();
  }
  const channelId = process.env.REQUIRED_CHANNEL_ID?.trim() || '';
  if (!channelId) return 'https://t.me';
  if (channelId.startsWith('http://') || channelId.startsWith('https://')) {
    return channelId;
  }
  const clean = channelId.replace(/^(?:https?:\/\/)?t\.me\//i, '').replace(/^@/, '');
  if (!clean.startsWith('-') && clean.length > 0) {
    return `https://t.me/${clean}`;
  }
  return 'https://t.me';
}

/**
 * Проверка членства пользователя в обязательном Telegram-канале.
 * Если REQUIRED_CHANNEL_ID не задан — возвращает { subscribed: true }.
 */
export async function checkChannelSubscription(
  telegramUserId: number | string
): Promise<{ subscribed: boolean; error?: string }> {
  const channelRaw = process.env.REQUIRED_CHANNEL_ID?.trim();
  if (!channelRaw) {
    return { subscribed: true };
  }

  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  if (!botToken) {
    console.warn('[checkChannelSubscription] TELEGRAM_BOT_TOKEN not configured');
    return { subscribed: true };
  }

  const chatId = normalizeChannelChatId(channelRaw);
  if (!chatId) {
    return { subscribed: true };
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 5000);

  try {
    const url = `https://api.telegram.org/bot${botToken}/getChatMember?chat_id=${encodeURIComponent(chatId)}&user_id=${telegramUserId}`;
    const response = await fetch(url, { signal: controller.signal });
    clearTimeout(timeoutId);
    const data: any = await response.json();

    if (!data || !data.ok) {
      const errMsg = data?.description || 'Telegram API error';
      console.error(
        `[checkChannelSubscription] Telegram getChatMember error for user ${telegramUserId} in chat ${chatId}:`,
        errMsg
      );
      return { subscribed: false, error: errMsg };
    }

    const status = data.result?.status;
    const isMember = status === 'restricted' ? Boolean(data.result?.is_member) : false;

    if (['member', 'administrator', 'creator'].includes(status) || isMember) {
      return { subscribed: true };
    }

    return { subscribed: false };
  } catch (err: any) {
    clearTimeout(timeoutId);
    const isTimeout = err?.name === 'AbortError';
    const errMsg = isTimeout
      ? 'Превышено время ожидания ответа от Telegram (таймаут 5 сек)'
      : err?.message || 'Network error';
    console.error('[checkChannelSubscription] Network or runtime exception:', errMsg);
    return { subscribed: false, error: errMsg };
  }
}

/**
 * Обратная совместимость для сигнатуры checkUserSubscription(userId: number)
 */
export async function checkUserSubscription(userId: number): Promise<boolean> {
  const result = await checkChannelSubscription(userId);
  return result.subscribed;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  // Health-check / ping
  if (req.method === 'GET') {
    return res.status(200).json({ ok: true, status: 'Telegram webhook endpoint active' });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  try {
    const update = req.body;
    const botToken = process.env.TELEGRAM_BOT_TOKEN;
    const host = req.headers.host || '';
    const baseUrl = process.env.APP_URL || (host ? `https://${host}` : 'https://lovia.app');

    // =========================================================================
    // 1. Обработка callback_query (Inline-календарь на кнопках и проверка подписки)
    // =========================================================================
    const callbackQuery = update?.callback_query;
    if (callbackQuery) {
      const callbackData: string = callbackQuery.data || '';
      const cbUserId = callbackQuery.from?.id;
      const cbChatId = callbackQuery.message?.chat?.id;
      const cbMessageId = callbackQuery.message?.message_id;

      // Пустые ячейки и заголовки дней недели в Inline-календаре
      if (callbackData === 'cal:noop') {
        if (botToken) {
          await callTelegramApi(botToken, 'answerCallbackQuery', {
            callback_query_id: callbackQuery.id,
          });
        }
        return res.status(200).json({ ok: true });
      }

      // Открытие Inline-календаря по кнопке «📅 Календарь»
      if (callbackData === 'open_calendar') {
        if (botToken) {
          await callTelegramApi(botToken, 'answerCallbackQuery', {
            callback_query_id: callbackQuery.id,
          });
          if (cbChatId && cbUserId) {
            const supabase = getSupabaseAdmin();
            await sendInlineCalendar(botToken, supabase, cbChatId, cbUserId, baseUrl);
            await trackEvent(`tg_${cbUserId}`, 'bot_calendar_opened', { source: 'inline_button' });
          }
        }
        return res.status(200).json({ ok: true });
      }

      // Клик по дню в Inline-календаре: cal:d:YYYY-MM-DD
      if (callbackData.startsWith('cal:d:')) {
        if (botToken) {
          const dateStr = callbackData.slice('cal:d:'.length).trim();
          const parsed = parseIsoDate(dateStr);
          const supabase = getSupabaseAdmin();

          if (parsed && supabase && cbUserId && cbChatId && cbMessageId) {
            const context = await findUserAndActiveCouple(supabase, cbUserId);
            if (!context.couple) {
              await callTelegramApi(botToken, 'answerCallbackQuery', {
                callback_query_id: callbackQuery.id,
                text: 'Сначала создайте или подключите пару в Lovia',
                show_alert: true,
              });
              return res.status(200).json({ ok: true });
            }

            const view = await loadCalendarMonthView(
              supabase,
              context.couple.id,
              parsed.y,
              parsed.m,
              dateStr
            );
            const payload = buildInlineCalendarPayload(view, baseUrl);

            await callTelegramApi(botToken, 'editMessageText', {
              chat_id: cbChatId,
              message_id: cbMessageId,
              text: payload.text,
              parse_mode: 'HTML',
              reply_markup: payload.reply_markup,
            });
          }

          await callTelegramApi(botToken, 'answerCallbackQuery', {
            callback_query_id: callbackQuery.id,
          });
        }
        return res.status(200).json({ ok: true });
      }

      // Переключение месяца в Inline-календаре: cal:m:-1:Y:M или cal:m:1:Y:M
      const monthMatch = /^cal:m:(-?1):(\d{4}):(\d{1,2})$/.exec(callbackData);
      if (monthMatch) {
        if (botToken) {
          const delta = Number(monthMatch[1]);
          const reqYear = Number(monthMatch[2]);
          const reqMonth = Number(monthMatch[3]);
          const shifted = new Date(Date.UTC(reqYear, reqMonth + delta, 1));
          const nextY = shifted.getUTCFullYear();
          const nextM = shifted.getUTCMonth();
          const supabase = getSupabaseAdmin();

          if (supabase && cbUserId && cbChatId && cbMessageId) {
            const context = await findUserAndActiveCouple(supabase, cbUserId);
            if (!context.couple) {
              await callTelegramApi(botToken, 'answerCallbackQuery', {
                callback_query_id: callbackQuery.id,
                text: 'Сначала создайте или подключите пару в Lovia',
                show_alert: true,
              });
              return res.status(200).json({ ok: true });
            }

            const tzOffset =
              typeof context.user?.timezone_offset === 'number' ? context.user.timezone_offset : 0;
            const today = getLocalTodayParts(tzOffset);
            const targetDate =
              today.y === nextY && today.m === nextM
                ? today.dateStr
                : formatDateParts(nextY, nextM, 1);

            const view = await loadCalendarMonthView(
              supabase,
              context.couple.id,
              nextY,
              nextM,
              targetDate
            );
            const payload = buildInlineCalendarPayload(view, baseUrl);

            await callTelegramApi(botToken, 'editMessageText', {
              chat_id: cbChatId,
              message_id: cbMessageId,
              text: payload.text,
              parse_mode: 'HTML',
              reply_markup: payload.reply_markup,
            });
          }

          await callTelegramApi(botToken, 'answerCallbackQuery', {
            callback_query_id: callbackQuery.id,
          });
        }
        return res.status(200).json({ ok: true });
      }

      // Кнопка «➕ Напоминание» в Inline-календаре: cal:add:YYYY-MM-DD
      if (callbackData.startsWith('cal:add:')) {
        if (botToken) {
          const dateStr = callbackData.slice('cal:add:'.length).trim();
          const parsed = parseIsoDate(dateStr);

          await callTelegramApi(botToken, 'answerCallbackQuery', {
            callback_query_id: callbackQuery.id,
          });

          if (parsed && cbChatId && cbUserId) {
            const supabase = getSupabaseAdmin();
            if (!supabase) {
              await callTelegramApi(botToken, 'sendMessage', {
                chat_id: cbChatId,
                text: 'Сервис временно недоступен. Попробуйте чуть позже.',
              });
              return res.status(200).json({ ok: true });
            }

            const { couple } = await findUserAndActiveCouple(supabase, cbUserId);
            if (!couple) {
              await callTelegramApi(botToken, 'sendMessage', {
                chat_id: cbChatId,
                text: 'Сначала создайте или подключите пару в Lovia',
              });
            } else {
              await callTelegramApi(botToken, 'sendMessage', {
                chat_id: cbChatId,
                text:
                  `${FORCE_REPLY_PREFIX}${dateStr} (можно со временем, например: Ужин в 20:00).\n` +
                  `ID календаря: ${cbMessageId ?? ''}`,
                reply_markup: {
                  force_reply: true,
                  selective: true,
                },
              });
            }
          }
        }
        return res.status(200).json({ ok: true });
      }

      // Мини-игра «3 карты судьбы» (Inline-кнопки fallback)
      if (callbackData.startsWith('game:')) {
        if (botToken && cbChatId && cbMessageId) {
          const pickMatch = /^game:p:(\d+),(\d+),(\d+):([0-2]):(\d+)$/.exec(callbackData);
          const doneMatch = /^game:ok:(\d+),(\d+),(\d+):([0-2]):(\d+)$/.exec(callbackData);
          const newMatch = /^game:new:(\d+)$/.exec(callbackData);

          let payload: ReturnType<typeof buildGameInlinePayload> | null = null;
          let toastText: string | undefined;

          if (pickMatch) {
            const hand: [number, number, number] = [
              Number(pickMatch[1]),
              Number(pickMatch[2]),
              Number(pickMatch[3]),
            ];
            payload = buildGameInlinePayload(hand, Number(pickMatch[4]), Number(pickMatch[5]), false);
          } else if (doneMatch) {
            const hand: [number, number, number] = [
              Number(doneMatch[1]),
              Number(doneMatch[2]),
              Number(doneMatch[3]),
            ];
            payload = buildGameInlinePayload(hand, Number(doneMatch[4]), Number(doneMatch[5]), true);
            toastText = 'Задание выполнено ✓';
          } else if (newMatch) {
            const hand = dealGameHand();
            payload = buildGameInlinePayload(hand, null, Number(newMatch[1]), false);
          }

          if (payload) {
            await callTelegramApi(botToken, 'editMessageText', {
              chat_id: cbChatId,
              message_id: cbMessageId,
              text: payload.text,
              parse_mode: 'HTML',
              reply_markup: payload.reply_markup,
            });
          }

          await callTelegramApi(botToken, 'answerCallbackQuery', {
            callback_query_id: callbackQuery.id,
            ...(toastText ? { text: toastText } : {}),
          });
        }
        return res.status(200).json({ ok: true });
      }

      // Проверка обязательной подписки на канал
      if (callbackData === 'check_subscription' || callbackData.startsWith('check_subscription:')) {
        if (botToken && cbUserId) {
          const { subscribed } = await checkChannelSubscription(cbUserId);

          if (subscribed) {
            await callTelegramApi(botToken, 'answerCallbackQuery', {
              callback_query_id: callbackQuery.id,
              text: 'Спасибо за подписку! ❤️',
            });

            const startParam = callbackData.startsWith('check_subscription:')
              ? callbackData.slice('check_subscription:'.length)
              : '';
            const webAppUrl = startParam
              ? `${baseUrl}?startapp=${encodeURIComponent(startParam)}`
              : baseUrl;

            const firstName = callbackQuery.from?.first_name || '';
            const greeting = firstName ? `Привет, ${escapeHtml(firstName)}! ` : 'Привет! ';

            const welcomeText =
              `✨ <b>${greeting}Добро пожаловать в Lovia!</b>\n\n` +
              `Уютное пространство для двоих: совместные напоминания, список желаний, годовщины, памятные даты и фото-альбом свиданий.\n\n` +
              `Бот будет бережно напоминать вам о важных планах за 1 час, а также поздравлять с годовщинами.\n\n` +
              `Нажмите кнопку ниже, чтобы открыть Lovia ❤️`;

            const openMarkup = {
              inline_keyboard: [
                [
                  {
                    text: '✨ Открыть Lovia',
                    web_app: { url: webAppUrl },
                  },
                ],
                [
                  {
                    text: '📅 Календарь',
                    callback_data: 'open_calendar',
                  },
                ],
              ],
            };

            let edited = false;
            if (cbChatId && cbMessageId) {
              const editJson = await callTelegramApi(botToken, 'editMessageText', {
                chat_id: cbChatId,
                message_id: cbMessageId,
                text: welcomeText,
                parse_mode: 'HTML',
                reply_markup: openMarkup,
              });
              edited = editJson?.ok === true;
            }

            if (!edited && cbChatId) {
              await callTelegramApi(botToken, 'sendMessage', {
                chat_id: cbChatId,
                text: welcomeText,
                parse_mode: 'HTML',
                reply_markup: openMarkup,
              });
            }

            await trackEvent(`tg_${cbUserId}`, 'bot_sub_verified', {
              has_invite_param: Boolean(startParam),
            });
          } else {
            await callTelegramApi(botToken, 'answerCallbackQuery', {
              callback_query_id: callbackQuery.id,
              text: 'Вы ещё не подписались на канал. Подпишитесь и нажмите «Проверить подписку» ещё раз!',
              show_alert: true,
            });
          }
        }

        return res.status(200).json({ ok: true });
      }
    }

    // =========================================================================
    // 2. Обработка текстовых сообщений (ForceReply, /calendar, /start)
    // =========================================================================
    const message = update?.message;
    const chatId = message?.chat?.id;
    const text: string = message?.text || '';
    const fromUser = message?.from;

    // 2a. Ответ пользователя на ForceReply для создания напоминания из Inline-календаря
    const replyToText: string = message?.reply_to_message?.text || '';
    if (chatId && fromUser?.id && replyToText.startsWith(FORCE_REPLY_PREFIX)) {
      if (!botToken) {
        return res.status(200).json({ ok: true });
      }

      const supabase = getSupabaseAdmin();
      if (!supabase) {
        await callTelegramApi(botToken, 'sendMessage', {
          chat_id: chatId,
          text: 'Сервис временно недоступен. Попробуйте чуть позже.',
        });
        return res.status(200).json({ ok: true });
      }

      const dateMatch = /на\s+(\d{4}-\d{2}-\d{2})/.exec(replyToText);
      const calendarMsgMatch = /ID календаря:\s*(\d+)/.exec(replyToText);
      const dateStr = dateMatch?.[1] || '';
      const parsedDate = parseIsoDate(dateStr);
      const calendarMessageId = calendarMsgMatch ? Number(calendarMsgMatch[1]) : null;

      if (!parsedDate) {
        await callTelegramApi(botToken, 'sendMessage', {
          chat_id: chatId,
          text: 'Не удалось распознать дату напоминания. Откройте /calendar и попробуйте снова.',
        });
        return res.status(200).json({ ok: true });
      }

      const { title, dueTime } = parseReminderInput(text);
      if (!title) {
        await callTelegramApi(botToken, 'sendMessage', {
          chat_id: chatId,
          text:
            `${FORCE_REPLY_PREFIX}${dateStr} (укажите текст напоминания, например: Ужин в 20:00).\n` +
            `ID календаря: ${calendarMessageId ?? ''}`,
          reply_markup: { force_reply: true, selective: true },
        });
        return res.status(200).json({ ok: true });
      }

      const { actorId, user, couple } = await findUserAndActiveCouple(supabase, fromUser.id);
      if (!couple) {
        await callTelegramApi(botToken, 'sendMessage', {
          chat_id: chatId,
          text: 'Сначала создайте или подключите пару в Lovia',
        });
        return res.status(200).json({ ok: true });
      }

      const forUserId =
        couple.user1_id === actorId ? couple.user2_id || actorId : couple.user1_id;
      const reminderId = `rem-${crypto.randomUUID()}`;

      const { error: insertError } = await supabase.from('reminders').insert({
        id: reminderId,
        couple_id: couple.id,
        title,
        due_date: dateStr,
        due_time: dueTime,
        for_user_id: forUserId,
        created_by_id: actorId,
        status: 'pending',
        priority: 'medium',
      });

      if (insertError) {
        console.error('[telegram/webhook] Failed to insert reminder:', insertError.message);
        await callTelegramApi(botToken, 'sendMessage', {
          chat_id: chatId,
          text: 'Не удалось сохранить напоминание. Попробуйте ещё раз чуть позже.',
        });
        return res.status(200).json({ ok: true });
      }

      // Уведомляем партнёра в Telegram (если подключён и включены уведомления)
      const partnerId = couple.user1_id === actorId ? couple.user2_id : couple.user1_id;
      if (partnerId && partnerId !== actorId) {
        const { data: partner } = await supabase
          .from('users')
          .select('id, telegram_id, notifications_enabled')
          .eq('id', partnerId)
          .maybeSingle();

        if (partner?.telegram_id && partner.notifications_enabled !== false) {
          const isFriendship = couple.space_type === 'friendship';
          const senderName =
            user?.name?.trim() ||
            fromUser.first_name?.trim() ||
            (isFriendship ? 'Ваш друг' : 'Ваш партнёр');
          const timeSuffix = dueTime ? ` в ${dueTime}` : '';

          await callTelegramApi(botToken, 'sendMessage', {
            chat_id: partner.telegram_id,
            text:
              `🔔 <b>Новое напоминание в Lovia</b>\n\n` +
              `${escapeHtml(senderName)} добавил(а): <b>${escapeHtml(title)}</b>\n` +
              `📅 ${dateStr}${timeSuffix}`,
            parse_mode: 'HTML',
            reply_markup: {
              inline_keyboard: [
                [
                  {
                    text: '✨ Открыть Lovia',
                    web_app: { url: baseUrl },
                  },
                ],
              ],
            },
          });
        }
      }

      // Обновляем исходное сообщение Inline-календаря свежими данными
      if (calendarMessageId) {
        const view = await loadCalendarMonthView(
          supabase,
          couple.id,
          parsedDate.y,
          parsedDate.m,
          dateStr
        );
        const payload = buildInlineCalendarPayload(view, baseUrl);
        await callTelegramApi(botToken, 'editMessageText', {
          chat_id: chatId,
          message_id: calendarMessageId,
          text: payload.text,
          parse_mode: 'HTML',
          reply_markup: payload.reply_markup,
        });
      }

      await callTelegramApi(botToken, 'sendMessage', {
        chat_id: chatId,
        text: `✅ Напоминание добавлено на ${formatDateDisplayRu(dateStr)}!`,
      });

      return res.status(200).json({ ok: true });
    }

    // 2b. Команда /game — мини-игра «3 карты судьбы» (сначала HTML-виджет sendWidget, с fallback на Inline-кнопки)
    if (chatId && /^\/game(?:@\w+)?(?:\s|$)/i.test(text.trim())) {
      if (!botToken) {
        return res.status(200).json({ ok: true });
      }
      const mode = await sendCardsGame(botToken, chatId);
      if (fromUser?.id) {
        await trackEvent(`tg_${fromUser.id}`, 'bot_game_opened', { game: '3_cards', mode });
      }
      return res.status(200).json({ ok: true });
    }

    // 2c. Команда /calendar — отправка Inline-календаря на кнопках
    if (chatId && /^\/calendar(?:@\w+)?(?:\s|$)/i.test(text.trim())) {
      if (!botToken || !fromUser?.id) {
        return res.status(200).json({ ok: true });
      }
      const supabase = getSupabaseAdmin();
      await sendInlineCalendar(botToken, supabase, chatId, fromUser.id, baseUrl);
      await trackEvent(`tg_${fromUser.id}`, 'bot_calendar_opened', { source: 'command' });
      return res.status(200).json({ ok: true });
    }

    // 2d. Команда /start
    if (chatId && text.startsWith('/start')) {
      const startParam = text.replace(/^\/start(?:@\w+)?/i, '').trim();
      const webAppUrl = startParam
        ? `${baseUrl}?startapp=${encodeURIComponent(startParam)}`
        : baseUrl;

      const firstName = fromUser?.first_name || '';
      const greeting = firstName ? `Привет, ${escapeHtml(firstName)}! ` : 'Привет! ';

      if (!botToken) {
        console.warn('[telegram/webhook] TELEGRAM_BOT_TOKEN not configured. Skipped sending message.');
        return res.status(200).json({ ok: true });
      }

      // Проверка обязательной подписки на канал
      const userId = fromUser?.id;
      const { subscribed } = userId ? await checkChannelSubscription(userId) : { subscribed: true };

      if (subscribed) {
        const replyText =
          `✨ <b>${greeting}Добро пожаловать в Lovia!</b>\n\n` +
          `Уютное пространство для двоих: совместные напоминания, список желаний, годовщины, памятные даты и фото-альбом свиданий.\n\n` +
          `Бот будет бережно напоминать вам о важных планах за 1 час, а также поздравлять с годовщинами.\n\n` +
          `Нажмите кнопку ниже, чтобы открыть Lovia ❤️`;

        await callTelegramApi(botToken, 'sendMessage', {
          chat_id: chatId,
          text: replyText,
          parse_mode: 'HTML',
          reply_markup: {
            inline_keyboard: [
              [
                {
                  text: '✨ Открыть Lovia',
                  web_app: { url: webAppUrl },
                },
              ],
              [
                {
                  text: '📅 Календарь',
                  callback_data: 'open_calendar',
                },
              ],
            ],
          },
        });
      } else {
        const promptText =
          `✨ <b>${greeting}Добро пожаловать в Lovia!</b>\n\n` +
          `Чтобы открыть Lovia, подпишитесь на наш канал — там публикуются обновления, идеи и новости приложения 👇`;

        const channelUrl = getChannelUrl();
        const callbackData =
          startParam && startParam.length <= 40
            ? `check_subscription:${startParam}`
            : 'check_subscription';

        await callTelegramApi(botToken, 'sendMessage', {
          chat_id: chatId,
          text: promptText,
          parse_mode: 'HTML',
          reply_markup: {
            inline_keyboard: [
              [
                {
                  text: '📢 Подписаться на канал',
                  url: channelUrl,
                },
              ],
              [
                {
                  text: '✅ Проверить подписку',
                  callback_data: callbackData,
                },
              ],
            ],
          },
        });
      }

      if (userId) {
        await trackEvent(`tg_${userId}`, 'bot_start', {
          has_invite_param: Boolean(startParam),
          is_subscribed: subscribed,
        });
      }
    }

    // Всегда возвращаем 200 OK в Telegram, чтобы вебхук не застревал в повторах
    return res.status(200).json({ ok: true });
  } catch (err: any) {
    console.error('[telegram/webhook] Webhook processing error:', err);
    return res.status(200).json({ ok: true, error: err.message });
  }
}
