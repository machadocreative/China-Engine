# Changelog

Todas as alterações relevantes deste projeto são registradas neste arquivo.

O formato é baseado em [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/),
e o projeto segue o [Versionamento Semântico](https://semver.org/lang/pt-BR/):
`MAIOR.MENOR.CORREÇÃO` (ex.: novas funcionalidades sobem o número do meio; correções, o último).

## [Não lançado]

> Registre aqui as mudanças em andamento. Ao fazer um commit que vira uma versão,
> mova estes itens para um novo bloco de versão com a data do dia.

### Adicionado
### Alterado
### Corrigido
### Removido

---

## Planejado (futuro — fora do escopo atual)

Expansão para outras lojas (anotado em 02/12/2026):

- **Nível "Operador do Sistema"**, acima do Gerente, para quem administra o app em várias lojas.
  - Pode mexer nas configurações da loja: módulos (Serviços, Promoções, Combos e Kits e outros ajustes da loja), backups e outras opções de sistema que venham depois.
  - **Não pode** alterar dados da loja (preços, custos, estoque, vendas e outras edições): essas ações sempre pedem a **senha do gerente**, que o Operador nunca vê.
  - Não aparece na lista de "Aparelhos conectados" da loja.
- **Problemática em aberto: brinquedos (Toys)**: estatística por personagem e franquia sem complicar o cadastro (similares, sem código de barras, itens sortidos, fornecedor e qualidade no nome). Ainda não é uma função decidida: os caminhos pensados estão anotados para quando o cadastro atual não der conta. A estatística por personagem saiu na 2.38.0 (Variações de produto); franquia e fornecedor continuam em aberto.
- **Resumo do Telegram em grupo**: para outra loja, o robô pode mandar o resumo do dia num grupo do Telegram com as pessoas da loja. É mais simples de configurar, mas todos do grupo veem o mesmo texto: é preciso escolher se o grupo recebe lucro e custo.
- **Vale-compra (ou vale-troca)**: código de barras de uso único com um valor, impresso em etiqueta para entregar ao cliente. Serve para a sobra de uma troca e para promoções, como sorteios de vale-compra na loja. No PDV, é bipado como forma de pagamento e deixa de valer depois de usado.
- **Backup automático no Google Drive** (Google Apps Script): cópia diária ou semanal dos dados de cada loja numa pasta do Drive, com limpeza dos arquivos antigos e aviso por e-mail em caso de falha. Já pensado para várias lojas.
- **Numeração das vendas**: cada venda com um número curto (ex.: 2612-014), para achar uma venda no Histórico, citar num recibo e ligar troca e fiado à venda original.
- **Venda só pelo PDV?** Decidir se o motivo "Venda" continua em Registrar saída (Estoque) ou se, como o fiado, a venda passa a ser feita só pelo PDV.
- **Manual do usuário em linguagem simples**: guia passo a passo das telas e tarefas do dia a dia (vender, trocar, registrar compra, fechar o caixa). Fica para quando as funções estiverem estáveis, para o manual não ficar desatualizado logo.
- **Desativar o botão "Copiar texto" do Histórico** (por dia e por movimentação), depois que o gerente estiver acostumado a usar os filtros em vez de copiar e colar o texto para si.
- **Reduzir e simplificar as janelas (modais)**: na 2.26.0 são 33, algumas com funções parecidas (ex.: Novo produto × aba Dados do Painel do Produto; Registrar entrada × Compra em lote).
- **Retomar os Kits** (pendência): os Kits por etapas ficam guardados e escondidos, já com o resumo de lucro por faixa e as etapas por categoria (categorias inteiras + produtos específicos − exceções). Voltam quando fizer sentido para a loja.

Próximas etapas do módulo financeiro (iniciado na 0.4.0 com o Faturamento MEI),
integrando as movimentações de entrada e saída com a gestão financeira da loja:

- Decidir se as vendas registradas no estoque também contam no faturamento do MEI (hoje só as notas fiscais importadas contam) e como evitar contar duas vezes uma venda que tem nota.
- Exportação em `.ofx`.
- Registro do tipo de recebimento na saída (venda em espécie, cartão de crédito, Pix, conta bancária em que foi recebido etc.).
- Emissão/registro de recibo fiscal.

---

## [2.38.0] - 2026-12-25

### Adicionado

- **Variações de produto, ligadas por categoria** (ex.: Toys → "Personagem"). Cada produto pode ter variações com estoque próprio; o preço, o código de barras, o estoque mínimo e o custo continuam no produto.
  - **Ajustes da Loja → Categorias**: ao editar uma categoria, a chave "Usar variações" e o nome da variação. Não desliga enquanto houver produto com variações. Renomear a categoria leva a configuração junto.
  - **Cadastro e Painel do Produto → Dados**: lista das variações com o estoque de cada uma, para incluir, renomear ou tirar (só a que está sem estoque). Essas mudanças valem na hora, sem precisar de "Salvar alterações". Um produto com variações só muda para outra categoria que também use variações.
  - **"Não definido"**: o estoque que o produto já tinha fica em "Não definido" até ser distribuído. A janela **Distribuir** (no cadastro e no Painel → Estoque) diz quantas unidades são de cada variação, sem mexer no total; serve também para corrigir as quantidades. Um produto novo cadastrado com inventário já abre essa janela.
  - **PDV**: ao ler o código ou escolher o produto, abre a janela "Qual personagem?" com o estoque de cada um. Variação sem estoque não dá para escolher, e "Não definido" aparece enquanto tiver unidade. Buscando pelo nome da variação ("kakashi"), ela vem primeiro e o Enter escolhe. A linha da venda mostra "Personagem: Sasuke"; tocando nela, dá para trocar. O visor e a tela do cliente mostram "Produto · Personagem". Combo com produto de variações pergunta qual saiu (se ficar sem escolha, o Finalizar pergunta antes de seguir).
  - **Devolução / troca**: pergunta qual variação voltou, e o produto volta para o estoque dela. Na compra nova da troca, a escolha é igual à do PDV.
  - **Compra em lote**: cada linha tem a variação (padrão "Não definido"). O botão **"+ Outro personagem"** cria a linha seguinte com o mesmo produto e custo, já na próxima variação. A Editar compra mostra e muda a variação de cada linha.
  - **Registrar saída, Editar movimentação e Editar venda**: escolhem ou trocam a variação. O estoque de cada variação não pode ficar negativo.
  - **Histórico, Copiar, resumo do Telegram, Excel, log, Detalhes da venda/compra e notificações**: aparecem como "Produto · Personagem". A busca do Histórico também acha pelo nome da variação.
  - **Busca**: o nome da variação também acha o produto (PDV, Estoque, compra, combos e divulgações).
  - **Métricas**: o produto continua somado em "Produtos mais vendidos". Tocando num produto com variações, abre a lista das que mais saíram no período e das que têm estoque e não venderam.

---

## [2.37.0] - 2026-12-25

### Adicionado

- **"Voltar" do celular fecha a janela, não o app**: o gesto ou botão voltar fecha só o que está por cima (janela, menu ☰, Filtros, opções do ⊕), um de cada vez. Se houver alteração não salva, pergunta antes de descartar; voltar de novo fecha só a pergunta e a edição continua. Sem nada aberto, fora do PDV, o voltar leva para o PDV; no PDV, sai do app como antes.
- **PDV: "Cadastrar novo produto" quando o código não é reconhecido**: o aviso "Código não encontrado" ganha um botão que abre o Novo produto com o código de barras já preenchido. Depois de salvar, o produto entra na venda. Só aparece para código de barras (números); para um nome digitado, não aparece, para não confundir com produto avulso. No nível Caixa, pede a senha do gerente.
- **Métricas: meta proporcional**: no ano e no período personalizado, a barra de meta usa uma meta proporcional ao período ("Meta do período"). Com meta do mês: 2 meses = 2 × a meta do mês; o ano = 12 ×; meses incompletos contam pelos dias. Sem meta do mês, usa a da semana (por 7 dias) ou a do dia. Tocando no valor, o app mostra como a conta foi feita. Em "Todo o período", não há meta.
- **Detalhes da compra**: no Histórico e no Painel do Produto, o clique numa compra abre primeiro a compra (data, fornecedor, itens com quantidade, custo e total), com o botão "Editar compra" no rodapé. Como os custos, só para Gerente e Administrador.

### Alterado

- **Ver antes de editar**: no Histórico e no Painel do Produto, o clique numa venda abre primeiro os Detalhes da venda (a mesma janela das Métricas), com "Editar venda" no rodapé (ou "Desfazer troca", numa troca). No nível Caixa, os Detalhes não mostram custo nem lucro, e editar continua pedindo a senha do gerente. No nível Consulta, dá para ver, sem o botão de editar.
- **Clique simples no Histórico e no Painel do Produto**: tudo abre com o clique, inclusive as "outras movimentações" (perda, ajuste, uso interno…), que antes só abriam segurando. O "toque e segure" fica só nas Ações rápidas do Estoque.

### Removido

- **"Nova movimentação avulsa" no Histórico**: o ⊕ do Histórico saiu. Produto avulso, serviço avulso e combo avulso ficam só no PDV.

---

## [2.36.1] - 2026-12-22

### Alterado

- **Busca do PDV com a marca antes do nome**: a marca aparece na mesma linha e no mesmo tamanho do nome, em cinza e sem negrito ("Átomo — Lâmpada LED RGB…"). Vale também para a busca da devolução no PDV. Combos e serviços seguem o mesmo padrão: "Combo — Fone + Teclado" (com os itens do combo embaixo) e "Serviço — Instalação de Jogos PS2". Nas outras telas nada muda.
- **Menos trabalho para o celular com o app aberto**: o texto do resumo do Telegram só é recalculado quando chega uma venda ou alteração nova (ou quando o dia vira). Antes, era recalculado a cada sincronização, de 30 em 30 segundos, mesmo sem nada novo.

---

## [2.36.0] - 2026-12-22

### Adicionado

- **Aviso no app quando o resumo sair no Telegram**, como reforço da mensagem do robô. Vai só para os aparelhos **Gerente e Administrador** com as notificações ligadas e não mostra valores:
  - à noite: **"Resumo do dia enviado"** · "22/12 · no Telegram para 2 pessoas";
  - às 6h, se o dia mudou: **"Resumo de 22/12 atualizado no Telegram"**;
  - se não chegou para alguém: **"Resumo do dia não foi enviado"** (ou "falhou para alguém"), com o nome de quem ficou sem receber.
  - Tocar no aviso abre Sistema → Resumo diário no Telegram, com o card piscando.
  - O "Enviar resumo de hoje agora" não gera aviso, porque quem tocou já sabe.

### Alterado

- **Resumo do Telegram às 23h** (pedido do gerente). O horário é o do Cron Trigger no Cloudflare: troque `0 1 * * *` por **`0 2 * * *`** (23h de Brasília). O `0 9 * * *` (6h) continua. Os textos do robô ("chega aqui às 23h") e do card em Sistema seguem sozinhos a hora em que o envio rodou.
- Precisa publicar o `sync-worker.js` novo.

---

## [2.35.1] - 2026-12-21

### Alterado

- **Card "Resumo diário no Telegram" (Sistema) reorganizado de cima para baixo**:
  1. **Quem recebe (n de 5)**, com **"+ Incluir pessoa"** na última linha da lista. Ao tocar, quem tocou em "Iniciar" e ainda não recebe aparece ali mesmo, com "Incluir" ao lado de cada nome e "Fechar". Com 5 pessoas, a linha mostra "Limite de 5 pessoas".
  2. A situação ("Ligado: o resumo vai para…").
  3. **Últimos envios**: no máximo os 7 últimos dias.
  4. Os botões **"Enviar teste"** e **"Enviar resumo de hoje agora"** no fim do card, separados por uma linha.
- Novo texto de explicação do card: "O bot no Telegram enviará diariamente o resumo das movimentações para até 5 pessoas, em horário predefinido no worker do Cloudflare. Um aparelho Gerente sempre precisará autorizar as pessoas que interagiram com o bot."
- Worker: a lista de últimos envios passa de 4 para 7 dias.

---

## [2.35.0] - 2026-12-21

### Alterado

- **Resumo do Telegram mais fácil de ler**: a mensagem ganhou negrito, itálico e linhas em branco.
  - Cada venda é um bloco: em negrito, a hora, a forma de pagamento e o total; embaixo, os itens (com "2×" quando há mais de uma unidade e o valor de cada um quando a venda tem vários itens); por último, uma linha em itálico com o lucro e o custo da venda, e o troco, se houver.
  - Venda a receber aparece com "a receber" no lugar da forma de pagamento. Fiado recebido no dia tem bloco próprio ("Recebido · Pix"). Na troca aparecem o que voltou ("Devolveu: …") e o que o cliente levou.
  - No fim: **Totais do dia** (vendas, lucro com a margem, custo e o que ficou a receber), **Por forma de pagamento** e **Outras movimentações** (compras, baixas…).
- O botão "Copiar" do Histórico continua com o texto de sempre: a mudança é só no Telegram.
- Ao publicar, a conferência das 6h não reenvia os resumos que já saíram no formato antigo só por causa da mudança de formato. Se o Telegram recusar a formatação de alguma mensagem, ela sai sem negrito, com o mesmo conteúdo.
- Precisa publicar o `sync-worker.js` novo junto com o app.

---

## [2.34.0] - 2026-12-21

### Adicionado

- **Resumo diário no Telegram para até 5 pessoas.** Todas recebem o mesmo resumo completo, com lucro e custo. Só o aparelho Gerente inclui e tira pessoas, então ele decide quem pode ver os dados.
  - Em Sistema → Resumo diário no Telegram, a lista **"Quem recebe"** mostra cada pessoa com a marca "Recebe" e o botão **"Parar de enviar"**, que avisa a pessoa no Telegram.
  - **"Incluir pessoa"** mostra só quem tocou em "Iniciar" e ainda não recebe. Com 5 pessoas, aparece "Limite de 5 pessoas".
  - "Enviar teste" e "Enviar resumo de hoje agora" vão para todos da lista. Às 6h, a atualização edita a mensagem de cada pessoa e manda o aviso curto para todos.

### Alterado

- Quem já recebia o resumo (2.33) entra sozinho na lista, e a mensagem de hoje dele continua podendo ser atualizada às 6h.
- O robô responde ao "Iniciar" olhando a lista: quem recebe ouve "Você já está recebendo…".
- Precisa publicar o `sync-worker.js` novo.

---

## [2.33.1] - 2026-12-21

### Alterado

- **O robô do Telegram responde ao "Iniciar"**: quem toca em "Iniciar" recebe na hora "Recebi seu Iniciar. Agora falta a loja confirmar seu nome no app…". Quem já recebe o resumo ouve "Você já está recebendo o resumo do dia da loja, todos os dias às 22h". O robô responde no máximo uma vez por minuto para cada pessoa.
- **Escolher quem recebe sem prazo**: o Worker guarda quem conversou com o robô (as 20 conversas mais recentes). Antes, era preciso escolher em até 24 horas depois do "Iniciar".
- O Worker liga sozinho o recebimento das mensagens do robô na primeira vez que o bloco "Resumo diário no Telegram" é aberto em Sistema, e de novo se a chave do robô mudar. É protegido por um código secreto que sai da própria chave do robô, sem nada novo para cadastrar no Cloudflare. Só o `sync-worker.js` mudou: precisa publicar de novo.

---

## [2.33.0] - 2026-12-21

### Adicionado

- **Troco no pagamento em espécie**: na janela Finalizar venda, quando a forma é Espécie (ou uma das duas formas é Espécie), aparece a caixinha **"Troco"**. Marcada, o caixa digita o valor recebido em espécie e o PDV mostra o troco na hora, com o valor recebido em destaque.
  - Se o valor recebido for menor que a parte em espécie, a venda não é finalizada e aparece um aviso.
  - O valor recebido e o troco ficam gravados na venda e aparecem no visor do PDV, na tela do cliente ("Recebido · Troco"), na notificação de venda, no detalhe da venda nas Métricas, no Histórico (ao passar o mouse na forma de pagamento), no Excel e no log.
  - A Editar venda mostra o troco e permite corrigir ou tirar.
  - O troco não muda o valor da venda nem as Métricas. Serve de base para um futuro módulo de abertura e fechamento de caixa.
- **Produto avulso com categoria**: a janela do produto avulso (PDV, combo e ⊕ do Histórico) ganhou o campo opcional **"Categoria"**. Com categoria, o item conta nela nas Métricas e no Histórico (coluna e filtro).
  - No Histórico, o item ganha a etiqueta amarela **"Avulso"** ao lado do nome, a mesma do PDV.
  - Sem categoria, continua como "Produto avulso", como antes, e as vendas antigas não mudam.
  - Na Editar venda, o tipo e a categoria ficam num campo só ("Produto avulso · Games"), sem aumentar a linha.
  - Na linha do PDV, a categoria aparece ao passar o mouse.
  - Serviços avulsos continuam em "Serviços". Promoções não valem para avulsos, mesmo quando a promoção é da categoria escolhida.
- **Filtro "Produto avulso"** no Tipo do Histórico: mostra só as vendas de produtos avulsos. Combina com os outros filtros e com o saldo do rodapé.
- **Resumo diário automático no Telegram**, só para o gerente.
  - Todo dia às **22h** (horário de Brasília), um robô da loja envia o mesmo texto do "Copiar" do dia no Histórico, completo e sem os filtros da tela.
  - Às **6h**, se o dia mudou depois do envio (venda depois das 22h ou correção, também 2 dias para trás), o robô **edita a mensagem** e avisa com uma resposta curta: "Resumo de DD/MM atualizado".
  - Em Sistema, o bloco **"Resumo diário no Telegram"** (só o Gerente) mostra a situação e os últimos envios, e tem os botões "Escolher quem recebe" (quem tocou em "Iniciar" na conversa com o robô), "Enviar teste" e "Enviar resumo de hoje agora", além do passo a passo para ligar.
  - A chave do robô fica só no Cloudflare (segredo `TELEGRAM_TOKEN`). Precisa publicar o `sync-worker.js` novo e ligar os Cron Triggers `0 1 * * *` e `0 9 * * *`.
- **Explicações ao passar o mouse** (no toque, ao tocar) em Lucro bruto, Custo das mercadorias vendidas, Resultado do mês, Sobra de caixa, Aquisições e Saldo do dia/período. Cada uma diz o que o número desconta, para não somar duas vezes a mesma compra (lucro × dinheiro).

### Alterado

- **Cores alternadas nas linhas**: Estoque, Serviços, Histórico, Painel do Produto (Movimentações), Produtos parados, lista do fornecedor, Log de alterações, lista do PDV e tela do cliente.
  - No Histórico, cada venda é uma faixa. A venda de vários itens continua na caixinha dela, com o contorno, e alterna o fundo como as outras: duas vendas de vários itens seguidas ficam com cores diferentes. A alternância recomeça em cada dia.
  - O amarelo ao passar o mouse, as linhas que piscam e as linhas com cor própria (último item do PDV, combo, arquivado) continuam por cima.
- **Histórico: o cabeçalho da venda e da compra de vários itens não mostra mais "Editar venda" / "Editar compra"**. Tocar em qualquer parte continua abrindo a edição. A troca mantém o aviso "Desfazer troca".

### Corrigido

- **Editar venda no celular**: o preço (ex.: R$ 120,00) aparecia cortado no campo estreito.

---

## [2.32.1] - 2026-12-17

### Corrigido

- **Setas do teclado nas listas de resultados das buscas** (PDV, compra em lote, combo, editar venda, troca, Divulgações e serviço avulso): ↓ e ↑ marcam um resultado e Enter escolhe o marcado. Sem nada marcado, o Enter continua como antes (código de barras, resultado único).

---

## [2.32.0] - 2026-12-17

### Adicionado

- **Busca mais flexível em todo o app** (Estoque, PDV, Histórico, compras, combos, serviços, Divulgações): ignora acentos, "ç", hífen e pontuação ("audio" acha "Áudio", "usbc" acha "USB-C"); as palavras valem em qualquer ordem e em qualquer campo (nome, marca, código e **categoria**); o resultado mais provável vem primeiro. Quando nada é encontrado, aceita **um erro de digitação ou o plural** ("carregdor", "cabos") e mostra esses resultados normalmente. O código de barras continua exato, e no PDV o Enter não coloca sozinho um produto achado só pela aproximação (escolha na lista).
- **Novo motivo de saída: "Incorporado à loja"**, para quando a loja fica com unidades do estoque para uso próprio. Sem preço nem forma de pagamento; campo opcional "Para que vai ser usado".
  - Lança sozinha uma **despesa avulsa em Finanças** com o custo das unidades (o mesmo custo que o lucro usa). A despesa acompanha a saída: muda junto quando a saída é editada e some quando ela é excluída. Na lista de Despesas aparece com a etiqueta "Incorporado" e o botão "Ver no estoque".
  - Entra no **Resultado do mês** (linha "Incorporado à loja (do estoque)"), mas **não** na Sobra de caixa: o dinheiro já tinha saído na compra (Aquisições).
- **Notificação de venda**: tocar nela abre o Histórico no dia da venda, com a venda piscando. Se a venda ainda não sincronizou no aparelho, o app tenta de novo por alguns segundos.

### Alterado

- **Painel do Produto sem a aba "Registrar"**: as abas ficam Dados, Estoque, Movimentações e Fornecedores. A aba **Movimentações** (que agora aparece sempre) ganhou os botões **"+ Registrar entrada (compra)"** e **"− Registrar saída (baixa)"**.
- **"Registrar entrada" virou atalho da Nova compra em lote** em todo lugar (Painel do Produto, ações rápidas e "+ Entrada" do sino): abre a compra em lote com o produto no item 1, o último custo e o último fornecedor; dá para acrescentar outros itens. Quando o custo digitado é diferente da última compra, aparece embaixo do campo "Última compra: R$ …". Saíram as janelas "Registrar entrada" e "Confirmar entrada" (duas janelas a menos).
- **Métricas → Produtos parados em tabela**: colunas Produto · Última venda · Dias corridos · Valor de venda parado · Ações (**Divulgar**: põe o produto nas Divulgações da tela do cliente; "Na divulgação" tira). Ordem por gravidade: **nunca vendidos primeiro**, depois os com mais tempo parado. O total do card passa a ser o valor de venda parado (o custo fica no mouse). No celular, as linhas ficam empilhadas.
- **Log de alterações**: a venda mostra os itens vendidos ("2× Cabo USB-C, Fone A · Espécie"; combo com os itens entre parênteses); troca mostra o que foi devolvido e o que foi levado; "Venda editada" também lista os itens. Acima de 300 caracteres, termina em "… e mais N itens". O **"ver"** abre o Histórico no dia da venda com ela **piscando**.
- **Destaque padrão nos atalhos entre telas**: o que se abre pisca duas vezes em amarelo — Histórico → venda original e → movimentação no Painel, log → venda, notificação → venda, Métricas → Finanças (A receber), notificação de Pix → Pix recebidos (o bloco pisca) e despesa "Incorporado" → movimentação no estoque.
- **Histórico (PC e tablet)**: no rodapé do período, o "Saldo do período" fica numa linha própria, à direita, logo abaixo das Saídas.

---

## [2.31.0] - 2026-12-14

### Adicionado

- **Filtros no celular (Estoque e Histórico)**: a barra de filtros sai da tela e entra um botão **Filtros** ao lado da busca, com o número de filtros ligados ("Filtros 2"). Ele abre um painel de baixo para cima com os mesmos filtros em lista (Estoque: Categoria, Preço, Custo, Estoque, Movimentações e a ordem; Histórico: Tipo, Categoria, Pagamento, Valor e a ordem). No fim, **Aplicar filtros** (fecha) e **Limpar filtros** (zera e continua aberto). A lista atrás já muda enquanto os filtros são escolhidos.
- **Tela do cliente: a lista da venda rola com o dedo** (tela touch). Antes ela mostrava só os 9 itens mais novos e cortava o resto. Agora mostra todos, com uma barra fina e um esmaecido no pé quando há mais itens. Quando entra um item novo, a lista volta ao topo (o mais novo fica em cima), a não ser que o cliente tenha rolado nos últimos segundos; sem item novo, ela fica onde estava.

### Alterado

- **Métricas → Desempenho**: ficam 3 blocos (Faturamento, Lucro bruto e Margem); saiu o "Custo das vendas". Passar o mouse (ou tocar) no Lucro bruto mostra a conta: Faturamento − Custo das vendas = Lucro bruto.
- **Métricas → Desempenho, Aquisições e A receber**: os blocos ocupam o card por igual e o conteúdo fica centralizado. Os textos pequenos e cinzas (unidades, compras, "vendas − aquisições", "a cada R$ 100 em compras…" e a nota sobre o caixa) foram para o mouse, com um ⓘ ao lado do nome do bloco.
- **Métricas → Melhores datas**: o dia da semana sem maiúsculas ("Segunda-feira").
- **Métricas → Categorias × horário**: mais espaço entre as linhas, com uma linha fina entre elas.
- **Métricas → Formas de pagamento**: forma com R$ 0,00 não aparece.
- **Título curto quando não cabe**: se o título da tela quebrar em duas linhas (celular ou janela estreita), "Histórico de movimentações" vira **"Histórico"** (também "Controle de Estoque" → "Estoque" e "PDV · Ponto de venda" → "PDV").

### Corrigido

- **Finanças → Despesas**: espaço entre "Nenhuma despesa avulsa neste mês" e os botões.
- **Tela do cliente**: a etiqueta "Combo" (e "Promoção") aparecia cortada ("Com") quando o nome era longo. Agora só o nome encolhe; a etiqueta fica inteira.

---

## [2.30.0] - 2026-12-12

### Adicionado

- **Finanças** (nova tela, entre Métricas e Ajustes da Loja): o dinheiro da loja num lugar só, com seletor de mês (‹ ›) e o "olho" para esconder os valores.
  - **Resultado do mês**: Faturamento − Custo das mercadorias vendidas = Lucro bruto − Despesas da loja = **Resultado do mês**. Ao lado, o **Caixa do mês**: Faturamento − Aquisições − Despesas = Sobra de caixa. Faturamento e custo contam igual às Métricas (fiado entra no dia em que o dinheiro entra).
  - Gráfico dos **últimos 6 meses**: barras de lucro bruto e despesas, com o resultado de cada mês embaixo (verde ou vermelho) e os detalhes ao passar o mouse ou tocar.
  - **Despesas da loja**:
    - **Fixas** (aluguel, energia…): descrição e **valor base**; entram sozinhas todo mês. Se a conta do mês vier diferente, **Ajustar este mês** muda só aquele mês (e "Voltar ao valor base" desfaz). Mudar o valor base vale do mês em diante, sem mexer nos meses anteriores. **Encerrar** para de lançar depois do mês escolhido (e dá para voltar a lançar).
    - **Avulsas**: descrição, valor e data.
    - Sem categorias por enquanto. As despesas **não entram no Histórico nem no lucro das Métricas**: a conta com elas é o Resultado do mês.
  - **A receber**: a lista das vendas "A receber", com o botão Receber (só o Gerente dá baixa). O sino continua avisando; o cartão "A receber" das Métricas agora leva para cá.
  - Vieram de Ajustes da Loja: **Pix recebidos**, **Metas** e **Fornecedores**.
  - **Gestão do MEI (em breve)**: o antigo "Financeiro (em pausa)" com nome novo, as mesmas informações e um botão "← Finanças" para voltar.
  - **Quem vê**: Gerente, Administrador e **Só consulta** (só ver: sem botões, metas travadas, sem Pix recebidos e sem Gestão do MEI). O Caixa não vê.
- **Celular e tablet: menu ☰** no canto de cima, à esquerda, com todas as telas (PDV, Histórico, Estoque, Serviços, Métricas, Finanças, Ajustes da Loja e Sistema), o nível do aparelho, o Modo Faz-de-Conta e a versão. A barra de baixo continua com os 4 atalhos; no canto de cima, à direita, fica só o sino.
- **Métricas → Evolução no tempo: legenda clicável**: tocar num item mostra ou esconde a linha (Faturamento, Lucro, Aquisições e as metas). O eixo se ajusta às linhas na tela, o quadro do mouse mostra só as visíveis e a escolha fica guardada no aparelho. Pelo menos uma linha fica sempre visível.
- **Divulgações: arrastar para mudar a ordem**: alça ⠿ em cada produto (mouse e toque). A tela do cliente segue a nova ordem.

### Alterado

- **Combos mais simples**: os **Kits ("Monte seu Kit") saíram da interface**. O código continua guardado e funcionando, escondido, para voltar quando fizer sentido.
  - O bloco de Ajustes da Loja agora se chama **Combos**. **+ Novo combo** e editar um combo abrem **a mesma janela do combo avulso do PDV**, na ordem: nome → **valor total** → itens com a quantidade de cada um (− e +) → resumo com soma, custo, desconto e **lucro ou prejuízo**. Em Ajustes não tem a caixinha "salvar" (já é para salvar); o botão é "Salvar combo", e "Excluir combo" aparece ao editar.
  - Combos antigos com desconto em R$ ou % abrem com o valor total (soma − desconto) e passam a ser gravados com esse valor.
  - Um kit que ainda exista aparece como **"Kit (desativado)"**, só com a opção de excluir, e não aparece na busca do PDV.
  - Já prontos para quando os Kits voltarem (testados com os Kits ligados): **resumo de lucro por faixa** (desconto e lucro de "de R$ X a R$ Y", com alerta se a combinação de maior custo der prejuízo) e **etapas por categoria** (categorias inteiras + produtos específicos − exceções, com o filtro opcional "só itens até R$ X" e a contagem "Agora: N opções"). No PDV, a etapa do kit ganhou busca pelo nome.
- **Ajustes da Loja** ficou só com configurações: Categorias, Combos, Promoções, Divulgações, Inventário e Módulo Serviços.
- **Avisos → Estoque baixo**: os esgotados ficam no topo e, depois, do menor estoque para o maior (1, 2, 3…). Saiu a coluna "mínimo" (o estoque mínimo continua nos dados do produto, como critério para o aviso).
- **Gráfico de Evolução → quadro do mouse**: saíram as linhas "Meta de faturamento" e "Meta de lucro"; no lugar, um **✓ verde** à esquerda do valor de Faturamento ou de Lucro quando a meta daquele dia (ou mês) foi batida. As linhas pontilhadas das metas continuam no gráfico.
- **PDV no celular**: o botão de ações da venda virou **⋯** (era ☰), para não confundir com o menu novo.
- Celular: a engrenagem saiu do topo e as abas "Ajustes da Loja · Sistema" saíram das duas telas (tudo fica no menu ☰). No celular, o logo do cabeçalho passou para o topo do menu.
- Permissões: os textos de cada nível citam Finanças.

### Corrigido

- **Histórico no celular**: os valores do rodapé (Entradas, Pendências, Saídas, Saldo) saíam do quadro. Agora o nome fica em cima e o valor embaixo, e o ⊕ sobe junto com a altura do rodapé.
- **Aparelhos conectados no celular**: o texto (ex.: "Leitor de Pix") ficava espremido e passava por baixo dos botões. Agora os botões ficam numa linha própria, embaixo do texto.
- **PDV em telas de 360px**: o botão da câmera ficava cortado à direita do campo de leitura.

---

## [2.29.0] - 2026-12-12

### Adicionado

- **Metas** (novo bloco em Ajustes da Loja): metas de **faturamento** e de **lucro** para o **dia**, a **semana** (domingo a sábado) e o **mês**, numa tabela de 3 linhas × 2 colunas. Campo em branco = sem meta.
  - Embaixo de cada meta, quanto já foi feito no período atual e a porcentagem ("R$ 210,00 nesta semana · 70%"); meta batida fica verde.
  - A conta é a mesma das Métricas: fiado entra no dia em que o dinheiro entra e troca conta pelo valor líquido.
  - **Meta batida:** o aparelho que registrou a venda **comemora** (confete e um cartão "Meta batida!" com o valor feito e a meta) e os **outros aparelhos conectados recebem uma notificação**. Os outros aparelhos que estiverem abertos também comemoram quando a sincronização chega. Cada meta comemora **uma vez por período**.
  - Meta de **lucro**: a comemoração só aparece nos aparelhos que veem lucro (Gerente e Administrador), e a notificação não mostra o valor.
- **Métricas → Evolução no tempo:** as metas viram **linhas pontilhadas** (faturamento em azul, lucro em laranja), sempre de acordo com o período escolhido: gráfico por dia usa a meta do dia; gráfico por mês (períodos longos, como o ano) usa a meta do mês. O balão do gráfico mostra a meta de cada ponto, com ✓ quando foi batida.
- **Métricas → Desempenho:** quando o período escolhido é um dia, uma semana ou um mês, os cartões de Faturamento e Lucro bruto mostram a meta do período, a porcentagem e uma barrinha de progresso.

---

## [2.28.1] - 2026-12-11

### Corrigido

- **Ajustes da Loja ficava em branco** depois de ligar as Divulgações: ao tocar na chave de ligar/desligar, a página inteira "pulava" para baixo e o topo e os blocos sumiam da tela. A chave agora fica presa ao próprio lugar. A correção vale para todas as chaves desse tipo (Divulgações, Módulo Serviços, Modo Faz-de-Conta).

---

## [2.28.0] - 2026-12-11

### Adicionado

- **Divulgações na tela do cliente** (o "descanso de tela"): com o caixa livre há um tempo, a tela do cliente passa a mostrar produtos, **um de cada vez, em tela cheia**, como estão em Dados do Produto: foto grande, marca, nome e preço. Produto em promoção aparece com o preço riscado, o preço novo em vermelho e o selo da promoção.
  - Some na hora em que uma venda começa, quando o cliente toca na tela ou abre a consulta de preço, e volta depois de outro tempo com o caixa livre.
  - Novo bloco **Divulgações na tela do cliente** em Ajustes da Loja (Gerente e Administrador):
    - ligar/desligar;
    - **Começa com o caixa livre há**: 30 segundos, 1, 2 ou 5 minutos (padrão: 1 minuto);
    - **Cada produto fica na tela**: 5, 8, 12 ou 20 segundos (padrão: 8);
    - **lista de produtos** escolhida pela busca, que passa na ordem em que foi montada;
    - **Incluir sozinhos os produtos em promoção** (enquanto a promoção valer), depois dos da lista;
    - resumo de quantos produtos estão passando agora e botão **Mostrar agora na tela do cliente**, para conferir.
  - Produtos **sem foto, sem preço, esgotados ou arquivados** ficam de fora (a lista avisa o motivo). Máximo de 60 produtos por vez.
  - Se a foto não carregar (sem internet), aparece o logo da loja no lugar.
  - A escolha vale para todos os aparelhos (vai junto na sincronização).

---

## [2.27.0] - 2026-12-09

### Adicionado

- **Editar compra:** a compra é editada inteira, como a venda. Tocar numa compra (no Histórico ou no Painel do Produto) abre a janela da compra em lote no modo de edição:
  - data e fornecedor valem para a compra toda; dá para mudar quantidade e custo, acrescentar e tirar produtos;
  - botão **Excluir compra**;
  - aviso de que mudar uma compra antiga muda o custo (e o lucro) das vendas que já saíram dela;
  - se a quantidade ficar menor do que já foi vendido (estoque negativo), o app avisa e pede confirmação;
  - edição: Gerente direto; Administrador com a senha do gerente.
  - A entrada de um produto só (Registrar entrada) também é uma compra de 1 item. As compras antigas foram convertidas sozinhas.
- **Compra em lote:** itens numerados (**Item 1, Item 2…**) e resumo no fim da janela (ex.: "4 itens · 23 unidades · R$ 512,00").
- **Editar venda:** itens numerados e resumo de itens e unidades.
- **Histórico → rodapé do período:** setinha para **recolher e abrir** os totais (a escolha fica guardada no aparelho). Recolhido, o ⊕ do celular volta ao lugar de sempre.
- **Métricas → Calendário:** ponto amarelo nos **dias com pendência** (vendas com parte a receber em aberto), com legenda e "A receber" no balão do dia.
- **Métricas → detalhe de uma troca:** linhas **Total da compra nova** e **Crédito da troca**; a linha final virou **Total da troca**.
- **Sino → Estoque baixo:** o **estoque mínimo** ganhou uma coluna própria. Produto sem mínimo definido (0) não mostra nada ali; o selo "Esgotado" já basta.
- **Ilustrações** (desenhos originais nas cores do app) para o que não tem foto: **combo/kit** (caixa com produtos), **produto avulso** (pacote com etiqueta) e **serviço avulso** (prancheta). Aparecem no PDV e na tela do cliente.

### Alterado

- **Histórico, quem abre o quê:** só **vendas** (Editar venda) e **compras** (Editar compra) são editadas pelo Histórico. Inventário, perdas, ajustes e outras saídas: o toque abre o **Painel do Produto** na aba Movimentações, com a linha destacada em amarelo, e a edição é feita lá (toque e segure).
- **Saída com motivo "Venda"** (Registrar saída no Estoque) agora é uma venda de 1 item e abre a **Editar venda**. As antigas foram convertidas sozinhas. Na edição de movimentação, "Venda" saiu da lista de motivos.
- **Editar venda:** o aviso "Recebida em…" fica no lugar da forma de pagamento (as formas só voltam com **Desfazer recebimento**, já com "A receber" marcado). O aviso "Pendente" também desce para junto da forma de pagamento.
- **Histórico → linha "Recebido":**
  - selo **azul**;
  - sem categoria (só "-");
  - no lugar dos nomes dos itens, o link **Ver venda original**;
  - a busca por produto não acha mais essa linha: use o filtro **Tipo → Recebido**.
- **Histórico → rodapés** (do dia e do período), sempre nesta ordem: **Entradas · Pendências +R$ (recebidas) · Pendências R$ (em aberto) · Saídas · Saldo**. O saldo ficou com a letra um pouco maior.
- **Histórico → o "olho"** só mascara os valores do rodapé; o rodapé não some mais.
- **Histórico → bloco Troca:**
  - ordem fixa (não segue o "Ordenar"): **produtos devolvidos** primeiro, uma linha fina, depois **o que o cliente levou**;
  - os devolvidos aparecem **sem o "−"**, em cor neutra (voltam ao estoque);
  - o devolvido **com defeito** mostra a perda do custo em vermelho, logo abaixo dele;
  - o total do bloco continua vermelho com "−" quando a loja devolve dinheiro.
- **Métricas, nova ordem dos cartões:**
  - Evolução no tempo · Desempenho · A receber · Aquisições;
  - Calendário · Dia da semana + Melhores datas · Horários + Categorias × horário;
  - Produtos + Categorias mais vendidas · Formas de pagamento + Descontos;
  - Vendas · Produtos parados.
- **Métricas → Categorias × horário:** sem barras. Cada linha mostra a categoria com o total de vendas dela e, à direita, "melhor horário entre 18h e 19h".
- **Métricas → Calendário:** centralizado quando há um calendário só (mês).
- **Sino:** **Pagamentos pendentes** vem antes de Estoque baixo.
- **Estoque:** "estoque baixo" em **amarelo** (selo e número). "Esgotado" continua vermelho.
- **Painel do Produto → Dados:** o campo da foto agora se chama "Link da foto do produto (opcional)".

### Corrigido

- **Compra em lote:**
  - uma linha com quantidade ou custo, mas sem produto, era ignorada sem aviso. Agora o app avisa: "Item 2: escolha o produto ou tire a linha";
  - todo erro diz o número do item, marca o campo em vermelho e põe o cursor nele;
  - tirar o produto de uma linha apaga também o custo que tinha sido só sugerido.

---

## [2.26.0] - 2026-12-07

### Adicionado

- **Editar venda (a venda inteira é a unidade):**
  - Qualquer toque, simples ou longo, num item de venda do Histórico abre **"Editar venda"**. Não existe mais edição item a item de uma venda.
  - O Gerente edita direto; Administrador e Caixa, com a **senha do gerente**.
  - **Data e hora** da venda podem ser mudadas.
  - **Produto avulso e Serviço** com o rótulo certo, nome editável e seletor de tipo. Botões **+ Produto avulso** e **+ Serviço avulso**.
  - **Pagar com duas formas de pagamento.**
  - Preço diferente do cadastro fica registrado como **desconto ou acréscimo** (aparece nas Métricas).
  - Coluna **Custo un.** (só acesso total): editável em produto avulso e serviço; nos produtos do estoque mostra o custo do lote (só leitura).
  - Botão **Excluir venda**.
  - Venda paga mostra "Recebida em …" com **Desfazer recebimento** (Gerente).
  - Métricas → detalhe de uma venda: atalho **Editar venda**.
- **Fiado (A receber) num fluxo só:**
  - O fiado é feito só no PDV, com a forma **"A receber"** (a venda inteira ou uma parte, em venda paga com duas formas). O estoque sai no dia da venda.
  - **Sino → Pagamentos pendentes**: cada venda pendente com o botão **Receber** (só o Gerente). Ele escolhe a forma real (Espécie, Pix, cartões ou Outros) e a data e hora do recebimento (sem datas futuras). O valor é sempre o total pendente, sem pagamento parcial. A venda original não é alterada: o recebimento fica guardado à parte.
  - Saídas antigas com o motivo "A receber" aparecem na mesma lista, com o mesmo Receber (o valor recebido é informado).
  - O dinheiro conta (faturamento, lucro, saldo e forma de pagamento) **no dia em que entra**. Numa venda dividida, a parte paga conta no dia da venda.
  - **Histórico:** no dia do recebimento, uma linha **"Recebido"** (ex.: "Venda de 27/11 (2 itens) · Pix · +R$ 27"); tocar nela leva à venda original. A venda fica com o selo **Pendente** até ser paga e depois aparece como Venda, com "recebida em …".
  - **Rodapé do dia:** "Pendências R$ xx" à direita do saldo no dia da venda (não somadas) e "Pendências +R$ xx" no dia do recebimento (somadas ao saldo).
  - **Métricas:** novo cartão **A receber** (total, quantas vendas e a mais antiga). Só aparece se houver pelo menos R$ 0,01 pendente.
  - **Excel e Copiar:** a venda pendente fica marcada e o recebimento é uma linha própria. No Excel, o valor, o custo e o lucro de cada linha são o que contou naquele dia.
  - Filtro **Tipo → Recebido** no Histórico.
- **Faxina (uma vez):** no sino, **Vendas para conferir** (só o Gerente) lista as vendas "quebradas" por edições antigas (itens da mesma venda com data, hora ou pagamento diferentes). Abrir, conferir e salvar deixa a venda inteira de novo.
- **Histórico → rodapé do período:** fixo embaixo da lista, com Entradas, Saídas, Saldo do período ("Saldo no dia" quando o período é um dia) e Pendências. Segue os filtros ativos. No celular fica acima da barra de navegação (o ⊕ sobe um pouco). Com o "olho" fechado, o rodapé some inteiro.
- **Métricas → Calendário** (logo depois de Desempenho): cada dia colorido pelo número de vendas, em 5 tons de azul; passar o mouse ou tocar mostra vendas e faturamento (e o lucro, só para acesso total). Mês: um calendário grande. Ano ou período longo: mini calendários lado a lado. Semana e dia: não aparece.
- **Sistema → Aparelhos conectados:** botão **Permissões** à esquerda de "Remover", com uma janela que explica o que cada nível pode e não pode fazer.

### Alterado

- **Movimentação avulsa:**
  - O ⊕ do Histórico só **cria** ("Nova movimentação avulsa"), numa janela igual à "Editar venda": tabela de itens com a coluna Custo, vários itens e serviços do cadastro (produtos do estoque continuam pelo PDV).
  - Dica: "Para movimentações únicas sem cadastro em estoque / sistema."
  - Toda movimentação avulsa agora é uma **venda** (as antigas foram convertidas sozinhas) e é editada pela "Editar venda".
- **Troca:** tocar mostra só **Desfazer troca** (apaga o bloco inteiro; Gerente direto, outros com a senha do gerente).
- **Rodapé do Histórico:** a troca conta pelo **valor líquido**: diferença paga pelo cliente = Entrada; troco = Saída; troca elas por elas = nada.
- **Toque longo** continua só para o que não é venda (compras, inventário e saídas manuais).
- **Métricas → Categorias × horário** virou uma lista simples com o horário de pico de cada categoria (ex.: "Fones · pico entre 10h e 11h · 4 vendas").
- **Sistema**, nesta ordem: Modo Faz-de-Conta · Nível de acesso · Notificações de venda · Leitor de Pix (só no celular) · Aparelhos conectados · Sincronização na nuvem e Backup · Senha do gerente / do administrador.
  - **Modo Faz-de-Conta** saiu de Ajustes da Loja e é o primeiro bloco do Sistema.
  - **Sincronização e Backup** viraram um bloco só, com os botões Sincronizar, Baixar backup, Restaurar backup, Cópias diárias e Desconectar.
  - **Cópias diárias** abrem numa janela, com um botão de baixar em cada dia.
  - O bloco **Leitor de Pix (Android)** não aparece no PC.
- **Ajustes da Loja:** **Pix recebidos** é o primeiro bloco.

### Removido

- Janela "Editar movimentação avulsa" (a edição é pela "Editar venda").
- Motivo **"A receber"** em Registrar saída e na edição de saídas (os registros antigos continuam aparecendo e são recebidos pelo sino).
- Janela antiga "Recebimentos pendentes" do Estoque (o botão agora abre o Receber, só para o Gerente).

---

## [2.25.0] - 2026-12-07

### Adicionado

- **Devolução / troca no Estoque** (botão ⊕, só no aparelho **Gerente**), numa janela própria, parecida com a Compra em lote:
  - Data da troca, busca por nome ou código de barras (câmera no celular), "+ Adicionar item" e, em cada item, **"Produto avariado / defeito?"**.
  - O crédito começa pelo preço atual e pode ser mudado.
  - **Próximo** pergunta: **Trocar em outro produto** (a compra nova é feita ali mesmo e o crédito abate o total) ou **Finalizar troca**.
  - "Finalizar troca" usa a mesma janela do "Finalizar venda". Sobrando crédito, o troco sai em **Espécie** ou **Pix**; **Vale-Troca** aparece em cinza ("Em breve").
  - Produto com defeito volta como **Devolução** e sai na hora como **"Perda / avaria"**, no mesmo bloco do Histórico: o estoque fica igual e o custo aparece como perda.
  - Uma venda em andamento no PDV não é afetada pela troca feita no Estoque.
- **Montar combo avulso → "Deseja salvar esse combo nos Ajustes da Loja?"**: o combo salvo (com itens avulsos, se houver) pode ser vendido de novo pela busca do PDV.
- **Sino:**
  - Foto do produto no PC.
  - Novo botão **Arquivar produto**: o produto sai do Estoque e dos alertas até ser desarquivado.
- **Estoque:**
  - Filtros por faixa ("entre n e n"): **Preço, Custo, Estoque e Movimentações**.
  - Ordenar por **Custo**.
- **Painel do Produto → Dados (PC):** foto grande à esquerda, com o link logo abaixo. A foto acompanha o link enquanto você digita.
- **Código de barras de 13 dígitos** aparece no formato **0 000000 000000** (os de outro tamanho e os com letras ficam como estão). É gravado sem os espaços, e a busca acha com ou sem espaços.
- **Métricas:**
  - Novo cartão **Categorias × horário**: mapa de quando cada categoria vende mais.
  - Na lista "Ver todas as vendas", o detalhe de uma venda tem **← Voltar para todas as vendas**.
- **Histórico:** categoria **"Produto avulso"** no filtro.

### Alterado

- **PDV:**
  - A **Devolução saiu do PDV** (botão, F6 e menu ☰).
  - No caixa livre, **Iniciar venda** fica grande e centralizado (para Caixa e Administrador, é o único botão).
  - "Montar combo" virou **"Montar combo avulso"**. Durante a venda, o botão ao lado de Desconto/acréscimo se chama "Combo avulso", para caber.
  - No celular, a lista da busca abre **para baixo** e o campo sobe para o alto da tela.
- **Sino:**
  - Saiu o "Marcar como lido".
  - **Dispensar** agora some com o alerta até o produto ser reposto e ficar baixo ou esgotar de novo (antes, se esgotasse de novo, continuava dispensado).
  - "Me lembre em" continua igual.
- **Esgotado:** no Estoque e no sino aparece só o selo "Esgotado", sem o número 0.
- **Estoque:**
  - Todas as linhas têm a mesma altura (com ou sem marca/modelo).
  - Filtro **Categoria com caixinhas** (várias de uma vez).
  - A busca ficou numa linha própria, acima dos filtros.
- **Métricas:**
  - **Descontos** virou um cartão pequeno à direita de **Formas de pagamento**.
  - "Dias da semana" virou **"Desempenho por dia da semana"**.
  - Nova ordem: Formas de pagamento, Descontos, Desempenho por dia da semana, Melhores datas, Produtos mais vendidos, Categorias mais vendidas, Horários de maior movimento, Categorias × horário.
- **Avisos de venda (push):** o aparelho que estava desligado não recebe, ao ligar, os avisos atrasados (mais de 10 minutos). Para o serviço de push nem guardar esses avisos, mudar `'TTL': '43200'` para `'TTL': '600'` no Worker (ver instruções da versão).

### Removido

- Botão "Marcar como lido" dos alertas de estoque baixo.

---

## [2.24.0] - 2026-12-05

### Adicionado

- **PDV → Devolução e troca.** No caixa livre, três botões grandes logo abaixo do campo de leitura: **Iniciar venda** (F2), **Montar combo** (só Gerente) e **Devolução** (F6).
  - Em Devolução, cada produto lido vira **crédito** pelo preço atual. O valor do crédito pode ser mudado (✎); no modo Caixa, isso pede a senha do gerente.
  - **Próximo** passa para a compra nova: o crédito abate o total. Dá para voltar e devolver mais itens.
  - Se o crédito for maior que a compra, a sobra é **troco**, devolvido em Espécie ou Pix (escolhido ao finalizar). "Só devolver" devolve tudo como troco.
  - O produto devolvido **volta ao estoque** (entrada com o selo **Devolução**, pelo custo médio do produto). O gerente avalia depois e, se for o caso, registra a saída "Perda / avaria".
  - No Histórico, a troca fica num bloco só: o valor grande é o que entrou (ou saiu, se houve troco) e, embaixo, "Crédito de R$ X".
  - Nas Métricas, a devolução estorna a venda: tira o faturamento e o lucro do item devolvido. A parte paga com crédito aparece como forma de pagamento **"Crédito de troca"**.
  - A tela do cliente mostra os itens devolvidos, o crédito e o valor a pagar ou o troco.
- **Ajustes da Loja → Fornecedores.** Para cada fornecedor: produtos comprados, número de aquisições, unidades, **gasto total** e **lucro** das vendas desses produtos. Tocar abre os detalhes por produto e por compra.
  - O lucro segue o lote (FIFO): cada unidade vendida conta para o fornecedor da compra de onde ela saiu.
  - Compras sem fornecedor aparecem juntas em "Sem fornecedor informado".
- **Estoque:** miniatura da foto ao lado do nome, como em Serviços. Sem foto, um quadrado tracejado (no Estoque e em Serviços) mantém os nomes alinhados.
- **Compra em lote:** "Estoque mínimo" e **código de barras** (câmera, gerar código da loja e imprimir etiqueta) no cadastro de produto novo.
- **Histórico:** filtro **"Pendente"** no Tipo (vendas com pagamento A receber e os "A receber" antigos ainda não recebidos) e opção **"Devolução"**.

### Alterado

- **Campos de busca** maiores e iguais em todas as telas (Estoque, Serviços, Histórico, combos, kits, compra em lote e editar venda), com **×** para limpar.
- **Histórico:** Tipo, Categoria e Pagamento viraram listas de **caixinhas** (dá para marcar várias). O filtro mostra quantas estão marcadas, ex.: "Tipo (2)", e tem o botão "Limpar". Valor, Ordenar e Mais recentes continuam como estavam.
- **Histórico:** o botão **Excel** subiu para a linha do período, ao lado do olho.
- **Compra em lote:** saiu o botão **+** ao lado do produto. O produto novo é cadastrado pela opção "Cadastrar novo produto" da lista, que agora aparece já ao tocar no campo. O cadastro tem o mesmo visual do "Novo produto".
- **Inventário:** o grupo **"Já cadastrados no Estoque"** vem do próprio Estoque (nome, marca e preço atuais; quantidade = entradas de inventário). Entram também os produtos com entrada de inventário feita fora da lista. Tocar abre o Painel do Produto.
- Venda com troca não abre a "Editar venda" inteira: cada item é editado com toque longo.

### Removido

- Motivo **"Devolução"** em Registrar saída: a devolução agora é feita pelo PDV (registros antigos continuam como estão).

---

## [2.23.1] - 2026-12-01

### Corrigido

- Histórico: o botão de copiar de cada movimentação fica **sempre visível no celular** (e em qualquer tela estreita, até 900px). Só no computador de tela larga ele aparece ao passar o mouse.

---

## [2.23.0] - 2026-12-01

### Adicionado

- **PDV → Montar combo** (só no aparelho **Gerente**; Administrador não tem, e some no modo Caixa): combo único para a venda, que não fica salvo em Ajustes da Loja.
  - O gerente dá o nome e o **valor total** e inclui produtos do estoque, serviços e itens avulsos (com custo opcional, ex.: peça reaproveitada sem custo), com − e + para a quantidade.
  - Só o gerente vê, no fim da lista: soma dos itens, custo total, diferença para a soma e **lucro estimado** (com aviso de prejuízo).
  - No PDV e na tela do cliente aparecem o nome e o valor do combo; os itens ficam recuados e **sem preço para o cliente**.
  - No Histórico aparece como "Combo", em uma linha só, como os outros combos.
- **PDV → acréscimo**: o botão **%** de cada item virou **±**, e "Aplicar desconto" virou **"Desconto ou acréscimo" (F8)**. A janela tem a escolha **Desconto | Acréscimo**, em R$ ou %.
  - No modo Gerente/Administrador o acréscimo vale direto; no modo Caixa pede a senha do gerente.
  - O item mostra "+R$ X" embaixo do total, e os totais ganham a linha "Acréscimos".
  - A tela do cliente **não mostra o acréscimo**: o item já aparece com o preço final.
  - No Histórico, o item aparece com o preço ajustado e, em letra pequena, o valor acrescentado.
- **PDV → tecla Esc**: com texto na busca, limpa a busca; com venda em andamento, cancela a venda (com a confirmação de sempre quando há itens); depois de uma consulta de preço, limpa a tela. O botão "Cancelar venda" mostra a tecla Esc. Com uma janela aberta, o Esc fecha a janela (com a pergunta de alterações não salvas, quando houver) e não mexe na venda.
- **Histórico → copiar cada movimentação**: ícone de copiar em cada venda ou movimentação (no computador aparece ao passar o mouse). Copia só aquela venda, no formato para WhatsApp.
- **Histórico → ⤓ Excel**: baixa uma planilha .xlsx com o que está na tela (período e filtros). Aba **Movimentações** (data, hora, movimentação, produto, marca, categoria, quantidade, valor, custo, lucro, pagamento e observação; com filtro e cabeçalho fixo) e aba **Resumo** (faturamento, custo, lucro, margem, aquisições, por forma de pagamento e por dia). No modo Caixa, sem custo e sem lucro.
- **Venda "A receber" → selo amarelo "Pendente"** no Histórico (também quando só uma das duas formas é "A receber"). Volta a "Venda" quando o gerente troca a forma de pagamento na edição da venda. Por enquanto a venda pendente continua contando no faturamento (decisão do gerente pendente).

### Alterado

- **Formato do texto copiado** (copiar o dia e copiar a movimentação): `Nome · R$ PREÇO (+R$ LUCRO) [R$ CUSTO] · Pagamento`. O total do dia também traz o custo entre colchetes. No modo Caixa continua sem lucro e sem custo.
- **Painel do Produto**: abas na ordem **Dados · Estoque · Registrar · Movimentações · Fornecedores** (o toque simples continua abrindo em Estoque). Trocar de aba com alterações não salvas pergunta "Descartar alterações?".
- **Datas**: nenhuma movimentação aceita **data no futuro** (finalizar venda, movimentação avulsa, editar venda e movimentação, registrar entrada e saída, compra em lote). O calendário já não deixa escolher.
- **Notificações**: venda lançada com **data anterior a hoje** não avisa os outros aparelhos (continua no log).
- **Movimentação avulsa**: com quantidade 1, a linha de total some; saíram as dicas de custo e da observação; a ordem ficou Quantidade/Valor/Custo → **Observação** → Data/Hora → **Forma de pagamento** por último.
- **Avisos (toasts)**: maiores e no centro da tela.
- **Métricas**: "Evolução no tempo" no topo; Faturamento, Custo das vendas, Lucro bruto e Margem dentro do cartão **"Desempenho"**.
- **Métricas → Produtos parados**: a data do Inventário não conta mais. Os dias contam a partir da última venda ou da compra (Aquisição). Produto que só tem a entrada de Inventário e nunca foi vendido sai do cartão.
- **Estoque**: com estoque 0, o selo diz **"Esgotado"** (antes "estoque baixo"). O mesmo nos Pontos de atenção e no aviso.
- **PDV (computador)**: mais espaço nas bordas (40px) e conteúdo alinhado ao topo. Em telas mais baixas os botões ficam um pouco mais compactos, para "Finalizar venda" caber.

---

## [2.22.0] - 2026-11-30

### Alterado

- **Modais com alterações não salvas**: fechar pelo ×, por "Cancelar" ou tocando fora agora pergunta **"Descartar alterações?"**, com as opções **Continuar editando** e **Descartar**. Sem alterações, fecha direto como antes. Vale para os modais de cadastro e edição (produto, painel do produto, serviço, combo e kit, promoção, compra em lote, inventário, movimentação avulsa, editar movimentação, editar venda, registrar entrada e saída, teto do MEI).
- **Clicar fora do modal**:
  - no **computador** (mouse), não fecha mais: o modal balança de leve para mostrar que continua aberto. Para fechar, use o × ou "Cancelar".
  - no **celular e tablet** (toque), continua fechando como antes, com a mesma pergunta se houver alterações não salvas.
- **Salvar fecha o modal** e mostra o aviso de salvo. O painel do produto (aba Dados) também passa a fechar depois de "Salvar".
- **Histórico em ordem de hora**: dentro de cada dia, as movimentações seguem a hora. "Mais recentes ↓" mostra a última hora no alto; "Mais antigos ↑", a primeira. Antes, dentro do dia a ordem era a do cadastro dos produtos, e o botão só invertia a ordem dos dias. Registros antigos sem hora ficam no fim do dia.
- **Editar venda (Gerente)**: agora dá para trocar a **data e a hora** da venda. Todos os itens da venda mudam juntos. Data no futuro não é aceita.
- **Finalizar venda**: ao lado da data, um campo de **hora** (já vem com a hora atual). Para lançar uma venda de outro dia, ajuste a data e a hora ali.
- **Movimentação avulsa**: também ganhou o campo de hora ao lado da data.
- Compras, entradas e saídas registradas com a data de hoje passam a guardar a hora, para ficarem na ordem certa no Histórico.
- **Formas de pagamento iguais em todas as telas**: Espécie, Pix, **Cartão de débito**, Cartão de crédito, **A receber** e Outros — no PDV (atalhos 1 a 6 no teclado), venda com duas formas, movimentação avulsa, editar venda, editar movimentação, registrar saída, recebimento e filtro do Histórico. Na tela de recebimento, "A receber" não aparece.
- **Outros**: ao escolher, abre um campo para escrever qual foi (ex.: transferência, vale, permuta). É obrigatório. O texto aparece no Histórico embaixo do selo da venda, no "Copiar o dia" e no log.

---

## [2.21.0] - 2026-11-30

### Alterado

- **Histórico → observação**: sem o destaque amarelo e sem "Obs.:". O texto aparece simples, logo abaixo do nome do item (ou do "N itens" da venda).
- **Movimentação avulsa**: "Houve custo?" fica à direita de Quantidade e Valor, menor, com o campo do custo embaixo. Em telas estreitas, fica empilhado. Também ganhou espaço entre a forma de pagamento e a Observação.
- **Aparelhos conectados**: o **Leitor de Pix** aparece logo abaixo do celular que o usa, como "filho" dele, e sempre com o ícone de celular.
  - Vale para o leitor ligado pelo botão "Ligar o leitor de Pix neste celular" a partir desta versão. O leitor que já está conectado continua solto na lista até ser ligado de novo: no celular do gerente, toque mais uma vez em "Ligar o leitor de Pix neste celular" (ele continua sendo o mesmo leitor, não duplica).
  - Precisa publicar o novo `sync-worker.js` no Cloudflare.
- **PDV**: os itens de um combo ou kit aparecem de cima para baixo, na ordem em que entraram (do primeiro ao último), logo abaixo do combo. O cabeçalho do kit diz "no kit" (antes dizia "no combo"). A tela do cliente segue a mesma ordem.
- **Ajustes da Loja**: nova ordem — Categorias de produtos, Combos e Kits, Promoções e o resto como estava.
- **Pix recebidos** saiu de Ajustes da Loja e foi para **Sistema**, logo abaixo do Leitor de Pix. O botão "Abrir App" da notificação de Pix agora abre Sistema.
- **Montar kit (PDV)**: as etapas aparecem como uma trilha de texto (Console › Joysticks (opcional) › … › Resumo), em vez de cartões. Etapa feita fica com ✓, etapa pulada fica riscada, e dá para tocar numa etapa para voltar a ela.

### Como colocar no ar

1. **Cloudflare → Worker `china-sync`**: substitua pelo novo `cloudflare/sync-worker.js` e clique em **Deploy**.
2. **GitHub**: envie `index.html`, `app.js`, `styles.css`, `sw.js` e `CHANGELOG.md`. Não precisa de APK novo.

---

## [2.20.1] - 2026-11-28

### Corrigido

- **Tela do cliente**: quando o combo ou kit custa **mais** que a soma dos itens (ganho de margem), o cliente não vê mais o acréscimo. Some a linha "+R$ … no kit" e o preço de cada item do combo; aparecem só o nome e a quantidade dos itens, e o preço do combo. Descontos e promoções continuam visíveis. Na tela do vendedor nada muda.

---

## [2.20.0] - 2026-11-28

### Adicionado

- **Combos e Kits** (em teste): ao criar um combo, o app pergunta **"Que tipo de combo vai ser criado?"**
  - **Produtos predefinidos**: é o combo que já existia. Os itens são sempre os mesmos; o app mostra a soma e você aplica um desconto em R$ ou em %.
  - **Monte seu Kit**: o kit tem etapas (ex.: Cabo, Fonte, Capinha), cada uma com as opções que o cliente pode escolher, e um preço único. Uma etapa pode ser opcional. No PDV, ao digitar o nome do kit, abre a janela **"Montar kit"**, que passa etapa por etapa. Dá para escolher tocando ou lendo o código do item. No fim, o kit entra na venda com o preço único.
  - Este é um primeiro formato, para testar na loja. O comportamento dos dois tipos pode mudar depois do uso real.
- **PDV: item avulso na venda**. Na busca do PDV, digite **"Adicionar produto avulso"** ou **"Adicionar serviço avulso"** (ou só "avulso") e aperte Enter. Abre a mesma janela da movimentação avulsa do Histórico, e o item entra na venda junto com os produtos do estoque. Assim uma venda só junta itens do estoque e itens fora dele, e as Métricas contam tudo como uma venda.
- **Observação nas movimentações**: ao editar uma movimentação (ou a venda inteira, ou uma movimentação avulsa), dá para escrever uma observação. Ela aparece no Histórico, abaixo da venda ou da compra, e não muda o estoque nem os valores.
- **Métricas → Aquisições**: cartões com o **Total em aquisições** (e em quantas compras), o **Caixa do período** (vendas − aquisições) e o **Retorno das compras** (quanto de lucro as vendas trouxeram para cada R$ 100 em compras).
- **Métricas → Evolução no tempo**: nova linha tracejada de **Aquisições**, junto do faturamento e do lucro.

### Alterado

- Ajustes da Loja: "Combos" passou a se chamar **"Combos e Kits"**.
- **Histórico**: o combo (ou kit) aparece como **um item só**, com o preço do combo. O desconto aparece em letra pequena embaixo (ex.: "−R$ 5,00 no combo"), e os itens do combo aparecem em letra pequena abaixo do nome.
  - O desconto do combo **não conta mais como saída** no saldo do dia: ele já está descontado das entradas.
  - Os itens do combo não são mais editados nem excluídos um a um. Tocar e segurar o combo **exclui o combo inteiro**: os itens voltam ao estoque e o desconto sai junto. No Gerente, tocar no combo continua abrindo a edição da venda.
  - "Copiar o dia" também mostra o combo numa linha só.
- Métricas → Vendas: o combo conta como 1 item ("2 itens · Pix").
- **Tela do cliente**: os itens do combo aparecem recuados logo abaixo do combo, com o preço e o desconto do combo, igual ao PDV.
- Código de barras (produto, painel do produto e serviço): "Gerar código da loja" e "Imprimir etiqueta" viraram **botões com ícone**: **+** gera o código e a **impressora** imprime a etiqueta. No celular, o botão da câmera também virou ícone.
- **Configurações no celular**: duas abas no topo, **Ajustes da Loja | Sistema**, iguais às abas Produtos | Serviços do Estoque.

### Removido

- O selo "Arquivado" não aparece mais no Histórico: essa informação só importa no Estoque.

---

## [2.19.0] - 2026-11-27

### Adicionado

- **Leitor de Pix (Android)**: o app China Engine instalado no celular do gerente lê as notificações de **Pix recebido da CAIXA** e avisa a loja. Lê só o **valor** e a hora; o nome de quem pagou **nunca** é guardado nem enviado. Outros bancos (como InfinitePay) entram numa próxima versão, depois de vermos como são as notificações deles.
  - Se já existe uma venda no Pix com o mesmo valor (até 15 minutos antes), o Pix é **conferido sozinho** e ninguém é avisado.
  - Se não existe, os aparelhos de acesso total recebem a notificação **"Novo Pix: R$ X"** com os botões **"Abrir App"** e **"Já registrei"** (dispensa o Pix).
- **Ajustes da Loja → Pix recebidos**: lista dos Pix lidos nos últimos 7 dias. Os que estão para conferir têm **"Inserir venda"** (abre o PDV já marcado com aquele Pix e com o pagamento no Pix) e **"Dispensar"**. Se o total da venda for diferente do valor do Pix, o app pergunta antes de concluir. "Abrir App" na notificação cai direto nesta tela.
- **Sistema → Leitor de Pix (Android)**: botão **"Ligar o leitor de Pix neste celular"** (pede a senha do gerente). Ele gera uma chave própria para o leitor e a entrega ao app Android, sem digitar nada. O leitor aparece em "Aparelhos conectados" como **Leitor de Pix** e pode ser removido como qualquer aparelho.
- Novo nível **Leitor de Pix**: só pode avisar Pix recebidos. Não lê produtos, vendas nem a lista de aparelhos.
- Tela **Leitor de Pix** no app Android, com o passo a passo das permissões (acesso às notificações, "Permitir configurações restritas", bateria sem restrições e início automático no HyperOS/Xiaomi), o último Pix lido e o botão **"Enviar um teste"**.
- **Curtir venda**: a notificação de venda que chega nos outros aparelhos tem o botão **"Curtir"**. O aparelho que vendeu mostra a animação **"[Nome do aparelho] mandou um curtir pela venda!"**. Se o app estiver fechado, chega como notificação e a animação aparece quando o app for aberto. Cada aparelho curte uma venda só uma vez.
- Log: Pix recebido, conferido, registrado, dispensado, teste do leitor e curtidas.

### Como colocar no ar

1. **Cloudflare → Worker `china-sync`**: substitua o código pelo novo `cloudflare/sync-worker.js` e clique em **Deploy**. A tabela dos Pix é criada sozinha.
2. **GitHub**: envie os arquivos do site (`index.html`, `app.js`, `styles.css`, `sw.js`, `CHANGELOG.md`) e os arquivos da pasta `android/`.
3. **Novo APK**: em **Actions → App Android → Run workflow**, informe a versão (ex.: `1.1.0`). Baixe o APK em **Releases** e instale por cima do atual, no celular do gerente.
4. **No celular do gerente** (Poco X6 Pro):
   1. Abra o China Engine → **Sistema → Leitor de Pix → "Ligar o leitor de Pix neste celular"** e digite a senha do gerente. A tela do leitor abre já conectada.
   2. **Acesso às notificações**: toque no botão e ligue o China Engine. Se o Android disser que é uma "configuração restrita": vá em **Informações do app → ⋮ (canto de cima) → Permitir configurações restritas** e tente de novo.
   3. **Bateria**: escolha **Sem restrições**.
   4. **Início automático** (HyperOS): ligue para o China Engine.
   5. Toque em **"Enviar um teste"**. O teste aparece no log, em Sistema.
5. Faça um Pix de teste (ex.: R$ 0,50) para a conta da loja e veja a notificação chegar nos outros aparelhos.

---

## [2.18.1] - 2026-11-25

### Alterado

- Métricas → Vendas: venda com vários itens aparece como **"Vários"**, com a quantidade de itens ao lado da forma de pagamento (ex.: "4 itens · Pix"). Os nomes dos produtos aparecem ao tocar na venda. Venda de um item só continua com o nome dele, e venda de combo com o nome do combo.

---

## [2.18.0] - 2026-11-25

> **Importante:** publique no Cloudflare a versão nova de `cloudflare/sync-worker.js` (a tabela do log é criada sozinha).

### Adicionado

- **Log de alterações** (Sistema → Aparelhos conectados → "Log de alterações", para Gerente e Administrador): uma tabela, linha a linha, com as colunas Data · Hora · Aparelho · Tipo · Ação · Detalhe · Valor, do mais recente para o mais antigo. Tem filtros por aparelho, tipo e dia, 50 linhas por vez ("Carregar mais") e o link "ver" nas vendas, que abre o Histórico daquele dia.
  - **Vendas:** PDV (itens, forma de pagamento e combo), Registrar saída, recebimentos de "a receber", movimentações avulsas, vendas editadas.
  - **Estoque:** entradas, compras em lote e saídas que não são venda.
  - **Cadastros e edições:** produtos criados, editados (com o preço antes → depois), arquivados e excluídos; serviços; movimentações editadas (antes → depois) e excluídas.
  - **Ajustes da loja:** combos, promoções (ligar, desligar, criar, editar, excluir), categorias, inventário e Módulo Serviços.
  - **Segurança:** senha errada no app, modo Caixa ligado e volta ao modo Gerente/Administrador, senhas criadas ou trocadas, backup restaurado, aparelho desconectado. O Worker registra sozinho: aparelho conectado (com a senha ou pelo código), código de conexão gerado, código errado, tentativa de acesso com senha errada, nível alterado e aparelho removido. Tentativas repetidas em 1 minuto contam como uma linha, para ninguém encher o log.
  - **Sistema:** backup baixado, Modo Faz-de-Conta ligado e desligado (o que é feito dentro dele não entra).
  - **Bloqueios:** o log não pode ser apagado nem editado pelo app. O que tem mais de 1 ano sai sozinho.
  - **Como funciona:** cada ação é anotada na hora, numa fila do próprio aparelho, e vai para o Worker logo depois da sincronização. Sem internet, fica guardada e sai quando a conexão voltar. O nome do aparelho vem da conexão, não do que o aparelho envia. O log fica numa tabela própria no Worker, então não pesa nos dados da loja, na sincronização nem no backup.

### Alterado

- Ordem do menu (lateral e barra inferior): PDV · Histórico · Estoque · Serviços · Métricas · Ajustes da Loja · Sistema.

### Notas técnicas

- Worker: tabela `log` (id, quando, recebido, aparelho_id, aparelho_nome, tipo, acao, detalhe, valor, ref), rotas `POST /log` (qualquer aparelho conectado; ignora repetidos) e `GET /log` (Gerente/Administrador). Sem rota de exclusão; limpeza automática de 365 dias.
- App: `registrarLog(tipo, acao, detalhe, valor, ref)`, fila em localStorage `chinatown_log_fila` (até 1.000), enviada por `logEnviar()` depois de cada sincronização.

---

## [2.17.0] - 2026-11-25

### Adicionado

- **Códigos da loja:** códigos de barras próprios para serviços (ex.: Fichas de jogo) e para produtos sem código na embalagem. Com a etiqueta impressa, basta "bipar" no PDV: o serviço ou produto entra na venda (com o caixa livre, a venda já começa). Cada leitura soma 1 unidade.
  - **Serviços:** novo campo "Código de barras" no cadastro, com "Gerar código da loja" e "Imprimir etiqueta".
  - **Produtos:** os mesmos dois botões abaixo do código de barras (Novo produto e aba Dados do Painel do Produto).
  - **Etiqueta pequena** (50 × 30 mm) com o nome e o código, aberta direto na janela de impressão.
  - Os códigos têm 12 números e começam com "29", a faixa que o padrão GS1 reserva para uso interno das lojas, então não colidem com códigos de fábrica. São impressos em Code 128, lido pelos leitores USB e pela câmera.
  - O app não deixa o mesmo código em dois itens (produto ou serviço).

---

## [2.16.0] - 2026-11-25

### Adicionado

- **Combos** (Ajustes da Loja → Combos): produtos e serviços vendidos juntos.
  - No PDV, digitar o nome do combo (ou escolher na lista da busca) coloca todos os itens na venda, cada um baixando o seu estoque. Serviços do combo não mexem no estoque.
  - Preço: a soma dos itens ou um preço próprio, para mais ou para menos. A diferença aparece como **"Ajuste do combo"**: no PDV, no cabeçalho do combo e na linha "Combos" dos totais; no Histórico, como uma linha da venda; nas Métricas, entra no faturamento e no lucro, mas não conta como item nem categoria.
  - Tirar um item do combo, ou baixar a quantidade dele, desfaz o combo (os outros itens ficam pelo preço normal). O × no cabeçalho do combo tira o combo inteiro.
  - Itens de um combo não recebem promoção automática: o preço do combo é o que vale.
- **Editar uma venda inteira** pelo Histórico (só o Gerente, sem pedir senha de novo): tocar em "N produtos" (ou em qualquer item de uma venda do PDV) abre a venda para tirar e acrescentar produtos ou serviços, mudar quantidades, preços e a forma de pagamento. O estoque acompanha sozinho; data e hora não mudam. Tocar e segurar continua editando só aquele item.
- **Métricas → Vendas**: cada venda do período, da mais recente para a mais antiga, com total, lucro e margem (as 8 últimas no cartão e "Ver todas"). Tocar numa venda mostra valor, custo e lucro de cada item, com o ajuste do combo.
- **Ajustes da Loja**, novo item do menu lateral: Combos · Promoções · Categorias de produtos · Inventário · Módulo Serviços · Modo Faz-de-Conta · Financeiro. No celular, fica num botão amarelo no topo de Sistema (engrenagem).

### Alterado

- **Configurações passa a se chamar Sistema**, com: Sincronização na nuvem · Notificações de venda · Nível de acesso · Aparelhos conectados · a senha do próprio nível · Backup dos dados.
- **Senha:** o aparelho Gerente vê só "Senha do gerente"; o aparelho Administrador vê só "Senha do administrador". O próprio Administrador cria a senha dele (com a senha do gerente, só na primeira vez) e depois troca com a senha atual.
- Aparelhos conectados: sai a observação "senha da sincronização" ao lado do nível.

### Notas técnicas

- `estado.combos = [{ id, titulo, itens:[{pid|sid, qtd}], preco|null }]` (sincroniza e entra no backup). Na venda em andamento, `pdv.combos = [{iid, cid}]` e os itens do combo levam `cb`/`cbQtd`. Movimentações de itens de combo levam `comboId`/`comboTitulo`; o ajuste é uma movimentação avulsa `tipo:'combo'` com `vendaId` (valor pode ser negativo).
- Nova tela `viewLoja` (`mostrarView('loja')`, só Gerente e Administrador); `config` virou "Sistema". Classe `.so-admin` = só aparelho Administrador.

---

## [2.15.1] - 2026-11-25

> Publique no Cloudflare a versão nova de `cloudflare/sync-worker.js`. No app, só mudou o número da versão.

### Corrigido

- Aparelho que tinha entrado pelo QR code (ex.: como Administrador) e depois foi conectado com a senha da sincronização aparecia na lista de Aparelhos conectados com o nível antigo, embora já funcionasse como Gerente. Agora, na primeira vez que ele fala com a nuvem usando a SENHA_SYNC, a lista passa a mostrar "Gerente · senha da sincronização" e a chave antiga dele (do QR code) deixa de valer.

---

## [2.15.0] - 2026-11-25

> **Importante:** publique no Cloudflare a versão nova de `cloudflare/sync-worker.js` **antes** de subir o app.
> Na primeira chamada, o Worker converte sozinho os aparelhos que eram "Gerente" pelo QR code em Administrador.

### Adicionado

- **Novo nível Gerente, acima de todos:**
  - Quem conecta com a senha da sincronização (SENHA_SYNC) é Gerente (o PC da loja e os aparelhos que já entraram assim continuam Gerente).
  - Ninguém muda o nível de um aparelho Gerente: só ele mesmo, em Aparelhos conectados (se entrou pelo QR code). Aparelho que entrou com a senha da sincronização é sempre Gerente.
  - Só outro Gerente remove um aparelho Gerente (para casos de perda ou roubo).
  - Só um Gerente conecta (pelo QR code) ou promove um aparelho a Gerente.
- **Senha do administrador**, separada da senha do gerente (Configurações → Senha do administrador). No aparelho Gerente, é definida com a senha do gerente; no aparelho Administrador, trocada com a senha atual do administrador. As duas precisam ser diferentes.
  - A senha do administrador libera descontos e edições no modo Caixa, a volta do modo Caixa num aparelho Administrador e as configurações sensíveis num aparelho Administrador.
  - A senha do gerente libera tudo. Num aparelho Gerente, voltar do modo Caixa e as configurações sensíveis aceitam só a senha do gerente.
  - Enquanto a senha do administrador não for definida, só a senha do gerente libera as ações.

### Alterado

- **O antigo nível "Gerente" passa a se chamar Administrador:** acesso total, menos mexer nos aparelhos Gerente. Administrador vê a lista de aparelhos, gera QR code e conecta, muda o nível e remove Administradores, Caixas e Só consulta.
- Gerente e Administrador podem passar para o modo Caixa e voltar com a senha do próprio nível (pé do menu lateral no PC e Configurações → Nível de acesso).
- O bloco "Senha do gerente" aparece só no aparelho Gerente.
- Textos que ainda diziam que alterar o preço ou editar movimentações pedia senha (Painel do Produto e Novo produto) foram corrigidos: no modo Gerente/Administrador, não pede desde a 2.14.0.

### Notas técnicas

- Níveis internos: `gerente`, `admin`, `caixa`, `consulta`. `acessoTotal()` (Gerente ou Administrador) substitui `ehGerente()`; `nivelDaSenha()` diz qual senha o aparelho exige; `pedirSenha(cb, msg, 'gerente')` aceita só a senha do gerente. `config.senhaAdminHash` (PBKDF2, como a do gerente). Classe CSS `.so-topo` = só aparelho Gerente; `.so-gerente` = Gerente ou Administrador (`body.acesso-total`).
- Worker: nível `admin`; tabela `meta` marca a conversão única dos níveis; `GET /aparelhos`, `POST /pareamento` e `/copias` para Gerente e Administrador; `PATCH`/`DELETE` com as regras de Gerente acima; chave com nível desconhecido vale como Só consulta.

---

## [2.14.2] - 2026-11-24

### Alterado

- Estoque → aviso do Inventário: novo botão **Próximo →** para pular para o item seguinte da lista (depois do último, volta ao primeiro). O aviso mostra qual item está na vez ("Agora: Teclado Y (3 un.) · 2 de 5"). **Cadastrar** e **Ver lista** continuam como estavam. Depois de cadastrar um item, o aviso já mostra o seguinte.

---

## [2.14.1] - 2026-11-24

### Alterado

- **Configurações → Sincronização na nuvem** ficou só com o botão **Conectar com o aparelho do gerente** (e o status). Os campos de endereço e senha saíram da tela.
- **Conectar com o aparelho do gerente** agora começa pela câmera: o QR code é lido dentro da própria janela e, lido o QR, falta só confirmar o nome do aparelho e tocar em Conectar (nada para digitar). Link do QR aberto pela câmera do celular vai direto para essa confirmação.
- **"Tentar de outro jeito"**: endereço do Worker + código de 6 números + nome do aparelho, para quem não tem câmera ou quando a leitura não funciona. Aparelho sem leitor de QR (ex.: Chrome no Windows) ou sem câmera abre direto nessa opção, com um aviso.
- Conectar com a senha da sincronização (SENHA_SYNC) continua possível só no aparelho Gerente, pelo link "Sou o gerente: conectar com a senha da sincronização" dentro de "Tentar de outro jeito".
- A câmera desliga sozinha ao ler o QR, ao trocar de opção ou ao fechar a janela.

---

## [2.14.0] - 2026-11-23

> **Importante:** publique no Cloudflare a versão nova de `cloudflare/sync-worker.js` (Worker → Edit code → colar → Deploy).
> Sem ela, o app continua sincronizando, mas os níveis de acesso e o QR code não funcionam.
> Depois, abra o app em todos os aparelhos para que todos fiquem na 2.14.0.

### Adicionado

- **Níveis de acesso por aparelho (fase 1):**
  - **Gerente:** acesso total (é o que todos os aparelhos tinham até agora).
  - **Caixa:** só PDV e Histórico do dia, sem nenhum custo ou lucro (nem no aviso de margem do desconto, nem em "Houve custo?", nem no texto copiado do dia). Descontos e edições continuam pedindo a senha do gerente. Sem Estoque, Serviços, Métricas, Painel do Produto, Modo Faz-de-Conta e configurações sensíveis.
  - **Só consulta:** Métricas e Histórico, só leitura (sem PDV, sem ⊕, sem editar movimentações). Não envia nada para a nuvem.
  - Aparelho Gerente pode passar para o **modo Caixa** (ex.: funcionário usando o PC) e voltar ao modo Gerente com a senha do gerente: pelo pé do menu lateral (PC) ou em Configurações → Nível de acesso deste aparelho (celular). O modo aparece num selo no cabeçalho.
  - Fase 1: os dados chegam completos a todos os aparelhos e o app esconde o que cada nível não vê. A criptografia dos custos ("caminho do meio") fica para uma versão futura.
- **Conectar aparelho novo pelo QR code (como no WhatsApp Web):**
  - Só um aparelho Gerente gera: Configurações → Aparelhos conectados → Conectar novo aparelho. Escolhe o nível, digita a senha do gerente e aparece o QR code + um código de 6 números.
  - O código vale 2 minutos e uma vez só. A senha da sincronização (SENHA_SYNC) nunca vai no QR code: o aparelho novo recebe uma chave só dele.
  - No aparelho novo: apontar a câmera do celular para o QR code (abre o app direto) ou Configurações → Sincronização → Conectar com o código do gerente (ler o QR pelo app ou digitar endereço + código).
  - Aparelhos conectados mostra o nível de cada um; o gerente pode mudar o nível (vale na próxima sincronização daquele aparelho) ou remover. Removido, o aparelho Caixa/Só consulta é desconectado na hora e os dados da loja são apagados dele.
  - Depois de 10 códigos errados seguidos, os códigos abertos deixam de valer.
- **Botão "olho" no Histórico e nas Métricas:** esconde os valores em R$ daquela tela (cada tela tem o seu; a escolha fica guardada no aparelho). Copiar o dia continua copiando os valores reais.
- Métricas: unidades de produto e serviços contadas separadamente ("5 un. e 2 serviços") no Faturamento, nos tooltips, rankings, categorias, formas de pagamento, horários, dias da semana e melhores datas. "Produto avulso" conta como unidade.

### Alterado

- No modo Gerente, alterar o preço de venda (cadastro e Painel do Produto) e editar movimentações (inclusive avulsas) não pede mais a senha. Configurações sensíveis continuam pedindo.
- Métricas de um dia só (Hoje ou um dia escolhido): sem "Dias da semana" e "Melhores datas".
- Métricas sem movimento: "Nenhuma venda hoje.", "Nenhuma venda esta semana.", "Nenhuma venda este mês.", "Nenhuma venda registrada ainda." (dias e períodos passados continuam "em …").
- Métricas: linhas dos rankings e das barras só com o essencial (o detalhe fica no tooltip); os subtítulos dos cartões continuam. Tiles sem os textos explicativos.
- PDV (PC): o PDV inteiro ocupa 80% da altura útil, centralizado na vertical. Durante a venda, o campo de leitura fica solto sobre o fundo (o pulso amarelo aparece inteiro) e a tabela vira um cartão próprio, 30px abaixo.
- PDV: na consulta de preço, o selo diz só "Consulta de preço", maior e centralizado. Botão × da tabela da venda redondo e vermelho.
- Listas e tabelas sem cantos arredondados (itens da venda, Estoque, Serviços, Histórico, listas das Configurações, barras de filtros e lista da tela do cliente); cartões e botões continuam arredondados.
- Barra de recolher o menu lateral num tom mais claro, fácil de ver.

### Segurança

- **Senha do gerente guardada só como resumo protegido** (PBKDF2-SHA256, 150 mil rodadas). A senha em texto deixa de existir nos dados, no backup e na sincronização; a senha antiga é convertida sozinha. A senha padrão de fábrica não aparece mais no código, e Configurações avisa enquanto a loja ainda usa a senha padrão. Nova senha: mínimo de 6 caracteres.

### Removido

- Bordas amarelas do cabeçalho, do topo do menu lateral, do aviso (toast), do bloco "Pagamentos pendentes" e a borda à direita do menu lateral.
- Link do título do cabeçalho (resquício de antes do menu).
- Notas em texto das Métricas sobre vendas "a receber" pendentes e movimentações avulsas.
- Selo "· não entrou na venda" da consulta de preço.

### Notas técnicas

- Worker: login por senha mestra (Gerente) ou por chave do aparelho (só o resumo SHA-256 fica no D1, coluna `aparelhos.chave_hash`); tabela `pareamentos`; rotas `POST /pareamento`, `POST /pareamento/usar`, `PATCH /aparelhos/{id}`; `GET /versao` devolve o nível; Caixa e Só consulta bloqueados em aparelhos, pareamento e cópias; Só consulta bloqueado em `PUT /dados` e `/push/enviar`. Tabelas e colunas novas são criadas sozinhas.
- Gerador de QR code: `bibliotecas/qrcode.js` (qrcode-generator 1.4.4, licença MIT), carregado só quando o gerente abre o QR code.

---

## [2.13.0] - 2026-11-21

### Adicionado

- **Máscara nos campos de dinheiro (app inteiro):**
  - A digitação vai da direita para a esquerda (5 → 0,05 → 0,50 → 5,00), com "R$" apagado dentro do campo e sem as setinhas de +/−. Apagar tudo deixa o campo vazio.
  - Vale também para os campos que aparecem depois, em modais e abas.
- **Campos de porcentagem:** símbolo "%" apagado dentro do campo, no desconto do PDV e nas promoções. O campo troca sozinho entre R$ e % quando se muda o tipo de desconto.
- **Estoque:** nova ordenação "Data de movimentação", pela data da última movimentação de cada produto.
- **Inventário: botão "Fechar inventário"** (pede a senha do gerente), para o fim da implantação.
  - O inventário vira só consulta e o aviso no Estoque some.
  - A opção "Produto do inventário" no cadastro de produto novo continua existindo.
- **PC: o ⊕ de ações rápidas** (Estoque, Serviços e Histórico) abre só de passar o mouse e fecha ao sair. No celular continua no toque.

### Alterado

- **PDV:**
  - Com o caixa livre, há espaço entre o visor e o campo de leitura / "Iniciar venda".
  - Com a venda em andamento, o visor tem altura mínima de 220px e a foto do produto vai até 200px.
  - Saiu o texto "● Na venda · 1 un." / "Consulta de preço…" ao lado da marca, para reduzir o excesso de informação.
- **Tela do cliente:** o cartão do produto tem altura mínima de 320px.
- **Painel do produto:** "Custo médio" e "Variação de custo entre lotes" ficam logo abaixo de "Composição do estoque atual", antes da lista de lotes.
- **Novo produto e aba Dados:**
  - "Modelo" fica ao lado de "Marca", cada um com metade da largura.
  - Na aba Dados, o código de barras é o primeiro campo.
- **Serviços:** a lista mostra só serviço e preço, sem a coluna Custo.
- **Histórico:** o horário fica alinhado com a forma de pagamento, à direita do selo.
- **"Estoque existente" passa a se chamar "Inventário"** em todo o app: selo do Histórico, filtro Tipo, composição do estoque, cadastro de produto e avisos.
- **Inventário:**
  - Saiu o campo Custo: o custo é informado ao cadastrar o produto no Estoque.
  - Os itens já cadastrados descem para um grupo "Já cadastrados no Estoque" no fim da lista, sem marca em cada linha.
- **Copiar o dia (Histórico):** cada linha sai como "Produto · R$ valor (+R$ lucro) · Forma de pagamento", e o total como "Total de vendas: R$ X (+R$ lucro)".
- **Filtro de período:** fica exatamente na mesma posição no Histórico e nas Métricas, porque todas as telas reservam o espaço da barra de rolagem.

---

## [2.12.0] - 2026-11-19

### Adicionado

- **Histórico:** o filtro Categoria ganhou a opção "Serviço". Ela mostra os serviços vendidos no PDV e as movimentações avulsas de serviço.

### Alterado

- **Serviços:** saiu a coluna Estoque. A lista mostra Serviço, Custo e Preço, e no celular o custo também aparece.
- **Menu lateral (PC):** o botão de recolher deu lugar a uma barra fina na borda direita do menu, de cima a baixo, com uma seta no meio. Clicar em qualquer ponto da barra recolhe ou expande. O logo voltou ao lugar de antes, e o menu recolhido ficou um pouco mais largo por causa da barra.

---

## [2.11.0] - 2026-11-19

> **Publicar também o `cloudflare/sync-worker.js` no Cloudflare** (Workers → china-sync → Edit code → colar → Deploy). Sem isso, a lista de aparelhos conectados não aparece; o resto funciona normalmente.

### Adicionado

- **Módulo Serviços:**
  - Tela própria, que no PC fica no menu lateral, abaixo de Estoque, e no celular é uma aba "Produtos | Serviços" no topo do Estoque. A barra de baixo continua com 4 itens.
  - Lista com custo (ou "não informado"), estoque infinito (∞) e preço. Tocar num serviço abre a edição, e o ⊕ cadastra um serviço novo.
  - O serviço pode ter foto por endereço de imagem, como os produtos. A foto aparece no visor do PDV e na tela do cliente.
  - Em Configurações, a chave "Módulo Serviços" liga e desliga o módulo para lojas que não prestam serviços. Desligado, ele some do menu e das abas, e o PDV e a movimentação avulsa deixam de sugerir serviços. Os serviços cadastrados continuam guardados.
- **Histórico:**
  - O horário da movimentação aparece embaixo do selo do tipo e da forma de pagamento.
  - Na linha de cada dia há um botão de copiar. Ele copia as movimentações do dia em texto simples (nome, valor, lucro, forma de pagamento e horário, nessa ordem), com o total de vendas e o lucro no fim. Respeita os filtros da tela.
- **Métricas → Horários de maior movimento:** novo card ao lado de Formas de pagamento, com as 5 faixas de 1 hora com mais vendas no período.
- **Configurações → Inventário:**
  - Lista rápida do que já está na loja no primeiro dia: produto, quantidade, preço de venda e custo (opcional).
  - Enquanto houver itens para cadastrar, o Estoque mostra um aviso com o próximo item e o botão "Cadastrar". Ele abre o Novo produto já preenchido (nome, preço e estoque existente com quantidade e custo), e o item fica marcado como cadastrado.
  - Convive com a opção "Estoque existente" do cadastro de produto.
- **Configurações → Aparelhos conectados:**
  - Lista os aparelhos que usam a sincronização, com o último acesso, o nível de acesso e se recebem notificações.
  - "Remover" pede a senha do gerente. O aparelho removido para de sincronizar e de receber notificações e se desconecta sozinho no próximo contato com a nuvem.
  - Cada aparelho já tem um nível de acesso (hoje sempre "Acesso total"), preparado para os níveis de uma versão futura.
- **Aviso de estoque baixo pelo push:** quando uma venda, saída ou edição faz um produto passar do mínimo para baixo, os outros aparelhos recebem "Estoque baixo · produto" ("Restam X un. (mínimo Y un.)") ou "Sem estoque · produto".
  - O aviso sai uma vez por vez que o estoque cruza o mínimo.
  - Produto com alerta dispensado ou adiado não gera aviso.

### Alterado

- **PDV, consulta de preço com o caixa livre:** saiu o botão "Iniciar venda com este produto". O próprio "Iniciar venda" (F2) já começa a venda com o produto consultado.
- **Texto das notificações de venda:**
  - Primeira linha: "Produto · 1 un. · Pix". Com mais de um item, vira "Vários produtos".
  - Segunda linha: "(Lançado por [aparelho])".
  - Sai a categoria, e a forma de pagamento não aparece quando é "Outros" ou não informada. Na venda paga com duas formas, aparece "Espécie + Pix".
- **Categorias de produtos:**
  - Dá para reorganizar arrastando pela alça ⠿, no mouse ou no toque.
  - A ordem padrão é alfabética, inclusive para as categorias novas, até alguém personalizar. Depois, a ordem escolhida vale em todo o app.
  - O botão "Voltar à ordem alfabética" desfaz a personalização.
- **Configurações:** o bloco "Serviços" virou a chave "Módulo Serviços". A ordem ficou: Módulo Serviços, Categorias, Promoções, Inventário, Notificações, Sincronização, Aparelhos conectados e o restante.

---

## [2.10.0] - 2026-11-18

### Adicionado

- **Pagar com duas formas de pagamento (PDV):** em "Finalizar venda", o botão "Pagar com duas formas de pagamento" troca os botões por duas linhas. Na primeira, o caixa escolhe a forma e o valor; a segunda forma fica com o restante, que aparece calculado (ex.: R$ 20,00 em Espécie e o restante em Pix).
  - "Pagar com uma forma só" volta ao normal.
  - Enter confirma a venda. Os atalhos 1 a 4 valem só no modo de uma forma.
- **Histórico:** a venda paga com duas formas aparece como "Vários". Ao passar o mouse, aparecem as duas formas com os valores.
  - O filtro de Pagamento mostra a venda em cada uma das formas usadas.
  - Na edição da movimentação, a opção "Vários" é mantida até que se escolha outra forma.
- **Métricas → Formas de pagamento:** cada forma recebe a sua parte do valor. Numa venda de R$ 50 com R$ 20 em Espécie e R$ 30 em Pix, entram R$ 20 em Espécie e R$ 30 em Pix, e a venda conta nas duas.
- **Avisos:** a comemoração do PDV, a tela do cliente e a notificação de venda mostram as duas formas com os valores.

---

## [2.9.0] - 2026-11-18

### Adicionado

- **Serviços no PDV:** o campo de leitura do PDV também encontra os serviços cadastrados (Configurações → Serviços), para vender produtos e serviços juntos na mesma venda.
  - O serviço entra na tabela com o selo "Serviço", aceita quantidade e desconto, e não mexe no estoque.
  - Ao finalizar, o serviço vira uma movimentação avulsa ligada à venda. No Histórico, ele aparece no mesmo bloco dos produtos, e o custo cadastrado do serviço entra nas Métricas.
  - As promoções continuam valendo só para produtos.
- **Desempenho de cada promoção (Configurações → Promoções):** novo botão "Desempenho" ao lado de "Editar". Mostra:
  - quanto foi vendido com a promoção e o desconto dado;
  - o número de vendas e as datas com venda;
  - os produtos mais vendidos na promoção.

### Alterado

- **Métricas:**
  - **Melhores datas:** o dia da semana aparece por extenso (ex.: "Quinta-feira").
  - **Produtos mais vendidos:** mostra o top 5, com o botão "Ver top 10" que abre os 10 primeiros.
  - **Vendas por categoria:** o card virou "Categorias mais vendidas", com as 5 primeiras. O botão "Ver tudo" abre todas as categorias do período.
  - **Formas de pagamento:** em ordem da mais usada para a menos usada.
  - **Descontos:** ficaram só dois números, "Total de descontos dados" e "Vendas com desconto". Saíram a comparação de lucro com e sem descontos e o ranking de produtos com mais desconto.
  - **Promoções:** o bloco saiu das Métricas e foi para o botão "Desempenho" de cada promoção.
- **Estoque:** produto em promoção mostra o preço cheio riscado e, abaixo, o preço com desconto, além do selo com o desconto.
- **Histórico:** um bloco de venda com serviço diz "itens" em vez de "produtos".

---

## [2.8.0] - 2026-11-17

### Adicionado

- **App Android (TWA):** pasta `android/` com o projeto do app, que abre o China Engine do GitHub Pages em tela cheia, sem a barra do navegador.
  - As atualizações do site aparecem no app sem reinstalar.
  - As notificações de venda chegam como notificações do app.
  - O workflow `.github/workflows/app-android.yml` gera o arquivo de instalação (APK) assinado e publica na aba Releases, junto com o `assetlinks.json` de verificação do site.
  - A chave de assinatura fica só nos Secrets do GitHub, e o `.gitignore` bloqueia arquivos de chave.
  - O leitor de notificações (InfinitePay e banco) já está no projeto, mas desligado. Ele entra numa próxima versão.

### Alterado

- **"Código (SKU)" passa a se chamar "Modelo (opcional)":** o campo fica logo depois de Marca no cadastro de produto novo, na edição dos dados e no produto novo da compra em lote, onde ele não aparecia antes.
  - O campo serve para o código do modelo na marca, o que ajuda a diferenciar produtos parecidos.
  - Saiu o botão "Gerar" e o código automático: o campo fica vazio quando não for informado.
  - "Duplicar registro" passa a copiar o modelo do produto original.
  - Os códigos que já estavam cadastrados não mudam.
  - A busca do PDV e do Estoque continua encontrando o produto pelo modelo.

---

## [2.7.1] - 2026-11-17

### Alterado

- **Menu lateral (PC):** o botão de recolher o menu fica à esquerda do logo, na mesma coluna dos ícones dos módulos. Nos PCs com tela menor, o logo ficou um pouco menor para "Chinatown Imports" caber numa linha.

---

## [2.7.0] - 2026-11-13

### Adicionado

- **Quantidade na movimentação avulsa:** a movimentação avulsa (produto ou serviço) ganhou um campo de quantidade, como 10 xerox, 5 impressões ou 2 fichas.
  - O valor e o custo agora são informados por unidade, e o modal mostra o total.
  - Ao escolher um serviço cadastrado, o valor e o custo por unidade vêm preenchidos.
  - No Histórico, a avulsa mostra a quantidade e o valor por unidade.
  - Nas Métricas, as unidades das avulsas entram na contagem.
  - Avulsas antigas contam como 1 unidade.

### Alterado

- **Sem selo "Avulsa":** a movimentação avulsa aparece no Histórico com o selo "Venda", e a categoria (Serviço ou Produto avulso) mostra que é avulsa. A opção "Avulsa" saiu do filtro Tipo, e o filtro "Venda" passa a incluir as avulsas.
- **Pontos de atenção:**
  - "Tudo em dia" só aparece quando nenhum produto está abaixo do mínimo, mesmo que o alerta tenha sido lido, adiado ou dispensado.
  - O bloco Estoque baixo mostra quantos produtos estão abaixo do mínimo e quantos têm o alerta silenciado.
  - Se todos estiverem adiados ou dispensados, o bloco avisa que eles continuam abaixo do mínimo, em vez de dizer "Nenhum produto abaixo do mínimo".
- **Ordem das Configurações:** Serviços, Categorias de produtos, Promoções e o restante como antes.
- **Ordem dos gráficos nas Métricas:** Dias da semana (melhor dia), Melhores datas, Produtos mais vendidos, Vendas por categoria e o restante como antes.

---

## [2.6.1] - 2026-11-13

### Alterado

- **"Estoque inicial" passa a se chamar "Estoque existente":** serve só para a mercadoria que já estava na loja quando o app começou a ser usado. O primeiro lote de um produto novo continua sendo uma Aquisição (Registrar entrada ou Compra em lote). Os registros antigos mudam de nome sozinhos.

---

## [2.6.0] - 2026-11-13

### Adicionado

- **Filtro por forma de pagamento no Histórico:** opções Espécie, Pix, Cartão de crédito, Outros e "Não informada". Mostra só as movimentações com dinheiro entrando: vendas, recebidos e avulsas.
- **Aviso de margem no desconto do PDV:** se o desconto deixar a margem de lucro abaixo de 40%, o próprio modal avisa, com a margem que fica e o custo. Se a venda ficar abaixo do custo, mostra o prejuízo. Não pede confirmação extra, porque a senha do gerente já confirma.
  - No desconto de um item, vale a margem do item, já com a promoção.
  - No desconto da venda toda, vale a margem da venda.
  - O custo usado é o custo médio das entradas do produto.
- **Métricas → Descontos:** novo bloco com:
  - o total dado em descontos e quanto isso representa do valor cheio;
  - a divisão entre promoções e descontos manuais;
  - quantas vendas tiveram desconto;
  - o lucro com e sem os descontos (e a margem de cada um);
  - os produtos que mais receberam desconto.
- **Opções do alerta de estoque baixo (Pontos de atenção):** no botão ⋯ de cada produto:
  - **Marcar como lido:** sai do contador do sininho e fica esmaecido na lista. Volta a contar se o estoque zerar.
  - **Me lembre em 1, 3, 7, 15 ou 30 dias:** o alerta some até a data.
  - **Dispensar:** some até o produto ser reposto. Os adiados e dispensados ficam numa lista recolhida, com o botão "Mostrar de novo".
  - Qualquer uma dessas escolhas é desfeita sozinha quando entra estoque do produto.
- **Custo na movimentação avulsa:** caixa "Houve custo?" que mostra o campo de custo. As Métricas passam a descontar esse custo do lucro.
- **Configurações → Serviços:** cadastro de serviços com nome, valor e custo opcional.
  - Na movimentação avulsa, ao digitar a descrição de um Serviço, aparecem os serviços cadastrados. Ao escolher um, a descrição, o valor e o custo são preenchidos.
  - Se o valor mudar (por exemplo, 20 cópias), o custo acompanha na mesma proporção.
  - Os serviços entram no backup e na sincronização.

### Alterado

- **Cadastro e edição de produto:** "Nome do produto" vem primeiro e "Marca" logo abaixo, os dois na largura toda. Vale também para o produto novo da compra em lote.
- **Histórico:** no PC e no tablet, a forma de pagamento fica numa coluna à direita do selo do tipo, dentro de "Movimentação".
- **Busca do PDV:** produto sem estoque suficiente aparece cinza e hachurado e não pode ser escolhido. Isso já desconta o que está na venda.
- **Movimentação avulsa:** o Tipo (Serviço/Produto) é o primeiro campo.
- **Menu lateral recolhido (PC):** em vez de sumir, vira uma barra estreita com o logo, os ícones dos módulos (o nome aparece ao passar o mouse) e a chave do Modo Faz-de-Conta. O botão do topo expande de novo. O ☰ do cabeçalho saiu.

---

## [2.5.0] - 2026-11-12

### Adicionado

- **Consultar preço na tela do cliente:** botão amarelo grande no topo, pensado para tela touch. O cliente toca nele e passa o produto no leitor de código de barras, ou digita o código. A tela mostra foto, nome e preço, com a promoção quando houver.
  - Volta sozinha para a tela da venda depois de alguns segundos.
  - A consulta não mexe na venda do caixa e não mostra estoque nem custo.

### Alterado

- **Abrir a tela do cliente:** em vez do link de texto, há um ícone "Expandir" no canto superior direito do visor do PDV, em todas as situações (Caixa livre, Venda em andamento, Consulta de preço). Fica amarelo quando a tela do cliente está aberta. Clicar de novo traz a janela para a frente, sem abrir outra.
- **Leitor de código de barras com a tela do cliente em foco:** se a janela do cliente estiver ativa (por exemplo, depois de um toque), uma leitura feita fora da consulta vai para o caixa, como se tivesse sido feita no PDV.
- **Organização do repositório:**
  - As imagens foram para `imagens/`, com os ícones em `imagens/icones/`.
  - A tela do cliente foi para `cliente/cliente.html`.

---

## [2.4.1] - 2026-11-12

### Corrigido

- **Tela do cliente:** o título "Bem-vindo à Chinatown Imports!" tremia para os lados. Duas causas foram corrigidas:
  - A tela era redesenhada inteira a cada 5 segundos, mesmo sem mudança na venda. Agora só redesenha quando algo muda.
  - O mascote animado ao lado fazia o texto ser redesenhado a cada quadro. Agora o mascote anima numa camada separada do texto.

---

## [2.4.0] - 2026-11-12

### Adicionado

- **Promoções** (em Configurações, logo abaixo de Categorias):
  - Cada promoção tem título (ex.: "Black Friday 2026"), desconto em % ou em R$ por unidade, alcance (loja toda ou categorias escolhidas), data de início e de fim, e uma chave para ligar e desligar.
  - O status aparece na lista: "Valendo", "Começa em…", "Encerrada em…" ou "Desligada".
  - Para ligar uma promoção, ou salvar uma que já está ligada, é preciso a senha do gerente.
  - No PDV o desconto entra sozinho quando o produto é lido. O visor e a tabela mostram o preço cheio riscado e o selo da promoção.
  - Se duas promoções valem para o mesmo produto, vale a de maior desconto (elas não se somam).
  - Desconto manual em cima de um produto que já está em promoção pede duas confirmações antes da senha do gerente.
  - "Registrar saída" no Estoque já sugere o preço da promoção. Nesse caso não pede senha, e a venda também conta para a promoção.
  - No Estoque, os produtos em promoção têm um selo com o desconto.
  - Nas Métricas há um novo bloco "Promoções", com o faturamento, o desconto dado, as unidades e as vendas de cada promoção no período.
  - As promoções entram no backup e na sincronização.
- **Tela do cliente (2º monitor):**
  - No PDV do PC, com o caixa livre, o link "Abrir tela do cliente" abre uma janela para o monitor virado para o cliente. Arraste a janela para esse monitor e use "Tela cheia" (ou clique duas vezes). No Chrome e no Edge, se o navegador tiver permissão, a janela já abre no outro monitor.
  - A tela acompanha o caixa em tempo real: produto lido, itens, totais e quanto o cliente economizou.
  - Ao concluir a venda, mostra uma animação de agradecimento com o mascote e confete, junto com o QR code e o convite para seguir @chinatownimports no Instagram.
  - Com o caixa livre, mostra as boas-vindas, as promoções valendo e o QR code.
  - Nunca mostra custo, estoque nem botões. Funciona no próprio computador, sem internet.
- **Duplicar registro:** nova opção nas ações rápidas do produto, no Estoque. Abre o cadastro de Novo produto já preenchido (nome com "(cópia)", marca, categoria, preço, estoque mínimo e foto), sem código de barras e com SKU novo.
- **Recolher o menu lateral (PC):** o botão « no topo do menu esconde o menu inteiro. O ☰ no cabeçalho traz ele de volta, e a escolha fica salva no computador.

### Alterado

- **PDV no estilo caixa de supermercado (opção B):**
  - No PC, com a venda em andamento, o visor vira uma faixa no alto, com foto, nome e preço grande.
  - Abaixo do visor, o campo de leitura e a tabela dos itens formam um só cartão, com uma linha por item e as colunas Produto, Qtd, Unit. e Total.
  - À direita ficam os totais e os botões, com "Finalizar venda" grande no fim.
  - Com o caixa livre, o visor ocupa a tela, com o campo de leitura e "Iniciar venda" embaixo.
  - No celular, a ordem é visor, itens, totais e campo de leitura, e as ações continuam no ☰.
- **Avisos rápidos no PDV (PC):** durante a venda, aparecem embaixo, sobre a tabela, para não cobrir o visor.
- **Modais com rolagem:** os botões do rodapé ficam sempre à vista.

### Corrigido

- **Ativar notificações:** se o arquivo `sw.js` não for encontrado no site, a mensagem de erro diz isso e explica como corrigir. Antes, aparecia só um erro genérico.

---

## [2.3.1] - 2026-11-11

### Alterado

- **Totais do PDV:** o "Subtotal" passa a mostrar a soma dos preços cheios. Logo abaixo vem uma linha "Descontos", que junta os descontos dos itens e o da venda toda, e por fim o "Total". Assim fica visível quando houve desconto em algum item, o que antes não aparecia no resumo. Para mudar ou tirar o desconto da venda, use "Aplicar desconto" (F8).
- **Desconto num item:** quando é em reais, aparece só o valor ("−R$ 10,00"), sem repetir entre parênteses. A porcentagem continua aparecendo quando o desconto é em % ("−R$ 3,00 (10%)").
- **Janela do desconto na venda:** o texto agora explica que o desconto incide sobre o valor já com os descontos dos itens.
- **Cabeçalho:** saiu o subtítulo "Chinatown Imports" abaixo do título do módulo, no PC e no celular. O nome da loja já aparece junto do logo. No PC, o cabeçalho e o topo do menu lateral passaram a ter a mesma altura (64px).

---

## [2.3.0] - 2026-11-10

### Adicionado

- **Configurações no menu lateral (PC):** virou um item do menu lateral. No celular, continua na engrenagem do cabeçalho.
- **Chave do Modo Faz-de-Conta no PC:** fica no pé do menu lateral e mostra se o modo está ligado. Ela funciona junto com a chave de Configurações.
- **Campo de leitura do PDV:** o contorno pulsa de leve, para ficar mais fácil de achar. Quem ativou "reduzir movimento" no sistema vê o contorno fixo.
- **Movimentação avulsa (Histórico):** o Histórico ganhou o botão ⊕ de ações rápidas, por enquanto com uma ação, "Inserir movimentação avulsa". Ela registra receitas que não passam pelo estoque, como xerox, impressão, fichas de jogo, reparos ou a venda de um produto sem cadastro.
  - **Campos:** data, breve descrição, tipo (Serviço ou Produto), valor e forma de pagamento.
  - **No Histórico:** aparece com o selo verde "Avulsa", a forma de pagamento, a descrição e o tipo na coluna Categoria. Entra no saldo do dia, e o filtro Tipo ganhou a opção "Avulsa".
  - **Edição:** toque longo, com a senha do gerente. Dá para corrigir ou excluir.
  - **Nas Métricas:** entra no faturamento, nas formas de pagamento, nos dias da semana e nas melhores datas. Em "Vendas por categoria" aparece como "Serviços" ou "Produtos avulsos". Não entra no ranking de produtos mais vendidos. Como não tem custo informado, conta inteira no lucro, e uma nota avisa quanto do período veio de avulsas.
  - **Outros aparelhos:** recebem a notificação de "Movimentação avulsa", como numa venda.
  - **Dados:** ficam em `avulsas`, junto do estoque. Vão no backup e na sincronização e nunca mexem no estoque.

### Alterado

- **Desempenho → Métricas:** o módulo mudou de nome no menu, no título da tela e nos textos do app.
- **Sandbox → Modo Faz-de-Conta:** a pedido do gerente, o modo de teste mudou de nome na faixa amarela, em Configurações, no menu lateral e nos avisos.
- **PDV com o caixa livre:** a tela mostra só o visor, o campo de leitura e "Iniciar venda (F2)". A leitura de um código nesse estado continua sendo consulta de preço. "Consultar preço (F4)" volta a aparecer depois que a venda começa, e o menu ☰ do celular segue a mesma regra.
- **Menu lateral do PC:** passa a ter 350px de largura. Em telas de PC mais estreitas, até 1279px, fica com 270px para o PDV continuar em duas colunas.
- **Categorias de produtos:** a lista voltou a ficar num modal, aberto pelo botão "Gerenciar categorias" em Configurações. O campo de nova categoria fica fixo no topo do modal e só a lista rola.
- **Nova ordem das Configurações:** Categorias, Notificações de venda, Sincronização na nuvem, Backup dos dados, Senha do gerente, Modo Faz-de-Conta e Financeiro.
- **Número da versão:** saiu do cabeçalho e agora aparece só no fim de Configurações.

---

## [2.2.0] - 2026-11-10

### Adicionado

- **Histórico agrupado:** os produtos de uma mesma venda do PDV, ou de uma mesma compra em lote, aparecem juntos num só bloco.
  - O bloco tem um selo de tipo, a forma de pagamento, o horário (ou o fornecedor, na compra) e o total da operação. Embaixo vêm os produtos, em linhas mais leves.
  - O toque longo num produto continua abrindo a edição.
  - As compras em lote passam a guardar a identificação do lote, mas só as feitas a partir desta versão aparecem agrupadas. Registros antigos continuam um por linha.
- **Subtotais do dia no Histórico:** quando o dia tem entradas e saídas de dinheiro, aparecem "Entradas" e "Saídas" ao lado do "Saldo no dia".
- **Desempenho depois da venda:** a tela de venda concluída mostra um link para o Desempenho.
- **Menu ☰ no PDV (celular e tablet):** reúne Iniciar venda, Consultar preço, Aplicar desconto, Finalizar venda e Cancelar venda, no mesmo estilo do botão ⊕.
- **Menu lateral no PC:** em telas com mais de 900px, a navegação vira um menu lateral à esquerda, com ícone e nome lado a lado e o logo da loja no topo. A barra inferior fica só no celular e no tablet em pé.
- **Atalho para o Financeiro em Ajustes:** novo bloco "Financeiro (em pausa)".

### Alterado

- **PDV no celular e no tablet:** os botões saíram da tela e foram para o menu ☰. O campo de leitura do código de barras desceu para depois da lista de itens e do total.
- **Comemoração da venda:** some sozinha depois de 15 segundos, e o caixa volta a ficar livre.
- **Estoque:**
  - os filtros e o cabeçalho da tabela ficam fixos, e só a lista de produtos rola;
  - os filtros seguem o mesmo visual do Histórico: Categoria, Ordenar e Crescente/Decrescente em chips, com a busca à direita.
- **Valores no Histórico e no Painel do Produto:**
  - o total fica maior e em destaque;
  - quando a movimentação é de 1 unidade, o valor unitário não se repete embaixo.
- **Botão ⊕:** aparece só no Estoque, com Novo produto e Nova compra em lote.
- **Navegação:** fica com PDV, Estoque, Histórico e Desempenho.

### Removido

- Coluna e ordenação por **custo médio** na lista do Estoque. É uma informação sensível; ela continua no Painel do Produto.
- "Nova venda" do botão ⊕. A venda é feita pelo PDV.
- Botão ⊕ da tela Histórico.
- **Financeiro** da navegação principal. O módulo continua acessível pelo atalho em Ajustes.

---

## [2.1.0] - 2026-11-10

### Adicionado

- **Comemoração da venda:** ao finalizar uma venda no PDV, uma chuva de confete nas cores da marca sai dos cantos da tela, e o visor mostra o mascote com a mensagem "Parabéns pela venda!", o total e a forma de pagamento. Quem ativou "reduzir movimento" no sistema vê só a mensagem, sem animação.
- **Imagem nova:** `icones/mascote-cabeca.png`, a cabeça do mascote usada na comemoração.

### Alterado

- **Ajustes no cabeçalho:** o botão Ajustes saiu da barra inferior e virou uma engrenagem no cabeçalho, à esquerda do sininho. Tocar de novo volta para a tela anterior. A barra inferior fica com PDV, Estoque, Histórico, Desempenho e Financeiro.
- **PDV antes da venda:**
  - o painel da direita (itens e total) só aparece depois de "Iniciar venda";
  - com o caixa livre, o visor e os botões ocupam a largura toda.
- **Alinhamento no PDV:**
  - o cabeçalho preto "Venda em andamento" tem a mesma altura da faixa do visor;
  - a linha preta acima do subtotal fica na altura do campo de leitura do código de barras.
- **Câmera só no celular:** os botões de ler o código de barras com a câmera não aparecem mais no computador. Isso vale para o PDV, o cadastro de produto, a aba Dados e a compra em lote. No PC, o leitor USB digita direto no campo.

---

## [2.0.0] - 2026-11-10

Versão com o PDV como tela inicial, forma de pagamento, notificações entre aparelhos e modo de teste.

### Adicionado

**PDV — Ponto de venda (nova tela inicial)**
- O app abre direto no PDV, pensado para o leitor de código de barras no PC. A tela usa a largura toda, com o nome do produto e o preço de venda em letras grandes.
- "Iniciar venda" abre a venda. Cada produto lido entra na lista ao lado, que mostra quantidade, subtotal e total.
- "Consultar preço" mostra o produto sem colocar na venda e vale só para a próxima leitura. Sem venda aberta, toda leitura é uma consulta.
- "Aplicar desconto" funciona na venda toda ou em um item, em R$ ou em %, sempre com a senha do gerente. O desconto é repartido entre os itens, então o lucro no Desempenho continua certo.
- "Finalizar venda" pede a forma de pagamento e lança as saídas de todos os produtos de uma vez.
- O campo de leitura aceita o leitor USB, a câmera e a busca por nome, marca ou código. No PC, qualquer tecla digitada fora de um campo vai para ele.
- Atalhos de teclado: F2 inicia a venda, F4 consulta preço, F8 aplica desconto e F9 finaliza. Na tela de finalizar, as teclas 1 a 4 escolhem a forma de pagamento e Enter confirma.
- O visor avisa quando o código não foi encontrado, quando o produto está sem estoque ou sem preço cadastrado.
- A venda em andamento não se perde se a página for recarregada.
- O visor já tem o espaço da foto do produto. Por enquanto, a foto vem de um link de imagem informado na aba Dados do produto.

**Forma de pagamento**
- Cada venda registra uma forma de pagamento: Espécie, Pix, Cartão de crédito ou Outros. É só registro, o app não processa pagamentos.
- A forma é escolhida ao finalizar no PDV. Também pode ser informada em Registrar saída, ao receber uma venda "a receber" e na edição da movimentação.
- No Histórico e no Painel do Produto, a forma aparece abaixo do selo da venda.
- O Desempenho ganhou o bloco "Formas de pagamento", com o faturamento e o número de vendas de cada forma.

**Pontos de atenção no sininho**
- Estoque baixo e pagamentos pendentes viraram uma tela própria, aberta pelo sininho do cabeçalho. Tocar de novo no sininho volta para a tela anterior.

**Notificações de venda entre aparelhos**
- Quando uma venda é concluída, os outros aparelhos conectados à sincronização recebem uma notificação, mesmo com o app fechado.
- Cada aparelho ativa em Configurações → Notificações de venda. Há um botão para enviar um teste.
- Se a venda for feita sem internet, o aviso fica guardado por até 6 horas e sai quando a conexão voltar.
- O Worker de sincronização ganhou as rotas de notificação. As chaves são criadas sozinhas e ficam no banco D1, sem senha nova para cadastrar. O texto do aviso viaja criptografado até o aparelho.
- Arquivos novos: `sw.js` e `manifest.webmanifest` na raiz do site, e os ícones na pasta `icones/`. Com eles, o app também pode ser instalado na tela de início do celular.

**Favicon e ícones do app com o mascote**
- Ícone da aba do navegador com a cabeça do mascote sorrindo, sobre um círculo amarelo da marca: `favicon.ico` (16, 32 e 48 px) e `favicon-96.png` (telas de alta resolução). Nos tamanhos de 16 e 32 px o rosto aparece um pouco maior, para continuar reconhecível.
- Ícones do app instalado no celular também com o mascote, sobre fundo amarelo: `icone-192.png`, `icone-512.png`, `icone-180.png` (iPhone) e o novo `icone-maskable-512.png` (Android, com a cabeça dentro da área que o sistema recorta em círculo ou outras formas).
- Selo das notificações no Android (`icone-selo-96.png`): silhueta branca da cabeça do mascote.

**Sandbox (modo de teste)**
- Nova chave em Configurações. Com o sandbox ligado, nada é salvo, sincronizado ou notificado, e uma faixa amarela avisa o tempo todo.
- Ao desligar, ou ao recarregar a página, os dados voltam a ser exatamente os de antes.
- Backup, restauração e sincronização ficam bloqueados enquanto o sandbox está ligado.

### Alterado

- **Barra inferior:** ganhou o item **PDV** como primeiro da lista. Quando os seis nomes não cabem na largura da tela, só o item ativo mostra o nome.
- **Botão ⊕:** "Nova venda" agora abre o PDV com uma venda já iniciada. As ações rápidas do toque longo no Estoque continuam iguais, sem passar pelo PDV.
- **Logo e título do cabeçalho:** voltam para o PDV.
- **Configurações:** a ordem dos blocos passa a ser Categorias, Senha do gerente, Backup, Sincronização na nuvem, Notificações de venda e Sandbox.

### Corrigido

- A data de hoje usava o horário universal. Depois das 21h, vendas e entradas eram registradas com a data do dia seguinte. Agora vale a data do aparelho.

### Removido

- Consulta de produtos pela API GTIN: bloco de Configurações, preenchimento automático no cadastro e na compra em lote, e o arquivo `cloudflare/gtin-worker.js`. Ela não encontrava os produtos da loja. O endereço e a chave guardados no aparelho são apagados.
- Janela antiga "Nova venda", substituída pelo PDV.
- Tela Início com os atalhos grandes, substituída pelo PDV e pela tela do sininho.

---

## [1.0.0] - 2026-11-09

Primeira versão estável do China Engine. A numeração passa para a série 1.x.

### Adicionado

- **Início:** atalhos grandes para Nova venda, Nova compra em lote e Novo produto, com os mesmos ícones das ações rápidas. Eles ficam acima dos pontos de atenção.
- **Estoque:** novas opções de ordenação por **Marca** e **Categoria**, com desempate pelo nome. Produtos sem marca ficam no fim.
- **Histórico:** nova coluna **Produto**, separada da coluna Movimentação. A coluna do tipo tem largura fixa, então os nomes ficam alinhados à esquerda qualquer que seja o tamanho do selo.

### Alterado

- **Novo produto:** os campos de estoque inicial só aparecem ao marcar a caixa "Estoque inicial?". O custo por unidade vem antes da quantidade, e com a caixa marcada os dois campos são obrigatórios.
- **Estoque:** o selo "estoque baixo" fica abaixo do número de unidades, e não mais ao lado do nome. No celular, aparece como "baixo".
- **Histórico:**
  - As movimentações de Estoque inicial ficam ocultas por padrão. Elas só aparecem ao escolher Tipo → Estoque inicial.
  - No celular, a coluna do tipo se chama "Tipo", o selo do estoque inicial aparece como "Inicial" e a quantidade aparece abaixo do valor.
- **Início:**
  - O botão ⊕ de ações rápidas não aparece mais nessa tela; continua em Estoque e Histórico.
  - Os blocos "Estoque baixo" e "Pagamentos pendentes" só aparecem quando têm itens. Sem nenhum dos dois, fica só uma linha "Tudo em dia".
- **Tipografia:** o tamanho mínimo de fonte em todo o app passa a ser **14px**, inclusive nos eixos dos gráficos.
- **Campos lado a lado:** ficam alinhados mesmo quando um rótulo quebra em duas linhas.
- **Rótulo "Marca":** o antigo "Marca / fabricante" virou "Marca" no cadastro e na aba Dados.
- **Barra inferior:** "Configurações" passa a se chamar **"Ajustes"** para caber com a fonte de 14px. O título da tela continua "Configurações".
- **Configurações:** nova ordem dos blocos: Categorias, Senha do gerente, Backup, Sincronização na nuvem e Consulta por código de barras.
- **Placeholder do endereço da sincronização:** passa a mostrar o nome do Worker `china-sync`.

---

## [0.10.0] - 2026-11-09

### Adicionado

**Sincronização na nuvem**
- Novo bloco "Sincronização na nuvem" em Configurações, com endereço do Worker, senha da sincronização e nome do aparelho. Esses dados ficam salvos só no aparelho, fora do GitHub e do backup.
- Os dados da loja (o mesmo conteúdo do backup) ficam no Cloudflare do próprio usuário, num Worker com banco D1 do plano gratuito. O código está em `cloudflare/sync-worker.js`, e a senha fica guardada como segredo no Worker (`SENHA_SYNC`).
- Envio automático poucos segundos depois de cada alteração (no máximo 30 s de espera) e ao sair do app.
- Recebimento automático ao abrir o app, ao voltar para ele, a cada 30 s com o app aberto e quando a internet volta.
- Alterações feitas em aparelhos diferentes são juntadas automaticamente, item por item, sem que um aparelho sobrescreva o outro:
  - vendas, entradas, produtos e notas novas dos dois lados entram;
  - um item apagado num aparelho e editado no outro é mantido;
  - o mesmo campo editado nos dois vale pela alteração mais recente.
- A junção nunca acontece com um formulário aberto. Ela espera o formulário fechar.
- Primeira conexão:
  - se a nuvem estiver vazia, o aparelho envia os dados dele;
  - se o aparelho estiver vazio, recebe os dados da nuvem;
  - se os dois tiverem dados, o app pergunta quais manter e oferece baixar um backup antes.
- Status em Configurações mostra se está sincronizado, enviando, sem internet ou com erro, além do horário e do aparelho da última alteração. Erros também aparecem como aviso rápido.
- Cópias diárias na nuvem: o Worker guarda como os dados estavam no fim de cada dia, pelos últimos 30 dias. Em Configurações, "Cópias diárias" lista e baixa cada cópia como arquivo de backup.

### Alterado

- O texto do bloco Backup dos dados agora menciona a nuvem.
- O modal de aviso aceita outro rótulo no botão de fechar (usado como "Agora não" na escolha da primeira conexão).

### Segurança

- A senha do gerente continua sendo só uma trava de operação e **não** protege a sincronização. Quem protege os dados na nuvem é a `SENHA_SYNC`, guardada como segredo no Worker. O Worker compara a senha em tempo constante, atrasa as tentativas erradas e só aceita chamadas do site do app (CORS).

---

## [0.9.4] - 2026-11-09

### Adicionado

**Estoque inicial (cadastro da loja)**
- Novo bloco opcional "Estoque que já está na loja" no cadastro de **Novo produto**, com quantidade e custo por unidade. O produto já nasce com estoque, sem precisar registrar uma entrada depois.
- Esse lançamento vira uma entrada marcada como **Estoque inicial**. Ela conta no estoque, no custo médio, na composição (FIFO) e no lucro, mas **não** é tratada como compra.
- No Histórico, aparece com selo cinza tracejado "Estoque inicial", mostra o valor em estoque (sem sinal) com a nota "fora do saldo" e não entra no "Saldo no dia".
- Novo tipo "Estoque inicial" no filtro Tipo do Histórico.

### Alterado

- Painel do Produto: na Composição, os lotes de estoque inicial aparecem como "Estoque inicial" em vez de "Não informado". Esses lotes também não entram na aba Fornecedores, já que não são compras.
- Edição de movimentação: o estoque inicial pode ter data, quantidade e custo corrigidos, mas não tem campo de fornecedor.
- Compras feitas daqui em diante, por Registrar entrada ou Compra em lote, continuam como "Aquisição" e pesam no saldo do dia.

---

## [0.9.3] - 2026-11-09

### Adicionado

- **Servidor intermediário da API GTIN (Cloudflare Worker):** novo arquivo `cloudflare/gtin-worker.js`, que roda no Cloudflare (plano gratuito). O usuário e a senha da API ficam guardados nele como segredos (`GTIN_USUARIO`, `GTIN_SENHA`). Ele gera e reaproveita o token e repassa só a consulta do código de barras para o app. Aceita apenas chamadas do site do China Engine que enviem a chave do app (`CHAVE_APP`). O arquivo não contém senhas e pode ficar no GitHub.

### Alterado

- **Consulta por código de barras:** o app passa a consultar a API GTIN pelo Worker, porque a API não aceita chamadas direto do navegador (bloqueio de CORS confirmado no teste).
- Em **Configurações → Consulta por código de barras**, os campos "Usuário" e "Senha" da API deram lugar a **"Endereço do Worker"** e **"Chave do app"**, salvos só no aparelho e fora do backup. "Salvar e testar" confere a chave e o login da API pelo Worker.
- Usuário e senha da API salvos no aparelho pela 0.9.0 são apagados automaticamente.

---

## [0.9.2] - 2026-11-09

### Removido

- Botão "Categorias" do cabeçalho da tela Estoque e o modal de categorias. As categorias agora são gerenciadas só em **Configurações → Categorias de produtos**, deixando o cabeçalho limpo.

---

## [0.9.1] - 2026-11-09

### Adicionado

- **Configurações → Categorias de produtos:** gerenciamento completo das categorias direto na tela de Configurações. É possível adicionar (Enter ou botão), renomear (Enter salva, Esc cancela) e remover. Cada categoria mostra quantos produtos usa.
- As mesmas regras de antes valem aqui: nomes sanitizados, sem duplicados; renomear uma categoria com estoque ativo pede confirmação e move os produtos para o novo nome; remover só é possível em categorias sem produtos.

### Alterado

- Remover uma categoria agora pede confirmação.

---

## [0.9.0] - 2026-11-09

### Adicionado

**Consulta por código de barras (API GTIN)**
- Integração com a API GTIN (gtin.rscsistemas.com.br) para preencher **marca, nome e categoria** ao cadastrar um produto novo.
- Em **Configurações**, novo bloco "Consulta por código de barras": usuário e senha da conta na API, com "Salvar e testar" (testa a conexão na hora) e "Remover deste aparelho". As credenciais ficam salvas só no aparelho, separadas dos dados do app: não vão para o GitHub nem para o arquivo de backup.
- **Novo produto:** ao ler o código de barras (câmera ou leitor USB) ou digitá-lo, o app consulta a API e preenche os campos que estiverem vazios. Uma linha de status abaixo do campo mostra o resultado: encontrado, não encontrado, código inválido ou erro.
- **Nova compra em lote:** ao cadastrar um produto novo numa linha com código lido e não cadastrado no estoque, os dados também são buscados na API.
- **Categoria:** só é sugerida se existir no China Engine. A sugestão usa palavras do nome (ex.: "controle" → Joysticks, "cabo" → Cabos), depois o NCM (ex.: 8544 → Cabos, 8517 → Celulares, 8523 → Memória e armazenamento) e, por fim, a categoria informada pela API.
- Nomes que vêm em letras maiúsculas são ajustados (ex.: "CABO USB C 2M" → "Cabo USB C 2m").
- O token da API (válido por 1 hora) é gerado e renovado automaticamente.
- O dígito verificador é conferido antes de consultar, para evitar a suspensão da conta que a API aplica após vários códigos inválidos.
- Mensagens claras para usuário ou senha incorretos, limite do plano, termos de uso pendentes, suspensão temporária e bloqueio de conexão pelo navegador.

### Alterado

- No cadastro de Novo produto, o campo "Código de barras" passou para o topo do formulário e já vem selecionado ao abrir, pronto para o leitor USB.

---

## [0.8.6] - 2026-11-07

### Alterado

- **Acesso rápido (botão ⊕):** as opções Nova venda, Novo produto e Nova compra em lote agora ficam dentro de uma caixa escura, com o ícone à esquerda e o nome à direita, e destaque na opção sob o cursor.
- **Fornecedor só nas entradas:** o fornecedor passa a ser informado apenas no registro de entrada e na Nova compra em lote ("Fornecedor da compra"). O campo de entrada sugere o fornecedor da compra mais recente desse produto que tenha um.

### Removido

- Campo "Fornecedor" do cadastro de novo produto, do formulário de produto novo dentro da compra em lote e da aba Dados do Painel do Produto ("Fornecedor principal").
- Selo "principal" na aba Fornecedores. O produto também não adota mais automaticamente o primeiro fornecedor informado numa entrada.

---

## [0.8.5] - 2026-11-07

### Alterado

- Desempenho: o card "Produtos parados" não aparece quando ainda não há produtos cadastrados no estoque (produtos arquivados não contam).

---

## [0.8.4] - 2026-11-07

### Adicionado

- **Nova compra em lote — código de barras:** botão com ícone de código de barras ao lado do campo de busca de cada item. Ele abre a câmera e, ao ler o código de um produto cadastrado, seleciona o produto na linha, preenche o custo da última compra e leva o cursor para a Quantidade.
- Leitor USB na compra em lote: com o campo de busca focado, a leitura (que termina com Enter) seleciona o produto pelo código de barras ou SKU. Enter também seleciona quando a busca tem um único resultado.
- Se o código lido não estiver cadastrado, o app avisa e guarda o código: ao escolher "Cadastrar novo produto" nessa linha, o produto novo já é criado com esse código de barras. Produtos arquivados não são selecionados (o app avisa para desarquivar).

---

## [0.8.3] - 2026-11-07

### Alterado

- Valores e números (preços, quantidades, totais, datas, gráficos) passaram a usar a fonte do texto, **IBM Plex Sans**, com algarismos de largura fixa (`tabular-nums`), para continuarem alinhados em colunas.

### Removido

- Fonte **IBM Plex Mono** removida do projeto (do carregamento do Google Fonts, da variável `--mono` do CSS e dos estilos no JavaScript).

---

## [0.8.2] - 2026-11-07

### Alterado

- Entradas sem fornecedor informado não são mais atribuídas ao fornecedor principal do produto. Na aba Fornecedores do Painel do Produto, elas aparecem num grupo próprio, **"Não informado"** (sempre por último, com borda tracejada), e na Composição do estoque aparecem como "Não informado".
- A aba Fornecedores continua aparecendo só quando o produto tem ao menos um fornecedor informado. O contador da aba conta apenas os fornecedores com nome.
- Na edição de movimentação, o campo Fornecedor vazio passou a significar "Não informado".

### Removido

- O asterisco (*) e a nota "Entrada antiga, atribuída ao fornecedor principal" da aba Fornecedores.

---

## [0.8.1] - 2026-11-07

### Alterado

- **Composição do estoque atual** (aba Estoque do Painel do Produto): os badges viraram uma lista agrupada por preço de custo. Cada grupo mostra o custo unitário, as unidades e o valor em estoque; abaixo, cada compra que ainda tem unidades, com data, fornecedor e quantas unidades restam (ex.: "5 de 30 un."). O lote mais antigo, que é o próximo a sair nas vendas, leva o selo "sai primeiro".
- No celular, os cards da aba Estoque do Painel do Produto ficam em 2 colunas, deixando o modal mais compacto.

---

## [0.8.0] - 2026-11-07

### Adicionado

**Módulo Desempenho**
- Novo item **Desempenho** na barra inferior (Estoque · Histórico · Desempenho · Financeiro · Configurações), com métricas e gráficos das vendas.
- Navegação por período igual à do Histórico: Hoje, Esta semana, Este mês, Este ano, Todo o período e Escolher período.
- **Desempenho de lucro**: faturamento, custo das vendas, lucro bruto e margem do período. O custo de cada venda é o do lote vendido (as unidades mais antigas saem primeiro, a mesma lógica da Composição do estoque).
- **Evolução no tempo**: gráfico de linha com faturamento e lucro por dia (ou por mês em períodos longos), com detalhes ao passar o mouse ou tocar.
- **Vendas por categoria**: faturamento por categoria, com unidades e margem.
- **Dias da semana**: faturamento por dia da semana, com o melhor dia em destaque e a média por dia nos detalhes.
- **Melhores datas**: os 5 dias com maior faturamento no período.
- **Produtos mais vendidos**: top 10 por unidades ou por faturamento, com o lucro de cada um.
- **Produtos parados**: produtos com estoque e sem venda há 30 dias ou mais, com o custo parado (não depende do período). Tocar abre o Painel do Produto.
- Vendas "a receber" ainda pendentes não entram nos números até o recebimento (o app avisa quantas unidades estão nessa situação).
- Opção **Este ano** também no menu de período do Histórico.

**Excluir movimentação**
- Na edição de movimentação (Histórico ou aba Movimentações do Painel do Produto, com toque e segure e senha do gerente), uma área "Excluir movimentação" permite apagar o registro.
- Dupla confirmação: a primeira mostra o efeito no estoque (de quantas para quantas unidades) e recomenda baixar um backup; a segunda avisa que a exclusão é definitiva.
- Atalho "↓ Backup" ao lado do botão de excluir, e aviso após a exclusão com o novo estoque e o botão "Baixar backup agora".
- A exclusão de uma aquisição é bloqueada se deixar o estoque negativo (parte das unidades já saiu); nesse caso o app sugere editar a quantidade.

### Corrigido

- Modais de confirmação, senha e aviso agora sempre aparecem por cima de outro modal aberto (antes, uma confirmação pedida de dentro da edição de movimentação podia ficar escondida atrás dela).
- A rolagem acontecia na página inteira, e a barra de rolagem passava por cima do cabeçalho e da barra inferior (visível principalmente no Financeiro). Agora o cabeçalho e a barra inferior ficam fixos e só a área de conteúdo rola, em todas as telas. No Histórico, continua rolando só a lista.

### Alterado

- O campo "Fornecedor da compra" da Nova compra em lote passou a fazer parte do `index.html` (antes era criado pelo JavaScript).
- Nome da loja padronizado como "Chinatown Imports" no `index.html` (título da página, `og:title`, texto alternativo do logo e subtítulo do cabeçalho).

---

## [0.7.0] - 2026-11-07

### Adicionado

**Painel do Produto em abas**
- O painel aberto com um toque no produto foi reorganizado em abas:
  - **Estoque**: os 6 cards (estoque atual, a receber, custo médio, preço de venda, lucro estimado, variação de custo) e a composição do estoque atual.
  - **Registrar**: os blocos de registrar entrada e registrar saída.
  - **Movimentações**: histórico do produto agrupado por dia, no mesmo layout do Histórico geral (com toque e segure para editar). Só aparece se houver movimentações.
  - **Dados**: edição do produto direto no painel, com Salvar, Arquivar/Desarquivar e Excluir.
  - **Fornecedores**: cada fornecedor com total comprado, unidades, data da última compra e a lista de entradas (data, quantidade e custo). Só aparece se houver fornecedor informado.
- "Editar informações do produto", nas ações rápidas (toque e segure), abre o painel direto na aba Dados.

**Fornecedor por entrada**
- Cada entrada agora pode registrar de qual fornecedor veio: campo "Fornecedor" no registro de entrada (já preenchido com o último fornecedor usado ou o principal do produto) e "Fornecedor da compra" na Nova compra em lote (vale para todos os itens).
- O campo sugere os fornecedores já usados, para evitar o mesmo nome escrito de jeitos diferentes.
- O fornecedor da entrada também pode ser corrigido na edição de movimentação.
- Entradas antigas, sem fornecedor próprio, são atribuídas ao fornecedor principal do produto (marcadas com * na aba Fornecedores).

### Alterado

- O campo "Fornecedor" do cadastro passou a se chamar "Fornecedor principal" na aba Dados. Se o produto ainda não tem fornecedor, o primeiro informado numa entrada vira o principal.
- O leitor de código de barras por câmera agora preenche o campo de onde foi aberto (cadastro de novo produto ou aba Dados).

---

## [0.6.0] - 2026-11-07

### Adicionado

**Tela Configurações**
- O item "Configurações" da barra inferior foi habilitado, com:
  - **Backup dos dados**: "Baixar backup" e "Restaurar backup", com a data do último backup baixado (em vermelho se nunca foi feito ou se tem 7 dias ou mais).
  - **Senha do gerente**: alteração com senha atual, nova senha e repetição (mínimo de 4 caracteres). A nova senha fica salva com os dados do navegador e entra no backup; sem alteração, vale a senha padrão do código.

**Histórico — navegação por período**
- Seletor "‹ Novembro 2026 ›" no topo, com menu: Hoje, Esta semana, Este mês, Todo o período e Escolher período. As setas avançam ou voltam um dia, semana, mês ou intervalo escolhido. Abre em "Este mês".

### Alterado

**Histórico — novo layout**
- Movimentações agrupadas por dia, com uma linha de data por dia (com dia da semana) e "Saldo no dia" ao fim de cada grupo. A coluna Data saiu da tabela.
- A coluna Valor mostra o total da movimentação com sinal do caixa (+ venda, − aquisição) e o valor unitário embaixo.
- Filtros numa barra discreta de fundo próprio: Tipo, Categoria, Valor (mín–máx, em pop-up), Ordenar (ordem dentro de cada dia), Mais recentes / Mais antigos e busca por produto ou marca. Filtros ativos ficam destacados.
- O filtro Tipo agora separa Venda, Aquisição, A receber e Outras saídas.
- Período, filtros e cabeçalho da lista ficam sempre visíveis; só a lista de movimentações rola. A data de cada dia também fica presa no topo enquanto o dia é rolado.

**Cores das movimentações (ponto de vista do caixa)**
- "Venda" e "Recebido" em verde; entradas de estoque passam a se chamar **"Aquisição"**, em vermelho; "A receber" pendente em âmbar; Perda, Devolução, Ajuste e Outros em cinza. Vale para o Histórico, o mini-histórico do painel do produto e o modal de edição.

- O botão ⊕ também não aparece na tela Configurações.

### Removido

- Botões "↓ Backup" e "↑ Restaurar" do cabeçalho (agora em Configurações).
- Campos "De" e "Até" dos filtros do Histórico (substituídos pela navegação por período).

---

## [0.5.1] - 2026-11-07

### Corrigido

- O botão ⊕ não aparece mais na tela Financeiro (as ações dele são do estoque).

---

## [0.5.0] - 2026-11-07

### Adicionado

**Tela Início**
- Nova tela inicial, a primeira exibida ao abrir o app, com os pontos de atenção do vendedor:
  - **Estoque baixo**: produtos no mínimo ou abaixo dele (arquivados não entram), com botão "+ Entrada" para registrar o reabastecimento na hora.
  - **Pagamentos pendentes**: saídas "a receber" ainda não recebidas, das mais antigas para as mais novas, com quantos dias estão pendentes e botão "Receber".
- Tocar no logo/título do cabeçalho volta para o Início, como num site.
- Contador discreto no canto superior direito do cabeçalho (sino) com o número de pontos de atenção; tocar nele abre o Início.

**Botão ⊕ flutuante**
- Botão no canto inferior direito que reúne **Nova venda**, **Novo produto** e **Nova compra em lote**.

**Editar movimentações**
- No Histórico, tocar e segurar uma movimentação permite editá-la, após a senha do gerente: data, quantidade, valor (custo na entrada; preço de venda ou valor recebido na saída) e motivo da saída. A movimentação é sobrescrita no lugar.
- A edição é bloqueada se deixar o estoque negativo. A lista do estoque, o painel do produto (com o mini-histórico) e a tela Início refletem a alteração na hora.

**Arquivar produtos**
- Produtos podem ser arquivados (pelo toque longo na lista, pelo painel do produto ou pela edição do produto) e desarquivados do mesmo jeito.
- Arquivados somem da lista do estoque, da contagem do filtro de categorias, da Nova venda, da Compra em lote e do Início, mas aparecem quando o usuário pesquisa por eles, com fundo listrado e o selo "Arquivado". O histórico de movimentações é mantido.

**Compra em lote**
- Botão "+" ao lado do campo de busca de cada item, para cadastrar um novo produto direto (a opção continua também no fim da lista de resultados).
- O botão de remover item virou um círculo vermelho no canto superior direito do item, longe do "+", e pede confirmação antes de remover.

### Alterado

- "Registrar venda", "+ Novo produto" e "+ Compra em lote" saíram do cabeçalho e passaram para o botão ⊕. Os modais foram renomeados para "Nova venda" e "Nova compra em lote".
- Excluir produto agora pede confirmação e a senha do gerente, e sugere arquivar como alternativa (excluir apaga o histórico do produto).

---

## [0.4.1] - 2026-11-06

### Corrigido

- A marca dos produtos na lista do estoque não aparecia e, no lugar dela, surgia uma linha cinza vertical atravessando a tela. A classe `.marca` das divisões do medidor do Financeiro (adicionada na 0.4.0) colidia com a `.marca` do nome do produto; a do medidor foi renomeada para `.fin-marca`.

---

## [0.4.0] - 2026-11-06

### Adicionado

**Módulo Financeiro — Faturamento MEI**
- Integração do app "Controle de Faturamento MEI" ao China Engine, como tela **Financeiro** da barra inferior, com o visual do app principal.
- Importação de XML de NF-e / NFC-e (vários arquivos de uma vez): número, série, data de emissão, cliente e valor total. A mesma nota não entra duas vezes (confere a chave de acesso).
- Teto anual por ano fiscal, com seletor de ano: R$ 81.000 até 2026 e R$ 110.000 a partir de 2027. Os valores ficam numa tabela no início do bloco financeiro do `app.js`, para facilitar mudanças futuras.
- Valor disponível para faturar em destaque, medidor com marcas em 50%, 75% e 90% e alertas por faixa (âmbar, laranja, vermelho).
- Faixa de tolerância de 20%: o medidor vai até 120% do teto, com o trecho acima do teto listrado. Acima do teto, o app mostra o excesso e quanto falta para o fim da tolerância; acima de 20%, avisa sobre o desenquadramento retroativo.
- Teto proporcional automático no ano de abertura: basta informar o mês de abertura do MEI em "Configurar teto" (teto ÷ 12 × meses, contando o mês de abertura). Também é possível definir um teto manual por ano.
- Notas canceladas: importar o XML do evento de cancelamento (110111) tira a nota do total; ela continua na lista, riscada e marcada como "cancelada". O cancelamento vale mesmo se a nota for importada depois.
- Aviso ao cruzar faixa: quando uma importação faz o faturamento passar de 50%, 75%, 90%, do teto ou da tolerância, um modal informa a nova situação.
- Remoção de nota com o modal de confirmação do app.

**Navegação**
- A barra inferior agora alterna entre as telas **Estoque**, **Histórico** e **Financeiro**. **Configurações** continua desabilitado.
- O título do cabeçalho muda conforme a tela, e os botões do cabeçalho mostram só as ações do módulo aberto. Backup e Restaurar aparecem em todas as telas.

### Alterado

- O histórico geral de movimentações deixou de ser um modal aberto pelo cabeçalho e passou a ser uma tela da barra inferior, com os mesmos filtros e ordenação.
- "Gestão", na barra inferior, deu lugar a "Financeiro".
- Backup único: o arquivo de backup (agora `backup-china-engine-AAAA-MM-DD.json`) inclui estoque e financeiro. Restaurar um backup antigo do app Faturamento MEI adiciona as notas ao Financeiro sem mexer no estoque.

### Corrigido

- O aviso (toast) vazio não aparece mais como uma pequena forma no rodapé quando está oculto.

### Removido

- Botão "Histórico" do cabeçalho (substituído pelo item da barra inferior).

---

## [0.3.1] - 2026-11-06

### Adicionado

**Registrar venda**
- Novo botão "Registrar venda" no cabeçalho, com fluxo de venda de vários produtos: busca por texto (nome, marca, código ou código de barras) ou leitura do código de barras (câmera ou leitor USB). Só aparecem produtos com estoque.
- Leitor USB: ao fim da leitura (Enter), o produto com aquele código de barras ou SKU é adicionado direto à venda. Enter também adiciona o produto quando a busca por texto tem um único resultado.
- Cada produto entra na lista da venda com quantidade ajustável (limitada ao estoque disponível). Adicionar o mesmo produto de novo soma uma unidade.
- Total da venda calculado em tempo real. Ao confirmar, todas as saídas são lançadas de uma vez com motivo "Venda", usando o preço de venda cadastrado e a data informada.

**Fornecedor**
- Novo campo opcional "Fornecedor" no cadastro de produto (ao lado da Categoria) e no formulário de novo produto da Compra em lote. O valor fica salvo no perfil do produto.

### Alterado

- Compra em lote: a seleção de produto deixou de ser um dropdown e passou a ser um campo de busca por texto (nome, marca, código ou código de barras), com resultados em lista flutuante. Ao escolher um produto, o custo unitário vem preenchido com o valor da última compra.
- Compra em lote: "Cadastrar novo produto" aparece sempre no fim da lista de resultados. O texto digitado na busca é usado para pré-preencher o nome do novo produto.
- O leitor de código de barras por câmera agora reconhece o contexto em que foi aberto: na venda, identifica o produto pelo código e o adiciona à lista (se não encontrar, joga o código na busca); no cadastro, preenche o campo "Código de barras" como antes.

---

## [0.3.0] - 2026-06-05

### Adicionado

**Categorias**
- Edição do nome de categorias diretamente na lista, com sanitização do campo (apenas letras, números, espaços e os caracteres `- / &` são aceitos; especiais são descartados em tempo real).
- Modal de confirmação ao renomear uma categoria que possui estoque ativo associado.
- Bloqueio de nomes duplicados ao adicionar ou renomear categorias.

**Estoque — "A receber"**
- Subrow de largura total exibida imediatamente abaixo do produto quando há saídas pendentes de recebimento, no lugar do badge anterior.
- Modal "Finalizar recebimento": exibe todas as saídas "a receber" pendentes de um produto, permite informar o valor efetivamente recebido por unidade e registra o recebimento. A movimentação original é atualizada no lugar (sem recriar a saída), preservando a baixa de estoque e o histórico com data original.

**Filtro de categorias**
- O dropdown de filtro por categoria da tela principal exibe apenas as categorias com produtos cadastrados, com a contagem entre parênteses — ex.: `Cabos (3)`, `Games (5)`. Categorias sem produtos são omitidas.

**Navegação inferior (protótipo)**
- Barra de navegação fixa no rodapé com três módulos: **Estoque** (ativo), **Gestão** e **Configurações**. Os dois últimos aparecem desabilitados com tooltip "Em desenvolvimento".

**Histórico geral — filtros**
- Painel de filtros na tela de histórico: Tipo (entrada / saída), Categoria, Produto (texto livre), faixa de Data (de / até) e faixa de Valor em R$ (mín–máx). Todos os filtros combinam com a ordenação existente e atualizam a lista em tempo real.

**Código de produto — SKU automático e código de barras**
- O campo SKU agora gera um código automaticamente ao salvar o produto, caso seja deixado em branco (formato: prefixo da categoria + sufixo único, ex.: `CAB-7F3A`). Botão "Gerar" disponível para criar o SKU na hora.
- Novo campo opcional "Código de barras" (EAN/UPC). Suporta duas formas de preenchimento: câmera (botão "Escanear", usa `BarcodeDetector` nativo — Chrome/Edge, requer permissão de câmera e HTTPS) e leitor USB/HID (basta focar o campo; o leitor digita diretamente).
- A busca da tela principal inclui o código de barras no filtro de texto.

**Compra em lote**
- Novo fluxo "Compra em lote" (botão no cabeçalho), para registrar entradas de múltiplos produtos em uma única operação.
- Cada linha permite escolher um produto existente ou criar um novo na hora (campo "Cadastrar novo produto", com nome, marca, categoria e preço de venda).
- Ao confirmar, produtos novos são criados com SKU automático e todas as entradas são lançadas de uma vez com a data da compra.

### Alterado

- Exclusão de produto e restauração de backup agora usam o modal de confirmação estilizado do app, em vez do diálogo nativo do navegador.
- Confirmação de ações que precisam de senha do gerente refatorada em função genérica, reutilizável em qualquer fluxo.

### Removido

- Botão de exclusão individual de movimentações (ícone ✕) no histórico do painel do produto — o histórico agora é imutável para preservar a integridade dos dados.

---

## [0.2.1] - 2026-06-05

### Alterado
- Nas ações rápidas (toque e segure), "Registrar entrada" e "Registrar saída" passam a abrir um modal apenas com o bloco correspondente, em vez de rolar até ele no painel completo.
- O botão "Editar dados do produto" foi movido para logo abaixo dos cards de estado geral do estoque (antes ficava no fim do painel).

---

## [0.2.0] - 2026-06-05

### Adicionado
- Número da versão exibido no cabeçalho do app.
- "Toque e segure" um produto na lista para abrir ações rápidas: Registrar entrada, Registrar saída e Editar informações do produto.
- Composição do estoque atual por custo: mostra quantas unidades correspondem a cada preço de compra (ex.: 12 un. a R$ 10,00 · 8 un. a R$ 15,00).
- Confirmação de custo ao registrar entrada em produto já existente: lembra o custo da última compra e, se houve mudança, permite informar novo custo e novo preço de venda mostrando o lucro resultante. O custo das unidades já em estoque não é alterado.
- Tela de histórico geral de movimentações (todas as entradas e saídas de todos os produtos), com ordenação por entrada/saída, categoria, nome do produto, data e valor.

### Alterado
- Alterar o preço de venda na edição do produto agora também exige a senha do gerente (antes, só na saída).

### Segurança
- A senha de gerente continua no código do app (client-side) — trava operacional, não segurança real.

---

## [0.1.0] - 2026-06-04

Primeira versão do MVP — controle de estoque com custo por lote.

### Adicionado
- Cadastro de produtos: marca/fabricante, nome, categoria, código, preço de venda e estoque mínimo.
- Categorias editáveis (criar e remover; remoção bloqueada quando há produtos usando a categoria).
- Registro de movimentações por produto:
  - Entradas (compras) com data, quantidade e custo unitário.
  - Saídas (baixas) com data, quantidade e motivo: Venda, A receber, Perda / avaria, Devolução, Ajuste e Outros.
- Cálculo automático de estoque atual (entradas − saídas) e de custo médio ponderado das entradas.
- Indicador de variação de custo entre lotes (menor → maior custo de compra).
- Card de lucro estimado: R$ por unidade, margem (%) e total do estoque, a partir do preço de venda e do custo médio.
- Motivo de saída "A receber": registra valor R$ 0,00 e exibe o selo "X a receber" na lista.
- Motivo de saída "Outros": campo de texto livre para descrição.
- Alteração de preço na saída com confirmação por senha de gerente.
- Lista de estoque com busca (nome, marca ou código), filtro por categoria e ordenação por nome, quantidade, preço ou custo médio, com direção ascendente/descendente.
- Aviso visual de estoque baixo quando a quantidade atinge ou fica abaixo do mínimo.
- Backup manual: exportar e restaurar todos os dados em arquivo JSON.
- Identidade visual da loja: cores da marca, logo no cabeçalho e mascote na tela de estoque vazio.
- Arquivo `dados-exemplo.json` com dados de demonstração para importar via "Restaurar".

### Segurança
- A senha de gerente para alterar o preço na saída fica no código do app (client-side).
  Ela funciona como trava operacional (estilo caixa de supermercado), **não** como segurança
  real — qualquer pessoa com acesso ao código consegue lê-la.

### Notas técnicas
- Os dados são salvos no navegador do aparelho (localStorage). Isso é frágil para uso real:
  somem ao limpar o navegador e não sincronizam entre dispositivos. Por isso o backup em JSON
  é a forma recomendada de proteger os dados nesta fase.
- Aplicativo estático (HTML + CSS + JS), pensado para hospedagem no GitHub Pages.