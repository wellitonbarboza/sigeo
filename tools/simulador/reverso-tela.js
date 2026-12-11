// Planning Lab — tela do Planejamento reverso (estudo tipo "reverso").
// Usa o motor de reverso-motor.js (window.Reverso) e os utilitários do index.html ($, el, fmt, copia, lista, gravar…).
"use strict";
const Rv = window.Reverso;
const RVC = { I: "#999933", E: "#E69F00", H: "#D55E00", R: "#0072B2", M: "#009E73", F: "#CC79A7" };
let RV = null;                                   // resultado em tela (não salvo)
const rvUI = { aba: "metas", busca: "", timer: null, sens: null, refCache: new Map() };
const fdn = n => n == null ? "—" : fmt(new Date(n * 864e5));
const fdi = s => s ? fmt(new Date(s + "T00:00:00Z")) : "—";
const mesAno = n => n == null ? "—" : new Date(n * 864e5).toLocaleDateString("pt-BR", { month: "2-digit", year: "2-digit", timeZone: "UTC" });
const brl = v => v == null ? "a cotar" : (v < 0 ? "−" : "") + "R$ " + (Math.abs(v) >= 1e6 ? nf(Math.abs(v) / 1e6, 2) + " mi" : nf(Math.abs(v), 0));
const escXml = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const pill = (txt, tipo) => el("span", { class: "rv-pill rv-" + tipo }, txt);
const ordemDeQuadras = e => e.quadras.flatMap(q => q.torres.map(t => q.q + "|" + t));

// ---------------------------------------------------------------- modo e abertura
function modoReverso(on) {
  $("#reverso").hidden = !on;
  if (on) { $("#etapasT") && ($("#etapasT").hidden = true); $("#plano").hidden = true; document.querySelector(".wrap > .grid").hidden = true; $("#alts").hidden = true; document.querySelector(".top > p").hidden = true; $("#tituloModo").textContent = "· planejamento reverso"; }
}
function abrirReverso(e) {
  estudo = e; e.ordem = ordemDeQuadras(e);
  modoReverso(true); recalcReverso(false); renderEstudos();
  lsSet("simulador:ultimo", e.id);
}
function mudouRv() { clearTimeout(rvUI.timer); rvUI.timer = setTimeout(() => recalcReverso(true), 250); }

// ---------------------------------------------------------------- cenário de referência do Planning
// Itens de um estudo do Planning (simulador: torre × etapa; plano: atividades da EAP) com início, fim e ritmo.
function itensDaReferencia(x, alt) {
  const chave = x.id + "|" + alt + "|" + (x.alterado || "");
  if (rvUI.refCache.has(chave)) return rvUI.refCache.get(chave);
  let out = { opcoes: [], itens: [], fer: [] };
  try {
    if (x.tipo === "plano") {
      const P = copia(x), V = versoesDe(P);
      out.opcoes = V.map((v, i) => ({ v: i, rot: v.nome || "Versão " + i }));
      const Vx = V[Math.min(alt, V.length - 1)] || V[0], T = vistaDaVersao(P, Vx), pilha = [];
      T.forEach(o => {
        while (pilha.length && pilha[pilha.length - 1].lv >= o.lv) pilha.pop();
        pilha.push(o);
        if (o.lv >= 2 && o.lv <= 5 && o.i && o.f && !o.m) out.itens.push({ k: "u" + o.u, rot: pilha.filter(z => z.lv >= 2).map(z => z.n).join(" › "), ini: o.i, fim: o.f });
      });
      out.fer = P.feriados || [];
    } else if (Array.isArray(x.alts)) {
      out.opcoes = x.alts.map((a, i) => ({ v: i, rot: a.nome || "Alternativa " + i }));
      const s = x.alts[Math.min(alt, x.alts.length - 1)] || x.alts[0], r = calcular(s);
      s.torres.forEach((t, ti) => s.etapas.forEach((et, ei) => {
        const a = r.iniPav[ti]?.[ei], b = r.fimPav[ti]?.[ei]; if (!a || !b) return;
        const ini = Math.min(...a), fim = Math.max(...b); if (!isFinite(ini) || !isFinite(fim)) return;
        const dias = et.diasT?.[t.id] ?? et.dias, qtd = Math.max(1, et.qtd | 0);
        const pavSem = et.unidade === "pav" && dias > 0 ? 5 * qtd / dias : et.unidade === "apto" && dias > 0 ? 5 * qtd / (dias * Math.max(1, t.aptos | 0)) : null;
        out.itens.push({ k: t.id + "|" + et.id, rot: t.nome + " › " + (et.macro ? et.macro + " › " : "") + et.nome, ini: iso(r.data(ini)), fim: iso(r.dataFim(fim)), pavSem, sab: !!s.sabado });
      }));
      out.fer = s.feriados || FERIADOS_PADRAO;
    }
  } catch (err) { out.erro = err.message; }
  rvUI.refCache.set(chave, out);
  return out;
}
// Estudo efetivo para o cálculo: aplica o cenário de referência (datas, calendário e ritmo) sem alterar o salvo.
function referencia(e) {
  const ef = copia(e); ef.ordem = ordemDeQuadras(ef);
  const ref = e.ref || {};
  if (!ref.estudo) return { ef, info: null };
  const x = lista.find(l => l.est.id === ref.estudo)?.est;
  if (!x) return { ef, info: { erro: "o estudo de referência não está mais na lista" } };
  const R = itensDaReferencia(x, ref.alt | 0), it = R.itens.find(i => i.k === ref.item);
  const info = { estudo: x.nome, opcao: R.opcoes[ref.alt | 0]?.rot, item: it, aplicado: [] };
  if (ref.usarCal && R.fer?.length) { const s = new Set(ef.cal.feriados); R.fer.forEach(d => s.add(d)); ef.cal.feriados = [...s].sort(); info.aplicado.push("feriados do cenário (" + R.fer.length + ")"); }
  if (ref.usarRitmo && it?.pavSem) { ef.recursos.montagem.modo = "pav"; ef.recursos.montagem.pavSem = +it.pavSem.toFixed(3); info.aplicado.push("ritmo de " + nf(it.pavSem, 2) + " pav/semana"); }
  if (R.erro) info.erro = R.erro;
  return { ef, info };
}
const rotK = (e, k) => { const [q, t] = k.split("|"); return "Torre " + t + " da " + (e.quadras.find(x => x.q === q)?.nome || "Quadra " + q); };

// ---------------------------------------------------------------- cálculo
function simCenarioDe(e, c) {
  const { ef } = referencia(e);
  ef.recursos = copia(c.recursos); if (c.jPlano != null) ef.jPlano = c.jPlano;
  if (c.metas) ef.quadras.forEach(q => q.meta = c.metas[q.q] ?? null);
  const r = Rv.simular(ef, c.ov || {});
  return { ef, r, b: { r, ov: r.p, cumpre: Rv.atraso(ef, r) === 0, vars: [] } };
}
const simCenario = c => simCenarioDe(estudo, c);
// resultado atual (metas + busca) de um estudo de fundação e estrutura qualquer
function resultadoReverso(e) {
  const { ef } = referencia(e);
  const temLivre = Rv.variaveis(ef).length > 0, temMeta = ef.quadras.some(q => q.meta) || !!ef.metaGeral;
  const b = temLivre && temMeta ? Rv.buscar(ef) : (() => { const r = Rv.simular(ef); return { ov: r.p, r, cumpre: Rv.atraso(ef, r) === 0, vars: [] }; })();
  return { ef, r: b.r, b };
}
function recalcReverso(salvar = true) {
  const e = estudo, { ef, info } = referencia(e);
  const temLivre = Rv.variaveis(ef).length > 0, temMeta = ef.quadras.some(q => q.meta) || !!ef.metaGeral;
  const b = temLivre && temMeta ? Rv.buscar(ef) : (() => { const r = Rv.simular(ef); return { ov: r.p, r, atraso: Rv.atraso(ef, r), vars: Rv.variaveis(ef), cumpre: Rv.atraso(ef, r) === 0 }; })();
  const cb = (e.cenarios || []).find(c => c.id === e.base);
  const base = cb ? simCenario(cb) : null;
  RV = { ef, info, b, r: b.r, base, cb, custo: Rv.custos(ef, b.r, base?.r), custoBase: base ? Rv.custos(base.ef, base.r) : null };
  rvUI.sens = null;
  renderReverso();
  if (salvar) agendarSalvar();
}

