import { useEffect, useMemo, useState } from 'react';
import { addDays, parseISO, toSolar, weekday } from '../../core/dates';
import { digits, formatDay, shortWeekday } from '../../i18n';
import { useApp } from '../context';

const timerKey = 'focus-v1';
const initial = { end: 0, remaining: 1500, minutes: 25 };
export function Focus() {
  const { lang } = useApp();
  const fa = lang === 'fa';
  const [timer, setTimer] = useState<typeof initial>(() => JSON.parse(localStorage.getItem(timerKey) || 'null') ?? initial);
  const [now, setNow] = useState(Date.now);
  const [expanded, expand] = useState(!!timer.end || timer.remaining !== timer.minutes * 60);
  const left = timer.end ? Math.max(0, Math.ceil((timer.end - now) / 1000)) : timer.remaining;
  useEffect(() => {
    localStorage.setItem(timerKey, JSON.stringify(timer));
    if (!timer.end) return;
    const update = () => {
      const time = Date.now();
      setNow(time);
      if (time >= timer.end) setTimer({ ...timer, end: 0, remaining: 0 });
    };
    const interval = setInterval(update, 1000);
    document.addEventListener('visibilitychange', update);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', update);
    };
  }, [timer]);
  function toggle() {
    const time = Date.now();
    setNow(time);
    setTimer({ ...timer, remaining: left, end: timer.end ? 0 : time + left * 1000 });
  }
  const clock = [Math.floor(left / 60), left % 60].map(n => String(n).padStart(2, '0')).join(':');
  return <div className="focus">
    <button aria-expanded={expanded} onClick={() => expand(!expanded)}>
      {fa ? 'تمرکز' : 'Focus'} · <b role="timer" dir="ltr">{digits(lang, clock)}</b>
    </button>
    {expanded && <div>
      {left > 0 ? <button onClick={toggle}>{timer.end ? (fa ? 'مکث' : 'Pause') : (fa ? 'شروع' : 'Start')}</button>
        : <span role="status">{fa ? 'پایان' : 'Finished'}</span>}
      <button onClick={() => setTimer(initial)}>{fa ? 'از نو' : 'Reset'}</button>
      {!timer.end && <button onClick={() => setTimer({ end: 0, remaining: 300, minutes: 5 })}>{fa ? 'استراحت' : 'Break'}</button>}
    </div>}
  </div>;
}

export function Planner() {
  const { core, lang, tick, openEditor, t } = useApp();
  const today = core.today();
  const [selected, select] = useState('');
  const days = useMemo(() => {
    const items = core.occurrences(today, addDays(today, 7));
    return Array.from({ length: 8 }, (_, offset) => {
      const date = addDays(today, offset);
      return { date, items: items.filter(item => item.date === date) };
    });
  }, [core, today, tick]);
  const week = days.slice(0, 7);
  const day = week.find(d => d.date === selected);
  const lightest = days.slice(1).reduce((a,b) => a.items.length <= b.items.length ? a : b);
  return <>
    <div className="week">
      {week.map(({ date, items }) => <button key={date} aria-label={formatDay(lang, date)}
        aria-pressed={date === (day?.date ?? today)} onClick={() => select(date === selected ? '' : date)}>
        {shortWeekday(lang, weekday(date))}
        <b>{digits(lang, (lang === 'fa' ? toSolar(date) : parseISO(date)).d)}</b>
        <span aria-hidden="true">{'•'.repeat(Math.min(items.length, 3))}</span>
      </button>)}
    </div>
    {day && <section className="plan">
      <strong>{formatDay(lang, selected)}</strong>
      <small>{formatDay(lang === 'fa' ? 'en' : 'fa', selected)}</small>
      {day.items.map(({task}) => <button key={task.id} onClick={() => openEditor({taskId:task.id})}>{task.title}</button>)}
      {!day.items.length && <p>{t.nothingThatDay}</p>}
      <button onClick={() => openEditor({defaults:{due:selected}})}>＋ {formatDay(lang, selected)}</button>
    </section>}
    <div className="suggest">
      <button onClick={() => openEditor({defaults:{due:today,repeat:{kind:'daily'}}})}>
        ＋ {lang === 'fa' ? 'عادت روزانه' : 'Daily habit'}
      </button>
      <button onClick={() => openEditor({defaults:{due:lightest.date}})}>
        {lang === 'fa' ? 'خلوت‌ترین روز' : 'Lightest day'} · {shortWeekday(lang, weekday(lightest.date))}
      </button>
    </div>
  </>;
}
