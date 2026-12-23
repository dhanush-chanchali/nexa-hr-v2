import { run, tx } from "../connection.js";

// self = own records, team = everyone below them in the org chart, org = everyone.
const SELF = {
  "attendance:read": "self", "leave:read": "self", "leave:apply": "self", "timesheet:read": "self", "expense:read": "self",
  "travel:read": "self", "performance:read": "self", "goals:read": "self", "documents:read": "self", "helpdesk:read": "self",
  "exit:read": "self", "salary:read": "self", "pii:read": "self",
};

const ROLES = {
  super_admin: ["Super admin", "Full access, including settings, access and the activity log", null],
  hr_admin: ["HR admin", "People, attendance, leave, hiring and engagement", {
    "employees:read": "org", "employees:write": "org", "org:write": "org", "attendance:read": "org", "leave:read": "org", "leave:approve": "org",
    "timesheet:read": "org", "performance:read": "org", "performance:write": "org", "goals:read": "org", "documents:read": "org", "helpdesk:read": "org",
    "helpdesk:manage": "org", "recruitment:read": "org", "recruitment:write": "org", "announcements:write": "org", "shifts:write": "org",
    "learning:write": "org", "onboarding:manage": "org", "exit:read": "org", "clearance:hr": "org", "reports:read": "org", "analytics:read": "org",
    "settings:write": "org", "pii:read": "org",
  }],
  payroll_admin: ["Payroll admin", "Salaries, pay runs and payslips", {
    "employees:read": "org", "attendance:read": "org", "leave:read": "org", "salary:read": "org", "salary:write": "org", "payroll:read": "org",
    "payroll:run": "org", "pii:read": "org", "reports:read": "org",
  }],
  recruiter: ["Recruiter", "Candidates and hiring", { "recruitment:read": "org", "recruitment:write": "org" }],
  finance_admin: ["Finance admin", "Expenses, travel and payroll totals", {
    "employees:read": "org", "expense:read": "org", "expense:approve": "org", "travel:read": "org", "travel:approve": "org", "payroll:read": "org",
    "salary:read": "org", "exit:read": "org", "clearance:finance": "org", "reports:read": "org",
  }],
  it_admin: ["IT admin", "Exit clearance for equipment and access", { "exit:read": "org", "clearance:it": "org", "helpdesk:read": "org", "helpdesk:manage": "org" }],
  manager: ["Manager", "Approvals and records for their own team", {
    "employees:read": "team", "attendance:read": "team", "leave:read": "team", "leave:approve": "team", "timesheet:read": "team", "expense:read": "team",
    "expense:approve": "team", "travel:read": "team", "travel:approve": "team", "performance:read": "team", "performance:write": "team", "goals:read": "team", "exit:read": "team",
  }],
  employee: ["Employee", "Their own records", {}],
  auditor: ["Auditor", "Read-only access to records and the activity log", {
    "employees:read": "org", "attendance:read": "org", "leave:read": "org", "expense:read": "org", "travel:read": "org", "payroll:read": "org",
    "salary:read": "org", "reports:read": "org", "audit:read": "org",
  }],
  contractor: ["Contractor", "Attendance, timesheets and documents", null],
};
const CONTRACTOR = { "attendance:read": "self", "timesheet:read": "self", "documents:read": "self", "helpdesk:read": "self", "pii:read": "self" };
const ADMIN_ONLY = { "users:manage": "org", "users:view_as": "org", "audit:read": "org" };

export function seedRoles() {
  const everything = Object.assign({}, SELF, ...Object.values(ROLES).map(([, , p]) => p || {}), ADMIN_ONLY);
  tx(() => {
    for (const [id, [name, description, extra]] of Object.entries(ROLES)) {
      run("INSERT OR IGNORE INTO roles (id, name, description) VALUES (?, ?, ?)", id, name, description);
      const permissions = id === "super_admin" ? Object.fromEntries(Object.keys(everything).map((p) => [p, "org"])) : id === "contractor" ? CONTRACTOR : { ...SELF, ...extra };
      for (const [permission, scope] of Object.entries(permissions)) {
        run("INSERT OR IGNORE INTO role_permissions (role_id, permission, scope) VALUES (?, ?, ?)", id, permission, scope);
      }
    }
  });
}