// ---------------------------------------------------------------- tela
function renderReverso() {
  document.querySelectorAll("#rAbas button").forEach(b => b.classList.toggle("on", b.dataset.a === rvUI.aba));
  const r = RV.r, ef = RV.ef, Q = r.quadras;
  const comMeta = Q.filter(q => q.meta != null), atend = comMeta.filter(q => q.ok).length;
  const folgas = comMeta.filter(q => q.folga != null).map(q => q.folga), fmin = folgas.length ? Math.min(...folgas) : null;
  const K = $("#rKpis"); K.replaceChildren();
  const kpi = (rot, val, sub, cls) => el("div", { class: "kpi" }, el("span", {}, rot), el("b", { class: cls || "" }, val, sub ? el("small", { class: "mut" }, sub) : null));
  K.append(
    kpi("Término da montagem", fdn(r.fim), r.incompleto ? "incompleto" : ""),
    kpi("Folga mínima", fmin == null ? "—" : (fmin >= 0 ? "+" : "−") + Math.abs(fmin) + " d", "", fmin == null ? "" : fmin >= 0 ? "d-melhor" : "d-pior"),
    kpi("Metas atendidas", comMeta.length ? atend + " de " + comMeta.length : "sem metas", "", atend < comMeta.length ? "d-pior" : ""),
    kpi("Pico de gruas", nf(r.picoG), "= equipes de montagem"),
    kpi("Pico de estoque", nf(r.picoS), "aptos"),
    kpi("Custo adicional", brl(RV.custo.adicional), RV.custo.acotar.length ? "+ " + RV.custo.acotar.length + " a cotar" : ""));
  const C = $("#rConteudo"); C.replaceChildren();
  if (rvUI.aba === "metas") abaMetas(C);
  else if (rvUI.aba === "rend") abaRendimentos(C);
  else if (rvUI.aba === "quadras") abaQuadras(C);
  else if (rvUI.aba === "custos") abaCustos(C);
  else abaDiretoria(C);
}

function rvConfirma(alvo, texto, rot, ok) {
  document.querySelectorAll(".confirma").forEach(x => x.remove());
  const box = el("div", { class: "confirma", style: "margin-top:8px" }, el("span", {}, texto),
    el("button", { class: "btn sm perigo", onclick: () => { box.remove(); ok(); } }, rot), el("button", { class: "btn sm", onclick: () => box.remove() }, "Cancelar"));
  alvo.append(box);
}
// ---- utilitários de formulário
function campo(obj, k, opc = {}) {
  const tipo = opc.tipo || (typeof obj[k] === "number" ? "number" : "text");
  const v = obj[k];
  const i = el("input", { type: tipo, value: v ?? "", step: opc.step || (tipo === "number" ? "any" : null), min: opc.min, style: opc.w ? "width:" + opc.w : null, title: opc.title || null, class: opc.cls || null });
  i.onchange = () => {
    let x = i.value;
    if (tipo === "number") x = x === "" ? (opc.vazio ?? null) : +x;
    if (tipo === "date" && !x) x = null;
    if (opc.fator) x = x == null ? null : x / opc.fator;
    obj[k] = x; (opc.depois || mudouRv)();
  };
  if (opc.fator && v != null) i.value = +(v * opc.fator).toFixed(2);
  return i;
}
function selModo(obj) {
  const s = el("select", {}, el("option", { value: "fixo" }, "fixo"), el("option", { value: "livre" }, "livre"));
  s.value = obj.modo; s.onchange = () => { obj.modo = s.value; mudouRv(); }; return s;
}
function tabela(cab, linhas, cls = "") {
  return el("table", { class: "t " + cls }, el("thead", {}, el("tr", {}, ...cab.map(c => el("th", { class: /^(Hoje|Necessário|Diferença|Teto|Qtd|Total|Valor|Pico|Folga|du|m\/dia)/.test(c) ? "r" : "" }, c)))), el("tbody", {}, ...linhas));
}
const td = (x, cls) => el("td", { class: cls || "" }, x);

