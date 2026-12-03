begin;

alter table public.school_rooms
 add column question_bank jsonb,
 add column question_bank_revision bigint not null default 0;

create function public.save_school_room_questions(
 p_room_id uuid,
 p_competition_id uuid,
 p_expected_revision bigint,
 p_questions jsonb
) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 room public.school_rooms;
 phase jsonb;
 question jsonb;
 field_name text;
 question_ids text[] := array[]::text[];
begin
 select * into room from public.school_rooms where id=p_room_id for update;
 if not public.can_manage_room(p_room_id) then
  raise exception 'Você não pode editar o banco desta sala.' using errcode='42501';
 end if;
 if room.competition_id is distinct from p_competition_id or
    room.question_bank_revision is distinct from p_expected_revision then
  raise exception 'A sala ou o banco de desafios mudou. Abra o editor novamente.';
 end if;

 if jsonb_typeof(p_questions) is distinct from 'array' then
  raise exception 'O banco precisa conter os seis mapas.';
 end if;
 if jsonb_array_length(p_questions) <> 6 or pg_column_size(p_questions) > 250000 then
  raise exception 'Use um banco com seis mapas e até 250 KB.';
 end if;
 for phase in select value from jsonb_array_elements(p_questions) loop
  if jsonb_typeof(phase) <> 'array' then
   raise exception 'Cada mapa precisa ter uma lista de desafios.';
  end if;
  if jsonb_array_length(phase) not between 3 and 12 then
   raise exception 'Cada mapa precisa ter de 3 a 12 desafios.';
  end if;
  for question in select value from jsonb_array_elements(phase) loop
   foreach field_name in array array['id','title','prompt','answer','hint','explanation','clue'] loop
    if jsonb_typeof(question -> field_name) is distinct from 'string' or
       char_length(btrim(question ->> field_name)) not between 1 and 1200 then
     raise exception 'Preencha todos os campos de cada desafio.';
    end if;
   end loop;
   if (question ->> 'id') = any(question_ids) then
    raise exception 'Cada desafio precisa ter um identificador único.';
   end if;
   question_ids := array_append(question_ids,question ->> 'id');
   if (question ->> 'answer') !~ '^[+-]?[0-9]+([.,][0-9]+)?$|^[+-]?[0-9]+[[:space:]]*/[[:space:]]*[+-]?0*[1-9][0-9]*$' or
      char_length(question ->> 'answer') > 100 then
    raise exception 'As respostas devem ser números ou frações válidas.';
   end if;
  end loop;
 end loop;

 if room.question_bank is distinct from p_questions then
  update public.school_rooms
   set question_bank=p_questions, question_bank_revision=question_bank_revision+1
   where id=p_room_id returning * into room;
 end if;
 return to_jsonb(room);
end;
$$;

revoke all on function public.save_school_room_questions(uuid,uuid,bigint,jsonb) from public,anon;
grant execute on function public.save_school_room_questions(uuid,uuid,bigint,jsonb) to authenticated;

commit;
