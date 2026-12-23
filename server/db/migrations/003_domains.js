// Tables for the modules built in later phases. Nothing reads them yet, and a later
// migration may still change them as each module's rules are implemented.
export function up(db) {
  db.exec(`
    -- People and organisation
    CREATE TABLE positions (id INTEGER PRIMARY KEY, title TEXT NOT NULL, department TEXT NOT NULL, grade TEXT REFERENCES grades(code), location_id INTEGER REFERENCES locations(id), emp_id TEXT REFERENCES employees(id), status TEXT NOT NULL DEFAULT 'Open', budget REAL);
    CREATE TABLE cost_centers (id INTEGER PRIMARY KEY, code TEXT NOT NULL UNIQUE, name TEXT NOT NULL, legal_entity_id INTEGER REFERENCES legal_entities(id));
    CREATE TABLE dependents (id INTEGER PRIMARY KEY, emp_id TEXT NOT NULL REFERENCES employees(id), name TEXT NOT NULL, relation TEXT NOT NULL, dob TEXT, nominee_share REAL);
    CREATE TABLE custom_fields (id INTEGER PRIMARY KEY, entity TEXT NOT NULL, section TEXT NOT NULL, label TEXT NOT NULL, type TEXT NOT NULL, options_json TEXT, required INTEGER NOT NULL DEFAULT 0, visible_to_json TEXT, sort INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE custom_field_values (field_id INTEGER NOT NULL REFERENCES custom_fields(id), entity_id TEXT NOT NULL, value TEXT, PRIMARY KEY (field_id, entity_id));
    CREATE TABLE policies (id INTEGER PRIMARY KEY, title TEXT NOT NULL, category TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1, body TEXT, file_id TEXT REFERENCES files(id), audience_json TEXT, must_acknowledge INTEGER NOT NULL DEFAULT 0, published_at TEXT);
    CREATE TABLE policy_acknowledgements (policy_id INTEGER NOT NULL REFERENCES policies(id), version INTEGER NOT NULL, emp_id TEXT NOT NULL REFERENCES employees(id), acknowledged_at TEXT NOT NULL, ip TEXT, PRIMARY KEY (policy_id, version, emp_id));
    CREATE TABLE letter_templates (id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE, category TEXT NOT NULL, body TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE TABLE letters (id INTEGER PRIMARY KEY, template_id INTEGER REFERENCES letter_templates(id), emp_id TEXT NOT NULL REFERENCES employees(id), body TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'Draft', created_by TEXT, approved_by TEXT, signed_at TEXT, signature TEXT, sha256 TEXT, created_at TEXT NOT NULL);
    CREATE TABLE consents (id INTEGER PRIMARY KEY, emp_id TEXT NOT NULL REFERENCES employees(id), purpose TEXT NOT NULL, granted INTEGER NOT NULL, at TEXT NOT NULL);

    -- Time
    CREATE TABLE attendance_requests (id INTEGER PRIMARY KEY, emp_id TEXT NOT NULL REFERENCES employees(id), date TEXT NOT NULL, kind TEXT NOT NULL, in_at TEXT, out_at TEXT, reason TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'Pending', decided_by TEXT, decided_at TEXT);
    CREATE TABLE attendance_locks (month TEXT PRIMARY KEY, locked_by TEXT NOT NULL, locked_at TEXT NOT NULL, unlocked_reason TEXT);
    CREATE TABLE shift_assignments (id INTEGER PRIMARY KEY, emp_id TEXT NOT NULL REFERENCES employees(id), date TEXT NOT NULL, shift_id INTEGER NOT NULL REFERENCES shifts(id), UNIQUE (emp_id, date));
    CREATE TABLE shift_swaps (id INTEGER PRIMARY KEY, from_assignment INTEGER NOT NULL REFERENCES shift_assignments(id), to_assignment INTEGER NOT NULL REFERENCES shift_assignments(id), status TEXT NOT NULL DEFAULT 'Requested', decided_by TEXT, created_at TEXT NOT NULL);
    CREATE TABLE leave_policies (id INTEGER PRIMARY KEY, leave_type TEXT NOT NULL REFERENCES leave_types(name), applies_to_json TEXT, rules_json TEXT NOT NULL, effective_from TEXT NOT NULL, effective_to TEXT);
    CREATE TABLE leave_ledger (id INTEGER PRIMARY KEY, emp_id TEXT NOT NULL REFERENCES employees(id), leave_type TEXT NOT NULL REFERENCES leave_types(name), kind TEXT NOT NULL, days REAL NOT NULL, date TEXT NOT NULL, note TEXT);
    CREATE TABLE clients (id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE, currency TEXT NOT NULL DEFAULT 'INR');
    CREATE TABLE projects (id INTEGER PRIMARY KEY, client_id INTEGER REFERENCES clients(id), name TEXT NOT NULL, billing TEXT NOT NULL DEFAULT 'Internal', budget_hours REAL, hourly_rate REAL, status TEXT NOT NULL DEFAULT 'Active');
    CREATE TABLE project_allocations (project_id INTEGER NOT NULL REFERENCES projects(id), emp_id TEXT NOT NULL REFERENCES employees(id), percent REAL NOT NULL, from_date TEXT NOT NULL, to_date TEXT, PRIMARY KEY (project_id, emp_id, from_date));

    -- Pay
    CREATE TABLE salary_components (code TEXT PRIMARY KEY, name TEXT NOT NULL, kind TEXT NOT NULL, formula TEXT, flags_json TEXT NOT NULL, sort INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE salary_structures (id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE, components_json TEXT NOT NULL);
    CREATE TABLE payroll_inputs (id INTEGER PRIMARY KEY, month TEXT NOT NULL, emp_id TEXT NOT NULL REFERENCES employees(id), code TEXT NOT NULL, amount REAL NOT NULL, note TEXT, created_by TEXT);
    CREATE TABLE loans (id INTEGER PRIMARY KEY, emp_id TEXT NOT NULL REFERENCES employees(id), type TEXT NOT NULL, principal REAL NOT NULL, rate REAL NOT NULL DEFAULT 0, months INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'Pending', created_at TEXT NOT NULL);
    CREATE TABLE loan_installments (id INTEGER PRIMARY KEY, loan_id INTEGER NOT NULL REFERENCES loans(id), month TEXT NOT NULL, amount REAL NOT NULL, status TEXT NOT NULL DEFAULT 'Due');
    CREATE TABLE tax_declarations (id INTEGER PRIMARY KEY, emp_id TEXT NOT NULL REFERENCES employees(id), fiscal_year TEXT NOT NULL, regime TEXT NOT NULL DEFAULT 'new', items_json TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'Draft', UNIQUE (emp_id, fiscal_year));
    CREATE TABLE tax_proofs (id INTEGER PRIMARY KEY, declaration_id INTEGER NOT NULL REFERENCES tax_declarations(id), section TEXT NOT NULL, declared REAL NOT NULL, approved REAL, file_id TEXT REFERENCES files(id), status TEXT NOT NULL DEFAULT 'Pending', remark TEXT);
    CREATE TABLE compliance_filings (id INTEGER PRIMARY KEY, kind TEXT NOT NULL, period TEXT NOT NULL, due_date TEXT NOT NULL, filed_at TEXT, challan TEXT, UNIQUE (kind, period));
    CREATE TABLE benefit_plans (id INTEGER PRIMARY KEY, name TEXT NOT NULL, type TEXT NOT NULL, employer_share REAL NOT NULL, employee_share REAL NOT NULL, cover REAL);
    CREATE TABLE benefit_enrollments (plan_id INTEGER NOT NULL REFERENCES benefit_plans(id), emp_id TEXT NOT NULL REFERENCES employees(id), dependents_json TEXT, from_date TEXT NOT NULL, to_date TEXT, PRIMARY KEY (plan_id, emp_id, from_date));
    CREATE TABLE contracts (id INTEGER PRIMARY KEY, emp_id TEXT NOT NULL REFERENCES employees(id), scope_of_work TEXT, rate REAL NOT NULL, rate_type TEXT NOT NULL, currency TEXT NOT NULL DEFAULT 'INR', tds_section TEXT, start_date TEXT NOT NULL, end_date TEXT);
    CREATE TABLE contractor_invoices (id INTEGER PRIMARY KEY, contract_id INTEGER NOT NULL REFERENCES contracts(id), number TEXT NOT NULL, amount REAL NOT NULL, tds REAL NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'Submitted', submitted_at TEXT NOT NULL, UNIQUE (contract_id, number));
    CREATE TABLE exchange_rates (currency TEXT NOT NULL, date TEXT NOT NULL, inr_rate REAL NOT NULL, PRIMARY KEY (currency, date));

    -- Hiring, joining and leaving
    CREATE TABLE jobs (id INTEGER PRIMARY KEY, position_id INTEGER REFERENCES positions(id), title TEXT NOT NULL, department TEXT NOT NULL, location TEXT NOT NULL, type TEXT NOT NULL, description TEXT, status TEXT NOT NULL DEFAULT 'Draft', opened_at TEXT);
    CREATE TABLE interviews (id INTEGER PRIMARY KEY, candidate_id INTEGER NOT NULL REFERENCES recruitment(id), round TEXT NOT NULL, at TEXT NOT NULL, panel_json TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'Scheduled');
    CREATE TABLE scorecards (id INTEGER PRIMARY KEY, interview_id INTEGER NOT NULL REFERENCES interviews(id), interviewer_id TEXT NOT NULL REFERENCES employees(id), ratings_json TEXT NOT NULL, recommendation TEXT NOT NULL, notes TEXT, UNIQUE (interview_id, interviewer_id));
    CREATE TABLE offers (id INTEGER PRIMARY KEY, candidate_id INTEGER NOT NULL REFERENCES recruitment(id), annual_ctc REAL NOT NULL, join_date TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'Draft', token_hash TEXT, decided_at TEXT);
    CREATE TABLE referrals (id INTEGER PRIMARY KEY, candidate_id INTEGER NOT NULL REFERENCES recruitment(id), emp_id TEXT NOT NULL REFERENCES employees(id), bonus REAL, bonus_due TEXT, paid_at TEXT);
    CREATE TABLE background_checks (id INTEGER PRIMARY KEY, candidate_id INTEGER NOT NULL REFERENCES recruitment(id), kind TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'Pending', file_id TEXT REFERENCES files(id));
    CREATE TABLE onboarding_templates (id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE, tasks_json TEXT NOT NULL);
    CREATE TABLE onboarding_tasks (id INTEGER PRIMARY KEY, emp_id TEXT NOT NULL REFERENCES employees(id), title TEXT NOT NULL, owner TEXT NOT NULL, due_date TEXT NOT NULL, done_at TEXT, done_by TEXT);
    CREATE TABLE exit_interviews (exit_id INTEGER PRIMARY KEY REFERENCES exit_requests(id), answers_json TEXT NOT NULL, anonymous INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE settlements (exit_id INTEGER PRIMARY KEY REFERENCES exit_requests(id), lines_json TEXT NOT NULL, net REAL NOT NULL, status TEXT NOT NULL DEFAULT 'Draft', approved_by TEXT);

    -- Performance and learning
    CREATE TABLE objectives (id INTEGER PRIMARY KEY, parent_id INTEGER REFERENCES objectives(id), level TEXT NOT NULL, owner_id TEXT NOT NULL, title TEXT NOT NULL, cycle TEXT NOT NULL, weight REAL NOT NULL DEFAULT 100);
    CREATE TABLE key_results (id INTEGER PRIMARY KEY, objective_id INTEGER NOT NULL REFERENCES objectives(id), title TEXT NOT NULL, unit TEXT NOT NULL, start_value REAL NOT NULL DEFAULT 0, target_value REAL NOT NULL, current_value REAL NOT NULL DEFAULT 0, weight REAL NOT NULL);
    CREATE TABLE checkins (id INTEGER PRIMARY KEY, key_result_id INTEGER NOT NULL REFERENCES key_results(id), value REAL NOT NULL, confidence TEXT NOT NULL, comment TEXT, at TEXT NOT NULL);
    CREATE TABLE review_cycles (id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE, stage TEXT NOT NULL, starts_on TEXT NOT NULL, ends_on TEXT NOT NULL);
    CREATE TABLE peer_feedback (id INTEGER PRIMARY KEY, cycle_id INTEGER NOT NULL REFERENCES review_cycles(id), emp_id TEXT NOT NULL REFERENCES employees(id), reviewer_id TEXT NOT NULL REFERENCES employees(id), answers_json TEXT, submitted_at TEXT);
    CREATE TABLE calibrations (cycle_id INTEGER NOT NULL REFERENCES review_cycles(id), emp_id TEXT NOT NULL REFERENCES employees(id), performance INTEGER NOT NULL, potential INTEGER NOT NULL, note TEXT, PRIMARY KEY (cycle_id, emp_id));
    CREATE TABLE one_on_ones (id INTEGER PRIMARY KEY, manager_id TEXT NOT NULL REFERENCES employees(id), emp_id TEXT NOT NULL REFERENCES employees(id), at TEXT NOT NULL, agenda TEXT, private_note TEXT, status TEXT NOT NULL DEFAULT 'Booked');
    CREATE TABLE improvement_plans (id INTEGER PRIMARY KEY, emp_id TEXT NOT NULL REFERENCES employees(id), milestones_json TEXT NOT NULL, starts_on TEXT NOT NULL, ends_on TEXT NOT NULL, outcome TEXT);
    CREATE TABLE skills (id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE, family TEXT NOT NULL);
    CREATE TABLE employee_skills (emp_id TEXT NOT NULL REFERENCES employees(id), skill_id INTEGER NOT NULL REFERENCES skills(id), self_level INTEGER, manager_level INTEGER, PRIMARY KEY (emp_id, skill_id));
    CREATE TABLE lessons (id INTEGER PRIMARY KEY, training_id INTEGER NOT NULL REFERENCES trainings(id), title TEXT NOT NULL, kind TEXT NOT NULL, body TEXT, sort INTEGER NOT NULL);
    CREATE TABLE quizzes (id INTEGER PRIMARY KEY, training_id INTEGER NOT NULL REFERENCES trainings(id), questions_json TEXT NOT NULL, pass_percent INTEGER NOT NULL DEFAULT 70);
    CREATE TABLE enrollments (training_id INTEGER NOT NULL REFERENCES trainings(id), emp_id TEXT NOT NULL REFERENCES employees(id), progress INTEGER NOT NULL DEFAULT 0, due_date TEXT, completed_at TEXT, certificate_no TEXT UNIQUE, PRIMARY KEY (training_id, emp_id));

    -- Service desk, assets, engagement
    CREATE TABLE ticket_messages (id INTEGER PRIMARY KEY, ticket_id INTEGER NOT NULL REFERENCES hr_requests(id), author_id TEXT NOT NULL REFERENCES employees(id), body TEXT NOT NULL, internal INTEGER NOT NULL DEFAULT 0, at TEXT NOT NULL);
    CREATE TABLE kb_articles (id INTEGER PRIMARY KEY, title TEXT NOT NULL, category TEXT NOT NULL, body TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE TABLE assets (id INTEGER PRIMARY KEY, tag TEXT NOT NULL UNIQUE, category TEXT NOT NULL, name TEXT NOT NULL, serial TEXT, cost REAL, purchased_on TEXT, warranty_until TEXT, status TEXT NOT NULL DEFAULT 'In stock');
    CREATE TABLE asset_assignments (id INTEGER PRIMARY KEY, asset_id INTEGER NOT NULL REFERENCES assets(id), emp_id TEXT NOT NULL REFERENCES employees(id), issued_on TEXT NOT NULL, acknowledged_at TEXT, returned_on TEXT);
    CREATE TABLE travel_documents (id INTEGER PRIMARY KEY, emp_id TEXT NOT NULL REFERENCES employees(id), kind TEXT NOT NULL, country TEXT NOT NULL, number TEXT NOT NULL, expires_on TEXT NOT NULL);
    CREATE TABLE surveys (id INTEGER PRIMARY KEY, title TEXT NOT NULL, questions_json TEXT NOT NULL, anonymous INTEGER NOT NULL DEFAULT 1, audience_json TEXT, status TEXT NOT NULL DEFAULT 'Draft', closes_on TEXT);
    CREATE TABLE survey_participants (survey_id INTEGER NOT NULL REFERENCES surveys(id), emp_id TEXT NOT NULL REFERENCES employees(id), PRIMARY KEY (survey_id, emp_id));
    CREATE TABLE survey_responses (id INTEGER PRIMARY KEY, survey_id INTEGER NOT NULL REFERENCES surveys(id), department TEXT, answers_json TEXT NOT NULL); -- no employee id, on purpose
    CREATE TABLE points_ledger (id INTEGER PRIMARY KEY, emp_id TEXT NOT NULL REFERENCES employees(id), points INTEGER NOT NULL, reason TEXT NOT NULL, at TEXT NOT NULL);
    CREATE TABLE mood_checkins (id INTEGER PRIMARY KEY, emp_id TEXT NOT NULL REFERENCES employees(id), mood INTEGER NOT NULL, note TEXT, at TEXT NOT NULL);
    CREATE TABLE suggestions (id INTEGER PRIMARY KEY, body TEXT NOT NULL, at TEXT NOT NULL); -- anonymous

    -- Workflows and platform
    CREATE TABLE workflows (id INTEGER PRIMARY KEY, module TEXT NOT NULL, name TEXT NOT NULL, condition_json TEXT, steps_json TEXT NOT NULL, enabled INTEGER NOT NULL DEFAULT 1);
    CREATE TABLE approvals (id INTEGER PRIMARY KEY, workflow_id INTEGER REFERENCES workflows(id), module TEXT NOT NULL, entity_id TEXT NOT NULL, step INTEGER NOT NULL DEFAULT 1, approver_id TEXT REFERENCES employees(id), status TEXT NOT NULL DEFAULT 'Pending', payload_json TEXT, created_by TEXT NOT NULL, created_at TEXT NOT NULL, decided_at TEXT);
    CREATE TABLE delegations (id INTEGER PRIMARY KEY, from_emp TEXT NOT NULL REFERENCES employees(id), to_emp TEXT NOT NULL REFERENCES employees(id), from_date TEXT NOT NULL, to_date TEXT NOT NULL);
    CREATE TABLE automations (id INTEGER PRIMARY KEY, name TEXT NOT NULL, trigger TEXT NOT NULL, conditions_json TEXT, actions_json TEXT NOT NULL, enabled INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE automation_runs (id INTEGER PRIMARY KEY, automation_id INTEGER NOT NULL REFERENCES automations(id), at TEXT NOT NULL, ok INTEGER NOT NULL, detail TEXT);
    CREATE TABLE saved_reports (id INTEGER PRIMARY KEY, name TEXT NOT NULL, owner_id TEXT NOT NULL REFERENCES employees(id), definition_json TEXT NOT NULL, shared_with_json TEXT);
    CREATE TABLE api_keys (id INTEGER PRIMARY KEY, name TEXT NOT NULL, key_hash TEXT NOT NULL UNIQUE, scopes_json TEXT NOT NULL, last_used_at TEXT, revoked_at TEXT);
    CREATE TABLE webhooks (id INTEGER PRIMARY KEY, url TEXT NOT NULL, events_json TEXT NOT NULL, secret TEXT NOT NULL, enabled INTEGER NOT NULL DEFAULT 1);
    CREATE TABLE webhook_deliveries (id INTEGER PRIMARY KEY, webhook_id INTEGER NOT NULL REFERENCES webhooks(id), event TEXT NOT NULL, status INTEGER, at TEXT NOT NULL);
  `);
}