// ---------------------------------------------------------------- aba Metas e resultado
function abaMetas(C) {
  const ef = RV.ef, e = estudo, r = RV.r, b = RV.b, R = e.recursos;
  const g = el("div", { class: "rv-grid" }), esq = el("div", { class: "col" }), dir = el("div", { class: "col" });
  g.append(esq, dir); C.append(g);
  // metas
  const lm = e.quadras.map((q, i) => {
    const rq = r.quadras.find(x => x.q === q.q);
    return el("tr", {}, td(el("b", {}, q.nome)), td(q.tip, "mut"),
      td(campo(q, "meta", { tipo: "date" })),
      td(rq?.meta == null ? "" : rq.ok ? pill("+" + rq.folga + " d", "ok") : pill("−" + Math.abs(rq.folga ?? 0) + " d", "da"), "r"),
      td(el("span", { style: "display:inline-flex;gap:2px" },
        el("button", { class: "x", title: "subir na ordem", disabled: i === 0, onclick: () => { [e.quadras[i - 1], e.quadras[i]] = [e.quadras[i], e.quadras[i - 1]]; mudouRv(); } }, "↑"),
        el("button", { class: "x", title: "descer na ordem", disabled: i === e.quadras.length - 1, onclick: () => { [e.quadras[i + 1], e.quadras[i]] = [e.quadras[i], e.quadras[i + 1]]; mudouRv(); } }, "↓"))));
  });
  const todas = el("input", { type: "date", title: "aplica a mesma meta a todas as quadras" });
  todas.onchange = () => { if (todas.value) { e.quadras.forEach(q => q.meta = todas.value); mudouRv(); } };
  esq.append(el("section", { class: "panel" }, el("header", {}, el("h2", {}, "Metas de fim da montagem"), el("span", { class: "mut" }, "na ordem de execução; vazio = sem meta")),
    tabela(["Quadra", "Tipologia", "Meta", "Folga", "Ordem"], lm),
    el("div", { class: "cfg", style: "margin-top:8px" }, el("label", {}, "Mesma meta para todas ", todas),
      el("button", { class: "btn sm", onclick: () => { e.quadras.forEach(q => q.meta = null); mudouRv(); } }, "Limpar metas"))));
  // recursos
  const rec = (rot, obj, nK, tetoK, extra) => el("tr", {}, td(rot), td(nK ? campo(obj, nK, { w: "54px", min: 0 }) : extra?.hoje ?? ""), td(selModo(obj)),
    td(obj.modo === "livre" ? campo(obj, tetoK || "teto", { w: "54px", min: 0 }) : el("span", { class: "mut" }, "—"), "r"),
    td(el("b", { class: "mono" }, extra?.nec ?? ""), "r"));
  const p = r.p;
  esq.append(el("section", { class: "panel" }, el("header", {}, el("h2", {}, "Recursos"), el("span", { class: "mut" }, "fixo = o que existe; livre = a tela calcula até o teto")),
    tabela(["Recurso", "Hoje", "Modo", "Teto", "Necessário"], [
      rec("Equipes de infra e canteiro", R.infra, "n", null, { nec: p.infraN }),
      rec("Bate-estacas (" + R.bate.lista.map(x => x.nome.split(" ")[0]).filter((v, i, a) => a.indexOf(v) === i).join(" + ") + ")", R.bate, null, null, { hoje: R.bate.lista.length, nec: R.bate.lista.length + p.bateExtra }),
      el("tr", {}, td("Perfuratriz hélice (quadras " + e.quadras.filter(q => q.helice).map(q => q.q).join(", ") + ")"), td(campo(R.perf, "n", { w: "54px", min: 0 })),
        td(el("span", { style: "display:inline-flex;gap:6px;align-items:center" }, el("label", { class: "mut", style: "display:inline-flex;gap:3px" }, (() => { const c = el("input", { type: "checkbox" }); c.checked = !!R.perf.usar; c.onchange = () => { R.perf.usar = c.checked; mudouRv(); }; return c; })(), "usar"), selModo(R.perf))),
        td(R.perf.modo === "livre" ? campo(R.perf, "teto", { w: "54px" }) : el("span", { class: "mut" }, "—"), "r"), td(el("b", { class: "mono" }, R.perf.usar ? p.perfN : 0), "r")),
      rec("Fábrica de estacas (torres/mês)", R.estacas, "rate", null, { nec: p.estRate }),
      rec("Equipes de radier", R.radier, "n", null, { nec: p.radN }),
      rec("Gruas de 15 pavimentos", R.g15, "n", null, { nec: p.g15 }),
      rec("Gruas de 20 pavimentos", R.g20, "n", null, { nec: p.g20 }),
      rec("Fábrica (pallets por hora)", R.fabrica, "ph", null, { nec: nf(p.ph, 1) }),
    ]),
    el("div", { class: "cfg", style: "margin-top:8px" }, el("label", {}, "Prioridade quando há mais de uma solução ",
      (() => { const s = el("select", {}, el("option", { value: "custo" }, "menor custo (R$/mês de cada recurso)"), el("option", { value: "recursos" }, "menos contratações"), el("option", { value: "gruas" }, "menos gruas")); s.value = e.prioridade || "custo"; s.onchange = () => { e.prioridade = s.value; mudouRv(); }; return s; })()))));
  esq.append(painelReferencia());
  // resultado
  if (!b.cumpre && (ef.quadras.some(q => q.meta) || ef.metaGeral)) {
    const noTeto = (b.vars || []).filter(v => Math.abs((b.ov[v.k] ?? 0) - v.teto) < 1e-9).map(v => v.rot);
    dir.append(el("div", { class: "rv-aviso" }, el("b", {}, "Com os tetos atuais as metas não fecham. "),
      "Quadras atrasadas: " + r.quadras.filter(q => !q.ok).map(q => q.q + " (" + Math.abs(q.folga ?? 0) + " d)").join(", ") + ". ",
      noTeto.length ? "No teto: " + noTeto.join(", ") + ". Aumente o teto ou o rendimento desses recursos." : "Libere mais recursos (modo livre) ou aumente os rendimentos."));
  }
  const garg = Rv.gargalo(ef, b.ov, r);
  dir.append(el("section", { class: "panel" }, el("header", {}, el("h2", {}, "O que aumentar ou contratar"), el("span", { class: "mut" }, garg ? "gargalo do término: " + garg.rot + " (−" + garg.g + " d com mais um)" : "nenhum recurso sozinho antecipa o término")),
    tabela(["Recurso", "Hoje", "Necessário", "Diferença", "Pico em uso", "Entrar até", "Sair em", "Situação"], necessidades(ef, b).map(n => el("tr", {},
      td(n.rot), td(n.hoje, "r mono"), td(el("b", {}, n.nec), "r mono"), td(n.dif, "r mono"), td(n.pico ?? "—", "r mono"), td(n.entra), td(n.sai), td(pill(n.sit, n.cls)))))));
  dir.append(el("section", { class: "panel" }, el("header", {}, el("h2", {}, "Marcos por quadra"), el("span", { class: "mut" }, "início e fim de cada fase")),
    el("div", { class: "scroll" }, tabela(["Quadra", "Infra e canteiro", "Estacas", "Início da montagem", "Fim da montagem", "Meta", "Folga"], r.quadras.map(q => el("tr", {},
      td(el("b", {}, q.nome)), td(q.infra ? fdn(q.infra[0]) + " a " + fdn(q.infra[1]) + " · eq. " + q.infra[2] : el("span", { class: "mut" }, "executada/plano")), td(q.ei ? fdn(q.ei) + " a " + fdn(q.ef) : "—"),
      td(fdn(q.si)), td(el("b", {}, fdn(q.sf))), td(fdn(q.meta)), td(q.meta == null ? "" : q.ok ? pill("+" + q.folga + " d", "ok") : pill("−" + Math.abs(q.folga ?? 0) + " d", "da"), "r")))))));
  const lob = el("div", { class: "rv-lob" }); lob.innerHTML = lobSvg(ef, r);
  dir.append(el("section", { class: "panel" }, el("header", {}, el("h2", {}, "Linha de balanço"), el("span", { class: "mut" }, "semanal, com mês e ano; linha tracejada = meta da quadra")), lob));
  const sp = el("section", { class: "panel" }, el("header", {}, el("h2", {}, "Sensibilidade dos rendimentos"), el("span", { class: "mut" }, "se o rendimento cair 10%, com os recursos necessários acima")));
  if (!rvUI.sens) rvUI.sens = Rv.sensibilidade(ef, b.ov, r);
  sp.append(tabela(["Rendimento −10%", "Efeito no término", "Metas perdidas"], rvUI.sens.map(s => el("tr", {}, td(s.rot), td(s.dias == null ? "—" : s.dias > 0 ? pill("+" + s.dias + " d", s.dias > 30 ? "da" : "wa") : pill("sem efeito", "ok")), td(s.metas ? pill(s.metas + " quadra(s)", "da") : "—")))));
  dir.append(sp);
  // salvar como cenário
  const nome = el("input", { placeholder: "nome do cenário (ex.: J dez/27 · F dez/28 · demais dez/29)", style: "flex:1;min-width:240px" });
  dir.append(el("section", { class: "panel" }, el("header", {}, el("h2", {}, "Guardar este resultado como cenário"), el("span", { class: "mut" }, "fica na aba Cenários e custos e pode ir para o link da diretoria")),
    el("div", { class: "cfg" }, nome, el("button", { class: "btn pri", onclick: () => { salvarCenario(nome.value.trim() || "Cenário " + ((e.cenarios || []).length + 1)); } }, "Guardar cenário"))));
}

function necessidades(ef, b) {
  const R = ef.recursos, p = b.r.p, U = b.r.uso, S = b.r.sem;
  const per = a => a.length ? [Math.min(...a.map(u => u.a)), Math.max(...a.map(u => u.b))] : null;
  const pico = k => S.length ? Math.max(...S.map(y => y[k] || 0)) : 0;
  const L = [];
  const add = (rot, hoje, nec, uso, modo, opc = {}) => {
    const d = +(nec - hoje).toFixed(2), noTeto = !b.cumpre && opc.teto != null && nec >= opc.teto;
    L.push({ rot, hoje: opc.fmt ? opc.fmt(hoje) : hoje, nec: opc.fmt ? opc.fmt(nec) : nec, dif: d > 0 ? "+" + (opc.fmt ? opc.fmt(d) : d) : d < 0 ? (opc.fmt ? opc.fmt(d) : d) : "0",
      pico: opc.pico, entra: uso ? fdn(uso[0]) : opc.entra || "—", sai: uso ? mesAno(uso[1]) : opc.sai || "—",
      sit: noTeto ? "no teto" : d > 0 ? (opc.verbo || "contratar") : d < 0 ? "sobra" : "atende", cls: noTeto ? "da" : d > 0 ? "wa" : "ok" });
  };
  add("Equipes de infra e canteiro", R.infra.n, p.infraN, per(U.infra.filter(u => u.extra)), R.infra.modo, { pico: pico("infra"), teto: R.infra.modo === "livre" ? R.infra.teto : null, sai: U.infra.length ? mesAno(Math.max(...U.infra.map(u => u.b))) : "—" });
  add("Bate-estacas", R.bate.lista.length, R.bate.lista.length + p.bateExtra, per(U.bate.filter(u => u.extra)), R.bate.modo, { pico: pico("be"), teto: R.bate.modo === "livre" ? R.bate.teto : null, sai: U.bate.length ? mesAno(Math.max(...U.bate.map(u => u.b))) : "—" });
  if (R.perf.usar) add("Perfuratriz hélice", R.perf.n, p.perfN, per(U.perf.filter(u => u.extra)), R.perf.modo, { pico: pico("perf"), teto: R.perf.modo === "livre" ? R.perf.teto : null, entra: U.perf.length ? fdn(Math.min(...U.perf.map(u => u.a))) : "—", sai: U.perf.length ? mesAno(Math.max(...U.perf.map(u => u.b))) : "—" });
  add("Fábrica de estacas (torres/mês)", R.estacas.rate, p.estRate, null, R.estacas.modo, { verbo: "aumentar", teto: R.estacas.modo === "livre" ? R.estacas.teto : null, entra: p.estRate > R.estacas.rate ? fdi(ef.inicioFund) : "—" });
  add("Equipes de radier", R.radier.n, p.radN, per(U.radier.filter(u => u.extra)), R.radier.modo, { pico: pico("rad"), teto: R.radier.modo === "livre" ? R.radier.teto : null });
  add("Gruas de 15 pavimentos", R.g15.n, p.g15, per(U.grua.filter(u => u.extra && !u.g20)), R.g15.modo, { teto: R.g15.modo === "livre" ? R.g15.teto : null });
  add("Gruas de 20 pavimentos", R.g20.n, p.g20, per(U.grua.filter(u => u.extra && u.g20)), R.g20.modo, { pico: pico("gruas") + " (total)", teto: R.g20.modo === "livre" ? R.g20.teto : null });
  add("Fábrica (pallets por hora)", R.fabrica.ph, p.ph, null, R.fabrica.modo, { verbo: "aumentar", fmt: v => nf(v, 1), teto: R.fabrica.modo === "livre" ? R.fabrica.teto : null, entra: p.ph > R.fabrica.ph ? R.fabrica.inicioPlano.split("-").reverse().join("/") : "—" });
  return L;
}

