-- Saison 2024-25 : compléments à coller dans l'éditeur SQL de Supabase.
-- Peut être relancé sans risque : rien n'est ajouté en double.

-- 1. Poule (matchs secs) et demi-finales (meilleur des 3), vainqueurs seulement, sans score ni MVP.
insert into series (edition_year, round, promo_a, promo_b, winner, wins_a, wins_b, best_of)
select * from (values
  (2024, 'poule'::series_round, 13, 10, 10, null::int, null::int, 1),
  (2024, 'poule', 13, 11, 13, null, null, 1),
  (2024, 'poule', 13, 12, 12, null, null, 1),
  (2024, 'poule', 10, 11, 10, null, null, 1),
  (2024, 'poule', 10, 12, 12, null, null, 1),
  (2024, 'poule', 11, 12, 12, null, null, 1),
  (2024, 'demi',  12, 11, 12, 2, 0, 3),
  (2024, 'demi',  10, 13, 10, 2, 0, 3)
) v(edition_year, round, promo_a, promo_b, winner, wins_a, wins_b, best_of)
where not exists (
  select 1 from series s
  where s.edition_year = v.edition_year and s.round = v.round
    and least(s.promo_a, s.promo_b) = least(v.promo_a, v.promo_b)
    and greatest(s.promo_a, s.promo_b) = greatest(v.promo_a, v.promo_b)
);

-- 2. Boni Jean-Elie (IT12) est MVP de la finale, pas MVP de la saison.
-- Recherche approchée : le nom exact « Boni Jean-Elie » ne correspondait pas à la ligne en base.
update awards set type = 'mvp_finale'
where edition_year = 2024 and type = 'mvp'
  and player_id in (select id from players where full_name ilike '%boni%' and promo = 12);

-- 3. MVP du tournoi 2024-25 : N'gassa Gilles (IT12).
-- Recherche approchée sur « gilles » : l'apostrophe du nom peut être droite ou courbe en base.
insert into awards (edition_year, type, player_id)
select 2024, 'mvp', id from players
where full_name ilike '%gilles%' and promo = 12
  and not exists (select 1 from awards where edition_year = 2024 and type = 'mvp');
