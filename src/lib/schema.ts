/**
 * Money is stored in paise and quantities in thousandths, both as integers, so totals never drift.
 * `deliver_by` is a plain YYYY-MM-DD string: it is a calendar day, not a moment in time.
 */
export const SCHEMA = `
create table if not exists workspaces (
  id text primary key,
  name text not null,
  next_ref integer not null default 1,
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);
create table if not exists users (
  id text primary key,
  workspace_id text not null references workspaces(id) on delete cascade,
  email text not null unique,
  name text not null,
  password_hash text not null,
  created_at timestamptz not null default now()
);
create table if not exists sessions (
  token_hash text primary key,
  user_id text not null references users(id) on delete cascade,
  expires_at timestamptz not null
);
create table if not exists requests (
  id text primary key,
  workspace_id text not null references workspaces(id) on delete cascade,
  ref integer not null,
  title text not null,
  brief text not null default '',
  deliver_to text not null default '',
  deliver_by text,
  payment_terms text not null default '',
  budget_paise bigint,
  closes_at timestamptz not null,
  status text not null default 'draft' check (status in ('draft','open','closed','awarded','cancelled')),
  opened_at timestamptz,
  awarded_at timestamptz,
  award_note text not null default '',
  recommendation text,
  recommendation_picks jsonb,
  created_by text not null default 'person',
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, ref)
);
create index if not exists requests_by_workspace on requests (workspace_id, created_at desc);
create table if not exists items (
  id text primary key,
  request_id text not null references requests(id) on delete cascade,
  position integer not null,
  name text not null,
  spec text not null default '',
  qty_milli bigint not null check (qty_milli > 0),
  unit text not null default 'nos'
);
create index if not exists items_by_request on items (request_id, position);
create table if not exists invites (
  id text primary key,
  request_id text not null references requests(id) on delete cascade,
  position integer not null,
  vendor_name text not null,
  phone text not null default '',
  email text not null default '',
  token text not null unique,
  shared_at timestamptz,
  viewed_at timestamptz,
  declined_at timestamptz,
  decline_reason text not null default '',
  created_at timestamptz not null default now()
);
alter table invites add column if not exists nudged_at timestamptz;
alter table invites add column if not exists told_at timestamptz;
alter table invites add column if not exists confirmed_at timestamptz;
create index if not exists invites_by_request on invites (request_id, position);
create table if not exists quotes (
  id text primary key,
  invite_id text not null unique references invites(id) on delete cascade,
  request_id text not null references requests(id) on delete cascade,
  delivery_days integer not null,
  delivery_charge_paise bigint not null default 0,
  note text not null default '',
  revision integer not null default 1,
  submitted_at timestamptz not null default now()
);
alter table quotes add column if not exists entered_by text;
create table if not exists quote_entries (
  invite_id text primary key references invites(id) on delete cascade,
  payload jsonb not null,
  created_by text not null,
  created_at timestamptz not null default now()
);
create table if not exists quote_lines (
  quote_id text not null references quotes(id) on delete cascade,
  item_id text not null references items(id) on delete cascade,
  unit_paise bigint,
  gst_bp integer not null default 1800,
  remark text not null default '',
  primary key (quote_id, item_id)
);
create table if not exists questions (
  id text primary key,
  request_id text not null references requests(id) on delete cascade,
  invite_id text not null references invites(id) on delete cascade,
  body text not null,
  suggested_answer text,
  answer text,
  answered_at timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists award_lines (
  request_id text not null references requests(id) on delete cascade,
  item_id text not null references items(id) on delete cascade,
  invite_id text not null references invites(id) on delete cascade,
  primary key (request_id, item_id)
);
create table if not exists events (
  id bigserial primary key,
  request_id text not null references requests(id) on delete cascade,
  actor text not null,
  body text not null,
  created_at timestamptz not null default now()
);
create index if not exists events_by_request on events (request_id, id desc);
create table if not exists oauth_clients (
  id text primary key,
  name text not null,
  redirect_uris jsonb not null,
  created_at timestamptz not null default now()
);
create table if not exists oauth_codes (
  code_hash text primary key,
  client_id text not null references oauth_clients(id) on delete cascade,
  user_id text not null references users(id) on delete cascade,
  redirect_uri text not null,
  challenge text not null,
  expires_at timestamptz not null
);
create table if not exists oauth_tokens (
  token_hash text primary key,
  kind text not null check (kind in ('access','refresh')),
  client_id text not null references oauth_clients(id) on delete cascade,
  user_id text not null references users(id) on delete cascade,
  grant_id text not null,
  used_at timestamptz,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create table if not exists attempts (
  key text not null,
  at timestamptz not null default now()
);
create index if not exists attempts_by_key on attempts (key, at);
`;
