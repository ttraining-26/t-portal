import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check, ChevronRight, ClipboardCheck, Home, LogOut, Menu, Moon, PanelLeftClose, PanelLeftOpen,
  Search, Sun, X,
} from 'lucide-react';
import { api, titleCase } from './api.js';
import { NAV_GROUPS, visibleRoutes } from './nav.js';
import { AuthScreen, PasswordChange, ResetScreen } from './pages/Auth.jsx';
import Overview from './pages/Overview.jsx';
import EvaluationWizard from './pages/EvaluationWizard.jsx';
import Reports from './pages/Reports.jsx';
import { SubmissionDetail } from './pages/Submissions.jsx';
import { RosterReview, TeamChanges, TrainerRoster } from './pages/Roster.jsx';
import { FormsHub } from './pages/FormsHub.jsx';
import TypingTest from './pages/TypingTest.jsx';
import SimRooms from './pages/SimRooms.jsx';
import SimScores from './pages/SimScores.jsx';
import SimBank from './pages/SimBank.jsx';
import TraineeApp from './pages/TraineeApp.jsx';
import { getTraineeToken, inviteRoomFromUrl } from './lib/traineeApi.js';
import Settings from './pages/Settings.jsx';
import { ViewAsBanner, ViewAsButton } from './components/ViewAs.jsx';
import { takeResetToken } from './lib/resetToken.js';

