const KNOWN_MODULES = new Set([
  "Dashboard", "Notice Board", "Events", "Messages", "My Branch", "Contacts", "Fees",
  "Attendance", "Attendance Dashboard", "Day Care", "Search Users", "Performance Report",
  "Reports", "Transport", "Questionnaires", "Manage Store", "Store Vendor",
  "Admission/Enquiry Form", "Campus desk",
  "Departments", "Programs", "Sessions", "Timetable", "Exams", "Fee Masters",
  "Collect Fee", "Staff Directory", "Users", "Roles", "Promotion", "Campus Settings",
  "Employee Payroll", "Library Management"
]);

export function getNavigationHref(target = {}) {
  const params = new URLSearchParams();
  if (target.view) params.set("view", target.view);
  if (target.module) params.set("module", target.module);
  if (target.parent) params.set("parent", target.parent);
  if (target.branchPage) params.set("branchPage", target.branchPage);
  if (target.performanceTab) params.set("performanceTab", target.performanceTab);
  if (target.dueThroughToday) params.set("dueThroughToday", "true");
  if (target.studentId) params.set("studentId", target.studentId);
  return window.location.pathname + (params.size ? "?" + params.toString() : "");
}

export function getModuleNavigationTarget(moduleName, options = {}) {
  if (["Manage Students", "Manage Parents and Children"].includes(moduleName)) {
    return { view: "manage", module: "My Branch" };
  }
  return { module: moduleName, ...(options.parent ? { parent: options.parent } : {}), ...(options.performanceTab ? { performanceTab: options.performanceTab } : {}) };
}

export function handleNavigationClick(event, navigate) {
  // Keep browser-native Ctrl/Cmd/Shift/Alt click and middle-click behavior.
  // These must be allowed through so the anchor can open in a separate tab/window.
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
  event.preventDefault();
  navigate?.();
}

/** The School World page one layer above a library visit. Null on other pages. */
export function hrefOneLayerAbove(href) {
  const current = new URL(href, window.location.origin);
  const onLibraryFile = current.pathname.endsWith("/library.html");
  const onLibraryModule = current.searchParams.get("module") === "Library Management";
  if (!onLibraryFile && !onLibraryModule) return null;
  const parent = new URL(current.href);
  parent.hash = "";
  if (onLibraryFile) {
    parent.pathname = current.pathname.replace(/library\.html$/, "index.html");
    parent.search = "";
    parent.searchParams.set("module", "Library Management");
    return parent.href;
  }
  parent.searchParams.delete("libraryPage");
  return parent.href;
}

export function installCanonicalParent(href) {
  const target = hrefOneLayerAbove(href);
  const existing = document.head.querySelector('link[rel="canonical"][data-school-world="parent"]');
  if (!target) {
    existing?.remove();
    return null;
  }
  const link = existing || document.createElement("link");
  link.rel = "canonical";
  link.dataset.schoolWorld = "parent";
  link.href = target;
  if (!existing) document.head.appendChild(link);
  return target;
}

export function readUrlNavigation() {
  const params = new URLSearchParams(window.location.search);
  const requestedView = params.get("view");
  const requestedModule = params.get("module");
  const parent = params.get("parent");
  const branchPage = params.get("branchPage");
  const studentId = params.get("studentId");

  if (requestedView === "manage" || ["Manage Students", "Manage Parents and Children"].includes(requestedModule)) {
    return { currentView: "manage", activeSidebarModule: "My Branch", moduleParentView: null, fromUrl: true };
  }
  if (requestedView === "admission") {
    return {
      currentView: "admission",
      activeSidebarModule: "Admission/Enquiry Form",
      moduleParentView: null,
      ...(studentId ? { editingStudentId: studentId } : {}),
      fromUrl: true
    };
  }
  if (requestedView === "edit" && studentId) {
    return { currentView: "edit", activeSidebarModule: parent || "My Branch", moduleParentView: null, editingStudentId: studentId, fromUrl: true };
  }
  if (requestedModule && KNOWN_MODULES.has(requestedModule)) {
    return {
      currentView: "module",
      activeSidebarModule: requestedModule,
      moduleParentView: parent === "My Branch" ? "My Branch" : null,
      branchPage: branchPage || null,
      dueThroughToday: params.get("dueThroughToday") === "true",
      fromUrl: true
    };
  }
  return null;
}
