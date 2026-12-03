import {HIT_ANIMATION_MS} from './enemies.js';
import {AudioControls,useGameSounds,useAudioScene} from './audio/AudioProvider.jsx';
import React,{useCallback,useEffect,useId,useMemo,useReducer,useRef,useState} from 'react';
import {createMap,DIR_NAMES,freshGame,gameReducer,SCORING_VERSION,sectorScore,totalScore} from './engine.js';
import {campaignData,emptyPlayers,joinPlayer,rankingRows,readPlayers,recordProgress,restoreCampaign,savePlayers} from './players.js';
import {DEFAULT_QUESTIONS,LEVEL_INFO,validateQuestions} from './questions.js';
import {GameMap,Icon,MiniMap,Robot} from './visuals.jsx';
import {COMMANDS} from './features/program/commands.js';
import {SequenceEditor} from './features/program/SequenceEditor.jsx';
import {Tutorial,readTutorialSeen,saveTutorialSeen} from './features/learning/Tutorial.jsx';
import {LearningProgress} from './features/learning/LearningProgress.jsx';
import './features/learning/learning.css';
import {CompetitionReset} from './features/competition/CompetitionReset.jsx';
import {useLiveLeaderboard} from './useLiveLeaderboard.js';
import {enterGameFullscreen,exitGameFullscreen,MOBILE_PLAY_QUERY,supportsGameFullscreen} from './display.js';


