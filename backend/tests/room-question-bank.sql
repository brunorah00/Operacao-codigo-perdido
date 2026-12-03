-- Somente em PostgreSQL descartável. A lista prepara uma sala e um aluno.
\ir room-list.sql
\ir ../supabase/migrations/202612020001_room_question_bank.sql

begin;
select set_config('test.question_bank', :'bank', true);
set local request.jwt.claim.sub='00000000-0000-4000-8000-000000000021';
set local role authenticated;
do $$
declare
 room jsonb:=current_setting('test.list_room')::jsonb;
 room_id uuid:=(room->>'id')::uuid;
 round_id uuid:=(room->>'competition_id')::uuid;
 bank jsonb:=current_setting('test.question_bank')::jsonb;
 saved jsonb;
begin
 saved:=public.save_school_room_questions(room_id,round_id,0,bank);
 if saved->'question_bank' is distinct from bank or saved->>'question_bank_revision'<>'1' then
  raise exception 'Banco não publicado';
 end if;
 saved:=public.save_school_room_questions(room_id,round_id,1,bank);
 if saved->>'question_bank_revision'<>'1' then raise exception 'Publicação idêntica mudou a revisão'; end if;
 begin
  perform public.save_school_room_questions(room_id,round_id,0,bank);
  raise exception 'Versão antiga aceita';
 exception when raise_exception then if sqlerrm='Versão antiga aceita' then raise; end if; end;
 begin
  perform public.save_school_room_questions(room_id,round_id,1,jsonb_set(bank,'{0,0,answer}','"1/0"'));
  raise exception 'Resposta inválida aceita';
 exception when raise_exception then if sqlerrm='Resposta inválida aceita' then raise; end if; end;
 saved:=public.reset_school_room(room_id,round_id);
 if saved->'question_bank' is distinct from bank then raise exception 'Reset apagou o banco'; end if;
end;
$$;
set local request.jwt.claim.sub='';
do $$
begin
 begin
  perform public.save_school_room_questions((current_setting('test.list_room')::jsonb->>'id')::uuid,gen_random_uuid(),0,'[]');
  raise exception 'Conta sem permissão publicou';
 exception when insufficient_privilege then null; end;
end;
$$;
set local role anon;
do $$
declare
 room_id uuid:=(current_setting('test.list_room')::jsonb->>'id')::uuid;
 bank jsonb:=current_setting('test.question_bank')::jsonb;
begin
 perform public.join_school_room(room_id,'Aluno');
 if (select question_bank from public.school_rooms where id=room_id) is distinct from bank then
  raise exception 'Aluno não recebeu o banco publicado';
 end if;
 if has_function_privilege('public.save_school_room_questions(uuid,uuid,bigint,jsonb)','execute') then
  raise exception 'Aluno pode publicar';
 end if;
end;
$$;
rollback;
