// Planning Lab — tela das Etapas das torres (estudo tipo "etapas"): depois da montagem, por pavimento.
// Lê as datas de cada pavimento montado de um cenário do estudo de fundação e estrutura (reverso) e o modelo de etapas
// do Planning (C10). Torres de exceção (Quadra C) seguem um cenário do Planning com as datas reais lançadas lá.
"use strict";
const Et = window.Etapas;
let ET = null;
const etUI = { aba: "entregas", timer: null, qLob: null };
const FAM = [
  ["Pedreiros (cinza, contrapiso, impermeabilização)", /pedreiro|ajudantes \(própria\)/i, "#0072B2"],
  ["Gesso e drywall", /gesseiro/i, "#009E73"],
  ["Hidráulica", /encanador/i, "#D55E00"],
  ["Elétrica", /eletricista/i, "#CC79A7"],
  ["Ar-condicionado", /ar condicionado/i, "#56B4E9"],
  ["Esquadrias, guarda-corpo, box e portas", /esquadria|serralheiro|box|portas/i, "#E69F00"],
  ["Revestimento e piso", /azulejista|piso/i, "#999933"],
  ["Pintura (interna e fachada)", /pintor/i, "#882255"],
  ["Móveis, eletro e limpeza", /móveis|moveis|eletro|limpeza/i, "#44AA99"],
];
const familia = nome => FAM.find(f => f[1].test(nome)) || ["Outras", null, "#888888"];
function mudouEt() { clearTimeout(etUI.timer); $("#eKpis").innerHTML = '<div class="kpi"><span>Calculando…</span><b>—</b></div>'; etUI.timer = setTimeout(() => recalcEtapas(true), 200); }

function modoEtapas(on) {
  $("#etapasT").hidden = !on;
  if (on) { $("#reverso").hidden = true; $("#plano").hidden = true; document.querySelector(".wrap > .grid").hidden = true; $("#alts").hidden = true; document.querySelector(".top > p").hidden = true; $("#tituloModo").textContent = "· etapas das torres (depois da montagem)"; }
}
function abrirEtapas(e) {
  estudo = e; modoEtapas(true); $("#eKpis").innerHTML = '<div class="kpi"><span>Calculando…</span><b>—</b></div>';
  renderEstudos(); lsSet("simulador:ultimo", e.id);
  setTimeout(() => recalcEtapas(false), 30);
}

// ---------------------------------------------------------------- entradas
function fonteEstrutura(e) {
  const x = lista.find(l => l.est.id === e.vinculo?.estudo)?.est;
  if (!x || x.tipo !== "reverso") return { erro: "Escolha o estudo de fundação e estrutura em Vínculos e torres." };
  if (!e.vinculo.cenario) return { erro: "Escolha o cenário de fundação e estrutura em Vínculos e torres.", x };
  if (e.vinculo.cenario === "atual") { const o = resultadoReverso(x); return Object.assign(o, { x, nome: "resultado atual de " + x.nome }); }
  const c = (x.cenarios || []).find(z => z.id === e.vinculo.cenario);
  if (!c) return { erro: "O cenário escolhido não existe mais no estudo de fundação e estrutura.", x };
  return Object.assign(simCenarioDe(x, c), { x, c, nome: c.nome });
}
// torre de exceção: datas de cada pavimento e etapa calculadas pelo próprio Planning (com o que já foi lançado como real)
function torreExcecao(e, ex) {
  const x = lista.find(l => l.est.id === ex.estudo)?.est;
  const base = { k: ex.q + "|" + ex.t, q: ex.q, t: ex.t, pav: ex.pav || 15, tip: ex.tip || "", meta: Et.num(e.entregas?.[ex.q]), excecao: [] };
  if (!x || !Array.isArray(x.alts)) return Object.assign(base, { erro: "estudo do Planning não encontrado" });
  if (ex.alt == null || !x.alts[ex.alt]) return Object.assign(base, { erro: "escolha o cenário do Planning" });
  const s = x.alts[ex.alt], ti = Math.max(0, s.torres.findIndex(t => t.id === ex.torre)), tw = s.torres[ti], r = calcular(s);
  const eqs = Object.fromEntries((s.equipes || []).map(q => [q.id, q]));
  const real = new Set(Object.entries(s.fixas || {}).filter(([k, v]) => k.startsWith(tw.id + "|") && (v[2] ?? 0) >= 100).map(([k]) => k));
  s.etapas.forEach((et, ei) => {
    if (/^(Fundação|Estrutura)$/i.test(et.macro || "")) return;
    let A = r.iniPav[ti]?.[ei] || [], B = r.fimPav[ti]?.[ei] || [];
    if (et.unidade === "torre" || et.regra?.tipo === "torre") { const i = A.findIndex(v => v != null && isFinite(v)); A = i < 0 ? [] : [Math.min(...A.filter(v => v != null && isFinite(v)))]; B = i < 0 ? [] : [Math.max(...B.filter(v => v != null && isFinite(v)))]; }
    A.forEach((a, p) => {
      if (a == null || B[p] == null || !isFinite(a) || !isFinite(B[p])) return;
      const ini = Et.num(iso(r.data(a))), fim = Et.num(iso(r.dataFim(B[p])));
      base.excecao.push({ disc: et.equipe, et: et.id, pav: p + 1, a: ini, b: fim, sem: !(eqs[et.equipe]?.formacao || []).some(f => f.qtd > 0), real: real.has(tw.id + "|" + p + "|" + et.id) });
    });
  });
  base.pav = tw.pavimentos?.length || base.pav; base.cob = Et.num(tw.cobertura) ?? null; base.cenario = s.nome; base.estudoNome = x.nome;
  return base;
}
function montarEtapas(e) {
  const F = fonteEstrutura(e);
  const ex = (e.excecoes || []).map(z => torreExcecao(e, z));
  const torres = [...ex.filter(t => !t.erro)];
  if (!F.erro) torres.push(...Et.torresDoReverso(F.ef, F.r, e.entregas, e.fatores || {}));
  const M = { inicio: F.ef?.inicio || "2026-12-07", cal: F.ef?.cal || {}, cobDias: e.cobDias ?? 30, etapas: e.modelo.etapas, disc: e.modelo.disc, torres };
  return { F, ex, M };
}
function recalcEtapas(salvar = true) {
  const e = estudo, { F, ex, M } = montarEtapas(e);
  let b = null;
  if (M.torres.length) {
    const N0 = Object.assign({}, e.equipes?.N || {});
    b = e.equipes?.modo === "fixo" ? (() => { const r = Et.simular(M, N0); return { N: N0, r, cumpre: r.atraso === 0 }; })() : Et.buscar(M, e.equipes?.piso || {}, { teto: e.equipes?.teto ?? 40 });
  }
  ET = { F, ex, M, b, r: b?.r };
  renderEtT();
  if (salvar) agendarSalvar();
}

