update storage.buckets set public=false where id='voice-notes';
drop policy if exists voice_notes_read on storage.objects;
-- The messages SELECT policy also applies to this subquery.
create policy voice_notes_read on storage.objects for select to anon, authenticated
using (bucket_id='voice-notes' and exists (
  select 1 from public.messages m
  where m.kind='voice'
    and split_part(m.voice_url,'/storage/v1/object/public/voice-notes/',2)=storage.objects.name
    and ((m.context_type='lounge' and m.created_at >= now()-interval '24 hours')
      or (m.context_type='room' and public.echosync_member(m.context_id)))
));
