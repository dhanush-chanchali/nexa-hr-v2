import { insert } from "../db/connection.js";

export function notify(empId, category, title, body, link) {
  if (empId) insert("notifications", { emp_id: empId, category, title, body, link, created_at: new Date().toISOString() });
}

// No mail server is connected yet. Messages are kept in the outbox so each one can be checked.
export function sendEmail(recipient, subject, body) {
  insert("outbox", { recipient, subject, body, created_at: new Date().toISOString() });
}
