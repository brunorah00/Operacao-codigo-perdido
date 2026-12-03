export const STUDENT_SESSION_KEY='codigo-perdido-aluno-local-v1';
export const COMPETITION_MIGRATION='202611020004_room_list_entry.sql';
export function competitionError(error){
 if(error?.code==='42703'||error?.message?.includes('save_school_room_questions')&&error?.code==='PGRST202')return 'Ative o banco de desafios por sala no Supabase executando a migração 202612020001_room_question_bank.sql.';
 if(['PGRST202','PGRST205','42P01','42883'].includes(error?.code))return `Ative a competição no Supabase executando a migração ${COMPETITION_MIGRATION}.`;
 return error?.message||'Não foi possível conectar à competição. Verifique sua conexão.';
}
export function validStudent(p){return p&&typeof p.id==='string'&&typeof p.name==='string'&&p.role==='student'&&p.status==='active'&&typeof p.room_id==='string'&&typeof p.room_name==='string'&&typeof p.competition_id==='string'&&typeof p.ranking_token==='string';}
export async function enterStudent(client,{nickname,roomId}){
 if(!roomId)throw Error('Escolha uma sala para entrar.');
 const {data,error}=await client.rpc('join_school_room',{nickname:nickname.trim(),p_room_id:roomId});
 if(error)throw Error(competitionError(error));
 if(!validStudent(data))throw Error('Não foi possível abrir o perfil do aluno.');
 return data;
}
export async function verifyStudent(client,student){
 const {data,error}=await client.rpc('get_competition_student',{p_player_id:student.id,p_student_token:student.ranking_token,p_competition_id:student.competition_id});
 if(error)throw error;
 if(!validStudent(data))throw Error('Não foi possível validar sua entrada.');
 return data;
}
export function readStudent(storage){try{const p=JSON.parse(storage.getItem(STUDENT_SESSION_KEY));return validStudent(p)?p:null;}catch{return null;}}

export async function listStudentRooms(client){
 const {data,error}=await client.rpc('available_school_rooms');
 if(error)throw Error(competitionError(error));
 if(!Array.isArray(data))throw Error('Não foi possível carregar as salas.');
 return data;
}
