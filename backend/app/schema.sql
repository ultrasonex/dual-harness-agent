create extension if not exists vector;

create table if not exists users (
    id text primary key check (id ~ '^[a-z0-9-]{1,40}$'),
    name text not null,
    memory_enabled boolean not null default true,
    recall_limit int not null default 5 check (recall_limit between 1 and 20),
    memory_ttl_days int default 90 check (memory_ttl_days > 0),  -- null: keep forever
    chat_ttl_days int default 30 check (chat_ttl_days > 0)
);

create table if not exists subagents (
    id uuid primary key default gen_random_uuid(),
    user_id text not null references users on delete cascade,
    name text not null check (name ~ '^[a-z][a-z0-9-]{1,39}$'),
    description text not null,
    instructions text not null,
    tools text[] not null,
    model text not null,
    enabled boolean not null default true,
    created_at timestamptz not null default now(),
    unique (user_id, name)
);

create table if not exists conversations (
    id uuid primary key default gen_random_uuid(),
    user_id text not null references users on delete cascade,
    title text not null default 'New chat',
    harness text,                 -- harness that owns native_session_id
    native_session_id uuid,       -- null: next turn starts a new session, seeded from messages
    running_until timestamptz,    -- lease: one turn at a time, and a crash cannot block a chat forever
    last_activity timestamptz not null default now()
);
create index if not exists conversations_user on conversations (user_id, last_activity desc);

create table if not exists messages (
    id bigint generated always as identity primary key,
    conversation_id uuid not null references conversations on delete cascade,
    role text not null check (role in ('user', 'assistant')),
    content text not null,
    harness text,
    steps json not null default '[]',
    status text not null default 'done',
    cost_usd double precision not null default 0,
    created_at timestamptz not null default now()
);
create index if not exists messages_conversation on messages (conversation_id, id);

create table if not exists memories (
    id uuid primary key default gen_random_uuid(),
    user_id text not null references users on delete cascade,
    content text not null,
    embedding vector(384) not null,
    updated_at timestamptz not null default now(),
    unique (user_id, content)
);

create table if not exists documents (
    id uuid primary key default gen_random_uuid(),
    user_id text not null references users on delete cascade,
    name text not null,
    sha256 text not null,
    pages int not null,
    created_at timestamptz not null default now(),
    unique (user_id, sha256)
);

create table if not exists chunks (
    id bigint generated always as identity primary key,
    document_id uuid not null references documents on delete cascade,
    user_id text not null references users on delete cascade,
    page int not null,
    content text not null,
    embedding vector(384) not null
);
-- shortcut: exact scan of one user's chunks, add an HNSW index near 100k chunks per user
create index if not exists chunks_user on chunks (user_id);

-- json, not jsonb: jsonb rejects \u0000, which can appear in transcripts
create table if not exists claude_session_entries (
    seq bigint generated always as identity primary key,
    user_id text not null references users on delete cascade,
    project_key text not null,
    session_id text not null,
    subpath text not null default '',
    uuid text,
    entry json not null,
    created_at timestamptz not null default now()
);
create unique index if not exists claude_session_entries_dedupe
    on claude_session_entries (user_id, project_key, session_id, subpath, uuid);

-- Expiry lives here and nowhere else. Every read goes through these views, and the
-- cutoff uses the user's current setting, so a changed TTL applies to old rows at once.
create or replace view live_memories as
    select m.* from memories m join users u on u.id = m.user_id
    where u.memory_ttl_days is null
       or m.updated_at > now() - make_interval(days => u.memory_ttl_days);

create or replace view live_conversations as
    select c.* from conversations c join users u on u.id = c.user_id
    where u.chat_ttl_days is null
       or c.last_activity > now() - make_interval(days => u.chat_ttl_days);

insert into users (id, name) values ('niloy', 'Niloy'), ('marco', 'Marco')
on conflict do nothing;
