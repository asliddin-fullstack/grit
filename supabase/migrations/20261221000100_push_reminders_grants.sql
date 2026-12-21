-- Only the Worker's cron (calling as anon, with the shared secret) needs these.
revoke execute on function public.claim_due_push_reminders(text) from authenticated;
revoke execute on function public.drop_push_subscription(text, text) from authenticated;
