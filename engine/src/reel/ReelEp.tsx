import React from 'react';
import {AbsoluteFill, Img, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';

// Reel engine: cut-out cartoon actors over painted backgrounds, plus the overlay items the story needs
// (stamps, paper, code card, trace table, countdown ring, option cards). Everything is driven by props.json,
// which tools/make_reel.py writes from a spec. Times inside a shot are seconds from the shot start.

const F = 'Bahnschrift, sans-serif';
const MONO = 'Consolas, "Courier New", monospace';
const NAVY = '#1b2a4a';
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const eo = (x: number) => 1 - Math.pow(1 - clamp(x), 3);
const pop = (x: number) => {
  x = clamp(x);
  if (x <= 0) return 0;
  return 1 + 2.7 * Math.pow(x - 1, 3) + 1.7 * Math.pow(x - 1, 2);
};

export type Actor = {
  who: string; sprite: number; x: number; y: number; h: number; flip?: boolean;
  from?: number; to?: number; enter?: 'left' | 'right' | 'up' | 'pop' | 'fade'; bob?: number; shake?: number;
  top?: boolean; sw?: [number, number][]; shadow?: boolean; tilt?: number; hmap?: Record<string, number>;
};
export type Item = {kind: string; from: number; to?: number; [k: string]: any};
export type Shot = {
  start: number; end: number; bg: string; zoom?: [number, number]; pan?: [number, number]; tint?: string; dim?: number;
  actors: Actor[]; items: Item[]; hud?: {label?: string; days?: number; unit?: string; chip?: string; chipBad?: boolean; rule?: string; hide?: boolean};
};
export type ReelProps = {duration: number; shots: Shot[]; subs: {start: number; end: number; text: string; who?: string}[]};

const sp = (who: string, i: number) => staticFile(`assets/cutouts/${who}/${String(i).padStart(2, '0')}.png`);

const ActorView: React.FC<{a: Actor; t: number; dur: number}> = ({a, t, dur}) => {
  const from = a.from ?? 0;
  const to = a.to ?? dur;
  if (t < from || t > to) return null;
  const lt = t - from;
  let idx = a.sprite;
  let hop = 0;
  for (const [st, si] of a.sw ?? []) if (t >= st) { idx = si; hop = clamp(1 - (t - st) / 0.18); }
  let dx = 0, dy = 0, sc = 1, op = 1;
  const e = eo(lt / 0.38);
  if (a.enter === 'left') dx = -(1 - e) * 700;
  if (a.enter === 'right') dx = (1 - e) * 700;
  if (a.enter === 'up') dy = (1 - e) * 500;
  if (a.enter === 'pop') sc = pop(lt / 0.3);
  if (a.enter === 'fade') op = e;
  if (a.bob) dy -= Math.abs(Math.sin(lt * 7)) * a.bob;
  if (a.shake) dx += Math.sin(lt * 70) * a.shake * Math.max(0, 1 - lt / 1.2);
  sc *= 1 + 0.07 * hop;
  const h = a.hmap?.[String(idx)] ?? a.h;
  return (
    <div style={{position: 'absolute', left: a.x, top: a.y, width: 0, height: 0, opacity: op}}>
      {a.shadow !== false && (
        <div style={{position: 'absolute', left: -h * 0.28, top: -h * 0.03, width: h * 0.56, height: h * 0.07, borderRadius: '50%', background: 'rgba(0,0,0,0.28)', filter: 'blur(6px)'}} />
      )}
      <Img
        src={sp(a.who, idx)}
        style={{
          position: 'absolute', left: 0, bottom: 0, height: h, width: 'auto',
          transform: `translate(calc(-50% + ${dx}px), ${dy}px) scale(${a.flip ? -sc : sc}, ${sc}) rotate(${a.tilt ?? 0}deg)`,
          transformOrigin: '50% 100%',
        }}
      />
    </div>
  );
};

const Stamp: React.FC<{it: Item; t: number}> = ({it, t}) => {
  const k = clamp(t / 0.14);
  const sc = 3 - 2 * eo(k) + (t < 0.35 ? 0.04 * Math.sin(t * 80) : 0);
  const col = it.color ?? '#d9262c';
  return (
    <div style={{position: 'absolute', left: it.x, top: it.y, transform: `translate(-50%,-50%) rotate(${it.rot ?? -8}deg) scale(${sc})`, opacity: clamp(t / 0.06)}}>
      <div style={{border: `14px solid ${col}`, borderRadius: 22, padding: '6px 34px', color: col, fontFamily: F, fontWeight: 900, fontSize: it.size ?? 150, letterSpacing: 4, background: 'rgba(255,255,255,0.18)', whiteSpace: 'nowrap'}}>{it.text}</div>
    </div>
  );
};

const Paper: React.FC<{it: Item; t: number}> = ({it, t}) => {
  const drop = pop(t / 0.3);
  const y = -(1 - drop) * 1100;
  const psc = it.scale ?? 1;
  return (
    <div style={{position: 'absolute', left: it.x ?? 540, top: (it.y ?? 800) + y, transform: `translate(-50%,-50%) rotate(${it.rot ?? -4}deg) scale(${psc})`, width: it.w ?? 600, height: it.hgt ?? 760, background: '#fbfaf3', borderRadius: 10, boxShadow: '0 24px 50px rgba(0,0,0,0.45)', border: '4px solid #d8d4c4', fontFamily: F}}>
      <div style={{padding: '34px 40px 0', fontWeight: 800, fontSize: 40, color: '#334', letterSpacing: 2}}>{it.title ?? 'MOCK TEST'}</div>
      {[0, 1, 2, 3, 4, 5].map((i) => <div key={i} style={{margin: '26px 40px 0', height: 8, borderRadius: 4, background: '#d6dae6', width: `${88 - (i % 3) * 14}%`}} />)}
      <div style={{position: 'absolute', right: 34, bottom: 30, fontWeight: 900, fontSize: it.size ?? 190, color: it.color ?? '#d9262c', transform: 'rotate(-6deg)'}}>{it.score}</div>
    </div>
  );
};

const CodeCard: React.FC<{it: Item; t: number}> = ({it, t}) => {
  let val: string = it.nums?.[0]?.[1] ?? '5';
  let changedAt = -99;
  for (const [ts, v] of it.nums ?? []) if (t >= ts && v !== val) { val = v; changedAt = ts; }
  const since = t - changedAt;
  const glow = since >= 0 && since < 1.2 ? 1 - since / 1.2 : 0;
  const hint = it.hint && t >= it.hint[0] && t < it.hint[1] ? 0.5 + 0.5 * Math.sin(t * 22) : 0;
  const lines = ['total ← 0', 'FOR i ← 1 TO §', '    total ← total + i', 'NEXT i', 'OUTPUT total'];
  const sc = pop(t / 0.3) * (it.scale ?? 1);
  const kw = (s: string) => s.replace(/\b(FOR|TO|NEXT|OUTPUT)\b/g, '\u0001$1\u0002');
  return (
    <div style={{position: 'absolute', left: it.x ?? 540, top: it.y ?? 800, transform: `translate(-50%,-50%) scale(${sc})`, width: 900, background: '#0e1730', borderRadius: 30, border: '6px solid #3b5bdb', padding: '30px 44px', boxShadow: '0 20px 50px rgba(0,0,0,0.5)'}}>
      <div style={{fontFamily: F, fontWeight: 800, fontSize: 30, color: '#8fa3d6', letterSpacing: 4, marginBottom: 14}}>{it.title ?? 'PSEUDOCODE'}</div>
      {lines.map((ln, i) => {
        const parts = ln.split('§');
        const isN = ln.includes('§');
        const render = (s: string) => kw(s).split(/(\u0001[^\u0002]*\u0002)/).map((p, j) => p.startsWith('\u0001') ? <span key={j} style={{color: '#ff9f43'}}>{p.slice(1, -1)}</span> : <span key={j}>{p}</span>);
        return (
          <div key={i} style={{fontFamily: MONO, fontWeight: 700, fontSize: 60, color: '#e8ecff', lineHeight: 1.38, whiteSpace: 'pre'}}>
            {isN ? (<>{render(parts[0])}<span style={{display: 'inline-block', padding: '0 14px', borderRadius: 12, background: `rgba(255,214,10,${0.15 + glow * 0.85})`, color: glow > 0.3 ? '#1b1b1b' : '#ffd60a', outline: hint ? `5px solid rgba(255,90,74,${hint})` : 'none', transform: `scale(${1 + glow * 0.25})`}}>{val}</span>{render(parts[1])}</>) : render(ln)}
          </div>
        );
      })}
    </div>
  );
};

const SumCard: React.FC<{it: Item; t: number}> = ({it, t}) => {
  let val: string = it.nums?.[0]?.[1] ?? '5';
  let changedAt = -99;
  for (const [ts, v] of it.nums ?? []) if (t >= ts && v !== val) { val = v; changedAt = ts; }
  const since = t - changedAt;
  const glow = since >= 0 && since < 1.2 ? 1 - since / 1.2 : 0;
  const hint = it.hint && t >= it.hint[0] && t < it.hint[1] ? 0.5 + 0.5 * Math.sin(t * 22) : 0;
  const sc = pop(t / 0.3) * (it.scale ?? 1);
  const answer = val === '5' ? '15' : '?';
  return (
    <div style={{position: 'absolute', left: it.x ?? 540, top: it.y ?? 800, transform: `translate(-50%,-50%) scale(${sc})`, width: 940, background: '#fbfaf3', borderRadius: 30, border: '8px solid #2b3a63', padding: '26px 30px 34px', boxShadow: '0 20px 50px rgba(0,0,0,0.5)', textAlign: 'center', fontFamily: F}}>
      <div style={{fontWeight: 800, fontSize: 34, color: '#5a6485', letterSpacing: 4, marginBottom: 6}}>{it.title ?? 'ADD IT ALL UP'}</div>
      <div style={{fontWeight: 900, fontSize: 92, color: '#1b2a4a', whiteSpace: 'nowrap'}}>
        1 + 2 + 3 + … + <span style={{display: 'inline-block', padding: '0 16px', borderRadius: 16, background: `rgba(255,214,10,${0.2 + glow * 0.8})`, color: '#1b1b1b', outline: hint ? `6px solid rgba(255,90,74,${hint})` : 'none', transform: `scale(${1 + glow * 0.22})`}}>{val}</span>
      </div>
      <div style={{fontWeight: 900, fontSize: 130, color: answer === '?' ? '#d9262c' : '#1a8f4a', marginTop: 6}}>= {answer}</div>
    </div>
  );
};

const Ring: React.FC<{it: Item; t: number}> = ({it, t}) => {
  const total = it.secs ?? 3;
  const p = clamp(t / total);
  const left = Math.max(0, Math.ceil(total - t));
  const R = 170, C = 2 * Math.PI * R;
  return (
    <div style={{position: 'absolute', left: it.x ?? 540, top: it.y ?? 1120, transform: 'translate(-50%,-50%)', width: 420, height: 420, opacity: clamp(t / 0.15)}}>
      <svg width={420} height={420} viewBox="0 0 420 420">
        <circle cx={210} cy={210} r={R} fill="rgba(8,16,40,0.8)" stroke="#31406b" strokeWidth={26} />
        <circle cx={210} cy={210} r={R} fill="none" stroke={p > 0.66 ? '#ff5a4a' : '#ffd60a'} strokeWidth={26} strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * p} transform="rotate(-90 210 210)" />
        <text x={210} y={265} textAnchor="middle" fontFamily={F} fontWeight={900} fontSize={190} fill="#fff">{left}</text>
      </svg>
    </div>
  );
};

