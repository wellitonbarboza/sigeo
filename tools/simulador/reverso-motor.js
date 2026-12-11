// Planning Lab — Planejamento reverso (fundação e estrutura por quadra)
// Motor diário: infra/canteiro → fundação (bate-estaca ou hélice) → radier → montagem com grua, puxada pela fábrica.
// Busca reversa: parte das metas de término por quadra e aumenta os recursos "livres" (até o teto) até cumprir.
(function (raiz) {
  "use strict";
  const DIA = 864e5;
  const num = s => s ? Math.round(Date.parse(s + "T00:00:00Z") / DIA) : null;
  const iso = n => n == null ? null : new Date(n * DIA).toISOString().slice(0, 10);
  const semana = n => n - ((new Date(n * DIA).getUTCDay() + 6) % 7);          // segunda-feira da semana
  const mes = n => iso(n).slice(0, 7);
  // arredondamento igual ao Python (meio para o par)
  function rnd(x) { const f = Math.floor(x), r = x - f; if (Math.abs(r - 0.5) < 1e-12) return f % 2 === 0 ? f : f + 1; return Math.round(x); }

  // ---------------------------------------------------------------- calendário
  function calendario(est) {
    const fer = new Set((est.cal?.feriados || []).map(num)), chuva = new Set((est.cal?.chuva || []).map(num));
    for (const [a, b] of est.cal?.ferias || []) for (let d = num(a); d <= num(b); d++) fer.add(d);
    const ini = num(est.inicio) - 800, N = 5200;
    const fab = new Uint8Array(N), obra = new Uint8Array(N);
    for (let i = 0; i < N; i++) {
      const d = ini + i, w = new Date(d * DIA).getUTCDay();
      fab[i] = w >= 1 && w <= 5 && !fer.has(d) ? 1 : 0;
      obra[i] = fab[i] && !chuva.has(d) ? 1 : 0;
    }
    const C = {
      ini, N,
      fab: d => d - ini >= 0 && d - ini < N ? fab[d - ini] === 1 : false,
      obra: d => d - ini >= 0 && d - ini < N ? obra[d - ini] === 1 : false,
    };
    C.add = (d, n, f = C.obra) => { let g = 0; while (!f(d) && g++ < 4000) d++; let c = 1; while (c < n) { d++; if (f(d)) c++; } return d; };
    C.next = (d, f = C.obra) => { d++; let g = 0; while (!f(d) && g++ < 4000) d++; return d; };
    C.entre = (a, b, f = C.obra) => { let n = 0; for (let d = a; d <= b; d++) if (f(d)) n++; return n; };
    return C;
  }

  // ---------------------------------------------------------------- parâmetros (recursos do estudo + ajustes da busca)
  function params(est, ov = {}) {
    const R = est.recursos;
    const p = {
      infraN: R.infra.n, bateExtra: 0, perfN: R.perf.usar ? R.perf.n : 0, estRate: R.estacas.rate, radN: R.radier.n,
      g15: R.g15.n, g20: R.g20.n, ph: R.fabrica.ph, pavSem: R.montagem.pavSem, jPlano: est.jPlano !== false,
      // fatores de rendimento (sensibilidade): 1 = como cadastrado
      fBate: 1, fInfra: 1, fRadier: 1, fMont: 1, fFab: 1,
    };
    return Object.assign(p, ov);
  }

  function fabricaDia(est, p, C) {
    const F = est.recursos.fabrica, ini = F.inicioPlano;
    const hist = m => (F.hist?.[m] ?? (m > Object.keys(F.hist || {}).sort().pop() ? F.histDepois : F.hist?.[Object.keys(F.hist).sort()[0]] ?? 0)) / 20;
    return d => {
      const m = mes(d);
      if (F.usarDT || m < ini) return hist(m) * p.fFab;
      const t = F.turnos?.[m] ?? F.turnoPadrao;
      const ph = F.phMes?.[m] ?? p.ph;
      return ph * F.hTurno * F.ef * t / F.apPallet * p.fFab;          // apartamentos por dia útil da fábrica
    };
  }

  // ---------------------------------------------------------------- simulação
  function simular(est, ov = {}, C = calendario(est)) {
    const p = params(est, ov), R = est.recursos;
    const Q = Object.fromEntries(est.quadras.map(q => [q.q, q]));
    const start = num(est.inicio), ini0 = num(est.inicioFund || "2027-01-07");
    const T = {}, uso = { infra: [], bate: [], perf: [], radier: [], grua: [] };
    // ---- infra interna + canteiro: libera a fundação da quadra
    const nI = Math.max(1, p.infraN | 0), duI = Math.max(1, rnd(R.infra.du / p.fInfra));
    const eqi = [num(R.infra.livre1)].concat(Array(nI - 1).fill(num(R.infra.livreN)));
    const INF = {};
    for (const q of est.quadras) {
      if (q.infraFeita) continue;
      let j = 0; for (let i = 1; i < nI; i++) if (eqi[i] < eqi[j]) j = i;
      const a = eqi[j], b = C.add(a, duI); eqi[j] = C.next(b); INF[q.q] = [a, b, j + 1];
      uso.infra.push({ un: j + 1, a, b, q: q.q, extra: j + 1 > R.infra.n });
    }
    // ---- fundação
    const rigs = R.bate.lista.map((r, i) => ({ fr: num(r.livre), fat: est.mBase / (r.m * (r.ef || 1) * p.fBate), nome: r.nome, guindaste: !!r.guindaste, m: r.m, extra: false }));
    for (let i = 0; i < p.bateExtra; i++) { const n = R.bate.novo; rigs.push({ fr: num(n.livre), fat: est.mBase / (n.m * (n.ef || 1) * p.fBate), nome: n.nome + " " + (i + 1) + " (novo)", guindaste: !!n.guindaste, m: n.m, extra: true }); }
    const nP = Math.max(0, p.perfN | 0), perf = Array(nP).fill(num(R.perf.livre));
    const nR = Math.max(1, p.radN | 0), rad = Array(nR).fill(num(R.radier.livre));
    const duR = Math.max(1, rnd(R.radier.du / p.fRadier)), cicR = Math.max(1, rnd(R.radier.ciclo / p.fRadier));
    let last = ini0, nEst = 0;
    for (const k of est.ordem) {
      const [q, t] = k.split("|"), Qd = Q[q];
      const ov = Qd.torresCfg?.[t] || {};                                          // torre com dado diferente da quadra
      const pav = ov.pav || Qd.pav, appav = ov.appav || Qd.appav, ap = ov.pav || ov.appav ? pav * appav : Qd.ap;
      const d = { k, q, t, ap, pav, appav, tip: ov.tip || Qd.tip, g20: pav > 15, done: 0, logw: {}, pavDias: [] };
      const fx = est.fixos?.[k];
      if (fx && !(fx.planoJ && !p.jPlano)) {
        for (const c of ["ei", "ef", "ri", "rf", "lib", "si", "sf"]) d[c] = num(fx[c]);
        d.res_e = d.res_r = fx.origem || "fixo"; d.fixoFund = true;
        if (fx.montagem) { d.fixo = true; d.grua = fx.grua; }
        T[k] = d; continue;
      }
      const libq = INF[q] ? INF[q][1] : ini0;
      let s, f;
      if (nP > 0 && Qd.helice) {
        let j = 0; for (let i = 1; i < nP; i++) if (perf[i] < perf[j]) j = i;
        s = Math.max(perf[j], last, C.next(libq)); f = C.add(s, Math.max(1, rnd(Qd.helice / p.fBate))); perf[j] = C.next(f);
        d.res_e = "Perfuratriz " + (j + 1); d.helice = true;
        uso.perf.push({ un: j + 1, a: s, b: f, q, extra: j + 1 > (R.perf.usar ? R.perf.n : 0) });
      } else {
        const e0 = Math.max(C.next(libq), p.estRate ? ini0 + rnd(30.4 * (nEst + 1) / p.estRate) : ini0);
        let best = null;
        rigs.forEach((r, i) => {
          let s_ = Math.max(r.fr, e0); let g = 0; while (!C.obra(s_) && g++ < 4000) s_++;
          const f_ = C.add(s_, Math.max(1, rnd((Qd.crav ?? 30) * r.fat)));
          if (!best || f_ < best[2]) best = [i, s_, f_];
        });
        const [j, s_, f_] = best; s = s_; f = f_; rigs[j].fr = C.next(f); nEst++;
        d.res_e = "Bate-estaca " + rigs[j].nome; d.metros = (Qd.crav ?? 30) * est.mBase; d.rig = j;
        uso.bate.push({ un: rigs[j].nome, a: s, b: f, q, extra: rigs[j].extra, guindaste: rigs[j].guindaste, metros: d.metros, m: rigs[j].m });
      }
      d.ei = s; d.ef = f; last = Math.max(last, s);
      let j = 0; for (let i = 1; i < nR; i++) if (rad[i] < rad[j]) j = i;
      const s2 = Math.max(rad[j], C.next(f)); rad[j] = C.add(s2, cicR); d.ri = s2; d.rf = C.add(s2, duR); d.res_r = "Equipe de radier " + (j + 1);
      uso.radier.push({ un: j + 1, a: s2, b: rad[j], q, extra: j + 1 > R.radier.n });
      d.lib = C.add(C.next(d.rf), R.gap);
      T[k] = d;
    }
    // ---- montagem com grua, puxada pela fábrica
    const total = Object.values(T).reduce((a, d) => a + (d.fixo ? 0 : d.ap), 0);
    const nomes = (pool, n, pref) => pool.nomes.slice(0, n).concat(Array.from({ length: Math.max(0, n - pool.nomes.length) }, (_, i) => pref + (i + 1)));
    const n15 = nomes(R.g15, p.g15, "GA-nova"), n20 = nomes(R.g20, p.g20, "GV-nova");
    const extra15 = new Set(n15.slice(R.g15.n)), extra20 = new Set(n20.slice(R.g20.n));
    const gr = {}; for (const n of [...n15, ...n20]) gr[n] = start;
    const fixosM = Object.values(T).filter(d => d.fixo);
    for (const d of fixosM) if (d.grua) gr[d.grua] = C.next(d.sf) + Math.floor(R.desmob * 7 / 5);
    // gruas ainda presas em outra frente (ex.: Quadra C, cobertura da Torre A): só ficam livres após o fim + desmontagem
    const presas = (R.gruasOcupadas || []).filter(o => o.grua && o.ate && gr[o.grua] != null);
    for (const o of presas) gr[o.grua] = Math.max(gr[o.grua], C.next(num(o.ate)) + Math.floor(R.desmob * 7 / 5));
    const fab = fabricaDia(est, p, C);
    const ritmo = d => R.montagem.modo === "aptosMes" ? R.montagem.aptosMes / 19.3 * (Q[d.q].fatDT || 1) * p.fMont : d.appav * p.pavSem * p.fMont / 5;
    let stock = 0, prod = 0, d0 = start; const ativos = [], fila = est.ordem.filter(k => !T[k].fixo);
    const W = new Map(); let picoG = 0, picoS = 0;
    const lim = num("2034-12-31");
    while ((fila.length || ativos.length) && d0 <= lim) {
      const cap = C.fab(d0) ? fab(d0) : 0, pr = Math.min(cap, Math.max(0, total - prod)); stock += pr; prod += pr;
      let used = 0;
      if (C.obra(d0)) {
        for (const k of fila.slice()) {
          const d = T[k]; if (d.lib > d0) continue;
          const pools = d.g20 ? [n20] : [n15, n20]; let got = null;
          for (const pl of pools) { for (const n of pl) if (gr[n] <= d0) { got = n; break; } if (got) break; }
          if (!got) continue;
          gr[got] = 1e9; d.grua = got; d.si = d0; d.gruaExtra = extra15.has(got) || extra20.has(got); ativos.push(k); fila.splice(fila.indexOf(k), 1);
        }
        for (const k of ativos) {
          const d = T[k], x = Math.min(ritmo(d), d.ap - d.done, stock);
          d.done += x; stock -= x; used += x; d.logw[semana(d0)] = d.done;
          while (d.pavDias.length < d.pav && d.done >= (d.pavDias.length + 1) * (d.ap / d.pav) - 1e-6) d.pavDias.push(d0);
        }
        for (const k of ativos.slice()) {
          const d = T[k];
          if (d.done >= d.ap - 1e-6) { d.sf = d0; ativos.splice(ativos.indexOf(k), 1); gr[d.grua] = C.add(C.next(d0), R.desmob); uso.grua.push({ un: d.grua, a: d.si, b: gr[d.grua], q: d.q, t: d.t, extra: d.gruaExtra, g20: n20.includes(d.grua) }); }
        }
      }
      const ng = ativos.length + fixosM.filter(d => d.si <= d0 && d0 <= d.sf).length + presas.filter(o => d0 <= num(o.ate)).length;
      picoG = Math.max(picoG, ng); picoS = Math.max(picoS, stock);
      const w = semana(d0); let y = W.get(w); if (!y) { y = { w, cap: 0, prod: 0, mont: 0, stock: 0, gruas: 0 }; W.set(w, y); }
      y.cap += cap; y.prod += pr; y.mont += used; y.stock = stock; y.gruas = Math.max(y.gruas, ng);
      d0++;
    }
    const sem = [...W.values()];
    for (const y of sem) {
      const e = y.w + 4, ativo = (a, b) => a != null && b != null && a <= e && b >= y.w;
      y.be = new Set(uso.bate.filter(u => ativo(u.a, u.b)).map(u => u.un)).size + Object.values(T).filter(d => d.fixoFund && ativo(d.ei, d.ef)).length;
      y.perf = new Set(uso.perf.filter(u => ativo(u.a, u.b)).map(u => u.un)).size;
      y.rad = Object.values(T).filter(d => ativo(d.ri, d.rf)).length;
      y.infra = uso.infra.filter(u => ativo(u.a, u.b)).length;
    }
    // ---- marcos por quadra
    const quadras = est.quadras.map(q => {
      const ts = est.ordem.filter(k => k.startsWith(q.q + "|")).map(k => T[k]);
      const mn = c => { const v = ts.map(d => d[c]).filter(x => x != null); return v.length ? Math.min(...v) : null; };
      const mx = c => { const v = ts.map(d => d[c]).filter(x => x != null); return v.length ? Math.max(...v) : null; };
      const meta = num(q.meta), fim = mx("sf");
      return { q: q.q, nome: q.nome, infra: INF[q.q] || null, ei: mn("ei"), ef: mx("ef"), si: mn("si"), sf: fim, meta, folga: meta != null && fim != null ? meta - fim : null, ok: meta == null || (fim != null && fim <= meta) };
    });
    // montagem fixa (em execução): pavimentos distribuídos por igual nos dias úteis entre início e fim
    for (const d of fixosM) {
      if (d.si == null || d.sf == null) continue;
      const dias = []; for (let x = d.si; x <= d.sf; x++) if (C.obra(x)) dias.push(x);
      d.pavDias = Array.from({ length: d.pav }, (_, i) => dias[Math.min(dias.length - 1, Math.ceil((i + 1) * dias.length / d.pav) - 1)] ?? d.sf);
    }
    const fins = Object.values(T).map(d => d.sf).filter(x => x != null);
    const fim = fins.length ? Math.max(...fins) : null;
    const incompleto = Object.values(T).some(d => d.sf == null);
    return { p, T, uso, sem, quadras, INF, fim, picoG, picoS, incompleto, total, rigs, n15, n20, C };
  }

  // atraso total em relação às metas (dias corridos); quadra sem término conta como muito atrasada
  function atraso(est, r) {
    const metaG = num(est.metaGeral);
    let a = 0;
    for (const q of r.quadras) {
      const m = q.meta ?? metaG; if (m == null) continue;
      a += q.sf == null ? 2000 : Math.max(0, q.sf - m);
    }
    return a;
  }

  // ---------------------------------------------------------------- busca reversa
  // variáveis livres: nome no params, passo, valor atual (piso) e teto
  function variaveis(est) {
    const R = est.recursos, v = [];
    const add = (k, rot, rec, atual, teto, passo = 1, custo) => { if (rec.modo === "livre") v.push({ k, rot, atual, teto: Math.max(atual, +teto || atual), passo, custo }); };
    add("infraN", "Equipes de infra e canteiro", R.infra, R.infra.n, R.infra.teto);
    add("bateExtra", "Bate-estacas a contratar (" + R.bate.novo.nome + ")", R.bate, 0, Math.max(0, (R.bate.teto || 0) - R.bate.lista.length));
    if (R.perf.usar) add("perfN", "Perfuratrizes hélice", R.perf, R.perf.n, R.perf.teto);
    add("estRate", "Fábrica de estacas (torres/mês)", R.estacas, R.estacas.rate, R.estacas.teto);
    add("radN", "Equipes de radier", R.radier, R.radier.n, R.radier.teto);
    add("g15", "Gruas de 15 pavimentos", R.g15, R.g15.n, R.g15.teto);
    add("g20", "Gruas de 20 pavimentos", R.g20, R.g20.n, R.g20.teto);
    add("ph", "Fábrica (pallets por hora)", R.fabrica, R.fabrica.ph, R.fabrica.teto, R.fabrica.passo || 0.5);
    return v;
  }
  // peso de cada passo conforme a prioridade escolhida (R$/mês aproximado; sem preço usa um valor médio)
  function pesos(est) {
    const c = est.custos || {}, v = k => c[k]?.v;
    const medio = 150000;
    const P = {
      infraN: v("infra") ?? medio, bateExtra: (v("petryMob") ?? 45000) / 6 + 60000, perfN: v("perf") ?? medio, estRate: v("estacas") ?? medio,
      radN: v("radier") ?? 120000, g15: (v("grua") ?? 34947) + (v("gruaMan") ?? 3064) + (v("montagem") ?? 214300),
      g20: (v("grua") ?? 34947) + (v("gruaMan") ?? 3064) + (v("montagem") ?? 214300), ph: (v("fabrica") ?? 90000),
    };
    if (est.prioridade === "recursos") for (const k in P) P[k] = 1;
    if (est.prioridade === "gruas") { for (const k in P) P[k] = 1; P.g15 = P.g20 = 20; }
    return P;
  }
  function buscar(est, base = {}) {
    const C = calendario(est), vars = variaveis(est), W = pesos(est);
    const cur = Object.assign({}, base); for (const v of vars) cur[v.k] = v.atual;
    let r = simular(est, cur, C), a = atraso(est, r), passos = 0;
    const soma = rr => rr.quadras.reduce((s, q) => s + (q.sf ?? 99999), 0);
    while (a > 0 && passos < 60) {
      let best = null;
      for (const v of vars) {
        if (cur[v.k] + v.passo > v.teto + 1e-9) continue;
        const o = Object.assign({}, cur, { [v.k]: +(cur[v.k] + v.passo).toFixed(2) });
        const rr = simular(est, o, C), aa = atraso(est, rr);
        const ganho = (a - aa) * 1000 + (soma(r) - soma(rr)) * 0.01;
        const sc = ganho / W[v.k];
        if (ganho > 0 && (!best || sc > best.sc)) best = { v, o, rr, aa, sc };
      }
      if (!best) break;
      Object.assign(cur, best.o); r = best.rr; a = best.aa; passos++;
    }
    // enxugar: tira o que sobrou sem perder a meta (do mais caro para o mais barato)
    if (a === 0) for (const v of [...vars].sort((x, y) => W[y.k] - W[x.k])) {
      while (cur[v.k] - v.passo >= v.atual - 1e-9) {
        const o = Object.assign({}, cur, { [v.k]: +(cur[v.k] - v.passo).toFixed(2) });
        const rr = simular(est, o, C); if (atraso(est, rr) > 0) break;
        Object.assign(cur, o); r = rr;
      }
    }
    return { ov: cur, r, atraso: atraso(est, r), vars, cumpre: atraso(est, r) === 0 };
  }

  // gargalo: o recurso que, com um passo a mais, mais antecipa o término
  function gargalo(est, ov, r0) {
    const C = r0.C, vars = [
      ["infraN", "Equipe de infra e canteiro", 1], ["bateExtra", "Bate-estaca", 1], ["radN", "Equipe de radier", 1], ["g15", "Grua 15 pav", 1],
      ["g20", "Grua 20 pav", 1], ["ph", "Fábrica", 0.5], ["estRate", "Fábrica de estacas", 1]];
    let best = null;
    for (const [k, rot, ps] of vars) {
      const rr = simular(est, Object.assign({}, ov, { [k]: (ov[k] ?? params(est)[k]) + ps }), C);
      const g = (r0.fim ?? 0) - (rr.fim ?? 0);
      if (g > 0 && (!best || g > best.g)) best = { k, rot, g };
    }
    return best;
  }
  function sensibilidade(est, ov, r0) {
    const C = r0.C, out = [];
    for (const [k, rot] of [["fMont", "Montagem (pavimentos por semana)"], ["fFab", "Fábrica (pallets por hora)"], ["fBate", "Bate-estacas e hélice (m/dia)"], ["fInfra", "Equipes de infra e canteiro"], ["fRadier", "Equipes de radier"]]) {
      const rr = simular(est, Object.assign({}, ov, { [k]: 0.9 }), C);
      out.push({ k, rot, dias: rr.fim != null && r0.fim != null ? rr.fim - r0.fim : null, metas: rr.quadras.filter(q => !q.ok).length });
    }
    return out;
  }

  // ---------------------------------------------------------------- custos do cenário (fase 2)
  // Mesmo critério do estudo R13: custo ADICIONAL ao parque existente (gruas, equipes e máquinas) + custo fixo das quadras.
  function custos(est, r) {
    const c = est.custos || {}, v = k => c[k]?.v ?? null, R = est.recursos;
    const parque = c.parque?.v ?? (R.g15.n + R.g20.n);              // gruas e equipes de montagem que já existem
    const L = [];
    const item = (grupo, rot, qtd, un, unit, mesesDe, indireto) => { if (!(qtd > 0)) return; L.push({ grupo, rot, qtd, un, unit, total: unit == null ? null : qtd * unit, mesesDe, indireto: !!indireto }); };
    const meses = (a, b) => Math.max(0, (b - a) / 30.44);
    // gruas acima do parque
    const excesso = r.sem.map(y => [y.w, y.w + 6, Math.max(0, y.gruas - parque)]).filter(x => x[2] > 0);
    const gm = excesso.reduce((s, x) => s + x[2] * 7 / 30.44, 0);
    const gExtra = Math.max(0, r.p.g15 + r.p.g20 - parque);
    item("Gruas e montagem", "Gruas extras — instalação e desmobilização", gExtra, "grua", v("gruaInst"), excesso.slice(0, 1).map(x => [x[0], x[0], 1]));
    item("Gruas e montagem", "Gruas extras — locação e manutenção (acima de " + parque + ")", +gm.toFixed(1), "grua·mês", v("grua"), excesso);
    item("Gruas e montagem", "Equipes de montagem novas — mobilização", Math.max(0, r.picoG - parque), "equipe", v("montagemMob"), excesso.slice(0, 1).map(x => [x[0], x[0], 1]));
    // fundação
    const alto = r.uso.bate.filter(u => u.m > est.mBase);
    const nAlto = new Set(alto.map(u => u.un)).size;
    item("Fundação", "Bate-estaca de alto rendimento — mobilização", nAlto, "máquina", v("bateMob"), alto.length ? [[alto[0].a, alto[0].a, 1]] : []);
    item("Fundação", "Bate-estaca de alto rendimento — diferença por metro", Math.round(alto.reduce((s, u) => s + u.metros, 0)), "m", v("bateM"), alto.map(u => [u.a, u.b, u.metros]));
    const gu = r.uso.bate.filter(u => u.guindaste);
    item("Fundação", "Guindaste de apoio à cravação", +gu.reduce((s, u) => s + meses(u.a, u.b), 0).toFixed(1), "mês", v("guindaste"), gu.map(u => [u.a, u.b, 1]));
    item("Fundação", "Guindaste — mobilização por quadra", new Set(gu.map(u => u.q)).size, "quadra", v("guindasteQ"), gu.map(u => [u.a, u.a, 1]));
    if (r.uso.perf.length) item("Fundação", "Hélice contínua — custo direto adicional (" + [...new Set(r.uso.perf.map(u => u.q))].join(" e ") + ")", 1, "global", v("helice"), r.uso.perf.map(u => [u.a, u.b, 1]));
    // equipes extras
    const ix = r.uso.infra.filter(u => u.un > (c.infraExist?.v ?? R.infra.n));
    item("Infra e radier", "Equipes extras de infra e canteiro", +ix.reduce((s, u) => s + meses(u.a, u.b), 0).toFixed(1), "equipe·mês", v("infra"), ix.map(u => [u.a, u.b, 1]));
    item("Infra e radier", "Equipes extras de radier — mobilização", Math.max(0, r.p.radN - (c.radierExist?.v ?? R.radier.n)), "equipe", v("radier"), []);
    // fábrica
    const F = R.fabrica;
    if (!F.usarDT) {
      const m4 = r.sem.filter(y => y.prod > 0 && (F.turnos?.[mes(y.w)] ?? F.turnoPadrao) >= 4).length * 7 / 30.44;
      item("Fábrica", "Turnos adicionais (4 × 6 h)", +m4.toFixed(1), "mês", v("turnos"), []);
      if (r.p.ph > (c.phInstalado?.v ?? 6) + 1e-9) item("Fábrica", "Investimento para " + String(r.p.ph).replace(".", ",") + " pallets/h", 1, "global", v("fabrica"), []);
    }
    item("Fábrica", "Racks de estoque (pico " + Math.round(r.picoS) + " aptos)", Math.max(0, Math.ceil(r.picoS / (est.aptosPorRack || 8)) - (c.racksExist?.v ?? 0)), "rack", v("racks"), []);
    // custo fixo das quadras em estrutura: do início da montagem (ou da data de corte) ao fim da montagem, como no R13
    const corte = num(est.custoDesde || "2026-12-01");
    const ind = r.quadras.map(q => ({ q: q.q, a: q.si != null ? Math.max(q.si, corte) : null, b: q.sf }));
    ind.forEach(x => x.m = x.a != null && x.b != null ? meses(x.a, x.b) : 0);
    item("Custo fixo", "Custo fixo das quadras em estrutura", +ind.reduce((s, x) => s + x.m, 0).toFixed(1), "quadra·mês", v("indireto"), ind.filter(x => x.m > 0).map(x => [x.a, x.b, 1]), true);
    const adic = L.filter(x => !x.indireto).reduce((s, x) => s + (x.total || 0), 0), fixo = L.filter(x => x.indireto).reduce((s, x) => s + (x.total || 0), 0);
    const acotar = L.filter(x => x.unit == null);
    const desemb = {};
    for (const x of L) {
      if (!x.total || !x.mesesDe?.length) continue;
      const pt = x.mesesDe.reduce((s, [a, b, w]) => s + (b - a + 1) * w, 0) || 1;
      for (const [a, b, w] of x.mesesDe) for (let d = a; d <= b; d++) { const m = mes(d); desemb[m] = (desemb[m] || 0) + x.total * w / pt; }
    }
    return { itens: L, adicional: adic, fixo, total: adic + fixo, acotar, desemb, indPorQuadra: ind };
  }

  const API = { num, iso, semana, mes, calendario, params, simular, atraso, buscar, variaveis, gargalo, sensibilidade, custos, rnd };
  if (typeof module !== "undefined" && module.exports) module.exports = API; else raiz.Reverso = API;
})(typeof window !== "undefined" ? window : globalThis);
