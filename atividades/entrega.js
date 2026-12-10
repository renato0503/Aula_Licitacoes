/*
 * Entrega das atividades sem servidor: o aluno baixa as respostas em PDF e em JSON
 * e manda os arquivos ao professor por e-mail ou WhatsApp.
 * Cada página define window.ENTREGA = { codigo, titulo, chave } antes de carregar este arquivo.
 */
(function () {
  'use strict';

  var CURSO = 'Licitações e Lei de Responsabilidade Fiscal';
  var PROFESSOR = 'Prof. Renato Rosa';
  var EMAIL_PROFESSOR = 'gestor.renatorosa@gmail.com';
  var WHATSAPP_PROFESSOR = '5567993515206';
  var JSPDF_URL = 'https://cdn.jsdelivr.net/npm/jspdf@2.5.2/dist/jspdf.umd.min.js';

  var cfg = window.ENTREGA;
  var form = document.getElementById('formulario');
  var avisoRascunho = document.getElementById('rascunho');
  var caixaErro = document.getElementById('erro');
  var caixaPendencias = document.getElementById('pendencias');
  var temporizador;

  // ---------- utilidades ----------

  function limpo(texto) {
    return (texto || '').replace(/\s+/g, ' ').trim();
  }

  function mostrarErro(mensagem) {
    caixaErro.textContent = mensagem;
    caixaErro.hidden = !mensagem;
  }

  function dataHoraLocal(data) {
    return data.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
  }

  function nomeArquivo(extensao) {
    var nome = limpo(form.elements.nome.value) || 'aluno';
    nome = nome.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '');
    return cfg.codigo + '-' + nome + '.' + extensao;
  }

  function baixar(blob, nome) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = nome;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }

  // ---------- leitura do formulário ----------

  // Percorre as seções com campos e devolve títulos e perguntas na ordem da página.
  function coletar() {
    var itens = [];
    var vistos = {};
    Array.from(form.querySelectorAll('section')).forEach(function (secao) {
      if (!secao.querySelector('[name]') || secao.classList.contains('entrega')) return;
      var eyebrow = secao.querySelector('.eyebrow');
      Array.from(secao.querySelectorAll('h2, h3, [name]')).forEach(function (el) {
        if (el.tagName === 'H2' || el.tagName === 'H3') {
          var texto = limpo(el.textContent);
          if (el.tagName === 'H2' && eyebrow) texto = limpo(eyebrow.textContent) + ' — ' + texto;
          itens.push({ tipo: el.tagName === 'H2' ? 'secao' : 'subsecao', texto: texto });
          return;
        }
        var nome = el.name;
        if (!nome || vistos[nome]) return;
        vistos[nome] = true;
        var pergunta;
        if (el.type === 'radio') {
          var legenda = el.closest('fieldset') && el.closest('fieldset').querySelector('legend');
          pergunta = legenda ? limpo(legenda.textContent) : nome;
        } else {
          var rotulo = form.querySelector('label[for="' + el.id + '"]');
          pergunta = rotulo ? limpo(rotulo.textContent) : nome;
        }
        var valor = form.elements[nome].value || '';
        itens.push({ tipo: 'campo', campo: nome, pergunta: pergunta, resposta: valor.trim(), obrigatorio: el.required });
      });
    });
    return itens;
  }

  function campos(itens) {
    return itens.filter(function (i) { return i.tipo === 'campo'; });
  }

  function primeiroElemento(nome) {
    var el = form.elements[nome];
    return el && el.length && !el.tagName ? el[0] : el;
  }

  // ---------- progresso e pendências ----------

  function atualizarProgresso() {
    var lista = campos(coletar()).filter(function (c) { return c.obrigatorio; });
    var feitos = lista.filter(function (c) { return c.resposta; }).length;
    var total = lista.length;
    var pct = total ? Math.round(feitos / total * 100) : 0;
    document.querySelector('#progresso .barra span').style.width = pct + '%';
    document.getElementById('progresso-texto').textContent = feitos + ' de ' + total + ' respostas';
    document.getElementById('progresso').classList.toggle('completo', feitos === total);
    return lista.filter(function (c) { return !c.resposta; });
  }

  function mostrarPendencias(faltando) {
    caixaPendencias.innerHTML = '';
    Array.from(form.querySelectorAll('.campo-pendente')).forEach(function (el) { el.classList.remove('campo-pendente'); });
    if (!faltando.length) {
      caixaPendencias.className = 'notice ok';
      caixaPendencias.textContent = 'Todas as respostas estão preenchidas.';
      caixaPendencias.hidden = false;
      return;
    }
    caixaPendencias.className = 'notice warn';
    var p = document.createElement('p');
    p.style.margin = '0';
    p.textContent = faltando.length === 1 ? 'Falta 1 resposta:' : 'Faltam ' + faltando.length + ' respostas:';
    var ul = document.createElement('ul');
    ul.className = 'pendencias';
    faltando.forEach(function (c) {
      var el = primeiroElemento(c.campo);
      if (el && el.type !== 'radio') el.classList.add('campo-pendente');
      var li = document.createElement('li');
      var a = document.createElement('a');
      a.href = '#' + (el && el.id ? el.id : '');
      a.textContent = c.pergunta;
      a.addEventListener('click', function (e) {
        e.preventDefault();
        if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); el.focus({ preventScroll: true }); }
      });
      li.appendChild(a);
      ul.appendChild(li);
    });
    caixaPendencias.appendChild(p);
    caixaPendencias.appendChild(ul);
    caixaPendencias.hidden = false;
  }

  // Nome e e-mail são indispensáveis; respostas em branco só pedem confirmação.
  function podeExportar() {
    mostrarErro('');
    var nome = form.elements.nome;
    var email = form.elements.email;
    if (!limpo(nome.value)) { mostrarErro('Preencha seu nome completo antes de baixar.'); nome.focus(); return false; }
    if (!limpo(email.value) || !email.checkValidity()) { mostrarErro('Preencha um e-mail válido antes de baixar.'); email.focus(); return false; }
    var faltando = atualizarProgresso();
    mostrarPendencias(faltando);
    if (faltando.length) {
      return window.confirm('Ainda ' + (faltando.length === 1 ? 'falta 1 resposta' : 'faltam ' + faltando.length + ' respostas') +
        '. Respostas em branco valem zero.\n\nBaixar assim mesmo?');
    }
    return true;
  }

  // ---------- rascunho ----------

  function valoresDoFormulario() {
    var dados = {};
    campos(coletar()).forEach(function (c) { dados[c.campo] = form.elements[c.campo].value || ''; });
    return dados;
  }

  function salvarRascunho() {
    try {
      localStorage.setItem(cfg.chave, JSON.stringify(valoresDoFormulario()));
      avisoRascunho.textContent = 'Rascunho salvo neste navegador às ' +
        new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) + '.';
    } catch (e) {
      avisoRascunho.textContent = 'Não foi possível salvar o rascunho neste navegador.';
    }
  }

  function preencher(valores) {
    var n = 0;
    Object.keys(valores || {}).forEach(function (nome) {
      var campo = form.elements[nome];
      if (campo && typeof valores[nome] === 'string') { campo.value = valores[nome]; n++; }
    });
    return n;
  }

  function restaurarRascunho() {
    var salvo = null;
    try { salvo = JSON.parse(localStorage.getItem(cfg.chave)); } catch (e) {}
    if (salvo && preencher(salvo)) avisoRascunho.textContent = 'Rascunho recuperado.';
  }

  // ---------- JSON ----------

  function montarJSON(itens, agora) {
    var respostas = {};
    campos(itens).forEach(function (c) { respostas[c.campo] = c.resposta; });
    return {
      formato: 'atividade-licitacoes-v1',
      curso: CURSO,
      professor: PROFESSOR,
      atividade: cfg.codigo,
      tituloAtividade: cfg.titulo,
      aluno: { nome: limpo(form.elements.nome.value), email: limpo(form.elements.email.value) },
      geradoEm: agora.toISOString(),
      geradoEmLocal: dataHoraLocal(agora),
      respostas: respostas,
      perguntas: campos(itens).map(function (c) { return { campo: c.campo, pergunta: c.pergunta, resposta: c.resposta }; })
    };
  }

  function arquivoJSON(itens, agora) {
    var texto = JSON.stringify(montarJSON(itens, agora), null, 2);
    return new File([texto], nomeArquivo('json'), { type: 'application/json' });
  }

  // ---------- PDF ----------

  function carregarJsPDF() {
    if (window.jspdf && window.jspdf.jsPDF) return Promise.resolve(window.jspdf.jsPDF);
    return new Promise(function (ok, falha) {
      var s = document.createElement('script');
      s.src = JSPDF_URL;
      s.onload = function () { window.jspdf ? ok(window.jspdf.jsPDF) : falha(new Error('jsPDF')); };
      s.onerror = falha;
      document.head.appendChild(s);
    });
  }

  // As fontes padrão do PDF só cobrem Latin-1: troca o que estiver fora disso.
  function paraPDF(texto) {
    return (texto || '').normalize('NFC')
      .replace(/\r\n?/g, '\n')
      .replace(/[“”„]/g, '"').replace(/[‘’‚]/g, "'")
      .replace(/[–—]/g, '-').replace(/…/g, '...').replace(/→/g, '->').replace(/[•●▪]/g, '-')
      .replace(/[≤]/g, '<=').replace(/[≥]/g, '>=').replace(/\t/g, '    ')
      .replace(/[^\n\x20-\x7E -ÿ]/g, '?');
  }

  function montarPDF(JsPDF, itens, agora) {
    var doc = new JsPDF({ unit: 'mm', format: 'a4' });
    var M = 18, LARG = 210 - 2 * M, ALT = 297, y = 0;
    var PETROL = [15, 76, 92], TINTA = [29, 39, 51], CINZA = [92, 106, 114], ERRO = [164, 38, 44];
    var nome = limpo(form.elements.nome.value);
    var email = limpo(form.elements.email.value);

    function quebra(h) { if (y + h > ALT - M - 6) { doc.addPage(); y = M; } }

    function escrever(texto, opc) {
      opc = opc || {};
      var tam = opc.tam || 10.5, recuo = opc.recuo || 0;
      doc.setFont('helvetica', opc.estilo || 'normal');
      doc.setFontSize(tam);
      doc.setTextColor.apply(doc, opc.cor || TINTA);
      var alturaLinha = tam * 0.3528 * 1.4;
      paraPDF(texto).split('\n').forEach(function (paragrafo) {
        var linhas = paragrafo ? doc.splitTextToSize(paragrafo, LARG - recuo) : [''];
        linhas.forEach(function (linha) {
          quebra(alturaLinha);
          if (opc.barra) { doc.setDrawColor(200, 208, 212); doc.setLineWidth(0.6); doc.line(M + 1.5, y, M + 1.5, y + alturaLinha); }
          doc.text(linha, M + recuo, y + alturaLinha * 0.75);
          y += alturaLinha;
        });
      });
      y += opc.depois || 0;
    }

    // Cabeçalho
    doc.setFillColor.apply(doc, PETROL);
    doc.rect(0, 0, 210, 34, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9);
    doc.text(paraPDF(CURSO + ' - ' + PROFESSOR), M, 11);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(16);
    doc.text(paraPDF(cfg.titulo), M, 21);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5);
    doc.text(paraPDF('Gerado em ' + dataHoraLocal(agora)), M, 28.5);
    y = 44;

    escrever('Aluno(a): ' + nome, { estilo: 'bold', tam: 11.5 });
    escrever('E-mail: ' + email, { cor: CINZA, depois: 2 });
    var lista = campos(itens).filter(function (c) { return c.obrigatorio; });
    var feitos = lista.filter(function (c) { return c.resposta; }).length;
    escrever('Respostas preenchidas: ' + feitos + ' de ' + lista.length, { cor: feitos === lista.length ? CINZA : ERRO, tam: 9.5, depois: 2 });

    itens.forEach(function (item) {
      if (item.tipo === 'secao') {
        if (/^Identifica/.test(item.texto)) return;
        y += 4; quebra(16);
        doc.setDrawColor.apply(doc, PETROL); doc.setLineWidth(0.5);
        escrever(item.texto, { estilo: 'bold', tam: 13, cor: PETROL });
        doc.line(M, y, M + LARG, y);
        y += 3;
      } else if (item.tipo === 'subsecao') {
        y += 2; quebra(12);
        escrever(item.texto, { estilo: 'bold', tam: 11, cor: PETROL, depois: 1 });
      } else if (item.campo !== 'nome' && item.campo !== 'email') {
        quebra(14);
        escrever(item.pergunta, { estilo: 'bold', tam: 10, depois: 0.8 });
        if (item.resposta) escrever(item.resposta, { recuo: 5, barra: true, depois: 4 });
        else escrever('(sem resposta)', { recuo: 5, estilo: 'italic', cor: ERRO, depois: 4 });
      }
    });

    // Rodapé com numeração
    var total = doc.getNumberOfPages();
    for (var i = 1; i <= total; i++) {
      doc.setPage(i);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor.apply(doc, CINZA);
      doc.text(paraPDF(nome + ' - ' + cfg.titulo), M, ALT - 9);
      doc.text('Página ' + i + ' de ' + total, 210 - M, ALT - 9, { align: 'right' });
    }
    return new File([doc.output('blob')], nomeArquivo('pdf'), { type: 'application/pdf' });
  }

  // Plano B sem internet: monta o relatório na página e abre a impressão (Salvar como PDF).
  function imprimir(itens, agora) {
    var alvo = document.getElementById('impressao');
    alvo.innerHTML = '';
    function add(tag, classe, texto) {
      var el = document.createElement(tag);
      if (classe) el.className = classe;
      el.textContent = texto;
      alvo.appendChild(el);
    }
    add('h1', '', cfg.titulo);
    add('p', 'meta', CURSO + ' — ' + PROFESSOR + '\nAluno(a): ' + limpo(form.elements.nome.value) +
      ' · ' + limpo(form.elements.email.value) + ' · Gerado em ' + dataHoraLocal(agora));
    itens.forEach(function (item) {
      if (item.tipo === 'secao') { if (!/^Identifica/.test(item.texto)) add('h2', '', item.texto); }
      else if (item.tipo === 'subsecao') add('h3', '', item.texto);
      else if (item.campo !== 'nome' && item.campo !== 'email') {
        add('p', 'q', item.pergunta);
        add('p', item.resposta ? 'r' : 'r vazio', item.resposta || '(sem resposta)');
      }
    });
    var tituloOriginal = document.title;
    document.title = nomeArquivo('pdf').replace(/\.pdf$/, '');
    window.print();
    document.title = tituloOriginal;
  }

  // ---------- ações ----------

  var arquivosGerados = {};

  function registrarBaixado(tipo, arquivo) {
    arquivosGerados[tipo] = arquivo;
    var aviso = document.getElementById('baixados');
    aviso.textContent = '✓ Baixado: ' + arquivo.name + ' (está na pasta Downloads). Agora faça o passo 2.';
    aviso.hidden = false;
  }

  function baixarJSON() {
    if (!podeExportar()) return;
    var arquivo = arquivoJSON(coletar(), new Date());
    baixar(arquivo, arquivo.name);
    registrarBaixado('json', arquivo);
  }

  function gerarPDF() {
    var itens = coletar();
    var agora = new Date();
    return carregarJsPDF().then(function (JsPDF) { return montarPDF(JsPDF, itens, agora); });
  }

  function baixarPDF() {
    if (!podeExportar()) return;
    var botao = document.getElementById('btn-pdf');
    var texto = botao.textContent;
    botao.disabled = true;
    botao.textContent = 'Gerando PDF…';
    gerarPDF().then(function (arquivo) {
      baixar(arquivo, arquivo.name);
      registrarBaixado('pdf', arquivo);
    }).catch(function () {
      // Sem acesso à biblioteca (sem internet): usa a impressão do navegador.
      window.alert('Não foi possível gerar o PDF direto. Vai abrir a janela de impressão: escolha "Salvar como PDF" no destino.');
      imprimir(coletar(), new Date());
    }).then(function () {
      botao.disabled = false;
      botao.textContent = texto;
    });
  }

  function compartilhar() {
    if (!podeExportar()) return;
    var botao = document.getElementById('btn-compartilhar');
    botao.disabled = true;
    var agora = new Date();
    var itens = coletar();
    gerarPDF().catch(function () { return arquivoJSON(itens, agora); }).then(function (arquivo) {
      return navigator.share({ files: [arquivo], title: cfg.titulo, text: textoMensagem() });
    }).catch(function (e) {
      if (e && e.name !== 'AbortError') mostrarErro('Não foi possível compartilhar. Baixe o PDF no passo 1 e envie pelos botões WhatsApp ou E-mail.');
    }).then(function () { botao.disabled = false; });
  }

  function textoMensagem() {
    return 'Olá, professor! Segue minha entrega: ' + cfg.titulo + ' (' + CURSO + ').\n' +
      'Nome: ' + limpo(form.elements.nome.value) + '\nE-mail: ' + limpo(form.elements.email.value) +
      '\nSegue o PDF em anexo.';
  }

  function atualizarLinksEnvio() {
    var assunto = 'Entrega - ' + cfg.titulo + ' - ' + (limpo(form.elements.nome.value) || 'aluno');
    document.getElementById('link-email').href = 'mailto:' + EMAIL_PROFESSOR +
      '?subject=' + encodeURIComponent(assunto) + '&body=' + encodeURIComponent(textoMensagem() + '\n\n(Lembre de anexar o PDF antes de enviar.)');
    document.getElementById('link-whats').href = 'https://wa.me/' + WHATSAPP_PROFESSOR +
      '?text=' + encodeURIComponent(textoMensagem());
  }

  function importarJSON(evento) {
    var arquivo = evento.target.files[0];
    evento.target.value = '';
    if (!arquivo) return;
    arquivo.text().then(function (texto) {
      var dados = JSON.parse(texto);
      if (dados.atividade && dados.atividade !== cfg.codigo &&
          !window.confirm('Este arquivo é de outra atividade (' + (dados.tituloAtividade || dados.atividade) + '). Carregar mesmo assim?')) return;
      var valores = dados.respostas || dados;
      if (dados.aluno) { valores.nome = valores.nome || dados.aluno.nome; valores.email = valores.email || dados.aluno.email; }
      var n = preencher(valores);
      salvarRascunho();
      atualizarProgresso();
      atualizarLinksEnvio();
      mostrarErro('');
      avisoRascunho.textContent = n + ' campos carregados do arquivo.';
    }).catch(function () {
      mostrarErro('Não foi possível ler esse arquivo. Escolha o JSON baixado nesta página.');
    });
  }

  // ---------- inicialização ----------

  form.addEventListener('submit', function (e) { e.preventDefault(); });
  form.addEventListener('input', function (evento) {
    if (evento.target.id === 'arquivo-json') return;
    evento.target.classList && evento.target.classList.remove('campo-pendente');
    clearTimeout(temporizador);
    temporizador = setTimeout(function () { salvarRascunho(); atualizarProgresso(); atualizarLinksEnvio(); }, 400);
  });
  form.addEventListener('change', atualizarProgresso);

  document.getElementById('btn-pdf').addEventListener('click', baixarPDF);
  document.getElementById('btn-json').addEventListener('click', baixarJSON);
  document.getElementById('btn-compartilhar').addEventListener('click', compartilhar);
  document.getElementById('arquivo-json').addEventListener('change', importarJSON);
  document.getElementById('email-professor').textContent = EMAIL_PROFESSOR;
  document.getElementById('whats-professor').textContent =
    '(' + WHATSAPP_PROFESSOR.slice(2, 4) + ') ' + WHATSAPP_PROFESSOR.slice(4, 9) + '-' + WHATSAPP_PROFESSOR.slice(9);

  // Compartilhar arquivos direto (WhatsApp, e-mail…) só existe em celulares e alguns navegadores.
  try {
    var teste = new File(['{}'], 'teste.json', { type: 'application/json' });
    if (navigator.canShare && navigator.canShare({ files: [teste] })) document.getElementById('passo-compartilhar').hidden = false;
  } catch (e) {}

  restaurarRascunho();
  atualizarProgresso();
  atualizarLinksEnvio();
  // Carrega a biblioteca de PDF de antemão: o compartilhamento precisa abrir logo após o toque.
  carregarJsPDF().catch(function () {});
})();
