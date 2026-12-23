// Accounts, access, audit, files, pay history and payslips.
export function up(db) {
  db.exec(`
    -- Company structure
    CREATE TABLE legal_entities (
      id INTEGER PRIMARY KEY, name TEXT NOT NULL, cin TEXT, pan TEXT, tan TEXT, gstin TEXT,
      pf_code TEXT, esi_code TEXT, address TEXT, currency TEXT NOT NULL DEFAULT 'INR',
      timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata', fiscal_year_start INTEGER NOT NULL DEFAULT 4
    );
    CREATE TABLE locations (
      id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE, state TEXT NOT NULL, country TEXT NOT NULL DEFAULT 'IN',
      latitude REAL, longitude REAL, geofence_m INTEGER
    );
    CREATE TABLE grades (
      code TEXT PRIMARY KEY, name TEXT NOT NULL, salary_min REAL NOT NULL, salary_mid REAL NOT NULL, salary_max REAL NOT NULL
    );

    ALTER TABLE employees ADD COLUMN join_date TEXT;
    ALTER TABLE employees ADD COLUMN exit_date TEXT;
    ALTER TABLE employees ADD COLUMN employment_type TEXT NOT NULL DEFAULT 'Full-time';
    ALTER TABLE employees ADD COLUMN work_mode TEXT NOT NULL DEFAULT 'Hybrid';
    ALTER TABLE employees ADD COLUMN grade TEXT REFERENCES grades(code);
    ALTER TABLE employees ADD COLUMN gender TEXT;
    ALTER TABLE employees ADD COLUMN legal_entity_id INTEGER REFERENCES legal_entities(id);

    -- Kept apart from employees so an ordinary employee query can never return it.
    CREATE TABLE employee_private (
      emp_id TEXT PRIMARY KEY REFERENCES employees(id),
      dob TEXT, personal_email TEXT, address TEXT, blood_group TEXT,
      emergency_name TEXT, emergency_relation TEXT, emergency_phone TEXT,
      pan TEXT, aadhaar TEXT, uan TEXT, esic TEXT, bank_name TEXT, bank_account TEXT, ifsc TEXT
    );

    -- Effective-dated history: the row without effective_to is the current one.
    CREATE TABLE job_history (
      id INTEGER PRIMARY KEY, emp_id TEXT NOT NULL REFERENCES employees(id),
      department TEXT NOT NULL, designation TEXT NOT NULL, location TEXT NOT NULL, reports_to TEXT,
      status TEXT NOT NULL, effective_from TEXT NOT NULL, effective_to TEXT, reason TEXT, changed_by TEXT
    );
    CREATE INDEX idx_job_history ON job_history(emp_id, effective_from);
    CREATE TABLE salary_history (
      id INTEGER PRIMARY KEY, emp_id TEXT NOT NULL REFERENCES employees(id),
      monthly_gross REAL NOT NULL CHECK (monthly_gross >= 0), effective_from TEXT NOT NULL, effective_to TEXT,
      reason TEXT, changed_by TEXT
    );
    CREATE INDEX idx_salary_history ON salary_history(emp_id, effective_from);

    -- Accounts
    CREATE TABLE users (
      id INTEGER PRIMARY KEY, emp_id TEXT NOT NULL UNIQUE REFERENCES employees(id), email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT NOT NULL, failed_attempts INTEGER NOT NULL DEFAULT 0, locked_until TEXT,
      must_change_password INTEGER NOT NULL DEFAULT 0, totp_secret TEXT, totp_enabled INTEGER NOT NULL DEFAULT 0,
      totp_last_step INTEGER, backup_codes TEXT, disabled INTEGER NOT NULL DEFAULT 0, last_login_at TEXT, created_at TEXT NOT NULL
    );
    CREATE TABLE sessions (
      id TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), viewed_by INTEGER REFERENCES users(id),
      ip TEXT, user_agent TEXT, created_at TEXT NOT NULL, expires_at TEXT NOT NULL, revoked_at TEXT
    );
    CREATE INDEX idx_sessions_user ON sessions(user_id);
    CREATE TABLE password_resets (
      token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), expires_at TEXT NOT NULL, used_at TEXT
    );
    CREATE TABLE roles (id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT NOT NULL);
    CREATE TABLE role_permissions (
      role_id TEXT NOT NULL REFERENCES roles(id), permission TEXT NOT NULL,
      scope TEXT NOT NULL CHECK (scope IN ('self', 'team', 'org')), PRIMARY KEY (role_id, permission)
    );
    CREATE TABLE user_roles (
      user_id INTEGER NOT NULL REFERENCES users(id), role_id TEXT NOT NULL REFERENCES roles(id), PRIMARY KEY (user_id, role_id)
    );

    -- Audit rows can be added but never changed or removed.
    CREATE TABLE audit_logs (
      id INTEGER PRIMARY KEY, at TEXT NOT NULL, actor_id TEXT, actor_name TEXT, actor_roles TEXT, viewed_by TEXT,
      action TEXT NOT NULL, entity TEXT NOT NULL, entity_id TEXT, before_json TEXT, after_json TEXT, ip TEXT, user_agent TEXT
    );
    CREATE INDEX idx_audit_at ON audit_logs(at);
    CREATE TRIGGER audit_no_update BEFORE UPDATE ON audit_logs BEGIN SELECT RAISE(ABORT, 'Audit log is append-only'); END;
    CREATE TRIGGER audit_no_delete BEFORE DELETE ON audit_logs BEGIN SELECT RAISE(ABORT, 'Audit log is append-only'); END;

    CREATE TABLE notifications (
      id INTEGER PRIMARY KEY, emp_id TEXT NOT NULL REFERENCES employees(id), category TEXT NOT NULL,
      title TEXT NOT NULL, body TEXT NOT NULL, link TEXT, created_at TEXT NOT NULL, read_at TEXT
    );
    CREATE INDEX idx_notifications ON notifications(emp_id, id);
    CREATE TABLE outbox (
      id INTEGER PRIMARY KEY, channel TEXT NOT NULL DEFAULT 'email', recipient TEXT NOT NULL,
      subject TEXT NOT NULL, body TEXT NOT NULL, created_at TEXT NOT NULL
    );
    CREATE TABLE files (
      id TEXT PRIMARY KEY, emp_id TEXT NOT NULL REFERENCES employees(id), original_name TEXT NOT NULL, stored_name TEXT NOT NULL,
      mime TEXT NOT NULL, size INTEGER NOT NULL, sha256 TEXT NOT NULL, purpose TEXT NOT NULL, created_at TEXT NOT NULL
    );
    ALTER TABLE documents ADD COLUMN file_id TEXT REFERENCES files(id);
    ALTER TABLE expenses ADD COLUMN file_id TEXT REFERENCES files(id);
    ALTER TABLE expenses ADD COLUMN title TEXT;
    ALTER TABLE expenses ADD COLUMN merchant TEXT;
    ALTER TABLE expenses ADD COLUMN bill_number TEXT;
    ALTER TABLE expenses ADD COLUMN payment_mode TEXT;
    ALTER TABLE expenses ADD COLUMN billable INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE expenses ADD COLUMN decided_by TEXT;
    ALTER TABLE expenses ADD COLUMN decided_at TEXT;
    ALTER TABLE travel_requests ADD COLUMN decided_by TEXT;
    ALTER TABLE travel_requests ADD COLUMN decided_at TEXT;

    -- Leave
    CREATE TABLE leave_types (
      name TEXT PRIMARY KEY, annual_quota REAL, paid INTEGER NOT NULL DEFAULT 1, sort INTEGER NOT NULL DEFAULT 0
    );
    ALTER TABLE leaves ADD COLUMN decided_by TEXT;
    ALTER TABLE leaves ADD COLUMN decided_at TEXT;
    ALTER TABLE leaves ADD COLUMN decision_note TEXT;
    CREATE INDEX idx_leaves_emp ON leaves(emp_id, start_date);
    CREATE INDEX idx_attendance_emp ON attendance(emp_id, date);
    ALTER TABLE holidays ADD COLUMN optional INTEGER NOT NULL DEFAULT 0;

    -- Payroll. A finished run is a snapshot: its payslips never change afterwards.
    CREATE TABLE payroll_runs (
      id INTEGER PRIMARY KEY, month TEXT NOT NULL UNIQUE, status TEXT NOT NULL CHECK (status IN ('Finalised')),
      employees INTEGER NOT NULL, gross REAL NOT NULL, deductions REAL NOT NULL, net REAL NOT NULL,
      pay_date TEXT NOT NULL, run_by TEXT, run_at TEXT NOT NULL
    );
    CREATE TABLE payslips (
      id INTEGER PRIMARY KEY, number TEXT NOT NULL UNIQUE, run_id INTEGER NOT NULL REFERENCES payroll_runs(id),
      emp_id TEXT NOT NULL REFERENCES employees(id), month TEXT NOT NULL, department TEXT NOT NULL, designation TEXT NOT NULL,
      location TEXT NOT NULL, days_in_month INTEGER NOT NULL, lop_days REAL NOT NULL, monthly_gross REAL NOT NULL,
      earnings_json TEXT NOT NULL, deductions_json TEXT NOT NULL, employer_json TEXT NOT NULL,
      gross REAL NOT NULL, deductions REAL NOT NULL, net REAL NOT NULL, UNIQUE (emp_id, month)
    );
    CREATE TRIGGER payslip_no_update BEFORE UPDATE ON payslips BEGIN SELECT RAISE(ABORT, 'Payslips are final'); END;
    CREATE TRIGGER payslip_no_delete BEFORE DELETE ON payslips BEGIN SELECT RAISE(ABORT, 'Payslips are final'); END;

    CREATE TABLE kudos_likes (
      kudos_id INTEGER NOT NULL REFERENCES kudos(id), emp_id TEXT NOT NULL REFERENCES employees(id), PRIMARY KEY (kudos_id, emp_id)
    );
  `);
}
