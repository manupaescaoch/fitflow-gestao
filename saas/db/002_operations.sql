-- Base Flow V0.3: additive operations; no existing row is changed.
CREATE TABLE ff_plans (
 id TEXT PRIMARY KEY,
 tenant_id TEXT NOT NULL REFERENCES ff_workspaces(id),
 name TEXT NOT NULL CHECK(length(trim(name)) BETWEEN 2 AND 80),
 duration_days INTEGER NOT NULL CHECK(duration_days BETWEEN 1 AND 730),
 price_cents INTEGER NOT NULL CHECK(price_cents BETWEEN 0 AND 100000000),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE(tenant_id,id), UNIQUE(tenant_id,name)
);
CREATE TABLE ff_contracts (
 id TEXT PRIMARY KEY,
 tenant_id TEXT NOT NULL,
 student_id TEXT NOT NULL,
 plan_id TEXT NOT NULL,
 previous_id TEXT,
 plan_name TEXT NOT NULL,
 price_cents INTEGER NOT NULL CHECK(price_cents BETWEEN 0 AND 100000000),
 starts_on TEXT NOT NULL,
 expires_on TEXT NOT NULL CHECK(expires_on>=starts_on),
 status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','renewed')),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE(tenant_id,id), UNIQUE(tenant_id,id,student_id), UNIQUE(tenant_id,previous_id),
 FOREIGN KEY(tenant_id,student_id) REFERENCES ff_students(tenant_id,id),
 FOREIGN KEY(tenant_id,plan_id) REFERENCES ff_plans(tenant_id,id),
 FOREIGN KEY(tenant_id,previous_id,student_id) REFERENCES ff_contracts(tenant_id,id,student_id)
);
CREATE INDEX ff_contract_student ON ff_contracts(tenant_id,student_id,expires_on);
CREATE INDEX ff_contract_renew ON ff_contracts(tenant_id,status,expires_on);
CREATE TRIGGER ff_contract_validate BEFORE INSERT ON ff_contracts
BEGIN
 SELECT CASE WHEN NEW.previous_id IS NULL AND EXISTS(
  SELECT 1 FROM ff_contracts WHERE tenant_id=NEW.tenant_id AND student_id=NEW.student_id AND status='active'
 ) THEN RAISE(ABORT,'contract already exists') END;
 SELECT CASE WHEN NEW.previous_id IS NOT NULL AND NOT EXISTS(
  SELECT 1 FROM ff_contracts WHERE tenant_id=NEW.tenant_id AND id=NEW.previous_id
  AND student_id=NEW.student_id AND status='active' AND expires_on<NEW.starts_on
 ) THEN RAISE(ABORT,'invalid renewal') END;
END;
CREATE TRIGGER ff_contract_renewed AFTER INSERT ON ff_contracts WHEN NEW.previous_id IS NOT NULL
BEGIN
 UPDATE ff_contracts SET status='renewed' WHERE tenant_id=NEW.tenant_id AND id=NEW.previous_id;
END;
CREATE TABLE ff_holidays (
 tenant_id TEXT NOT NULL REFERENCES ff_workspaces(id),
 day TEXT NOT NULL,
 name TEXT NOT NULL CHECK(length(trim(name)) BETWEEN 2 AND 80),
 PRIMARY KEY(tenant_id,day)
);
CREATE TABLE ff_deliveries (
 id TEXT PRIMARY KEY,
 tenant_id TEXT NOT NULL,
 student_id TEXT NOT NULL,
 received_on TEXT NOT NULL,
 due_on TEXT NOT NULL CHECK(due_on>=received_on),
 delivered_on TEXT,
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','done')),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE(tenant_id,id),
 FOREIGN KEY(tenant_id,student_id) REFERENCES ff_students(tenant_id,id),
 CHECK((status='pending' AND delivered_on IS NULL) OR (status='done' AND delivered_on>=received_on))
);
CREATE INDEX ff_delivery_due ON ff_deliveries(tenant_id,status,due_on);
CREATE UNIQUE INDEX ff_delivery_pending ON ff_deliveries(tenant_id,student_id) WHERE status='pending';
CREATE TRIGGER ff_delivery_complete AFTER UPDATE OF status ON ff_deliveries
WHEN OLD.status='pending' AND NEW.status='done'
BEGIN
 INSERT INTO ff_cycles(id,tenant_id,student_id,delivered_on) VALUES(NEW.id,NEW.tenant_id,NEW.student_id,NEW.delivered_on);
END;
