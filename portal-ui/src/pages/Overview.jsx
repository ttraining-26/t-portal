import { useEffect, useState } from 'react';
import { ArrowRight, BarChart3, CalendarDays, ClipboardCheck, ShieldCheck, UsersRound } from 'lucide-react';
import { api, dateLabel } from '../api.js';
import { accessLabel } from '../nav.js';
import { BarChart, average, useSubmissions, weeklyCounts } from './Reports.jsx';

/** Colour family per workflow so cards are easy to tell apart at a glance (all within the brand palette). */
const TONES = { evaluation: 'tone-orange', 'team-changes': 'tone-plum', 'roster-review': 'tone-plum', demoRequests: 'tone-amber', materials: 'tone-teal', activities: 'tone-green', reports: 'tone-brown', 'sim-rooms': 'tone-blue', 'sim-scores': 'tone-amber', 'sim-bank': 'tone-plum', typing: 'tone-blue', roster: 'tone-green', hub: 'tone-brown', users: 'tone-brown' };
const TONE_CYCLE = ['tone-orange', 'tone-teal', 'tone-plum', 'tone-green', 'tone-blue', 'tone-amber'];
const toneFor = (id) => TONES[id] || TONE_CYCLE[[...String(id)].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % TONE_CYCLE.length];

export default function Overview({ user, routes, query, onNavigate }) {
  const { rows, total, error } = useSubmissions(1);
  const [demos, setDemos] = useState(null);
  const ids = routes.map((route) => route.id);
  const has = (id) => ids.includes(id);
  const firstName = String(user.name || user.email || 'there').trim().split(/\s+/)[0];
  const avg = average(rows);
  const latest = rows[0];
  const q = query.trim().toLowerCase();
  const visible = (text) => !q || text.toLowerCase().includes(q);

  useEffect(() => {
    if (!has('demoRequests')) return;
    api('/stats/demo').then(setDemos).catch(() => setDemos(null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids.join('|')]);

  // Same maths as the Apps Script home: accepted + rejected outcomes out of every tracked demo candidate.
  const resolved = demos ? (Number(demos.accepted) || 0) + (Number(demos.rejected) || 0) : 0;
  const totalDemos = demos ? Number(demos.total) || 0 : 0;
  const completion = totalDemos ? Math.round((resolved / totalDemos) * 100) : 0;
  // Evaluation, team changes and reports have their own overview widgets, so the workflow grid leaves them out (as on Apps Script).
  const HOME_WIDGET_IDS = ['dashboard', 'submissions', 'evaluation', 'team-changes', 'roster-review', 'reports'];
  const workflows = routes.filter((route) => !HOME_WIDGET_IDS.includes(route.id) && visible(`${route.label} ${route.desc} ${route.badge || ''}`));

  return (
    <>
      <section className="welcome-banner">
        <div>
          <span className="hero-eyebrow">Training team workspace</span>
          <h1>Welcome back, {firstName}</h1>
          <p>Your training workspace is ready. Here is a quick look at your activity.</p>
        </div>
        <span className="access-chip"><ShieldCheck size={16} />{accessLabel(user)}{user.site ? ` · ${user.site}` : ''}</span>
      </section>
      {error && <div className="notice error">{error}</div>}

      <section className="widget-grid" aria-label="Workspace overview">
        {has('evaluation') && visible('trainer observation evaluation activity') && (
          <article className="widget">
            <div className="widget-head"><div><span className="eyebrow-dark">Trainer observation</span><h3>Evaluation activity</h3></div><span className="widget-icon"><ClipboardCheck size={19} /></span></div>
            <div className="widget-stats"><div><strong>{total}</strong><span>Evaluations in your view</span></div><span className="score-chip">{avg === null ? 'No scored evaluations yet' : `${avg}% average score`}</span></div>
            <div className="widget-foot"><span>{latest ? `Latest: ${dateLabel(latest.timestamp || latest.createdAt)}` : 'Your recent evaluations will appear here'}</span>
              <button className="text-button" onClick={() => onNavigate('evaluation')}>Start evaluation <ArrowRight size={14} /></button></div>
          </article>
        )}
        {(has('team-changes') || has('roster-review')) && visible('team changes roster review') && (
          <article className="widget">
            <div className="widget-head"><div><span className="eyebrow-dark">Team workspace</span><h3>Team changes</h3></div><span className="widget-icon"><UsersRound size={19} /></span></div>
            <p className="widget-copy">Manage team updates and review requests available to your role.</p>
            <div className="shortcut-list">
              {has('team-changes') && <button className="shortcut" onClick={() => onNavigate('team-changes')}><span><strong>Team requests</strong><small>Submit or follow up on a change</small></span><ArrowRight size={15} /></button>}
              {has('roster-review') && <button className="shortcut" onClick={() => onNavigate('roster-review')}><span><strong>Review requests</strong><small>Process changes assigned to you</small></span><ArrowRight size={15} /></button>}
            </div>
          </article>
        )}
        {has('reports') && visible('reports training activity') && (
          <article className="widget clickable" onClick={() => onNavigate('reports')}>
            <div className="widget-head"><div><span className="eyebrow-dark">Reports</span><h3>Training activity</h3></div><span className="widget-icon"><BarChart3 size={19} /></span></div>
            <p className="widget-copy">Evaluations submitted over the last five weeks.</p>
            <BarChart weeks={weeklyCounts(rows)} />
            <div className="widget-foot"><span>{rows.length} recent records in your view</span><ArrowRight size={15} /></div>
          </article>
        )}
      </section>

      {has('demoRequests') && visible('demo requests schedule completion') && (
        <div className="lower-grid single">
          <button className="lower-card" onClick={() => onNavigate('reports')}>
            <span className="ring" style={{ '--pct': `${completion}%` }}><strong>{demos ? `${completion}%` : '—'}</strong></span>
            <span className="lower-copy"><span className="eyebrow-dark">Completion</span><strong>Demo outcomes</strong><small>{demos ? `${resolved} of ${totalDemos} requests have a result` : 'Loading demo results'}</small></span>
            <ArrowRight size={16} />
          </button>
        </div>
      )}

      <div className="section-heading"><div><h2>Your workflows</h2><p>Open the forms and tools available to you.</p></div><span className="count-pill">{workflows.length} workflows</span></div>
      {workflows.length ? (
        <div className="hub-grid">
          {workflows.map((route) => {
            const Icon = route.icon;
            return (
              <button key={route.id} className="hub-card" onClick={() => onNavigate(route.id)}>
                <span className={`hub-icon ${toneFor(route.id)}`}><Icon size={20} /></span>
                <h3>{route.label}</h3><p>{route.desc}</p>
                <span className="hub-badge">{route.badge || 'Tool'}</span><ArrowRight className="hub-arrow" size={16} />
              </button>
            );
          })}
        </div>
      ) : <div className="empty-state">No workflows match “{query}”.</div>}
    </>
  );
}