// ---------------------------------------------------------------- tela
function renderEtT() {
  document.querySelectorAll("#eAbas button").forEach(b => b.classList.toggle("on", b.dataset.a === etUI.aba));
  const K = $("#eKpis"), C = $("#eConteudo"); K.replaceChildren(); C.replaceChildren();
  const kpi = (rot, val, sub, cls) => el("div", { class: "kpi" }, el("span", {}, rot), el("b", { class: cls || "" }, val, sub ? el("small", { class: "mut" }, sub) : null));
  if (ET.F.erro) C.append(el("div", { class: "rv-aviso" }, el("b", {}, "Falta o vínculo: "), ET.F.erro));
  for (const z of ET.ex.filter(t => t.erro)) C.append(el("div", { class: "rv-aviso", style: "margin-top:8px" }, el("b", {}, rotQ(z.q) + " · Torre " + z.t + ": "), z.erro + " (Vínculos e torres)."));
  const r = ET.r;
  if (r) {
    const Q = r.quadras, cm = Q.filter(q => q.meta != null && !q.excecao), ok = cm.filter(q => q.ok).length;
    const fim = Math.max(...Q.map(q => q.fim ?? 0)), ult = Q.find(q => q.fim === fim);
    const pk = picoGeral(r);
    K.append(kpi("Entregas no prazo", cm.length ? ok + " de " + cm.length : "sem metas", "", ok < cm.length ? "d-pior" : ""),
      kpi("Última entrega", fdn(fim || null), ult ? rotQ(ult.q) : ""), kpi("Equipes mobilizadas", nf(Object.values(ET.b.N).reduce((a, b) => a + b, 0)), "grupo único"),
      kpi("Pico em uso", nf(pk.eq), pk.mes ? pk.mes.split("-").reverse().join("/") : ""), kpi("Pico de pessoas", nf(pk.pes), ""),
      kpi("Estrutura de entrada", ET.F.nome ? ET.F.nome.split(" — ")[0].slice(0, 18) : "—", ""));
  }
  if (etUI.aba === "entregas") abaEntregas(C);
  else if (etUI.aba === "regras") abaRegras(C);
  else if (etUI.aba === "vinc") abaVinculos(C);
  else if (etUI.aba === "hist") abaHist(C);
  else abaDiretoriaEt(C);
}
const rotQ = q => ET?.F?.ef?.quadras?.find(x => x.q === q)?.nome || (estudo.excecoes || []).find(x => x.q === q)?.nome || "Quadra " + q;
function picoGeral(r) {
  const meses = {}, pes = {};
  for (const [d, m] of Object.entries(r.hist)) for (const [k, n] of Object.entries(m)) { meses[k] = (meses[k] || 0) + n; pes[k] = (pes[k] || 0) + n * (estudo.modelo.disc[d]?.pessoas || 0); }
  const k = Object.keys(meses).sort((a, b) => meses[b] - meses[a])[0];
  return { eq: k ? meses[k] : 0, mes: k, pes: Math.max(0, ...Object.values(pes)) };
}

