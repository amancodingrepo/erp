import React, { createContext, useContext } from "react";
import { Building2 } from "lucide-react";
import { t } from "../../i18n.jsx";

/** Holds the "leave this school" action. Only the platform operator has one. */
export const LeaveSchoolContext = createContext(null);

/** Sits beside the School World name in every school top bar. */
export default function AllOrganisations() {
  const leaveSchool = useContext(LeaveSchoolContext);
  if (!leaveSchool) return null;
  return <>
    <span className="tb-divider" aria-hidden="true">|</span>
    <button type="button" className="tb-all-orgs" aria-label={t("All organisations")} onClick={leaveSchool}><Building2 size={16} aria-hidden="true" /><span>{t("All organisations")}</span></button>
  </>;
}
