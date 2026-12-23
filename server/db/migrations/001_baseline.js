// The original tables. IF NOT EXISTS, so a database made before migrations existed is adopted as it is.
export function up(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS departments (
      dept_id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT UNIQUE NOT NULL,
      code TEXT NOT NULL,
      budget REAL DEFAULT 0.00
    );
    CREATE TABLE IF NOT EXISTS employees (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      department TEXT NOT NULL,
      designation TEXT NOT NULL,
      location TEXT NOT NULL,
      salary REAL NOT NULL,
      status TEXT DEFAULT 'Active',
      role TEXT DEFAULT 'employee',
      reports_to TEXT,
      phone TEXT,
      avatar TEXT
    );
    CREATE TABLE IF NOT EXISTS attendance (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      emp_id TEXT NOT NULL,
      date TEXT NOT NULL,
      punch_in TEXT,
      punch_out TEXT,
      work_hours REAL DEFAULT 0,
      status TEXT DEFAULT 'Present',
      notes TEXT,
      FOREIGN KEY (emp_id) REFERENCES employees(id)
    );
    CREATE TABLE IF NOT EXISTS leaves (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      emp_id TEXT NOT NULL,
      emp_name TEXT NOT NULL,
      type TEXT NOT NULL,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      days INTEGER NOT NULL,
      reason TEXT,
      status TEXT DEFAULT 'Pending',
      applied_on TEXT NOT NULL,
      FOREIGN KEY (emp_id) REFERENCES employees(id)
    );
    CREATE TABLE IF NOT EXISTS timesheets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      emp_id TEXT NOT NULL,
      week_start TEXT NOT NULL,
      project TEXT NOT NULL,
      task TEXT NOT NULL,
      monday REAL DEFAULT 0,
      tuesday REAL DEFAULT 0,
      wednesday REAL DEFAULT 0,
      thursday REAL DEFAULT 0,
      friday REAL DEFAULT 0,
      total_hours REAL DEFAULT 0,
      status TEXT DEFAULT 'Draft',
      FOREIGN KEY (emp_id) REFERENCES employees(id)
    );
    CREATE TABLE IF NOT EXISTS expenses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      emp_id TEXT NOT NULL,
      emp_name TEXT NOT NULL,
      category TEXT NOT NULL,
      amount REAL NOT NULL,
      date TEXT NOT NULL,
      description TEXT,
      receipt_url TEXT,
      status TEXT DEFAULT 'Pending',
      FOREIGN KEY (emp_id) REFERENCES employees(id)
    );
    CREATE TABLE IF NOT EXISTS recruitment (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      role TEXT NOT NULL,
      department TEXT NOT NULL,
      experience TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT,
      stage TEXT DEFAULT 'Applied',
      resume_score INTEGER DEFAULT 80,
      ai_notes TEXT,
      status TEXT DEFAULT 'Active',
      applied_date TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS performance (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      emp_id TEXT NOT NULL,
      cycle TEXT NOT NULL,
      self_rating REAL DEFAULT 4.0,
      manager_rating REAL DEFAULT 4.2,
      feedback TEXT,
      goals_achieved TEXT,
      strengths TEXT,
      status TEXT DEFAULT 'Completed',
      FOREIGN KEY (emp_id) REFERENCES employees(id)
    );
    CREATE TABLE IF NOT EXISTS goals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      emp_id TEXT NOT NULL,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      target_date TEXT NOT NULL,
      progress INTEGER DEFAULT 0,
      status TEXT DEFAULT 'In Progress',
      key_results TEXT,
      FOREIGN KEY (emp_id) REFERENCES employees(id)
    );
    CREATE TABLE IF NOT EXISTS documents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      emp_id TEXT,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      file_size TEXT NOT NULL,
      file_type TEXT NOT NULL,
      upload_date TEXT NOT NULL,
      status TEXT DEFAULT 'Verified'
    );
    CREATE TABLE IF NOT EXISTS hr_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      emp_id TEXT NOT NULL,
      emp_name TEXT NOT NULL,
      category TEXT NOT NULL,
      subject TEXT NOT NULL,
      description TEXT,
      priority TEXT DEFAULT 'Medium',
      status TEXT DEFAULT 'Open',
      created_at TEXT NOT NULL,
      FOREIGN KEY (emp_id) REFERENCES employees(id)
    );
    CREATE TABLE IF NOT EXISTS announcements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      category TEXT NOT NULL,
      author TEXT NOT NULL,
      audience TEXT DEFAULT 'All Employees',
      pinned INTEGER DEFAULT 0,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS holidays (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      date TEXT NOT NULL,
      day TEXT NOT NULL,
      type TEXT DEFAULT 'Public Holiday'
    );
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS shifts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      grace_mins INTEGER DEFAULT 15,
      type TEXT DEFAULT 'Fixed'
    );
    CREATE TABLE IF NOT EXISTS travel_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      emp_id TEXT NOT NULL,
      emp_name TEXT NOT NULL,
      destination TEXT NOT NULL,
      purpose TEXT NOT NULL,
      departure_date TEXT NOT NULL,
      return_date TEXT NOT NULL,
      estimated_cost REAL DEFAULT 0,
      status TEXT DEFAULT 'Pending',
      created_at TEXT NOT NULL,
      FOREIGN KEY (emp_id) REFERENCES employees(id)
    );
    CREATE TABLE IF NOT EXISTS trainings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      duration TEXT NOT NULL,
      instructor TEXT NOT NULL,
      modules INTEGER DEFAULT 5,
      rating REAL DEFAULT 4.8,
      status TEXT DEFAULT 'Enrolled',
      progress INTEGER DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS kudos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sender_id TEXT NOT NULL,
      sender_name TEXT NOT NULL,
      recipient_id TEXT NOT NULL,
      recipient_name TEXT NOT NULL,
      badge_type TEXT NOT NULL,
      message TEXT NOT NULL,
      likes INTEGER DEFAULT 0,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS exit_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      emp_id TEXT NOT NULL,
      emp_name TEXT NOT NULL,
      resignation_date TEXT NOT NULL,
      requested_lwd TEXT NOT NULL,
      reason TEXT NOT NULL,
      notice_period_days INTEGER DEFAULT 60,
      it_clearance TEXT DEFAULT 'Pending',
      finance_clearance TEXT DEFAULT 'Pending',
      hr_clearance TEXT DEFAULT 'Pending',
      status TEXT DEFAULT 'Under Review',
      FOREIGN KEY (emp_id) REFERENCES employees(id)
    );
  `);

  const columns = db.prepare("PRAGMA table_info(attendance)").all().map((c) => c.name);
  for (const col of ["punch_in_at", "punch_out_at"]) {
    if (!columns.includes(col)) db.exec(`ALTER TABLE attendance ADD COLUMN ${col} TEXT`);
  }
}