const Trace: React.FC<{it: Item; t: number}> = ({it, t}) => {
  const rows: [number | string, number | string][] = it.rows ?? [];
  const per = it.per ?? 0.55;
  const shown = Math.min(rows.length, Math.floor(t / per) + (t >= 0 ? 0 : 0));
  const circ = eo((t - rows.length * per - 0.1) / 0.3);
  const rh = 104;
  return (
    <div style={{position: 'absolute', left: it.x ?? 540, top: it.y ?? 820, transform: 'translate(-50%,-50%)', width: 760, background: '#fbfaf3', borderRadius: 22, border: '6px solid #2b3a63', boxShadow: '0 20px 50px rgba(0,0,0,0.5)', fontFamily: F, overflow: 'visible', opacity: clamp(t / 0.12)}}>
      <div style={{display: 'flex', background: '#2b3a63', color: '#fff', fontWeight: 800, fontSize: 44, letterSpacing: 4, borderRadius: '12px 12px 0 0'}}>
        <div style={{flex: 1, padding: '14px 0', textAlign: 'center'}}>{(it.heads ?? ['i', 'total'])[0]}</div><div style={{flex: 1, padding: '14px 0', textAlign: 'center'}}>{(it.heads ?? ['i', 'total'])[1]}</div>
      </div>
      {rows.map((r, i) => {
        const on = i < shown;
        const k = clamp((t - i * per) / 0.22);
        return (
          <div key={i} style={{display: 'flex', height: rh, alignItems: 'center', borderTop: '3px solid #d6dae6', opacity: on ? 1 : 0, transform: `translateX(${(1 - eo(k)) * -60}px)`}}>
            <div style={{flex: 1, textAlign: 'center', fontSize: 70, fontWeight: 800, color: '#223'}}>{r[0]}</div>
            <div style={{flex: 1, textAlign: 'center', fontSize: 70, fontWeight: 900, color: i === rows.length - 1 ? '#1a8f4a' : '#223'}}>{r[1]}</div>
          </div>
        );
      })}
      {circ > 0 && (
        <svg style={{position: 'absolute', left: 0, top: 0, width: '100%', height: '100%', overflow: 'visible'}} viewBox={`0 0 760 ${rows.length * rh + 74}`} preserveAspectRatio="none">
          <ellipse cx={570} cy={74 + (rows.length - 0.5) * rh} rx={170} ry={rh * 0.62} fill="none" stroke="#d9262c" strokeWidth={9} strokeDasharray={900} strokeDashoffset={900 * (1 - circ)} />
        </svg>
      )}
    </div>
  );
};

