-- Last inbound message per group. No messages are copied and outgoing sends do not affect ordering.
BEGIN;
CREATE INDEX IF NOT EXISTS messages_group_inbound_order
 ON public.messages(tenant_id,conversation_id,sent_at DESC)
 WHERE from_me=false AND internal_note=false;
CREATE OR REPLACE FUNCTION public.support_group_activity(_tenant uuid)
RETURNS TABLE(id uuid,tenant_id uuid,chat_key text,name text,monitored boolean,last_received_at timestamptz)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path=public AS $$
 SELECT g.id,g.tenant_id,g.chat_key,g.name,g.monitored,last_message.sent_at
 FROM public.community_groups g
 LEFT JOIN LATERAL (
   SELECT m.sent_at FROM public.messages m
   JOIN public.conversations c ON c.id=m.conversation_id AND c.tenant_id=m.tenant_id
   WHERE m.tenant_id=g.tenant_id AND c.chat_key=g.chat_key
     AND m.from_me=false AND m.internal_note=false
   ORDER BY m.sent_at DESC LIMIT 1
 ) last_message ON true
 WHERE g.tenant_id=_tenant AND public.is_tenant_member(_tenant) AND NOT public.is_seller(_tenant)
 ORDER BY last_message.sent_at DESC NULLS LAST,lower(g.name),g.id
$$;
REVOKE ALL ON FUNCTION public.support_group_activity(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.support_group_activity(uuid) TO authenticated;
COMMIT;