function Modal({title,eyebrow,children,onClose,wide=false,closable=true}){
 const ref=useRef(null),id=useId();
 useEffect(()=>{const d=ref.current;d.showModal();return()=>{if(d.open)d.close();};},[]);
 return <dialog ref={ref} className={`modal ${wide?'wide':''}`} aria-labelledby={id} onCancel={e=>{e.preventDefault();if(closable)onClose();}}>
  <div className="modal-heading"><div><span className="eyebrow">{eyebrow}</span><h2 id={id}>{title}</h2></div>{closable&&<button className="icon-button" onClick={onClose} aria-label="Fechar janela"><Icon name="close"/></button>}</div>{children}
 </dialog>;
}
function QuestionCard({state,dispatch}){
 const run=state.runs[state.level],question=state.questions[state.level].find(q=>q.id===state.active),[answer,setAnswer]=useState('');
 const solved=run.solved.includes(question.id),hint=run.hints.includes(question.id),attempts=run.attempts[question.id]||0,score=sectorScore(run);
 return <Modal title={question.title} eyebrow={`PISTA ${String(state.questions[state.level].indexOf(question)+1).padStart(2,'0')} · ${LEVEL_INFO[state.level].topic}`} onClose={()=>dispatch({type:'CLOSE_CARD'})}>
  <div className="question-mark"><Icon name={solved?'check':'file'} size={30}/></div>
  <p className="question-prompt">{question.prompt}</p>
  {!solved&&<form onSubmit={e=>{e.preventDefault();dispatch({type:'ANSWER',value:answer});}}>
   <label className="field-label" htmlFor="answer">Sua resposta</label><div className="answer-row"><input id="answer" autoFocus inputMode="decimal" autoComplete="off" value={answer} onChange={e=>setAnswer(e.target.value)} placeholder="Digite um número" aria-describedby="answer-format" required/><button className="primary" type="submit">Decifrar <Icon name="chevron" size={17}/></button></div>
   <p id="answer-format" className="muted small">Use um número, decimal com vírgula ou fração. Sem unidades.</p>
   {state.feedback==='wrong'&&<p className="feedback wrong" role="alert">Ainda não. Revise seu cálculo e tente de novo. −15 pontos no valor desta pista.</p>}
   {state.feedback==='invalid'&&<p className="feedback wrong" role="alert">Digite um número válido, como 7, 3,5 ou 1/2.</p>}
  </form>}
  {solved?<div className="solution"><span className="success-label"><Icon name="check" size={17}/> Pista decifrada · {run.awards[question.id]} pontos do desafio</span><p>{question.explanation}</p><div className="card-command-cost"><span>{run.commands} comandos no setor</span><strong>−{score.commandCost} pts</strong></div><div className="card-command-cost"><span>Saldo do setor</span><strong>{score.score} pts</strong></div><div className="evidence"><Icon name="search"/><p>{question.clue}</p></div></div>:<>
   <div className="hint-line"><button className="text-button" onClick={()=>dispatch({type:'HINT'})} disabled={hint}><Icon name="bulb" size={17}/>{hint?'Dica revelada':'Revelar dica (−20 pts)'}</button><span className="mono small">Desafio: {Math.max(40,100-attempts*15-(hint?20:0))} pts</span></div>
   {hint&&<p className="hint-box">{question.hint}</p>}
  </>}
  <div className="modal-footer"><span className="muted small">{solved?'A pista foi adicionada ao seu caderno.':'Você pode tentar quantas vezes precisar.'}</span><button className={solved?'primary':'secondary'} onClick={()=>dispatch({type:'CLOSE_CARD'})}>{solved?'Continuar investigação':'Retomar depois'}<Icon name="chevron" size={16}/></button></div>
 </Modal>;
}
function Notebook({state,onClose}){
 const found=state.runs.reduce((n,r)=>n+r.solved.length,0);
 return <Modal title="Caderno de investigação" eyebrow={`${found} PISTAS DECIFRADAS`} onClose={onClose} wide>
  <p className="muted">Cada resposta revela uma parte da história. Os valores das pistas são os pontos dos desafios; o desconto dos comandos entra no saldo de cada setor.</p>
  <div className="notebook-levels">{LEVEL_INFO.map((level,i)=><section key={i}><div className="notebook-title"><span className="level-number">0{i+1}</span><h3>{level.place}</h3><span className="mono small">{state.runs[i].solved.length}/{state.questions[i].length}</span></div>
   <div className="evidence-list">{state.questions[i].map((q,j)=>{const solved=state.runs[i].solved.includes(q.id);return <article key={q.id} className={solved?'discovered':''}><span className="evidence-number">{solved?<Icon name="check" size={14}/>:String(j+1).padStart(2,'0')}</span><div><strong>{solved?q.title:'Pista ainda não decifrada'}</strong><p>{solved?q.clue:'Explore este setor e resolva o desafio matemático.'}</p></div>{solved&&<span className="points">+{state.runs[i].awards[q.id]}</span>}</article>;})}</div>
  </section>)}</div>
 </Modal>;
}
function Help({onClose,onTutorial}){
 return <Modal title="Um robô. Muitas possibilidades." eyebrow="GUIA DO DETETIVE" onClose={onClose} wide>
  <div className="help-intro"><Robot/><p>O código do instituto desapareceu. Programe o robô, decifre as pistas e siga o rastro pelos seis setores. Desvie das patrulhas verticais e diagonais: cada ataque desconta 30 pontos, interrompe a sequência e devolve o robô à origem. As pistas resolvidas são preservadas. A origem é segura; o anel azul indica proteção temporária. Os inimigos pausam enquanto você lê uma pista ou abre um painel.</p></div>
  <div className="help-grid">{[
   ['01','Observe e planeje','A lanterna ilumina o entorno e o corredor à frente. Paredes bloqueiam a visão; trechos já vistos ficam escuros, como memória do percurso.','compass'],
   ['02','Monte uma sequência','Adicione avanços e giros. Os giros mudam a direção sem sair da casa. “Repetir avanço” usa um laço; “Se livre” só avança se não houver parede.','condition'],
   ['03','Execute e investigue','Execute tudo ou use “Passo” para testar um comando por vez. Ao encontrar uma pista, a sequência pausa e um card de matemática se abre.','play'],
   ['04','Recupere o código','Decifre todas as pistas e chegue ao terminal de saída. Cada mapa concluído libera o próximo setor e acrescenta 200 pontos.','flag']
  ].map(([n,t,p,icon])=><article key={n}><span className="help-num">{n}</span><Icon name={icon}/><h3>{t}</h3><p>{p}</p></article>)}</div>
  <button className="primary" onClick={onTutorial}>Praticar no tutorial</button>
  <div className="rules"><h3>Jogar no celular</h3><p>No celular, o mapa ocupa a tela e os comandos ficam embaixo. Toque nos comandos para montar uma sequência e depois em <strong>Executar</strong> ou <strong>Passo</strong>. Use <strong>Painel</strong> para voltar à tela completa, o botão de expansão para tela cheia quando disponível e o menu para acessar pistas, ranking e configurações.</p><h3>Como funciona a pontuação</h3><p>Cada pista começa valendo <strong>100 pontos</strong>. Uma resposta errada reduz seu valor em 15 pontos, e a dica reduz em 20. O mínimo é 40 pontos por pista. Além disso, <strong>cada comando executado desconta 1 ponto do setor</strong>, com saldo mínimo de zero. Avanços, giros, condições e tentativas contra paredes contam. Repetir avanço 3× executa 3 comandos; adicionar, remover, pausar ou limpar a sequência não desconta pontos. O bônus de conclusão também entra no saldo sujeito a esse desconto. Exemplo: 100 pontos conquistados − 20 comandos = 80 pontos.</p><p><strong>Atalhos:</strong> ↑ avançar · ← virar à esquerda · → virar à direita · C condição · Enter executar · Espaço dar um passo. Os atalhos adicionam comandos ao programa.</p><p className="muted">Perguntas e progresso são salvos neste navegador. No banco de desafios, você pode editar, adicionar, remover, importar e exportar perguntas. A edição reinicia a campanha.</p></div>
 </Modal>;
}
function QuestionBank({state,dispatch,onClose,confirm,onSaveQuestions,questionDraft}){
 const [data,setData]=useState(()=>structuredClone(questionDraft??state.questions)),[level,setLevel]=useState(0),[index,setIndex]=useState(0),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const upload=useRef(null),q=data[level][index];
 const [saving,setSaving]=useState(false);
 const update=(field,value)=>{setData(old=>old.map((qs,i)=>i===level?qs.map((q,j)=>j===index?{...q,[field]:value}:q):qs));setError('');};
 const save=()=>{
  try{
   const checked=validateQuestions(data);
   const description=onSaveQuestions
    ?'O novo banco ficará disponível para todos nesta sala. Se o banco mudar, a campanha começará do início.'
    :'A nova distribuição de cards reiniciará o progresso dos seis mapas. As perguntas serão salvas neste navegador.';
   confirm('Salvar o banco de desafios?',description,async()=>{
    setSaving(true);
    try{
     if(onSaveQuestions)await onSaveQuestions(checked);
     else dispatch({type:'QUESTIONS',questions:checked});
     onClose();
    }catch(error){setError(error.message);}finally{setSaving(false);}
   });
  }catch(error){setError(error.message);}
 };
 const download=()=>{
  try{const checked=validateQuestions(data),blob=new Blob([JSON.stringify(checked,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='codigo-perdido-desafios.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);setNotice('Banco exportado. Guarde o arquivo para usar em outro navegador.');}catch(e){setError(e.message);}
 };
 const importFile=async e=>{try{const file=e.target.files?.[0];if(!file)return;if(file.size>250000)throw Error('Use um arquivo JSON de até 250 KB.');const checked=validateQuestions(JSON.parse(await file.text()));setData(checked);setLevel(0);setIndex(0);setNotice('Arquivo carregado. Revise e clique em “Salvar banco”.');setError('');}catch(e){setError(e instanceof SyntaxError?'O arquivo não contém um JSON válido.':e.message);}finally{e.target.value='';}};
 return <Modal title="Banco de desafios" eyebrow="ESPAÇO DO PROFESSOR" onClose={onClose} wide>
  <p className="muted">De 3 a 12 perguntas por mapa, com respostas numéricas. Alterações só entram no jogo ao salvar o banco.</p>
  <div className="bank-tools"><button className="secondary" onClick={download}><Icon name="download" size={16}/>Exportar JSON</button><button className="secondary" onClick={()=>upload.current.click()}><Icon name="upload" size={16}/>Importar JSON</button><input className="visually-hidden" ref={upload} type="file" accept=".json,application/json" onChange={importFile}/><button className="text-button" onClick={()=>{setData(structuredClone(DEFAULT_QUESTIONS));setLevel(0);setIndex(0);setNotice('Perguntas originais carregadas. Salve para aplicar.');}}>Carregar originais</button></div>
  {error&&<p className="feedback wrong" role="alert">{error}</p>}{notice&&<p className="hint-box" role="status">{notice}</p>}
  <div className="bank-selects"><label>Mapa<select value={level} onChange={e=>{setLevel(Number(e.target.value));setIndex(0);}}>{LEVEL_INFO.map((l,i)=><option key={i} value={i}>0{i+1} · {l.topic}</option>)}</select></label><label>Desafio<select value={index} onChange={e=>setIndex(Number(e.target.value))}>{data[level].map((q,j)=><option key={q.id} value={j}>{j+1}. {q.title||'Novo desafio'}</option>)}</select></label></div>
  <div className="bank-form"><label>Título<input maxLength={1200} value={q.title} onChange={e=>update('title',e.target.value)}/></label><label>Resposta correta<input maxLength={100} value={q.answer} onChange={e=>update('answer',e.target.value)} placeholder="Ex.: 7, 3,5 ou 1/2"/></label><label className="full">Enunciado<textarea rows={3} maxLength={1200} value={q.prompt} onChange={e=>update('prompt',e.target.value)}/></label><label className="full">Dica<textarea rows={2} maxLength={1200} value={q.hint} onChange={e=>update('hint',e.target.value)}/></label><label className="full">Explicação da solução<textarea rows={2} maxLength={1200} value={q.explanation} onChange={e=>update('explanation',e.target.value)}/></label><label className="full">Pista da história<input maxLength={1200} value={q.clue} onChange={e=>update('clue',e.target.value)}/></label></div>
  <div className="bank-tools"><button className="secondary" disabled={data[level].length>=12} onClick={()=>{setData(old=>old.map((qs,i)=>i===level?[...qs,{id:`custom-${Date.now()}`,title:'Novo desafio',prompt:'',answer:'',hint:'',explanation:'',clue:''}]:qs));setIndex(data[level].length);}}><Icon name="plus" size={16}/>Adicionar pergunta</button><button className="text-button danger-text" disabled={data[level].length<=3} onClick={()=>{setData(old=>old.map((qs,i)=>i===level?qs.filter((_,j)=>j!==index):qs));setIndex(0);}}><Icon name="trash" size={16}/>Remover pergunta</button></div>
  <div className="modal-footer"><span className="muted small">{data.reduce((n,qs)=>n+qs.length,0)} perguntas · {onSaveQuestions?'Banco compartilhado nesta sala':'Salvo somente neste navegador'}</span><button className="primary" onClick={save} disabled={saving}>{saving?'Salvando…':'Salvar banco'}<Icon name="check" size={16}/></button></div>
 </Modal>;
}
export function PlayerEntry({onEnter,hasLegacy=false}){
 const [givenName,setGivenName]=useState(''),[familyName,setFamilyName]=useState(''),[error,setError]=useState('');
 return <div className="entry-screen"><div className="entry-brand"><Icon name="search" size={24}/><span>OPERAÇÃO: CÓDIGO PERDIDO</span></div><Modal title="Identifique-se, detetive." eyebrow="SUA INVESTIGAÇÃO COMEÇA AQUI" closable={false}>
  <div className="entry-welcome"><Robot/><p>O R-07 precisa de um parceiro.<br/>Informe seu nome e sobrenome para começar e participar do ranking de pontos.</p></div>
  <form className="entry-form" onSubmit={e=>{e.preventDefault();try{onEnter(givenName,familyName);}catch(err){setError(err.message);}}}>
   <label htmlFor="player-given">Nome<input id="player-given" name="givenName" autoComplete="given-name" autoFocus required maxLength={60} value={givenName} onChange={e=>{setGivenName(e.target.value);setError('');}} placeholder="Seu nome"/></label>
   <label htmlFor="player-family">Sobrenome<input id="player-family" name="familyName" autoComplete="family-name" required maxLength={60} value={familyName} onChange={e=>{setFamilyName(e.target.value);setError('');}} placeholder="Seu sobrenome"/></label>
   {error&&<p className="feedback wrong" role="alert">{error}</p>}
   {hasLegacy&&<p className="hint-box">Seu progresso anterior será associado ao primeiro jogador que entrar.</p>}
   <button className="primary entry-submit" type="submit">Entrar na investigação<Icon name="chevron" size={18}/></button>
  </form><p className="entry-note"><Icon name="trophy" size={15}/>Use o mesmo nome e sobrenome para retomar sua partida. Ranking e progresso ficam salvos neste navegador.</p>
 </Modal></div>;
}
export function Ranking({rows,generalRows=[],roomName,playerId,onClose,online=false,status=''}){
 const [scope,setScope]=useState('room');
 const displayed=scope==='general'?generalRows:rows;
 return <Modal title="Ranking de detetives" eyebrow="CADA PONTO CONTA" onClose={onClose} wide>
  {online&&<div className="ranking-tabs" role="group" aria-label="Classificação"><button aria-pressed={scope==='room'} onClick={()=>setScope('room')}>Ranking da sala</button><button aria-pressed={scope==='general'} onClick={()=>setScope('general')}>Ranking geral</button></div>}
  {online&&<p><strong>{scope==='room'?roomName:'Todas as salas'}</strong></p>}
  <p className="muted">{online?'Melhor saldo dos jogadores online, já com o desconto de 1 ponto por comando executado.':'Melhor saldo de cada jogador neste navegador, já com o desconto de 1 ponto por comando executado.'} Apenas partidas com o mesmo banco de desafios entram nesta classificação.</p>
  {online&&<p role="status" aria-live="polite">{status}</p>}
  {!displayed.length&&<p className="muted">Nenhum resultado disponível nesta classificação.</p>}
  <div className="ranking-scroll"><table className="ranking-table"><thead><tr><th scope="col">Posição</th><th scope="col">Jogador</th><th scope="col">Pontos</th><th scope="col">Comandos</th></tr></thead><tbody>{displayed.map(p=><tr key={p.id} className={p.id===playerId?'current-player':''}><td><span className={`ranking-place place-${p.rank}`}>{p.rank<=3&&<Icon name="trophy" size={14}/>}<span>{p.rank}º</span></span></td><th scope="row"><span>{p.name}</span>{scope==='general'&&<small className="ranking-room-name">{p.room_name}</small>}{p.id===playerId&&<small>VOCÊ</small>}</th><td className="ranking-score">{p.score.toLocaleString('pt-BR')}</td><td className="ranking-sectors">{p.commands}</td></tr>)}</tbody></table></div>
  <div className="ranking-footnote"><Icon name="bulb" size={17}/><p>O ranking guarda o melhor resultado e os comandos usados para obtê-lo. Reiniciar mantém essa marca. Em empate de pontos, vence quem usou menos comandos; se ambos forem iguais, a posição é compartilhada.</p></div>
 </Modal>;
}
export default function App({initialState,account,onLogout,onCompetitionReset,onLeaveRoom,onSaveQuestions}){
 const publishedBank=account?.question_bank;
 const roomQuestions=useMemo(()=>publishedBank?validateQuestions(publishedBank):DEFAULT_QUESTIONS,[publishedBank]);
 const legacyKey=account?`codigo-perdido-conta-${account.id}:${account.competition_id}`:null;
 const storageKey=account?`${legacyKey}:${account.question_bank_revision}`:null;
 const [legacyPlayer]=useState(()=>account&&!account.question_bank_revision
  ?readPlayers({getItem:()=>window.localStorage.getItem(legacyKey)}).players.find(p=>p.id===account.id)
  :null);
 const questionDraft=onSaveQuestions&&legacyPlayer&&JSON.stringify(legacyPlayer.campaign.questions)!==JSON.stringify(roomQuestions)
  ?legacyPlayer.campaign.questions
  :null;
 const accountStorage=typeof window==='undefined'?null:{
  getItem:()=>window.localStorage.getItem(storageKey),
  setItem:(_key,value)=>window.localStorage.setItem(storageKey,value)
 };
 const [store,setStore]=useState(()=>{
  if(account){
   let existing;
   try{existing=readPlayers(accountStorage);}catch{existing=emptyPlayers();}
   const saved=existing.players.find(p=>p.id===account.id);
   if(saved&&JSON.stringify(saved.campaign.questions)===JSON.stringify(roomQuestions))return existing;
   if(!saved&&legacyPlayer&&JSON.stringify(legacyPlayer.campaign.questions)===JSON.stringify(roomQuestions))
    return {...emptyPlayers(roomQuestions),players:[legacyPlayer]};
   const state=freshGame(roomQuestions);
   return {...emptyPlayers(roomQuestions),players:[{id:account.id,givenName:'Conta',familyName:'Online',campaign:campaignData(state),best:{scoringVersion:SCORING_VERSION,score:0,commands:0,clues:0,completed:0}}]};
  }
  if(initialState)return {...emptyPlayers(initialState.questions),pendingLegacy:campaignData(initialState)};
  if(typeof window==='undefined')return emptyPlayers();
  try{return readPlayers(window.localStorage);}catch{return emptyPlayers();}
 });
 const [playerId,setPlayerId]=useState(account?.id??null),[saveError,setSaveError]=useState(false);
 const player=store.players.find(p=>p.id===playerId);
 const liveRanking=useLiveLeaderboard(account,player);
 const progress=useCallback(state=>setStore(old=>recordProgress(old,playerId,state)),[playerId]);
 useEffect(()=>{if(!store.players.length)return;try{setSaveError(!savePlayers(account?accountStorage:window.localStorage,store));}catch{setSaveError(true);}},[store]);
 const enter=(given,family)=>{const result=joinPlayer(store,given,family);setStore(result.store);setPlayerId(result.playerId);};
 if(!player)return <PlayerEntry onEnter={enter} hasLegacy={!!store.pendingLegacy}/>;
 return <GameClient key={player.id} initialState={restoreCampaign(player.campaign)} player={account?{...player,givenName:account.name,familyName:''}:player} roomId={account?.room_id} roomName={account?.room_name} roomCode={account?.room_code} onLeaveRoom={onLeaveRoom} onSaveQuestions={onSaveQuestions} questionDraft={questionDraft} competitionId={account?.competition_id} canResetCompetition={['teacher','admin'].includes(account?.role)&&account.status==='active'} onCompetitionReset={onCompetitionReset} canManageQuestions={!account||['teacher','admin'].includes(account.role)} ranking={account?liveRanking.rows:rankingRows(store,player.campaign.questions)} generalRanking={liveRanking.generalRows} rankingOnline={!!account} rankingStatus={liveRanking.status} onProgress={progress} onSwitchPlayer={account?onLogout:()=>setPlayerId(null)} saveError={saveError}/>;
}
export function PlayControls({state,dispatch,repeat,setRepeat}){
 const run=state.runs[state.level],blocked=state.running||!!state.active||run.completed||!!run.impact;
 return <section className="play-controls" aria-label="Comandos de jogo na parte inferior">
  <SequenceEditor state={state} dispatch={dispatch} compact/>
  <div className="play-directions">{[['left','Esquerda'],['forward','Avançar'],['right','Direita'],['if','Se livre']].map(([type,label])=><button key={type} className={`play-command ${type}`} onClick={()=>dispatch({type:'ADD',command:type})} disabled={blocked||state.queue.length>=30} aria-label={`Adicionar comando: ${COMMANDS[type].label}`}><Icon name={COMMANDS[type].icon} size={23}/><span>{label}</span></button>)}</div>
  <div className="play-execution"><div className="play-loop"><select aria-label="Quantidade de avanços na repetição" value={repeat} onChange={e=>setRepeat(Number(e.target.value))} disabled={blocked}>{[2,3,4,5,6,7,8].map(n=><option key={n} value={n}>{n}×</option>)}</select><button disabled={blocked||state.queue.length>=30} onClick={()=>dispatch({type:'ADD',command:'forward',repeat})} aria-label={`Adicionar repetição de ${repeat} avanços`}><Icon name="loop" size={19}/><span>Repetir</span></button></div><button className="primary play-run" disabled={!state.queue.length||!!state.active||run.completed} onClick={()=>dispatch({type:state.running?'STOP':'START'})}><Icon name={state.running?'pause':'play'} size={19}/>{state.running?'Pausar':'Executar'}</button><button className="secondary play-step" disabled={state.running||!state.queue.length||!!state.active||run.completed} onClick={()=>dispatch({type:'STEP'})}><Icon name="step" size={18}/><span>Passo</span></button></div>
 </section>;
}
export function GameClient({initialState,player,ranking=[],rankingOnline=false,rankingStatus='',onProgress=()=>{},onSwitchPlayer=()=>{},saveError=false,initialFocusMode,canManageQuestions=true,competitionId,canResetCompetition=false,onCompetitionReset,roomId,roomName,roomCode,onLeaveRoom,onSaveQuestions,questionDraft,generalRanking=[]}){
 const [state,dispatch]=useReducer(gameReducer,initialState,seed=>seed||freshGame());
 const [competitionResetOpen,setCompetitionResetOpen]=useState(false);
 const resetDialogChanged=open=>{setCompetitionResetOpen(open);if(open)dispatch({type:'STOP'});};
 useGameSounds(state);
 useAudioScene(LEVEL_INFO[state.level].theme);
 const [modal,setModal]=useState(()=>!readTutorialSeen(player.id)&&!state.runs.some(r=>r.commands>0||r.solved.length>0)?'tutorial':null),[confirmation,setConfirmation]=useState(null),[repeat,setRepeat]=useState(3),[compact,setCompact]=useState(()=>typeof window!=='undefined'&&window.matchMedia(MOBILE_PLAY_QUERY).matches),[speed,setSpeed]=useState(450);
 const [focusMode,setFocusMode]=useState(()=>initialFocusMode??(typeof window!=='undefined'&&window.matchMedia(MOBILE_PLAY_QUERY).matches)),[nativeFullscreen,setNativeFullscreen]=useState(false),[canFullscreen,setCanFullscreen]=useState(false),appRef=useRef(null);
 const info=LEVEL_INFO[state.level],run=state.runs[state.level],map=useMemo(()=>createMap(state.level,state.questions[state.level].length),[state.level,state.questions]),found=state.runs.reduce((n,r)=>n+r.solved.length,0),all=state.questions.reduce((n,qs)=>n+qs.length,0);
 const total=totalScore(state),score=sectorScore(run),blocked=state.running||!!state.active||run.completed||!!run.impact;
 useEffect(()=>{const media=window.matchMedia(MOBILE_PLAY_QUERY),handle=()=>setCompact(media.matches);handle();media.addEventListener('change',handle);return()=>media.removeEventListener('change',handle);},[]);
 useEffect(()=>{const element=appRef.current,doc=element.ownerDocument,change=()=>setNativeFullscreen(doc.fullscreenElement===element);setCanFullscreen(supportsGameFullscreen(element));doc.addEventListener('fullscreenchange',change);return()=>{doc.removeEventListener('fullscreenchange',change);void exitGameFullscreen(element);};},[]);
 useEffect(()=>{if(!focusMode)return;const before=document.body.style.overflow;document.body.style.overflow='hidden';return()=>{document.body.style.overflow=before;};},[focusMode]);
 useEffect(()=>{
  if(!run.impact)return;
  const timer=setTimeout(()=>dispatch({type:'FINISH_HIT',id:run.impact.id}),HIT_ANIMATION_MS);
  return()=>clearTimeout(timer);
 },[run.impact]);
 useEffect(()=>{onProgress(state);},[state.runs,state.questions,state.level,state.unlocked,onProgress]);
 useEffect(()=>{
  if(modal||confirmation||competitionResetOpen||state.active||state.runs[state.level].completed||run.impact)return;
  const timer=setInterval(()=>{if(!document.hidden)dispatch({type:'ENEMY_TICK'});},600);
  return()=>clearInterval(timer);
 },[modal,confirmation,competitionResetOpen,state.active,state.level,state.runs[state.level].completed,run.impact]);
 useEffect(()=>{if(!state.running)return;const timer=setTimeout(()=>dispatch({type:'TICK'}),speed);return()=>clearTimeout(timer);},[state.running,state.queue,speed]);
 useEffect(()=>{
  const listener=e=>{if(!modal&&!confirmation&&!competitionResetOpen&&!state.active&&!/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)&&(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();dispatch({type:'UNDO_QUEUE'});return;}if(modal||confirmation||competitionResetOpen||state.active||/INPUT|TEXTAREA|SELECT|BUTTON/.test(e.target.tagName)||e.ctrlKey||e.altKey||e.metaKey)return;const cmd={ArrowUp:'forward',ArrowLeft:'left',ArrowRight:'right',c:'if',C:'if'}[e.key];if(cmd){e.preventDefault();if(!e.repeat)dispatch({type:'ADD',command:cmd});}if(e.key==='Enter'){e.preventDefault();dispatch({type:'START'});}if(e.key===' '){e.preventDefault();dispatch({type:'STEP'});}};
  window.addEventListener('keydown',listener);return()=>window.removeEventListener('keydown',listener);
 },[modal,confirmation,competitionResetOpen,state.active]);
 const confirm=(title,description,action)=>{dispatch({type:'STOP'});setConfirmation({title,description,action});};
 const openModal=name=>{if(name==='questions'&&!canManageQuestions)return;dispatch({type:'STOP'});setModal(name);};
 const add=(command,n=1)=>dispatch({type:'ADD',command,repeat:n});
 const leaveFocus=async()=>{dispatch({type:'STOP'});await exitGameFullscreen(appRef.current);setFocusMode(false);};
 const toggleFullscreen=async()=>{if(nativeFullscreen)await exitGameFullscreen(appRef.current);else await enterGameFullscreen(appRef.current);};
 const switchPlayer=async()=>{dispatch({type:'STOP'});onProgress(state);await exitGameFullscreen(appRef.current);onSwitchPlayer();};
 const closeTutorial=()=>{saveTutorialSeen(player.id);setModal(null);};
 const currentClue=map.clues.some(c=>c.x===run.player.x&&c.y===run.player.y);
 const percentage=Math.round(run.solved.length/state.questions[state.level].length*100);
 return <div ref={appRef} className={`app-shell${focusMode?' focus-mode':''}`}>
  <AudioControls/>
  {focusMode&&<header className="focus-toolbar" aria-label={`Modo jogo, setor ${state.level+1}: ${info.place}`}><button className="focus-back" onClick={leaveFocus} aria-label="Voltar ao painel completo" title="Voltar ao painel"><Icon name="shrink" size={19}/><span>Painel</span></button><div className="focus-stats"><strong><Icon name="trophy" size={15}/>{total.toLocaleString('pt-BR')}<small>pts</small></strong><span><Icon name="file" size={14}/>{run.solved.length}/{state.questions[state.level].length}</span><span className="focus-command-count">{run.commands} cmd</span></div><div className="focus-options">{canFullscreen&&<button onClick={toggleFullscreen} aria-label={nativeFullscreen?'Sair da tela cheia do navegador':'Usar tela cheia do navegador'} title="Tela cheia"><Icon name={nativeFullscreen?'shrink':'expand'} size={19}/></button>}<button onClick={()=>openModal('play-menu')} aria-label="Abrir menu de pausa"><Icon name="menu" size={22}/></button></div></header>}
  <header className="topbar"><a className="brand" href="#main" aria-label="Operação Código Perdido, ir ao jogo"><span className="brand-icon"><Icon name="search" size={23}/></span><span><span className="brand-overline">OPERAÇÃO</span><strong>Código Perdido<span className="brand-dot">.</span></strong></span></a><div className="header-center"><span className="live-dot"/>CENTRAL DE INVESTIGAÇÃO<span className="header-divider"/>ENSINO MÉDIO</div><div className="header-actions"><button className="header-focus" aria-label="Ampliar jogo" title="Ampliar jogo" onClick={()=>setFocusMode(true)}><Icon name="expand" size={18}/><span>Ampliar jogo</span></button><button className="header-ranking" onClick={()=>openModal('ranking')} aria-label="Abrir ranking de pontos"><Icon name="trophy" size={18}/><span>Ranking</span></button><button className="header-help" onClick={()=>openModal('help')}><Icon name="help" size={18}/><span>Como jogar</span></button><button className="player-switch" onClick={switchPlayer} title="Trocar jogador" aria-label={`Jogador ${player.givenName} ${player.familyName}. Trocar jogador.`}><span className="avatar">{((player.givenName[0]||'')+(player.familyName[0]||'')).toLocaleUpperCase('pt-BR')}</span><span className="player-switch-label"><strong>{player.givenName}</strong><small>Trocar jogador</small></span></button></div></header>
  {saveError&&<div className="storage-warning" role="alert">{rankingOnline?'O navegador não permitiu salvar o progresso local. Confira no ranking se seu recorde foi sincronizado antes de fechar esta aba.':'O navegador não permitiu salvar. O ranking e o progresso serão mantidos apenas enquanto esta aba estiver aberta.'}</div>}
  {roomName&&<div className="room-banner"><strong>Sala: {roomName}{roomCode?` · Código: ${roomCode}`:''}</strong>{onLeaveRoom&&<button className="secondary" onClick={onLeaveRoom}>Minhas salas</button>}</div>}
  <div className="workspace">
   <aside className="sidebar" aria-label="Navegação da investigação"><div className="sidebar-group-label">SUA INVESTIGAÇÃO</div><button className={`sidebar-link ${modal!=='notebook'?'active':''}`} onClick={()=>setModal(null)}><Icon name="map"/><span>Mapa da missão</span><span className="nav-square"/></button><button className="sidebar-link" onClick={()=>openModal('notebook')}><Icon name="book"/><span>Caderno de pistas</span><span className="count-badge">{found}</span></button>
    <div className="campaign-heading"><span className="sidebar-group-label">OS SEIS SETORES</span><span className="mono small">{state.runs.filter(r=>r.completed).length}/{LEVEL_INFO.length}</span></div>
    <nav className="level-list" aria-label="Mapas da campanha">{LEVEL_INFO.map((level,i)=>{const locked=i>state.unlocked,done=state.runs[i].completed;return <button key={i} className={`level-item ${i===state.level?'selected':''} ${locked?'locked':''}`} disabled={locked||state.running} onClick={()=>dispatch({type:'LEVEL',level:i})} aria-current={i===state.level?'step':undefined}><span className="level-number">{done?<Icon name="check" size={17}/>:locked?<Icon name="lock" size={15}/>:String(i+1).padStart(2,'0')}</span><span className="level-text"><strong>{level.place}</strong><small>{done?'Investigação concluída':locked?'Conclua o setor anterior':i===state.level?'Investigação em curso':'Pronto para explorar'}</small></span>{i===state.level&&<span className="selected-dot"/>}</button>;})}</nav>
    <div className="mission-brief"><div className="robot-id"><Robot/><span>DETETIVE<br/><strong>R-07</strong></span><span className="online-dot"/></div><p>“Toda pista tem uma lógica.<br/>Vamos encontrar a próxima?”</p><div className="agent-status"><span>SISTEMA OPERACIONAL</span><span className="live-dot"/></div></div>
    <div className="sidebar-bottom">{canResetCompetition&&<CompetitionReset roomId={roomId} competitionId={competitionId} onReset={onCompetitionReset} onOpenChange={resetDialogChanged}/>}<button hidden={!canManageQuestions} className="sidebar-link" onClick={()=>openModal('questions')}><Icon name="settings"/><span>Banco de desafios</span></button><div className="saved-note"><Icon name="check" size={13}/>{saveError?'Salvamento indisponível':'Progresso salvo neste navegador'}</div></div>
   </aside>
   <main id="main" className="main-content"><div className="mission-heading"><div><div className="eyebrow breadcrumb">MISSÃO 0{state.level+1}<span>/</span>{info.topic}</div><h1>{info.name}<span className="title-dot">.</span></h1><p>Explore. Programe. Decifre o próximo passo.</p></div><div className="score-chip"><span className="score-icon"><Icon name="trophy" size={22}/></span><div><span className="score-label">PONTUAÇÃO TOTAL</span><strong>{total.toLocaleString('pt-BR')}<small> pts</small></strong></div></div></div>
    <div className="game-layout"><section className="field-column" aria-label="Área de exploração"><div className="map-panel"><div className="map-toolbar"><span className="live-label"><span className="live-dot"/>EXPLORAÇÃO AO VIVO</span><span className="sector-dim">SETOR 0{state.level+1}<span>·</span>{map.size} × {map.size}</span></div>
      <div className="map-viewport"><GameMap map={map} run={run} questions={state.questions[state.level]} compact={compact} stepDuration={speed} fitViewport={focusMode}/><span className="flashlight-label"><Icon name="bolt" size={13}/>Lanterna ativa</span><div className="map-compass"><span>N</span><Icon name="compass" size={35}/></div><div className="map-position"><span className="live-dot"/><span>R-07</span><span className="mono">X {String(run.player.x+1).padStart(2,'0')} · Y {String(run.player.y+1).padStart(2,'0')}</span></div><div className="minimap-wrap"><MiniMap map={map} run={run}/><span>ÁREA EXPLORADA</span></div>{focusMode&&currentClue&&!run.completed&&<button className="focus-open-clue" onClick={()=>dispatch({type:'OPEN_CARD'})}><Icon name="file" size={18}/>Ver pista</button>}
      {run.completed&&<div className="completion-overlay"><div className="completion-symbol"><Icon name={state.level===LEVEL_INFO.length-1?'trophy':'check'} size={34}/></div><span className="eyebrow">{state.level===LEVEL_INFO.length-1?'CASO ENCERRADO':'SETOR INVESTIGADO'}</span><h2>{state.level===LEVEL_INFO.length-1?'Código recuperado!':'Mais perto da verdade.'}</h2><p>{info.reveal}</p><span className="completion-points">200 pontos pela conclusão</span><span className="completion-net">Saldo do setor: {score.score} pts · {run.commands} comandos</span><LearningProgress record={player.learning?.[state.level]} run={run}/><button className="primary" onClick={()=>state.level<LEVEL_INFO.length-1?dispatch({type:'LEVEL',level:state.level+1}):openModal('notebook')}>{state.level<LEVEL_INFO.length-1?'Explorar próximo setor':'Revisar as evidências'}<Icon name="chevron" size={17}/></button></div>}
     </div><div className="map-legend"><span><i className="legend-robot"/>Seu robô</span><span><i className="legend-clue"/>Pista matemática</span><span><i className="legend-exit"/>Terminal de saída</span><span>◆ Inimigo: −30 pts e volta ao início</span><button className="text-button restart" onClick={()=>confirm('Reiniciar este mapa?','A pontuação e o progresso deste mapa e dos mapas seguintes serão apagados. Suas perguntas serão mantidas.',()=>dispatch({type:'RESTART'}))} disabled={state.running}><Icon name="loop" size={14}/>Reiniciar</button></div></div>
     <div className="mission-progress"><div className="progress-icon"><Icon name="file" size={22}/></div><div className="progress-content"><div><strong>Pistas deste setor</strong><span>{run.solved.length}<span className="muted"> / {state.questions[state.level].length} decifradas</span></span></div><div className="progress-track"><span style={{width:`${percentage}%`}}/></div></div><span className="progress-percent mono">{percentage}%</span></div>
     <div className="briefing-line"><span><Icon name="search" size={18}/></span><p>{info.intro}</p></div>
    </section>
    <aside className="program-column" aria-label="Editor de comandos"><div className="program-card"><div className="panel-heading"><span className="panel-icon"><Icon name="condition" size={21}/></span><div><h2>Programe o caminho</h2><p>Um comando. Uma decisão.</p></div></div><div className="program-section"><div className="section-label"><span>01</span>ADICIONE COMANDOS</div><div className="command-buttons">{Object.entries(COMMANDS).map(([type,c])=><button key={type} onClick={()=>add(type)} disabled={blocked} className={`command-button ${type==='if'?'conditional':''}`}><Icon name={c.icon} size={18}/><span>{c.label}</span><kbd>{c.key}</kbd></button>)}</div><div className="repeat-builder"><Icon name="loop" size={17}/><span>Repetir avanço</span><select aria-label="Quantidade de repetições do avanço" value={repeat} disabled={blocked} onChange={e=>setRepeat(Number(e.target.value))}>{[2,3,4,5,6,7,8].map(n=><option key={n} value={n}>{n}×</option>)}</select><button aria-label={`Adicionar repetição de ${repeat} avanços`} disabled={blocked} onClick={()=>add('forward',repeat)}><Icon name="plus" size={17}/></button></div></div>
      <div className="program-section sequence-section"><div className="section-label"><span>02</span>SUA SEQUÊNCIA<span className="sequence-count">{state.queue.length}/30</span></div><SequenceEditor state={state} dispatch={dispatch}/><div className="execute-controls"><button className="primary execute" disabled={!state.queue.length||!!state.active||run.completed} onClick={()=>dispatch({type:state.running?'STOP':'START'})}><Icon name={state.running?'pause':'play'} size={17}/>{state.running?'Pausar':'Executar'}</button><button className="secondary step" disabled={state.running||!state.queue.length||!!state.active||run.completed} onClick={()=>dispatch({type:'STEP'})}><Icon name="step" size={17}/>Passo</button></div><div className="speed-row"><span><Icon name="bolt" size={12}/>Velocidade</span><select aria-label="Velocidade de execução" value={speed} onChange={e=>setSpeed(Number(e.target.value))}><option value={800}>Com calma</option><option value={450}>Normal</option><option value={180}>Rápida</option></select></div></div>
     </div><div className="telemetry"><div className="telemetry-label"><span className="live-dot"/>STATUS DO ROBÔ</div><div className="telemetry-grid"><div><span>COMANDOS</span><strong className="mono">{String(run.commands).padStart(2,'0')}</strong></div><div><span>DIREÇÃO</span><strong>{DIR_NAMES[run.player.dir]}<Icon name="arrow" size={15} style={{transform:`rotate(${run.player.dir*90}deg)`}}/></strong></div></div><div className="efficiency-summary"><div><span>Pontos conquistados</span><strong>{score.earned}</strong></div><div><span>Desconto dos comandos</span><strong>−{score.commandCost}</strong></div><div className="net-score"><span>Saldo deste setor</span><strong>{score.score} pts</strong></div><div><span>Ataques ({run.hits||0})</span><strong>−{score.enemyPenalty} pts</strong></div><small>1 ponto por comando · 30 por ataque · mínimo 0</small></div><LearningProgress record={player.learning?.[state.level]} run={run}/><p role="status" aria-live="polite">{state.message}</p>{map.clues.some(c=>c.x===run.player.x&&c.y===run.player.y)&&<button className="text-button" onClick={()=>dispatch({type:'OPEN_CARD'})}><Icon name="file" size={14}/>Abrir pista nesta casa<Icon name="chevron" size={13}/></button>}</div>
    </aside></div>
    <footer className="main-footer"><span><span className="live-dot"/>LÓGICA EM AÇÃO. MATEMÁTICA NA INVESTIGAÇÃO.</span><span>{found}/{all} pistas · {LEVEL_INFO.length} setores</span></footer>
   </main>
  </div>
  {focusMode&&<PlayControls state={state} dispatch={dispatch} repeat={repeat} setRepeat={setRepeat}/>}
  {state.active&&<QuestionCard key={state.active} state={state} dispatch={dispatch}/>}
  {modal==='play-menu'&&<Modal title="Sua investigação" eyebrow={`SETOR 0${state.level+1} · ${player.givenName}`} onClose={()=>setModal(null)}>
   {roomName&&<p><strong>Sala: {roomName}{roomCode?` · Código: ${roomCode}`:''}</strong></p>}{onLeaveRoom&&<button className="secondary" onClick={onLeaveRoom}>Minhas salas</button>}
   <p className="muted">{state.message}</p><LearningProgress record={player.learning?.[state.level]} run={run}/>
   {canResetCompetition&&<CompetitionReset roomId={roomId} competitionId={competitionId} onReset={onCompetitionReset} onOpenChange={resetDialogChanged}/>}<div className="play-menu-grid"><button className="secondary" onClick={()=>openModal('notebook')}><Icon name="book"/>Pistas</button><button className="secondary" onClick={()=>openModal('ranking')}><Icon name="trophy"/>Ranking</button><button className="secondary" onClick={()=>openModal('help')}><Icon name="help"/>Como jogar</button><button hidden={!canManageQuestions} className="secondary" onClick={()=>openModal('questions')}><Icon name="settings"/>Desafios</button><button className="secondary" onClick={()=>confirm('Reiniciar este mapa?','A pontuação e o progresso deste mapa e dos mapas seguintes serão apagados. Suas perguntas serão mantidas.',()=>{dispatch({type:'RESTART'});setModal(null);})}><Icon name="loop"/>Reiniciar mapa</button><button className="secondary" onClick={switchPlayer}><Icon name="compass"/>Trocar jogador</button></div>
   <label className="play-menu-field">Setor<select value={state.level} onChange={e=>{dispatch({type:'LEVEL',level:Number(e.target.value)});setModal(null);}}>{LEVEL_INFO.map((level,i)=><option key={i} value={i} disabled={i>state.unlocked}>0{i+1} · {level.place}{i>state.unlocked?' · bloqueado':''}</option>)}</select></label>
   <label className="play-menu-field">Velocidade<select value={speed} onChange={e=>setSpeed(Number(e.target.value))}><option value={800}>Com calma</option><option value={450}>Normal</option><option value={180}>Rápida</option></select></label>
   <div className="modal-footer"><button className="secondary" onClick={()=>{setModal(null);void leaveFocus();}}>Painel completo</button><button className="primary" onClick={()=>setModal(null)}>Voltar ao jogo</button></div>
  </Modal>}
  {modal==='help'&&<Help onClose={()=>setModal(null)} onTutorial={()=>openModal('tutorial')}/>}
  {modal==='tutorial'&&<Modal title="Aprenda com o R-07" eyebrow="PRIMEIROS COMANDOS" onClose={closeTutorial} wide><Tutorial onDone={closeTutorial}/></Modal>}
  {modal==='notebook'&&<Notebook state={state} onClose={()=>setModal(null)}/>}
  {modal==='ranking'&&<Ranking rows={ranking} generalRows={generalRanking} roomName={roomName} online={rankingOnline} status={rankingStatus} playerId={player.id} onClose={()=>setModal(null)}/>}
  {canManageQuestions&&modal==='questions'&&<QuestionBank state={state} dispatch={dispatch} onSaveQuestions={onSaveQuestions} questionDraft={questionDraft} onClose={()=>setModal(null)} confirm={confirm}/>}
  {confirmation&&<Modal title={confirmation.title} eyebrow="CONFIRMAR ALTERAÇÃO" onClose={()=>setConfirmation(null)}><p className="confirm-description">{confirmation.description}</p><div className="modal-footer"><button className="secondary" onClick={()=>setConfirmation(null)}>Cancelar</button><button className="primary" onClick={()=>{confirmation.action();setConfirmation(null);}}>Confirmar<Icon name="check" size={17}/></button></div></Modal>}
 </div>;
}
