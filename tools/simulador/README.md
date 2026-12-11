# Planning Lab — Simulador de Sequência

Página única (`index.html` + `manifest.webmanifest` + `icone.svg`), sem build. Publicada no caminho
escondido do SIGEO (`/x/planninglab`), visível só para o e-mail liberado. Ver `docs/FERRAMENTA-PRIVADA.md`.

## Publicar
```bash
cd tools/simulador && zip -q ../../planninglab_simulador.zip index.html manifest.webmanifest icone.svg reverso-motor.js reverso-tela.js etapas-motor.js etapas-tela.js diretoria.html sementes.json *.json
# no Cloud Shell, com o zip e infra/publicar-planning-lab.sh:
bash publicar-planning-lab.sh planninglab_simulador.zip      # mantém /x/planninglab
```
Depois de publicar, recarregar com Cmd+Shift+R.

## Testar localmente
Abrir `index.html` no navegador (sem servidor os estudos ficam no navegador). Com servidor, os estudos vão para
`api/dados/simulador/*.json` (contêiner privado do SIGEO, prefixo `planning-lab-dados/`).

## Modelo de dados (estudo = várias alternativas)
- `estudo = { id, nome, origem?, alts: [Simulacao] }`
- `Simulacao`:
  - `equipes[]`: `{ id, nome, cor, formacao: [{ qtd, funcao }] }`
  - `etapas[]` na ordem de execução: `{ id, nome, unidade: apto|pav|torre, dias, diasT?: {torreId: dias}, equipe, qtd,
    regra: { tipo: apos|junto|torre, pav, espera }, modo: propria|terc, terc (R$ por unidade), cor }`
  - `torres[]`: `{ id, nome, pavimentos[], aptos, inicio, ciclo, lib?: [data por pavimento] }`
  - `sabado`, `compart` (torres dividem equipes), `feriados?[]`, `aPartirDe?` (data de status),
    `fixas?: { "torreId|pav|etapaId": [ini, fim, pct] }` (já iniciadas no cronograma),
    `custo: { base: dia|mes, diasMes, encargos, ociosidade }`

## Partes do código (index.html)
- `calcular(s)`: motor (linha de balanço por pavimento/apartamento/torre, equipes, regra de entrada, fixas)
- `calcCusto(s, r)`: própria (produtivo + dias parados) × terceirizada, por etapa, função e mês
- `lerProject` / `gruposRepetitivos` / `estudoDoProject`: importar .xml do MS Project
- `xmlDaAlternativa`: exportar a alternativa para o MS Project
- `render*`: telas (Prazo e sequência, Custo, comparação)

## Histórico
- 27/10: protótipo → link separado → substitui o Planning Lab no mesmo caminho; importar/exportar .xml do Project
  (QC R34: Torre B 10/05/27 igual ao cronograma; .xml exportado 100% coerente no motor do Planning Lab)
- 28/10: excluir etapas/equipes; custo (unitário + bônus por função), aba Custo, própria × terceirizada
- 03/11: custo retirado; o foco é dimensionar equipes (formação × quantidade) e o prazo; tabela "Equipes e prazo por etapa" com pessoas e dias

## Planejamento completo (estudo tipo `plano`)
Em "Importar do Project (.xml)", o botão **"Criar planejamento completo (todas as atividades)"** cria um estudo com
todas as atividades do cronograma (EAP, durações, datas, % concluído, datas reais, linhas de base 0 e 10, vínculos).
Cada atividade recebe uma especialidade (inferida pelo nome) e um número de equipes; a composição por especialidade
(funções por equipe e equipamentos com h/dia) gera homem-hora, horas-máquina, histograma e recursos por mês.
- Abas: Cronograma (árvore da EAP com filtros, expandir até o nível N, +/− nível, expandir/recolher tudo e edição em lote), Gantt (semana/mês/trimestre, linha de base, data de status, cor por especialidade ou situação, download .svg), Equipes e composições, Recursos por mês, Histograma.
- Exportar para o Project gera tarefas, vínculos, recursos (mão de obra e equipamentos) e atribuições com o trabalho.
- "Baixar planilha (.csv)" tira todas as linhas com a quantificação.
- As datas não são recalculadas: é o cronograma como está, quantificado.
- Versões e reprogramações: a versão 0 é o cronograma do arquivo; cada versão guarda só as alterações
  (% concluído, situação, duração, início/término, datas reais). "Gerar reprogramação" liga o recálculo
  pelos vínculos (FS/SS/FF/SF com lag) a partir da data de status; o que já começou mantém o início real,
  o resto vai para depois da data de status, e "não antecipar o planejado" segura o início do arquivo.
  A LB0 fica como referência. Aba Reprogramações compara as versões e lista as alterações.
