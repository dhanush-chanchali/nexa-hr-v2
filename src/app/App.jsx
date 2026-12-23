import { Component, Suspense, lazy } from "react";
import { HashRouter, Navigate, Outlet, Route, Routes, useLocation } from "react-router-dom";
import { Card, Page, Button, Empty } from "../components/ui/index.jsx";
import { Shell } from "../components/layout/Shell.jsx";
import { ADMIN, MY_SPACE } from "./nav.js";
import { AttendanceProvider } from "./attendance.jsx";
import { AuthProvider, useAuth } from "./auth.jsx";
import { ThemeProvider } from "./theme.jsx";
import { ToastProvider } from "./toast.jsx";

const page = (load, name) => lazy(() => load().then((m) => ({ default: m[name] })));
const Login = page(() => import("../pages/auth/Login.jsx"), "Login");
const Reset = page(() => import("../pages/auth/Login.jsx"), "Reset");
const NewPassword = page(() => import("../pages/auth/Login.jsx"), "NewPassword");
const MyHome = page(() => import("../pages/home/MyHome.jsx"), "MyHome");
const Overview = page(() => import("../pages/home/Overview.jsx"), "Overview");
const Attendance = page(() => import("../pages/time/Attendance.jsx"), "Attendance");
const TeamAttendance = page(() => import("../pages/time/TeamAttendance.jsx"), "TeamAttendance");
const Leave = page(() => import("../pages/time/Leave.jsx"), "Leave");
const TeamLeave = page(() => import("../pages/time/TeamLeave.jsx"), "TeamLeave");
const Timesheets = page(() => import("../pages/time/Timesheets.jsx"), "Timesheets");
const Shifts = page(() => import("../pages/time/Shifts.jsx"), "Shifts");
const Holidays = page(() => import("../pages/time/Holidays.jsx"), "Holidays");
const Payslips = page(() => import("../pages/pay/Payslips.jsx"), "Payslips");
const Salary = page(() => import("../pages/pay/Salary.jsx"), "Salary");
const Payroll = page(() => import("../pages/pay/Payroll.jsx"), "Payroll");
const Expenses = page(() => import("../pages/pay/Expenses.jsx"), "Expenses");
const Travel = page(() => import("../pages/pay/Travel.jsx"), "Travel");
const Employees = page(() => import("../pages/people/Employees.jsx"), "Employees");
const Directory = page(() => import("../pages/people/Directory.jsx"), "Directory");
const OrgChart = page(() => import("../pages/people/OrgChart.jsx"), "OrgChart");
const Departments = page(() => import("../pages/people/Departments.jsx"), "Departments");
const Profile = page(() => import("../pages/people/Profile.jsx"), "Profile");
const Recruitment = page(() => import("../pages/people/Recruitment.jsx"), "Recruitment");
const Onboarding = page(() => import("../pages/people/Onboarding.jsx"), "Onboarding");
const Exit = page(() => import("../pages/people/Exit.jsx"), "Exit");
const Performance = page(() => import("../pages/growth/Performance.jsx"), "Performance");
const Goals = page(() => import("../pages/growth/Goals.jsx"), "Goals");
const Learning = page(() => import("../pages/growth/Learning.jsx"), "Learning");
const Announcements = page(() => import("../pages/company/Announcements.jsx"), "Announcements");
const Kudos = page(() => import("../pages/company/Kudos.jsx"), "Kudos");
const Documents = page(() => import("../pages/company/Documents.jsx"), "Documents");
const Helpdesk = page(() => import("../pages/company/Helpdesk.jsx"), "Helpdesk");
const Wellbeing = page(() => import("../pages/company/Wellbeing.jsx"), "Wellbeing");
const Reports = page(() => import("../pages/admin/Reports.jsx"), "Reports");
const Insights = page(() => import("../pages/admin/Insights.jsx"), "Insights");
const AuditLog = page(() => import("../pages/admin/AuditLog.jsx"), "AuditLog");
const Settings = page(() => import("../pages/admin/Settings.jsx"), "Settings");