function painelReferencia() {
  const e = estudo, ref = e.ref || (e.ref = {});
  const est = lista.filter(l => l.est.tipo !== "reverso").map(l => l.est);
  const sE = el("select", {}, el("option", { value: "" }, "— nenhum (só os dados deste estudo) —"), ...est.map(x => el("option", { value: x.id }, x.nome + (x.tipo === "plano" ? " (planejamento completo)" : ""))));
  sE.value = ref.estudo || ""; sE.onchange = () => { ref.estudo = sE.value || null; ref.alt = 0; ref.item = null; mudouRv(); };
  const box = el("section", { class: "panel" }, el("header", {}, el("h2", {}, "Cenário de referência do Planning"), el("span", { class: "mut" }, "só calendário e ritmo: os estudos do Planning são da Quadra C, que não entra aqui; nenhuma data de torre é trazida")),
    el("div", { class: "rv-form" }, el("label", {}, "Estudo", sE)));
  const x = est.find(z => z.id === ref.estudo);
  if (x) {
    const R = itensDaReferencia(x, ref.alt | 0);
    const sA = el("select", {}, ...R.opcoes.map(o => el("option", { value: o.v }, o.rot))); sA.value = ref.alt | 0; sA.onchange = () => { ref.alt = +sA.value; ref.item = null; mudouRv(); };
    const filtro = el("input", { placeholder: "filtrar (ex.: estrutura, montagem)", value: rvUI.busca });
    const itens = R.itens.filter(i => !rvUI.busca || i.rot.toLowerCase().includes(rvUI.busca.toLowerCase())).slice(0, 400);
    const sI = el("select", {}, el("option", { value: "" }, "— escolha a etapa ou atividade —"), ...itens.map(i => el("option", { value: i.k }, i.rot + " · " + fdi(i.ini) + " a " + fdi(i.fim))));
    sI.value = ref.item || ""; sI.onchange = () => { ref.item = sI.value || null; mudouRv(); };
    filtro.oninput = () => { rvUI.busca = filtro.value; const v = sI.value; sI.replaceChildren(sI.options[0], ...R.itens.filter(i => i.rot.toLowerCase().includes(filtro.value.toLowerCase())).slice(0, 400).map(i => el("option", { value: i.k, selected: i.k === v }, i.rot + " · " + fdi(i.ini) + " a " + fdi(i.fim)))); };
    const chk = (k, rot) => { const c = el("input", { type: "checkbox" }); c.checked = !!ref[k]; c.onchange = () => { ref[k] = c.checked; mudouRv(); }; return el("label", {}, c, rot); };
    box.append(el("div", { class: "rv-form" }, el("label", {}, x.tipo === "plano" ? "Versão" : "Alternativa", sA), el("label", {}, "Filtro", filtro), el("label", {}, "Etapa de onde vem o ritmo", sI)),
      el("div", { class: "cfg", style: "margin-top:6px" }, chk("usarCal", "somar os feriados do cenário ao calendário"), chk("usarRitmo", "usar o ritmo da etapa na montagem (pav/semana)")));
    if (R.erro) box.append(el("p", { class: "d-pior" }, "Não foi possível ler o estudo: " + R.erro));
  }
  const inf = RV?.info;
  if (inf?.erro) box.append(el("p", { class: "d-pior" }, inf.erro));
  else if (inf?.aplicado?.length) box.append(el("p", { class: "rv-ref" }, el("b", {}, "Em uso: "), inf.estudo + " · " + (inf.opcao || "") + " — " + inf.aplicado.join("; ") + "."));
  else box.append(el("p", { class: "mut", style: "margin:6px 0 0" }, "Sem referência: calendário e ritmo deste estudo. Torre A da Quadra A em montagem até " + fdi(e.fixos?.["A|A"]?.sf) + " (PDF de 08/12)."));
  return box;
}

// ---------------------------------------------------------------- linha de balanço (SVG; vai também para o link da diretoria)
function lobSvg(ef, r) {
  const T = r.T, ks = ef.ordem.filter(k => T[k]);
  const datas = ks.flatMap(k => [T[k].ei, T[k].ri, T[k].si, T[k].sf]).concat(Object.values(r.INF).map(x => x[0])).filter(x => x != null);
  if (!datas.length) return "";
  const w0 = Rv.semana(Math.min(...datas, Rv.num(ef.inicio))), w1 = Rv.semana(Math.max(...datas, ...ef.quadras.map(q => Rv.num(q.meta) || 0))) + 7;
  const nW = (w1 - w0) / 7 + 1, cw = 5, lx = 64, rh = 11, top = 34, H = top + ks.length * rh + 8 + (ef.quadras.length - 1) * 4, W = lx + nW * cw + 6;
  const x = d => lx + (d - w0) / 7 * cw;
  const o = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H + 22}" width="100%" style="min-width:${Math.min(W, 1200)}px;font-family:IBM Plex Sans,Arial,sans-serif">`];
  // anos e meses
  let mAnt = "", aAnt = "";
  for (let w = w0; w <= w1; w += 7) {
    const dt = new Date(w * 864e5), m = dt.getUTCMonth(), a = dt.getUTCFullYear();
    if (String(a) !== aAnt) { o.push(`<text x="${x(w) + 1}" y="10" font-size="9" font-weight="600" fill="currentColor">${a}</text><line x1="${x(w)}" x2="${x(w)}" y1="2" y2="${H}" stroke="currentColor" stroke-opacity=".35"/>`); aAnt = String(a); }
    if (m + "" !== mAnt) { o.push(`<text x="${x(w) + 1}" y="22" font-size="7.5" fill="currentColor" fill-opacity=".75">${["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"][m]}</text><line x1="${x(w)}" x2="${x(w)}" y1="14" y2="${H}" stroke="currentColor" stroke-opacity=".12"/>`); mAnt = m + ""; }
  }
  for (let w = w0; w <= w1; w += 7) o.push(`<line x1="${x(w)}" x2="${x(w)}" y1="26" y2="30" stroke="currentColor" stroke-opacity=".3"/>`);
  let y = top, qAnt = null;
  const bar = (a, b, cor, yy, h, extra = "") => a == null || b == null ? "" : `<rect x="${x(a).toFixed(1)}" y="${yy}" width="${Math.max(1.5, x(b + 1) - x(a)).toFixed(1)}" height="${h}" fill="${cor}" ${extra}/>`;
  for (const k of ks) {
    const d = T[k], q = ef.quadras.find(z => z.q === d.q);
    if (qAnt && qAnt !== d.q) { y += 4; }
    if (qAnt !== d.q) {
      const nq = ks.filter(z => z.startsWith(d.q + "|")).length, meta = Rv.num(q.meta), inf = r.INF[d.q];
      o.push(`<rect x="0" y="${y - 1}" width="${W}" height="${nq * rh + 1}" fill="currentColor" fill-opacity="${ef.quadras.indexOf(q) % 2 ? .035 : 0}"/>`);
      if (inf) o.push(bar(inf[0], inf[1], RVC.I, y, nq * rh - 2, 'fill-opacity=".55"'));
      if (meta) o.push(`<line x1="${x(meta)}" x2="${x(meta)}" y1="${y - 2}" y2="${y + nq * rh}" stroke="#b3261e" stroke-width="1.4" stroke-dasharray="3 2"/>`);
      qAnt = d.q;
    }
    o.push(`<text x="2" y="${y + 8}" font-size="8" fill="currentColor">${escXml(q.q)} · Torre ${escXml(d.t)}</text>`);
    o.push(bar(d.ei, d.ef, d.helice ? RVC.H : RVC.E, y + 1, rh - 3, d.fixoFund ? 'fill-opacity=".6"' : ""));
    o.push(bar(d.ri, d.rf, RVC.R, y + 1, rh - 3, d.fixoFund ? 'fill-opacity=".6"' : ""));
    if (d.si != null && d.sf != null) {
      o.push(bar(d.si, d.sf, RVC.M, y + 1, rh - 3));
      if (x(d.sf + 1) - x(d.si) > 22) o.push(`<text x="${(x(d.si) + 2).toFixed(1)}" y="${y + 7.6}" font-size="6.5" fill="#fff">${escXml(d.grua || "")} · ${d.pav} pav</text>`);
    }
    y += rh;
  }
  const lg = [["I", "Infra e canteiro"], ["E", "Estacas (bate-estaca)"], ["H", "Estacas hélice"], ["R", "Radier"], ["M", "Montagem"]];
  let lx2 = lx;
  for (const [c, t] of lg) { o.push(`<rect x="${lx2}" y="${H + 8}" width="10" height="8" fill="${RVC[c]}"/><text x="${lx2 + 13}" y="${H + 15}" font-size="8" fill="currentColor">${t}</text>`); lx2 += 18 + t.length * 4.4; }
  o.push(`<line x1="${lx2}" x2="${lx2 + 12}" y1="${H + 12}" y2="${H + 12}" stroke="#b3261e" stroke-width="1.4" stroke-dasharray="3 2"/><text x="${lx2 + 15}" y="${H + 15}" font-size="8" fill="currentColor">Meta da quadra</text>`);
  o.push("</svg>");
  return o.join("");
}