- Linha de balanço e quadro pavimento × semana (mesmo gráfico do simulador), montados com os pacotes que se repetem nos pavimentos de cada torre. Edição da estrutura: nome, subir/descer, recuar/avançar nível, mover para outra EAP, incluir atividade ou subatividade, excluir, desfazer.
- Alternativas (estudos): alterações em lote por versão — duração em %, atrasar início, iniciar após,
  remover restrição, alterar/novo/remover vínculo (por EAP), paralisação, incerteza; premissas h/dia e sábado;
  capacidade por especialidade com nivelamento. Caminho crítico e folga (passagem de volta pelos vínculos).
- Reprogramações: quadro comparativo, grandes etapas por alternativa, curva S física (com LB0) e detalhe A × B.
- Riscos: Monte Carlo (triangular por grupo de incerteza; padrão −10/0/+30% por especialidade),
  P10/P50/P80/P90, chance de cumprir a LB0, tornado e índice de criticidade.

## 25/11 — Base novo Ecoparque
- Etapas que entram "junto" formam um grupo: a etapa seguinte espera o grupo inteiro terminar.
- Torre: "cobertura concluída em" (data); etapa: "só após a cobertura".
- `sementes.json` lista estudos que vêm no pacote; cada um entra uma vez no servidor e abre na primeira vez. Com o campo `semente` (revisão) maior, a nova versão substitui a que está no servidor.
- Estudo `Ecoparque_Base_novo_R01_simulador.json` (de Cronograma R00/R01): Base R01 (liberação = estrutura do
  pavimento + 5 acima, do R34; da pintura em diante só após a cobertura) e Cenário 1 (terceiros da pintura em
  diante com 2 equipes).
- Macroetapas (`et.macro`): cabeçalho na lista de etapas e linha de prazo por macroetapa. Etapa "de cima para baixo"
  (`et.descendo`); "depois de N pavimentos" conta no sentido da etapa anterior. Etapa por torre com datas fixas (`et.fixaT`).
- Estudo semente trocado por `Ecoparque_TorreA_Base_novo_R01_simulador.json` (só Torre A; fundação e estrutura do R34;
  contrapiso autonivelante e acabamentos de cima para baixo).
- Etapa com ordem personalizada de pavimentos (`et.ordemTxt`, ex. "5-0, 14-6") e "não antes de" por torre (`et.naoAntesT`).
- Planejamento completo (tipo `plano`) semente: `Ecoparque_TorreA_Planejamento_Base_novo_R01.json` — EAP Torre A › Fundação,
  Estrutura, Instalações e cinza, Acabamentos › pavimento › serviço; LB0 = Base R01; versões = Cenários 1 a 3 (datas pelo
  simulador de sequência). Linha de balanço do plano aceita pavimento com atividades soltas (cada atividade é um pacote).
- Etapa "depois de" (`et.dep`): a regra de entrada vale em relação a uma etapa escolhida (não só a anterior da lista).
- Torre A: recesso 16/12/26–03/01/27; Cenários 11 e 12 (exceção: tudo de cima para baixo, pavimentos livres em 26/11/26,
  fachadas N/S/L/O com 2 pintores e 60 dias úteis cada, após todas as janelas instaladas).
- Relatório para a obra (botão no topo): PDF pela impressão (A4 paisagem) ou Excel (.xlsx via SheetJS do cdnjs), configurável por
  torre, macroetapa e seções: linha de balanço, quadro pavimento × semana, pessoas por semana, equipes necessárias, sequência de
  execução, críticas e folgas (folga de cada etapa em cada pavimento, medida atrasando o item até mudar o término da torre),
  cronograma aberto por pavimento e quadro pavimento × etapa.

