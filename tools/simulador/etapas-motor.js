// Planning Lab — Etapas das torres (planejamento reverso depois da montagem).
// Entrada: data em que cada pavimento ficou montado (do estudo de fundação e estrutura), modelo de etapas (C10),
// metas de entrega por quadra. Equipes em grupo único por disciplina, passando de torre e de quadra.
// Regras: etapas "sobe" vão atrás da estrutura (margem em pavimentos acima já montados); cobertura N dias corridos
// após o último pavimento; etapas "desce" de cima para baixo depois da cobertura; etapas "torre" (fachadas) depois
// que a etapa de que dependem terminar em todos os pavimentos. Torres de exceção seguem o Planning (datas fixas).
(function (raiz) {
  "use strict";
  const DIA = 864e5;
  const num = s => s ? Math.round(Date.parse(s + "T00:00:00Z") / DIA) : null;
  const iso = n => n == null ? null : new Date(n * DIA).toISOString().slice(0, 10);
  const mes = n => iso(n).slice(0, 7);

  // ---- linha do tempo em dias úteis (x = índice do dia útil + fração)
  function eixo(cal, d0, d1) {
    const fer = new Set((cal?.feriados || []).map(num)), chuva = new Set((cal?.chuva || []).map(num));
    for (const [a, b] of cal?.ferias || []) for (let d = num(a); d <= num(b); d++) fer.add(d);
    const U = [];
    for (let d = d0; d <= d1; d++) { const w = new Date(d * DIA).getUTCDay(); if (w >= 1 && w <= 5 && !fer.has(d) && !chuva.has(d)) U.push(d); }
    const X = d => { let lo = 0, hi = U.length; while (lo < hi) { const m = (lo + hi) >> 1; if (U[m] < d) lo = m + 1; else hi = m; } return lo; };   // 1º dia útil ≥ d
    const D = x => U[Math.min(U.length - 1, Math.max(0, Math.floor(x + 1e-9)))];                                                    // dia de uma posição
    const Dfim = x => U[Math.min(U.length - 1, Math.max(0, Math.ceil(x - 1e-9) - 1))];                                              // dia em que termina
    return { U, X, D, Dfim };
  }

  // ---- heap simples
  class Heap {
    constructor(cmp) { this.a = []; this.cmp = cmp; }
    get size() { return this.a.length; }
    push(v) { const a = this.a; a.push(v); let i = a.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (this.cmp(a[i], a[p]) >= 0) break; [a[i], a[p]] = [a[p], a[i]]; i = p; } }
    peek() { return this.a[0]; }
    pop() { const a = this.a, t = a[0], l = a.pop(); if (a.length) { a[0] = l; let i = 0; for (;;) { const e = 2 * i + 1, d = e + 1; let m = i; if (e < a.length && this.cmp(a[e], a[m]) < 0) m = e; if (d < a.length && this.cmp(a[d], a[m]) < 0) m = d; if (m === i) break; [a[i], a[m]] = [a[m], a[i]]; i = m; } } return t; }
  }

  // ---------------------------------------------------------------- montagem das tarefas
  // M = { cal, cobDias, etapas:[{id,nome,grupo,dias,sentido,margem,disc,dep,semEquipe}], disc:{id:{nome,pessoas}},
  //       torres:[{k,q,t,pav,fator,pavLib:[dia],fimMont,meta, excecao:[{disc,a,b,et,pav}]}] }
  function tarefas(M, E) {
    const T = [], porTorre = [];
    const sobe = M.etapas.filter(e => e.sentido === "sobe"), desce = M.etapas.filter(e => e.sentido === "desce"), torre = M.etapas.filter(e => e.sentido === "torre");
    const grupos = l => { const g = new Map(); for (const e of l) { if (!g.has(e.grupo)) g.set(e.grupo, []); g.get(e.grupo).push(e); } return [...g.entries()].sort((a, b) => a[0] - b[0]).map(x => x[1]); };
    const GS = grupos(sobe), GD = grupos(desce);
    M.torres.forEach((tw, ti) => {
      const reg = { tw, tasks: [] }; porTorre.push(reg);
      const prio0 = tw.meta ?? 1e7;
      if (tw.excecao) {
        for (const x of tw.excecao) {
          const t = { id: T.length, ti, disc: x.disc, et: x.et, pav: x.pav, dur: Math.max(0.01, E.X(x.b + 1) - E.X(x.a)), pin: E.X(x.a), preds: 0, succ: [], prio: [-1, ti, 0, 0], sem: !!x.sem };
          T.push(t); reg.tasks.push(t);
        }
        return;
      }
      const P = tw.pav, f = tw.fator || 1;
      const lib = k => tw.pavLib?.[Math.min(P, k) - 1];                         // dia em que o pavimento k (1..P) ficou montado
      const mk = (et, pav, dur, prio) => { const t = { id: T.length, ti, disc: et.disc, et: et.id, pav, dur: Math.max(0.05, dur), ready0: 0, preds: 0, succ: [], prio, sem: !!et.semEquipe }; T.push(t); reg.tasks.push(t); return t; };
      const link = (a, b) => { a.succ.push(b); b.preds++; };
      // sobe
      const sob = [];                                                            // sob[k][g] = tarefas
      for (let k = 1; k <= P; k++) {
        sob[k] = [];
        GS.forEach((g, gi) => {
          sob[k][gi] = g.map(et => {
            const t = mk(et, k, et.dias * f, [prio0, ti, k, gi]);
            const l = lib(k + (et.margem || 0)); t.ready0 = l != null ? E.X(l + 1) : 1e9;
            if (gi > 0) for (const p of sob[k][gi - 1]) link(p, t);
            return t;
          });
        });
      }
      // cobertura
      reg.cob = tw.fimMont != null ? tw.fimMont + (M.cobDias ?? 30) : null;
      const xc = reg.cob != null ? E.X(reg.cob + 1) : 1e9;
      // desce (de cima para baixo)
      const des = [];
      for (let k = P; k >= 1; k--) {
        des[k] = [];
        GD.forEach((g, gi) => {
          des[k][gi] = g.map(et => {
            const t = mk(et, k, et.dias * f, [prio0, ti, 1000 + (P - k), gi]); t.ready0 = xc;
            if (gi > 0) for (const p of des[k][gi - 1]) link(p, t);
            else if (GS.length) for (const p of sob[k][GS.length - 1]) link(p, t);
            return t;
          });
        });
      }
      // por torre (fachadas): depois da etapa "dep" em todos os pavimentos
      for (const et of torre) {
        const t = mk(et, 0, et.dias * (P / 15), [prio0, ti, 500, 0]); t.ready0 = 0;
        const depT = reg.tasks.filter(x => x.et === et.dep && x !== t);
        if (depT.length) depT.forEach(p => link(p, t)); else t.ready0 = xc;
      }
    });
    return { T, porTorre };
  }

  // ---------------------------------------------------------------- simulação com equipes limitadas por disciplina
  function simular(M, N) {
    const d0 = num(M.inicio), E = eixo(M.cal, d0 - 30, d0 + 3650 * 2);
    const { T, porTorre } = tarefas(M, E);
    const cmpP = (a, b) => { for (let i = 0; i < 4; i++) if (a.prio[i] !== b.prio[i]) return a.prio[i] - b.prio[i]; return a.id - b.id; };
    // fila de tarefas prontas por disciplina (por prioridade) e eventos no tempo
    const prontas = new Map(), livre = new Map();
    const fila = d => { if (!prontas.has(d)) prontas.set(d, new Heap(cmpP)); return prontas.get(d); };
    const equipes = d => { if (!livre.has(d)) { const n = Math.max(0, N[d] ?? 1); livre.set(d, new Heap((a, b) => a - b)); for (let i = 0; i < n; i++) livre.get(d).push(0); } return livre.get(d); };
    const ev = new Heap((a, b) => a.x - b.x || a.tipo - b.tipo);
    const predFim = new Float64Array(T.length);
    for (const t of T) {
      if (t.pin != null) { ev.push({ x: t.pin, tipo: 0, t }); continue; }
      if (t.preds === 0) ev.push({ x: Math.max(0, t.ready0), tipo: 0, t });
    }
    const fim = (t, x) => { t.fim = x; for (const s of t.succ) { predFim[s.id] = Math.max(predFim[s.id], x); if (--s.preds === 0) ev.push({ x: Math.max(predFim[s.id], s.ready0), tipo: 0, t: s }); } };
    const tocados = new Set(); let guarda = 0;
    while (ev.size && guarda++ < 5e6) {
      const x = ev.peek().x; if (x >= 1e8) break;
      while (ev.size && ev.peek().x <= x + 1e-9) {
        const e = ev.pop();
        if (e.tipo === 0) {                                     // tarefa pronta
          const t = e.t;
          if (t.pin != null) { t.ini = t.pin; ev.push({ x: t.pin + t.dur, tipo: 1, t }); continue; }   // exceção: data do Planning, ocupa equipe à parte
          if (t.sem) { t.ini = x; ev.push({ x: x + t.dur, tipo: 1, t }); continue; }
          t.pronta = x; fila(t.disc).push(t); tocados.add(t.disc);
        } else if (e.tipo === 1) { fim(e.t, e.x); }              // tarefa terminou (tipo 2 = só acordar as filas)
      }
      for (const d of tocados) {
        const q = prontas.get(d), L = equipes(d);
        while (q.size && L.size && L.peek() <= x + 1e-9) {
          const t = q.pop(); L.pop(); t.ini = x; const xf = x + t.dur; L.push(xf); ev.push({ x: xf, tipo: 1, t });
        }
        if (q.size && L.size && L.peek() > x + 1e-9) ev.push({ x: L.peek(), tipo: 2 });   // acorda quando uma equipe ficar livre
        if (!q.size) tocados.delete(d);
      }
      // tipo 2 só faz o laço passar pelo instante; as filas pendentes continuam em "tocados"
    }
    // ---- resultados
    const torres = porTorre.map(({ tw, tasks, cob }) => {
      const fins = tasks.map(t => t.fim).filter(v => v != null);
      const ok = fins.length === tasks.length;
      const fimX = fins.length ? Math.max(...fins) : null;
      const fx = (filt) => { const v = tasks.filter(filt).map(t => t.fim).filter(v => v != null); return v.length ? E.Dfim(Math.max(...v)) : null; };
      const sobeIds = new Set(M.etapas.filter(e => e.sentido === "sobe").map(e => e.id)), desceIds = new Set(M.etapas.filter(e => e.sentido === "desce").map(e => e.id));
      return { k: tw.k, q: tw.q, t: tw.t, pav: tw.pav, excecao: !!tw.excecao, cob: tw.excecao ? (tw.cob ?? null) : cob, fimCinza: fx(t => sobeIds.has(t.et)), fimAcab: fx(t => desceIds.has(t.et)), fim: ok && fimX != null ? E.Dfim(fimX) : null, incompleto: !ok, tasks };
    });
    const quadras = [...new Set(M.torres.map(t => t.q))].map(q => {
      const ts = torres.filter(t => t.q === q), meta = M.torres.find(t => t.q === q).meta;
      const mx = c => { const v = ts.map(t => t[c]).filter(v => v != null); return v.length && v.length === ts.length ? Math.max(...v) : null; };
      const fim = ts.some(t => t.fim == null) ? null : mx("fim");
      return { q, meta, cob: mx("cob"), fimCinza: mx("fimCinza"), fimAcab: mx("fimAcab"), fim, folga: meta != null && fim != null ? meta - fim : null, ok: meta == null || (fim != null && fim <= meta), excecao: ts.every(t => t.excecao) };
    });
    // uso diário por disciplina → máximo do mês
    const uso = {}, U = E.U;
    for (const t of T) {
      if (t.ini == null || t.fim == null || t.sem) continue;
      const a = Math.floor(t.ini + 1e-9), b = Math.max(a, Math.ceil(t.fim - 1e-9) - 1);
      const arr = (uso[t.disc] ??= new Map());
      for (let x = a; x <= b; x++) { const f = Math.min(x + 1, t.fim) - Math.max(x, t.ini); if (f > 0) arr.set(x, (arr.get(x) || 0) + f); }
    }
    const hist = {};
    for (const [d, arr] of Object.entries(uso)) {
      const m = {}; for (const [x, n] of arr) { const k = mes(U[Math.min(U.length - 1, x)]); m[k] = Math.max(m[k] || 0, Math.ceil(n - 1e-6)); }
      hist[d] = m;
    }
    const pico = {}; for (const [d, m] of Object.entries(hist)) { const v = Object.entries(m); if (!v.length) continue; const top = v.reduce((a, b) => b[1] > a[1] ? b : a); const ks = v.filter(x => x[1] > 0).map(x => x[0]).sort(); pico[d] = { n: top[1], mes: top[0], entra: ks[0], sai: ks.at(-1) }; }
    const atraso = quadras.reduce((s, q) => s + (q.meta == null || q.excecao ? 0 : q.fim == null ? 5000 : Math.max(0, q.fim - q.meta)), 0);
    return { torres, quadras, hist, pico, atraso, E, T, N };
  }

  // ---------------------------------------------------------------- busca reversa: equipes por disciplina
  function buscar(M, base = {}, opc = {}) {
    const discs = [...new Set(M.etapas.filter(e => !e.semEquipe).map(e => e.disc))];
    const teto = opc.teto ?? 40;
    const N = {}; for (const d of discs) N[d] = Math.max(1, base[d] ?? 1);
    let r = simular(M, N), it = 0;
    // espera de cada disciplina nas quadras atrasadas (dias úteis em fila sem equipe)
    const espera = rr => {
      const late = new Set(rr.quadras.filter(q => !q.ok && !q.excecao).map(q => q.q)), w = {};
      for (const tr of rr.torres) if (late.has(tr.q)) for (const t of tr.tasks) if (t.pronta != null && t.ini != null && !t.sem) w[t.disc] = (w[t.disc] || 0) + (t.ini - t.pronta);
      return w;
    };
    while (r.atraso > 0 && it++ < 120) {
      const w = espera(r); const cand = Object.entries(w).filter(([d]) => N[d] < teto).sort((a, b) => b[1] - a[1]);
      if (!cand.length || cand[0][1] < 0.5) break;
      // aumenta as disciplinas que mais esperam (até 3 de uma vez quando o atraso é grande)
      const n = r.atraso > 200 ? Math.min(3, cand.length) : 1;
      for (let i = 0; i < n; i++) N[cand[i][0]] = Math.min(teto, N[cand[i][0]] + (cand[i][1] > 300 ? 2 : 1));
      r = simular(M, N);
    }
    // enxuga: tira equipe de quem tem mais folga, enquanto as metas continuarem cumpridas
    if (r.atraso === 0 && opc.enxugar !== false) {
      const pess = d => M.disc[d]?.pessoas || 1;
      for (const d of [...discs].sort((a, b) => pess(b) * N[b] - pess(a) * N[a])) {
        while (N[d] > 1) { const o = Object.assign({}, N, { [d]: N[d] - 1 }); const rr = simular(M, o); if (rr.atraso > 0) break; Object.assign(N, o); r = rr; }
      }
    }
    return { N, r, cumpre: r.atraso === 0, iter: it };
  }

  // ---------------------------------------------------------------- utilitários de montagem
  // modelo de etapas a partir de uma alternativa do simulador do Planning (ex.: C10 da Quadra C)
  function modeloDeAlt(alt, origem) {
    const eq = Object.fromEntries((alt.equipes || []).map(e => [e.id, e]));
    const etapas = alt.etapas.filter(e => !/^(Fundação|Estrutura)$/i.test(e.macro || "")).map(e => ({
      id: e.id, nome: e.nome, macro: e.macro || "", grupo: e.grupo ?? 0, dias: e.dias, disc: e.equipe,
      sentido: e.regra?.tipo === "torre" || e.unidade === "torre" ? "torre" : e.aposCobertura ? "desce" : "sobe",
      margem: (e.grupo === 1 && !e.aposCobertura) ? 2 : 0, dep: e.dep || null,
      semEquipe: !(eq[e.equipe]?.formacao || []).some(f => f.qtd > 0),
    }));
    // grupo das fachadas e etapas sem grupo: ordem própria
    etapas.forEach((e, i) => { if (!e.grupo) e.grupo = 100 + i; });
    const disc = {};
    for (const e of etapas) { const q = eq[e.disc]; if (q && !disc[e.disc]) disc[e.disc] = { nome: q.nome, pessoas: (q.formacao || []).reduce((s, f) => s + (f.qtd || 0), 0) }; }
    return { origem, etapas, disc };
  }
  // torres de entrada a partir do resultado do estudo de fundação e estrutura (reverso-motor)
  function torresDoReverso(estRev, rRev, metas, fatores = {}, base = 8) {
    return estRev.ordem.filter(k => rRev.T[k]).map(k => {
      const d = rRev.T[k];
      const chave = d.tip + " · " + d.appav + " aptos/pav", fat = fatores[chave] ?? (d.appav / base);
      return { k, q: d.q, t: d.t, pav: d.pav, tip: d.tip, chave, appav: d.appav, fator: fat, pavLib: d.pavDias?.length === d.pav ? d.pavDias : null, fimMont: d.sf ?? null, meta: num(metas?.[d.q]) };
    });
  }

  const API = { num, iso, mes, eixo, tarefas, simular, buscar, modeloDeAlt, torresDoReverso };
  if (typeof module !== "undefined" && module.exports) module.exports = API; else raiz.Etapas = API;
})(typeof window !== "undefined" ? window : globalThis);