function abaEntregas(C) {
  const e = estudo, r = ET.r; if (!r) return;
  const g = el("div", { class: "rv-grid" }), esq = el("div", { class: "col" }), dir = el("div", { class: "col" }); g.append(esq, dir); C.append(g);
  // metas de entrega
  const qs = r.quadras.map(q => q.q);
  const lm = qs.map(q => { const rq = r.quadras.find(x => x.q === q); return el("tr", {}, td(el("b", {}, rotQ(q))), td(campo(e.entregas, q, { tipo: "date", depois: mudouEt })),
    td(rq.excecao ? pill("segue o Planning", "ok") : rq.meta == null ? "" : rq.ok ? pill("+" + rq.folga + " d", "ok") : pill("−" + Math.abs(rq.folga ?? 0) + " d", "da"), "r")); });
  esq.append(el("section", { class: "panel" }, el("header", {}, el("h2", {}, "Entregas por quadra"), el("span", { class: "mut" }, "vazio = sem meta (usa as equipes que sobrarem)")), tabela(["Quadra", "Entrega", "Folga"], lm)));
  const eq = e.equipes ??= { modo: "livre", teto: 40, N: {} };
  const sM = el("select", {}, el("option", { value: "livre" }, "livre — a tela calcula"), el("option", { value: "fixo" }, "fixo — eu informo")); sM.value = eq.modo; sM.onchange = () => { eq.modo = sM.value; if (eq.modo === "fixo") eq.N = Object.assign({}, ET.b.N); mudouEt(); };
  esq.append(el("section", { class: "panel" }, el("header", {}, el("h2", {}, "Regras gerais")),
    tabela(["Item", "Valor"], [
      el("tr", {}, td("Cobertura após o último pavimento montado"), td(el("span", {}, campo(e, "cobDias", { w: "54px", depois: mudouEt }), " dias corridos"))),
      el("tr", {}, td("Equipes por disciplina"), td(sM)),
      el("tr", {}, td("Teto por disciplina (modo livre)"), td(campo(eq, "teto", { w: "54px", depois: mudouEt }))),
      el("tr", {}, td("Limite de equipes por pavimento"), td("sem limite; manda a dependência entre serviços")),
    ]),
    el("p", { class: "mut", style: "margin:6px 0 0" }, "Equipes em grupo único: passam de torre em torre e de quadra em quadra; não ficam paradas esperando frente.")));
  // resultado
  if (!ET.b.cumpre && r.quadras.some(q => q.meta != null && !q.excecao)) dir.append(el("div", { class: "rv-aviso" }, el("b", {}, "As entregas não fecham. "), "Atrasam: " + r.quadras.filter(q => !q.ok && !q.excecao).map(q => q.q + " (" + Math.abs(q.folga ?? 0) + " d)").join(", ") + ". " + (eq.modo === "fixo" ? "Passe as equipes para o modo livre ou aumente as que mais esperam." : "Aumente o teto por disciplina ou reveja as metas.")));
  const disc = Object.entries(ET.b.N).map(([d, n]) => ({ d, n, nome: e.modelo.disc[d]?.nome || d, pes: e.modelo.disc[d]?.pessoas || 0, pk: r.pico[d] })).sort((a, b) => b.n * b.pes - a.n * a.pes);
  const lin = disc.map(x => el("tr", {}, td(el("span", {}, el("i", { class: "rv-sq", style: "background:" + familia(x.nome)[2] }), x.nome)), td(nf(x.pes), "r mono"),
    td(eq.modo === "fixo" ? (() => { const i = el("input", { type: "number", min: 0, value: eq.N[x.d] ?? x.n, style: "width:54px" }); i.onchange = () => { eq.N[x.d] = +i.value; mudouEt(); }; return i; })() : el("b", { class: "mono" }, x.n), "r"),
    td(x.pk ? nf(x.pk.n) : "—", "r mono"), td(x.pk ? x.pk.mes.split("-").reverse().join("/") : "—"), td(x.pk ? x.pk.entra.split("-").reverse().join("/") : "—"), td(x.pk ? x.pk.sai.split("-").reverse().join("/") : "—"), td(nf(x.n * x.pes), "r mono")));
  dir.append(el("section", { class: "panel" }, el("header", {}, el("h2", {}, "Equipes por disciplina"), el("span", { class: "mut" }, "somando as quadras; pico em uso = maior número trabalhando ao mesmo tempo no mês")),
    el("div", { class: "scroll" }, tabela(["Disciplina", "Pessoas/equipe", "Equipes (grupo)", "Pico em uso*", "Mês do pico", "Entrar em", "Sair em", "Pessoas"], lin)),
    el("p", { class: "mut", style: "margin:6px 0 0" }, "* inclui as torres de exceção, que seguem as equipes do próprio cenário do Planning.")));
  const lq = r.quadras.map(q => el("tr", {}, td(el("b", {}, rotQ(q.q) + (q.excecao ? " · exceção" : ""))), td(fdn(q.cob)), td(fdn(q.fimCinza)), td(fdn(q.fimAcab)), td(el("b", {}, fdn(q.fim))), td(fdn(q.meta)),
    td(q.excecao ? pill("Planning", "ok") : q.meta == null ? "" : q.ok ? pill("+" + q.folga + " d", "ok") : pill("−" + Math.abs(q.folga ?? 0) + " d", "da"), "r")));
  dir.append(el("section", { class: "panel" }, el("header", {}, el("h2", {}, "Marcos por quadra"), el("span", { class: "mut" }, "cobertura pronta, fim das instalações e cinza (sobem), fim dos acabamentos (descem) e entrega")),
    el("div", { class: "scroll" }, tabela(["Quadra", "Cobertura pronta", "Fim da cinza", "Fim dos acabamentos", "Fim (com fachadas)", "Meta", "Folga"], lq))));
}

function abaRegras(C) {
  const e = estudo, M = e.modelo;
  const sel = (et) => { const s = el("select", {}, el("option", { value: "sobe" }, "sobe com a estrutura"), el("option", { value: "desce" }, "desce após a cobertura"), el("option", { value: "torre" }, "por torre")); s.value = et.sentido; s.onchange = () => { et.sentido = s.value; mudouEt(); }; return s; };
  const f6 = (e.fatores?.["3Q1V"] ?? 0.75), f4 = 0.5;
  const lin = M.etapas.map(et => el("tr", {}, td(et.grupo >= 100 ? "F" : et.grupo, "mono"), td(campo(et, "nome", { w: "320px", depois: mudouEt })), td(M.disc[et.disc]?.nome || "—", "mut"), td(nf(M.disc[et.disc]?.pessoas || 0), "r mono"),
    td(campo(et, "dias", { w: "54px", depois: mudouEt }), "r"), td(sel(et)), td(et.sentido === "sobe" ? campo(et, "margem", { w: "46px", depois: mudouEt }) : et.sentido === "torre" ? (M.etapas.find(z => z.id === et.dep)?.nome?.slice(0, 22) || "—") : "—"),
    td(nf(et.sentido === "torre" ? et.dias * 20 / 15 : et.dias * 0.75, 2), "r mono"), td(nf(et.sentido === "torre" ? et.dias * 20 / 15 : et.dias * f4, 2), "r mono")));
  C.append(el("section", { class: "panel" }, el("header", {}, el("h2", {}, "Etapas e regras"), el("span", { class: "mut" }, "modelo: " + (M.origem?.nome || "—") + " · editável; não altera o estudo de origem")),
    el("p", { class: "mut", style: "margin:0 0 8px" }, "Duração em dias úteis por pavimento para 8 apartamentos por pavimento; o fator da tipologia ajusta (6 aptos ×0,75 e 4 aptos ×0,5, editáveis em Vínculos e torres). Fachadas: pela altura (20 pav = 15 pav × 4/3). Margem: pavimentos acima que já precisam estar montados. Etapas do mesmo grupo correm juntas no pavimento; o grupo seguinte espera todas."),
    el("div", { class: "scroll" }, tabela(["Grupo", "Etapa", "Equipe (disciplina)", "Pessoas", "du/pav (8 ap)", "Sentido", "Margem / depende de", "6 ap ou 20 pav", "4 ap"], lin))));
}

