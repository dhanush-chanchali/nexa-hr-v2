import {
  BarChart3, BriefcaseBusiness, Building2, CalendarCheck, CalendarDays, CalendarRange, CircleHelp, FileText, FolderOpen, GraduationCap, HandHeart, Heart,
  History, House, Lightbulb, Megaphone, Network, PartyPopper, Plane, Receipt, Settings, Target, Timer, UserPlus, UserRoundX, Users, WalletCards,
} from "lucide-react";

// [label, address, icon, permission, scope]. A page is listed, searchable and reachable only with its permission.
export const MY_SPACE = [
  [null, [
    ["Home", "/employee/dashboard", House], ["Attendance", "/employee/attendance", CalendarCheck, "attendance:read"], ["Leave", "/employee/leave", CalendarDays, "leave:read"], ["Payslips", "/employee/payslips", FileText, "salary:read"],
  ]],
  ["Work", [
    ["Timesheets", "/employee/timesheet", Timer, "timesheet:read"], ["Shifts", "/employee/shifts", CalendarRange], ["Holidays", "/employee/holidays", PartyPopper],
    ["Expenses", "/employee/expenses", Receipt, "expense:read"], ["Travel", "/employee/travel", Plane, "travel:read"],
  ]],
  ["Growth", [
    ["Salary", "/employee/salary", WalletCards, "salary:read"], ["Goals", "/employee/goals", Target, "goals:read"], ["Reviews", "/employee/performance", BarChart3, "performance:read"], ["Learning", "/employee/learning", GraduationCap],
  ]],
  ["Company", [
    ["Announcements", "/employee/announcements", Megaphone], ["Kudos", "/employee/kudos", HandHeart], ["Directory", "/employee/directory", Users], ["Org chart", "/employee/orgchart", Network],
    ["Documents", "/employee/documents", FolderOpen, "documents:read"], ["HR help", "/employee/hr-requests", CircleHelp, "helpdesk:read"], ["Wellbeing", "/employee/wellness", Heart],
  ]],
];
export const ADMIN = [
  [null, [
    ["Overview", "/admin/dashboard", House], ["Employees", "/admin/employees", Users, "employees:read", "team"], ["Attendance", "/admin/attendance", CalendarCheck, "attendance:read", "team"],
    ["Leave requests", "/admin/leave", CalendarDays, "leave:read", "team"], ["Payroll", "/admin/payroll", WalletCards, "payroll:read", "org"],
  ]],
  ["People", [
    ["Org chart", "/admin/orgchart", Network, "employees:read", "team"], ["Departments", "/admin/departments", Building2, "employees:read", "org"], ["Recruitment", "/admin/recruitment", BriefcaseBusiness, "recruitment:read", "org"],
    ["Onboarding", "/admin/onboarding", UserPlus, "onboarding:manage", "org"], ["Exits", "/admin/exit", UserRoundX, "exit:read", "team"], ["Reviews", "/admin/performance", BarChart3, "performance:read", "team"],
    ["Goals", "/admin/goals", Target, "goals:read", "team"], ["Learning", "/admin/learning", GraduationCap, "learning:write", "org"],
  ]],
  ["Operations", [
    ["Timesheets", "/admin/timesheets", Timer, "timesheet:read", "team"], ["Shifts", "/admin/shifts", CalendarRange, "shifts:write", "org"], ["Expense claims", "/admin/expenses", Receipt, "expense:read", "team"],
    ["Travel requests", "/admin/travel", Plane, "travel:read", "team"], ["HR tickets", "/admin/hr-requests", CircleHelp, "helpdesk:manage", "org"], ["Documents", "/admin/documents", FolderOpen, "documents:read", "org"],
    ["Announcements", "/admin/announcements", Megaphone, "announcements:write", "org"], ["Holidays", "/admin/holidays", PartyPopper, "settings:write", "org"],
  ]],
  ["Insights", [
    ["Reports", "/admin/reports", FileText, "reports:read", "org"], ["People insights", "/admin/predictive-analytics", Lightbulb, "analytics:read", "org"], ["Activity log", "/admin/audit", History, "audit:read", "org"], ["Settings", "/admin/settings", Settings, "settings:write", "org"],
  ]],
];

export const allowed = (can, groups) => groups.map(([name, items]) => [name, items.filter(([, , , permission, scope]) => !permission || can(permission, scope))]).filter(([, items]) => items.length);
// Admin space appears once someone has any page in it beyond the overview.
export const hasAdmin = (can) => allowed(can, ADMIN).flatMap(([, items]) => items).length > 1;
