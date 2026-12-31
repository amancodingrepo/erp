import React, { useCallback, useState } from "react";
import { t } from "../i18n.jsx";
import NoticeBoardModule from "../pages/NoticeBoard/NoticeBoardModule.jsx";
import MessagesModule from "../pages/Messages/MessagesModule.jsx";
import SocialPagesModule from "../pages/Social/SocialPagesModule.jsx";
import ContactsModule from "../pages/Contacts/ContactsModule.jsx";
import EventsCalendar from "../pages/Events/EventsCalendar.jsx";
import SchoolDashboard from "../pages/Dashboard/SchoolDashboard.jsx";
import { LegacyHeader, LegacySidebar } from "../LegacyShell.jsx";
import SearchUsersPage from "../pages/SearchUsers/SearchUsersPage.jsx";
import PerformanceReportPage from "../pages/Templates/PerformanceReport/PerformanceReportPage.jsx";
import AttendanceDashboardPage from "../pages/AttendanceDashboard/AttendanceDashboardPage.jsx";
import ReportsPage from "../pages/Reports/ReportsPage.jsx";
import MyBranchModulePage from "../pages/MyBranch/MyBranchModulePage.jsx";
import AdmissionFormsManagerPage from "../pages/Admissions/AdmissionFormsManagerPage.jsx";
import FeesModulePage from "../pages/Fees/FeesModulePage.jsx";
import { CollectFeeScreen, DepartmentsScreen, ExamsScreen, FeeMastersScreen, ProgramsScreen, PromotionScreen, RolesScreen, SessionsScreen, SettingsScreen, StaffScreen, TimetableScreen, UsersScreen } from "../pages/ErpCollege/CollegeScreens.jsx";
import AttendanceModulePage from "../pages/Attendance/AttendanceModulePage.jsx";
import DayCareModulePage from "../pages/DayCare/DayCareModulePage.jsx";
import TransportModulePage from "../pages/Transport/TransportModulePage.jsx";
import QuestionnairesModulePage from "../pages/Questionnaires/QuestionnairesModulePage.jsx";
import StoreInventoryPage from "../pages/ManageStore/StoreInventoryPage.jsx";
import StoreVendorPage from "../pages/StoreVendor/StoreVendorPage.jsx";
import GenericModulePage from "../pages/Shared/GenericModulePage.jsx";
import CampusDeskPage from "../pages/CampusDesk/CampusDeskPage.jsx";
import PayrollModule from "../pages/Payroll/PayrollModule.jsx";
import LibraryModule from "../pages/Library/LibraryModule.jsx";
import PayrollSidebar from "../pages/Payroll/PayrollSidebar.jsx";
import { ArrowLeft, PanelLeft } from "lucide-react";


const moduleDescriptions = {
  "Dashboard": "School overview, daily priorities and smart assistance.",
  "Notice Board": "Create and review school notices.",
  "Events": "Manage upcoming school events and activities.",
  "Messages": "Review and compose demo messages.",
  "Social pages": "Link a Facebook, Instagram, or LinkedIn page. A ticked notice or message posts the photo and caption.",
  "My Branch": "Review branch information and contact settings.",
  "Admission/Enquiry Form": "Configure admission and enquiry field groups, required fields, and downloadable form templates.",
  "Contacts": "Find students and their parent contact details.",
  "Fees": "Manage fee records, review payments and generate XLS/PDF reports.",
  "Attendance": "Manage date-wise class, teacher and staff attendance using calendar views.",
  "Attendance Dashboard": "Review attendance summaries for the selected student dataset.",
  "Day Care": "Manage demo day-care check-in and check-out records.",
  "Search Users": "Search students by name, ID, class, parent or phone.",
  "Performance Report": "Review a summary of student records by class.",
  "Reports": "Pick a saved report, set its filters, and download the same table.",
  "Transport": "Review school routes and add demo route records.",
  "Questionnaires": "Build questionnaires and quizzes, assign classes, import PDF questionnaires, and review submissions.",
  "Manage Store": "Review stock quantities and update demo inventory.",
  "Store Vendor": "Maintain a local demo list of store vendors.",
  "Campus desk": "Every campus screen in one place, all running in School World.",
  "Employee Payroll": "Employee salary, payroll runs, and salary masters.",
  "Library Management": "Catalog, circulation, members, fines, and the library desk."
};


