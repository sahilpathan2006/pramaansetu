-- PramaanSetu Supabase Schema (Free Tier Compatible)
-- Run once in Supabase Dashboard -> SQL Editor -> New Query -> Run

create table if not exists public.pilot_feedback (
  id text primary key,
  vendor_label text not null,
  business_type text not null,
  area text not null,
  rating text not null,
  found_leak_or_udhaar boolean default true,
  would_share_with_bank_or_buyer boolean default true,
  time_to_passport_sec integer default 110,
  quote_original text not null,
  quote_english text not null,
  language text default 'mr',
  fix_shipped text,
  video_url text,
  is_seed boolean default false,
  created_at timestamptz default now()
);

create table if not exists public.business_sessions (
  snapshot_id text primary key,
  saved_at timestamptz default now(),
  label text not null,
  shop_name text,
  payload jsonb not null
);

create table if not exists public.shop_aliases (
  alias_id text primary key,
  khata_alias text not null,
  canonical_alias text not null,
  upi_name text not null,
  canonical_upi text not null,
  relation_type text not null,
  is_seed boolean default false,
  created_at timestamptz default now()
);

-- Public storage bucket for short shopkeeper testimonial videos
insert into storage.buckets (id, name, public)
values ('pilot-videos', 'pilot-videos', true)
on conflict (id) do nothing;

-- Allow public playback of uploaded testimonial videos (uploads use signed server URLs)
do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'Public read pilot-videos'
  ) then
    create policy "Public read pilot-videos"
      on storage.objects for select
      using (bucket_id = 'pilot-videos');
  end if;
end $$;
