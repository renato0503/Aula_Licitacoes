/**
 * Recebe as entregas das atividades do curso e grava no Google Planilhas.
 * Substitui o Encontro2.gs: atende às duas atividades com a MESMA URL /exec.
 *
 *   e2   → atividades/encontro2.html  → aba "Encontro 2 - Entregas"          (1º fim de semana)
 *   fds2 → atividades/fim-de-semana-2.html → aba "Fim de semana 2 - Entregas" (2º fim de semana)
 *
 * Como atualizar sem mudar a URL que os alunos já usam:
 *  1. Em script.google.com, abra o projeto que hoje tem o Encontro2.gs.
 *  2. Apague o código antigo e cole este arquivo inteiro. Salve.
 *  3. Selecione a função "configurar", clique em Executar (cria a aba nova).
 *  4. Implantar > Gerenciar implantações > lápis (editar) > Versão: Nova versão > Implantar.
 *     A URL continua a mesma. Não use "Nova implantação", que gera outra URL.
 *
 * Envios sem o campo "atividade" são tratados como "e2", então a página antiga
 * continua funcionando do jeito que está.
 */

const PLANILHA_ID = '1JKyzoGyGuOVBllJCDDSpjdJ-tB3z3CFgtQDkE8Qa0To';
const FUSO = 'America/Cuiaba';
const LIMITE_CARACTERES = 8000;

const CABECALHO_FIXO = ['Data/hora', 'Protocolo', 'ID do envio', 'Versão'];
const COL_PROTOCOLO = 2;
const COL_ID_ENVIO = 3;
const COL_EMAIL = 6;

// [nome do campo no formulário, título da coluna]. Nome e e-mail devem ser os primeiros.
const ATIVIDADES = {
  e2: {
    aba: 'Encontro 2 - Entregas',
    prefixo: 'E2-',
    urls: ['a2_link'],
    campos: [
      ['nome', 'Nome'],
      ['email', 'E-mail'],
      ['a1_problema', 'A1 - Problema a resolver'],
      ['a1_alternativas', 'A1 - Soluções alternativas'],
      ['a1_solucao', 'A1 - Solução escolhida e justificativa'],
      ['a1_elementos_etp', 'A1 - Elementos obrigatórios do ETP'],
      ['a1_parcelamento', 'A1 - Lote único ou parcelar'],
      ['a1_parcelamento_justificativa', 'A1 - Por quê (parcelamento)'],
      ['a1_fontes_precos', 'A1 - Fontes da pesquisa de preços'],
      ['a1_modalidade', 'A1 - Modalidade'],
      ['a1_criterio', 'A1 - Critério de julgamento'],
      ['a1_risco1', 'A1 - Risco 1'],
      ['a1_risco1_responsavel', 'A1 - Quem assume o risco 1'],
      ['a1_risco2', 'A1 - Risco 2'],
      ['a1_risco2_responsavel', 'A1 - Quem assume o risco 2'],
      ['a1_risco3', 'A1 - Risco 3'],
      ['a1_risco3_responsavel', 'A1 - Quem assume o risco 3'],
      ['a1_mitigacao', 'A1 - Como mitigar um dos riscos'],
      ['a2_link', 'A2 - Link do edital'],
      ['a2_orgao', 'A2 - Órgão'],
      ['a2_objeto', 'A2 - Objeto'],
      ['a2_modalidade', 'A2 - Modalidade'],
      ['a2_criterio', 'A2 - Critério de julgamento'],
      ['a2_elementos_edital', 'A2 - Elementos do edital (art. 25)'],
      ['a2_etp_tr', 'A2 - ETP e TR'],
      ['a2_hab_juridica', 'A2 - Habilitação jurídica'],
      ['a2_hab_tecnica', 'A2 - Habilitação técnica'],
      ['a2_hab_fiscal', 'A2 - Habilitação fiscal, social e trabalhista'],
      ['a2_hab_economica', 'A2 - Habilitação econômico-financeira'],
      ['a2_ponto', 'A2 - Ponto restritivo ou questionável'],
      ['a2_ponto_porque', 'A2 - Por quê (ponto questionável)'],
    ],
  },
  fds2: {
    aba: 'Fim de semana 2 - Entregas',
    prefixo: 'F2-',
    urls: ['f2_fonte_link'],
    campos: [
      ['nome', 'Nome'],
      ['email', 'E-mail'],
      ['f1_gama', 'A1 - Proposta da Gama (inexequibilidade)'],
      ['f1_empate', 'A1 - Empate ficto: conta e consequência'],
      ['f1_vencedor', 'A1 - Vencedor e próximo passo do rito'],
      ['f1_recurso', 'A1 - Recurso da Alfa: como e quando'],
      ['f1_eficacia', 'A1 - Condição de eficácia do contrato'],
      ['f1_aditivo', 'A1 - Aditivo de 100 cadeiras'],
      ['f1_recebimento', 'A1 - Cadeiras quebradas: o que o fiscal faz'],
      ['f1_infracao', 'A1 - Infração cometida'],
      ['f1_sancao', 'A1 - Sanção e dosimetria'],
      ['f1_prazos', 'A1 - Prazos de defesa e recurso'],
      ['f2_municipio', 'A2 - Município'],
      ['f2_fonte_link', 'A2 - Link do RGF ou relatório fiscal'],
      ['f2_periodo', 'A2 - Período do relatório'],
      ['f2_rcl', 'A2 - Receita corrente líquida'],
      ['f2_pessoal', 'A2 - Despesa com pessoal do Executivo'],
      ['f2_percentual', 'A2 - Percentual da RCL'],
      ['f2_faixa', 'A2 - Faixa da LRF'],
      ['f2_consequencias', 'A2 - O que a LRF determina nessa faixa'],
      ['f2_pncp', 'A2 - Contratos no PNCP'],
      ['f2_portal', 'A2 - Portal da transparência'],
      ['f2_lai_canal', 'A2 - Canal da LAI'],
      ['f2_pedido_lai', 'A2 - Pedido de acesso à informação'],
      ['f2_melhoria', 'A2 - Melhoria recomendada'],
    ],
  },
};