## 11/12 — Planejamento reverso (estudo tipo `reverso`)
Fundação e estrutura por quadra, de trás para frente: metas de fim da montagem por quadra → recursos necessários.
- `reverso-motor.js` (`window.Reverso`): motor diário (infra/canteiro → bate-estaca ou hélice → radier → montagem com grua puxada
  pela fábrica), calendário obra/fábrica (feriados, férias, chuva), busca reversa (recursos "livres" sobem até o teto pela
  prioridade: menor custo, menos contratações ou menos gruas; depois enxuga), gargalo, sensibilidade (−10%) e custos.
  Conferido com o estudo R13 (Python): R 21/11/2030, S1 01/12/2028, S2 15/10/2029, S3 11/10/2029 — iguais, com picos e estoque.
- `reverso-tela.js`: abas Metas e resultado · Rendimentos · Quadras e calendário · Cenários e custos · Link da diretoria.
- **Cenário de referência do Planning** (`estudo.ref`): os estudos do Planning são da Quadra C, que não faz parte deste
  estudo (sem as etapas de fundação e estrutura discutidas). Por isso a referência traz só o calendário (soma os feriados) e,
  se marcado, o ritmo de uma etapa (pav/semana) para a montagem. Nenhuma data de torre é copiada. Não altera o estudo de origem.
- Custos (fase 2): critério do R13 — custo adicional ao parque existente (gruas e equipes acima de 11, mobilizações, Petry
  R$ 12/m, guindaste da Guaracon, hélice E e L) + custo fixo das quadras em estrutura; itens sem preço ficam "a cotar".
- Link da diretoria: `diretoria.html` + `publicacoes/{token}.json` no histórico privado; servido pelo SIGEO em
  `{caminho}/d/{token}` (ver `docs/FERRAMENTA-PRIVADA.md`). Publicar de novo mantém o link; "Desligar link" apaga a publicação.
- Semente: `Ecoparque_Quadras_Reverso_R01.json` (10 quadras, datas da QA do PDF de 08/12 e da QJ do .xml, cenários R, S1–S3).

## 11/12 — Etapas das torres (estudo tipo `etapas`, depois da montagem)
- `etapas-motor.js` (`window.Etapas`): tarefas por torre × pavimento × etapa. "Sobe" vai atrás da estrutura (margem = pavimentos
  acima que já precisam estar montados); cobertura N dias corridos após o último pavimento (padrão 30); "desce" de cima para
  baixo depois da cobertura; "torre" (fachadas) depois da etapa de que dependem em todos os pavimentos. Etapas do mesmo grupo
  correm juntas; o grupo seguinte espera todas. Equipes em grupo único por disciplina (passam de torre e de quadra), sem limite
  por pavimento. Busca reversa: aumenta as disciplinas que mais esperam nas quadras atrasadas até cumprir as entregas e depois
  enxuga. Duração por tipologia: aptos/pav ÷ 8 (editável por tipologia + aptos/pav); fachadas pela altura (pav ÷ 15).
- Entrada: data de cada pavimento montado (`pavDias`, novo no `reverso-motor.js`) de um cenário escolhido do estudo de fundação
  e estrutura; modelo de etapas copiado de um cenário do Planning (C10); torres de exceção (Quadra C · Torre A) seguem um
  cenário do Planning com as datas reais lançadas lá — o motor não as altera, só soma as equipes delas no histograma.
- Tipologia/pavimentos/aptos por torre: aba Quadras e calendário do estudo de fundação e estrutura (`quadras[].torresCfg`).
- Link da diretoria (versão 2 do `diretoria.html`): três abas — visão geral por quadra e torre (com régua de data), fundação
  e estrutura, etapas das torres. A versão 1 (link do planejamento reverso) continua funcionando.
- Semente `Ecoparque_Quadras_Etapas_R01.json`: entregas C 30/06/27, A 30/06/28, F/B/J 30/12/28; vínculos a escolher.
