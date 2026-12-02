-- Links that open the installed app (owner, 2026-12-02): every link the app sends (an email's
-- button now; texts, WhatsApp and phone alerts later) points at the business's own address, where
-- its installed app can open it. A business with more than one address names one as its main one,
-- which links use. Until it does, links use its first address in alphabetical order, so a new
-- business works as soon as it has one address, with nothing more to set.

alter table public.business_domains add column main boolean not null default false;
create unique index business_domains_one_main on public.business_domains (business_id) where main;

-- Each business's only (or first) address today becomes its main one.
update public.business_domains d set main = true
where d.host = (select min(o.host) from public.business_domains o where o.business_id = d.business_id);
