-- FitFlow SaaS HML: dedicated Cloudflare D1 only.
PRAGMA foreign_keys = ON;
CREATE TABLE ff_workspaces (
 id TEXT PRIMARY KEY,
 owner_subject TEXT NOT NULL,
 name TEXT NOT NULL CHECK(length(trim(name)) BETWEEN 2 AND 80),
 brand_color TEXT NOT NULL DEFAULT '#F97316',
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX ff_workspace_owner ON ff_workspaces(owner_subject);
CREATE TABLE ff_memberships (
 tenant_id TEXT NOT NULL REFERENCES ff_workspaces(id) ON DELETE CASCADE,
 user_subject TEXT NOT NULL,
 role TEXT NOT NULL CHECK(role IN ('coach','viewer')),
 PRIMARY KEY(tenant_id,user_subject)
);
CREATE INDEX ff_members_subject ON ff_memberships(user_subject,tenant_id);
CREATE TABLE ff_students (
 id TEXT PRIMARY KEY,
 tenant_id TEXT NOT NULL REFERENCES ff_workspaces(id) ON DELETE RESTRICT,
 name TEXT NOT NULL CHECK(length(trim(name)) BETWEEN 2 AND 100),
 email TEXT,
 whatsapp TEXT,
 status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','paused','closed')),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE(tenant_id,id)
);
CREATE INDEX ff_students_tenant ON ff_students(tenant_id,created_at);
CREATE TABLE ff_cycles (
 id TEXT PRIMARY KEY,
 tenant_id TEXT NOT NULL,
 student_id TEXT NOT NULL,
 delivered_on TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(tenant_id,student_id) REFERENCES ff_students(tenant_id,id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,id), UNIQUE(tenant_id,student_id,delivered_on)
);
CREATE TABLE ff_jobs (
 id INTEGER PRIMARY KEY,
 tenant_id TEXT NOT NULL,
 cycle_id TEXT NOT NULL,
 kind TEXT NOT NULL CHECK(kind IN ('D7','D15','D21','D30')),
 due_on TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','pending','done','error','cancelled')),
 FOREIGN KEY(tenant_id,cycle_id) REFERENCES ff_cycles(tenant_id,id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,cycle_id,kind)
);
CREATE INDEX ff_jobs_due ON ff_jobs(tenant_id,status,due_on);
-- Same transaction as the cycle creation; always draft, never sends anything.
CREATE TRIGGER ff_cycle_schedule AFTER INSERT ON ff_cycles
BEGIN
 INSERT INTO ff_jobs(tenant_id,cycle_id,kind,due_on) VALUES
  (NEW.tenant_id,NEW.id,'D7',date(NEW.delivered_on,'+7 days')),
  (NEW.tenant_id,NEW.id,'D15',date(NEW.delivered_on,'+15 days')),
  (NEW.tenant_id,NEW.id,'D21',date(NEW.delivered_on,'+21 days')),
  (NEW.tenant_id,NEW.id,'D30',date(NEW.delivered_on,'+30 days'));
END;
