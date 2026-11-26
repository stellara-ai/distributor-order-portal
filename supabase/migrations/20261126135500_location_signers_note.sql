-- Says on the function why it runs with its owner's rights, so the database's security check is not
-- "fixed" by switching it to the caller's rights, which would empty the list on a chef's own device.
comment on function public.location_signers(uuid) is
  'Runs as its owner on purpose (security definer). It returns names only, and only for a location the caller may see: '
  'the office and drivers of its business, or a client user with access to that location; anyone else gets nothing '
  '(supabase/tests/location_signers.sql). With the caller''s rights a chef could not read the other users or the '
  'location''s contacts, so the list would be empty. Opening those tables to chefs would show their phones and emails.';