// ---------------------------------------------------------------- aba Rendimentos
function abaRendimentos(C) {
  const e = estudo, R = e.recursos, g = el("div", { class: "rv-grid" }), esq = el("div", { class: "col" }), dir = el("div", { class: "col" });
  g.append(esq, dir); C.append(g);
  // equipamentos de fundação
  const lb = R.bate.lista.map((b, i) => el("tr", {}, td(campo(b, "nome", { w: "120px" })), td(campo(b, "m", { w: "60px" }), "r"), td(campo(b, "ef", { w: "52px", fator: 100 }), "r"),
    td((() => { const c = el("input", { type: "checkbox" }); c.checked = !!b.guindaste; c.onchange = () => { b.guindaste = c.checked; mudouRv(); }; return c; })()),
    td(campo(b, "livre", { tipo: "date" })), td(el("b", { class: "mono" }, nf(b.m * (b.ef || 1), 0)), "r"),
    td(el("button", { class: "x", title: "excluir", onclick: () => { R.bate.lista.splice(i, 1); mudouRv(); } }, "×"))));
  const nv = R.bate.novo;
  lb.push(el("tr", { class: "rv-novo" }, td(el("span", {}, "A contratar: ", campo(nv, "nome", { w: "90px" }))), td(campo(nv, "m", { w: "60px" }), "r"), td(campo(nv, "ef", { w: "52px", fator: 100 }), "r"),
    td((() => { const c = el("input", { type: "checkbox" }); c.checked = !!nv.guindaste; c.onchange = () => { nv.guindaste = c.checked; mudouRv(); }; return c; })()), td(campo(nv, "livre", { tipo: "date" })), td(el("b", { class: "mono" }, nf(nv.m * (nv.ef || 1), 0)), "r"), td("")));
  esq.append(el("section", { class: "panel" }, el("header", {}, el("h2", {}, "Bate-estacas"), el("span", { class: "mut" }, "rendimento realizado = nominal × eficiência; base da cravação: " + e.mBase + " m/dia"),
    el("button", { class: "btn sm", onclick: () => { R.bate.lista.push(Object.assign(copia(nv), { nome: nv.nome + " " + (R.bate.lista.length + 1) })); mudouRv(); } }, "+ Bate-estaca")),
    tabela(["Equipamento", "m/dia", "Eficiência %", "Guindaste", "Livre a partir de", "Realizado m/dia", ""], lb)));
  // gruas presas em outras frentes
  R.gruasOcupadas ??= [];
  const nomesG = [...R.g15.nomes, ...R.g20.nomes];
  const lg = R.gruasOcupadas.map((o, i) => el("tr", {},
    td((() => { const s = el("select", {}, ...nomesG.map(n => el("option", { value: n }, n))); s.value = o.grua; s.onchange = () => { o.grua = s.value; mudouRv(); }; return s; })()),
    td(campo(o, "rot", { w: "220px" })), td(campo(o, "ate", { tipo: "date" })),
    td(el("button", { class: "x", title: "excluir", onclick: () => { R.gruasOcupadas.splice(i, 1); mudouRv(); } }, "×"))));
  esq.append(el("section", { class: "panel" }, el("header", {}, el("h2", {}, "Gruas presas em outras frentes"), el("span", { class: "mut" }, "a grua só entra neste estudo depois da data + desmontagem (" + R.desmob + " du)"),
    el("button", { class: "btn sm", onclick: () => { R.gruasOcupadas.push({ grua: R.g15.nomes.at(-1), rot: "Outra frente", ate: e.inicio }); mudouRv(); } }, "+ Grua")),
    lg.length ? tabela(["Grua", "Onde está", "Até"], lg) : el("p", { class: "mut" }, "Nenhuma.")));
  // equipes
  const L = (rot, obj, k, un, opc) => el("tr", {}, td(rot), td(campo(obj, k, Object.assign({ w: "70px" }, opc || {})), "r"), td(un, "mut"));
  esq.append(el("section", { class: "panel" }, el("header", {}, el("h2", {}, "Equipes e prazos")),
    tabela(["Item", "Valor", "Unidade"], [
      L("Infra interna e canteiro por quadra (" + (R.infra.fases || "") + ")", R.infra, "du", "dias úteis"),
      L("Equipe 1 de infra livre a partir de", R.infra, "livre1", "", { tipo: "date", w: "130px" }), L("Equipes extras de infra a partir de", R.infra, "livreN", "", { tipo: "date", w: "130px" }),
      L("Radier por torre", R.radier, "du", "dias úteis"), L("Nova torre de radier a cada (por equipe)", R.radier, "ciclo", "dias úteis"),
      L("Equipes de radier livres a partir de", R.radier, "livre", "", { tipo: "date", w: "130px" }),
      L("Perfuratriz livre a partir de", R.perf, "livre", "", { tipo: "date", w: "130px" }),
      L("Fábrica de estacas: início da produção", e, "inicioFund", "", { tipo: "date", w: "130px" }),
      L("Espera do radier até a montagem", R, "gap", "dias úteis"), L("Desmontagem e mudança da grua", R, "desmob", "dias úteis"),
    ])));
  const mm = R.montagem, sM = el("select", {}, el("option", { value: "pav" }, "pavimentos por semana"), el("option", { value: "aptosMes" }, "apartamentos por mês (estudo da DT)"));
  sM.value = mm.modo; sM.onchange = () => { mm.modo = sM.value; mudouRv(); };
  esq.append(el("section", { class: "panel" }, el("header", {}, el("h2", {}, "Montagem")),
    el("div", { class: "cfg" }, el("label", {}, "Ritmo em ", sM), mm.modo === "pav" ? el("label", {}, campo(mm, "pavSem", { w: "60px" }), " pav/semana por grua") : el("label", {}, campo(mm, "aptosMes", { w: "60px" }), " aptos/mês por grua")),
    el("p", { class: "mut", style: "margin:6px 0 0" }, "Cada grua tem a sua equipe de montagem; a montagem só anda com estoque de pallets da fábrica.")));
  // fábrica
  const F = R.fabrica;
  const meses = []; { let d = new Date(F.inicioPlano + "-01T00:00:00Z"); for (let i = 0; i < 18; i++) { meses.push(d.toISOString().slice(0, 7)); d.setUTCMonth(d.getUTCMonth() + 1); } }
  F.phMes ??= {};
  const lm = meses.map(m => el("tr", {}, td(m.split("-").reverse().join("/")),
    td((() => { const i = el("input", { type: "number", value: F.turnos[m] ?? "", placeholder: F.turnoPadrao, style: "width:52px", min: 0, max: 6 }); i.onchange = () => { if (i.value === "") delete F.turnos[m]; else F.turnos[m] = +i.value; mudouRv(); }; return i; })(), "r"),
    td((() => { const i = el("input", { type: "number", value: F.phMes[m] ?? "", placeholder: nf(F.ph, 1), step: "0.5", style: "width:60px" }); i.onchange = () => { if (i.value === "") delete F.phMes[m]; else F.phMes[m] = +i.value; mudouRv(); }; return i; })(), "r"),
    td(nf((F.phMes[m] ?? RV.r.p.ph) * F.hTurno * F.ef * (F.turnos[m] ?? F.turnoPadrao) / F.apPallet * 21, 0), "r mono")));
  dir.append(el("section", { class: "panel" }, el("header", {}, el("h2", {}, "Fábrica"), el("span", { class: "mut" }, "segunda a sexta; vazio = valor padrão")),
    tabela(["Item", "Valor", "Unidade"], [
      L("Horas por turno", F, "hTurno", "h"), L("Eficiência (7,48 h úteis de 8 h)", F, "ef", "%", { fator: 100 }),
      L("Pallets por apartamento (105/8)", F, "apPallet", "pallets"), L("Turnos padrão", F, "turnoPadrao", "turnos"),
      L("Planejamento da fábrica começa em", F, "inicioPlano", "aaaa-mm", { w: "90px" }),
      L("Apartamentos por rack (estoque)", e, "aptosPorRack", "aptos", { vazio: 8 }),
    ]),
    el("div", { class: "cfg", style: "margin:8px 0" }, (() => { const c = el("input", { type: "checkbox" }); c.checked = !!F.usarDT; c.onchange = () => { F.usarDT = c.checked; mudouRv(); }; return el("label", {}, c, "usar a produção mês a mês do estudo da DT (192 aptos/mês a partir de nov/27)"); })()),
    tabela(["Mês", "Turnos", "Pallets/h", "Aptos no mês (≈21 du)"], lm)));
}