function abaVinculos(C) {
  const e = estudo, v = e.vinculo ??= {};
  const revs = lista.filter(l => l.est.tipo === "reverso").map(l => l.est);
  const sE = el("select", {}, el("option", { value: "" }, "— escolha —"), ...revs.map(x => el("option", { value: x.id }, x.nome))); sE.value = v.estudo || ""; sE.onchange = () => { v.estudo = sE.value || null; v.cenario = null; mudouEt(); };
  const x = revs.find(z => z.id === v.estudo);
  const sC = el("select", {}, el("option", { value: "" }, "— escolha —"), el("option", { value: "atual" }, "resultado atual do estudo (metas e busca)"), ...((x?.cenarios) || []).map(c => el("option", { value: c.id }, c.nome + " · " + fdi(c.fim))));
  sC.value = v.cenario || ""; sC.onchange = () => { v.cenario = sC.value || null; mudouEt(); };
  const g = el("div", { class: "rv-grid" }), esq = el("div", { class: "col" }), dir = el("div", { class: "col" }); g.append(esq, dir); C.append(g);
  esq.append(el("section", { class: "panel" }, el("header", {}, el("h2", {}, "Fundação e estrutura (entrada)"), el("span", { class: "mut" }, "data de cada pavimento montado nas torres")),
    el("div", { class: "rv-form" }, el("label", {}, "Estudo", sE), el("label", {}, "Cenário", sC)),
    el("p", { class: "mut", style: "margin:6px 0 0" }, "Tipologia, pavimentos e apartamentos por torre são editados no estudo de fundação e estrutura (aba Quadras e calendário), para valer nas duas partes.")));
  // modelo de etapas
  const sims = lista.filter(l => Array.isArray(l.est.alts)).map(l => l.est);
  const mo = e.modelo.origem || {};
  const sM = el("select", {}, el("option", { value: "" }, "— escolha —"), ...sims.map(z => el("option", { value: z.id }, z.nome))); sM.value = mo.estudo || "";
  const zM = sims.find(z => z.id === sM.value);
  const sA = el("select", {}, ...((zM?.alts) || []).map((a, i) => el("option", { value: i }, a.nome.slice(0, 90)))); sA.value = mo.alt ?? 0;
  sM.onchange = () => { mo.estudo = sM.value; renderEtT(); };
  const origemMudou = zM && mo.alterado && zM.alterado && zM.alterado !== mo.alterado;
  esq.append(el("section", { class: "panel" }, el("header", {}, el("h2", {}, "Modelo de etapas"), el("span", { class: "mut" }, "cópia editável; o estudo de origem não muda")),
    el("div", { class: "rv-form" }, el("label", {}, "Estudo do Planning", sM), el("label", {}, "Cenário", sA)),
    el("p", { class: "mut", style: "margin:6px 0" }, "Em uso: " + (mo.nome || "—") + (mo.em ? " · copiado em " + new Date(mo.em).toLocaleDateString("pt-BR") : "")),
    origemMudou ? el("p", { class: "d-pior", style: "margin:0 0 6px" }, "A origem mudou depois da cópia. Recopie se quiser as mudanças.") : null,
    el("button", { class: "btn", onclick: ev => rvConfirma(ev.target.closest("section"), "Recopiar etapas, durações e equipes do cenário escolhido? As edições feitas no modelo serão substituídas.", "Recopiar", () => {
      const z = sims.find(q => q.id === sM.value), a = z?.alts?.[+sA.value]; if (!a) return;
      const m = Et.modeloDeAlt(a); e.modelo = Object.assign(m, { origem: { estudo: z.id, alt: +sA.value, nome: z.nome + " · " + a.nome.slice(0, 60), alterado: z.alterado || null, em: new Date().toISOString() } });
      mudouEt(); }) }, "Copiar etapas deste cenário")));
  // fatores por tipologia
  const tips = [...new Map((ET.M.torres || []).filter(t => !t.excecao).map(t => [t.chave, t])).values()];
  e.fatores ??= {};
  const lf = tips.map(t => el("tr", {}, td(t.tip), td(nf(t.appav), "r mono"),
    td((() => { const i = el("input", { type: "number", step: "0.05", value: e.fatores[t.chave] ?? "", placeholder: nf(t.appav / 8, 2), style: "width:64px" }); i.onchange = () => { if (i.value === "") delete e.fatores[t.chave]; else e.fatores[t.chave] = +i.value; mudouEt(); }; return i; })(), "r")));
  esq.append(el("section", { class: "panel" }, el("header", {}, el("h2", {}, "Fator de duração por tipologia"), el("span", { class: "mut" }, "vazio = aptos por pavimento ÷ 8")), tabela(["Tipologia", "Aptos/pav", "Fator"], lf)));
  // exceções
  const lx = (e.excecoes ??= []).map((z, i) => {
    const sx = el("select", {}, el("option", { value: "" }, "— estudo —"), ...sims.map(s => el("option", { value: s.id }, s.nome))); sx.value = z.estudo || ""; sx.onchange = () => { z.estudo = sx.value || null; z.alt = null; mudouEt(); };
    const zs = sims.find(s => s.id === z.estudo);
    const sa = el("select", {}, el("option", { value: "" }, "— cenário —"), ...((zs?.alts) || []).map((a, j) => el("option", { value: j }, a.nome.slice(0, 70)))); sa.value = z.alt ?? ""; sa.onchange = () => { z.alt = sa.value === "" ? null : +sa.value; mudouEt(); };
    const st = el("select", {}, ...((zs?.alts?.[0]?.torres) || []).map(t => el("option", { value: t.id }, t.nome))); st.value = z.torre || ""; st.onchange = () => { z.torre = st.value; mudouEt(); };
    const res = ET.ex.find(t => t.q === z.q && t.t === z.t);
    return el("tr", {}, td(campo(z, "nome", { w: "90px", depois: mudouEt })), td(campo(z, "t", { w: "36px", depois: mudouEt })), td(sx), td(sa), td(st),
      td(res?.erro ? pill(res.erro, "da") : res ? pill(res.excecao.filter(x => x.real).length + " concluídas", "ok") : ""),
      td(el("button", { class: "x", title: "excluir", onclick: () => { e.excecoes.splice(i, 1); mudouEt(); } }, "×")));
  });
  dir.append(el("section", { class: "panel" }, el("header", {}, el("h2", {}, "Torres de exceção — seguem o Planning"), el("span", { class: "mut" }, "datas reais lançadas no Planning + o restante na sequência do cenário escolhido; o motor não muda nada nelas"),
    el("button", { class: "btn sm", onclick: () => { e.excecoes.push({ q: "C", nome: "Quadra C", t: "B", estudo: null, alt: null, torre: null }); mudouEt(); } }, "+ Torre")),
    el("div", { class: "scroll" }, tabela(["Quadra", "Torre", "Estudo do Planning", "Cenário", "Torre no Planning", "Situação", ""], lx)),
    el("p", { class: "mut", style: "margin:6px 0 0" }, "As equipes dessas torres contam no total por disciplina nas datas do Planning; as demais quadras usam o que sobrar.")));
  // torres de entrada
  const lt = (ET.M.torres || []).map(t => el("tr", {}, td(rotQ(t.q)), td("Torre " + t.t), td(t.tip || "—"), td(nf(t.pav), "r mono"), td(t.excecao ? "Planning" : nf(t.fator, 2), "r mono"),
    td(t.excecao ? "—" : fdn(t.pavLib?.[0])), td(t.excecao ? "—" : fdn(t.fimMont)), td(fdn(t.meta))));
  dir.append(el("section", { class: "panel" }, el("header", {}, el("h2", {}, "Torres consideradas"), el("span", { class: "mut" }, "1º pavimento montado e fim da montagem vêm do cenário de entrada")),
    el("div", { class: "scroll", style: "max-height:520px" }, tabela(["Quadra", "Torre", "Tipologia", "Pav", "Fator", "1º pav montado", "Fim da montagem", "Entrega"], lt))));
}

