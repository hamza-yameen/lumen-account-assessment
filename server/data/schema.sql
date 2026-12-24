CREATE TABLE manager (
  id    INTEGER PRIMARY KEY,
  name  TEXT NOT NULL,
  token TEXT NOT NULL UNIQUE,
  role  TEXT NOT NULL CHECK (role IN ('manager', 'lead'))
);

CREATE TABLE salon (
  id        INTEGER PRIMARY KEY,
  name      TEXT NOT NULL,
  city      TEXT NOT NULL,
  timezone  TEXT NOT NULL,
  parent_id INTEGER REFERENCES salon (id),
  opened_on TEXT NOT NULL
);

CREATE TABLE assignment (
  salon_id   INTEGER NOT NULL REFERENCES salon (id),
  manager_id INTEGER NOT NULL REFERENCES manager (id),
  from_date  TEXT NOT NULL,
  to_date    TEXT,
  PRIMARY KEY (salon_id, from_date)
);

CREATE TABLE product (
  id               INTEGER PRIMARY KEY,
  sku              TEXT NOT NULL UNIQUE,
  name             TEXT NOT NULL,
  category         TEXT NOT NULL,
  unit_price_pence INTEGER NOT NULL,
  stocked          INTEGER NOT NULL CHECK (stocked IN (0, 1)),
  replaced_by      INTEGER REFERENCES product (id)
);

CREATE TABLE treatment (
  id         INTEGER PRIMARY KEY,
  salon_id   INTEGER NOT NULL REFERENCES salon (id),
  name       TEXT NOT NULL,
  added_on   TEXT NOT NULL,
  removed_on TEXT
);

CREATE TABLE treatment_product (
  treatment_id INTEGER NOT NULL REFERENCES treatment (id),
  product_id   INTEGER NOT NULL REFERENCES product (id),
  PRIMARY KEY (treatment_id, product_id)
);

CREATE TABLE sales_order (
  id        INTEGER PRIMARY KEY,
  salon_id  INTEGER NOT NULL REFERENCES salon (id),
  placed_at TEXT NOT NULL,
  kind      TEXT NOT NULL CHECK (kind IN ('sale', 'return'))
);

CREATE TABLE order_line (
  order_id         INTEGER NOT NULL REFERENCES sales_order (id),
  product_id       INTEGER NOT NULL REFERENCES product (id),
  qty              INTEGER NOT NULL,
  unit_price_pence INTEGER NOT NULL,
  PRIMARY KEY (order_id, product_id)
);

CREATE TABLE closure (
  salon_id  INTEGER NOT NULL REFERENCES salon (id),
  from_date TEXT NOT NULL,
  to_date   TEXT NOT NULL,
  PRIMARY KEY (salon_id, from_date)
);

CREATE INDEX idx_assignment_manager ON assignment (manager_id);
CREATE INDEX idx_treatment_salon ON treatment (salon_id);
CREATE INDEX idx_sales_order_salon ON sales_order (salon_id, placed_at);
