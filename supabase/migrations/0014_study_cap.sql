-- Lets the study screen say how much of today's study-diamond allowance is used (the limit itself is in submit_review).
create function public.study_cap() returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('used', xp_today(auth.uid(), 'review'), 'cap', 1500)
$$;
revoke execute on function public.study_cap() from public, anon, authenticated;
grant execute on function public.study_cap() to authenticated;
