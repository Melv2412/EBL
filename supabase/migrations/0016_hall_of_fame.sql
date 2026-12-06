-- Hall of Fame : joueurs (« Légendes ») et promos (« Promos de légende ») intronisés par les admins.
-- Une entrée vise soit un joueur, soit une promo, jamais les deux.
create table if not exists hall_of_fame (
  id             bigint generated always as identity primary key,
  induction_year int not null check (induction_year >= 2019),
  player_id      bigint references players(id) on delete cascade,
  promo          int references promos(number) on delete cascade,
  criterion      text not null check (criterion in (
                   'mvp', 'all_ebl', 'champion_capitaine',          -- joueurs
                   'double', 'premier_titre_l1', 'saison_parfaite'     -- promos
                 )),
  citation       text check (char_length(citation) <= 280),
  created_at     timestamptz not null default now(),
  check ((player_id is null) <> (promo is null)),
  check (
    (player_id is not null and criterion in ('mvp', 'all_ebl', 'champion_capitaine'))
    or (promo is not null and criterion in ('double', 'premier_titre_l1', 'saison_parfaite'))
  )
);

alter table hall_of_fame enable row level security;
drop policy if exists "lecture publique" on hall_of_fame;
drop policy if exists "ecriture admin" on hall_of_fame;
create policy "lecture publique" on hall_of_fame for select using (true);
create policy "ecriture admin" on hall_of_fame for all using (is_admin()) with check (is_admin());

-- Les intronisations apparaissent dans l'historique de l'admin.
drop trigger if exists audit on hall_of_fame;
create trigger audit after insert or update or delete on hall_of_fame
  for each row execute function audit_write('id');