const PAGES = [
  ["/employee/dashboard", <MyHome />], ["/employee/attendance", <Attendance />], ["/employee/leave", <Leave />], ["/employee/payslips", <Payslips />], ["/employee/salary", <Salary />],
  ["/employee/timesheet", <Timesheets />], ["/employee/shifts", <Shifts />], ["/employee/holidays", <Holidays />], ["/employee/expenses", <Expenses />], ["/employee/travel", <Travel />],
  ["/employee/goals", <Goals />], ["/employee/performance", <Performance />], ["/employee/learning", <Learning />], ["/employee/announcements", <Announcements />], ["/employee/kudos", <Kudos />],
  ["/employee/directory", <Directory />], ["/employee/orgchart", <OrgChart />], ["/employee/documents", <Documents />], ["/employee/hr-requests", <Helpdesk />], ["/employee/wellness", <Wellbeing />],
  ["/employee/profile", <Profile />], ["/employee/onboarding", <Onboarding />], ["/employee/exit", <Exit />],
  ["/admin/dashboard", <Overview />], ["/admin/employees", <Employees />], ["/admin/attendance", <TeamAttendance />], ["/admin/leave", <TeamLeave />], ["/admin/payroll", <Payroll />], ["/admin/orgchart", <OrgChart admin />],
  ["/admin/departments", <Departments />], ["/admin/recruitment", <Recruitment />], ["/admin/onboarding", <Onboarding team />], ["/admin/exit", <Exit team />], ["/admin/performance", <Performance team />], ["/admin/goals", <Goals team />],
  ["/admin/learning", <Learning admin />], ["/admin/timesheets", <Timesheets team />], ["/admin/shifts", <Shifts team />], ["/admin/expenses", <Expenses team />], ["/admin/travel", <Travel team />], ["/admin/hr-requests", <Helpdesk team />],
  ["/admin/documents", <Documents team />], ["/admin/announcements", <Announcements />], ["/admin/holidays", <Holidays />], ["/admin/reports", <Reports />], ["/admin/predictive-analytics", <Insights />], ["/admin/audit", <AuditLog />], ["/admin/settings", <Settings />],
];
const MOVED = [["/employee/leave/apply", "/employee/leave?new=1"], ["/employee/settings", "/employee/profile"], ["/admin/kudos", "/employee/kudos"], ["/admin/wellness", "/employee/wellness"], ["/admin/timesheet", "/admin/timesheets"], ["/employee/timesheets", "/employee/timesheet"]];
const RULES = Object.fromEntries([...MY_SPACE, ...ADMIN].flatMap(([, items]) => items).map(([, to, , permission, scope]) => [to, [permission, scope]]));

function Guard({ path, children }) {
  const { can } = useAuth();
  const [permission, scope] = RULES[path] || [];
  return !permission || can(permission, scope) ? children : <Page title="No access"><Card><Empty title="You don't have access to this page">Ask an administrator if you think you should.</Empty></Card></Page>;
}

// Signed in, and past a first-time password change.
function Inside() {
  const { user } = useAuth();
  const { pathname, search } = useLocation();
  if (!user) return <Navigate to="/login" replace state={{ from: pathname + search }} />;
  if (user.must_change_password && !user.viewed_by) return <NewPassword />;
  return <AttendanceProvider><Outlet /></AttendanceProvider>;
}

function Screens() {
  const { user, error, refresh } = useAuth();
  if (error) return <div className="auth-form" style={{ minHeight: "100vh" }}><Empty title="Can't reach the server" action={<Button variant="primary" onClick={refresh}>Try again</Button>}>Check that it's running, then try again.</Empty></div>;
  if (user === undefined) return null;
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/reset/:token" element={<Reset />} />
      <Route element={<Inside />}>
        <Route element={<Shell />}>
          {PAGES.map(([path, element]) => <Route key={path} path={path} element={<Guard path={path}>{element}</Guard>} />)}
          {MOVED.map(([from, to]) => <Route key={from} path={from} element={<Navigate to={to} replace />} />)}
          <Route path="/admin/*" element={<Navigate to="/admin/dashboard" replace />} />
          <Route path="*" element={<Navigate to="/employee/dashboard" replace />} />
        </Route>
      </Route>
    </Routes>
  );
}

class CrashScreen extends Component {
  state = { crashed: false };
  static getDerivedStateFromError() { return { crashed: true }; }
  render() {
    return this.state.crashed ? <div className="auth-form" style={{ minHeight: "100vh" }}><Empty title="Something went wrong on this page" action={<Button variant="primary" onClick={() => location.reload()}>Reload</Button>}>Your saved data is safe.</Empty></div> : this.props.children;
  }
}

export function App() {
  return <ThemeProvider><CrashScreen><ToastProvider><AuthProvider><HashRouter><Suspense fallback={null}><Screens /></Suspense></HashRouter></AuthProvider></ToastProvider></CrashScreen></ThemeProvider>;
}
