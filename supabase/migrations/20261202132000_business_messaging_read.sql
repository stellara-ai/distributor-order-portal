-- Signed-in people read business_messaging through its policy (their own business's settings
-- managers only); as for every table here, the grant is given apart from the policy.
grant select on public.business_messaging to authenticated;
