-- Generated pictures arrive full size (about 2 MB, 1024 by 1024 PNG from the generator), over the
-- product-photos bucket's 1 MB limit for each file. They are kept here only while Supabase Storage
-- resizes them into the two product photo sizes, then removed. Private, with no policies: only the
-- server reads or writes it. Found in the first live run, 2026-11-30.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photo-originals', 'photo-originals', false, 20971520, array['image/png', 'image/jpeg', 'image/webp']);