// ---------------------------------------------------------------- histograma e linha de balanço por pavimento
function histSvg(r, largura = 1080) {
  const fam = {}; const meses = new Set();
  for (const [d, m] of Object.entries(r.hist)) { const f = familia(estudo.modelo.disc[d]?.nome || ""); for (const [k, n] of Object.entries(m)) { meses.add(k); ((fam[f[0]] ??= { cor: f[2], v: {} }).v[k] = (fam[f[0]].v[k] || 0) + n); } }
  const ms = [...meses].sort(); if (!ms.length) return "";
  const tot = ms.map(m => Object.values(fam).reduce((s, f) => s + (f.v[m] || 0), 0)), mx = Math.max(...tot, 1);
  const H = 220, bw = (largura - 40) / ms.length, o = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${largura} ${H + 76}" width="100%" style="font-family:IBM Plex Sans,Arial,sans-serif">`];
  ms.forEach((m, i) => {
    let y = H + 8;
    for (const [nome, f] of Object.entries(fam)) { const v = f.v[m] || 0; if (!v) continue; const h = v / mx * H; y -= h; o.push(`<rect x="${(34 + i * bw).toFixed(1)}" y="${y.toFixed(1)}" width="${Math.max(1, bw - 1.5).toFixed(1)}" height="${h.toFixed(1)}" fill="${f.cor}"><title>${m.split("-").reverse().join("/")} · ${escXml(nome)}: ${v}</title></rect>`); }
    if (m.endsWith("-01")) o.push(`<line x1="${(34 + i * bw).toFixed(1)}" x2="${(34 + i * bw).toFixed(1)}" y1="8" y2="${H + 12}" stroke="currentColor" stroke-opacity=".25"/><text x="${(36 + i * bw).toFixed(1)}" y="${H + 24}" font-size="11" fill="currentColor">${m.slice(0, 4)}</text>`);
  });
  o.push(`<text x="0" y="14" font-size="10" fill="currentColor">${mx}</text><text x="0" y="${H + 8}" font-size="10" fill="currentColor">0</text>`);
  let lx = 34, ly = H + 38; for (const [nome, f] of Object.entries(fam)) { const w = 22 + nome.length * 5.2; if (lx + w > largura) { lx = 34; ly += 15; } o.push(`<rect x="${lx}" y="${ly}" width="10" height="10" fill="${f.cor}"/><text x="${lx + 13}" y="${ly + 9}" font-size="10" fill="currentColor">${escXml(nome)}</text>`); lx += w; }
  o.push("</svg>"); return o.join("");
}
// linha de balanço por pavimento de uma quadra: montagem, 1ª etapa que sobe, última que sobe, acabamentos (descem)
function lobPavSvg(q) {
  const r = ET.r, ts = r.torres.filter(t => t.q === q); if (!ts.length) return "";
  const E = r.E, sobe = estudo.modelo.etapas.filter(e => e.sentido === "sobe"), desce = estudo.modelo.etapas.filter(e => e.sentido === "desce");
  const s1 = new Set(sobe.filter(e => e.grupo === Math.min(...sobe.map(z => z.grupo))).map(e => e.id)), sN = new Set(sobe.filter(e => e.grupo === Math.max(...sobe.map(z => z.grupo))).map(e => e.id));
  const dN = new Set(desce.filter(e => e.grupo === Math.max(...desce.map(z => z.grupo))).map(e => e.id));
  const tw = ET.M.torres;
  const linhas = ts.map(t => {
    const by = (ids, pav) => { const v = t.tasks.filter(x => ids.has(x.et) && x.pav === pav && x.fim != null).map(x => x.fim); return v.length ? E.Dfim(Math.max(...v)) : null; };
    const src = tw.find(z => z.k === t.k);
    return { t: t.t, P: t.pav, M: Array.from({ length: t.pav }, (_, i) => src?.pavLib?.[i] ?? null), A: Array.from({ length: t.pav }, (_, i) => by(s1, i + 1)), B: Array.from({ length: t.pav }, (_, i) => by(sN, i + 1)), C: Array.from({ length: t.pav }, (_, i) => by(dN, i + 1)), cob: t.cob };
  });
  const all = linhas.flatMap(l => [...l.M, ...l.A, ...l.B, ...l.C]).filter(v => v != null); if (!all.length) return "";
  const x0 = Math.min(...all) - 10, x1 = Math.max(...all) + 10, P = Math.max(...linhas.map(l => l.P));
  const W = 1080, H = 300, X = d => 40 + (d - x0) / (x1 - x0) * (W - 60), Y = p => 16 + (P - p) / Math.max(1, P - 1) * (H - 40);
  const o = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H + 40}" width="100%" style="font-family:IBM Plex Sans,Arial,sans-serif">`];
  for (let d = x0; d <= x1; d++) { const dt = new Date(d * 864e5); if (dt.getUTCDate() === 1 && dt.getUTCMonth() % 2 === 0) o.push(`<line x1="${X(d).toFixed(1)}" x2="${X(d).toFixed(1)}" y1="10" y2="${H - 20}" stroke="currentColor" stroke-opacity=".15"/><text x="${(X(d) + 2).toFixed(1)}" y="${H - 6}" font-size="10" fill="currentColor">${String(dt.getUTCMonth() + 1).padStart(2, "0")}/${String(dt.getUTCFullYear()).slice(2)}</text>`); }
  for (let p = 1; p <= P; p += Math.max(1, Math.round(P / 8))) o.push(`<text x="2" y="${(Y(p) + 3).toFixed(1)}" font-size="9" fill="currentColor">${p}º</text>`);
  const pl = (arr, cor, w = 2.4) => { const pts = arr.map((d, i) => d == null ? null : `${X(d).toFixed(1)},${Y(i + 1).toFixed(1)}`).filter(Boolean); return pts.length > 1 ? `<polyline points="${pts.join(" ")}" fill="none" stroke="${cor}" stroke-width="${w}"/>` : ""; };
  for (const l of linhas) {
    o.push(pl(l.M, "#009E73", 3), pl(l.A, "#56B4E9"), pl(l.B, "#0072B2"), pl(l.C, "#E69F00", 3));
    if (l.cob) o.push(`<rect x="${X(l.cob - (estudo.cobDias ?? 30)).toFixed(1)}" y="6" width="${(X(l.cob) - X(l.cob - (estudo.cobDias ?? 30))).toFixed(1)}" height="6" fill="#555"><title>Cobertura · Torre ${escXml(l.t)}</title></rect>`);
    const m0 = l.M.find(v => v != null) ?? l.A.find(v => v != null); if (m0 != null) o.push(`<text x="${(X(m0) - 4).toFixed(1)}" y="${(Y(1) + 14).toFixed(1)}" font-size="10" fill="currentColor">${escXml(l.t)}</text>`);
  }
  const meta = r.quadras.find(z => z.q === q)?.meta; if (meta != null && meta <= x1) o.push(`<line x1="${X(meta).toFixed(1)}" x2="${X(meta).toFixed(1)}" y1="8" y2="${H - 20}" stroke="#b3261e" stroke-width="1.5" stroke-dasharray="4 3"/>`);
  const lg = [["#009E73", "Montagem"], ["#56B4E9", "1ª etapa que sobe"], ["#0072B2", "Última etapa que sobe"], ["#555", "Cobertura"], ["#E69F00", "Acabamentos (descem, fim)"], ["#b3261e", "Entrega (meta)"]];
  let lx = 40; for (const [c, t] of lg) { o.push(`<rect x="${lx}" y="${H + 20}" width="12" height="6" fill="${c}"/><text x="${lx + 16}" y="${H + 27}" font-size="10" fill="currentColor">${t}</text>`); lx += 30 + t.length * 5.3; }
  o.push("</svg>"); return o.join("");
}
function abaHist(C) {
  const r = ET.r; if (!r) return;
  const h = el("div", { class: "rv-lob" }); h.innerHTML = histSvg(r);
  C.append(el("section", { class: "panel" }, el("header", {}, el("h2", {}, "Equipes em uso por disciplina, mês a mês"), el("span", { class: "mut" }, "todas as quadras, incluindo as torres de exceção")), h));
  const qs = r.quadras.map(q => q.q); etUI.qLob ??= qs.find(q => !r.quadras.find(z => z.q === q).excecao) || qs[0];
  const s = el("select", {}, ...qs.map(q => el("option", { value: q }, rotQ(q)))); s.value = etUI.qLob; s.onchange = () => { etUI.qLob = s.value; renderEtT(); };
  const l = el("div", { class: "rv-lob" }); l.innerHTML = lobPavSvg(etUI.qLob);
  C.append(el("section", { class: "panel", style: "margin-top:14px" }, el("header", {}, el("h2", {}, "Linha de balanço por pavimento"), s, el("span", { class: "mut" }, "cada linha é uma torre; eixo vertical = pavimento")), l));
}

