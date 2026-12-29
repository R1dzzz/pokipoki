-- Position in the learning ladder: stage * 10000 + line number in the source file.
alter table public.cards add column ord int;
create index cards_ord_idx on public.cards (ord, id);
