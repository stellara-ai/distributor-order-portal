-- pg_net's own functions and tables live in the `net` schema; only its registration sat in `public`,
-- which the database's security check flags. It cannot be moved in place, so it is made again under
-- `extensions`. `net.http_post`, which the clock's worker calls, keeps its name and place.
-- Nothing is waiting to be sent (checked first), and one transaction means the clock never finds it missing.
drop extension if exists pg_net;
create extension pg_net with schema extensions;
