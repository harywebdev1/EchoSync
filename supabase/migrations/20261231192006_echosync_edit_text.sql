create or replace function public.echosync_edit_text(p_id text, p_text text, p_previous text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or p_text is null or btrim(p_text) = '' then return false; end if;
  update public.messages m set text = btrim(p_text)
    where m.id = p_id and m.author_id = auth.uid()::text
    and m.kind = 'text' and m.text = p_previous
    and ((m.context_type = 'room' and public.echosync_member(m.context_id) and char_length(p_text) <= 500)
      or (m.context_type = 'lounge' and m.created_at > now() - interval '24 hours' and char_length(p_text) <= 1000));
  return found;
end;
$$;
revoke all on function public.echosync_edit_text(text,text,text) from public, anon;
grant execute on function public.echosync_edit_text(text,text,text) to authenticated;
