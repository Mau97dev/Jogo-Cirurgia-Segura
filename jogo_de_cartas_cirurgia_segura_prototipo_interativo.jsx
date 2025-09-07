import React, { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { AlertCircle, CheckCircle2, Repeat2, Shuffle, Hand, XCircle, PlayCircle, RefreshCcw } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

// ------------------------------------------------------------
// Cirurgia Segura – Protótipo interativo de jogo de cartas (16 cartas)
// Coop (um tabuleiro para a equipe): cumpra as Etapas por fase (Entrada → Pausa → Saída).
// Eventos devem ser resolvidos com Correções, habilidades de Personagens (1x por fase) ou
// descartando 2 Etapas já concluídas (retrabalho). 3 eventos não resolvidos = derrota.
// ------------------------------------------------------------

const PHASES = ["Entrada", "Pausa", "Saída"] as const;

type Phase = typeof PHASES[number];

type CardType = "Etapa" | "Evento" | "Correção" | "Personagem";

type GameCard = {
  id: string;
  tipo: CardType;
  titulo: string;
  emoji?: string;
  fase?: Phase; // apenas para Etapa
  regra?: string; // texto curto
};

const BASE_DECK: GameCard[] = [
  // Etapas – Entrada (3)
  { id: "E1", tipo: "Etapa", titulo: "Confirmar identidade do paciente", emoji: "👤", fase: "Entrada" },
  { id: "E2", tipo: "Etapa", titulo: "Verificar alergias", emoji: "⚠️", fase: "Entrada" },
  { id: "E3", tipo: "Etapa", titulo: "Confirmar local e procedimento", emoji: "📍", fase: "Entrada" },
  // Etapas – Pausa (3)
  { id: "E4", tipo: "Etapa", titulo: "Equipe se apresenta (nome e função)", emoji: "🗣️", fase: "Pausa" },
  { id: "E5", tipo: "Etapa", titulo: "Conferir antibiótico profilático", emoji: "💉", fase: "Pausa" },
  { id: "E6", tipo: "Etapa", titulo: "Revisar exames de imagem", emoji: "🖼️", fase: "Pausa" },
  // Etapas – Saída (2)
  { id: "E7", tipo: "Etapa", titulo: "Contar compressas e instrumentos", emoji: "🧵🔪", fase: "Saída" },
  { id: "E8", tipo: "Etapa", titulo: "Confirmar cuidados pós-operatórios", emoji: "🏥", fase: "Saída" },
  // Eventos (4)
  { id: "V1", tipo: "Evento", titulo: "Paciente não identificado corretamente", emoji: "🚫👤", regra: "Precisa de Correção ou poder do Enfermeiro(a)." },
  { id: "V2", tipo: "Evento", titulo: "Instrumento cirúrgico perdido", emoji: "🔍", regra: "Correção ou poder do Instrumentador(a)." },
  { id: "V3", tipo: "Evento", titulo: "Equipe incompleta no início", emoji: "⏳", regra: "Correção ou poder do Cirurgião." },
  { id: "V4", tipo: "Evento", titulo: "Atraso na chegada dos exames", emoji: "📑", regra: "Correção ou retrabalho (−2 Etapas)." },
  // Correções (2)
  { id: "C1", tipo: "Correção", titulo: "Checagem extra", emoji: "✔️", regra: "Resolve 1 Evento." },
  { id: "C2", tipo: "Correção", titulo: "Reposição emergencial de material", emoji: "📦", regra: "Resolve 1 Evento." },
  // Personagens (2)
  { id: "P1", tipo: "Personagem", titulo: "Cirurgião", emoji: "👨‍⚕️", regra: "Anula 1 complicação técnica (1x por fase)." },
  { id: "P2", tipo: "Personagem", titulo: "Enfermeiro(a)", emoji: "🩺", regra: "Cumpre 1 etapa de materiais ou evita falha de identificação (1x por fase)." },
];

function shuffle<T>(arr: T[], seed?: number): T[] {
  // Fisher–Yates with optional seed (LCG)
  let a = [...arr];
  let rnd = seed != null ? (() => { seed = (seed! * 9301 + 49297) % 233280; return seed! / 233280; }) : Math.random;
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor((rnd as any)() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export default function CirurgiaSeguraGame() {
  const [seed, setSeed] = useState<number>(() => Math.floor(Math.random() * 1e9));
  const [deck, setDeck] = useState<GameCard[]>([]);
  const [hand, setHand] = useState<GameCard[]>([]);
  const [discard, setDiscard] = useState<GameCard[]>([]);
  const [completed, setCompleted] = useState<Record<Phase, GameCard[]>>({ Entrada: [], Pausa: [], Saída: [] });
  const [phase, setPhase] = useState<Phase>("Entrada");
  const [activeEvent, setActiveEvent] = useState<GameCard | null>(null);
  const [unresolvedEvents, setUnresolvedEvents] = useState<number>(0);
  const [usedPower, setUsedPower] = useState<Record<Phase, Record<string, boolean>>>({ Entrada: {}, Pausa: {}, Saída: {} });
  const [started, setStarted] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string>("");

  const goals = useMemo(() => ({
    Entrada: ["E1", "E2", "E3"],
    Pausa: ["E4", "E5", "E6"],
    Saída: ["E7", "E8"],
  }), []);

  const requiredCount = goals[phase].length;
  const phaseComplete = completed[phase].length >= requiredCount;
  const gameWon = phase === "Saída" && phaseComplete && !activeEvent;
  const gameLost = unresolvedEvents >= 3;

  function reset(newSeed?: number) {
    const s = newSeed ?? Math.floor(Math.random() * 1e9);
    setSeed(s);
    const sh = shuffle(BASE_DECK, s);
    setDeck(sh);
    setHand([]);
    setDiscard([]);
    setCompleted({ Entrada: [], Pausa: [], Saída: [] });
    setPhase("Entrada");
    setActiveEvent(null);
    setUnresolvedEvents(0);
    setUsedPower({ Entrada: {}, Pausa: {}, Saída: {} });
    setStatusMsg("");
    setStarted(true);
  }

  function draw(n = 1) {
    if (!started) return;
    const d = [...deck];
    const drawn: GameCard[] = [];
    for (let i = 0; i < n && d.length; i++) {
      const c = d.shift()!;
      // Eventos entram imediatamente como ativo (bloqueiam novas Etapas até resolver)
      if (c.tipo === "Evento") {
        if (activeEvent) {
          // Acumula: evento anterior conta como não resolvido
          setUnresolvedEvents((u) => u + 1);
        }
        setActiveEvent(c);
      } else {
        drawn.push(c);
      }
    }
    setDeck(d);
    if (drawn.length) setHand((h) => [...h, ...drawn]);
  }

  function playEtapa(card: GameCard) {
    if (gameWon || gameLost) return;
    if (activeEvent) { setStatusMsg("Há um evento ativo! Resolva-o antes de concluir Etapas."); return; }
    if (card.fase !== phase) { setStatusMsg(`Esta Etapa pertence à fase ${card.fase}.`); return; }
    setCompleted((c) => ({ ...c, [phase]: [...c[phase], card] }));
    setHand((h) => h.filter((x) => x.id !== card.id));
  }

  function useCorrection(card: GameCard) {
    if (!activeEvent) { setStatusMsg("Não há evento para corrigir."); return; }
    setDiscard((p) => [card, ...p]);
    setHand((h) => h.filter((x) => x.id !== card.id));
    setActiveEvent(null);
    setStatusMsg("Evento resolvido ✅");
  }

  function usePower(personagem: "Cirurgião" | "Enfermeiro(a)") {
    if (!activeEvent) { setStatusMsg("Não há evento ativo para usar o poder."); return; }
    if (usedPower[phase][personagem]) { setStatusMsg("Poder já utilizado nesta fase."); return; }
    // Poderes simplificados por tipo de evento
    const ok = true; // neste protótipo, qualquer evento pode ser anulado por 1 poder
    if (ok) {
      setActiveEvent(null);
      setUsedPower((u) => ({ ...u, [phase]: { ...u[phase], [personagem]: true } }));
      setStatusMsg(`${personagem} utilizou seu poder. Evento resolvido ✅`);
    }
  }

  function retrabalho() {
    if (!activeEvent) { setStatusMsg("Não há evento ativo."); return; }
    // descarta 2 Etapas já concluídas da fase atual (se houver)
    const cur = completed[phase];
    if (cur.length < 2) { setStatusMsg("É preciso ter ao menos 2 Etapas concluídas nesta fase para retrabalho."); return; }
    const rem = cur.slice(0, cur.length - 2);
    setCompleted((c) => ({ ...c, [phase]: rem }));
    setActiveEvent(null);
    setStatusMsg("Retrabalho realizado: −2 Etapas concluídas. Evento resolvido.");
  }

  function nextPhase() {
    if (!phaseComplete) { setStatusMsg("Conclua todas as Etapas desta fase primeiro."); return; }
    if (activeEvent) { setStatusMsg("Resolva o evento ativo antes de avançar."); return; }
    if (phase === "Entrada") setPhase("Pausa");
    else if (phase === "Pausa") setPhase("Saída");
  }

  const phaseProgress = `${completed[phase].length}/${requiredCount}`;

  return (
    <div className="min-h-screen w-full bg-gradient-to-b from-slate-50 to-white text-slate-900 p-4 md:p-8">
      <div className="mx-auto max-w-6xl">
        <div className="flex items-center justify-between gap-4 mb-4">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold">Cirurgia Segura — Jogo de Cartas</h1>
            <p className="text-sm text-slate-600">Protótipo interativo (16 cartas). Objetivo: concluir o checklist de cada fase evitando acumular 3 eventos não resolvidos.</p>
          </div>
          <div className="flex gap-2">
            <Button onClick={() => reset()} className="rounded-2xl shadow">Iniciar / Reiniciar</Button>
            <Button variant="outline" onClick={() => reset(seed)} className="rounded-2xl"><Shuffle className="w-4 h-4 mr-2"/>Mesma semente</Button>
          </div>
        </div>

        {/* Painel de estado */}
        <div className="grid md:grid-cols-4 gap-4 mb-6">
          <Card className="rounded-2xl">
            <CardHeader className="pb-2"><CardTitle className="text-base">Fase atual</CardTitle></CardHeader>
            <CardContent className="pt-0 flex items-center gap-2"><Badge>{phase}</Badge><span className="text-sm">Progresso: {phaseProgress}</span></CardContent>
          </Card>
          <Card className="rounded-2xl">
            <CardHeader className="pb-2"><CardTitle className="text-base">Deck / Mão</CardTitle></CardHeader>
            <CardContent className="pt-0 text-sm">Cartas no deck: {deck.length} • Na mão: {hand.length} • Descarte: {discard.length}</CardContent>
          </Card>
          <Card className="rounded-2xl">
            <CardHeader className="pb-2"><CardTitle className="text-base">Eventos</CardTitle></CardHeader>
            <CardContent className="pt-0 text-sm flex items-center gap-2">
              {activeEvent ? <span className="inline-flex items-center gap-1"><AlertCircle className="w-4 h-4"/>Evento ativo</span> : <span className="inline-flex items-center gap-1"><CheckCircle2 className="w-4 h-4"/>Nenhum ativo</span>}
              <Badge variant="secondary">Não resolvidos: {unresolvedEvents}</Badge>
            </CardContent>
          </Card>
          <Card className="rounded-2xl">
            <CardHeader className="pb-2"><CardTitle className="text-base">Poderes na fase</CardTitle></CardHeader>
            <CardContent className="pt-0 text-sm flex gap-2 flex-wrap">
              <Badge variant={usedPower[phase]["Cirurgião"] ? "secondary" : "default"}>Cirurgião {usedPower[phase]["Cirurgião"] ? "usado" : "livre"}</Badge>
              <Badge variant={usedPower[phase]["Enfermeiro(a)"] ? "secondary" : "default"}>Enfermeiro(a) {usedPower[phase]["Enfermeiro(a)"] ? "usado" : "livre"}</Badge>
            </CardContent>
          </Card>
        </div>

        {/* Barra de ações */}
        <div className="flex flex-wrap gap-2 mb-6">
          <Button disabled={!started || gameWon || gameLost} onClick={() => draw(1)} className="rounded-2xl"><Hand className="w-4 h-4 mr-2"/>Comprar 1</Button>
          <Button variant="outline" disabled={!started || gameWon || gameLost} onClick={() => draw(2)} className="rounded-2xl">Comprar 2</Button>
          <Button variant="secondary" disabled={!started || gameWon || gameLost || !phaseComplete || !!activeEvent || phase === "Saída"} onClick={nextPhase} className="rounded-2xl"><PlayCircle className="w-4 h-4 mr-2"/>Avançar fase</Button>
          <Button variant="destructive" disabled={!started || !activeEvent || gameWon || gameLost} onClick={retrabalho} className="rounded-2xl"><Repeat2 className="w-4 h-4 mr-2"/>Retrabalho (−2 Etapas)</Button>
          <Button variant="ghost" onClick={() => setStatusMsg("")} className="rounded-2xl"><RefreshCcw className="w-4 h-4 mr-2"/>Limpar mensagem</Button>
        </div>

        {statusMsg && (
          <div className="mb-4 text-sm text-slate-700">{statusMsg}</div>
        )}

        {/* Zona central: Evento ativo + Etapas concluídas */}
        <div className="grid lg:grid-cols-3 gap-6 mb-8">
          <Card className="rounded-2xl lg:col-span-1">
            <CardHeader className="pb-2"><CardTitle className="text-base">Evento ativo</CardTitle></CardHeader>
            <CardContent className="pt-0">
              <AnimatePresence mode="wait">
                {activeEvent ? (
                  <motion.div key={activeEvent.id} initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 6 }}>
                    <GameCardView card={activeEvent} />
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button size="sm" onClick={() => usePower("Cirurgião")} className="rounded-2xl" variant={usedPower[phase]["Cirurgião"] ? "secondary" : "default"} disabled={usedPower[phase]["Cirurgião"]}><span className="mr-1">👨‍⚕️</span>Usar poder do Cirurgião</Button>
                      <Button size="sm" onClick={() => usePower("Enfermeiro(a)")} className="rounded-2xl" variant={usedPower[phase]["Enfermeiro(a)"] ? "secondary" : "default"} disabled={usedPower[phase]["Enfermeiro(a)"]}><span className="mr-1">🩺</span>Usar poder do Enfermeiro(a)</Button>
                    </div>
                  </motion.div>
                ) : (
                  <div className="text-sm text-slate-500">Nenhum evento no momento. Continue o checklist!</div>
                )}
              </AnimatePresence>
            </CardContent>
          </Card>

          <Card className="rounded-2xl lg:col-span-2">
            <CardHeader className="pb-2"><CardTitle className="text-base">Etapas concluídas</CardTitle></CardHeader>
            <CardContent className="pt-0 grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {PHASES.map((ph) => (
                <div key={ph} className={`p-2 rounded-xl border ${ph === phase ? "border-slate-900" : "border-slate-200"}`}>
                  <div className="flex items-center justify-between"><span className="font-medium">{ph}</span><Badge variant="secondary">{completed[ph].length}/{goals[ph as Phase].length}</Badge></div>
                  <div className="mt-2 grid grid-cols-1 gap-2">
                    {completed[ph].map((c) => (<GameCardView key={c.id} card={c} small />))}
                    {completed[ph].length === 0 && <div className="text-xs text-slate-400">Nenhuma etapa ainda.</div>}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>

        {/* Mão do time */}
        <Card className="rounded-2xl">
          <CardHeader className="pb-2 flex items-center justify-between">
            <CardTitle className="text-base">Mão da equipe</CardTitle>
            <div className="text-xs text-slate-500">Clique para jogar a carta adequada</div>
          </CardHeader>
          <CardContent className="pt-0 grid sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
            {hand.length === 0 && <div className="text-sm text-slate-400">Sua mão está vazia. Compre cartas.</div>}
            {hand.map((c) => (
              <motion.div key={c.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
                <GameCardView card={c} clickable onClick={() => {
                  if (c.tipo === "Etapa") return playEtapa(c);
                  if (c.tipo === "Correção") return useCorrection(c);
                  if (c.tipo === "Personagem") { setStatusMsg("Personagens entram como suporte permanente. Neste protótipo, use os botões de poder na área de Evento quando necessário."); setDiscard((d)=>[c,...d]); setHand((h)=>h.filter(x=>x.id!==c.id)); return; }
                }} />
              </motion.div>
            ))}
          </CardContent>
        </Card>

        {/* Resultado */}
        <AnimatePresence>
          {(gameWon || gameLost) && (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }} className="mt-6">
              <Card className={`rounded-2xl ${gameWon ? "border-emerald-400" : "border-red-400"}`}>
                <CardHeader className="pb-2"><CardTitle className="text-base">Resultado</CardTitle></CardHeader>
                <CardContent className="pt-0 text-sm flex items-center gap-2">
                  {gameWon ? (<><CheckCircle2 className="w-5 h-5"/> Cirurgia segura e bem-sucedida! ✅</>) : (<><XCircle className="w-5 h-5"/> Falha na segurança: 3 eventos não resolvidos. ❌</>)}
                  <Button className="ml-auto rounded-2xl" onClick={() => reset()}>Jogar novamente</Button>
                </CardContent>
              </Card>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Rodapé com dicas rápidas */}
        <div className="mt-8 text-xs text-slate-500 space-y-1">
          <div>Regras rápidas: Eventos bloqueiam novas Etapas até serem resolvidos. Resolva com Correção, poder de personagem (1x por fase) ou retrabalho (−2 Etapas concluídas da fase atual). Avance de fase quando todas as Etapas da fase forem concluídas e não houver evento ativo.</div>
          <div>Dica: Se comprar um novo Evento com outro ainda ativo, o anterior conta como NÃO resolvido (marca 1) e o novo vira o ativo.</div>
        </div>
      </div>
    </div>
  );
}

function GameCardView({ card, clickable = false, onClick, small = false }: { card: GameCard; clickable?: boolean; onClick?: () => void; small?: boolean }) {
  const tagColor = card.tipo === "Etapa" ? "bg-blue-100 text-blue-900" : card.tipo === "Evento" ? "bg-red-100 text-red-900" : card.tipo === "Correção" ? "bg-emerald-100 text-emerald-900" : "bg-violet-100 text-violet-900";
  return (
    <div onClick={clickable ? onClick : undefined} className={`cursor-${clickable ? "pointer" : "default"} select-none`}>
      <div className={`rounded-2xl border shadow-sm p-3 ${clickable ? "hover:shadow-md transition" : ""}`}>
        <div className="flex items-center justify-between">
          <div className={`text-[10px] px-2 py-0.5 rounded-full ${tagColor}`}>{card.tipo}{card.tipo === "Etapa" && card.fase ? ` · ${card.fase}` : ""}</div>
          <div className="text-lg">{card.emoji ?? "🃏"}</div>
        </div>
        <div className={`mt-2 ${small ? "text-xs" : "text-sm"} font-medium leading-snug`}>{card.titulo}</div>
        {card.regra && <div className={`mt-1 ${small ? "text-[10px]" : "text-xs"} text-slate-500`}>{card.regra}</div>}
      </div>
    </div>
  );
}
