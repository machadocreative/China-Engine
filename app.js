/* =========================================================
   CONFIGURAÇÃO
   ========================================================= */
const VERSAO = '2.38.0';
const navCamadas = [];   // 2.37.0 gesto voltar (ver mais abaixo): da mais antiga para a de cima: 'm:<id>', 'menu', 'fl', 'fab', '__tela'
const CHAVE = 'chinatown_estoque_v1';

/* Senha do gerente para alterar preço (na saída e na edição do produto).
   OBS: por estar no código, ela serve como trava de operação
   (estilo caixa de supermercado), não como segurança real. */
/* Senha do gerente (2.14.0): guardada só como "resumo" lento (PBKDF2-SHA256), nunca o texto.
   Este é o resumo da senha padrão de fábrica (a mesma das versões antigas): troque-a em Configurações. */
const SENHA_PADRAO_HASH = { s:'y9qwpnWu/oaN716FFU4O4A==', h:'ejE+8Aus+4aDJiOcBsLrwfEiuC8cQogGBvhZf1Apq7Q=', i:150000 };

/* ===== Armazenamento (localStorage com fallback em memória) ===== */
let memoria = null;
const Armazenamento = {
  ler(){
    try{ const t = localStorage.getItem(CHAVE); return t ? JSON.parse(t) : null; }
    catch(e){ return memoria; }
  },
  gravar(dados){
    if(sandbox.ativo) return;   // sandbox: nada é gravado neste aparelho
    memoria = dados;
    try{ localStorage.setItem(CHAVE, JSON.stringify(dados)); }catch(e){}
  }
};
/* Sandbox (modo de teste): ver o bloco SANDBOX mais abaixo */
let sandbox = { ativo:false, copia:null };

/* ===== Estado ===== */
let estado = Armazenamento.ler() || criarExemplo();
let ordenarPor = 'nome';
let direcao = 'asc';

function salvar(){ if(typeof incorporadosSincronizar==='function') incorporadosSincronizar(); Armazenamento.gravar(estado); if(typeof atualizarAlertas==='function') atualizarAlertas(); if(typeof syncMarcarAlteracao==='function') syncMarcarAlteracao(); if(typeof metasAgendar==='function') metasAgendar(); }
function uid(){ return Date.now().toString(36) + Math.random().toString(36).slice(2,6); }
function hoje(){ return isoDe(new Date()); }   // data local do aparelho (não UTC: depois das 21h o UTC já é o dia seguinte)
function prod(id){ return estado.produtos.find(p=>p.id===id); }
function aberto(id){ return document.getElementById(id).classList.contains('aberto'); }
function val(id){ const el=document.getElementById(id); return el ? el.value : ''; }
function sanitizarCategoria(v){
  return v.replace(/[^A-Za-zÀ-ÿ0-9 \-\/&]/g,'').replace(/\s{2,}/g,' ');
}

/* =========================================================
   CÁLCULOS
   ========================================================= */
function entradas(p){ return p.movimentacoes.filter(m=>m.tipo==='entrada'); }
function saidas(p){ return p.movimentacoes.filter(m=>m.tipo==='saida'); }
function estoqueDe(p){
  return entradas(p).reduce((s,m)=>s+m.qtd,0) - saidas(p).reduce((s,m)=>s+m.qtd,0);
}
function custoMedioDe(p){
  const ent = entradas(p);
  const totalQtd = ent.reduce((s,m)=>s+m.qtd,0);
  if(totalQtd===0) return null;
  return ent.reduce((s,m)=>s+m.qtd*m.custoUnit,0) / totalQtd;
}
function custosLotes(p){
  const c = entradas(p).map(m=>m.custoUnit);
  if(c.length===0) return null;
  return { min:Math.min(...c), max:Math.max(...c) };
}
function ultimoCustoDe(p){
  const todas = entradas(p), compras = todas.filter(m=>!m.devolucao);   // devolução não é compra (2.24.0)
  const ent = [...(compras.length ? compras : todas)].sort((a,b)=>b.data.localeCompare(a.data));
  return ent.length ? ent[0].custoUnit : null;
}
function aReceberDe(p){
  return saidas(p).filter(m=>m.motivo==='A receber' && !m.recebido).reduce((s,m)=>s+m.qtd,0);
}
/* ----- Variações de produto (2.38.0), ligadas por categoria -----
   estado.config.variacoes = { '<categoria>': '<nome da variação>' } (ex.: { Toys:'Personagem' }): categoria ligada.
   p.variacoes = [{ id, nome, removida? }]: opcional por produto (sem variações, funciona como antes).
   Movimentação com m.var = id da variação; sem m.var = "Não definido" (estoque antigo ou sem escolha).
   p.varAjustes = [{ id, data, hora, de, para, qtd }]: distribuição entre variações (o total do produto não muda;
   de/para '' = Não definido). Preço, código de barras, mínimo e lotes/FIFO continuam no produto. */
function varConfig(){ return (estado.config && estado.config.variacoes) || {}; }
function catVariacao(cat){ const v = varConfig(); return cat && v[cat] ? v[cat] : ''; }   // nome da variação da categoria ("Personagem") ou ''
function varsAtivas(p){ return ((p && p.variacoes) || []).filter(v=>!v.removida); }
function temVariacoes(p){ return !!(p && !p.servico && catVariacao(p.categoria) && varsAtivas(p).length); }
function varDe(p, vid){ return vid ? ((p && p.variacoes) || []).find(v=>v.id===vid) || null : null; }
function varNome(p, vid){ const v = varDe(p, vid); return v ? v.nome : ''; }
function varRotulo(p){ return catVariacao(p && p.categoria) || 'Variação'; }
function nomeVar(p, vid){ const n = varNome(p, vid); return n ? `${p.nome} · ${n}` : (p ? p.nome : ''); }
function varChave(p, m){ return m.var && varDe(p, m.var) ? m.var : ''; }
/* estoque de uma variação ('' = Não definido) */
function estoqueVar(p, vid){
  vid = vid || '';
  let s = 0;
  p.movimentacoes.forEach(m=>{ if(varChave(p, m)!==vid) return; if(m.tipo==='entrada') s += m.qtd; else if(m.tipo==='saida') s -= m.qtd; });
  (p.varAjustes||[]).forEach(a=>{ if((varDe(p, a.para) ? a.para : '')===vid) s += a.qtd; if((varDe(p, a.de) ? a.de : '')===vid) s -= a.qtd; });
  return s;
}
/* variações que aparecem nas listas: as ativas e alguma tirada que, por edição antiga, voltou a ter estoque */
function varsVisiveis(p){ return ((p && p.variacoes) || []).filter(v=>!v.removida || estoqueVar(p, v.id)!==0); }
function produtosComVariacoes(cat){ return estado.produtos.filter(p=>p.categoria===cat && varsAtivas(p).length); }
function varAtribuir(m, vid){ if(vid) m.var = vid; else delete m.var; return m; }
function composicaoEstoque(p){
  const lotes = [...entradas(p)].sort((a,b)=>a.data.localeCompare(b.data))
                .map(m=>({custo:m.custoUnit, qtd:m.qtd}));
  let baixa = saidas(p).reduce((s,m)=>s+m.qtd,0);
  for(const l of lotes){
    if(baixa<=0) break;
    const tira = Math.min(l.qtd, baixa);
    l.qtd -= tira; baixa -= tira;
  }
  const grupos = [];
  for(const l of lotes){
    if(l.qtd<=0) continue;
    const g = grupos.find(x=>Math.abs(x.custo-l.custo)<0.001);
    if(g) g.qtd += l.qtd; else grupos.push({custo:l.custo, qtd:l.qtd});
  }
  return grupos;
}
/* Composição detalhada: o que sobrou de cada compra (FIFO), agrupado por preço de custo.
   Grupos na ordem em que vão sair (o lote mais antigo primeiro). */
function composicaoDetalhada(p){
  const lotes = entradas(p).map((m,i)=>({ m, i, resta:m.qtd }))
                .sort((a,b)=>a.m.data.localeCompare(b.m.data) || a.i-b.i);
  let baixa = saidas(p).reduce((s,m)=>s+m.qtd,0);
  for(const l of lotes){
    if(baixa<=0) break;
    const tira = Math.min(l.resta, baixa);
    l.resta -= tira; baixa -= tira;
  }
  const grupos = [];
  lotes.filter(l=>l.resta>0).forEach(l=>{
    let g = grupos.find(x=>Math.abs(x.custo-l.m.custoUnit)<0.001);
    if(!g){ g = { custo:l.m.custoUnit, qtd:0, lotes:[] }; grupos.push(g); }
    g.qtd += l.resta;
    g.lotes.push({ data:l.m.data, qtdCompra:l.m.qtd, resta:l.resta, fornecedor:fornecedorDaEntrada(p, l.m), inicial:!!l.m.inicial, devolucao:!!l.m.devolucao });
  });
  return grupos;
}
function lucroDe(p){
  const cm = custoMedioDe(p);
  if(!p.preco || cm==null) return null;
  const unit = p.preco - cm;
  const margem = p.preco>0 ? (unit/p.preco*100) : 0;
  return { unit, margem, total: unit*estoqueDe(p) };
}

/* ===== Formatação ===== */
const moeda = new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'});
function fmtBRL(v){ return v==null ? '—' : valoresOcultos() ? MASCARA_RS : moeda.format(v); }

/* ----- Botão "olho" (Histórico e Métricas, cada um com o seu): esconde os valores em R$ da própria tela.
   A escolha fica guardada neste aparelho. Copiar o dia continua copiando os valores reais. ----- */
const MASCARA_RS = 'R$ ••••', OLHO_CHAVE = 'chinatown_ocultar_valores';
let olhoTelas = (()=>{ try{ return JSON.parse(localStorage.getItem(OLHO_CHAVE)||'{}') || {}; }catch(e){ return {}; } })();
let semMascara = false;
function valoresOcultos(){
  if(semMascara) return false;
  try{ return !!olhoTelas[viewAtual]; }catch(e){ return false; }   // viewAtual ainda não existe no começo do arquivo
}
function olhoAlternar(tela){
  olhoTelas[tela] = !olhoTelas[tela];
  try{ localStorage.setItem(OLHO_CHAVE, JSON.stringify(olhoTelas)); }catch(e){}
  olhoAtualizar();
  if(tela==='historico') renderHistorico(); else if(tela==='financas') renderFinancas(); else renderDesempenho();
}
function olhoAtualizar(){
  document.querySelectorAll('.hx-olho').forEach(b=>{
    const oculto = !!olhoTelas[b.dataset.tela];
    b.classList.toggle('oculto', oculto);
    b.title = oculto ? 'Mostrar os valores' : 'Esconder os valores';
    b.setAttribute('aria-pressed', oculto ? 'true' : 'false');
  });
}
function fmtData(iso){ if(!iso) return ''; const [a,m,d]=iso.split('-'); return `${d}/${m}/${a}`; }
function escapar(t){ return String(t).replace(/[&<>"]/g,s=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[s])); }

/* =========================================================
   LISTA DE PRODUTOS
   ========================================================= */
function alternarDirecao(){
  direcao = direcao==='asc' ? 'desc' : 'asc';
  document.getElementById('btnDir').textContent = direcao==='asc' ? 'Crescente ↑' : 'Decrescente ↓';
  render();
}

/* Data/hora da última movimentação do produto (para ordenar o Estoque); sem movimentação = '' */
function ultimaMovDe(p){ return p.movimentacoes.reduce((m,x)=>{ const k = (x.data||'') + ' ' + (x.hora||''); return k>m ? k : m; }, ''); }
/* =========================================================
   BUSCA (2.32.0) — uma regra só para todas as buscas do app:
   - ignora maiúsculas, acentos, "ç", hífen e pontuação ("usbc" acha "USB-C");
   - cada palavra digitada pode estar em qualquer lugar (nome, marca, código, categoria…), em qualquer ordem;
   - se nada for encontrado, aceita 1 erro de digitação por palavra (4+ letras) e o plural ("carregdor", "cabos");
   - o resultado mais provável vem primeiro (nome que começa com o termo > palavra que começa > contém > outros campos).
   O leitor de código de barras continua exato (pdvTeclaBusca / kitMontarLer / scanner não usam esta regra para código).
   ========================================================= */
function buscaNorm(t){ return String(t==null ? '' : t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim(); }
function buscaPalavras(q){ const n = buscaNorm(q); return n ? n.split(' ') : []; }
function buscaAlvo(campos){
  const n = buscaNorm(campos.filter(x=>x!=null && x!=='').join(' '));
  return { n, junto:n.replace(/ /g,''), pal:n ? n.split(' ') : [] };
}
function buscaLev1(a, b){   // distância de edição até 1?
  if(a===b) return true;
  const la = a.length, lb = b.length; if(Math.abs(la-lb)>1) return false;
  let i = 0; while(i<la && i<lb && a[i]===b[i]) i++;
  if(la===lb) return a.slice(i+1)===b.slice(i+1);
  return la>lb ? a.slice(i+1)===b.slice(i) : a.slice(i)===b.slice(i+1);
}
function buscaParecida(w, a){
  if(w.length<4 || /^\d+$/.test(w)) return false;   // código/número nunca é aproximado
  const sing = w.replace(/(es|s)$/, '');
  if(sing.length>=3 && sing!==w && (a.startsWith(sing) || a===sing)) return true;   // plural
  return [w.length-1, w.length, w.length+1].some(n=>n>=3 && buscaLev1(w, a.slice(0, n)));
}
function buscaCasa(alvo, ps, aprox){
  return ps.every(w=> alvo.n.includes(w) || alvo.junto.includes(w) || (aprox && alvo.pal.some(a=>buscaParecida(w, a))));
}
function buscaPontos(nome, ps, q){
  const n = buscaNorm(nome), qn = buscaNorm(q);
  if(qn && n.startsWith(qn)) return 0;
  if(ps.length && n.split(' ').some(x=>x.startsWith(ps[0]))) return 1;
  if(ps.every(w=>n.includes(w))) return 2;
  return 3;
}
/* lista, texto digitado, campos(item) → [nome, …outros]; ordenar=false mantém a ordem da lista (Estoque) */
function buscar(lista, q, campos, ordenar=true){
  const ps = buscaPalavras(q);
  if(!ps.length) return lista.slice();
  const alvos = new Map(lista.map(x=>[x, buscaAlvo(campos(x))]));
  let r = lista.filter(x=>buscaCasa(alvos.get(x), ps, false)), aprox = false;
  if(!r.length){ r = lista.filter(x=>buscaCasa(alvos.get(x), ps, true)); aprox = r.length>0; }
  if(ordenar) r = r.map((x,i)=>({ x, i, p:aprox ? 4 : buscaPontos(campos(x)[0], ps, q) })).sort((a,b)=>a.p-b.p || a.i-b.i).map(o=>o.x);
  r.aprox = aprox;   // achado só pela tolerância (erro de digitação/plural): o Enter do PDV não escolhe sozinho
  return r;
}
function buscarAte(lista, q, campos, n){ const r = buscar(lista, q, campos), out = r.slice(0, n); out.aprox = r.aprox; return out;
}
const camposProduto = p=>[p.nome, p.marca, p.codigo, p.codigoBarras, p.categoria, ...varsAtivas(p).map(v=>v.nome)];   // 2.38.0: o nome da variação também acha o produto

function render(){
  flContar();   // 2.31.0: número de filtros ligados no botão "Filtros" do celular
  if(estado.config && 'senhaGerente' in estado.config) migrarSenhaGerente();   // senha antiga em texto (backup ou aparelho antigo)
  servicosTela();   // liga/desliga o módulo Serviços conforme a configuração (que também vem da sincronização)
  inventarioAviso();
  if(viewAtual==='servicos') renderServicos();
  preencherFiltroCategorias();
  // custo só aparece para quem vê custos (Gerente/Administrador)
  const selOrd = document.getElementById('ordenarPor'), optCusto = selOrd.querySelector('option[value="custo"]');
  if(optCusto){ optCusto.hidden = !acessoTotal(); optCusto.disabled = !acessoTotal(); if(!acessoTotal() && selOrd.value==='custo') selOrd.value = 'nome'; }
  if(!acessoTotal()) delete esFaixas.custo;
  ordenarPor = selOrd.value;
  const busca = document.getElementById('busca').value.toLowerCase().trim();
  const cats = esCats;   // 2.25.0: várias categorias (caixinhas)
  const digBusca = busca.replace(/\s/g,'');   // código de barras digitado com os espaços da máscara

  let lista = estado.produtos.filter(p=>{
    const okCat = !cats.size || cats.has(p.categoria);
    if(p.arquivado && !busca) return false;   // arquivados só aparecem quando o usuário pesquisa
    return okCat && esFaixaOk(p);
  });
  // 2.32.0: busca flexível (acentos, ordem das palavras, categoria, 1 erro de digitação); código de barras com espaços da máscara também vale
  if(busca){ const porCodigo = digBusca && /^\d+$/.test(digBusca) ? lista.filter(p=>(p.codigoBarras||'').includes(digBusca)) : [];
    const achados = new Set(buscar(lista, busca, camposProduto, false).concat(porCodigo)); lista = lista.filter(p=>achados.has(p)); }

  lista.sort((a,b)=>{
    let va, vb;
    switch(ordenarPor){
      case 'estoque': va=estoqueDe(a); vb=estoqueDe(b); break;
      case 'preco':   va=a.preco||0;   vb=b.preco||0;   break;
      case 'custo':   va=custoMedioDe(a)||0; vb=custoMedioDe(b)||0; break;   // 2.25.0
      case 'marca':   va=(a.marca||'').toLowerCase(); vb=(b.marca||'').toLowerCase(); break;
      case 'categoria': va=(a.categoria||'').toLowerCase(); vb=(b.categoria||'').toLowerCase(); break;
      case 'movimentacao': va=ultimaMovDe(a); vb=ultimaMovDe(b); break;   // data (e hora) da última movimentação
      default:        va=a.nome.toLowerCase(); vb=b.nome.toLowerCase();
    }
    let r = (typeof va==='string') ? va.localeCompare(vb,'pt-BR') : va-vb;
    if(ordenarPor==='marca' && !!a.marca!==!!b.marca) return a.marca ? -1 : 1;   // sem marca sempre no fim
    if(r===0 && (ordenarPor==='marca' || ordenarPor==='categoria')) r = a.nome.localeCompare(b.nome,'pt-BR');   // desempate pelo nome
    return direcao==='asc' ? r : -r;
  });

  const cont = document.getElementById('conteudo');
  // filtros que fogem do padrão ficam destacados (mesmo visual do Histórico)
  esFiltrosRotulos();
  document.getElementById('ordenarPor').parentElement.classList.toggle('ativo', ordenarPor!=='nome');
  document.getElementById('btnDir').classList.toggle('ativo', direcao!=='asc');
  document.getElementById('esCab').style.display = estado.produtos.length ? '' : 'none';

  if(estado.produtos.length===0){
    cont.innerHTML = `<div class="vazio">
      <img src="imagens/Chinego_Compras.png" alt="" onerror="this.style.display='none'">
      <h3>Seu estoque está vazio</h3>
      <p>Clique em “+ Novo produto” para começar a cadastrar.</p>
    </div>`;
    return;
  }

  let linhas = lista.map(p=>{
    const est = estoqueDe(p);
    const baixo = !p.arquivado && est <= (p.minimo||0);
    const ar = aReceberDe(p);
    const linha = `<div class="linha${p.arquivado?' arquivada':''}" data-id="${p.id}">
      <div class="nome com-foto">${miniFoto(p.foto)}<div class="nome-txt">
        ${p.marca?`<span class="marca">${escapar(p.marca)}</span>`:''}
        ${escapar(p.nome)}
        ${p.arquivado?'<span class="badge-arquivado">Arquivado</span>':''}
        ${!p.arquivado && promoDoProduto(p) ? `<span class="badge-promo" title="${escapar(promoDoProduto(p).promo.titulo)}">${escapar(rotuloPromoCurto(promoDoProduto(p).promo))}</span>` : ''}
        ${p.codigo?`<small class="codigo">${escapar(p.codigo)}</small>`:''}
      </div></div>
      <div class="col-cat"><span class="cat">${escapar(p.categoria)}</span></div>
      <div class="num${baixo ? (est<=0 ? ' es-esgotado' : ' es-baixo') : ''}">${baixo && est<=0 ? '' : est}${baixo ? (est<=0 ? '<span class="badge-baixo">Esgotado</span>' : '<span class="badge-baixo aviso"><span class="rot-l">estoque baixo</span><span class="rot-c">baixo</span></span>') : ''}</div>
      <div class="num">${(()=>{ const pr = !p.arquivado && promoDoProduto(p);   // em promoção: preço cheio riscado + preço com desconto
        return pr ? `<s class="es-preco-de">${fmtBRL(p.preco)}</s><span class="es-preco-promo">${fmtBRL(cent(p.preco-pr.descUnit))}</span>` : fmtBRL(p.preco||null); })()}</div>
    </div>`;
    const sub = ar>0 ? `<div class="subrow">
        <span>${ar} unidade(s) a receber</span>
        <button class="btn btn-amarelo btn-mini so-gerente" onclick="abrirReceber('${p.id}')">Receber</button>
      </div>` : '';
    return linha + sub;
  }).join('');

  if(lista.length===0) linhas = `<div class="sem-resultado">Nenhum produto encontrado.</div>`;

  cont.innerHTML = linhas;   // o cabeçalho da tabela fica no topo fixo (#esCab)

  bindLinhas();
}

/* ----- Estoque: filtros (2.25.0) — Categoria com caixinhas e faixas "entre n e n" ----- */
const esCats = new Set();
const esFaixas = {};   // { preco:{min,max}, custo, estoque, movs }
const ES_FAIXA = {
  preco:   { rot:'Preço',         moeda:true,  valor:p=>p.preco||0 },
  custo:   { rot:'Custo',         moeda:true,  valor:p=>custoMedioDe(p) },
  estoque: { rot:'Estoque',       moeda:false, valor:p=>estoqueDe(p) },
  movs:    { rot:'Movimentações', moeda:false, valor:p=>(p.movimentacoes||[]).length }
};
function esFaixaOk(p){
  for(const k in esFaixas){
    const f = esFaixas[k]; if(!f) continue;
    const v = ES_FAIXA[k].valor(p);
    if(v==null) return false;   // sem custo: fica fora quando filtra por custo
    if(f.min!=null && v < f.min) return false;
    if(f.max!=null && v > f.max) return false;
  }
  return true;
}
function esCategoriasComProdutos(){
  const contagem = {};
  estado.produtos.forEach(p=>{ if(!p.arquivado) contagem[p.categoria] = (contagem[p.categoria]||0)+1; });
  return { lista: estado.categorias.filter(c=>contagem[c]>0), contagem };
}
function preencherFiltroCategorias(){
  const { lista } = esCategoriasComProdutos();
  [...esCats].forEach(c=>{ if(!lista.includes(c)) esCats.delete(c); });
}
function esCatAbrir(ev){ esCatRender(); alternarPop('esPopCat', ev); }
function esCatRender(){
  const el = document.getElementById('esPopCat'); if(!el) return;
  const { lista, contagem } = esCategoriasComProdutos();
  el.innerHTML = `<div class="hx-multi-lista">${lista.map(c=>`
      <label class="hx-multi-op"><input type="checkbox" value="${escapar(c)}" ${esCats.has(c)?'checked':''} onchange="esCatMarcar(this)"><span>${escapar(c)} <small>(${contagem[c]})</small></span></label>`).join('') || '<div class="pm-vazia">Nenhuma categoria com produtos.</div>'}</div>
    <button type="button" class="btn btn-claro btn-mini" onclick="esCats.clear();esCatRender();render()" ${esCats.size?'':'disabled'}>Limpar</button>`;
}
function esCatMarcar(cb){
  if(cb.checked) esCats.add(cb.value); else esCats.delete(cb.value);
  const b = document.querySelector('#esPopCat .btn-mini'); if(b) b.disabled = !esCats.size;
  render();
}
function esFaixaAbrir(k, ev){ esFaixaRender(k); alternarPop('esFx_'+k, ev); }
function esFaixaRender(k){
  const el = document.getElementById('esFx_'+k), f = esFaixas[k] || {}, cfg = ES_FAIXA[k];
  el.innerHTML = `<label>${cfg.rot}${cfg.moeda ? ' (R$)' : ''} entre</label>
    <div style="display:flex;gap:6px">
      <input type="number" id="esFx_${k}Min" placeholder="mín" min="0" ${cfg.moeda?'step="0.01"':'step="1"'} value="${f.min??''}" oninput="esFaixaLer('${k}')">
      <input type="number" id="esFx_${k}Max" placeholder="máx" min="0" ${cfg.moeda?'step="0.01"':'step="1"'} value="${f.max??''}" oninput="esFaixaLer('${k}')">
    </div>
    <button class="btn btn-claro btn-mini" style="margin-top:8px" onclick="delete esFaixas['${k}'];esFaixaAbrirDeNovo('${k}')">Limpar</button>`;
}
function esFaixaAbrirDeNovo(k){ ['Min','Max'].forEach(x=>{ const i = document.getElementById('esFx_'+k+x); if(i) i.value=''; }); render(); }
function esFaixaLer(k){
  const n = x=>{ const v = parseFloat(val('esFx_'+k+x)); return isNaN(v) ? null : v; };
  const min = n('Min'), max = n('Max');
  if(min==null && max==null) delete esFaixas[k]; else esFaixas[k] = { min, max };
  render();
}
function esFiltrosRotulos(){
  const bc = document.getElementById('esCatBtn');
  if(bc){ bc.textContent = 'Categoria' + (esCats.size ? ` (${esCats.size})` : ''); bc.classList.toggle('ativo', esCats.size>0); }
  Object.keys(ES_FAIXA).forEach(k=>{
    const b = document.getElementById('esFx_'+k+'Btn'); if(!b) return;
    const f = esFaixas[k], cfg = ES_FAIXA[k];
    const fmt = v=> v==null ? '…' : (cfg.moeda ? String(v).replace('.',',') : v);
    b.textContent = f ? `${cfg.rot}: ${fmt(f.min)}–${fmt(f.max)}` : cfg.rot;
    b.classList.toggle('ativo', !!f);
  });
}

/* ===== Toque/clique nas linhas: clique abre o painel, segurar abre ações ===== */
let pressTimer = null, longPress = false;
function bindLinhas(){
  document.querySelectorAll('.linha[data-id]').forEach(el=>{
    const id = el.dataset.id;
    const iniciar = ()=>{ longPress=false; pressTimer=setTimeout(()=>{ longPress=true; abrirAcoes(id); }, 500); };
    const cancelar = ()=> clearTimeout(pressTimer);
    el.addEventListener('mousedown', iniciar);
    el.addEventListener('touchstart', iniciar, {passive:true});
    el.addEventListener('mouseup', cancelar);
    el.addEventListener('mouseleave', cancelar);
    el.addEventListener('touchend', cancelar);
    el.addEventListener('touchmove', cancelar);
    el.addEventListener('contextmenu', e=>e.preventDefault());
    el.addEventListener('click', ()=>{
      if(longPress){ longPress=false; return; }
      abrirMov(id);
    });
  });
}

/* ===== Ações rápidas (toque e segure) ===== */
let acaoAtivo = null;
function abrirAcoes(id){
  acaoAtivo = id;
  document.getElementById('tituloAcoes').textContent = prod(id).nome;
  document.getElementById('btnAcaoArquivar').textContent = prod(id).arquivado ? 'Desarquivar produto' : 'Arquivar produto';
  abrir('modalAcoes');
}
function acaoEntrada(){ const id=acaoAtivo; fechar('modalAcoes'); abrirRegistroEntrada(id); }
function acaoSaida(){   const id=acaoAtivo; fechar('modalAcoes'); abrirRegistroSaida(id); }
function acaoEditar(){  const id=acaoAtivo; fechar('modalAcoes'); abrirMov(id, 'dados'); }
/* Duplicar registro: abre o cadastro de Novo produto já preenchido com os dados deste (sem estoque,
   sem código de barras; o modelo é copiado), para agilizar o cadastro de itens parecidos */
function acaoDuplicar(){
  const p = prod(acaoAtivo); fechar('modalAcoes'); if(!p) return;
  abrirProduto();
  document.getElementById('tituloProduto').textContent = 'Duplicar produto';
  document.getElementById('pMarca').value = p.marca||'';
  document.getElementById('pCodigo').value = p.codigo||'';   // modelo: copia (pode ser o mesmo modelo em outra cor/capacidade)
  document.getElementById('pNome').value = p.nome + ' (cópia)';
  document.getElementById('pCategoria').value = p.categoria;
  document.getElementById('pPreco').value = p.preco||'';
  document.getElementById('pMinimo').value = p.minimo||0;
  produtoFotoDuplicada = p.foto || '';
  varRasc = varsAtivas(p).map(v=>({ id:uid(), nome:v.nome })); varSecRender('p');   // 2.38.0: as variações vêm junto (sem estoque)
  setTimeout(()=>{ const n = document.getElementById('pNome'); n.focus(); n.select(); }, 100);
  toast('Confira o nome, o modelo e o código de barras antes de salvar.');
}
let produtoFotoDuplicada = '';
function acaoArquivar(){ const id=acaoAtivo; fechar('modalAcoes'); arquivarProduto(id, !prod(id).arquivado); }

/* =========================================================
   RECEBIMENTOS PENDENTES ("a receber")
   ========================================================= */
/* 2.26.0: o recebimento é feito pelo sino ("Receber", só o Gerente). Daqui abre a saída antiga mais velha do produto. */
function abrirReceber(id){
  const p = prod(id); if(!p) return;
  const m = saidas(p).filter(x=>x.motivo==='A receber' && !x.recebido).sort((a,b)=>a.data.localeCompare(b.data))[0];
  if(m) receberAbrir(`s:${p.id}:${m.id}`);
}

/* =========================================================
   PRODUTO (cadastro)
   ========================================================= */
function abrirProduto(id){
  pdvCadastroCodigo = null;   // 2.37.0: só o atalho do PDV liga (logo depois de abrir)
  const sel = document.getElementById('pCategoria');
  sel.innerHTML = estado.categorias.map(c=>`<option>${escapar(c)}</option>`).join('');
  const p = id ? prod(id) : null;
  document.getElementById('tituloProduto').textContent = p ? 'Editar produto' : 'Novo produto';
  atualizarListaFornecedores();
  document.getElementById('produtoId').value = p ? p.id : '';
  document.getElementById('pMarca').value        = p ? (p.marca||'') : '';
  document.getElementById('pNome').value         = p ? p.nome : '';
  document.getElementById('pCategoria').value    = p ? p.categoria : (estado.categorias[0]||'');
  document.getElementById('pCodigo').value       = p ? (p.codigo||'') : '';
  document.getElementById('pCodigoBarras').value = p ? fmtCodBarras(p.codigoBarras) : '';
  document.getElementById('pPreco').value        = p && p.preco ? p.preco : '';
  document.getElementById('pMinimo').value       = p ? (p.minimo||0) : 0;
  document.getElementById('btnExcluirProduto').style.display = p ? 'inline-flex' : 'none';
  const bArq = document.getElementById('btnArquivarProduto');
  bArq.style.display = p ? 'inline-flex' : 'none';
  bArq.textContent = p && p.arquivado ? 'Desarquivar' : 'Arquivar';
  document.getElementById('pWrapInicial').style.display = p ? 'none' : '';   // só no produto novo
  document.getElementById('pTemInicial').checked = false;
  document.getElementById('pBlocoInicial').style.display = 'none';
  document.getElementById('pQtdInicial').value = '';
  document.getElementById('pCustoInicial').value = '';
  inventarioPendente = null;
  varRasc = []; varEditando = null; varSecRender('p');   // 2.38.0
  abrir('modalProduto');
  if(!p) setTimeout(()=>document.getElementById('pCodigoBarras').focus(), 80);   // pronto para o leitor USB
}
function alternarEstoqueInicial(){
  const sim = document.getElementById('pTemInicial').checked;
  document.getElementById('pBlocoInicial').style.display = sim ? 'block' : 'none';
  if(sim) document.getElementById('pCustoInicial').focus();
}
function salvarProduto(){
  const id = document.getElementById('produtoId').value;
  const nome = document.getElementById('pNome').value.trim();
  if(!nome){ toast('Dê um nome ao produto.'); return; }
  const precoVal = parseFloat(document.getElementById('pPreco').value);
  const dados = {
    marca: document.getElementById('pMarca').value.trim(),
    nome,
    categoria: document.getElementById('pCategoria').value,
    codigo: document.getElementById('pCodigo').value.trim(),
    codigoBarras: lerCodBarras('pCodigoBarras'),
    preco: isNaN(precoVal) ? 0 : precoVal,
    minimo: parseInt(document.getElementById('pMinimo').value)||0
  };
  { const uso = dados.codigoBarras && codigoEmUso(dados.codigoBarras, { pid:id }); if(uso){ toast(`Este código de barras já é de ${uso}.`); return; } }

  if(id){
    const p = prod(id);
    if(varBloqueiaCategoria(p, dados.categoria)) return;   // 2.38.0
    const precoMudou = Math.abs((dados.preco||0) - (p.preco||0)) > 0.001;
    const aplicar = ()=>{
      registrarLog('cadastro', 'Produto editado', dados.nome + (precoMudou ? ` · preço ${brl(p.preco)} → ${brl(dados.preco)}` : ''));
      Object.assign(p, dados); salvar(); fechar('modalProduto'); render(); toast('Produto salvo.'); };
    if(precoMudou){
      senhaSeNaoGerente(aplicar, 'O preço de venda foi alterado. Digite a senha do gerente ou do administrador para confirmar a mudança.');
    } else {
      aplicar();
    }
  } else {
    // Inventário (opcional): mercadoria que já estava na loja — não é compra, fica fora do saldo do dia
    const temIni = document.getElementById('pTemInicial').checked;
    const qIni = temIni ? (parseInt(val('pQtdInicial'))||0) : 0;
    const cTxt = val('pCustoInicial').trim(), cIni = parseFloat(cTxt);
    if(temIni && (cTxt==='' || isNaN(cIni) || cIni<0)){ toast('Informe o custo por unidade do inventário.'); document.getElementById('pCustoInicial').focus(); return; }
    if(temIni && qIni<1){ toast('Informe a quantidade do inventário.'); document.getElementById('pQtdInicial').focus(); return; }
    const movs = qIni>0 ? [{ id:uid(), tipo:'entrada', inicial:true, data:hoje(), qtd:qIni, custoUnit:cIni }] : [];
    const novoId = uid();
    const vars = catVariacao(dados.categoria) && varRasc.length ? varRasc.map(v=>({ id:v.id, nome:v.nome })) : null;   // 2.38.0
    estado.produtos.push({ id:novoId, ...dados, ...(produtoFotoDuplicada?{foto:produtoFotoDuplicada}:{}), ...(vars ? { variacoes:vars } : {}), movimentacoes:movs });
    varRasc = [];
    produtoFotoDuplicada = '';
    registrarLog('cadastro', 'Produto criado', `${dados.nome}${dados.marca?' · '+dados.marca:''} · ${brl(dados.preco)}${qIni>0?' · '+qIni+' un. de inventário':''}`);
    const itInv = inventarioPendente && (estado.inventario||[]).find(x=>x.id===inventarioPendente);
    if(itInv){ itInv.pid = novoId; inventarioPendente = null; }   // item do inventário cadastrado
    salvar(); fechar('modalProduto'); render(); renderViewAtual();
    toast(qIni>0 ? `Produto salvo com ${qIni} un. de inventário.` : 'Produto salvo.');
    if(pdvCadastroCodigo){ pdvCadastroCodigo = null; if(viewAtual==='pdv'){ const np = prod(novoId); if(np) setTimeout(()=>pdvProdutoLido(np), 50); } }   // 2.37.0: veio do PDV → entra na venda
    else if(vars && qIni>0 && acessoTotal()) setTimeout(()=>distAbrir(novoId), 150);   // 2.38.0: já distribui o inventário entre as variações
  }
}
function excluirProduto(){ excluirProdutoId(document.getElementById('produtoId').value); }
function excluirProdutoId(id){
  const p = prod(id);
  const n = p.movimentacoes.length;
  pedirConfirmacao(`Excluir “${p.nome}” e ${n?`as ${n} movimentação(ões) do histórico dele`:'o cadastro'}? Isso não pode ser desfeito. Para só tirar o produto da lista, use “Arquivar”.`, ()=>{
    pedirSenha(()=>{
      estado.produtos = estado.produtos.filter(x=>x.id!==id);
      registrarLog('exclusao', 'Produto excluído', `${p.nome} · ${n} movimentação(ões) apagada(s) junto`);
      salvar(); fechar('modalProduto'); fechar('modalMov'); render(); renderViewAtual(); toast('Produto excluído.');
    }, `Excluir um produto apaga o histórico dele. Digite ${nomeSenha(nivelDaSenha())} para confirmar.`, nivelDaSenha());
  }, 'Excluir produto');
}

/* ===== Arquivar: tira o produto da lista sem apagar o histórico ===== */
function alternarArquivoProduto(){
  const id = document.getElementById('produtoId').value;
  fechar('modalProduto');
  arquivarProduto(id, !prod(id).arquivado);
}
function arquivarProduto(id, arquivar){
  const p = prod(id);
  if(arquivar){
    const est = estoqueDe(p);
    const msg = `Arquivar “${p.nome}”? Ele sai da lista do estoque, da Nova venda e da Compra em lote, mas o histórico é mantido e ele continua aparecendo quando você pesquisa pelo nome.`
      + (est>0 ? ` Atenção: ainda há ${est} unidade(s) em estoque.` : '');
    pedirConfirmacao(msg, ()=>{
      p.arquivado = true; p.dataArquivado = hoje();
      registrarLog('cadastro', 'Produto arquivado', p.nome);
      salvar(); render(); renderViewAtual(); if(aberto('modalMov')) renderMov(); toast('Produto arquivado.');
    }, 'Arquivar produto');
  } else {
    delete p.arquivado; delete p.dataArquivado;
    registrarLog('cadastro', 'Produto desarquivado', p.nome);
    salvar(); render(); renderViewAtual(); if(aberto('modalMov')) renderMov(); toast('Produto desarquivado.');
  }
}

/* =========================================================
   PDV — PONTO DE VENDA (tela inicial do app)
   Pensado para o leitor de código de barras no PC: o campo de leitura recebe o código,
   o visor mostra o produto em destaque e a lista ao lado soma a venda.
   - "Iniciar venda" abre a venda; cada leitura acrescenta 1 unidade do produto.
   - "Consultar preço" mostra o produto sem colocar na venda (vale para a próxima leitura).
     Sem venda aberta, toda leitura é uma consulta.
   - Desconto por item e na venda toda (R$ ou %), sempre com a senha do gerente.
   - "Finalizar venda" pede a forma de pagamento (só registro: o app não processa pagamentos)
     e lança uma saída "Venda" por produto, todas com o mesmo vendaId.
   Cada item da venda: { pid, qtd, desc?:{tipo:'valor'|'pct', v} } (desconto sobre o total da linha).
   A venda em andamento fica na sessionStorage: sobrevive a um F5, mas não vai para o backup nem para a nuvem.
   ========================================================= */
/* Formas de pagamento — iguais em todas as telas (2.22.0): Espécie, Pix, Cartão de débito, Cartão de crédito,
   A receber e Outros. Em "Outros", um campo de texto diz qual foi (gravado em pagamentoOutro). */
const PAGAMENTOS = [
  { id:'especie',  nome:'Espécie',           curto:'Espécie',   icone:'<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 9v.01M18 15v.01"/>' },
  { id:'pix',      nome:'Pix',               curto:'Pix',       icone:'<path d="M12 3l9 9-9 9-9-9z"/><path d="M8 12h8M12 8v8"/>' },
  { id:'debito',   nome:'Cartão de débito',  curto:'Débito',    icone:'<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M6 9h4M6 15h12"/>' },
  { id:'credito',  nome:'Cartão de crédito', curto:'Crédito',   icone:'<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20M6 15h4"/>' },
  { id:'areceber', nome:'A receber',         curto:'A receber', icone:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>' },
  { id:'outros',   nome:'Outros',            curto:'Outros',    icone:'<circle cx="6" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="18" cy="12" r="1.4"/>' }
];
function nomePagamento(id, curto){
  if(id==='varios') return 'Vários';   // venda paga com duas formas (2.10.0)
  if(id==='trocacredito') return curto ? 'Créd. troca' : 'Crédito de troca';   // 2.24.0: parte paga com o crédito de uma devolução
  const p = PAGAMENTOS.find(x=>x.id===id); return p ? (curto ? p.curto : p.nome) : '';
}
/* "Outros (transferência)" quando foi escrito qual */
function nomePagamentoDe(id, m, curto){ return id==='outros' && m && m.pagamentoOutro ? `${nomePagamento(id, curto)} (${m.pagamentoOutro})` : nomePagamento(id, curto); }
/* Texto completo: "Espécie R$ 20,00 + Pix R$ 30,00" quando a venda foi dividida */
function textoPagamentos(m){
  if(m && m.pagamento==='varios' && Array.isArray(m.pagamentos) && m.pagamentos.length)
    return m.pagamentos.map(x=>`${nomePagamentoDe(x.id, m)} ${fmtBRL(x.valor)}`).join(' + ');
  return nomePagamentoDe(m && m.pagamento, m);
}
/* 2.33.0: troco no pagamento em espécie. A venda guarda o que o cliente entregou (recebidoEspecie) e o troco devolvido
   (trocoEspecie). Não muda o valor da venda nem as Métricas: serve para conferir a gaveta (base para o futuro caixa).
   (O "troco" da troca, 2.24.0, é outra coisa: a sobra do crédito devolvida ao cliente.) */
function trocoTexto(m){ return m && m.recebidoEspecie>0 ? `recebido ${fmtBRL(m.recebidoEspecie)} · troco ${fmtBRL(m.trocoEspecie||0)}` : ''; }
function trocoSufixo(m){ const t = trocoTexto(m); return t ? ` (${t})` : ''; }
/* parte da venda paga em espécie */
function especieDe(pg, total){
  if(!pg) return 0;
  if(pg.pagamento==='especie') return cent(total);
  if(pg.pagamento==='varios') return cent((pg.pagamentos||[]).filter(x=>x.id==='especie').reduce((s,x)=>s+(x.valor||0),0));
  return 0;
}
/* bloco "Troco" das janelas Finalizar venda (pref 'fin') e Editar venda (pref 'ev') */
function trocoTela(pref, especie){
  const bloco = document.getElementById(pref+'TrocoBloco'); if(!bloco) return;
  const vis = especie>0.004, chk = document.getElementById(pref+'TrocoChk');
  bloco.hidden = !vis;
  document.getElementById(pref+'TrocoCampos').hidden = !(vis && chk.checked);
  const res = document.getElementById(pref+'TrocoRes');
  if(!vis || !chk.checked){ res.innerHTML = ''; return; }
  const rec = parseFloat(val(pref+'Recebido'));
  res.className = 'fin-troco-res';
  if(isNaN(rec) || !rec) res.innerHTML = `<span>Em espécie</span><b>${fmtBRL(especie)}</b>`;
  else if(rec < especie - 0.004){ res.classList.add('erro'); res.innerHTML = `<span>Valor recebido menor que o total em espécie (${fmtBRL(especie)})</span>`; }
  else { res.classList.add('ok'); res.innerHTML = `<span>Troco</span><b>${fmtBRL(cent(rec - especie))}</b>`; }
}
function trocoMarcar(pref, especie){
  trocoTela(pref, especie);
  if(document.getElementById(pref+'TrocoChk').checked) setTimeout(()=>document.getElementById(pref+'Recebido').focus(), 30);
}
/* → {} (sem troco) · { recebidoEspecie, trocoEspecie } · null (valor inválido: avisa) */
function trocoLer(pref, especie){
  const chk = document.getElementById(pref+'TrocoChk');
  if(!(especie>0.004) || !chk || !chk.checked) return {};
  const rec = cent(parseFloat(val(pref+'Recebido')));
  if(isNaN(rec) || !rec){ toast('Informe o valor recebido em espécie (ou desmarque “Troco”).'); document.getElementById(pref+'Recebido').focus(); return null; }
  if(rec < especie - 0.004){ toast(`Valor recebido menor que o total em espécie (${fmtBRL(especie)}).`); document.getElementById(pref+'Recebido').focus(); return null; }
  return { recebidoEspecie:rec, trocoEspecie:cent(rec - especie) };
}
/* Partes de uma receita por forma de pagamento: [{id, frac}]. Venda dividida → proporcional ao valor de cada forma. */
function partesPagamento(m){
  if(m.pagamento==='varios' && Array.isArray(m.pagamentos) && m.pagamentos.length){
    const t = m.pagamentos.reduce((s,x)=>s+(x.valor||0),0) || 1;
    return m.pagamentos.map(x=>({ id:x.id, frac:(x.valor||0)/t }));
  }
  return [{ id:m.pagamento||'', frac:1 }];
}
/* Lista de opções (select). semAReceber: na tela de recebimento não faz sentido "A receber". */
function opcoesPagamento(sel, m, semAReceber){
  const varios = sel==='varios' ? `<option value="varios" selected>Vários (${escapar(textoPagamentos(m||{pagamento:'varios'}))})</option>` : '';
  return `<option value="">Não informada</option>` + varios + PAGAMENTOS.filter(p=>!(semAReceber && p.id==='areceber')).map(p=>`<option value="${p.id}" ${p.id===sel?'selected':''}>${p.nome}</option>`).join('');
}
/* Select de pagamento + campo "Qual?" que aparece em Outros */
function campoPagamento(id, sel, m, semAReceber){
  return `<select id="${id}" aria-label="Forma de pagamento" onchange="pagOutroMostrar('${id}')">${opcoesPagamento(sel, m, semAReceber)}</select>
    <input type="text" id="${id}Outro" class="pag-outro" maxlength="40" placeholder="Qual forma? Ex: transferência, vale" value="${escapar(sel==='outros' && m && m.pagamentoOutro || '')}" ${sel==='outros'?'':'hidden'} aria-label="Qual forma de pagamento">`;
}
function pagOutroMostrar(id){
  const el = document.getElementById(id+'Outro'); if(!el) return;
  const mostra = val(id)==='outros'; el.hidden = !mostra;
  if(mostra) setTimeout(()=>el.focus(), 30);
}
/* Lê pagamento + texto de Outros → { pagamento, pagamentoOutro? } ou null (com aviso, se Outros sem texto) */
function lerCampoPagamento(id){
  const pagamento = val(id); if(!pagamento) return { pagamento:'' };
  if(pagamento!=='outros') return { pagamento };
  const outro = val(id+'Outro').trim();
  if(!outro){ toast('Escreva qual foi a forma de pagamento.'); const el = document.getElementById(id+'Outro'); if(el){ el.hidden = false; el.focus(); } return null; }
  return { pagamento, pagamentoOutro:outro.slice(0,40) };
}
/* Botões de pagamento (Finalizar, avulsa, editar venda) usam um campo de texto próprio para Outros */
function outroCampoAtualizar(idCampo, ativo, valor){
  const c = document.getElementById(idCampo); if(!c) return;
  c.hidden = !ativo;
  const inp = c.querySelector('input');
  if(inp && valor!==undefined) inp.value = valor;
}
function ehVendaMov(m){ return m.tipo==='avulsa' || m.tipo==='receb' || (m.tipo==='saida' && (m.motivo==='Venda' || (m.motivo==='A receber' && m.recebido))); }

const PDV_CHAVE = 'chinatown_pdv_v1';
let vendaScanAtivo = false;   // a câmera foi aberta pelo PDV
let compraScanIdx = null;     // linha da compra em lote que abriu a câmera
function pdvVazio(){ return { ativa:false, itens:[], desconto:null, acrescimo:null, consulta:false, combos:[], pix:null, dev:[], fase:null }; }   // dev/fase: troca (2.24.0)
function pdvCarregar(){
  try{
    const d = JSON.parse(sessionStorage.getItem(PDV_CHAVE));
    if(d && d.ativa && Array.isArray(d.itens)) return { ...pdvVazio(), ativa:true, itens:d.itens, desconto:d.desconto||null, acrescimo:d.acrescimo||null, combos:Array.isArray(d.combos) ? d.combos : [], pix:d.pix||null, dev:[], fase:null };   // 2.25.0: a devolução saiu do PDV
  }catch(e){}
  return pdvVazio();
}
function pdvGuardar(){
  try{
    if(pdv.ativa && !sandbox.ativo) sessionStorage.setItem(PDV_CHAVE, JSON.stringify({ ativa:true, itens:pdv.itens, desconto:pdv.desconto, acrescimo:pdv.acrescimo||null, combos:pdv.combos||[], pix:pdv.pix||null, dev:pdv.dev||[], fase:pdv.fase||null }));
    else sessionStorage.removeItem(PDV_CHAVE);
  }catch(e){}
}
let pdv = pdvCarregar();
let pdvVisor = { tipo:'livre' };
let pdvFimFesta = null;   // livre | produto {pid, modo} | erro {titulo, texto} | concluida {...}
const cent = v => Math.round(v*100)/100;

/* Serviço cadastrado (Configurações → Serviços) visto como um "produto" da venda: sem estoque e sem promoção */
function servicoDe(sid){ return (estado.servicos||[]).find(x=>x.id===sid); }
function servicoComoProduto(sid){
  const sv = servicoDe(sid); if(!sv) return null;
  return { id:'sv:'+sv.id, sid:sv.id, servico:true, nome:sv.nome, marca:'', preco:sv.valor, categoria:'Serviços', custo:sv.custo||0, foto:sv.foto||'' };
}
/* Item avulso dentro da venda (2.20.0): produto ou serviço fora do estoque, digitado na hora */
function avulsoComoProduto(it, i){
  const a = it.av;
  return { id:'av:'+i, av:true, servico:true, avTipo:a.tipo, avCat:a.tipo==='produto' ? a.categoria||'' : '', nome:a.descricao, marca:'', preco:a.unit, categoria:categoriaAvulsa(a), custo:a.custo||0, foto:'' };
}
function itemDaVenda(it, i){ return it.av ? avulsoComoProduto(it, i) : it.sid ? servicoComoProduto(it.sid) : prod(it.pid); }

/* ----- Combos e Kits (2.16.0; tipos na 2.20.0) -----
   estado.combos = [{ id, titulo, tipo, ... }]
   tipo 'fixo' (ou sem tipo, combos antigos): itens:[{pid|sid, qtd}] predefinidos; o preço é a soma dos itens
     menos o desconto { tipo:'valor'|'pct', v }. Combos antigos podem ter preco (preço próprio): continua valendo.
   tipo 'kit' ("Monte seu Kit"): etapas:[{ nome, opcional, opcoes:[{pid|sid}] }] e preco único. No PDV, o caixa
     escolhe 1 item de cada etapa (janela "Montar kit").
   Na venda, os itens entram como linhas próprias marcadas com cb (instância) e cbQtd; a diferença entre o preço do
   combo/kit e a soma dos itens vira a linha "Ajuste do combo". Tirar um item ou baixar a quantidade desfaz o combo.
   EM TESTE (2.20.0): o comportamento dos dois tipos pode mudar depois do uso na loja. */
/* 2.30.0: Kits ("Monte seu Kit") saem da interface, mas o código continua funcionando, escondido.
   Ligar (true) quando a loja quiser kits: volta a escolha "Que tipo de combo?", o formulário de etapas e os kits no PDV.
   Desligado, um kit que ainda exista aparece em Ajustes como "Kit (desativado)", só com a opção de excluir. */
let KITS_ATIVOS = false;
function comboDe(id){ return (estado.combos||[]).find(c=>c.id===id); }
/* Combo da venda: cadastrado (Ajustes da Loja) ou montado na hora pelo Gerente (2.23.0, "sob medida": não fica salvo) */
function comboDaVenda(cb){ return cb && cb.sobMedida ? { id:cb.cid, titulo:cb.sobMedida.titulo, tipo:'kit', preco:cb.sobMedida.preco, sobMedida:true } : comboDe(cb && cb.cid); }
function comboEhKit(c){ return !!c && c.tipo==='kit'; }
function comboItemProd(it){ return it.av ? avulsoComoProduto(it, 'cb') : it.sid ? servicoComoProduto(it.sid) : prod(it.pid); }   // av: item avulso de combo salvo pelo gerente (2.25.0)
function comboSoma(c){ return cent((c.itens||[]).reduce((s,it)=>{ const p = comboItemProd(it); return s + (p ? (p.preco||0)*it.qtd : 0); }, 0)); }
function comboDescontoSobre(d, soma){ return !d || !(d.v>0) ? 0 : Math.min(soma, cent(d.tipo==='pct' ? soma*d.v/100 : d.v)); }
function comboPreco(c){
  if(comboEhKit(c)) return c.preco||0;
  const soma = comboSoma(c);
  if(c.desconto) return cent(soma - comboDescontoSobre(c.desconto, soma));
  return c.preco!=null ? c.preco : soma;
}
/* ajuste na venda (para mais ou para menos), sobre a soma dos itens escolhidos pelo preço do dia */
function comboAjusteSobre(c, somaItens){
  if(comboEhKit(c)) return cent((c.preco||0) - somaItens);
  if(c.desconto) return -comboDescontoSobre(c.desconto, somaItens);
  return c.preco!=null ? cent(c.preco - somaItens) : 0;
}
function comboResumo(c){
  if(comboEhKit(c)) return (c.etapas||[]).map(e=>e.nome + (e.opcional ? ' (opcional)' : '')).join(' + ');
  return (c.itens||[]).map(it=>{ const p = comboItemProd(it); return (it.qtd>1 ? it.qtd+'× ' : '') + (p ? p.nome : 'item removido'); }).join(' + ');
}
function qtdNaVenda(pid, excetoI, vid){ return pdv.itens.reduce((s,x,i)=>s + (x.pid===pid && i!==excetoI && (vid===undefined || (x.var||'')===vid) ? x.qtd : 0), 0); }   // 2.38.0: vid = só daquela variação ('' = Não definido)

/* Contas da venda em andamento */
function pdvResumo(){
  pdv.itens = pdv.itens.filter(it=>itemDaVenda(it));   // produto/serviço excluído em outro aparelho sai da lista
  const linhas = pdv.itens.map((it,i)=>{
    const p = itemDaVenda(it, i), unit = p.preco||0, bruto = cent(unit*it.qtd);
    // 1º a promoção vigente (automática), 2º o desconto manual do item, sobre o que sobrou
    const pr = promoDoProduto(p);
    const descPromo = pr ? cent(pr.descUnit*it.qtd) : 0;
    const base = cent(bruto - descPromo);
    const descManual = it.desc ? Math.min(base, cent(it.desc.tipo==='pct' ? base*it.desc.v/100 : it.desc.v)) : 0;
    const acr = it.acr ? cent(it.acr.tipo==='pct' ? base*it.acr.v/100 : it.acr.v) : 0;   // 2.23.0: acréscimo no item
    const desc = cent(descPromo + descManual);
    return { i, it, p, unit, bruto, promo: pr ? pr.promo : null, unitPromo: pr ? cent(unit-pr.descUnit) : unit, descPromo, base, descManual, acr, desc, liquido:cent(bruto-desc+acr) };
  });
  // combos: a diferença entre o preço do combo e a soma dos itens (pelo preço do dia, já com promoção) vira o ajuste
  pdv.combos = (pdv.combos||[]).filter(cb=>comboDaVenda(cb) && pdv.itens.some(x=>x.cb===cb.iid));
  pdv.itens.forEach(x=>{ if(x.cb && !pdv.combos.some(cb=>cb.iid===x.cb)){ delete x.cb; delete x.cbQtd; } });
  const ajustes = pdv.combos.map(cb=>{
    const c = comboDaVenda(cb), ls = linhas.filter(l=>l.it.cb===cb.iid);
    const somaItens = cent(ls.reduce((s,l)=>s + l.unitPromo*(l.it.cbQtd||l.it.qtd), 0));
    const valor = comboAjusteSobre(c, somaItens);
    return { iid:cb.iid, cid:cb.cid, titulo:c.titulo, kit:comboEhKit(c) && !c.sobMedida, sobMedida:!!c.sobMedida, valor, preco:cent(somaItens + valor) };
  });
  const ajuste = cent(ajustes.reduce((s,a)=>s+a.valor,0));
  const bruto = cent(linhas.reduce((s,l)=>s+l.bruto,0)), liquidoItens = cent(linhas.reduce((s,l)=>s+l.liquido,0));
  const subtotal = cent(liquidoItens + ajuste);
  const d = pdv.desconto, a = pdv.acrescimo;
  const descVenda = d ? Math.min(subtotal, cent(d.tipo==='pct' ? subtotal*d.v/100 : d.v)) : 0;
  const acrVenda = a ? cent(a.tipo==='pct' ? subtotal*a.v/100 : a.v) : 0;   // 2.23.0: acréscimo na venda toda
  const acrItens = cent(linhas.reduce((s,l)=>s+l.acr,0));
  const total = cent(subtotal-descVenda+acrVenda);
  // 2.24.0: troca — os produtos devolvidos viram crédito, que abate o total da venda nova (sobra = troco)
  pdv.dev = (pdv.dev||[]).filter(d=>prod(d.pid));
  const dev = pdv.dev.map((d,i)=>({ i, d, p:prod(d.pid), unit:d.credito||0, total:cent((d.credito||0)*d.qtd) }));
  const credito = cent(dev.reduce((s,x)=>s+x.total,0));
  return { linhas, bruto, subtotal, liquidoItens, ajustes, ajuste, descVenda, acrVenda, acrItens, acrTotal:cent(acrItens+acrVenda), total, unidades:linhas.reduce((s,l)=>s+l.it.qtd,0),
           dev, credito, devUnidades:dev.reduce((s,x)=>s+x.d.qtd,0), aPagar:Math.max(0, cent(total-credito)), troco:Math.max(0, cent(credito-total)) };
}
/* Desconto em % mostra a porcentagem entre parênteses; em R$ não repete o valor */
function rotuloDesconto(d){ return d && d.tipo==='pct' ? ` (${String(d.v).replace('.',',')}%)` : ''; }

/* ----- Ações principais ----- */
function pdvFocar(){ if(viewAtual==='pdv' && window.matchMedia && matchMedia('(pointer:fine)').matches){ const b = document.getElementById('pdvBusca'); if(b) b.focus(); } }
function pdvIniciar(usarConsulta = true){
  // caixa livre mostrando uma consulta de preço: "Iniciar venda" já começa com esse produto
  const v = pdvVisor;
  if(usarConsulta && !pdv.ativa && v.tipo==='produto' && v.modo==='consulta' && prod(v.pid)){ pdvIniciarCom(v.pid); return; }
  pdv = { ...pdvVazio(), ativa:true };
  pdvVisor = { tipo:'livre' };
  pdvGuardar(); renderPdv(); pdvFocar();
}
/* Atalho do botão ⊕ (Estoque e Histórico): abre o PDV já com uma venda iniciada */
function pdvNovaVenda(){ mostrarView('pdv'); if(!pdv.ativa) pdvIniciar(false); }
function pdvCancelar(){
  const zerar = ()=>{ pdv = pdvVazio(); pdvVisor = { tipo:'livre' }; pdvGuardar(); renderPdv(); pdvFocar(); };
  const nDev = (pdv.dev||[]).length;
  if(!pdv.itens.length && !nDev){ zerar(); return; }
  pedirConfirmacao(nDev ? `Cancelar a troca em andamento? ${nDev} item(ns) devolvido(s) e ${pdv.itens.length} item(ns) da venda serão descartados. Nada foi registrado no estoque.`
    : `Cancelar a venda em andamento? Os ${pdv.itens.length} item(ns) da lista serão descartados. Nada foi baixado do estoque.`, zerar, nDev ? 'Cancelar troca' : 'Cancelar venda');
}
function pdvConsultar(){
  if(pdv.ativa) pdv.consulta = !pdv.consulta;
  else pdvVisor = { tipo:'livre' };
  renderPdv();
  const b = document.getElementById('pdvBusca'); if(b) b.focus();
}

/* ----- Leitura do código / busca ----- */
function pdvBuscar(q){
  q = q.toLowerCase().trim();
  if(!q) return [];
  return buscarAte(estado.produtos.filter(p=>!p.arquivado), q, camposProduto, 8);
}
function pdvBuscarServicos(q){
  q = q.toLowerCase().trim();
  if(!q || !servicosAtivos()) return [];
  return buscarAte([...(estado.servicos||[])].sort((a,b)=>a.nome.localeCompare(b.nome,'pt-BR')), q, sv=>[sv.nome, sv.codigoBarras], 5);
}
function pdvBuscarCombos(q){
  q = q.toLowerCase().trim();
  if(!q) return [];
  return buscarAte((estado.combos||[]).filter(c=>KITS_ATIVOS || !comboEhKit(c)).sort((a,b)=>a.titulo.localeCompare(b.titulo,'pt-BR')), q, c=>[c.titulo], 5);
}
/* O combo cabe no estoque? (conta o que já está nesta venda) → '' ou o motivo */
function comboFalta(c){
  if(comboEhKit(c)){   // kit: cada etapa obrigatória precisa de pelo menos uma opção disponível
    if(!(c.preco>0)) return 'sem preço';
    for(const e of c.etapas||[]){
      if(e.opcional) continue;
      if(!kitOpcoesDe(e).some(o=>kitOpcaoLivre(o, []))) return `nada disponível em “${e.nome}”`;
    }
    return '';
  }
  for(const it of c.itens||[]){
    if(it.av) continue;   // item avulso: sem estoque
    if(it.sid){ if(!servicoDe(it.sid)) return 'serviço removido'; continue; }
    const p = prod(it.pid);
    if(!p || p.arquivado) return 'produto removido';
    if(!(p.preco>0)) return `${p.nome} sem preço`;
    const naVenda = pdv.ativa ? qtdNaVenda(p.id) : 0;
    if(it.qtd > estoqueDe(p) - naVenda) return `sem estoque de ${p.nome}`;
  }
  return '';
}
function pdvFiltrar(){
  const res = document.getElementById('pdvResultados');
  const q = val('pdvBusca');
  const lista = pdvBuscar(q), servs = pdvBuscarServicos(q), combos = pdvBuscarCombos(q);
  if(!q.trim()){ res.innerHTML = ''; return; }
  // 2.25.0: no celular a lista abre para baixo; o campo sobe para o alto da tela para caber a lista
  if(window.matchMedia && matchMedia('(max-width:900px)').matches){ const l = document.querySelector('.pdv-leitor'); if(l && l.getBoundingClientRect().top > 140) l.scrollIntoView({ block:'start', behavior:'smooth' }); }
  if(pdv.ativa && pdv.fase==='devolucao'){   // 2.24.0: produto devolvido volta ao estoque, mesmo que esteja zerado
    res.innerHTML = lista.length ? lista.map(p=>`
      <div class="pdv-res" onmousedown="event.preventDefault();pdvEscolher('${p.id}')">
        <span class="pdv-res-nome">${p.marca?`<span class="pdv-res-marca">${escapar(p.marca)} — </span>`:''}${escapar(p.nome)}</span>
        <span class="pdv-res-est">devolução</span><b>${fmtBRL(p.preco||null)}</b>
      </div>`).join('') : '<div class="pdv-res vazio">Nenhum produto encontrado.</div>';
    return;
  }
  const av = pdvAvulsoDaBusca(q);
  const htmlAvulso = av ? ['produto','servico'].map(t=>`
    <div class="pdv-res pdv-res-avulso" onmousedown="event.preventDefault();pdvAvulsoAbrir('${t}')">
      <span class="pdv-res-nome">Adicionar ${t==='produto' ? 'produto' : 'serviço'} avulso<small>Fora do estoque, entra nesta venda</small></span>
      <span class="pdv-res-est">avulso</span><b>+</b>
    </div>`).join('') : '';
  const htmlCombos = combos.map(c=>{ const falta = comboFalta(c); return `
    <div class="pdv-res pdv-res-combo${falta?' esgotado':''}"${falta?' aria-disabled="true"':''} onmousedown="event.preventDefault();pdvAdicionarCombo('${c.id}')">
      <span class="pdv-res-nome"><span class="pdv-res-marca">${comboEhKit(c) ? 'Kit' : 'Combo'} — </span>${escapar(c.titulo)}<small>${escapar(comboResumo(c))}</small></span>
      <span class="pdv-res-est${falta?' zero':''}">${falta ? escapar(falta) : comboEhKit(c) ? 'kit' : 'combo'}</span>
      <b>${fmtBRL(comboPreco(c))}</b>
    </div>`; }).join('');
  const htmlServ = servs.map(sv=>`
    <div class="pdv-res pdv-res-serv" onmousedown="event.preventDefault();pdvAdicionarServico('${sv.id}')">
      <span class="pdv-res-nome"><span class="pdv-res-marca">Serviço — </span>${escapar(sv.nome)}</span>
      <span class="pdv-res-est">serviço</span>
      <b>${fmtBRL(sv.valor)}</b>
    </div>`).join('');
  res.innerHTML = (lista.length || servs.length || combos.length || av) ? htmlAvulso + htmlCombos + lista.map(p=>{
    // disponível = estoque − o que já está nesta venda; sem unidade disponível, a linha fica cinza e não pode ser escolhida
    const est = estoqueDe(p), naVenda = pdv.ativa ? qtdNaVenda(p.id) : 0, disp = est - naVenda;
    const esgotado = disp<=0;
    return `
    <div class="pdv-res${esgotado?' esgotado':''}"${esgotado?' aria-disabled="true"':''} onmousedown="event.preventDefault();pdvEscolher('${p.id}')">
      <span class="pdv-res-nome">${p.marca?`<span class="pdv-res-marca">${escapar(p.marca)} — </span>`:''}${escapar(p.nome)}</span>
      <span class="pdv-res-est${esgotado?' zero':''}">${est<=0 ? 'sem estoque' : esgotado ? `todas as ${est} un. já na venda` : (naVenda ? `${disp} de ${est} un.` : est+' un.')}</span>
      <b>${fmtBRL(p.preco||null)}</b>
    </div>`; }).join('') + htmlServ : '<div class="pdv-res vazio">Nenhum produto ou serviço encontrado.</div>';
}
/* "Adicionar produto avulso" / "Adicionar serviço avulso" na busca (2.20.0) → 'produto' | 'servico' | null.
   Vale ao digitar a frase (ou o começo dela, a partir de "adicionar") ou qualquer busca com "avulso". */
function pdvAvulsoDaBusca(q){
  const n = String(q||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ').trim();
  if(n.length<4) return null;
  const temAvulso = /avuls/.test(n), comeco = 'adicionar'.startsWith(n) || n.startsWith('adicionar');
  if(!temAvulso && !comeco) return null;
  if(/serv/.test(n)) return 'servico';
  if(/prod/.test(n)) return 'produto';
  return temAvulso || comeco ? 'produto' : null;
}
function pdvAvulsoAbrir(tipo){
  pdvLimparBusca();
  if(nivelAtual()==='consulta') return;
  abrirAvulsa(null, tipo==='servico' ? 'servico' : 'produto');
}
function pdvEscolher(id){ const p = prod(id); if(p) pdvProdutoLido(p); }
function pdvLimparBusca(){ document.getElementById('pdvBusca').value = ''; document.getElementById('pdvResultados').innerHTML = ''; }
/* Enter no campo (é o que o leitor USB envia ao fim da leitura):
   1º código de barras ou SKU exato; 2º o único resultado da busca. */
function pdvEnter(){
  const q = val('pdvBusca').trim();
  if(!q) return;
  const ql = q.toLowerCase();
  const exato = estado.produtos.find(p=>!p.arquivado && ((p.codigoBarras && p.codigoBarras===q) || (p.codigo && p.codigo.toLowerCase()===ql)));
  if(exato){ pdvProdutoLido(exato); return; }
  if(pdv.ativa && pdv.fase==='devolucao'){   // devolução: só produtos do estoque
    const l = pdvBuscar(q);
    if(l.length===1 && !l.aprox){ pdvProdutoLido(l[0]); return; }
    toast(l.length ? 'Mais de um resultado: escolha na lista.' : 'Produto não encontrado. Na devolução, só entram produtos do estoque.');
    return;
  }
  const svCod = (estado.servicos||[]).find(sv=>sv.codigoBarras && sv.codigoBarras===q);   // código da loja (2.17.0)
  if(svCod){ pdvLimparBusca(); pdvAdicionarServico(svCod.id); return; }
  const av = pdvAvulsoDaBusca(q);
  if(av){ pdvAvulsoAbrir(av); return; }   // "Adicionar produto avulso" / "Adicionar serviço avulso" + Enter
  const lista = pdvBuscar(q), servs = pdvBuscarServicos(q), combos = pdvBuscarCombos(q);
  if(lista.aprox || servs.aprox || combos.aprox){ toast('Não achei exatamente esse nome: escolha na lista.'); return; }   // 2.32.0
  const comboExato = (estado.combos||[]).find(c=>c.titulo.toLowerCase()===ql);
  if(comboExato){ pdvAdicionarCombo(comboExato.id); return; }
  if(lista.length===1 && !servs.length && !combos.length){ pdvProdutoLido(lista[0]); return; }
  if(!lista.length && servs.length===1 && !combos.length){ pdvLimparBusca(); pdvAdicionarServico(servs[0].id); return; }
  if(!lista.length && !servs.length && combos.length===1){ pdvAdicionarCombo(combos[0].id); return; }
  if(lista.length + servs.length + combos.length > 1){ toast('Mais de um resultado: escolha na lista.'); return; }
  pdvLimparBusca();
  const ehCodigo = /^[\d\s]{6,}$/.test(q) && q.replace(/\D/g,'').length>=6;   // 2.37.0: parece código de barras
  pdvVisor = { tipo:'erro', titulo:'Código não encontrado', texto:q, ...(ehCodigo ? { codigo:q.replace(/\D/g,'') } : {}) };
  renderPdv();
}
/* 2.37.0: "Cadastrar novo produto" a partir do código de barras não reconhecido no PDV.
   Gerente/Administrador abre direto; Caixa pede a senha. Depois de salvar, o produto entra na venda. */
let pdvCadastroCodigo = null;
function pdvCadastrarCodigo(){
  const cod = pdvVisor && pdvVisor.codigo; if(!cod || nivelAtual()==='consulta') return;
  senhaSeNaoGerente(()=>{
    abrirProduto();
    pdvCadastroCodigo = cod;
    document.getElementById('pCodigoBarras').value = fmtCodBarras(cod);
    setTimeout(()=>{ const n = document.getElementById('pNome'); if(n) n.focus(); }, 120);
  }, 'Cadastrar um produto novo. Digite a senha do gerente ou do administrador.');
}
function pdvTeclaBusca(e){
  if(e.key==='Enter'){ e.preventDefault(); pdvEnter(); }
  else if(e.key==='Escape'){ e.preventDefault(); pdvEsc(); }
}
/* Tecla Esc no PDV (2.23.0): 1º limpa a busca, se tiver texto; senão cancela a venda em andamento
   (com a confirmação de sempre quando há itens) ou limpa a tela depois de uma consulta de preço. */
function pdvEsc(){
  const b = document.getElementById('pdvBusca');
  if(b && b.value.trim()){ pdvLimparBusca(); return; }
  if(pdv.ativa){ pdvCancelar(); return; }
  if(pdvVisor.tipo!=='livre'){ pdvVisor = { tipo:'livre' }; renderPdv(); pdvFocar(); }
}
function pdvCodigoLido(cod){ document.getElementById('pdvBusca').value = cod; pdvEnter(); }   // leitura pela câmera
function pdvCamera(){ vendaScanAtivo = true; abrirScanner(); }

function pdvProdutoLido(p){
  const q = val('pdvBusca').trim();   // 2.38.0: buscou pelo nome da variação ("kakashi")? ela vem primeiro na lista
  pdvLimparBusca();
  if(pdv.ativa && pdv.fase==='devolucao'){ pdvDevAdicionar(p.id); return; }
  if(!pdv.ativa || pdv.consulta){   // consulta de preço: não entra na venda
    pdv.consulta = false;
    pdvVisor = { tipo:'produto', pid:p.id, modo:'consulta' };
    renderPdv(); pdvFocar();
    return;
  }
  pdvAdicionar(p.id, undefined, q);
}
function pdvAdicionar(pid, vid, q){
  const p = prod(pid); if(!p) return;
  if(!pdv.ativa) pdv = { ...pdvVazio(), ativa:true };
  const erro = (titulo, texto)=>{ pdvVisor = { tipo:'erro', titulo, texto, pid }; renderPdv(); pdvFocar(); };
  if(!(p.preco>0)) return erro('Produto sem preço de venda', `Cadastre o preço de “${p.nome}” no Estoque antes de vender.`);
  const est = estoqueDe(p), comVar = temVariacoes(p);
  if(qtdNaVenda(pid) + 1 > est) return erro(est<=0 ? 'Sem estoque' : 'Estoque insuficiente', est<=0 ? p.nome : `${p.nome}: só há ${est} un. em estoque.`);
  if(comVar && vid===undefined){   // 2.38.0: produto com variações → o caixa escolhe qual saiu
    varEscolher(pid, v=>pdvAdicionar(pid, v), { venda:true, q, naVenda:v=>qtdNaVenda(pid, -1, v) });
    return;
  }
  const v = comVar ? (vid||'') : undefined;
  if(comVar){
    const ev = estoqueVar(p, v);
    if(qtdNaVenda(pid, -1, v) + 1 > ev) return erro(ev<=0 ? 'Sem estoque' : 'Estoque insuficiente', ev<=0 ? nomeVar(p, v) : `${nomeVar(p, v)}: só há ${ev} un. em estoque.`);
  }
  const it = pdv.itens.find(x=>x.pid===pid && !x.cb && (!comVar || (x.var||'')===v));
  if(it) it.qtd += 1; else pdv.itens.push(comVar ? { pid, qtd:1, var:v } : { pid, qtd:1 });
  pdvVisor = { tipo:'produto', pid, modo:'adicionado', ...(comVar ? { var:v } : {}) };
  pdvGuardar(); renderPdv(); pdvFocar();
}
/* 2.38.0: item de produto com variações que entrou sem a escolha (combo, venda antiga): pergunta antes de seguir */
function pdvFaltaVar(){ return pdv.itens.findIndex(x=>x.pid && !x.av && !x.sid && x.var===undefined && temVariacoes(prod(x.pid))); }
function pdvGarantirVars(depois){
  const i = pdvFaltaVar(); if(i<0){ if(depois) depois(); return; }
  const it = pdv.itens[i], p = prod(it.pid);
  varEscolher(it.pid, v=>{ if(pdv.itens[i]===it){ it.var = v; pdvGuardar(); renderPdv(); } pdvGarantirVars(depois); },
    { venda:true, naVenda:v=>qtdNaVenda(it.pid, i, v), titulo:`Qual ${varRotulo(p).toLowerCase()}?`, dica:it.cb ? `Item do combo${it.qtd>1 ? ` (${it.qtd} un.)` : ''}: escolha o ${varRotulo(p).toLowerCase()}.` : '' });
}
/* trocar a variação de uma linha da venda (toque no nome da variação) */
function pdvTrocarVar(i){
  const it = pdv.itens[i], p = it && prod(it.pid); if(!p || !temVariacoes(p)) return;
  varEscolher(it.pid, v=>{
    if(pdv.itens[i]!==it) return;
    const livre = estoqueVar(p, v) - qtdNaVenda(it.pid, i, v);
    if(it.qtd > livre){ toast(livre>0 ? `Só há ${livre} un. de ${nomeVar(p, v)}.` : `Sem estoque de ${nomeVar(p, v)}.`); return; }
    it.var = v;
    const j = it.cb ? -1 : pdv.itens.findIndex((x,k)=>k!==i && !x.cb && x.pid===it.pid && (x.var||'')===v);
    if(j>=0){ pdv.itens[j].qtd += it.qtd; pdv.itens.splice(i,1); }   // já havia uma linha dessa variação: junta
    pdvVisor = { tipo:'produto', pid:it.pid, modo:'adicionado', var:v };
    pdvGuardar(); renderPdv(); pdvFocar();
  }, { venda:true, atual:it.var===undefined ? null : (it.var||''), naVenda:v=>qtdNaVenda(it.pid, i, v) });
}
/* ----- Troca / devolução (2.24.0) -----
   1º "Devolução": cada produto lido entra como crédito (preço atual; o gerente pode mudar o valor).
   2º "Próximo": os produtos lidos entram na venda nova; o crédito abate o total. Se o crédito for maior, a sobra é troco
   (em espécie ou Pix). Ao confirmar, o produto devolvido volta ao estoque (entrada com o selo "Devolução"). */
function pdvDevolucaoIniciar(){
  if(nivelAtual()==='consulta') return;
  if(pdv.ativa && (pdv.itens.length || (pdv.dev||[]).length)){ toast('Termine ou cancele a venda em andamento antes de começar uma devolução.'); return; }
  pdv = { ...pdvVazio(), ativa:true, fase:'devolucao' };
  pdvVisor = { tipo:'livre' };
  pdvGuardar(); renderPdv(); pdvFocar();
}
function pdvDevAdicionar(pid){
  const p = prod(pid); if(!p) return;
  const credito = cent(p.preco||0);
  const d = pdv.dev.find(x=>x.pid===pid && x.credito===credito);
  if(d) d.qtd += 1; else pdv.dev.push({ pid, qtd:1, credito });
  pdvVisor = { tipo:'devolvido', pid };
  pdvGuardar(); renderPdv(); pdvFocar();
  if(!(credito>0)) pdvDevCreditoAbrir(pdv.dev.findIndex(x=>x.pid===pid && x.credito===credito));
}
function pdvDevQtd(i, delta){
  const d = pdv.dev[i]; if(!d) return;
  d.qtd = Math.max(1, (parseInt(d.qtd)||1) + delta);
  pdvGuardar(); renderPdv();
}
function pdvDevDefinirQtd(i, q){ const d = pdv.dev[i]; if(!d) return; d.qtd = Math.max(1, parseInt(q)||1); pdvGuardar(); renderPdv(); }
function pdvDevRemover(i){
  pdv.dev.splice(i,1);
  pdvVisor = { tipo:'livre' };
  pdvGuardar(); renderPdv(); pdvFocar();
}
/* Próximo: da devolução para a venda nova (pode voltar para devolver mais itens) */
function pdvDevProximo(){
  if(!(pdv.dev||[]).length){ toast('Leia os produtos que o cliente está devolvendo.'); return; }
  if(pdv.dev.some(d=>!(d.credito>0))){ toast('Há produto devolvido sem valor de crédito.'); return; }
  pdv.fase = null; pdvVisor = { tipo:'livre' };
  pdvGuardar(); renderPdv(); pdvFocar();
}
function pdvDevVoltar(){ pdv.fase = 'devolucao'; pdv.consulta = false; pdvVisor = { tipo:'livre' }; pdvGuardar(); renderPdv(); pdvFocar(); }
/* Valor do crédito de um item devolvido: no modo Caixa pede a senha do gerente */
let devCreditoI = null;
function pdvDevCreditoAbrir(i){
  const d = pdv.dev[i], p = d && prod(d.pid); if(!p) return;
  devCreditoI = i;
  document.getElementById('dvcProduto').innerHTML = `<b>${escapar(p.nome)}</b>${p.marca?` <span>· ${escapar(p.marca)}</span>`:''}<small>Preço atual de venda: ${p.preco>0 ? fmtBRL(p.preco) : 'sem preço'}</small>`;
  document.getElementById('dvcValor').value = d.credito>0 ? d.credito : '';
  abrir('modalCredito');
  setTimeout(()=>{ const el = document.getElementById('dvcValor'); el.focus(); el.select(); }, 60);
}
function pdvDevCreditoSalvar(){
  const v = cent(parseFloat(val('dvcValor'))), i = devCreditoI, d = pdv.dev[i];
  if(!d) { fechar('modalCredito'); return; }
  if(!(v>0)){ toast('Informe o valor do crédito por unidade.'); return; }
  const p = prod(d.pid);
  const aplicar = ()=>{ d.credito = v; fechar('modalCredito'); pdvGuardar(); renderPdv(); pdvFocar(); toast('Crédito atualizado.'); };
  if(v===cent(p.preco||0)){ aplicar(); return; }
  senhaSeNaoGerente(aplicar, `Crédito de ${fmtBRL(v)} por unidade para “${p.nome}”. Digite a senha do gerente ou do administrador para confirmar.`);
}

/* =========================================================
   DEVOLUÇÃO / TROCA em modal (2.25.0) — só aparelho Gerente, pelo ⊕ do Estoque
   1) produtos devolvidos (crédito = preço atual, editável; "avariado / defeito?" por item)
   2) "Próximo": trocar em outro produto ou finalizar
   3) compra nova dentro do modal; o crédito abate (a pagar ou troco)
   Ao finalizar usa a mesma janela "Finalizar" do PDV: a venda do PDV em andamento fica guardada e volta depois.
   ========================================================= */
let dv = null;           // { linhas:[{k,pid,qtd,credito,avaria}], itens:[{pid|sid,qtd}], fase:'dev'|'escolha'|'compra' }
let trocaModal = null;   // { pdvReal, visorReal } enquanto a janela Finalizar está aberta para a troca
function abrirDevolucao(){
  if(nivelAtual()!=='gerente'){ toast('Devolução é só para o aparelho Gerente.'); return; }
  dv = { linhas:[{ k:uid(), pid:null, qtd:1, credito:null, avaria:false }], itens:[], fase:'dev' };
  document.getElementById('dvData').value = hoje();
  dvRender();
  abrir('modalDevolucao');
  setTimeout(()=>{ const b = document.querySelector('#dvCorpo .dv-busca input'); if(b && matchMedia('(pointer:fine)').matches) b.focus(); }, 80);
}
function dvResumo(){
  const devs = dv.linhas.filter(l=>l.pid && prod(l.pid));
  const credito = cent(devs.reduce((s,l)=>s+(l.credito||0)*l.qtd,0));
  const itens = dv.itens.map((it,i)=>{ const p = it.sid ? servicoComoProduto(it.sid) : prod(it.pid); return p ? { i, it, p, unit:p.preco||0, total:cent((p.preco||0)*it.qtd) } : null; }).filter(Boolean);
  const total = cent(itens.reduce((s,x)=>s+x.total,0));
  return { devs, credito, itens, total, aPagar:Math.max(0,cent(total-credito)), troco:Math.max(0,cent(credito-total)) };
}
const DV_CAM = '<svg viewBox="0 0 24 24"><path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.5"/></svg>';
function dvRender(){
  const r = dvResumo(), corpo = document.getElementById('dvCorpo'), rod = document.getElementById('dvRodape');
  document.getElementById('dvTitulo').textContent = dv.fase==='compra' ? 'Troca: compra nova' : 'Devolução / troca';
  const resumoDev = `<div class="dv-resumo-dev"><span>Devolvidos: ${r.devs.map(l=>`${l.qtd>1?l.qtd+'× ':''}${escapar(nomeVar(prod(l.pid), l.var))}${l.avaria?' <em class="dv-av">defeito</em>':''}`).join(', ')}</span>
    <b>Crédito ${fmtBRL(r.credito)}</b></div>`;
  if(dv.fase==='dev'){
    corpo.innerHTML = `<label class="pdv-fin-rot">Produtos devolvidos</label>
      <div class="dv-linhas">${dv.linhas.map((l,i)=>{
        const p = l.pid && prod(l.pid);
        return `<div class="dv-linha">
          ${p ? `<div class="dv-prod"><span><b>${escapar(p.nome)}</b>${temVariacoes(p) ? `<small>${escapar(varRotulo(p))}: ${escapar(varNome(p, l.var) || 'Não definido')}</small>` : ''}${p.marca?`<small>${escapar(p.marca)}</small>`:''}</span>
              <button type="button" class="btn btn-claro btn-mini" onclick="dvTrocarProduto(${i})">Trocar produto</button></div>`
            : `<div class="dv-prod-busca"><div class="campo-busca dv-busca">${BUSCA_LUPA}
                <input type="search" enterkeyhint="search" id="dvBusca_${l.k}" data-ao-ler="dvLido" placeholder="Nome do produto ou código de barras" autocomplete="off"
                  oninput="dvBuscar(${i})" onkeydown="if(event.key==='Enter'){event.preventDefault();dvEnter(${i})}" onblur="setTimeout(()=>{const s=document.getElementById('dvSug_${l.k}');if(s)s.innerHTML=''},150)">${BUSCA_X}
                <div class="cb-sugestoes" id="dvSug_${l.k}"></div></div>
              <button type="button" class="btn btn-claro cod-btn so-celular" onclick="abrirScanner('dvBusca_${l.k}')" title="Ler o código com a câmera" aria-label="Ler o código com a câmera">${DV_CAM}</button></div>`}
          <div class="dv-campos">
            <div class="campo"><label>Qtd</label><div class="pdv-qtd"><button type="button" onclick="dvQtd(${i},-1)" aria-label="Diminuir">−</button><input type="number" min="1" value="${l.qtd}" onchange="dvQtd(${i},0,this.value)" aria-label="Quantidade"><button type="button" onclick="dvQtd(${i},1)" aria-label="Aumentar">+</button></div></div>
            <div class="campo"><label>Crédito por unidade (R$)</label><input type="number" min="0" step="0.01" inputmode="decimal" value="${l.credito??''}" placeholder="0,00" ${p?'':'disabled'} oninput="dvCredito(${i},this.value)"></div>
            <label class="pi-check dv-avaria"><input type="checkbox" ${l.avaria?'checked':''} onchange="dv.linhas[${i}].avaria=this.checked"> Produto avariado / defeito?</label>
          </div>
          ${dv.linhas.length>1 ? `<button type="button" class="lc-remover" title="Tirar este item" aria-label="Tirar este item" onclick="dvRemoverLinha(${i})">×</button>` : ''}
        </div>`; }).join('')}</div>
      <button class="btn btn-claro btn-mini" onclick="dvAddLinha()">+ Adicionar item</button>
      <div class="dv-total"><span>Crédito da devolução${r.devs.length ? ` · ${r.devs.reduce((s,l)=>s+l.qtd,0)} un.` : ''}</span><b id="dvCreditoTotal">${fmtBRL(r.credito)}</b></div>
      <p class="dica">O crédito começa pelo preço atual de cada produto; mude o valor se o cliente pagou outro preço. Produto com defeito volta ao estoque e sai na hora como "Perda / avaria".</p>`;
    rod.innerHTML = `<button class="btn btn-claro" onclick="fecharModal('modalDevolucao')">Cancelar</button>
      <button class="btn btn-amarelo" onclick="dvProximo()">Próximo</button>`;
  } else if(dv.fase==='escolha'){
    corpo.innerHTML = resumoDev + `<div class="dv-credito-grande"><small>Crédito gerado pela devolução</small><b>${fmtBRL(r.credito)}</b></div>
      <div class="dv-escolha">
        <button type="button" class="pdv-ini primario" onclick="dvIrCompra()"><svg viewBox="0 0 24 24"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/></svg><span><b>Trocar em outro produto</b><small>O crédito abate a compra nova</small></span></button>
        <button type="button" class="pdv-ini" onclick="dvFinalizar()"><svg viewBox="0 0 24 24"><path d="M20 6 9 17l-5-5"/></svg><span><b>Finalizar troca</b><small>Devolver o crédito como troco</small></span></button>
      </div>`;
    rod.innerHTML = `<button class="btn btn-claro" onclick="dv.fase='dev';dvRender()">Voltar</button>`;
  } else {
    corpo.innerHTML = resumoDev + `<label class="pdv-fin-rot">Compra nova</label>
      <div class="dv-prod-busca"><div class="campo-busca cb-busca dv-busca">${BUSCA_LUPA}
        <input type="search" enterkeyhint="search" id="dvCompraBusca" data-ao-ler="dvCompraLido" placeholder="Produto ou serviço: nome ou código de barras" autocomplete="off"
          oninput="dvCompraBuscar()" onkeydown="if(event.key==='Enter'){event.preventDefault();dvCompraEnter()}" onblur="setTimeout(()=>{const s=document.getElementById('dvCompraSug');if(s)s.innerHTML=''},150)">${BUSCA_X}
        <div class="cb-sugestoes" id="dvCompraSug"></div></div>
        <button type="button" class="btn btn-claro cod-btn so-celular" onclick="abrirScanner('dvCompraBusca')" title="Ler o código com a câmera" aria-label="Ler o código com a câmera">${DV_CAM}</button></div>
      <ul class="cb-itens dv-itens">${r.itens.length ? r.itens.map(x=>`
        <li class="mc-item"><span class="cb-item-nome">${escapar(x.it.pid ? nomeVar(x.p, x.it.var) : x.p.nome)}${x.it.sid?'<em class="pdv-serv-tag">Serviço</em>':''}<small>${fmtBRL(x.unit)} cada</small></span>
          <div class="pdv-qtd"><button type="button" onclick="dvItemQtd(${x.i},-1)" aria-label="Diminuir">−</button><input type="number" value="${x.it.qtd}" readonly aria-label="Quantidade"><button type="button" onclick="dvItemQtd(${x.i},1)" aria-label="Aumentar">+</button></div>
          <b class="mc-tot">${fmtBRL(x.total)}</b>
          <button type="button" class="pdv-ico pdv-x" onclick="dv.itens.splice(${x.i},1);dvRender()" aria-label="Tirar da compra">×</button></li>`).join('')
        : '<li class="pm-vazia">Busque ou leia os produtos que o cliente vai levar.</li>'}</ul>
      <div class="pdv-fin-resumo dv-contas">
        <div><span>Total da compra</span><b>${fmtBRL(r.total)}</b></div>
        <div><span>Crédito da devolução</span><b>−${fmtBRL(r.credito)}</b></div>
        <div class="pdv-fin-total${r.troco>0?' troco':''}"><span>${r.troco>0 ? 'Troco' : 'A pagar'}</span><b>${fmtBRL(r.troco>0 ? r.troco : r.aPagar)}</b></div>
      </div>`;
    rod.innerHTML = `<button class="btn btn-claro" onclick="dv.fase='escolha';dvRender()">Voltar</button>
      <button class="btn btn-amarelo" onclick="dvFinalizar()">Finalizar troca</button>`;
  }
}
function dvAddLinha(){ dv.linhas.push({ k:uid(), pid:null, qtd:1, credito:null, avaria:false }); dvRender(); const b = document.querySelectorAll('#dvCorpo .dv-busca input'); if(b.length) b[b.length-1].focus(); }
function dvRemoverLinha(i){ dv.linhas.splice(i,1); dvRender(); }
function dvTrocarProduto(i){ const l = dv.linhas[i]; l.pid = null; l.credito = null; dvRender(); const b = document.getElementById('dvBusca_'+l.k); if(b) b.focus(); }
function dvQtd(i, d, v){ const l = dv.linhas[i]; if(!l) return; l.qtd = Math.max(1, v!=null ? (parseInt(v)||1) : l.qtd + d); dvRender(); }
function dvCredito(i, v){ const l = dv.linhas[i]; if(!l) return; const n = parseFloat(v); l.credito = isNaN(n) ? null : cent(n); const el = document.getElementById('dvCreditoTotal'); if(el) el.textContent = fmtBRL(dvResumo().credito); }
function dvBuscar(i){
  const l = dv.linhas[i], q = val('dvBusca_'+l.k), lista = pdvBuscar(q);
  document.getElementById('dvSug_'+l.k).innerHTML = lista.map(p=>`
    <div class="av-sug" onmousedown="event.preventDefault();dvEscolher(${i},'${p.id}')"><span>${escapar(p.nome)}<small>${escapar(p.marca||p.categoria||'')}</small></span><b>${fmtBRL(p.preco||null)}</b></div>`).join('')
    || (q.trim() ? '<div class="av-sug vazio"><span>Nenhum produto encontrado.</span></div>' : '');
}
function dvEscolher(i, pid, vid){
  const l = dv.linhas[i], p = prod(pid); if(!l || !p) return;
  if(temVariacoes(p) && vid===undefined){ varEscolher(pid, v=>dvEscolher(i, pid, v), { titulo:`Qual ${varRotulo(p).toLowerCase()} voltou?`, dica:'O produto volta para o estoque desta escolha.' }); return; }   // 2.38.0
  l.pid = pid; l.credito = cent(p.preco||0);
  if(temVariacoes(p)) l.var = vid||''; else delete l.var;
  dvRender();
  if(!(p.preco>0)) toast(`“${p.nome}” está sem preço: informe o crédito.`);
}
/* Enter (leitor USB) ou câmera: código de barras ou modelo exato; senão, o único resultado */
function dvProdutoPorCodigo(q){
  q = String(q||'').trim(); const d = q.replace(/\s/g,''), ql = q.toLowerCase();
  return estado.produtos.find(p=>(p.codigoBarras && (p.codigoBarras===q || p.codigoBarras===d)) || (p.codigo && p.codigo.toLowerCase()===ql));
}
function dvEnter(i){
  const l = dv.linhas[i], q = val('dvBusca_'+l.k).trim(); if(!q) return;
  const ex = dvProdutoPorCodigo(q); if(ex){ dvEscolher(i, ex.id); return; }
  const lista = pdvBuscar(q);
  if(lista.length===1) dvEscolher(i, lista[0].id); else toast(lista.length ? 'Mais de um resultado: escolha na lista.' : 'Produto não encontrado.');
}
function dvLido(el){ const i = dv.linhas.findIndex(l=>'dvBusca_'+l.k===el.id); if(i>=0) dvEnter(i); }
function dvProximo(){
  dv.linhas = dv.linhas.filter(l=>l.pid || l===dv.linhas[0]);
  const r = dvResumo();
  if(!r.devs.length){ toast('Escolha o produto que o cliente está devolvendo.'); dvRender(); return; }
  const semValor = r.devs.find(l=>!(l.credito>0));
  if(semValor){ toast(`Informe o crédito de “${prod(semValor.pid).nome}”.`); dvRender(); return; }
  dv.linhas = dv.linhas.filter(l=>l.pid);
  dv.fase = 'escolha'; dvRender();
}
function dvIrCompra(){ dv.fase = 'compra'; dvRender(); setTimeout(()=>{ const b = document.getElementById('dvCompraBusca'); if(b && matchMedia('(pointer:fine)').matches) b.focus(); }, 60); }
/* compra nova: produtos com estoque e serviços */
function dvCompraBuscar(){
  const q = val('dvCompraBusca');
  const lista = pdvBuscar(q).map(p=>({ pid:p.id, nome:p.nome, sub:p.marca||p.categoria||'', preco:p.preco, livre:estoqueDe(p) - dvQtdNaCompra(p.id) }))
    .concat(pdvBuscarServicos(q).map(sv=>({ sid:sv.id, nome:sv.nome, sub:'Serviço', preco:sv.valor, livre:Infinity })));
  document.getElementById('dvCompraSug').innerHTML = lista.map(x=>`
    <div class="av-sug${x.livre<1?' esgotado':''}" onmousedown="event.preventDefault();dvCompraIncluir('${x.pid||''}','${x.sid||''}')"><span>${escapar(x.nome)}<small>${escapar(x.sub)}${x.pid ? ' · '+(x.livre<1 ? 'sem estoque' : x.livre+' un.') : ''}</small></span><b>${fmtBRL(x.preco||null)}</b></div>`).join('')
    || (q.trim() ? '<div class="av-sug vazio"><span>Nada encontrado.</span></div>' : '');
}
function dvQtdNaCompra(pid, vid){ return dv.itens.reduce((s,it)=>s+(it.pid===pid && (vid===undefined || (it.var||'')===vid) ? it.qtd : 0),0); }
function dvCompraIncluir(pid, sid, vid){
  let comVar = false;
  if(pid){
    const p = prod(pid); if(!p) return;
    if(!(p.preco>0)){ toast(`“${p.nome}” está sem preço de venda.`); return; }
    if(estoqueDe(p) - dvQtdNaCompra(pid) < 1){ toast(`Sem estoque de ${p.nome}.`); return; }
    comVar = temVariacoes(p);
    if(comVar && vid===undefined){ varEscolher(pid, v=>dvCompraIncluir(pid, '', v), { venda:true, naVenda:v=>dvQtdNaCompra(pid, v) }); return; }   // 2.38.0
    if(comVar && estoqueVar(p, vid||'') - dvQtdNaCompra(pid, vid||'') < 1){ toast(`Sem estoque de ${nomeVar(p, vid)}.`); return; }
  }
  const ja = dv.itens.find(x=>pid ? x.pid===pid && (!comVar || (x.var||'')===(vid||'')) : x.sid===sid);
  if(ja) ja.qtd += 1; else dv.itens.push(pid ? { pid, qtd:1, ...(comVar ? { var:vid||'' } : {}) } : { sid, qtd:1 });
  dvRender();
  const b = document.getElementById('dvCompraBusca'); if(b) b.focus();
}
function dvCompraEnter(){
  const q = val('dvCompraBusca').trim(); if(!q) return;
  const ex = dvProdutoPorCodigo(q); if(ex && !ex.arquivado){ dvCompraIncluir(ex.id, ''); return; }
  const sv = (estado.servicos||[]).find(x=>x.codigoBarras && x.codigoBarras===q.replace(/\s/g,'')); if(sv){ dvCompraIncluir('', sv.id); return; }
  const l = pdvBuscar(q), s2 = pdvBuscarServicos(q);
  if(l.length+s2.length===1){ l.length ? dvCompraIncluir(l[0].id,'') : dvCompraIncluir('', s2[0].id); return; }
  toast(l.length+s2.length ? 'Mais de um resultado: escolha na lista.' : 'Nada encontrado.');
}
function dvCompraLido(){ dvCompraEnter(); }
function dvItemQtd(i, d){
  const it = dv.itens[i]; if(!it) return;
  const q = it.qtd + d;
  if(q<1){ dv.itens.splice(i,1); dvRender(); return; }
  if(it.pid && d>0 && estoqueDe(prod(it.pid)) - dvQtdNaCompra(it.pid) < 1){ toast('Sem mais unidades em estoque.'); return; }
  if(it.pid && d>0 && it.var!==undefined && estoqueVar(prod(it.pid), it.var||'') - dvQtdNaCompra(it.pid, it.var||'') < 1){ toast('Sem mais unidades em estoque.'); return; }   // 2.38.0
  it.qtd = q; dvRender();
}
/* Finalizar troca: usa a janela "Finalizar" do PDV com uma venda montada só para a troca */
function dvFinalizar(){
  const data = val('dvData') || hoje();
  if(dataFutura(data)) return;
  const r = dvResumo();
  if(!r.devs.length){ toast('Não há produto devolvido.'); return; }
  trocaModal = { pdvReal:pdv, visorReal:pdvVisor };
  pdv = { ...pdvVazio(), ativa:true, itens:dv.itens.map(it=>({ ...it })), dev:r.devs.map(l=>({ pid:l.pid, qtd:l.qtd, credito:l.credito, avaria:!!l.avaria, ...(l.var!==undefined ? { var:l.var } : {}) })) };
  pdvFinalizar();
  if(!aberto('modalFinalizar')){ trocaRestaurar(); return; }
  document.getElementById('finData').value = data;
  if(data!==hoje()) document.getElementById('finHora').value = '';
}
function trocaRestaurar(){
  if(!trocaModal) return;
  const t = trocaModal; trocaModal = null;
  pdv = t.pdvReal; pdvVisor = t.visorReal.tipo==='concluida' && t.visorReal.troca ? { tipo:'livre' } : t.visorReal;
  pdvGuardar(); renderPdv();
}

/* Serviço na venda (ex.: produto + impressão juntos). Escolher um serviço já inicia a venda, se preciso. */
function pdvAdicionarServico(sid){
  const sv = servicoDe(sid); if(!sv) return;
  pdvLimparBusca();
  if(!pdv.ativa) pdv = { ...pdvVazio(), ativa:true };
  pdv.consulta = false;
  const it = pdv.itens.find(x=>x.sid===sid && !x.cb);
  if(it) it.qtd += 1; else pdv.itens.push({ sid, qtd:1 });
  pdvVisor = { tipo:'servico', sid, modo:'adicionado' };
  pdvGuardar(); renderPdv(); pdvFocar();
}
/* Combo na venda: os itens entram juntos (escolher um combo já inicia a venda, se preciso) */
function pdvAdicionarCombo(cid){
  const c = comboDe(cid); if(!c) return;
  pdvLimparBusca();
  if(!pdv.ativa) pdv = { ...pdvVazio(), ativa:true };
  pdv.consulta = false;
  const falta = comboFalta(c);
  if(falta){ pdvVisor = { tipo:'erro', titulo:comboEhKit(c) ? 'Kit indisponível' : 'Combo indisponível', texto:`${c.titulo}: ${falta}.` }; renderPdv(); pdvFocar(); return; }
  if(comboEhKit(c)){ kitMontarAbrir(c.id); return; }   // Monte seu Kit: escolhe 1 item de cada etapa
  const iid = uid();
  pdv.combos = pdv.combos || [];
  pdv.combos.push({ iid, cid });
  c.itens.forEach(it=>pdv.itens.push(it.av ? { av:{ ...it.av }, qtd:it.qtd, cb:iid, cbQtd:it.qtd } : it.sid ? { sid:it.sid, qtd:it.qtd, cb:iid, cbQtd:it.qtd } : { pid:it.pid, qtd:it.qtd, cb:iid, cbQtd:it.qtd }));
  pdvVisor = { tipo:'combo', cid, iid };
  pdvGuardar(); renderPdv(); pdvFocar();
  pdvGarantirVars();   // 2.38.0: item do combo com variações
}
/* Desfaz o combo (os itens ficam na venda pelo preço normal) */
function pdvDesfazerCombo(iid, aviso){
  pdv.itens.forEach(x=>{ if(x.cb===iid){ delete x.cb; delete x.cbQtd; } });
  pdv.combos = (pdv.combos||[]).filter(cb=>cb.iid!==iid);
  if(aviso) toast('Combo desfeito: os outros itens continuam na venda pelo preço normal.');
}
/* × no cabeçalho do combo: tira o combo inteiro da venda */
function pdvRemoverCombo(iid){
  pdv.itens = pdv.itens.filter(x=>x.cb!==iid);
  pdv.combos = (pdv.combos||[]).filter(cb=>cb.iid!==iid);
  if(!pdv.itens.length) pdv.desconto = null;
  pdvVisor = { tipo:'livre' };
  pdvGuardar(); renderPdv(); pdvFocar();
}
/* ----- Montar combo do Gerente (PDV, 2.23.0) -----
   Combo único para esta venda: nome + valor total escolhidos pelo gerente, com produtos do estoque, serviços e
   itens avulsos (com custo opcional). Só para aparelho no nível Gerente (não Administrador; some no modo Caixa).
   Na venda funciona como um kit: os itens entram pelo preço normal e a diferença vira o "Ajuste do combo". */
let mc = null;   // { itens:[{pid|sid|av, qtd}], salvo?:true, cid? } — salvo: criado/editado em Ajustes da Loja (2.30.0)
function montarComboAbrir(){
  if(nivelAtual()!=='gerente'){ toast('Montar combo avulso é só para o Gerente.'); return; }
  mc = { itens:[] };
  mcJanela('', '');
}
/* 2.30.0: Ajustes da Loja → Combos usa a mesma janela (sem a caixinha de salvar: já é para salvar).
   Combo antigo com desconto em R$ ou % abre com o valor total (soma − desconto) e é gravado com esse valor. */
function comboSalvoAbrir(id){
  if(!acessoTotal()) return;
  const c = id ? comboDe(id) : null;
  if(c && comboEhKit(c)){ abrirCombo(c.id); return; }
  mc = { salvo:true, cid:c ? c.id : null, itens:c ? (c.itens||[]).map(it=>({ ...(it.av ? { av:{ ...it.av } } : it.sid ? { sid:it.sid } : { pid:it.pid }), qtd:it.qtd })) : [] };
  mcJanela(c ? c.titulo : '', c ? comboPreco(c) : '');
}
function mcJanela(titulo, valor){
  const salvo = !!(mc && mc.salvo), editando = salvo && !!mc.cid;
  document.getElementById('mcTituloModal').textContent = salvo ? (editando ? 'Editar combo' : 'Novo combo') : 'Montar combo avulso';
  document.getElementById('mcDica').textContent = salvo
    ? 'Combo salvo: aparece na busca do PDV pelo nome. Na venda, o cliente vê o nome e o valor total, sem o preço de cada item.'
    : 'Combo só desta venda, com o valor que o gerente decidir. O cliente vê o nome e o valor total, sem o preço de cada item. Para vender de novo depois, marque "salvar" no fim.';
  document.getElementById('mcTitulo').value = titulo;
  document.getElementById('mcValor').value = valor;
  document.getElementById('mcBusca').value = '';
  document.getElementById('mcSugestoes').innerHTML = '';
  document.getElementById('mcSalvar').checked = false;
  document.getElementById('mcSalvarRot').hidden = salvo;
  document.getElementById('mcConfirmar').textContent = salvo ? 'Salvar combo' : 'Colocar na venda';
  document.getElementById('mcExcluir').hidden = !editando;
  montarComboRender();
  abrir('modalMontarCombo');
  setTimeout(()=>document.getElementById('mcTitulo').focus(), 80);
}
function mcProd(it, i){ return it.av ? avulsoComoProduto(it, 'mc'+i) : it.sid ? servicoComoProduto(it.sid) : prod(it.pid); }
function mcCustoUnit(it){
  if(it.av) return it.av.custo || 0;
  if(it.sid){ const sv = servicoDe(it.sid); return sv && sv.custo || 0; }
  const p = prod(it.pid); const c = p ? custoMedioDe(p) : null; return c==null ? null : c;
}
function montarComboBuscar(){
  const q = val('mcBusca');
  const lista = buscaItens(q);
  document.getElementById('mcSugestoes').innerHTML = lista.map(x=>`
    <div class="av-sug" onmousedown="event.preventDefault();montarComboIncluir('${x.pid||''}','${x.sid||''}')"><span>${escapar(x.nome)}<small>${escapar(x.sub)}</small></span><b>${fmtBRL(x.preco)}</b></div>`).join('')
    || (q.trim() ? '<div class="av-sug vazio"><span>Nada encontrado. Use “+ Produto avulso” para um item fora do estoque.</span></div>' : '');
}
function montarComboIncluir(pid, sid){
  const ja = mc.itens.find(x=>pid ? x.pid===pid : (sid && x.sid===sid));
  if(ja) montarComboQtd(mc.itens.indexOf(ja), 1);
  else {
    if(pid && !mc.salvo){ const p = prod(pid); if(estoqueDe(p) - (pdv.ativa ? qtdNaVenda(pid) : 0) < 1){ toast(`Sem estoque de ${p.nome}.`); return; } }
    mc.itens.push(pid ? { pid, qtd:1 } : { sid, qtd:1 });
  }
  document.getElementById('mcBusca').value = ''; document.getElementById('mcSugestoes').innerHTML = '';
  montarComboRender();
  document.getElementById('mcBusca').focus();
}
function montarComboQtd(i, delta){
  const it = mc.itens[i]; if(!it) return;
  const q = it.qtd + delta;
  if(q<1){ mc.itens.splice(i,1); montarComboRender(); return; }
  if(it.pid && !mc.salvo){ const p = prod(it.pid), livre = estoqueDe(p) - (pdv.ativa ? qtdNaVenda(it.pid) : 0); if(q > livre){ toast(`Estoque de ${p.nome}: ${livre} un.`); return; } }
  it.qtd = q; montarComboRender();
}
/* item avulso: usa a janela da movimentação avulsa (sem data e sem pagamento) */
function montarComboAvulso(tipo){ abrirAvulsa(null, tipo, 'combo'); }
function montarComboRender(){
  document.getElementById('mcItens').innerHTML = mc.itens.length ? mc.itens.map((it,i)=>{
    const p = mcProd(it, i), cu = mcCustoUnit(it);
    return `<li class="mc-item">
      <span class="cb-item-nome">${escapar(p ? p.nome : 'Item removido')}${it.av?'<em class="pdv-serv-tag">Avulso</em>':it.sid?'<em class="pdv-serv-tag">Serviço</em>':''}
        <small>${p ? fmtBRL(p.preco||0)+' cada' : ''}${cu!=null ? ' · custo '+fmtBRL(cu) : ' · sem custo cadastrado'}</small></span>
      <div class="pdv-qtd"><button type="button" onclick="montarComboQtd(${i},-1)" aria-label="Diminuir">−</button><input type="number" value="${it.qtd}" readonly aria-label="Quantidade"><button type="button" onclick="montarComboQtd(${i},1)" aria-label="Aumentar">+</button></div>
      <b class="mc-tot">${fmtBRL(cent((p ? p.preco||0 : 0)*it.qtd))}</b>
      <button type="button" class="pdv-ico pdv-x" onclick="mc.itens.splice(${i},1);montarComboRender()" aria-label="Tirar do combo">×</button></li>`; }).join('')
    : '<li class="pm-vazia">Busque acima os produtos e serviços, ou inclua um item avulso.</li>';
  montarComboResumo();
}
/* Soma, custo e lucro — só o gerente vê (nunca vai para a tela do cliente) */
function montarComboResumo(){
  const el = document.getElementById('mcResumo'); if(!el || !mc) return;
  let soma = 0, custo = 0, semCusto = 0;
  mc.itens.forEach((it,i)=>{ const p = mcProd(it, i); soma += (p ? p.preco||0 : 0)*it.qtd; const cu = mcCustoUnit(it); if(cu==null) semCusto++; else custo += cu*it.qtd; });
  soma = cent(soma); custo = cent(custo);
  const v = parseFloat(val('mcValor')), temValor = v>0;
  const lucro = temValor ? cent(v - custo) : null, dif = temValor ? cent(v - soma) : 0;
  el.innerHTML = `
    <div><span>Soma dos itens (preço de venda)</span><b>${fmtBRL(soma)}</b></div>
    <div><span>Custo total</span><b>${fmtBRL(custo)}</b></div>
    ${semCusto ? `<div class="mc-nota">${semCusto} item(ns) sem custo cadastrado (conta como R$ 0,00).</div>` : ''}
    <div class="mc-valor"><span>Valor do combo</span><b>${temValor ? fmtBRL(v) : '—'}</b></div>
    ${temValor && dif ? `<div><span>${dif<0 ? 'Desconto sobre a soma' : 'Acima da soma'}</span><b>${dif<0?'−':'+'}${fmtBRL(Math.abs(dif))}</b></div>` : ''}
    ${temValor ? `<div class="mc-lucro${lucro<0?' neg':''}"><span>Lucro estimado</span><b>${lucro<0?'−':''}${fmtBRL(Math.abs(lucro))}${v>0 ? ` <small>(${fmtPctDs(lucro/v*100)})</small>` : ''}</b></div>` : ''}
    ${temValor && lucro<0 ? `<div class="dc-alerta">Atenção: com este valor o combo dá prejuízo de ${fmtBRL(Math.abs(lucro))}.</div>` : ''}`;
}
function montarComboConfirmar(){
  const titulo = val('mcTitulo').trim(), v = cent(parseFloat(val('mcValor')));
  if(!titulo){ toast('Dê um nome ao combo.'); document.getElementById('mcTitulo').focus(); return; }
  if(!(v>0)){ toast('Informe o valor total do combo.'); document.getElementById('mcValor').focus(); return; }
  if(!mc.itens.length){ toast('Inclua pelo menos um item.'); return; }
  if(mc.salvo){ comboSalvoGravar(titulo, v); return; }
  const salvarCombo = document.getElementById('mcSalvar').checked;   // 2.25.0: "Deseja salvar esse combo nos Ajustes da Loja?"
  if(salvarCombo && (estado.combos||[]).some(c=>c.titulo.trim().toLowerCase()===titulo.toLowerCase())){ toast('Já existe um combo com esse nome em Ajustes da Loja. Use outro nome.'); document.getElementById('mcTitulo').focus(); return; }
  if(!pdv.ativa) pdv = { ...pdvVazio(), ativa:true };
  pdv.consulta = false;
  const iid = uid();
  pdv.combos = pdv.combos || [];
  let cid = 'sm:'+iid;
  if(salvarCombo){   // vira um combo de "produtos predefinidos" com preço próprio (o valor total do gerente)
    const novo = { id:uid(), titulo:titulo.slice(0,60), tipo:'fixo', preco:v,
      itens: mc.itens.map(it=>({ ...(it.av ? { av:{ ...it.av } } : it.sid ? { sid:it.sid } : { pid:it.pid }), qtd:it.qtd })) };
    estado.combos = estado.combos || []; estado.combos.push(novo);
    cid = novo.id;
    pdv.combos.push({ iid, cid });
    registrarLog('cadastro', 'Combo criado', `${novo.titulo} · salvo pelo Montar combo avulso · ${brl(v)}`, v);
    salvar();
  } else pdv.combos.push({ iid, cid, sobMedida:{ titulo:titulo.slice(0,60), preco:v } });
  mc.itens.forEach(it=>pdv.itens.push({ ...(it.av ? { av:{ ...it.av } } : it.sid ? { sid:it.sid } : { pid:it.pid }), qtd:it.qtd, cb:iid, cbQtd:it.qtd }));
  pdvVisor = { tipo:'combo', cid, iid };
  registrarLog('venda', 'Combo avulso montado pelo gerente', `${titulo} · ${mc.itens.length} item(ns) · ${brl(v)}${salvarCombo ? ' · salvo em Ajustes da Loja' : ''}`, v);
  mc = null;
  fechar('modalMontarCombo');
  pdvGuardar(); renderPdv(); pdvFocar();
  toast(salvarCombo ? 'Combo colocado na venda e salvo em Ajustes da Loja.' : 'Combo colocado na venda.');
}

/* Ajustes da Loja → salvar o combo (formato 'fixo' com preço próprio = valor total; sai o desconto antigo) */
function comboSalvoGravar(titulo, v){
  if(mc.itens.reduce((s,x)=>s+x.qtd,0)<2){ toast('O combo precisa de pelo menos 2 itens (ou 2 unidades do mesmo item).'); return; }
  if((estado.combos||[]).some(c=>c.id!==mc.cid && c.titulo.trim().toLowerCase()===titulo.toLowerCase())){ toast('Já existe um combo com esse nome. Use outro nome.'); document.getElementById('mcTitulo').focus(); return; }
  const itens = mc.itens.map(it=>({ ...(it.av ? { av:{ ...it.av } } : it.sid ? { sid:it.sid } : { pid:it.pid }), qtd:it.qtd }));
  estado.combos = estado.combos || [];
  const editando = mc.cid && comboDe(mc.cid);
  if(editando){ ['itens','etapas','desconto','preco','tipo'].forEach(k=>delete editando[k]); Object.assign(editando, { titulo:titulo.slice(0,60), tipo:'fixo', itens, preco:v }); }
  else estado.combos.push({ id:uid(), titulo:titulo.slice(0,60), tipo:'fixo', itens, preco:v });
  registrarLog('ajuste', editando ? 'Combo editado' : 'Combo criado', `${titulo} · ${comboResumo({ itens })} · ${brl(v)}`, v);
  mc = null;
  salvar(); fechar('modalMontarCombo'); renderCombos();
  toast(editando ? 'Combo atualizado.' : 'Combo criado.');
}
function comboSalvoExcluir(){
  const c = mc && mc.cid && comboDe(mc.cid); if(!c) return;
  pedirConfirmacao(`Excluir o combo “${c.titulo}”? As vendas já feitas com ele não mudam.`, ()=>{
    estado.combos = estado.combos.filter(x=>x.id!==c.id);
    registrarLog('exclusao', 'Combo excluído', c.titulo);
    mc = null; salvar(); fechar('modalMontarCombo'); renderCombos(); toast('Combo excluído.');
  }, 'Excluir combo', 'Excluir');
}
/* Kit que sobrou com os Kits desligados: só dá para excluir */
function kitDesativadoExcluir(id){
  const c = comboDe(id); if(!c) return;
  pedirConfirmacao(`O kit “${c.titulo}” está desativado: não aparece no PDV. Excluir o kit? As vendas já feitas com ele não mudam.`, ()=>{
    estado.combos = estado.combos.filter(x=>x.id!==c.id);
    registrarLog('exclusao', 'Kit excluído', c.titulo);
    salvar(); renderCombos(); toast('Kit excluído.');
  }, 'Kit desativado', 'Excluir kit');
}

/* ----- Montar kit (PDV, 2.20.0): uma etapa por vez; escolher pelo toque ou lendo o código ----- */
let kitM = null;   // { cid, passo, escolhas:[{pid|sid}|null] }
function kitOpcaoLivre(o, escolhas){
  if(o.sid) return !!servicoDe(o.sid);
  const p = prod(o.pid);
  if(!p || p.arquivado || !(p.preco>0)) return false;
  const jaEscolhidos = (escolhas||[]).filter(x=>x && x.pid===o.pid).length;
  return estoqueDe(p) - (pdv.ativa ? qtdNaVenda(p.id) : 0) - jaEscolhidos >= 1;
}
function kitMontarAbrir(cid){
  const c = comboDe(cid); if(!c) return;
  kitM = { cid, passo:0, escolhas:(c.etapas||[]).map(()=>null) };
  kitMontarRender();
  abrir('modalKit');
}
function kitMontarRender(){
  const c = comboDe(kitM.cid), etapas = c.etapas||[], n = etapas.length, fim = kitM.passo>=n;
  document.getElementById('kmTitulo').textContent = 'Montar kit: ' + c.titulo;
  // 2.21.0: etapas em "migalhas" (só texto): Console › Joysticks (opcional) › … › Resumo
  document.getElementById('kmPassos').innerHTML = etapas.map((e,i)=>{
    const o = kitM.escolhas[i], feito = !!o, pulada = !o && i<kitM.passo;
    return `<button type="button" class="km-mig${i===kitM.passo?' atual':''}${feito?' feito':''}${pulada?' pulada':''}" onclick="kitM.passo=${i};kitMontarRender()" ${i===kitM.passo?'aria-current="step"':''}
      title="${feito ? escapar(comboItemProd(o) ? comboItemProd(o).nome : '') : pulada ? 'Pulada' : ''}">${feito?'✓ ':''}${escapar(e.nome)}${e.opcional?' <small>(opcional)</small>':''}</button>`; }).join('<span class="km-sep" aria-hidden="true">›</span>')
    + `<span class="km-sep" aria-hidden="true">›</span><span class="km-mig km-mig-fim${fim?' atual':''}">Resumo</span>`;
  const corpo = document.getElementById('kmCorpo');
  if(fim){
    const escolhidos = kitM.escolhas.filter(Boolean);
    const soma = cent(escolhidos.reduce((s,o)=>{ const p = comboItemProd(o); const pr = p && !p.servico ? promoDoProduto(p) : null; return s + (p ? (p.preco||0) - (pr ? pr.descUnit : 0) : 0); }, 0));
    const dif = cent((c.preco||0) - soma);
    corpo.innerHTML = `<div class="km-resumo">
        ${escolhidos.length ? escolhidos.map(o=>`<div><span>${escapar(comboItemProd(o).nome)}</span></div>`).join('') : '<div class="pm-vazia">Nenhum item escolhido.</div>'}
      </div>
      <div class="pdv-previa"><span>Preço do kit</span><b>${fmtBRL(c.preco||0)}</b>${escolhidos.length && dif ? `<small>${dif<0?'−':'+'}${fmtBRL(Math.abs(dif))} em relação aos itens separados</small>` : ''}</div>`;
    document.getElementById('kmAcoes').innerHTML = `
      <button class="btn btn-claro" onclick="kitM.passo=${n-1};kitMontarRender()">Voltar</button>
      <button class="btn btn-amarelo" id="kmConfirmar" onclick="kitMontarConfirmar()" ${escolhidos.length?'':'disabled'}>Adicionar à venda</button>`;
    setTimeout(()=>{ const b = document.getElementById('kmConfirmar'); if(b && !b.disabled) b.focus(); }, 60);
    return;
  }
  const e = etapas[kitM.passo];
  const outras = kitM.escolhas.map((x,i)=>i===kitM.passo ? null : x);
  corpo.innerHTML = `<p class="km-pergunta">Escolha ${e.opcional ? 'até 1 item' : '1 item'} em <b>${escapar(e.nome)}</b></p>
    <input type="text" id="kmLeitor" class="km-leitor" placeholder="Leia o código, busque pelo nome ou toque na opção" autocomplete="off" oninput="kitMontarFiltrar(this.value)" onkeydown="if(event.key==='Enter'){event.preventDefault();kitMontarLer(this.value)}">
    <div class="km-opcoes">${kitOpcoesDe(e).map((o,j)=>{
      const p = comboItemProd(o), livre = kitOpcaoLivre(o, outras), sel = kitM.escolhas[kitM.passo] && (o.pid ? kitM.escolhas[kitM.passo].pid===o.pid : kitM.escolhas[kitM.passo].sid===o.sid);
      return `<button type="button" class="km-opcao${sel?' ativo':''}" ${livre?'':'disabled'} onclick="kitMontarEscolher(${j})">
        <span>${escapar(p ? p.nome : 'Item removido')}<small>${!p ? '' : o.sid ? 'Serviço' : livre ? estoqueDe(p)+' un. em estoque' : 'sem estoque'}</small></span></button>`; }).join('')}</div>`;
  document.getElementById('kmAcoes').innerHTML = `
    ${kitM.passo>0 ? `<button class="btn btn-claro" onclick="kitM.passo--;kitMontarRender()">Voltar</button>` : `<button class="btn btn-claro" onclick="fecharModal('modalKit')">Cancelar</button>`}
    ${e.opcional ? `<button class="btn btn-claro" onclick="kitM.escolhas[kitM.passo]=null;kitM.passo++;kitMontarRender()">Pular</button>` : ''}`;
  setTimeout(()=>{ const l = document.getElementById('kmLeitor'); if(l && matchMedia('(pointer:fine)').matches) l.focus(); }, 60);
}
function kitMontarFiltrar(q){   // 2.30.0: com categorias inteiras a etapa pode ter muitas opções
  q = String(q||'').toLowerCase().trim();
  const bs = [...document.querySelectorAll('#kmCorpo .km-opcao')], ok = new Set(buscar(bs, q, b=>[b.textContent], false));
  bs.forEach(b=>{ b.hidden = !ok.has(b); });
}
function kitMontarEscolher(j){
  const e = comboDe(kitM.cid).etapas[kitM.passo], o = e && kitOpcoesDe(e)[j]; if(!o) return;
  kitM.escolhas[kitM.passo] = o.sid ? { sid:o.sid } : { pid:o.pid };
  kitM.passo++;
  kitMontarRender();
}
/* leitor USB/câmera dentro da etapa: o código precisa ser de uma das opções da etapa */
function kitMontarLer(q){
  q = String(q||'').trim(); if(!q) return;
  const e = comboDe(kitM.cid).etapas[kitM.passo], ql = q.toLowerCase();
  const ops = kitOpcoesDe(e), j = ops.findIndex(o=>{
    if(o.sid){ const sv = servicoDe(o.sid); return sv && ((sv.codigoBarras && sv.codigoBarras===q) || sv.nome.toLowerCase()===ql); }
    const p = prod(o.pid); return p && ((p.codigoBarras && p.codigoBarras===q) || (p.codigo && p.codigo.toLowerCase()===ql) || p.nome.toLowerCase()===ql);
  });
  if(j<0){ toast(`Este item não faz parte da etapa “${e.nome}”.`); const l = document.getElementById('kmLeitor'); if(l){ l.value=''; l.focus(); } return; }
  if(!kitOpcaoLivre(ops[j], kitM.escolhas.map((x,i)=>i===kitM.passo?null:x))){ toast('Sem estoque deste item.'); return; }
  kitMontarEscolher(j);
}
function kitMontarConfirmar(){
  const c = comboDe(kitM.cid); if(!c) return;
  const escolhidos = kitM.escolhas.filter(Boolean);
  if(!escolhidos.length) return;
  if(escolhidos.some((o,i)=>!kitOpcaoLivre(o, escolhidos.slice(0,i)))){ toast('Um dos itens ficou sem estoque. Escolha de novo.'); return; }
  if(!pdv.ativa) pdv = { ...pdvVazio(), ativa:true };
  const iid = uid();
  pdv.combos = pdv.combos || [];
  pdv.combos.push({ iid, cid:c.id });
  escolhidos.forEach(o=>pdv.itens.push(o.sid ? { sid:o.sid, qtd:1, cb:iid, cbQtd:1 } : { pid:o.pid, qtd:1, cb:iid, cbQtd:1 }));
  pdvVisor = { tipo:'combo', cid:c.id, iid };
  kitM = null;
  fechar('modalKit');
  pdvGuardar(); renderPdv(); pdvFocar();
}
function pdvIniciarCom(pid){ pdv = { ...pdvVazio(), ativa:true }; pdvAdicionar(pid); }

/* ----- Lista da venda ----- */
function pdvDefinirQtd(i, q){
  const it = pdv.itens[i]; if(!it) return;
  q = parseInt(q);
  if(!q || q<1) q = 1;
  if(!it.sid && !it.av){   // serviço e item avulso não têm estoque
    const pp = prod(it.pid);
    let est = estoqueDe(pp) - qtdNaVenda(it.pid, i);
    if(temVariacoes(pp) && it.var!==undefined) est = Math.min(est, estoqueVar(pp, it.var||'') - qtdNaVenda(it.pid, i, it.var||''));   // 2.38.0
    if(q>est){ q = Math.max(1, est); toast(`Estoque máximo: ${est} un.`); }
  }
  if(it.cb && q < (it.cbQtd||1)) pdvDesfazerCombo(it.cb, true);
  it.qtd = q;
  pdvVisor = it.av ? { tipo:'avulso', i } : it.sid ? { tipo:'servico', sid:it.sid, modo:'adicionado' } : { tipo:'produto', pid:it.pid, modo:'adicionado', ...(it.var!==undefined ? { var:it.var } : {}) };
  pdvGuardar(); renderPdv();
}
function pdvQtd(i, delta){ const it = pdv.itens[i]; if(it) pdvDefinirQtd(i, it.qtd + delta); }
function pdvRemover(i){
  const it = pdv.itens[i];
  if(it && it.cb) pdvDesfazerCombo(it.cb, true);
  pdv.itens.splice(i,1);
  if(!pdv.itens.length) pdv.desconto = null;
  pdvVisor = { tipo:'livre' };
  pdvGuardar(); renderPdv(); pdvFocar();
}

/* ----- Desconto (item ou venda) — sempre com a senha do gerente ----- */
let dc = { alvo:'venda', tipo:'valor' };
function descontoBase(){ const r = pdvResumo(); return dc.alvo==='venda' ? r.subtotal : (r.linhas[dc.alvo] ? r.linhas[dc.alvo].base : 0); }   // item: já com a promoção
function abrirDesconto(alvo){
  if(!pdv.ativa || !pdv.itens.length){ toast('Adicione produtos à venda antes de aplicar desconto ou acréscimo.'); return; }
  const it = alvo==='venda' ? null : pdv.itens[alvo];
  const atualD = alvo==='venda' ? pdv.desconto : (it && it.desc), atualA = alvo==='venda' ? pdv.acrescimo : (it && it.acr);
  const atual = atualA || atualD;
  dc = { alvo, tipo: atual ? atual.tipo : 'valor', modo: atualA ? 'acr' : 'desc', tinha: !!atual };
  const r = pdvResumo();
  document.getElementById('dcTitulo').textContent = alvo==='venda' ? 'Desconto ou acréscimo na venda' : 'Desconto ou acréscimo no item';
  document.getElementById('dcSobre').textContent = alvo==='venda'
    ? `Sobre ${fmtBRL(r.subtotal)}${r.subtotal<r.bruto ? ', o valor da venda já com os descontos dos itens' : ', o subtotal da venda'}.`
    : `${r.linhas[alvo].p.nome} · ${r.linhas[alvo].it.qtd} un. · ${fmtBRL(r.linhas[alvo].base)}${r.linhas[alvo].promo ? ` (já com a promoção “${r.linhas[alvo].promo.titulo}”)` : ''}`;
  document.getElementById('dcValor').value = atual ? atual.v : '';
  document.getElementById('dcRemover').style.display = atual ? '' : 'none';
  descontoModo(dc.modo, true);
  descontoTipo(dc.tipo);
  abrir('modalDesconto');
  setTimeout(()=>document.getElementById('dcValor').focus(), 80);
}
/* 2.23.0: Desconto | Acréscimo */
function descontoModo(m, semPrevia){
  dc.modo = m;
  document.getElementById('dcModoDesc').classList.toggle('ativo', m==='desc');
  document.getElementById('dcModoAcr').classList.toggle('ativo', m==='acr');
  document.getElementById('dcRotulo').textContent = (m==='acr' ? 'Acréscimo' : 'Desconto') + (dc.tipo==='pct' ? ' (%)' : ' (R$)');
  if(!semPrevia) descontoPrevia();
}
function descontoTipo(t){
  dc.tipo = t;
  definirMascara(document.getElementById('dcValor'), t==='pct' ? 'pct' : 'moeda');
  document.getElementById('dcTipoValor').classList.toggle('ativo', t==='valor');
  document.getElementById('dcTipoPct').classList.toggle('ativo', t==='pct');
  document.getElementById('dcRotulo').textContent = (dc.modo==='acr' ? 'Acréscimo' : 'Desconto') + (t==='pct' ? ' (%)' : ' (R$)');
  document.getElementById('dcValor').placeholder = t==='pct' ? '0' : '0,00';
  descontoPrevia();
}
function descontoCalculado(){
  const v = parseFloat(val('dcValor')), base = descontoBase();
  if(isNaN(v) || v<=0) return null;
  const d = cent(dc.tipo==='pct' ? base*v/100 : v);
  return { v, d, base, invalido: dc.modo==='acr' ? false : (dc.tipo==='pct' ? v>100 : d>base) };
}
function descontoPrevia(){
  const c = descontoCalculado(), el = document.getElementById('dcPrevia');
  if(!c){ el.innerHTML = `<span>Informe o valor do ${dc.modo==='acr' ? 'acréscimo' : 'desconto'}.</span>`; return; }
  if(dc.modo==='acr'){ el.innerHTML = `<span>De ${fmtBRL(c.base)} por</span><b>${fmtBRL(cent(c.base+c.d))}</b><small style="color:var(--texto)">acréscimo de ${fmtBRL(c.d)}</small>`; return; }
  if(c.invalido){ el.innerHTML = '<span style="color:var(--vermelho)">O desconto não pode ser maior que o valor.</span>'; return; }
  el.innerHTML = `<span>De ${fmtBRL(c.base)} por</span><b>${fmtBRL(cent(c.base-c.d))}</b><small>desconto de ${fmtBRL(c.d)}</small>` + descontoAvisoMargem(c);
}
/* Aviso de margem: se o desconto deixa a margem de lucro abaixo de 40%, avisa no próprio modal (só texto;
   a senha do gerente já é a confirmação). Custo = custo médio das entradas do produto.
   Item: margem do item depois da promoção e deste desconto. Venda: margem da venda toda depois do desconto. */
const MARGEM_MINIMA = 40;
function descontoAvisoMargem(c){
  if(!acessoTotal()) return '';   // Caixa não vê custo nem margem
  const r = pdvResumo();
  const linhas = dc.alvo==='venda' ? r.linhas : [r.linhas[dc.alvo]].filter(Boolean);
  if(!linhas.length) return '';
  let custo = 0;
  for(const l of linhas){
    const cm = l.p.servico ? (l.p.custo||0) : custoMedioDe(l.p);   // serviço sem custo cadastrado conta como custo 0
    if(cm==null) return '';   // produto sem custo cadastrado: não dá para calcular
    custo += cm*l.it.qtd;
  }
  const receita = dc.alvo==='venda' ? cent(r.subtotal - c.d) : cent(c.base - c.d);
  if(receita<=0) return `<div class="dc-alerta">Com este desconto a venda fica sem valor e dá prejuízo de ${fmtBRL(custo)} (custo dos produtos).</div>`;
  const margem = (receita - custo) / receita * 100;
  if(margem >= MARGEM_MINIMA) return '';
  const pct = margem.toLocaleString('pt-BR',{maximumFractionDigits:1});
  return margem < 0
    ? `<div class="dc-alerta">Atenção: com este desconto ${dc.alvo==='venda'?'a venda fica':'o item fica'} abaixo do custo, com prejuízo de ${fmtBRL(cent(custo-receita))} (custo de ${fmtBRL(custo)}).</div>`
    : `<div class="dc-alerta">Atenção: com este desconto a margem de lucro ${dc.alvo==='venda'?'da venda':'do item'} cai para ${pct}%, abaixo do mínimo de ${MARGEM_MINIMA}%. Custo de ${fmtBRL(custo)} para ${fmtBRL(receita)} de venda.</div>`;
}
function descontoAplicar(){
  const c = descontoCalculado();
  if(!c){ toast(dc.modo==='acr' ? 'Informe o valor do acréscimo.' : 'Informe o valor do desconto.'); return; }
  if(dc.modo==='acr'){   // acréscimo: no modo Gerente/Administrador vale direto; no modo Caixa pede a senha
    const novo = { tipo:dc.tipo, v:c.v }, alvo = dc.alvo;
    senhaSeNaoGerente(()=>{
      if(alvo==='venda'){ pdv.acrescimo = novo; pdv.desconto = null; }
      else if(pdv.itens[alvo]){ pdv.itens[alvo].acr = novo; delete pdv.itens[alvo].desc; }
      fechar('modalDesconto'); pdvGuardar(); renderPdv(); pdvFocar();
      toast('Acréscimo aplicado.');
    }, `Acréscimo de ${fmtBRL(c.d)} ${alvo==='venda'?'na venda':'no item'}. Digite a senha do gerente ou do administrador para confirmar.`);
    return;
  }
  if(c.invalido){ toast('O desconto não pode ser maior que o valor.'); return; }
  const novo = { tipo:dc.tipo, v:c.v }, alvo = dc.alvo;
  const r = pdvResumo();
  const emPromo = alvo==='venda' ? r.linhas.filter(l=>l.promo) : (r.linhas[alvo] && r.linhas[alvo].promo ? [r.linhas[alvo]] : []);
  const senha = ()=>pedirSenha(()=>{
    if(alvo==='venda'){ pdv.desconto = novo; pdv.acrescimo = null; } else if(pdv.itens[alvo]){ pdv.itens[alvo].desc = novo; delete pdv.itens[alvo].acr; }
    fechar('modalDesconto'); pdvGuardar(); renderPdv(); pdvFocar();
    toast('Desconto aplicado.');
  }, `Desconto de ${fmtBRL(c.d)} ${alvo==='venda'?'na venda':'no item'}. Digite a senha do gerente ou do administrador para confirmar.`);
  if(!emPromo.length){ senha(); return; }
  // Desconto por cima de promoção: dupla confirmação antes da senha
  const nomes = [...new Set(emPromo.map(l=>`“${l.promo.titulo}”`))].join(', ');
  const qual = alvo==='venda' ? `${emPromo.length} produto(s) desta venda já estão` : `“${emPromo[0].p.nome}” já está`;
  pedirConfirmacao(`${qual} em promoção (${nomes}). Este desconto de ${fmtBRL(c.d)} vai se somar ao da promoção. Continuar?`, ()=>{
    pedirConfirmacao(`Confirma o desconto acumulado? A venda fica com ${fmtBRL(cent(r.bruto - r.total + c.d))} de descontos no total.`, senha, 'Confirmar desconto acumulado');
  }, 'Desconto sobre promoção');
}
function descontoRemover(){
  if(dc.alvo==='venda'){ pdv.desconto = null; pdv.acrescimo = null; } else if(pdv.itens[dc.alvo]){ delete pdv.itens[dc.alvo].desc; delete pdv.itens[dc.alvo].acr; }
  fechar('modalDesconto'); pdvGuardar(); renderPdv(); pdvFocar();
  toast('Removido.');
}

/* ----- Finalizar ----- */
let finPag = null, finDividido = false;
let finTroca = null;   // 2.24.0: null | { modo:'pagar'|'troco'|'zero', r }
function pdvFinalizar(){
  const temDev = pdv.ativa && (pdv.dev||[]).length>0;
  if(!pdv.ativa || (!pdv.itens.length && !temDev)){ toast('Adicione ao menos um produto à venda.'); return; }
  if(pdvFaltaVar()>=0){ pdvGarantirVars(()=>{ if(pdvFaltaVar()<0) pdvFinalizar(); }); return; }   // 2.38.0
  const r = pdvResumo();
  if(temDev && r.dev.some(x=>!(x.unit>0))){ toast('Há produto devolvido sem valor de crédito.'); return; }
  for(const l of r.linhas){
    if(!l.p.servico && qtdNaVenda(l.p.id)>estoqueDe(l.p)){ toast(`Sem estoque suficiente: ${l.p.nome}`); return; }
    if(!l.p.servico && l.it.var!==undefined && temVariacoes(l.p) && qtdNaVenda(l.p.id, -1, l.it.var||'')>estoqueVar(l.p, l.it.var||'')){ toast(`Sem estoque suficiente: ${nomeVar(l.p, l.it.var)}`); return; }
  }
  const desc = cent(r.bruto + r.ajuste + r.acrTotal - r.total);
  document.getElementById('finResumo').innerHTML = `
    <div><span>${r.linhas.length} ${r.linhas.some(l=>l.p.servico)?"item(ns)":"produto(s)"} · ${r.unidades} un.</span><b>${fmtBRL(r.bruto)}</b></div>
    ${r.ajustes.filter(a=>a.valor).map(a=>`<div><span>Combo ${escapar(a.titulo)}</span><b>${a.valor<0?'−':'+'}${fmtBRL(Math.abs(a.valor))}</b></div>`).join('')}
    ${desc>0 ? `<div><span>Descontos</span><b>−${fmtBRL(desc)}</b></div>` : ''}
    ${r.acrTotal>0 ? `<div><span>Acréscimos</span><b>+${fmtBRL(r.acrTotal)}</b></div>` : ''}
    <div class="pdv-fin-total"><span>Total</span><b>${fmtBRL(r.total)}</b></div>`;
  finTroca = temDev ? { modo: r.troco>0 ? 'troco' : r.aPagar>0 ? 'pagar' : 'zero' } : null;
  if(temDev){
    document.getElementById('finResumo').innerHTML = `
      ${r.linhas.length ? `<div><span>Compra nova · ${r.unidades} un.</span><b>${fmtBRL(r.total)}</b></div>` : ''}
      <div><span>Crédito da devolução · ${r.devUnidades} un.</span><b>−${fmtBRL(r.credito)}</b></div>
      <div class="pdv-fin-total${r.troco>0?' troco':''}"><span>${r.troco>0 ? 'Troco para o cliente' : 'A pagar'}</span><b>${fmtBRL(r.troco>0 ? r.troco : r.aPagar)}</b></div>`;
  }
  document.getElementById('finTitulo').textContent = temDev ? (r.linhas.length ? 'Finalizar troca' : 'Finalizar devolução') : 'Finalizar venda';
  document.getElementById('finConfirmar').textContent = temDev ? 'Confirmar troca' : 'Confirmar venda';
  document.getElementById('finPagRot').textContent = finTroca && finTroca.modo==='troco' ? 'Forma do troco' : 'Forma de pagamento';
  const semPagar = finTroca && finTroca.modo==='zero';
  document.getElementById('finPagRot').hidden = semPagar;
  document.getElementById('finSemPagar').hidden = !semPagar;
  document.getElementById('finDividirBtn').hidden = semPagar || (finTroca && finTroca.modo==='troco');
  finPag = finTroca && finTroca.modo==='troco' ? null : pdv.pix ? 'pix' : null; document.getElementById('finOutro').value = ''; pdvRenderPags();   // venda de um Pix recebido: já vem no Pix
  document.getElementById('finTrocoChk').checked = false; document.getElementById('finRecebido').value = '';   // 2.33.0
  finDividido = false; pdvDividirTela();
  if(semPagar) document.getElementById('finPags').hidden = true;
  document.getElementById('finData').value = hoje();
  document.getElementById('finHora').value = horaAgora();   // 2.22.0: venda de outro dia → ajuste a hora também
  abrir('modalFinalizar');
}
/* Pagar com duas formas (ex.: parte em Pix, parte em espécie): o caixa informa quanto vai na 1ª forma; a 2ª fica com o resto */
function pdvDividir(){ finDividido = !finDividido; pdvDividirTela(); if(finDividido) setTimeout(()=>document.getElementById('finValor1').focus(), 50); }
function pdvDividirTela(){
  document.getElementById('finPags').hidden = finDividido;
  document.getElementById('finDividir').hidden = !finDividido;
  document.getElementById('finDividirBtn').textContent = finDividido ? 'Pagar com uma forma só' : 'Pagar com duas formas de pagamento';
  if(finDividido){
    const op = PAGAMENTOS.map(p=>`<option value="${p.id}">${p.nome}</option>`).join('');
    const s1 = document.getElementById('finPag1'), s2 = document.getElementById('finPag2');
    if(s1.options.length!==PAGAMENTOS.length){ s1.innerHTML = op; s2.innerHTML = op; s1.value = 'pix'; s2.value = 'especie'; }
    pdvDividirResto();
  }
  pdvOutroTela();
}
/* "Outros": aparece o campo para escrever qual foi */
function pdvOutroTela(){
  const usaOutro = finDividido ? (val('finPag1')==='outros' || val('finPag2')==='outros') : finPag==='outros';
  outroCampoAtualizar('finOutroCampo', usaOutro);
  finTrocoTela();
}
function pdvDividirResto(){
  const total = finValorAPagar(), v1 = parseFloat(val('finValor1'));
  const el = document.getElementById('finValor2');
  el.textContent = isNaN(v1) ? '—' : (v1>0 && v1<total ? fmtBRL(cent(total-v1)) : 'valor inválido');
  el.classList.toggle('erro', !isNaN(v1) && !(v1>0 && v1<total));
  finTrocoTela();
}
/* 2.33.0: parte em espécie conforme o que está marcado na janela (antes de confirmar) */
function finEspecieAtual(){
  if(finTroca && finTroca.modo!=='pagar') return 0;
  const total = finValorAPagar();
  if(!finDividido) return finPag==='especie' ? total : 0;
  const f1 = val('finPag1'), f2 = val('finPag2'), v1 = parseFloat(val('finValor1'));
  if(f1===f2 || isNaN(v1) || !(v1>0 && v1<total)) return 0;
  return f1==='especie' ? cent(v1) : f2==='especie' ? cent(total - v1) : 0;
}
function finTrocoTela(){ trocoTela('fin', finEspecieAtual()); }
function finTrocoMarcar(){ trocoMarcar('fin', finEspecieAtual()); }
/* Valor que o cliente paga agora: o total, ou na troca o que sobra depois do crédito */
function finValorAPagar(){ const r = pdvResumo(); return finTroca ? r.aPagar : r.total; }
/* Formas aceitas: na troca com troco, só Espécie ou Pix (2.24.0) */
function finPagamentosLista(){ return finTroca && finTroca.modo==='troco' ? PAGAMENTOS.filter(p=>p.id==='especie' || p.id==='pix') : PAGAMENTOS; }
/* Forma(s) de pagamento escolhidas → { pagamento, pagamentos? } ou null (com aviso) */
function pdvPagamentoEscolhido(total){
  const outro = ()=>{ const t = val('finOutro').trim(); if(!t){ toast('Escreva qual foi a forma de pagamento.'); outroCampoAtualizar('finOutroCampo', true); document.getElementById('finOutro').focus(); } return t.slice(0,40); };
  const comTroco = r=>{ if(!r) return null; const t = trocoLer('fin', especieDe(r, total)); return t ? { ...r, ...t } : null; };   // 2.33.0
  if(!finDividido){
    if(!finPag){ toast('Escolha a forma de pagamento.'); return null; }
    if(finPag==='outros'){ const t = outro(); if(!t) return null; return { pagamento:'outros', pagamentoOutro:t }; }
    return comTroco({ pagamento:finPag });
  }
  const f1 = val('finPag1'), f2 = val('finPag2'), v1 = cent(parseFloat(val('finValor1')));
  if(f1===f2){ toast('Escolha duas formas de pagamento diferentes.'); return null; }
  if(isNaN(v1) || v1<=0 || v1>=total){ toast(`Informe quanto foi pago em ${nomePagamento(f1)} (entre R$ 0,01 e ${fmtBRL(cent(total-0.01))}).`); document.getElementById('finValor1').focus(); return null; }
  const r = { pagamento:'varios', pagamentos:[{ id:f1, valor:v1 }, { id:f2, valor:cent(total-v1) }] };
  if(f1==='outros' || f2==='outros'){ const t = outro(); if(!t) return null; r.pagamentoOutro = t; }
  return comTroco(r);
}
function pdvRenderPags(){
  document.getElementById('finPags').innerHTML = finPagamentosLista().map((p,i)=>`
    <button type="button" class="pdv-pag${finPag===p.id?' ativo':''}" onclick="pdvEscolherPag('${p.id}')">
      <kbd>${i+1}</kbd><svg viewBox="0 0 24 24">${p.icone}</svg><span>${p.nome}</span></button>`).join('')
    // 2.25.0: Vale-Troca (em breve) como terceira forma do troco
    + (finTroca && finTroca.modo==='troco' ? `<button type="button" class="pdv-pag em-breve" aria-disabled="true" title="Em breve" onclick="toast('Vale-Troca: em breve.')">
      <svg viewBox="0 0 24 24"><rect x="2" y="6" width="20" height="12" rx="2"/><path d="M8 6v12" stroke-dasharray="2 2"/><path d="M12 10h6M12 14h4"/></svg><span class="eb-nome">Vale-Troca</span><span class="eb-breve">Em breve</span></button>` : '');
}
function pdvEscolherPag(id){ finPag = id; pdvRenderPags(); pdvOutroTela(); if(id==='outros') setTimeout(()=>document.getElementById('finOutro').focus(), 30); }
let pdvPixConfirmado = false;
function pdvConfirmar(){
  const r = pdvResumo();
  if(finTroca){ pdvConfirmarTroca(r); return; }
  const pg = pdvPagamentoEscolhido(r.total); if(!pg) return;
  if(pdv.pix && !pdvPixConfirmado && Math.abs(r.total - pdv.pix.valor) > 0.009){
    pedirConfirmacao(`O total da venda (${brl(r.total)}) é diferente do Pix recebido (${brl(pdv.pix.valor)}). Registrar mesmo assim?`, ()=>{ pdvPixConfirmado = true; pdvConfirmar(); }, 'Total diferente do Pix');
    return;
  }
  pdvPixConfirmado = false;
  pdvGravarVenda(r, pg);
}
/* Troca (2.24.0): o crédito paga a compra nova (forma "Crédito de troca"); o resto é pago na hora, ou a sobra volta como troco */
function pdvConfirmarTroca(r){
  let pgResto = null, trocoForma = null;
  if(finTroca.modo==='pagar'){ pgResto = pdvPagamentoEscolhido(r.aPagar); if(!pgResto) return; }
  if(finTroca.modo==='troco'){ if(!finPag){ toast('Escolha como o troco vai ser devolvido: Espécie ou Pix.'); return; } trocoForma = finPag; }
  if(pdv.pix && !pdvPixConfirmado && finTroca.modo==='pagar' && Math.abs(r.aPagar - pdv.pix.valor) > 0.009){
    pedirConfirmacao(`O valor a pagar (${brl(r.aPagar)}) é diferente do Pix recebido (${brl(pdv.pix.valor)}). Registrar mesmo assim?`, ()=>{ pdvPixConfirmado = true; pdvConfirmar(); }, 'Valor diferente do Pix');
    return;
  }
  pdvPixConfirmado = false;
  const usado = cent(Math.min(r.credito, r.total));   // parte do crédito que pagou a compra nova
  // pagamento dos itens da compra nova
  let pg = null;
  if(r.linhas.length){
    if(!pgResto) pg = { pagamento:'trocacredito' };
    else {
      const partes = pgResto.pagamento==='varios' ? pgResto.pagamentos : [{ id:pgResto.pagamento, valor:r.aPagar }];
      pg = { pagamento:'varios', pagamentos:[{ id:'trocacredito', valor:usado }, ...partes] };
      if(pgResto.pagamentoOutro) pg.pagamentoOutro = pgResto.pagamentoOutro;
      if(pgResto.recebidoEspecie) Object.assign(pg, { recebidoEspecie:pgResto.recebidoEspecie, trocoEspecie:pgResto.trocoEspecie });   // 2.33.0
    }
  }
  // pagamento das devoluções (estorno): crédito usado na compra e/ou troco devolvido
  const pgDev = trocoForma
    ? (usado>0 ? { pagamento:'varios', pagamentos:[{ id:'trocacredito', valor:usado }, { id:trocoForma, valor:r.troco }] } : { pagamento:trocoForma })
    : { pagamento:'trocacredito' };
  pdvGravarVenda(r, pg, { pgDev, trocoForma, usado });
}
/* Grava a venda (e, na troca, as devoluções) — 2.24.0: separado do pdvConfirmar */
function pdvGravarVenda(r, pg, troca){
  const pixDaVenda = pdv.pix, doModal = !!trocaModal;   // 2.25.0: troca feita no modal de Devolução (não mexe na venda do PDV)
  if(!r.linhas.length && !troca){ fechar('modalFinalizar'); return; }
  for(const l of r.linhas){
    if(!l.p.servico && qtdNaVenda(l.p.id)>estoqueDe(l.p)){ toast(`Sem estoque suficiente: ${l.p.nome}`); return; }
    if(!l.p.servico && l.it.var!==undefined && temVariacoes(l.p) && qtdNaVenda(l.p.id, -1, l.it.var||'')>estoqueVar(l.p, l.it.var||'')){ toast(`Sem estoque suficiente: ${nomeVar(l.p, l.it.var)}`); return; }   // 2.38.0
  }
  const data = val('finData') || hoje(), hora = val('finHora') || horaAgora(), vendaId = uid();
  if(dataFutura(data)) return;
  if(troca){   // devolvidos: voltam ao estoque pelo custo médio (o lucro da venda original é estornado nas Métricas)
    r.dev.forEach(x=>{
      const valorCredito = x.total;
      const vx = x.d.var ? { var:x.d.var } : {};   // 2.38.0: volta para a variação escolhida
      x.p.movimentacoes.push({ id:uid(), tipo:'entrada', devolucao:true, data, hora, qtd:x.d.qtd, custoUnit:cent(custoMedioDe(x.p)||0),
        credito:x.unit, valorCredito, vendaId, ...troca.pgDev, ...(troca.trocoForma ? { trocoForma:troca.trocoForma } : {}), ...(x.d.avaria ? { avaria:true } : {}), ...vx });
      // 2.25.0: produto com defeito → sai na hora como "Perda / avaria" (o estoque fica igual; o custo vira perda)
      if(x.d.avaria) x.p.movimentacoes.push({ id:uid(), tipo:'saida', motivo:'Perda / avaria', data, hora, qtd:x.d.qtd, vendaId, avariaTroca:true, ...vx });
    });
  }
  const comboDaLinha = l=>{ const a = l.it.cb && r.ajustes.find(x=>x.iid===l.it.cb); return a ? { comboId:a.cid, comboTitulo:a.titulo, comboInst:a.iid, ...(a.kit ? { comboKit:true } : {}), ...(a.sobMedida ? { comboSobMedida:true } : {}) } : {}; };
  const antesEst = estoquesAntes(r.linhas.filter(l=>!l.p.servico).map(l=>l.p.id));
  // Desconto da venda repartido entre as linhas na proporção de cada uma (a última leva o resto dos centavos).
  // Assim o preço unitário gravado já é o preço real cobrado, e o lucro das Métricas continua certo.
  // O ajuste dos combos fica numa linha própria; o resto do total é repartido entre os itens.
  const totalItens = cent(r.total - r.ajuste);
  let resto = Math.round(totalItens*100);
  r.linhas.forEach((l,i)=>{
    let liq = i===r.linhas.length-1 ? resto : Math.min(resto, Math.round((r.liquidoItens>0 ? l.liquido/r.liquidoItens : 0)*totalItens*100));
    resto -= liq;
    const liquido = liq/100;
    if(l.p.servico){   // serviço: vira uma movimentação avulsa ligada a esta venda (aparece junto no Histórico)
      const a = l.p.av
        ? { id:uid(), data, hora, descricao:l.p.nome, tipo:l.p.avTipo, ...(l.p.avCat ? { categoria:l.p.avCat } : {}), qtd:l.it.qtd, valor:liquido, ...pg, vendaId, ...comboDaLinha(l) }   // item avulso da venda (2.20.0; no combo do gerente, 2.23.0; categoria 2.33.0)
        : { id:uid(), data, hora, descricao:l.p.nome, tipo:'servico', qtd:l.it.qtd, valor:liquido, ...pg, vendaId, servicoId:l.p.sid, ...comboDaLinha(l) };
      if(l.p.custo>0) a.custo = cent(l.p.custo*l.it.qtd);
      if(liquido < l.bruto - 0.004){ a.precoCheio = l.unit; a.desconto = cent(l.bruto - liquido); }
      else if(liquido > l.bruto + 0.004){ a.precoCheio = l.unit; a.acrescimo = cent(liquido - l.bruto); }   // 2.23.0
      estado.avulsas = estado.avulsas || []; estado.avulsas.push(a);
      return;
    }
    // venda dividida: cada linha guarda as duas formas com os valores da venda toda (as Métricas repartem na proporção)
    const mov = { id:uid(), tipo:'saida', data, hora, qtd:l.it.qtd, motivo:'Venda', precoVenda:liquido/l.it.qtd, ...pg, vendaId, ...comboDaLinha(l), ...(l.it.var ? { var:l.it.var } : {}) };   // 2.38.0: var
    if(liquido < l.bruto - 0.004){ mov.precoCheio = l.unit; mov.desconto = cent(l.bruto - liquido); }
    else if(liquido > l.bruto + 0.004){ mov.precoCheio = l.unit; mov.acrescimo = cent(liquido - l.bruto); }   // 2.23.0
    if(l.promo){ mov.promocaoId = l.promo.id; mov.promocaoTitulo = l.promo.titulo; mov.descPromo = l.descPromo; }   // para as Métricas
    l.p.movimentacoes.push(mov);
  });
  // ajuste do combo (para mais ou para menos): linha própria da venda, sem estoque
  r.ajustes.filter(a=>Math.abs(a.valor)>0.004).forEach(a=>{
    estado.avulsas = estado.avulsas || [];
    estado.avulsas.push({ id:uid(), data, hora, descricao:`Ajuste do ${a.kit?'kit':'combo'} ${a.titulo}`, tipo:'combo', qtd:1, valor:a.valor, ...pg, vendaId, comboId:a.cid, comboTitulo:a.titulo, comboInst:a.iid, ...(a.kit ? { comboKit:true } : {}), ...(a.sobMedida ? { comboSobMedida:true } : {}) });
  });
  const feita = troca
    ? { total: r.troco>0 ? -r.troco : r.aPagar, unidades:r.unidades, produtos:r.linhas.length, ...(pg || troca.pgDev), nomes:r.linhas.map(l=>nomeVar(l.p, l.it.var)), troca:true,
        credito:r.credito, troco:r.troco, trocoForma:troca.trocoForma, devolvidos:r.devUnidades, titulo: r.linhas.length ? 'Troca' : 'Devolução' }
    : { total:r.total, unidades:r.unidades, produtos:r.linhas.length, ...pg, nomes:r.linhas.map(l=>nomeVar(l.p, l.it.var)) };
  pdv = pdvVazio();
  pdvVisor = { tipo:'concluida', ...feita };
  // a comemoração some sozinha depois de 15 s (se ninguém mexeu no caixa antes)
  const comemoracao = pdvVisor;
  clearTimeout(pdvFimFesta);
  pdvFimFesta = setTimeout(()=>{ if(pdvVisor===comemoracao){ pdvVisor = { tipo:'livre' }; renderPdv(); } }, 15000);
  pdvGuardar();
  salvar(); render();
  fechar('modalFinalizar'); renderPdv(); pdvFocar();
  if(doModal){ dv = null; fechar('modalDevolucao'); renderViewAtual(); toast(r.linhas.length ? 'Troca registrada.' : 'Devolução registrada.'); }
  if(!troca) festejar();
  if(!troca || r.linhas.length) notificarVenda({ ...feita, data, vendaId });
  avisarEstoqueBaixo(antesEst);
  if(pixDaVenda) pixResolver(pixDaVenda.id, 'registrado', vendaId);
  if(troca){
    const devs = r.dev.map(x=>(x.d.qtd>1 ? x.d.qtd+'× ' : '')+nomeVar(x.p, x.d.var)), levou = logItensVenda(r.linhas, r.ajustes);
    const resto = ` · crédito ${brl(r.credito)}${r.linhas.length ? ` · compra nova ${brl(r.total)}` : ''}${r.troco>0 ? ` · troco ${brl(r.troco)} (${nomePagamento(troca.trocoForma)})` : r.aPagar>0 ? ` · pago ${brl(r.aPagar)}${trocoSufixo(pg)}` : ''}`;
    registrarLog('venda', r.linhas.length ? 'Troca' : 'Devolução', logLista(['Devolveu: '+devs.join(', ')].concat(levou.length ? ['Levou: '+levou.join(', ')] : []), resto), feita.total, vendaId);
  }
  else registrarLog('venda', 'Venda', logLista(logItensVenda(r.linhas, r.ajustes), ` · ${textoPagamentos(feita)}${trocoSufixo(feita)}`), feita.total, vendaId);
}

/* 2.32.0: o log da venda leva os itens ("2× Cabo USB-C, Fone A"); o Worker guarda até 300 caracteres */
function logItensVenda(linhas, ajustes){
  const partes = [], porCombo = {};
  linhas.forEach(l=>{ const t = (l.it.qtd>1 ? l.it.qtd+'× ' : '') + nomeVar(l.p, l.it.var); if(l.it.cb) (porCombo[l.it.cb] = porCombo[l.it.cb] || []).push(t); else partes.push(t); });
  (ajustes||[]).forEach(a=>partes.push(`${a.kit?'Kit':'Combo'} ${a.titulo} (${(porCombo[a.iid]||[]).join(' + ')})`));
  return partes;
}
function logLista(partes, resto, lim=300){
  const cabe = lim - resto.length;
  let txt = '';
  for(let i=0; i<partes.length; i++){
    const prox = (txt ? txt+', ' : '') + partes[i], falta = partes.length-i-1;
    const fim = falta ? ` … e mais ${falta} ${falta===1?'item':'itens'}` : '';
    if(prox.length + fim.length > cabe && txt){ const n = partes.length-i; return `${txt} … e mais ${n} ${n===1?'item':'itens'}${resto}`; }
    txt = prox;
  }
  return (txt.length > cabe ? txt.slice(0, Math.max(0, cabe-1))+'…' : txt) + resto;
}
/* =========================================================
   MOVIMENTAÇÃO AVULSA (botão ⊕ do Histórico)
   Receita que não passa pelo estoque: serviços (xerox, impressão, fichas de jogo, reparos)
   ou venda de um produto sem cadastro. Fica em estado.avulsas = [{id, data, hora, descricao,
   tipo:'servico'|'produto', valor, pagamento}] e entra no Histórico e nas Métricas (sem custo).
   ========================================================= */
let avEditando = null, avTipoSel = 'servico', avPagSel = null, avNaVenda = false, avDestino = 'venda';
/* Observação (2.20.0): texto livre que aparece no Histórico abaixo da movimentação. Não muda estoque nem valores.
   Numa venda ou compra em lote, vale para o bloco inteiro (fica gravada em cada item do bloco). */
function aplicarObs(ref, texto){
  texto = (texto||'').trim().slice(0,200);
  const alvo = x=> ref.vendaId ? x.vendaId===ref.vendaId : ref.loteId ? x.loteId===ref.loteId : x===ref;
  const muda = x=>{ if(texto) x.obs = texto; else delete x.obs; };
  estado.produtos.forEach(p=>p.movimentacoes.forEach(m=>{ if(alvo(m)) muda(m); }));
  (estado.avulsas||[]).forEach(a=>{ if(alvo(a)) muda(a); });
}
function rotuloTipoAvulsa(t){ return t==='produto' ? 'Produto avulso' : t==='combo' ? 'Combo' : 'Serviço'; }
/* 2.33.0: produto avulso pode ter categoria (Métricas e Histórico usam a real). Sem categoria: "Produto avulso", como antes.
   Serviço avulso continua "Serviço". Promoções não valem para avulsos (o preço é digitado na hora). */
function categoriaAvulsa(a){ return a && a.tipo==='produto' && a.categoria ? a.categoria : rotuloTipoAvulsa(a && a.tipo); }
function avulsaCategoriaOpcoes(sel){
  return `<option value="">Sem categoria (Produtos avulsos)</option>` + estado.categorias.map(c=>`<option value="${escapar(c)}"${c===sel?' selected':''}>${escapar(c)}</option>`).join('')
    + (sel && !estado.categorias.includes(sel) ? `<option value="${escapar(sel)}" selected>${escapar(sel)}</option>` : '');
}
function abrirAvulsa(id, naVenda, destino){
  const a = id ? (estado.avulsas||[]).find(x=>x.id===id) : null;
  avEditando = a ? a.id : null;
  avNaVenda = !a && !!naVenda;   // 2.20.0: item avulso dentro de uma venda do PDV
  avDestino = avNaVenda && destino==='combo' ? 'combo' : 'venda';   // 2.23.0: ou dentro do combo do gerente
  document.getElementById('avTitulo').textContent = a ? 'Editar movimentação avulsa' : avNaVenda ? (naVenda==='produto' ? 'Produto avulso na venda' : 'Serviço avulso na venda') : 'Movimentação avulsa';
  document.getElementById('avIntro').textContent = avNaVenda
    ? 'Item fora do estoque que entra nesta venda junto com os outros (não mexe no estoque). A forma de pagamento é escolhida ao finalizar a venda.'
    : 'Para receitas que não passam pelo estoque, como xerox, impressão, fichas de jogo, reparos ou um produto sem cadastro. Entra no Histórico e nas Métricas, sem mexer no estoque.';
  ['avCampoData','avBlocoPag'].forEach(i=>document.getElementById(i).style.display = avNaVenda ? 'none' : '');
  document.getElementById('avObs').closest('.campo').style.display = avNaVenda ? 'none' : '';
  document.getElementById('avObs').value = a && a.obs ? a.obs : '';
  document.getElementById('avSalvar').textContent = avNaVenda ? (avDestino==='combo' ? 'Adicionar ao combo' : 'Adicionar à venda') : 'Salvar';
  if(avNaVenda && avDestino==='combo'){ document.getElementById('avTitulo').textContent = naVenda==='produto' ? 'Produto avulso no combo' : 'Serviço avulso no combo'; document.getElementById('avIntro').textContent = 'Item fora do estoque que entra neste combo. Informe o custo, se houve (ex.: peça reaproveitada = sem custo).'; }
  document.getElementById('avData').value = a ? a.data : hoje();
  document.getElementById('avHora').value = a ? (a.hora||'') : horaAgora();
  document.getElementById('avDesc').value = a ? a.descricao : '';
  const q = a ? (a.qtd||1) : 1;   // valor e custo ficam gravados como total; no formulário aparecem por unidade
  document.getElementById('avQtd').value = q;
  document.getElementById('avValor').value = a ? cent(a.valor/q) : '';
  document.getElementById('avExcluir').style.display = a ? '' : 'none';
  document.getElementById('avTemCusto').checked = !!(a && a.custo>0);
  document.getElementById('avCusto').value = a && a.custo>0 ? cent(a.custo/q) : '';
  avulsaCusto();
  avulsaFecharSugestoes();
  document.getElementById('avCat').innerHTML = avulsaCategoriaOpcoes(a && a.tipo==='produto' ? a.categoria||'' : '');   // 2.33.0
  avulsaTipo(a ? a.tipo : naVenda==='produto' ? 'produto' : 'servico');
  avPagSel = a ? (a.pagamento||null) : null;
  document.getElementById('avOutro').value = a && a.pagamentoOutro || '';
  avulsaRenderPags();
  abrir('modalAvulsa');
}
function avulsaCusto(){ const c = document.getElementById('avTemCusto').checked; document.getElementById('avCustoCampo').style.display = c ? '' : 'none'; avulsaTotais(); }
/* Total = quantidade × valor por unidade (e o custo também, por unidade) */
function avulsaTotais(){
  const el = document.getElementById('avTotal'); if(!el) return;
  const q = parseInt(val('avQtd'))||0, v = parseFloat(val('avValor')), c = parseFloat(val('avCusto'));
  const temCusto = document.getElementById('avTemCusto').checked && c>0 && acessoTotal();
  el.innerHTML = q>1 && v>0   // 2.23.0: com 1 unidade o total repetiria o valor
    ? `<span>Total: <b>${fmtBRL(cent(q*v))}</b>${q>1 ? ` <small>(${q} × ${fmtBRL(v)})</small>` : ''}</span>${temCusto ? `<span>Custo total: <b>${fmtBRL(cent(q*c))}</b></span>` : ''}`
    : '';
}
/* Busca nos serviços cadastrados (Configurações → Serviços): escolher preenche descrição, valor e custo */
function avulsaBuscarServico(){
  const el = document.getElementById('avSugestoes'), q = val('avDesc').toLowerCase().trim();
  const lista = buscar([...(estado.servicos||[])].sort((a,b)=>a.nome.localeCompare(b.nome,'pt-BR')), q, sv=>[sv.nome]).slice(0,8);
  if(!servicosAtivos() || avTipoSel!=='servico' || !lista.length || (lista.length===1 && lista[0].nome.toLowerCase()===q)){ el.innerHTML = ''; return; }
  el.innerHTML = lista.map(sv=>`<div class="av-sug" onmousedown="event.preventDefault();avulsaEscolherServico('${sv.id}')">
    <span>${escapar(sv.nome)}</span><b>${fmtBRL(sv.valor)}</b></div>`).join('');
}
function avulsaFecharSugestoes(){ const el = document.getElementById('avSugestoes'); if(el) el.innerHTML = ''; }
function avulsaEscolherServico(id){
  const sv = (estado.servicos||[]).find(x=>x.id===id); if(!sv) return;
  avulsaTipo('servico');
  document.getElementById('avDesc').value = sv.nome;
  document.getElementById('avValor').value = sv.valor;
  document.getElementById('avTemCusto').checked = sv.custo>0;
  document.getElementById('avCusto').value = sv.custo>0 ? sv.custo : '';
  avulsaCusto(); avulsaFecharSugestoes();
  const q = document.getElementById('avQtd'); q.focus(); q.select();   // ex.: 20 cópias → o total e o custo acompanham
}
function avulsaTipo(t){
  avTipoSel = t;
  if(t!=='servico') avulsaFecharSugestoes();
  document.getElementById('avTipoServico').classList.toggle('ativo', t==='servico');
  document.getElementById('avTipoProduto').classList.toggle('ativo', t==='produto');
  document.getElementById('avCatCampo').hidden = t!=='produto';   // 2.33.0: categoria só para produto avulso
}
let avEditandoPags = null;   // venda dividida (feita no PDV): mostra as duas formas até o usuário escolher outra
function avulsaRenderPags(){
  const a = avEditando && (estado.avulsas||[]).find(x=>x.id===avEditando);
  document.getElementById('avPags').innerHTML = (avPagSel==='varios' && a ? `<div class="av-varios">Paga com duas formas: ${escapar(textoPagamentos(a))}. Escolha abaixo só se quiser trocar por uma forma só.</div>` : '') + PAGAMENTOS.map(p=>`
    <button type="button" class="pdv-pag${avPagSel===p.id?' ativo':''}" onclick="avPagSel='${p.id}';avulsaRenderPags();if(avPagSel==='outros')document.getElementById('avOutro').focus()">
      <svg viewBox="0 0 24 24">${p.icone}</svg><span>${p.nome}</span></button>`).join('');
  outroCampoAtualizar('avOutroCampo', avPagSel==='outros');
}
function salvarAvulsa(){
  const data = val('avData'), descricao = val('avDesc').trim(), unit = parseFloat(val('avValor')), qtd = parseInt(val('avQtd'));
  if(!descricao){ toast('Escreva uma breve descrição.'); document.getElementById('avDesc').focus(); return; }
  if(!qtd || qtd<1){ toast('Informe a quantidade.'); document.getElementById('avQtd').focus(); return; }
  if(isNaN(unit) || unit<=0){ toast('Informe o valor por unidade.'); document.getElementById('avValor').focus(); return; }
  const valor = cent(unit*qtd);
  const cat = avTipoSel==='produto' ? val('avCat') : '';   // 2.33.0
  const temCusto = document.getElementById('avTemCusto').checked, custo = parseFloat(val('avCusto'));
  if(temCusto && (isNaN(custo) || custo<0)){ toast('Informe o custo, ou desmarque “Houve custo?”.'); document.getElementById('avCusto').focus(); return; }
  if(avNaVenda && avDestino==='combo' && mc){   // 2.23.0: item avulso do combo do gerente
    const av = { tipo:avTipoSel, descricao, unit:cent(unit), ...(cat ? { categoria:cat } : {}) };
    if(temCusto && custo>0) av.custo = cent(custo);
    mc.itens.push({ av, qtd });
    avNaVenda = false; avDestino = 'venda';
    fechar('modalAvulsa'); montarComboRender();
    return;
  }
  if(avNaVenda){   // entra na venda do PDV; vira movimentação avulsa da venda ao finalizar
    if(!pdv.ativa) pdv = { ...pdvVazio(), ativa:true };
    pdv.consulta = false;
    const av = { tipo:avTipoSel, descricao, unit:cent(unit), ...(cat ? { categoria:cat } : {}) };
    if(temCusto && custo>0) av.custo = cent(custo);
    pdv.itens.push({ av, qtd });
    pdvVisor = { tipo:'avulso', i:pdv.itens.length-1 };
    avNaVenda = false;
    fechar('modalAvulsa'); pdvGuardar(); renderPdv(); pdvFocar();
    return;
  }
  if(!data){ toast('Informe a data.'); return; }
  if(dataFutura(data)) return;
  if(!avPagSel){ toast('Escolha a forma de pagamento.'); return; }
  const avOutro = val('avOutro').trim();
  if(avPagSel==='outros' && !avOutro){ toast('Escreva qual foi a forma de pagamento.'); document.getElementById('avOutro').focus(); return; }
  estado.avulsas = estado.avulsas || [];
  const dados = { data, descricao, tipo:avTipoSel, qtd, valor, pagamento:avPagSel, ...(cat ? { categoria:cat } : {}) };   // valor e custo gravados como total
  if(avPagSel==='outros' || (avPagSel==='varios' && avOutro)) dados.pagamentoOutro = avOutro.slice(0,40);
  const horaCampo = val('avHora'); if(horaCampo) dados.hora = horaCampo;
  if(temCusto && custo>0) dados.custo = cent(custo*qtd);
  const obs = val('avObs').trim();
  if(avEditando){
    const a = estado.avulsas.find(x=>x.id===avEditando);
    if(a){ Object.assign(a, dados); if(!dados.custo) delete a.custo; if(!dados.categoria) delete a.categoria; if(a.pagamento!=='varios') delete a.pagamentos; if(!dados.pagamentoOutro) delete a.pagamentoOutro; aplicarObs(a, obs); }
    registrarLog('edicao', 'Movimentação avulsa editada', `${dados.descricao} · ${dados.qtd} un.`, dados.valor, a && a.vendaId);
    salvar(); fechar('modalAvulsa'); renderViewAtual();
    toast('Movimentação avulsa atualizada.');
    return;
  }
  estado.avulsas.push({ id:uid(), ...dados, hora:dados.hora || horaAgora(), ...(obs ? { obs:obs.slice(0,200) } : {}) });
  salvar(); fechar('modalAvulsa'); renderViewAtual();
  registrarLog('venda', 'Movimentação avulsa', `${descricao} · ${qtd} un. · ${rotuloTipoAvulsa(avTipoSel)} · ${nomePagamentoDe(avPagSel, dados)}`, dados.valor);
  toast('Movimentação avulsa registrada.');
  notificarVenda({ total:dados.valor, unidades:qtd, produtos:1, pagamento:dados.pagamento, nomes:[descricao], titulo:'Movimentação avulsa', data:dados.data });
}
/* Editar ou excluir: no modo Caixa pede a senha do gerente (no modo Gerente, não) */
function pedirEdicaoAvulsa(id){   // 2.26.0: avulsa é venda → "Editar venda"
  const a = (estado.avulsas||[]).find(x=>x.id===id); if(!a) return;
  pedirEdicaoVenda(a.vendaId);
}
function excluirAvulsa(){
  const a = (estado.avulsas||[]).find(x=>x.id===avEditando); if(!a) return;
  pedirConfirmacao(`Excluir a movimentação avulsa “${a.descricao}” de ${fmtBRL(a.valor)} (${fmtData(a.data)})? Ela sai do Histórico e das Métricas. Não dá para desfazer.`, ()=>{
    estado.avulsas = estado.avulsas.filter(x=>x.id!==a.id);
    registrarLog('exclusao', 'Movimentação avulsa excluída', `${a.descricao} · ${fmtData(a.data)}`, a.valor, a.vendaId);
    salvar(); fechar('modalAvulsa'); renderViewAtual();
    toast('Movimentação avulsa excluída.');
  }, 'Excluir movimentação avulsa');
}

/* Ilustrações (2.27.0) para o que não tem foto: combo/kit, produto avulso e serviço avulso. Desenhos originais em SVG, cores do app. */
const ILUS = {
  combo:'<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240"><circle cx="120" cy="124" r="100" fill="#FFF3BF"/><rect x="70" y="58" width="40" height="64" rx="8" fill="#FFFFFF" stroke="#1A1A17" stroke-width="5" transform="rotate(-12 90 90)"/><rect x="80" y="66" width="22" height="34" rx="3" fill="#F7C600" transform="rotate(-12 90 90)"/><path d="M128 98 a24 24 0 0 1 48 0" fill="none" stroke="#1A1A17" stroke-width="6" stroke-linecap="round"/><rect x="121" y="92" width="13" height="22" rx="5" fill="#1A1A17"/><rect x="170" y="92" width="13" height="22" rx="5" fill="#1A1A17"/><path d="M50 112 L190 112 L180 196 Q179 204 171 204 L69 204 Q61 204 60 196 Z" fill="#F7C600" stroke="#1A1A17" stroke-width="6" stroke-linejoin="round"/><path d="M42 104 h156 v16 h-156 z" fill="#1A1A17"/><path d="M120 120 v84" stroke="#1A1A17" stroke-width="6"/><circle cx="176" cy="168" r="22" fill="#FFFFFF" stroke="#1A1A17" stroke-width="5"/><path d="M176 157 v22 M165 168 h22" stroke="#1A1A17" stroke-width="5" stroke-linecap="round"/><path d="M44 72 l4 10 10 4 -10 4 -4 10 -4 -10 -10 -4 10 -4 z" fill="#1A1A17"/><path d="M196 56 l3 7 7 3 -7 3 -3 7 -3 -7 -7 -3 7 -3 z" fill="#1A1A17"/></svg>',
  produto:'<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240"><circle cx="120" cy="124" r="100" fill="#FFF3BF"/><path d="M56 96 L120 66 L184 96 L184 172 L120 202 L56 172 Z" fill="#F7C600" stroke="#1A1A17" stroke-width="6" stroke-linejoin="round"/><path d="M56 96 L120 126 L184 96 M120 126 V202" fill="none" stroke="#1A1A17" stroke-width="6" stroke-linejoin="round"/><path d="M88 81 L152 111 V136" fill="none" stroke="#1A1A17" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><path d="M158 150 L196 150 L210 166 L196 182 L158 182 Z" fill="#FFFFFF" stroke="#1A1A17" stroke-width="5" stroke-linejoin="round"/><circle cx="198" cy="166" r="4" fill="#1A1A17"/><path d="M168 160 h18 M168 172 h12" stroke="#1A1A17" stroke-width="4" stroke-linecap="round"/><path d="M60 58 l4 10 10 4 -10 4 -4 10 -4 -10 -10 -4 10 -4 z" fill="#1A1A17"/></svg>',
  servico:'<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240"><circle cx="120" cy="124" r="100" fill="#FFF3BF"/><rect x="64" y="56" width="112" height="146" rx="12" fill="#F7C600" stroke="#1A1A17" stroke-width="6"/><rect x="80" y="76" width="80" height="112" rx="4" fill="#FFFFFF" stroke="#1A1A17" stroke-width="5"/><rect x="96" y="46" width="48" height="22" rx="6" fill="#1A1A17"/><path d="M92 102 l7 7 12 -13" fill="none" stroke="#1A1A17" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><path d="M120 103 h28" stroke="#1A1A17" stroke-width="5" stroke-linecap="round"/><path d="M92 132 l7 7 12 -13" fill="none" stroke="#1A1A17" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><path d="M120 133 h28" stroke="#1A1A17" stroke-width="5" stroke-linecap="round"/><path d="M96 164 h52" stroke="#1A1A17" stroke-width="5" stroke-linecap="round" opacity=".35"/><path d="M196 64 l4 10 10 4 -10 4 -4 10 -4 -10 -10 -4 10 -4 z" fill="#1A1A17"/></svg>'
};
/* ----- Desenho da tela ----- */
const PDV_ICONE_CAIXA = '<svg viewBox="0 0 24 24"><path d="M3 7l9-4 9 4-9 4-9-4z"/><path d="M3 7v10l9 4 9-4V7"/><path d="M12 11v10"/></svg>';
function pdvFotoHtml(p){
  // Terreno pronto para as fotos: se o produto tiver p.foto (endereço da imagem), ela aparece aqui
  return `<div class="pdv-foto">${p && p.foto ? `<img src="${escapar(p.foto)}" alt="" onerror="this.remove()">` : ''}${PDV_ICONE_CAIXA}</div>`;
}
/* 2.38.0: variação da linha da venda ("Personagem: Sasuke"); toque para trocar */
function pdvVarBotao(l){
  if(!l.it.pid || !temVariacoes(l.p)) return '';
  const rot = varRotulo(l.p), falta = l.it.var===undefined, nome = falta ? '' : (varNome(l.p, l.it.var) || 'Não definido');
  return `<button type="button" class="pdv-var${falta?' falta':''}" onclick="pdvTrocarVar(${l.i})" title="Trocar ${escapar(rot.toLowerCase())}">${falta ? `Escolher ${escapar(rot.toLowerCase())}` : `${escapar(rot)}: <b>${escapar(nome)}</b>`}</button>`;
}
function pdvVisorHtml(){
  const v = pdvVisor;
  const cbVisor = v.tipo==='combo' && (v.iid ? comboDaVenda((pdv.combos||[]).find(x=>x.iid===v.iid)) : comboDe(v.cid));
  if(cbVisor){   // combo lançado na venda
    const c = cbVisor, aj = v.iid && pdvResumo().ajustes.find(a=>a.iid===v.iid);
    const nomes = v.iid ? pdv.itens.filter(x=>x.cb===v.iid).map(x=>{ const p = itemDaVenda(x); return p ? p.nome : ''; }).filter(Boolean).join(' + ') : '';
    return `<div class="pdv-visor-in adicionado${pdv.ativa?' faixa':''}">
      <div class="pdv-faixa">
        <div class="pdv-foto pdv-ilus">${ILUS.combo}</div>
        <div class="pdv-info">
          <div class="pdv-marca">${comboEhKit(c) && !c.sobMedida ? 'Kit' : 'Combo'}</div>
          <div class="pdv-nome">${escapar(c.titulo)}</div>
          <div class="pdv-sub">${escapar(nomes || comboResumo(c))}</div>
        </div>
        <div class="pdv-precos"><div class="pdv-preco">${fmtBRL(aj ? aj.preco : comboPreco(c))}</div></div>
      </div>
    </div>`;
  }
  if(v.tipo==='avulso' && pdv.itens[v.i] && pdv.itens[v.i].av){   // item avulso lançado na venda (2.20.0)
    const a = pdv.itens[v.i].av;
    return `<div class="pdv-visor-in adicionado${pdv.ativa?' faixa':''}">
      <div class="pdv-faixa">
        <div class="pdv-foto pdv-ilus">${a.tipo==='servico' ? ILUS.servico : ILUS.produto}</div>
        <div class="pdv-info">
          <div class="pdv-marca">${a.tipo==='servico' ? 'Serviço avulso' : 'Produto avulso'}</div>
          <div class="pdv-nome">${escapar(a.descricao)}</div>
          <div class="pdv-sub">Fora do estoque</div>
        </div>
        <div class="pdv-precos"><div class="pdv-preco">${fmtBRL(a.unit)}</div></div>
      </div>
    </div>`;
  }
  if(v.tipo==='servico' && servicoDe(v.sid)){   // serviço lançado na venda
    const sv = servicoDe(v.sid), it = pdv.itens.find(x=>x.sid===sv.id);
    return `<div class="pdv-visor-in adicionado${pdv.ativa?' faixa':''}">
      <div class="pdv-faixa">
        <div class="pdv-foto pdv-foto-serv">${sv.foto?`<img src="${escapar(sv.foto)}" alt="" onerror="this.remove()">`:''}<svg viewBox="0 0 24 24"><path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z"/></svg></div>
        <div class="pdv-info">
          <div class="pdv-marca">Serviço</div>
          <div class="pdv-nome">${escapar(sv.nome)}</div>
          <div class="pdv-sub">Não mexe no estoque</div>
        </div>
        <div class="pdv-precos"><div class="pdv-preco">${fmtBRL(sv.valor)}</div></div>
      </div>
    </div>`;
  }
  if(v.tipo==='produto' && prod(v.pid)){
    const p = prod(v.pid), est = estoqueDe(p), it = pdv.itens.find(x=>x.pid===p.id && (v.var===undefined || (x.var||'')===v.var));
    const comVar = temVariacoes(p), vEsc = comVar && v.var!==undefined;   // 2.38.0
    const nomeV = vEsc ? `${p.nome} · ${varNome(p, v.var) || 'Não definido'}` : p.nome;
    const estTxt = vEsc ? (()=>{ const e = estoqueVar(p, v.var); return `<span class="${e<=0?'zero':''}">${e<=0 ? 'Sem estoque' : e+' un.'} ${v.var ? 'deste '+escapar(varRotulo(p).toLowerCase()) : 'não definidas'}</span> · ${est} no total`; })()
      : `<span class="${est<=0?'zero':''}">${est<=0 ? 'Sem estoque' : est+' un. em estoque'}</span>${comVar ? ` · ${varsAtivas(p).length} ${escapar(plural(varRotulo(p)).toLowerCase())}` : ''}`;
    const consulta = v.modo==='consulta';
    const pr = promoDoProduto(p);
    const precoHtml = !(p.preco>0) ? '<div class="pdv-preco">Sem preço</div>'
      : pr ? `<div class="pdv-preco-de">${fmtBRL(p.preco)}</div><div class="pdv-preco">${fmtBRL(cent(p.preco-pr.descUnit))}</div><div class="pdv-promo-selo">${escapar(pr.promo.titulo)} · ${escapar(rotuloPromoCurto(pr.promo))}</div>`
      : `<div class="pdv-preco">${fmtBRL(p.preco)}</div>`;
    if(pdv.ativa){   // faixa: foto | marca, estado, nome, detalhes | preço
      return `<div class="pdv-visor-in faixa ${consulta?'consulta':'adicionado'}">
        <div class="pdv-faixa">
          ${pdvFotoHtml(p)}
          <div class="pdv-info">
            ${p.marca?`<div class="pdv-marca">${escapar(p.marca)}</div>`:''}
            <div class="pdv-nome">${escapar(nomeV)}</div>
            <div class="pdv-sub">${estTxt} · ${escapar(p.categoria)}${p.codigoBarras?` · ${escapar(p.codigoBarras)}`:''}</div>
            ${consulta ? `<button class="btn btn-escuro btn-mini pdv-visor-btn" onclick="pdvAdicionar('${p.id}')">Adicionar à venda</button>` : ''}
          </div>
          <div class="pdv-precos">${precoHtml}</div>
        </div>
      </div>`;
    }
    return `<div class="pdv-visor-in ${consulta?'consulta':'adicionado'}">
      <div class="pdv-selo${consulta?' pdv-selo-consulta':''}">${consulta ? 'Consulta de preço' : `Na venda · ${it?it.qtd:1} un.`}</div>
      <div class="pdv-prod">
        ${pdvFotoHtml(p)}
        <div class="pdv-info">
          ${p.marca?`<div class="pdv-marca">${escapar(p.marca)}</div>`:''}
          <div class="pdv-nome">${escapar(nomeV)}</div>
          <div class="pdv-precos-grande">${precoHtml}</div>
          <div class="pdv-sub">${estTxt} · ${escapar(p.categoria)}${p.codigoBarras?` · ${escapar(p.codigoBarras)}`:''}</div>
          ${consulta && pdv.ativa ? `<button class="btn btn-escuro pdv-visor-btn" onclick="pdvAdicionar('${p.id}')">Adicionar à venda</button>` : ''}
        </div>
      </div>
    </div>`;
  }
  if(v.tipo==='devolvido' && prod(v.pid)){   // troca: produto devolvido (2.24.0)
    const p = prod(v.pid), d = (pdv.dev||[]).find(x=>x.pid===p.id);
    return `<div class="pdv-visor-in faixa devolucao">
      <div class="pdv-faixa">
        ${pdvFotoHtml(p)}
        <div class="pdv-info">
          <div class="pdv-marca">Devolução${p.marca?' · '+escapar(p.marca):''}</div>
          <div class="pdv-nome">${escapar(p.nome)}</div>
          <div class="pdv-sub">Volta para o estoque ao finalizar</div>
        </div>
        <div class="pdv-precos"><div class="pdv-preco-rot">crédito</div><div class="pdv-preco">${fmtBRL(d ? d.credito : p.preco)}</div></div>
      </div>
    </div>`;
  }
  if(v.tipo==='erro'){
    // 2.37.0: código de barras não reconhecido → atalho para cadastrar (só para código; nome digitado não, para não confundir com avulso)
    const cad = v.codigo && nivelAtual()!=='consulta' ? `<button type="button" class="btn btn-amarelo btn-mini pdv-cad-cod" onclick="pdvCadastrarCodigo()">Cadastrar novo produto</button>` : '';
    return `<div class="pdv-visor-in erro${pdv.ativa?' faixa':''}">
      <div class="pdv-selo">Atenção</div>
      <div class="pdv-msg"><b>${escapar(v.titulo)}</b><span>${escapar(v.texto||'')}</span>${cad}</div>
    </div>`;
  }
  if(v.tipo==='concluida' && v.troca){   // 2.24.0
    return `<div class="pdv-visor-in concluida">
      <div class="pdv-selo">${v.produtos ? 'Troca concluída' : 'Devolução concluída'}</div>
      <div class="pdv-msg pdv-festa">
        <em>${v.troco>0 ? 'Devolva o troco ao cliente' : v.total>0 ? 'Valor pago pelo cliente' : 'Crédito usado na compra nova'}</em>
        <b>${fmtBRL(v.troco>0 ? v.troco : v.total)}</b>
        <span>Crédito de ${fmtBRL(v.credito)} · ${v.devolvidos} un. de volta ao estoque${v.troco>0 ? ' · troco em '+escapar(nomePagamento(v.trocoForma)) : v.total>0 ? ' · '+escapar(textoPagamentos(v)) : ''}</span>
        ${v.recebidoEspecie>0 ? `<span class="pdv-troco-esp">Recebido ${fmtBRL(v.recebidoEspecie)} · <b>Troco ${fmtBRL(v.trocoEspecie||0)}</b></span>` : ''}
      </div>
    </div>`;
  }
  if(v.tipo==='concluida'){
    return `<div class="pdv-visor-in concluida">
      <div class="pdv-selo">Venda concluída</div>
      <div class="pdv-msg pdv-festa">
        <img class="pdv-mascote" src="imagens/icones/mascote-cabeca.png" alt="" onerror="this.remove()">
        <em>Parabéns pela venda!</em>
        <b>${fmtBRL(v.total)}</b>
        <span>${v.unidades} un. em ${v.produtos} produto(s) · ${escapar(textoPagamentos(v))}</span>
        ${v.recebidoEspecie>0 ? `<span class="pdv-troco-esp">Recebido ${fmtBRL(v.recebidoEspecie)} · <b>Troco ${fmtBRL(v.trocoEspecie||0)}</b></span>` : ''}
        <button type="button" class="pdv-link-ds so-gerente" onclick="mostrarView('desempenho')">Veja como estão as vendas nas Métricas →</button>
      </div>
    </div>`;
  }
  if(pdv.ativa && pdv.fase==='devolucao'){
    return `<div class="pdv-visor-in livre faixa devolucao">
      <div class="pdv-selo">Devolução</div>
      <div class="pdv-msg"><b>Leia os produtos que o cliente está devolvendo</b>
        <span>Cada um vira crédito pelo preço atual. Depois, toque em “Próximo” para passar a compra nova.</span></div>
    </div>`;
  }
  if(pdv.ativa){
    return `<div class="pdv-visor-in livre faixa${pdv.consulta?' consulta':''}">
      <div class="pdv-selo">${pdv.consulta ? 'Consulta de preço' : (pdv.dev||[]).length ? 'Troca: compra nova' : 'Venda em andamento'}</div>
      <div class="pdv-msg"><b>${pdv.consulta ? 'Leia o código para consultar' : 'Passe os produtos'}</b>
        <span>${pdv.consulta ? 'O próximo produto lido só mostra o preço: não entra na venda.' : 'Leia o código de barras ou digite o nome no campo de leitura.'}</span></div>
    </div>`;
  }
  return `<div class="pdv-visor-in livre">
    <div class="pdv-selo">Caixa livre</div>
    <div class="pdv-msg"><b>Inicie uma venda</b><span>Ou leia um código de barras para consultar o preço.</span></div>
  </div>`;
}
function renderPdv(){
  if(!document.getElementById('pdvVisor')) return;
  const r = pdvResumo();
  // ícone Expandir no canto do título do visor: abre a tela do cliente no 2º monitor (só PC)
  const clienteAberta = telaClienteAberta();
  document.getElementById('pdvVisor').innerHTML = pdvVisorHtml() + `
    <button type="button" class="pdv-cliente-btn so-pc${clienteAberta?' ligado':''}" onclick="abrirTelaCliente()"
      title="${clienteAberta ? 'Tela do cliente aberta (clique para trazer de volta)' : 'Abrir a tela do cliente (2º monitor)'}" aria-label="Abrir a tela do cliente">
      <svg viewBox="0 0 24 24"><path d="M11 5H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-5"/><path d="M14 4h6v6M20 4l-9 9"/></svg></button>`;
  document.querySelector('.pdv').classList.toggle('ativa', pdv.ativa);

  // coluna da direita (PC): botões empilhados, "Finalizar venda" grande no fim
  const gerenteAqui = nivelAtual()==='gerente', emDev = pdv.ativa && pdv.fase==='devolucao', temDev = (pdv.dev||[]).length>0;
  document.getElementById('pdvAcoes').innerHTML = !pdv.ativa ? '' : emDev ? `
    <button class="pdv-btn perigo" onclick="pdvCancelar()"><span>Cancelar troca</span><kbd>Esc</kbd></button>
    <button class="pdv-btn primario pdv-finalizar" onclick="pdvDevProximo()" ${r.dev.length?'':'disabled'}><span>Próximo: compra nova</span><kbd>F9</kbd></button>
    <button class="pdv-btn" onclick="pdvFinalizar()" ${r.dev.length?'':'disabled'}><span>Só devolver (troco)</span></button>` : `
    ${temDev ? '<div class="pdv-acoes-par">' : ''}<button class="pdv-btn${pdv.consulta?' ligado':''}" onclick="pdvConsultar()"><span>${pdv.consulta?'Consultando…':'Consultar preço'}</span><kbd>F4</kbd></button>
    ${temDev ? '<button class="pdv-btn" onclick="pdvDevVoltar()"><span>Devolver mais</span></button></div>' : ''}
    ${gerenteAqui ? '<div class="pdv-acoes-par">' : ''}<button class="pdv-btn${pdv.desconto||pdv.acrescimo?' ligado':''}" onclick="abrirDesconto('venda')"><span>${gerenteAqui ? 'Desconto/acréscimo' : 'Desconto ou acréscimo'}</span><kbd>F8</kbd></button>
    ${gerenteAqui ? `<button class="pdv-btn" onclick="montarComboAbrir()" title="Montar combo avulso"><span>Combo avulso</span></button></div>` : ''}
    <button class="pdv-btn perigo" onclick="pdvCancelar()"><span>${temDev ? 'Cancelar troca' : 'Cancelar venda'}</span><kbd>Esc</kbd></button>
    <button class="pdv-btn primario pdv-finalizar" onclick="pdvFinalizar()"><span>${temDev ? 'Finalizar troca' : 'Finalizar venda'}</span><kbd>F9</kbd></button>`;
  // caixa livre (2.24.0): Iniciar venda · Montar combo (só Gerente) · Devolução, grandes, abaixo do campo de leitura
  const IC_INI = {
    venda:'<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/>',
    combo:'<rect x="3" y="8" width="18" height="13" rx="2"/><path d="M12 8v13M3 12h18M12 8c-2-4-6-4-6-1.5S10 8 12 8zM12 8c2-4 6-4 6-1.5S14 8 12 8z"/>',
    dev:'<path d="M9 14 4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>'
  };
  const bIni = (fn, txt, sub, icone, cls, kbd)=>`<button type="button" class="pdv-ini ${cls||''}" onclick="${fn}"><svg viewBox="0 0 24 24">${icone}</svg><span><b>${txt}</b><small>${sub}</small></span>${kbd?`<kbd>${kbd}</kbd>`:''}</button>`;
  document.getElementById('pdvInicio').innerHTML = pdv.ativa || nivelAtual()==='consulta' ? '' :
    bIni('pdvIniciar()', 'Iniciar venda', 'Passe os produtos do cliente', IC_INI.venda, 'primario', 'F2')
    + (gerenteAqui ? bIni('montarComboAbrir()', 'Montar combo avulso', 'Combo único para esta venda', IC_INI.combo) : '');   // 2.25.0: devolução saiu do PDV (agora no ⊕ do Estoque)

  // menu ☰ (celular/tablet): mesmas ações dos botões
  const ic = d=>`<i><svg viewBox="0 0 24 24">${d}</svg></i>`;
  const IC = {
    iniciar:'<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/>',
    consultar:'<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    desconto:'<path d="M19 5 5 19"/><circle cx="7" cy="7" r="2.5"/><circle cx="17" cy="17" r="2.5"/>',
    finalizar:'<path d="M20 6 9 17l-5-5"/>',
    cancelar:'<path d="M6 6l12 12M18 6 6 18"/>',
    combo:'<rect x="3" y="8" width="18" height="13" rx="2"/><path d="M12 8v13M3 12h18M12 8c-2-4-6-4-6-1.5S10 8 12 8zM12 8c2-4 6-4 6-1.5S14 8 12 8z"/>',
    dev:'<path d="M9 14 4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>'
  };
  const opc = (fn, txt, icone)=>`<button class="fab-opcao" onclick="pdvMenuAcao(${fn})"><span>${txt}</span>${ic(icone)}</button>`;
  document.getElementById('pdvMenu').innerHTML = emDev
    ? opc('pdvCancelar','Cancelar troca',IC.cancelar) + (r.dev.length ? opc('pdvFinalizar','Só devolver (troco)',IC.dev) + opc('pdvDevProximo','Próximo: compra nova',IC.finalizar) : '')
    : pdv.ativa
    ? opc('pdvCancelar', temDev ? 'Cancelar troca' : 'Cancelar venda',IC.cancelar) + (temDev ? opc('pdvDevVoltar','Devolver mais itens',IC.dev) : '') + opc("()=>abrirDesconto('venda')",'Desconto ou acréscimo',IC.desconto) + (nivelAtual()==='gerente' ? opc('montarComboAbrir','Montar combo avulso',IC.combo) : '')
      + opc('pdvConsultar', pdv.consulta ? 'Consultando… (toque para sair)' : 'Consultar preço', IC.consultar) + opc('pdvFinalizar', temDev ? 'Finalizar troca' : 'Finalizar venda',IC.finalizar)
    : (gerenteAqui ? opc('montarComboAbrir','Montar combo avulso',IC.combo) : '') + opc('pdvIniciar','Iniciar venda',IC.iniciar);

  // cabeçalho da tabela (uma linha por item)
  document.getElementById('pdvListaCab').innerHTML = `<span>Produto</span><span class="c">Qtd</span><span class="r pdv-col-unit">Unit.</span><span class="r">Total</span><span></span><span></span>`;

  // o item mais recente fica no topo, sem precisar rolar
  const combosFeitos = new Set();
  const cabCombo = l=>{   // cabeçalho do combo, antes do primeiro item dele na lista
    if(!l.it.cb || combosFeitos.has(l.it.cb)) return '';
    combosFeitos.add(l.it.cb);
    const a = r.ajustes.find(x=>x.iid===l.it.cb); if(!a) return '';
    return `<div class="pdv-item pdv-combo-cab">
      <div class="pdv-item-nome"><span>${escapar(a.titulo)}</span><em class="pdv-combo-tag">${a.kit ? 'Kit' : 'Combo'}</em></div>
      <div></div><div class="pdv-col-unit"></div>
      <div class="pdv-item-total">${fmtBRL(a.preco)}${a.valor ? `<small>${a.valor<0?'−':'+'}${fmtBRL(Math.abs(a.valor))} no ${a.kit?'kit':'combo'}</small>` : ''}</div>
      <span></span>
      <button type="button" class="pdv-ico pdv-x" onclick="pdvRemoverCombo('${a.iid}')" title="Tirar o combo da venda" aria-label="Tirar o combo da venda">×</button>
    </div>`;
  };
  const devHtml = !r.dev.length ? '' : `<div class="pdv-item pdv-dev-cab"><div class="pdv-item-nome"><span>Devolução</span><em class="pdv-dev-tag">Crédito</em></div><div></div><div class="pdv-col-unit"></div><div class="pdv-item-total">−${fmtBRL(r.credito)}</div><span></span><span></span></div>`
    + [...r.dev].reverse().map(x=>`
    <div class="pdv-item pdv-item-dev${pdvVisor.tipo==='devolvido' && pdvVisor.pid===x.p.id ? ' atual' : ''}" title="${escapar(nomeVar(x.p, x.d.var))}">
      <div class="pdv-item-nome"><span>${escapar(nomeVar(x.p, x.d.var))}</span><em class="pdv-dev-tag">Devolução</em></div>
      <div class="pdv-qtd">
        <button type="button" onclick="pdvDevQtd(${x.i},-1)" aria-label="Diminuir">−</button>
        <input type="number" min="1" value="${x.d.qtd}" onchange="pdvDevDefinirQtd(${x.i},this.value)" onkeydown="if(event.key==='Enter')this.blur()" aria-label="Quantidade">
        <button type="button" onclick="pdvDevQtd(${x.i},1)" aria-label="Aumentar">+</button>
      </div>
      <div class="pdv-col-unit pdv-item-unit">${fmtBRL(x.unit)}</div>
      <div class="pdv-item-total pdv-dev-val">−${fmtBRL(x.total)}</div>
      <button type="button" class="pdv-ico pdv-ico-ajuste" onclick="pdvDevCreditoAbrir(${x.i})" title="Mudar o valor do crédito" aria-label="Mudar o valor do crédito">✎</button>
      <button type="button" class="pdv-ico pdv-x" onclick="pdvDevRemover(${x.i})" title="Tirar da devolução" aria-label="Tirar da devolução">×</button>
    </div>`).join('');
  const vendaHtml = r.linhas.length && r.dev.length ? `<div class="pdv-item pdv-dev-cab pdv-nova-cab"><div class="pdv-item-nome"><span>Compra nova</span></div><div></div><div class="pdv-col-unit"></div><div class="pdv-item-total">${fmtBRL(r.total)}</div><span></span><span></span></div>` : '';
  document.getElementById('pdvLista').innerHTML = (emDev ? devHtml : '') + (r.linhas.length ? vendaHtml + pdvSequencia(r).map(l=>cabCombo(l) + `
    <div class="pdv-item${l.it.cb?' pdv-item-combo':''}${(pdvVisor.tipo==='produto' && pdvVisor.pid===l.p.id && pdvVisor.modo==='adicionado') || (pdvVisor.tipo==='servico' && l.p.sid===pdvVisor.sid) ? ' atual':''}" title="${escapar(l.p.nome)}${l.p.marca?' · '+escapar(l.p.marca):''}${l.p.av && l.p.avTipo==='produto' ? ' · Produto avulso'+(l.p.avCat?' · '+escapar(l.p.avCat):'') : ''}">
      <div class="pdv-item-nome${temVariacoes(l.p)?' com-var':''}"><span>${escapar(l.p.nome)}</span>${l.p.av?'<em class="pdv-serv-tag">Avulso</em>':l.p.servico?'<em class="pdv-serv-tag">Serviço</em>':''}${l.promo?`<em class="pdv-promo-tag" title="Promoção: ${escapar(l.promo.titulo)}">${escapar(rotuloPromoCurto(l.promo))}</em>`:''}${pdvVarBotao(l)}</div>
      <div class="pdv-qtd">
        <button type="button" onclick="pdvQtd(${l.i},-1)" aria-label="Diminuir">−</button>
        <input type="number" min="1" value="${l.it.qtd}" onchange="pdvDefinirQtd(${l.i},this.value)" onkeydown="if(event.key==='Enter')this.blur()" aria-label="Quantidade">
        <button type="button" onclick="pdvQtd(${l.i},1)" aria-label="Aumentar">+</button>
      </div>
      <div class="pdv-col-unit pdv-item-unit">${l.promo?`<s>${fmtBRL(l.unit)}</s>`:''}${fmtBRL(l.unitPromo)}</div>
      <div class="pdv-item-total">${fmtBRL(l.liquido)}${l.descManual>0?`<small>−${fmtBRL(l.descManual)}${rotuloDesconto(l.it.desc)}</small>`:''}${l.acr>0?`<small class="pdv-acr">+${fmtBRL(l.acr)}${rotuloDesconto(l.it.acr)}</small>`:''}</div>
      <button type="button" class="pdv-ico pdv-ico-ajuste${l.descManual>0||l.acr>0?' ligado':''}" onclick="abrirDesconto(${l.i})" title="Desconto ou acréscimo neste item" aria-label="Desconto ou acréscimo neste item">±</button>
      <button type="button" class="pdv-ico pdv-x" onclick="pdvRemover(${l.i})" title="Remover da venda" aria-label="Remover da venda">×</button>
    </div>`).join('')
    : (emDev ? (r.dev.length ? '' : '<div class="pdv-lista-vazia">Os produtos devolvidos aparecem aqui.</div>') : `<div class="pdv-lista-vazia">${pdv.ativa ? 'Os produtos lidos aparecem aqui.' : 'Clique em “Iniciar venda” para começar.'}</div>`)) + (emDev ? '' : devHtml);

  // Subtotal = preços cheios; "Descontos" soma os dos itens e o da venda toda
  const descontos = cent(r.bruto + r.ajuste + r.acrTotal - r.total);
  document.getElementById('pdvTotais').innerHTML = emDev ? `
    <div class="pdv-tl"><span>Devolvidos</span><b>${r.dev.length} produto(s) · ${r.devUnidades} un.</b></div>
    <div class="pdv-tl total"><span>Crédito</span><b>${fmtBRL(r.credito)}</b></div>` : `
    <div class="pdv-tl"><span>Itens</span><b>${r.linhas.length} produto(s) · ${r.unidades} un.</b></div>
    ${r.dev.length && Math.abs(r.bruto - r.total)<0.005 ? '' : `<div class="pdv-tl"><span>Subtotal</span><b>${fmtBRL(r.bruto)}</b></div>`}
    ${pdv.pix ? `<div class="pdv-tl pdv-tl-pix"><span>Pix recebido ${escapar(pdv.pix.hora||'')}</span><b>${brl(pdv.pix.valor)}</b><button type="button" onclick="pdvTirarPix()" title="Esta venda não é deste Pix">não é deste Pix</button></div>` : ''}
    ${r.ajuste ? `<div class="pdv-tl${r.ajuste<0?' desc':''}"><span>Combos</span><b>${r.ajuste<0?'−':'+'}${fmtBRL(Math.abs(r.ajuste))}</b></div>` : ''}
    ${descontos>0 ? `<div class="pdv-tl desc"><span>Descontos</span><b>−${fmtBRL(descontos)}</b></div>` : ''}
    ${r.acrTotal>0 ? `<div class="pdv-tl"><span>Acréscimos</span><b>+${fmtBRL(r.acrTotal)}</b></div>` : ''}
    ${r.dev.length ? `
    ${r.linhas.length || !emDev ? `<div class="pdv-tl"><span>Total da compra</span><b>${fmtBRL(r.total)}</b></div>` : ''}
    <div class="pdv-tl desc"><span>Crédito da devolução <small>${r.devUnidades} un.</small></span><b>−${fmtBRL(r.credito)}</b></div>
    <div class="pdv-tl total${r.troco>0?' troco':''}"><span>${r.troco>0 ? 'Troco' : 'A pagar'}</span><b>${fmtBRL(r.troco>0 ? r.troco : r.aPagar)}</b></div>`
    : `<div class="pdv-tl total"><span>Total</span><b>${fmtBRL(r.total)}</b></div>`}`;
  telaClienteEnviar();   // a tela do cliente (2º monitor) acompanha cada mudança
}

/* ----- Comemoração da venda: chuva de confete nas cores da marca (~2,5 s) -----
   Quem pediu ao sistema para reduzir animações vê só a mensagem, sem confete. */
let festaAnim = null;
function festejar(){
  if(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const cv = document.getElementById('festa'); if(!cv || !cv.getContext) return;
  const ctx = cv.getContext('2d'), dpr = Math.min(window.devicePixelRatio||1, 2);
  const W = window.innerWidth, H = window.innerHeight;
  cv.width = W*dpr; cv.height = H*dpr; ctx.setTransform(dpr,0,0,dpr,0,0);
  const cores = ['#F7C600','#E0241B','#1A1A17','#2E7D32','#FFFFFF','#FFD84D'];
  // dois canhões nos cantos de baixo, atirando para o centro
  const pecas = Array.from({ length: Math.min(220, Math.round(W/6)) }, (_,i)=>{
    const esq = i%2===0, ang = (esq ? -60 : -120) + (Math.random()*30-15);
    const vel = (H*0.019) + Math.random()*(H*0.012);
    return { x: esq ? -10 : W+10, y: H*0.92, vx: Math.cos(ang*Math.PI/180)*vel, vy: Math.sin(ang*Math.PI/180)*vel,
      w: 7+Math.random()*7, h: 4+Math.random()*5, rot: Math.random()*6.28, vr: (Math.random()-.5)*.35,
      cor: cores[i%cores.length], forma: Math.random()<.25 ? 'c' : 'r', atraso: Math.random()*10 };
  });
  cancelAnimationFrame(festaAnim);
  cv.classList.add('ativa');
  const inicio = performance.now(), dur = 2600;
  const quadro = t=>{
    const dt = t - inicio;
    ctx.clearRect(0,0,W,H);
    ctx.globalAlpha = dt > dur-500 ? Math.max(0,(dur-dt)/500) : 1;   // some suavemente no fim
    pecas.forEach(p=>{
      if(p.atraso>0){ p.atraso--; return; }
      p.vy += H*0.00055; p.vx *= .99; p.vy *= .992;   // gravidade e resistência do ar
      p.x += p.vx; p.y += p.vy; p.rot += p.vr;
      ctx.save(); ctx.translate(p.x,p.y); ctx.rotate(p.rot); ctx.fillStyle = p.cor;
      if(p.cor==='#FFFFFF'){ ctx.strokeStyle = 'rgba(0,0,0,.15)'; ctx.lineWidth = 1; }
      if(p.forma==='c'){ ctx.beginPath(); ctx.arc(0,0,p.h*.8,0,6.28); ctx.fill(); }
      else { ctx.fillRect(-p.w/2,-p.h/2,p.w,p.h*Math.abs(Math.cos(p.rot*2))+1); }
      ctx.restore();
    });
    if(dt < dur) festaAnim = requestAnimationFrame(quadro);
    else { ctx.clearRect(0,0,W,H); cv.classList.remove('ativa'); }
  };
  festaAnim = requestAnimationFrame(quadro);
}

/* Atalhos do teclado no PDV (PC) e leitor USB: qualquer tecla digitada fora de um campo vai para o campo de leitura */
document.addEventListener('keydown', e=>{
  if(viewAtual!=='pdv') return;
  const emCampo = /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName);
  if(aberto('modalFinalizar')){
    if(emCampo) return;
    const n = parseInt(e.key);
    const lp = finPagamentosLista();
    if(!finDividido && !(finTroca && finTroca.modo==='zero') && n>=1 && n<=lp.length){ e.preventDefault(); pdvEscolherPag(lp[n-1].id); }
    else if(e.key==='Enter'){ e.preventDefault(); pdvConfirmar(); }
    return;
  }
  if(document.querySelector('.overlay.aberto')) return;
  if(e.key==='Escape'){ if(e.target.id!=='pdvBusca'){ e.preventDefault(); pdvEsc(); } return; }   // no campo de busca, quem cuida é pdvTeclaBusca
  if(e.key==='F2'){ e.preventDefault(); if(!pdv.ativa) pdvIniciar(); }
  else if(e.key==='F4'){ e.preventDefault(); if(pdv.ativa && pdv.fase!=='devolucao') pdvConsultar(); else document.getElementById('pdvBusca').focus(); }
  else if(e.key==='F8'){ e.preventDefault(); if(pdv.fase!=='devolucao') abrirDesconto('venda'); }
  else if(e.key==='F9'){ e.preventDefault(); if(pdv.ativa && pdv.fase==='devolucao') pdvDevProximo(); else pdvFinalizar(); }
  else if(!emCampo && e.key.length===1 && !e.ctrlKey && !e.metaKey && !e.altKey){
    document.getElementById('pdvBusca').focus();   // a tecla já cai no campo de leitura
  }
});

/* ===== Leitor de código de barras por câmera (BarcodeDetector) ===== */
let scanStream = null, scanTimer = null, scanDetector = null, scanAlvo = 'pCodigoBarras';
async function abrirScanner(alvo){
  if(typeof alvo==='string') scanAlvo = alvo; else if(!vendaScanAtivo) scanAlvo = 'pCodigoBarras';
  if(!('BarcodeDetector' in window)){
    toast('Câmera não suportada neste navegador. Use o leitor USB ou digite o código.');
    vendaScanAtivo = false; compraScanIdx = null; return;
  }
  try{
    scanDetector = new window.BarcodeDetector({formats:['ean_13','ean_8','upc_a','upc_e','code_128','code_39']});
  }catch(e){ scanDetector = new window.BarcodeDetector(); }
  try{
    scanStream = await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'}});
  }catch(e){
    toast('Não foi possível acessar a câmera. Verifique a permissão.');
    vendaScanAtivo = false; compraScanIdx = null; return;
  }
  const v = document.getElementById('scanVideo');
  v.srcObject = scanStream;
  await v.play();
  abrir('modalScanner');
  loopScan();
}
async function loopScan(){
  if(!scanStream) return;
  const v = document.getElementById('scanVideo');
  try{
    const codes = await scanDetector.detect(v);
    if(codes && codes.length){
      const raw = codes[0].rawValue;
      const paraVenda = vendaScanAtivo;   // guarda o contexto antes de fecharScanner() zerar a flag
      const paraCompra = compraScanIdx;
      fecharScanner();
      if(paraCompra!==null){
        compraCodigoLido(paraCompra, raw);
      } else if(paraVenda){
        pdvCodigoLido(raw);   // PDV: adiciona à venda ou consulta o preço
      } else {
        const alvoEl = document.getElementById(scanAlvo);
        alvoEl.value = CODBAR_CAMPO(alvoEl) ? fmtCodBarras(raw) : raw;
        if(alvoEl.dataset.aoLer && typeof window[alvoEl.dataset.aoLer]==='function') window[alvoEl.dataset.aoLer](alvoEl);   // 2.25.0: ex.: devolução
        else toast('Código de barras lido.');
      }
      return;
    }
  }catch(e){}
  scanTimer = setTimeout(loopScan, 250);
}
function fecharScanner(){
  if(scanTimer){ clearTimeout(scanTimer); scanTimer=null; }
  if(scanStream){ scanStream.getTracks().forEach(t=>t.stop()); scanStream=null; }
  vendaScanAtivo = false; compraScanIdx = null;
  fechar('modalScanner');
}

/* =========================================================
   BLOCOS REUTILIZÁVEIS (entrada / saída)
   ========================================================= */
function ultimoFornecedorDe(p){
  const ent = [...entradas(p)].sort((a,b)=>b.data.localeCompare(a.data));
  const comForn = ent.find(m=>m.fornecedor);   // sugere o fornecedor da compra mais recente que tem um
  return comForn ? comForn.fornecedor : '';
}
function blocoSaida(p){
  const pr = promoDoProduto(p);   // promoção valendo hoje: o preço já vem com o desconto
  return `<div class="bloco saida">
    <h4>Registrar saída (baixa)</h4>
    <div class="mini-campo"><label>Data</label><input type="date" id="sData" value="${hoje()}"></div>
    <div class="mini-campo"><label>Quantidade</label><input type="number" id="sQtd" min="1" placeholder="0"></div>
    ${temVariacoes(p) ? `<div class="mini-campo"><label>${escapar(varRotulo(p))}</label>${varSelectHtml(p, 'sVar', null, true)}</div>` : ''}
    <div class="mini-campo"><label>Motivo</label>
      <select id="sMotivo" onchange="ajustarCamposSaida()">
        <option>Venda</option>
        <option>Perda / avaria</option>
        <option>Ajuste</option>
        <option>Incorporado à loja</option>
        <option>Outros</option>
      </select>
    </div>
    <div class="mini-campo" id="campoPrecoSaida">
      <label>Preço de venda (un.)</label>
      <input type="number" id="sPreco" min="0" step="0.01" value="${pr ? cent(p.preco-pr.descUnit) : (p.preco||'')}" placeholder="0,00">
      ${pr ? `<small style="color:var(--vermelho);font-size:14px;font-weight:600">Preço da promoção “${escapar(pr.promo.titulo)}” (cheio: ${fmtBRL(p.preco)}).</small>` : ''}
      <small style="color:var(--texto-sec);font-size:14px">Vender por um preço diferente do preço base pede senha.</small>
    </div>
    <div class="mini-campo" id="campoPagSaida">
      <label>Forma de pagamento</label>
      ${campoPagamento('sPag', '')}
    </div>
    <div class="mini-campo" id="campoMotivoOutros" style="display:none">
      <label id="sMotivoTextoRot">Descreva o motivo</label>
      <input type="text" id="sMotivoTexto" maxlength="80" placeholder="Ex: brinde, uso interno...">
    </div>
    <p class="dica" id="sIncorpDica" style="display:none;margin:0 0 8px">A unidade sai do estoque e o custo dela entra sozinho como despesa avulsa em Finanças (no Resultado do mês, sem mexer no caixa).</p>
    <button class="btn btn-escuro btn-mini" style="width:100%;margin-top:4px" onclick="registrarSaida()">− Dar baixa</button>
  </div>`;
}

/* 2.38.0: lista de variações num <select> (com o estoque de cada uma); atual: id ou '' (Não definido); null = escolher */
function varSelectHtml(p, id, atual, comEstoque){
  const vars = varsVisiveis(p).slice(); if(atual && !vars.some(v=>v.id===atual) && varDe(p, atual)) vars.push(varDe(p, atual));
  const est = vid=>comEstoque ? ` (${estoqueVar(p, vid)} un.)` : '';
  return `<select id="${id}">${atual===null ? `<option value="__" selected disabled>Escolha…</option>` : ''}${vars.map(v=>`<option value="${v.id}"${v.id===atual?' selected':''}>${escapar(v.nome)}${est(v.id)}</option>`).join('')}
    <option value=""${atual===''?' selected':''}>Não definido${est('')}</option></select>`;
}
/* 2.32.0: "Registrar entrada (compra)" (ações rápidas, sino e Painel do Produto) abre a Nova compra em lote
   com o produto já no item 1 — dá para continuar acrescentando itens, como uma compra em lote normal. */
function abrirRegistroEntrada(id){ abrirCompra(id); }
function abrirRegistroSaida(id){
  produtoAtivo = id;
  document.getElementById('tituloRegSaida').textContent = prod(id).nome;
  document.getElementById('corpoRegSaida').innerHTML = blocoSaida(prod(id));
  abrir('modalRegSaida');
  ajustarCamposSaida();
  setTimeout(()=>{ const el=document.getElementById('sQtd'); if(el) el.focus(); }, 80);
}

/* =========================================================
   COMPRA EM LOTE (vários produtos numa só vez)
   ========================================================= */
let compraSeq = 0;
let compraEdit = null;   // 2.27.0: { loteId, hora } quando a janela está editando uma compra já feita
function compraModo(editar){
  document.getElementById('compraTitulo').textContent = editar ? 'Editar compra' : 'Nova compra em lote';
  document.getElementById('compraSalvarBtn').textContent = editar ? 'Salvar compra' : 'Registrar compra';
  document.getElementById('compraExcluir').style.display = editar ? '' : 'none';
  document.getElementById('compraAviso').hidden = !editar;
  document.getElementById('compraLinhas').oninput = compraResumo;
}
function abrirCompra(pid){
  compraEdit = null; compraModo(false);
  compraSeq = 0;
  atualizarListaFornecedores();
  const p = typeof pid==='string' ? prod(pid) : null;
  document.getElementById('compraFornecedor').value = p ? ultimoFornecedorDe(p) : '';
  document.getElementById('compraData').value = hoje();
  document.getElementById('compraLinhas').innerHTML = '';
  adicionarLinhaCompra();
  if(p) selecionarLinhaProduto(compraSeq-1, p.id);   // 2.32.0: atalho com o produto no item 1 (custo sugerido = último custo)
  compraResumo();
  abrir('modalCompra');
  if(p) setTimeout(()=>{ const q = document.getElementById('lc_qtd_'+(compraSeq-1)); if(q) q.focus(); }, 80);
}
/* ----- Editar compra (2.27.0): a compra (loteId) é a unidade, como a venda ----- */
function compraPartes(loteId){
  const out = [];
  estado.produtos.forEach(p=>p.movimentacoes.forEach(m=>{ if(m.loteId===loteId && ehCompra(m)) out.push({ p, m }); }));
  return out;
}
function pedirEdicaoCompra(loteId){
  if(!loteId || !acessoTotal()) return;
  if(!compraPartes(loteId).length) return;
  if(nivelAtual()==='gerente') abrirEditarCompra(loteId);
  else pedirSenha(()=>abrirEditarCompra(loteId), 'Editar uma compra. Digite a senha do gerente.', 'gerente');
}
function abrirEditarCompra(loteId){
  const partes = compraPartes(loteId); if(!partes.length) return;
  const m0 = partes[0].m;
  compraEdit = { loteId, hora:m0.hora||'' }; compraModo(true);
  compraSeq = 0;
  atualizarListaFornecedores();
  document.getElementById('compraFornecedor').value = (partes.find(x=>x.m.fornecedor)||{m:{}}).m.fornecedor || '';
  document.getElementById('compraData').value = m0.data;
  document.getElementById('compraLinhas').innerHTML = '';
  partes.forEach(({p, m})=>{
    adicionarLinhaCompra();
    const idx = compraSeq-1, el = document.querySelector(`#compraLinhas .linha-compra[data-idx="${idx}"]`);
    el.dataset.mid = m.id; el.dataset.pidOrig = p.id;
    selecionarLinhaProduto(idx, p.id);
    compraVarTela(idx, p, m.var && varDe(p, m.var) ? m.var : '');   // 2.38.0
    document.getElementById('lc_qtd_'+idx).value = m.qtd;
    const c = document.getElementById('lc_custo_'+idx); c.value = m.custoUnit ?? ''; delete c.dataset.sugerido;
  });
  compraResumo();
  abrir('modalCompra');
}
/* Resumo no fim da janela: "4 itens · 23 unidades · R$ 512,00" */
function compraResumo(){
  const el = document.getElementById('compraResumo'); if(!el) return;
  let n = 0, un = 0, tot = 0;
  document.querySelectorAll('#compraLinhas .linha-compra').forEach(l=>{
    const idx = l.dataset.idx; if(!val('lc_prod_'+idx)) return;
    const q = parseInt(val('lc_qtd_'+idx))||0, c = parseFloat(val('lc_custo_'+idx))||0;
    n++; un += q; tot += q*c;
    // 2.32.0 (no lugar da janela "Confirmar entrada"): custo diferente da última compra aparece embaixo do campo
    const pid = val('lc_prod_'+idx), pp = pid && pid!=='__novo__' ? prod(pid) : null, ult = pp ? ultimoCustoDe(pp) : null;
    const campo = document.getElementById('lc_custo_'+idx), box = campo && campo.closest('.campo, .mini-campo, div');
    let dica = l.querySelector('.lc-ult');
    const mostra = ult && val('lc_custo_'+idx).trim()!=='' && Math.abs(c-ult)>0.004;
    if(mostra && !dica && box){ dica = document.createElement('small'); dica.className = 'lc-ult'; box.appendChild(dica); }
    if(dica){ dica.hidden = !mostra; if(mostra) dica.textContent = `Última compra: ${fmtBRL(ult)} (${c>ult?'+':'−'}${fmtBRL(Math.abs(cent(c-ult)))})`; }
  });
  el.innerHTML = n ? `<b>${n} ${n===1?'item':'itens'}</b> · ${un} ${un===1?'unidade':'unidades'} · <b>${fmtBRL(cent(tot))}</b>` : '';
}
function excluirCompra(){
  const ce = compraEdit; if(!ce) return;
  const partes = compraPartes(ce.loteId); if(!partes.length) return;
  const negs = partes.filter(({p, m})=>estoqueDe(p) - m.qtd < 0).map(({p, m})=>`${p.nome} (${estoqueDe(p) - m.qtd} un.)`);
  const tot = cent(partes.reduce((s,x)=>s + x.m.qtd*(x.m.custoUnit||0), 0));
  pedirConfirmacao(`Excluir esta compra de ${fmtData(partes[0].m.data)} (${partes.length} ${partes.length===1?'item':'itens'}, ${brl(tot)})? As unidades saem do estoque.${negs.length ? ` O estoque ficaria negativo: ${negs.join(', ')}.` : ''}`, ()=>{
    const ids = new Set(partes.map(x=>x.m.id));
    estado.produtos.forEach(p=>{ if(p.movimentacoes.some(m=>ids.has(m.id))) p.movimentacoes = p.movimentacoes.filter(m=>!ids.has(m.id)); });
    registrarLog('exclusao', 'Compra excluída', `${fmtData(partes[0].m.data)} · ${partes.map(x=>x.m.qtd+'× '+x.p.nome).join(', ')}`, tot);
    compraEdit = null;
    salvar(); fechar('modalCompra'); render(); renderViewAtual(); if(aberto('modalMov')) renderMov();
    toast('Compra excluída.');
  }, 'Excluir compra', 'Excluir compra', 'Voltar');
}
function linhaCompraHTML(idx){
  const cats = estado.categorias.map(c=>`<option>${escapar(c)}</option>`).join('');
  // 2.24.0: sem o botão +; o produto novo usa o dropdown "Cadastrar novo produto" e tem o mesmo visual do modal Novo produto
  return `
   <div class="lc-produto">
     <div class="campo-busca lc-busca">${BUSCA_LUPA}
       <input type="search" enterkeyhint="search" id="lc_busca_${idx}" placeholder="Buscar por nome, marca, código ou cód. barras"
         oninput="filtrarLinhaBusca(${idx})" onfocus="if(!this.value.trim())filtrarLinhaBusca(${idx})"
         onblur="setTimeout(()=>{const r=document.getElementById('lc_resultados_${idx}');if(r)r.style.display='none'},150)"
         onkeydown="if(event.key==='Enter'){event.preventDefault();compraEnter(${idx});}" autocomplete="off">${BUSCA_X}
       <div id="lc_resultados_${idx}" class="lc-resultados" style="display:none"></div>
     </div>
     <button type="button" class="btn btn-claro cod-btn so-celular" title="Escanear código de barras" aria-label="Escanear código de barras" onclick="abrirScannerCompra(${idx})">
       <svg viewBox="0 0 24 24"><path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2"/><path d="M7 8v8M10 8v8M13 8v8M16 8v8"/></svg></button>
   </div>
   <input type="hidden" id="lc_prod_${idx}" value="">
   <div id="lc_selecionado_${idx}" class="lc-selecionado" style="display:none"></div>
   <div id="lc_var_${idx}" class="lc-var" hidden></div>
   <button type="button" class="lc-remover" title="Remover item" aria-label="Remover item" onclick="removerLinhaCompra(this)">×</button>
   <div id="lc_novo_${idx}" class="lc-novo" style="display:none">
     <div class="lc-novo-tit">Novo produto</div>
     <div class="campo">
       <label>Código de barras (opcional)</label>
       <div class="cod-campo">
         <input type="text" id="lc_cb_${idx}" placeholder="EAN/UPC — o leitor USB digita aqui" inputmode="numeric"
           onkeydown="if(event.key==='Enter'){event.preventDefault();document.getElementById('lc_nome_${idx}').focus();}"><button type="button" class="btn btn-claro cod-btn so-celular" onclick="abrirScanner('lc_cb_${idx}')" title="Ler o código com a câmera" aria-label="Ler o código com a câmera"><svg viewBox="0 0 24 24"><path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.5"/></svg></button><button type="button" class="btn btn-claro cod-btn" onclick="codigoLojaGerar('lc_cb_${idx}')" title="Gerar código da loja" aria-label="Gerar código da loja"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></button><button type="button" class="btn btn-claro cod-btn" onclick="etiquetaImprimir('lc_cb_${idx}', val('lc_nome_${idx}'))" title="Imprimir etiqueta" aria-label="Imprimir etiqueta"><svg viewBox="0 0 24 24"><path d="M7 9V3h10v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M7 14h10v7H7z"/></svg></button>
       </div>
     </div>
     <div class="campo"><label>Nome do produto</label><input type="text" id="lc_nome_${idx}" placeholder="Ex: Cabo USB-C 1m"></div>
     <div class="linha-campos">
       <div class="campo"><label>Marca</label><input type="text" id="lc_marca_${idx}" placeholder="Ex: Baseus"></div>
       <div class="campo"><label>Modelo (opcional)</label><input type="text" id="lc_modelo_${idx}" placeholder="Ex: CA-UC1M"></div>
     </div>
     <div class="campo"><label>Categoria</label><select id="lc_cat_${idx}">${cats}</select></div>
     <div class="linha-campos">
       <div class="campo"><label>Preço de venda (R$)</label><input type="number" id="lc_preco_${idx}" min="0" step="0.01" placeholder="0,00" inputmode="decimal"></div>
       <div class="campo"><label>Estoque mínimo</label><input type="number" id="lc_minimo_${idx}" min="0" value="0" inputmode="numeric"></div>
     </div>
   </div>
   <div class="linha-campos lc-qtd-custo">
     <div class="campo"><label>Quantidade</label><input type="number" id="lc_qtd_${idx}" min="1" placeholder="0" inputmode="numeric"></div>
     <div class="campo"><label>Custo unitário (R$)</label><input type="number" id="lc_custo_${idx}" min="0" step="0.01" placeholder="0,00" inputmode="decimal" oninput="delete this.dataset.sugerido"></div>
   </div>`;
}
/* Código de barras na compra em lote (câmera ou leitor USB) */
async function abrirScannerCompra(idx){
  compraScanIdx = idx;
  await abrirScanner('__compra');
}
function compraCodigoLido(idx, cod){
  if(!document.getElementById('lc_busca_'+idx)) return;   // linha removida enquanto a câmera estava aberta
  const p = estado.produtos.find(x=>x.codigoBarras && x.codigoBarras===cod);
  if(p && !p.arquivado){ selecionarLinhaProduto(idx, p.id); document.getElementById('lc_qtd_'+idx).focus(); toast('Produto encontrado: '+p.nome); return; }
  document.getElementById('lc_busca_'+idx).value = cod;
  filtrarLinhaBusca(idx);
  document.getElementById('lc_cb_'+idx).value = fmtCodBarras(cod);   // guardado: vira o código de barras se cadastrar um produto novo nesta linha
  toast(p ? `“${p.nome}” está arquivado. Desarquive para comprar.` : 'Código não cadastrado. Escolha o produto ou cadastre um novo.');
}
/* Enter no campo (é o que o leitor USB envia): código de barras ou SKU exato; senão, o único resultado */
function compraEnter(idx){
  const q = val('lc_busca_'+idx).trim();
  if(!q) return;
  const ql = q.toLowerCase();
  const exato = estado.produtos.find(p=>!p.arquivado && ((p.codigoBarras && p.codigoBarras===q) || (p.codigo && p.codigo.toLowerCase()===ql)));
  if(exato){ selecionarLinhaProduto(idx, exato.id); document.getElementById('lc_qtd_'+idx).focus(); return; }
  const itens = document.querySelectorAll(`#lc_resultados_${idx} [data-pid]`);
  if(itens.length===1){ selecionarLinhaProduto(idx, itens[0].dataset.pid); document.getElementById('lc_qtd_'+idx).focus(); return; }
  if(/^\d{8,14}$/.test(q)) compraCodigoLido(idx, q);
  else toast(itens.length ? 'Mais de um resultado — escolha na lista.' : 'Produto não encontrado.');
}
function removerLinhaCompra(btn){
  const linha = btn.closest('.linha-compra');
  pedirConfirmacao('Remover este item da compra?', ()=>{ linha.remove(); compraResumo(); }, 'Remover item');
}
function adicionarLinhaCompra(){
  const idx = compraSeq++;
  const div = document.createElement('div');
  div.className = 'linha-compra';
  div.dataset.idx = idx;
  div.innerHTML = linhaCompraHTML(idx);
  document.getElementById('compraLinhas').appendChild(div);
}
function filtrarLinhaBusca(idx){
  const q = document.getElementById('lc_busca_'+idx).value.toLowerCase().trim();
  const res = document.getElementById('lc_resultados_'+idx);
  // 2.27.0: tirando o produto, o custo que tinha sido só sugerido (último custo dele) também sai
  if(document.getElementById('lc_prod_'+idx).value){ const c = document.getElementById('lc_custo_'+idx); if(c && c.dataset.sugerido && c.value===c.dataset.sugerido){ c.value = ''; delete c.dataset.sugerido; } }
  document.getElementById('lc_prod_'+idx).value = '';
  document.getElementById('lc_selecionado_'+idx).style.display = 'none';
  document.getElementById('lc_novo_'+idx).style.display = 'none';
  compraVarTela(idx, null);   // 2.38.0
  if(!q && document.activeElement!==document.getElementById('lc_busca_'+idx)){ res.style.display='none'; return; }
  const match = buscar(estado.produtos.filter(p=>!p.arquivado), q, camposProduto).slice(0,8);
  const items = (q ? match : []).map(p=>`<div class="lc-res-item" data-pid="${p.id}" onmousedown="selecionarLinhaProduto(${idx},'${p.id}')">
    ${escapar(p.nome)}${p.marca?`<span class="lc-res-marca"> — ${escapar(p.marca)}</span>`:''}
    ${p.codigo?`<small>${escapar(p.codigo)}</small>`:''}
  </div>`).join('');
  const novoItem = `<div class="lc-res-item lc-res-novo" onmousedown="selecionarLinhaProduto(${idx},'__novo__')">+ Cadastrar novo produto</div>`;
  res.innerHTML = items + novoItem;
  res.style.display = 'block';
}
function selecionarLinhaProduto(idx, id){
  const res = document.getElementById('lc_resultados_'+idx);
  res.style.display = 'none';
  setTimeout(compraResumo, 0);
  document.getElementById('lc_prod_'+idx).value = id;
  const novoDiv = document.getElementById('lc_novo_'+idx);
  const selDiv  = document.getElementById('lc_selecionado_'+idx);
  if(id==='__novo__'){
    let q = document.getElementById('lc_busca_'+idx).value.trim();
    if(q==='Novo produto' || q.replace(/\s/g,'')===lerCodBarras('lc_cb_'+idx)) q = '';   // não usa o rótulo nem o código lido como nome
    document.getElementById('lc_busca_'+idx).value = 'Novo produto';
    // pré-preenche o nome com o que foi digitado
    const nomeEl = document.getElementById('lc_nome_'+idx);
    if(nomeEl && q) nomeEl.value = q;
    novoDiv.style.display = 'block';
    selDiv.style.display = 'none';
    compraVarTela(idx, null);
  } else {
    const p = prod(id);
    document.getElementById('lc_busca_'+idx).value = p.nome + (p.marca?' — '+p.marca:'');
    // sugere o último custo conhecido
    const ult = ultimoCustoDe(p);
    if(ult){ const custoEl=document.getElementById('lc_custo_'+idx); if(custoEl && !custoEl.value){ custoEl.value=ult; custoEl.dataset.sugerido = custoEl.value; } }
    novoDiv.style.display = 'none';
    selDiv.innerHTML = p.codigo ? `Modelo: ${escapar(p.codigo)}` : '';
    selDiv.style.display = p.codigo ? 'block' : 'none';
    compraVarTela(idx, p);
  }
}
/* 2.38.0: produto com variações na compra: a variação de cada linha (mesmo produto em várias linhas, uma por variação) */
function compraVarTela(idx, p, atual){
  const box = document.getElementById('lc_var_'+idx); if(!box) return;
  if(!p || !temVariacoes(p)){ box.hidden = true; box.innerHTML = ''; return; }
  const rot = varRotulo(p), ant = document.getElementById('lc_varsel_'+idx);
  const sel = atual!==undefined ? atual : ant ? ant.value : '';
  const vars = varsVisiveis(p).slice(); if(sel && !vars.some(v=>v.id===sel) && varDe(p, sel)) vars.push(varDe(p, sel));
  box.innerHTML = `<div class="campo"><label for="lc_varsel_${idx}">${escapar(rot)}</label>
      <select id="lc_varsel_${idx}"><option value="">Não definido (distribuir depois)</option>${vars.map(v=>`<option value="${v.id}"${v.id===sel?' selected':''}>${escapar(v.nome)}</option>`).join('')}</select></div>
    <button type="button" class="btn btn-claro btn-mini" onclick="compraOutraVar(${idx})">+ Outro ${escapar(rot.toLowerCase())}</button>`;
  box.hidden = false;
}
function compraOutraVar(idx){
  const pid = val('lc_prod_'+idx), p = prod(pid); if(!p) return;
  const atual = document.querySelector(`#compraLinhas .linha-compra[data-idx="${idx}"]`);
  adicionarLinhaCompra();
  const n = compraSeq-1, el = document.querySelector(`#compraLinhas .linha-compra[data-idx="${n}"]`);
  if(atual) atual.after(el);
  selecionarLinhaProduto(n, pid);
  const c = document.getElementById('lc_custo_'+n); c.value = val('lc_custo_'+idx); delete c.dataset.sugerido;
  const usadas = new Set([...document.querySelectorAll('#compraLinhas .linha-compra')].filter(l=>val('lc_prod_'+l.dataset.idx)===pid).map(l=>val('lc_varsel_'+l.dataset.idx)));
  const prox = varsAtivas(p).find(v=>!usadas.has(v.id));
  compraVarTela(n, p, prox ? prox.id : '');
  setTimeout(()=>{ const s2 = document.getElementById('lc_varsel_'+n); if(s2) s2.focus(); }, 30);
  compraResumo();
}
/* Erro numa linha da compra: diz o número do item, marca o campo em vermelho e põe o foco nele (2.27.0) */
function compraErro(campo, msg){
  toast(msg);
  const el = document.getElementById(campo); if(!el) return;
  el.classList.add('lc-erro'); el.focus();
  el.addEventListener('input', ()=>el.classList.remove('lc-erro'), { once:true });
}
function registrarCompraLote(){
  const data = document.getElementById('compraData').value || hoje();
  if(dataFutura(data)) return;
  const fornCompra = val('compraFornecedor').trim();
  const linhas = [...document.querySelectorAll('#compraLinhas .linha-compra')];
  const itens = [];
  for(let n=0; n<linhas.length; n++){
    const el = linhas[n], idx = el.dataset.idx, item = `Item ${n+1}`;
    const sel = val('lc_prod_'+idx);
    const qTxt = val('lc_qtd_'+idx).trim(), cTxt = val('lc_custo_'+idx).trim();
    if(!sel){
      if(qTxt || cTxt){ compraErro('lc_busca_'+idx, `${item}: escolha o produto ou tire a linha.`); return; }
      continue;   // linha totalmente vazia: ignora
    }
    const qtd = parseInt(qTxt);
    const custo = parseFloat(cTxt);
    if(!qtd || qtd<1){ compraErro('lc_qtd_'+idx, `${item}: informe a quantidade.`); return; }
    if(cTxt==='' || isNaN(custo) || custo<0){ compraErro('lc_custo_'+idx, `${item}: informe o custo.`); return; }
    const ref = { mid:el.dataset.mid || null, pidOrig:el.dataset.pidOrig || null };
    if(sel==='__novo__'){
      const nome = val('lc_nome_'+idx).trim();
      if(!nome){ compraErro('lc_nome_'+idx, `${item}: dê um nome ao novo produto.`); return; }
      const cbNovo = lerCodBarras('lc_cb_'+idx);
      if(cbNovo){
        const uso = codigoEmUso(cbNovo) || (itens.some(x=>x.novo && x.codigoBarras===cbNovo) ? 'outro item desta compra' : '');
        if(uso){ compraErro('lc_cb_'+idx, `${item}: o código de barras de “${nome}” já é de ${uso}.`); return; }
      }
      itens.push({ ...ref, novo:true, nome, marca:val('lc_marca_'+idx).trim(), codigo:val('lc_modelo_'+idx).trim(), codigoBarras:lerCodBarras('lc_cb_'+idx),
                   categoria:val('lc_cat_'+idx), minimo:Math.max(0,parseInt(val('lc_minimo_'+idx))||0),
                   preco:parseFloat(val('lc_preco_'+idx))||0, qtd, custo });
    } else {
      const pv = prod(sel), vSel = document.getElementById('lc_varsel_'+idx);
      itens.push({ ...ref, novo:false, id:sel, qtd, custo, ...(pv && temVariacoes(pv) && vSel && vSel.value ? { var:vSel.value } : {}) });   // 2.38.0
    }
  }
  if(itens.length===0){ toast('Adicione ao menos um item.'); return; }
  if(compraEdit){ salvarEdicaoCompra(data, fornCompra, itens); return; }

  const loteId = uid();   // todas as entradas desta compra ficam agrupadas no Histórico
  itens.forEach(it=>{
    const p = it.novo ? produtoDaCompra(it) : prod(it.id);
    const forn = fornCompra;
    p.movimentacoes.push({ id:uid(), tipo:'entrada', data, ...(data===hoje() ? { hora:horaAgora() } : {}), qtd:it.qtd, custoUnit:it.custo, loteId, ...(forn?{fornecedor:forn}:{}), ...(it.var ? { var:it.var } : {}) });
  });
  salvar(); fechar('modalCompra'); render();
  if(aberto('modalMov')) renderMov();   // 2.32.0: aberta pelo Painel do Produto: a lista de movimentações já mostra a compra
  registrarLog('estoque', 'Compra em lote', `${itens.length} item(ns)${fornCompra?' · '+fornCompra:''}${itens.some(x=>x.novo)?' · '+itens.filter(x=>x.novo).length+' produto(s) novo(s)':''}`, itens.reduce((t,x)=>t+x.qtd*x.custo,0));
  toast(`Compra registrada: ${itens.length} item(ns).`);
}
function produtoDaCompra(it){
  const p = { id:uid(), marca:it.marca, nome:it.nome, categoria:it.categoria,
              codigo:it.codigo||'', codigoBarras:it.codigoBarras||'', preco:it.preco, minimo:it.minimo||0, movimentacoes:[] };
  estado.produtos.push(p);
  return p;
}
/* Salvar a edição de uma compra: data e fornecedor valem para a compra inteira; itens mudam, entram ou saem.
   Se algum estoque ficar negativo (quantidade menor do que já foi vendido), avisa e pede confirmação. */
function salvarEdicaoCompra(data, forn, itens){
  const ce = compraEdit, partes = compraPartes(ce.loteId);
  const porMid = new Map(partes.map(x=>[x.m.id, x]));
  const delta = {};
  const soma = (pid, q)=>{ delta[pid] = (delta[pid]||0) + q; };
  const ficam = new Set(itens.filter(it=>it.mid).map(it=>it.mid));
  partes.forEach(({p, m})=>{ if(!ficam.has(m.id)) soma(p.id, -m.qtd); });
  itens.forEach(it=>{
    const o = it.mid && porMid.get(it.mid);
    if(o){ soma(o.p.id, -o.m.qtd); if(!it.novo) soma(it.id, it.qtd); }
    else if(!it.novo) soma(it.id, it.qtd);
  });
  const negs = Object.entries(delta).map(([pid, d])=>{ const p = prod(pid); return p && d<0 && estoqueDe(p)+d<0 ? `${p.nome} (${estoqueDe(p)+d} un.)` : null; }).filter(Boolean);
  const aplicar = ()=>{
    const hora = ce.hora || (data===hoje() ? horaAgora() : '');
    const base = m=>{ m.data = data; if(forn) m.fornecedor = forn; else delete m.fornecedor; };
    partes.forEach(({p, m})=>{ if(!ficam.has(m.id)) p.movimentacoes = p.movimentacoes.filter(x=>x.id!==m.id); });
    itens.forEach(it=>{
      const o = it.mid && porMid.get(it.mid);
      const p = it.novo ? produtoDaCompra(it) : prod(it.id);
      if(o && o.p.id===p.id){ o.m.qtd = it.qtd; o.m.custoUnit = it.custo; base(o.m); if(temVariacoes(p) || o.m.var) varAtribuir(o.m, it.var); return; }
      if(o) o.p.movimentacoes = o.p.movimentacoes.filter(x=>x.id!==o.m.id);   // trocou o produto da linha
      const m = { id:uid(), tipo:'entrada', data, ...(hora ? { hora } : {}), qtd:it.qtd, custoUnit:it.custo, loteId:ce.loteId, ...(it.var ? { var:it.var } : {}) };
      base(m); p.movimentacoes.push(m);
    });
    const tot = cent(itens.reduce((t,x)=>t+x.qtd*x.custo, 0));
    registrarLog('edicao', 'Compra editada', `${fmtData(data)} · ${itens.length} item(ns)${forn?' · '+forn:''}`, tot);
    compraEdit = null;
    salvar(); fechar('modalCompra'); render(); renderViewAtual(); if(aberto('modalMov')) renderMov();
    toast('Compra atualizada.');
  };
  if(negs.length) pedirConfirmacao(`Com essa mudança, o estoque ficaria negativo: ${negs.join(', ')}. Isso acontece quando a quantidade fica menor do que já foi vendido. Salvar mesmo assim?`, aplicar, 'Estoque negativo', 'Salvar mesmo assim', 'Voltar');
  else aplicar();
}

/* =========================================================
   PAINEL DO PRODUTO (toque simples na lista) — em abas
   Estoque · Registrar · Movimentações · Dados · Fornecedores
   ========================================================= */
let produtoAtivo = null;
let ppAba = 'estoque';
const PP_ABAS = [
  { id:'dados',        nome:'Dados' },   // 2.23.0 (abre em Estoque); 2.32.0: saiu a aba Registrar (botões em Movimentações)
  { id:'estoque',      nome:'Estoque' },
  { id:'movimentacoes',nome:'Movimentações' },
  { id:'fornecedores', nome:'Fornecedores' }
];
function abrirMov(id, aba){
  if(!acessoTotal()) return;   // o Painel do Produto mostra custos e permite editar: só Gerente e Administrador
  produtoAtivo = id;
  ppAba = aba || 'estoque';
  renderMov();
  abrir('modalMov');
}
function trocarAbaProduto(aba){
  if(aba===ppAba) return;
  const ir = ()=>{ ppAba = aba; renderMov(); };
  // 2.23.0: com algo digitado e não salvo (Dados ou Registrar), pergunta antes de trocar de aba
  if(modalAlterado('modalMov')) pedirConfirmacao('Há alterações nesta aba que ainda não foram salvas. Se trocar de aba agora, elas serão perdidas.', ir, 'Descartar alterações?', 'Descartar', 'Continuar editando');
  else ir();
}

/* Fornecedor de cada entrada: só o que foi informado na própria entrada.
   Entradas sem fornecedor ficam como "Não informado" (não herdam o fornecedor principal). */
function fornecedorDaEntrada(p, m){ return (m.fornecedor || '').trim(); }
/* Grupos por fornecedor; incluirSem = true acrescenta o grupo "Não informado" (sempre por último) */
function fornecedoresDe(p, incluirSem){
  const grupos = {}, sem = [];
  entradas(p).forEach(m=>{
    if(m.inicial || m.devolucao) return;   // inventário e devolução não são compras de fornecedor
    const f = fornecedorDaEntrada(p, m);
    if(!f){ sem.push(m); return; }
    (grupos[f] = grupos[f] || []).push(m);
  });
  const resumo = (nome, ents, naoInformado)=>{
    ents.sort((a,b)=>b.data.localeCompare(a.data));
    return { nome, ents, naoInformado, qtd:ents.reduce((s,m)=>s+m.qtd,0), total:ents.reduce((s,m)=>s+m.qtd*m.custoUnit,0) };
  };
  const lista = Object.entries(grupos).map(([nome, ents])=>resumo(nome, ents, false))
    .sort((a,b)=>b.ents[0].data.localeCompare(a.ents[0].data));
  if(incluirSem && sem.length) lista.push(resumo('Não informado', sem, true));
  return lista;
}
/* Todos os fornecedores já usados (para sugerir no campo, evitando nomes escritos de jeitos diferentes) */
function todosFornecedores(){
  const s = new Set();
  estado.produtos.forEach(p=>entradas(p).forEach(m=>{ if(m.fornecedor) s.add(m.fornecedor.trim()); }));
  return [...s].filter(Boolean).sort((a,b)=>a.localeCompare(b,'pt-BR'));
}
function atualizarListaFornecedores(){
  let dl = document.getElementById('listaFornecedores');
  if(!dl){ dl = document.createElement('datalist'); dl.id = 'listaFornecedores'; document.body.appendChild(dl); }
  dl.innerHTML = todosFornecedores().map(f=>`<option value="${escapar(f)}">`).join('');
}

function abasVisiveis(p){
  return PP_ABAS.filter(a=>{
    if(a.id==='fornecedores')  return fornecedoresDe(p).length>0;
    return true;
  });
}

function renderMov(){
  const p = prod(produtoAtivo);
  if(!p){ fechar('modalMov'); return; }
  const abas = abasVisiveis(p);
  if(!abas.some(a=>a.id===ppAba)) ppAba = 'estoque';
  document.getElementById('tituloMov').innerHTML = escapar(p.nome) +
    (p.arquivado ? ' <span class="badge-arquivado">Arquivado</span>' : '');
  atualizarListaFornecedores();
  const mdl = document.querySelector('#modalMov .modal'); if(mdl) mdl.classList.toggle('pp-largo', ppAba==='dados');   // 2.25.0: foto grande no PC

  const nav = `<div class="pp-abas" role="tablist">${abas.map(a=>
    `<button role="tab" class="pp-aba${a.id===ppAba?' ativa':''}" aria-selected="${a.id===ppAba}" onclick="trocarAbaProduto('${a.id}')">${a.nome}${
      a.id==='movimentacoes' ? ` <small>${p.movimentacoes.length}</small>` :
      a.id==='fornecedores'  ? ` <small>${fornecedoresDe(p).length}</small>` : ''}</button>`).join('')}</div>`;

  const corpo = {
    estoque: ppEstoque, movimentacoes: ppMovimentacoes,
    dados: ppDados, fornecedores: ppFornecedores
  }[ppAba](p);

  document.getElementById('corpoMov').innerHTML = nav + `<div class="pp-conteudo">${corpo}</div>`;

  const abaAtiva = document.querySelector('#corpoMov .pp-aba.ativa');
  if(abaAtiva) abaAtiva.scrollIntoView({block:'nearest', inline:'nearest'});   // no celular, mantém a aba ativa visível
  if(ppAba==='dados'){ document.getElementById('dpCategoria').value = p.categoria; varEditando = null; varSecRender('dp'); }
  if(ppAba==='movimentacoes'){
    document.querySelectorAll('#corpoMov .hx-linha[data-mid]').forEach(el=>{
      // 2.37.0: clique simples em tudo (o toque e segure ficou só nas Ações rápidas do Estoque); venda e compra: ver antes de editar
      if(el.dataset.venda) el.addEventListener('click', ()=>verVendaDoMov(el.dataset.pid, el.dataset.mid));
      else if(el.dataset.lote) el.addEventListener('click', ()=>verCompra(el.dataset.lote));
      else el.addEventListener('click', ()=>pedirEdicaoMov(el.dataset.pid, el.dataset.mid));
    });
  }
  limitarDatas(document.getElementById('modalMov'));
  if(aberto('modalMov')) modalFotografar('modalMov');   // 2.22.0: cada aba começa "sem alterações"
}

/* ----- Aba 1: Estoque ----- */
function ppEstoque(p){
  const cm = custoMedioDe(p);
  const lotes = custosLotes(p);
  const variacao = lotes && lotes.min!==lotes.max
    ? `${fmtBRL(lotes.min)} → ${fmtBRL(lotes.max)}` : (lotes ? fmtBRL(lotes.min) : '—');
  const ar = aReceberDe(p);
  const l = lucroDe(p);
  const cardLucro = l
    ? `<div class="caixa destaque"><span>Lucro estimado / un.</span>
         <b style="color:${l.unit>=0?'var(--verde)':'var(--vermelho)'}">${fmtBRL(l.unit)}</b>
         <div class="margem">margem ${l.margem.toFixed(1)}% · estoque ${fmtBRL(l.total)}</div></div>`
    : `<div class="caixa"><span>Lucro estimado</span>
         <b style="font-size:14px;font-family:var(--corpo);color:var(--texto-sec)">defina preço e custo</b></div>`;
  const comp = composicaoDetalhada(p);
  const compHtml = comp.length
    ? `<div class="cp-lista">${comp.map((g,gi)=>`
        <div class="cp-grupo">
          <div class="cp-cab">
            <span class="cp-preco">${fmtBRL(g.custo)}<small>/un</small></span>
            <span class="cp-qtd">${g.qtd} un.<small>${fmtBRL(g.qtd*g.custo)}</small></span>
          </div>
          ${g.lotes.map((l,li)=>`<div class="cp-lote">
            <span class="cp-data">${fmtData(l.data)}</span>
            <span class="cp-forn">${l.devolucao?'<i>Devolução</i>':l.inicial?'<i>Inventário</i>':l.fornecedor?escapar(l.fornecedor):'<i>Não informado</i>'}${gi===0 && li===0 && (comp.length>1 || g.lotes.length>1) ? ' <span class="cp-proximo" title="Lote mais antigo: é o próximo a sair nas vendas">sai primeiro</span>' : ''}</span>
            <span class="cp-resta">${l.resta===l.qtdCompra ? l.resta+' un.' : `${l.resta} <small>de ${l.qtdCompra}</small> un.`}</span>
          </div>`).join('')}
        </div>`).join('')}</div>`
    : '<p style="color:var(--texto-sec)">Sem unidades em estoque.</p>';
  return `
    <div class="resumo">
      <div class="caixa"><span>Estoque atual</span><b>${estoqueDe(p)} un.</b></div>
      <div class="caixa"><span>Unidades a receber</span><b>${ar} un.</b></div>
      <div class="caixa"><span>Preço de venda</span><b>${fmtBRL(p.preco||null)}</b></div>
      ${cardLucro}
    </div>
    ${ar>0?`<div class="acoes-painel so-gerente"><button class="btn btn-amarelo btn-mini" onclick="abrirReceber('${p.id}')">Receber (${ar} un.)</button></div>`:''}
    ${ppEstoqueVariacoes(p)}
    <div class="sub" style="margin-top:4px">Composição do estoque atual</div>
    <div class="resumo pp-custos">
      <div class="caixa"><span>Custo médio</span><b>${fmtBRL(cm)}</b></div>
      <div class="caixa"><span>Variação de custo entre lotes</span><b style="font-size:15px">${variacao}</b></div>
    </div>
    ${compHtml}`;
}

/* 2.38.0: estoque de cada variação (o total continua no card "Estoque atual") */
function ppEstoqueVariacoes(p){
  if(!temVariacoes(p)) return '';
  const nd = estoqueVar(p, '');
  return `<div class="sub" style="margin-top:4px">${escapar(plural(varRotulo(p)))}</div>
    <ul class="var-lista var-estoque">${varsVisiveis(p).map(v=>{ const e = estoqueVar(p, v.id); return `<li class="${e<=0?'zero':''}"><b>${escapar(v.nome)}</b><span>${e<=0 && e===0 ? 'Sem estoque' : e+' un.'}</span></li>`; }).join('')}
      ${nd ? `<li class="nd"><b>Não definido</b><span>${nd} un.</span></li>` : ''}</ul>
    ${estoqueDe(p)>0 ? `<div class="acoes-painel"><button class="btn ${nd>0?'btn-escuro':'btn-claro'} btn-mini" onclick="distAbrir('${p.id}')">${nd>0 ? 'Distribuir “Não definido”' : 'Corrigir as quantidades'}</button></div>` : ''}`;
}
/* ----- Aba 2: Registrar ----- */

/* ----- Aba 3: Movimentações (mesmo layout do histórico geral) ----- */
function ppMovimentacoes(p){
  const movs = [...p.movimentacoes].sort((a,b)=>b.data.localeCompare(a.data));
  const dias = [];
  movs.forEach(m=>{ const u = dias[dias.length-1]; if(u && u.data===m.data) u.itens.push(m); else dias.push({ data:m.data, itens:[m] }); });
  const sinal = v=> v>0 ? '+' : v<0 ? '−' : '';
  const sem = ['dom','seg','ter','qua','qui','sex','sáb'];
  // 2.32.0: a aba "Registrar" saiu — os registros começam aqui
  return `<div class="pp-mov-acoes"><button class="btn btn-amarelo" onclick="abrirRegistroEntrada('${p.id}')">+ Registrar entrada (compra)</button>
      <button class="btn btn-escuro" onclick="abrirRegistroSaida('${p.id}')" ${estoqueDe(p)>0 ? '' : 'disabled title="Sem estoque"'}>− Registrar saída (baixa)</button></div>
    ${movs.length ? `<p class="dica" style="margin:0 0 8px">Toque numa movimentação para ver ou editar.</p>` : '<div class="pm-vazia">Nenhuma movimentação ainda. Registre a primeira compra deste produto.</div>'}
    <div class="pp-movs">` + dias.map(d=>`
    <div class="hx-dia">
      <div class="hx-data"><span>${fmtData(d.data)} <small>${sem[dataDe(d.data).getDay()]}</small></span><i></i></div>
      ${d.itens.map(m=>{ const c = classeMov(m), v = valorMov(m);
        const extra = m.tipo==='entrada' ? fornecedorDaEntrada(p, m) : '';
        const compra = !m.vendaId && ehCompra(m) && m.loteId;
        return `<div class="hx-linha pp-linha" data-pid="${p.id}" data-mid="${m.id}"${m.vendaId?` data-venda="${m.vendaId}"`:''}${compra?` data-lote="${escapar(m.loteId)}"`:''} title="${m.vendaId ? 'Toque para ver a venda' : compra ? 'Toque para ver a compra' : 'Toque para editar'}">
          <div class="hx-mov">${tagMov(m)}${varNome(p, m.var)?`<small class="pp-var">${escapar(varNome(p, m.var))}</small>`:''}${extra?`<small class="pp-forn">${escapar(extra)}</small>`:''}</div>
          <div class="num">${m.qtd} un.</div>
          <div class="num hx-valor ${v?c:''}">${valorHtml(v, m.qtd)}</div>
        </div>`; }).join('')}
    </div>`).join('') + `</div>`;
}

/* ----- Aba 4: Dados (edição do produto dentro do painel) ----- */
function ppDados(p){
  const cats = estado.categorias.map(c=>`<option>${escapar(c)}</option>`).join('');
  return `<div class="dp-grade"><div class="dp-campos">
    <div class="campo"><label>Código de barras (opcional)</label>
      <div class="cod-campo"><input type="text" id="dpCodigoBarras" value="${escapar(fmtCodBarras(p.codigoBarras))}" placeholder="EAN/UPC — o leitor USB digita aqui" inputmode="numeric"><button type="button" class="btn btn-claro cod-btn so-celular" onclick="abrirScanner('dpCodigoBarras')" title="Ler o código com a câmera" aria-label="Ler o código com a câmera"><svg viewBox="0 0 24 24"><path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.5"/></svg></button><button type="button" class="btn btn-claro cod-btn" onclick="codigoLojaGerar('dpCodigoBarras')" title="Gerar código da loja" aria-label="Gerar código da loja"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></button><button type="button" class="btn btn-claro cod-btn" onclick="etiquetaImprimir('dpCodigoBarras', val('dpNome'))" title="Imprimir etiqueta" aria-label="Imprimir etiqueta"><svg viewBox="0 0 24 24"><path d="M7 9V3h10v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M7 14h10v7H7z"/></svg></button></div>
    </div>
    <div class="campo"><label>Nome do produto</label><input type="text" id="dpNome" value="${escapar(p.nome)}"></div>
    <div class="linha-campos">
      <div class="campo"><label>Marca</label><input type="text" id="dpMarca" value="${escapar(p.marca||'')}"></div>
      <div class="campo"><label>Modelo (opcional)</label><input type="text" id="dpCodigo" value="${escapar(p.codigo||'')}" placeholder="Código do modelo"></div>
    </div>
    <div class="campo"><label>Categoria</label><select id="dpCategoria" onchange="varSecRender('dp')">${cats}</select></div>
    <div class="var-sec" id="dpVarSec"></div>
    <div class="linha-campos">
      <div class="campo"><label>Preço de venda (R$)</label><input type="number" id="dpPreco" min="0" step="0.01" value="${p.preco||''}" placeholder="0,00">
</div>
      <div class="campo"><label>Estoque mínimo</label><input type="number" id="dpMinimo" min="0" value="${p.minimo||0}">
        <div class="dica">Abaixo disso, mostra aviso de estoque baixo.</div></div>
    </div>
    </div>
    <div class="dp-foto-col">
      <div class="dp-foto so-pc${p.foto?'':' vazia'}" id="dpFotoPrevia">${p.foto ? `<img src="${escapar(p.foto)}" alt="" onerror="dpFotoErro()">` : ''}<span>Sem foto</span></div>
      <div class="campo"><label>Link da foto do produto (opcional)</label>
        <input type="url" id="dpFoto" value="${escapar(p.foto||'')}" placeholder="https://… — aparece no visor do PDV" autocapitalize="off" spellcheck="false" oninput="dpFotoPrevia()"></div>
    </div>
    </div>
    <div class="rodape-modal pp-rodape">
      <button class="btn btn-vermelho" onclick="excluirProdutoId('${p.id}')">Excluir</button>
      <button class="btn btn-claro" style="margin-right:auto" onclick="arquivarProduto('${p.id}', ${!p.arquivado})">${p.arquivado?'Desarquivar':'Arquivar'}</button>
      <button class="btn btn-amarelo" onclick="salvarDadosPainel()">Salvar alterações</button>
    </div>`;
}
/* 2.25.0: prévia grande da foto no PC, acompanhando o link digitado */
function dpFotoPrevia(){
  const el = document.getElementById('dpFotoPrevia'); if(!el) return;
  const u = val('dpFoto').trim();
  el.classList.toggle('vazia', !u); el.classList.remove('erro');
  el.innerHTML = (u ? `<img src="${escapar(u)}" alt="" onerror="dpFotoErro()">` : '') + '<span>Sem foto</span>';
}
function dpFotoErro(){ const el = document.getElementById('dpFotoPrevia'); if(!el) return; el.querySelector('img')?.remove(); el.classList.add('vazia','erro'); el.querySelector('span').textContent = 'Não foi possível abrir a imagem deste link'; }
function salvarDadosPainel(){
  const p = prod(produtoAtivo);
  const nome = val('dpNome').trim();
  if(!nome){ toast('Dê um nome ao produto.'); return; }
  const precoVal = parseFloat(val('dpPreco'));
  const dados = {
    marca: val('dpMarca').trim(), nome, categoria: val('dpCategoria'),
    codigo: val('dpCodigo').trim(), codigoBarras: lerCodBarras('dpCodigoBarras'),
    preco: isNaN(precoVal) ? 0 : precoVal,
    minimo: parseInt(val('dpMinimo'))||0
  };
  if(varBloqueiaCategoria(p, dados.categoria)) return;   // 2.38.0
  const foto = val('dpFoto').trim();
  if(foto && !/^https?:\/\//i.test(foto)){ toast('O link da foto precisa começar com http:// ou https://'); return; }
  { const uso = dados.codigoBarras && codigoEmUso(dados.codigoBarras, { pid:p.id }); if(uso){ toast(`Este código de barras já é de ${uso}.`); return; } }
  const aplicar = ()=>{
    registrarLog('cadastro', 'Produto editado', dados.nome + (Math.abs((dados.preco||0)-(p.preco||0)) > 0.001 ? ` · preço ${brl(p.preco)} → ${brl(dados.preco)}` : ''));
    Object.assign(p, dados); if(foto) p.foto = foto; else delete p.foto; salvar(); fechar('modalMov'); render(); renderViewAtual(); toast('Produto salvo.'); };   // 2.22.0: salvar fecha o painel
  if(Math.abs((dados.preco||0)-(p.preco||0)) > 0.001)
    senhaSeNaoGerente(aplicar, 'O preço de venda foi alterado. Digite a senha do gerente ou do administrador para confirmar a mudança.');
  else aplicar();
}

/* ----- Aba 5: Fornecedores ----- */
function ppFornecedores(p){
  return fornecedoresDe(p, true).map(f=>`
    <div class="pp-forn-bloco${f.naoInformado?' nao-informado':''}">
      <div class="pp-forn-cab">
        <div><b>${escapar(f.nome)}</b>
          <small>${f.ents.length} entrada(s) · ${f.qtd} un. · última em ${fmtData(f.ents[0].data)}</small></div>
        <div class="pp-forn-total">${fmtBRL(f.total)}<small>total comprado</small></div>
      </div>
      ${f.ents.map(m=>`<div class="pp-forn-ent">
        <span>${fmtData(m.data)}</span><span>${m.qtd} un.</span><span>${fmtBRL(m.custoUnit)}/un</span>
      </div>`).join('')}
    </div>`).join('') +
    (fornecedoresDe(p, true).some(f=>f.naoInformado)
      ? '<p class="dica">Para informar o fornecedor de uma entrada antiga, edite a movimentação na aba Movimentações (toque e segure).</p>' : '');
}

function ajustarCamposSaida(){
  const sel = document.getElementById('sMotivo');
  if(!sel) return;
  const m = sel.value;
  document.getElementById('campoPrecoSaida').style.display   = (m==='Venda') ? 'block' : 'none';
  document.getElementById('campoPagSaida').style.display     = (m==='Venda') ? 'block' : 'none';
  const inc = m==='Incorporado à loja';
  document.getElementById('campoMotivoOutros').style.display = (m==='Outros' || inc) ? 'block' : 'none';
  document.getElementById('sMotivoTextoRot').textContent = inc ? 'Para que vai ser usado (opcional)' : 'Descreva o motivo';
  document.getElementById('sMotivoTexto').placeholder = inc ? 'Ex: caixa para guardar os cabos do balcão' : 'Ex: brinde, uso interno...';
  document.getElementById('sIncorpDica').style.display = inc ? 'block' : 'none';
}

function aposMovimento(){
  if(aberto('modalRegSaida'))   fechar('modalRegSaida');
  if(aberto('modalMov'))        renderMov();
  render();
}

function registrarSaida(){
  const p = prod(produtoAtivo);
  const qtd = parseInt(document.getElementById('sQtd').value);
  const data = document.getElementById('sData').value;
  if(dataFutura(data)) return;
  const motivo = document.getElementById('sMotivo').value;
  if(!qtd||qtd<1){ toast('Informe a quantidade.'); return; }
  if(qtd>estoqueDe(p)){ toast('Não há estoque suficiente para essa baixa.'); return; }
  let vid;   // 2.38.0
  if(temVariacoes(p)){
    vid = val('sVar');
    if(vid==='__' || vid==null){ toast(`Escolha o ${varRotulo(p).toLowerCase()}.`); return; }
    if(qtd>estoqueVar(p, vid)){ toast(`Não há estoque suficiente de ${nomeVar(p, vid) || p.nome+' · Não definido'}.`); return; }
  }

  const mov = { id:uid(), tipo:'saida', data, ...(data===hoje() ? { hora:horaAgora() } : {}), qtd, motivo, ...(motivo==='Venda' ? { vendaId:uid() } : {}), ...(vid ? { var:vid } : {}) };   // 2.27.0: venda de 1 item

  if(motivo==='Venda'){
    const base = p.preco||0;
    const precoVenda = parseFloat(document.getElementById('sPreco').value);
    if(isNaN(precoVenda)||precoVenda<0){ toast('Informe o preço de venda.'); return; }
    mov.precoVenda = precoVenda;
    { const pgL = lerCampoPagamento('sPag'); if(!pgL) return; if(pgL.pagamento) mov.pagamento = pgL.pagamento; if(pgL.pagamentoOutro) mov.pagamentoOutro = pgL.pagamentoOutro; }
    // preço da promoção que vale na data da baixa: não pede senha e entra nas Métricas da promoção
    const pr = promoDoProduto(p, data);
    if(pr && Math.abs(precoVenda-cent(base-pr.descUnit))<0.001){
      Object.assign(mov, { precoCheio:base, desconto:cent(pr.descUnit*qtd), promocaoId:pr.promo.id, promocaoTitulo:pr.promo.titulo, descPromo:cent(pr.descUnit*qtd) });
    } else if(base>0 && Math.abs(precoVenda-base)>0.001){
      pedirSenha(()=>efetivarSaida(p, mov),
        'O preço de venda foi alterado em relação ao preço base. Digite a senha do gerente ou do administrador para confirmar a baixa.');
      return;
    }
  } else if(motivo==='Outros'){
    const txt = document.getElementById('sMotivoTexto').value.trim();
    if(!txt){ toast('Descreva o motivo.'); return; }
    mov.motivoTexto = txt;
  } else if(motivo==='Incorporado à loja'){
    const txt = document.getElementById('sMotivoTexto').value.trim();
    if(txt) mov.obs = txt.slice(0,200);   // "para que vai ser usado" fica como observação da movimentação
  }
  efetivarSaida(p, mov);
}
function efetivarSaida(p, mov){
  const antesEst = estoquesAntes([p.id]);
  p.movimentacoes.push(mov);
  if(mov.motivo==='Venda') registrarLog('venda', 'Venda (Registrar saída)', `${mov.qtd>1 ? mov.qtd+'× ' : ''}${nomeVar(p, mov.var)}${mov.pagamento?' · '+textoPagamentos(mov):''}`, mov.qtd*(mov.precoVenda||0), mov.vendaId);
  else registrarLog('estoque', 'Saída: ' + rotuloMov(mov), `${nomeVar(p, mov.var)} · ${mov.qtd} un.`);
  salvar(); aposMovimento();
  if(mov.motivo==='Incorporado à loja'){ const d = (estado.despesas||[]).find(x=>x.id==='inc-'+mov.id); toast(`Incorporado à loja. Despesa de ${brl(d ? d.valor : 0)} lançada em Finanças.`); }
  else toast('Baixa registrada.');
  if(mov.motivo==='Venda') notificarVenda({ total:mov.qtd*(mov.precoVenda||0), unidades:mov.qtd, produtos:1, pagamento:mov.pagamento, nomes:[nomeVar(p, mov.var)], data:mov.data, vendaId:mov.vendaId });
  avisarEstoqueBaixo(antesEst);
}

/* =========================================================
   SENHA DO GERENTE (genérica)
   ========================================================= */
let acaoSenha = null;
/* nivel: 'admin' (padrão) aceita a senha do administrador ou a do gerente; 'gerente' aceita só a do gerente */
let acaoSenhaNivel = 'admin';
function pedirSenha(callback, mensagem, nivel){
  acaoSenha = callback; acaoSenhaNivel = nivel==='gerente' ? 'gerente' : 'admin';
  document.getElementById('senhaTexto').textContent = mensagem || 'Digite a senha do gerente ou do administrador para confirmar.';
  document.getElementById('senhaInput').placeholder = acaoSenhaNivel==='gerente' ? 'Senha do gerente' : 'Senha do gerente ou do administrador';
  document.getElementById('senhaInput').value = '';
  abrir('modalSenha');
  setTimeout(()=>document.getElementById('senhaInput').focus(), 50);
}
function cancelarSenha(){ acaoSenha = null; fechar('modalSenha'); }
let senhaConferindo = false;
async function confirmarSenha(){
  if(senhaConferindo) return;
  senhaConferindo = true;
  let ok = false;
  try{ ok = await senhaConfere(document.getElementById('senhaInput').value, acaoSenhaNivel); }
  finally{ senhaConferindo = false; }
  if(!ok){
    registrarLog('seguranca', 'Senha errada', `${acaoSenhaNivel==='gerente' ? 'Pedia a senha do gerente' : 'Pedia a senha do gerente ou do administrador'} · modo ${NIVEIS[nivelAtual()]} · “${(document.getElementById('senhaTexto').textContent||'').slice(0,120)}”`);
    toast('Senha incorreta.'); return;
  }
  fechar('modalSenha');
  const cb = acaoSenha; acaoSenha = null;
  if(cb) cb();
}
/* Gerente no aparelho: editar preço e movimentações não pede senha (2.14.0). Caixa: pede. */
function senhaSeNaoGerente(cb, mensagem){ if(acessoTotal()) cb(); else pedirSenha(cb, mensagem); }

/* ----- Resumo lento da senha (PBKDF2-SHA256, Web Crypto) ----- */
const b64De = u8 => btoa(String.fromCharCode(...u8));
const deB64 = t => Uint8Array.from(atob(t), c=>c.charCodeAt(0));
async function resumoSenha(senha, salB64, iter){
  const sal = salB64 ? deB64(salB64) : crypto.getRandomValues(new Uint8Array(16));
  const it = iter || 150000;
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(String(senha)), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name:'PBKDF2', hash:'SHA-256', salt:sal, iterations:it }, k, 256));
  return { s:b64De(sal), h:b64De(bits), i:it };
}
function senhaReferencia(){ const c = estado.config || {}; return c.senhaGerenteHash && c.senhaGerenteHash.h ? c.senhaGerenteHash : SENHA_PADRAO_HASH; }
function senhaAdminReferencia(){ const c = estado.config || {}; return c.senhaAdminHash && c.senhaAdminHash.h ? c.senhaAdminHash : null; }   // 2.15.0
function senhaEhPadrao(){ return senhaReferencia()===SENHA_PADRAO_HASH; }
async function senhaBate(senha, ref){
  if(!senha || !ref) return false;
  const r = await resumoSenha(senha, ref.s, ref.i);
  let dif = r.h.length ^ ref.h.length;
  for(let i=0;i<Math.min(r.h.length, ref.h.length);i++) dif |= r.h.charCodeAt(i) ^ ref.h.charCodeAt(i);
  return dif===0;
}
/* nivel 'gerente': só a senha do gerente. 'admin' (padrão): a do gerente ou a do administrador */
async function senhaConfere(senha, nivel){
  if(!senha) return false;
  try{
    if(await senhaBate(senha, senhaReferencia())) return true;
    return nivel!=='gerente' && await senhaBate(senha, senhaAdminReferencia());
  }catch(e){ toast('Este navegador não conseguiu conferir a senha.'); return false; }
}
/* Senha antiga em texto (até a 2.13.0): vira resumo e o texto é apagado */
let migrandoSenha = false;
async function migrarSenhaGerente(){
  const c = estado.config || {};
  if(migrandoSenha || !('senhaGerente' in c)) return;
  if(c.senhaGerenteHash && c.senhaGerenteHash.h){ delete c.senhaGerente; if(!sandbox.ativo) salvar(); return; }
  migrandoSenha = true;
  try{
    const texto = c.senhaGerente;
    if(texto){ const r = await resumoSenha(texto); if(estado.config.senhaGerente===texto) estado.config.senhaGerenteHash = r; }
    delete estado.config.senhaGerente;
    if(!sandbox.ativo) salvar();
  }catch(e){} finally{ migrandoSenha = false; }
}

/* ===== Confirmação genérica ===== */
let acaoConfirma = null;
function pedirConfirmacao(mensagem, callback, titulo, rotuloSim, rotuloNao){
  acaoConfirma = callback;
  document.getElementById('confirmaTitulo').textContent = titulo || 'Confirmar';
  document.getElementById('confirmaTexto').textContent = mensagem;
  document.getElementById('confirmaSim').textContent = rotuloSim || 'Confirmar';
  document.getElementById('confirmaNao').textContent = rotuloNao || 'Cancelar';
  abrir('modalConfirma');
}
function cancelarConfirma(){ acaoConfirma = null; fechar('modalConfirma'); }
function confirmarConfirma(){
  fechar('modalConfirma');
  const cb = acaoConfirma; acaoConfirma = null;
  if(cb) cb();
}

/* =========================================================
   HISTÓRICO GERAL (filtros + ordenação)
   ========================================================= */
let histPor = 'data', histDir = 'desc';

/* ----- Cores e rótulos das movimentações (ponto de vista do caixa) -----
   Venda / recebido = dinheiro entra (verde) · Aquisição = dinheiro sai (vermelho)
   A receber pendente = âmbar · Perda, devolução, ajuste, outros = neutro */
/* Venda com forma "A receber" (inteira ou numa das partes): selo amarelo "Pendente" (2.23.0).
   Volta a "Venda" quando o gerente troca a forma de pagamento na edição da venda. */
function pagPendente(m){ return !!m && (m.pagamento==='areceber' || (m.pagamento==='varios' && (m.pagamentos||[]).some(x=>x.id==='areceber'))); }
/* 2.26.0: pendente "em aberto" = forma "A receber" e o Gerente ainda não deu baixa pelo sino */
function pendAberto(m){ return pagPendente(m) && !(m.vendaId && recebimentoDaVenda(m.vendaId)); }
function classeMov(m){
  if(m.tipo==='receb') return 'receb';   // linha "Recebido" (fiado pago): selo azul (2.27.0)
  if((m.tipo==='avulsa' || (m.tipo==='saida' && m.motivo==='Venda')) && pendAberto(m)) return 'pend';
  if(m.tipo==='avulsa') return 'pos';   // receita avulsa: dinheiro entra
  if(m.tipo==='entrada') return m.devolucao ? 'dev' : m.inicial ? 'ini' : 'neg';
  if(m.motivo==='Venda') return 'pos';
  if(m.motivo==='A receber') return m.recebido ? 'pos' : 'pend';
  return 'neu';
}
function rotuloMov(m){
  if(m.tipo==='receb') return 'Recebido';
  if((m.tipo==='avulsa' || (m.tipo==='saida' && m.motivo==='Venda')) && pendAberto(m)) return 'Pendente';
  if(m.tipo==='avulsa') return 'Venda';   // a categoria (Serviço / Produto avulso) já mostra que é avulsa
  if(m.tipo==='entrada') return m.devolucao ? 'Devolução' : m.inicial ? 'Inventário' : 'Aquisição';
  if(m.motivo==='Outros' && m.motivoTexto) return m.motivoTexto;
  if(m.motivo==='A receber') return m.recebido ? 'Venda' : 'Pendente';   // registros antigos
  return m.motivo || 'Saída';
}
/* Valor total da movimentação com sinal do caixa (null = sem valor financeiro).
   Inventário: mostra o valor em estoque (sem sinal), mas foraCaixa = true → não entra no saldo do dia. */
function valorMov(m){
  if(m.tipo==='receb') return { unit:null, total:m.valor };
  if(m.tipo==='avulsa') return { unit:m.valor/(m.qtd||1), total:m.valor };
  if(m.tipo==='entrada' && m.inicial) return { unit:m.custoUnit, total:m.qtd*m.custoUnit, foraCaixa:true };
  if(m.tipo==='entrada' && m.devolucao) return { unit:m.credito!=null ? m.credito : (m.valorCredito||0)/(m.qtd||1), total:-(m.valorCredito||0) };   // crédito/troco dado ao cliente
  if(m.tipo==='entrada') return { unit:m.custoUnit, total:-(m.qtd*m.custoUnit) };
  if(m.motivo==='Venda' || (m.motivo==='A receber' && m.recebido)) return { unit:m.precoVenda, total:m.qtd*(m.precoVenda||0) };
  return null;
}
/* Selo do tipo da movimentação */
function tagMov(m){
  const r = rotuloMov(m), c = classeMov(m);
  const curto = r;   // "Inventário" já cabe no celular
  const pag = ehVendaMov(m) && m.pagamento ? `<small class="hx-pag" title="Forma de pagamento: ${escapar(textoPagamentos(m) + trocoSufixo(m))}">${escapar(m.pagamento==='outros' && m.pagamentoOutro ? m.pagamentoOutro : nomePagamento(m.pagamento, true))}</small>` : '';
  return (curto===r ? `<span class="hx-tag ${c}" title="${escapar(r)}">${escapar(r)}</span>`
    : `<span class="hx-tag ${c}" title="${escapar(r)}"><span class="rot-l">${escapar(r)}</span><span class="rot-c">${escapar(curto)}</span></span>`) + pag;
}
/* Célula de valor (Histórico e Painel do Produto) */
function valorHtml(v, qtd){
  if(!v) return '<span class="hx-sem">—</span>';
  const unit = qtd===1 || v.unit==null ? '' : `<small>${fmtBRL(v.unit)}/un</small>`;   // 1 unidade: o unitário seria igual ao total
  if(v.foraCaixa) return `<b>${fmtBRL(v.total)}</b>${unit}<span class="hx-fora">fora do saldo</span>`;
  const s = v.total>0 ? '+' : v.total<0 ? '−' : '';
  return `<b>${s}${fmtBRL(Math.abs(v.total))}</b>${unit}`;
}
function tipoFiltroMov(m){
  if(m.tipo==='receb') return 'recebido';
  if(m.tipo==='avulsa') return pendAberto(m) ? 'pendente' : 'venda';
  if(m.tipo==='entrada') return m.devolucao ? 'devolucao' : m.inicial ? 'inicial' : 'aquisicao';
  if(m.motivo==='Venda') return pendAberto(m) ? 'pendente' : 'venda';
  if(m.motivo==='A receber') return m.recebido ? 'venda' : 'pendente';   // registros antigos "A receber"
  return 'outras';
}
/* Tipos em que a movimentação entra no filtro: venda pendente também é venda */
function tiposFiltroMov(m){
  const t = tipoFiltroMov(m);
  return (t==='pendente' && m.motivo!=='A receber') ? ['pendente','venda'] : t==='recebido' ? ['recebido','venda'] : [t];
}

/* ----- 2.24.0: filtros com caixinhas (Tipo, Categoria, Pagamento) ----- */
const hxMulti = { tipo:new Set(), cat:new Set(), pag:new Set() };
const HX_MULTI_ROTULO = { tipo:'Tipo', cat:'Categoria', pag:'Pagamento' };
const HX_MULTI_BTN = { tipo:'hxTipoBtn', cat:'hxCatBtn', pag:'hxPagBtn' };
function hxMultiOpcoes(campo){
  const caixa = nivelAtual()==='caixa';
  if(campo==='tipo') return [
    ['venda','Venda'], ['pendente','Pendente'], ['recebido','Recebido'], ...(caixa ? [] : [['aquisicao','Aquisição'], ['inicial','Inventário']]),
    ['devolucao','Devolução'], ['outras','Outras saídas'], ['avulso','Produto avulso'] ];
  if(campo==='cat'){
    const extras = [rotuloTipoAvulsa('servico'), rotuloTipoAvulsa('produto')].filter(c=>!estado.categorias.includes(c));   // 2.25.0: + Produto avulso
    return [...estado.categorias, ...extras].map(c=>[c,c]);
  }
  return [['especie','Espécie'],['pix','Pix'],['debito','Cartão de débito'],['credito','Cartão de crédito'],['areceber','A receber'],['outros','Outros'],['-','Não informada']];
}
function hxMultiAbrir(campo, ev){
  hxMultiRender(campo);
  alternarPop('hxPop_'+campo, ev);
}
function hxMultiRender(campo){
  const el = document.getElementById('hxPop_'+campo); if(!el) return;
  const sel = hxMulti[campo];
  el.innerHTML = `<div class="hx-multi-lista">${hxMultiOpcoes(campo).map(([v,r])=>`
      <label class="hx-multi-op"><input type="checkbox" value="${escapar(v)}" ${sel.has(v)?'checked':''} onchange="hxMultiMarcar('${campo}',this)"><span>${escapar(r)}</span></label>`).join('')}</div>
    <button type="button" class="btn btn-claro btn-mini" onclick="hxMultiLimpar('${campo}')" ${sel.size?'':'disabled'}>Limpar</button>`;
}
function hxMultiMarcar(campo, cb){
  if(cb.checked) hxMulti[campo].add(cb.value); else hxMulti[campo].delete(cb.value);
  const b = document.querySelector('#hxPop_'+campo+' .btn-mini'); if(b) b.disabled = !hxMulti[campo].size;
  renderHistorico();
}
function hxMultiLimpar(campo){ hxMulti[campo].clear(); hxMultiRender(campo); renderHistorico(); }
function hxMultiRotulos(){
  Object.keys(hxMulti).forEach(c=>{
    const b = document.getElementById(HX_MULTI_BTN[c]); if(!b) return;
    const n = hxMulti[c].size;
    b.textContent = HX_MULTI_ROTULO[c] + (n ? ` (${n})` : '');
    b.classList.toggle('ativo', n>0);
  });
}

/* ----- Período (navegação estilo "‹ Novembro 2026 ›") ----- */
const MESES = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
/* Um "período" é { tipo, ref } ou { tipo:'custom', de, ate }.
   tipo: dia | semana | mes | ano | tudo | custom. Usado pelo Histórico e pelas Métricas. */
let hxPeriodo = { tipo:'mes', ref:hoje() };
function isoDe(d){ return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'); }
function dataDe(iso){ const [a,m,d]=iso.split('-').map(Number); return new Date(a,m-1,d); }
function intervaloDe(P){
  if(P.tipo==='tudo') return { de:'', ate:'' };
  if(P.tipo==='custom') return { de:P.de, ate:P.ate };
  const r = dataDe(P.ref);
  if(P.tipo==='dia') return { de:isoDe(r), ate:isoDe(r) };
  if(P.tipo==='semana'){   // semana de domingo a sábado
    const ini = new Date(r); ini.setDate(r.getDate()-r.getDay());
    const fim = new Date(ini); fim.setDate(ini.getDate()+6);
    return { de:isoDe(ini), ate:isoDe(fim) };
  }
  if(P.tipo==='ano') return { de:`${r.getFullYear()}-01-01`, ate:`${r.getFullYear()}-12-31` };
  const ini = new Date(r.getFullYear(), r.getMonth(), 1), fim = new Date(r.getFullYear(), r.getMonth()+1, 0);
  return { de:isoDe(ini), ate:isoDe(fim) };
}
/* "Nenhuma venda hoje." / "esta semana" / "este mês" / "registrada ainda" / "em 20/11/2026" */
function textoSemVendas(P){
  const r = rotuloDe(P), especiais = { 'Hoje':'hoje', 'Esta semana':'esta semana', 'Este mês':'este mês', 'Este ano':'este ano', 'Todo o período':'registrada ainda' };
  return `Nenhuma venda ${especiais[r] || 'em ' + r}.`;
}
function rotuloDe(P){
  const h = hoje();
  if(P.tipo==='tudo') return 'Todo o período';
  if(P.tipo==='custom') return `${fmtData(P.de)} – ${fmtData(P.ate)}`;
  const { de, ate } = intervaloDe(P);
  if(P.tipo==='dia') return de===h ? 'Hoje' : fmtData(de);
  if(P.tipo==='semana') return (h>=de && h<=ate) ? 'Esta semana' : `${fmtData(de).slice(0,5)} – ${fmtData(ate).slice(0,5)}`;
  const r = dataDe(P.ref);
  if(P.tipo==='ano') return String(r.getFullYear());
  return `${MESES[r.getMonth()]} ${r.getFullYear()}`;
}
function passoDe(P, dir){
  if(P.tipo==='tudo') return;
  if(P.tipo==='custom'){   // anda pelo tamanho do intervalo escolhido
    const dias = Math.round((dataDe(P.ate)-dataDe(P.de))/86400000)+1;
    const de = dataDe(P.de), ate = dataDe(P.ate);
    de.setDate(de.getDate()+dir*dias); ate.setDate(ate.getDate()+dir*dias);
    P.de = isoDe(de); P.ate = isoDe(ate);
  } else {
    const r = dataDe(P.ref);
    if(P.tipo==='dia') r.setDate(r.getDate()+dir);
    else if(P.tipo==='semana') r.setDate(r.getDate()+7*dir);
    else if(P.tipo==='ano') { r.setDate(1); r.setMonth(0); r.setFullYear(r.getFullYear()+dir); }
    else { r.setDate(1); r.setMonth(r.getMonth()+dir); }
    P.ref = isoDe(r);
  }
}
/* Histórico */
function intervaloPeriodo(){ return intervaloDe(hxPeriodo); }
function rotuloPeriodo(){ return rotuloDe(hxPeriodo); }
function periodoPasso(dir){ passoDe(hxPeriodo, dir); renderHistorico(); }
function definirPeriodo(tipo){ hxPeriodo = { tipo, ref:hoje() }; fecharPops(); renderHistorico(); }

/* Escolher período (modal compartilhado): alvo 'hx' = Histórico, 'ds' = Métricas */
let periodoAlvo = 'hx';
function abrirPeriodoPersonalizado(alvo){
  periodoAlvo = alvo || 'hx';
  fecharPops();
  const { de, ate } = intervaloDe(periodoAlvo==='ds' ? dsPeriodo : hxPeriodo);
  document.getElementById('perDe').value = de || hoje().slice(0,8)+'01';
  document.getElementById('perAte').value = ate || hoje();
  abrir('modalPeriodo');
}
function aplicarPeriodoPersonalizado(){
  let de = val('perDe'), ate = val('perAte');
  if(!de || !ate){ toast('Informe as duas datas.'); return; }
  if(de>ate) [de,ate] = [ate,de];
  fechar('modalPeriodo');
  if(periodoAlvo==='ds'){ dsPeriodo = { tipo:'custom', de, ate }; renderDesempenho(); }
  else { hxPeriodo = { tipo:'custom', de, ate }; renderHistorico(); }
}

/* ----- Filtros no celular (2.31.0): botão "Filtros" ao lado da busca abre uma tela com os mesmos filtros da barra.
   Os controles da barra são levados para dentro do painel (mesmos ids e funções) e voltam ao fechar.
   Os filtros valem na hora (a lista atrás já muda); "Aplicar filtros" fecha, "Limpar filtros" zera e continua aberto. ----- */
let flTela = null, flVolta = [];
const FL_BARRA = { es:'#viewEstoque .es-filtros', hx:'#viewHistorico .hx-filtros' };
function flAtivos(t){
  if(t==='es') return esCats.size + Object.keys(esFaixas).filter(k=>esFaixas[k]).length;
  const v = ['fhValMin','fhValMax'].some(id=>{ const i = document.getElementById(id); return i && String(i.value).trim()!==''; });
  return Object.values(hxMulti).filter(x=>x.size).length + (v ? 1 : 0);
}
function flContar(){
  ['es','hx'].forEach(t=>{
    const b = document.getElementById('flBtn_'+t); if(!b) return;
    const n = flAtivos(t);
    b.querySelector('.fl-n').textContent = n ? n : '';
    b.classList.toggle('ativo', n>0);
    b.setAttribute('aria-label', n ? `Filtros: ${n} ligado${n===1?'':'s'}` : 'Filtros');
  });
}
function flRenderPops(t){
  if(t==='es'){ esCatRender(); Object.keys(ES_FAIXA).forEach(k=>{ if(document.getElementById('esFx_'+k)) esFaixaRender(k); }); }
  else Object.keys(hxMulti).forEach(c=>hxMultiRender(c));
}
function flAbrir(t){
  if(flTela) flFechar();
  const barra = document.querySelector(FL_BARRA[t]); if(!barra) return;
  fecharPops(); menuMovelFechar();
  flTela = t; flVolta = [];
  flRenderPops(t);
  const corpo = document.getElementById('flCorpo');
  [...barra.children].filter(n=>!n.matches('.hx-busca, .fl-btn')).forEach(n=>{ flVolta.push([n, n.nextSibling]); corpo.appendChild(n); });
  document.getElementById('flTitulo').textContent = t==='es' ? 'Filtros do Estoque' : 'Filtros do Histórico';
  document.body.classList.add('fl-aberto');
  document.getElementById('flPainel').setAttribute('aria-hidden','false');
  navAbriu('fl');
}
function flFechar(){
  if(!flTela) return;
  const barra = document.querySelector(FL_BARRA[flTela]);
  flVolta.forEach(([n])=>barra.insertBefore(n, barra.querySelector('.hx-busca, .fl-btn')));
  flVolta = []; flTela = null;
  document.body.classList.remove('fl-aberto');
  document.getElementById('flPainel').setAttribute('aria-hidden','true');
  flContar();
  navFechou('fl');
}
function flLimpar(){
  if(flTela==='es'){ esCats.clear(); Object.keys(esFaixas).forEach(k=>delete esFaixas[k]); flRenderPops('es'); render(); }
  else if(flTela==='hx'){ Object.values(hxMulti).forEach(x=>x.clear()); document.getElementById('fhValMin').value=''; document.getElementById('fhValMax').value=''; flRenderPops('hx'); renderHistorico(); }
  flContar(); toast('Filtros limpos.');
}
window.addEventListener('resize', ()=>{ if(flTela && window.innerWidth>620) flFechar(); });
document.addEventListener('keydown', e=>{ if(e.key==='Escape' && flTela) flFechar(); });

/* ----- Pop-ups dos filtros ----- */
function fecharPops(){ document.querySelectorAll('.hx-pop.aberto').forEach(p=>p.classList.remove('aberto')); }
function alternarPop(id, ev){
  if(ev) ev.stopPropagation();
  const el = document.getElementById(id), abrirEste = !el.classList.contains('aberto');
  fecharPops();
  if(abrirEste){
    el.classList.add('aberto');
    // 2.25.0: popover que passaria da borda direita da tela é puxado para dentro
    el.style.marginLeft = '';
    const r = el.getBoundingClientRect(), sobra = r.right - (window.innerWidth - 8);
    if(sobra>0) el.style.marginLeft = (-Math.min(sobra, Math.max(0, r.left - 8))) + 'px';
  }
}
function alternarMenuPeriodo(ev){ alternarPop('hxMenuPeriodo', ev); }
document.addEventListener('click', fecharPops);
function limparValor(){ document.getElementById('fhValMin').value=''; document.getElementById('fhValMax').value=''; renderHistorico(); }

function prepararHistorico(){
  // categorias que sumiram deixam de filtrar
  const cats = new Set(hxMultiOpcoes('cat').map(o=>o[0]));
  [...hxMulti.cat].forEach(c=>{ if(!cats.has(c)) hxMulti.cat.delete(c); });
  renderHistorico();
}
function histAlternarDir(){
  histDir = histDir==='asc' ? 'desc' : 'asc';
  document.getElementById('histDir').textContent = histDir==='asc' ? 'Mais antigos ↑' : 'Mais recentes ↓';
  renderHistorico();
}
/* A altura do Histórico vem do CSS (layout em "casca": só a área de conteúdo rola; no Histórico, só a lista) */

/* =========================================================
   HISTÓRICO · fiado e rodapés (2.26.0)
   - Venda com parte "A receber": no dia da venda só a parte paga entra no saldo; a parte pendente aparece
     ao lado do saldo como "Pendências R$ xx" (não somada).
   - No dia do recebimento, uma linha "Recebido" (venda de dd/mm) com a forma real; o valor entra no saldo
     do dia e aparece como "Pendências +R$ xx".
   - Troca conta pelo valor líquido: diferença paga = entrada; troco = saída; troca elas por elas = nada.
   ========================================================= */
function fiadoLinhaFn(){
  const fr = new Map();
  const fracDe = vid=>{ if(!fr.has(vid)) fr.set(vid, fracPendente(vid)); return fr.get(vid); };
  return l=>{
    const m = l.m;
    if(m.tipo==='saida' && m.motivo==='A receber'){   // registros antigos: o dinheiro conta só no recebimento
      l.caixa = 0;
      if(m.recebido) l.recebidaEm = m.dataRecebimento || m.data;
      else { const p = prod(l.pid); l.pendAberta = cent(m.qtd*((p && p.preco)||0)); }
      return;
    }
    if(!m.vendaId || !l.v || m.devolucao) return;
    const f = fracDe(m.vendaId); if(!(f>0)) return;
    l.caixa = l.v.total*(1-f);
    const r = recebimentoDaVenda(m.vendaId);
    if(r) l.recebidaEm = r.data; else l.pendAberta = l.v.total*f;
  };
}
/* Linhas "Recebido" (uma por recebimento), no dia em que o dinheiro entrou */
function linhasRecebimento(){
  const out = [];
  // 2.27.0: sem os nomes dos itens (nem na tela nem na busca: o caminho é o filtro Tipo → Recebido) e sem categoria
  const linha = (id, data, hora, valor, pg, refVenda, dataVenda, nomes, refMid)=>{
    const m = { id, tipo:'receb', data, hora:hora||'', valor, pagamento:pg.pagamento||'', refVenda, dataVenda, refMid:refMid||'' };
    if(pg.pagamentoOutro) m.pagamentoOutro = pg.pagamentoOutro;
    const n = nomes.length;
    out.push({ pid:'', mid:id, m, recebimento:true, nome:`Venda de ${fmtData(dataVenda).slice(0,5)} (${n} ${n===1?'item':'itens'})`, nomesCopia:nomes.join(', '),
      marca:'', categoria:'', data, qtd:'', v:valorMov(m), tipoF:tipoFiltroMov(m), tiposF:tiposFiltroMov(m) });
  };
  (estado.recebimentos||[]).forEach(r=>{
    const m0 = vendaCabeca(r.vendaId); if(!m0) return;
    const { prods, avs } = vendaPartes(r.vendaId);
    const nomes = prods.filter(x=>x.m.motivo==='Venda').map(x=>(x.m.qtd>1?x.m.qtd+'× ':'')+x.p.nome).concat(avs.filter(a=>a.tipo!=='combo').map(a=>((a.qtd||1)>1?a.qtd+'× ':'')+a.descricao));
    linha(r.id, r.data, r.hora, r.valor, r, r.vendaId, m0.data, nomes);
  });
  estado.produtos.forEach(p=>saidas(p).forEach(m=>{
    if(m.motivo==='A receber' && m.recebido)
      linha('rs:'+m.id, m.dataRecebimento||m.data, m.horaRecebimento, cent(m.qtd*(m.precoVenda||0)), m, '', m.data, [(m.qtd>1?m.qtd+'× ':'')+p.nome], m.id);
  }));
  return out;
}
/* Entradas, saídas, saldo e pendências de um conjunto de linhas do Histórico (dia ou período) */
function somaRodape(itens){
  let entra = 0, sai = 0, pend = 0, receb = 0;
  const trocas = new Set(itens.filter(l=>l.m.devolucao && l.m.vendaId).map(l=>l.m.vendaId)), liq = {};
  itens.forEach(l=>{
    if(l.recebimento){ receb += l.v.total; return; }
    if(l.pendAberta) pend += l.pendAberta;
    if(!l.v || l.v.foraCaixa) return;
    const v = l.caixa!=null ? l.caixa : l.v.total;
    if(l.m.vendaId && trocas.has(l.m.vendaId)){ liq[l.m.vendaId] = (liq[l.m.vendaId]||0) + v; return; }   // troca: valor líquido
    if(v>0 || l.ajusteCombo) entra += v; else sai += v;   // o ajuste do combo diminui o que entrou (2.20.0)
  });
  Object.values(liq).forEach(v=>{ v = cent(v); if(v>0) entra += v; else if(v<0) sai += v; });
  entra = cent(entra); sai = cent(sai); receb = cent(receb); pend = cent(pend);
  return { entra, sai, pend, receb, saldo:cent(entra + sai + receb) };
}
/* 2.27.0: mesma ordem no rodapé de cada dia e no do período:
   Entradas · Pendências +R$ (recebidas, somadas) · Pendências R$ (em aberto, não somadas) · Saídas · Saldo */
function rodapeItensHtml(r, rotuloSaldo, sempre){
  const { entra, sai, saldo, pend, receb } = r;
  const verE = sempre || (entra && (sai || receb)), verS = sempre || (sai && (entra || receb));
  return (verE ? `<span>Entradas <b class="pos">+${fmtBRL(entra)}</b></span>` : '')
    + (receb>0.004 ? `<span class="hx-pend-rec" title="Pagamentos pendentes recebidos (já somados no saldo)">Pendências <b class="pos">+${fmtBRL(receb)}</b></span>` : '')
    + (pend>0.004 ? `<span class="hx-pend-ab" title="Vendas ainda a receber (não somadas no saldo)">Pendências <b class="pend">${fmtBRL(pend)}</b></span>` : '')
    + (verS ? `<span>Saídas <b class="neg">−${fmtBRL(Math.abs(sai))}</b></span>` : '')
    + `<span class="hx-rod-saldo" ${dsTileTip(explicaTip(rotuloSaldo, 'saldo'))}>${rotuloSaldo} <b class="${saldo>0?'pos':saldo<0?'neg':''}">${saldo>0?'+':saldo<0?'−':''}${fmtBRL(Math.abs(saldo))}</b></span>`;
}
/* Rodapé fixo do período (segue os filtros). 2.27.0: recolhe com a setinha (escolha guardada neste aparelho);
   o "olho" só mascara os valores (antes escondia o rodapé inteiro). */
const HX_RODAPE_CHAVE = 'chinatown_hx_rodape_recolhido';
let hxRodapeRecolhido = (()=>{ try{ return localStorage.getItem(HX_RODAPE_CHAVE)==='1'; }catch(e){ return false; } })();
const HX_SETA = d=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d==='baixo' ? 'M6 9l6 6 6-6' : 'M6 15l6-6 6 6'}"/></svg>`;
function hxRodapeAlternar(){
  hxRodapeRecolhido = !hxRodapeRecolhido;
  try{ localStorage.setItem(HX_RODAPE_CHAVE, hxRodapeRecolhido ? '1' : '0'); }catch(e){}
  hxRodapePeriodo(hxLinhasTela);
}
function hxRodapePeriodo(linhas){
  const el = document.getElementById('hxRodape'); if(!el) return;
  if(!linhas.length){ el.hidden = true; el.innerHTML = ''; el.classList.remove('recolhido'); return; }
  el.hidden = false;
  el.classList.toggle('recolhido', hxRodapeRecolhido);
  if(hxRodapeRecolhido){
    el.innerHTML = `<button type="button" class="hx-rod-tog" onclick="hxRodapeAlternar()" title="Mostrar os totais do período" aria-label="Mostrar os totais do período" aria-expanded="false">${HX_SETA('cima')}<span>Totais</span></button>`;
    return;
  }
  const r = somaRodape(linhas);
  const { de, ate } = intervaloPeriodo(), umDia = !!de && de===ate;
  el.innerHTML = `<button type="button" class="hx-rod-tog" onclick="hxRodapeAlternar()" title="Recolher os totais" aria-label="Recolher os totais" aria-expanded="true">${HX_SETA('baixo')}</button>
    <span class="hx-rod-per">${escapar(rotuloPeriodo())}</span>
    ${rodapeItensHtml(r, umDia ? 'Saldo no dia' : 'Saldo do período', true)}`;
  ligarTooltips(el);   // 2.33.0
  hxFabAcimaDoRodape();
}
/* 2.30.0: no celular o ⊕ fica logo acima do rodapé (a altura do rodapé muda com a largura e com Pendências) */
function hxFabAcimaDoRodape(){
  requestAnimationFrame(()=>{
    const el = document.getElementById('hxRodape'); if(!el || el.hidden) return;
    const topo = el.getBoundingClientRect().top;
    if(topo>0) document.body.style.setProperty('--hx-fab-base', Math.round(window.innerHeight - topo + 10)+'px');
  });
}
window.addEventListener('resize', ()=>{ if(viewAtual==='historico') hxFabAcimaDoRodape(); });
/* Linha "Recebido": leva ao dia da venda original e destaca a venda */
function hxIrParaVenda(vid, data, mid, silencioso){
  if(!data) return false;
  if(nivelAtual()==='caixa' && data!==hoje()){ toast(`Venda de ${fmtData(data)}. O Caixa vê só o dia de hoje no Histórico.`); return false; }
  hxPeriodo = { tipo:'dia', ref:data };
  if(viewAtual!=='historico') mostrarView('historico'); else renderHistorico();   // 2.32.0: também a partir do log e da notificação
  const alvo = vid ? document.querySelector(`#histConteudo .hx-linha[data-venda="${CSS.escape(vid)}"]`)
    : mid ? document.querySelector(`#histConteudo .hx-linha[data-mid="${CSS.escape(mid)}"]`) : null;
  if(!alvo){ if(!silencioso) toast(`Venda de ${fmtData(data)} (fora dos filtros ativos).`); return false; }
  destacar(alvo.closest('.hx-grupo') || alvo);
  return true;
}
/* 2.32.0: destaque padrão de todo atalho que leva a outra tela — rola até o elemento e ele pisca em amarelo.
   bloco = cartão inteiro (contorno piscando); senão, fundo da linha. */
function destacar(el, bloco){
  if(!el) return;
  el.scrollIntoView({ block: bloco ? 'start' : 'center', behavior:'smooth' });
  const c = bloco ? 'destaque-bloco' : 'destaque';
  el.classList.remove(c); void el.offsetWidth; el.classList.add(c);
  clearTimeout(el._destaque); el._destaque = setTimeout(()=>el.classList.remove(c), 2800);
}

/* 2.27.0: compra = entrada que não é inventário nem devolução */
function ehCompra(m){ return !!m && m.tipo==='entrada' && !m.inicial && !m.devolucao; }
/* Histórico → Painel do Produto, aba Movimentações, com a linha destacada (a edição desses registros fica no Estoque) */
function hxAbrirNoEstoque(pid, mid){
  if(!pid || !prod(pid) || !acessoTotal()) return;
  if(aberto('modalMov') && produtoAtivo===pid){ ppAba = 'movimentacoes'; renderMov(); } else abrirMov(pid, 'movimentacoes');
  setTimeout(()=>{
    destacar(document.querySelector(`#corpoMov .hx-linha[data-mid="${CSS.escape(mid)}"]`));
  }, 80);
}
/* Todas as linhas do Histórico, sem filtro (2.33.0: separado para o resumo diário do Telegram usar o mesmo texto do "Copiar") */
function hxLinhasBase(){
  let linhas = [];
  estado.produtos.forEach(p=>{
    p.movimentacoes.forEach(m=>{
      const v = valorMov(m);
      linhas.push({ pid:p.id, mid:m.id, m, nome:nomeVar(p, m.var), marca:p.marca, categoria:p.categoria,   // 2.38.0: "Produto · Variação"
                    data:m.data, qtd:m.qtd, v, tipoF:tipoFiltroMov(m), tiposF:tiposFiltroMov(m) });
    });
  });
  (estado.avulsas||[]).forEach(a=>{
    const m = { ...a, tipo:'avulsa' };
    const tiposF = tiposFiltroMov(m); if(a.tipo==='produto') tiposF.push('avulso');   // 2.33.0: filtro "Produto avulso"
    linhas.push({ pid:'', mid:a.id, m, avulsa:true, ajusteCombo:a.tipo==='combo', nome:a.descricao, marca:'', categoria: categoriaAvulsa(a),
                  avCat: a.tipo==='produto' && !!a.categoria, data:a.data, qtd:a.qtd||1, v:valorMov(m), tipoF:tipoFiltroMov(m), tiposF });
  });
  linhas.forEach(fiadoLinhaFn());
  linhas.push(...linhasRecebimento());
  return linhas;
}
function renderHistorico(){
  flContar();
  const caixa = nivelAtual()==='caixa';
  // Caixa: só o dia de hoje, sem compras nem inventário (que mostram custo)
  if(caixa && !(hxPeriodo.tipo==='dia' && hxPeriodo.ref===hoje())) hxPeriodo = { tipo:'dia', ref:hoje() };
  if(caixa){ hxMulti.tipo.delete('aquisicao'); hxMulti.tipo.delete('inicial'); }
  histPor = document.getElementById('histOrdenar').value;
  document.getElementById('hxPeriodoRotulo').textContent = rotuloPeriodo() + ' ▾';
  document.querySelectorAll('.hx-seta').forEach(b=>b.disabled = hxPeriodo.tipo==='tudo');
  const fTipo = hxMulti.tipo, fCat = hxMulti.cat, fPag = hxMulti.pag;   // conjuntos vazios = todos; pagamento '-' = vendas sem forma registrada
  const fProd = val('fhProduto').toLowerCase().trim();
  const { de:fDe, ate:fAte } = intervaloPeriodo();
  const fMin  = parseFloat(val('fhValMin'));
  const fMax  = parseFloat(val('fhValMax'));
  const temValor = !isNaN(fMin) || !isNaN(fMax);
  document.getElementById('hxValorBtn').textContent = temValor
    ? `Valor: ${isNaN(fMin)?'…':fMin}–${isNaN(fMax)?'…':fMax}` : 'Valor';
  hxMultiRotulos();
  document.getElementById('histOrdenar').parentElement.classList.toggle('ativo', val('histOrdenar')!=='data');
  document.getElementById('hxValorBtn').classList.toggle('ativo', temValor);

  let linhas = hxLinhasBase();

  linhas = linhas.filter(l=>{
    if(caixa && (l.tipoF==='aquisicao' || l.tipoF==='inicial')) return false;
    if(fTipo.size ? !l.tiposF.some(t=>fTipo.has(t)) : l.tipoF==='inicial') return false;   // entradas de inventário só aparecem filtrando por elas
    if(fCat.size && !fCat.has(l.categoria)) return false;
    if(fPag.size){   // só movimentações com dinheiro entrando (vendas, recebidos e avulsas)
      if(!ehVendaMov(l.m)) return false;
      const usadas = !l.m.pagamento ? ['-'] : l.m.pagamento==='varios' ? (l.m.pagamentos||[]).map(x=>x.id) : [l.m.pagamento];
      if(!usadas.some(x=>fPag.has(x))) return false;
    }
    if(fDe && l.data < fDe) return false;
    if(fAte && l.data > fAte) return false;
    if(temValor){
      if(!l.v) return false;
      const t = Math.abs(l.v.total);
      if(!isNaN(fMin) && t < fMin) return false;
      if(!isNaN(fMax) && t > fMax) return false;
    }
    return true;
  });
  if(fProd) linhas = buscar(linhas, fProd, l=>[l.nome, l.marca], false);   // 2.32.0: busca flexível (acentos, ordem, 1 erro de digitação)

  // dias na ordem escolhida; dentro de cada dia, pela ordenação do filtro
  const chave = l=>{
    switch(histPor){
      case 'tipo':      return rotuloMov(l.m).toLowerCase();
      case 'categoria': return l.categoria.toLowerCase();
      case 'nome':      return l.nome.toLowerCase();
      case 'valor':     return l.v ? l.v.total : 0;
      default:          return 0;
    }
  };
  linhas.sort((a,b)=>{
    const d = histDir==='asc' ? a.data.localeCompare(b.data) : b.data.localeCompare(a.data);
    if(d) return d;
    // 2.22.0: dentro do dia, pela hora (mais recentes ↓ = última hora no alto). Sem hora (registros antigos) vai para o fim.
    if(histPor==='data'){
      const ha = a.m.hora || '', hb = b.m.hora || '';
      if(ha!==hb){ if(!ha) return 1; if(!hb) return -1; return histDir==='asc' ? ha.localeCompare(hb) : hb.localeCompare(ha); }
      return 0;
    }
    const ka = chave(a), kb = chave(b);
    return (typeof ka==='string') ? ka.localeCompare(kb,'pt-BR') : (histPor==='valor' ? kb-ka : 0);
  });

  hxLinhasTela = linhas;   // 2.23.0: o "Exportar para Excel" usa exatamente o que está na tela
  const cont = document.getElementById('histConteudo');
  if(linhas.length===0){
    cont.innerHTML = `<div class="hx-vazio">Nenhuma movimentação em <b>${escapar(rotuloPeriodo())}</b>${(fTipo.size||fCat.size||fPag.size||fProd||temValor)?' com esses filtros':''}.</div>`;
    hxRodapePeriodo([]);
    return;
  }

  const dias = [];
  linhas.forEach(l=>{ const u = dias[dias.length-1]; if(u && u.data===l.data) u.itens.push(l); else dias.push({ data:l.data, itens:[l] }); });
  hxDias = {}; dias.forEach(d=>hxDias[d.data] = d.itens);   // para o botão de copiar de cada dia
  const sinal = v=> v>0 ? '+' : v<0 ? '−' : '';
  const fmtSem = v=> fmtBRL(Math.abs(v));

  // Dentro do dia, os itens da mesma venda (vendaId) ou da mesma compra em lote (loteId) viram um bloco só
  const blocosDo = itens=>{
    const blocos = [], porChave = {};
    itens.forEach(l=>{
      const k = l.m.vendaId ? 'v:'+l.m.vendaId : l.m.loteId ? 'l:'+l.m.loteId : null;
      if(k && porChave[k]){ porChave[k].itens.push(l); return; }
      const b = { itens:[l] }; if(k) porChave[k] = b; blocos.push(b);
    });
    return blocos;
  };
  // observação (2.21.0): texto simples abaixo do nome do item (ou do "N itens" do bloco)
  const obsHtml = t=> t ? `<span class="hx-obs-txt">${escapar(t)}</span>` : '';
  // 2.23.0: botão de copiar em cada movimentação/venda (texto para WhatsApp)
  const copiarHtml = bi=> bi==null ? '' : `<button type="button" class="hx-copiar-mov" onclick="copiarBlocoHistorico(${bi}, event)" onmousedown="event.stopPropagation()" ontouchstart="event.stopPropagation()" title="Copiar esta movimentação" aria-label="Copiar esta movimentação"><svg viewBox="0 0 24 24"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/></svg></button>`;
  // 2.27.0: no Histórico só venda e compra abrem edição; o resto (inventário, perdas, ajustes…) leva ao Painel do Produto
  const linhaHtml = (l, noGrupo, obs, bi)=>{ const c0 = classeMov(l.m), c = c0==='receb' ? 'pos' : c0;
    const compra = !l.recebimento && ehCompra(l.m) && l.m.loteId;
    const editavel = l.recebimento || (l.m.vendaId ? true : acessoTotal());   // 2.37.0: venda abre os detalhes (Só consulta também vê)
    const titulo = l.m.vendaId ? (l.m.devolucao ? 'Toque para ver a troca' : 'Toque para ver a venda') : compra ? 'Toque para ver a compra' : 'Toque para abrir no Estoque';
    const devNoGrupo = noGrupo && l.m.devolucao, avaria = noGrupo && l.m.avariaTroca;   // troca: devolvido sem sinal; com defeito: perda do custo
    const valor = devNoGrupo ? `<b>${fmtBRL(Math.abs(l.v ? l.v.total : 0))}</b>`
      : avaria ? `<b>−${fmtBRL(l.perdaCusto||0)}</b><small>perda (custo)</small>` : valorHtml(l.v, l.qtd);
    return `
      <div class="hx-linha${noGrupo?' hx-item':''}${editavel?' hx-editavel':''}${l.recebimento?' hx-recebido':''}"${l.recebimento ? ` data-receb="${escapar(l.m.refVenda||'')}" data-rdata="${l.m.dataVenda}" data-rmid="${escapar(l.m.refMid||'')}" title="Toque para ver a venda original"` : ` data-pid="${l.pid}" data-mid="${l.mid}"${l.avulsa?' data-avulsa="1"':''}${l.m.vendaId?` data-venda="${l.m.vendaId}"`:''}${compra?` data-lote="${escapar(l.m.loteId)}"`:''}${editavel?` title="${titulo}"`:''}`}>
        <div class="hx-mov">${noGrupo ? '' : tagMov(l.m) + horaMov(l.m) + copiarHtml(bi)}</div>
        <div class="hx-prod">${escapar(l.nome)}${l.avCat ? '<em class="pdv-serv-tag hx-av-tag">Avulso</em>' : ''}${l.recebimento ? '<span class="hx-editar hx-ver-orig">Ver venda original</span>' : ''}${avaria ? '<small class="hx-defeito">com defeito</small>' : l.marca?`<small>${escapar(l.marca)}</small>`:''}${obsHtml(obs)}</div>
        <div class="col-cat">${l.recebimento ? '<span class="hx-sem">-</span>' : `<span class="cat">${escapar(l.categoria)}</span>`}</div>
        <div class="num col-qtd">${l.recebimento ? '' : l.qtd}</div>
        <div class="num hx-valor ${devNoGrupo ? 'neu' : avaria ? 'neg' : l.v?c:''}">${valor}${l.m.acrescimo>0 ? `<small class="hx-acr">+${fmtBRL(l.m.acrescimo)} acréscimo</small>` : ''}${!noGrupo && l.recebidaEm ? `<small class="hx-rec-em">recebida em ${fmtData(l.recebidaEm).slice(0,5)}</small>` : ''}${l.recebimento ? '' : `<span class="hx-qtd-m">${l.qtd} un.</span>`}</div>
      </div>`; };
  // Combo/kit da venda (2.20.0): os itens e o ajuste viram uma entrada só (o combo conta como 1 item)
  const entradasDo = b=>{
    const out = [], porCb = {};
    b.itens.forEach(l=>{
      const m = l.m;
      if(!(m.vendaId && m.comboId)){ out.push(l); return; }
      const k = m.vendaId + ':' + (m.comboInst || m.comboId);
      let e = porCb[k];
      if(!e){ e = { combo:true, chave:m.comboInst || m.comboId, vendaId:m.vendaId, titulo:m.comboTitulo || 'Combo', kit:!!m.comboKit, itens:[], todas:[], ajuste:0 }; porCb[k] = e; out.push(e); }
      e.todas.push(l);
      if(l.ajusteCombo) e.ajuste = cent(e.ajuste + (l.v ? l.v.total : 0)); else e.itens.push(l);
      if(!l.ajusteCombo && !e.m0) e.m0 = m;
    });
    out.forEach(e=>{ if(e.combo){ e.m0 = e.m0 || e.todas[0].m; e.total = cent(e.todas.reduce((s,l)=>s+(l.v?l.v.total:0),0)); } });
    return out;
  };
  const gerente = nivelAtual()==='gerente';
  const comboHtml = (e, noGrupo, obs, bi)=>{
    const nomes = e.itens.map(l=>(l.qtd>1 ? l.qtd+'× ' : '') + l.nome).join(' + ');
    return `
      <div class="hx-linha hx-combo${noGrupo?' hx-item':''}${nivelAtual()!=='consulta'?' hx-editavel':''}" data-combo="${escapar(e.chave)}" data-venda="${e.vendaId}" title="Toque para ver a venda">
        <div class="hx-mov">${noGrupo ? '' : tagMov(e.m0) + horaMov(e.m0) + copiarHtml(bi)}</div>
        <div class="hx-prod">${escapar(e.titulo)}${nomes?`<small class="hx-cb-itens">${escapar(nomes)}</small>`:''}${obsHtml(obs)}</div>
        <div class="col-cat"><span class="cat">${e.kit ? 'Kit' : 'Combo'}</span></div>
        <div class="num col-qtd">1</div>
        <div class="num hx-valor ${e.total<0?'neg':'pos'}"><b>${e.total>0?'+':e.total<0?'−':''}${fmtBRL(Math.abs(e.total))}</b>${e.ajuste ? `<small>${e.ajuste<0?'−':'+'}${fmtBRL(Math.abs(e.ajuste))} no ${e.kit?'kit':'combo'}</small>` : ''}<span class="hx-qtd-m">1 un.</span></div>
      </div>`;
  };
  const entradaHtml = (e, noGrupo, obs, bi)=> e.combo ? comboHtml(e, noGrupo, obs, bi) : linhaHtml(e, noGrupo, obs, bi);
  const obsDe = itens=>{ const l = itens.find(x=>x.m.obs); return l ? l.m.obs : ''; };
  const grupoHtml = (b, ents, bi)=>{
    const devs = b.itens.filter(l=>l.m.devolucao), troca = devs.length>0;
    const m0 = (troca && b.itens.find(l=>!l.m.devolucao) || b.itens[0]).m, c = troca ? 'dev' : classeMov(m0);
    const qtd = ents.reduce((s,e)=>s+(e.combo?1:e.qtd),0);
    const total = cent(b.itens.reduce((s,l)=>s+(l.v?l.v.total:0),0));
    const credito = cent(devs.reduce((s,l)=>s+(l.m.valorCredito||0),0));
    const trocoF = troca && (devs.find(l=>l.m.trocoForma)||{m:{}}).m.trocoForma;
    const temValor = b.itens.some(l=>l.v);
    const sub = m0.tipo==='entrada' && m0.fornecedor ? escapar(m0.fornecedor) : '';   // o horário fica embaixo do selo
    const editavel = !!m0.vendaId;   // 2.26.0: venda (ou troca) inteira; 2.37.0: abre os detalhes (Só consulta também vê)
    const loteEd = !m0.vendaId && ehCompra(m0) && m0.loteId && acessoTotal();   // 2.27.0: compra inteira
    // 2.27.0: na troca, ordem fixa (não segue o "Ordenar"): devolvidos (com o item com defeito logo abaixo) · linha · o que o cliente levou
    const porId = (a,b)=>((a.combo?a.m0:a.m).id||'').localeCompare((b.combo?b.m0:b.m).id||'');
    let corpo;
    if(troca){
      const dev = ents.filter(e=>!e.combo && e.m.devolucao).sort(porId), av = ents.filter(e=>!e.combo && e.m.avariaTroca);
      const resto = ents.filter(e=>e.combo || (!e.m.devolucao && !e.m.avariaTroca)).sort(porId), g1 = [];
      dev.forEach(d=>{ g1.push(d); av.filter(a=>a.pid===d.pid && !g1.includes(a)).forEach(a=>{ a.perdaCusto = cent((d.m.custoUnit||0)*a.qtd); g1.push(a); }); });
      av.filter(a=>!g1.includes(a)).forEach(a=>g1.push(a));
      corpo = g1.map(e=>entradaHtml(e, true)).join('') + (g1.length && resto.length ? '<div class="hx-troca-sep" aria-hidden="true"></div>' : '') + resto.map(e=>entradaHtml(e, true)).join('');
    } else corpo = ents.map(e=>entradaHtml(e, true)).join('');
    return `<div class="hx-grupo">
      <div class="hx-linha hx-grupo-cab${editavel||loteEd?' hx-editavel':''}"${editavel?` data-venda="${m0.vendaId}" title="${troca ? 'Ver esta troca' : 'Ver esta venda'}"`:''}${loteEd?` data-lote="${escapar(m0.loteId)}" title="Ver esta compra"`:''}>
        <div class="hx-mov">${troca ? `<span class="hx-tag dev">${devs.length===b.itens.length ? 'Devolução' : 'Troca'}</span>` : tagMov(m0)}${horaMov(m0)}${copiarHtml(bi)}</div>
        <div class="hx-prod">${ents.length} ${ents.some(e=>e.combo || e.avulsa)?'itens':'produtos'}${editavel && troca && nivelAtual()!=='consulta' ? ' <span class="hx-editar">Desfazer troca</span>' : ''}${sub?`<small>${sub}</small>`:''}${obsHtml(obsDe(b.itens))}</div>
        <div class="col-cat"></div>
        <div class="num col-qtd">${qtd}</div>
        <div class="num hx-valor ${troca ? (total>0?'pos':total<0?'neg':'') : temValor?c:''}">${temValor ? `<b>${total>0?'+':total<0?'−':''}${fmtSem(total)}</b>` : '<span class="hx-sem">—</span>'}${troca ? `<small class="hx-credito">Crédito de ${fmtSem(credito)}${total<0 && trocoF ? ` · troco em ${escapar(nomePagamento(trocoF))}` : ''}</small>` : ''}${(b.itens.find(l=>l.recebidaEm)||{}).recebidaEm ? `<small class="hx-rec-em">recebida em ${fmtData(b.itens.find(l=>l.recebidaEm).recebidaEm).slice(0,5)}</small>` : ''}<span class="hx-qtd-m">${qtd} un.</span></div>
      </div>
      ${corpo}
    </div>`;
  };
  hxBlocos = [];
  const blocoHtml = b=>{
    const ents = entradasDo(b), bi = hxBlocos.push(b.itens) - 1;
    if(ents.length>1) return grupoHtml(b, ents, bi);
    return entradaHtml(ents[0], false, obsDe(b.itens), bi);
  };

  cont.innerHTML = dias.map(d=>{
    const { entra, sai, saldo, pend, receb } = somaRodape(d.itens);
    const ds = dataDe(d.data), sem = ['dom','seg','ter','qua','qui','sex','sáb'][ds.getDay()];
    return `<div class="hx-dia" data-dia="${d.data}">
      <div class="hx-data"><span>${fmtData(d.data)} <small>${sem}</small></span><i></i>
        <button class="hx-copiar" onclick="copiarDiaHistorico('${d.data}')" title="Copiar as movimentações deste dia em texto" aria-label="Copiar as movimentações deste dia">
          <svg viewBox="0 0 24 24"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/></svg></button></div>
      ${blocosDo(d.itens).map(blocoHtml).join('')}
      <div class="hx-saldo">
        ${rodapeItensHtml({ entra, sai, saldo, pend, receb }, 'Saldo no dia', false)}
      </div>
    </div>`;
  }).join('');
  hxZebrar(cont);
  ligarTooltips(cont);   // 2.33.0: explicação do "Saldo no dia"
  hxRodapePeriodo(linhas);
  // linha "Recebido": toque mostra a venda original (no dia dela)
  cont.querySelectorAll('.hx-linha[data-receb]').forEach(el=>el.addEventListener('click', ()=>hxIrParaVenda(el.dataset.receb, el.dataset.rdata, el.dataset.rmid)));
  // 2.37.0: clique simples (sem toque e segure) — venda/troca abre primeiro os Detalhes da venda; a edição fica no rodapé
  cont.querySelectorAll('.hx-linha[data-venda]').forEach(el=>{
    el.addEventListener('click', ()=>verVenda(el.dataset.venda, el.closest('.hx-dia') && el.closest('.hx-dia').dataset.dia));
  });
  if(acessoTotal()){   // compra → Detalhes da compra (2.37.0); o resto (inventário, perdas, ajustes…) → Painel do Produto, com a linha destacada
    cont.querySelectorAll('.hx-linha[data-lote]').forEach(el=>el.addEventListener('click', ()=>verCompra(el.dataset.lote)));
    cont.querySelectorAll('.hx-linha[data-mid]:not([data-venda]):not([data-lote])').forEach(el=>
      el.addEventListener('click', ()=>hxAbrirNoEstoque(el.dataset.pid, el.dataset.mid)));
  }
}

/* Horário da movimentação, embaixo do selo do tipo e da forma de pagamento */
function horaMov(m){ return m.hora ? `<small class="hx-hora">${escapar(m.hora)}</small>` : ''; }

/* Copiar o dia (botão no fim da linha da data): texto simples, uma linha por movimentação, no formato
   "Nome do produto · R$ valor (+R$ lucro) · Forma de pagamento". Respeita os filtros da tela. */
let hxDias = {};
function copiarDiaHistorico(data){
  semMascara = true;   // o texto copiado leva os valores reais, mesmo com o "olho" fechado
  try{ copiarDiaHistoricoTexto(data); } finally { semMascara = false; }
}
/* Entradas para copiar/exportar (2.23.0): agrupa o combo/kit numa entrada só e calcula valor, custo e lucro.
   → [{ nome, m, venda, valor, custo, lucro, qtd, categoria, tipo, pagamento }] em ordem de hora */
function entradasCopia(itens, custos){
  custos = custos || custosFIFO();
  const ents = [], porCb = {};
  [...itens].sort((a,b)=>(a.m.hora||'').localeCompare(b.m.hora||'')).forEach(l=>{
    const m = l.m;
    const custoDe = mm=> mm.tipo==='avulsa' ? (mm.custo||0) : (custos.get(mm.id)||0);
    if(m.vendaId && m.comboId){
      const k = m.vendaId + ':' + (m.comboInst || m.comboId);
      let e = porCb[k];
      if(!e){ e = { combo:true, titulo:m.comboTitulo || 'Combo', nomes:[], valor:0, custo:0, qtd:1, m, venda:true, categoria:m.comboKit ? 'Kit' : 'Combo', data:l.data, caixaV:0 }; porCb[k] = e; ents.push(e); }
      e.valor += l.v ? l.v.total : 0;
      e.caixaV += l.caixa!=null ? l.caixa : (l.v ? l.v.total : 0);
      if(l.pendAberta) e.pendAberta = true; if(l.recebidaEm) e.recebidaEm = l.recebidaEm;
      e.custo += custoDe(m);
      if(!l.ajusteCombo){ e.nomes.push((l.qtd>1 ? l.qtd+'× ' : '') + l.nome); if(e.m.tipo==='avulsa' && e.m.tipo!==m.tipo) e.m = m; }
      return;
    }
    if(m.tipo==='receb'){   // 2.26.0: recebimento de fiado: custo proporcional ao que foi recebido
      const tot = m.refVenda ? totalDaVenda(m.refVenda) : 0;
      const custoV = m.refVenda ? custoDaVenda(m.refVenda, custos) : (()=>{ const s = estado.produtos.flatMap(p=>p.movimentacoes).find(x=>'rs:'+x.id===m.id); return s ? (custos.get(s.id)||0) : 0; })();
      const custo = m.refVenda ? (tot>0 ? custoV*m.valor/tot : 0) : custoV;
      ents.push({ nome:`Recebido: ${l.nome}${l.marca ? ' · '+l.marca : ''}`, m, venda:true, recebimento:true, valor:m.valor, qtd:0, categoria:l.categoria, marca:l.marca||'', data:l.data, custo, lucro:m.valor-custo, k:1 });
      return;
    }
    const dev = !!m.devolucao, venda = ehVendaMov(m) || dev, valor = l.v ? l.v.total : null;   // devolução: estorno da venda (2.24.0)
    const e = { nome:l.nome, m, venda, devolucao:dev, valor, qtd: dev ? -l.qtd : l.qtd, categoria:l.categoria, marca:l.marca||'', data:l.data, foraCaixa:!!(l.v && l.v.foraCaixa) };
    if(venda){ e.custo = dev ? -(m.qtd*(m.custoUnit||0)) : custoDe(m); e.lucro = (valor||0) - e.custo; }
    if(l.caixa!=null){ e.k = valor ? l.caixa/valor : 0; e.pendAberta = !!l.pendAberta; e.recebidaEm = l.recebidaEm || null; }
    else if(m.motivo==='A receber'){ e.k = 0; e.pendAberta = !m.recebido; }
    ents.push(e);
  });
  ents.forEach(e=>{ if(e.combo){ e.nome = `${e.titulo}${e.nomes.length ? ' ('+e.nomes.join(' + ')+')' : ''}`; e.lucro = e.valor - e.custo; e.k = e.valor ? e.caixaV/e.valor : 1; e.valor = cent(e.valor); } });
  ents.forEach(e=>{ if(e.k==null) e.k = 1; });   // k = parte do valor que conta neste dia (fiado: o resto conta no recebimento)
  return ents;
}
/* Linha no formato do WhatsApp: "Nome · R$ PREÇO (+R$ LUCRO) [R$ CUSTO] · Pagamento" (Caixa: sem lucro e sem custo) */
function linhaCopia(e, semLucro){
  const sinal = v=> (v<0 ? '−' : '+') + fmtBRL(Math.abs(v));
  if(e.devolucao) return [e.nome, '−' + fmtBRL(Math.abs(e.valor||0)), 'Devolução'].join(' · ');
  if(e.venda){
    const preco = fmtBRL(e.valor||0);
    const fiado = e.pendAberta ? 'pendente' : e.recebidaEm ? `recebida em ${fmtData(e.recebidaEm).slice(0,5)}` : '';
    return [e.nome, semLucro ? preco : `${preco} (${sinal(e.lucro)}) [${fmtBRL(e.custo)}]`, textoPagamentos(e.m), fiado].filter(Boolean).join(' · ');
  }
  const partes = [e.nome];
  if(e.valor!=null) partes.push((e.valor<0?'−':'') + fmtBRL(Math.abs(e.valor)));
  partes.push(rotuloMov(e.m));   // entradas e outras saídas: o tipo no lugar da forma de pagamento
  return partes.join(' · ');
}
function totalCopia(ents, semLucro, rotulo){
  const vs = ents.filter(e=>e.venda);
  if(!vs.length) return '';
  const sk = c=> vs.reduce((t,e)=>t + (e[c]||0)*e.k, 0);   // 2.26.0: fiado conta no dia do recebimento
  const t = cent(sk('valor')), l = cent(sk('lucro')), c = cent(sk('custo'));
  return `${rotulo}: ${fmtBRL(t)}${semLucro ? '' : ` (${l<0?'−':'+'}${fmtBRL(Math.abs(l))}) [${fmtBRL(c)}]`}`;
}
function textoDoDia(data, itens, semLucro, custos){
  const ents = entradasCopia(itens, custos);
  const ds = dataDe(data);
  return { ents, texto: [`Movimentações de ${fmtData(data)} (${SEMANA_EXTENSO[ds.getDay()].toLowerCase()})`, ...ents.map(e=>linhaCopia(e, semLucro)),
    totalCopia(ents, semLucro, 'Total de vendas')].filter(Boolean).join('\n') };
}
function copiarDiaHistoricoTexto(data){
  const itens = hxDias[data] || []; if(!itens.length) return;
  const semLucro = nivelAtual()==='caixa';   // Caixa não vê lucro nem custo
  const { ents, texto } = textoDoDia(data, itens, semLucro);
  copiarTexto(texto, `${ents.length} movimentação(ões) de ${fmtData(data)} copiada(s).`);
}

/* =========================================================
   RESUMO DIÁRIO NO TELEGRAM (2.33.0)
   O texto tem os mesmos dados do "Copiar" do dia no Histórico, completo (com lucro e custo) e sem os filtros da tela;
   2.35.0: formatado para o Telegram (textoTelegramDia).
   A cada sincronização, o aparelho manda ao Worker o texto de hoje e dos 2 dias anteriores, só quando mudou.
   O Worker envia à noite (hora do Cron Trigger; 23h desde a 2.36.0) para até 5 pessoas e, às 6h, edita a mensagem se o
   dia mudou depois (venda tardia ou correção), com um aviso curto respondendo à mensagem editada.
   2.36.0: depois disso, os aparelhos Gerente e Administrador recebem um aviso no app (ver=resumo abre o card em Sistema).
   A chave do robô fica só no Worker (segredo TELEGRAM_TOKEN): nunca no app, no GitHub ou no chat.
   ========================================================= */
const RESUMO_CHAVE = 'chinatown_resumo_enviado';
/* 2.35.0: texto próprio do Telegram (formatado com HTML do Telegram: <b> e <i>). O "Copiar" do Histórico não muda.
   Cada venda é um bloco (hora · forma · total, os itens e uma linha em itálico com lucro e custo); no fim, os totais do dia,
   as formas de pagamento e as outras movimentações (compras, baixas…). Toda tag abre e fecha na mesma linha
   (o Worker divide mensagens longas por linha). */
function textoTelegramDia(data, itens, custos){
  const esc = t=>String(t==null ? '' : t).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  const brl = v=>(v<0 ? '−' : '') + fmtBRL(Math.abs(cent(v)));
  const sinal = v=>(v<0 ? '−' : '+') + fmtBRL(Math.abs(cent(v)));
  const ents = entradasCopia(itens, custos), ds = dataDe(data);
  const linhas = [`<b>Resumo de ${SEMANA_EXTENSO[ds.getDay()].toLowerCase()}, ${fmtData(data)}</b>`];
  const vendas = ents.filter(e=>e.venda), outras = ents.filter(e=>!e.venda);
  // agrupa por venda (recebimento de fiado fica num bloco próprio)
  const grupos = [], porChave = new Map();
  vendas.forEach(e=>{
    const k = e.recebimento ? 'r:'+e.m.id : (e.m.vendaId ? 'v:'+e.m.vendaId : 'x:'+(e.m.id||grupos.length));
    let g = porChave.get(k); if(!g){ g = { k, receb:!!e.recebimento, itens:[], hora:e.m.hora||'' }; porChave.set(k, g); grupos.push(g); }
    g.itens.push(e); if(!g.hora && e.m.hora) g.hora = e.m.hora;
  });
  grupos.sort((a,b)=>(a.hora||'99').localeCompare(b.hora||'99'));
  const nVendas = grupos.filter(g=>!g.receb && !g.itens.every(e=>e.devolucao)).length;
  linhas.push('', `<b>Vendas: ${nVendas}</b>`);
  grupos.forEach(g=>{
    const m0 = g.itens[0].m, troca = g.itens.some(e=>e.devolucao), total = g.itens.reduce((t,e)=>t + (e.valor||0), 0);
    const pend = g.itens.every(e=>e.pendAberta && !(e.k>0));
    const forma = g.receb ? `Recebido · ${textoPagamentos(m0)}` : troca ? 'Troca' : pend ? 'a receber' : textoPagamentos(m0);
    linhas.push('', `<b>${esc([g.hora, forma, brl(total)].filter(Boolean).join(' · '))}</b>`);
    const nome = e=>esc((Math.abs(e.qtd||0)>1 ? Math.abs(e.qtd)+'× ' : '') + (g.receb ? String(e.nome).replace(/^Recebido:\s*/,'') : e.nome));
    if(g.itens.length===1 && !troca) linhas.push(`• ${nome(g.itens[0])}`);
    else g.itens.forEach(e=>linhas.push(`• ${e.devolucao ? 'Devolveu: ' : ''}${nome(e)} · ${esc(brl(e.valor||0))}`));
    const lucro = g.itens.reduce((t,e)=>t + (e.lucro||0), 0), custo = g.itens.reduce((t,e)=>t + (e.custo||0), 0);
    const extra = [`lucro ${sinal(lucro)}`, `custo ${brl(custo)}`];
    if(m0.trocoEspecie>0) extra.push(`troco ${brl(m0.trocoEspecie)}`);
    const rec = g.itens.find(e=>e.recebidaEm); if(rec) extra.push(`recebida em ${fmtData(rec.recebidaEm).slice(0,5)}`);
    linhas.push(`<i>${esc(extra.join(' · '))}</i>`);
  });
  if(!grupos.length) linhas.push('Nenhuma venda.');
  if(vendas.length){
    const sk = c=>vendas.reduce((t,e)=>t + (e[c]||0)*e.k, 0);   // fiado conta no dia do recebimento (como o "Copiar")
    const fat = cent(sk('valor')), lucro = cent(sk('lucro')), custo = cent(sk('custo'));
    const pendente = cent(vendas.filter(e=>e.pendAberta).reduce((t,e)=>t + (e.valor||0)*(1-e.k), 0));
    linhas.push('', '<b>Totais do dia</b>', `Vendas: <b>${esc(brl(fat))}</b>`,
      `Lucro: <b>${esc(sinal(lucro))}</b>${fat>0 ? ` (${Math.round(lucro/fat*100)}%)` : ''}`, `Custo: ${esc(brl(custo))}`);
    if(pendente>0.004) linhas.push(`A receber (fiado): ${esc(brl(pendente))}`);
    const porForma = new Map();
    vendas.forEach(e=>{ const v = (e.valor||0)*e.k; if(!v) return; partesPagamento(e.m).forEach(x=>{ const nm = x.id ? nomePagamentoDe(x.id, e.m) : 'Não informada'; porForma.set(nm, (porForma.get(nm)||0) + v*x.frac); }); });
    const formas = [...porForma].filter(([,v])=>Math.abs(v)>0.004).sort((a,b)=>b[1]-a[1]);
    if(formas.length) linhas.push('', '<b>Por forma de pagamento</b>', ...formas.map(([nm,v])=>`${esc(nm)}: ${esc(brl(v))}`));
  }
  if(outras.length){
    linhas.push('', '<b>Outras movimentações</b>');
    [...outras].sort((a,b)=>(a.m.hora||'99').localeCompare(b.m.hora||'99')).forEach(e=>{
      const q = Math.abs(e.qtd||0) > 1 ? Math.abs(e.qtd)+'× ' : '';
      linhas.push(esc([e.m.hora, `${rotuloMov(e.m)}: ${q}${e.nome}`, e.valor!=null ? brl(e.valor) : ''].filter(Boolean).join(' · ')));
    });
  }
  return linhas.join('\n');
}
function resumoTextoDia(data, base, custos){
  const antes = semMascara; semMascara = true;   // valores reais, mesmo com o "olho" fechado
  try{
    const itens = (base || hxLinhasBase()).filter(l=>l.data===data && l.tipoF!=='inicial');   // como a tela sem filtros
    return itens.length ? textoTelegramDia(data, itens, custos) : '';
  } finally { semMascara = antes; }
}
function resumoHash(t){ let h = 5381; for(let i=0;i<t.length;i++) h = ((h<<5) + h + t.charCodeAt(i)) | 0; return t.length + ':' + (h>>>0).toString(36); }
let resumoTimer = null, resumoEnviando = false, resumoMarca = '';   // 2.36.1: versão da nuvem + dia do último cálculo
function resumoPublicar(){ clearTimeout(resumoTimer); resumoTimer = setTimeout(resumoPublicarAgora, 3000); }
async function resumoPublicarAgora(){
  if(resumoEnviando || sandbox.ativo || !Sync.conectado() || nivelAtual()==='consulta') return;
  const marca = ((Sync.ler()||{}).versao||0) + '|' + hoje();   // 2.36.1: sem venda nem alteração nova (e no mesmo dia), não recalcula
  if(marca===resumoMarca) return;
  let enviados = {}; try{ enviados = JSON.parse(localStorage.getItem(RESUMO_CHAVE)||'{}') || {}; }catch(e){}
  const base = hxLinhasBase(), custos = custosFIFO();
  const dias = [0,1,2].map(n=>{ const d = dataDe(hoje()); d.setDate(d.getDate()-n); return isoDe(d); });
  const mudou = dias.map(dia=>{ const texto = resumoTextoDia(dia, base, custos); return { dia, texto, h:resumoHash(texto) }; })
    .filter(x=>enviados[x.dia]!==x.h);
  if(!mudou.length){ resumoMarca = marca; return; }
  resumoEnviando = true;
  try{
    await syncReq('POST', '/resumo', { dias:mudou.map(({ dia, texto })=>({ dia, texto, html:true })) });   // 2.35.0: texto formatado
    mudou.forEach(x=>{ enviados[x.dia] = x.h; });
    Object.keys(enviados).forEach(k=>{ if(!dias.includes(k)) delete enviados[k]; });
    try{ localStorage.setItem(RESUMO_CHAVE, JSON.stringify(enviados)); }catch(e){}
    resumoMarca = marca;
  }catch(e){ /* Worker antigo (sem a rota) ou sem internet: tenta na próxima sincronização */ }
  finally{ resumoEnviando = false; }
}
/* 2.36.0: toque no aviso "Resumo do dia enviado/atualizado/não enviado" → Sistema, com o card do Telegram piscando */
function abrirResumoDoAviso(){
  if(!viewPermitida('config')) return;
  mostrarView('config');
  setTimeout(()=>{ const el = document.getElementById('cfgTelegram'); const bl = el && el.closest('.cfg-bloco');
    if(bl && bl.offsetParent!==null){ bl.scrollIntoView({ block:'start', behavior:'smooth' }); destacar(bl, true); } }, 500);
}
/* Bloco em Sistema (só Gerente). 2.34.0: lista de até 5 pessoas, todas com o resumo completo (o Gerente decide quem) */
let tgStatus = null;
async function tgRender(){
  const el = document.getElementById('cfgTelegram'); if(!el) return;
  if(!Sync.conectado()){ el.innerHTML = '<div class="sy-status">Conecte este aparelho à sincronização para configurar o resumo diário.</div>'; return; }
  el.innerHTML = '<div class="sy-status">Consultando o Worker…</div>';
  try{ tgStatus = await syncReq('GET', '/resumo/status'); }
  catch(e){
    el.innerHTML = `<div class="sy-status erro">${escapar(e.codigo==='rota' ? 'Para usar o resumo no Telegram, publique no Cloudflare a versão nova do sync-worker.js (veja o passo a passo abaixo).' : e.codigo==='nivel' ? 'Só o aparelho Gerente configura o resumo diário.' : e.message)}</div>${tgPassos()}`;
    return;
  }
  const st = tgStatus, ds = st.destinos || [], lim = st.limite || 5;
  if(!ds.length && st.conversa){   // Worker da 2.33 (um destinatário só): pede para publicar o novo
    el.innerHTML = `<div class="sy-status erro">Para mandar o resumo para mais de uma pessoa, publique no Cloudflare a versão nova do sync-worker.js.</div>`; return;
  }
  const quando = iso=>new Date(iso).toLocaleString('pt-BR',{ day:'2-digit', month:'2-digit', hour:'2-digit', minute:'2-digit' });
  const ult = (st.ultimos||[]).slice(0, 7).map(u=>`<li><b>${fmtData(u.dia)}</b> · ${u.enviadoEm ? `enviado ${quando(u.enviadoEm)} para ${u.pessoas} ${u.pessoas===1?'pessoa':'pessoas'}` : `ainda não enviado (sai às ${st.horaEnvio || 23}h)`}</li>`).join('');   // 2.35.1: até 7 dias
  const pronto = ds.length > 0, h = st.horaEnvio || 23;   // 2.36.0: hora do envio vem do Worker (Cron Trigger)
  const status = `<div class="sy-status ${pronto ? 'ok' : ''}">${!st.robo ? 'O robô ainda não foi ligado: falta gravar a chave dele (TELEGRAM_TOKEN) no Worker.'
      : !pronto ? 'Robô ligado. Falta incluir quem recebe: a pessoa toca em “Iniciar” na conversa com o robô e você inclui abaixo.'
      : `Ligado: o resumo vai para ${ds.length} ${ds.length===1?'pessoa':'pessoas'} todo dia às ${h}h.`}</div>`;
  // 2.35.1: de cima para baixo — Quem recebe (com "+ Incluir pessoa" dentro da lista) · situação · Últimos envios · botões de envio
  el.innerHTML = `
    ${pronto ? '' : status}
    ${st.robo ? `<div class="tg-sub">Quem recebe <span class="tg-cont">${ds.length} de ${lim}</span></div>
    <ul class="tg-conversas tg-destinos" id="tgLista">${ds.map(d=>`<li>
        <span class="tg-nome"><b>${escapar(d.nome||'Sem nome')}</b>${d.usuario ? ` <small>@${escapar(d.usuario)}</small>` : ''} <em class="tg-recebe">Recebe</em></span>
        ${d.fixo ? '' : `<span class="tg-acoes"><button class="btn btn-claro btn-mini" onclick="tgTirar('${escapar(d.id)}')">Parar de enviar</button></span>`}</li>`).join('')}
      ${tgLinhaIncluir(ds.length, lim)}
    </ul>` : ''}
    ${pronto ? status : ''}
    ${pronto && ult ? `<div class="tg-sub">Últimos envios</div><ul class="tg-ultimos">${ult}</ul>` : ''}
    ${pronto ? `<div class="cfg-acoes tg-acoes-fim">
      <button class="btn btn-claro" onclick="tgTeste()">Enviar teste</button>
      <button class="btn btn-escuro" onclick="tgEnviarHoje()">Enviar resumo de hoje agora</button>
    </div>` : tgPassos()}`;
}
/* última linha da lista "Quem recebe": abre (dentro da própria lista) quem tocou em "Iniciar" e ainda não recebe */
function tgLinhaIncluir(n, lim){
  return n >= lim ? `<li class="tg-incluir tg-limite">Limite de ${lim} pessoas: tire alguém para incluir outra.</li>`
    : `<li class="tg-incluir"><button type="button" class="tg-link" onclick="tgProcurar()">+ Incluir pessoa</button></li>`;
}
function tgFecharInclusao(){
  const ul = document.getElementById('tgLista'); if(!ul) return;
  ul.querySelectorAll('.tg-cand-cab, .tg-cand').forEach(x=>x.remove());
  if(!ul.querySelector('.tg-incluir')) ul.insertAdjacentHTML('beforeend', tgLinhaIncluir(((tgStatus && tgStatus.destinos) || []).length, (tgStatus && tgStatus.limite) || 5));
}
function tgPassos(){
  return `<details class="tg-passos"><summary>Passo a passo para ligar</summary><ol>
    <li>No Telegram, abra o <b>@BotFather</b>, mande <b>/newbot</b>, escolha um nome e um nome de usuário pouco óbvio (terminado em “bot”). Ele responde com a <b>chave</b> do robô.</li>
    <li>No Cloudflare, no Worker da sincronização: <b>Settings → Variables and Secrets → Add</b>, tipo <b>Secret</b>, nome <b>TELEGRAM_TOKEN</b>, valor = a chave. Não cole a chave em nenhum outro lugar.</li>
    <li>Publique a versão nova do <b>sync-worker.js</b> e, em <b>Settings → Triggers → Cron Triggers</b>, adicione <b>0 2 * * *</b> (23h de Brasília) e <b>0 9 * * *</b> (6h).</li>
    <li>Quem vai receber abre a conversa com o robô (link t.me/nome_do_robo) e toca em <b>Iniciar</b>.</li>
    <li>Aqui, toque em <b>+ Incluir pessoa</b> e em <b>Incluir</b> no nome dela (até 5 pessoas). Depois, <b>Enviar teste</b>.</li></ol></details>`;
}
async function tgProcurar(){
  const ul = document.getElementById('tgLista'); if(!ul) return;
  ul.querySelectorAll('.tg-incluir, .tg-cand-cab, .tg-cand').forEach(x=>x.remove());
  const cab = `<li class="tg-cand-cab"><span>Tocaram em “Iniciar” e ainda não recebem</span><button type="button" class="tg-link" onclick="tgFecharInclusao()">Fechar</button></li>`;
  ul.insertAdjacentHTML('beforeend', cab + '<li class="tg-cand tg-cand-msg">Procurando…</li>');
  try{
    const r = await syncReq('GET', '/resumo/conversas');
    const ja = new Set(((tgStatus && tgStatus.destinos) || []).map(d=>String(d.id)));
    const lista = (r.conversas||[]).filter(c=>!ja.has(String(c.id)));
    tgConversasLista = lista;
    ul.querySelectorAll('.tg-cand').forEach(x=>x.remove());
    ul.insertAdjacentHTML('beforeend', lista.length ? lista.map((c,i)=>`<li class="tg-cand">
        <span class="tg-nome"><b>${escapar(c.nome)}</b>${c.usuario ? ` <small>@${escapar(c.usuario)}</small>` : ''}</span>
        <span class="tg-acoes"><button class="btn btn-escuro btn-mini" onclick="tgIncluir(${i})">Incluir</button></span></li>`).join('')
      : '<li class="tg-cand tg-cand-msg">Ninguém novo apareceu. Peça para a pessoa abrir a conversa com o robô e tocar em “Iniciar” (ou mandar um “oi”), e tente de novo.</li>');
  }catch(e){ ul.querySelectorAll('.tg-cand').forEach(x=>x.remove()); ul.insertAdjacentHTML('beforeend', `<li class="tg-cand tg-cand-msg erro">${escapar(e.message)}</li>`); }
}
let tgConversasLista = [];
function tgIncluir(i){
  const c = tgConversasLista[i]; if(!c) return;
  pedirConfirmacao(`${c.nome} vai receber o resumo completo do dia (com lucro e custo) às ${(tgStatus && tgStatus.horaEnvio) || 23}h. Confirmar?`, async ()=>{
    try{ await syncReq('POST', '/resumo/destino', { id:String(c.id), nome:c.nome, usuario:c.usuario||'' });
      toast(`${c.nome} incluído(a). Uma mensagem de confirmação foi enviada no Telegram.`); registrarLog('sistema', 'Resumo do Telegram: pessoa incluída', c.nome); tgRender(); }
    catch(e){ toast(e.message); }
  }, 'Incluir no resumo diário', 'Incluir', 'Voltar');
}
function tgTirar(id){
  const d = ((tgStatus && tgStatus.destinos) || []).find(x=>String(x.id)===String(id)); if(!d) return;
  pedirConfirmacao(`Parar de enviar o resumo do dia para ${d.nome}? A pessoa recebe um aviso no Telegram.`, async ()=>{
    try{ await syncReq('DELETE', '/resumo/destino', { id:String(id) }); toast(`${d.nome} não recebe mais o resumo.`); registrarLog('sistema', 'Resumo do Telegram: pessoa retirada', d.nome); tgRender(); }
    catch(e){ toast(e.message); }
  }, 'Parar de enviar', 'Parar de enviar', 'Voltar');
}
async function tgTeste(){
  try{ const r = await syncReq('POST', '/resumo/teste'); toast((r.falhas||[]).length ? `Teste enviado, menos para: ${r.falhas.join(', ')}.` : `Teste enviado para ${r.pessoas||1} ${(r.pessoas||1)===1?'pessoa':'pessoas'}.`); }catch(e){ toast(e.message); }
}
async function tgEnviarHoje(){
  try{
    await resumoPublicarAgora();
    const r = await syncReq('POST', '/resumo/enviar', { dia:hoje(), texto:resumoTextoDia(hoje()), html:true });
    toast((r.igual ? 'O resumo de hoje já está no Telegram, igual.' : r.editado ? 'Resumo de hoje atualizado no Telegram.' : 'Resumo de hoje enviado no Telegram.')
      + ((r.falhas||[]).length ? ` Não foi para: ${r.falhas.join(', ')}.` : ''));
    registrarLog('sistema', 'Resumo do Telegram enviado agora', fmtData(hoje()));
    tgRender();
  }catch(e){ toast(e.message); }
}
/* =========================================================
   EXPORTAR PARA EXCEL (.xlsx) — 2.23.0
   Gera o arquivo no próprio aparelho (sem internet e sem biblioteca): um .zip "sem compressão" com os XML
   do formato do Excel. Aba "Movimentações" (o que está na tela do Histórico: período e filtros) e aba "Resumo".
   Caixa: sem custo e sem lucro.
   ========================================================= */
let hxLinhasTela = [];
const XL_CRC = (()=>{ const t = new Uint32Array(256); for(let n=0;n<256;n++){ let c=n; for(let k=0;k<8;k++) c = c&1 ? 0xEDB88320^(c>>>1) : c>>>1; t[n]=c>>>0; } return t; })();
function xlCrc(b){ let c = 0xFFFFFFFF; for(let i=0;i<b.length;i++) c = XL_CRC[(c^b[i])&0xFF]^(c>>>8); return (c^0xFFFFFFFF)>>>0; }
function xlZip(arquivos){   // [{nome, texto}] → Blob .zip (método "stored")
  const enc = new TextEncoder(), partes = [], central = [];
  let pos = 0;
  const u16 = v=>[v&255,(v>>8)&255], u32 = v=>[v&255,(v>>>8)&255,(v>>>16)&255,(v>>>24)&255];
  arquivos.forEach(a=>{
    const nome = enc.encode(a.nome), dados = enc.encode(a.texto), crc = xlCrc(dados);
    const cab = new Uint8Array([...u32(0x04034b50),...u16(20),...u16(0x0800),...u16(0),...u16(0),...u16(0x21),...u32(crc),...u32(dados.length),...u32(dados.length),...u16(nome.length),...u16(0)]);
    partes.push(cab, nome, dados);
    central.push(new Uint8Array([...u32(0x02014b50),...u16(20),...u16(20),...u16(0x0800),...u16(0),...u16(0),...u16(0x21),...u32(crc),...u32(dados.length),...u32(dados.length),...u16(nome.length),...u16(0),...u16(0),...u16(0),...u16(0),...u32(0),...u32(pos)]), nome);
    pos += cab.length + nome.length + dados.length;
  });
  const tamCentral = central.reduce((s,x)=>s+x.length,0);
  const fim = new Uint8Array([...u32(0x06054b50),...u16(0),...u16(0),...u16(arquivos.length),...u16(arquivos.length),...u32(tamCentral),...u32(pos),...u16(0)]);
  return new Blob([...partes, ...central, fim], { type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
const xlEsc = t=>String(t==null?'':t).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g,'');
function xlCol(i){ let s = ''; i++; while(i>0){ const r = (i-1)%26; s = String.fromCharCode(65+r) + s; i = Math.floor((i-1)/26); } return s; }
function xlDataSerial(iso){ const [a,m,d] = iso.split('-').map(Number); return (Date.UTC(a,m-1,d) - Date.UTC(1899,11,30))/86400000; }
/* célula: {v, t:'s'|'n'|'d'|'r'(R$)|'p'(%), b:negrito} → XML. Estilos: 0 normal, 1 cabeçalho, 2 R$, 3 data, 4 R$ negrito, 5 negrito, 6 %, 7 título */
function xlCelula(ref, c){
  if(c==null || c.v==null || c.v==='') return '';
  const est = c.titulo ? 7 : c.cab ? 1 : c.t==='r' ? (c.b?4:2) : c.t==='d' ? 3 : c.t==='p' ? 6 : c.b ? 5 : 0;
  if(c.t==='n' || c.t==='r' || c.t==='d' || c.t==='p') return `<c r="${ref}" s="${est}"><v>${c.t==='d' ? xlDataSerial(c.v) : Number(c.v)}</v></c>`;
  return `<c r="${ref}" s="${est}" t="inlineStr"><is><t xml:space="preserve">${xlEsc(c.v)}</t></is></c>`;
}
function xlPlanilha(linhas, larguras, opcoes){
  opcoes = opcoes || {};
  const cols = larguras.map((w,i)=>`<col min="${i+1}" max="${i+1}" width="${w}" customWidth="1"/>`).join('');
  const rows = linhas.map((l,r)=>`<row r="${r+1}">${(l||[]).map((c,ci)=>xlCelula(xlCol(ci)+(r+1), c)).join('')}</row>`).join('');
  const congela = opcoes.congelar ? '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' : '<sheetViews><sheetView workbookViewId="0"/></sheetViews>';
  const filtro = opcoes.filtro && linhas.length>1 ? `<autoFilter ref="A1:${xlCol(larguras.length-1)}${linhas.length}"/>` : '';
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${congela}<cols>${cols}</cols><sheetData>${rows}</sheetData>${filtro}</worksheet>`;
}
function xlArquivo(abas){   // [{nome, xml}]
  const wb = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${abas.map((a,i)=>`<sheet name="${xlEsc(a.nome)}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('')}</sheets>${abas.some(a=>a.filtroRef) ? `<definedNames>${abas.map((a,i)=>a.filtroRef ? `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">'${xlEsc(a.nome)}'!${a.filtroRef}</definedName>` : '').join('')}</definedNames>` : ''}</workbook>`;
  const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${abas.map((a,i)=>`<Relationship Id="rId${i+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join('')}<Relationship Id="rId${abas.length+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;
  const estilos = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="3"><numFmt numFmtId="164" formatCode="&quot;R$&quot; #,##0.00;[Red]&quot;-R$&quot; #,##0.00"/><numFmt numFmtId="165" formatCode="dd/mm/yyyy"/><numFmt numFmtId="166" formatCode="0.0%"/></numFmts>
<fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="14"/><name val="Calibri"/></font></fonts>
<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF7C600"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="8"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="164" fontId="1" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="166" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
  const tipos = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${abas.map((a,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`;
  const raiz = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
  return xlZip([{ nome:'[Content_Types].xml', texto:tipos }, { nome:'_rels/.rels', texto:raiz }, { nome:'xl/workbook.xml', texto:wb },
    { nome:'xl/_rels/workbook.xml.rels', texto:rels }, { nome:'xl/styles.xml', texto:estilos }, ...abas.map((a,i)=>({ nome:`xl/worksheets/sheet${i+1}.xml`, texto:a.xml }))]);
}
function exportarExcel(){
  if(!hxLinhasTela.length){ toast('Não há movimentações na tela para exportar.'); return; }
  const semLucro = nivelAtual()==='caixa';
  const custos = custosFIFO();
  // por dia, para o combo/kit virar uma linha só (como no Histórico)
  const porDia = {}; hxLinhasTela.forEach(l=>{ (porDia[l.data] = porDia[l.data] || []).push(l); });
  const ents = Object.keys(porDia).sort().flatMap(d=>entradasCopia(porDia[d], custos));
  // aba Movimentações
  const cab = ['Data','Hora','Movimentação','Produto','Marca','Categoria','Qtd','Valor'].concat(semLucro ? [] : ['Custo','Lucro']).concat(['Pagamento','Observação']);
  const linhas = [cab.map(v=>({ v, cab:true }))];
  ents.forEach(e=>{
    const m = e.m, venda = e.venda;
    const k = e.k, fiado = venda && k<1 ? `Venda de ${fmtBRL(e.valor)}: ${fmtBRL(cent(e.valor*(1-k)))} ${e.pendAberta ? 'a receber' : e.recebidaEm ? 'recebido em '+fmtData(e.recebidaEm) : 'a receber'}` : '';
    const l = [{ v:e.data, t:'d' }, { v:m.hora||'' }, { v:rotuloMov(m) }, { v:e.nome }, { v:e.marca||'' }, { v:e.categoria||'' }, { v:e.qtd, t:'n' },
      e.valor==null ? null : { v:cent(e.valor*k), t:'r' }];
    if(!semLucro) l.push(venda ? { v:cent(e.custo*k), t:'r' } : null, venda ? { v:cent(e.lucro*k), t:'r' } : null);
    l.push({ v: venda ? textoPagamentos(m) + trocoSufixo(m) : '' }, { v:[fiado, m.obs||''].filter(Boolean).join(' · ') });
    linhas.push(l);
  });
  const larg = [12,8,14,46,16,18,7,14].concat(semLucro ? [] : [14,14]).concat([28,34]);
  const abaMov = { nome:'Movimentações', xml:xlPlanilha(linhas, larg, { congelar:true, filtro:true }), filtroRef:`$A$1:$${xlCol(larg.length-1)}$${linhas.length}` };
  // aba Resumo
  const vendas = ents.filter(e=>e.venda), aqs = ents.filter(e=>!e.venda && e.m.tipo==='entrada' && !e.m.inicial && !e.m.devolucao);
  const sk = (lista, c)=> lista.reduce((t,e)=>t + (e[c]||0)*e.k, 0);   // 2.26.0: só a parte que conta no dia (fiado: no recebimento)
  const fat = cent(sk(vendas,'valor')), custo = cent(sk(vendas,'custo')), lucro = cent(fat - custo), aq = cent(-soma(aqs,'valor'));
  const R = [[{ v:'China Engine · Movimentações · ' + rotuloPeriodo(), titulo:true }], [],
    [{ v:'Faturamento', b:true }, { v:fat, t:'r' }]];
  if(!semLucro) R.push([{ v:'Custo das vendas', b:true }, { v:custo, t:'r' }], [{ v:'Lucro bruto', b:true }, { v:lucro, t:'r', b:true }], [{ v:'Margem', b:true }, { v:fat>0 ? lucro/fat : 0, t:'p' }]);
  if(!semLucro && aqs.length) R.push([{ v:'Aquisições', b:true }, { v:aq, t:'r' }]);
  R.push([], [{ v:'Por forma de pagamento', cab:true }, { v:'Vendas', cab:true }, { v:'Valor', cab:true }]);
  const pag = {};
  vendas.filter(e=>e.k>0).forEach(e=>{ const mp = e.k<1 ? semAReceber(e.m) : e.m; partesPagamento(mp).forEach(({id, frac})=>{ if(id==='areceber') return; const k = id==='outros' ? nomePagamentoDe('outros', mp) : (id ? nomePagamento(id) : 'Não informada'); pag[k] = pag[k] || { n:new Set(), v:0 }; pag[k].n.add(e.m.vendaId || e.m.id); pag[k].v += (e.valor||0)*e.k*frac; }); });
  Object.entries(pag).sort((a,b)=>b[1].v-a[1].v).forEach(([k,x])=>R.push([{ v:k }, { v:x.n.size, t:'n' }, { v:cent(x.v), t:'r' }]));
  R.push([], [{ v:'Por dia', cab:true }, { v:'Vendas', cab:true }].concat(semLucro ? [] : [{ v:'Lucro', cab:true }, { v:'Aquisições', cab:true }]));
  Object.keys(porDia).sort().forEach(d=>{
    const es = ents.filter(e=>e.data===d), vs = es.filter(e=>e.venda);
    const linha = [{ v:d, t:'d' }, { v:cent(sk(vs,'valor')), t:'r' }];
    if(!semLucro) linha.push({ v:cent(sk(vs,'lucro')), t:'r' }, { v:cent(-soma(es.filter(e=>!e.venda && e.m.tipo==='entrada' && !e.m.inicial && !e.m.devolucao),'valor')), t:'r' });
    R.push(linha);
  });
  const abaRes = { nome:'Resumo', xml:xlPlanilha(R, [28,16,16,16]) };
  const blob = xlArquivo([abaMov, abaRes]);
  // nome sem acentos: alguns navegadores trocam o nome com acento por "download"
  const nome = `China Engine - Movimentacoes - ${rotuloPeriodo()}.xlsx`.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[\\/:*?"<>|]/g,'-');
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nome;
  document.body.appendChild(a); a.click(); setTimeout(()=>{ URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  registrarLog('sistema', 'Exportou para Excel', `${rotuloPeriodo()} · ${ents.length} linha(s)`);
  toast('Planilha baixada.');
}
/* Copiar só uma movimentação ou uma venda (2.23.0): botão em cada linha/bloco do Histórico */
let hxBlocos = [];
function copiarBlocoHistorico(i, ev){
  if(ev){ ev.stopPropagation(); ev.preventDefault(); }
  const itens = hxBlocos[i]; if(!itens || !itens.length) return;
  semMascara = true;   // valores reais, mesmo com o "olho" fechado
  try{
    const semLucro = nivelAtual()==='caixa';
    const ents = entradasCopia(itens), m0 = itens[0].m;
    const cab = `${rotuloMov(m0)} · ${fmtData(itens[0].data)}${m0.hora ? ' às '+m0.hora : ''}`;
    const linhas = [cab, ...ents.map(e=>linhaCopia(e, semLucro))];
    if(ents.length>1) linhas.push(totalCopia(ents, semLucro, 'Total'));
    if(m0.obs) linhas.push('Obs.: ' + m0.obs);
    copiarTexto(linhas.filter(Boolean).join('\n'), 'Copiado.');
  } finally { semMascara = false; }
}
function copiarTexto(texto, aviso){
  const ok = ()=>toast(aviso || 'Copiado.');
  const reserva = ()=>{   // navegadores sem a API de área de transferência
    const t = document.createElement('textarea'); t.value = texto; t.style.position = 'fixed'; t.style.opacity = '0';
    document.body.appendChild(t); t.select();
    try{ document.execCommand('copy'); ok(); }catch(e){ toast('Não foi possível copiar neste navegador.'); }
    t.remove();
  };
  if(navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(texto).then(ok, reserva); else reserva();
}

/* Toque e segure genérico (mouse e toque) */
function toqueLongo(el, aoSegurar){
  let t = null;
  const iniciar = ()=>{ el._segurou = false; t = setTimeout(()=>{ t=null; el._segurou = true; aoSegurar(); }, 500); };
  const cancelar = ()=>{ if(t){ clearTimeout(t); t=null; } };
  el.addEventListener('mousedown', iniciar);
  el.addEventListener('touchstart', iniciar, {passive:true});
  ['mouseup','mouseleave','touchend','touchmove','touchcancel'].forEach(ev=>el.addEventListener(ev, cancelar));
  el.addEventListener('contextmenu', e=>e.preventDefault());
}

/* =========================================================
   EDITAR MOVIMENTAÇÃO (histórico) — exige senha do gerente
   Sobrescreve a movimentação original.
   ========================================================= */
let editMov = null;
function pedirEdicaoMov(pid, mid){
  const p = prod(pid); const m = p && p.movimentacoes.find(x=>x.id===mid);
  if(!m) return;
  if(m.vendaId){ pedirEdicaoVenda(m.vendaId); return; }   // 2.26.0: item de venda não é editado sozinho
  if(ehCompra(m) && m.loteId){ pedirEdicaoCompra(m.loteId); return; }   // 2.27.0: compra também (a compra inteira)
  if(nivelAtual()==='consulta') return;
  senhaSeNaoGerente(()=>abrirEdicaoMov(pid, mid),
    `Editar ${m.tipo==='entrada'?'a entrada':'a saída'} de ${m.qtd} un. de “${p.nome}” (${fmtData(m.data)}). Digite a senha do gerente ou do administrador.`);
}
function abrirEdicaoMov(pid, mid){
  atualizarListaFornecedores();
  const p = prod(pid), m = p.movimentacoes.find(x=>x.id===mid);
  editMov = { pid, mid };
  const ent = m.tipo==='entrada';
  const motivos = (m.motivo==='Venda' ? ['Venda'] : []).concat(['Perda / avaria','Ajuste','Incorporado à loja','Outros'], m.motivo==='Devolução' ? ['Devolução'] : [], m.motivo==='A receber' ? ['A receber'] : []);   // 2.26.0: "A receber" só no PDV (registros antigos continuam)   // 2.24.0: devolução agora é pelo PDV
  const valorSaida = (m.motivo==='Venda' || (m.motivo==='A receber' && m.recebido)) ? (m.precoVenda??'') : '';
  document.getElementById('corpoEditMov').innerHTML = `
    <p style="margin-bottom:14px"><span class="hx-tag ${classeMov(m)}">${escapar(rotuloMov(m))}</span> <b>${escapar(p.nome)}</b>${p.marca?` <span style="color:var(--texto-sec)">· ${escapar(p.marca)}</span>`:''}</p>
    <div class="linha-campos">
      <div class="campo"><label>Data</label><input type="date" id="emData" value="${m.data}"></div>
      <div class="campo"><label>Quantidade</label><input type="number" id="emQtd" min="1" value="${m.qtd}"></div>
    </div>
    ${temVariacoes(p) || varDe(p, m.var) ? `<div class="campo"><label>${escapar(varRotulo(p))}</label>${varSelectHtml(p, 'emVar', varChave(p, m), false)}</div>` : ''}
    ${ent ? `
    <div class="campo"><label>Custo por unidade (R$)</label><input type="number" id="emValor" min="0" step="0.01" value="${m.custoUnit}"></div>
    ${m.devolucao ? `<p class="dica" style="margin:-6px 0 12px">Devolução feita no PDV (crédito de ${fmtBRL(m.valorCredito||0)}). O custo é o custo médio do produto no dia; ele volta para o estoque com esse custo.</p>`
      : m.inicial ? '<p class="dica" style="margin:-6px 0 12px">Inventário: mercadoria que já estava na loja. Conta no estoque, no custo e no lucro, mas fica fora do saldo do dia.</p>'
      : `<div class="campo"><label>Fornecedor</label><input type="text" id="emForn" list="listaFornecedores" value="${escapar(m.fornecedor||'')}" placeholder="Não informado"></div>`}
    ` : `
    <div class="campo"><label>Motivo</label>
      <select id="emMotivo" onchange="ajustarEdicaoMov()">${motivos.map(x=>`<option ${x===m.motivo?'selected':''}>${x}</option>`).join('')}</select></div>
    <div class="campo" id="emCampoValor"><label id="emValorLabel">Preço de venda (un.)</label>
      <input type="number" id="emValor" min="0" step="0.01" value="${valorSaida}"></div>
    <div class="campo" id="emCampoPag"><label>Forma de pagamento</label>
      ${campoPagamento('emPag', m.pagamento||'', m)}</div>
    <div class="campo" id="emCampoOutros"><label>Descreva o motivo</label>
      <input type="text" id="emMotivoTexto" value="${escapar(m.motivoTexto||'')}"></div>
    <div class="campo" id="emCampoRecebido"><label style="display:flex;align-items:center;gap:8px;font-weight:600">
      <input type="checkbox" id="emRecebido" style="width:auto" ${m.recebido?'checked':''} onchange="ajustarEdicaoMov()"> Já recebido</label></div>
    `}
    <div class="campo campo-obs"><label>Observação (opcional)</label>
      <textarea id="emObs" maxlength="200" rows="2" placeholder="Ex: produto veio com a caixa amassada">${escapar(m.obs||'')}</textarea></div>
    <div class="rodape-modal">
      <button class="btn btn-claro" onclick="fecharModal('modalEditMov')">Cancelar</button>
      <button class="btn btn-amarelo" onclick="salvarEdicaoMov()">Salvar alterações</button>
    </div>
    <div class="em-perigo">
      <div><b>Excluir movimentação</b>
        <small>Apaga este registro de vez e ${ent?`<b>tira ${m.qtd} un.</b> do estoque`:`<b>devolve ${m.qtd} un.</b> ao estoque`}. Recomendado: baixe um backup antes.</small></div>
      <div class="em-perigo-acoes">
        <button class="btn btn-claro btn-mini" onclick="exportar()">↓ Backup</button>
        <button class="btn btn-vermelho btn-mini" onclick="excluirMovimentacao()">Excluir</button>
      </div>
    </div>`;
  abrir('modalEditMov');
  ajustarEdicaoMov();
}
function ajustarEdicaoMov(){
  const sel = document.getElementById('emMotivo');
  if(!sel) return;
  const mot = sel.value, rec = document.getElementById('emRecebido').checked;
  document.getElementById('emCampoOutros').style.display   = mot==='Outros' ? 'block' : 'none';
  document.getElementById('emCampoRecebido').style.display = mot==='A receber' ? 'block' : 'none';
  const mostraValor = mot==='Venda' || (mot==='A receber' && rec);
  document.getElementById('emCampoValor').style.display = mostraValor ? 'block' : 'none';
  document.getElementById('emCampoPag').style.display = mostraValor ? 'block' : 'none';
  document.getElementById('emValorLabel').textContent = mot==='Venda' ? 'Preço de venda (un.)' : 'Valor recebido (un.)';
}
/* Excluir movimentação: só a partir da edição (já passou pela senha do gerente) e com dupla confirmação */
function excluirMovimentacao(){
  const p = prod(editMov.pid), m = p.movimentacoes.find(x=>x.id===editMov.mid);
  if(!m) return;
  const ent = m.tipo==='entrada';
  const est = estoqueDe(p), depois = ent ? est - m.qtd : est + m.qtd;
  if(depois < 0){
    mostrarAviso('Não é possível excluir',
      `<p>Excluir ${m.inicial?'esta entrada de inventário':'esta aquisição'} de <b>${m.qtd} un.</b> deixaria o estoque de “${escapar(p.nome)}” negativo (${depois} un.), porque parte dessas unidades já saiu.</p>
       <p style="margin-top:10px;color:var(--texto-sec);font-size:14px">Se o registro está errado, edite a quantidade em vez de excluir.</p>`);
    return;
  }
  const desc = `${ent?(m.inicial?'a entrada de inventário':'a aquisição'):'a saída “'+rotuloMov(m)+'”'} de ${m.qtd} un. de “${p.nome}” (${fmtData(m.data)})`;
  // 1ª confirmação: o efeito no estoque
  pedirConfirmacao(
    `Excluir ${desc}? Isso altera o estoque: ele passa de ${est} para ${depois} un.` +
    (ent ? ' O custo médio e a composição do estoque também mudam.' : ' Os números de vendas e lucro das Métricas também mudam.') +
    ' Recomendamos baixar um backup antes (botão “↓ Backup” na tela de edição ou em Configurações).',
    ()=>{
      // 2ª confirmação: ação irreversível
      pedirConfirmacao(
        `Tem certeza? A exclusão é definitiva e não pode ser desfeita no app — só restaurando um backup. Confirmar a exclusão d${desc}?`,
        ()=>{
          p.movimentacoes = p.movimentacoes.filter(x=>x.id!==m.id);
          registrarLog('exclusao', 'Movimentação excluída', desc.replace(/^(a |à )/,''), valorMov(m) ? Math.abs(valorMov(m).total) : null, m.vendaId);
          salvar(); fechar('modalEditMov');
          render(); renderViewAtual(); if(aberto('modalMov')) renderMov();
          mostrarAviso('Movimentação excluída',
            `<p>O estoque de “${escapar(p.nome)}” agora é de <b>${estoqueDe(p)} un.</b></p>
             <p style="margin-top:10px;color:var(--texto-sec);font-size:14px">Recomendamos baixar um backup agora, para guardar os dados já com essa alteração.</p>
             <p style="margin-top:12px"><button class="btn btn-claro btn-mini" onclick="exportar()">↓ Baixar backup agora</button></p>`);
        }, 'Confirmar exclusão definitiva');
    }, 'Excluir movimentação');
}
function salvarEdicaoMov(){
  const p = prod(editMov.pid), m = p.movimentacoes.find(x=>x.id===editMov.mid);
  const data = val('emData'), qtd = parseInt(val('emQtd'));
  if(!data){ toast('Informe a data.'); return; }
  if(dataFutura(data)) return;
  if(!qtd || qtd<1){ toast('Informe a quantidade.'); return; }
  const novo = { data, qtd };
  if(m.tipo==='entrada'){
    const c = parseFloat(val('emValor'));
    if(isNaN(c)||c<0){ toast('Informe o custo por unidade.'); return; }
    novo.custoUnit = c;
    novo.fornecedor = (m.inicial || m.devolucao) ? (m.fornecedor||'') : val('emForn').trim();
  } else {
    const mot = val('emMotivo');
    novo.motivo = mot;
    if(mot==='Venda'){
      const v = parseFloat(val('emValor'));
      if(isNaN(v)||v<0){ toast('Informe o preço de venda.'); return; }
      novo.precoVenda = v;
      const pgL = lerCampoPagamento('emPag'); if(!pgL) return;
      if(pgL.pagamento) novo.pagamento = pgL.pagamento; if(pgL.pagamentoOutro) novo.pagamentoOutro = pgL.pagamentoOutro;
    } else if(mot==='A receber'){
      if(document.getElementById('emRecebido').checked){
        const v = parseFloat(val('emValor'));
        if(isNaN(v)||v<0){ toast('Informe o valor recebido.'); return; }
        novo.precoVenda = v; novo.recebido = true;
        const pgL = lerCampoPagamento('emPag'); if(!pgL) return;
        if(pgL.pagamento) novo.pagamento = pgL.pagamento; if(pgL.pagamentoOutro) novo.pagamentoOutro = pgL.pagamentoOutro;
      } else { novo.precoVenda = 0; novo.recebido = false; }
    } else if(mot==='Outros'){
      const txt = val('emMotivoTexto').trim();
      if(!txt){ toast('Descreva o motivo.'); return; }
      novo.motivoTexto = txt;
    }
  }
  // o estoque não pode ficar negativo com a alteração
  const deltaAntes = m.tipo==='entrada' ? m.qtd : -m.qtd;
  const deltaDepois = m.tipo==='entrada' ? qtd : -qtd;
  if(estoqueDe(p) - deltaAntes + deltaDepois < 0){
    toast('Essa alteração deixaria o estoque negativo.'); return;
  }
  // 2.38.0: variação (o estoque de cada uma também não pode ficar negativo)
  const emVar = document.getElementById('emVar'), vAntes = varChave(p, m), vNova = emVar ? emVar.value : vAntes;
  if(emVar){
    const depoisV = vid=>estoqueVar(p, vid) - (vid===vAntes ? deltaAntes : 0) + (vid===vNova ? deltaDepois : 0);
    const neg = [vAntes, vNova].find(vid=>depoisV(vid)<0 && depoisV(vid)<estoqueVar(p, vid));
    if(neg!==undefined){ toast(`Essa alteração deixaria o estoque de ${varNome(p, neg) || 'Não definido'} negativo.`); return; }
  }
  // sobrescreve no lugar (mantém o id da movimentação)
  const antesEst = estoquesAntes([p.id]);
  const antesTxt = `${m.qtd} un.${m.tipo==='entrada' ? ' a '+brl(m.custoUnit) : m.precoVenda ? ' a '+brl(m.precoVenda) : ''}`;
  m.data = novo.data; m.qtd = novo.qtd;
  if(m.tipo==='entrada'){ m.custoUnit = novo.custoUnit; if(novo.fornecedor) m.fornecedor = novo.fornecedor; else delete m.fornecedor; }
  else {
    // preço alterado na edição: o registro do desconto do PDV deixa de valer
    if(!('precoVenda' in novo) || Math.abs((novo.precoVenda||0)-(m.precoVenda||0))>0.004){ delete m.precoCheio; delete m.desconto; }
    ['precoVenda','motivoTexto','recebido','dataRecebimento','pagamento','pagamentoOutro'].forEach(k=>{ if(!(k in novo)) delete m[k]; });
    Object.assign(m, novo);
    if(m.pagamento!=='varios') delete m.pagamentos;   // trocou para uma forma só
    if(m.recebido && !m.dataRecebimento) m.dataRecebimento = hoje();
    if(m.recebido===false) delete m.recebido;
  }
  if(emVar && vNova!==vAntes) varAtribuir(m, vNova);
  const obsAntes = m.obs||'', obsNova = val('emObs').trim();
  if(obsNova!==obsAntes) aplicarObs(m, obsNova);
  registrarLog('edicao', 'Movimentação editada', `${nomeVar(p, m.var)}${emVar && vNova!==vAntes ? ` (${varRotulo(p).toLowerCase()}: ${varNome(p, vAntes) || 'Não definido'} → ${varNome(p, vNova) || 'Não definido'})` : ''} · ${rotuloMov(m)} de ${fmtData(m.data)} · ${antesTxt} → ${m.qtd} un.${m.tipo==='entrada' ? ' a '+brl(m.custoUnit) : m.precoVenda ? ' a '+brl(m.precoVenda) : ''}${obsNova!==obsAntes ? ' · observação '+(obsNova ? 'alterada' : 'apagada') : ''}`, null, m.vendaId);
  salvar(); fechar('modalEditMov');
  render(); renderHistorico(); if(aberto('modalMov')) renderMov();
  toast('Movimentação atualizada.');
  avisarEstoqueBaixo(antesEst);
}

/* =========================================================
   CATEGORIAS (criar / editar / remover)
   ========================================================= */
let catEditando = null;
/* Ordem das categorias (2.11.0): alfabética por padrão; depois que alguém arrasta, vale a ordem escolhida
   (estado.config.catOrdemPersonalizada). A ordem vale para todas as listas de categorias do app. */
function ordenarCategorias(e){
  e = e || estado;
  if(!Array.isArray(e.categorias) || (e.config && e.config.catOrdemPersonalizada)) return;
  e.categorias.sort((a,b)=>a.localeCompare(b,'pt-BR',{sensitivity:'base'}));
}
function categoriasAlfabetica(){
  estado.config = estado.config || {};
  delete estado.config.catOrdemPersonalizada;
  ordenarCategorias(); salvar(); renderCategorias(); render(); toast('Categorias em ordem alfabética.');
}
/* Arrastar pela alça ⠿ (mouse e toque): a linha acompanha o dedo e as outras abrem espaço */
function catArrastar(ev){
  const li = ev.target.closest('li'), ul = li && li.parentElement; if(!li) return;
  ev.preventDefault();
  const corpo = ul.closest('.modal-corpo');
  li.classList.add('arrastando');
  const mover = e=>{
    const y = e.clientY;
    const outros = [...ul.children].filter(x=>x!==li);
    const antes = outros.find(x=>{ const r = x.getBoundingClientRect(); return y < r.top + r.height/2; });
    ul.insertBefore(li, antes || null);
    if(corpo){ const r = corpo.getBoundingClientRect(); if(y < r.top+40) corpo.scrollTop -= 12; else if(y > r.bottom-40) corpo.scrollTop += 12; }
  };
  const soltar = ()=>{
    document.removeEventListener('pointermove', mover);
    document.removeEventListener('pointerup', soltar); document.removeEventListener('pointercancel', soltar);
    li.classList.remove('arrastando');
    const nova = [...ul.children].map(x=>estado.categorias[+x.dataset.i]).filter(c=>c!==undefined);
    if(nova.length!==estado.categorias.length || nova.every((c,i)=>c===estado.categorias[i])){ renderCategorias(); return; }
    estado.categorias = nova;
    estado.config = estado.config || {}; estado.config.catOrdemPersonalizada = true;
    salvar(); renderCategorias(); render(); toast('Ordem das categorias salva.');
  };
  document.addEventListener('pointermove', mover);
  document.addEventListener('pointerup', soltar); document.addEventListener('pointercancel', soltar);
}
/* Categorias são gerenciadas só em Configurações (bloco "Categorias de produtos") */
function abrirCategorias(){
  catEditando = null; renderCategorias();
  document.getElementById('cfgNovaCat').value = '';
  abrir('modalCategorias');
  setTimeout(()=>document.getElementById('cfgNovaCat').focus(), 80);
}
function fecharCategorias(){ catEditando = null; fechar('modalCategorias'); renderConfig(); }
function renderCategorias(){
  const ativa = document.getElementById('cfgListaCat');
  if(!ativa) return;
  const total = document.getElementById('cfgCatTotal');
  if(total) total.textContent = `${estado.categorias.length} categoria(s)`;
  if(!estado.categorias.length){ ativa.innerHTML = '<li class="cat-vazia">Nenhuma categoria cadastrada.</li>'; return; }
  ativa.innerHTML = estado.categorias.map((c,i)=>{
    const n = estado.produtos.filter(p=>p.categoria===c).length;
    const vNome = catVariacao(c);
    if(catEditando===i){
      // 2.38.0: variações por categoria (chave + nome da variação)
      return `<li class="cat-editando">
        <input type="text" id="catInput" value="${escapar(c)}" style="flex:1;padding:7px 9px;border:1px solid var(--borda);border-radius:8px;font-size:14px" oninput="this.value=sanitizarCategoria(this.value)" onkeydown="if(event.key==='Enter')salvarEdicaoCategoria(${i});if(event.key==='Escape'){catEditando=null;renderCategorias()}">
        <div class="cat-var">
          <div class="cat-var-linha"><span>Usar variações</span>
            <label class="sbx-chave"><input type="checkbox" id="catVarLiga" ${vNome?'checked':''} onchange="catVarAlternar(this)"><i></i><span id="catVarRot">${vNome?'Ligado':'Desligado'}</span></label></div>
          <div class="cat-var-nome" id="catVarCampo" ${vNome?'':'hidden'}><label for="catVarNome">Nome da variação</label>
            <input type="text" id="catVarNome" maxlength="24" value="${escapar(vNome||'')}" placeholder="Ex: Personagem, Cor, Tamanho" onkeydown="if(event.key==='Enter')salvarEdicaoCategoria(${i})"></div>
          <p class="dica">Os produtos desta categoria podem ter ${vNome ? escapar(plural(vNome).toLowerCase()) : 'variações'} com estoque próprio. O PDV pergunta qual saiu.</p>
        </div>
        <div class="cat-var-acoes"><button class="btn btn-amarelo btn-mini" onclick="salvarEdicaoCategoria(${i})">Salvar</button>
        <button class="btn btn-claro btn-mini" onclick="catEditando=null;renderCategorias()">Cancelar</button></div>
      </li>`;
    }
    return `<li data-i="${i}"><span class="cat-alca" onpointerdown="catArrastar(event)" title="Arraste para mudar a ordem" aria-label="Arrastar">⠿</span><span class="cat-nome">${escapar(c)}<small>${n ? n+(n===1?' produto':' produtos') : 'sem produtos'}${vNome ? ' · usa '+escapar(plural(vNome).toLowerCase()) : ''}</small></span>
      <button class="btn btn-claro btn-mini" onclick="catEditando=${i};renderCategorias()">Editar</button>
      <button class="btn btn-claro btn-mini" onclick="removerCategoriaIdx(${i})" ${n?'disabled title="Em uso por produtos: mova os produtos para outra categoria antes de remover" style="opacity:.4"':''}>Remover</button></li>`;
  }).join('');
  if(catEditando!==null){ const inp=document.getElementById('catInput'); if(inp) setTimeout(()=>inp.focus(),30); }
  const alf = document.getElementById('catAlfabetica');
  if(alf) alf.hidden = !(estado.config && estado.config.catOrdemPersonalizada);
}
function adicionarCategoria(){
  const campo = document.getElementById('cfgNovaCat');
  const v = sanitizarCategoria(campo.value).trim();
  if(!v){ toast('Informe um nome válido.'); return; }
  if(estado.categorias.some(c=>c.toLowerCase()===v.toLowerCase())){ toast('Essa categoria já existe.'); return; }
  estado.categorias.push(v);   // ordem personalizada: a nova entra no fim; senão, em ordem alfabética
  ordenarCategorias();
  campo.value='';
  registrarLog('ajuste', 'Categoria criada', v);
  salvar(); renderCategorias(); render(); toast('Categoria adicionada.');
}
/* 2.38.0: liga/desliga as variações na edição da categoria (só grava no Salvar) */
function catVarAlternar(cb){
  const c = estado.categorias[catEditando];
  if(!cb.checked && c){
    const ps = produtosComVariacoes(c);
    if(ps.length){
      cb.checked = true;
      toast(`Não dá para desligar: ${ps.length===1 ? 'o produto' : ps.length+' produtos, como'} “${ps[0].nome}” ${ps.length===1?'tem':'têm'} ${(catVariacao(c)||'variação').toLowerCase()}s. Tire as variações desses produtos antes.`);
      return;
    }
  }
  document.getElementById('catVarRot').textContent = cb.checked ? 'Ligado' : 'Desligado';
  document.getElementById('catVarCampo').hidden = !cb.checked;
  if(cb.checked) setTimeout(()=>{ const el = document.getElementById('catVarNome'); if(el) el.focus(); }, 30);
}
function salvarEdicaoCategoria(i){
  const antigo = estado.categorias[i];
  const novo = sanitizarCategoria(document.getElementById('catInput').value).trim();
  if(!novo){ toast('Informe um nome válido.'); return; }
  // variações (2.38.0)
  const liga = document.getElementById('catVarLiga'), vAntes = catVariacao(antigo);
  const vNovo = liga && liga.checked ? (document.getElementById('catVarNome').value||'').replace(/\s{2,}/g,' ').trim().slice(0,24) : '';
  if(liga && liga.checked && !vNovo){ toast('Dê um nome à variação (ex: Personagem).'); document.getElementById('catVarNome').focus(); return; }
  if(!vNovo && vAntes && produtosComVariacoes(antigo).length){ toast('Há produtos com variações nesta categoria: tire as variações antes de desligar.'); return; }
  const gravarVar = nomeCat=>{
    const cfg = { ...varConfig() }; delete cfg[antigo];
    if(vNovo) cfg[nomeCat] = vNovo;
    estado.config = estado.config || {}; estado.config.variacoes = cfg;
    if(vNovo!==vAntes) registrarLog('ajuste', vNovo ? (vAntes ? 'Variação renomeada' : 'Variações ligadas') : 'Variações desligadas', `${nomeCat}${vNovo ? ' · '+(vAntes && vAntes!==vNovo ? vAntes+' → ' : '')+vNovo : ''}`);
  };
  if(novo===antigo){
    if(vNovo!==vAntes){ gravarVar(antigo); salvar(); render(); toast(vNovo ? (vAntes ? 'Variação renomeada.' : `Variações ligadas: ${vNovo}.`) : 'Variações desligadas.'); }
    catEditando=null; renderCategorias(); return;
  }
  if(estado.categorias.some((c,idx)=>idx!==i && c.toLowerCase()===novo.toLowerCase())){
    toast('Já existe uma categoria com esse nome.'); return;
  }
  const temEstoqueAtivo = estado.produtos.some(p=>p.categoria===antigo && estoqueDe(p)>0);
  const aplicar = ()=>{
    estado.categorias[i] = novo;
    ordenarCategorias();
    estado.produtos.forEach(p=>{ if(p.categoria===antigo) p.categoria=novo; });
    if(vAntes || vNovo) gravarVar(novo);   // 2.38.0: a configuração das variações acompanha o nome
    registrarLog('ajuste', 'Categoria renomeada', `${antigo} → ${novo}`);
    salvar(); catEditando=null; renderCategorias(); render(); toast('Categoria renomeada.');
  };
  if(temEstoqueAtivo){
    pedirConfirmacao(`Existe estoque ativo associado a “${antigo}”. Os produtos serão movidos para “${novo}”. Confirmar a renomeação?`, aplicar, 'Renomear categoria');
  } else {
    aplicar();
  }
}
function removerCategoriaIdx(i){
  const c = estado.categorias[i];
  if(estado.produtos.some(p=>p.categoria===c)){ toast('Categoria em uso — não pode ser removida.'); return; }
  pedirConfirmacao(`Remover a categoria “${c}”?`, ()=>{
    estado.categorias.splice(i,1); catEditando = null;
    if(catVariacao(c)){ const cfg = { ...varConfig() }; delete cfg[c]; estado.config.variacoes = cfg; }
    registrarLog('ajuste', 'Categoria removida', c);
    salvar(); renderCategorias(); render(); toast('Categoria removida.');
  }, 'Remover categoria');
}

/* =========================================================
   VARIAÇÕES DE PRODUTO (2.38.0) — janelas e lista no cadastro
   ========================================================= */
function plural(n){
  n = String(n||'');
  if(/ão$/i.test(n)) return n.replace(/ão$/i, 'ões');
  if(/m$/i.test(n)) return n.replace(/m$/i, 'ns');
  if(/[rzs]$/i.test(n)) return n + 'es';
  if(/l$/i.test(n)) return n.replace(/l$/i, 'is');
  return n + 's';
}
/* ----- Escolher a variação -----
   o.venda: lista de venda (sem estoque = não escolhe; "Não definido" só se tiver unidade);
   o.naVenda(vid): unidades já nesta venda; o.q: texto buscado (a variação que bate vem primeiro); o.atual: variação atual */
let varEscolha = null;
function varEscolher(pid, cb, o){
  o = o || {};
  const p = prod(pid); if(!p) return;
  varEscolha = { pid, cb, o };
  document.getElementById('varTitulo').textContent = o.titulo || `Qual ${varRotulo(p).toLowerCase()}?`;
  const rot = varRotulo(p).toLowerCase();
  document.getElementById('varCorpo').innerHTML = `
    <p class="var-prod"><b>${p.marca ? escapar(p.marca)+' — ' : ''}${escapar(p.nome)}</b><span>${p.preco>0 ? fmtBRL(p.preco)+' · ' : ''}${escapar(p.categoria||'')}</span></p>
    <div class="campo-busca var-busca">${BUSCA_LUPA}<input type="search" id="varBusca" enterkeyhint="go" placeholder="Buscar ${escapar(rot)}" autocomplete="off"
      oninput="varLista()" onkeydown="if(event.key==='Enter'){event.preventDefault();varEnter()}">${BUSCA_X}</div>
    <ul class="var-lista var-escolha" id="varLista"></ul>
    <p class="dica var-dica">${escapar(o.dica || (o.venda ? `Toque no ${rot} que o cliente está levando.` : `Escolha o ${rot}.`))}</p>`;
  varLista();
  abrir('modalVariacao');
  setTimeout(()=>{ const b = document.getElementById('varBusca'); if(b && matchMedia('(pointer:fine)').matches) b.focus(); }, 60);
}
function varOpcoes(){
  const { pid, o } = varEscolha, p = prod(pid), ja = o.naVenda || (()=>0);
  const ops = varsAtivas(p).map(v=>({ id:v.id, nome:v.nome, est:estoqueVar(p, v.id) - ja(v.id) }));
  const nd = estoqueVar(p, '') - ja('');
  if(!o.venda || nd>0 || o.atual==='') ops.push({ id:'', nome:'Não definido', est:nd, nd:true });
  ops.forEach(x=>x.ok = !o.venda || x.est>0 || x.id===o.atual);
  return ops;
}
function varVisiveis(){
  const ops = varOpcoes(), q = (val('varBusca') || '').trim() || '';
  const { o } = varEscolha;
  if(q) return buscar(ops, q, x=>[x.nome]);
  if(o.q){   // veio de uma busca do PDV pelo nome da variação: as que batem sobem
    const bate = new Set(buscar(ops.filter(x=>!x.nd), o.q, x=>[x.nome]).filter(x=>!x.aprox));
    return ops.filter(x=>bate.has(x)).concat(ops.filter(x=>!bate.has(x)));
  }
  return ops;
}
function varLista(){
  if(!varEscolha) return;
  const { o } = varEscolha, ops = varVisiveis();
  document.getElementById('varLista').innerHTML = ops.map(x=>`
    <li><button type="button" class="${x.nd?'nd ':''}${x.ok?'':'zero '}${x.id===o.atual?'atual':''}" ${x.ok?'':'disabled'} onclick="varPegar('${x.id}')">
      <b>${escapar(x.nome)}</b><span>${o.venda && x.est<1 ? 'Sem estoque' : x.est+' un.'}</span></button></li>`).join('')
    || '<li class="var-vazia">Nada encontrado.</li>';
}
function varEnter(){ const x = varVisiveis().find(y=>y.ok); if(x) varPegar(x.id); }
function varPegar(id){
  const e = varEscolha; if(!e) return;
  varEscolha = null;
  fechar('modalVariacao');
  e.cb(id || '');
}

/* ----- Distribuir o estoque entre as variações ----- */
let distPid = null;
function distAbrir(pid){
  const p = prod(pid); if(!p || !varsAtivas(p).length) return;
  if(!acessoTotal()) return;
  distPid = pid;
  const rot = varRotulo(p);
  document.getElementById('distTitulo').textContent = `Distribuir entre ${plural(rot).toLowerCase()}`;
  document.getElementById('distCorpo').innerHTML = `
    <p class="var-prod"><b>${escapar(p.nome)}</b><span>${estoqueDe(p)} un. em estoque</span></p>
    <p class="dica" style="margin:0 0 10px">Informe quantas unidades são de cada ${escapar(rot.toLowerCase())}. O que sobrar fica em “Não definido”. O total do produto não muda.</p>
    <ul class="var-lista var-dist">${varsVisiveis(p).map(v=>`
      <li><b>${escapar(v.nome)}</b><input type="number" min="0" inputmode="numeric" data-vid="${v.id}" value="${Math.max(0, estoqueVar(p, v.id))}" aria-label="Unidades de ${escapar(v.nome)}" oninput="distConta()" onfocus="this.select()"></li>`).join('')}
      <li class="nd"><b>Não definido</b><span id="distND"></span></li>
    </ul>`;
  distConta();
  abrir('modalDistribuir');
}
function distLer(){ return [...document.querySelectorAll('#distCorpo input[data-vid]')].map(el=>({ vid:el.dataset.vid, q:Math.max(0, parseInt(el.value)||0) })); }
function distConta(){
  const p = prod(distPid); if(!p) return;
  const nd = estoqueDe(p) - distLer().reduce((s,x)=>s+x.q, 0), el = document.getElementById('distND');
  el.textContent = nd<0 ? `${nd} un. (passou do total)` : nd+' un.';
  el.classList.toggle('erro', nd<0);
}
function distSalvar(){
  const p = prod(distPid); if(!p) return;
  const lidos = distLer(), total = estoqueDe(p), soma = lidos.reduce((s,x)=>s+x.q, 0);
  if(soma > total){ toast(`A soma (${soma} un.) passou do estoque do produto (${total} un.).`); return; }
  const data = hoje(), hora = horaAgora(), novos = [];
  lidos.forEach(({ vid, q })=>{
    const d = q - estoqueVar(p, vid);
    if(d>0) novos.push({ id:uid(), data, hora, de:'', para:vid, qtd:d });
    else if(d<0) novos.push({ id:uid(), data, hora, de:vid, para:'', qtd:-d });
  });
  if(!novos.length){ fechar('modalDistribuir'); return; }
  p.varAjustes = (p.varAjustes||[]).concat(novos);
  registrarLog('estoque', 'Estoque distribuído', `${p.nome} · ${lidos.map(x=>`${varNome(p, x.vid)} ${x.q}`).join(', ')} · Não definido ${total-soma}`);
  salvar(); fechar('modalDistribuir'); render();
  varSecAtualizar();
  if(aberto('modalMov') && ppAba!=='dados') renderMov();
  toast('Estoque distribuído.');
}

/* ----- Lista de variações no cadastro (Novo/Editar produto: 'p'; Painel do Produto → Dados: 'dp') -----
   Produto já salvo: incluir, renomear e tirar gravam na hora. Produto novo: rascunho, gravado ao salvar. */
let varRasc = [];         // produto novo: [{ id, nome }]
let varEditando = null;   // id da variação sendo renomeada
function varSecProduto(ctx){ const id = ctx==='dp' ? produtoAtivo : val('produtoId'); return id ? prod(id) : null; }
function varSecAtualizar(){ ['p','dp'].forEach(ctx=>{ if(document.getElementById(ctx+'VarSec') && aberto(ctx==='dp' ? 'modalMov' : 'modalProduto')) varSecRender(ctx); }); }
function varSecRender(ctx){
  const box = document.getElementById(ctx+'VarSec'); if(!box) return;
  const p = varSecProduto(ctx), cat = val(ctx==='dp' ? 'dpCategoria' : 'pCategoria'), rot = catVariacao(cat);
  if(ctx==='p'){ const d = document.getElementById('pDicaVar'); if(d) d.hidden = !!rot; }
  if(!rot){
    box.innerHTML = p && varsAtivas(p).length
      ? `<p class="var-aviso">“${escapar(cat)}” não usa variações. Este produto tem ${varsAtivas(p).length} ${escapar(plural(varRotulo(p)).toLowerCase())}: para mudar a categoria, tire as variações antes.</p>` : '';
    return;
  }
  const lista = p ? varsVisiveis(p) : varRasc;
  const nd = p ? estoqueVar(p, '') : 0, total = p ? estoqueDe(p) : 0;
  const linha = v=>{
    if(varEditando===v.id) return `<li class="var-editando"><input type="text" id="varRenome" maxlength="40" value="${escapar(v.nome)}" aria-label="Novo nome" onkeydown="if(event.key==='Enter'){event.preventDefault();varRenomearSalvar('${ctx}','${v.id}')}if(event.key==='Escape'){varEditando=null;varSecRender('${ctx}')}">
      <button type="button" class="btn btn-amarelo" onclick="varRenomearSalvar('${ctx}','${v.id}')">Salvar</button><button type="button" class="btn btn-claro" onclick="varEditando=null;varSecRender('${ctx}')">Cancelar</button></li>`;
    const est = p ? estoqueVar(p, v.id) : null;
    return `<li class="${est===0?'zero':''}"><b>${escapar(v.nome)}</b>${p ? `<span>${est} un.</span>` : ''}
      ${est ? `<button type="button" class="btn btn-claro" onclick="varRenomear('${ctx}','${v.id}')">Renomear</button>`
            : `<button type="button" class="btn btn-claro" onclick="varTirar('${ctx}','${v.id}')" title="${p ? 'Sem estoque: pode sair da lista' : 'Tirar da lista'}">Tirar</button>`}</li>`;
  };
  box.innerHTML = `<h3>${escapar(plural(rot))}</h3>
    <p class="dica">Cada ${escapar(rot.toLowerCase())} tem estoque próprio. O preço e o código de barras são do produto.${p ? '' : ' O estoque inicial fica em “Não definido” e é distribuído depois de salvar.'}</p>
    ${lista.length || nd ? `<ul class="var-lista">${lista.map(linha).join('')}
      ${p && nd ? `<li class="nd"><b>Não definido</b><span>${nd} un.</span>${lista.length ? `<button type="button" class="btn btn-escuro" onclick="distAbrir('${p.id}')">Distribuir</button>` : ''}</li>` : ''}</ul>` : ''}
    ${p && !nd && total>0 && lista.length ? `<button type="button" class="btn btn-claro btn-mini var-ajustar" onclick="distAbrir('${p.id}')">Corrigir as quantidades</button>` : ''}
    <div class="var-inc"><input type="text" id="${ctx}VarNovo" maxlength="40" placeholder="Nome do ${escapar(rot.toLowerCase())}" onkeydown="if(event.key==='Enter'){event.preventDefault();varIncluir('${ctx}')}">
      <button type="button" class="btn btn-amarelo" onclick="varIncluir('${ctx}')">+ Incluir</button></div>`;
  if(varEditando) setTimeout(()=>{ const el = document.getElementById('varRenome'); if(el){ el.focus(); el.select(); } }, 30);
}
function varLimparNome(v){ return String(v||'').replace(/\s{2,}/g,' ').trim().slice(0,40); }
function varIncluir(ctx){
  const campo = document.getElementById(ctx+'VarNovo'), nome = varLimparNome(campo && campo.value);
  if(!nome){ toast('Escreva o nome.'); campo && campo.focus(); return; }
  const p = varSecProduto(ctx), lista = p ? varsAtivas(p) : varRasc;
  if(lista.some(v=>v.nome.toLowerCase()===nome.toLowerCase())){ toast(`“${nome}” já está na lista.`); return; }
  if(p){
    p.variacoes = p.variacoes || [];
    const volta = p.variacoes.find(v=>v.removida && v.nome.toLowerCase()===nome.toLowerCase());
    if(volta){ delete volta.removida; volta.nome = nome; } else p.variacoes.push({ id:uid(), nome });
    registrarLog('cadastro', 'Variação incluída', `${p.nome} · ${varRotulo(p)}: ${nome}`);
    salvar(); render();
  } else varRasc.push({ id:uid(), nome });
  varSecRender(ctx);
  const novo = document.getElementById(ctx+'VarNovo'); if(novo) novo.focus();
}
function varRenomear(ctx, id){ varEditando = id; varSecRender(ctx); }
function varRenomearSalvar(ctx, id){
  const p = varSecProduto(ctx), nome = varLimparNome(val('varRenome'));
  const lista = p ? varsAtivas(p) : varRasc, v = lista.find(x=>x.id===id); if(!v) return;
  if(!nome){ toast('Escreva o nome.'); return; }
  if(lista.some(x=>x.id!==id && x.nome.toLowerCase()===nome.toLowerCase())){ toast(`“${nome}” já está na lista.`); return; }
  const antes = v.nome; v.nome = nome; varEditando = null;
  if(p && antes!==nome){ registrarLog('cadastro', 'Variação renomeada', `${p.nome} · ${varRotulo(p)}: ${antes} → ${nome}`); salvar(); render(); }
  varSecRender(ctx);
}
function varTirar(ctx, id){
  const p = varSecProduto(ctx);
  if(!p){ varRasc = varRasc.filter(v=>v.id!==id); varSecRender(ctx); return; }
  const v = varDe(p, id); if(!v) return;
  if(estoqueVar(p, id)!==0){ toast(`“${v.nome}” ainda tem estoque.`); return; }
  const usada = p.movimentacoes.some(m=>m.var===id) || (p.varAjustes||[]).some(a=>a.de===id || a.para===id);
  if(usada) v.removida = true;   // continua com o nome nas vendas antigas
  else p.variacoes = p.variacoes.filter(x=>x.id!==id);
  registrarLog('cadastro', 'Variação tirada', `${p.nome} · ${varRotulo(p)}: ${v.nome}`);
  salvar(); render(); varSecRender(ctx);
}
/* Mudar de categoria com variações: só para outra categoria que também usa variações */
function varBloqueiaCategoria(p, cat){
  if(!p || !varsAtivas(p).length || catVariacao(cat)) return false;
  toast(`“${cat}” não usa variações. Tire ${plural(varRotulo(p)).toLowerCase()} de “${p.nome}” antes de mudar a categoria.`);
  return true;
}

/* =========================================================
   BACKUP (exportar / importar JSON)
   ========================================================= */
function exportar(){
  if(emSandbox('baixar o backup')) return;
  estado.config = estado.config || {};
  estado.config.ultimoBackup = new Date().toISOString();
  salvar();
  if(viewAtual==='config') renderConfig();
  const blob = new Blob([JSON.stringify(estado,null,2)],{type:'application/json'});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `backup-china-engine-${hoje()}.json`;   // estoque + financeiro num só arquivo
  a.click();
  registrarLog('sistema', 'Backup baixado', `${estado.produtos.length} produto(s)`);
  toast('Backup gerado.');
}
function importar(ev){
  const arq = ev.target.files[0]; if(!arq) return;
  if(emSandbox('restaurar um backup')){ ev.target.value = ''; return; }
  const leitor = new FileReader();
  leitor.onload = e=>{
    try{
      const dados = JSON.parse(e.target.result);
      // Backup antigo do app "Controle de Faturamento MEI": só notas e tetos → junta ao financeiro
      if(Array.isArray(dados.notas) && !dados.produtos){
        pedirConfirmacao(`Este é um backup do Faturamento MEI com ${dados.notas.length} nota(s). Elas serão adicionadas ao Financeiro (notas repetidas são ignoradas). O estoque não muda. Continuar?`, ()=>{
          const r = mesclarBackupMEI(dados);
          salvar(); renderFinanceiro(); toast(`${r} nota(s) adicionada(s) ao Financeiro.`);
        }, 'Importar backup do Faturamento MEI');
        return;
      }
      if(!dados.produtos||!dados.categorias) throw new Error();
      pedirConfirmacao('Isso vai substituir os dados atuais (estoque e financeiro) pelo backup. Continuar?', ()=>{
        estado = garantirFinanceiro(dados);
        registrarLog('seguranca', 'Backup restaurado', `Arquivo ${arq.name} · ${estado.produtos.length} produto(s) · os dados anteriores foram substituídos`);
        salvar(); render(); renderViewAtual(); toast('Backup restaurado.');
      });
    }catch(err){ toast('Arquivo inválido.'); }
  };
  leitor.readAsText(arq);
  ev.target.value='';
}

/* ===== Utilidades de UI ===== */
const CORPO_DE = {
  modalMov:'corpoMov',
  modalRegSaida:'corpoRegSaida'
};
/* 2.23.0: nenhuma movimentação com data no futuro */
function dataFutura(d){ if(d && d > hoje()){ toast('A data não pode ser no futuro.'); return true; } return false; }
const DATAS_DE_MOVIMENTO = ['avData','evData','finData','compraData','eData','sData','emData','dvData'];
function limitarDatas(raiz){ (raiz||document).querySelectorAll('input[type=date]').forEach(el=>{ if(DATAS_DE_MOVIMENTO.includes(el.id)) el.max = hoje(); }); }
/* Campo de busca padrão (2.24.0): lupa + campo + botão × que limpa e devolve o foco.
   O × só aparece quando há texto (CSS :placeholder-shown). Ao limpar, dispara 'input' para a tela refazer a lista. */
const BUSCA_LUPA = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>';
const BUSCA_X = '<button type="button" class="busca-x" aria-label="Limpar busca" title="Limpar">×</button>';
document.addEventListener('pointerdown', e=>{ if(e.target.closest('.busca-x')) e.preventDefault(); }, true);   // não tira o foco do campo
document.addEventListener('click', e=>{
  const b = e.target.closest('.busca-x'); if(!b) return;
  const inp = b.parentNode.querySelector('input'); if(!inp) return;
  inp.value = ''; inp.dispatchEvent(new Event('input', {bubbles:true})); inp.focus();
});
/* ----- Código de barras com máscara (2.25.0) -----
   Código de 13 dígitos (EAN-13) aparece como "0 000000 000000". Outros tamanhos e códigos com letras ficam como estão.
   O valor é sempre gravado sem os espaços (lerCodBarras). */
function fmtCodBarras(v){
  const t = String(v||''), d = t.replace(/\s/g,'');
  return /^\d{13}$/.test(d) ? `${d[0]} ${d.slice(1,7)} ${d.slice(7)}` : t;
}
function lerCodBarras(id){ const t = val(id).trim(); return /^[\d\s]+$/.test(t) ? t.replace(/\s/g,'') : t; }
const CODBAR_CAMPO = el=> !!el && (['pCodigoBarras','dpCodigoBarras','svCodigo'].includes(el.id) || /^lc_cb_/.test(el.id));
document.addEventListener('input', e=>{
  const el = e.target; if(!CODBAR_CAMPO(el)) return;
  const t = el.value;
  if(!/^[\d\s]+$/.test(t)) return;   // código com letras: fica como foi lido
  const d = t.replace(/\s/g,''), novo = /^\d{13}$/.test(d) ? fmtCodBarras(d) : d;
  if(novo!==t){ el.value = novo; try{ el.setSelectionRange(novo.length, novo.length); }catch(err){} }
});
/* Miniatura da foto (Estoque e Serviços, 2.24.0). Sem foto: quadradinho tracejado, para alinhar os nomes e mostrar o que falta */
function miniFoto(foto){
  return foto ? `<span class="mini-foto"><img src="${escapar(foto)}" alt="" loading="lazy" onerror="this.parentNode.classList.add('vazia');this.remove()"></span>`
              : '<span class="mini-foto vazia" title="Sem foto"></span>';
}
function horaAgora(){ return new Date().toTimeString().slice(0,5); }
function abrir(id){
  const el = document.getElementById(id); limitarDatas(el);
  const n = document.querySelectorAll('.overlay.aberto').length;   // 2.23.0: o modal aberto por último fica na frente
  el.style.zIndex = n ? String((['modalConfirma','modalSenha','modalAviso'].includes(id) ? 130 : 100) + n) : '';
  el.classList.add('aberto'); modalFotografar(id);
  navAbriu('m:'+id);   // 2.37.0: "voltar" do celular fecha esta janela
}
function fechar(id){
  if(id==='modalFinalizar' && trocaModal) trocaRestaurar();   // 2.25.0: volta a venda do PDV que estava guardada
  document.getElementById(id).classList.remove('aberto');
  document.getElementById(id).style.zIndex = '';
  delete modalFotos[id];
  if(id==='modalConectarCodigo') ccCameraParar();   // desliga a câmera do QR code
  if(CORPO_DE[id]) document.getElementById(CORPO_DE[id]).innerHTML = '';
  navFechou('m:'+id);
}
/* ===== Modais: alterações não salvas (2.22.0) =====
   Ao abrir, o app "fotografa" os campos do modal (e o rascunho guardado em variáveis, como os itens de um combo).
   Fechar pelo ×, por "Cancelar" ou tocando fora com algo diferente da foto pede confirmação ("Descartar alterações?").
   Salvar fecha pelo código (fechar), sem perguntar. Tocar fora só fecha no celular/tablet; no computador
   (mouse) clicar fora não faz nada — evita fechar sem querer ao arrastar o mouse ou errar o clique. */
const MODAIS_SEM_RASCUNHO = new Set(['modalInfo','modalLog','modalAviso','modalScanner','modalAcoes','modalPeriodo','modalConfirma','modalSenha',
  'modalAlerta','modalParear','modalConectarCodigo','modalFinalizar','modalKit','modalDesconto','modalCategorias','modalVariacao']);
const RASCUNHO_EXTRA = {
  modalDevolucao: ()=>dv ? [dv.linhas, dv.itens, dv.fase] : null,
  modalCombo: ()=>[cbTipo, cbEtapas],
  modalEditarVenda: ()=>ev ? [ev.linhas, ev.pag] : null,
  modalAvulsa: ()=>[avTipoSel, avPagSel],
  modalPromocao: ()=>[pmTipo, pmAlcance],
  modalInventario: ()=>invRascunho.length,
  modalMontarCombo: ()=>mc ? mc.itens : null,
  modalDespesa: ()=>fzEdit
};
const modalFotos = {};
function modalAssinatura(id){
  const m = document.getElementById(id); if(!m) return '';
  const campos = [...m.querySelectorAll('input,select,textarea')]
    .filter(el=>el.type!=='file' && !el.closest('.cb-busca') && !el.closest('.av-desc-campo .av-sugestoes') && !el.closest('.var-sec'))   // 2.38.0: a lista de variações grava na hora
    .map(el=>el.type==='checkbox' || el.type==='radio' ? (el.checked ? '1' : '0') : el.value);
  let extra = null;
  try{ extra = RASCUNHO_EXTRA[id] ? RASCUNHO_EXTRA[id]() : null; }catch(e){}
  return JSON.stringify([campos, extra]);
}
function modalFotografar(id){
  if(MODAIS_SEM_RASCUNHO.has(id)) return;
  // depois de o modal terminar de preencher os campos (máscaras de R$ incluídas)
  setTimeout(()=>{ if(aberto(id)) modalFotos[id] = modalAssinatura(id); }, 80);
}
function modalAlterado(id){ return (id in modalFotos) && aberto(id) && modalFotos[id] !== modalAssinatura(id); }
/* Fechar pelo usuário (×, Cancelar, tocar fora) */
function fecharModal(id){
  const sair = ()=>{
    if(id==='modalScanner'){ fecharScanner(); return; }
    if(id==='modalSenha') acaoSenha = null;
    if(id==='modalConfirma') acaoConfirma = null;
    if(id==='modalCategorias'){ fecharCategorias(); return; }
    if(id==='modalParear'){ parearFechar(); return; }
    fechar(id);
  };
  if(modalAlterado(id)) pedirConfirmacao('Há alterações que ainda não foram salvas. Se fechar agora, elas serão perdidas.', sair, 'Descartar alterações?', 'Descartar', 'Continuar editando');
  else sair();
}
document.addEventListener('keydown', e=>{
  if(e.key!=='Escape' || e.defaultPrevented) return;
  const abertos = [...document.querySelectorAll('.overlay.aberto')]; if(!abertos.length) return;
  if(['catInput','avDesc'].includes(e.target.id)) return;   // esses campos usam o Esc para outra coisa
  const topo = ['modalConfirma','modalSenha','modalAviso'].map(i=>document.getElementById(i)).find(o=>o && o.classList.contains('aberto')) || abertos[abertos.length-1];
  e.preventDefault(); e.stopImmediatePropagation();
  if(topo.id==='modalConfirma') cancelarConfirma();
  else if(topo.id==='modalSenha') cancelarSenha();
  else fecharModal(topo.id);
}, true);
const comMouse = ()=> !!(window.matchMedia && matchMedia('(hover:hover) and (pointer:fine)').matches);
document.querySelectorAll('.overlay').forEach(o=>o.addEventListener('click',e=>{
  if(e.target!==o) return;
  if(comMouse()){   // computador: clicar fora não fecha; o modal balança de leve para mostrar que continua aberto
    const m = o.querySelector('.modal'); if(m){ m.classList.remove('balanca'); void m.offsetWidth; m.classList.add('balanca'); }
    return;
  }
  fecharModal(o.id);
}));
let tToast;
function toast(msg){
  const t = document.getElementById('toast'); t.textContent = msg; t.classList.add('mostra');
  clearTimeout(tToast); tToast = setTimeout(()=>t.classList.remove('mostra'), Math.min(4500, 1800 + msg.length*25));   // 2.23.0: mensagem maior fica um pouco mais
}

/* ===== Dados de exemplo (só na primeira abertura) ===== */
function criarExemplo(){
  return {
    categorias:['Celulares','Games','Consoles','Joysticks','Acessórios','Cabos','Memória e armazenamento'],
    produtos:[
      { id:uid(), marca:'Baseus', nome:'Cabo USB-C 1m', categoria:'Cabos', codigo:'CB-001', codigoBarras:'', minimo:10, preco:19.90,
        movimentacoes:[
          {id:uid(),tipo:'entrada',data:'2026-04-10',qtd:50,custoUnit:7.50},
          {id:uid(),tipo:'entrada',data:'2026-05-20',qtd:30,custoUnit:9.20},
          {id:uid(),tipo:'saida',data:'2026-05-28',qtd:72,motivo:'Venda',precoVenda:19.90}
        ]},
      { id:uid(), marca:'SanDisk', nome:'Pendrive 64GB', categoria:'Memória e armazenamento', codigo:'PD-64', codigoBarras:'', minimo:5, preco:49.90,
        movimentacoes:[
          {id:uid(),tipo:'entrada',data:'2026-05-02',qtd:40,custoUnit:22.00},
          {id:uid(),tipo:'saida',data:'2026-05-25',qtd:8,motivo:'Venda',precoVenda:49.90},
          {id:uid(),tipo:'saida',data:'2026-05-30',qtd:3,motivo:'A receber',precoVenda:0}
        ]},
      { id:uid(), marca:'Microsoft', nome:'Controle sem fio Xbox', categoria:'Joysticks', codigo:'JS-XB', codigoBarras:'', minimo:3, preco:399.00,
        movimentacoes:[
          {id:uid(),tipo:'entrada',data:'2026-04-15',qtd:12,custoUnit:215.00}
        ]}
    ]
  };
}

/* =========================================================
   NAVEGAÇÃO ENTRE MÓDULOS (barra inferior)
   ========================================================= */
const VIEWS = {
  pdv:        { secao:'viewPdv',        titulo:'PDV · Ponto de venda', curto:'PDV' },   // curto: quando o título não cabe numa linha (2.31.0)
  alertas:    { secao:'viewAlertas',    titulo:'Pontos de atenção' },
  estoque:    { secao:'viewEstoque',    titulo:'Controle de Estoque', curto:'Estoque' },
  servicos:   { secao:'viewServicos',   titulo:'Serviços' },
  historico:  { secao:'viewHistorico',  titulo:'Histórico de movimentações', curto:'Histórico' },
  financeiro: { secao:'viewFinanceiro', titulo:'Gestão do MEI' },   // 2.30.0: o antigo Financeiro, dentro de Finanças
  financas:   { secao:'viewFinancas',   titulo:'Finanças' },   // 2.30.0
  desempenho: { secao:'viewDesempenho', titulo:'Métricas' },   // módulo renomeado de Desempenho para Métricas (2.3.0)
  loja:       { secao:'viewLoja',       titulo:'Ajustes da Loja' },   // 2.16.0
  config:     { secao:'viewConfig',     titulo:'Sistema' }   // antes "Configurações" (2.16.0)
};
let viewAtual = 'pdv', viewAnterior = 'pdv';
/* 2.31.0: se o título da tela quebrar em duas linhas (celular, janela estreita), usa o nome curto */
function tituloAjustar(){
  const el = document.getElementById('tituloView'), cfg = VIEWS[viewAtual]; if(!el || !cfg) return;
  el.textContent = cfg.titulo;
  if(cfg.curto && el.getClientRects().length && el.offsetHeight > parseFloat(getComputedStyle(el).fontSize)*1.6) el.textContent = cfg.curto;
}
window.addEventListener('resize', ()=>tituloAjustar());
function mostrarView(v){
  if(!VIEWS[v]) return;
  if(v==='servicos' && !servicosAtivos()) v = 'estoque';
  if(!viewPermitida(v)) v = viewInicial();   // níveis de acesso (2.14.0)
  if(viewAtual!==v && !['alertas','config','loja'].includes(viewAtual)) viewAnterior = viewAtual;
  viewAtual = v;
  navTela(v);   // 2.37.0: fora da tela inicial, o "voltar" leva para ela
  Object.entries(VIEWS).forEach(([k,cfg])=>{ document.getElementById(cfg.secao).hidden = (k!==v); });
  document.querySelectorAll('.nav-item[data-nav]').forEach(b=>{
    b.classList.toggle('ativo', b.dataset.nav===v);
    b.classList.toggle('ativo-movel', v==='servicos' && b.dataset.nav==='estoque');   // celular: Serviços é uma aba do Estoque
  });
  document.querySelectorAll('header .acoes [data-view]').forEach(b=>b.classList.toggle('fora', b.dataset.view!==v));
  tituloAjustar();
  fecharFab();
  document.getElementById('notif').classList.toggle('ativo', v==='alertas');
  menuMovelFechar(); flFechar();   // 2.30.0: celular — a engrenagem saiu do topo; tudo fica no menu ☰
  document.getElementById('fab').style.display = (v==='estoque' || v==='servicos') && nivelAtual()!=='consulta' ? '' : 'none';   // ⊕ no Estoque e em Serviços (2.37.0: saiu do Histórico; o ⋯ do PDV aparece pelo CSS)
  document.querySelectorAll('#fabMenu [data-fab]').forEach(b=>b.style.display = b.dataset.fab===v ? '' : 'none');   // cada tela tem as suas ações
  document.body.classList.toggle('modo-historico', v==='historico');   // trava a rolagem da página: só a lista do histórico rola
  document.body.classList.toggle('modo-estoque', v==='estoque' || v==='servicos');   // idem no Estoque e em Serviços: filtros e cabeçalho fixos
  document.body.classList.toggle('modo-pdv', v==='pdv');               // PDV usa a tela toda
  document.querySelector('main').scrollTop = 0;
  renderViewAtual();
  if(v==='pdv') pdvFocar();
}
/* Barra inferior: se os nomes dos 6 itens não couberem lado a lado, só o item ativo mostra o nome */
function ajustarNav(){
  const nav = document.querySelector('.barra-inferior'); if(!nav) return;
  nav.classList.remove('compacta');
  if(window.matchMedia('(min-width:901px)').matches) return;   // no PC a navegação é o menu lateral
  const precisa = [...nav.querySelectorAll('.nav-item > span')].reduce((t,sp)=>t + sp.scrollWidth + 8, 0);   // 8px de respiro por item
  nav.classList.toggle('compacta', precisa > nav.clientWidth);
}
window.addEventListener('resize', ajustarNav);
if(document.fonts && document.fonts.ready) document.fonts.ready.then(ajustarNav);
/* Sininho: abre os pontos de atenção; tocar de novo volta para a tela anterior */
function alternarAlertas(){ mostrarView(viewAtual==='alertas' ? viewAnterior : 'alertas'); }
/* Engrenagem (Ajustes) no cabeçalho: mesma lógica do sininho */
/* ----- Menu lateral do celular e do tablet (☰ no topo, 2.30.0): todas as telas + nível + Modo Faz-de-Conta.
   A barra de baixo continua com os 4 atalhos; no topo, à direita, só o sino. ----- */
const MM_ORDEM = ['pdv','historico','estoque','servicos','desempenho','financas','loja','config'];
const MM_ROTULO = { pdv:'PDV', historico:'Histórico', estoque:'Estoque', servicos:'Serviços', desempenho:'Métricas', financas:'Finanças', loja:'Ajustes da Loja', config:'Sistema' };
function menuMovelAbrir(){
  const itens = document.getElementById('mmItens'); if(!itens) return;
  itens.innerHTML = MM_ORDEM.filter(v=>viewPermitida(v) && (v!=='servicos' || servicosAtivos())).map(v=>{
    const ic = document.querySelector(`.barra-inferior .nav-item[data-nav="${v}"] svg`);
    const ativo = viewAtual===v || (v==='financas' && viewAtual==='financeiro');
    return `<button class="mm-item${ativo?' ativo':''}" onclick="mostrarView('${v}')"${ativo?' aria-current="page"':''}>${ic ? ic.outerHTML : ''}<span>${MM_ROTULO[v]}</span></button>`;
  }).join('');
  const nv = document.getElementById('navNivel'), pe = document.getElementById('mmPe');
  pe.innerHTML = (nv ? `<div class="mm-nivel">${nv.innerHTML}</div>` : '')
    + (acessoTotal() ? `<label class="mm-sbx${sandbox.ativo?' ligado':''}"><span><b>Modo Faz-de-Conta</b><small>${sandbox.ativo ? 'Ligado: nada é salvo' : 'Desligado'}</small></span>
      <span class="sbx-chave"><input type="checkbox" ${sandbox.ativo?'checked':''} onchange="menuMovelFechar(); sandboxAlternar(this.checked)"><i></i></span></label>` : '')
    + `<div class="mm-versao">Versão ${VERSAO}</div>`;
  pe.querySelectorAll('button[onclick]').forEach(b=>b.addEventListener('click', menuMovelFechar));
  document.body.classList.add('menu-movel-aberto');
  document.getElementById('menuMovel').setAttribute('aria-hidden','false');
  document.getElementById('btnMenu').setAttribute('aria-expanded','true');
  fecharFab();
  navAbriu('menu');
}
function menuMovelFechar(){
  if(!document.body.classList.contains('menu-movel-aberto')) return;
  document.body.classList.remove('menu-movel-aberto');
  document.getElementById('menuMovel').setAttribute('aria-hidden','true');
  document.getElementById('btnMenu').setAttribute('aria-expanded','false');
  navFechou('menu');
}
document.addEventListener('keydown', e=>{ if(e.key==='Escape') menuMovelFechar(); });
window.addEventListener('resize', ()=>{ if(window.innerWidth>900) menuMovelFechar(); });
function renderViewAtual(){
  if(viewAtual==='pdv')        renderPdv();
  if(viewAtual==='alertas')    renderAlertas();
  if(viewAtual==='historico')  prepararHistorico();
  if(viewAtual==='financeiro') renderFinanceiro();
  if(viewAtual==='financas')   renderFinancas();
  if(viewAtual==='config' || viewAtual==='loja') renderConfig();
  if(viewAtual==='servicos')   renderServicos();
  if(viewAtual==='desempenho') renderDesempenho();
}

/* =========================================================
   CONFIGURAÇÕES (backup e senha do gerente)
   ========================================================= */
function renderConfig(){
  nivelRenderConfig(); senhaRenderAviso();
  syncRenderConfig(); pushRenderConfig(); sandboxTela(); renderPromocoes(); renderDivulgacoes(); servicosTela(); inventarioResumo(); dispositivosRender(); renderCombos(); leitorRenderConfig(); if(nivelAtual()==='gerente') tgRender();   // Metas, Fornecedores e Pix foram para Finanças (2.30.0)

  catEditando = null; renderCategorias();
  const u = estado.config && estado.config.ultimoBackup;
  const el = document.getElementById('cfgUltimoBackup');
  if(!u){ el.textContent = 'Nenhum backup baixado ainda neste navegador.'; el.style.color='var(--vermelho)'; return; }
  const d = new Date(u), dias = Math.floor((Date.now()-d)/86400000);
  el.textContent = `Último backup: ${d.toLocaleDateString('pt-BR')} às ${d.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})}` + (dias>=7 ? ` (há ${dias} dias — vale baixar um novo)` : '');
  el.style.color = dias>=7 ? 'var(--vermelho)' : '';
}
async function alterarSenha(){
  if(emSandbox('alterar a senha')) return;
  const atual = val('cfgSenhaAtual'), nova = val('cfgSenhaNova'), rep = val('cfgSenhaRep');
  if(!(await senhaConfere(atual, 'gerente'))){ registrarLog('seguranca', 'Senha errada', 'Ao tentar trocar a senha do gerente'); toast('Senha atual do gerente incorreta.'); return; }
  if(await senhaBate(nova, senhaAdminReferencia())){ toast('A senha do gerente precisa ser diferente da senha do administrador.'); return; }
  if(nova.length < 6){ toast('A nova senha precisa ter ao menos 6 caracteres.'); return; }
  if(nova !== rep){ toast('A nova senha e a repetição não conferem.'); return; }
  if(nova === atual){ toast('A nova senha é igual à atual.'); return; }
  if((await resumoSenha(nova, SENHA_PADRAO_HASH.s, SENHA_PADRAO_HASH.i)).h===SENHA_PADRAO_HASH.h){ toast('Escolha uma senha diferente da senha padrão.'); return; }
  estado.config = estado.config || {};
  estado.config.senhaGerenteHash = await resumoSenha(nova);
  delete estado.config.senhaGerente;
  registrarLog('seguranca', 'Senha do gerente alterada', '');
  salvar();
  ['cfgSenhaAtual','cfgSenhaNova','cfgSenhaRep'].forEach(id=>document.getElementById(id).value='');
  senhaRenderAviso();
  mostrarAviso('Senha alterada', '<p>A senha do gerente foi alterada.</p><p style="margin-top:10px;color:var(--texto-sec);font-size:14px">A senha em si não fica guardada em lugar nenhum: o app guarda só um resumo protegido dela, que vai junto para os outros aparelhos pela sincronização e entra no próximo backup. Se você restaurar um backup antigo, volta a senha que estava nele.</p>');
}
function senhaRenderAviso(){
  const el = document.getElementById('cfgSenhaPadrao'); if(el) el.hidden = !senhaEhPadrao();
  const st = document.getElementById('cfgAdmStatus'); if(!st) return;
  const definida = !!senhaAdminReferencia();
  st.className = 'sy-status ' + (definida ? 'ok' : 'aviso');
  st.textContent = definida ? '✓ Senha do administrador criada.' : 'Ainda não criada: crie a sua abaixo. Só desta vez, é preciso a senha do gerente.';
  document.getElementById('cfgAdmAtualRot').textContent = definida ? 'Senha atual do administrador' : 'Senha do gerente (só para criar)';
  document.getElementById('cfgAdmBotao').textContent = definida ? 'Trocar a senha do administrador' : 'Criar a senha do administrador';
}
/* Senha do administrador (2.15.0): no aparelho Gerente, define ou troca com a senha do gerente;
   no aparelho Administrador, troca com a senha atual do administrador */
async function alterarSenhaAdmin(){
  if(emSandbox('alterar a senha')) return;
  // ainda não existe: o Administrador cria a dele com a senha do gerente (uma vez); depois troca com a própria
  const atual = val('cfgAdmAtual'), nova = val('cfgAdmNova'), rep = val('cfgAdmRep'), nv = senhaAdminReferencia() ? 'admin' : 'gerente';
  if(!(await senhaConfere(atual, nv))){ registrarLog('seguranca', 'Senha errada', 'Ao tentar criar ou trocar a senha do administrador'); toast(nv==='gerente' ? 'Senha do gerente incorreta.' : 'Senha atual incorreta.'); return; }
  if(nova.length < 6){ toast('A nova senha precisa ter ao menos 6 caracteres.'); return; }
  if(nova !== rep){ toast('A nova senha e a repetição não conferem.'); return; }
  if(await senhaBate(nova, senhaReferencia())){ toast('A senha do administrador precisa ser diferente da senha do gerente.'); return; }
  estado.config = estado.config || {};
  const criou = !senhaAdminReferencia();
  estado.config.senhaAdminHash = await resumoSenha(nova);
  registrarLog('seguranca', criou ? 'Senha do administrador criada' : 'Senha do administrador alterada', '');
  salvar();
  ['cfgAdmAtual','cfgAdmNova','cfgAdmRep'].forEach(id=>document.getElementById(id).value='');
  senhaRenderAviso();
  mostrarAviso('Senha do administrador salva', '<p>A senha do administrador foi salva e vai para os outros aparelhos pela sincronização.</p><p style="margin-top:10px;color:var(--texto-sec);font-size:14px">Ela libera descontos, edições e as configurações dos aparelhos Administrador. O que é do Gerente continua pedindo a senha do gerente.</p>');
}

/* A consulta de produtos pela API GTIN foi removida na 2.0.0 (não encontrava os produtos da loja).
   Limpa o endereço e a chave que as versões anteriores guardavam neste aparelho. */
try{ localStorage.removeItem('chinatown_gtin_v1'); localStorage.removeItem('chinatown_gtin_v2'); }catch(e){}

function normalizarUrlWorker(u){
  u = String(u||'').trim().replace(/\/+$/,'');
  if(u && !/^https?:\/\//i.test(u)) u = 'https://' + u;
  return u;
}

/* =========================================================
   PONTOS DE ATENÇÃO — tela aberta pelo sininho do cabeçalho
   (estoque baixo e pagamentos pendentes; não fica na barra inferior)
   ========================================================= */
/* Todos os produtos abaixo do mínimo (inclui os lidos, adiados e dispensados) */
function produtosAbaixoMinimo(){
  return estado.produtos.filter(p=>!p.arquivado && estoqueDe(p) <= (p.minimo||0))
    .sort((a,b)=>Math.max(0,estoqueDe(a))-Math.max(0,estoqueDe(b)) || a.nome.localeCompare(b.nome,'pt-BR'));   // 2.30.0: esgotados no topo, depois 1, 2, 3… un.
}
/* Situação do alerta de estoque baixo de um produto (2.6.0). p.alerta = { estado:'lido'|'adiado'|'dispensado', est, ate? }
   - Qualquer escolha perde o efeito quando o estoque sobe desde que foi marcada (houve entrada / reposição).
   - Lido: sai do contador do sininho e fica esmaecido na lista; volta a contar se o estoque zerar.
   - Me lembre em X dias: some da lista até a data.  - Dispensar: some até o estoque subir de novo. */
function alertaEstado(p){
  const a = p.alerta; if(!a) return 'ativo';
  const est = estoqueDe(p);
  if(est > (a.est ?? -Infinity)) return 'ativo';
  // 2.25.0: houve reposição depois da escolha (mesmo que o estoque já tenha caído de novo) → o alerta volta
  if(a.ent!=null && totalEntradas(p) > a.ent) return 'ativo';
  if(est<=0 && a.est>0) return 'ativo';   // era "estoque baixo" e esgotou: situação nova
  if(a.estado==='lido') return 'ativo';   // "Marcar como lido" saiu na 2.25.0
  if(a.estado==='adiado') return a.ate && hoje() >= a.ate ? 'ativo' : 'adiado';
  if(a.estado==='dispensado') return 'dispensado';
  return 'ativo';
}
/* Só os que pedem atenção agora (contam no sininho) */
function totalEntradas(p){ return entradas(p).reduce((s,m)=>s+(m.qtd||0),0); }
function produtosEstoqueBaixo(){ return produtosAbaixoMinimo().filter(p=>alertaEstado(p)==='ativo'); }

let alertaPid = null;
function abrirOpcoesAlerta(pid){
  const p = prod(pid); if(!p) return;
  alertaPid = pid;
  document.getElementById('alTitulo').textContent = p.nome;
  document.getElementById('alSobre').textContent = `${estoqueDe(p)} un. em estoque · mínimo de ${p.minimo||0} un.`;
  abrir('modalAlerta');
}
function alertaMarcar(estadoNovo, dias){
  const p = prod(alertaPid); if(!p) return;
  if(!estadoNovo) delete p.alerta;
  else{
    p.alerta = { estado:estadoNovo, est:estoqueDe(p), ent:totalEntradas(p) };
    if(dias){ const d = dataDe(hoje()); d.setDate(d.getDate()+dias); p.alerta.ate = isoDe(d); }
  }
  salvar(); fechar('modalAlerta'); atualizarAlertas();
  toast(!estadoNovo ? 'O alerta voltou para a lista.'
    : estadoNovo==='adiado' ? `Vamos lembrar em ${dias} dia(s).` : 'Alerta dispensado. Ele volta se o produto for reposto e baixar de novo.');
}
/* 2.25.0: arquivar direto pelo alerta (produto que não vai mais ser vendido: sem alertas até desarquivar) */
function alertaArquivar(){ const id = alertaPid; fechar('modalAlerta'); arquivarProduto(id, true); }
function alertaRestaurar(pid){ alertaPid = pid; alertaMarcar(null); }
/* Faxina (2.26.0): vendas "quebradas" por edições antigas item a item — itens da mesma venda com
   data, hora ou pagamento diferentes. O Gerente confere no sino; ao salvar a venda tudo volta a ficar igual. */
function vendasParaConferir(){
  const grupos = {};
  const chave = m=>[m.data, m.hora||'', m.pagamento||'', JSON.stringify(m.pagamentos||[]), m.pagamentoOutro||''].join('|');
  estado.produtos.forEach(p=>p.movimentacoes.forEach(m=>{ if(m.vendaId && m.tipo==='saida' && m.motivo==='Venda') (grupos[m.vendaId] = grupos[m.vendaId]||[]).push({ k:chave(m), m, nome:p.nome }); }));
  (estado.avulsas||[]).forEach(a=>{ if(a.vendaId && a.tipo!=='combo') (grupos[a.vendaId] = grupos[a.vendaId]||[]).push({ k:chave(a), m:a, nome:a.descricao }); });
  return Object.entries(grupos).filter(([vid, g])=>g.length>1 && new Set(g.map(x=>x.k)).size>1 && !vendaEhTroca(vid))
    .map(([vid, g])=>({ vid, itens:g, datas:[...new Set(g.map(x=>x.m.data))].sort() }))
    .sort((a,b)=>b.datas[0].localeCompare(a.datas[0]));
}
function diasDesde(iso){ return Math.floor((new Date(hoje()) - new Date(iso))/86400000); }

function atualizarAlertas(){
  const n = produtosEstoqueBaixo().length + pendenciasLista().length + (nivelAtual()==='gerente' ? vendasParaConferir().length : 0);
  const b = document.getElementById('notif');
  if(b){
    b.classList.toggle('tem', n>0);
    document.getElementById('notifContador').textContent = n>99 ? '99+' : n;
    b.title = n ? `${n} ponto(s) de atenção` : 'Nenhum ponto de atenção';
  }
  if(viewAtual==='alertas') renderAlertas();
  if(viewAtual==='financas'){ fzRenderResultado(); fzRenderDespesas(); fzRenderReceber(); }   // 2.30.0
}
/* Uma venda "A receber" (sino → Pagamentos pendentes e Finanças → A receber) */
function pendenteItemHtml(x, ger){
  const d = diasDesde(x.data), ch = x.tipo==='venda' ? 'v:'+x.vid : `s:${x.pid}:${x.mid}`;
  return `
      <div class="ini-item">
        <div class="nome">${escapar(x.nomes.join(', '))}<small>${x.tipo==='venda' ? 'venda' : 'saída'} em ${fmtData(x.data)}${x.hora?' às '+escapar(x.hora):''} · ${fmtBRL(x.valor)}${x.tipo==='venda' && x.total>x.valor+0.004 ? ` de ${fmtBRL(x.total)}` : ''}</small></div>
        <div class="val">${d<=0?'hoje':d+(d===1?' dia':' dias')}<small>pendente</small></div>
        ${ger ? `<button class="btn btn-amarelo btn-mini" onclick="receberAbrir('${ch}')">Receber</button>` : ''}
      </div>`;
}
function renderAlertas(){
  const abaixo = produtosAbaixoMinimo();
  const baixos = abaixo.filter(p=>alertaEstado(p)==='ativo');
  const lidos = [];   // "Marcar como lido" saiu na 2.25.0
  const ocultos = abaixo.filter(p=>['adiado','dispensado'].includes(alertaEstado(p)));
  const pend = pendenciasLista();
  const totalPend = cent(pend.reduce((s,x)=>s + x.valor, 0));
  const conferir = nivelAtual()==='gerente' ? vendasParaConferir() : [];
  const cont = document.getElementById('alertasConteudo');

  // o número do bloco é de produtos abaixo do mínimo, mesmo com o alerta lido, adiado ou dispensado
  const silenciados = abaixo.length - baixos.length;
  const blocoBaixo = `<div class="ini-bloco baixo">
    <div class="ini-cab"><div><h3>Estoque baixo</h3><small>${abaixo.length} produto(s) abaixo do mínimo${silenciados ? `: ${baixos.length} com alerta ativo, ${silenciados} adiado(s) ou dispensado(s)` : ''}</small></div>
      <span class="ini-qtd">${abaixo.length}</span></div>
    ${baixos.length || lidos.length ? [...baixos, ...lidos].map(p=>{ const est = estoqueDe(p), lido = alertaEstado(p)==='lido'; return `
      <div class="ini-item${lido?' lido':''}">
        <span class="so-pc ini-foto">${miniFoto(p.foto)}</span>
        <div class="nome">${escapar(p.nome)}${p.marca?`<small>${escapar(p.marca)}</small>`:''}</div>
        <div class="val" style="color:${est<=0?'var(--vermelho)':'inherit'}">${est<=0 ? '<span class="badge-baixo">Esgotado</span>' : `${est} un.<small>em estoque</small>`}</div>
        <button class="btn btn-amarelo btn-mini so-gerente" onclick="abrirRegistroEntrada('${p.id}')">+ Entrada</button>
        <button class="ini-mais nao-consulta" onclick="abrirOpcoesAlerta('${p.id}')" title="Lembrar depois, dispensar ou arquivar" aria-label="Opções do alerta">⋯</button>
      </div>`; }).join('') : `<div class="ini-vazio">Nenhum alerta ativo agora, mas ${ocultos.length} produto(s) continua(m) abaixo do mínimo, com o alerta adiado ou dispensado (veja abaixo).</div>`}
    ${ocultos.length ? `<details class="ini-ocultos"><summary>${ocultos.length} alerta(s) adiado(s) ou dispensado(s)</summary>
      ${ocultos.map(p=>{ const a = p.alerta; return `
      <div class="ini-item">
        <div class="nome">${escapar(p.nome)}<small>${a.estado==='adiado' ? `lembrete em ${fmtData(a.ate)}` : 'dispensado: volta se for reposto e baixar de novo'} · ${estoqueDe(p)<=0 ? 'esgotado' : estoqueDe(p)+' un.'}</small></div>
        <button class="btn btn-claro btn-mini nao-consulta" onclick="alertaRestaurar('${p.id}')">Mostrar de novo</button>
      </div>`; }).join('')}</details>` : ''}
  </div>`;

  const ger = nivelAtual()==='gerente';
  const blocoPend = `<div class="ini-bloco receber">
    <div class="ini-cab"><div><h3>Pagamentos pendentes</h3><small>Vendas “A receber” · ${fmtBRL(totalPend)}${pend.some(x=>x.estimado) ? ' (saídas antigas pelo preço atual)' : ''}${ger ? '' : ' · só o Gerente dá baixa'}</small></div>
      <span class="ini-qtd">${pend.length}</span></div>
    ${pend.map(x=>pendenteItemHtml(x, ger)).join('')}
  </div>`;
  const blocoConferir = `<div class="ini-bloco conferir">
    <div class="ini-cab"><div><h3>Vendas para conferir</h3><small>Itens da mesma venda com data, hora ou pagamento diferentes (edições antigas, item a item). Abra, confira e salve: a venda volta a ficar inteira.</small></div>
      <span class="ini-qtd">${conferir.length}</span></div>
    ${conferir.map(x=>`
      <div class="ini-item">
        <div class="nome">${escapar(x.itens.map(i=>i.nome).join(', '))}<small>${x.itens.map(i=>`${fmtData(i.m.data)}${i.m.hora?' '+escapar(i.m.hora):''} · ${escapar(textoPagamentos(i.m)||'sem forma')}`).join(' / ')}</small></div>
        <button class="btn btn-claro btn-mini" onclick="pedirEdicaoVenda('${x.vid}')">Conferir</button>
      </div>`).join('')}
  </div>`;

  const temBaixo = abaixo.length>0;
  const tudoOk = !abaixo.length && !pend.length && !conferir.length;   // "tudo em dia" só quando nada está abaixo do mínimo (mesmo dispensado)
  // cada bloco só aparece quando tem itens
  cont.innerHTML = (tudoOk ? '<div class="ini-ok">✓ Tudo em dia: nenhum estoque baixo e nenhum pagamento pendente.</div>' : '')
    + `${pend.length ? blocoPend : ''}${temBaixo ? blocoBaixo : ''}${conferir.length ? blocoConferir : ''}`;   // 2.27.0: pagamentos pendentes primeiro
}

/* ===== Botão de ação flutuante (⊕) ===== */
function alternarFab(){ document.getElementById('fabMenu').classList.contains('aberto') ? fecharFab() : abrirFab(); }
function abrirFab(){ ['fab','fabMenu','fabFundo'].forEach(id=>document.getElementById(id).classList.add('aberto')); navAbriu('fab'); }
function fecharFab(){ ['fab','fabMenu','fabFundo','pdvFab','pdvMenu'].forEach(id=>{ const el = document.getElementById(id); if(el) el.classList.remove('aberto'); }); navFechou('fab'); }
/* PC (mouse): o ⊕ abre só de passar o mouse e fecha ao sair do botão e do menu. Toque continua no clique. */
(function(){
  const mouse = window.matchMedia && matchMedia('(hover:hover) and (pointer:fine)');
  const fab = document.getElementById('fab'), menu = document.getElementById('fabMenu');
  if(!fab || !menu) return;
  let t = null;
  const entrar = ()=>{ if(!mouse.matches) return; clearTimeout(t); abrirFab(); };
  const sair = ()=>{ if(!mouse.matches) return; clearTimeout(t); t = setTimeout(()=>{ if(!fab.matches(':hover') && !menu.matches(':hover')) fecharFab(); }, 250); };
  [fab, menu].forEach(el=>{ el.addEventListener('mouseenter', entrar); el.addEventListener('mouseleave', sair); });
  // no PC o clique no ⊕ não fecha o menu que o mouse acabou de abrir
  fab.addEventListener('click', e=>{ if(mouse.matches && menu.classList.contains('aberto')){ e.stopImmediatePropagation(); } }, true);
})();
/* Menu ☰ do PDV (celular e tablet): as mesmas ações dos botões da tela do PC */
function alternarPdvMenu(){
  if(document.getElementById('pdvMenu').classList.contains('aberto')){ fecharFab(); return; }
  ['pdvFab','pdvMenu','fabFundo'].forEach(id=>document.getElementById(id).classList.add('aberto'));
  navAbriu('fab');
}
function pdvMenuAcao(fn){ fecharFab(); fn(); }

/* =========================================================
   MÉTRICAS (antigo Desempenho) — métricas e gráficos das vendas
   Venda = saída "Venda" ou "A receber" já recebida (A receber pendente não entra).
   Lucro = receita − custo do lote vendido (FIFO: as unidades mais antigas saem primeiro,
   a mesma lógica da Composição do estoque).
   Gráficos em SVG puro (sem bibliotecas).
   ========================================================= */
let dsPeriodo = { tipo:'mes', ref:hoje() };
let dsRanking = 'unidades';   // produtos mais vendidos: 'unidades' | 'faturamento'
const DS_COR = { fat:'#2a78d6', lucro:'#eda100', aq:'#d6453d', neutro:'#D6D3CA' };   // aquisições: vermelho tracejado (2.20.0)   // paleta validada (CVD ok)
/* 2.30.0: no quadro do mouse do gráfico de Evolução, o ✓ verde à esquerda do valor marca a meta batida naquele dia/mês */
const DS_META_OK = '<svg class="ds-tip-ok" viewBox="0 0 24 24" role="img" aria-label="meta batida"><title>Meta batida</title><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
const DS_DIAS_PARADO = 30;
const SEMANA = ['Domingo','Segunda','Terça','Quarta','Quinta','Sexta','Sábado'];
const SEMANA_CURTA = ['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'];
const SEMANA_EXTENSO = ['Domingo','Segunda-feira','Terça-feira','Quarta-feira','Quinta-feira','Sexta-feira','Sábado'];

function dsPeriodoPasso(dir){ passoDe(dsPeriodo, dir); renderDesempenho(); }
function dsDefinirPeriodo(tipo){ dsPeriodo = { tipo, ref:hoje() }; fecharPops(); renderDesempenho(); }
function dsTrocarRanking(t){ dsRanking = t; renderDesempenho(); }

/* Custo FIFO de cada saída: Map(id da movimentação → custo total das unidades que saíram) */
function custosFIFO(){
  const mapa = new Map();
  estado.produtos.forEach(p=>{
    const lotes = entradas(p).map((m,i)=>({ data:m.data, i, qtd:m.qtd, custo:m.custoUnit }))
      .sort((a,b)=>a.data.localeCompare(b.data) || a.i-b.i);
    const cm = custoMedioDe(p) || 0;
    saidas(p).map((m,i)=>({ m, i })).sort((a,b)=>a.m.data.localeCompare(b.m.data) || a.i-b.i).forEach(({m})=>{
      let falta = m.qtd, custo = 0;
      for(const l of lotes){
        if(falta<=0) break;
        if(l.qtd<=0) continue;
        const tira = Math.min(l.qtd, falta);
        custo += tira*l.custo; l.qtd -= tira; falta -= tira;
      }
      if(falta>0) custo += falta*cm;   // dados inconsistentes (saída sem entrada suficiente): usa custo médio
      mapa.set(m.id, custo);
    });
  });
  return mapa;
}
/* 2.26.0 (fiado): a parte "A receber" de uma venda só conta (faturamento, custo, lucro, forma de pagamento)
   no dia em que o dinheiro entra. No dia da venda ficam as unidades e a parte já paga; no dia do recebimento,
   uma entrada "recebimento" com a parte que faltava, pela forma real (sem unidades: elas saíram no dia da venda). */
function vendasDe(de, ate){
  const custos = custosFIFO(), lista = [], fr = new Map();
  const fracDe = vid=>{ if(!vid) return 0; if(!fr.has(vid)) fr.set(vid, fracPendente(vid)); return fr.get(vid); };
  const dentro = d=> !(de && d<de) && !(ate && d>ate);
  const recs = new Map((estado.recebimentos||[]).map(r=>[r.vendaId, r]));
  const recebidoEm = (e, f, r)=>{   // parte f da entrada e, no dia do recebimento r
    if(!r || !dentro(r.data)) return;
    const m = { ...e.m, data:r.data, hora:r.hora||'', pagamento:r.pagamento, dataVenda:e.m.data, horaVenda:e.m.hora||'', recebId:r.id, desconto:0, descPromo:0 };
    delete m.pagamentos; if(r.pagamentoOutro) m.pagamentoOutro = r.pagamentoOutro; else delete m.pagamentoOutro;
    lista.push({ ...e, m, recebimento:true, data:r.data, qtd:0, qtdS:0, receita:e.receita*f, custo:e.custo*f, lucro:(e.receita-e.custo)*f });
  };
  const empurra = e=>{
    const vid = e.m.vendaId, f = fracDe(vid);
    const r = f>0 && recs.get(vid);
    if(dentro(e.data)) lista.push(f>0 ? { ...e, m:semAReceber(e.m), mOrig:e.m, pendente:f, receita:e.receita*(1-f), custo:e.custo*(1-f), lucro:(e.receita-e.custo)*(1-f), pend:e.receita*f, pendRec:r ? r.data : null } : e);
    if(r) recebidoEm(e, f, r);
  };
  estado.produtos.forEach(p=>saidas(p).forEach(m=>{
    if(m.motivo==='A receber'){   // registros antigos: unidades no dia da saída, dinheiro no dia do recebimento
      const receita = m.recebido ? m.qtd*(m.precoVenda||0) : 0, custo = custos.get(m.id)||0;
      const e = { p, m, data:m.data, qtd:m.qtd, qtdS:0, receita, custo, lucro:receita-custo, pagamento:m.pagamento||'' };
      if(dentro(m.data)) lista.push({ ...e, m:{ ...m, pagamento:'areceber' }, mOrig:m, pendente:1, receita:0, custo:0, lucro:0, pend:m.recebido ? receita : m.qtd*(p.preco||0), pendRec:m.recebido ? (m.dataRecebimento||m.data) : null });
      if(m.recebido) recebidoEm(e, 1, { id:'s:'+m.id, data:m.dataRecebimento||m.data, hora:m.horaRecebimento||'', pagamento:m.pagamento||'', pagamentoOutro:m.pagamentoOutro });
      return;
    }
    if(m.motivo!=='Venda') return;
    const receita = m.qtd*(m.precoVenda||0), custo = custos.get(m.id)||0;
    empurra({ p, m, data:m.data, qtd:m.qtd, qtdS:0, receita, custo, lucro:receita-custo, pagamento:m.pagamento||'' });
  }));
  // 2.24.0: devolução (troca) = estorno: receita e custo negativos (o produto volta ao estoque pelo custo médio)
  estado.produtos.forEach(p=>entradas(p).forEach(m=>{
    if(!m.devolucao || !dentro(m.data)) return;
    const receita = -(m.valorCredito||0), custo = -(m.qtd*(m.custoUnit||0));
    lista.push({ p, m, devolucao:true, data:m.data, qtd:-m.qtd, qtdS:0, receita, custo, lucro:receita-custo, pagamento:m.pagamento||'' });
  }));
  // Movimentações avulsas (serviços e produtos sem cadastro): ficam num "produto" virtual por tipo,
  // com a categoria "Serviços" ou "Produtos avulsos".
  (estado.avulsas||[]).forEach(a=>{
    const aj = a.tipo==='combo';   // ajuste do combo (2.16.0): entra no faturamento, mas não é item nem categoria
    const p = { id:'avulsa:'+a.tipo, nome:a.descricao, categoria: a.tipo==='servico' ? 'Serviços' : aj ? 'Ajuste de combo' : a.categoria || 'Produtos avulsos' };   // 2.33.0: categoria do produto avulso
    const custo = a.custo || 0;
    const sv = a.tipo==='servico';   // serviços contam à parte ("5 un. e 2 serviços")
    empurra({ p, m:{ ...a, tipo:'avulsa', tipoAvulsa:a.tipo }, avulsa:true, servico:sv, ajuste:aj, data:a.data, qtd:sv||aj?0:(a.qtd||1), qtdS:sv?(a.qtd||1):0, receita:a.valor, custo, lucro:a.valor-custo, pagamento:a.pagamento||'' });
  });
  return lista;
}
/* Conta como venda (nº de vendas): não é devolução nem recebimento de fiado */
const contaVenda = v=> !v.devolucao && !v.recebimento;
/* =========================================================
   FORNECEDORES (Ajustes da Loja, 2.24.0; em Finanças desde a 2.30.0)
   Lucro por lote (FIFO): cada unidade vendida sai da entrada mais antiga com saldo
   e o lucro dela (preço de venda − custo daquele lote) conta para o fornecedor dessa entrada.
   ========================================================= */
function fornecedoresResumo(){
  const porNome = new Map();
  const doF = nome=>{
    const k = (nome || '').toLocaleLowerCase('pt-BR');   // "Atacado X" e "atacado x" são o mesmo fornecedor
    if(!porNome.has(k)) porNome.set(k, { nome:nome||'', gasto:0, unid:0, lucro:0, receita:0, vendidas:0, compras:new Set(), produtos:new Map(), entradas:[] });
    return porNome.get(k);
  };
  estado.produtos.forEach(p=>{
    // lotes na mesma ordem do custosFIFO()
    const lotes = entradas(p).map((m,i)=>({ m, i, saldo:m.qtd, forn:(m.inicial||m.devolucao) ? null : (m.fornecedor||'').trim() }))
      .sort((a,b)=>a.m.data.localeCompare(b.m.data) || a.i-b.i);
    lotes.forEach(l=>{
      if(l.forn===null) return;   // inventário e devoluções não são compras
      const f = doF(l.forn), v = (l.m.qtd||0)*(l.m.custoUnit||0);
      f.gasto += v; f.unid += l.m.qtd||0; f.compras.add(l.m.loteId || l.m.id);
      const pr = f.produtos.get(p.id) || { p, qtd:0, gasto:0, vendidas:0, lucro:0 };
      pr.qtd += l.m.qtd||0; pr.gasto += v; f.produtos.set(p.id, pr);
      f.entradas.push({ p, m:l.m });
    });
    saidas(p).map((m,i)=>({ m, i })).sort((a,b)=>a.m.data.localeCompare(b.m.data) || a.i-b.i).forEach(({m})=>{
      const venda = m.motivo==='Venda' || (m.motivo==='A receber' && m.recebido);
      let falta = m.qtd;
      for(const l of lotes){
        if(falta<=0) break;
        if(l.saldo<=0) continue;
        const tira = Math.min(l.saldo, falta);
        l.saldo -= tira; falta -= tira;
        if(venda && l.forn!==null){
          const f = doF(l.forn), luc = tira*((m.precoVenda||0) - (l.m.custoUnit||0));
          f.lucro += luc; f.receita += tira*(m.precoVenda||0); f.vendidas += tira;
          const pr = f.produtos.get(p.id); if(pr){ pr.vendidas += tira; pr.lucro += luc; }
        }
      }
    });
  });
  return [...porNome.values()].sort((a,b)=>(a.nome==='')-(b.nome==='') || b.gasto-a.gasto || a.nome.localeCompare(b.nome,'pt-BR'));
}
function renderFornecedores(){
  const el = document.getElementById('cfgFornecedores'); if(!el) return;
  const lista = fornecedoresResumo();
  if(!lista.length){ el.innerHTML = '<li class="pm-vazia">Nenhuma compra registrada ainda. O fornecedor é informado em Registrar entrada ou na Compra em lote.</li>'; return; }
  el.innerHTML = lista.map((f,i)=>`<li class="pm-item fn-item" onclick="abrirFornecedor(${i})" title="Ver detalhes">
      <div class="pm-info"><b>${f.nome ? escapar(f.nome) : '<i class="fn-sem">Sem fornecedor informado</i>'}</b>
        <small>${f.produtos.size} produto${f.produtos.size===1?'':'s'} · ${f.compras.size} aquisiç${f.compras.size===1?'ão':'ões'} · ${f.unid} un.</small></div>
      <div class="fn-num"><small>Gasto</small><b>${fmtBRL(cent(f.gasto))}</b></div>
      <div class="fn-num"><small>Lucro</small><b class="${f.lucro<0?'neg':'pos'}">${fmtBRL(cent(f.lucro))}</b></div>
    </li>`).join('');
}
function abrirFornecedor(i){
  const f = fornecedoresResumo()[i]; if(!f) return;
  const prods = [...f.produtos.values()].sort((a,b)=>b.gasto-a.gasto);
  const compras = {};
  f.entradas.forEach(({p,m})=>{ const k = m.loteId || m.id; (compras[k] = compras[k] || { data:m.data, itens:[], valor:0, un:0 }).itens.push(p.nome); compras[k].valor += (m.qtd||0)*(m.custoUnit||0); compras[k].un += m.qtd||0; });
  const listaCompras = Object.values(compras).sort((a,b)=>b.data.localeCompare(a.data));
  document.getElementById('infoTitulo').textContent = f.nome || 'Sem fornecedor informado';
  document.getElementById('infoCorpo').innerHTML = `
    <div class="fn-tiles">
      <div><small>Gasto total</small><b>${fmtBRL(cent(f.gasto))}</b></div>
      <div><small>Lucro das vendas</small><b class="${f.lucro<0?'neg':'pos'}">${fmtBRL(cent(f.lucro))}</b></div>
      <div><small>Aquisições</small><b>${f.compras.size}</b></div>
      <div><small>Unidades vendidas</small><b>${f.vendidas} de ${f.unid}</b></div>
    </div>
    <div class="fn-sub">Produtos comprados</div>
    <div class="fn-tab"><div class="fn-tr fn-th"><span>Produto</span><span>Compradas</span><span>Gasto</span><span>Lucro</span></div>
      ${prods.map(x=>`<div class="fn-tr"><span>${escapar(x.p.nome)}${x.p.marca?`<small>${escapar(x.p.marca)}</small>`:''}</span><span>${x.qtd} un.</span><span>${fmtBRL(cent(x.gasto))}</span><span class="${x.lucro<0?'neg':''}">${fmtBRL(cent(x.lucro))}</span></div>`).join('')}</div>
    <div class="fn-sub">Aquisições</div>
    <div class="fn-tab">${listaCompras.map(c=>`<div class="fn-tr fn-tr2"><span>${fmtData(c.data)}<small>${escapar([...new Set(c.itens)].join(', '))}</small></span><span>${c.un} un.</span><span>${fmtBRL(cent(c.valor))}</span></div>`).join('')}</div>
    <p class="dica">O lucro conta só as unidades já vendidas que saíram das compras deste fornecedor (preço de venda − custo do lote).</p>`;
  abrir('modalInfo');
}
/* Aquisições (compras de mercadoria, sem o inventário) no período — 2.20.0 */
function aquisicoesDe(de, ate){
  const lista = [];
  estado.produtos.forEach(p=>p.movimentacoes.forEach(m=>{
    if(m.tipo!=='entrada' || m.inicial || m.devolucao) return;
    if(de && m.data<de) return;
    if(ate && m.data>ate) return;
    lista.push({ data:m.data, valor:cent(m.qtd*(m.custoUnit||0)), qtd:m.qtd, k:m.loteId || m.id });
  }));
  return lista;
}
function soma(lista, k){ return lista.reduce((s,x)=>s+(x[k]||0),0); }
/* "5 un. e 2 serviços" — unidades de produto e serviços somados separadamente */
function fmtQtd(x){
  const p = Math.round(x.qtd||0), sv = Math.round(x.qtdS||0), partes = [];
  if(p || !sv) partes.push(`${p} un.`);
  if(sv) partes.push(`${sv} ${sv===1?'serviço':'serviços'}`);
  return partes.join(' e ');
}
function fmtCompacto(v){
  if(valoresOcultos()) return 'R$ •••';
  const a = Math.abs(v);
  if(a>=1e6) return 'R$ '+(v/1e6).toLocaleString('pt-BR',{maximumFractionDigits:1})+' mi';
  if(a>=1e4) return 'R$ '+(v/1e3).toLocaleString('pt-BR',{maximumFractionDigits:0})+' mil';
  return 'R$ '+Math.round(v).toLocaleString('pt-BR');
}
function fmtPctDs(v){ return isFinite(v) ? v.toLocaleString('pt-BR',{maximumFractionDigits:1})+'%' : '—'; }
/* "Topo" redondo para o eixo */
function topoEixo(max){
  if(max<=0) return 1;
  const pot = Math.pow(10, Math.floor(Math.log10(max)));
  for(const m of [1,1.2,1.5,2,2.5,3,4,5,6,8,10]) if(m*pot>=max) return m*pot;
  return 10*pot;
}

function renderDesempenho(){
  document.getElementById('dsPeriodoRotulo').textContent = rotuloDe(dsPeriodo) + ' ▾';
  document.querySelectorAll('.ds-seta').forEach(b=>b.disabled = dsPeriodo.tipo==='tudo');
  const { de, ate } = intervaloDe(dsPeriodo);
  const vendas = vendasDe(de, ate);
  dsVendasAtuais = vendas;
  const cont = document.getElementById('dsConteudo');

  if(!vendas.length){
    cont.innerHTML = `<div class="ds-vazio"><b>${escapar(textoSemVendas(dsPeriodo))}</b><br>Use as setas ou o menu do período para ver outro intervalo.</div>` + dsBlocoParados();
    return;
  }
  const umDia = !!de && de===ate;   // um dia só: "Dias da semana" e "Melhores datas" não dizem nada

  const fat = soma(vendas,'receita'), custo = soma(vendas,'custo'), lucro = fat-custo;
  const aqs = aquisicoesDe(de, ate);
  const margem = fat>0 ? lucro/fat*100 : NaN;

  // 2.23.0: Evolução no topo; os 4 números ficam no cartão "Desempenho", como o de Aquisições
  cont.innerHTML = `
    ${dsBlocoEvolucao(vendas, de, ate, aqs)}
    <div class="ds-card">
      <div class="ds-cab"><div><h3>Desempenho</h3><small>Vendas do período: quanto entrou, quanto custou o que foi vendido e quanto sobrou</small></div></div>
      <div class="ds-tiles ds-tiles-card ds-tiles-3">
        <div class="ds-tile" ${dsTileTip(`<b>Faturamento</b><span>Vendido no período <em>${fmtQtd({ qtd:soma(vendas,'qtd'), qtdS:soma(vendas,'qtdS') })}</em></span>`)}>${dsTileRot('Faturamento')}<b>${fmtBRL(fat)}</b>${dsMetaProg('fat', fat)}</div>
        <div class="ds-tile" ${dsTileTip(`<b>Lucro bruto</b><span>Faturamento <em>${fmtBRL(fat)}</em></span><span>− Custo das vendas <em>${fmtBRL(custo)}</em></span><span class='ds-tip-total'>= Lucro bruto <em>${fmtBRL(lucro)}</em></span><span class='ds-tip-sec'>${EXPLICA.lucro}</span>`)}>${dsTileRot('Lucro bruto')}<b class="${lucro<0?'neg':''}">${fmtBRL(lucro)}</b>${dsMetaProg('lucro', lucro)}</div>
        <div class="ds-tile" ${dsTileTip(`<b>Margem</b><span class='ds-tip-sec'>Quanto do faturamento sobrou de lucro bruto</span><span>${fmtBRL(lucro)} ÷ ${fmtBRL(fat)} <em>${fmtPctDs(margem)}</em></span>`)}>${dsTileRot('Margem')}<b class="${margem<0?'neg':''}">${fmtPctDs(margem)}</b></div>
      </div>
    </div>
    ${dsBlocoAReceber()}
    ${dsBlocoAquisicoes(fat, lucro, aqs)}
    ${dsBlocoCalendario(vendas, de, ate)}
    ${umDia ? '' : `<div class="ds-grade">
      ${dsBlocoSemana(vendas, de, ate)}
      ${dsBlocoMelhoresDatas(vendas)}
    </div>`}
    <div class="ds-grade">
      ${dsBlocoHorarios(vendas)}
      ${dsBlocoCatHora(vendas)}
    </div>
    <div class="ds-grade">
      ${dsBlocoProdutos(vendas)}
      ${dsBlocoCategorias(vendas)}
    </div>
    ${(()=>{ const pg = dsBlocoPagamentos(vendas), dc = dsBlocoDescontos(vendas);   // 2.25.0: Descontos pequeno, à direita das Formas de pagamento
      return dc ? `<div class="ds-grade ds-grade-pd">${pg}${dc}</div>` : pg; })()}
    ${dsBlocoVendas(vendas, umDia)}
    ${dsBlocoParados()}`;
  ligarTooltips(cont);
  ligarCrosshair();
}

/* 2.29.0: progresso da meta no cartão Desempenho, quando o período escolhido é um dia, uma semana ou um mês */
function dsMetaProg(tipo, feito){
  let meta = 0, prop = null;
  const per = { dia:'dia', semana:'semana', mes:'mes' }[dsPeriodo.tipo];
  if(per) meta = metasConfig()[per][tipo];
  else { prop = metaProporcional(tipo, dsPeriodo); if(prop) meta = prop.valor; }   // 2.37.0: Ano e Personalizado
  if(!meta) return '';
  const pct = Math.round(feito/meta*100), ok = feito>=meta;
  const rot = prop ? (ok ? 'Meta do período batida · ' : 'Meta do período ') : (ok ? 'Meta batida · ' : 'Meta ');
  const tip = prop ? ` data-tip="${escapar(`<b>Meta do período</b><span class='ds-tip-sec'>${prop.como}</span>`)}"` : '';
  return `<small class="ds-meta-prog${ok?' ok':''}"${tip}>${rot}${fmtBRL(meta)} · ${pct}%</small><span class="ds-meta-barra"><i style="width:${Math.max(0,Math.min(100,pct))}%"></i></span>`;
}
/* 2.37.0: meta proporcional para períodos que não são dia, semana ou mês (Ano e Personalizado; "Todo o período" não tem).
   Com meta mensal: soma, mês a mês, meta × (dias do período no mês ÷ dias do mês). Sem mensal: semanal × dias ÷ 7; só diária: × dias. */
function metaProporcional(tipo, P){
  if(!P || (P.tipo!=='ano' && P.tipo!=='custom')) return null;
  const { de, ate } = intervaloDe(P); if(!de || !ate || ate<de) return null;
  const mc = metasConfig(), mes = mc.mes[tipo], sem = mc.semana[tipo], dia = mc.dia[tipo];
  const d0 = dataDe(de), d1 = dataDe(ate), dias = Math.round((d1-d0)/86400000)+1;
  const num = v=>String(Math.round(v*100)/100).replace('.', ',');
  if(mes){
    let total = 0, meses = 0; const d = new Date(d0);
    while(d<=d1){
      const ano = d.getFullYear(), m = d.getMonth(), diasMes = new Date(ano, m+1, 0).getDate();
      const fimMes = new Date(ano, m, diasMes), ate2 = fimMes<d1 ? fimMes : d1;
      const n = Math.round((ate2-d)/86400000)+1;
      total += mes*n/diasMes; meses += n/diasMes;
      d.setTime(new Date(ano, m+1, 1).getTime());
    }
    return { valor:cent(total), como:`${num(meses)} × meta do mês (${fmtBRL(mes)}), proporcional aos dias de cada mês` };
  }
  if(sem) return { valor:cent(sem*dias/7), como:`${dias} dias = ${num(dias/7)} × meta da semana (${fmtBRL(sem)})` };
  if(dia) return { valor:cent(dia*dias), como:`${dias} × meta do dia (${fmtBRL(dia)})` };
  return null;
}
/* ----- A receber (2.26.0): só aparece se houver pelo menos R$ 0,01 pendente (de qualquer data) ----- */
function dsBlocoAReceber(){
  const pend = pendenciasLista(), tot = cent(pend.reduce((s,x)=>s+x.valor, 0));
  if(tot < 0.01) return '';
  const velha = pend[0], dias = Math.max(0, diasDesde(velha.data));
  return `<div class="ds-card ds-areceber">
    <div class="ds-cab"><div><h3>A receber</h3><small>Vendas com pagamento pendente, de qualquer data. O valor entra no faturamento no dia em que for recebido.</small></div></div>
    <div class="ds-tiles ds-aq-tiles ds-tiles-3">
      <div class="ds-tile"><span>Total pendente</span><b class="pend">${fmtBRL(tot)}</b><small>${pend.some(x=>x.estimado) ? 'saídas antigas pelo preço atual' : ''}</small></div>
      <div class="ds-tile"><span>Vendas pendentes</span><b>${pend.length}</b></div>
      <div class="ds-tile"><span>Mais antiga</span><b>${fmtData(velha.data).slice(0,5)}</b><small>${dias<=0 ? 'hoje' : dias===1 ? 'há 1 dia' : `há ${dias} dias`}</small></div>
    </div>
    <button class="ds-mais" onclick="fzIrPara('fzReceber')">${nivelAtual()==='gerente' ? 'Dar baixa em Finanças → A receber' : 'Ver em Finanças → A receber'}</button>
  </div>`;
}

/* ----- Evolução no tempo (linha: faturamento e lucro, um eixo só em R$) ----- */
let dsSerie = null;
/* 2.30.0: legenda clicável — cada item mostra/oculta a sua linha (a escolha fica guardada neste aparelho).
   Pelo menos uma linha continua visível; o eixo se ajusta às linhas que estão na tela. */
const DS_OCULTAS_CHAVE = 'chinatown_ds_linhas_ocultas';
let dsOcultas = (()=>{ try{ return new Set(JSON.parse(localStorage.getItem(DS_OCULTAS_CHAVE)||'[]')); }catch(e){ return new Set(); } })();
const dsVe = k=> !dsOcultas.has(k);
function dsLegItem(k, html){ return `<button type="button" class="ds-leg-item${dsVe(k)?'':' oculto'}" data-serie="${k}" aria-pressed="${dsVe(k)}" title="${dsVe(k)?'Ocultar':'Mostrar'} esta linha" onclick="dsLegAlternar('${k}')">${html}</button>`; }
function dsLegAlternar(k){
  if(!dsSerie) return;
  const disp = [...document.querySelectorAll('#dsLegenda [data-serie]')].map(b=>b.dataset.serie);
  if(dsVe(k) && disp.filter(dsVe).length<=1){ toast('Pelo menos uma linha fica visível no gráfico.'); return; }
  if(dsVe(k)) dsOcultas.add(k); else dsOcultas.delete(k);
  try{ localStorage.setItem(DS_OCULTAS_CHAVE, JSON.stringify([...dsOcultas])); }catch(e){}
  document.querySelectorAll('#dsLegenda [data-serie]').forEach(b=>{ const v = dsVe(b.dataset.serie); b.classList.toggle('oculto', !v); b.setAttribute('aria-pressed', v); b.title = (v?'Ocultar':'Mostrar')+' esta linha'; });
  const el = document.getElementById('dsLinha'); if(el){ el.innerHTML = svgLinha(dsSerie.pontos); ligarCrosshair(); }
}
/* ----- Aquisições × caixa e lucro (2.20.0) ----- */
/* 2.31.0: blocos dos cards Desempenho e Aquisições — as dicas saíram da tela e foram para o mouse (no toque, ao tocar) */
function dsTileTip(html){ return `data-tip="${escapar(html)}"`; }
/* 2.33.0: o que cada número desconta (dúvida do gerente: o custo não é descontado duas vezes — o lucro desconta o custo
   quando o produto é vendido; o caixa e o saldo descontam a compra quando ela é paga) */
const EXPLICA = {
  lucro: 'Faturamento menos o custo dos produtos vendidos. Cada produto vendido desconta o custo da compra mais antiga que ainda tinha unidades. Compras de estoque não entram aqui: só descontam quando o produto é vendido.',
  custo: 'Quanto custaram os produtos vendidos neste mês (não o que foi comprado no mês).',
  resultado: 'Lucro bruto menos as despesas da loja (fixas, avulsas e produtos incorporados à loja).',
  caixa: 'Dinheiro que entrou menos o que saiu: vendas − compras de estoque − despesas pagas. Pode ficar negativo no mês em que se compra muito estoque, mesmo com lucro.',
  aquisicoes: 'Dinheiro gasto em compras de estoque. Não é descontado do lucro: o custo entra quando o produto é vendido.',
  saldo: 'Entradas menos saídas de dinheiro no período (inclui as compras de estoque). Não é o lucro: o lucro está nas Métricas.'
};
const explicaTip = (titulo, k)=>`<b>${titulo}</b><span class='ds-tip-sec'>${EXPLICA[k]}</span>`;
function dsTileRot(t){ return `<span class="ds-tile-rot">${t}<svg class="ds-tile-i" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.5v.5"/></svg></span>`; }
function dsBlocoAquisicoes(fat, lucro, aqs){
  const aq = cent(soma(aqs,'valor'));
  if(!aqs.length) return '';
  const compras = new Set(aqs.map(x=>x.k)).size, un = soma(aqs,'qtd');
  const caixa = cent(fat - aq), ret = aq>0 ? lucro/aq*100 : NaN;
  return `<div class="ds-card">
    <div class="ds-cab"><div><h3>Aquisições</h3><small>O dinheiro que saiu para comprar mercadoria no período, comparado com as vendas e o lucro</small></div></div>
    <div class="ds-tiles ds-aq-tiles ds-tiles-3">
      <div class="ds-tile" ${dsTileTip(`<b>Total em aquisições</b><span>Compras <em>${compras}</em></span><span>Unidades <em>${un} un.</em></span><span class='ds-tip-sec'>${EXPLICA.aquisicoes}</span>`)}>${dsTileRot('Total em aquisições')}<b>${fmtBRL(aq)}</b></div>
      <div class="ds-tile" ${dsTileTip(`<b>Caixa do período</b><span>Vendas <em>${fmtBRL(fat)}</em></span><span>− Aquisições <em>${fmtBRL(aq)}</em></span><span class='ds-tip-total'>= Caixa <em>${caixa<0?'−':''}${fmtBRL(Math.abs(caixa))}</em></span><span class='ds-tip-sec'>${EXPLICA.caixa}</span>`)}>${dsTileRot('Caixa do período')}<b class="${caixa<0?'neg':''}">${caixa<0?'−':''}${fmtBRL(Math.abs(caixa))}</b></div>
      <div class="ds-tile" ${dsTileTip(`<b>Retorno das compras</b><span class='ds-tip-sec'>${isFinite(ret) ? `A cada R$ 100 em compras, ${fmtBRL(Math.max(0,ret))} de lucro nas vendas.` : 'Sem compras no período.'}</span>`)}>${dsTileRot('Retorno das compras')}<b class="${ret<0?'neg':''}">${fmtPctDs(ret)}</b></div>
    </div>
  </div>`;
}
function dsBlocoEvolucao(vendas, de, ate, aqs){
  aqs = aqs || [];
  const ini = de || vendas.reduce((a,v)=>v.data<a?v.data:a, vendas[0].data);
  let fim = ate || vendas.reduce((a,v)=>v.data>a?v.data:a, vendas[0].data);
  if(fim > hoje()) fim = hoje();   // período atual: o gráfico para em hoje (sem dias futuros zerados)
  const dias = Math.round((dataDe(fim)-dataDe(ini))/86400000)+1;
  if(dias<2) return '';
  const porMes = dias>62;
  const pontos = [];
  if(porMes){
    const d = dataDe(ini); d.setDate(1);
    const f = dataDe(fim);
    while(d<=f){ pontos.push({ chave:isoDe(d).slice(0,7), rotulo:MESES[d.getMonth()].slice(0,3)+'/'+String(d.getFullYear()).slice(2), fat:0, lucro:0, n:0 }); d.setMonth(d.getMonth()+1); }
  } else {
    const d = dataDe(ini), f = dataDe(fim);
    while(d<=f){ pontos.push({ chave:isoDe(d), rotulo:fmtData(isoDe(d)).slice(0,5), fat:0, lucro:0, n:0 }); d.setDate(d.getDate()+1); }
  }
  const idx = new Map(pontos.map((p,i)=>[p.chave,i]));
  vendas.forEach(v=>{ const i = idx.get(porMes ? v.data.slice(0,7) : v.data); if(i==null) return; pontos[i].fat+=v.receita; pontos[i].lucro+=v.lucro; pontos[i].qtd=(pontos[i].qtd||0)+v.qtd; pontos[i].qtdS=(pontos[i].qtdS||0)+v.qtdS; });
  pontos.forEach(p=>p.aq = 0);
  aqs.forEach(a=>{ const i = idx.get(porMes ? a.data.slice(0,7) : a.data); if(i!=null) pontos[i].aq += a.valor; });
  const temAq = aqs.length>0;
  // 2.29.0: metas no gráfico — pontos por dia usam a meta do dia; pontos por mês, a meta do mês
  const mt = metasConfig()[porMes ? 'mes' : 'dia'], verLucro = acessoTotal() || nivelAtual()==='consulta';
  const mf = mt.fat || 0, ml = verLucro ? (mt.lucro || 0) : 0;
  pontos.forEach(p=>{ p.mf = mf; p.ml = ml; });
  dsSerie = { pontos, porMes, mf, ml };
  return `<div class="ds-card">
    <div class="ds-cab"><div><h3>Evolução no tempo</h3><small>${porMes?'Por mês':'Por dia'} · ${['faturamento','lucro'].concat(temAq?['aquisições']:[], mf||ml?['metas']:[]).join(', ').replace(/, ([^,]*)$/,' e $1')}</small></div>
      <div class="ds-legenda ds-leg-clica" id="dsLegenda">${dsLegItem('fat', `<i style="background:${DS_COR.fat}"></i>Faturamento`)}${dsLegItem('lucro', `<i style="background:${DS_COR.lucro}"></i>Lucro`)}${temAq?dsLegItem('aq', `<i class="ds-leg-tracejado" style="color:${DS_COR.aq}"></i>Aquisições`):''}${mf?dsLegItem('mf', `<i class="ds-leg-meta" style="color:${DS_COR.fat}"></i>Meta de faturamento ${porMes?'(mês)':'(dia)'}`):''}${ml?dsLegItem('ml', `<i class="ds-leg-meta" style="color:${DS_COR.lucro}"></i>Meta de lucro ${porMes?'(mês)':'(dia)'}`):''}</div></div>
    <div class="ds-linha-wrap" id="dsLinha">${svgLinha(pontos)}</div>
  </div>`;
}
function svgLinha(pontos){
  const W = Math.max(300, Math.min(944, (document.getElementById('dsConteudo')?.clientWidth||900) - 34)), H = 220;
  const m = { l:58, r:16, t:14, b:26 };
  const iw = W-m.l-m.r, ih = H-m.t-m.b;
  const vF = dsVe('fat'), vL = dsVe('lucro'), vA = dsVe('aq'), vMf = dsVe('mf'), vMl = dsVe('ml');
  const maxV = topoEixo(Math.max(...pontos.map(p=>Math.max(vF?p.fat:0, vL?p.lucro:0, vA?(p.aq||0):0, vMf?(p.mf||0):0, vMl?(p.ml||0):0)), 0));
  const temAq = vA && pontos.some(p=>p.aq>0);
  const minV = Math.min(0, ...pontos.map(p=>vL ? p.lucro : 0));
  const minE = minV<0 ? -topoEixo(-minV) : 0;
  const y = v=> m.t + ih - (v-minE)/(maxV-minE)*ih;
  const x = i=> m.l + (pontos.length===1 ? iw/2 : i*iw/(pontos.length-1));
  const ticks = [minE, ...[0.25,0.5,0.75,1].map(f=>minE+(maxV-minE)*f)].filter((v,i,a)=>a.indexOf(v)===i);
  const grade = ticks.map(v=>`<line x1="${m.l}" x2="${W-m.r}" y1="${y(v)}" y2="${y(v)}" class="ds-grid${v===0?' zero':''}"/>
    <text x="${m.l-8}" y="${y(v)+4}" class="ds-eixo" text-anchor="end">${fmtCompacto(v)}</text>`).join('');
  const passo = Math.ceil(pontos.length/ Math.max(2, Math.floor(iw/62)));
  const rot = pontos.map((p,i)=> (i%passo===0 || i===pontos.length-1) ? `<text x="${x(i)}" y="${H-6}" class="ds-eixo" text-anchor="middle">${p.rotulo}</text>` : '').join('');
  const caminho = k=> pontos.map((p,i)=>`${i?'L':'M'}${x(i).toFixed(1)},${y(p[k]).toFixed(1)}`).join('');
  const area = `M${x(0)},${y(Math.max(0,minE))}` + pontos.map((p,i)=>`L${x(i).toFixed(1)},${y(p.fat).toFixed(1)}`).join('') + `L${x(pontos.length-1)},${y(Math.max(0,minE))}Z`;
  const ult = pontos.length-1;
  return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Faturamento, lucro${temAq?' e aquisições':''} ${dsSerie&&dsSerie.porMes?'por mês':'por dia'}">
    ${grade}${rot}
    ${vF ? `<path d="${area}" fill="${DS_COR.fat}" opacity=".1"/>` : ''}
    ${pontos[0].mf && vMf ? `<line x1="${m.l}" x2="${W-m.r}" y1="${y(pontos[0].mf)}" y2="${y(pontos[0].mf)}" stroke="${DS_COR.fat}" stroke-width="2" stroke-dasharray="1 5" stroke-linecap="round" opacity=".9"/>` : ''}
    ${pontos[0].ml && vMl ? `<line x1="${m.l}" x2="${W-m.r}" y1="${y(pontos[0].ml)}" y2="${y(pontos[0].ml)}" stroke="${DS_COR.lucro}" stroke-width="2" stroke-dasharray="1 5" stroke-linecap="round" opacity=".9"/>` : ''}
    ${vF ? `<path d="${caminho('fat')}" fill="none" stroke="${DS_COR.fat}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>` : ''}
    ${vL ? `<path d="${caminho('lucro')}" fill="none" stroke="${DS_COR.lucro}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>` : ''}
    ${temAq ? `<path d="${caminho('aq')}" fill="none" stroke="${DS_COR.aq}" stroke-width="2" stroke-dasharray="6 4" stroke-linejoin="round" stroke-linecap="round"/>
    <circle cx="${x(ult)}" cy="${y(pontos[ult].aq)}" r="4" fill="${DS_COR.aq}" stroke="#fff" stroke-width="2"/>` : ''}
    ${vF ? `<circle cx="${x(ult)}" cy="${y(pontos[ult].fat)}" r="4" fill="${DS_COR.fat}" stroke="#fff" stroke-width="2"/>` : ''}
    ${vL ? `<circle cx="${x(ult)}" cy="${y(pontos[ult].lucro)}" r="4" fill="${DS_COR.lucro}" stroke="#fff" stroke-width="2"/>` : ''}
    <g id="dsCruz" style="display:none"><line class="ds-cruz" y1="${m.t}" y2="${m.t+ih}"/>
      ${vF ? `<circle class="ds-cruz-f" r="5" fill="${DS_COR.fat}" stroke="#fff" stroke-width="2"/>` : ''}${vL ? `<circle class="ds-cruz-l" r="5" fill="${DS_COR.lucro}" stroke="#fff" stroke-width="2"/>` : ''}${temAq?`<circle class="ds-cruz-a" r="5" fill="${DS_COR.aq}" stroke="#fff" stroke-width="2"/>`:''}</g>
    <rect id="dsCaptura" x="${m.l}" y="${m.t}" width="${iw}" height="${ih}" fill="transparent"
      data-ml="${m.l}" data-iw="${iw}" data-n="${pontos.length}" data-min="${minE}" data-max="${maxV}" data-t="${m.t}" data-ih="${ih}"/>
  </svg>`;
}
function ligarCrosshair(){
  const r = document.getElementById('dsCaptura');
  if(!r || !dsSerie) return;
  const d = r.dataset, n = +d.n, pontos = dsSerie.pontos;
  const y = v=> +d.t + +d.ih - (v - +d.min)/(+d.max - +d.min) * +d.ih;
  const xi = i=> +d.ml + (n===1 ? +d.iw/2 : i * +d.iw/(n-1));
  const g = document.getElementById('dsCruz');
  const mover = ev=>{
    const svg = r.ownerSVGElement, bx = svg.getBoundingClientRect();
    const px = (ev.touches?ev.touches[0].clientX:ev.clientX) - bx.left;
    const i = Math.max(0, Math.min(n-1, Math.round((px - +d.ml)/(+d.iw/Math.max(1,n-1)))));
    const p = pontos[i], X = xi(i);
    g.style.display = '';
    g.querySelector('line').setAttribute('x1',X); g.querySelector('line').setAttribute('x2',X);
    const cf = g.querySelector('.ds-cruz-f'), cl = g.querySelector('.ds-cruz-l');
    if(cf){ cf.setAttribute('cx',X); cf.setAttribute('cy',y(p.fat)); }
    if(cl){ cl.setAttribute('cx',X); cl.setAttribute('cy',y(p.lucro)); }
    const ca = g.querySelector('.ds-cruz-a'); if(ca){ ca.setAttribute('cx',X); ca.setAttribute('cy',y(p.aq||0)); }
    mostrarTip(`<b>${dsSerie.porMes ? p.rotulo : fmtData(p.chave)+' · '+SEMANA_CURTA[dataDe(p.chave).getDay()]}</b>
      ${cf ? `<span><i style="background:${DS_COR.fat}"></i>Faturamento <em>${p.mf && p.fat>=p.mf ? DS_META_OK : ''}${fmtBRL(p.fat)}</em></span>` : ''}
      ${cl ? `<span><i style="background:${DS_COR.lucro}"></i>Lucro <em>${p.ml && p.lucro>=p.ml ? DS_META_OK : ''}${fmtBRL(p.lucro)}</em></span>` : ''}${g.querySelector('.ds-cruz-a') ? `
      <span><i style="background:${DS_COR.aq}"></i>Aquisições <em>${fmtBRL(p.aq||0)}</em></span>` : ''}
      <span class="ds-tip-sec">${fmtQtd(p)}</span>`, bx.left+X, bx.top + +d.t);
  };
  r.addEventListener('mousemove', mover);
  r.addEventListener('touchstart', mover, {passive:true});
  r.addEventListener('touchmove', mover, {passive:true});
  r.addEventListener('mouseleave', ()=>{ g.style.display='none'; esconderTip(); });
}

/* ----- Vendas por categoria (barras horizontais, uma cor) ----- */
function dsCategoriasLista(vendas){
  const g = {};
  vendas.filter(v=>!v.ajuste).forEach(v=>{ const c = v.p.categoria; g[c] = g[c] || { nome:c, fat:0, lucro:0, qtd:0, qtdS:0 }; g[c].fat+=v.receita; g[c].lucro+=v.lucro; g[c].qtd+=v.qtd; g[c].qtdS+=v.qtdS; });
  return Object.values(g).sort((a,b)=>b.fat-a.fat);
}
function dsBlocoCategorias(vendas){
  const todas = dsCategoriasLista(vendas);
  if(!todas.length) return '';
  return `<div class="ds-card">
    <div class="ds-cab"><div><h3>Categorias mais vendidas</h3><small>Top ${Math.min(5,todas.length)} por faturamento no período</small></div></div>
    ${dsBarrasCategoriasHtml(todas.slice(0,5), todas)}
    ${todas.length>5 ? `<button class="ds-mais" onclick="dsVerCategorias()">Ver tudo (${todas.length} categorias) →</button>` : ''}
  </div>`;
}
function dsVerCategorias(){
  const todas = dsCategoriasLista(dsVendasAtuais);
  abrirInfo('Vendas por categoria', `<p class="dica" style="margin:0 0 10px">${escapar(rotuloDe(dsPeriodo))} · faturamento de cada categoria</p>` + dsBarrasCategoriasHtml(todas, todas));
}
function dsBarrasCategoriasHtml(lista, todas){
  const max = todas[0].fat || 1, total = soma(todas,'fat') || 1;
  return `<div class="ds-barras">${lista.map(c=>`
      <div class="ds-barra-linha" data-tip="<b>${escapar(c.nome)}</b><span>Faturamento <em>${fmtBRL(c.fat)}</em></span><span>Lucro <em>${fmtBRL(c.lucro)}</em></span><span>Margem <em>${fmtPctDs(c.fat?c.lucro/c.fat*100:NaN)}</em></span><span class='ds-tip-sec'>${fmtQtd(c)} · ${fmtPctDs(c.fat/total*100)} do faturamento</span>">
        <div class="ds-barra-rot">${escapar(c.nome)}<small>${fmtQtd(c)} · margem ${fmtPctDs(c.fat?c.lucro/c.fat*100:NaN)}</small></div>
        <div class="ds-barra-trilho"><div class="ds-barra" style="width:${Math.max(1.5, c.fat/max*100)}%;background:${DS_COR.fat}"></div></div>
        <div class="ds-barra-val">${fmtBRL(c.fat)}</div>
      </div>`).join('')}</div>`;
}

/* ----- Horários de melhor fluxo: vendas por faixa de 1 hora (só as que têm horário registrado) ----- */
function dsBlocoHorarios(vendas){
  const g = {};
  let semHora = 0;
  vendas.forEach(v=>{
    const h = parseInt((v.m.hora||'').slice(0,2));
    if(isNaN(h)){ semHora++; return; }
    g[h] = g[h] || { h, vendas:new Set(), fat:0, qtd:0, qtdS:0 };
    if(contaVenda(v)) g[h].vendas.add(v.m.vendaId || v.m.id); g[h].fat += v.receita; g[h].qtd += v.qtd; g[h].qtdS += v.qtdS;
  });
  const lista = Object.values(g).map(x=>({ ...x, n:x.vendas.size })).sort((a,b)=>b.n-a.n || b.fat-a.fat).slice(0,5);
  if(!lista.length) return '';
  const max = lista[0].n || 1, faixa = h=>`${String(h).padStart(2,'0')}h às ${String((h+1)%24).padStart(2,'0')}h`;
  return `<div class="ds-card">
    <div class="ds-cab"><div><h3>Horários de maior movimento</h3><small>As faixas de 1 hora com mais vendas no período${semHora ? ' (vendas sem horário registrado ficam de fora)' : ''}</small></div></div>
    <ol class="ds-rank">${lista.map((x,i)=>`
      <li data-tip="<b>${faixa(x.h)}</b><span>Vendas <em>${x.n}</em></span><span>Faturamento <em>${fmtBRL(x.fat)}</em></span><span class='ds-tip-sec'>${fmtQtd(x)}</span>">
        <span class="ds-rank-n">${i+1}</span>
        <div class="ds-rank-corpo"><div class="ds-rank-topo"><span>${faixa(x.h)}</span><b>${x.n} venda(s)</b></div>
          <div class="ds-mini"><div style="width:${x.n/max*100}%;background:${DS_COR.lucro}"></div></div>
          <small>${fmtBRL(x.fat)} · ${fmtQtd(x)}</small></div>
      </li>`).join('')}</ol>
  </div>`;
}

/* ----- Categorias × horário (2.26.0, simplificado): o horário de pico de cada categoria ----- */
function dsBlocoCatHora(vendas){
  const porCat = {};
  vendas.forEach(v=>{
    if(!contaVenda(v) || v.ajuste) return;
    const h = parseInt((v.m.hora||'').slice(0,2)); if(isNaN(h)) return;
    const c = v.p.categoria || 'Sem categoria';
    const g = porCat[c] = porCat[c] || { c, fat:0, vendas:new Set(), h:{} };
    const k = v.m.vendaId || v.m.id;
    g.fat += v.receita; g.vendas.add(k);
    const x = g.h[h] = g.h[h] || { h, vendas:new Set(), fat:0 };
    x.vendas.add(k); x.fat += v.receita;
  });
  const cats = Object.values(porCat).sort((a,b)=>b.vendas.size-a.vendas.size || b.fat-a.fat).slice(0,5);
  if(!cats.length) return '';
  const faixa = h=>`${String(h).padStart(2,'0')}h e ${String((h+1)%24).padStart(2,'0')}h`;
  const lista = cats.map(g=>{ const pico = Object.values(g.h).sort((a,b)=>b.vendas.size-a.vendas.size || b.fat-a.fat)[0]; return { ...g, pico, n:pico.vendas.size }; });
  return `<div class="ds-card">
    <div class="ds-cab"><div><h3>Categorias × horário</h3><small>O melhor horário das categorias com mais vendas no período</small></div></div>
    <ol class="ds-rank ds-ch-lista">${lista.map((x,i)=>`
      <li data-tip="<b>${escapar(x.c)}</b><span>Vendas no período <em>${x.vendas.size}</em></span><span>Melhor horário <em>entre ${faixa(x.pico.h)}</em></span><span>Vendas nesse horário <em>${x.n}</em></span>">
        <span class="ds-rank-n">${i+1}</span>
        <div class="ds-rank-corpo"><div class="ds-rank-topo"><span>${escapar(x.c)} <em class="ds-ch-pico">· ${x.vendas.size} venda${x.vendas.size===1?'':'s'}</em></span><b class="ds-ch-melhor">melhor horário entre ${faixa(x.pico.h)}</b></div></div>
      </li>`).join('')}</ol>
  </div>`;
}

/* ----- Calendário (2.26.0): cada dia colorido pelo número de vendas (5 tons de azul).
   Mês: um calendário grande. Ano ou período longo: mini calendários lado a lado. Semana e dia: não aparece. ----- */
function dsBlocoCalendario(vendas, de, ate){
  const ini = de || vendas.reduce((a,v)=>v.data<a?v.data:a, vendas[0].data);
  const dias = Math.round((dataDe(ate || hoje())-dataDe(ini))/86400000)+1;
  if(dias<=7) return '';
  let fim = ate || hoje(); if(fim > hoje()) fim = hoje();   // dias futuros ficam apagados
  const g = {};
  vendas.forEach(v=>{
    const x = g[v.data] = g[v.data] || { vendas:new Set(), fat:0, lucro:0 };
    if(contaVenda(v)) x.vendas.add(v.m.vendaId || v.m.id);
    x.fat += v.receita; x.lucro += v.lucro;
  });
  const max = Math.max(1, ...Object.values(g).map(x=>x.vendas.size));
  const pendDia = {};   // 2.27.0: dias de vendas com parte "A receber" ainda em aberto
  pendenciasLista().forEach(x=>{ pendDia[x.data] = cent((pendDia[x.data]||0) + x.valor); });
  let temPend = false;
  const passo = n=> n<=0 ? 0 : Math.min(5, Math.ceil(n/max*5));
  const total = acessoTotal();
  const meses = [];
  for(const d = dataDe(ini.slice(0,7)+'-01'), f = dataDe(fim); d<=f; d.setMonth(d.getMonth()+1)) meses.push(new Date(d));
  const vis = meses.slice(-24);   // "Todo o período" muito longo: os últimos 24 meses
  const grande = vis.length===1;
  const mesHtml = m=>{
    const ano = m.getFullYear(), mes = m.getMonth(), nDias = new Date(ano, mes+1, 0).getDate();
    const cels = [];
    for(let i=0; i<m.getDay(); i++) cels.push('<span class="ds-cal-vazio"></span>');
    for(let dia=1; dia<=nDias; dia++){
      const iso = `${ano}-${String(mes+1).padStart(2,'0')}-${String(dia).padStart(2,'0')}`;
      if(iso<ini || iso>fim){ cels.push(`<span class="ds-cal-fora">${grande?dia:''}</span>`); continue; }
      const x = g[iso], n = x ? x.vendas.size : 0;
      const pd = pendDia[iso]; if(pd) temPend = true;
      const tip = `<b>${fmtData(iso)} · ${SEMANA_EXTENSO[dataDe(iso).getDay()]}</b><span>Vendas <em>${n}</em></span><span>Faturamento <em>${fmtBRL(x ? x.fat : 0)}</em></span>${total && x ? `<span>Lucro <em>${fmtBRL(x.lucro)}</em></span>` : ''}${pd ? `<span>A receber <em>${fmtBRL(pd)}</em></span>` : ''}`;
      cels.push(`<span class="ds-ch-cel t${passo(n)}${iso===hoje()?' hoje':''}${pd?' com-pend':''}" data-tip="${tip}">${grande ? dia : ''}</span>`);
    }
    return `<div class="ds-cal-mes">${grande ? '' : `<div class="ds-cal-nome">${MESES[mes].slice(0,3)}${vis.some(x=>x.getFullYear()!==ano) || meses.length>12 ? '/'+String(ano).slice(2) : ''}</div>`}
      <div class="ds-cal-grade">${['D','S','T','Q','Q','S','S'].map(x=>`<span class="ds-cal-sem">${x}</span>`).join('')}${cels.join('')}</div></div>`;
  };
  return `<div class="ds-card">
    <div class="ds-cab"><div><h3>Calendário</h3><small>Número de vendas de cada dia${meses.length>vis.length ? ' · últimos 24 meses' : ''} · passe o mouse ou toque num dia para ver os detalhes</small></div></div>
    ${(()=>{ const meses = vis.map(mesHtml).join('');   // monta antes da legenda (descobre se há dias com pendência)
      return `<div class="ds-cal${grande ? ' grande' : ''}">${meses}</div>
    <div class="ds-ch-leg${grande ? ' centro' : ''}"><span>menos vendas</span>${[1,2,3,4,5].map(t=>`<i class="ds-ch-cel t${t}"></i>`).join('')}<span>mais vendas</span>${temPend ? '<span class="ds-cal-leg-pend"><i></i>Dias com pendência</span>' : ''}</div>`; })()}
  </div>`;
}

/* ----- Formas de pagamento (só registro: o app não processa pagamentos) ----- */
function dsBlocoPagamentos(vendas){
  const g = {};
  // venda paga com duas formas: cada forma recebe a sua parte do valor (ex.: R$ 20 em Espécie e R$ 30 em Pix)
  vendas.forEach(v=>partesPagamento(v.m).forEach(({id:k, frac})=>{
    if(k==='areceber') return;   // 2.26.0: a parte "A receber" entra na forma real, no dia do recebimento
    g[k] = g[k] || { id:k, fat:0, qtd:0, qtdS:0, vendas:new Set() };
    g[k].fat += v.receita*frac; g[k].qtd += v.qtd*frac; g[k].qtdS += v.qtdS*frac; if(!v.devolucao) g[k].vendas.add(v.recebimento ? 'rc:'+v.m.recebId : v.m.vendaId || v.m.id);
  }));
  Object.values(g).forEach(x=>x.qtd = Math.round(x.qtd));
  // da forma mais usada (nº de vendas) para a menos usada; empate: maior faturamento
  const lista = Object.keys(g).map(k=>({ ...g[k], nome: k ? nomePagamento(k) : 'Não informada', n:g[k].vendas.size }))
    .filter(x=>Math.abs(x.fat) > 0.004)   // 2.31.0: forma com R$ 0,00 não aparece
    .sort((a,b)=>b.n-a.n || b.fat-a.fat);
  if(!lista.length) return '';
  const max = Math.max(...lista.map(x=>x.fat)) || 1, total = soma(lista,'fat') || 1;
  return `<div class="ds-card">
    <div class="ds-cab"><div><h3>Formas de pagamento</h3><small>Faturamento no período, pela forma registrada em cada venda. Venda paga com duas formas entra em cada uma com a sua parte.</small></div></div>
    <div class="ds-barras">${lista.map(c=>`
      <div class="ds-barra-linha" data-tip="<b>${escapar(c.nome)}</b><span>Faturamento <em>${fmtBRL(c.fat)}</em></span><span>Vendas <em>${c.n}</em></span><span class='ds-tip-sec'>${fmtQtd(c)} · ${fmtPctDs(c.fat/total*100)} do faturamento</span>">
        <div class="ds-barra-rot">${escapar(c.nome)}<small>${c.n} venda(s) · ${fmtPctDs(c.fat/total*100)}</small></div>
        <div class="ds-barra-trilho"><div class="ds-barra" style="width:${Math.max(1.5, c.fat/max*100)}%;background:${c.id ? DS_COR.fat : DS_COR.neutro}"></div></div>
        <div class="ds-barra-val">${fmtBRL(c.fat)}</div>
      </div>`).join('')}</div>
  </div>`;
}

/* ----- Descontos: quanto foi dado (promoções + manuais) e quanto isso tirou do lucro -----
   Cada saída de venda com desconto guarda o preço cheio (precoCheio) e o desconto total da linha (desconto),
   que já inclui a promoção (descPromo) e a parte do desconto da venda toda. */
/* ----- Vendas (2.16.0): cada venda do período com total, lucro e margem; tocar abre o lucro de cada item ----- */
let dsVendasGrupos = [];
function dsVendasLista(vendas){
  const g = new Map();
  vendas.forEach(v=>{
    const k = v.recebimento ? 'rc:'+v.m.recebId : v.m.vendaId || ('m:'+v.m.id);   // recebimento de fiado: linha à parte
    let x = g.get(k);
    if(!x){ x = { k, data:v.data, hora:v.m.hora||'', itens:[], receita:0, custo:0, lucro:0, pend:0, combos:new Set(), m:v.mOrig || v.m, recebimento:!!v.recebimento }; g.set(k, x); }
    x.itens.push(v); x.receita += v.receita; x.custo += v.custo; x.lucro += v.lucro; x.pend += v.pend||0; if(v.pendRec) x.pendRec = v.pendRec;
    if(v.m.comboTitulo) x.combos.add(v.m.comboTitulo);
  });
  return [...g.values()].sort((a,b)=>(b.data+b.hora).localeCompare(a.data+a.hora));
}
function dsVendaRotulo(x){
  if(x.recebimento) return `Recebimento · venda de ${fmtData(x.m.dataVenda).slice(0,5)}`;   // 2.26.0
  if(x.itens.some(v=>v.devolucao)) return x.itens.every(v=>v.devolucao) ? 'Devolução' : 'Troca';   // 2.24.0
  const itens = x.itens.filter(v=>!v.ajuste);
  if(x.combos.size) return 'Combo ' + [...x.combos].join(' + ') + (itens.some(v=>!v.m.comboTitulo) ? ' + outros itens' : '');
  if(itens.length<=1) return itens[0] ? (itens[0].avulsa ? itens[0].p.nome : nomeVar(itens[0].p, (itens[0].mOrig||itens[0].m).var)) : 'Venda';
  return 'Vários';   // venda com vários itens: os nomes aparecem ao tocar na venda (2.18.1)
}
function dsVendaQtdItens(x){   // combo/kit conta como 1 item (2.20.0)
  const its = x.itens.filter(v=>!v.ajuste), cbs = new Set(its.filter(v=>v.m.comboId).map(v=>v.m.comboInst||v.m.comboId));
  const n = its.filter(v=>!v.m.comboId).length + cbs.size;
  return n>1 ? `${n} itens · ` : '';
}
function dsVendasHtml(lista, umDia){
  return `<div class="ds-vendas">${lista.map(x=>{ const i = dsVendasGrupos.indexOf(x), mg = x.receita ? x.lucro/x.receita*100 : NaN; return `
    <button type="button" class="ds-venda" onclick="dsVendaDetalhe(${i})">
      <span class="ds-venda-quando">${umDia ? '' : fmtData(x.data).slice(0,5)+' '}${escapar(x.hora||'')}</span>
      <span class="ds-venda-nome">${escapar(dsVendaRotulo(x))}<em>${escapar(dsVendaQtdItens(x) + (textoPagamentos(x.m) || ''))}</em></span>
      <span class="ds-venda-num"><b>${fmtBRL(x.receita)}</b><i>${x.pend>0.004 ? `+ ${fmtBRL(x.pend)} ${x.pendRec ? 'recebido em '+fmtData(x.pendRec).slice(0,5) : 'a receber'}` : x.recebimento ? 'recebido' : 'total'}</i></span>
      <span class="ds-venda-num${x.lucro<0?' neg':''}"><b>${fmtBRL(x.lucro)}</b><i>lucro · ${fmtPctDs(mg)}</i></span>
    </button>`; }).join('')}</div>`;
}
function dsBlocoVendas(vendas, umDia){
  dsVendasGrupos = dsVendasLista(vendas);
  if(!dsVendasGrupos.length) return '';
  const MAX = 8, n = dsVendasGrupos.length;
  return `<div class="ds-card">
    <div class="ds-cab"><div><h3>Vendas</h3><small>${n} venda(s) no período, da mais recente para a mais antiga · toque numa venda para ver o lucro de cada item</small></div></div>
    ${dsVendasHtml(dsVendasGrupos.slice(0,MAX), umDia)}
    ${n>MAX ? `<button class="ds-mais" onclick="dsVerVendas(${umDia?'true':'false'})">Ver todas as ${n} vendas →</button>` : ''}
  </div>`;
}
let dsListaUmDia = null;   // 2.25.0: a lista "todas as vendas" está aberta (para o Voltar do detalhe)
function dsVerVendas(umDia){
  abrirInfo(`Vendas · ${rotuloDe(dsPeriodo)}`, dsVendasHtml(dsVendasGrupos, umDia));
  dsListaUmDia = !!umDia;
}
function dsVendaDetalhe(i){
  const x = dsVendasGrupos[i]; if(!x) return;
  const voltar = aberto('modalInfo') && dsListaUmDia!==null ? dsListaUmDia : null;   // veio da lista completa: botão para voltar a ela
  dsListaUmDia = null;
  vendaDetalheAbrir(x, { voltar });
}
/* 2.37.0: "Detalhes da venda" é a mesma janela nas Métricas, no Histórico e no Painel do Produto (ver antes de editar).
   Caixa: sem custo e sem lucro. O rodapé tem "Editar venda" (ou "Desfazer troca"), que pede a senha fora do Gerente. */
function vendaDetalheAbrir(x, o){
  o = o || {};
  const voltar = o.voltar!=null ? o.voltar : null, semCusto = nivelAtual()==='caixa';
  const linhas = [...x.itens].sort((a,b)=>(a.ajuste?1:0)-(b.ajuste?1:0) || b.receita-a.receita);
  const troca = x.itens.some(v=>v.devolucao);
  const mg = x.receita ? x.lucro/x.receita*100 : NaN;
  const rot = dsVendaRotulo(x);
  const obs = (x.itens.find(v=>v.m && v.m.obs) || {}).m;
  abrirInfo(rot==='Vários' ? `Venda de ${fmtData(x.data).slice(0,5)}${x.hora?' às '+x.hora:''}` : rot, `
    ${voltar!==null ? `<button type="button" class="ds-voltar" onclick="dsVerVendas(${voltar})">← Voltar para todas as vendas</button>` : ''}
    <p class="dica" style="margin:0 0 10px">${fmtData(x.data)}${x.hora?' às '+escapar(x.hora):''}${textoPagamentos(x.m)?' · '+escapar(textoPagamentos(x.m) + trocoSufixo(x.m)):''}</p>
    ${obs ? `<p class="dica ds-vd-obs">Observação: ${escapar(obs.obs)}</p>` : ''}
    <div class="ds-vd${semCusto?' sem-custo':''}">
      <div class="ds-vd-cab"><span>Item</span><span>Valor</span>${semCusto ? '' : '<span>Custo</span><span>Lucro</span>'}</div>
      ${(()=>{ const lin = v=>`<div class="ds-vd-linha${v.ajuste?' ajuste':''}">
        <span>${escapar(v.ajuste || v.avulsa ? v.p.nome : nomeVar(v.p, (v.mOrig||v.m).var))}<small>${v.ajuste ? (v.m.comboKit ? 'ajuste do kit' : 'ajuste do combo') : fmtQtd(v)}${v.m.comboTitulo && !v.ajuste ? ' · combo '+escapar(v.m.comboTitulo) : ''}</small></span>
        <span>${fmtBRL(v.receita)}</span>${semCusto ? '' : `<span>${v.ajuste ? '—' : fmtBRL(v.custo)}</span><span class="${v.lucro<0?'neg':''}">${fmtBRL(v.lucro)}</span>`}</div>`;
        if(!troca) return linhas.map(lin).join('');
        // 2.27.0: troca → itens levados · total da compra nova · devolvidos · crédito da troca
        const comp = linhas.filter(v=>!v.devolucao), dev = linhas.filter(v=>v.devolucao);
        const sub = (r0, xs, cls)=>{ const r = soma(xs,'receita'), c = soma(xs,'custo'), l = r-c;
          return `<div class="ds-vd-linha subtotal ${cls}"><span>${r0}</span><span>${fmtBRL(r)}</span>${semCusto ? '' : `<span>${fmtBRL(c)}</span><span class="${l<0?'neg':''}">${fmtBRL(l)}</span>`}</div>`; };
        return comp.map(lin).join('') + (comp.length ? sub('Total da compra nova', comp, '') : '')
          + dev.map(lin).join('') + (dev.length ? sub('Crédito da troca', dev, 'credito') : ''); })()}
      <div class="ds-vd-linha total"><span>${troca ? 'Total da troca' : x.recebimento ? 'Total recebido' : x.pend>0.004 ? 'Pago no dia' : 'Total da venda'}${semCusto ? '' : `<small>margem ${fmtPctDs(mg)}</small>`}</span><span>${fmtBRL(x.receita)}</span>${semCusto ? '' : `<span>${fmtBRL(x.custo)}</span><span class="${x.lucro<0?'neg':''}">${fmtBRL(x.lucro)}</span>`}</div>
    </div>
    ${x.pend>0.004 ? `<p class="dica" style="margin:10px 0 0">${fmtBRL(x.pend)} ${x.pendRec ? `recebido em ${fmtData(x.pendRec)}: conta nas métricas desse dia` : 'a receber: conta nas métricas no dia do recebimento'}.</p>` : ''}
    ${x.recebimento ? `<p class="dica" style="margin:10px 0 0">Pagamento pendente da venda de ${fmtData(x.m.dataVenda)}${x.m.horaVenda ? ' às '+escapar(x.m.horaVenda) : ''}, recebido em ${fmtData(x.data)}.</p>` : ''}
    ${(()=>{ const vid = x.recebimento ? x.m.refVenda || x.m.vendaId : x.m.vendaId;   // 2.26.0: atalho para a edição da venda
      if(!vid || nivelAtual()==='consulta') return '';
      if(troca) return `<div class="rodape-modal"><button class="btn btn-vermelho" onclick="fechar('modalInfo');desfazerTrocaPedir('${escapar(vid)}')">Desfazer troca</button></div>`;
      return `<div class="rodape-modal"><button class="btn btn-escuro" onclick="fechar('modalInfo');pedirEdicaoVenda('${escapar(vid)}')">Editar venda</button></div>`; })()}`);
}
/* 2.37.0: Histórico e Painel do Produto → toque na venda abre primeiro os Detalhes da venda */
function verVenda(vid, data){
  if(!vid) return;
  const deste = v=>(v.mOrig||v.m).vendaId===vid && !v.recebimento;
  let vs = data ? vendasDe(data, data).filter(deste) : [];
  if(!vs.length) vs = vendasDe().filter(deste);
  const x = dsVendasLista(vs)[0];
  if(!x){ if(vendaEhTroca(vid)) desfazerTrocaPedir(vid); else pedirEdicaoVenda(vid); return; }   // venda sem valor nas Métricas: vai direto
  vendaDetalheAbrir(x);
}
function verVendaDoMov(pid, mid){ const p = prod(pid), m = p && p.movimentacoes.find(x=>x.id===mid); if(m) verVenda(m.vendaId, m.data); }
/* 2.37.0: Detalhes da compra (compra em lote), com "Editar compra" no rodapé — só Gerente e Administrador (mostra custo) */
function verCompra(loteId){
  if(!loteId || !acessoTotal()) return;
  const partes = compraPartes(loteId); if(!partes.length) return;
  const m0 = partes[0].m, total = cent(partes.reduce((t,x)=>t + x.m.qtd*(x.m.custoUnit||0), 0)), un = partes.reduce((t,x)=>t + x.m.qtd, 0);
  const forn = [...new Set(partes.map(x=>x.m.fornecedor).filter(Boolean))].join(', ');
  const obs = (partes.find(x=>x.m.obs) || {}).m;
  abrirInfo('Compra de mercadoria', `
    <p class="dica" style="margin:0 0 10px">${fmtData(m0.data)}${m0.hora?' às '+escapar(m0.hora):''}${forn ? ' · Fornecedor: '+escapar(forn) : ''}</p>
    ${obs ? `<p class="dica ds-vd-obs">Observação: ${escapar(obs.obs)}</p>` : ''}
    <div class="ds-vd ds-vd-compra">
      <div class="ds-vd-cab"><span>Item</span><span>Qtd</span><span>Custo un.</span><span>Total</span></div>
      ${partes.map(({p,m})=>`<div class="ds-vd-linha"><span>${escapar(nomeVar(p, m.var))}${p.marca?`<small>${escapar(p.marca)}</small>`:''}</span><span>${m.qtd} un.</span><span>${fmtBRL(m.custoUnit||0)}</span><span>${fmtBRL(cent(m.qtd*(m.custoUnit||0)))}</span></div>`).join('')}
      <div class="ds-vd-linha total"><span>Total da compra<small>${partes.length} ${partes.length===1?'item':'itens'} · ${un} un.</small></span><span></span><span></span><span>${fmtBRL(total)}</span></div>
    </div>
    <div class="rodape-modal"><button class="btn btn-escuro" onclick="fechar('modalInfo');pedirEdicaoCompra('${escapar(loteId)}')">Editar compra</button></div>`);
}

function dsBlocoDescontos(vendas){
  let cheio = 0, desc = 0;
  const vendasCom = new Set(), vendasTodas = new Set();
  vendas.forEach(v=>{
    if(v.avulsa || v.recebimento) return;
    const d = v.m.desconto || 0;
    cheio += v.m.precoCheio ? v.m.precoCheio*v.qtd : v.receita;
    vendasTodas.add(v.m.vendaId || v.m.id);
    if(d>0){ desc += d; vendasCom.add(v.m.vendaId || v.m.id); }
  });
  if(desc<=0.004) return '';
  return `<div class="ds-card">
    <div class="ds-cab"><div><h3>Descontos</h3><small>Promoções e descontos no caixa. Cada promoção: Ajustes da Loja → Promoções.</small></div></div>
    <div class="ds-tiles ds-desc-tiles ds-desc-compacto">
      <div class="ds-tile"><span>Total de descontos dados</span><b>${fmtBRL(desc)}</b><small>${fmtPctDs(desc/(cheio||1)*100)} do valor cheio dos produtos</small></div>
      <div class="ds-tile"><span>Vendas com desconto</span><b>${vendasCom.size} de ${vendasTodas.size}</b><small>${fmtPctDs(vendasCom.size/(vendasTodas.size||1)*100)} das vendas</small></div>
    </div>
  </div>`;
}

/* ----- Modal genérico de informações (Métricas "ver mais", desempenho da promoção) ----- */
function abrirInfo(titulo, html){
  document.getElementById('infoTitulo').textContent = titulo;
  const c = document.getElementById('infoCorpo'); c.innerHTML = html; c.scrollTop = 0;
  abrir('modalInfo'); ligarTooltips(c);
}

/* ----- Dias da semana (colunas; destaque no melhor dia) ----- */
function dsBlocoSemana(vendas, de, ate){
  const tot = Array.from({length:7},()=>({ fat:0, qtd:0, qtdS:0 }));
  vendas.forEach(v=>{ const d = dataDe(v.data).getDay(); tot[d].fat+=v.receita; tot[d].qtd+=v.qtd; tot[d].qtdS+=v.qtdS; });
  // quantas vezes cada dia da semana aparece no período (para a média por dia)
  const ini = de || vendas.reduce((a,v)=>v.data<a?v.data:a, vendas[0].data);
  let fim = ate || vendas.reduce((a,v)=>v.data>a?v.data:a, vendas[0].data);
  if(fim > hoje()) fim = hoje();
  const ocorr = Array(7).fill(0);
  for(const d=dataDe(ini), f=dataDe(fim); d<=f; d.setDate(d.getDate()+1)) ocorr[d.getDay()]++;
  const max = Math.max(...tot.map(t=>t.fat)) || 1;
  const melhor = tot.findIndex(t=>t.fat===max);
  return `<div class="ds-card">
    <div class="ds-cab"><div><h3>Desempenho por dia da semana</h3><small>Faturamento por dia da semana · melhor: <b>${SEMANA[melhor]}</b></small></div></div>
    <div class="ds-colunas">${tot.map((t,i)=>`
      <div class="ds-col" data-tip="<b>${SEMANA[i]}</b><span>Faturamento <em>${fmtBRL(t.fat)}</em></span><span>Média por ${SEMANA[i].toLowerCase()} <em>${fmtBRL(ocorr[i]?t.fat/ocorr[i]:0)}</em></span><span class='ds-tip-sec'>${fmtQtd(t)} · ${ocorr[i]} ${SEMANA[i].toLowerCase()}(s) no período</span>">
        <div class="ds-col-val">${i===melhor?fmtCompacto(t.fat):''}</div>
        <div class="ds-col-trilho"><div class="ds-col-barra" style="height:${t.fat?Math.max(3,t.fat/max*100):0}%;background:${i===melhor?DS_COR.fat:DS_COR.neutro}"></div></div>
        <div class="ds-col-rot${i===melhor?' forte':''}">${SEMANA_CURTA[i]}</div>
      </div>`).join('')}</div>
  </div>`;
}

/* ----- Melhores datas (ranking) ----- */
function dsBlocoMelhoresDatas(vendas){
  const g = {};
  vendas.forEach(v=>{ g[v.data] = g[v.data] || { data:v.data, fat:0, qtd:0, qtdS:0, lucro:0 }; g[v.data].fat+=v.receita; g[v.data].qtd+=v.qtd; g[v.data].qtdS+=v.qtdS; g[v.data].lucro+=v.lucro; });
  const lista = Object.values(g).sort((a,b)=>b.fat-a.fat).slice(0,5);
  const max = lista[0].fat || 1;
  return `<div class="ds-card">
    <div class="ds-cab"><div><h3>Melhores datas</h3><small>Os 5 dias com maior faturamento</small></div></div>
    <ol class="ds-rank">${lista.map((d,i)=>`
      <li data-tip="<b>${fmtData(d.data)} · ${SEMANA_EXTENSO[dataDe(d.data).getDay()]}</b><span>Faturamento <em>${fmtBRL(d.fat)}</em></span><span>Lucro <em>${fmtBRL(d.lucro)}</em></span><span class='ds-tip-sec'>${fmtQtd(d)}</span>">
        <span class="ds-rank-n">${i+1}</span>
        <div class="ds-rank-corpo"><div class="ds-rank-topo"><span>${fmtData(d.data)} <small>${SEMANA_EXTENSO[dataDe(d.data).getDay()]}</small></span><b>${fmtBRL(d.fat)}</b></div>
          <div class="ds-mini"><div style="width:${d.fat/max*100}%;background:${DS_COR.fat}"></div></div>
          <small>${fmtQtd(d)} · lucro ${fmtBRL(d.lucro)}</small></div>
      </li>`).join('')}</ol>
  </div>`;
}

/* ----- Produtos mais vendidos ----- */
function dsRankingProdutos(vendas){
  vendas = vendas.filter(v=>!v.avulsa);   // ranking só de produtos do estoque
  const g = {};
  vendas.forEach(v=>{ const id = v.p.id; g[id] = g[id] || { p:v.p, qtd:0, fat:0, lucro:0 }; g[id].qtd+=v.qtd; g[id].fat+=v.receita; g[id].lucro+=v.lucro; });
  const k = dsRanking==='unidades' ? 'qtd' : 'fat';
  return { k, lista: Object.values(g).sort((a,b)=>b[k]-a[k] || b.fat-a.fat) };
}
let dsVendasAtuais = [];   // vendas do período na tela (para os modais "ver mais")
function dsBlocoProdutos(vendas){
  const { k, lista:todos } = dsRankingProdutos(vendas);
  if(!todos.length) return '';
  const lista = todos.slice(0,5);
  return `<div class="ds-card">
    <div class="ds-cab"><div><h3>Produtos mais vendidos</h3><small>Top ${lista.length} no período</small></div>
      <div class="ds-alterna" role="group">
        <button class="${dsRanking==='unidades'?'ativo':''}" onclick="dsTrocarRanking('unidades')">Unidades</button>
        <button class="${dsRanking==='faturamento'?'ativo':''}" onclick="dsTrocarRanking('faturamento')">Faturamento</button>
      </div></div>
    ${dsListaProdutosHtml(lista, k, todos[0][k])}
    ${todos.length>5 ? `<button class="ds-mais" onclick="dsVerProdutos()">Ver top ${Math.min(10,todos.length)} →</button>` : ''}
  </div>`;
}
function dsVerProdutos(){
  const { k, lista:todos } = dsRankingProdutos(dsVendasAtuais), lista = todos.slice(0,10);
  abrirInfo(`Top ${lista.length} produtos mais vendidos`, `<p class="dica" style="margin:0 0 10px">${escapar(rotuloDe(dsPeriodo))} · por ${k==='qtd'?'unidades':'faturamento'}</p>` + dsListaProdutosHtml(lista, k, lista[0][k]));
}
function dsListaProdutosHtml(lista, k, maxV){
  const max = maxV || 1;
  return `<ol class="ds-rank">${lista.map((x,i)=>`
      <li data-tip="<b>${escapar(x.p.nome)}</b><span>Unidades <em>${x.qtd}</em></span><span>Faturamento <em>${fmtBRL(x.fat)}</em></span><span>Lucro <em>${fmtBRL(x.lucro)}</em></span><span>Margem <em>${fmtPctDs(x.fat?x.lucro/x.fat*100:NaN)}</em></span>"${temVariacoes(x.p) ? ` class="ds-rank-var" role="button" onclick="dsVerVariacoes('${x.p.id}')"` : ''}>
        <span class="ds-rank-n">${i+1}</span>
        <div class="ds-rank-corpo"><div class="ds-rank-topo"><span>${escapar(x.p.nome)}${x.p.arquivado?' <span class="badge-arquivado">Arquivado</span>':''}</span><b>${k==='qtd'?x.qtd+' un.':fmtBRL(x.fat)}</b></div>
          <div class="ds-mini"><div style="width:${x[k]/max*100}%;background:${DS_COR.fat}"></div></div>
          <small>${k==='qtd'?fmtBRL(x.fat):x.qtd+' un.'} · lucro ${fmtBRL(x.lucro)}${temVariacoes(x.p) ? ` · <u>ver ${escapar(plural(varRotulo(x.p)).toLowerCase())}</u>` : ''}</small></div>
      </li>`).join('')}</ol>`;
}

/* 2.38.0: variações que mais saíram no período (e as que têm estoque e não venderam) */
function dsVerVariacoes(pid){
  const p = prod(pid); if(!p) return;
  const rot = varRotulo(p), g = {};
  dsVendasAtuais.filter(v=>!v.avulsa && v.p && v.p.id===pid).forEach(v=>{
    const k = varChave(p, v.mOrig||v.m);
    g[k] = g[k] || { vid:k, qtd:0, fat:0 }; g[k].qtd += v.qtd||0; g[k].fat += v.receita||0;
  });
  const lista = Object.values(g).filter(x=>x.qtd>0 || x.fat>0).sort((a,b)=>b.qtd-a.qtd || b.fat-a.fat);
  const max = lista.length ? lista[0].qtd || 1 : 1;
  const parados = varsAtivas(p).filter(v=>!g[v.id] && estoqueVar(p, v.id)>0);
  abrirInfo(`${plural(rot)} · ${p.nome}`, `<p class="dica" style="margin:0 0 10px">${escapar(rotuloDe(dsPeriodo))} · por unidades</p>
    ${lista.length ? `<ol class="ds-rank">${lista.map((x,i)=>`<li><span class="ds-rank-n">${i+1}</span>
      <div class="ds-rank-corpo"><div class="ds-rank-topo"><span>${escapar(varNome(p, x.vid) || 'Não definido')}</span><b>${x.qtd} un.</b></div>
        <div class="ds-mini"><div style="width:${Math.max(0, x.qtd)/max*100}%;background:${DS_COR.fat}"></div></div>
        <small>${fmtBRL(cent(x.fat))} · ${estoqueVar(p, x.vid)} un. em estoque</small></div></li>`).join('')}</ol>` : `<p class="dica">Nenhuma venda deste produto no período.</p>`}
    ${parados.length ? `<div class="sub" style="margin-top:14px">Sem venda no período</div>
      <ul class="var-lista var-estoque">${parados.map(v=>`<li><b>${escapar(v.nome)}</b><span>${estoqueVar(p, v.id)} un. em estoque</span></li>`).join('')}</ul>` : ''}`);
}
/* ----- Produtos parados (independe do período) ----- */
function dsBlocoParados(){
  if(!estado.produtos.some(p=>!p.arquivado)) return '';   // sem produtos cadastrados: o card não aparece
  const lista = estado.produtos.filter(p=>!p.arquivado && estoqueDe(p)>0).map(p=>{
    const vendasP = saidas(p).filter(m=>m.motivo==='Venda' || m.motivo==='A receber').map(m=>m.data).sort();
    const ultVenda = vendasP[vendasP.length-1] || null;
    // 2.23.0: a data do Inventário não conta (é o dia em que o produto foi cadastrado no app, não o dia em que chegou).
    // Sem venda e sem compra (Aquisição), o produto fica fora do box até ter uma data de referência.
    const desde = ultVenda || entradas(p).filter(m=>!m.inicial && !m.devolucao).map(m=>m.data).sort()[0];
    const dias = desde ? diasDesde(desde) : -1;
    const est = estoqueDe(p);
    const custoParado = composicaoEstoque(p).reduce((s,g)=>s+g.qtd*g.custo,0);
    return { p, ultVenda, dias, est, custoParado, vendaParada:cent((p.preco||0)*est) };
  }).filter(x=>x.dias>=DS_DIAS_PARADO)
    // 2.32.0: ordem por gravidade (como o sino): nunca vendidos primeiro, depois mais tempo parado; empate: maior valor parado
    .sort((a,b)=>(!!a.ultVenda - !!b.ultVenda) || b.dias-a.dias || b.vendaParada-a.vendaParada);
  const totV = cent(soma(lista,'vendaParada')), totC = cent(soma(lista,'custoParado')), ver = acessoTotal();
  const naDiv = new Set(divConfig().produtos);
  return `<div class="ds-card">
    <div class="ds-cab"><div><h3>Produtos parados</h3><small>Com estoque e sem venda há ${DS_DIAS_PARADO} dias ou mais · não depende do período</small></div>
      ${lista.length?`<div class="ds-total" ${ver ? `data-tip="${escapar(`<b>Produtos parados</b><span>Valor de venda <em>${fmtBRL(totV)}</em></span><span>Custo <em>${fmtBRL(totC)}</em></span><span class='ds-tip-sec'>${lista.length} produto(s) · ${soma(lista,'est')} un.</span>`)}"` : ''}>${fmtBRL(totV)}<small>em vendas paradas</small></div>`:''}</div>
    ${lista.length ? `<div class="ds-pt${ver?'':' sem-acoes'}">
      <div class="ds-pt-cab"><span>Produto</span><span>Última venda</span><span class="num">Dias corridos</span><span class="num">Valor de venda parado</span>${ver?'<span class="num">Ações</span>':''}</div>
      ${lista.map(x=>{ const div = naDiv.has(x.p.id); return `
      <div class="ds-pt-linha${x.ultVenda?'':' nunca'}" data-pid="${x.p.id}">
        <div class="ds-pt-nome" ${ver ? `onclick="abrirMov('${x.p.id}')" title="Abrir o Painel do Produto" role="button"` : ''}>${escapar(x.p.nome)}${x.p.marca?`<small>${escapar(x.p.marca)}</small>`:''}</div>
        <div class="ds-pt-ult">${x.ultVenda ? fmtData(x.ultVenda) : '<span class="ds-pt-nunca">Nunca vendido</span>'}</div>
        <div class="num ds-pt-dias"><b>${x.dias}</b> <span class="so-celular-pt">dias</span></div>
        <div class="num ds-pt-valor" ${ver ? `data-tip="${escapar(`<b>${escapar(x.p.nome)}</b><span>Valor de venda <em>${fmtBRL(x.vendaParada)}</em></span><span>Custo <em>${fmtBRL(cent(x.custoParado))}</em></span><span class='ds-tip-sec'>${x.est} un. × ${fmtBRL(x.p.preco||0)}</span>`)}"` : ''}><b>${fmtBRL(x.vendaParada)}</b><small>${x.est} un.</small></div>
        ${ver ? `<div class="num ds-pt-acoes"><button type="button" class="btn btn-mini ${div?'btn-claro ativo':'btn-escuro'}" onclick="dsParadoDivulgar('${x.p.id}')" title="${div?'Tirar da divulgação na tela do cliente':'Mostrar na tela do cliente (Divulgações)'}">${div?'Na divulgação':'Divulgar'}</button></div>` : ''}
      </div>`; }).join('')}</div>` : '<div class="ini-vazio">Nenhum produto parado. Tudo girando.</div>'}
  </div>`;
}
/* Produtos parados → Divulgar: põe (ou tira) o produto da lista das Divulgações na tela do cliente */
function dsParadoDivulgar(pid){
  if(!acessoTotal()) return;
  const p = prod(pid); if(!p) return;
  const c = divConfig();
  if(c.produtos.includes(pid)){
    pedirConfirmacao(`Tirar “${p.nome}” da divulgação na tela do cliente?`, ()=>{ divTirar(pid); renderDesempenho(); toast('Saiu da divulgação.'); }, 'Divulgações', 'Tirar');
    return;
  }
  divGravar({ produtos:[...c.produtos, pid] });
  registrarLog('ajuste', 'Produto na divulgação', `${p.nome} · pelo card Produtos parados`);
  const fora = divMotivoFora(p);
  toast(fora ? `“${p.nome}” entrou na divulgação, mas não aparece agora (${fora}).`
    : c.ativo ? `“${p.nome}” entrou na divulgação da tela do cliente.` : `“${p.nome}” entrou na lista. As Divulgações estão desligadas em Ajustes da Loja.`);
  renderDesempenho();
}

/* ----- Tooltip compartilhado ----- */
function mostrarTip(html, x, y){
  const t = document.getElementById('dsTip');
  t.innerHTML = html; t.classList.add('mostra');
  const w = t.offsetWidth, hgt = t.offsetHeight;
  let left = x - w/2, top = y - hgt - 10;
  left = Math.max(8, Math.min(window.innerWidth - w - 8, left));
  if(top < 8) top = y + 18;
  t.style.left = left+'px'; t.style.top = top+'px';
}
function esconderTip(){ document.getElementById('dsTip').classList.remove('mostra'); }
function ligarTooltips(raiz){
  raiz.querySelectorAll('[data-tip]').forEach(el=>{
    const mostra = ()=>{ const r = el.getBoundingClientRect(); mostrarTip(el.dataset.tip, r.left + r.width/2, r.top); };
    el.addEventListener('mouseenter', mostra);
    el.addEventListener('mouseleave', esconderTip);
    el.addEventListener('touchstart', mostra, {passive:true});
  });
}
document.addEventListener('scroll', esconderTip, true);
let dsResizeT;
window.addEventListener('resize', ()=>{ clearTimeout(dsResizeT); dsResizeT = setTimeout(()=>{ if(viewAtual==='desempenho') renderDesempenho(); }, 150); });

/* =========================================================
   FINANCEIRO — FATURAMENTO MEI
   Dados em estado.financeiro = { notas, tetos, cancelamentos, abertura }
   - notas: lidas dos XMLs de NF-e / NFC-e
   - tetos: teto manual por ano (opcional), ex.: { "2027": 95000 }
   - cancelamentos: chaves de notas canceladas (eventos 110111)
   - abertura: mês de abertura do MEI ("AAAA-MM") → teto proporcional no 1º ano
   ========================================================= */
/* Teto anual do MEI por vigência (do mais novo para o mais antigo).
   Para mudar o valor no futuro, basta acrescentar uma linha aqui. */
const TETOS_MEI = [
  { desde:2027, valor:110000 },
  { desde:0,    valor:81000  }
];
const TOLERANCIA_MEI = 0.20;   // até 20% acima do teto: desenquadra só no ano seguinte

function garantirFinanceiro(e){
  if(!e.financeiro) e.financeiro = {};
  const f = e.financeiro;
  f.notas = f.notas || [];
  f.tetos = f.tetos || {};
  f.cancelamentos = f.cancelamentos || [];
  f.abertura = f.abertura || '';
  e.despesas = Array.isArray(e.despesas) ? e.despesas : [];   // 2.30.0: Finanças → despesas avulsas
  e.despesasFixas = Array.isArray(e.despesasFixas) ? e.despesasFixas : [];   // 2.30.0: despesas fixas (valor base por mês)
  e.avulsas = Array.isArray(e.avulsas) ? e.avulsas : [];   // movimentações avulsas (receitas sem produto em estoque) — 2.3.0
  // 2.26.0: toda movimentação avulsa é uma venda (editada pela "Editar venda"). Antigas ganham um vendaId fixo (igual em todos os aparelhos)
  e.avulsas.forEach(a=>{ if(!a.vendaId && a.tipo!=='combo') a.vendaId = 'av-'+a.id; });
  // 2.27.0: toda saída "Venda" é uma venda (vendaId) e toda compra é uma compra (loteId) — ids fixos por causa da sincronização
  (e.produtos||[]).forEach(p=>(p.movimentacoes||[]).forEach(m=>{
    if(m.tipo==='saida' && m.motivo==='Venda' && !m.vendaId) m.vendaId = 'sv-'+m.id;
    if(ehCompra(m) && !m.loteId) m.loteId = 'le-'+m.id;
  }));
  e.recebimentos = Array.isArray(e.recebimentos) ? e.recebimentos : [];   // 2.26.0: recebimentos de vendas "A receber" (fiado)
  e.promocoes = Array.isArray(e.promocoes) ? e.promocoes : [];
  e.servicos = Array.isArray(e.servicos) ? e.servicos : [];   // cadastro de serviços (2.6.0)
  e.inventario = Array.isArray(e.inventario) ? e.inventario : [];   // inventário do primeiro dia (2.11.0)
  e.combos = Array.isArray(e.combos) ? e.combos : [];   // combos de produtos e serviços (2.16.0)
  ordenarCategorias(e);
  return e;
}
garantirFinanceiro(estado);
function fin(){ return estado.financeiro; }
let finAnoAtual = new Date().getFullYear();

function idNota(n){ return n.chave || `${n.numero}-${n.serie}-${n.ano}`; }
function notaCancelada(n){ return !!n.chave && fin().cancelamentos.some(c=>c.chave===n.chave); }
function tetoBase(ano){ return TETOS_MEI.find(t=>ano>=t.desde).valor; }
function tetoDoAno(ano){
  const manual = fin().tetos[ano];
  if(manual!=null) return { valor:manual, origem:'manual' };
  const base = tetoBase(ano);
  const ab = fin().abertura;
  if(ab && parseInt(ab.slice(0,4))===ano){
    const meses = 12 - parseInt(ab.slice(5,7)) + 1;
    return { valor: base/12*meses, origem:'proporcional', meses };
  }
  return { valor:base, origem:'padrao' };
}
function notasDoAno(ano){
  return fin().notas.filter(n=>n.ano===ano).sort((a,b)=>(b.dataEmissao||'').localeCompare(a.dataEmissao||''));
}
function faturadoDoAno(ano){
  return notasDoAno(ano).filter(n=>!notaCancelada(n)).reduce((s,n)=>s+(n.valor||0),0);
}
function fmtPct(p){ return (Math.round(p*10)/10).toLocaleString('pt-BR'); }

/* Faixas de alerta. nivel cresce com o uso: 0 ok · 1 50% · 2 75% · 3 90% · 4 tolerância · 5 acima de 20% */
function faixaDe(ano){
  const teto = tetoDoAno(ano).valor, fat = faturadoDoAno(ano);
  const pct = teto>0 ? fat/teto*100 : 0;
  const limiteTol = teto*(1+TOLERANCIA_MEI);
  if(fat>limiteTol) return { nivel:5, cor:'var(--vermelho)', fraca:'var(--vermelho-claro)', icone:'⛔',
    texto:`Faturamento acima da tolerância de 20% (${fmtBRL(limiteTol)}). Nesse caso o desenquadramento do MEI é retroativo a 1º de janeiro de ${ano} (ou à data de abertura). Procure seu contador.` };
  if(fat>teto) return { nivel:4, cor:'var(--vermelho)', fraca:'var(--vermelho-claro)', icone:'⚠',
    texto:`Faixa de tolerância: o teto foi ultrapassado em ${fmtBRL(fat-teto)}. Até ${fmtBRL(limiteTol)} (20% acima), o MEI é desenquadrado a partir de 1º de janeiro de ${ano+1} e paga imposto complementar sobre o excesso. Restam ${fmtBRL(limiteTol-fat)} até o fim da tolerância.` };
  if(pct>=90) return { nivel:3, cor:'var(--vermelho)', fraca:'var(--vermelho-claro)', icone:'⚠',
    texto:`Cuidado: ${fmtPct(pct)}% do teto usado. Restam apenas ${fmtBRL(teto-fat)} para ${ano}.` };
  if(pct>=75) return { nivel:2, cor:'var(--laranja)', fraca:'#FBEADB', icone:'▲',
    texto:`Atenção: você já usou ${fmtPct(pct)}% do teto anual.` };
  if(pct>=50) return { nivel:1, cor:'var(--ambar)', fraca:'var(--amarelo-claro)', icone:'●',
    texto:`Você atingiu ${fmtPct(pct)}% do teto anual.` };
  return { nivel:0, cor:'var(--verde)', fraca:'#E5F2E6', icone:'✓', texto:'' };
}
const NOMES_FAIXA = ['', 'passou de 50% do teto', 'passou de 75% do teto', 'passou de 90% do teto', 'ultrapassou o teto e entrou na faixa de tolerância', 'passou de 20% acima do teto'];

function anosFinanceiro(){
  const anos = new Set(fin().notas.map(n=>n.ano));
  anos.add(new Date().getFullYear()); anos.add(finAnoAtual);
  if(fin().abertura) anos.add(parseInt(fin().abertura.slice(0,4)));
  return [...anos].filter(Boolean).sort((a,b)=>b-a);
}

function renderFinanceiro(){
  const ano = finAnoAtual;
  const t = tetoDoAno(ano), teto = t.valor;
  const fat = faturadoDoAno(ano);
  const pct = teto>0 ? fat/teto*100 : 0;
  const faixa = faixaDe(ano);
  const raiz = document.getElementById('viewFinanceiro');
  raiz.style.setProperty('--faixa', faixa.cor);
  raiz.style.setProperty('--faixa-fraca', faixa.fraca);

  document.getElementById('finAno').innerHTML =
    anosFinanceiro().map(a=>`<option value="${a}" ${a===ano?'selected':''}>${a}</option>`).join('');

  const origem = t.origem==='manual' ? 'definido manualmente'
    : t.origem==='proporcional' ? `proporcional: ${t.meses} ${t.meses===1?'mês':'meses'} desde a abertura em ${fin().abertura.slice(5,7)}/${fin().abertura.slice(0,4)}`
    : 'padrão do MEI';
  document.getElementById('finTetoInfo').textContent = `Teto ${ano}: ${fmtBRL(teto)} (${origem})`;

  if(fat<=teto){
    document.getElementById('finRotulo').textContent = 'Disponível para faturar';
    document.getElementById('finDisponivel').textContent = fmtBRL(teto-fat);
  } else {
    document.getElementById('finRotulo').textContent = 'Acima do teto';
    document.getElementById('finDisponivel').textContent = '+ ' + fmtBRL(fat-teto);
  }
  document.getElementById('finUso').textContent = `${fmtBRL(fat)} de ${fmtBRL(teto)} utilizados · ${fmtPct(pct)}%`;

  // Medidor: a escala vai até 120% do teto; o trecho final listrado é a faixa de tolerância
  const escala = 100*(1+TOLERANCIA_MEI);
  const pos = p=>(p/escala*100)+'%';
  document.getElementById('finBarra').style.width = Math.min(100, pct/escala*100)+'%';
  const trilho = document.getElementById('finTrilho');
  trilho.querySelectorAll('.fin-marca').forEach(m=>m.remove());
  [50,75,90].forEach(p=>{ const m=document.createElement('span'); m.className='fin-marca'; m.style.left=pos(p); trilho.appendChild(m); });
  document.getElementById('finLegendas').innerHTML =
    `<span style="left:0">0</span><span style="left:${pos(50)}">50%</span><span style="left:${pos(100)}">Teto</span><span style="left:100%">+20%</span>`;

  const al = document.getElementById('finAlerta');
  al.classList.toggle('mostrar', !!faixa.texto);
  document.getElementById('finAlertaIcone').textContent = faixa.icone;
  document.getElementById('finAlertaTexto').textContent = faixa.texto;

  const notas = notasDoAno(ano);
  const validas = notas.filter(n=>!notaCancelada(n));
  const canc = notas.length - validas.length;
  document.getElementById('finStFaturado').textContent = fmtBRL(fat);
  document.getElementById('finStNotas').textContent = validas.length;
  document.getElementById('finStMedia').textContent = fmtBRL(validas.length ? fat/validas.length : 0);
  document.getElementById('finStCanc').textContent = canc;
  document.getElementById('finContagem').textContent = `${notas.length} ${notas.length===1?'nota':'notas'} em ${ano}`;

  const cont = document.getElementById('finNotas');
  if(!notas.length){
    cont.innerHTML = `<div class="nf-tabela"><div class="vazio" style="padding:34px 20px">
      <h3>Nenhuma nota em ${ano}</h3><p>Clique em “+ Importar XML” para adicionar notas fiscais.</p></div></div>`;
    return;
  }
  cont.innerHTML = `<div class="nf-tabela">
    <div class="nf-cab"><div>Nº / Série</div><div class="nf-col-data">Emissão</div><div>Cliente</div><div class="num">Valor</div><div></div></div>` +
    notas.map(n=>{
      const c = notaCancelada(n);
      return `<div class="nf-linha ${c?'cancelada':''}">
        <div class="nf-num">${escapar(n.numero||'—')}${n.serie?'/'+escapar(n.serie):''}${c?'<span class="tag-canc">cancelada</span>':''}</div>
        <div class="nf-num nf-col-data">${fmtData((n.dataEmissao||'').slice(0,10))}</div>
        <div>${escapar(n.cliente)}<small class="nf-data-mob">${fmtData((n.dataEmissao||'').slice(0,10))}</small></div>
        <div class="num">${fmtBRL(n.valor)}</div>
        <div><button class="btn-x" title="Remover nota" onclick="removerNota('${escapar(idNota(n))}')">✕</button></div>
      </div>`;
    }).join('') + `</div>`;
}

/* ===== Leitura de XML: NF-e / NFC-e ou evento de cancelamento ===== */
function lerXmlFiscal(texto){
  const doc = new DOMParser().parseFromString(texto, 'text/xml');
  if(doc.getElementsByTagName('parsererror').length) return null;
  const t = (tag, ctx=doc)=>ctx.getElementsByTagName(tag)[0]?.textContent?.trim() || '';

  const infNFe = doc.getElementsByTagName('infNFe')[0];
  if(infNFe){
    const dataEmissao = t('dhEmi') || t('dEmi');
    if(!dataEmissao) return null;
    const emit = doc.getElementsByTagName('emit')[0];
    const dest = doc.getElementsByTagName('dest')[0];
    return { tipo:'nota', nota:{
      chave: (infNFe.getAttribute('Id')||'').replace(/^NFe/i,''),
      numero: t('nNF'), serie: t('serie'),
      dataEmissao, ano: parseInt(dataEmissao.slice(0,4),10),
      emitente: emit ? t('xNome',emit) : '',
      cliente: (dest ? t('xNome',dest) : '') || 'Consumidor não identificado',
      valor: parseFloat(t('vNF')||'0') || 0
    }};
  }

  const infEvento = doc.getElementsByTagName('infEvento')[0];
  if(infEvento){
    if(t('tpEvento',infEvento)!=='110111') return { tipo:'outroEvento' };
    // Se o XML traz o retorno da SEFAZ, só aceita evento registrado (135 / 155)
    const ret = doc.getElementsByTagName('retEvento')[0];
    if(ret){ const st = t('cStat',ret); if(st && !['135','136','155'].includes(st)) return { tipo:'eventoRejeitado' }; }
    return { tipo:'cancelamento', chave:t('chNFe',infEvento), data:(t('dhEvento',infEvento)||'').slice(0,10) };
  }
  return null;
}

async function importarXMLs(ev){
  const arquivos = [...ev.target.files];
  ev.target.value = '';
  if(!arquivos.length) return;

  // faixas antes da importação, para avisar quando alguma for cruzada
  const anosAntes = new Set(fin().notas.map(n=>n.ano));
  const nivelAntes = {};
  const nivelDe = ano=>faixaDe(ano).nivel;

  let add=0, dup=0, inval=0, canc=0, outros=0, ultimoAno=null;
  const lidos = [];
  for(const f of arquivos){
    const r = lerXmlFiscal(await f.text());
    if(!r){ inval++; continue; }
    lidos.push(r);
  }
  // anos afetados (notas novas e notas canceladas)
  lidos.forEach(r=>{
    if(r.tipo==='nota') nivelAntes[r.nota.ano] ??= nivelDe(r.nota.ano);
    if(r.tipo==='cancelamento'){ const n=fin().notas.find(x=>x.chave===r.chave); if(n) nivelAntes[n.ano] ??= nivelDe(n.ano); }
  });

  for(const r of lidos){
    if(r.tipo==='nota'){
      const id = idNota(r.nota);
      if(fin().notas.some(n=>idNota(n)===id)){ dup++; continue; }
      fin().notas.push(r.nota); add++; ultimoAno = r.nota.ano;
    } else if(r.tipo==='cancelamento'){
      if(!r.chave){ inval++; continue; }
      if(fin().cancelamentos.some(c=>c.chave===r.chave)){ dup++; continue; }
      fin().cancelamentos.push({ chave:r.chave, data:r.data });   // vale mesmo se a nota for importada depois
      canc++;
    } else outros++;
  }
  salvar();
  if(ultimoAno) finAnoAtual = ultimoAno;
  renderFinanceiro();

  const partes = [];
  if(add)   partes.push(`${add} nota(s) importada(s)`);
  if(canc)  partes.push(`${canc} cancelamento(s) registrado(s)`);
  if(dup)   partes.push(`${dup} já existia(m)`);
  if(outros)partes.push(`${outros} evento(s) ignorado(s)`);
  if(inval) partes.push(`${inval} arquivo(s) não reconhecido(s)`);
  const resumo = partes.join(' · ') || 'Nada importado.';

  // aviso quando a importação faz o faturamento subir de faixa
  const cruzou = Object.keys(nivelAntes).map(Number).filter(a=>nivelDe(a)>nivelAntes[a]);
  if(cruzou.length){
    const linhas = cruzou.map(a=>{ const fx=faixaDe(a);
      return `<p style="margin-bottom:10px"><b>${a}:</b> o faturamento ${NOMES_FAIXA[fx.nivel]}.<br><span style="color:var(--texto-sec);font-size:14px">${escapar(fx.texto)}</span></p>`; }).join('');
    mostrarAviso('Faturamento mudou de faixa', `<p style="margin-bottom:12px">${escapar(resumo)}.</p>${linhas}`);
  } else {
    toast(resumo);
  }
}

function removerNota(id){
  const n = fin().notas.find(x=>idNota(x)===id);
  if(!n) return;
  pedirConfirmacao(`Remover a nota ${n.numero||''} de ${n.cliente} (${fmtBRL(n.valor)})? Ela deixa de contar no faturamento.`, ()=>{
    fin().notas = fin().notas.filter(x=>x!==n);
    salvar(); renderFinanceiro(); toast('Nota removida.');
  }, 'Remover nota fiscal');
}

/* Junta um backup antigo do app Faturamento MEI ({notas, tetos}) ao financeiro */
function mesclarBackupMEI(dados){
  let add = 0;
  (dados.notas||[]).forEach(n=>{
    if(!fin().notas.some(x=>idNota(x)===idNota(n))){ fin().notas.push(n); add++; }
  });
  Object.entries(dados.tetos||{}).forEach(([ano,v])=>{
    // o app antigo gravava 81000 como teto de todo ano; só mantém tetos diferentes do padrão
    if(fin().tetos[ano]==null && Number(v)!==tetoBase(Number(ano))) fin().tetos[ano] = Number(v);
  });
  return add;
}

/* ===== Configurar teto ===== */
function abrirConfigTeto(){
  document.getElementById('tetoAnoLabel').textContent = finAnoAtual;
  document.getElementById('tetoAbertura').value = fin().abertura || '';
  const m = fin().tetos[finAnoAtual];
  document.getElementById('tetoManual').value = m!=null ? m : '';
  previaTeto();
  abrir('modalTeto');
}
function previaTeto(){
  const ano = finAnoAtual;
  const ab = val('tetoAbertura');
  const manual = parseFloat(val('tetoManual'));
  const base = tetoBase(ano);
  let valor = base, info = `Padrão do MEI para ${ano}.`;
  if(!isNaN(manual) && manual>0){ valor = manual; info = 'Valor definido manualmente.'; }
  else if(ab && parseInt(ab.slice(0,4))===ano){
    const meses = 12 - parseInt(ab.slice(5,7)) + 1;
    valor = base/12*meses; info = `${fmtBRL(base/12)} × ${meses} ${meses===1?'mês':'meses'} (ano de abertura).`;
  }
  document.getElementById('tetoPrevia').textContent = fmtBRL(valor);
  document.getElementById('tetoPreviaInfo').textContent = info;
}
function salvarConfigTeto(){
  const manual = parseFloat(val('tetoManual'));
  fin().abertura = val('tetoAbertura') || '';
  if(!isNaN(manual) && manual>0) fin().tetos[finAnoAtual] = manual;
  else delete fin().tetos[finAnoAtual];
  salvar(); fechar('modalTeto'); renderFinanceiro(); toast('Teto atualizado.');
}

/* ===== Aviso informativo (modal) ===== */
function mostrarAviso(titulo, html, botao){
  document.getElementById('avisoTitulo').textContent = titulo;
  const b = document.getElementById('avisoBotao');
  b.textContent = botao || 'Entendi';
  b.className = 'btn ' + (botao ? 'btn-claro' : 'btn-amarelo');
  document.getElementById('avisoTexto').innerHTML = html;
  abrir('modalAviso');
}

/* =========================================================
   SINCRONIZAÇÃO NA NUVEM (Cloudflare Worker + banco D1 — código em cloudflare/sync-worker.js)
   - A nuvem guarda o mesmo conteúdo do backup JSON, com um número de versão.
   - Cada aparelho guarda a "base": a última versão que ele recebeu/enviou. Ao enviar, diz em
     qual versão se baseou; se a nuvem mudou nesse meio-tempo (outro aparelho enviou), o app
     junta as alterações dos dois lados (mesclar3) e envia de novo. Nada é sobrescrito às cegas.
   - Endereço, senha e base ficam em localStorage próprio, fora do `estado` e do backup.
   - Status só em Configurações; erros também aparecem como toast.
   ========================================================= */
const SYNC_CHAVE = 'chinatown_sync_v1';
const SYNC_BASE  = 'chinatown_sync_base';
const Sync = {
  _c: undefined, _base: undefined,
  ler(){
    if(this._c===undefined){ try{ this._c = JSON.parse(localStorage.getItem(SYNC_CHAVE)) || null; }catch(e){ this._c = null; } }
    return this._c;
  },
  gravar(d){ this._c = d; try{ if(d) localStorage.setItem(SYNC_CHAVE, JSON.stringify(d)); else localStorage.removeItem(SYNC_CHAVE); }catch(e){} },
  atualizar(p){ const d = this.ler(); if(d){ Object.assign(d, p); this.gravar(d); } },
  conectado(){ const d = this.ler(); return !!(d && d.url && d.senha && d.conectado); },
  lerBase(){
    if(this._base===undefined){ try{ const t = localStorage.getItem(SYNC_BASE); this._base = t ? JSON.parse(t) : null; }catch(e){ this._base = null; } }
    return this._base ? JSON.parse(JSON.stringify(this._base)) : undefined;
  },
  gravarBase(obj){
    this._base = obj ? JSON.parse(JSON.stringify(obj)) : null;
    try{ if(obj) localStorage.setItem(SYNC_BASE, JSON.stringify(obj)); else localStorage.removeItem(SYNC_BASE); }catch(e){}   // sem espaço: fica só na memória
  }
};

/* ----- Junção de três vias: base (último estado em comum), local e remoto -----
   - Mudou só de um lado → vale esse lado.
   - Listas com identificação (produtos, movimentações, notas, categorias) → item por item:
     itens novos dos dois lados entram; item apagado de um lado e intocado do outro sai;
     apagado de um lado e editado do outro → a edição vence (nada se perde).
   - Mesmo campo editado nos dois lados → vale o aparelho com a alteração mais recente. */
const ehObjeto = v => v!==null && typeof v==='object' && !Array.isArray(v);
function jsonEstavel(v){
  return JSON.stringify(v, (k,x)=> ehObjeto(x) ? Object.keys(x).sort().reduce((o,c)=>(o[c]=x[c],o),{}) : x);
}
function iguais(a, b){ return a===b || jsonEstavel(a)===jsonEstavel(b); }
function chaveItem(x){
  if(typeof x==='string' || typeof x==='number') return 'v:'+x;
  if(!ehObjeto(x)) return null;
  if(x.id!=null) return 'id:'+x.id;
  if(x.chave) return 'ch:'+x.chave;                                   // notas e cancelamentos
  if(x.numero!=null) return `nf:${x.numero}-${x.serie}-${x.ano}`;      // notas sem chave
  return null;
}
function mesclar3(b, l, r, localGanha){
  if(iguais(l, r)) return l;
  if(iguais(b, l)) return r;
  if(iguais(b, r)) return l;
  if(l===undefined) return r;    // apagado aqui, editado lá: mantém
  if(r===undefined) return l;
  if(ehObjeto(l) && ehObjeto(r)){
    const bo = ehObjeto(b) ? b : {}, out = {};
    new Set([...Object.keys(l), ...Object.keys(r)]).forEach(k=>{
      const v = mesclar3(bo[k], l[k], r[k], localGanha);
      if(v!==undefined) out[k] = v;
    });
    return out;
  }
  if(Array.isArray(l) && Array.isArray(r)){
    const ba = Array.isArray(b) ? b : [];
    const todos = [...ba, ...l, ...r];
    if(todos.every(x=>chaveItem(x)!==null)){
      const mapa = a=>{ const m = new Map(); a.forEach(x=>m.set(chaveItem(x), x)); return m; };
      const mb = mapa(ba), ml = mapa(l), mr = mapa(r);
      const ordem = [...new Set([...l.map(chaveItem), ...r.map(chaveItem)])];
      const out = [];
      ordem.forEach(k=>{ const v = mesclar3(mb.get(k), ml.get(k), mr.get(k), localGanha); if(v!==undefined) out.push(v); });
      return out;
    }
  }
  return localGanha ? l : r;
}
/* Depois de juntar: garante a estrutura e que toda categoria usada por um produto existe */
function normalizarEstado(e){
  e.categorias = Array.isArray(e.categorias) ? e.categorias : [];
  e.produtos = Array.isArray(e.produtos) ? e.produtos : [];
  e.produtos.forEach(p=>{
    p.movimentacoes = Array.isArray(p.movimentacoes) ? p.movimentacoes : [];
    if(p.categoria && !e.categorias.includes(p.categoria)) e.categorias.push(p.categoria);
  });
  e.config = e.config || {};
  return garantirFinanceiro(e);
}

/* ----- Comunicação com o Worker ----- */
class ErroSync extends Error{ constructor(tipo, msg){ super(msg); this.tipo = tipo; } }
async function syncReq(metodo, caminho, corpo){
  const d = Sync.ler();
  // identificação deste aparelho (2.11.0): o Worker registra o último acesso e permite remover o aparelho
  const ident = (caminho.includes('?') ? '&' : '?') + 'ap=' + encodeURIComponent(aparelhoId()) + '&apn=' + encodeURIComponent(d.aparelho||'');
  let r;
  try{
    r = await fetch(d.url + caminho + ident, {
      method: metodo, cache: 'no-store',
      headers: { 'Authorization': 'Bearer ' + d.senha, ...(corpo ? {'Content-Type':'application/json'} : {}) },
      body: corpo ? JSON.stringify(corpo) : undefined
    });
  }catch(e){
    throw new ErroSync('rede', navigator.onLine===false
      ? 'Sem internet. As alterações deste aparelho serão enviadas quando a conexão voltar.'
      : 'Não foi possível falar com o Worker da sincronização. Confira o endereço.');
  }
  let j = null; try{ j = await r.json(); }catch(e){}
  if(r.status===409) return { conflito:true, ...j };
  if(r.status===401) throw new ErroSync('senha', 'Senha da sincronização incorreta: ela precisa ser igual à SENHA_SYNC cadastrada no Worker.');
  if(r.status===403 && j && j.erro==='revogado'){
    // outro aparelho removeu este da sincronização: esquece o endereço e a senha (os dados continuam aqui)
    const limitado = nivelMaximo()!=='gerente';
    clearTimeout(syncTimer); Sync.gravar(null); Sync.gravarBase(null); swGuardarSync();
    aparelhoIdMem = null; try{ localStorage.removeItem(APARELHO_CHAVE); }catch(e){}   // ao conectar de novo, entra como aparelho novo
    if(limitado){   // Caixa ou Só consulta removido: os dados da loja saem deste aparelho
      estado = normalizarEstado({ categorias:[], produtos:[] }); Armazenamento.gravar(estado);
      pdv = pdvVazio(); pdvVisor = { tipo:'livre' }; pdvGuardar();
      setTimeout(()=>{ syncAtualizarTela(); aplicarNivel(); }, 0);
      throw new ErroSync('revogado', 'Este aparelho foi removido da sincronização pelo gerente. Os dados da loja foram apagados dele; para voltar, peça um novo QR code ao gerente.');
    }
    setTimeout(()=>{ syncFase = { tipo:'', msg:'' }; if(viewAtual==='config') renderConfig(); }, 0);
    throw new ErroSync('revogado', 'Este aparelho foi removido da sincronização por outro aparelho. Os dados continuam aqui; para voltar, conecte de novo em Configurações.');
  }
  if(!r.ok){
    const e = new ErroSync('api', (j && j.mensagem) || `O Worker respondeu com erro (${r.status}).`);
    e.codigo = j && j.erro;
    throw e;
  }
  return j || {};
}

/* Identificador fixo deste aparelho (continua o mesmo se desconectar e conectar de novo) */
const APARELHO_CHAVE = 'chinatown_aparelho_id';
let aparelhoIdMem = null;
function aparelhoId(){
  if(aparelhoIdMem) return aparelhoIdMem;
  try{ aparelhoIdMem = localStorage.getItem(APARELHO_CHAVE); }catch(e){}
  if(!aparelhoIdMem){ aparelhoIdMem = 'ap' + uid() + uid(); try{ localStorage.setItem(APARELHO_CHAVE, aparelhoIdMem); }catch(e){} }
  return aparelhoIdMem;
}
/* =========================================================
   NÍVEIS DE ACESSO (2.14.0; Gerente acima de Administrador na 2.15.0)
   - Gerente: acesso total e a palavra final sobre os aparelhos. Quem conecta com a senha da
     sincronização (SENHA_SYNC) é Gerente. Ninguém muda o nível de um aparelho Gerente: só ele mesmo
     (se entrou pelo QR code). Só outro Gerente remove um aparelho Gerente (perda ou roubo).
   - Administrador: acesso total (era o "Gerente" da 2.14.0), exceto mexer em aparelhos Gerente.
     Conecta, muda e remove Administradores, Caixas e Só consulta.
   - Gerente e Administrador podem passar para o modo Caixa e voltar com a senha do próprio nível.
   - Caixa: PDV e Histórico do dia, sem custo nem lucro; descontos e edições pedem senha.
   - Só consulta: Métricas e Histórico, só leitura; não envia nada para a nuvem.
   Senhas: a do Gerente vale para tudo; a do Administrador vale para tudo, menos o que é do Gerente
   (voltar um aparelho Gerente do modo Caixa e as configurações sensíveis de um aparelho Gerente).
   Esta é a fase 1: os dados chegam completos a todos os aparelhos; o app é que esconde.
   ========================================================= */
const NIVEIS = { gerente:'Gerente', admin:'Administrador', caixa:'Caixa', consulta:'Só consulta' };
const NIVEIS_DESC = {
  gerente:'Acesso total. Ninguém muda o nível de um aparelho Gerente, só ele mesmo.',
  admin:'Acesso total, menos mexer nos aparelhos Gerente.',
  caixa:'PDV e Histórico do dia, sem custos nem lucro. Descontos e edições pedem a senha.',
  consulta:'Métricas e Histórico, só para ver. Não registra vendas nem altera nada.'
};
const NIVEIS_TOTAL = ['gerente','admin'];
const MODO_CHAVE = 'chinatown_modo_local';
const NIVEL_FIXO_CHAVE = 'chinatown_nivel_fixo';   // nível de um aparelho conectado pelo QR (continua valendo se ele for removido)
function nivelNormal(n){ return NIVEIS[n] ? n : (n==='total' ? 'gerente' : 'consulta'); }   // 'total' (até a 2.13.0) = gerente
/* Leitor de Pix (2.19.0): nível só do app Android (a parte nativa); nunca é o nível deste app */
const NOME_LEITOR = 'Leitor de Pix', DESC_LEITOR = 'O celular Android que recebe os avisos de Pix do banco. Só avisa pagamentos: não vê nem muda nada da loja.';
function nomeNivel(n){ return n==='leitor' ? NOME_LEITOR : (NIVEIS[n] || n); }
function nivelFixo(n){
  if(n===undefined){ try{ return localStorage.getItem(NIVEL_FIXO_CHAVE); }catch(e){ return null; } }
  try{ if(n && n!=='gerente') localStorage.setItem(NIVEL_FIXO_CHAVE, n); else localStorage.removeItem(NIVEL_FIXO_CHAVE); }catch(e){}
}
function nivelMaximo(){
  const d = Sync.ler();
  if(d && d.pareado) return nivelNormal(d.nivel);
  const f = nivelFixo(); return f ? nivelNormal(f) : 'gerente';
}
function nivelAtual(){
  const max = nivelMaximo();
  if(!NIVEIS_TOTAL.includes(max)) return max;
  let m = null; try{ m = localStorage.getItem(MODO_CHAVE); }catch(e){}
  return m==='caixa' ? 'caixa' : max;
}
function acessoTotal(){ return NIVEIS_TOTAL.includes(nivelAtual()); }
function maximoTotal(){ return NIVEIS_TOTAL.includes(nivelMaximo()); }
/* senha que este aparelho exige para as ações sensíveis: aparelho Gerente → só a do Gerente */
function nivelDaSenha(){ return nivelMaximo()==='gerente' ? 'gerente' : 'admin'; }
function nomeSenha(nv){ return nv==='gerente' ? 'a senha do gerente' : 'a senha do administrador (ou do gerente)'; }
const VIEWS_DO_NIVEL = { caixa:['pdv','historico','alertas','config'], consulta:['desempenho','financas','historico','alertas','config'] };   // 2.30.0: Só consulta vê Finanças (só ver)   // "loja" (Ajustes da Loja) só Gerente e Administrador
function viewPermitida(v){ const l = VIEWS_DO_NIVEL[nivelAtual()]; return !l || l.includes(v); }
function viewInicial(){ return nivelAtual()==='consulta' ? 'desempenho' : 'pdv'; }
function aplicarNivel(){
  const n = nivelAtual();
  Object.keys(NIVEIS).forEach(k=>document.body.classList.toggle('nivel-'+k, k===n));
  document.body.classList.toggle('acesso-total', NIVEIS_TOTAL.includes(n));
  document.querySelectorAll('.nav-item[data-nav]').forEach(b=>b.classList.toggle('acesso-oculto', !viewPermitida(b.dataset.nav)));
  const selo = document.getElementById('nivelSelo');
  if(selo){ selo.hidden = NIVEIS_TOTAL.includes(n); selo.textContent = 'Modo ' + NIVEIS[n]; }
  if(!NIVEIS_TOTAL.includes(n) && sandbox.ativo) sandboxDesligar();   // Faz-de-Conta é só de Gerente e Administrador
  nivelRenderPe();
  if(typeof viewAtual!=='undefined' && !viewPermitida(viewAtual)) mostrarView(viewInicial());
  if(typeof ajustarNav==='function') ajustarNav();
}
/* Mudaram o nível deste aparelho na lista (vale na próxima conversa com a nuvem) */
function nivelDoServidor(v){
  const d = Sync.ler();
  if(!d || !d.pareado || !v || !v.nivel) return;
  const n = nivelNormal(v.nivel);
  if(n===nivelNormal(d.nivel)) return;
  Sync.atualizar({ nivel:n }); nivelFixo(n);
  aplicarNivel(); renderViewAtual();
  toast(`Este aparelho agora é ${NIVEIS[n]}.`);
}
function nivelParaCaixa(){
  if(!maximoTotal() || !acessoTotal()) return;
  const max = NIVEIS[nivelMaximo()];
  pedirConfirmacao(`Passar este aparelho para o modo Caixa? O funcionário vê só o PDV e o Histórico de hoje, sem custos nem lucro. Para voltar ao modo ${max}, é preciso ${nomeSenha(nivelDaSenha())}.`, ()=>{
    try{ localStorage.setItem(MODO_CHAVE, 'caixa'); }catch(e){}
    registrarLog('seguranca', 'Modo Caixa ligado', `Aparelho ${NIVEIS[nivelMaximo()]} passou para o modo Caixa`);
    document.querySelectorAll('.overlay.aberto').forEach(o=>fechar(o.id));
    aplicarNivel(); mostrarView('pdv');
    toast('Modo Caixa ligado neste aparelho.');
  }, 'Passar para o modo Caixa');
}
function nivelVoltar(){
  if(!maximoTotal() || acessoTotal()) return;
  const max = NIVEIS[nivelMaximo()], nv = nivelDaSenha();
  pedirSenha(()=>{
    try{ localStorage.removeItem(MODO_CHAVE); }catch(e){}
    registrarLog('seguranca', `Voltou ao modo ${max}`, 'Saiu do modo Caixa com a senha');
    aplicarNivel(); renderViewAtual();
    toast(`Modo ${max} ligado neste aparelho.`);
  }, `Voltar ao modo ${max} neste aparelho. Digite ${nomeSenha(nv)}.`, nv);
}
/* Pé do menu lateral (PC): troca rápida Gerente/Administrador ⇄ Caixa */
function nivelRenderPe(){
  const el = document.getElementById('navNivel'); if(!el) return;
  const n = nivelAtual(), max = nivelMaximo();
  const ic = '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7"/></svg>';
  if(!NIVEIS_TOTAL.includes(max)){ el.innerHTML = `<div class="nav-nivel-in">${ic}<span><b>${NIVEIS[n]}</b><small>Nível deste aparelho</small></span></div>`; return; }
  el.innerHTML = n!=='caixa'
    ? `<button class="nav-nivel-in" onclick="nivelParaCaixa()" title="Passar para o modo Caixa">${ic}<span><b>Modo ${NIVEIS[max]}</b><small>Passar para o Caixa</small></span></button>`
    : `<button class="nav-nivel-in caixa" onclick="nivelVoltar()" title="Voltar ao modo ${NIVEIS[max]} (pede a senha)">${ic}<span><b>Modo Caixa</b><small>Voltar ao ${NIVEIS[max]}</small></span></button>`;
}
/* Configurações → Nível de acesso deste aparelho */
function nivelRenderConfig(){
  const el = document.getElementById('cfgNivel'); if(!el) return;
  const n = nivelAtual(), max = nivelMaximo();
  let acoes = '';
  if(NIVEIS_TOTAL.includes(max)) acoes = n!=='caixa'
    ? '<button class="btn btn-escuro" onclick="nivelParaCaixa()">Passar para o modo Caixa</button>'
    : `<button class="btn btn-amarelo" onclick="nivelVoltar()">Voltar ao modo ${NIVEIS[max]}</button>`;
  const d = Sync.ler();
  const nota = n==='caixa' && NIVEIS_TOTAL.includes(max) ? `<small>Voltar ao modo ${NIVEIS[max]} pede ${nomeSenha(nivelDaSenha())}.</small>`
    : max==='gerente' && d && d.pareado ? '<small>Só este aparelho pode mudar o próprio nível (Sistema → Aparelhos conectados).</small>'
    : max==='gerente' ? '<small>Conectado com a senha da sincronização: é sempre Gerente.</small>'
    : '<small>Este aparelho foi conectado pelo QR code. O nível dele é mudado em Aparelhos conectados, por um Gerente ou Administrador.</small>';
  el.innerHTML = `<div class="sy-status ${NIVEIS_TOTAL.includes(n)?'ok':'aviso'}"><b>${NIVEIS[n]}</b> · ${escapar(NIVEIS_DESC[n])}${nota}</div>
    ${acoes ? `<div class="cfg-acoes">${acoes}</div>` : ''}`;
}

/* ----- Aparelhos conectados (Configurações, 2.11.0; níveis e QR code na 2.14.0; Gerente/Administrador na 2.15.0) -----
   Gerente e Administrador veem a lista. Aparelho Gerente: ninguém muda o nível (só ele mesmo, se entrou pelo QR);
   só outro Gerente remove. Administrador mexe em Administradores, Caixas e Só consulta. */
function niveisQuePossoDar(){ return nivelMaximo()==='gerente' ? Object.keys(NIVEIS) : ['admin','caixa','consulta']; }
function niveisDoQr(){ return niveisQuePossoDar().concat('leitor'); }
async function dispositivosRender(forcar){
  const bloco = document.getElementById('cfgAparelhosBloco'), el = document.getElementById('cfgAparelhos');
  if(!bloco || !el) return;
  bloco.hidden = !Sync.conectado() || !maximoTotal();
  if(bloco.hidden) return;
  if(!forcar && el.dataset.carregado) return;
  el.innerHTML = '<li class="pm-vazia">Carregando…</li>';
  try{
    const j = await syncReq('GET', '/aparelhos');
    const lista = j.aparelhos || [];
    const eu = nivelMaximo();
    el.dataset.carregado = '1';
    // 2.21.0: o Leitor de Pix ligado pelo próprio celular aparece logo abaixo dele (filho)
    const ids = new Set(lista.map(a=>a.id));
    const filhosDe = id=>lista.filter(a=>a.pai===id && a.nivel==='leitor');
    const ordem = [];
    lista.filter(a=>!(a.pai && ids.has(a.pai) && a.nivel==='leitor')).forEach(a=>{ ordem.push(a); filhosDe(a.id).forEach(f=>ordem.push({ ...f, filho:true })); });
    el.innerHTML = ordem.length ? ordem.map(a=>{
      const nv = a.nivel==='leitor' ? 'leitor' : a.pareado ? nivelNormal(a.nivel) : 'gerente', nomeJs = escapar(a.nome).replace(/'/g,'&#39;');
      // quem pode mudar o nível: aparelho Gerente só ele mesmo (pelo QR); os outros, Gerente ou Administrador; o Leitor de Pix não muda
      const podeMudar = a.pareado && nv!=='leitor' && (nv==='gerente' ? a.atual : !a.atual);
      const opcoes = nv==='gerente' ? Object.keys(NIVEIS) : niveisQuePossoDar();
      const podeRemover = !a.atual && (nv!=='gerente' || eu==='gerente');
      const nivelHtml = podeMudar
        ? `<select class="ap-nivel" onchange="dispositivoNivel('${a.id}', '${nomeJs}', this, ${a.atual?'true':'false'})" data-antes="${nv}" aria-label="Nível de ${escapar(a.nome)}">${opcoes.map(k=>`<option value="${k}"${k===nv?' selected':''}>${NIVEIS[k]}</option>`).join('')}</select>`
        : `<span class="ap-nivel-fixo">${nomeNivel(nv)}</span>`;
      return `
      <li class="ap-item${a.filho?' ap-filho':''}">
        <span class="ap-ic"><svg viewBox="0 0 24 24">${nv==='leitor' || /celular|android|iphone|moto|samsung|xiaomi|redmi|poco|tablet/i.test(a.nome)
          ? '<rect x="6" y="2" width="12" height="20" rx="2"/><path d="M11 18h2"/>' : '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>'}</svg></span>
        <div class="ap-info"><b>${escapar(a.filho ? 'Leitor de Pix' : a.nome)}${a.atual?' <em class="ap-este">este aparelho</em>':''}</b>
          <small>Último acesso ${a.vistoEm ? quandoFoi(a.vistoEm) : '—'}${a.push?' · recebe notificações':''}</small>
          ${a.filho ? '' : nivelHtml}</div>
        <div class="ap-botoes"><button class="btn btn-claro btn-mini" onclick="permissoesAbrir('${nv}', '${nomeJs}')">Permissões</button>
        ${podeRemover ? `<button class="btn btn-claro btn-mini" onclick="dispositivoRemover('${a.id}', '${nomeJs}')">Remover</button>` : ''}</div>
      </li>`; }).join('') : '<li class="pm-vazia">Nenhum aparelho registrado ainda. Cada aparelho aparece aqui depois de sincronizar com esta versão do app.</li>';
  }catch(e){
    el.innerHTML = `<li class="pm-vazia">${escapar(e.codigo==='rota' ? 'Para ver os aparelhos, publique no Cloudflare a versão nova do sync-worker.js.' : e.message)}</li>`;
  }
}
/* Permissões (2.26.0): janela só explicativa do que cada nível pode fazer */
const PERMISSOES = {
  gerente:{ resumo:'Acesso total, inclusive o que só o Gerente faz.',
    pode:['Tudo: PDV, Estoque, Histórico, Métricas (com custos e lucro), Finanças, Ajustes da Loja e Sistema',
      'Editar e excluir vendas e desfazer trocas sem pedir senha',
      'Dar baixa nos pagamentos pendentes (Receber) e desfazer recebimentos',
      'Registrar devoluções e trocas e montar combo avulso',
      'Trocar a senha do gerente e cuidar dos aparelhos Gerente'],
    nao:['Ninguém muda o nível de um aparelho Gerente: só ele mesmo'] },
  admin:{ resumo:'Acesso total aos dados da loja, menos o que é só do Gerente.',
    pode:['PDV, Estoque, Histórico e Métricas, com custos e lucro',
      'Finanças: despesas da loja, metas e Pix recebidos',
      'Ajustes da Loja: categorias, combos, promoções, divulgações, inventário, serviços',
      'Conectar aparelhos e mudar o nível dos que não são Gerente',
      'Com a senha do gerente: editar ou excluir uma venda e desfazer uma troca'],
    nao:['Dar baixa nos pagamentos pendentes', 'Registrar devoluções e trocas', 'Trocar a senha do gerente ou mexer nos aparelhos Gerente'] },
  caixa:{ resumo:'Para o funcionário do balcão: vende sem ver custos nem lucro.',
    pode:['Registrar vendas no PDV', 'Ver o Histórico do dia de hoje, sem compras nem custos',
      'Com senha: dar descontos e mudar preços na venda',
      'Com a senha do gerente: editar ou excluir uma venda e desfazer uma troca'],
    nao:['Ver Métricas, Finanças, custos e lucro', 'Cadastrar produtos ou registrar compras', 'Abrir Ajustes da Loja'] },
  consulta:{ resumo:'Só para ver: não registra vendas nem altera nada.',
    pode:['Ver as Métricas, as Finanças (sem os Pix recebidos) e o Histórico'],
    nao:['Registrar vendas, entradas ou saídas', 'Editar qualquer coisa', 'Abrir Ajustes da Loja'] },
  leitor:{ resumo:DESC_LEITOR, pode:['Avisar os outros aparelhos quando chega um Pix (valor, hora e banco)'],
    nao:['Ver ou mudar qualquer dado da loja'] }
};
function permissoesAbrir(nv, nome){
  const P = PERMISSOES[nv] || PERMISSOES.consulta;
  const lista = (t, xs, cls)=> xs.length ? `<div class="pe-sub">${t}</div><ul class="pe-lista ${cls}">${xs.map(x=>`<li>${escapar(x)}</li>`).join('')}</ul>` : '';
  abrirInfo(`Permissões · ${nome}`, `<p class="pe-nivel"><b>${escapar(nomeNivel(nv))}</b> · ${escapar(P.resumo)}</p>
    ${lista('Pode', P.pode, 'sim')}${lista('Não pode', P.nao, 'nao')}
    <p class="dica" style="margin:12px 0 0">Esta janela só explica. Para mudar o nível, use a lista de Aparelhos conectados.</p>`);
}
function dispositivoNivel(id, nome, sel, proprio){
  const novo = sel.value, antes = sel.dataset.antes, nv = nivelDaSenha();
  sel.value = antes;   // só muda de verdade depois da senha
  const msg = proprio
    ? `Mudar ESTE aparelho de ${NIVEIS[antes]} para ${NIVEIS[novo]}. ${antes==='gerente' ? 'Depois disso, só um Gerente consegue devolver o nível Gerente a ele. ' : ''}Digite ${nomeSenha(nv)}.`
    : `Mudar “${nome}” para o nível ${NIVEIS[novo]}. Digite ${nomeSenha(nv)}.`;
  pedirSenha(async ()=>{
    try{
      await syncReq('PATCH', '/aparelhos/' + encodeURIComponent(id), { nivel:novo });
      if(proprio){ Sync.atualizar({ nivel:novo }); nivelFixo(novo); aplicarNivel(); toast(`Este aparelho agora é ${NIVEIS[novo]}.`); }
      else toast(`“${nome}” agora é ${NIVEIS[novo]}. Vale na próxima sincronização dele.`);
      dispositivosRender(true);
    }catch(e){ toast(e.message); }
  }, msg, nv);
}

/* ----- Conectar um aparelho novo pelo QR code (Gerente: qualquer nível; Administrador: até Administrador) -----
   O QR leva um link do próprio app com o endereço do Worker e um código de 6 dígitos de uso único,
   válido por 2 minutos. A SENHA_SYNC nunca vai no QR: o aparelho novo troca o código por uma chave
   só dele, com o nível escolhido. Remover o aparelho desliga essa chave. */
let parearTimer = null, parearNivel = 'caixa';
function parearAbrir(){
  if(emSandbox('conectar aparelhos')) return;
  if(!Sync.conectado() || !maximoTotal()){ toast('Só um aparelho Gerente ou Administrador, já conectado à sincronização, gera o QR code.'); return; }
  parearNivel = 'caixa';
  parearRenderNivel();
  document.getElementById('parQr').innerHTML = '';
  document.getElementById('parPasso1').hidden = false;
  document.getElementById('parPasso2').hidden = true;
  abrir('modalParear');
}
function parearRenderNivel(){
  document.getElementById('parNiveis').innerHTML = niveisDoQr().map(k=>`
    <button type="button" class="par-nivel${parearNivel===k?' ativo':''}" onclick="parearNivel='${k}';parearRenderNivel()">
      <b>${nomeNivel(k)}</b><small>${escapar(k==='leitor' ? DESC_LEITOR : NIVEIS_DESC[k])}</small></button>`).join('');
}
function parearGerar(){
  pedirSenha(async ()=>{
    try{
      const r = await syncReq('POST', '/pareamento', { nivel:parearNivel });
      const d = Sync.ler();
      const app = location.origin + location.pathname.replace(/index\.html$/, '');
      // Leitor de Pix: o QR abre direto a tela do leitor no app Android
      const link = r.nivel==='leitor' ? linkLeitor(d.url, r.codigo) : app + '?parear=' + b64urlDe(JSON.stringify({ u:d.url, c:r.codigo }));
      await carregarQrLib();
      const qr = qrcode(0, 'M'); qr.addData(link); qr.make();
      document.getElementById('parQr').innerHTML = qr.createSvgTag({ cellSize:6, margin:2, scalable:true });
      document.getElementById('parCodigo').textContent = r.codigo.slice(0,3) + ' ' + r.codigo.slice(3);
      document.getElementById('parUrl').textContent = d.url;
      document.getElementById('parNivelRot').textContent = nomeNivel(r.nivel==='leitor' ? 'leitor' : nivelNormal(r.nivel));
      document.getElementById('parInstrLeitor').hidden = r.nivel!=='leitor';
      document.getElementById('parPasso1').hidden = true;
      document.getElementById('parPasso2').hidden = false;
      const fim = Date.now() + (r.validadeSeg||120)*1000;
      clearInterval(parearTimer);
      const tic = ()=>{
        const seg = Math.max(0, Math.round((fim-Date.now())/1000));
        const el = document.getElementById('parTempo');
        el.textContent = seg ? `Vale por ${Math.floor(seg/60)}:${String(seg%60).padStart(2,'0')}` : 'Código vencido. Gere outro.';
        el.classList.toggle('vencido', !seg);
        document.getElementById('parQr').classList.toggle('vencido', !seg);
        if(!seg) clearInterval(parearTimer);
      };
      tic(); parearTimer = setInterval(tic, 1000);
    }catch(e){ toast(e.codigo==='rota' ? 'Publique no Cloudflare a versão nova do sync-worker.js para conectar pelo QR code.' : e.message); }
  }, `Gerar o QR code para conectar um aparelho como ${nomeNivel(parearNivel)}. Digite ${nomeSenha(nivelDaSenha())}.`, nivelDaSenha());
}
function parearFechar(){
  clearInterval(parearTimer); parearTimer = null;
  fechar('modalParear');
  const el = document.getElementById('cfgAparelhos'); if(el) delete el.dataset.carregado;
  if(viewAtual==='config') dispositivosRender(true);
}
let qrLibPromessa = null;
function carregarQrLib(){
  if(window.qrcode) return Promise.resolve();
  if(!qrLibPromessa) qrLibPromessa = new Promise((ok, falha)=>{
    const sc = document.createElement('script'); sc.src = 'bibliotecas/qrcode.js';
    sc.onload = ok; sc.onerror = ()=>{ qrLibPromessa = null; falha(new Error('Não foi possível carregar o gerador de QR code.')); };
    document.head.appendChild(sc);
  });
  return qrLibPromessa;
}
function b64urlDe(txt){ return btoa(unescape(encodeURIComponent(txt))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,''); }
function deB64url(t){ t = String(t).replace(/-/g,'+').replace(/_/g,'/'); while(t.length%4) t += '='; return decodeURIComponent(escape(atob(t))); }

/* Aparelho novo (2.14.1): o padrão é ler o QR code com a câmera, dentro do próprio modal.
   "Tentar de outro jeito": endereço do Worker + código de 6 números (PC sem câmera, navegador sem leitor de QR).
   Só em aparelho Gerente: link para conectar com a senha da sincronização (SENHA_SYNC).
   Link do QR aberto pela câmera do celular (?parear=...): vai direto para a confirmação. */
let ccDados = null, ccStream = null, ccTimer = null, ccDetector = null;
const CC_PASSOS = { qr:'ccPassoQr', lido:'ccPassoLido', manual:'ccPassoManual', senha:'ccPassoSenha' };
function conectarCodigoAbrir(dados){
  if(emSandbox('conectar a sincronização')) return;
  ccDados = dados || null;
  const d = Sync.ler(), nome = (d && d.aparelho) || syncNomePadrao();
  ['ccNome','ccNomeQr','cfgSyncAparelho'].forEach(id=>{ document.getElementById(id).value = nome; });
  document.getElementById('ccUrl').value = (dados && dados.u) || (d && d.url) || '';
  document.getElementById('ccCodigo').value = (dados && dados.c) || '';
  const temDados = estado.produtos.length || (estado.avulsas||[]).length;
  document.querySelectorAll('#modalConectarCodigo .cc-aviso').forEach(el=>{ el.hidden = !temDados; });
  document.getElementById('ccIrSenha').hidden = nivelMaximo()!=='gerente';
  abrir('modalConectarCodigo');
  conectarPasso(dados ? 'lido' : 'qr');
}
function conectarPasso(passo, motivo){
  ccCameraParar();
  Object.entries(CC_PASSOS).forEach(([k,id])=>{ document.getElementById(id).hidden = k!==passo; });
  const sem = document.getElementById('ccSemCamera');
  sem.hidden = !motivo; sem.textContent = motivo || '';
  document.getElementById('ccVoltarQr').hidden = !('BarcodeDetector' in window);
  if(passo==='qr'){ ccCameraLigar(); return; }
  const pc = window.matchMedia && matchMedia('(pointer:fine)').matches;   // no celular, não abre o teclado sozinho
  const foco = passo==='manual' ? (val('ccUrl') ? 'ccCodigo' : 'ccUrl') : passo==='senha' ? 'cfgSyncUrl' : null;
  if(pc && foco) setTimeout(()=>document.getElementById(foco).focus(), 80);
}
async function ccCameraLigar(){
  const msg = document.getElementById('ccCamMsg');
  msg.hidden = false; msg.textContent = 'Abrindo a câmera…';
  const semQr = 'Este aparelho não lê QR code pela câmera. Digite o código que aparece no aparelho do gerente.';
  if(!('BarcodeDetector' in window)){ conectarPasso('manual', semQr); return; }
  try{ ccDetector = new window.BarcodeDetector({ formats:['qr_code'] }); }catch(e){ conectarPasso('manual', semQr); return; }
  let stream;
  try{ stream = await navigator.mediaDevices.getUserMedia({ video:{ facingMode:'environment' } }); }
  catch(e){ if(!document.getElementById('ccPassoQr').hidden) conectarPasso('manual', 'Não foi possível usar a câmera (sem câmera ou sem permissão). Digite o código que aparece no aparelho do gerente.'); return; }
  ccStream = stream;
  if(document.getElementById('ccPassoQr').hidden || !aberto('modalConectarCodigo')){ ccCameraParar(); return; }   // saiu do passo enquanto pedia a permissão
  const v = document.getElementById('ccVideo');
  v.srcObject = stream;
  try{ await v.play(); }catch(e){}
  msg.hidden = true;
  ccLoop();
}
async function ccLoop(){
  if(!ccStream) return;
  try{
    const r = await ccDetector.detect(document.getElementById('ccVideo'));
    if(r && r.length){
      const d = lerLinkPareamento(r[0].rawValue);
      if(d){
        ccDados = d;
        document.getElementById('ccUrl').value = d.u; document.getElementById('ccCodigo').value = d.c;
        conectarPasso('lido'); return;
      }
      const msg = document.getElementById('ccCamMsg'); msg.hidden = false; msg.textContent = 'Este QR code não é de conexão do China Engine.';
    }
  }catch(e){}
  if(ccStream) ccTimer = setTimeout(ccLoop, 250);
}
function ccCameraParar(){
  clearTimeout(ccTimer); ccTimer = null;
  if(ccStream){ ccStream.getTracks().forEach(t=>t.stop()); ccStream = null; }
  const v = document.getElementById('ccVideo'); if(v) v.srcObject = null;
}
/* Aparelho do gerente: conectar com a senha da sincronização (antes ficava direto em Configurações) */
async function conectarComSenha(){
  const b = document.getElementById('ccSenhaConectar'); b.disabled = true;
  try{ await syncConectar(); } finally{ b.disabled = false; }
  if(Sync.conectado() || aberto('modalAviso')) fechar('modalConectarCodigo');
}
function lerLinkPareamento(texto){
  try{
    const u = new URL(String(texto), location.href);
    const p = u.searchParams.get('parear'); if(!p) return null;
    const d = JSON.parse(deB64url(p));
    return d && d.u && /^\d{6}$/.test(String(d.c)) ? { u:String(d.u), c:String(d.c) } : null;
  }catch(e){ return null; }
}
async function conectarCodigoConfirmar(){
  const peloQr = !document.getElementById('ccPassoLido').hidden && ccDados;
  const url = normalizarUrlWorker(peloQr ? ccDados.u : val('ccUrl'));
  const codigo = String(peloQr ? ccDados.c : val('ccCodigo')).replace(/\D/g,'');
  const nome = val(peloQr ? 'ccNomeQr' : 'ccNome').trim() || syncNomePadrao();
  if(!url){ toast('Informe o endereço do Worker.'); return; }
  if(codigo.length!==6){ toast('O código tem 6 números.'); document.getElementById('ccCodigo').focus(); return; }
  const btns = document.querySelectorAll('#modalConectarCodigo .cc-confirmar');
  btns.forEach(b=>{ b.disabled = true; });
  try{
    let r, j = null;
    try{
      r = await fetch(url + '/pareamento/usar', { method:'POST', cache:'no-store', headers:{'Content-Type':'application/json'},
        body: JSON.stringify({ codigo, nome, aparelhoId:aparelhoId() }) });
      try{ j = await r.json(); }catch(e){}
    }catch(e){ toast('Não foi possível falar com o Worker da sincronização. Confira o endereço e a internet.'); return; }
    if(!r.ok || !j || !j.chave){ toast((j && j.mensagem) || `O Worker respondeu com erro (${r.status}).`); return; }
    if(j.nivel==='leitor'){ toast('Este código é para o Leitor de Pix: digite-o na tela do leitor, no app Android. Gere outro código para este aparelho.'); return; }
    const nivel = nivelNormal(j.nivel);
    Sync.gravar({ url, senha:j.chave, pareado:true, nivel, aparelho:nome, conectado:false, versao:0 });
    Sync.gravarBase(null); nivelFixo(nivel);
    try{ localStorage.removeItem(MODO_CHAVE); }catch(e){}
    fechar('modalConectarCodigo');
    const rem = await syncReq('GET', '/dados');
    Sync.atualizar({ conectado:true });
    if(rem.dados) syncAdotarRemoto(rem); else Sync.atualizar({ pendente:false });
    syncStatus('ok');
    aplicarNivel(); mostrarView(viewInicial());
    mostrarAviso('Aparelho conectado', `<p>Este aparelho entrou na sincronização da loja como <b>${NIVEIS[nivel]}</b>.</p><p style="margin-top:10px;color:var(--texto-sec);font-size:14px">${escapar(NIVEIS_DESC[nivel])}</p>`);
  }catch(e){ toast(e.message); }
  finally{ btns.forEach(b=>{ b.disabled = false; }); }
}
/* Link do QR aberto pela câmera do celular: ...?parear=... */
function parearPeloLink(){
  const d = lerLinkPareamento(location.href);
  if(!/[?&]parear=/.test(location.search)) return;
  try{ history.replaceState(null, '', location.pathname); }catch(e){}   // o código não fica no endereço
  if(!d){ toast('Link de conexão inválido.'); return; }
  if(Sync.conectado() && !Sync.ler().pareado && nivelMaximo()==='gerente'){
    toast('Este aparelho já está conectado à sincronização como Gerente.'); return;
  }
  conectarCodigoAbrir(d);
}
/* =========================================================
   LOG DE ALTERAÇÕES (2.18.0)
   Cada ação é anotada na hora, numa fila deste aparelho (fora dos dados da loja e do backup), e vai para
   o Worker logo depois da sincronização. O log fica numa tabela própria do Worker: não pesa na
   sincronização e não pode ser apagado nem editado pelo app (o que tem mais de 1 ano sai sozinho).
   ========================================================= */
const LOG_FILA = 'chinatown_log_fila';
const LOG_TIPOS = { venda:'Venda', estoque:'Estoque', cadastro:'Cadastro', edicao:'Edição', exclusao:'Exclusão', ajuste:'Ajustes da loja', seguranca:'Segurança', sistema:'Sistema' };
const brl = v => moeda.format(v||0);   // valor real, mesmo com o "olho" fechado
function logFila(){ try{ return JSON.parse(localStorage.getItem(LOG_FILA)) || []; }catch(e){ return []; } }
function logGravarFila(f){ try{ localStorage.setItem(LOG_FILA, JSON.stringify(f.slice(-1000))); }catch(e){} }
let logTimer = null;
function registrarLog(tipo, acao, detalhe, valor, ref){
  try{
    if(sandbox.ativo && acao!=='Modo Faz-de-Conta desligado') return;   // o Faz-de-Conta não é de verdade
    const f = logFila();
    f.push({ id:uid()+uid(), quando:new Date().toISOString(), tipo, acao, detalhe:detalhe||'', valor: typeof valor==='number' ? cent(valor) : null, ref:ref||null });
    logGravarFila(f);
    clearTimeout(logTimer); logTimer = setTimeout(logEnviar, 5000);   // ações sem sincronização (senha errada, modo Caixa) também saem
  }catch(e){}
}
let logEnviando = false;
async function logEnviar(){
  if(logEnviando || sandbox.ativo || !Sync.conectado()) return;
  const f = logFila(); if(!f.length) return;
  logEnviando = true;
  try{
    const lote = f.slice(0, 100);
    const r = await syncReq('POST', '/log', { eventos:lote });
    const ok = new Set(r.recebidos || lote.map(x=>x.id));
    logGravarFila(logFila().filter(x=>!ok.has(x.id)));
    if(f.length > 100) setTimeout(logEnviar, 1000);
  }catch(e){ /* tenta de novo na próxima sincronização (Worker antigo: fica guardado) */ }
  finally{ logEnviando = false; }
}

/* ----- Modal do log: tabela com filtros, 50 linhas por vez ----- */
let logPular = 0, logLinhas = [];
function logAbrir(){
  if(!Sync.conectado() || !maximoTotal()){ toast('O log aparece para Gerente e Administrador conectados à sincronização.'); return; }
  document.getElementById('logTipo').innerHTML = '<option value="">Todos os tipos</option>' + Object.entries(LOG_TIPOS).map(([k,n])=>`<option value="${k}">${n}</option>`).join('');
  document.getElementById('logDia').value = '';
  document.getElementById('logAparelho').innerHTML = '<option value="">Todos os aparelhos</option>';
  abrir('modalLog');
  logEnviar().finally(()=>logCarregar(true));
}
async function logCarregar(doZero){
  const corpo = document.getElementById('logCorpo'), mais = document.getElementById('logMais');
  if(doZero){ logPular = 0; logLinhas = []; corpo.innerHTML = '<tr><td colspan="7" class="log-vazio">Carregando…</td></tr>'; }
  mais.hidden = true;
  const q = new URLSearchParams({ pular:logPular });
  if(val('logAparelho')) q.set('aparelho', val('logAparelho'));
  if(val('logTipo')) q.set('tipo', val('logTipo'));
  if(val('logDia')) q.set('dia', val('logDia'));
  try{
    const j = await syncReq('GET', '/log?' + q.toString());
    if(j.aparelhos){
      const sel = document.getElementById('logAparelho'), atual = sel.value;
      sel.innerHTML = '<option value="">Todos os aparelhos</option>' + j.aparelhos.map(a=>`<option value="${escapar(a.id)}"${a.id===atual?' selected':''}>${escapar(a.nome||a.id)}</option>`).join('');
    }
    logLinhas = logLinhas.concat(j.eventos||[]);
    logPular += (j.eventos||[]).length;
    corpo.innerHTML = logLinhas.length ? logLinhas.map(e=>{
      const d = new Date(e.quando), dia = isoDe(d);
      const ver = e.tipo==='venda' || e.ref ? `<button type="button" class="log-ver" onclick="logVerNoHistorico('${dia}', '${escapar(e.ref||'')}')">ver</button>` : '';
      return `<tr class="log-${escapar(e.tipo)}">
        <td>${d.toLocaleDateString('pt-BR')}</td>
        <td>${d.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})}</td>
        <td>${escapar(e.aparelho)}</td>
        <td><span class="log-tag">${escapar(LOG_TIPOS[e.tipo]||e.tipo)}</span></td>
        <td class="log-acao">${escapar(e.acao)}${ver}</td>
        <td class="log-det">${escapar(e.detalhe||'')}</td>
        <td class="num">${e.valor==null ? '' : (e.valor<0?'−':'')+brl(Math.abs(e.valor))}</td>
      </tr>`; }).join('') : '<tr><td colspan="7" class="log-vazio">Nada registrado com esses filtros.</td></tr>';
    mais.hidden = !j.mais;
  }catch(e){
    corpo.innerHTML = `<tr><td colspan="7" class="log-vazio">${escapar(e.codigo==='rota' ? 'Para ver o log, publique no Cloudflare a versão nova do sync-worker.js.' : e.message)}</td></tr>`;
  }
}
function logVerNoHistorico(dia, ref){   // 2.32.0: com a venda (ref = vendaId), abre o dia e a venda pisca
  fechar('modalLog');
  if(ref && vendaPartes(ref).prods.length + vendaPartes(ref).avs.length){
    const pr = vendaPartes(ref), d = (pr.prods[0] && pr.prods[0].m.data) || (pr.avs[0] && pr.avs[0].data) || dia;
    hxIrParaVenda(ref, d); return;
  }
  hxPeriodo = { tipo:'dia', ref:dia }; mostrarView('historico');
  if(ref) toast('Essa venda não existe mais (foi excluída ou desfeita).');
}

function quandoFoi(iso){
  const min = Math.round((Date.now() - Date.parse(iso))/60000);
  if(min < 2) return 'agora';
  if(min < 60) return `há ${min} min`;
  const h = Math.round(min/60); if(h < 24) return `há ${h} h`;
  const d = Math.round(h/24); return d===1 ? 'ontem' : `há ${d} dias`;
}
function dispositivoRemover(id, nome){
  pedirSenha(()=>pedirConfirmacao(`Remover “${nome}” da sincronização? Ele para de receber e enviar dados e de receber notificações. Os dados que já estão nele não são apagados. Para impedir que alguém conecte esse aparelho de novo, troque também a senha da sincronização (SENHA_SYNC) no Cloudflare.`, async ()=>{
    try{ await syncReq('DELETE', '/aparelhos/' + encodeURIComponent(id)); toast(`“${nome}” foi removido.`); dispositivosRender(true); }
    catch(e){ toast(e.message); }
  }, 'Remover aparelho'), `Remover o aparelho “${nome}” da sincronização. Digite ${nomeSenha(nivelDaSenha())}.`, nivelDaSenha());
}

/* ----- Status (aparece em Configurações) ----- */
let syncFase = { tipo:'', msg:'' };
function syncStatus(tipo, msg){
  const mudou = syncFase.tipo!==tipo || syncFase.msg!==msg;
  syncFase = { tipo, msg:msg||'' };
  if(tipo==='erro' && mudou) toast(msg);
  syncRenderStatus();
}

/* ----- Ciclo de sincronização ----- */
let syncRodando = false, syncDeNovo = false, syncTimer = null, syncPendenteDesde = 0;
const modalAberto = ()=> !!document.querySelector('.overlay.aberto');

/* Chamada pelo salvar(): marca alteração local e agenda o envio */
function syncMarcarAlteracao(){
  try{ if(sandbox.ativo || !Sync.conectado() || nivelMaximo()==='consulta') return; }catch(e){ return; }   // Só consulta: não envia nada   // sandbox, ou chamado antes do módulo carregar: ignora
  const d = Sync.ler();
  if(!d.pendente) syncPendenteDesde = Date.now();
  Sync.atualizar({ pendente:true, modificadoEm:Date.now() });
  syncAgendar(4000);
}
function syncAgendar(ms){
  clearTimeout(syncTimer);
  // alterações seguidas adiam o envio, mas nunca por mais de 30 s
  const espera = (syncPendenteDesde && Date.now()-syncPendenteDesde > 30000) ? 0 : ms;
  syncTimer = setTimeout(sincronizar, espera);
}
function sincronizarAgora(){ if(emSandbox('sincronizar')) return; syncStatus('rodando'); sincronizar(); }

async function sincronizar(){
  if(sandbox.ativo || !Sync.conectado()) return;   // sandbox: a sincronização fica em pausa
  if(syncRodando){ syncDeNovo = true; return; }
  syncRodando = true; clearTimeout(syncTimer);
  let adiado = false;
  try{
    for(let tentativa=0; tentativa<4; tentativa++){
      const d = Sync.ler();
      if(d.pendente && nivelMaximo()==='consulta'){ Sync.atualizar({ pendente:false }); d.pendente = false; }
      if(d.pendente){
        if(syncFase.tipo!=='rodando') syncStatus('rodando');
        const marca = d.modificadoEm;
        const enviado = JSON.parse(JSON.stringify(estado));
        const r = await syncReq('PUT', '/dados', { base:d.versao||0, aparelho:d.aparelho, dados:enviado });
        if(!r.conflito){
          Sync.gravarBase(enviado);
          const aindaPendente = Sync.ler().modificadoEm!==marca;   // mudou algo durante o envio
          Sync.atualizar({ versao:r.versao, pendente:aindaPendente, sincronizadoEm:Date.now(), remotoEm:r.atualizadoEm, remotoAparelho:r.aparelho });
          if(aindaPendente) syncDeNovo = true; else syncPendenteDesde = 0;
          break;
        }
        // outro aparelho enviou antes: junta e tenta de novo (nunca com um formulário aberto)
        if(modalAberto()){ adiado = true; break; }
        syncAplicarJuncao(r);
      } else {
        const v = await syncReq('GET', '/versao');
        nivelDoServidor(v);
        if(v.versao===(d.versao||0)){ Sync.atualizar({ sincronizadoEm:Date.now(), remotoEm:v.atualizadoEm, remotoAparelho:v.aparelho }); break; }
        if(modalAberto()){ adiado = true; break; }
        const rem = await syncReq('GET', '/dados');
        if(Sync.ler().pendente || modalAberto()){ if(modalAberto()){ adiado = true; break; } syncAplicarJuncao(rem); continue; }
        syncAdotarRemoto(rem);
        break;
      }
    }
    syncStatus(Sync.ler() && Sync.ler().pendente ? 'pendente' : 'ok');
    if(Sync.ler() && !Sync.ler().pendente && !adiado){ await pushEnviarFila(); logEnviar(); swGuardarSync(); resumoPublicar(); }   // 2.33.0: texto do resumo diário (Telegram)   // dados na nuvem: agora saem os avisos de venda e o log
  }catch(e){
    syncStatus(e.tipo==='rede' && navigator.onLine===false ? 'offline' : 'erro', e.message);
  }finally{
    syncRodando = false;
    if(adiado) syncAgendar(5000);
    else if(syncDeNovo){ syncDeNovo = false; syncAgendar(1500); }
  }
}
function syncAtualizarTela(){ render(); renderViewAtual(); if(typeof atualizarAlertas==='function') atualizarAlertas(); metasComemorarRemotas(); }
/* Recebe os dados da nuvem quando este aparelho não tem nada pendente */
function syncAdotarRemoto(rem){
  if(!rem.dados) return;
  estado = normalizarEstado(rem.dados);
  Armazenamento.gravar(estado);
  Sync.gravarBase(rem.dados);
  Sync.atualizar({ versao:rem.versao, pendente:false, sincronizadoEm:Date.now(), remotoEm:rem.atualizadoEm, remotoAparelho:rem.aparelho });
  syncAtualizarTela();
}
/* Junta as alterações deste aparelho com as que chegaram da nuvem (continua pendente para enviar) */
function syncAplicarJuncao(rem){
  const d = Sync.ler();
  if(rem.dados){
    const localGanha = (d.modificadoEm||0) > Date.parse(rem.atualizadoEm||0);
    estado = normalizarEstado(mesclar3(Sync.lerBase(), estado, rem.dados, localGanha));
    Armazenamento.gravar(estado);
    Sync.gravarBase(rem.dados);
    syncAtualizarTela();
  }
  Sync.atualizar({ versao:rem.versao||0, pendente:true, remotoEm:rem.atualizadoEm, remotoAparelho:rem.aparelho });
}

/* ----- Configurações: conectar, desconectar, cópias ----- */
function syncNomePadrao(){ return /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) ? 'Celular' : 'Computador'; }
function contagemDados(e){
  const p = (e && e.produtos) || [];
  return `${p.length} produto(s) e ${p.reduce((s,x)=>s+((x.movimentacoes||[]).length),0)} movimentação(ões)`;
}
let syncRemotoEscolha = null;
async function syncConectar(){
  if(emSandbox('conectar a sincronização')) return;
  const atual = Sync.ler();
  const url = normalizarUrlWorker(val('cfgSyncUrl'));
  let senha = val('cfgSyncSenha');
  if(senha==='••••••••' && atual) senha = atual.senha;
  const aparelho = val('cfgSyncAparelho').trim() || syncNomePadrao();
  if(!url || !senha){ syncStatus('erro', 'Informe o endereço do Worker e a senha da sincronização.'); return; }
  if(nivelMaximo()!=='gerente'){ toast('Este aparelho só pode entrar pelo código do gerente.'); return; }
  Sync.gravar({ url, senha, aparelho, conectado:false, versao:0 });
  Sync.gravarBase(null);
  syncStatus('rodando', 'Conectando…');
  try{
    const v = await syncReq('GET', '/versao');
    if(!v.versao){
      // nuvem vazia: este aparelho envia os dados dele
      Sync.atualizar({ conectado:true, pendente:true, modificadoEm:Date.now() });
      await sincronizar();
      if(Sync.ler().pendente) return;
      mostrarAviso('Sincronização ligada',
        `<p>Os dados deste aparelho (${contagemDados(estado)}) foram enviados para a nuvem.</p>
         <p style="margin-top:10px;color:var(--texto-sec);font-size:14px">Agora, no outro aparelho, abra Sistema e conecte com o mesmo endereço e a mesma senha.</p>`);
      return;
    }
    const rem = await syncReq('GET', '/dados');
    const vazio = estado.produtos.length===0 && fin().notas.length===0;
    if(vazio){
      Sync.atualizar({ conectado:true });
      syncAdotarRemoto(rem); syncStatus('ok');
      toast('Dados da nuvem carregados neste aparelho.');
      return;
    }
    syncRemotoEscolha = rem;
    syncStatus('', '');
    const quando = rem.atualizadoEm ? new Date(rem.atualizadoEm) : null;
    mostrarAviso('A nuvem já tem dados',
      `<p>Na nuvem: <b>${contagemDados(rem.dados)}</b>${quando?`, última alteração em ${quando.toLocaleDateString('pt-BR')} às ${quando.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})}`:''}${rem.aparelho?` (${escapar(rem.aparelho)})`:''}.</p>
       <p style="margin-top:8px">Neste aparelho: <b>${contagemDados(estado)}</b>.</p>
       <p style="margin-top:10px;color:var(--texto-sec);font-size:14px">Escolha quais dados ficam. Os outros são substituídos — se tiver dúvida, baixe um backup deste aparelho antes.</p>
       <div class="sy-escolha">
         <button class="btn btn-amarelo" onclick="syncEscolher('nuvem')">Usar os dados da nuvem</button>
         <button class="btn btn-claro" onclick="syncEscolher('local')">Manter os deste aparelho</button>
         <button class="btn btn-claro btn-mini" onclick="exportar()">↓ Backup deste aparelho</button>
       </div>`, 'Agora não');
  }catch(e){
    Sync.gravar(null);
    syncStatus('erro', e.message);
  }
}
function syncEscolher(qual){
  const rem = syncRemotoEscolha; if(!rem) return;
  fechar('modalAviso');
  if(qual==='nuvem'){
    syncRemotoEscolha = null;
    Sync.atualizar({ conectado:true });
    syncAdotarRemoto(rem); syncStatus('ok');
    toast('Dados da nuvem carregados neste aparelho.');
    return;
  }
  pedirConfirmacao(`Os dados da nuvem (${contagemDados(rem.dados)}) serão substituídos pelos deste aparelho (${contagemDados(estado)}), também nos outros aparelhos conectados. Continuar?`, ()=>{
    syncRemotoEscolha = null;
    Sync.atualizar({ conectado:true, versao:rem.versao, pendente:true, modificadoEm:Date.now() });
    Sync.gravarBase(estado);   // base = local → o envio substitui a nuvem
    sincronizar().then(()=>{ if(!Sync.ler().pendente) toast('Dados deste aparelho enviados para a nuvem.'); });
  }, 'Substituir os dados da nuvem');
}
function syncDesconectar(){
  if(emSandbox('desconectar')) return;
  const d = Sync.ler();
  const aviso = d && d.pendente ? ' Atenção: há alterações deste aparelho que ainda não foram enviadas.' : '';
  pedirConfirmacao(`Desconectar este aparelho da sincronização? Os dados continuam aqui e na nuvem, mas este aparelho para de enviar e receber alterações.${aviso}`, ()=>{
    clearTimeout(syncTimer);
    registrarLog('seguranca', 'Aparelho desconectado da sincronização', 'Pelo próprio aparelho');
    clearTimeout(logTimer);
    logEnviar().finally(()=>pushDesativar(true)).finally(()=>{   // manda o log e tira este aparelho da lista de notificações antes de esquecer a senha
      Sync.gravar(null); Sync.gravarBase(null); swGuardarSync();
      syncFase = { tipo:'', msg:'' };
      syncRenderConfig(); toast('Aparelho desconectado da sincronização.');
    });
  }, 'Desconectar');
}
/* 2.26.0: as cópias diárias abrem numa janela, com um botão de baixar em cada dia */
async function syncVerCopias(){
  abrirInfo('Cópias diárias', '<div class="dica">Carregando cópias…</div>');
  const box = document.getElementById('infoCorpo');
  try{
    const { copias } = await syncReq('GET', '/copias');
    box.innerHTML = !copias || !copias.length
      ? '<div class="dica">Ainda não há cópias diárias. A primeira é guardada no primeiro envio de um dia novo.</div>'
      : `<div class="dica" style="margin-bottom:6px">Como os dados estavam no fim de cada dia (últimos 30 dias). Baixe o arquivo e use “Restaurar backup” se precisar voltar.</div>
         <ul class="sy-copias">${copias.map(c=>`<li><span>${fmtData(c.dia)}<small>${c.aparelho?escapar(c.aparelho)+' · ':''}versão ${c.versao}</small></span>
           <button class="btn btn-claro btn-mini" onclick="syncBaixarCopia('${c.dia}')">↓ Baixar</button></li>`).join('')}</ul>`;
  }catch(e){ box.innerHTML = `<div class="dica" style="color:var(--vermelho)">${escapar(e.message)}</div>`; }
}
async function syncBaixarCopia(dia){
  try{
    const c = await syncReq('GET', '/copias/' + dia);
    const blob = new Blob([JSON.stringify(c.dados,null,2)], {type:'application/json'});
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `backup-china-engine-nuvem-${dia}.json`; a.click();
    toast('Cópia baixada.');
  }catch(e){ toast(e.message); }
}
function syncRenderConfig(){
  const d = Sync.ler(), lig = Sync.conectado();
  document.getElementById('cfgSyncLigado').style.display = lig ? '' : 'none';
  document.getElementById('cfgSyncCodigo').style.display = lig ? 'none' : '';
  if(!lig){
    document.getElementById('cfgSyncUrl').value = d && d.url || '';
    document.getElementById('cfgSyncSenha').value = d && d.senha ? '••••••••' : '';
    document.getElementById('cfgSyncAparelho').value = d && d.aparelho || syncNomePadrao();
  }
  syncRenderStatus();
}
function syncRenderStatus(){
  const el = document.getElementById(Sync.conectado() ? 'cfgSyncStatus' : 'cfgSyncStatusForm');
  if(!el) return;
  const d = Sync.ler() || {};
  const hora = t=> new Date(t).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});
  const dataHora = t=>{ const x = new Date(t); return (x.toDateString()===new Date().toDateString() ? 'hoje' : x.toLocaleDateString('pt-BR')) + ' às ' + hora(t); };
  let cls = '', txt = '';
  if(!Sync.conectado()){
    cls = syncFase.tipo==='erro' ? 'erro' : syncFase.tipo==='rodando' ? 'carregando' : '';
    txt = syncFase.msg || 'Não conectado.';
  } else if(sandbox.ativo){ cls = 'aviso'; txt = 'Em pausa enquanto o Modo Faz-de-Conta está ligado.'; }
  else if(syncFase.tipo==='rodando'){ cls = 'carregando'; txt = 'Sincronizando…'; }
  else if(syncFase.tipo==='erro'){ cls = 'erro'; txt = syncFase.msg; }
  else if(syncFase.tipo==='offline'){ cls = 'aviso'; txt = syncFase.msg; }
  else if(d.pendente){ cls = 'aviso'; txt = 'Alterações deste aparelho aguardando envio…'; }
  else { cls = 'ok'; txt = d.sincronizadoEm ? `✓ Sincronizado às ${hora(d.sincronizadoEm)}` : '✓ Conectado'; }
  const det = Sync.conectado()
    ? `<small>Este aparelho: <b>${escapar(d.aparelho||'')}</b>${d.remotoEm?` · última alteração na nuvem ${dataHora(d.remotoEm)}${d.remotoAparelho?` (${escapar(d.remotoAparelho)})`:''}`:''}</small>` : '';
  el.className = 'sy-status ' + cls;
  el.innerHTML = escapar(txt) + det;
}

/* ----- Gatilhos automáticos ----- */
function syncIniciar(){
  if(Sync.conectado()) sincronizar();
  document.addEventListener('visibilitychange', ()=>{ if(Sync.conectado()) sincronizar(); });   // ao voltar ao app recebe; ao sair, envia o que faltar
  window.addEventListener('online', ()=>{ if(Sync.conectado()) sincronizar(); });
  setInterval(()=>{ if(Sync.conectado() && document.visibilityState==='visible' && !syncRodando) sincronizar(); }, 30000);
}

/* =========================================================
   SANDBOX = "MODO FAZ-DE-CONTA" (nome escolhido pelo gerente) — Configurações e menu lateral do PC
   Com o sandbox ligado, o app trabalha só na memória: nada é gravado neste aparelho,
   nada é enviado ou recebido da nuvem e nenhuma notificação sai. Ao desligar (ou ao
   recarregar a página), os dados voltam a ser exatamente os de antes.
   ========================================================= */
function emSandbox(acao){
  if(!sandbox.ativo) return false;
  toast(`Desligue o Modo Faz-de-Conta para ${acao}.`);
  return true;
}
function sandboxAlternar(ligar){ if(ligar) sandboxLigar(); else sandboxDesligar(); }
function sandboxLigar(){
  if(sandbox.ativo) return;
  if(pdv.ativa && pdv.itens.length){
    toast('Finalize ou cancele a venda em andamento antes de ligar o Modo Faz-de-Conta.');
    sandboxTela(); return;
  }
  registrarLog('sistema', 'Modo Faz-de-Conta ligado', 'O que for feito agora não é salvo');
  sandbox = { ativo:true, copia:JSON.stringify(estado) };
  clearTimeout(syncTimer);
  pdv = pdvVazio(); pdvVisor = { tipo:'livre' }; pdvGuardar();
  sandboxTela(); renderViewAtual();
  toast('Modo Faz-de-Conta ligado: nada do que for feito agora é salvo.');
}
function sandboxDesligar(){
  if(!sandbox.ativo) return;
  estado = JSON.parse(sandbox.copia);   // exatamente como estava antes de ligar
  sandbox = { ativo:false, copia:null };
  registrarLog('sistema', 'Modo Faz-de-Conta desligado', 'Os dados voltaram ao que eram');
  pdv = pdvVazio(); pdvVisor = { tipo:'livre' }; pdvGuardar();
  document.querySelectorAll('.overlay.aberto').forEach(o=>fechar(o.id));
  render(); atualizarAlertas(); sandboxTela(); renderViewAtual();
  if(Sync.conectado()) sincronizar();   // recebe o que mudou na nuvem enquanto o sandbox esteve ligado
  toast('Modo Faz-de-Conta desligado: os dados voltaram ao que eram.');
}
function sandboxTela(){
  document.getElementById('sbxFaixa').hidden = !sandbox.ativo;
  document.body.classList.toggle('modo-sandbox', sandbox.ativo);
  // as duas chaves (Configurações e menu lateral do PC) mostram sempre o mesmo estado
  [['cfgSandbox','cfgSandboxRotulo','Ligado: nada está sendo salvo'],['navSandbox','navSbxRotulo','Ligado: nada é salvo']].forEach(([chave, rot, txt])=>{
    const c = document.getElementById(chave); if(!c) return;
    c.checked = sandbox.ativo;
    document.getElementById(rot).textContent = sandbox.ativo ? txt : 'Desligado';
  });
  const nav = document.querySelector('.nav-sbx'); if(nav) nav.classList.toggle('ligado', sandbox.ativo);
}

/* =========================================================
   NOTIFICAÇÕES PUSH ENTRE APARELHOS (Web Push pelo Worker da sincronização)
   - Cada aparelho que quer receber avisos se inscreve (botão em Configurações): o navegador
     gera um endereço de entrega e o app guarda esse endereço no Worker.
   - Quando uma venda é concluída, o aparelho envia os dados para a nuvem e, em seguida, pede
     ao Worker para avisar os OUTROS aparelhos inscritos. O aviso chega mesmo com o app fechado
     (quem entrega é o service worker, sw.js).
   - Avisos que não puderam sair (sem internet) ficam numa fila por até 6 horas.
   - No iPhone/iPad o push só existe com o app instalado na Tela de Início.
   ========================================================= */
const PUSH_OK = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const EH_IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform==='MacIntel' && navigator.maxTouchPoints>1);
let swReg = null;
async function pushRegistrarSW(){
  if(!('serviceWorker' in navigator)) return null;
  if(swReg) return swReg;
  try{ swReg = await navigator.serviceWorker.register('sw.js'); }catch(e){ swReg = null; }
  return swReg;
}
function b64urlParaBytes(t){
  t = t.replace(/-/g,'+').replace(/_/g,'/'); while(t.length%4) t += '=';
  return Uint8Array.from(atob(t), c=>c.charCodeAt(0));
}
function bytesParaB64url(b){ return btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,''); }
function pushMensagemErro(e){
  if(e && e.codigo==='rota') return 'O Worker da sincronização ainda está na versão antiga. Publique no Cloudflare o código novo de cloudflare/sync-worker.js e tente de novo.';
  if(e && e.name==='NotAllowedError') return 'O navegador não permitiu as notificações para este site. Libere nas permissões do site e tente de novo.';
  if(e && e.name==='AbortError') return 'Não foi possível falar com o serviço de notificações do navegador. Confira a internet e tente de novo.';
  return (e && e.message) || 'Não foi possível concluir.';
}
function pushStatus(cls, txt){ const el = document.getElementById('cfgPushStatus'); if(el){ el.className = 'sy-status ' + cls; el.textContent = txt; } }

async function pushAtivar(){
  if(emSandbox('ativar as notificações')) return;
  if(!Sync.conectado()){ pushStatus('erro', 'Conecte a sincronização na nuvem primeiro: as notificações passam por ela.'); return; }
  if(!PUSH_OK){ pushRenderConfig(); return; }
  pushStatus('carregando', 'Ativando…');
  try{
    const perm = await Notification.requestPermission();
    if(perm!=='granted'){ pushRenderConfig(); return; }
    const reg = await pushRegistrarSW();
    if(!reg){
      let faltando = false;
      try{ const r = await fetch('sw.js', { method:'HEAD', cache:'no-store' }); faltando = !r.ok; }catch(e){}
      throw new Error(faltando
        ? 'O arquivo sw.js não foi encontrado no site. Confira se ele está na raiz do repositório, com o nome todo em minúsculas (sw.js).'
        : 'Não foi possível instalar o serviço de notificações neste navegador. Em janela anônima ou com bloqueio de rastreadores ele não funciona.');
    }
    await navigator.serviceWorker.ready;
    const { chave } = await syncReq('GET', '/push/chave');
    let sub = await reg.pushManager.getSubscription();
    if(sub){   // inscrição feita com outra chave (ex.: banco recriado): refaz
      const usada = sub.options && sub.options.applicationServerKey ? bytesParaB64url(sub.options.applicationServerKey) : null;
      if(usada && usada!==chave){ await sub.unsubscribe(); sub = null; }
    }
    if(!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly:true, applicationServerKey:b64urlParaBytes(chave) });
    await syncReq('POST', '/push/inscricao', { aparelho:Sync.ler().aparelho, inscricao:sub.toJSON() });
    Sync.atualizar({ push:sub.endpoint });
    pushRenderConfig();
    toast('Notificações ativadas neste aparelho.');
  }catch(e){ pushStatus('erro', pushMensagemErro(e)); }
}
async function pushDesativar(silencioso){
  const d = Sync.ler();
  let endpoint = d && d.push;
  try{
    const reg = await pushRegistrarSW();
    const sub = reg && reg.pushManager ? await reg.pushManager.getSubscription() : null;
    if(sub){ endpoint = endpoint || sub.endpoint; await sub.unsubscribe(); }
  }catch(e){}
  try{ if(endpoint && Sync.conectado()) await syncReq('DELETE', '/push/inscricao', { endpoint }); }catch(e){}
  Sync.atualizar({ push:null });
  if(silencioso!==true){ pushRenderConfig(); toast('Notificações desativadas neste aparelho.'); }
}
async function pushTestar(){
  if(emSandbox('enviar um teste')) return;
  const d = Sync.ler();
  if(!d || !d.push) return;
  pushStatus('carregando', 'Enviando teste…');
  try{
    const r = await syncReq('POST', '/push/enviar', { titulo:'Teste de notificação', corpo:`Enviado por ${d.aparelho}. Se você está vendo isto, está funcionando.`, tag:'teste', somente:d.push });
    if(r.enviadas>0){ await pushRenderConfig(); pushStatus('ok', '✓ Teste enviado. A notificação deve aparecer neste aparelho em alguns segundos.'); }
    else { Sync.atualizar({ push:null }); await pushRenderConfig(); pushStatus('erro', 'A inscrição deste aparelho não é mais válida. Ative as notificações de novo.'); }
  }catch(e){ pushStatus('erro', pushMensagemErro(e)); }
}
async function pushRenderConfig(){
  const bA = document.getElementById('cfgPushAtivar'); if(!bA) return;
  const bT = document.getElementById('cfgPushTestar'), bD = document.getElementById('cfgPushDesativar'), dica = document.getElementById('cfgPushDica');
  const mostrar = (a,t,d)=>{ bA.style.display = a?'':'none'; bT.style.display = t?'':'none'; bD.style.display = d?'':'none'; };
  dica.textContent = EH_IOS ? 'No iPhone e no iPad, as notificações só funcionam com o app instalado: no Safari, toque em Compartilhar → “Adicionar à Tela de Início” e abra o app por esse ícone.' : '';
  dica.style.display = EH_IOS ? '' : 'none';
  const d = Sync.ler();
  if(!Sync.conectado()){ mostrar(false,false,false); pushStatus('', 'Conecte a sincronização na nuvem para usar as notificações.'); return; }
  if(!PUSH_OK){ mostrar(false,false,false); pushStatus('aviso', EH_IOS ? 'Instale o app na Tela de Início para ativar as notificações neste aparelho.' : 'Este navegador não tem suporte a notificações push.'); return; }
  if(Notification.permission==='denied'){ mostrar(false,false,false); pushStatus('erro', 'As notificações estão bloqueadas para este site. Libere nas permissões do navegador e recarregue a página.'); return; }
  if(d.push){ mostrar(false,true,true); pushStatus('ok', `✓ Ativadas neste aparelho (${d.aparelho}).`); }
  else { mostrar(true,false,false); pushStatus('', 'Desativadas neste aparelho.'); }
}
/* Ao abrir o app: instala o service worker e confere se a inscrição deste aparelho continua valendo */
async function pushIniciar(){
  if(!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.addEventListener('message', e=>{
    if(e.data && e.data.tipo==='push' && Sync.conectado()) sincronizar();   // chegou aviso: busca os dados novos na hora
    if(e.data && e.data.tipo==='curtida') mostrarCurtida(e.data.nome);    // 2.19.0
    if(e.data && e.data.tipo==='abrir' && e.data.ver==='pix') abrirPixRecebidos();
    if(e.data && e.data.tipo==='abrir' && /^venda:/.test(e.data.ver||'')) abrirVendaDoAviso(e.data.ver);
    if(e.data && e.data.tipo==='abrir' && e.data.ver==='resumo') abrirResumoDoAviso();   // 2.36.0
  });
  const reg = await pushRegistrarSW();
  swGuardarSync(); curtidasPendentes();
  const d = Sync.ler();
  if(!reg || !PUSH_OK || !d || !d.push) return;
  try{
    const sub = await reg.pushManager.getSubscription();
    if(!sub){ Sync.atualizar({ push:null }); }
    else if(sub.endpoint!==d.push){   // o navegador renovou o endereço de entrega
      await syncReq('POST', '/push/inscricao', { aparelho:d.aparelho, inscricao:sub.toJSON(), anterior:d.push });
      Sync.atualizar({ push:sub.endpoint });
    }
  }catch(e){}
  if(viewAtual==='config') pushRenderConfig();
}

/* Venda concluída: põe o aviso na fila e sincroniza (os dados sobem antes do aviso sair) */
const PUSH_VALIDADE = 6*3600*1000;
/* Texto do aviso (2.11.0):
     título: "Venda concluída · R$ 20,00" (ou "Movimentação avulsa · …")
     corpo:  "Suporte de TV Universal · 1 un. · Pix"   (mais de um item: "Vários produtos · 3 un. · Pix")
             "(Lançado por PC Gaby)"
   Sem categoria. Forma "Outros" ou não informada não aparece; venda dividida: "Espécie + Pix" (sem valores). */
function pagamentoNoAviso(v){
  if(v.pagamento==='varios' && Array.isArray(v.pagamentos)) return v.pagamentos.map(x=>nomePagamento(x.id)).join(' + ');
  if(!v.pagamento || v.pagamento==='outros') return '';
  return nomePagamento(v.pagamento);
}
/* 2.32.0: toque na notificação de venda → Histórico no dia, com a venda piscando.
   A venda pode chegar pela sincronização um pouco depois do aviso: tenta de novo por alguns segundos. */
function abrirVendaDoAviso(ver){
  const [, vid, data] = String(ver||'').split(':');
  if(!vid || !/^\d{4}-\d{2}-\d{2}$/.test(data||'')) return;
  if(!viewPermitida('historico')) return;
  let n = 0;
  const tenta = ()=>{
    if(hxIrParaVenda(vid, data, null, true)) return;
    if(++n===1 && typeof sincronizar==='function'){ try{ sincronizar(); }catch(e){} }
    if(n<6) setTimeout(tenta, 1500);
    else { hxPeriodo = { tipo:'dia', ref:data }; mostrarView('historico'); toast('Essa venda ainda não chegou neste aparelho. Ela aparece aqui assim que sincronizar.'); }
  };
  tenta();
}
function notificarVenda(v){
  if(v.data && v.data < hoje()) return;   // 2.23.0: venda lançada com data anterior não avisa os outros aparelhos
  const nomes = v.nomes||[];
  const item = (v.produtos||nomes.length)>1 ? 'Vários produtos' : (nomes[0] || 'Venda');
  const linha1 = [item, `${v.unidades||1} un.`, pagamentoNoAviso(v), v.recebidoEspecie>0 ? `troco ${brl(v.trocoEspecie||0)}` : ''].filter(Boolean).join(' · ');
  // 2.32.0: a tag leva a venda ("venda:<id>:<data>"): tocar na notificação abre o Histórico com a venda piscando
  enfileirarAviso(`${v.titulo || 'Venda concluída'} · ${brl(v.total)}`, linha1, v.vendaId ? `venda:${v.vendaId}:${v.data||hoje()}`.slice(0,60) : 'venda-'+uid(), 'venda');
}
function enfileirarAviso(titulo, linha1, tag, tipo){
  if(sandbox.ativo || !Sync.conectado()) return;
  const d = Sync.ler();
  const fila = (d.fila||[]).filter(n=>Date.now()-n.em < PUSH_VALIDADE);
  fila.push({ em:Date.now(), titulo, corpo:`${linha1}\n(Lançado por ${d.aparelho||'outro aparelho'})`, tag, ...(tipo?{ tipo }:{}) });
  Sync.atualizar({ fila });
  sincronizar();
}
/* Aviso de estoque baixo (2.11.0): quando uma venda ou saída faz o produto CRUZAR o mínimo
   (antes acima, depois igual ou abaixo). Um aviso por cruzamento; alerta dispensado/adiado não avisa. */
function estoquesAntes(pids){ const m = {}; [...new Set(pids)].forEach(id=>{ const p = prod(id); if(p) m[id] = estoqueDe(p); }); return m; }
function avisarEstoqueBaixo(antes){
  Object.entries(antes).forEach(([id, estAntes])=>{
    const p = prod(id); if(!p || p.arquivado) return;
    const min = p.minimo||0, est = estoqueDe(p);
    if(!(estAntes > min && est <= min)) return;
    if(alertaEstado(p)!=='ativo') return;
    enfileirarAviso(est<=0 ? `Esgotado · ${p.nome}` : `Estoque baixo · ${p.nome}`,
      est<=0 ? `Acabou o estoque (mínimo ${min} un.)` : `Restam ${est} un. (mínimo ${min} un.)`, 'estoque-'+p.id);
  });
}
async function pushEnviarFila(){
  const d = Sync.ler();
  if(!d || !d.fila || !d.fila.length) return;
  const restam = [];
  for(const n of d.fila){
    if(Date.now()-n.em >= PUSH_VALIDADE) continue;
    try{ await syncReq('POST', '/push/enviar', { titulo:n.titulo, corpo:n.corpo, tag:`${n.tag}~${Date.now().toString(36)}`, tipo:n.tipo||'', excluir:d.push||null }); }   // 2.25.0: "~hora do envio" no fim da tag: o aparelho que estava desligado ignora aviso atrasado (sw.js)
    catch(e){ if(e.tipo==='rede') restam.push(n); }   // sem internet: tenta de novo depois; outros erros: descarta
  }
  Sync.atualizar({ fila:restam });
}

/* =========================================================
   LEITOR DE PIX (2.19.0) — o app Android lê os avisos de Pix do banco e avisa o Worker.
   Aqui: Pix recebidos (Sistema, desde a 2.21.0), "Inserir venda" / "Dispensar", ligar o leitor (Sistema),
   e a curtida de venda (botão "Curtir" nas notificações).
   ========================================================= */
const PACOTE_ANDROID = 'io.github.machadocreative.chinaengine';
const EH_ANDROID = /Android/i.test(navigator.userAgent);
let pixLista = [];
/* Credenciais para o service worker (botões das notificações que falam com o Worker sem abrir o app) */
let swSyncGravado = null;
function swGuardarSync(){
  if(!('caches' in window)) return;
  const d = Sync.ler();
  const dados = Sync.conectado() ? JSON.stringify({ url:d.url, senha:d.senha, ap:aparelhoId(), apn:d.aparelho||'' }) : '';
  if(dados===swSyncGravado) return;
  swSyncGravado = dados;
  const chave = new URL('__ce_sync', location.href).href;
  caches.open('ce-sw').then(c=> dados ? c.put(chave, new Response(dados)) : c.delete(chave)).catch(()=>{});
}
/* ----- Curtida: animação no aparelho que fez a venda ----- */
function mostrarCurtida(nome){
  const el = document.getElementById('curtida'); if(!el) return;
  document.getElementById('curtidaTexto').textContent = `${nome || 'Um colega'} mandou um curtir pela venda!`;
  el.classList.remove('mostra'); void el.offsetWidth; el.classList.add('mostra');
  clearTimeout(mostrarCurtida.t); mostrarCurtida.t = setTimeout(()=>el.classList.remove('mostra'), 4200);
}
async function curtidasPendentes(){
  if(!('caches' in window)) return;
  try{
    const c = await caches.open('ce-sw'), chave = new URL('__ce_curtidas', location.href).href;
    const r = await c.match(chave); if(!r) return;
    const lista = (await r.json()).filter(x=>Date.now()-x.em < 12*3600000);
    await c.delete(chave);
    lista.forEach((x,i)=>setTimeout(()=>mostrarCurtida(x.nome), 900 + i*4500));
  }catch(e){}
}
/* ----- Pix recebidos (em Finanças desde a 2.30.0) ----- */
async function pixCarregar(){
  const el = document.getElementById('cfgPix'); if(!el) return;
  const bloco = document.getElementById('cfgPixBloco');
  if(!Sync.conectado()){ el.innerHTML = '<div class="pm-vazia">Conecte a sincronização na nuvem para receber os Pix lidos pelo leitor.</div>'; return; }
  el.innerHTML = '<div class="pm-vazia">Carregando…</div>';
  try{
    const j = await syncReq('GET', '/pix?dias=7');
    pixLista = j.pix || [];
    await pixConferirSozinho();
    pixRender();
  }catch(e){ el.innerHTML = `<div class="pm-vazia">${escapar(e.codigo==='rota' ? 'Para ver os Pix, publique no Cloudflare a versão nova do sync-worker.js.' : e.message)}</div>`; }
}
/* Pix que bate com uma venda no Pix já registrada (mesmo valor, até 20 min de diferença) = conferido */
function vendasPixRecentes(){
  const g = new Map();
  const add = (m, valor)=>{
    if(!m.vendaId && !m.id) return;
    const k = m.vendaId || m.id, pg = m.pagamento==='pix' ? 1 : 0;
    if(!pg) return;
    const x = g.get(k) || { id:k, total:0, quando:new Date(`${m.data}T${m.hora||'12:00'}:00`).getTime() };
    x.total = cent(x.total + valor); g.set(k, x);
  };
  const limite = Date.now() - 8*86400000;
  estado.produtos.forEach(p=>p.movimentacoes.forEach(m=>{ if(ehVendaMov(m) && dataDe(m.data).getTime()>=limite) add(m, m.qtd*(m.precoVenda||0)); }));
  (estado.avulsas||[]).forEach(a=>{ if(dataDe(a.data).getTime()>=limite) add(a, a.valor); });
  return [...g.values()];
}
async function pixConferirSozinho(){
  const usadas = new Set(pixLista.filter(p=>p.vendaId).map(p=>p.vendaId));
  const vendas = vendasPixRecentes();
  for(const p of pixLista.filter(x=>x.status==='novo')){
    const t = Date.parse(p.quando);
    const v = vendas.find(v=>!usadas.has(v.id) && Math.abs(v.total-p.valor)<0.01 && Math.abs(v.quando - t) < 20*60000);
    if(!v) continue;
    usadas.add(v.id);
    try{ await syncReq('PATCH', '/pix/'+encodeURIComponent(p.id), { status:'conferido', vendaId:v.id }); p.status = 'conferido'; p.vendaId = v.id; p.resolvidoPor = 'automático'; }catch(e){}
  }
}
function pixRender(){
  const el = document.getElementById('cfgPix'); if(!el) return;
  const novos = pixLista.filter(p=>p.status==='novo').length;
  const cont = document.getElementById('cfgPixNovos'); if(cont) cont.textContent = novos ? `${novos} para conferir` : '';
  el.innerHTML = pixLista.length ? `<div class="pix-lista">${pixLista.map(p=>{
    const d = new Date(p.quando);
    const sit = p.status==='novo' ? '' : p.status==='registrado' ? `Registrado${p.resolvidoPor?' por '+escapar(p.resolvidoPor):''}`
      : p.status==='conferido' ? (p.resolvidoPor==='automático' ? 'Conferido sozinho (venda no Pix com o mesmo valor)' : 'Conferido') : `Dispensado${p.resolvidoPor?' por '+escapar(p.resolvidoPor):''}`;
    return `<div class="pix-linha pix-${p.status}">
      <span class="pix-quando">${d.toLocaleDateString('pt-BR').slice(0,5)} ${d.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})}</span>
      <span class="pix-valor">${brl(p.valor)}<small>${escapar(p.origem||'Pix')}</small></span>
      ${p.status==='novo' ? `<span class="pix-acoes"><button class="btn btn-amarelo btn-mini" onclick="pixInserirVenda('${p.id}')">Inserir venda</button><button class="btn btn-claro btn-mini" onclick="pixDispensar('${p.id}')">Dispensar</button></span>`
        : `<span class="pix-sit">${sit}</span>`}
    </div>`; }).join('')}</div>` : '<div class="pm-vazia">Nenhum Pix lido nos últimos 7 dias.</div>';
}
async function pixResolver(id, status, vendaId){
  try{
    await syncReq('PATCH', '/pix/'+encodeURIComponent(id), { status, ...(vendaId?{ vendaId }:{}) });
    const p = pixLista.find(x=>x.id===id); if(p){ p.status = status; p.vendaId = vendaId||null; p.resolvidoPor = (Sync.ler()||{}).aparelho; }
    pixRender();
    return true;
  }catch(e){ toast(e.message); return false; }
}
async function pixDispensar(id){
  if(await pixResolver(id, 'dispensado')) toast('Pix dispensado.');
}
function pixInserirVenda(id){
  const p = pixLista.find(x=>x.id===id); if(!p) return;
  const d = new Date(p.quando);
  const pix = { id:p.id, valor:p.valor, hora:d.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}) };
  if(!pdv.ativa) pdv = { ...pdvVazio(), ativa:true };
  pdv.pix = pix; pdv.consulta = false;
  pdvGuardar(); mostrarView('pdv');
  toast(`Registrando o Pix de ${brl(p.valor)}: coloque os itens e finalize.`);
}
function pdvTirarPix(){ pdv.pix = null; pdvGuardar(); renderPdv(); }
function abrirPixRecebidos(){
  if(!maximoTotal() || !acessoTotal()){ toast('Os Pix recebidos aparecem para Gerente e Administrador.'); return; }
  fzIrPara('cfgPixBloco');   // 2.30.0: Pix recebidos fica em Finanças
}
/* ----- Ligar o leitor (Sistema): gera um código de "Leitor de Pix" e entrega para a parte nativa do app ----- */
function linkLeitor(urlWorker, codigo){
  const q = 'u=' + encodeURIComponent(urlWorker) + (codigo ? '&c=' + codigo : '');
  return `chinaengine://leitor?${q}`;
}
function intentLeitor(urlWorker, codigo){
  const q = 'u=' + encodeURIComponent(urlWorker) + (codigo ? '&c=' + codigo : '');
  return `intent://leitor?${q}#Intent;scheme=chinaengine;package=${PACOTE_ANDROID};end`;
}
function leitorRenderConfig(){
  const el = document.getElementById('cfgLeitor'); if(!el) return;
  el.innerHTML = !Sync.conectado()
    ? '<div class="sy-status">Conecte a sincronização na nuvem primeiro.</div>'
    : EH_ANDROID
      ? `<div class="cfg-acoes"><button class="btn btn-amarelo" onclick="leitorLigar()">Ligar o leitor de Pix neste celular</button>
           <button class="btn btn-claro" onclick="location.href=intentLeitor('')">Abrir a tela do leitor</button></div>
         <div class="dica" style="margin-top:10px">Use no celular que recebe as notificações do banco, com o app China Engine instalado (o APK gerado depois desta atualização, com o leitor de Pix).</div>`
      : `<div class="dica">Abra o China Engine no celular Android que recebe as notificações do banco e toque em “Ligar o leitor de Pix neste celular”. Ou gere aqui um código em Aparelhos conectados → Conectar novo aparelho → <b>Leitor de Pix</b> e digite-o na tela do leitor.</div>`;
}
function leitorLigar(){
  if(emSandbox('ligar o leitor')) return;
  if(!Sync.conectado() || !maximoTotal()){ toast('Só um aparelho Gerente ou Administrador conectado liga o leitor.'); return; }
  pedirSenha(async ()=>{
    try{
      const r = await syncReq('POST', '/pareamento', { nivel:'leitor', nesteAparelho:true });   // 2.21.0: o leitor fica "filho" deste celular
      registrarLog('seguranca', 'Leitor de Pix ligado', 'Código entregue ao app Android deste celular');
      location.href = intentLeitor(Sync.ler().url, r.codigo);
    }catch(e){ toast(e.codigo==='rota' || e.codigo==='nivel' ? 'Publique no Cloudflare a versão nova do sync-worker.js para usar o leitor de Pix.' : e.message); }
  }, `Ligar o leitor de Pix neste celular. Digite ${nomeSenha(nivelDaSenha())}.`, nivelDaSenha());
}

/* =========================================================
   COMBOS E KITS (Ajustes da Loja) — 2.16.0; dois tipos na 2.20.0 (em teste)
   Produtos predefinidos: itens fixos, preço = soma − desconto (R$ ou %).
   Monte seu Kit: etapas com opções; no PDV o caixa escolhe 1 por etapa; preço único.
   A diferença para a soma vira a linha "Ajuste do combo" na venda.
   ========================================================= */
let cbEditando = null, cbTipo = 'kit', cbEtapas = [];   // 2.30.0: esta janela ficou só para os kits (escondidos)
function renderCombos(){
  const el = document.getElementById('cfgCombos'); if(!el) return;
  const lista = [...(estado.combos||[])].sort((a,b)=>a.titulo.localeCompare(b.titulo,'pt-BR'));
  el.innerHTML = lista.length ? lista.map(c=>{
    const kit = comboEhKit(c), preco = comboPreco(c);
    const falta = kit ? (c.etapas||[]).some(e=>!e.opcional && !kitOpcoesDe(e).length)
                      : (c.itens||[]).some(it=>!comboItemProd(it) || (it.pid && prod(it.pid).arquivado));
    let sub;
    if(kit) sub = '<small>preço único</small>';
    else { const soma = comboSoma(c), dif = cent(preco - soma);
      sub = c.desconto && c.desconto.tipo==='pct' && c.desconto.v>0 ? `<small>−${String(c.desconto.v).replace('.',',')}% da soma</small>`
        : dif ? `<small>${dif<0?'−':'+'}${fmtBRL(Math.abs(dif))} da soma</small>` : '<small>soma dos itens</small>'; }
    if(kit && !KITS_ATIVOS) return `<li class="pm-item cb-desativado">
      <div class="pm-info"><b>${escapar(c.titulo)} <em class="cb-selo">Kit (desativado)</em></b><small>Os kits estão desligados: este não aparece no PDV.</small></div>
      <button class="btn btn-claro btn-mini" onclick="kitDesativadoExcluir('${c.id}')">Excluir</button>
    </li>`;
    return `<li class="pm-item" onclick="${kit ? `abrirCombo('${c.id}')` : `comboSalvoAbrir('${c.id}')`}" style="cursor:pointer">
      <div class="pm-info"><b>${escapar(c.titulo)} <em class="cb-selo${kit?' kit':''}">${kit ? 'Monte seu Kit' : 'Combo'}</em></b><small>${escapar(comboResumo(c))}</small>
        ${falta ? `<small style="color:var(--vermelho)">${kit ? 'Uma etapa obrigatória ficou sem opção (item removido ou arquivado): o kit não pode ser vendido.' : 'Tem item removido ou arquivado: o combo não pode ser vendido.'}</small>` : ''}</div>
      <div class="cb-preco"><b>${fmtBRL(preco)}</b>${sub}</div>
    </li>`; }).join('') : `<li class="pm-vazia">Nenhum combo cadastrado.</li>`;
}
/* "+ Novo combo" (Ajustes da Loja): com os Kits desligados, vai direto para a janela do combo */
function novoCombo(){ if(KITS_ATIVOS) abrirCombo(); else comboSalvoAbrir(); }
function abrirCombo(id){
  const c = id ? comboDe(id) : null;
  if(c && !comboEhKit(c)){ comboSalvoAbrir(c.id); return; }   // 2.30.0: combo abre na janela única
  cbEditando = c ? c.id : null;
  cbEtapas = c && comboEhKit(c) ? (c.etapas||[]).map(kitEtapaEditavel) : [];
  document.getElementById('cbNome').value = c ? c.titulo : '';
  document.getElementById('cbPrecoKit').value = c && comboEhKit(c) ? c.preco : '';
  document.getElementById('cbExcluir').style.display = c ? '' : 'none';
  if(c) comboEscolherTipo('kit');
  else {
    document.getElementById('cbTituloModal').textContent = 'Novo combo ou kit';
    document.getElementById('cbEscolha').style.display = '';
    document.getElementById('cbForm').style.display = 'none';
  }
  abrir('modalCombo');
}
/* "Que tipo de combo vai ser criado?" */
function comboEscolherTipo(t){
  if(t!=='kit'){ fechar('modalCombo'); comboSalvoAbrir(); return; }   // 2.30.0: "Produtos predefinidos" virou a janela do combo
  cbTipo = t;
  const kit = t==='kit';
  document.getElementById('cbEscolha').style.display = 'none';
  document.getElementById('cbForm').style.display = '';
  document.getElementById('cbKit').style.display = '';
  document.getElementById('cbTituloModal').textContent = (cbEditando ? 'Editar ' : 'Novo ') + 'kit';
  document.getElementById('cbTipoAtual').innerHTML = `<span><b>Monte seu Kit</b> · preço único, o cliente escolhe os itens</span>`
    + (cbEditando ? '' : `<button type="button" onclick="document.getElementById('cbEscolha').style.display='';document.getElementById('cbForm').style.display='none'">Trocar</button>`);
  document.getElementById('cbNome').placeholder = 'Ex: Monte seu kit carregador';
  if(!cbEtapas.length) cbEtapas = [kitEtapaVazia(), kitEtapaVazia()];
  kitRenderEtapas(); kitPrevia();
  setTimeout(()=>document.getElementById('cbNome').focus(), 80);
}
/* busca de produtos e serviços (usada no combo, no kit e na edição de venda) */
function buscaItens(q){
  q = q.toLowerCase().trim(); if(!q) return [];
  const ps = buscar(estado.produtos.filter(p=>!p.arquivado), q, camposProduto).slice(0,6)
    .map(p=>({ pid:p.id, nome:p.nome, sub:(p.marca||'') + (p.marca?' · ':'') + estoqueDe(p)+' un.', preco:p.preco||0 }));
  const ss = buscar(estado.servicos||[], q, sv=>[sv.nome, sv.codigoBarras]).slice(0,4)
    .map(sv=>({ sid:sv.id, nome:sv.nome, sub:'Serviço', preco:sv.valor }));
  return ps.concat(ss);
}
/* ----- Monte seu Kit: etapas (escondido desde a 2.30.0; KITS_ATIVOS liga) -----
   2.30.0 (sugestão 2): cada etapa junta categorias inteiras (produtos novos entram sozinhos) + produtos e serviços
   específicos − exceções, com um filtro opcional "só itens até R$ X". Kits antigos: opcoes viram "incluir".
   etapas:[{ nome, opcional, categorias:[nome], incluir:[{pid|sid}], excluir:[pid], precoMax? }] */
function kitEtapaVazia(){ return { nome:'', opcional:false, categorias:[], incluir:[], excluir:[], precoMax:null }; }
function kitEtapaEditavel(e){
  return { nome:e.nome||'', opcional:!!e.opcional, categorias:[...(e.categorias||[])], incluir:(e.incluir || e.opcoes || []).map(o=>o.sid ? { sid:o.sid } : { pid:o.pid }),
    excluir:[...(e.excluir||[])], precoMax:e.precoMax>0 ? e.precoMax : null };
}
/* Opções de uma etapa agora (a lista muda sozinha quando entra produto novo numa categoria marcada) */
function kitOpcoesDe(e){
  const vistos = new Set(), out = [];
  const add = o=>{ const k = o.sid ? 's:'+o.sid : 'p:'+o.pid; if(vistos.has(k)) return; vistos.add(k); out.push(o.sid ? { sid:o.sid } : { pid:o.pid }); };
  (e.incluir || e.opcoes || []).forEach(add);
  const cats = new Set(e.categorias||[]);
  if(cats.size) estado.produtos.filter(p=>!p.arquivado && cats.has(p.categoria)).sort((a,b)=>a.nome.localeCompare(b.nome,'pt-BR')).forEach(p=>add({ pid:p.id }));
  const fora = new Set(e.excluir||[]);
  return out.filter(o=>{
    if(o.pid){ if(fora.has(o.pid)) return false; const p = prod(o.pid); if(!p || p.arquivado) return false; }
    if(e.precoMax>0){ const p = comboItemProd(o); if(p && (p.preco||0) > e.precoMax) return false; }
    return true;
  });
}
function kitEtapaResumo(e){
  const ops = kitOpcoesDe(e), sem = ops.filter(o=>o.pid && estoqueDe(prod(o.pid))<=0).length;
  return `<details class="kt-resumo"><summary>Agora: <b>${ops.length} opç${ops.length===1?'ão':'ões'}</b>${sem ? ` (${sem} sem estoque)` : ''}</summary>
    ${ops.length ? `<ul>${ops.map(o=>{ const p = comboItemProd(o); return `<li>${escapar(p ? p.nome : 'Item removido')}<small>${p ? fmtBRL(p.preco||0) : ''}${o.pid && p && estoqueDe(p)<=0 ? ' · sem estoque' : ''}</small></li>`; }).join('')}</ul>` : '<p class="dica">Nenhuma opção: marque uma categoria ou inclua produtos.</p>'}</details>`;
}
function kitRenderEtapas(){
  const cats = estado.categorias||[];
  document.getElementById('cbEtapas').innerHTML = cbEtapas.map((e,i)=>`
    <div class="kt-etapa">
      <div class="kt-etapa-cab">
        <span class="kt-num">${i+1}</span>
        <input type="text" value="${escapar(e.nome)}" maxlength="40" placeholder="Nome da etapa (ex: Cabo)" aria-label="Nome da etapa ${i+1}" oninput="cbEtapas[${i}].nome=this.value">
        <label class="kt-opc"><input type="checkbox" ${e.opcional?'checked':''} onchange="cbEtapas[${i}].opcional=this.checked;kitPrevia()"> Opcional</label>
        ${cbEtapas.length>1 ? `<button type="button" class="pdv-ico pdv-x" onclick="cbEtapas.splice(${i},1);kitRenderEtapas();kitPrevia()" aria-label="Tirar a etapa ${i+1}" title="Tirar a etapa">×</button>` : ''}
      </div>
      ${cats.length ? `<div class="kt-sec"><span class="kt-sec-rot">Categorias inteiras</span><small>Os produtos novos da categoria entram sozinhos.</small>
        <div class="pm-cats kt-cats"><div>${cats.map((c,ci)=>`<label class="pm-cat"><input type="checkbox" ${e.categorias.includes(c)?'checked':''} onchange="kitCategoria(${i},${ci},this.checked)"> ${escapar(c)}</label>`).join('')}</div></div></div>` : ''}
      <div class="kt-sec"><span class="kt-sec-rot">Produtos e serviços específicos</span><small>De qualquer categoria.</small>
        <ul class="cb-itens kt-opcoes">${e.incluir.map((o,j)=>{ const p = comboItemProd(o); return `
          <li class="kt-opcao"><span class="cb-item-nome">${escapar(p ? p.nome : 'Item removido')}${o.sid?'<em class="pdv-serv-tag">Serviço</em>':''}<small>${p ? fmtBRL(p.preco||0) : ''}</small></span>
            <button type="button" class="pdv-ico pdv-x" onclick="cbEtapas[${i}].incluir.splice(${j},1);kitRenderEtapas();kitPrevia()" aria-label="Tirar a opção">×</button></li>`; }).join('')}</ul>
        <div class="campo-busca cb-busca">${BUSCA_LUPA}
          <input type="search" enterkeyhint="search" id="ktBusca${i}" placeholder="Incluir: buscar produto ou serviço" autocomplete="off" oninput="kitBuscar(${i})" onblur="setTimeout(()=>{const s=document.getElementById('ktSug${i}');if(s)s.innerHTML=''},150)">${BUSCA_X}
          <div class="cb-sugestoes" id="ktSug${i}"></div>
        </div></div>
      ${e.categorias.length ? `<div class="kt-sec"><span class="kt-sec-rot">Exceções</span><small>Produtos das categorias marcadas que ficam de fora.</small>
        <ul class="cb-itens kt-opcoes">${e.excluir.map((pid,j)=>{ const p = prod(pid); return `
          <li class="kt-opcao kt-fora"><span class="cb-item-nome">${escapar(p ? p.nome : 'Produto removido')}<small>fora do kit</small></span>
            <button type="button" class="pdv-ico pdv-x" onclick="cbEtapas[${i}].excluir.splice(${j},1);kitRenderEtapas();kitPrevia()" aria-label="Voltar a valer">×</button></li>`; }).join('')}</ul>
        <div class="campo-busca cb-busca">${BUSCA_LUPA}
          <input type="search" enterkeyhint="search" id="ktExc${i}" placeholder="Tirar um produto da categoria" autocomplete="off" oninput="kitBuscarExcecao(${i})" onblur="setTimeout(()=>{const s=document.getElementById('ktExcSug${i}');if(s)s.innerHTML=''},150)">${BUSCA_X}
          <div class="cb-sugestoes" id="ktExcSug${i}"></div>
        </div></div>` : ''}
      <div class="kt-sec kt-max campo"><label for="ktMax${i}">Só itens até (R$, opcional)</label>
        <input type="number" id="ktMax${i}" min="0" step="0.01" inputmode="decimal" placeholder="Sem limite" value="${e.precoMax || ''}" oninput="kitPrecoMax(${i},this.value)"></div>
      <div id="ktResumo${i}">${kitEtapaResumo(e)}</div>
    </div>`).join('');
}
function kitAtualizarEtapa(i){ const el = document.getElementById('ktResumo'+i); if(el) el.innerHTML = kitEtapaResumo(cbEtapas[i]); kitPrevia(); }
function kitCategoria(i, ci, marcar){
  const c = (estado.categorias||[])[ci], e = cbEtapas[i]; if(c==null || !e) return;
  e.categorias = marcar ? [...new Set([...e.categorias, c])] : e.categorias.filter(x=>x!==c);
  if(!e.categorias.length) e.excluir = [];
  kitRenderEtapas(); kitPrevia();
}
function kitPrecoMax(i, v){ const n = cent(parseFloat(v)); cbEtapas[i].precoMax = n>0 ? n : null; kitAtualizarEtapa(i); }
function kitAddEtapa(){ cbEtapas.push(kitEtapaVazia()); kitRenderEtapas(); const el = document.querySelectorAll('.kt-etapa-cab input[type=text]'); if(el.length) el[el.length-1].focus(); }
function kitBuscar(i){
  const q = val('ktBusca'+i), lista = buscaItens(q).filter(x=>!cbEtapas[i].incluir.some(o=>x.pid ? o.pid===x.pid : o.sid===x.sid));
  document.getElementById('ktSug'+i).innerHTML = lista.map(x=>`
    <div class="av-sug" onmousedown="event.preventDefault();kitIncluir(${i},'${x.pid||''}','${x.sid||''}')"><span>${escapar(x.nome)}<small>${escapar(x.sub)}</small></span><b>${fmtBRL(x.preco)}</b></div>`).join('')
    || (q.trim() ? '<div class="av-sug vazio"><span>Nada encontrado.</span></div>' : '');
}
function kitIncluir(i, pid, sid){
  const e = cbEtapas[i];
  e.incluir.push(pid ? { pid } : { sid });
  if(pid) e.excluir = e.excluir.filter(x=>x!==pid);
  kitRenderEtapas(); kitPrevia();
  const b = document.getElementById('ktBusca'+i); if(b) b.focus();
}
function kitBuscarExcecao(i){
  const e = cbEtapas[i], q = val('ktExc'+i).toLowerCase().trim(), el = document.getElementById('ktExcSug'+i);
  if(!q){ el.innerHTML = ''; return; }
  const cats = new Set(e.categorias), fora = new Set(e.excluir);
  const lista = buscar(estado.produtos.filter(p=>!p.arquivado && cats.has(p.categoria) && !fora.has(p.id)), q, camposProduto).slice(0,8);
  el.innerHTML = lista.map(p=>`<div class="av-sug" onmousedown="event.preventDefault();kitExcluirProduto(${i},'${p.id}')"><span>${escapar(p.nome)}<small>${escapar(p.categoria)}</small></span><b>${fmtBRL(p.preco||0)}</b></div>`).join('')
    || '<div class="av-sug vazio"><span>Nenhum produto das categorias marcadas com esse nome.</span></div>';
}
function kitExcluirProduto(i, pid){
  const e = cbEtapas[i];
  if(!e.excluir.includes(pid)) e.excluir.push(pid);
  e.incluir = e.incluir.filter(o=>o.pid!==pid);
  kitRenderEtapas(); kitPrevia();
}
/* 2.30.0 (sugestão 1): o preço do kit é único, mas cada combinação tem soma e custo diferentes —
   mostra a faixa do desconto e do lucro e avisa se a combinação de maior custo dá prejuízo */
function kitCustoOpcao(o){
  if(o.sid){ const sv = servicoDe(o.sid); return sv && sv.custo || 0; }
  const p = prod(o.pid), c = p ? custoMedioDe(p) : null; return c==null ? null : c;
}
function kitFaixas(etapas, preco){
  let somaMin = 0, somaMax = 0, custoMin = 0, custoMax = 0, semCusto = 0, vazias = 0;
  const pior = [];
  etapas.forEach(e=>{
    const ops = kitOpcoesDe(e).map(o=>{ const p = comboItemProd(o); if(!p) return null; const cu = kitCustoOpcao(o); if(cu==null) semCusto++; return { nome:p.nome, preco:p.preco||0, custo:cu||0 }; }).filter(Boolean);
    if(!ops.length){ vazias++; return; }
    const precos = ops.map(x=>x.preco), custos = ops.map(x=>x.custo);
    somaMax += Math.max(...precos); custoMax += Math.max(...custos);
    pior.push(ops.reduce((a,b)=>b.custo>a.custo ? b : a).nome);
    if(!e.opcional){ somaMin += Math.min(...precos); custoMin += Math.min(...custos); }
  });
  const r = { somaMin:cent(somaMin), somaMax:cent(somaMax), custoMin:cent(custoMin), custoMax:cent(custoMax), semCusto, vazias, pior };
  if(preco>0){ r.difMin = cent(preco - somaMax); r.difMax = cent(preco - somaMin); r.lucroMin = cent(preco - custoMax); r.lucroMax = cent(preco - custoMin); }
  return r;
}
function kitPrevia(){
  const el = document.getElementById('cbPreviaKit'); if(!el) return;
  const v = cent(parseFloat(val('cbPrecoKit'))), f = kitFaixas(cbEtapas, v);
  const faixa = (a, b, sinal)=>{ const t = x=>(sinal ? (x<-0.004 ? '−' : x>0.004 ? '+' : '') : x<-0.004 ? '−' : '') + fmtBRL(Math.abs(x)); return Math.abs(a-b)<0.005 ? t(a) : `de ${t(a)} a ${t(b)}`; };
  el.innerHTML = `<div class="kt-faixas">
      <div><span>Itens separados</span><b>${faixa(f.somaMin, f.somaMax)}</b></div>
      ${v>0 ? `<div><span>Preço do kit</span><b>${fmtBRL(v)}</b></div>
      <div><span>Em relação aos itens separados</span><b>${faixa(f.difMin, f.difMax, true)}</b></div>
      <div class="kt-lucro${f.lucroMin<0?' neg':''}"><span>Lucro</span><b>${faixa(f.lucroMin, f.lucroMax)}</b></div>` : '<div><span>Informe o preço do kit para ver o desconto e o lucro.</span></div>'}
      ${f.semCusto ? `<div class="mc-nota">${f.semCusto} opção(ões) sem custo cadastrado (conta como R$ 0,00).</div>` : ''}
      ${f.vazias ? `<div class="mc-nota">${f.vazias} etapa(s) sem opção por enquanto.</div>` : ''}
    </div>
    ${v>0 && f.lucroMin<0 ? `<div class="dc-alerta">Atenção: a combinação de maior custo (${escapar(f.pior.join(' + '))}) dá prejuízo de ${fmtBRL(Math.abs(f.lucroMin))}.</div>` : ''}`;
}
function salvarCombo(){
  const titulo = val('cbNome').trim();
  if(!titulo){ toast('Dê um nome ao kit.'); document.getElementById('cbNome').focus(); return; }
  if((estado.combos||[]).some(c=>c.id!==cbEditando && c.titulo.toLowerCase()===titulo.toLowerCase())){ toast('Já existe um combo ou kit com esse nome.'); return; }
  const etapas = cbEtapas.map(e=>{ const x = { nome:e.nome.trim(), opcional:!!e.opcional, categorias:[...e.categorias], incluir:e.incluir.map(o=>o.sid ? { sid:o.sid } : { pid:o.pid }), excluir:[...e.excluir] }; if(e.precoMax>0) x.precoMax = e.precoMax; return x; });
  if(etapas.length<2){ toast('O kit precisa de pelo menos 2 etapas.'); return; }
  if(etapas.some(e=>!e.nome)){ toast('Dê um nome a cada etapa.'); return; }
  if(etapas.some(e=>!kitOpcoesDe(e).length)){ toast('Cada etapa precisa de pelo menos uma opção (categoria ou produto).'); return; }
  if(etapas.every(e=>e.opcional)){ toast('Pelo menos uma etapa precisa ser obrigatória.'); return; }
  const preco = cent(parseFloat(val('cbPrecoKit')));
  if(isNaN(preco) || preco<=0){ toast('Informe o preço do kit.'); document.getElementById('cbPrecoKit').focus(); return; }
  const dados = { titulo, tipo:'kit', etapas, preco };
  estado.combos = estado.combos || [];
  if(cbEditando){
    const c = comboDe(cbEditando);
    if(c){ ['itens','etapas','desconto','preco','tipo'].forEach(k=>delete c[k]); Object.assign(c, dados); }
  } else estado.combos.push({ id:uid(), ...dados });
  registrarLog('ajuste', 'Kit' + (cbEditando ? ' editado' : ' criado'), `${titulo} · ${comboResumo(dados)} · ${brl(preco)}`);
  salvar(); fechar('modalCombo'); renderCombos();
  toast(cbEditando ? 'Kit atualizado.' : 'Kit criado.');
}
function excluirCombo(){
  const c = comboDe(cbEditando); if(!c) return;
  const nome = comboEhKit(c) ? 'kit' : 'combo';
  pedirConfirmacao(`Excluir o ${nome} “${c.titulo}”? As vendas já feitas com ele não mudam.`, ()=>{
    estado.combos = estado.combos.filter(x=>x.id!==c.id);
    registrarLog('exclusao', comboEhKit(c) ? 'Kit excluído' : 'Combo excluído', c.titulo);
    salvar(); fechar('modalCombo'); renderCombos(); toast(comboEhKit(c) ? 'Kit excluído.' : 'Combo excluído.');
  }, 'Excluir ' + nome);
}

/* =========================================================
   PEÇAS DE UMA VENDA (vendaId): produtos do estoque e avulsas (serviços, produtos avulsos, ajuste de combo).
   A edição da venda inteira ("Editar venda", 2.26.0) fica mais abaixo.
   ========================================================= */
let ev = null;
function vendaPartes(vid){
  const prods = [];
  estado.produtos.forEach(p=>p.movimentacoes.forEach(m=>{ if(m.vendaId===vid && m.tipo==='saida') prods.push({ p, m }); }));
  return { prods, avs:(estado.avulsas||[]).filter(a=>a.vendaId===vid) };
}
/* =========================================================
   FIADO / "A RECEBER" (2.26.0) — um caminho só
   - A venda é feita no PDV com a forma "A receber" (inteira ou parte). O estoque baixa no dia da venda.
   - O dinheiro conta (faturamento, lucro, saldo) no dia em que entra: o Gerente dá baixa pelo sino ("Receber"),
     escolhendo a forma real e a data. O recebimento fica à parte (estado.recebimentos); a venda original não muda.
   - Saídas antigas com o motivo "A receber" (caminho do Estoque) também aparecem no sino e são recebidas aqui.
   ========================================================= */
function totalDaVenda(vid){
  const { prods, avs } = vendaPartes(vid);
  return cent(prods.filter(x=>x.m.motivo==='Venda').reduce((s,x)=>s + x.m.qtd*(x.m.precoVenda||0), 0) + avs.reduce((s,a)=>s+(a.valor||0), 0));
}
function custoDaVenda(vid, custos){
  custos = custos || custosFIFO();
  const { prods, avs } = vendaPartes(vid);
  return prods.filter(x=>x.m.motivo==='Venda').reduce((s,x)=>s+(custos.get(x.m.id)||0), 0) + avs.reduce((s,a)=>s+(a.custo||0), 0);
}
function vendaCabeca(vid){ const { prods, avs } = vendaPartes(vid); const x = prods.find(y=>y.m.motivo==='Venda'); return (x && x.m) || avs[0] || null; }
/* parte da venda paga com "A receber" (venda dividida: só a parte dela) */
function aReceberDaVenda(vid){
  const m0 = vendaCabeca(vid); if(!m0 || !pagPendente(m0)) return 0;
  if(m0.pagamento==='areceber') return totalDaVenda(vid);
  const x = (m0.pagamentos||[]).find(p=>p.id==='areceber'); return x ? cent(x.valor||0) : 0;
}
function recebimentoDaVenda(vid){ return vid ? (estado.recebimentos||[]).find(r=>r.vendaId===vid) || null : null; }
function pendenteDaVenda(vid){ return recebimentoDaVenda(vid) ? 0 : aReceberDaVenda(vid); }
/* fração da venda que é "A receber" (0 a 1): essa parte só conta no dia do recebimento */
function fracPendente(vid){ const t = totalDaVenda(vid); return t>0 ? Math.min(1, aReceberDaVenda(vid)/t) : 0; }
/* forma de pagamento sem a parte "A receber" (o que entrou no dia da venda) */
function semAReceber(m){
  if(m.pagamento!=='varios') return m;
  const ps = (m.pagamentos||[]).filter(p=>p.id!=='areceber');
  const n = { ...m };
  if(ps.length===1){ n.pagamento = ps[0].id; delete n.pagamentos; } else n.pagamentos = ps;
  return n;
}
/* Lista do sino: vendas pendentes + saídas antigas "A receber" */
function pendenciasLista(){
  const vids = new Set();
  estado.produtos.forEach(p=>p.movimentacoes.forEach(m=>{ if(m.tipo==='saida' && m.motivo==='Venda' && m.vendaId && pagPendente(m)) vids.add(m.vendaId); }));
  (estado.avulsas||[]).forEach(a=>{ if(a.vendaId && a.tipo!=='combo' && pagPendente(a)) vids.add(a.vendaId); });
  const out = [];
  vids.forEach(vid=>{
    const v = pendenteDaVenda(vid); if(!(v>0.004)) return;
    const { prods, avs } = vendaPartes(vid), m0 = vendaCabeca(vid);
    const nomes = prods.filter(x=>x.m.motivo==='Venda').map(x=>(x.m.qtd>1?x.m.qtd+'× ':'')+x.p.nome).concat(avs.filter(a=>a.tipo!=='combo').map(a=>((a.qtd||1)>1?a.qtd+'× ':'')+a.descricao));
    out.push({ tipo:'venda', vid, data:m0.data, hora:m0.hora||'', valor:v, nomes, total:totalDaVenda(vid) });
  });
  estado.produtos.forEach(p=>saidas(p).forEach(m=>{
    if(m.motivo==='A receber' && !m.recebido) out.push({ tipo:'saida', pid:p.id, mid:m.id, data:m.data, hora:m.hora||'', valor:cent(m.qtd*(p.preco||0)), estimado:true, nomes:[`${m.qtd>1?m.qtd+'× ':''}${p.nome}`] });
  }));
  return out.sort((a,b)=>(a.data+a.hora).localeCompare(b.data+b.hora));
}
function totalPendencias(){ return cent(pendenciasLista().reduce((s,x)=>s+x.valor,0)); }

/* ----- "Receber" (só o Gerente) ----- */
let rcAlvo = null, rcPag = null;
function receberAbrir(chave){   // chave: 'v:<vendaId>' ou 's:<pid>:<mid>'
  if(nivelAtual()!=='gerente'){ toast('Só o Gerente dá baixa nos pagamentos pendentes.'); return; }
  const item = pendenciasLista().find(x=> x.tipo==='venda' ? 'v:'+x.vid===chave : `s:${x.pid}:${x.mid}`===chave);
  if(!item){ toast('Esta pendência já foi recebida.'); return; }
  rcAlvo = item; rcPag = null;
  document.getElementById('rcResumo').innerHTML = `<b>${escapar(item.nomes.join(', '))}</b>
    <small>${item.tipo==='venda' ? 'Venda' : 'Saída'} de ${fmtData(item.data)}${item.hora?' às '+escapar(item.hora):''} · pendente há ${Math.max(0,diasDesde(item.data))} dia(s)</small>`;
  document.getElementById('rcValorFixo').hidden = item.tipo!=='venda';
  document.getElementById('rcValorFixo').innerHTML = `<span>Valor a receber</span><b>${fmtBRL(item.valor)}</b>`;
  document.getElementById('rcValorCampo').hidden = item.tipo==='venda';
  document.getElementById('rcValor').value = item.tipo==='venda' ? '' : item.valor;
  document.getElementById('rcData').value = hoje();
  document.getElementById('rcHora').value = horaAgora();
  document.getElementById('rcOutro').value = '';
  receberRenderPags();
  abrir('modalReceberVenda');
}
function receberRenderPags(){
  document.getElementById('rcPags').innerHTML = PAGAMENTOS.filter(p=>p.id!=='areceber').map(p=>`
    <button type="button" class="pdv-pag${rcPag===p.id?' ativo':''}" onclick="rcPag='${p.id}';receberRenderPags();if(rcPag==='outros')document.getElementById('rcOutro').focus()">
      <svg viewBox="0 0 24 24">${p.icone}</svg><span>${p.nome}</span></button>`).join('');
  outroCampoAtualizar('rcOutroCampo', rcPag==='outros');
}
function receberConfirmar(){
  const it = rcAlvo; if(!it || nivelAtual()!=='gerente') return;
  if(!rcPag){ toast('Escolha como o cliente pagou.'); return; }
  const outro = val('rcOutro').trim().slice(0,40);
  if(rcPag==='outros' && !outro){ toast('Escreva qual foi a forma de pagamento.'); document.getElementById('rcOutro').focus(); return; }
  const data = val('rcData') || hoje(), hora = val('rcHora') || '';
  if(dataFutura(data)) return;
  if(data < it.data){ toast('O recebimento não pode ser antes da venda.'); return; }
  const pg = { pagamento:rcPag, ...(rcPag==='outros' ? { pagamentoOutro:outro } : {}) };
  let valor = it.valor;
  if(it.tipo==='venda'){
    estado.recebimentos = estado.recebimentos || [];
    estado.recebimentos.push({ id:uid(), vendaId:it.vid, data, ...(hora ? { hora } : {}), valor, ...pg });
  } else {
    valor = cent(parseFloat(val('rcValor')));
    if(!(valor>0)){ toast('Informe o valor recebido.'); return; }
    const p = prod(it.pid), m = p && p.movimentacoes.find(x=>x.id===it.mid); if(!m) return;
    m.recebido = true; m.precoVenda = cent(valor/(m.qtd||1)); m.dataRecebimento = data; if(hora) m.horaRecebimento = hora; else delete m.horaRecebimento;
    m.pagamento = pg.pagamento; if(pg.pagamentoOutro) m.pagamentoOutro = pg.pagamentoOutro; else delete m.pagamentoOutro;
  }
  registrarLog('venda', 'Pagamento recebido', `${it.nomes.join(', ')} · venda de ${fmtData(it.data)} · ${nomePagamentoDe(pg.pagamento, pg)} · recebido em ${fmtData(data)}`, valor, it.vid||null);
  salvar(); render(); renderViewAtual(); atualizarAlertas(); fechar('modalReceberVenda');
  notificarVenda({ total:valor, unidades:1, produtos:it.nomes.length, ...pg, nomes:it.nomes, titulo:'Pagamento recebido', data });
  toast('Recebimento registrado.');
}
function desfazerRecebimento(id){
  if(nivelAtual()!=='gerente') return;
  const r = (estado.recebimentos||[]).find(x=>x.id===id); if(!r) return;
  pedirConfirmacao(`Desfazer o recebimento de ${brl(r.valor)} (${fmtData(r.data)})? A venda volta a ficar pendente no sino.`, ()=>{
    estado.recebimentos = estado.recebimentos.filter(x=>x.id!==id);
    registrarLog('edicao', 'Recebimento desfeito', `${brl(r.valor)} · ${fmtData(r.data)}`, r.valor, r.vendaId);
    salvar(); render(); renderViewAtual(); atualizarAlertas();
    if(aberto('modalEditarVenda') && ev) evRenderReceb();
    toast('Recebimento desfeito.');
  }, 'Desfazer recebimento', 'Desfazer', 'Voltar');
}

/* =========================================================
   EDITAR VENDA unificado (2.26.0) — a venda é a unidade
   - Toque (simples ou longo) em qualquer item de uma venda abre esta janela; não existe mais edição item a item de vendas.
   - Gerente edita direto; Administrador e Caixa com a senha do gerente.
   - Também é a janela de CRIAR movimentação avulsa (⊕ do Histórico): ev.modo = 'criar'. Toda avulsa é uma venda (vendaId).
   - Coluna Custo (só acesso total): editável em produto avulso e serviço; produto do estoque mostra o custo do lote.
   ========================================================= */
function vendaEhTroca(vid){ return estado.produtos.some(p=>p.movimentacoes.some(m=>m.vendaId===vid && m.devolucao)); }
function pedirEdicaoVenda(vid){
  if(!vid || nivelAtual()==='consulta') return;
  if(vendaEhTroca(vid)){ desfazerTrocaPedir(vid); return; }
  if(nivelAtual()==='gerente') editarVendaAbrir(vid, true);
  else pedirSenha(()=>editarVendaAbrir(vid, true), 'Editar uma venda. Digite a senha do gerente.', 'gerente');
}
function editarVendaAbrir(vid, autorizado){
  if(!autorizado && nivelAtual()!=='gerente') return;
  if(vendaEhTroca(vid)){ desfazerTrocaPedir(vid); return; }
  const { prods, avs } = vendaPartes(vid);
  const m0 = (prods[0] && prods[0].m) || avs[0]; if(!m0) return;
  const custos = custosFIFO();
  ev = { modo:'editar', vid, autorizado:true, data:m0.data, hora:m0.hora||'', totalOrig:0, linhas:[], pag:evPagDe(m0) };
  prods.forEach(({p,m})=>ev.linhas.push({ k:'p', pid:p.id, mid:m.id, nome:p.nome, combo:m.comboTitulo||'', qtd:m.qtd, unit:cent(m.precoVenda||0),
    ...(temVariacoes(p) || varDe(p, m.var) ? { var:varChave(p, m), varOrig:varChave(p, m) } : {}),   // 2.38.0
    qtdOrig:m.qtd, unitOrig:cent(m.precoVenda||0), cheio:m.precoCheio || p.preco || 0, custoUnit:m.qtd ? (custos.get(m.id)||0)/m.qtd : 0 }));
  avs.forEach(a=>{
    if(a.tipo==='combo') ev.linhas.push({ k:'a', aid:a.id, nome:a.descricao, valor:a.valor });
    else { const sv = a.servicoId && servicoDe(a.servicoId);
      ev.linhas.push({ k:'s', aid:a.id, sid:a.servicoId||null, tipo:a.tipo==='produto' ? 'produto' : 'servico', cat:a.tipo==='produto' ? a.categoria||'' : '', nome:a.descricao, combo:a.comboTitulo||'',
        qtd:a.qtd||1, unit:cent(a.valor/(a.qtd||1)), custoUnit:(a.custo||0)/(a.qtd||1), cheio:a.precoCheio || (sv ? sv.valor : 0) }); }
  });
  ev.totalOrig = evTotal();
  const comObs = prods.map(x=>x.m).concat(avs).find(x=>x.obs);
  evAbrirJanela(comObs ? comObs.obs : '');
}
/* ⊕ do Histórico: nova movimentação avulsa (só itens avulsos e serviços; produto do estoque é pelo PDV) */
function abrirNovaAvulsa(){
  if(nivelAtual()==='consulta') return;
  ev = { modo:'criar', vid:uid(), autorizado:true, data:hoje(), hora:horaAgora(), totalOrig:0, linhas:[], pag:{ forma:null, dividir:false, f1:'pix', v1:'', f2:'especie' } };
  evAbrirJanela('');
  setTimeout(()=>{ const b = document.getElementById('evBusca'); if(b && matchMedia('(pointer:fine)').matches) b.focus(); }, 80);
}
function evPagDe(m){
  const rec = m.recebidoEspecie>0 ? m.recebidoEspecie : '';   // 2.33.0: troco
  if(m.pagamento==='varios' && Array.isArray(m.pagamentos) && m.pagamentos.length>1)
    return { forma:'varios', dividir:true, f1:m.pagamentos[0].id, v1:m.pagamentos[0].valor, f2:m.pagamentos[1].id, outro:m.pagamentoOutro||'', recebido:rec };
  return { forma:m.pagamento||null, dividir:false, f1:'pix', v1:'', f2:'especie', outro:m.pagamentoOutro||'', recebido:rec };
}
/* 2.33.0: parte em espécie conforme o que está marcado na Editar venda */
function evEspecieAtual(){
  if(!ev || (ev.modo==='editar' && recebimentoDaVenda(ev.vid))) return 0;
  const P = ev.pag, t = evTotal();
  if(!P.dividir) return P.forma==='especie' ? t : 0;
  if(P.f1===P.f2 || !(P.v1>0 && P.v1<t)) return 0;
  return P.f1==='especie' ? cent(P.v1) : P.f2==='especie' ? cent(t - P.v1) : 0;
}
function evTrocoTela(){ trocoTela('ev', evEspecieAtual()); }
function evTrocoMarcar(){ trocoMarcar('ev', evEspecieAtual()); }
function evAbrirJanela(obs){
  const criar = ev.modo==='criar';
  document.getElementById('evTituloModal').textContent = criar ? 'Nova movimentação avulsa' : 'Editar venda';
  document.getElementById('evSobre').textContent = criar ? 'Para movimentações únicas sem cadastro em estoque / sistema.'
    : `Venda de ${fmtData(ev.data)}${ev.hora?' às '+ev.hora:''}. O estoque é ajustado sozinho ao salvar.`;
  document.getElementById('evData').value = ev.data;
  document.getElementById('evHora').value = ev.hora || '';
  document.getElementById('evBusca').value = '';
  document.getElementById('evBusca').placeholder = criar ? '+ Acrescentar serviço cadastrado' : '+ Acrescentar produto ou serviço';
  document.getElementById('evOutro').value = ev.pag.outro || '';
  document.getElementById('evTrocoChk').checked = !!ev.pag.recebido; document.getElementById('evRecebido').value = ev.pag.recebido || '';   // 2.33.0
  document.getElementById('evObs').value = obs || '';
  document.getElementById('evExcluir').style.display = criar ? 'none' : '';
  document.getElementById('evSalvarBtn').textContent = criar ? 'Salvar' : 'Salvar venda';
  evRender();
  abrir('modalEditarVenda');
}
function evTotal(){ return cent(ev.linhas.reduce((s,l)=>s + (l.k==='a' ? l.valor : l.qtd*l.unit), 0)); }
function evCusto(){ return cent(ev.linhas.reduce((s,l)=>s + (l.k==='a' ? 0 : l.qtd*(l.custoUnit||0)), 0)); }
const EV_TIPO = { produto:'Produto avulso', servico:'Serviço' };
/* 2.33.0: um campo só para o tipo e a categoria do item avulso ("Produto avulso · Games"); a linha não cresce */
function evTipoOpcoes(l){
  const atual = l.tipo==='servico' ? 'servico' : 'p:'+(l.cat||'');
  const cats = estado.categorias.slice(); if(l.cat && !cats.includes(l.cat)) cats.push(l.cat);
  const ops = [['servico','Serviço'], ['p:','Produto avulso (sem categoria)'], ...cats.map(c=>['p:'+c, 'Produto avulso · '+c])];
  return ops.map(([v,r])=>`<option value="${escapar(v)}"${v===atual?' selected':''}>${escapar(r)}</option>`).join('');
}
function evTipoCat(i, v){ const l = ev.linhas[i]; if(!l) return; if(v==='servico'){ l.tipo = 'servico'; l.cat = ''; } else { l.tipo = 'produto'; l.cat = v.slice(2); } }
function evRender(){
  const verCusto = acessoTotal();
  document.getElementById('modalEditarVenda').classList.toggle('ev-com-custo', verCusto);
  document.getElementById('evCab').innerHTML = `<span>Item</span><span class="c">Qtd</span><span class="r">Preço un.</span>${verCusto ? '<span class="r">Custo un.</span>' : ''}<span class="r">Total</span><span></span>`;
  document.getElementById('evLista').innerHTML = ev.linhas.length ? ev.linhas.map((l,i)=>{
    if(l.k==='a') return `
    <div class="ev-linha ev-ajuste"><span class="ev-nome">${escapar(l.nome)}<small>Ajuste do combo (− desconto, + acréscimo)</small></span>
      <select aria-label="Sinal" onchange="ev.linhas[${i}].valor=cent(Math.abs(ev.linhas[${i}].valor)*(this.value==='-'?-1:1));evTotais()"><option value="-"${l.valor<0?' selected':''}>−</option><option value="+"${l.valor>=0?' selected':''}>+</option></select>
      <input type="number" step="0.01" min="0" value="${Math.abs(l.valor)}" aria-label="Valor do ajuste" oninput="ev.linhas[${i}].valor=cent((parseFloat(this.value)||0)*(ev.linhas[${i}].valor<0?-1:1));evTotais()">
      ${verCusto ? '<span></span>' : ''}<span class="r ev-tot" id="evTot${i}">${l.valor<0?'−':'+'}${fmtBRL(Math.abs(l.valor))}</span>
      <button type="button" class="pdv-ico pdv-x" onclick="ev.linhas.splice(${i},1);evRender()" aria-label="Tirar o ajuste">×</button></div>`;
    const avulso = l.k==='s' && !l.sid;
    const nome = avulso
      ? `<input type="text" class="ev-nome-in" value="${escapar(l.nome)}" maxlength="80" placeholder="${l.tipo==='produto'?'Nome do produto':'Descrição do serviço'}" aria-label="Descrição" oninput="ev.linhas[${i}].nome=this.value">
         <select class="ev-tipo" aria-label="Tipo e categoria do item" onchange="evTipoCat(${i}, this.value)">${evTipoOpcoes(l)}</select>`
      : `${escapar(l.nome)}${l.k==='s'?'<em class="pdv-serv-tag">Serviço</em>':''}${l.k==='p' && l.var!==undefined && prod(l.pid) ? `<span class="ev-var">${escapar(varRotulo(prod(l.pid)))}: ${varSelectHtml(prod(l.pid), 'evVar'+i, l.var, false).replace('<select ', `<select onchange="ev.linhas[${i}].var=this.value" aria-label="${escapar(varRotulo(prod(l.pid)))}" `)}</span>` : ''}`;
    const custo = !verCusto ? '' : l.k==='p'
      ? `<span class="r ev-custo-fixo" title="Custo do lote vendido (vem da compra)">${l.custoUnit ? fmtBRL(cent(l.custoUnit)) : '—'}</span>`
      : `<input type="number" step="0.01" min="0" value="${l.custoUnit ? cent(l.custoUnit) : ''}" placeholder="Custo un." aria-label="Custo por unidade" oninput="ev.linhas[${i}].custoUnit=Math.max(0,parseFloat(this.value)||0);evTotais()">`;
    return `
    <div class="ev-linha"><span class="ev-nome">${nome}${l.mid||l.aid?'':'<em class="ev-novo">novo</em>'}${l.combo?`<small>combo ${escapar(l.combo)}</small>`:''}</span>
      <input type="number" min="1" value="${l.qtd}" aria-label="Quantidade" onchange="ev.linhas[${i}].qtd=Math.max(1,parseInt(this.value)||1);this.value=ev.linhas[${i}].qtd;evTotais()">
      <input type="number" step="0.01" min="0" value="${l.unit||''}" placeholder="Preço un." aria-label="Preço por unidade" oninput="ev.linhas[${i}].unit=cent(parseFloat(this.value)||0);evTotais()">
      ${custo}
      <span class="r ev-tot" id="evTot${i}">${fmtBRL(cent(l.qtd*l.unit))}</span>
      <button type="button" class="pdv-ico pdv-x" onclick="ev.linhas.splice(${i},1);evRender()" aria-label="Tirar da venda">×</button></div>`; }).join('')
    : `<div class="pm-vazia">${ev.modo==='criar' ? 'Acrescente um item avulso ou um serviço cadastrado.' : 'A venda precisa de pelo menos um item.'}</div>`;
  evRenderPags(); evTotais(); evRenderReceb();
}
function evAddAvulso(tipo){
  ev.linhas.push({ k:'s', sid:null, tipo, cat:'', nome:'', qtd:1, unit:0, custoUnit:0 });
  evRender();
  const ins = document.querySelectorAll('#evLista .ev-nome-in'); if(ins.length) ins[ins.length-1].focus();
}
function evTotais(){
  ev.linhas.forEach((l,i)=>{ const el = document.getElementById('evTot'+i); if(el) el.textContent = l.k==='a' ? (l.valor<0?'−':'+')+fmtBRL(Math.abs(l.valor)) : fmtBRL(cent(l.qtd*l.unit)); });
  const t = evTotal(), dif = cent(t - ev.totalOrig), c = evCusto();
  const its = ev.linhas.filter(l=>l.k!=='a'), un = its.reduce((s,l)=>s+(l.qtd||0),0);   // 2.27.0: resumo itens · unidades
  const resumo = its.length ? `<div class="ev-resumo"><span>${its.length} ${its.length===1?'item':'itens'} · ${un} ${un===1?'unidade':'unidades'}</span></div>` : '';
  document.getElementById('evTotais').innerHTML = resumo + (ev.modo==='criar'
    ? `${acessoTotal() && c ? `<div><span>Custo total</span><b>${fmtBRL(c)}</b></div>` : ''}<div class="pdv-fin-total"><span>Total</span><b>${fmtBRL(t)}</b></div>`
    : `<div><span>Total antes</span><b>${fmtBRL(ev.totalOrig)}</b></div>
    ${acessoTotal() && c ? `<div><span>Custo total</span><b>${fmtBRL(c)}</b></div>` : ''}
    <div class="pdv-fin-total"><span>Novo total</span><b>${fmtBRL(t)}</b></div>
    ${dif ? `<div><span>Diferença</span><b style="color:${dif<0?'var(--vermelho)':'var(--verde)'}">${dif<0?'−':'+'}${fmtBRL(Math.abs(dif))}</b></div>` : ''}`);
  evDividirResto();
  evTrocoTela();   // 2.33.0: o total mudou
}
/* Forma de pagamento: uma forma (botões) ou duas formas (1ª com valor; a 2ª fica com o resto) */
function evRenderPags(){
  const pg = ev.pag;
  document.getElementById('evPags').hidden = pg.dividir;
  document.getElementById('evDividir').hidden = !pg.dividir;
  document.getElementById('evDividirBtn').textContent = pg.dividir ? 'Pagar com uma forma só' : 'Pagar com duas formas de pagamento';
  document.getElementById('evPags').innerHTML = PAGAMENTOS.map(p=>`
    <button type="button" class="pdv-pag${!pg.dividir && pg.forma===p.id?' ativo':''}" onclick="ev.pag.forma='${p.id}';evRenderPags();if(ev.pag.forma==='outros')document.getElementById('evOutro').focus()">
      <svg viewBox="0 0 24 24">${p.icone}</svg><span>${p.nome}</span></button>`).join('');
  if(pg.dividir){
    const op = sel=>PAGAMENTOS.map(p=>`<option value="${p.id}"${p.id===sel?' selected':''}>${p.nome}</option>`).join('');
    document.getElementById('evPag1').innerHTML = op(pg.f1);
    document.getElementById('evPag2').innerHTML = op(pg.f2);
    document.getElementById('evValor1').value = pg.v1===''||pg.v1==null ? '' : pg.v1;
  }
  const usaOutro = pg.dividir ? (pg.f1==='outros' || pg.f2==='outros') : pg.forma==='outros';
  outroCampoAtualizar('evOutroCampo', usaOutro);
  evDividirResto();
  evTrocoTela();
}
function evDividir(){ ev.pag.dividir = !ev.pag.dividir; evRenderPags(); if(ev.pag.dividir) setTimeout(()=>document.getElementById('evValor1').focus(), 50); }
function evDividirLer(){ ev.pag.f1 = val('evPag1'); ev.pag.f2 = val('evPag2'); const v = parseFloat(val('evValor1')); ev.pag.v1 = isNaN(v) ? '' : cent(v); evRenderPagsOutro(); evDividirResto(); evTrocoTela(); }
function evRenderPagsOutro(){ outroCampoAtualizar('evOutroCampo', ev.pag.dividir ? (ev.pag.f1==='outros' || ev.pag.f2==='outros') : ev.pag.forma==='outros'); }
function evDividirResto(){
  const el = document.getElementById('evValor2'); if(!el || !ev.pag.dividir) return;
  const t = evTotal(), v1 = ev.pag.v1;
  const ok = v1!=='' && v1>0 && v1<t;
  el.textContent = v1==='' ? '—' : ok ? fmtBRL(cent(t-v1)) : 'valor inválido';
  el.classList.toggle('erro', v1!=='' && !ok);
}
/* venda já recebida (fiado): mostra quando e como, com "Desfazer recebimento" para o Gerente */
/* 2.27.0: o aviso fica junto da forma de pagamento. Venda recebida: o aviso ocupa o lugar das formas (só voltam com
   "Desfazer recebimento"). Venda pendente: aviso amarelo acima das formas, que continuam aparecendo. */
function evRenderReceb(){
  const el = document.getElementById('evReceb'); if(!el) return;
  const rec = ev.modo==='editar' && recebimentoDaVenda(ev.vid);
  const pend = ev.modo==='editar' && !rec && pendenteDaVenda(ev.vid);
  el.innerHTML = rec ? `<div class="ev-receb"><span>Recebida em <b>${fmtData(rec.data)}</b>${rec.hora?' às '+escapar(rec.hora):''} · ${escapar(textoPagamentos(rec))} · ${fmtBRL(rec.valor)}</span>
      ${nivelAtual()==='gerente' ? `<button type="button" class="btn btn-claro btn-mini" onclick="desfazerRecebimento('${rec.id}')">Desfazer recebimento</button>` : ''}</div>`
    : pend ? `<div class="ev-receb pend"><span>Pendente: <b>${fmtBRL(pend)}</b> a receber. Para dar baixa, use o sino (Pagamentos pendentes).</span></div>` : '';
  const formas = !rec;
  document.getElementById('evDividirBtn').style.display = formas ? '' : 'none';
  if(!formas){ ['evPags','evDividir'].forEach(id=>document.getElementById(id).hidden = true); outroCampoAtualizar('evOutroCampo', false); trocoTela('ev', 0); }
  else evRenderPags();
}
function evBuscar(){
  const lista = buscaItens(val('evBusca')).filter(x=>ev.modo!=='criar' || x.sid);
  document.getElementById('evSugestoes').innerHTML = lista.map(x=>`
    <div class="av-sug" onmousedown="event.preventDefault();evIncluir('${x.pid||''}','${x.sid||''}')"><span>${escapar(x.nome)}<small>${escapar(x.sub)}</small></span><b>${fmtBRL(x.preco)}</b></div>`).join('')
    || (val('evBusca').trim() ? '<div class="av-sug vazio"><span>Nada encontrado.</span></div>' : '');
}
function evIncluir(pid, sid, vid){
  if(pid){
    const p = prod(pid);
    if(temVariacoes(p) && vid===undefined){ varEscolher(pid, v=>evIncluir(pid, '', v)); return; }   // 2.38.0
    ev.linhas.push({ k:'p', pid, nome:p.nome, qtd:1, unit:cent(p.preco||0), qtdOrig:0, cheio:p.preco||0, custoUnit:custoMedioDe(p)||0, ...(temVariacoes(p) ? { var:vid||'' } : {}) });
  }
  else { const sv = servicoDe(sid); ev.linhas.push({ k:'s', sid, tipo:'servico', nome:sv.nome, qtd:1, unit:cent(sv.valor||0), custoUnit:sv.custo||0, cheio:sv.valor||0 }); }
  document.getElementById('evBusca').value = ''; document.getElementById('evSugestoes').innerHTML = '';
  evRender();
}
/* preço diferente do preço de referência (cadastro) vira desconto ou acréscimo registrado (aparece nas Métricas) */
function evDescAcr(o, cheio, unit, qtd){
  delete o.precoCheio; delete o.desconto; delete o.acrescimo;
  if(!(cheio>0)) return;
  if(cheio > unit + 0.004){ o.precoCheio = cheio; o.desconto = cent((cheio - unit)*qtd); }
  else if(unit > cheio + 0.004){ o.precoCheio = cheio; o.acrescimo = cent((unit - cheio)*qtd); }
}
function evSalvar(){
  if(!ev || !ev.autorizado) return;
  const criar = ev.modo==='criar';
  ev.linhas.forEach(l=>{ if(l.k==='s' && !l.sid) l.nome = (l.nome||'').trim(); });
  if(!ev.linhas.some(l=>l.k!=='a')){ toast(criar ? 'Acrescente pelo menos um item.' : 'A venda precisa de pelo menos um produto ou serviço.'); return; }
  if(ev.linhas.some(l=>l.k==='s' && !l.sid && !l.nome)){ toast('Escreva a descrição de cada item avulso.'); return; }
  if(ev.linhas.some(l=>l.k!=='a' && !(l.unit>0))){ toast('Informe o preço de todos os itens.'); return; }
  const porProd = {};
  ev.linhas.filter(l=>l.k==='p').forEach(l=>{ porProd[l.pid] = (porProd[l.pid]||0) + l.qtd; });
  const { prods } = vendaPartes(ev.vid);
  const antes = {}; prods.forEach(({p,m})=>{ antes[p.id] = (antes[p.id]||0) + m.qtd; });
  for(const pid of Object.keys(porProd)){
    const p = prod(pid), extra = porProd[pid] - (antes[pid]||0);
    if(p && extra > estoqueDe(p)){ toast(`Sem estoque suficiente de ${p.nome}: só há ${estoqueDe(p)} un.`); return; }
  }
  { // 2.38.0: por variação
    const porVar = {}, antesV = {}, k = (pid, v)=>pid+'|'+(v||'');
    ev.linhas.filter(l=>l.k==='p' && l.var!==undefined).forEach(l=>{ porVar[k(l.pid, l.var)] = (porVar[k(l.pid, l.var)]||0) + l.qtd; });
    prods.forEach(({p,m})=>{ antesV[k(p.id, varChave(p, m))] = (antesV[k(p.id, varChave(p, m))]||0) + m.qtd; });
    for(const key of Object.keys(porVar)){
      const [pid, v] = key.split('|'), p = prod(pid), extra = porVar[key] - (antesV[key]||0);
      if(p && extra>0 && extra > estoqueVar(p, v)){ toast(`Sem estoque suficiente de ${nomeVar(p, v) || p.nome+' · Não definido'}: só há ${estoqueVar(p, v)} un.`); return; }
    }
  }
  // forma de pagamento
  const total = evTotal(), P = ev.pag;
  let pg;
  if(P.dividir){
    if(P.f1===P.f2){ toast('Escolha duas formas de pagamento diferentes.'); return; }
    if(!(P.v1>0 && P.v1<total)){ toast(`Informe quanto foi pago em ${nomePagamento(P.f1)} (entre R$ 0,01 e ${fmtBRL(cent(total-0.01))}).`); document.getElementById('evValor1').focus(); return; }
    pg = { pagamento:'varios', pagamentos:[{ id:P.f1, valor:P.v1 }, { id:P.f2, valor:cent(total-P.v1) }] };
  } else if(P.forma && P.forma!=='varios'){ pg = { pagamento:P.forma }; }
  else { toast('Escolha a forma de pagamento.'); return; }
  const usaOutro = pg.pagamento==='outros' || (pg.pagamentos||[]).some(x=>x.id==='outros');
  const outroTxt = val('evOutro').trim().slice(0,40);
  if(usaOutro && !outroTxt){ toast('Escreva qual foi a forma de pagamento.'); document.getElementById('evOutro').focus(); return; }
  const jaRecebida = !criar && recebimentoDaVenda(ev.vid);   // 2.33.0: venda de fiado já recebida: o troco fica como está
  const tr = jaRecebida ? null : trocoLer('ev', especieDe(pg, total));
  if(!jaRecebida && tr===null) return;
  const novaData = val('evData') || ev.data, novaHora = val('evHora') || ev.hora || '';
  if(novaData > hoje()){ toast('A data não pode ser no futuro.'); return; }
  const base = { data:novaData, ...(novaHora ? { hora:novaHora } : {}), vendaId:ev.vid };
  const aplica = o=>{ o.data = novaData; if(novaHora) o.hora = novaHora; else delete o.hora;
    o.pagamento = pg.pagamento; if(pg.pagamentos) o.pagamentos = pg.pagamentos.map(x=>({...x})); else delete o.pagamentos;
    if(usaOutro) o.pagamentoOutro = outroTxt; else delete o.pagamentoOutro;
    if(tr){ if(tr.recebidoEspecie){ o.recebidoEspecie = tr.recebidoEspecie; o.trocoEspecie = tr.trocoEspecie; } else { delete o.recebidoEspecie; delete o.trocoEspecie; } } };
  const antesEst = estoquesAntes(Object.keys(porProd));
  // produtos do estoque
  const ficam = new Set(ev.linhas.filter(l=>l.mid).map(l=>l.mid));
  prods.forEach(({p,m})=>{ if(!ficam.has(m.id)) p.movimentacoes = p.movimentacoes.filter(x=>x.id!==m.id); });
  ev.linhas.filter(l=>l.k==='p').forEach(l=>{
    const p = prod(l.pid); if(!p) return;
    let m = l.mid && p.movimentacoes.find(x=>x.id===l.mid);
    if(!m){ m = { id:uid(), tipo:'saida', qtd:l.qtd, motivo:'Venda', ...base }; p.movimentacoes.push(m); }
    const mudouPreco = Math.abs(l.unit - (l.unitOrig ?? -1)) > 0.004;
    if(mudouPreco){ delete m.promocaoId; delete m.promocaoTitulo; delete m.descPromo; evDescAcr(m, l.cheio, l.unit, l.qtd); }
    else if(l.qtdOrig && l.qtd!==l.qtdOrig){   // só a quantidade mudou: desconto/acréscimo acompanham
      if(m.descPromo) m.descPromo = cent(m.descPromo/l.qtdOrig*l.qtd);
      if(m.desconto) m.desconto = cent(m.desconto/l.qtdOrig*l.qtd);
      if(m.acrescimo) m.acrescimo = cent(m.acrescimo/l.qtdOrig*l.qtd);
    }
    m.qtd = l.qtd; m.precoVenda = l.unit;
    if(l.var!==undefined) varAtribuir(m, l.var);   // 2.38.0
    aplica(m);
  });
  // serviços, itens avulsos e ajustes do combo
  const ficamA = new Set(ev.linhas.filter(l=>l.aid).map(l=>l.aid));
  estado.avulsas = (estado.avulsas||[]).filter(a=>a.vendaId!==ev.vid || ficamA.has(a.id));
  ev.linhas.filter(l=>l.k!=='p').forEach(l=>{
    let a = l.aid && estado.avulsas.find(x=>x.id===l.aid);
    if(!a){ a = { id:uid(), ...base, descricao:l.nome, tipo:l.k==='a' ? 'combo' : l.tipo, ...(l.sid ? { servicoId:l.sid } : {}) }; estado.avulsas.push(a); }
    if(l.k==='a'){ a.valor = l.valor; a.qtd = 1; }
    else {
      if(!l.sid){ a.descricao = l.nome.slice(0,80); a.tipo = l.tipo; if(l.tipo==='produto' && l.cat) a.categoria = l.cat; else delete a.categoria; }
      const unitAntes = a.qtd ? cent((a.valor||0)/(a.qtd||1)) : null;
      a.qtd = l.qtd; a.valor = cent(l.qtd*l.unit);
      if(l.custoUnit>0) a.custo = cent(l.custoUnit*l.qtd); else delete a.custo;
      if(l.sid && (unitAntes===null || Math.abs(unitAntes - l.unit) > 0.004)) evDescAcr(a, l.cheio, l.unit, l.qtd);
    }
    aplica(a);
  });
  aplicarObs({ vendaId:ev.vid }, val('evObs'));
  if(criar){
    const nomes = ev.linhas.map(l=>l.nome), un = ev.linhas.reduce((s,l)=>s+(l.qtd||0),0);
    registrarLog('venda', 'Movimentação avulsa', `${nomes.join(', ')} · ${textoPagamentos({ ...pg, pagamentoOutro:outroTxt })}${trocoSufixo(tr)}`, total, ev.vid);
    notificarVenda({ total, unidades:un, produtos:ev.linhas.length, ...pg, ...(tr||{}), nomes, titulo:'Movimentação avulsa', data:novaData, vendaId:ev.vid });
  } else registrarLog('edicao', 'Venda editada', logLista(ev.linhas.map(l=>(l.qtd>1 ? l.qtd+'× ' : '')+(l.k==='p' && l.var ? nomeVar(prod(l.pid)||{ nome:l.nome }, l.var) : l.nome)), ` · venda de ${fmtData(ev.data)}${ev.hora?' '+ev.hora:''}${novaData!==ev.data || novaHora!==(ev.hora||'') ? ` → ${fmtData(novaData)}${novaHora?' '+novaHora:''}` : ''} · total ${brl(ev.totalOrig)} → ${brl(total)}`), total, ev.vid);
  // recebimento de fiado: se a venda deixou de ser "A receber", o recebimento perde o sentido
  if(!criar && !(pg.pagamento==='areceber' || (pg.pagamentos||[]).some(x=>x.id==='areceber')))
    estado.recebimentos = (estado.recebimentos||[]).filter(r=>r.vendaId!==ev.vid);
  salvar(); render(); renderViewAtual(); atualizarAlertas(); fechar('modalEditarVenda');
  avisarEstoqueBaixo(antesEst);
  toast(criar ? 'Movimentação avulsa registrada.' : 'Venda atualizada.');
}
/* Excluir a venda inteira (todos os itens, ajustes e o recebimento, se houver). O estoque volta sozinho. */
function evExcluir(){
  if(!ev || ev.modo!=='editar') return;
  const vid = ev.vid, total = ev.totalOrig;
  pedirConfirmacao(`Excluir esta venda de ${fmtData(ev.data)}${ev.hora?' às '+ev.hora:''} (${brl(total)})? Os produtos voltam ao estoque e a venda sai do Histórico e das Métricas. Não dá para desfazer.`, ()=>{
    vendaApagar(vid);
    registrarLog('exclusao', 'Venda excluída', `Venda de ${fmtData(ev.data)}${ev.hora?' '+ev.hora:''}`, total, vid);
    salvar(); render(); renderViewAtual(); atualizarAlertas(); fechar('modalEditarVenda');
    toast('Venda excluída.');
  }, 'Excluir venda', 'Excluir venda', 'Voltar');
}
function vendaApagar(vid){
  estado.produtos.forEach(p=>{ if(p.movimentacoes.some(m=>m.vendaId===vid)) p.movimentacoes = p.movimentacoes.filter(m=>m.vendaId!==vid); });
  estado.avulsas = (estado.avulsas||[]).filter(a=>a.vendaId!==vid);
  estado.recebimentos = (estado.recebimentos||[]).filter(r=>r.vendaId!==vid);
}
/* Troca: não se edita pela metade. "Desfazer troca" apaga o bloco inteiro (devolução, avaria e compra nova). */
function desfazerTrocaPedir(vid){
  if(nivelAtual()==='consulta') return;
  const { prods } = vendaPartes(vid);
  const devs = []; estado.produtos.forEach(p=>p.movimentacoes.forEach(m=>{ if(m.vendaId===vid && m.devolucao) devs.push({ p, m }); }));
  const m0 = (devs[0]||prods[0]||{}).m; if(!m0) return;
  const credito = cent(devs.reduce((s,x)=>s+(x.m.valorCredito||0),0));
  const novos = prods.filter(x=>x.m.motivo==='Venda').map(x=>x.p.nome);
  const fazer = ()=>pedirConfirmacao(`Desfazer a troca de ${fmtData(m0.data)}${m0.hora?' às '+m0.hora:''}? Sai tudo: a devolução de ${devs.map(x=>x.p.nome).join(', ')} (crédito de ${brl(credito)})${novos.length ? ` e a compra nova (${novos.join(', ')})` : ''}. O estoque volta a ser o de antes da troca. Depois, refaça a troca certa pelo ⊕ do Estoque.`, ()=>{
    vendaApagar(vid);
    registrarLog('exclusao', 'Troca desfeita', `Troca de ${fmtData(m0.data)}${m0.hora?' '+m0.hora:''} · crédito ${brl(credito)}`, credito, vid);
    salvar(); render(); renderViewAtual(); atualizarAlertas();
    toast('Troca desfeita.');
  }, 'Desfazer troca', 'Desfazer troca', 'Voltar');
  if(nivelAtual()==='gerente') fazer();
  else pedirSenha(fazer, 'Desfazer uma troca. Digite a senha do gerente.', 'gerente');
}

/* =========================================================
   PROMOÇÕES (Configurações) — 2.4.0
   estado.promocoes = [{ id, titulo, alcance:'loja'|'categorias', categorias:[...], tipo:'pct'|'valor', valor,
                         inicio:'AAAA-MM-DD'|'', fim:'AAAA-MM-DD'|'', ativa }]
   - Vale quando está ligada e a data de hoje está dentro do período (início/fim opcionais).
   - No PDV entra sozinha ao ler o produto. Se duas valem para o mesmo produto, vale a de MAIOR desconto
     (não somam). Desconto manual por cima pede dupla confirmação (modal de desconto).
   - Ligar uma promoção (ou salvar uma promoção ligada) pede a senha do gerente.
   ========================================================= */
function promoVigente(pr, dia){
  dia = dia || hoje();
  return !!pr.ativa && (!pr.inicio || pr.inicio<=dia) && (!pr.fim || pr.fim>=dia);
}
function promoSituacao(pr){
  const d = hoje();
  if(!pr.ativa) return { cls:'off', txt:'Desligada' };
  if(pr.inicio && pr.inicio>d) return { cls:'agendada', txt:`Começa em ${fmtData(pr.inicio)}` };
  if(pr.fim && pr.fim<d) return { cls:'encerrada', txt:`Encerrada em ${fmtData(pr.fim)}` };
  return { cls:'vigente', txt: pr.fim ? `Valendo até ${fmtData(pr.fim)}` : 'Valendo' };
}
function promoValeParaProduto(pr, p){ return pr.alcance==='loja' || (pr.categorias||[]).includes(p.categoria); }
/* Promoção que vale agora para o produto (a de maior desconto) → { promo, descUnit } ou null */
function promoDoProduto(p, dia){
  if(!p || p.servico || !(p.preco>0)) return null;   // promoções valem só para produtos do estoque
  let melhor = null;
  (estado.promocoes||[]).forEach(pr=>{
    if(!promoVigente(pr, dia) || !promoValeParaProduto(pr, p)) return;
    const d = cent(Math.min(p.preco, pr.tipo==='pct' ? p.preco*pr.valor/100 : pr.valor));
    if(d>0 && (!melhor || d>melhor.descUnit)) melhor = { promo:pr, descUnit:d };
  });
  return melhor;
}
function periodoPromo(pr){
  if(pr.inicio && pr.fim) return `${fmtData(pr.inicio)} a ${fmtData(pr.fim)}`;
  if(pr.inicio) return `a partir de ${fmtData(pr.inicio)}, sem data de fim`;
  if(pr.fim) return `até ${fmtData(pr.fim)}`;
  return 'sem período definido';
}
function promosVigentes(){ return (estado.promocoes||[]).filter(pr=>promoVigente(pr)); }
function rotuloPromoCurto(pr){ return pr.tipo==='pct' ? `−${String(pr.valor).replace('.',',')}%` : `−${fmtBRL(pr.valor)}`; }
function rotuloPromoAlcance(pr){
  if(pr.alcance==='loja') return 'Loja toda';
  const c = pr.categorias||[];
  return c.length ? c.join(', ') : 'Nenhuma categoria';
}
/* Frase para o cliente: "10% de desconto em Celulares" */
function frasePromo(pr){
  const quanto = pr.tipo==='pct' ? `${String(pr.valor).replace('.',',')}% de desconto` : `${fmtBRL(pr.valor)} de desconto por unidade`;
  return pr.alcance==='loja' ? `${quanto} na loja toda` : `${quanto} em ${rotuloPromoAlcance(pr)}`;
}

/* ----- Configurações: lista ----- */
function renderPromocoes(){
  const el = document.getElementById('cfgPromoLista'); if(!el) return;
  const lista = [...(estado.promocoes||[])].sort((a,b)=>(promoVigente(b)-promoVigente(a)) || (b.inicio||'').localeCompare(a.inicio||''));
  el.innerHTML = lista.length ? lista.map(pr=>{ const st = promoSituacao(pr); return `
    <li class="pm-item">
      <label class="sbx-chave pm-chave" title="${pr.ativa?'Desligar':'Ligar (pede a senha do gerente)'}"><input type="checkbox" ${pr.ativa?'checked':''} onchange="promoAlternar('${pr.id}', this.checked, this)"><i></i></label>
      <div class="pm-info"><b>${escapar(pr.titulo)}</b>
        <small>${escapar(frasePromo(pr))} · ${periodoPromo(pr)}</small>
        <span class="pm-st ${st.cls}">${st.txt}</span></div>
      <div class="pm-botoes">
        <button class="btn btn-claro btn-mini" onclick="promoDesempenho('${pr.id}')" title="Vendas e descontos desta promoção">Desempenho</button>
        <button class="btn btn-claro btn-mini" onclick="abrirPromocao('${pr.id}')">Editar</button>
      </div>
    </li>`; }).join('') : '<li class="pm-vazia">Nenhuma promoção cadastrada.</li>';
}
function promoAlternar(id, ligar, chk){
  const pr = (estado.promocoes||[]).find(x=>x.id===id); if(!pr) return;
  if(!ligar){ pr.ativa = false; registrarLog('ajuste', 'Promoção desligada', pr.titulo); salvar(); renderPromocoes(); renderViewAtual(); toast(`Promoção “${pr.titulo}” desligada.`); return; }
  chk.checked = false;   // só liga depois da senha
  pedirSenha(()=>{ pr.ativa = true; registrarLog('ajuste', 'Promoção ligada', `${pr.titulo} · ${frasePromo(pr)}`); salvar(); renderPromocoes(); toast(`Promoção “${pr.titulo}” ligada.`); },
    `Ligar a promoção “${pr.titulo}” (${frasePromo(pr)}). Digite ${nomeSenha(nivelDaSenha())}.`, nivelDaSenha());
}

/* ----- Desempenho de uma promoção: tudo o que foi vendido com ela (desde o início) ----- */
function promoDesempenho(id){
  const pr = (estado.promocoes||[]).find(x=>x.id===id); if(!pr) return;
  const vendas = vendasDe('', '').filter(v=>v.m.promocaoId===id);
  const st = promoSituacao(pr);
  const topo = `<p class="dica" style="margin:0 0 12px">${escapar(frasePromo(pr))} · ${periodoPromo(pr)} · <b>${st.txt}</b></p>`;
  if(!vendas.length){ abrirInfo(pr.titulo, topo + '<div class="ds-vazio" style="padding:20px 6px">Nenhuma venda com esta promoção ainda.</div>'); return; }
  const fat = soma(vendas,'receita'), desc = vendas.reduce((t,v)=>t+(v.m.descPromo||0),0), qtd = soma(vendas,'qtd');
  const nVendas = new Set(vendas.filter(contaVenda).map(v=>v.m.vendaId || v.m.id)).size;   // devolução não conta como venda
  const dias = [...new Set(vendas.map(v=>v.data))].sort();
  const g = {};
  vendas.forEach(v=>{ const k = v.p.id; g[k] = g[k] || { p:v.p, qtd:0, fat:0, lucro:0 }; g[k].qtd += v.qtd; g[k].fat += v.receita; g[k].lucro += v.lucro; });
  const top = Object.values(g).sort((a,b)=>b.qtd-a.qtd || b.fat-a.fat).slice(0,5);
  abrirInfo(pr.titulo, topo + `
    <div class="ds-tiles pm-tiles">
      <div class="ds-tile"><span>Vendido com a promoção</span><b>${fmtBRL(fat)}</b><small>${qtd} un.</small></div>
      <div class="ds-tile"><span>Desconto dado</span><b>${fmtBRL(desc)}</b><small>pela promoção</small></div>
      <div class="ds-tile"><span>Vendas</span><b>${nVendas}</b><small>em ${dias.length} dia(s)</small></div>
      <div class="ds-tile"><span>Primeira e última</span><b class="pm-datas">${fmtData(dias[0])}${dias.length>1?` a ${fmtData(dias.at(-1))}`:''}</b><small>datas com venda</small></div>
    </div>
    <h4 class="ds-sub">Produtos mais vendidos na promoção</h4>
    ${dsListaProdutosHtml(top, 'qtd', top[0].qtd)}`);
}

/* ----- Modal: nova / editar ----- */
let pmEditando = null, pmTipo = 'pct', pmAlcance = 'loja';
function abrirPromocao(id){
  const pr = id ? (estado.promocoes||[]).find(x=>x.id===id) : null;
  pmEditando = pr ? pr.id : null;
  document.getElementById('pmTituloModal').textContent = pr ? 'Editar promoção' : 'Nova promoção';
  document.getElementById('pmTitulo').value = pr ? pr.titulo : '';
  document.getElementById('pmValor').value = pr ? pr.valor : '';
  document.getElementById('pmInicio').value = pr ? (pr.inicio||'') : hoje();
  document.getElementById('pmFim').value = pr ? (pr.fim||'') : '';
  document.getElementById('pmAtiva').checked = pr ? !!pr.ativa : true;
  document.getElementById('pmExcluir').style.display = pr ? '' : 'none';
  const sel = pr ? (pr.categorias||[]) : [];
  document.getElementById('pmCategorias').innerHTML = estado.categorias.map(c=>`
    <label class="pm-cat"><input type="checkbox" value="${escapar(c)}" ${sel.includes(c)?'checked':''}> ${escapar(c)}</label>`).join('');
  promoTipo(pr ? pr.tipo : 'pct'); promoAlcance(pr ? pr.alcance : 'loja');
  abrir('modalPromocao');
  setTimeout(()=>document.getElementById('pmTitulo').focus(), 80);
}
function promoTipo(t){
  pmTipo = t;
  definirMascara(document.getElementById('pmValor'), t==='pct' ? 'pct' : 'moeda');
  document.getElementById('pmTipoPct').classList.toggle('ativo', t==='pct');
  document.getElementById('pmTipoValor').classList.toggle('ativo', t==='valor');
  document.getElementById('pmValorRot').textContent = t==='pct' ? 'Desconto (%)' : 'Desconto por unidade (R$)';
}
function promoAlcance(a){
  pmAlcance = a;
  document.getElementById('pmAlcLoja').classList.toggle('ativo', a==='loja');
  document.getElementById('pmAlcCat').classList.toggle('ativo', a==='categorias');
  document.getElementById('pmCategoriasBloco').style.display = a==='categorias' ? '' : 'none';
}
function salvarPromocao(){
  const titulo = val('pmTitulo').trim(), valor = parseFloat(val('pmValor'));
  const inicio = val('pmInicio'), fim = val('pmFim'), ativa = document.getElementById('pmAtiva').checked;
  const categorias = [...document.querySelectorAll('#pmCategorias input:checked')].map(i=>i.value);
  if(!titulo){ toast('Dê um título à promoção (ex: Black Friday 2026).'); document.getElementById('pmTitulo').focus(); return; }
  if(isNaN(valor) || valor<=0){ toast('Informe o desconto.'); document.getElementById('pmValor').focus(); return; }
  if(pmTipo==='pct' && valor>=100){ toast('O desconto em % precisa ser menor que 100.'); return; }
  if(pmAlcance==='categorias' && !categorias.length){ toast('Escolha ao menos uma categoria.'); return; }
  if(inicio && fim && fim<inicio){ toast('A data de fim é antes da de início.'); return; }
  const dados = { titulo:titulo.slice(0,60), alcance:pmAlcance, categorias: pmAlcance==='categorias' ? categorias : [], tipo:pmTipo,
                  valor:Math.round(valor*100)/100, inicio, fim, ativa };
  const gravar = ()=>{
    estado.promocoes = estado.promocoes || [];
    if(pmEditando){ const pr = estado.promocoes.find(x=>x.id===pmEditando); if(pr) Object.assign(pr, dados); }
    else estado.promocoes.push({ id:uid(), ...dados });
    registrarLog('ajuste', pmEditando ? 'Promoção editada' : 'Promoção criada', `${dados.titulo} · ${frasePromo(dados)}${dados.ativa?' · ligada':' · desligada'}`);
    salvar(); fechar('modalPromocao'); renderPromocoes(); renderViewAtual();
    toast(pmEditando ? 'Promoção atualizada.' : 'Promoção criada.');
  };
  // promoção ligada: exige a senha do gerente
  if(ativa) pedirSenha(gravar, `Salvar a promoção ligada “${dados.titulo}” (${frasePromo(dados)}). Digite ${nomeSenha(nivelDaSenha())}.`, nivelDaSenha());
  else gravar();
}
function excluirPromocao(){
  const pr = (estado.promocoes||[]).find(x=>x.id===pmEditando); if(!pr) return;
  pedirConfirmacao(`Excluir a promoção “${pr.titulo}”? As vendas já feitas com ela continuam nas Métricas.`, ()=>{
    estado.promocoes = estado.promocoes.filter(x=>x.id!==pr.id);
    registrarLog('exclusao', 'Promoção excluída', pr.titulo);
    salvar(); fechar('modalPromocao'); renderPromocoes(); renderViewAtual(); toast('Promoção excluída.');
  }, 'Excluir promoção');
}

/* =========================================================
   INVENTÁRIO (Configurações) — 2.11.0 / 2.13.0
   estado.inventario = [{ id, nome, qtd, preco, custo?, pid? }]. Lista rápida do que já está na loja no
   primeiro dia (onboarding). O Estoque sugere cadastrar cada item como produto, com a entrada de
   "Inventário" (qtd + custo, o custo é informado no cadastro). Ao terminar, "Fechar inventário"
   trava a lista (estado.config.inventarioFechado = data): ela vira só consulta.
   A opção "Produto do inventário" no cadastro de produto novo continua existindo.
   ========================================================= */
let invRascunho = [], inventarioPendente = null;
function inventarioFechado(){ return !!(estado.config && estado.config.inventarioFechado); }
function inventarioPendentes(){ return (estado.inventario||[]).filter(x=>!x.pid || !prod(x.pid)); }
function inventarioResumo(){
  const el = document.getElementById('cfgInventarioResumo'); if(!el) return;
  const inv = estado.inventario||[], pend = inventarioPendentes();
  const btn = document.getElementById('cfgInventarioBtn');
  if(btn) btn.textContent = inventarioFechado() ? 'Ver inventário' : 'Abrir inventário';
  el.innerHTML = inventarioFechado()
    ? `Inventário fechado em <b>${fmtData(estado.config.inventarioFechado)}</b> · ${inv.length} item(ns) · ${inv.length-pend.length} cadastrado(s) no Estoque. Agora o estoque é gerenciado pelo PDV e pelo módulo Estoque.`
    : !inv.length ? 'Nenhum item no inventário ainda.'
    : `<b>${pend.length + inventarioCadastrados().length}</b> item(ns) · <b>${inventarioCadastrados().length}</b> já cadastrado(s) no Estoque · <b>${pend.length}</b> para cadastrar`;
}
function abrirInventario(){
  invRascunho = (estado.inventario||[]).map(x=>({ ...x }));
  if(!invRascunho.length && !inventarioFechado()) invRascunho.push({ id:uid(), nome:'', qtd:'', preco:'' });
  renderInventario(); abrir('modalInventario');
}
function fecharInventario(){ fecharModal('modalInventario'); }
function inventarioLerTela(){
  document.querySelectorAll('#invLinhas .inv-linha[data-id], #invFeitos .inv-linha[data-id]').forEach(el=>{
    const it = invRascunho.find(x=>x.id===el.dataset.id); if(!it || (it.pid && prod(it.pid))) return;
    const v = c=>el.querySelector(c).value;
    it.nome = v('.inv-nome').trim(); it.qtd = v('.inv-qtd'); it.preco = v('.inv-preco');
  });
}
function renderInventario(){
  const fechado = inventarioFechado();
  const feito = it=>it.pid && prod(it.pid);
  const abertos = invRascunho.filter(it=>!feito(it));
  const feitos = inventarioCadastrados();
  const linha = (it, travada)=>`<div class="inv-linha${travada?' travada':''}" data-id="${it.id}">
      <input class="inv-nome" type="text" maxlength="80" placeholder="Nome do produto" value="${escapar(it.nome||'')}" ${travada?'disabled':''}>
      <input class="inv-qtd" type="number" min="0" step="1" inputmode="numeric" placeholder="Qtd" title="Quantidade" value="${it.qtd??''}" ${travada?'disabled':''} oninput="inventarioTotais()">
      <input class="inv-preco" type="number" min="0" step="0.01" placeholder="Preço" title="Preço de venda (R$)" value="${it.preco??''}" ${travada?'disabled':''}>
      ${travada ? '<span></span>' : `<button type="button" class="inv-x" onclick="inventarioRemover('${it.id}')" title="Remover da lista" aria-label="Remover da lista">×</button>`}
    </div>`;
  // ainda não cadastrados primeiro; os já cadastrados no Estoque descem para um grupo no fim
  document.getElementById('invLinhas').innerHTML = abertos.map(it=>linha(it, fechado)).join('');
  // 2.24.0: este grupo vem do Estoque (nome, marca e preço atuais; quantidade = entradas de inventário), não da lista salva
  const linhaFeita = f=>`<div class="inv-linha travada inv-feita" ${acessoTotal()?`onclick="abrirMov('${f.p.id}')" title="Abrir o Painel do Produto"`:''}>
      <div class="inv-cel inv-nome-cel">${escapar(f.p.nome)}${(f.p.marca||f.p.codigo)?`<small>${escapar([f.p.marca,f.p.codigo].filter(Boolean).join(' · '))}</small>`:''}</div>
      <div class="inv-cel inv-qtd-cel" title="Quantidade de inventário">${f.qtd}</div>
      <div class="inv-cel inv-preco-cel" title="Preço de venda atual">${f.p.preco ? fmtBRL(f.p.preco) : '—'}</div>
      <span class="inv-abrir" aria-hidden="true">${acessoTotal()?'›':''}</span>
    </div>`;
  document.getElementById('invFeitos').innerHTML = feitos.length
    ? `<div class="inv-grupo">Já cadastrados no Estoque (${feitos.length})</div>` + feitos.map(linhaFeita).join('') : '';
  document.getElementById('invNovo').hidden = fechado;
  document.getElementById('invSalvar').hidden = fechado;
  document.getElementById('invFechar').hidden = fechado || !(estado.inventario||[]).length;
  document.getElementById('invAvisoFechado').hidden = !fechado;
  document.getElementById('invDica').hidden = fechado;
  inventarioTotais();
}
function inventarioTotais(){
  inventarioLerTela();
  const abertos = invRascunho.filter(x=>!(x.pid && prod(x.pid))), feitos = inventarioCadastrados();
  const un = abertos.reduce((t,x)=>t+(parseInt(x.qtd)||0),0) + feitos.reduce((t,f)=>t+f.qtd,0);
  document.getElementById('invTotal').textContent = `${abertos.filter(x=>x.nome).length + feitos.length} item(ns) · ${un} un.`;
}
/* Produtos do Estoque que fazem parte do inventário: os cadastrados a partir da lista (pid)
   e todos os que têm entrada de inventário, mesmo registrada fora da lista. Um por produto. */
function inventarioCadastrados(){
  const ids = new Set();
  (estado.inventario||[]).concat(invRascunho||[]).forEach(x=>{ if(x.pid && prod(x.pid)) ids.add(x.pid); });
  estado.produtos.forEach(p=>{ if((p.movimentacoes||[]).some(m=>m.tipo==='entrada' && m.inicial)) ids.add(p.id); });
  return [...ids].map(id=>{
    const p = prod(id);
    return { p, qtd:(p.movimentacoes||[]).filter(m=>m.tipo==='entrada' && m.inicial).reduce((t,m)=>t+(m.qtd||0),0) };
  }).sort((a,b)=>a.p.nome.localeCompare(b.p.nome,'pt-BR'));
}
function inventarioNovaLinha(){
  inventarioLerTela();
  invRascunho.push({ id:uid(), nome:'', qtd:'', preco:'' });
  renderInventario();
  const ls = document.querySelectorAll('#invLinhas .inv-linha:not(.travada) .inv-nome'); if(ls.length) ls[ls.length-1].focus();
}
function inventarioRemover(id){ inventarioLerTela(); invRascunho = invRascunho.filter(x=>x.id!==id); renderInventario(); }
function inventarioValidar(){
  inventarioLerTela();
  const lista = [];
  for(const it of invRascunho){
    if(it.pid && prod(it.pid)){ lista.push(it); continue; }
    if(!it.nome && !it.qtd && !it.preco) continue;   // linha em branco
    if(!it.nome){ toast('Há um item sem nome.'); return null; }
    const qtd = parseInt(it.qtd), preco = parseFloat(it.preco);
    if(!(qtd>0)){ toast(`Informe a quantidade de “${it.nome}”.`); return null; }
    const novo = { id:it.id, nome:it.nome.slice(0,80), qtd };
    if(preco>0) novo.preco = cent(preco);
    if(it.custo!=null && it.custo!=='') novo.custo = it.custo;   // itens antigos que já tinham custo
    lista.push(novo);
  }
  return lista;
}
function salvarInventario(){
  if(inventarioFechado()) return;
  const lista = inventarioValidar(); if(!lista) return;
  estado.inventario = lista;
  registrarLog('ajuste', 'Inventário salvo', `${lista.length} item(ns)`);
  salvar(); fechar('modalInventario'); inventarioResumo(); inventarioAviso();
  toast('Inventário salvo.');
}
/* Fechar o inventário: fim do onboarding. A lista fica só para consulta. */
function fecharInventarioDefinitivo(){
  const lista = inventarioValidar(); if(!lista) return;
  const pend = lista.filter(x=>!x.pid || !prod(x.pid)).length;
  pedirSenha(()=>pedirConfirmacao(
    (pend ? `Ainda há ${pend} item(ns) que não foram cadastrados no Estoque. Eles ficam só na lista de consulta. ` : '')
    + 'Depois de fechado, o inventário não pode mais ser editado: o estoque passa a ser gerenciado só pelo PDV e pelo módulo Estoque. Fechar o inventário?', ()=>{
      estado.inventario = lista;
      estado.config = estado.config || {};
      estado.config.inventarioFechado = hoje();
      registrarLog('ajuste', 'Inventário fechado', `${lista.length} item(ns) · ${pend} sem cadastro no Estoque`);
      salvar(); renderInventario(); inventarioResumo(); inventarioAviso();
      toast('Inventário fechado.');
    }, 'Fechar inventário'), `Fechar o inventário. Digite ${nomeSenha(nivelDaSenha())}.`, nivelDaSenha());
}
/* Aviso no topo do Estoque enquanto houver itens do inventário para cadastrar (some quando o inventário é fechado).
   "Próximo" (2.14.2) pula para o item seguinte da lista (volta ao primeiro depois do último). */
let invAvisoIdx = 0;
function inventarioAviso(){
  const el = document.getElementById('esInventario'); if(!el) return;
  const pend = inventarioFechado() ? [] : inventarioPendentes();
  el.hidden = !pend.length;
  if(!pend.length){ invAvisoIdx = 0; return; }
  invAvisoIdx = ((invAvisoIdx % pend.length) + pend.length) % pend.length;   // item cadastrado sai da lista: fica no seguinte
  const it = pend[invAvisoIdx];
  el.innerHTML = `<span><b>Inventário:</b> ${pend.length} produto(s) para cadastrar no Estoque. Agora: <b>${escapar(it.nome)}</b> (${it.qtd} un.)${pend.length>1 ? ` · ${invAvisoIdx+1} de ${pend.length}` : ''}.</span>
    <button class="btn btn-amarelo btn-mini" onclick="inventarioCadastrar('${it.id}')">Cadastrar</button>
    ${pend.length>1 ? '<button class="btn btn-claro btn-mini" onclick="inventarioProximo()">Próximo →</button>' : ''}
    <button class="btn btn-claro btn-mini" onclick="abrirInventario()">Ver lista</button>`;
}
function inventarioProximo(){ invAvisoIdx++; inventarioAviso(); }
/* Abre o cadastro de Novo produto já preenchido com o item do inventário (nome, preço e quantidade);
   o custo por unidade é informado aqui, no cadastro */
function inventarioCadastrar(id){
  const it = (estado.inventario||[]).find(x=>x.id===id); if(!it) return;
  abrirProduto();
  inventarioPendente = it.id;
  document.getElementById('tituloProduto').textContent = 'Cadastrar item do inventário';
  document.getElementById('pNome').value = it.nome;
  if(it.preco) document.getElementById('pPreco').value = it.preco;
  document.getElementById('pTemInicial').checked = true;
  alternarEstoqueInicial();
  document.getElementById('pQtdInicial').value = it.qtd;
  document.getElementById('pCustoInicial').value = it.custo ?? '';
  setTimeout(()=>{ const c = document.getElementById(it.custo==null ? 'pCustoInicial' : 'pMarca'); c.focus(); }, 120);
  toast(it.custo==null ? 'Complete a marca, a categoria e o custo por unidade.' : 'Complete a marca e a categoria.');
}

/* =========================================================
   SERVIÇOS (Configurações) — 2.6.0
   estado.servicos = [{ id, nome, valor, custo? }]. Usados na busca da movimentação avulsa.
   ========================================================= */
/* Módulo Serviços (2.11.0): tela própria (PC: menu lateral; celular: aba do Estoque) e chave em Configurações */
function servicosAtivos(){ return !(estado.config && estado.config.servicosAtivo===false); }   // ligado por padrão
function servicosAtivar(ligar){
  estado.config = estado.config || {};
  estado.config.servicosAtivo = !!ligar;
  registrarLog('ajuste', ligar ? 'Módulo Serviços ligado' : 'Módulo Serviços desligado', '');
  salvar(); servicosTela();
  toast(ligar ? 'Módulo Serviços ligado.' : 'Módulo Serviços desligado. Os serviços cadastrados continuam guardados.');
}
function servicosTela(){
  const on = servicosAtivos();
  document.body.classList.toggle('sem-servicos', !on);
  const c = document.getElementById('cfgServicosAtivo'); if(c) c.checked = on;
  const r = document.getElementById('cfgServicosRotulo'); if(r) r.textContent = on ? 'Ligado' : 'Desligado';
  if(!on && viewAtual==='servicos') mostrarView('estoque');
}
function renderServicos(){
  const el = document.getElementById('svConteudo'); if(!el) return;
  const q = (val('svBusca')||'').toLowerCase().trim();
  const todos = estado.servicos||[];
  const lista = buscar([...todos].sort((a,b)=>a.nome.localeCompare(b.nome,'pt-BR')), q, sv=>[sv.nome, sv.codigoBarras], false);
  el.innerHTML = lista.length ? lista.map(sv=>`
    <div class="linha sv-linha" onclick="abrirServico('${sv.id}')" title="Editar">
      <div class="nome com-foto">${miniFoto(sv.foto)}<div class="nome-txt">${escapar(sv.nome)}</div></div>
      <div class="num">${fmtBRL(sv.valor)}</div>
    </div>`).join('')
    : `<div class="vazio">${todos.length ? '<h3>Nenhum serviço encontrado</h3>' : '<h3>Nenhum serviço cadastrado</h3><p>Toque no ⊕ para cadastrar o primeiro (ex.: xerox, impressão, reparo).</p>'}</div>`;
}
let svEditando = null;
function abrirServico(id){
  const sv = id ? (estado.servicos||[]).find(x=>x.id===id) : null;
  svEditando = sv ? sv.id : null;
  document.getElementById('svTituloModal').textContent = sv ? 'Editar serviço' : 'Novo serviço';
  document.getElementById('svNome').value = sv ? sv.nome : '';
  document.getElementById('svValor').value = sv ? sv.valor : '';
  document.getElementById('svCusto').value = sv && sv.custo>0 ? sv.custo : '';
  document.getElementById('svFoto').value = sv && sv.foto ? sv.foto : '';
  document.getElementById('svCodigo').value = sv && sv.codigoBarras ? fmtCodBarras(sv.codigoBarras) : '';
  document.getElementById('svExcluir').style.display = sv ? '' : 'none';
  abrir('modalServico');
  setTimeout(()=>document.getElementById('svNome').focus(), 80);
}
/* =========================================================
   CÓDIGOS DA LOJA (2.17.0): códigos de barras próprios para serviços e produtos sem código na embalagem.
   Formato: 12 números começando com "29" (faixa de uso interno das lojas no padrão GS1, não colide com
   códigos de fábrica), impressos em Code 128. O leitor "bipa" e o PDV coloca o item na venda.
   ========================================================= */
function codigoEmUso(cod, exceto){
  exceto = exceto || {};
  const p = estado.produtos.find(x=>x.codigoBarras===cod && x.id!==exceto.pid);
  if(p) return `“${p.nome}”`;
  const sv = (estado.servicos||[]).find(x=>x.codigoBarras===cod && x.id!==exceto.sid);
  if(sv) return `“${sv.nome}”`;
  return '';
}
function gerarCodigoLoja(){
  let cod;
  do { cod = '29' + Array.from(crypto.getRandomValues(new Uint8Array(10)), b=>b%10).join(''); } while(codigoEmUso(cod));
  return cod;
}
/* botão + ("Gerar código da loja") ao lado de um campo de código de barras (ícones desde a 2.20.0) */
function codigoLojaGerar(campo){
  const el = document.getElementById(campo); if(!el) return;
  if(el.value.trim()){ toast('Já tem um código. Apague o campo para gerar outro.'); return; }
  el.value = gerarCodigoLoja();
  toast('Código da loja gerado. Salve e imprima a etiqueta.');
}
/* Code 128 (conjunto C para números em pares; B para o resto) → SVG */
const C128 = ['212222','222122','222221','121223','121322','131222','122213','122312','132212','221213','221312','231212','112232','122132','122231','113222','123122','123221','223211','221132','221231','213212','223112','312131','311222','321122','321221','312212','322112','322211','212123','212321','232121','111323','131123','131321','112313','132113','132311','211313','231113','231311','112133','112331','132131','113123','113321','133121','313121','211331','231131','213113','213311','213131','311123','311321','331121','312113','312311','332111','314111','221411','431111','111224','111422','121124','121421','141122','141221','112214','112412','122114','122411','142112','142211','241211','221114','413111','241112','134111','111242','121142','121241','114212','124112','124211','411212','421112','421211','212141','214121','412121','111143','111341','131141','114113','114311','411113','411311','113141','114131','311141','411131','211412','211214','211232','2331112'];
function code128Svg(texto, altura){
  const vals = [];
  if(/^\d+$/.test(texto) && texto.length%2===0){ vals.push(105); for(let i=0;i<texto.length;i+=2) vals.push(parseInt(texto.substr(i,2),10)); }
  else { vals.push(104); for(const ch of texto) vals.push(ch.charCodeAt(0)-32); }
  let soma = vals[0]; for(let i=1;i<vals.length;i++) soma += vals[i]*i;
  vals.push(soma%103, 106);
  let x = 10, barras = '';   // 10 módulos de margem branca de cada lado
  vals.forEach(v=>{ [...C128[v]].forEach((w,i)=>{ w = +w; if(i%2===0) barras += `<rect x="${x}" y="0" width="${w}" height="${altura||50}"/>`; x += w; }); });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${x+10} ${altura||50}" preserveAspectRatio="none" shape-rendering="crispEdges">${barras}</svg>`;
}
/* Etiqueta pequena (50 × 30 mm): nome + código. Abre a janela de impressão. */
function etiquetaImprimir(campoCodigo, nome){
  const cod = lerCodBarras(campoCodigo);
  if(!cod){ toast('Gere ou digite o código antes de imprimir.'); return; }
  nome = (nome || '').trim() || 'Item';
  const w = window.open('', '_blank', 'width=420,height=360');
  if(!w){ toast('O navegador bloqueou a janela de impressão. Libere os pop-ups para este site.'); return; }
  w.document.write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Etiqueta · ${escapar(nome)}</title>
    <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;600&display=swap">
    <style>
      @page{size:50mm 30mm;margin:0}
      *{box-sizing:border-box;margin:0;padding:0}
      body{font-family:'IBM Plex Sans',Arial,sans-serif;background:#fff;color:#000}
      .et{width:50mm;height:30mm;padding:2mm 2.5mm;display:flex;flex-direction:column;align-items:center;justify-content:space-between;overflow:hidden}
      .et b{font-weight:600;font-size:10pt;line-height:1.15;text-align:center;max-height:2.3em;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
      .et svg{width:45mm;height:13mm;display:block}
      .et span{font-size:8pt;letter-spacing:1px}
      @media screen{body{background:#eee;padding:16px}.et{background:#fff;border:1px dashed #999;margin:0 auto}}
    </style></head><body>
    <div class="et"><b>${escapar(nome)}</b>${code128Svg(cod)}<span>${escapar(cod)}</span></div>
    <script>(document.fonts?document.fonts.ready:Promise.resolve()).then(()=>setTimeout(()=>window.print(),150));<\/script>
    </body></html>`);
  w.document.close();
}

function salvarServico(){
  const nome = val('svNome').trim(), valor = parseFloat(val('svValor')), custo = parseFloat(val('svCusto'));
  if(!nome){ toast('Informe o nome do serviço.'); document.getElementById('svNome').focus(); return; }
  if(isNaN(valor) || valor<=0){ toast('Informe o valor.'); document.getElementById('svValor').focus(); return; }
  if(!isNaN(custo) && custo<0){ toast('O custo não pode ser negativo.'); return; }
  estado.servicos = estado.servicos || [];
  if(estado.servicos.some(x=>x.id!==svEditando && x.nome.toLowerCase()===nome.toLowerCase())){ toast('Já existe um serviço com esse nome.'); return; }
  const dados = { nome:nome.slice(0,60), valor:Math.round(valor*100)/100 };
  if(!isNaN(custo) && custo>0) dados.custo = Math.round(custo*100)/100;
  const foto = val('svFoto').trim();
  if(foto){ if(!/^https?:\/\//i.test(foto)){ toast('A foto precisa ser um endereço que começa com https://'); return; } dados.foto = foto; }
  const cod = lerCodBarras('svCodigo');
  if(cod){ const uso = codigoEmUso(cod, { sid:svEditando }); if(uso){ toast(`Este código já é de ${uso}.`); return; } dados.codigoBarras = cod; }
  if(svEditando){ const sv = estado.servicos.find(x=>x.id===svEditando); if(sv){ Object.assign(sv, dados); if(!dados.custo) delete sv.custo; if(!dados.foto) delete sv.foto; if(!dados.codigoBarras) delete sv.codigoBarras; } }
  else estado.servicos.push({ id:uid(), ...dados });
  salvar(); fechar('modalServico'); renderServicos();
  registrarLog('cadastro', svEditando ? 'Serviço editado' : 'Serviço criado', `${dados.nome} · ${brl(dados.valor)}${dados.codigoBarras?' · código '+dados.codigoBarras:''}`);
  toast(svEditando ? 'Serviço atualizado.' : 'Serviço cadastrado.');
}
function excluirServico(){
  const sv = (estado.servicos||[]).find(x=>x.id===svEditando); if(!sv) return;
  pedirConfirmacao(`Excluir o serviço “${sv.nome}”? As movimentações avulsas já registradas não mudam.`, ()=>{
    estado.servicos = estado.servicos.filter(x=>x.id!==sv.id);
    registrarLog('exclusao', 'Serviço excluído', sv.nome);
    salvar(); fechar('modalServico'); renderServicos(); toast('Serviço excluído.');
  }, 'Excluir serviço');
}

/* =========================================================
   TELA DO CLIENTE (2º monitor) — 2.4.0
   O PDV abre cliente.html numa janela separada (o caixa arrasta para o monitor do cliente e põe em
   tela cheia). As duas janelas conversam pelo BroadcastChannel, no próprio computador: sem internet.
   A tela do cliente só desenha o que recebe: nunca vê custo, estoque ou botões.
   ========================================================= */
const canalCliente = ('BroadcastChannel' in window) ? new BroadcastChannel('china-engine-cliente') : null;
let janelaCliente = null, clienteVistoEm = 0;
function telaClienteAberta(){ return (janelaCliente && !janelaCliente.closed) || (Date.now()-clienteVistoEm < 8000); }
async function abrirTelaCliente(){
  if(!canalCliente){ toast('Este navegador não permite a tela do cliente. Use o Chrome ou o Edge.'); return; }
  if(janelaCliente && !janelaCliente.closed){ janelaCliente.focus(); return; }
  let recursos = 'popup=yes,width=1280,height=800';
  // Chrome/Edge: com permissão, já abre a janela no outro monitor
  try{
    if('getScreenDetails' in window){
      const tel = await window.getScreenDetails();
      const outra = tel.screens.find(t=>t!==tel.currentScreen);
      if(outra) recursos = `popup=yes,left=${outra.availLeft},top=${outra.availTop},width=${outra.availWidth},height=${outra.availHeight}`;
    }
  }catch(e){}
  janelaCliente = window.open('cliente/cliente.html', 'china-engine-cliente', recursos);
  if(!janelaCliente){ toast('O navegador bloqueou a janela. Permita pop-ups para este site e tente de novo.'); return; }
  setTimeout(()=>{ telaClienteEnviar(); renderPdv(); }, 800);
}
/* =========================================================
   INCORPORADO À LOJA (2.32.0) — saída de estoque para uso da própria loja.
   Cada saída "Incorporado à loja" tem uma despesa avulsa ligada em Finanças (id 'inc-'+id da movimentação,
   origem:{ pid, mid }), com o custo FIFO das unidades. A despesa segue a movimentação (data, quantidade,
   custo, exclusão): é recalculada a cada salvar(). Ela entra no Resultado do mês, mas não na Sobra de caixa
   (o dinheiro já saiu na compra, em Aquisições).
   ========================================================= */
const MOTIVO_INCORP = 'Incorporado à loja';
function ehIncorporada(d){ return !!(d && d.origem && d.origem.mid); }
function incorporadosSincronizar(){
  const movs = [];
  estado.produtos.forEach(p=>p.movimentacoes.forEach(m=>{ if(m.tipo==='saida' && m.motivo===MOTIVO_INCORP) movs.push({ p, m }); }));
  const tem = (estado.despesas||[]).some(ehIncorporada);
  if(!movs.length && !tem) return false;
  estado.despesas = estado.despesas || [];
  const custos = movs.length ? custosFIFO() : new Map(), vivos = new Set();
  let mudou = false;
  movs.forEach(({p, m})=>{
    const id = 'inc-'+m.id; vivos.add(id);
    const dados = { data:m.data, descricao:`Incorporado à loja: ${p.nome} (${m.qtd} un.)`, valor:cent(custos.get(m.id)||0), origem:{ pid:p.id, mid:m.id } };
    const d = estado.despesas.find(x=>x.id===id);
    if(!d){ estado.despesas.push({ id, ...dados }); mudou = true; }
    else if(d.data!==dados.data || d.descricao!==dados.descricao || Math.abs((d.valor||0)-dados.valor)>0.004 || !d.origem || d.origem.pid!==p.id){ Object.assign(d, dados); mudou = true; }
  });
  const antes = estado.despesas.length;
  estado.despesas = estado.despesas.filter(d=>!ehIncorporada(d) || vivos.has(d.id));
  return mudou || estado.despesas.length!==antes;
}
/* =========================================================
   FINANÇAS (2.30.0) — o dinheiro da loja: Resultado do mês, Despesas da loja, A receber, Pix recebidos,
   Metas, Fornecedores e Gestão do MEI (o antigo Financeiro, em breve).
   - Quem vê: Gerente, Administrador e Só consulta (só ver). Caixa não. Pix recebidos e Gestão do MEI: só acesso total.
   - Despesas NÃO entram no Histórico nem no lucro das Métricas: a conta com elas é o Resultado do mês, aqui.
   - estado.despesasFixas = [{ id, descricao, desde:'AAAA-MM', ate:'AAAA-MM'|null, base:{ 'AAAA-MM': valor }, ajustes:{ 'AAAA-MM': valor } }]
       base: cada chave vale daquele mês em diante (mudar o valor base não mexe nos meses anteriores);
       ajustes: o valor real de um mês (ex.: a conta de luz veio R$ 480,00 em vez de R$ 400,00).
       Objetos por mês (e não listas) para a sincronização juntar mudanças de aparelhos diferentes.
   - estado.despesas = [{ id, data:'AAAA-MM-DD', descricao, valor }] (despesas avulsas)
   ========================================================= */
DS_COR.desp = '#7a5bd0';   // Despesas (roxo; validado com o amarelo do lucro: CVD ok)
let fzMes = hoje().slice(0,7);
function mesSoma(m, n){ const [a,b] = m.split('-').map(Number); const d = new Date(a, b-1+n, 1); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0'); }
function mesNome(m, curto){ const [a,b] = m.split('-').map(Number); return curto ? MESES[b-1].slice(0,3)+'/'+String(a).slice(2) : MESES[b-1].toLowerCase()+' de '+a; }
function mesIntervalo(m){ const [a,b] = m.split('-').map(Number); return { de:m+'-01', ate:isoDe(new Date(a, b, 0)) }; }
function fzPodeEditar(){ return acessoTotal(); }
function fixaBase(f, m){
  const ks = Object.keys(f.base||{}).sort(), ate = ks.filter(k=>k<=m);
  return ate.length ? f.base[ate[ate.length-1]] : ks.length ? f.base[ks[0]] : 0;
}
function fixaValor(f, m){
  if(!f || !f.desde || m < f.desde || (f.ate && m > f.ate)) return null;
  if(f.ajustes && f.ajustes[m] != null) return f.ajustes[m];
  return fixaBase(f, m);
}
function despesasDoMes(m){
  const fixas = (estado.despesasFixas||[]).map(f=>({ f, valor:fixaValor(f, m) })).filter(x=>x.valor!=null)
    .sort((a,b)=>a.f.descricao.localeCompare(b.f.descricao,'pt-BR'));
  const avulsas = (estado.despesas||[]).filter(d=>d.data && d.data.slice(0,7)===m).sort((a,b)=>a.data<b.data ? -1 : a.data>b.data ? 1 : 0);
  const incorp = cent(soma(avulsas.filter(ehIncorporada),'valor'));
  return { fixas, avulsas, total:cent(soma(fixas,'valor') + soma(avulsas,'valor')), incorp };
}
/* Resultado de vários meses com uma conta só de vendas (vendasDe é a parte mais pesada) */
function resultadosDosMeses(meses){
  const de = mesIntervalo(meses[0]).de, ate = mesIntervalo(meses[meses.length-1]).ate;
  const vs = vendasDe(de, ate), aqs = aquisicoesDe(de, ate);
  return meses.map(m=>{
    const xs = vs.filter(v=>v.data.slice(0,7)===m);
    const fat = cent(soma(xs,'receita')), custo = cent(soma(xs,'custo')), bruto = cent(fat-custo);
    const dm = despesasDoMes(m), aq = cent(soma(aqs.filter(a=>a.data.slice(0,7)===m),'valor')), desp = dm.total, incorp = dm.incorp, pagas = cent(desp-incorp);
    return { m, fat, custo, bruto, desp, pagas, incorp, res:cent(bruto-desp), aq, caixa:cent(fat-aq-pagas) };   // incorporado não sai do caixa
  });
}
function fzIrPara(id){
  mostrarView('financas');
  setTimeout(()=>destacar(document.getElementById(id), true), 150);   // 2.32.0: o bloco pisca
}
function fzMesPasso(n){ fzMes = mesSoma(fzMes, n); renderFinancas(); }
function renderFinancas(){
  const rot = document.getElementById('fzMesRotulo'); if(!rot) return;
  rot.textContent = mesNome(fzMes).replace(/^./, c=>c.toUpperCase());
  fzRenderResultado(); fzRenderDespesas(); fzRenderReceber();
  renderMetas(); renderFornecedores();
  if(acessoTotal()) pixCarregar();
}
const sinalBRL = (v, menos)=> (menos ? (v>0.004 ? '−' : '') : v<-0.004 ? '−' : '') + fmtBRL(Math.abs(v));
function fzRenderResultado(){
  const el = document.getElementById('fzResultado'); if(!el) return;
  const meses = Array.from({ length:6 }, (_,i)=>mesSoma(fzMes, i-5));
  const rs = resultadosDosMeses(meses), r = rs[rs.length-1];
  const cls = v=> v>0.004 ? 'pos' : v<-0.004 ? 'neg' : '';
  const linha = (rotulo, v, extra, menos, k)=>`<div class="fz-l${extra?' '+extra:''}${k?' fz-l-tip':''}"${k ? ' '+dsTileTip(explicaTip(rotulo, k)) : ''}><span>${k ? dsTileRot(rotulo) : rotulo}</span><b class="${extra && extra.includes('fz-total') ? cls(v) : ''}">${sinalBRL(v, menos)}</b></div>`;   // 2.33.0: k = explicação no mouse
  el.innerHTML = `
    <div class="cfg-cab"><h3>Resultado de ${mesNome(fzMes)}</h3>
      <small>Faturamento e custo contam igual às Métricas (fiado entra no dia em que o dinheiro entra). As despesas da loja só entram nesta conta.</small></div>
    <div class="fz-res">
      <div class="fz-conta"><h4>Lucro do mês</h4>
        ${linha('Faturamento', r.fat)}
        ${linha('Custo das mercadorias vendidas', r.custo, '', true, 'custo')}
        ${linha('Lucro bruto', r.bruto, 'fz-parcial', false, 'lucro')}
        ${linha('Despesas da loja', r.pagas, '', true)}
        ${r.incorp>0.004 ? linha('Incorporado à loja (do estoque)', r.incorp, '', true) : ''}
        ${linha('Resultado do mês', r.res, 'fz-total', false, 'resultado')}
      </div>
      <div class="fz-conta"><h4>Caixa do mês</h4>
        ${linha('Faturamento', r.fat)}
        ${linha('Aquisições (compras de mercadoria)', r.aq, '', true, 'aquisicoes')}
        ${linha('Despesas da loja', r.pagas, '', true)}
        ${linha('Sobra de caixa', r.caixa, 'fz-total', false, 'caixa')}
      </div>
    </div>
    <p class="dica fz-nota">O lucro usa o custo do que foi vendido; o caixa usa o que foi gasto comprando mercadoria no mês. Num mês de compras grandes, o caixa pode ficar negativo mesmo com lucro.</p>
    ${fzGrafico(rs)}`;
  ligarTooltips(el);
}
/* Barras dos últimos 6 meses: lucro bruto × despesas; o resultado (diferença) vai embaixo de cada mês */
function fzGrafico(rs){
  if(rs.every(r=>!r.bruto && !r.desp)) return '';
  const W = Math.max(300, Math.min(900, (document.getElementById('fzResultado')?.clientWidth||700) - 40)), H = 214;
  const m = { l:70, r:8, t:12, b:46 }, iw = W-m.l-m.r, ih = H-m.t-m.b;
  const maxV = topoEixo(Math.max(0, ...rs.map(r=>Math.max(r.bruto, r.desp))));
  const minV = Math.min(0, ...rs.map(r=>r.bruto)), minE = minV<0 ? -topoEixo(-minV) : 0;
  const y = v=> m.t + ih - (v-minE)/(maxV-minE)*ih;
  const gw = iw/rs.length, bw = Math.min(28, (gw-18)/2);
  const ticks = [minE, ...[0.5,1].map(f=>minE+(maxV-minE)*f)].filter((v,i,a)=>a.indexOf(v)===i);
  if(minE<0 && !ticks.includes(0)) ticks.push(0);
  const barra = (x, v, cor)=>{
    const y0 = y(0), y1 = y(v), h = Math.abs(y1-y0);
    if(h<0.5) return '';
    const r = Math.min(4, h, bw/2), top = Math.min(y0,y1), pos = v>=0;
    // ponta arredondada só do lado do valor; a base fica reta, encostada no zero
    const d = pos ? `M${x},${y0} V${top+r} Q${x},${top} ${x+r},${top} H${x+bw-r} Q${x+bw},${top} ${x+bw},${top+r} V${y0} Z`
                  : `M${x},${y0} V${y0+h-r} Q${x},${y0+h} ${x+r},${y0+h} H${x+bw-r} Q${x+bw},${y0+h} ${x+bw},${y0+h-r} V${y0} Z`;
    return `<path d="${d}" fill="${cor}"/>`;
  };
  const grupos = rs.map((r,i)=>{
    const cx = m.l + gw*i + gw/2, x1 = cx - bw - 1, x2 = cx + 1;
    const tip = `<b>${escapar(mesNome(r.m).replace(/^./, c=>c.toUpperCase()))}</b>
      <span><i style="background:${DS_COR.lucro}"></i>Lucro bruto <em>${sinalBRL(r.bruto)}</em></span>
      <span><i style="background:${DS_COR.desp}"></i>Despesas <em>${fmtBRL(r.desp)}</em></span>
      <span>Resultado <em>${sinalBRL(r.res)}</em></span>`;
    return `<g>${barra(x1, r.bruto, DS_COR.lucro)}${barra(x2, r.desp, DS_COR.desp)}
      <text x="${cx}" y="${H-28}" class="ds-eixo" text-anchor="middle">${mesNome(r.m, true)}</text>
      <text x="${cx}" y="${H-10}" class="ds-eixo fz-eixo-res ${r.res<-0.004?'neg':r.res>0.004?'pos':''}" text-anchor="middle">${r.res<-0.004?'−':''}${fmtCompacto(Math.abs(r.res))}</text>
      <rect x="${m.l + gw*i}" y="${m.t}" width="${gw}" height="${ih+40}" fill="transparent" data-tip="${escapar(tip)}"/></g>`;
  }).join('');
  return `<div class="fz-graf">
    <div class="ds-legenda"><span><i style="background:${DS_COR.lucro}"></i>Lucro bruto</span><span><i style="background:${DS_COR.desp}"></i>Despesas da loja</span><span class="fz-leg-res">Embaixo: resultado do mês</span></div>
    <svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Lucro bruto e despesas da loja nos últimos 6 meses">
      ${ticks.map(v=>`<line x1="${m.l}" x2="${W-m.r}" y1="${y(v)}" y2="${y(v)}" class="ds-grid${v===0?' zero':''}"/><text x="${m.l-8}" y="${y(v)+4}" class="ds-eixo" text-anchor="end">${fmtCompacto(v)}</text>`).join('')}
      ${grupos}
    </svg></div>`;
}

/* ----- A receber: a mesma lista dos Pagamentos pendentes do sino (só o Gerente dá baixa) ----- */
function fzRenderReceber(){
  const el = document.getElementById('fzReceber'); if(!el) return;
  const pend = pendenciasLista(), tot = cent(pend.reduce((s,x)=>s+x.valor, 0)), ger = nivelAtual()==='gerente';
  el.innerHTML = `<div class="cfg-cab"><h3>A receber${pend.length ? ` <span class="fz-qtd">${pend.length}</span>` : ''}</h3>
      <small>Vendas “A receber” ainda não pagas, de qualquer data${pend.length ? ` · total ${fmtBRL(tot)}` : ''}. O valor entra no faturamento no dia em que for recebido.${pend.length && !ger ? ' Só o Gerente dá baixa.' : ''}</small></div>
    ${pend.length ? `<div class="fz-receber">${pend.map(x=>pendenteItemHtml(x, ger)).join('')}</div>` : '<div class="pm-vazia">Nenhum pagamento pendente.</div>'}`;
}

/* ----- Despesas da loja ----- */
function fzRenderDespesas(){
  const el = document.getElementById('fzDespesas'); if(!el) return;
  const { fixas, avulsas, total } = despesasDoMes(fzMes), ed = fzPodeEditar();
  const encerradas = (estado.despesasFixas||[]).filter(f=>f.ate && f.ate < fzMes && f.desde <= fzMes);
  el.innerHTML = `<div class="cfg-cab"><h3>Despesas da loja · ${mesNome(fzMes)}</h3>
      <small>Contas da loja, como aluguel, energia e internet. Não entram no Histórico nem no lucro das Métricas: a conta com elas é o Resultado do mês. As fixas entram sozinhas todo mês com o valor base; se a conta do mês vier diferente, ajuste só aquele mês.</small></div>
    <div class="fz-desp-total"><span>Total do mês</span><b>${fmtBRL(total)}</b></div>
    <div class="fz-sub">Fixas</div>
    ${fixas.length ? `<ul class="pm-lista fz-desp">${fixas.map(({f, valor})=>{
      const ajust = f.ajustes && f.ajustes[fzMes]!=null, base = fixaBase(f, fzMes);
      return `<li class="pm-item">
        <div class="pm-info"><b>${escapar(f.descricao)}</b><small>${ajust ? `ajustado neste mês · valor base ${fmtBRL(base)}` : 'valor base'}${f.ate ? ` · última vez em ${mesNome(f.ate, true)}` : ''}</small></div>
        <b class="fz-valor">${fmtBRL(valor)}</b>
        ${ed ? `<span class="fz-acoes"><button class="btn btn-claro btn-mini" onclick="fzAjusteAbrir('${f.id}')">Ajustar este mês</button><button class="btn btn-claro btn-mini" onclick="fzFixaAbrir('${f.id}')">Editar</button></span>` : ''}
      </li>`; }).join('')}</ul>` : `<div class="pm-vazia">Nenhuma despesa fixa neste mês.</div>`}
    ${encerradas.length && ed ? `<details class="fz-encerradas"><summary>${encerradas.length} despesa(s) fixa(s) encerrada(s)</summary>
      <ul class="pm-lista fz-desp">${encerradas.map(f=>`<li class="pm-item"><div class="pm-info"><b>${escapar(f.descricao)}</b><small>última vez em ${mesNome(f.ate, true)}</small></div><span class="fz-acoes"><button class="btn btn-claro btn-mini" onclick="fzFixaAbrir('${f.id}')">Editar</button></span></li>`).join('')}</ul></details>` : ''}
    <div class="fz-sub">Avulsas</div>
    ${avulsas.length ? `<ul class="pm-lista fz-desp">${avulsas.map(d=>{ const inc = ehIncorporada(d); return `<li class="pm-item${inc?' fz-incorp':''}" data-desp="${d.id}">
        <div class="pm-info"><b>${escapar(d.descricao)}${inc ? ' <em class="fz-tag-inc">Incorporado</em>' : ''}</b><small>${fmtData(d.data)}${inc ? ' · custo das unidades, sai do estoque (não do caixa)' : ''}</small></div>
        <b class="fz-valor">${fmtBRL(d.valor)}</b>
        ${ed ? `<span class="fz-acoes">${inc ? `<button class="btn btn-claro btn-mini" onclick="hxAbrirNoEstoque('${d.origem.pid}','${d.origem.mid}')">Ver no estoque</button>` : `<button class="btn btn-claro btn-mini" onclick="fzAvulsaAbrir('${d.id}')">Editar</button>`}</span>` : ''}
      </li>`; }).join('')}</ul>` : `<div class="pm-vazia">Nenhuma despesa avulsa neste mês.</div>`}
    ${ed ? `<div class="cfg-acoes"><button class="btn btn-escuro" onclick="fzAvulsaAbrir()">+ Despesa avulsa</button><button class="btn btn-claro" onclick="fzFixaAbrir()">+ Despesa fixa</button></div>` : ''}`;
}
/* Uma janela só (#modalDespesa) para: despesa avulsa, despesa fixa e o ajuste de um mês */
let fzEdit = null;   // { modo:'avulsa'|'fixa'|'ajuste', id }
function fzModal(titulo, corpo){
  document.getElementById('despTitulo').textContent = titulo;
  document.getElementById('despCorpo').innerHTML = corpo;
  abrir('modalDespesa');
  setTimeout(()=>{ const i = document.querySelector('#despCorpo input:not([type=hidden])'); if(i && !('ontouchstart' in window)) i.focus(); }, 60);
}
const fzValorCampo = (id, v, rotulo)=>`<div class="campo"><label for="${id}">${rotulo}</label><input type="number" id="${id}" min="0" step="0.01" inputmode="decimal" value="${v!=null && v!=='' ? v : ''}" placeholder="0,00"></div>`;
function fzLerValor(id){ const v = cent(parseFloat(String(document.getElementById(id).value).replace(',','.'))); return v>0 ? v : 0; }
function fzAvulsaAbrir(id){
  if(!fzPodeEditar()) return;
  const d = id ? (estado.despesas||[]).find(x=>x.id===id) : null;
  if(ehIncorporada(d)){ hxAbrirNoEstoque(d.origem.pid, d.origem.mid); return; }   // segue a saída do estoque: edita-se lá
  fzEdit = { modo:'avulsa', id:d ? d.id : null };
  const dataPadrao = hoje().slice(0,7)===fzMes ? hoje() : fzMes+'-01';
  fzModal(d ? 'Editar despesa avulsa' : 'Nova despesa avulsa', `
    <div class="campo"><label for="despDesc">Descrição</label><input type="text" id="despDesc" maxlength="80" value="${d ? escapar(d.descricao) : ''}" placeholder="Ex.: Conserto do ar-condicionado"></div>
    <div class="linha-campos">${fzValorCampo('despValor', d ? d.valor : '', 'Valor')}
      <div class="campo"><label for="despData">Data</label><input type="date" id="despData" value="${d ? d.data : dataPadrao}"></div></div>
    <div class="rodape-modal">${d ? `<button class="btn btn-claro fz-excluir" onclick="fzExcluir()">Excluir</button>` : ''}
      <button class="btn btn-claro" onclick="fecharModal('modalDespesa')">Cancelar</button><button class="btn btn-amarelo" onclick="fzSalvar()">Salvar</button></div>`);
}
function fzFixaAbrir(id){
  if(!fzPodeEditar()) return;
  const f = id ? (estado.despesasFixas||[]).find(x=>x.id===id) : null;
  fzEdit = { modo:'fixa', id:f ? f.id : null };
  const aPartir = f ? (fzMes < f.desde ? f.desde : fzMes) : fzMes;
  fzModal(f ? 'Editar despesa fixa' : 'Nova despesa fixa', `
    <div class="campo"><label for="despDesc">Descrição</label><input type="text" id="despDesc" maxlength="80" value="${f ? escapar(f.descricao) : ''}" placeholder="Ex.: Energia elétrica"></div>
    <div class="linha-campos">${fzValorCampo('despValor', f ? fixaBase(f, aPartir) : '', f ? `Valor base a partir de ${mesNome(aPartir, true)}` : 'Valor base (todo mês)')}
      ${f ? '' : `<div class="campo"><label for="despDesde">Começa em</label><input type="month" id="despDesde" value="${fzMes}"></div>`}</div>
    <p class="dica">${f ? `Entra todo mês desde ${mesNome(f.desde, true)}${f.ate ? `, até ${mesNome(f.ate, true)}` : ''}. Mudar o valor base vale de ${mesNome(aPartir, true)} em diante; os meses anteriores e os meses ajustados ficam como estão.`
      : 'Entra sozinha todo mês com este valor. Se a conta de um mês vier diferente, use “Ajustar este mês”.'}</p>
    ${f ? `<div class="fz-fixa-sit">${f.ate
      ? `<button class="btn btn-claro btn-mini" onclick="fzFixaReativar()">Voltar a lançar todo mês</button>`
      : `<button class="btn btn-claro btn-mini" onclick="fzFixaEncerrar()">Encerrar: a última vez é em ${mesNome(fzMes < f.desde ? f.desde : fzMes, true)}</button>`}</div>` : ''}
    <div class="rodape-modal">${f ? `<button class="btn btn-claro fz-excluir" onclick="fzExcluir()">Excluir</button>` : ''}
      <button class="btn btn-claro" onclick="fecharModal('modalDespesa')">Cancelar</button><button class="btn btn-amarelo" onclick="fzSalvar()">Salvar</button></div>`);
  fzEdit.aPartir = aPartir;
}
function fzAjusteAbrir(id){
  if(!fzPodeEditar()) return;
  const f = (estado.despesasFixas||[]).find(x=>x.id===id); if(!f) return;
  fzEdit = { modo:'ajuste', id };
  const ajust = f.ajustes && f.ajustes[fzMes]!=null;
  fzModal('Ajustar este mês', `
    <p class="fz-ajuste-nome"><b>${escapar(f.descricao)}</b> · ${mesNome(fzMes)}</p>
    ${fzValorCampo('despValor', fixaValor(f, fzMes), 'Valor deste mês')}
    <p class="dica">O valor base (${fmtBRL(fixaBase(f, fzMes))}) continua valendo para os outros meses.</p>
    <div class="rodape-modal">${ajust ? `<button class="btn btn-claro fz-excluir" onclick="fzAjusteLimpar()">Voltar ao valor base</button>` : ''}
      <button class="btn btn-claro" onclick="fecharModal('modalDespesa')">Cancelar</button><button class="btn btn-amarelo" onclick="fzSalvar()">Salvar</button></div>`);
}
function fzGravar(msg){ fechar('modalDespesa'); salvar(); renderFinancas(); if(msg) toast(msg); }
function fzSalvar(){
  if(!fzEdit) return;
  const valor = fzLerValor('despValor');
  if(fzEdit.modo==='ajuste'){
    const f = (estado.despesasFixas||[]).find(x=>x.id===fzEdit.id); if(!f) return;
    f.ajustes = { ...(f.ajustes||{}), [fzMes]: valor };
    registrarLog('edicao', 'Despesa fixa ajustada', `${f.descricao} · ${mesNome(fzMes, true)}: ${brl(valor)} (base ${brl(fixaBase(f, fzMes))})`, valor);
    return fzGravar('Valor do mês ajustado.');
  }
  const desc = document.getElementById('despDesc').value.trim();
  if(!desc){ toast('Escreva a descrição da despesa.'); document.getElementById('despDesc').focus(); return; }
  if(!valor){ toast('Informe o valor.'); document.getElementById('despValor').focus(); return; }
  if(fzEdit.modo==='avulsa'){
    const data = document.getElementById('despData').value;
    if(!data){ toast('Informe a data.'); return; }
    estado.despesas = estado.despesas || [];
    const d = fzEdit.id && estado.despesas.find(x=>x.id===fzEdit.id);
    if(d){ Object.assign(d, { descricao:desc, valor, data }); registrarLog('edicao', 'Despesa avulsa alterada', `${desc} · ${fmtData(data)}`, valor); }
    else { estado.despesas.push({ id:uid(), data, descricao:desc, valor }); registrarLog('cadastro', 'Despesa avulsa lançada', `${desc} · ${fmtData(data)}`, valor); }
    if(data.slice(0,7)!==fzMes) fzMes = data.slice(0,7);
    return fzGravar(d ? 'Despesa alterada.' : 'Despesa lançada.');
  }
  estado.despesasFixas = estado.despesasFixas || [];
  const f = fzEdit.id && estado.despesasFixas.find(x=>x.id===fzEdit.id);
  if(f){
    const de = fzEdit.aPartir, base = { ...(f.base||{}) };
    Object.keys(base).forEach(k=>{ if(k>de) delete base[k]; });   // o valor novo vale de "de" em diante
    if(fixaBase(f, de)!==valor) base[de] = valor;
    f.descricao = desc; f.base = base;
    registrarLog('edicao', 'Despesa fixa alterada', `${desc} · valor base ${brl(valor)} a partir de ${mesNome(de, true)}`, valor);
    return fzGravar('Despesa fixa alterada.');
  }
  const desde = (document.getElementById('despDesde').value || fzMes).slice(0,7);
  estado.despesasFixas.push({ id:uid(), descricao:desc, desde, ate:null, base:{ [desde]:valor }, ajustes:{} });
  registrarLog('cadastro', 'Despesa fixa cadastrada', `${desc} · ${brl(valor)} por mês, desde ${mesNome(desde, true)}`, valor);
  fzGravar('Despesa fixa cadastrada. Ela entra sozinha todo mês.');
}
function fzAjusteLimpar(){
  const f = fzEdit && (estado.despesasFixas||[]).find(x=>x.id===fzEdit.id); if(!f) return;
  const aj = { ...(f.ajustes||{}) }; delete aj[fzMes]; f.ajustes = aj;
  registrarLog('edicao', 'Ajuste de despesa fixa desfeito', `${f.descricao} · ${mesNome(fzMes, true)} volta ao valor base`);
  fzGravar('Voltou ao valor base.');
}
function fzFixaEncerrar(){
  const f = fzEdit && (estado.despesasFixas||[]).find(x=>x.id===fzEdit.id); if(!f) return;
  f.ate = fzMes < f.desde ? f.desde : fzMes;
  registrarLog('edicao', 'Despesa fixa encerrada', `${f.descricao} · última vez em ${mesNome(f.ate, true)}`);
  fzGravar(`Encerrada. Não entra mais depois de ${mesNome(f.ate, true)}.`);
}
function fzFixaReativar(){
  const f = fzEdit && (estado.despesasFixas||[]).find(x=>x.id===fzEdit.id); if(!f) return;
  f.ate = null;
  registrarLog('edicao', 'Despesa fixa reativada', f.descricao);
  fzGravar('Voltou a entrar todo mês.');
}
function fzExcluir(){
  if(!fzEdit) return;
  const fixa = fzEdit.modo==='fixa', lista = fixa ? (estado.despesasFixas||[]) : (estado.despesas||[]);
  const x = lista.find(i=>i.id===fzEdit.id); if(!x) return;
  pedirConfirmacao(fixa ? `Excluir a despesa fixa “${x.descricao}”? Ela sai de todos os meses, inclusive dos anteriores. Para só parar de lançar, use “Encerrar”.` : `Excluir a despesa “${x.descricao}”?`, ()=>{
    if(fixa) estado.despesasFixas = estado.despesasFixas.filter(i=>i.id!==x.id);
    else estado.despesas = estado.despesas.filter(i=>i.id!==x.id);
    registrarLog('exclusao', fixa ? 'Despesa fixa excluída' : 'Despesa avulsa excluída', x.descricao, fixa ? null : x.valor);
    fzGravar('Despesa excluída.');
  }, 'Excluir despesa', 'Excluir');
}
/* =========================================================
   METAS (2.29.0) — faturamento e lucro por dia, semana (dom–sáb) e mês, em Finanças (2.30.0; antes em Ajustes da Loja).
   - Conta igual às Métricas (vendasDe): fiado entra no dia em que o dinheiro entra; troca pelo líquido.
   - Meta batida: o aparelho que registrou comemora (confete + cartão) e avisa os outros (notificação);
     os outros aparelhos abertos também comemoram quando a sincronização traz a novidade.
   - estado.config.metas = { dia:{fat,lucro}, semana:{…}, mes:{…} } (valores em R$; vazio = sem meta)
     estado.config.metasBatidas = { 'dia:2026-12-12:fat': quando, … } (para comemorar uma vez só; guarda 70 dias)
   - Meta de lucro: a comemoração e o cartão só aparecem em aparelhos de acesso total; o aviso não leva o valor.
   ========================================================= */
const METAS_PER = [['dia','Dia'], ['semana','Semana'], ['mes','Mês']];
const METAS_TIPO = [['fat','Faturamento'], ['lucro','Lucro']];
const METAS_VISTAS_CHAVE = 'chinatown_metas_vistas';
function metasConfig(){
  const c = (estado.config && estado.config.metas) || {};
  const out = {};
  METAS_PER.forEach(([k])=>{ const x = c[k] || {}; out[k] = { fat:+x.fat>0 ? +x.fat : 0, lucro:+x.lucro>0 ? +x.lucro : 0 }; });
  return out;
}
function metasTem(){ const m = metasConfig(); return METAS_PER.some(([k])=>m[k].fat || m[k].lucro); }
function metaSalvar(per, tipo, valor){
  estado.config = estado.config || {};
  const m = metasConfig(), v = cent(parseFloat(String(valor).replace(',','.')));
  m[per][tipo] = v>0 ? v : 0;
  estado.config.metas = m;
  registrarLog('cadastro', 'Meta alterada', `${METAS_PER.find(x=>x[0]===per)[1]} · ${METAS_TIPO.find(x=>x[0]===tipo)[1]}: ${m[per][tipo] ? brl(m[per][tipo]) : 'sem meta'}`);
  salvar(); renderMetas();
  if(viewAtual==='desempenho') renderDesempenho();
}
/* Intervalos do período atual (hoje) */
function metasIntervalos(){
  const h = hoje();
  return { dia:{ de:h, ate:h, ref:h }, semana:{ ...intervaloDe({ tipo:'semana', ref:h }) }, mes:{ ...intervaloDe({ tipo:'mes', ref:h }) } };
}
/* Quanto já foi feito em cada período (faturamento e lucro, como nas Métricas) */
function metasProgresso(){
  const iv = metasIntervalos();
  const ini = iv.semana.de < iv.mes.de ? iv.semana.de : iv.mes.de;
  const vs = vendasDe(ini, hoje());
  const out = {};
  METAS_PER.forEach(([k])=>{
    const xs = vs.filter(v=>v.data>=iv[k].de && v.data<=iv[k].ate);
    const fat = cent(soma(xs,'receita')), lucro = cent(fat - soma(xs,'custo'));
    out[k] = { fat, lucro, de:iv[k].de, ate:iv[k].ate };
  });
  return out;
}
function metaChave(per, tipo, iv){ return `${per}:${per==='mes' ? iv.de.slice(0,7) : iv.de}:${tipo}`; }
function renderMetas(){
  const el = document.getElementById('cfgMetas'); if(!el) return;
  const m = metasConfig(), pr = metasTem() ? metasProgresso() : null;
  const agora = { dia:'hoje', semana:'nesta semana', mes:'neste mês' };
  el.innerHTML = `<div class="mt-linha mt-cab"><span></span>${METAS_TIPO.map(([,r])=>`<span>${r}</span>`).join('')}</div>`
    + METAS_PER.map(([k, rot])=>`<div class="mt-linha"><span class="mt-per">${rot}</span>${METAS_TIPO.map(([t, rt])=>{
      const meta = m[k][t], feito = pr ? pr[k][t] : 0, pct = meta ? Math.round(feito/meta*100) : 0;
      return `<div class="mt-cel"><input type="number" min="0" step="0.01" inputmode="decimal" placeholder="Sem meta" value="${meta || ''}" ${nivelAtual()==='consulta' ? 'disabled' : ''} aria-label="Meta de ${rt.toLowerCase()} por ${rot.toLowerCase()}" onchange="metaSalvar('${k}','${t}',this.value)">
        ${meta ? `<small class="${feito>=meta?'mt-ok':''}">${fmtBRL(feito)} ${agora[k]} · ${pct}%${feito>=meta?' · batida':''}</small>` : ''}</div>`; }).join('')}</div>`).join('');
}
/* Confere as metas depois de cada alteração (com um pequeno atraso, para juntar várias de uma vez) */
let metasTimer = null;
function metasAgendar(){ clearTimeout(metasTimer); metasTimer = setTimeout(metasVerificar, 400); }
function metasVistas(){ try{ return JSON.parse(localStorage.getItem(METAS_VISTAS_CHAVE)||'{}') || {}; }catch(e){ return {}; } }
function metasMarcarVistas(chaves){
  const v = metasVistas(), lim = Date.now() - 70*86400000;
  chaves.forEach(c=>v[c] = Date.now());
  Object.keys(v).forEach(c=>{ if(v[c] < lim) delete v[c]; });
  try{ localStorage.setItem(METAS_VISTAS_CHAVE, JSON.stringify(v)); }catch(e){}
}
function metasVerificar(){
  if(!metasTem() || nivelAtual()==='consulta') return;
  const m = metasConfig(), pr = metasProgresso(), iv = metasIntervalos();
  const batidas = { ...((estado.config && estado.config.metasBatidas) || {}) }, novas = [];
  METAS_PER.forEach(([k])=>METAS_TIPO.forEach(([t])=>{
    const meta = m[k][t]; if(!meta) return;
    const ch = metaChave(k, t, iv[k]);
    if(pr[k][t] >= meta && !batidas[ch]){ batidas[ch] = Date.now(); novas.push({ per:k, tipo:t, chave:ch, feito:pr[k][t], meta }); }
  }));
  if(!novas.length) return;
  const lim = Date.now() - 70*86400000;
  Object.keys(batidas).forEach(c=>{ if(batidas[c] < lim) delete batidas[c]; });
  estado.config = estado.config || {};
  estado.config.metasBatidas = batidas;
  Armazenamento.gravar(estado);
  if(typeof syncMarcarAlteracao==='function') syncMarcarAlteracao();
  novas.forEach(n=>{
    const rot = `${METAS_TIPO.find(x=>x[0]===n.tipo)[1]} ${n.per==='dia' ? 'do dia' : n.per==='semana' ? 'da semana' : 'do mês'}`;
    registrarLog('venda', 'Meta batida', `${rot}${n.tipo==='fat' ? ` · ${brl(n.feito)} de ${brl(n.meta)}` : ''}`, n.tipo==='fat' ? n.feito : null);
    enfileirarAviso(`Meta batida · ${rot}`, n.tipo==='fat' ? `${brl(n.feito)} de ${brl(n.meta)}` : 'A meta de lucro foi alcançada.', 'meta-'+n.chave, 'meta');
  });
  metasMarcarVistas(novas.map(n=>n.chave));
  metaComemorar(novas);
  if(viewAtual==='financas') renderMetas();
}
/* Outro aparelho bateu a meta: comemora aqui também (sem avisar de novo) */
function metasComemorarRemotas(){
  const b = (estado.config && estado.config.metasBatidas) || {}, vistas = metasVistas();
  if(!metasTem()) return;
  const iv = metasIntervalos(), m = metasConfig(), novas = [];
  METAS_PER.forEach(([k])=>METAS_TIPO.forEach(([t])=>{
    const ch = metaChave(k, t, iv[k]);
    if(b[ch] && !vistas[ch]) novas.push({ per:k, tipo:t, chave:ch, meta:m[k][t] });
  }));
  if(!novas.length) return;
  metasMarcarVistas(novas.map(n=>n.chave));
  const pr = metasProgresso();
  novas.forEach(n=>n.feito = pr[n.per][n.tipo]);
  metaComemorar(novas);
}
let metaFestaTimer = null;
function metaComemorar(lista){
  const ver = lista.filter(n=>n.tipo==='fat' || acessoTotal());   // meta de lucro: só quem vê lucro
  if(!ver.length) return;
  const el = document.getElementById('metaFesta'); if(!el) return;
  el.innerHTML = `<div class="meta-cartao" role="status">
    <div class="meta-ic"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/></svg></div>
    <b>${ver.length>1 ? 'Metas batidas!' : 'Meta batida!'}</b>
    ${ver.map(n=>`<span>${n.tipo==='fat' ? 'Faturamento' : 'Lucro'} ${n.per==='dia' ? 'do dia' : n.per==='semana' ? 'da semana' : 'do mês'}: <em>${fmtBRL(n.feito)}</em> de ${fmtBRL(n.meta)}</span>`).join('')}
    <small>Toque para fechar</small></div>`;
  el.hidden = false;
  festejar();
  clearTimeout(metaFestaTimer); metaFestaTimer = setTimeout(metaFestaFechar, 7000);
}
function metaFestaFechar(){ const el = document.getElementById('metaFesta'); if(el) el.hidden = true; clearTimeout(metaFestaTimer); }

/* =========================================================
   DIVULGAÇÕES NA TELA DO CLIENTE (2.28.0) — "descanso de tela"
   Com o caixa livre há X tempo, a tela do cliente mostra, um de cada vez, os produtos escolhidos em
   Ajustes da Loja (+ os que estão em promoção, se a opção estiver ligada): foto, nome, preço e promoção,
   como estão em Dados do Produto. Some quando uma venda começa. Sem foto ou esgotado: fica de fora.
   estado.config.divulgacoes = { ativo, espera (s), tempo (s), promocoes, produtos:[ids] }
   ========================================================= */
const DIV_PADRAO = { ativo:false, espera:60, tempo:8, promocoes:true, produtos:[] };
function divConfig(){
  const c = (estado.config && estado.config.divulgacoes) || {};
  return { ...DIV_PADRAO, ...c, produtos:Array.isArray(c.produtos) ? c.produtos : [] };
}
function divGravar(mud){
  estado.config = estado.config || {};
  estado.config.divulgacoes = { ...divConfig(), ...mud };
  salvar(); renderDivulgacoes(); telaClienteEnviar();
}
function divAtivar(ligar){
  divGravar({ ativo:!!ligar });
  registrarLog('cadastro', ligar ? 'Divulgações ligadas' : 'Divulgações desligadas', 'Tela do cliente');
}
function divSalvarCampo(campo, valor){ divGravar({ [campo]:valor }); }
/* Por que um produto não entra agora (vazio = entra) */
function divMotivoFora(p){
  if(!p || p.arquivado) return 'arquivado';
  if(!p.foto) return 'sem foto';
  if(!(p.preco>0)) return 'sem preço';
  if(estoqueDe(p)<=0) return 'esgotado';
  return '';
}
/* Produtos que passam agora: primeiro os da lista (na ordem), depois os em promoção (se ligado). Máximo de 60. */
function divulgacoesItens(){
  const c = divConfig(), ids = [], vistos = new Set();
  c.produtos.forEach(id=>{ const p = prod(id); if(p && !divMotivoFora(p) && !vistos.has(id)){ vistos.add(id); ids.push(id); } });
  const daLista = ids.length;
  if(c.promocoes) estado.produtos.forEach(p=>{ if(!vistos.has(p.id) && !divMotivoFora(p) && promoDoProduto(p)){ vistos.add(p.id); ids.push(p.id); } });
  return { ids:ids.slice(0,60), daLista, promos:ids.length - daLista };
}
function renderDivulgacoes(){
  const bloco = document.getElementById('cfgDivBloco'); if(!bloco) return;
  const c = divConfig();
  document.getElementById('cfgDivAtivo').checked = c.ativo;
  document.getElementById('cfgDivRotulo').textContent = c.ativo ? 'Ligado' : 'Desligado';
  document.getElementById('cfgDivConfig').classList.toggle('desligado', !c.ativo);
  document.getElementById('cfgDivEspera').value = String(c.espera);
  document.getElementById('cfgDivTempo').value = String(c.tempo);
  document.getElementById('cfgDivPromos').checked = c.promocoes;
  const lista = c.produtos.map(prod).filter(Boolean);
  document.getElementById('cfgDivLista').innerHTML = lista.length ? lista.map(p=>{ const fora = divMotivoFora(p), pr = promoDoProduto(p); return `
    <li class="pm-item div-item${fora?' fora':''}" data-id="${p.id}">
      ${lista.length>1 ? `<span class="cat-alca div-alca" onpointerdown="divArrastar(event)" title="Arraste para mudar a ordem" aria-label="Arrastar para mudar a ordem">⠿</span>` : ''}
      ${miniFoto(p.foto)}
      <div class="pm-info"><b>${escapar(p.nome)}</b><small>${p.marca?escapar(p.marca)+' · ':''}${pr ? `<s>${fmtBRL(p.preco)}</s> ${fmtBRL(cent(p.preco-pr.descUnit))}` : fmtBRL(p.preco||null)}${fora ? ` · <span class="div-fora">não aparece agora: ${fora}</span>` : ''}</small></div>
      <button type="button" class="pdv-ico pdv-x" onclick="divTirar('${p.id}')" title="Tirar da divulgação" aria-label="Tirar ${escapar(p.nome)} da divulgação">×</button>
    </li>`; }).join('') : '<li class="pm-vazia">Nenhum produto escolhido. Use a busca acima para acrescentar.</li>';
  const it = divulgacoesItens(), n = it.ids.length;
  document.getElementById('cfgDivResumo').innerHTML = !c.ativo ? 'Desligado: a tela do cliente mostra só a boas-vindas e o Instagram.'
    : n ? `Agora passam <b>${n} produto${n===1?'':'s'}</b>${it.promos ? ` (${it.daLista} da lista + ${it.promos} em promoção)` : ''}, ${c.tempo} segundos cada, depois de ${c.espera<60 ? c.espera+' segundos' : (c.espera/60)+' minuto'+(c.espera>60?'s':'')} com o caixa livre.`
    : 'Nenhum produto para mostrar agora (precisa ter foto, preço e estoque).';
}
function divBuscar(){
  const q = val('cfgDivBusca').toLowerCase().trim(), el = document.getElementById('cfgDivSugestoes');
  if(!q){ el.innerHTML = ''; return; }
  const ja = new Set(divConfig().produtos);
  const lista = buscar(estado.produtos.filter(p=>!p.arquivado && !ja.has(p.id)), q, camposProduto).slice(0,8);
  el.innerHTML = lista.map(p=>{ const fora = divMotivoFora(p); return `
    <div class="av-sug" onmousedown="event.preventDefault();divIncluir('${p.id}')"><span>${escapar(p.nome)}<small>${escapar(p.marca||'')}${fora ? ` · ${fora}` : ''}</small></span><b>${fmtBRL(p.preco||null)}</b></div>`; }).join('')
    || '<div class="av-sug vazio"><span>Nada encontrado.</span></div>';
}
function divIncluir(id){
  const c = divConfig(); if(c.produtos.includes(id)) return;
  divGravar({ produtos:[...c.produtos, id] });
  document.getElementById('cfgDivBusca').value = ''; document.getElementById('cfgDivSugestoes').innerHTML = '';
  const p = prod(id), fora = divMotivoFora(p);
  if(fora) toast(`“${p.nome}” entrou na lista, mas não aparece agora (${fora}).`);
}
/* 2.30.0: arrastar pela alça ⠿ (mouse e toque) muda a ordem da tela do cliente */
function divArrastar(ev){
  const li = ev.target.closest('li'), ul = li && li.parentElement; if(!li) return;
  ev.preventDefault();
  const rolar = document.querySelector('main');
  li.classList.add('arrastando');
  const mover = e=>{
    const y = e.clientY;
    const antes = [...ul.children].filter(x=>x!==li).find(x=>{ const r = x.getBoundingClientRect(); return y < r.top + r.height/2; });
    ul.insertBefore(li, antes || null);
    if(rolar){ const r = rolar.getBoundingClientRect(); if(y < r.top+50) rolar.scrollTop -= 14; else if(y > r.bottom-50) rolar.scrollTop += 14; }
  };
  const soltar = ()=>{
    document.removeEventListener('pointermove', mover);
    document.removeEventListener('pointerup', soltar); document.removeEventListener('pointercancel', soltar);
    li.classList.remove('arrastando');
    const antes = divConfig().produtos, nova = [...ul.children].map(x=>x.dataset.id).filter(Boolean);
    const mesma = nova.length===antes.filter(id=>prod(id)).length && nova.every((id,i)=>id===antes.filter(x=>prod(x))[i]);
    if(mesma){ renderDivulgacoes(); return; }
    const sobra = antes.filter(id=>!nova.includes(id));   // ids de produtos que não existem mais ficam no fim
    divGravar({ produtos:[...nova, ...sobra] });
    toast('Ordem da divulgação salva.');
  };
  document.addEventListener('pointermove', mover);
  document.addEventListener('pointerup', soltar); document.addEventListener('pointercancel', soltar);
}
function divTirar(id){ divGravar({ produtos:divConfig().produtos.filter(x=>x!==id) }); }
/* Para o cliente: só o que ele pode ver (nome, marca, foto, preço, promoção) */
function divulgacaoParaCliente(){
  const c = divConfig(); if(!c.ativo) return null;
  const itens = divulgacoesItens().ids.map(id=>produtoParaCliente(prod(id)));
  return itens.length ? { espera:c.espera, tempo:c.tempo, itens } : null;
}
function divMostrarAgora(){
  const c = divConfig();
  if(!c.ativo){ toast('Ligue as Divulgações primeiro.'); return; }
  if(!divulgacoesItens().ids.length){ toast('Nenhum produto para mostrar agora.'); return; }
  if(!telaClienteAberta()){ toast('Abra a tela do cliente pelo PDV primeiro.'); return; }
  telaClienteEnviar();
  try{ canalCliente.postMessage({ tipo:'divulgarAgora' }); }catch(e){}
  toast('Divulgações começando na tela do cliente (se o caixa estiver livre).');
}
/* Só o que o cliente pode ver de um produto: nada de custo nem estoque */
function produtoParaCliente(p){
  const pr = promoDoProduto(p);
  return { nome:p.nome, marca:p.marca||'', foto:p.foto||'', preco:p.preco||0, precoPromo: pr ? cent(p.preco-pr.descUnit) : null,
           promo: pr ? `${pr.promo.titulo} · ${rotuloPromoCurto(pr.promo)}` : '' };
}
/* Itens na ordem da tela (o mais recente no alto). Combo/kit: uma linha de cabeçalho com o preço do combo
   e os itens dele logo abaixo, recuados (2.20.0), como no PDV. */
/* Ordem da lista do PDV: o mais recente no alto, mas os itens de um combo/kit ficam juntos e na ordem
   em que entraram (do primeiro ao último), logo abaixo do cabeçalho do combo (2.21.0) */
function pdvSequencia(r){
  const seq = [], feitos = new Set();
  [...r.linhas].reverse().forEach(l=>{
    if(!l.it.cb){ seq.push(l); return; }
    if(feitos.has(l.it.cb)) return;
    feitos.add(l.it.cb);
    r.linhas.filter(x=>x.it.cb===l.it.cb).forEach(x=>seq.push(x));
  });
  return seq;
}
function itensParaCliente(r){
  const lista = [], feitos = new Set();
  // 2.23.0: acréscimo não aparece para o cliente — o item já vem com o preço final
  const item = (l, sub)=>({ nome:nomeVar(l.p, l.it.var), qtd:l.it.qtd, unit: l.acr>0 ? cent(l.liquido/l.it.qtd) : l.unitPromo, total:l.liquido, promo:!!l.promo, ...(sub ? { sub:true } : {}) });
  [...r.linhas].reverse().forEach(l=>{
    const a = l.it.cb && r.ajustes.find(x=>x.iid===l.it.cb);
    if(!a){ lista.push(item(l)); return; }
    if(feitos.has(a.iid)) return;
    feitos.add(a.iid);
    // 2.20.1: acréscimo do combo/kit (ganho de margem) não aparece para o cliente: sem a linha do ajuste
    // e sem o preço de cada item (que deixaria a diferença à mostra). Desconto continua visível.
    const acrescimo = a.valor > 0 || a.sobMedida;   // 2.23.0: no combo do gerente o cliente nunca vê o preço dos itens
    lista.push({ nome:a.titulo, combo:true, kit:!!a.kit, qtd:1, unit:a.preco, total:a.preco, ajuste: acrescimo ? 0 : a.valor });
    r.linhas.filter(x=>x.it.cb===a.iid).forEach(x=>lista.push(acrescimo ? { nome:nomeVar(x.p, x.it.var), qtd:x.it.qtd, sub:true, semPreco:true } : item(x, true)));
  });
  return lista;
}
/* 2.27.0: combo/kit e produto ou serviço avulso aparecem para o cliente com a ilustração (sem foto) */
function clienteVisorIlustrado(v, r){
  if(v.tipo==='combo'){
    const c = v.iid ? comboDaVenda((pdv.combos||[]).find(x=>x.iid===v.iid)) : comboDe(v.cid); if(!c) return null;
    const aj = v.iid && r.ajustes.find(a=>a.iid===v.iid);
    return { nome:c.titulo, marca: comboEhKit(c) && !c.sobMedida ? 'Kit' : 'Combo', foto:'', ilus:ILUS.combo, preco: aj ? aj.preco : comboPreco(c), precoPromo:null, promo:'', consulta:false };
  }
  if(v.tipo==='avulso' && pdv.itens[v.i] && pdv.itens[v.i].av){
    const a = pdv.itens[v.i].av;
    return { nome:a.descricao, marca: a.tipo==='servico' ? 'Serviço' : '', foto:'', ilus: a.tipo==='servico' ? ILUS.servico : ILUS.produto, preco:a.unit, precoPromo:null, promo:'', consulta:false };
  }
  return null;
}
function telaClienteDados(){
  const r = pdvResumo(), v = pdvVisor;
  const prodVisor = (v.tipo==='produto' && prod(v.pid)) ? { ...produtoParaCliente(prod(v.pid)), ...(v.var!==undefined && temVariacoes(prod(v.pid)) ? { nome:nomeVar(prod(v.pid), v.var) } : {}), consulta: v.modo==='consulta' }
    : (v.tipo==='servico' && servicoComoProduto(v.sid)) ? { ...produtoParaCliente(servicoComoProduto(v.sid)), marca:'Serviço', consulta:false }
    : clienteVisorIlustrado(v, r);
  return {
    tipo:'estado', faz: sandbox.ativo,
    fase: v.tipo==='concluida' ? 'concluida' : pdv.ativa ? 'venda' : (prodVisor ? 'consulta' : 'livre'),
    produto: prodVisor,
    itens: itensParaCliente(r), ordem:'pronta',
    subtotal:cent(r.bruto + r.ajuste + r.acrTotal), descontos:cent(r.bruto + r.ajuste + r.acrTotal - r.total), total:r.total, unidades:r.unidades,
    concluida: v.tipo==='concluida' ? (v.troca ? { troca:true, total:Math.max(0,v.total), troco:v.troco||0, credito:v.credito, pagamento: v.troco>0 ? nomePagamento(v.trocoForma) : textoPagamentos(v), ...(v.recebidoEspecie>0 ? { recebido:v.recebidoEspecie, trocoEspecie:v.trocoEspecie||0 } : {}) }
      : { total:v.total, unidades:v.unidades, pagamento:textoPagamentos(v), ...(v.recebidoEspecie>0 ? { recebido:v.recebidoEspecie, trocoEspecie:v.trocoEspecie||0 } : {}) }) : null,
    // 2.24.0: troca — itens devolvidos (crédito) e o que falta pagar ou o troco
    devolucao: pdv.ativa && r.dev.length ? { emDevolucao: pdv.fase==='devolucao', itens:r.dev.map(x=>({ nome:x.p.nome, qtd:x.d.qtd, unit:x.unit, total:x.total })),
      credito:r.credito, aPagar:r.aPagar, troco:r.troco } : null,
    promocoes: promosVigentes().map(pr=>({ titulo:pr.titulo, frase:frasePromo(pr) })),
    divulgacao: !pdv.ativa && v.tipo==='livre' ? divulgacaoParaCliente() : null   // 2.28.0: descanso de tela (só com o caixa livre)
  };
}
function telaClienteEnviar(){ if(canalCliente) try{ canalCliente.postMessage(telaClienteDados()); }catch(e){} }
if(canalCliente) canalCliente.onmessage = e=>{
  const d = e.data || {};
  if(d.tipo==='oi'){   // a tela do cliente acabou de abrir (ou recarregou): manda o estado atual
    const novo = !telaClienteAberta(); clienteVistoEm = Date.now(); telaClienteEnviar();
    if(novo && viewAtual==='pdv') renderPdv();
  }
  // "Consultar preço" tocado na tela do cliente: responde só com nome, foto e preço. Não mexe na venda do caixa.
  else if(d.tipo==='consulta'){
    const q = String(d.codigo||'').trim(), ql = q.toLowerCase();
    const p = q && (estado.produtos.find(x=>!x.arquivado && ((x.codigoBarras && x.codigoBarras===q) || (x.codigo && x.codigo.toLowerCase()===ql)))
                  || (()=>{ const l = pdvBuscar(q).filter(x=>!x.arquivado); return l.length===1 ? l[0] : null; })());
    try{ canalCliente.postMessage({ tipo:'consultaResp', codigo:q, produto: p && p.preco>0 ? produtoParaCliente(p) : null }); }catch(err){}
  }
  // Leitura feita com a janela do cliente em foco (o leitor USB digita na janela ativa): vale como leitura no caixa
  else if(d.tipo==='leitura' && d.codigo){
    if(viewAtual!=='pdv') mostrarView('pdv');
    pdvCodigoLido(String(d.codigo).trim());
  }
};

/* =========================================================
   MENU LATERAL RECOLHIDO (PC) — 2.4.0. A escolha fica salva neste computador.
   ========================================================= */
const MENU_CHAVE = 'chinatown_menu_recolhido';
function menuRecolher(recolher){
  document.body.classList.toggle('menu-recolhido', recolher);
  try{ if(recolher) localStorage.setItem(MENU_CHAVE,'1'); else localStorage.removeItem(MENU_CHAVE); }catch(e){}
  setTimeout(()=>{ if(viewAtual==='desempenho') renderDesempenho(); }, 220);   // gráficos acompanham a nova largura
}
try{ if(localStorage.getItem(MENU_CHAVE)==='1') document.body.classList.add('menu-recolhido'); }catch(e){}

/* =========================================================
   MÁSCARAS DOS CAMPOS DE VALOR (2.13.0)
   R$: digitação da direita para a esquerda (5 → 0,05 → 0,50 → 5,00), "R$" apagado dentro do campo,
       sem as setinhas de +/−. O resto do app continua lendo e gravando .value como número ("1234.56").
   %:  número com vírgula e o símbolo % apagado dentro do campo.
   Vale para todo campo de dinheiro (input number com step 0.01), também os criados depois (modais, abas).
   ========================================================= */
const VALOR_NATIVO = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
const fmtCentavos = c => (c/100).toLocaleString('pt-BR',{ minimumFractionDigits:2, maximumFractionDigits:2 });
function prepararMascara(el){
  if(el._mascara) return;
  const inicial = VALOR_NATIVO.get.call(el);
  el.type = 'text'; el.autocomplete = 'off'; el.spellcheck = false;
  el.removeAttribute('min'); el.removeAttribute('step');
  el._dig = '';
  Object.defineProperty(el, 'value', {
    configurable:true,
    get(){
      if(el.dataset.mascara==='moeda') return el._dig==='' ? '' : String(parseInt(el._dig,10)/100);
      return VALOR_NATIVO.get.call(el).replace(/\./g,'').replace(',', '.');
    },
    set(v){
      const txt = v==null ? '' : String(v).trim();
      const n = txt==='' ? NaN : parseFloat(txt.includes(',') ? txt.replace(/\./g,'').replace(',','.') : txt);
      if(el.dataset.mascara==='moeda'){ el._dig = isNaN(n) ? '' : String(Math.round(n*100)); mascaraDesenhar(el); }
      else VALOR_NATIVO.set.call(el, isNaN(n) ? '' : String(n).replace('.', ','));
    }
  });
  el._mascara = true;
  return inicial;
}
function definirMascara(el, tipo){
  if(!el) return;
  const atual = el._mascara ? el.value : prepararMascara(el);
  if(el.dataset.mascara===tipo && el._mascara && atual===el.value) return;
  el.dataset.mascara = tipo;
  el.classList.toggle('campo-moeda', tipo==='moeda');
  el.classList.toggle('campo-pct', tipo==='pct');
  el.inputMode = tipo==='moeda' ? 'numeric' : 'decimal';
  el.value = atual;
}
function mascaraDesenhar(el){
  VALOR_NATIVO.set.call(el, el._dig==='' ? '' : fmtCentavos(parseInt(el._dig,10)));
}
/* Corre antes dos oninput dos campos (fase de captura): quem lê o .value já recebe o número certo */
document.addEventListener('input', e=>{
  const el = e.target; if(!el || !el._mascara) return;
  const txt = VALOR_NATIVO.get.call(el);
  if(el.dataset.mascara==='moeda'){
    let dig = txt.replace(/\D/g,'').replace(/^0+(?=\d)/,'').slice(0,11);
    if(/^delete/.test(e.inputType||'') && parseInt(dig||'0',10)===0) dig = '';   // apagou tudo: campo vazio
    el._dig = dig; mascaraDesenhar(el);
    const fim = VALOR_NATIVO.get.call(el).length;
    try{ el.setSelectionRange(fim, fim); }catch(err){}
  } else {
    let t = txt.replace(/[^\d,.]/g,'').replace('.', ',');
    const i = t.indexOf(',');
    if(i>=0) t = t.slice(0,i+1) + t.slice(i+1).replace(/,/g,'').slice(0,2);
    if(t!==txt) VALOR_NATIVO.set.call(el, t);
  }
}, true);
/* sempre digita no fim (a máscara cresce da direita para a esquerda) */
document.addEventListener('focusin', e=>{
  const el = e.target;
  if(el && el._mascara && el.dataset.mascara==='moeda') setTimeout(()=>{ const f = VALOR_NATIVO.get.call(el).length; try{ el.setSelectionRange(f, f); }catch(err){} }, 0);
});
const SELETOR_MOEDA = 'input[type="number"][step="0.01"]:not(#dcValor):not(#pmValor), #fhValMin, #fhValMax, #finValor1';
function aplicarMascaras(raiz){
  (raiz.querySelectorAll ? raiz : document).querySelectorAll(SELETOR_MOEDA).forEach(el=>{ if(!el._mascara) definirMascara(el, 'moeda'); });
  if(raiz.matches && raiz.matches(SELETOR_MOEDA) && !raiz._mascara) definirMascara(raiz, 'moeda');
}
aplicarMascaras(document);
new MutationObserver(lista=>lista.forEach(m=>m.addedNodes.forEach(n=>{ if(n.nodeType===1) aplicarMascaras(n); })))
  .observe(document.body, { childList:true, subtree:true });
definirMascara(document.getElementById('dcValor'), 'moeda');
definirMascara(document.getElementById('pmValor'), 'pct');

/* 2.32.1: setas do teclado nas listas de resultados das buscas (PDV, compra, combo, editar venda, troca, Divulgações…).
   ↓/↑ marcam um resultado; Enter escolhe o marcado (sem item marcado, o Enter faz o que já fazia). */
const KB_LISTAS = '.pdv-resultados, .cb-sugestoes, .lc-resultados, .av-sugestoes';
const KB_ITENS = '.pdv-res:not(.vazio), .av-sug:not(.vazio), .lc-res-item';
document.addEventListener('keydown', e=>{
  const inp = e.target;
  if(!inp || inp.tagName!=='INPUT' || !['ArrowDown','ArrowUp','Enter'].includes(e.key)) return;
  const caixa = inp.closest('.campo-busca, .pdv-busca, .campo'), lista = caixa && caixa.querySelector(KB_LISTAS);
  if(!lista || lista.offsetParent===null) return;
  const itens = [...lista.querySelectorAll(KB_ITENS)];
  if(!itens.length) return;
  const atual = itens.findIndex(x=>x.classList.contains('kb-ativo'));
  if(e.key==='Enter'){
    if(atual<0) return;
    e.preventDefault(); e.stopPropagation();
    const it = itens[atual];
    it.dispatchEvent(new MouseEvent('mousedown', { bubbles:true, cancelable:true }));
    if(it.isConnected) it.click();
    return;
  }
  e.preventDefault(); e.stopPropagation();
  const prox = e.key==='ArrowDown' ? (atual+1) % itens.length : (atual<=0 ? itens.length-1 : atual-1);
  itens.forEach((x,i)=>x.classList.toggle('kb-ativo', i===prox));
  itens[prox].scrollIntoView({ block:'nearest' });
}, true);

/* 2.33.0: cores alternadas no Histórico — cada venda (ou compra) é uma faixa; a de vários itens conta como uma só.
   Recomeça em cada dia. */
function hxZebrar(raiz){
  raiz.querySelectorAll('.hx-dia').forEach(dia=>{
    let par = false;
    [...dia.children].forEach(el=>{
      if(!el.classList.contains('hx-linha') && !el.classList.contains('hx-grupo')) return;
      el.classList.toggle('zb', par); par = !par;
    });
  });
}

/* =========================================================
   2.37.0 — GESTO/BOTÃO "VOLTAR" (celular e navegador)
   Cada janela ou painel aberto (modais, menu ☰, Filtros, opções do ⊕) ganha um passo no histórico do navegador:
   o "voltar" fecha só a de cima (com o mesmo cuidado do ×: alteração não salva pergunta antes). Sem janela aberta,
   fora da tela inicial, o "voltar" leva para a tela inicial; na tela inicial, sai do app como antes.
   Um único passo extra no histórico ("guarda") existe enquanto houver alguma camada aberta. Abrir e fechar pelo
   próprio app só marcam a lista; a sincronização com o histórico é feita uma vez, logo depois (fechar uma janela e
   abrir outra em seguida não desencontra o histórico — history.back() é assíncrono).
   ========================================================= */
/* (navCamadas fica no topo do arquivo: janelas podem abrir antes de chegar aqui) */
let navGuarda = false;     // o passo extra está no topo do histórico
let navVoltando = false;   // o app pediu history.back() e espera o popstate
let navAgendado = false;
function navSincronizar(){
  if(navAgendado) return;
  navAgendado = true;
  setTimeout(()=>{ navAgendado = false; navAplicar(); }, 0);
}
function navAplicar(){
  if(navVoltando) return;   // o popstate chama de novo
  const quer = navCamadas.length > 0;
  try{
    if(quer && !navGuarda){ history.pushState({ ce:1 }, ''); navGuarda = true; }
    else if(!quer && navGuarda){ navVoltando = true; history.back(); }
  }catch(e){ navVoltando = false; }
}
function navAbriu(c){
  if(navCamadas.includes(c)) return;
  navCamadas.push(c);
  navSincronizar();
}
function navFechou(c){
  const i = navCamadas.lastIndexOf(c); if(i<0) return;
  navCamadas.splice(i, 1);
  navSincronizar();
}
function navTela(v){
  const ini = viewInicial(), tem = navCamadas.includes('__tela');
  if(v!==ini && !tem) navAbriu('__tela');
  else if(v===ini && tem) navFechou('__tela');
}
function navPedirFechar(c){
  if(c==='__tela'){ navFechou(c); mostrarView(viewInicial()); return; }
  if(c==='menu') return menuMovelFechar();
  if(c==='fl') return flFechar();
  if(c==='fab') return fecharFab();
  if(c.startsWith('m:')){
    const id = c.slice(2);
    if(!aberto(id)){ navFechou(c); return; }
    if(id==='modalConfirma') return cancelarConfirma();
    if(id==='modalSenha') return cancelarSenha();
    return fecharModal(id);   // alteração não salva: pergunta (a janela fica se a pessoa continuar editando)
  }
  navFechou(c);
}
window.addEventListener('popstate', ()=>{
  if(navVoltando){ navVoltando = false; navGuarda = false; navAplicar(); return; }
  if(!navGuarda) return;      // passo que não é nosso: deixa o navegador seguir
  navGuarda = false;          // o "voltar" da pessoa consumiu a guarda
  const c = navCamadas[navCamadas.length-1];
  if(c){ try{ navPedirFechar(c); }catch(e){} }
  navSincronizar();           // ainda há camada aberta (ou a pergunta "Descartar?"): a guarda volta
});

/* ===== Início ===== */
document.getElementById('versao').textContent = VERSAO;   // a versão aparece só em Configurações
render();
atualizarAlertas();
olhoAtualizar();
setTimeout(()=>{ try{ metasComemorarRemotas(); metasAgendar(); }catch(e){} }, 1500);   // 2.29.0: meta batida em outro aparelho enquanto este estava fechado
aplicarNivel();
mostrarView(viewInicial());
migrarSenhaGerente();
parearPeloLink();
if(/[?&]ver=resumo/.test(location.search)){ try{ history.replaceState(null, '', location.pathname); }catch(e){} setTimeout(abrirResumoDoAviso, 400); }   // 2.36.0
if(/[?&]ver=pix/.test(location.search)){ try{ history.replaceState(null, '', location.pathname); }catch(e){} setTimeout(abrirPixRecebidos, 300); }
{ const mv = location.search.match(/[?&]ver=(venda[^&]*)/); if(mv){ try{ history.replaceState(null, '', location.pathname); }catch(e){} setTimeout(()=>abrirVendaDoAviso(decodeURIComponent(mv[1])), 400); } }
ajustarNav();
syncIniciar();
pushIniciar();