function App() {
  const [user, setUser] = useState(null);
  const [traineeRoom, setTraineeRoom] = useState(() => (getTraineeToken() ? '-' : inviteRoomFromUrl() || null));
  const [structure, setStructure] = useState(null);
  const [access, setAccess] = useState(null);
  const [portalPermissions, setPortalPermissions] = useState(null);
  const [defaults, setDefaults] = useState({ sites: [], lobs: [], assessorTitles: [] });
  const [page, setPage] = useState('dashboard');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [detail, setDetail] = useState(null);
  const [dark, setDark] = useState(localStorage.getItem('tp_dark_mode') === '1');
  const [collapsed, setCollapsed] = useState(() => { const saved = localStorage.getItem('tp_sidebar_collapsed_v2'); return saved === null ? window.innerWidth < 1400 : saved === '1'; });
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [workflowQuery, setWorkflowQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [resetToken] = useState(() => takeResetToken());

  const bootstrap = useCallback(async () => {
    const data = await api('/bootstrap');
    setUser(data.user);
    setStructure(data.structure);
    setDefaults(data.defaults);
    setAccess(data.access || null);
    setPortalPermissions(data.portalPermissions || null);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    localStorage.setItem('tp_dark_mode', dark ? '1' : '0');
  }, [dark]);
  useEffect(() => { localStorage.setItem('tp_sidebar_collapsed_v2', collapsed ? '1' : '0'); }, [collapsed]);

  useEffect(() => {
    if (resetToken) {
      setLoading(false);
      return;
    }
    api('/me').then(async ({ user: current }) => {
      setUser(current);
      if (!current.mustChangePassword) await bootstrap();
    }).catch(() => setUser(null)).finally(() => setLoading(false));
  }, [bootstrap, resetToken]);

  useEffect(() => {
    if (!notice) return undefined;
    const timer = window.setTimeout(() => setNotice(''), 3500);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const routes = useMemo(() => (user && structure && !user.mustChangePassword ? visibleRoutes(user, structure, access) : []), [user, structure, access]);

  async function afterLogin(mustChangePassword) {
    const { user: current } = await api('/me');
    setUser({ ...current, mustChangePassword });
    if (!mustChangePassword) await bootstrap();
  }
  async function afterPasswordChange() {
    await bootstrap();
    setPage('dashboard');
  }
  async function signOut() {
    try { await api('/auth/logout', { method: 'POST', body: '{}' }); } catch { /* clear local UI after an expired session */ }
    setUser(null);
    setStructure(null);
    setPage('dashboard');
  }
  async function handleResetDone(message) {
    window.history.replaceState({}, '', window.location.pathname);
    setNotice(message);
    setUser(null);
  }

  if (loading) return <div className="loading-screen"><span className="loader" /> Loading Training Portal…</div>;
  if (resetToken) return <ResetScreen token={resetToken} onDone={handleResetDone} />;
  if (!user && traineeRoom !== null) return <TraineeApp initialRoom={traineeRoom === '-' ? '' : traineeRoom} onExit={() => { setTraineeRoom(null); window.history.replaceState({}, '', window.location.pathname); }} />;
  if (!user) return <><AuthScreen onLogin={afterLogin} onNotice={setNotice} onTrainee={setTraineeRoom} />{notice && <div className="toast">{notice}</div>}</>;
  if (user.mustChangePassword) return <PasswordChange user={user} onChanged={afterPasswordChange} />;
  if (!structure) return <div className="loading-screen"><div className="notice error">{error || 'Portal configuration could not be loaded.'} <button className="button secondary" onClick={() => bootstrap().catch((reason) => setError(reason.message))}>Retry</button></div></div>;

  const current = routes.find((route) => route.id === page) || routes[0];
  const activeId = current?.id || 'dashboard';
  const PageIcon = current?.icon || Home;
  const matchingRoutes = workflowQuery.trim()
    ? routes.filter((route) => `${route.label} ${route.desc || ''}`.toLowerCase().includes(workflowQuery.trim().toLowerCase())).slice(0, 7)
    : [];

  function navigate(routeId) {
    setPage(routeId);
    setSidebarOpen(false);
    setWorkflowQuery('');
    setSearchOpen(false);
    window.scrollTo({ top: 0 });
  }

  const renderPage = () => {
    const canRequest = routes.some((route) => route.id === 'team-changes');
    switch (activeId) {
      case 'evaluation': return <EvaluationWizard user={user} structure={structure} defaults={defaults} onSubmitted={setNotice} />;
      case 'reports': return <Reports onSelect={setDetail} user={user} access={access} structure={structure} portalPermissions={portalPermissions} />;
      case 'submissions': return <Reports onSelect={setDetail} initialTab="sub" user={user} access={access} structure={structure} portalPermissions={portalPermissions} />;
      case 'roster': return <TrainerRoster onNavigate={navigate} canRequest={canRequest} />;
      case 'team-changes': return <TeamChanges user={user} structure={structure} notice={setNotice} />;
      case 'roster-review': return <RosterReview user={user} notice={setNotice} />;
      case 'hub': return <FormsHub structure={structure} user={user} notice={setNotice} />;
      case 'typing': return <TypingTest user={user} />;
      case 'sim-rooms': return <SimRooms notice={setNotice} />;
      case 'sim-scores': return <SimScores />;
      case 'sim-bank': return <SimBank notice={setNotice} />;
      case 'users': return <Settings user={user} structure={structure} defaults={defaults} notice={setNotice} onSaved={() => bootstrap().catch(() => {})} />;
      case 'dashboard': return <Overview user={user} routes={routes} query={workflowQuery} onNavigate={navigate} />;
      default: return current?.formId
        ? <FormsHub key={current.id} structure={structure} user={user} notice={setNotice} initialFormId={current.formId} />
        : <Overview user={user} routes={routes} query={workflowQuery} onNavigate={navigate} />;
    }
  };

  const sidebarGroups = NAV_GROUPS
    .map((group) => ({ ...group, routes: routes.filter((route) => route.group === group.id && route.nav !== false) }))
    .filter((group) => group.routes.length > 0);

  return (
    <div className={`app-shell ${collapsed ? 'sidebar-collapsed' : ''}`}>
      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div className="sidebar-brand"><span className="brand-mark"><ClipboardCheck size={19} /></span><div><strong>Training Team</strong><small>OUTSOURCE PORTAL</small></div></div>
        <nav className="sidebar-groups" aria-label="Portal navigation">{sidebarGroups.map((group) => <section className="sidebar-group" key={group.id}>
          <div className="sidebar-label">{group.label}</div>
          {group.routes.map((route) => {
            const Icon = route.icon;
            const active = activeId === route.id || (route.id === 'reports' && activeId === 'submissions');
            return <button key={route.id} className={`nav-item ${active ? 'active' : ''}`} onClick={() => navigate(route.id)} aria-current={active ? 'page' : undefined}>
              <Icon size={17} /><span>{route.label}</span>{active && <span className="nav-active-mark" />}
            </button>;
          })}
        </section>)}</nav>
        <div className="sidebar-foot"><span className="sidebar-status"><span className="live-dot" /> Secure workspace</span><span>{user.site || 'All authorized sites'}</span><small>Created by Ahmed Tarek @ 2026 talabat training team</small></div>
      </aside>
      {sidebarOpen && <button className="mobile-backdrop" aria-label="Close navigation" onClick={() => setSidebarOpen(false)} />}
      <main className="main-area">
        <header className="topbar">
          <button className="icon-button mobile-menu" onClick={() => setSidebarOpen(true)} aria-label="Open navigation"><Menu size={19} /></button>
          <button className="icon-button desktop-collapse" onClick={() => setCollapsed(!collapsed)} aria-label={collapsed ? 'Show navigation' : 'Hide navigation'} title={collapsed ? 'Show navigation' : 'Hide navigation'}>{collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}</button>
          <div className="breadcrumb"><PageIcon size={16} /><span>{current?.label || 'Overview'}</span></div>
          <div className="top-search-wrap">
            <label className="top-search" htmlFor="workflow-search"><Search size={16} /><input id="workflow-search" type="search" aria-label="Search workflows" placeholder="Search workflows" autoComplete="off" value={workflowQuery}
              onFocus={() => setSearchOpen(true)}
              onBlur={() => setSearchOpen(false)}
              onChange={(event) => { setWorkflowQuery(event.target.value); setSearchOpen(true); }}
              onKeyDown={(event) => {
                if (event.key === 'Escape') setSearchOpen(false);
                if (event.key === 'Enter' && matchingRoutes[0]) navigate(matchingRoutes[0].id);
              }} /></label>
            {searchOpen && workflowQuery.trim() && <div className="top-search-results" role="listbox" aria-label="Matching workflows">
              {matchingRoutes.length ? matchingRoutes.map((route) => {
                const Icon = route.icon;
                return <button key={route.id} role="option" aria-selected={activeId === route.id} onMouseDown={(event) => event.preventDefault()} onClick={() => navigate(route.id)}>
                  <Icon size={15} /><span>{route.label}</span><ChevronRight size={14} />
                </button>;
              }) : <span className="search-empty">No matching workflows</span>}
            </div>}
          </div>
          <div className="top-actions">
            {user.role === 'admin' && !user.viewAs && <ViewAsButton user={user} />}
            {activeId !== 'dashboard' && <button className="button quiet" onClick={() => navigate('dashboard')} title="Back to Overview"><Home size={16} /><span className="hide-narrow">Home</span></button>}
            {user.assessorTitle && <span className="assessor-chip" title="Assessor Title">{user.assessorTitle}</span>}
            <span className="user-chip"><span className="avatar">{user.name.slice(0, 1).toUpperCase()}</span><span className="user-chip-text"><strong>{user.name}</strong></span><span className={`role-badge role-${user.role}`}>{titleCase(user.role)}</span></span>
            <button className="icon-button" onClick={() => setDark(!dark)} title={dark ? 'Switch to light mode' : 'Switch to dark mode'} aria-label="Toggle color theme">{dark ? <Sun size={17} /> : <Moon size={17} />}</button>
            <button className="button quiet top-signout" onClick={signOut} title="Sign out" aria-label="Sign out"><LogOut size={16} /><span>Sign out</span></button>
          </div>
        </header>
        <ViewAsBanner user={user} />
        <div className="content-area" key={activeId}>{renderPage()}</div>
      </main>
      {notice && <div className="toast"><Check size={16} /> {notice}<button onClick={() => setNotice('')} aria-label="Dismiss"><X size={14} /></button></div>}
      {detail && <SubmissionDetail row={detail} user={user} onClose={() => setDetail(null)} />}
    </div>
  );
}

export default App;
