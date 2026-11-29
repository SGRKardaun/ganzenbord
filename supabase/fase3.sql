-- Fase 3: badges en eregalerij. Veilig om meerdere keren te draaien.

alter table ganzenbord.profielen add column if not exists badges jsonb not null default '{}'::jsonb;

-- Spel opslaan: nu ook badges bijwerken ({ "badge-id": { "aantal": n, "eerst": datum } }).
create or replace function public.gz_spel_klaar(p_sleutel text, p_spel jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
declare s jsonb; st jsonb; won boolean; winnaar uuid;
begin
  perform ganzenbord.eis(p_sleutel);
  winnaar := nullif(p_spel->>'winnaar', '')::uuid;
  insert into ganzenbord.spellen (id, bord, modus, gestart, winnaar, resultaat)
  values ((p_spel->>'id')::uuid, p_spel->>'bord', p_spel->>'modus',
          to_timestamp((p_spel->>'gestart')::bigint / 1000.0),
          (select id from ganzenbord.profielen where id = winnaar), p_spel)
  on conflict (id) do nothing;
  if not found then return false; end if;  -- al eerder verwerkt

  for s in select * from jsonb_array_elements(p_spel->'spelers') loop
    st := s->'stats';
    won := (s->>'id')::uuid = winnaar;
    update ganzenbord.profielen p set
      gespeeld      = gespeeld + 1,
      gewonnen      = gewonnen + won::int,
      verloren      = verloren + (not won)::int,
      worpen        = worpen + coalesce((st->>'worpen')::int, 0),
      max_worpen    = max_worpen + coalesce((st->>'maxWorpen')::int, 0),
      stappen       = stappen + coalesce((st->>'stappen')::int, 0),
      ganzen        = ganzen + coalesce((st->>'ganzen')::int, 0),
      keer_dood     = keer_dood + coalesce((st->>'dood')::int, 0),
      keer_vast     = keer_vast + coalesce((st->>'vast')::int, 0),
      keer_herberg  = keer_herberg + coalesce((st->>'herberg')::int, 0),
      keer_geruild  = keer_geruild + coalesce((st->>'geruild')::int, 0),
      keer_nogmaals = keer_nogmaals + coalesce((st->>'nogmaals')::int, 0),
      snelste_winst = case when won then least(coalesce(snelste_winst, 9999), (st->>'worpen')::int) else snelste_winst end,
      badges        = p.badges || coalesce((
                        select jsonb_object_agg(b, jsonb_build_object(
                                 'aantal', coalesce((p.badges->b->>'aantal')::int, 0) + 1,
                                 'eerst',  coalesce(p.badges->b->'eerst', to_jsonb(now()))))
                        from jsonb_array_elements_text(coalesce(s->'badges', '[]'::jsonb)) b), '{}'::jsonb),
      bijgewerkt    = now()
    where p.id = (s->>'id')::uuid;
  end loop;
  return true;
end $$;

-- Laatste gespeelde potjes, voor de eregalerij (onderlinge scores).
create or replace function public.gz_spellen(p_sleutel text, p_aantal int default 300) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform ganzenbord.eis(p_sleutel);
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', x.id, 'modus', x.modus, 'geeindigd', x.geeindigd, 'winnaar', x.winnaar,
             'spelers', (select jsonb_agg(jsonb_build_object('id', sp->>'id', 'pos', sp->'pos'))
                         from jsonb_array_elements(x.resultaat->'spelers') sp))
           order by x.geeindigd desc)
    from (select * from ganzenbord.spellen order by geeindigd desc limit least(greatest(p_aantal, 1), 1000)) x), '[]'::jsonb);
end $$;

revoke all on function public.gz_spellen(text, int) from public;
grant execute on function public.gz_spellen(text, int) to anon, authenticated;
grant execute on function public.gz_spel_klaar(text, jsonb) to anon, authenticated;