// ---------------------------------------------------------------- aba Quadras e calendário
function abaQuadras(C) {
  const e = estudo;
  const lq = e.quadras.map(q => el("tr", {}, td(el("b", {}, q.nome)), td(campo(q, "tip", { w: "90px" })), td(campo(q, "pav", { w: "48px" }), "r"), td(campo(q, "appav", { w: "48px" }), "r"),
    td(campo(q, "ap", { w: "56px" }), "r"),
    td((() => { const i = el("input", { value: q.torres.join(", "), style: "width:110px" }); i.onchange = () => { q.torres = i.value.split(/[,;\s]+/).map(s => s.trim().toUpperCase()).filter(Boolean); mudouRv(); }; return i; })()),
    td(campo(q, "crav", { w: "52px", vazio: null }), "r"), td(campo(q, "helice", { w: "52px", vazio: null }), "r"),
    td((() => { const c = el("input", { type: "checkbox" }); c.checked = !!q.infraFeita; c.onchange = () => { q.infraFeita = c.checked; mudouRv(); }; return c; })())));
  C.append(el("section", { class: "panel" }, el("header", {}, el("h2", {}, "Quadras e tipologias"), el("span", { class: "mut" }, "cravação em dias úteis a " + e.mBase + " m/dia por torre (relatório de fundações R01); hélice em dias úteis por torre; vazio = sem hélice")),
    el("div", { class: "scroll" }, tabela(["Quadra", "Tipologia", "Pav", "Aptos/pav", "Aptos/torre", "Torres", "Cravação du", "Hélice du", "Infra pronta"], lq))));
  const lt = e.quadras.flatMap(q => q.torres.map(t => {
    const o = (q.torresCfg ??= {})[t] ??= {};
    const inp = (k, ph, w, tipo = "number") => { const i = el("input", { type: tipo, value: o[k] ?? "", placeholder: ph, style: "width:" + w }); i.onchange = () => { if (i.value === "") delete o[k]; else o[k] = tipo === "number" ? +i.value : i.value; if (!Object.keys(o).length) delete q.torresCfg[t]; mudouRv(); }; return i; };
    return el("tr", { class: Object.keys(o).length ? "rv-novo" : "" }, td(q.nome), td("Torre " + t), td(inp("tip", q.tip, "90px", "text")), td(inp("pav", q.pav, "54px"), "r"), td(inp("appav", q.appav, "54px"), "r"),
      td(nf((o.pav || q.pav) * (o.appav || q.appav)), "r mono"));
  }));
  C.append(el("section", { class: "panel", style: "margin-top:14px" }, el("header", {}, el("h2", {}, "Torres"), el("span", { class: "mut" }, "vazio = igual à quadra; preencha só a torre que for diferente (tipologia, pavimentos, apartamentos por pavimento)")),
    el("div", { class: "scroll", style: "max-height:420px" }, tabela(["Quadra", "Torre", "Tipologia", "Pav", "Aptos/pav", "Aptos"], lt))));
  const fx = Object.entries(e.fixos || {}).map(([k, f]) => el("tr", {}, td(rotK(e, k)), ...["ei", "ef", "ri", "rf", "lib", "si", "sf"].map(c => td(campo(f, c, { tipo: "date" }))), td(f.origem || "", "mut")));
  C.append(el("section", { class: "panel", style: "margin-top:14px" }, el("header", {}, el("h2", {}, "Datas fixas (em execução ou de cronograma)"), el("span", { class: "mut" }, "estacas, radier, liberação e montagem; o cenário de referência pode substituir a da Torre A"),
    (() => { const c = el("input", { type: "checkbox" }); c.checked = e.jPlano !== false; c.onchange = () => { e.jPlano = c.checked; mudouRv(); }; return el("label", { class: "mut", style: "margin-left:auto" }, c, " usar o cronograma da Quadra J"); })()),
    el("div", { class: "scroll" }, tabela(["Torre", "Estacas início", "Estacas fim", "Radier início", "Radier fim", "Liberação", "Montagem início", "Montagem fim", "Origem"], fx))));
  const ta = (arr, rot) => { const t = el("textarea", { rows: 5, style: "width:100%;font:12px var(--f-mono)" }); t.value = arr.join(" "); t.onchange = () => { const v = t.value.match(/\d{4}-\d{2}-\d{2}/g) || []; arr.splice(0, arr.length, ...v); mudouRv(); }; return el("label", { class: "rv-bloco" }, rot + " (" + arr.length + ")", t); };
  const fe = el("textarea", { rows: 4, style: "width:100%;font:12px var(--f-mono)" }); fe.value = e.cal.ferias.map(x => x.join(" a ")).join("\n");
  fe.onchange = () => { e.cal.ferias = fe.value.split("\n").map(l => l.match(/\d{4}-\d{2}-\d{2}/g)).filter(m => m && m.length === 2); mudouRv(); };
  C.append(el("section", { class: "panel", style: "margin-top:14px" }, el("header", {}, el("h2", {}, "Calendário"), el("span", { class: "mut" }, "obra: segunda a sexta, sem feriados, férias e chuva · fábrica: segunda a sexta, sem feriados e férias")),
    el("div", { class: "rv-cal" }, ta(e.cal.feriados, "Feriados"), ta(e.cal.chuva, "Dias de chuva (só a obra)"), el("label", { class: "rv-bloco" }, "Férias coletivas (aaaa-mm-dd a aaaa-mm-dd, uma por linha)", fe)),
    el("div", { class: "cfg", style: "margin-top:8px" }, el("label", {}, "Data de partida da simulação ", campo(e, "inicio", { tipo: "date" })))));
}

// ---------------------------------------------------------------- aba Cenários e custos (fase 2)
function salvarCenario(nome) {
  const e = estudo, ef = RV.ef, b = RV.b, rec = copia(ef.recursos);
  const p = b.r.p;
  rec.infra.n = p.infraN; rec.perf.n = p.perfN || rec.perf.n; rec.estacas.rate = p.estRate; rec.radier.n = p.radN; rec.g15.n = p.g15; rec.g20.n = p.g20; rec.fabrica.ph = p.ph;
  for (let i = 0; i < p.bateExtra; i++) rec.bate.lista.push(Object.assign(copia(rec.bate.novo), { nome: rec.bate.novo.nome + " " + (i + 1) + " (novo)" }));
  for (const k of ["infra", "bate", "perf", "estacas", "radier", "g15", "g20", "fabrica"]) rec[k].modo = "fixo";
  const c = { id: id(), nome, criado: new Date().toISOString(), recursos: rec, jPlano: ef.jPlano !== false, metas: Object.fromEntries(e.quadras.map(q => [q.q, q.meta])),
    fim: Rv.iso(b.r.fim), fins: Object.fromEntries(b.r.quadras.map(q => [q.q, Rv.iso(q.sf)])), cumpre: b.cumpre, metasOk: b.r.quadras.filter(q => q.meta != null && q.ok).length, metasN: b.r.quadras.filter(q => q.meta != null).length,
    pico: b.r.picoG, estoque: Math.round(b.r.picoS), custo: Math.round(RV.custo.adicional), fixo: Math.round(RV.custo.fixo), acotar: RV.custo.acotar.length, resumo: resumoRecursos(rec, p) };
  (e.cenarios ??= []).push(c); rvUI.aba = "custos"; recalcReverso(true);
}
const resumoRecursos = (rec, p) => `${nf(rec.fabrica.ph, 1)} p/h · ${rec.bate.lista.length} BE${rec.perf.usar && rec.perf.n ? " + hélice" : ""} · ${rec.infra.n} infra · ${rec.radier.n} radier · ${rec.g15.n + rec.g20.n} gruas (${rec.g15.n}+${rec.g20.n})`;