const Cards: React.FC<{it: Item; t: number}> = ({it, t}) => {
  const all: {letter: string; title: string; sub: string; color: string}[] = it.cards ?? [];
  const list = it.slot !== undefined ? [it.card] : all;
  const base = it.slot ?? 0;
  const gap = 36, ch = 250;
  const nCards = it.n ?? list.length;
  const top = (it.y ?? 900) - (nCards * ch + (nCards - 1) * gap) / 2;
  return (
    <>
      {list.map((c: any, i: number) => {
        i = i + base;
        const k = eo((t - (it.slot !== undefined ? 0 : i * (it.stagger ?? 0.5))) / 0.4);
        return (
          <div key={i} style={{position: 'absolute', left: 90, top: top + i * (ch + gap), width: 900, height: ch, borderRadius: 30, background: '#fbfaf3', border: `8px solid ${c.color}`, boxShadow: '0 16px 40px rgba(0,0,0,0.45)', display: 'flex', alignItems: 'center', transform: `translateX(${(1 - k) * 1100}px)`, fontFamily: F}}>
            <div style={{width: 150, height: '100%', background: c.color, borderRadius: '14px 0 0 14px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 120, fontWeight: 900, color: '#fff'}}>{c.letter}</div>
            <div style={{padding: '0 190px 0 30px', flex: 1}}>
              <div style={{fontSize: 46, fontWeight: 900, color: '#1b2a4a', lineHeight: 1.1}}>{c.title}</div>
              <div style={{fontSize: 34, fontWeight: 700, color: '#5a6485', marginTop: 10, lineHeight: 1.15}}>{c.sub}</div>
            </div>
          </div>
        );
      })}
    </>
  );
};

const Banner: React.FC<{it: Item; t: number}> = ({it, t}) => {
  const k = pop(t / 0.3);
  return (
    <div style={{position: 'absolute', left: 540, top: it.y ?? 520, transform: `translate(-50%,-50%) scale(${k}) rotate(${it.rot ?? 0}deg)`, background: it.bg ?? '#d9262c', color: it.color ?? '#fff', fontFamily: F, fontWeight: 900, fontSize: it.size ?? 60, padding: '18px 38px', borderRadius: 18, letterSpacing: 2, whiteSpace: 'nowrap', boxShadow: '0 10px 28px rgba(0,0,0,0.4)', textAlign: 'center', lineHeight: 1.1}}>
      {String(it.text).split('\n').map((l, i) => <div key={i}>{l}</div>)}
    </div>
  );
};

const Title: React.FC<{it: Item; t: number}> = ({it, t}) => {
  const k = pop(t / 0.35);
  return (
    <div style={{position: 'absolute', left: 540, top: it.y ?? 640, transform: `translate(-50%,-50%) scale(${k})`, textAlign: 'center', fontFamily: F, fontWeight: 900}}>
      <div style={{whiteSpace: 'nowrap', fontSize: it.size ?? 150, color: '#fff', WebkitTextStroke: '14px #0a1230', paintOrder: 'stroke fill', letterSpacing: 6}}>{it.text}</div>
      {it.sub ? <div style={{fontSize: 58, color: '#ffd60a', WebkitTextStroke: '10px #0a1230', paintOrder: 'stroke fill', marginTop: 6}}>{it.sub}</div> : null}
    </div>
  );
};

const Bubble: React.FC<{it: Item; t: number}> = ({it, t}) => {
  const k = pop(t / 0.28);
  return (
    <div style={{position: 'absolute', left: it.x, top: it.y, transform: `translate(-50%,-50%) scale(${k}) rotate(${it.rot ?? 0}deg)`, background: it.bg ?? '#fff', border: '8px solid #0a1230', borderRadius: 34, padding: '16px 30px', fontFamily: F, fontWeight: 900, fontSize: it.size ?? 60, color: it.color ?? '#0a1230', whiteSpace: 'nowrap', textAlign: 'center', lineHeight: 1.1, boxShadow: '0 10px 24px rgba(0,0,0,0.35)'}}>
      {it.text}
    </div>
  );
};

const Note: React.FC<{it: Item; t: number}> = ({it, t}) => {
  const k = pop(t / 0.3);
  return (
    <div style={{position: 'absolute', left: it.x, top: it.y, width: it.w ?? 360, transform: `translate(-50%,-50%) scale(${k}) rotate(${it.rot ?? -5}deg)`, background: it.bg ?? '#ffe45e', padding: '26px 24px', fontFamily: F, fontWeight: 800, fontSize: it.size ?? 44, color: '#3a2f00', textAlign: 'center', lineHeight: 1.1, boxShadow: '0 12px 26px rgba(0,0,0,0.4)'}}>
      {it.text}
    </div>
  );
};

const Calendar: React.FC<{it: Item; t: number}> = ({it, t}) => {
  const k = pop(t / 0.3);
  return (
    <div style={{position: 'absolute', left: it.x, top: it.y, transform: `translate(-50%,-50%) scale(${k}) rotate(${it.rot ?? 4}deg)`, width: 380, background: '#fff', borderRadius: 16, border: '6px solid #0a1230', fontFamily: F, overflow: 'hidden', boxShadow: '0 12px 28px rgba(0,0,0,0.4)'}}>
      <div style={{background: '#d9262c', color: '#fff', fontWeight: 900, fontSize: 40, textAlign: 'center', padding: '8px 0', letterSpacing: 4}}>{it.head ?? 'DEADLINE'}</div>
      <div style={{textAlign: 'center', fontWeight: 900, fontSize: 190, color: '#0a1230', lineHeight: 1.0, padding: '6px 0 0'}}>{it.days ?? 10}</div>
      <div style={{textAlign: 'center', fontWeight: 800, fontSize: 38, color: '#5a6485', paddingBottom: 14, letterSpacing: 4}}>{it.unit ?? 'DAYS LEFT'}</div>
    </div>
  );
};

const Label: React.FC<{it: Item; t: number}> = ({it, t}) => (
  <div style={{position: 'absolute', left: it.x ?? 540, top: it.y, transform: `translate(-50%,-50%) scale(${pop(t / 0.25)}) rotate(${it.rot ?? 0}deg)`, fontFamily: F, fontWeight: 900, fontSize: it.size ?? 70, color: it.color ?? '#fff', WebkitTextStroke: `${it.stroke ?? 12}px #0a1230`, paintOrder: 'stroke fill', textAlign: 'center', lineHeight: 1.05, whiteSpace: 'pre', letterSpacing: 2}}>{it.text}</div>
);

const Tick: React.FC<{it: Item; t: number}> = ({it, t}) => {
  const k = eo(t / 0.2);
  return (
    <div style={{position: 'absolute', left: it.x, top: it.y, transform: `translate(-50%,-50%) scale(${k})`, fontFamily: F, fontWeight: 900, fontSize: it.size ?? 120, color: it.color ?? '#22c55e', WebkitTextStroke: '10px #0a1230', paintOrder: 'stroke fill'}}>{it.text ?? '✓'}</div>
  );
};

const ITEMS: Record<string, React.FC<{it: Item; t: number}>> = {
  stamp: Stamp, paper: Paper, code: CodeCard, sum: SumCard, ring: Ring, trace: Trace, cards: Cards, banner: Banner, title: Title, bubble: Bubble, note: Note, calendar: Calendar, label: Label, tick: Tick,
};

const Hud: React.FC<{label?: string; days?: number; unit?: string; chip?: string; chipBad?: boolean; rule?: string}> = ({label = 'COUNTDOWN', days, unit = 'DAYS', chip, chipBad, rule}) => {
  return (
    <div style={{position: 'absolute', left: 36, top: 300, fontFamily: F, display: 'flex', flexDirection: 'column', gap: 10, alignItems: 'flex-start'}}>
      {days !== undefined ? (
        <div style={{background: 'rgba(8,16,40,0.88)', borderRadius: 40, padding: '10px 26px', color: '#fff', fontWeight: 800, fontSize: 38, letterSpacing: 2, border: '3px solid rgba(255,255,255,0.25)'}}>
          {label} · <span style={{color: '#ffd60a'}}>{days}</span> {unit}
        </div>
      ) : null}
      {chip ? (
        <div style={{background: 'rgba(8,16,40,0.88)', borderRadius: 40, padding: '8px 24px', color: '#fff', fontWeight: 800, fontSize: 34, letterSpacing: 2, border: `3px solid ${chipBad ? '#ff5a4a' : '#22c55e'}`}}>
          {chip}
        </div>
      ) : null}
      {rule ? (
        <div style={{background: 'rgba(120,10,16,0.92)', borderRadius: 14, padding: '6px 20px', color: '#fff', fontWeight: 800, fontSize: 28, letterSpacing: 1}}>{rule}</div>
      ) : null}
    </div>
  );
};

const Subs: React.FC<{subs: ReelProps['subs']; now: number}> = ({subs, now}) => {
  const s = subs.find((x) => now >= x.start && now < x.end);
  if (!s) return null;
  const words = s.text.split(' ');
  return (
    <div style={{position: 'absolute', left: 40, right: 40, top: 1440, textAlign: 'center', fontFamily: F, fontWeight: 900, fontSize: 92, lineHeight: 1.05, letterSpacing: 1}}>
      {words.map((w, i) => {
        const em = w.startsWith('!');
        const txt = em ? w.slice(1) : w;
        return (
          <span key={i} style={{color: em ? '#ffd60a' : '#fff', WebkitTextStroke: '20px #000', paintOrder: 'stroke fill', margin: '0 12px'}}>{txt}</span>
        );
      })}
    </div>
  );
};

export const ReelEp: React.FC<ReelProps> = ({shots, subs}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const now = frame / fps;
  let idx = shots.findIndex((s) => now >= s.start && now < s.end);
  if (idx < 0) idx = shots.length - 1;
  const shot = shots[idx];
  if (!shot) return <AbsoluteFill style={{background: '#0a1230'}} />;
  const t = now - shot.start;
  const dur = shot.end - shot.start;
  const k = clamp(t / dur);
  const z0 = shot.zoom?.[0] ?? 1.0, z1 = shot.zoom?.[1] ?? 1.1;
  const zoom = z0 + (z1 - z0) * k;
  const px = (shot.pan?.[0] ?? 0) * k, py = (shot.pan?.[1] ?? 0) * k;
  const cut = 1 + 0.045 * (1 - eo(t / 0.16)) * (idx === 0 ? 0 : 1);
  const hud = shot.hud ?? {};
  return (
    <AbsoluteFill style={{background: '#0a1230', overflow: 'hidden'}}>
      <AbsoluteFill style={{transform: `scale(${cut})`}}>
        <AbsoluteFill style={{transform: `translate(${px}px, ${py}px) scale(${zoom})`}}>
          <Img src={staticFile(shot.bg)} style={{position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover'}} />
          {shot.dim ? <AbsoluteFill style={{background: `rgba(0,0,0,${shot.dim})`}} /> : null}
          {shot.actors.filter((a) => !a.top).map((a, i) => <ActorView key={i} a={a} t={t} dur={dur} />)}
        </AbsoluteFill>
        {shot.items.map((it, i) => {
          const to = it.to ?? dur;
          if (t < it.from || t > to) return null;
          const C = ITEMS[it.kind];
          return C ? <C key={i} it={it} t={t - it.from} /> : null;
        })}
        {shot.actors.filter((a) => a.top).map((a, i) => <ActorView key={'t' + i} a={a} t={t} dur={dur} />)}
        {shot.tint ? <AbsoluteFill style={{background: shot.tint, mixBlendMode: 'multiply', pointerEvents: 'none'}} /> : null}
      </AbsoluteFill>
      {!hud.hide && <Hud label={hud.label} days={hud.days} unit={hud.unit} chip={hud.chip} chipBad={hud.chipBad} rule={hud.rule} />}
      <Subs subs={subs} now={now} />
    </AbsoluteFill>
  );
};
