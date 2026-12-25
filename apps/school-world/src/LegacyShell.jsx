import React from "react";
import { useSchoolName } from "./school-config.js";
import { t } from "./i18n.jsx";
import { useDatabaseSession } from "./DatabaseSession.jsx";
import TopbarActions from "./components/topbar/TopbarActions.jsx";
import AllOrganisations from "./components/topbar/AllOrganisations.jsx";
import SchoolLogo from "./components/topbar/SchoolLogo.jsx";
import { getNavigationHref, getModuleNavigationTarget, handleNavigationClick } from "./navigation.js";
import { navLabelVisible } from "./org-modules.js";
import { ArrowLeft, BookOpen } from "lucide-react";
import { schoolNavItems } from "./schoolNavItems.jsx";

export function LegacyHeader({ onBack, isAdmission = false, onNotify, navToggle = null }) {
  const schoolName = useSchoolName();
  return <header className="legacy-topbar">
    <div className="legacy-brand">{navToggle}<BookOpen size={20}/><span>School World</span><AllOrganisations /></div>
    <div className="legacy-school-name">{schoolName}</div>
    <TopbarActions onNotify={onNotify} />
  </header>;
}
export function LegacySidebar({ onBack, onNotify, admission = false, onModuleSelect, onOpenAdmission, activeModule = "", backLabel, payrollNav = null, collapsed = false }) {
  const schoolName = useSchoolName();
  const session = useDatabaseSession();
  const links = schoolNavItems.filter(([, label]) => navLabelVisible(label, session.user?.school?.modules, session.user?.role));
  const handleLinkClick = (label) => {
    if (label === "Admission/Enquiry Form" && onModuleSelect) {
      onModuleSelect(label);
    } else if (label === "Admission/Enquiry Form" && onOpenAdmission) {
      onOpenAdmission();
    } else if (onModuleSelect) {
      onModuleSelect(label);
    } else {
      onNotify?.(`${label} is a standalone demo module.`);
    }
  };
  const item = ([Icon, label]) => <a key={label} href={getNavigationHref(getModuleNavigationTarget(label))} className={`nav-item ${activeModule === label ? "selected" : ""}`} aria-current={activeModule === label ? "page" : undefined} onClick={event => handleNavigationClick(event, () => handleLinkClick(label))}><Icon size={18}/><span>{t(label)}</span></a>;
  const payrollAt = links.findIndex(([, label]) => label === "Employee Payroll");
  const schoolLinks = payrollNav && payrollAt >= 0
    ? <div className="app-sidebar-modules"><div className="app-sidebar-chip-row">{links.slice(0, payrollAt + 1).map(item)}</div>{payrollNav}<div className="app-sidebar-chip-row">{links.slice(payrollAt + 1).map(item)}</div></div>
    : links.map(item);
  return <aside id="school-module-sidebar" className="legacy-sidebar app-sidebar-parity" aria-hidden={collapsed ? "true" : undefined} inert={collapsed ? "" : undefined}>
    <div className="school-logo school-logo-tenant">
      <SchoolLogo />
    </div>
    <nav className="app-sidebar-nav" aria-label={t("School modules")}>{schoolLinks}</nav>
    {backLabel !== "Back to Notice Board" && (backLabel || (admission ? "Back to edit details" : "Back to Manage Students")) !== "Back to Manage Students" && <button type="button" className="app-sidebar-back" onClick={onBack}><ArrowLeft size={18}/><span>{t(backLabel || (admission ? "Back to edit details" : "Back to Manage Students"))}</span></button>}
  </aside>;
}
