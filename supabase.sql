-- Einmal im Supabase "SQL Editor" ausführen (New query → einfügen → Run).

create table if not exists public.comments (
  id bigint generated always as identity primary key,
  entry_id text not null check (char_length(entry_id) <= 80),
  name text not null check (char_length(name) between 1 and 40),
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index if not exists comments_entry_idx on public.comments (entry_id, created_at);

create table if not exists public.reactions (
  entry_id text not null check (char_length(entry_id) <= 80),
  emoji text not null check (emoji in ('❤️', '😍', '😂', '😮', '🙌')),
  count integer not null default 0,
  primary key (entry_id, emoji)
);

alter table public.comments enable row level security;
alter table public.reactions enable row level security;

-- Jeder darf lesen und kommentieren, aber nichts ändern oder löschen.
drop policy if exists "comments lesen" on public.comments;
create policy "comments lesen" on public.comments for select to anon using (true);
drop policy if exists "comments schreiben" on public.comments;
create policy "comments schreiben" on public.comments for insert to anon with check (true);

drop policy if exists "reactions lesen" on public.reactions;
create policy "reactions lesen" on public.reactions for select to anon using (true);

-- Reaktionen nur über diese Funktion hochzählen (oder mit delta = -1 zurücknehmen).
create or replace function public.react(p_entry text, p_emoji text, p_delta int default 1)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare n integer;
begin
  if p_delta not in (1, -1) then raise exception 'delta'; end if;
  insert into reactions (entry_id, emoji, count) values (p_entry, p_emoji, greatest(p_delta, 0))
  on conflict (entry_id, emoji) do update set count = greatest(reactions.count + p_delta, 0)
  returning count into n;
  return n;
end $$;

revoke all on function public.react(text, text, int) from public;
grant execute on function public.react(text, text, int) to anon;