function abaCustos(C) {
  const e = estudo, cs = e.cenarios || [];
  const linha = c => {
    const rv = el("input", { type: "radio", name: "rvVig" }); rv.checked = e.vigente === c.id; rv.onchange = () => { e.vigente = c.id; agendarSalvar(); };
    const rb = el("input", { type: "radio", name: "rvBase" }); rb.checked = e.base === c.id; rb.onchange = () => { e.base = c.id; recalcReverso(true); };
    return el("tr", {}, td(el("b", {}, c.nome)), td(c.resumo, "mut"), td(fdi(c.fim)), td(c.metasN ? pill(c.metasOk + " de " + c.metasN, c.metasOk === c.metasN ? "ok" : "da") : "—"), td(nf(c.pico), "r mono"), td(brl(c.custo), "r mono"),
      td(rv), td(rb),
      td(el("span", { style: "display:inline-flex;gap:4px" },
        el("button", { class: "btn sm", title: "carrega os recursos e as metas deste cenário na tela", onclick: () => { e.recursos = copia(c.recursos); if (c.jPlano != null) e.jPlano = c.jPlano; e.quadras.forEach(q => q.meta = c.metas?.[q.q] ?? null); rvUI.aba = "metas"; recalcReverso(true); } }, "Abrir"),
        el("button", { class: "x", title: "excluir o cenário", onclick: ev => rvConfirma(ev.target.closest("section"), "Excluir o cenário \"" + c.nome + "\"?", "Excluir", () => { e.cenarios.splice(e.cenarios.indexOf(c), 1); if (e.vigente === c.id) e.vigente = null; if (e.base === c.id) e.base = null; recalcReverso(true); }) }, "×"))));
  };
  C.append(el("section", { class: "panel" }, el("header", {}, el("h2", {}, "Cenários avaliados"), el("span", { class: "mut" }, "vigente = o que vai para o link da diretoria; base = referência para comparar custo e prazo")),
    el("div", { class: "scroll" }, tabela(["Cenário", "Recursos", "Término", "Metas", "Pico gruas", "Custo", "Vigente", "Base", ""], cs.map(linha))),
    cs.length ? null : el("p", { class: "mut" }, "Nenhum cenário guardado. Na aba Metas e resultado, use \"Guardar cenário\".")));
  // custo do resultado em tela
  const K = RV.custo, KB = RV.custoBase;
  const topo = el("div", { style: "margin-top:14px" }), g = el("div", { class: "rv-duas", style: "margin-top:14px" }), esq = el("div", { class: "col" }), dir = el("div", { class: "col" });
  g.append(dir, esq); C.append(topo, g);
  const dir1 = KB ? K.adicional - KB.adicional : null, econ = KB ? KB.fixo - K.fixo : null;
  topo.append(el("section", { class: "panel" }, el("header", {}, el("h2", {}, "Custo do resultado em tela"), el("span", { class: "mut" }, (RV.cb ? "comparado com " + RV.cb.nome : "escolha um cenário base para comparar") + " · custo adicional ao parque existente, como no estudo R13")),
    el("div", { class: "kpis", style: "margin-bottom:10px" },
      el("div", { class: "kpi" }, el("span", {}, "Custo adicional"), el("b", {}, brl(K.adicional))),
      el("div", { class: "kpi" }, el("span", {}, "Diferença de custo direto"), el("b", { class: dir1 > 0 ? "d-pior" : "d-melhor" }, dir1 == null ? "—" : (dir1 >= 0 ? "+" : "−") + brl(Math.abs(dir1)))),
      el("div", { class: "kpi" }, el("span", {}, "Economia de custo fixo"), el("b", { class: econ > 0 ? "d-melhor" : "d-pior" }, econ == null ? "—" : (econ >= 0 ? "" : "−") + brl(Math.abs(econ)))),
      el("div", { class: "kpi" }, el("span", {}, "Saldo"), el("b", { class: dir1 - econ > 0 ? "d-pior" : "d-melhor" }, dir1 == null ? "—" : (dir1 - econ > 0 ? "custa " : "economiza ") + brl(Math.abs(dir1 - econ))))),
    tabela(["Grupo", "Item", "Qtd", "Unidade", "Valor unitário", "Total"], K.itens.map(x => el("tr", { class: x.unit == null && x.qtd > 0 ? "rv-acotar" : "" },
      td(x.grupo, "mut"), td(x.rot), td(nf(x.qtd, x.qtd % 1 ? 1 : 0), "r mono"), td(x.un, "mut"), td(x.unit == null ? "a cotar" : brl(x.unit), "r mono"), td(x.total == null ? "a cotar" : brl(x.total), "r mono")))),
    K.acotar.length ? el("p", { class: "mut", style: "margin:6px 0 0" }, "Em amarelo: sem preço. Os totais não incluem esses itens até a cotação ser lançada abaixo.") : null));
  // preços
  const lp = Object.entries(e.custos).filter(([, c]) => !c.param).map(([k, c]) => el("tr", { class: c.v == null ? "rv-acotar" : "" }, td(c.rot), td(c.un, "mut"), td(campo(c, "v", { w: "100px", vazio: null }), "r")));
  const lq = Object.entries(e.custos).filter(([, c]) => c.param).map(([k, c]) => el("tr", {}, td(c.rot), td(c.un, "mut"), td(campo(c, "v", { w: "100px", vazio: null }), "r")));
  esq.append(el("section", { class: "panel" }, el("header", {}, el("h2", {}, "O que já existe"), el("span", { class: "mut" }, "o custo adicional conta o que passar disso")), tabela(["Item", "Unidade", "Quantidade"], lq)));
  esq.append(el("section", { class: "panel" }, el("header", {}, el("h2", {}, "Preços"), el("span", { class: "mut" }, "orçamento R17 (QC) e propostas; vazio = a cotar")), tabela(["Item", "Unidade", "Valor (R$)"], lp)));
  // desembolso mensal
  const ms = Object.keys(K.desemb).sort(), max = Math.max(1, ...ms.map(m => K.desemb[m]));
  const WD = 640, H = 170, bw = (WD - 50) / Math.max(1, ms.length), svg = [`<svg viewBox="0 0 ${WD} ${H + 34}" width="100%" style="max-width:${WD}px;font-family:IBM Plex Sans,Arial,sans-serif">`];
  svg.push(`<text x="0" y="10" font-size="10" fill="currentColor">máx. ${escXml(brl(max))}/mês</text>`);
  ms.forEach((m, i) => {
    const h = Math.max(0, K.desemb[m]) / max * H;
    svg.push(`<rect x="${(46 + i * bw).toFixed(1)}" y="${(16 + H - h).toFixed(1)}" width="${Math.max(1, bw - 1.5).toFixed(1)}" height="${h.toFixed(1)}" fill="${RVC.R}"><title>${m.split("-").reverse().join("/")}: ${escXml(brl(K.desemb[m]))}</title></rect>`);
    if (m.endsWith("-01")) svg.push(`<text x="${(46 + i * bw).toFixed(1)}" y="${H + 30}" font-size="10" fill="currentColor">${m.slice(0, 4)}</text><line x1="${(46 + i * bw).toFixed(1)}" x2="${(46 + i * bw).toFixed(1)}" y1="16" y2="${H + 20}" stroke="currentColor" stroke-opacity=".25"/>`);
  });
  svg.push("</svg>");
  const dv = el("div"); dv.innerHTML = svg.join("");
  dir.append(el("section", { class: "panel" }, el("header", {}, el("h2", {}, "Desembolso mensal"), el("span", { class: "mut" }, "itens com preço (inclui o custo fixo das quadras), rateados no período de uso")), dv));
  const porQ = K.indPorQuadra.map(x => el("tr", {}, td(x.q), td(x.a != null ? fdn(x.a) + " a " + fdn(x.b) : "—"), td(nf(x.m, 1), "r mono"), td(brl(x.m * (e.custos.indireto?.v || 0)), "r mono")));
  dir.append(el("section", { class: "panel" }, el("header", {}, el("h2", {}, "Custo fixo por quadra"), el("span", { class: "mut" }, "do início ao fim da montagem (corte em 01/12/2026)")), tabela(["Quadra", "Período", "Meses", "Custo fixo"], porQ)));
}