export function SidebarModulePage({ moduleName, userRole = "staff", students = [], onBack, onSelectModule, onOpenBranchLinkedModule, onOpenDuesTillDate, initialDueThroughToday = false, onOpenAdmission, onNotify, onOpenStudent, onUpdateStudent, onRefreshStudents, backLabel = "Back to Edit Student" }) {
  const [isMyBranchSubpage, setIsMyBranchSubpage] = useState(() =>
    (moduleName === "My Branch" || backLabel === "Back to My Branch") &&
    Boolean(new URLSearchParams(window.location.search).get("branchPage"))
  );


  const notify = useCallback((message, options = {}) => {
    onNotify?.(message, options);
  }, [onNotify]);
  let content;
  switch (moduleName) {
    case "Dashboard":
      content = <SchoolDashboard students={students} userRole={userRole} onSelectModule={onSelectModule} onOpenBranchLinkedModule={onOpenBranchLinkedModule} onOpenDuesTillDate={onOpenDuesTillDate} onNotify={onNotify} />;
      break;
    case "Search Users":
      content = <SearchUsersPage students={students} onOpenStudent={onOpenStudent} t={t} />;
      break;
    case "Contacts":
      content = <ContactsModule students={students} userRole={userRole} onOpenStudent={onOpenStudent} onUpdateStudent={onUpdateStudent} onRefreshStudents={onRefreshStudents} onNotify={notify} />;
      break;
    case "Performance Report":
      content = <PerformanceReportPage students={students} t={t} />;
      break;
    case "Attendance Dashboard":
      content = <AttendanceDashboardPage students={students} t={t} />;
      break;
    case "Reports":
      content = <ReportsPage students={students} t={t} notify={notify} />;
      break;
    case "Notice Board":
      content = <NoticeBoardModule students={students} onNotify={onNotify} />;
      break;
    case "Events":
      content = <EventsCalendar students={students} onNotify={onNotify} />;
      break;
    case "Messages":
      content = <MessagesModule userRole={userRole} onNotify={notify} />;
      break;
    case "Social pages":
      content = <SocialPagesModule onNotify={notify} />;
      break;
    case "My Branch":
      content = <MyBranchModulePage students={students} onOpenAdmission={onOpenAdmission} onOpenBranchLinkedModule={onOpenBranchLinkedModule} onRefreshStudents={onRefreshStudents} onBranchPageChange={setIsMyBranchSubpage} notify={notify} t={t} />;
      break;
    case "Fees":
      content = <FeesModulePage students={students} t={t} notify={notify} onOpenStudent={onOpenStudent} initialDueThroughToday={initialDueThroughToday} />;
      break;
    case "Attendance":
      content = <AttendanceModulePage students={students} t={t} notify={notify} onOpenStudent={onOpenStudent} />;
      break;
    case "Day Care":
      content = <DayCareModulePage students={students} t={t} />;
      break;
    case "Transport":
      content = <TransportModulePage notify={notify} t={t} />;
      break;
    case "Questionnaires":
      content = <QuestionnairesModulePage notify={notify} t={t} />;
      break;
    case "Manage Store":
      content = <StoreInventoryPage t={t} />;
      break;
    case "Store Vendor":
      content = <StoreVendorPage notify={notify} t={t} />;
      break;
    case "Admission/Enquiry Form":
      content = <AdmissionFormsManagerPage userRole={userRole} onOpenAdmission={onOpenAdmission} onNotify={notify} />;
      break;
    case "Departments":
      content = <DepartmentsScreen />;
      break;
    case "Programs":
      content = <ProgramsScreen />;
      break;
    case "Sessions":
      content = <SessionsScreen />;
      break;
    case "Timetable":
      content = <TimetableScreen />;
      break;
    case "Exams":
      content = <ExamsScreen />;
      break;
    case "Fee Masters":
      content = <FeeMastersScreen />;
      break;
    case "Collect Fee":
      content = <CollectFeeScreen />;
      break;
    case "Staff Directory":
      content = <StaffScreen />;
      break;
    case "Users":
      content = <UsersScreen />;
      break;
    case "Roles":
      content = <RolesScreen />;
      break;
    case "Promotion":
      content = <PromotionScreen />;
      break;
    case "Campus Settings":
      content = <SettingsScreen />;
      break;
    case "Campus desk":
      content = <CampusDeskPage />;
      break;
    case "Employee Payroll":
      content = <PayrollModule />;
      break;
    case "Library Management":
      content = <LibraryModule />;
      break;
    default:
      content = <GenericModulePage moduleName={moduleName} t={t} notify={notify} />;
  }


  const isMyBranchFlow = moduleName === "My Branch" || backLabel === "Back to My Branch";
  const payrollModule = moduleName === "Employee Payroll";
  const libraryModule = moduleName === "Library Management";
  const [schoolNavOpen, setSchoolNavOpen] = useState(() => {
    if (moduleName !== "Library Management") return false;
    try { return sessionStorage.getItem("schoolworld.librarySchoolNav") === "open"; } catch { return false; }
  });
  const toggleSchoolNav = () => {
    setSchoolNavOpen(open => {
      const next = !open;
      try { sessionStorage.setItem("schoolworld.librarySchoolNav", next ? "open" : "closed"); } catch { /* keep the click working */ }
      return next;
    });
  };
  const schoolNavToggle = libraryModule ? <button type="button" className="library-nav-toggle" aria-expanded={schoolNavOpen} aria-controls="school-module-sidebar" onClick={toggleSchoolNav}><PanelLeft size={18}/><span>{schoolNavOpen ? t("Hide modules") : t("School modules")}</span></button> : null;
  return <div className={`legacy-app sidebar-module-app${isMyBranchFlow ? " my-branch-page" : ""}${payrollModule ? " payroll-module-app" : ""}${libraryModule ? " library-module-app" : ""}${libraryModule && schoolNavOpen ? " library-school-nav-open" : ""}${moduleName === "Dashboard" ? " dashboard-module-app" : ""}${moduleName === "Notice Board" ? " notice-board-module-app" : ""}${moduleName === "Contacts" ? " contacts-module-app" : ""}${moduleName === "Messages" ? " messages-module-app" : ""}`}>
    <LegacyHeader navToggle={schoolNavToggle} />
    {libraryModule && schoolNavOpen ? <button type="button" className="library-school-nav-backdrop" aria-label={t("Hide modules")} onClick={toggleSchoolNav} /> : null}
    <LegacySidebar onBack={onBack} onNotify={notify} onModuleSelect={onSelectModule} onOpenAdmission={onOpenAdmission} activeModule={isMyBranchFlow ? "My Branch" : moduleName} backLabel={backLabel} payrollNav={payrollModule ? <PayrollSidebar /> : null} collapsed={libraryModule && !schoolNavOpen} />
    <main className="legacy-main module-main">
      {!isMyBranchSubpage && !payrollModule && !libraryModule && <div className={"module-page-heading" + (backLabel === "Back to Notice Board" || backLabel === "Back to Manage Students" ? " no-back" : "")}><div>{backLabel !== "Back to Notice Board" && backLabel !== "Back to Manage Students" && <button type="button" className="edit-back-button" onClick={onBack}><ArrowLeft size={15}/> {t(backLabel)}</button>}<h1>{t(moduleName)}</h1><p>{t(moduleDescriptions[moduleName] || "School World module")}</p></div></div>}
      
      {content}
      <div className="module-footer-note">{t("Changes on this module are saved to the school database.")}</div>
    </main>
  </div>;
}
