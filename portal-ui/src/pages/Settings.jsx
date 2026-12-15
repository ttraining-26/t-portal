import { useState } from 'react';
import { Network, Settings as SettingsIcon, SlidersHorizontal, UserCog, Wrench, Mail } from 'lucide-react';
import { PageHeader, Tabs } from '../components/common.jsx';
import { UsersSection } from './settings/UsersSection.jsx';
import { HierarchySection } from './settings/HierarchySection.jsx';
import { AccessSection } from './settings/AccessSection.jsx';
import { GeneralSection } from './settings/GeneralSection.jsx';
import { SuperAdminSection } from './settings/SuperAdminSection.jsx';
import { EmailsSection } from './settings/EmailsSection.jsx';

export default function Settings({ user, structure, defaults, notice, onSaved }) {
  const isAdmin = user.role === 'admin';
  const manager = isAdmin || user.permissions?.canManageUsers === true;
  const tabs = [
    manager && { id: 'users', label: 'Users', icon: UserCog },
    manager && { id: 'hierarchy', label: 'Reporting hierarchy', icon: Network },
    (isAdmin || user.role === 'supervisor') && { id: 'access', label: 'Access & layout', icon: SlidersHorizontal },
    (isAdmin || user.role === 'supervisor') && { id: 'general', label: 'General', icon: SettingsIcon },
    isAdmin && { id: 'super', label: 'Super admin', icon: Wrench },
    isAdmin && { id: 'emails', label: 'Emails', icon: Mail },
  ].filter(Boolean);
  const [active, setActive] = useState(tabs[0]?.id);
  const readOnly = !isAdmin;
  return (
    <>
      <PageHeader eyebrow="TOOLS" title="Settings" description="Manage accounts, reporting lines, what each role sees, targets, the form schema and emails." />
      <Tabs tabs={tabs} active={active} onChange={setActive} />
      <div className="settings-body">
        {active === 'users' && <UsersSection user={user} structure={structure} defaults={defaults} notice={notice} readOnly={false} />}
        {active === 'hierarchy' && <HierarchySection notice={notice} />}
        {active === 'access' && <AccessSection notice={notice} readOnly={readOnly} onSaved={onSaved} />}
        {active === 'general' && <GeneralSection notice={notice} readOnly={readOnly} />}
        {active === 'super' && <SuperAdminSection notice={notice} readOnly={readOnly} onSaved={onSaved} />}
        {active === 'emails' && <EmailsSection notice={notice} readOnly={readOnly} />}
      </div>
    </>
  );
}
