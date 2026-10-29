create extension if not exists pgcrypto;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null,
  avatar text not null default '🙂',
  college text,
  is_adult boolean not null default false,
  research_opt_in boolean not null default false,
  consent_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.groups (            -- P1 persistent friend groups
  id uuid primary key default gen_random_uuid(),
  name text not null,
  invite_code text unique not null,
  created_by uuid not null,
  created_at timestamptz not null default now()
);

create table public.group_members (
  group_id uuid references public.groups(id) on delete cascade,
  user_id uuid not null,
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

create table public.streaks (           -- P1
  group_id uuid references public.groups(id) on delete cascade,
  user_id uuid not null,
  current int not null default 0,
  best int not null default 0,
  last_played date,
  primary key (group_id, user_id)
);

create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  host_id uuid not null,
  group_id uuid references public.groups(id),
  status text not null default 'lobby' check (status in ('lobby','playing','ended')),
  settings jsonb not null,
  plan jsonb,                 -- [{mode, question, subjectId?}] built at start
  generated jsonb,            -- AI-generated Question[] for this room
  round_idx int not null default -1,
  version int not null default 0,
  final jsonb,                -- FinalResults when ended
  created_at timestamptz not null default now(),
  ended_at timestamptz
);

create table public.room_players (
  room_id uuid references public.rooms(id) on delete cascade,
  user_id uuid not null,      -- no FK: bots use random uuids
  nickname text not null,
  avatar text not null,
  facts jsonb not null default '{}'::jsonb,
  is_host boolean not null default false,
  is_bot boolean not null default false,
  score int not null default 0,
  has_cow boolean not null default false,
  stats jsonb not null default '{}'::jsonb,  -- award counters
  kicked boolean not null default false,
  last_seen timestamptz not null default now(),
  joined_at timestamptz not null default now(),
  primary key (room_id, user_id)
);

create table public.rounds (
  id uuid primary key default gen_random_uuid(),
  room_id uuid references public.rooms(id) on delete cascade,
  idx int not null,
  mode text not null,
  phase text not null check (phase in ('intro','answer','vote','reveal','done')),
  phase_ends_at timestamptz,
  question jsonb not null,    -- {id,text,subjectId?,truth?,pack,spice}  (truth never sent to clients)
  ballot jsonb,               -- [{id,text}] no authors
  ballot_private jsonb,       -- [{id,authorId|'ai'|'truth'}] server only
  results jsonb,
  commit_root text,
  anchor_tx text,
  created_at timestamptz not null default now(),
  unique (room_id, idx)
);

create table public.submissions (
  id uuid primary key default gen_random_uuid(),
  round_id uuid references public.rounds(id) on delete cascade,
  user_id uuid not null,
  kind text not null check (kind in ('answer','vote')),
  payload jsonb not null,
  salt text not null,
  commit_hash text not null,
  flagged boolean not null default false,
  created_at timestamptz not null default now(),
  unique (round_id, user_id, kind)
);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  room_id uuid, round_id uuid, ballot_id text,
  reporter_id uuid not null, reason text,
  created_at timestamptz not null default now()
);

create table public.anchors (           -- P1
  id uuid primary key default gen_random_uuid(),
  round_id uuid references public.rounds(id) on delete cascade,
  root text not null, leaves jsonb not null, tx_hash text, chain_id int,
  created_at timestamptz not null default now()
);

create table public.public_answers (    -- P1 opt-in aggregate insights, no user id
  id uuid primary key default gen_random_uuid(),
  question_id text not null, mode text not null,
  answer jsonb not null, college text,
  created_at timestamptz not null default now()
);

create index on public.rounds (room_id, idx);
create index on public.submissions (round_id);
create index on public.room_players (room_id);

alter table public.profiles enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.streaks enable row level security;
alter table public.rooms enable row level security;
alter table public.room_players enable row level security;
alter table public.rounds enable row level security;
alter table public.submissions enable row level security;
alter table public.reports enable row level security;
alter table public.anchors enable row level security;
alter table public.public_answers enable row level security;
-- No policies on purpose: only the service role (route handlers) can access.

-- Bump the room version and broadcast {version} on room:CODE in one round trip.
-- Server-only (called with the postgres role through the pooler); clients never call it.
create or replace function public.bump_and_broadcast(p_room_id uuid)
returns int
language plpgsql
as $$
declare
  v int;
  c text;
begin
  update public.rooms set version = version + 1 where id = p_room_id returning version, code into v, c;
  if v is not null then
    perform realtime.send(jsonb_build_object('version', v), 'v', 'room:' || c, false);
  end if;
  return v;
end;
$$;
revoke all on function public.bump_and_broadcast(uuid) from public, anon, authenticated;
