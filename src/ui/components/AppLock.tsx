import { registerPlugin } from '@capacitor/core';
import { useEffect, useState } from 'react';
import { useApp } from '../context';

type State = { available: boolean; enabled: boolean };
const lock = registerPlugin<{ status(): Promise<State>; toggle(): Promise<State> }>('AppLock');

export function AppLock() {
  const { lang, toast } = useApp();
  const [state, setState] = useState<State>();
  useEffect(() => { lock.status().then(setState).catch(() => undefined); }, []);
  if (!state?.available) return null;
  const fa = lang === 'fa';
  const label = fa ? 'قفل برنامه' : 'App lock';
  return <div className="card">
    <div className="card-row">
      <div className="grow">{label}
        <small>{fa ? 'با اثر انگشت یا رمز گوشی باز کنید. ابزارک، اعلان‌ها و فایل‌ها قفل نمی‌شوند.' :
          'Use biometrics or your device credential. Widgets, notifications and files remain visible.'}</small>
      </div>
      <button className="switch" role="switch" aria-checked={state.enabled} aria-label={label}
        onClick={() => lock.toggle().then(setState).catch(() => toast(fa ? 'قفل تغییر نکرد.' : 'Lock unchanged.'))} />
    </div>
  </div>;
}
