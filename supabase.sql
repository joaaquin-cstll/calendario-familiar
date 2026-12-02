-- Calendario familiar: pega este script en Supabase > SQL Editor > Run

-- 1) Perfiles (nombre de usuario y color de cada persona)
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique,
  color text not null
);

-- 2) Eventos (hora de inicio y fin opcionales)
create table public.eventos (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  titulo text not null,
  descripcion text,
  fecha date not null,
  hora_inicio time,
  hora_fin time,
  creado_en timestamptz not null default now(),
  check (hora_fin is null or (hora_inicio is not null and hora_fin >= hora_inicio))
);
create index on public.eventos (fecha);

-- 3) Al crear un usuario, se crea su perfil con un color automático
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  colores text[] := array['#E4572E','#2E86AB','#3FA34D','#9B5DE5','#F2A541','#D6336C','#17A2A2','#6C757D'];
  n int;
begin
  select count(*) into n from public.profiles;
  insert into public.profiles (id, username, color)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'username', split_part(new.email, '@', 1)),
    colores[(n % array_length(colores, 1)) + 1]
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 4) Permisos: todos los usuarios registrados ven todo; cada uno edita solo lo suyo
alter table public.profiles enable row level security;
alter table public.eventos  enable row level security;

create policy "ver perfiles" on public.profiles for select to authenticated using (true);

create policy "ver eventos"    on public.eventos for select to authenticated using (true);
create policy "crear eventos"  on public.eventos for insert to authenticated with check (user_id = auth.uid());
create policy "editar los mios" on public.eventos for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "borrar los mios" on public.eventos for delete to authenticated using (user_id = auth.uid());