/** Execute uma vez pelo editor: autoriza o acesso e cria as abas de entregas. */
function configurar() {
  Object.keys(ATIVIDADES).forEach(function (id) {
    console.log('Aba pronta: ' + obterAba_(ATIVIDADES[id]).getName());
  });
}

function doGet() {
  return responder_({ ok: true, servico: 'Entregas das atividades', atividades: Object.keys(ATIVIDADES) });
}

function doPost(e) {
  let dados;
  try {
    dados = JSON.parse(e.postData.contents);
  } catch (erro) {
    return responder_({ ok: false, erro: 'Os dados enviados não puderam ser lidos.' });
  }

  const idAtividade = dados && typeof dados.atividade === 'string' ? dados.atividade : 'e2';
  const atividade = ATIVIDADES[idAtividade];
  if (!atividade) return responder_({ ok: false, erro: 'Atividade desconhecida.' });

  const problemas = validar_(dados, atividade);
  if (problemas.length) {
    return responder_({ ok: false, erro: 'Revise os campos indicados.', campos: problemas });
  }

  const trava = LockService.getScriptLock();
  if (!trava.tryLock(30000)) {
    return responder_({ ok: false, erro: 'Muitos envios ao mesmo tempo. Tente novamente em instantes.' });
  }
  try {
    return responder_(gravar_(dados, atividade));
  } catch (erro) {
    console.error(erro);
    return responder_({ ok: false, erro: 'Não foi possível gravar sua entrega. Tente novamente.' });
  } finally {
    trava.releaseLock();
  }
}

function validar_(dados, atividade) {
  const problemas = [];
  if (!dados || typeof dados !== 'object') return ['Dados do formulário'];

  atividade.campos.forEach(function (campo) {
    const valor = dados[campo[0]];
    if (typeof valor !== 'string' || !valor.trim() || valor.length > LIMITE_CARACTERES) {
      problemas.push(campo[1]);
    }
  });
  if (typeof dados.email === 'string' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(dados.email.trim())) {
    problemas.push('E-mail (formato inválido)');
  }
  (atividade.urls || []).forEach(function (nome) {
    if (typeof dados[nome] === 'string' && !/^https?:\/\/\S+$/i.test(dados[nome].trim())) {
      const campo = atividade.campos.filter(function (c) { return c[0] === nome; })[0];
      problemas.push((campo ? campo[1] : nome) + ' (endereço inválido)');
    }
  });
  if (typeof dados.envioId !== 'string' || !/^[a-z0-9]{8,64}$/i.test(dados.envioId)) {
    problemas.push('Identificador do envio');
  }
  return problemas;
}

function gravar_(dados, atividade) {
  const aba = obterAba_(atividade);
  const email = dados.email.trim().toLowerCase();
  const agora = new Date();
  let versao = 1;

  const ultimaLinha = aba.getLastRow();
  if (ultimaLinha > 1) {
    const anteriores = aba.getRange(2, 1, ultimaLinha - 1, COL_EMAIL).getValues();
    for (let i = 0; i < anteriores.length; i++) {
      // O mesmo envio chegou de novo (ex.: a resposta anterior se perdeu na rede).
      if (anteriores[i][COL_ID_ENVIO - 1] === dados.envioId) {
        return { ok: true, protocolo: anteriores[i][COL_PROTOCOLO - 1], versao: anteriores[i][3], repetido: true };
      }
      if (String(anteriores[i][COL_EMAIL - 1]).trim().toLowerCase() === email) versao++;
    }
  }

  const protocolo = atividade.prefixo + Utilities.getUuid().slice(0, 8).toUpperCase();
  const dataHora = Utilities.formatDate(agora, FUSO, 'dd/MM/yyyy HH:mm:ss');
  const respostas = atividade.campos.map(function (campo) {
    return campo[0] === 'email' ? textoSeguro_(email) : textoSeguro_(dados[campo[0]].trim());
  });

  aba.appendRow([dataHora, protocolo, dados.envioId, versao].concat(respostas));
  return { ok: true, protocolo: protocolo, versao: versao, dataHora: dataHora };
}

function obterAba_(atividade) {
  const planilha = SpreadsheetApp.openById(PLANILHA_ID);
  let aba = planilha.getSheetByName(atividade.aba);
  if (!aba) aba = planilha.insertSheet(atividade.aba);

  if (aba.getLastRow() === 0) {
    const cabecalho = CABECALHO_FIXO.concat(atividade.campos.map(function (campo) { return campo[1]; }));
    aba.getRange(1, 1, 1, cabecalho.length).setValues([cabecalho]).setFontWeight('bold');
    aba.setFrozenRows(1);
    aba.hideColumns(COL_ID_ENVIO);
  }
  return aba;
}

// Respostas iniciadas por =, +, - ou @ seriam interpretadas como fórmula pela planilha.
function textoSeguro_(texto) {
  return /^[=+\-@]/.test(texto) ? "'" + texto : texto;
}

function responder_(objeto) {
  return ContentService
    .createTextOutput(JSON.stringify(objeto))
    .setMimeType(ContentService.MimeType.JSON);
}