// ---------------------------------------------------------------- aba Link da diretoria
function tokenNovo() { const a = new Uint8Array(16); crypto.getRandomValues(a); return [...a].map(b => b.toString(16).padStart(2, "0")).join(""); }
function linkDiretoria(tok) { return location.origin + location.pathname.replace(/[^/]*$/, "") + "d/" + tok; }
function abaDiretoria(C) {
  const e = estudo, pub = e.publicacao, cs = e.cenarios || [];
  const sC = el("select", {}, el("option", { value: "" }, "resultado em tela (sem guardar)"), ...cs.map(c => el("option", { value: c.id }, c.nome)));
  sC.value = e.vigente || ""; sC.onchange = () => { e.vigente = sC.value || null; agendarSalvar(); };
  const chk = el("input", { type: "checkbox" }); chk.checked = !!e.verCusto; chk.onchange = () => { e.verCusto = chk.checked; agendarSalvar(); };
  const lDec = (e.decisoes ??= []).map((d, i) => el("tr", {}, td(campo(d, "t", { w: "100%", depois: agendarSalvar })), td(campo(d, "ate", { tipo: "date", depois: agendarSalvar })), td(campo(d, "dono", { w: "120px", depois: agendarSalvar })),
    td(el("button", { class: "x", onclick: () => { e.decisoes.splice(i, 1); agendarSalvar(); renderReverso(); } }, "×"))));
  const st = el("p", { class: "mut", id: "rvPubSt" }, pub?.em ? "Última publicação: " + new Date(pub.em).toLocaleString("pt-BR") + (pub.cenario ? " · " + pub.cenario : "") : "Ainda não publicado.");
  const lnk = pub?.token ? el("div", { class: "rv-link" }, el("code", {}, linkDiretoria(pub.token)), el("button", { class: "btn sm", onclick: () => { navigator.clipboard?.writeText(linkDiretoria(pub.token)); st.textContent = "Link copiado."; } }, "Copiar link")) : null;
  C.append(el("section", { class: "panel" }, el("header", {}, el("h2", {}, "Link fixo da diretoria"), el("span", { class: "mut" }, "somente leitura; o link não muda quando você publica de novo")),
    el("div", { class: "cfg" }, el("label", {}, "Cenário publicado ", sC), el("label", {}, chk, "mostrar custos para a diretoria")),
    el("div", { class: "cfg", style: "margin-top:10px" },
      el("button", { class: "btn pri", onclick: publicarDiretoria }, pub?.token ? "Atualizar o que a diretoria vê" : "Criar link e publicar"),
      pub?.token ? el("button", { class: "btn", onclick: ev => rvConfirma(ev.target.closest("section"), "Desligar o link atual? Quem tiver o link deixa de ver; um novo link será diferente.", "Desligar", revogarDiretoria) }, "Desligar link") : null,
      pub?.token ? el("a", { class: "btn", href: linkDiretoria(pub.token), target: "_blank", rel: "noopener" }, "Abrir como a diretoria vê") : null),
    lnk, st,
    servidor ? null : el("p", { class: "d-pior" }, "Sem servidor: o link só funciona com o Planning Lab aberto pelo endereço do SIGEO.")));
  C.append(el("section", { class: "panel", style: "margin-top:14px" }, el("header", {}, el("h2", {}, "Decisões pendentes"), el("span", { class: "mut" }, "aparecem no link com a data-limite"),
    el("button", { class: "btn sm", onclick: () => { e.decisoes.push({ t: "Nova decisão", ate: null, dono: "" }); agendarSalvar(); renderReverso(); } }, "+ Decisão")),
    tabela(["Decisão", "Até", "Responsável", ""], lDec)));
}
function dadosDiretoria() {
  const e = estudo, c = (e.cenarios || []).find(x => x.id === e.vigente);
  const { ef, r } = c ? simCenario(c) : { ef: RV.ef, r: RV.r };
  const b = c ? { r, cumpre: Rv.atraso(ef, r) === 0, ov: r.p } : RV.b;
  const K = Rv.custos(ef, r);
  const Q = r.quadras, cm = Q.filter(q => q.meta != null);
  return {
    v: 1, titulo: e.nome, cenario: c?.nome || "Resultado atual", publicado: new Date().toISOString(), base: e.inicio,
    kpis: [{ rot: "Término da montagem", val: fdn(r.fim) }, { rot: "Metas atendidas", val: cm.length ? cm.filter(q => q.ok).length + " de " + cm.length : "—" },
      { rot: "Pico de gruas", val: nf(r.picoG) }, { rot: "Pico de estoque", val: nf(r.picoS) + " aptos" }, { rot: "Fábrica", val: nf(r.p.ph, 1) + " pallets/h" }],
    marcos: Q.map(q => ({ quadra: q.nome, infra: q.infra ? fdn(q.infra[0]) + " a " + fdn(q.infra[1]) : "executada/plano", estacas: q.ei ? fdn(q.ei) + " a " + fdn(q.ef) : "—", inicio: fdn(q.si), fim: fdn(q.sf), meta: fdn(q.meta), folga: q.folga, ok: q.ok, temMeta: q.meta != null })),
    necessidades: necessidades(ef, b).map(n => ({ rot: n.rot, hoje: String(n.hoje), nec: String(n.nec), dif: n.dif, entra: n.entra, sai: n.sai, sit: n.sit, cls: n.cls })),
    decisoes: (e.decisoes || []).map(d => ({ t: d.t, ate: d.ate, dono: d.dono })),
    cenarios: (e.cenarios || []).map(x => ({ nome: x.nome, fim: x.fim, metas: x.metasN ? x.metasOk + " de " + x.metasN : "—", resumo: x.resumo, custo: e.verCusto ? x.custo : null, vigente: x.id === e.vigente })),
    lob: lobSvg(ef, r),
    custos: e.verCusto ? { adicional: K.adicional, fixo: K.fixo, itens: K.itens.map(x => ({ grupo: x.grupo, rot: x.rot, qtd: x.qtd, un: x.un, total: x.total })), desemb: K.desemb } : null,
  };
}
async function publicarDiretoria() {
  const st = $("#rvPubSt");
  if (!servidor) { st.textContent = "Publicar precisa do servidor: abra o Planning Lab pelo endereço do SIGEO."; return; }
  const e = estudo; e.publicacao ??= {}; e.publicacao.token ??= tokenNovo();
  try {
    const d = dadosDiretoria();
    const r = await fetch("api/dados/publicacoes/" + e.publicacao.token + ".json", { method: "PUT", body: JSON.stringify(d), credentials: "same-origin", headers: { "Content-Type": "application/json", "X-PlanningLab": "1" } });
    if (!r.ok) throw new Error("o servidor recusou (" + r.status + ")");
    e.publicacao.em = d.publicado; e.publicacao.cenario = d.cenario;
    await gravar(e); renderReverso(); status("publicado para a diretoria");
  } catch (err) { st.textContent = "Não publicou: " + err.message; }
}
async function revogarDiretoria() {
  const e = estudo, tok = e.publicacao?.token; if (!tok) return;
  if (servidor) await fetch("api/dados/publicacoes/" + tok + ".json", { method: "DELETE", credentials: "same-origin", headers: { "X-PlanningLab": "1" } });
  e.publicacao = null; await gravar(e); renderReverso(); status("link da diretoria desligado");
}

// ---------------------------------------------------------------- ligação com o restante do Planning Lab
document.querySelectorAll("#rAbas button").forEach(b => b.onclick = () => { rvUI.aba = b.dataset.a; renderReverso(); });
$("#novoRev").onclick = async () => {
  let base = lista.find(l => l.est.tipo === "reverso")?.est;
  if (!base) try { base = await (await fetch("Ecoparque_Quadras_Reverso_R01.json", { cache: "no-store" })).json(); } catch { }
  if (!base) { status("modelo do planejamento reverso não encontrado"); return; }
  const c = copia(base); c.id = id(); c.nome = "Planejamento reverso " + new Date().toLocaleDateString("pt-BR"); c.semente = undefined; c.publicacao = null; c.cenarios = c.cenarios || [];
  abrir(c); agendarSalvar();
};