// ---------------------------------------------------------------- link da diretoria (três abas: visão geral, fundação e estrutura, etapas)
function abaDiretoriaEt(C) {
  const e = estudo, pub = e.publicacao;
  const chk = el("input", { type: "checkbox" }); chk.checked = !!e.verCusto; chk.onchange = () => { e.verCusto = chk.checked; agendarSalvar(); };
  const lDec = (e.decisoes ??= []).map((d, i) => el("tr", {}, td(campo(d, "t", { w: "100%", depois: agendarSalvar })), td(campo(d, "ate", { tipo: "date", depois: agendarSalvar })), td(campo(d, "dono", { w: "120px", depois: agendarSalvar })),
    td(el("button", { class: "x", onclick: () => { e.decisoes.splice(i, 1); agendarSalvar(); renderEtT(); } }, "×"))));
  const st = el("p", { class: "mut", id: "etPubSt" }, pub?.em ? "Última publicação: " + new Date(pub.em).toLocaleString("pt-BR") : "Ainda não publicado.");
  C.append(el("section", { class: "panel" }, el("header", {}, el("h2", {}, "Link fixo da diretoria"), el("span", { class: "mut" }, "somente leitura, com três abas: visão geral, fundação e estrutura, etapas das torres")),
    el("div", { class: "cfg" }, el("label", {}, chk, "mostrar custos da fundação e estrutura")),
    el("div", { class: "cfg", style: "margin-top:10px" },
      el("button", { class: "btn pri", onclick: publicarEtapas }, pub?.token ? "Atualizar o que a diretoria vê" : "Criar link e publicar"),
      pub?.token ? el("button", { class: "btn", onclick: ev => rvConfirma(ev.target.closest("section"), "Desligar o link atual? Quem tiver o link deixa de ver; um novo link será diferente.", "Desligar", revogarEtapas) }, "Desligar link") : null,
      pub?.token ? el("a", { class: "btn", href: linkDiretoria(pub.token), target: "_blank", rel: "noopener" }, "Abrir como a diretoria vê") : null),
    pub?.token ? el("div", { class: "rv-link" }, el("code", {}, linkDiretoria(pub.token)), el("button", { class: "btn sm", onclick: () => { navigator.clipboard?.writeText(linkDiretoria(pub.token)); st.textContent = "Link copiado."; } }, "Copiar link")) : null,
    st, servidor ? null : el("p", { class: "d-pior" }, "Sem servidor: o link só funciona com o Planning Lab aberto pelo endereço do SIGEO.")));
  C.append(el("section", { class: "panel", style: "margin-top:14px" }, el("header", {}, el("h2", {}, "Decisões pendentes"), el("button", { class: "btn sm", onclick: () => { e.decisoes.push({ t: "Nova decisão", ate: null, dono: "" }); agendarSalvar(); renderEtT(); } }, "+ Decisão")),
    tabela(["Decisão", "Até", "Responsável", ""], lDec)));
}
function dadosDiretoriaEtapas() {
  const e = estudo, r = ET.r, F = ET.F;
  if (!r || F.erro) throw new Error("complete os vínculos antes de publicar");
  const Q = r.quadras, cm = Q.filter(q => q.meta != null && !q.excecao), pk = picoGeral(r);
  const quadInfo = q => F.ef.quadras.find(x => x.q === q);
  // visão geral: quadras e torres, com as datas de cada fase
  const geral = Q.map(q => {
    const qi = quadInfo(q.q), ts = r.torres.filter(t => t.q === q.q);
    return { q: q.q, nome: rotQ(q.q), tip: qi ? qi.tip : (ET.ex.find(x => x.q === q.q)?.tip || ""), meta: Et.iso(q.meta), fim: Et.iso(q.fim), ok: q.ok, folga: q.folga, excecao: q.excecao,
      torres: ts.map(t => { const d = F.r.T[t.k]; return { t: t.t, pav: t.pav, ei: Et.iso(d?.ei), ef: Et.iso(d?.ef), ri: Et.iso(d?.ri), rf: Et.iso(d?.rf), si: Et.iso(d?.si), sf: Et.iso(d?.sf), cob: Et.iso(t.cob), cinza: Et.iso(t.fimCinza), acab: Et.iso(t.fimAcab), fim: Et.iso(t.fim), excecao: t.excecao }; }) };
  });
  // fundação e estrutura (mesmo conteúdo do link próprio daquele estudo)
  const ef = F.ef, rf = F.r, Kf = Rv.custos(ef, rf), cmf = rf.quadras.filter(q => q.meta != null);
  const fund = {
    cenario: F.nome, kpis: [{ rot: "Fim da montagem", val: fdn(rf.fim) }, { rot: "Metas de montagem", val: cmf.length ? cmf.filter(q => q.ok).length + " de " + cmf.length : "—" }, { rot: "Pico de gruas", val: nf(rf.picoG) }, { rot: "Pico de estoque", val: nf(rf.picoS) + " aptos" }, { rot: "Fábrica", val: nf(rf.p.ph, 1) + " pallets/h" }],
    marcos: rf.quadras.map(q => ({ quadra: q.nome, infra: q.infra ? fdn(q.infra[0]) + " a " + fdn(q.infra[1]) : "executada/plano", estacas: q.ei ? fdn(q.ei) + " a " + fdn(q.ef) : "—", inicio: fdn(q.si), fim: fdn(q.sf), meta: fdn(q.meta), folga: q.folga, ok: q.ok, temMeta: q.meta != null })),
    necessidades: necessidades(ef, F.b).map(n => ({ rot: n.rot, hoje: String(n.hoje), nec: String(n.nec), entra: n.entra, sai: n.sai, sit: n.sit, cls: n.cls })),
    lob: lobSvg(ef, rf), custos: e.verCusto ? { adicional: Kf.adicional, fixo: Kf.fixo, itens: Kf.itens.map(x => ({ grupo: x.grupo, rot: x.rot, qtd: x.qtd, un: x.un, total: x.total })) } : null,
  };
  const disc = Object.entries(ET.b.N).map(([d, n]) => ({ nome: e.modelo.disc[d]?.nome || d, pessoas: e.modelo.disc[d]?.pessoas || 0, equipes: n, pico: r.pico[d]?.n ?? 0, entra: r.pico[d]?.entra || null, sai: r.pico[d]?.sai || null })).sort((a, b) => b.equipes * b.pessoas - a.equipes * a.pessoas);
  const etapas = {
    modelo: e.modelo.origem?.nome || "", kpis: [{ rot: "Entregas no prazo", val: cm.length ? cm.filter(q => q.ok).length + " de " + cm.length : "—" }, { rot: "Última entrega", val: fdn(Math.max(...Q.map(q => q.fim ?? 0)) || null) }, { rot: "Equipes mobilizadas", val: nf(Object.values(ET.b.N).reduce((a, b) => a + b, 0)) }, { rot: "Pico de pessoas", val: nf(pk.pes) }],
    entregas: Q.map(q => ({ nome: rotQ(q.q), cob: fdn(q.cob), cinza: fdn(q.fimCinza), acab: fdn(q.fimAcab), fim: fdn(q.fim), meta: fdn(q.meta), folga: q.folga, ok: q.ok, excecao: q.excecao, temMeta: q.meta != null })),
    disciplinas: disc, hist: histSvg(r, 1180), lobs: Q.filter(q => !q.excecao).map(q => ({ nome: rotQ(q.q), svg: lobPavSvg(q.q) })),
  };
  return { v: 2, titulo: e.nome, cenario: F.nome + " · " + (e.modelo.origem?.nome || "").split(" · ").pop(), publicado: new Date().toISOString(), base: F.ef.inicio,
    kpis: [{ rot: "Quadras / torres", val: Q.length + " / " + r.torres.length }, { rot: "Fim da última montagem", val: fdn(rf.fim) }, { rot: "Última entrega", val: fdn(Math.max(...Q.map(q => q.fim ?? 0)) || null) },
      { rot: "Entregas no prazo", val: cm.length ? cm.filter(q => q.ok).length + " de " + cm.length : "—" }, { rot: "Pico de gruas", val: nf(rf.picoG) }, { rot: "Pico de equipes (etapas)", val: nf(pk.eq) }],
    geral, fund, etapas, decisoes: (e.decisoes || []).map(d => ({ t: d.t, ate: d.ate, dono: d.dono })), cenarios: (F.x?.cenarios || []).map(c => ({ nome: c.nome, fim: c.fim, metas: c.metasN ? c.metasOk + " de " + c.metasN : "—", resumo: c.resumo, custo: e.verCusto ? c.custo : null, vigente: c.id === e.vinculo?.cenario })) };
}
async function publicarEtapas() {
  const st = $("#etPubSt");
  if (!servidor) { st.textContent = "Publicar precisa do servidor: abra o Planning Lab pelo endereço do SIGEO."; return; }
  const e = estudo; e.publicacao ??= {}; e.publicacao.token ??= tokenNovo();
  try {
    const d = dadosDiretoriaEtapas();
    const r = await fetch("api/dados/publicacoes/" + e.publicacao.token + ".json", { method: "PUT", body: JSON.stringify(d), credentials: "same-origin", headers: { "Content-Type": "application/json", "X-PlanningLab": "1" } });
    if (!r.ok) throw new Error("o servidor recusou (" + r.status + ")");
    e.publicacao.em = d.publicado; await gravar(e); renderEtT(); status("publicado para a diretoria");
  } catch (err) { st.textContent = "Não publicou: " + err.message; }
}
async function revogarEtapas() {
  const e = estudo, tok = e.publicacao?.token; if (!tok) return;
  if (servidor) await fetch("api/dados/publicacoes/" + tok + ".json", { method: "DELETE", credentials: "same-origin", headers: { "X-PlanningLab": "1" } });
  e.publicacao = null; await gravar(e); renderEtT(); status("link da diretoria desligado");
}

document.querySelectorAll("#eAbas button").forEach(b => b.onclick = () => { etUI.aba = b.dataset.a; renderEtT(); });
$("#novoEtapas").onclick = async () => {
  let base = lista.find(l => l.est.tipo === "etapas")?.est;
  if (!base) try { base = await (await fetch("Ecoparque_Quadras_Etapas_R01.json", { cache: "no-store" })).json(); } catch { }
  if (!base) { status("modelo das etapas não encontrado"); return; }
  const c = copia(base); c.id = id(); c.nome = "Etapas das torres " + new Date().toLocaleDateString("pt-BR"); delete c.semente; c.publicacao = null;
  abrir(c); agendarSalvar();
};
