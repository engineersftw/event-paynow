CREATE TABLE accounts (
  id uuid PRIMARY KEY,
  issuer text NOT NULL,
  subject text NOT NULL,
  UNIQUE (issuer, subject)
);

CREATE TABLE sessions (
  token_hash text PRIMARY KEY,
  account_id uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE INDEX sessions_expiration ON sessions (expires_at);

CREATE TABLE login_attempts (
  token_hash text PRIMARY KEY,
  state text NOT NULL,
  nonce text NOT NULL,
  verifier text NOT NULL,
  expires_at timestamptz NOT NULL
);
CREATE INDEX login_attempts_expiration ON login_attempts (expires_at);

CREATE TABLE stores (
  owner_id uuid PRIMARY KEY REFERENCES accounts(id),
  display_name text NOT NULL CHECK (length(trim(display_name)) BETWEEN 1 AND 80),
  proxy_type text NOT NULL CHECK (proxy_type IN ('mobile', 'uen')),
  proxy_value text NOT NULL
);

CREATE TABLE payments (
  reference text PRIMARY KEY CHECK (reference ~ '^[A-Z2-7]{10}$'),
  owner_id uuid NOT NULL REFERENCES stores(owner_id),
  submission_id uuid NOT NULL,
  amount_cents integer NOT NULL CHECK (amount_cents BETWEEN 1 AND 10000000),
  merchant_name text NOT NULL,
  proxy_type text NOT NULL CHECK (proxy_type IN ('mobile', 'uen')),
  proxy_value text NOT NULL,
  payload text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  status text NOT NULL DEFAULT 'pending',
  received_at timestamptz,
  received_by uuid REFERENCES accounts(id),
  UNIQUE (owner_id, submission_id),
  CHECK (
    (status = 'pending' AND received_at IS NULL AND received_by IS NULL)
    OR (status = 'received' AND received_at IS NOT NULL AND received_by IS NOT NULL AND received_by = owner_id)
  )
);
CREATE INDEX payments_recent ON payments (owner_id, created_at DESC, reference DESC);
