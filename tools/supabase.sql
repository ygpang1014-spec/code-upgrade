-- 언어 강화하기 온라인 저장 코드
-- Supabase → SQL Editor에 통째로 붙여 넣고 Run.
-- 표(saves)는 직접 못 읽게 막고, 코드를 아는 사람만 아래 함수로 읽고 쓸 수 있어요.

create table if not exists public.saves (
  code text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.saves enable row level security;  -- 정책 없음 = 표 직접 접근 불가

create or replace function public.create_save(p_code text, p_data jsonb) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if length(p_code) <> 8 or length(p_data::text) > 300000 then return false; end if;
  insert into saves(code, data) values (upper(p_code), p_data) on conflict (code) do nothing;
  return found;
end $$;

create or replace function public.put_save(p_code text, p_data jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if length(p_data::text) > 300000 then raise exception 'too big'; end if;
  update saves set data = p_data, updated_at = now() where code = upper(p_code);
end $$;

create or replace function public.get_save(p_code text) returns jsonb
language sql security definer set search_path = public as $$
  select data from saves where code = upper(p_code)
$$;

create or replace function public.delete_save(p_code text) returns void
language sql security definer set search_path = public as $$
  delete from saves where code = upper(p_code)
$$;

grant execute on function public.create_save(text, jsonb), public.put_save(text, jsonb), public.get_save(text), public.delete_save(text) to anon;
