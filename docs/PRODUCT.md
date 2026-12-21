# Game Launcher --- Product Requirements Document

**Versão:** 0.3\
**Status:** Em revisão; alinhado às decisões técnicas registradas em `ARCHITECTURE.md`\
**Plataforma-alvo:** Windows\
**Público inicial:** usuário de PC que quer uma experiência de
biblioteca de jogos semelhante à de um console\
**Princípio central:** descobrir, organizar e iniciar jogos com
simplicidade, priorizando o controle sem excluir mouse e teclado.

## 1. Visão do produto

Criar um launcher desktop que unifique jogos da Steam e jogos
adicionados manualmente em uma biblioteca visual, rápida e navegável por
controle. O produto deve combinar artes de jogos em destaque,
organização editorial e referências retrô discretas, mantendo identidade
própria.

O launcher não pretende substituir as lojas, vender jogos ou replicar
integralmente as funcionalidades de cada plataforma. Seu papel principal
é oferecer um ponto de entrada único para a coleção do usuário.

## 2. Objetivos

1.  Reunir em uma biblioteca jogos de diferentes origens.
2.  Permitir encontrar e iniciar um jogo sem depender de mouse.
3.  Oferecer uma interface visualmente marcante, legível a distância e
    adequada a telas 16:9.
4.  Manter configurações, dados locais e sessões entre execuções.
5.  Isolar integrações por origem para que uma falha de loja não
    comprometa toda a biblioteca.
6.  Manter uma base de código compreensível, testável e adequada à
    implementação assistida por IA.

## 3. Não objetivos do MVP

-   Criar uma loja própria ou processar compras.
-   Implementar amigos, chat, multiplayer ou feed social.
-   Sincronizar dados por nuvem ou exigir uma conta do launcher.
-   Garantir importação de estatísticas históricas de todas as lojas.
-   Oferecer um sistema público de plugins ou temas de terceiros.
-   Substituir os clientes oficiais necessários para alguns jogos, DRM
    ou serviços online.
-   Integrar automaticamente com a Epic Games Store ou com a GOG. Jogos
    dessas lojas, e de qualquer outro launcher, são adicionados
    manualmente.

## 4. Usuários e contexto de uso

### Perfil principal

Pessoa que joga no PC, possui jogos em mais de uma loja ou instalados
manualmente e quer navegar pela coleção usando um controle, inclusive
com o computador ligado a uma TV.

### Contextos importantes

-   Monitor convencional 16:9.
-   Uso em tela cheia e a uma distância maior da tela.
-   Navegação com controle como método principal.
-   Uso alternativo de mouse e teclado.
-   Biblioteca grande o suficiente para exigir busca, filtros e
    ordenação.
-   Jogos que precisam do cliente oficial para inicialização ou
    autenticação.

## 5. Princípios do produto

-   **Controle em primeiro lugar:** todo fluxo principal deve ser
    operável por gamepad.
-   **Biblioteca unificada:** a interface apresenta um catálogo
    coerente, mesmo que os dados venham de fontes diferentes.
-   **Transparência:** a origem, o estado de instalação e eventuais
    falhas devem ser compreensíveis.
-   **Sem promessas falsas:** mostrar somente metadados e estatísticas
    disponíveis ou coletados de forma confiável.
-   **Falha isolada:** uma integração indisponível não deve impedir o
    uso dos jogos de outras origens.
-   **Desempenho percebido:** a interface deve responder rapidamente,
    carregar imagens de forma progressiva e evitar animações
    desnecessárias.
-   **Identidade própria:** usar referências de gênero sem copiar
    diretamente a interface ou a marca de outro produto.

## 6. Escopo funcional do MVP

### 6.1 Biblioteca unificada

-   Mostrar jogos descobertos e adicionados manualmente.
-   Identificar a origem de cada jogo.
-   Diferenciar, quando conhecido, jogos instalados, não encontrados e
    com estado desconhecido.
-   Permitir atualizar/redescobrir a biblioteca.
-   Evitar duplicatas quando o mesmo jogo for descoberto por mais de uma
    fonte; permitir revisão de correspondências ambíguas.
-   Exibir estados vazios, carregamento e erros.

### 6.2 Integrações

-   **Steam:** descobrir instalações locais a partir dos arquivos da
    própria Steam (bibliotecas e manifestos de aplicativos), identificar
    o estado de instalação e de execução e iniciar jogos pelo protocolo
    `steam://rungameid/<appid>`.
-   **Manual:** permitir selecionar executável, argumentos opcionais e
    diretório de trabalho. É o caminho suportado para jogos da Epic
    Games Store, da GOG e de qualquer outro launcher. Alguns desses
    jogos podem só abrir pelo cliente oficial; esse caso deve ser
    validado com jogos reais.
-   **Origens:** cada jogo tem uma origem. De fábrica existem Steam,
    Jogo Local, Yuzu e PlayStation 2; o usuário pode criar, renomear e excluir
    as próprias origens (por exemplo, "Nintendo 64" para um emulador
    novo). Só a Steam tem integração automática; jogos de qualquer outra
    origem são adicionados manualmente, apontando para o `.exe` do jogo ou
    para um atalho `.url` (atalhos das lojas, como Epic). O tempo de um
    atalho `.url`, ou de um jogo que se reabre por outro programa (como os
    do app Xbox), é medido pelo processo da janela do jogo (D-37).
-   **Emuladores:** as Configurações têm a aba "Emuladores", onde o usuário
    escolhe um emulador suportado (o Yuzu e o PCSX2, D-39) e indica o
    executável dele. Ao adicionar um jogo, escolher uma ROM no campo
    Executável, com o emulador dela configurado, já faz dele um jogo
    daquele emulador (Switch no Yuzu, PlayStation 2 no PCSX2); o launcher
    abre o jogo direto no emulador, sempre em tela cheia.
-   **Pasta das ROMs:** um emulador configurado pode ter uma pasta de ROMs.
    Os arquivos `.nsp` e `.xci` soltos nela (sem subpastas, sem
    atualizações nem DLCs) viram jogos sozinhos, com o nome tirado do
    arquivo, ao escolher a pasta, ao abrir o launcher e em "Atualizar
    biblioteca". Com o IGDB configurado, dados e artes são preenchidos
    quando um resultado tem o mesmo nome; senão, o jogo fica com o nome do
    arquivo. Um jogo removido volta enquanto a ROM estiver na pasta.

As integrações devem ser implementadas por adaptadores independentes.
Não presumir que todas as lojas ofereçam APIs públicas equivalentes.
Antes de implementar cada integração, documentar fontes de dados,
limitações, condições de teste e método de inicialização suportado.

### 6.3 Detalhes do jogo

-   Mostrar título, arte, tempo total de jogo, origem e estado de
    instalação quando conhecidos.
-   Em jogos da Steam, instalar e desinstalar pela própria Steam: "Instalar"
    no lugar de "Jogar" quando o jogo não está instalado, e "Desinstalar" nas
    opções. O usuário conclui na janela da Steam, por enquanto com o mouse.
-   Disponibilizar ação principal para iniciar o jogo. Enquanto o jogo abre,
    a imagem de abertura dele (por padrão, a imagem dos detalhes) cobre o monitor
    inteiro, e o jogo só é chamado com a tela já coberta. A imagem sai 2 s
    depois que o jogo entra em tela cheia (35 s depois que a janela dele
    aparece, se ficar em janela), em no máximo 60 s, ou com o botão B.
    1 s antes de ela sair por o jogo ter aberto, o cursor do mouse vai
    para o canto inferior direito do monitor, para não ficar no meio do
    jogo (D-36).
-   Mostrar tempo jogado, seja essa informação vinda de uma fonte
    externa ou registrada pelo launcher quando houver sessões
    observadas.
-   Mostrar metadados adicionais somente quando disponíveis.
-   Informar falhas de inicialização com uma mensagem útil e opção de
    tentar novamente.

### 6.4 Busca, filtros e ordenação

-   Busca por título (teclado virtual; ignora maiúsculas, acentos e
    pontuação).
-   Filtro por origem, incluindo as origens criadas pelo usuário.
-   Filtros "Instalados" (só os instalados) e "Não instalados" (só os
    confirmados como não instalados); o estado desconhecido só aparece com
    os dois desligados.
-   Os filtros se somam (decisão do dono do projeto, 2026-11-09): cada um
    ligado restringe mais a lista. "Ocultos" mostra só os jogos ocultos;
    "Zerados", só os zerados; "Instalados" com "Não instalados" não mostra
    nenhum jogo.
-   Ordenação alfabética, por atividade recente, por tempo de jogo, por
    % de conquistas (maior percentual primeiro; jogos sem conquistas
    conhecidas por último, depois dos que têm 0%), por origem (nome da origem) e por instalação (instalados, desconhecidos,
    não instalados). Em cada grupo, ordem alfabética. Ocultos e zerados
    não são ordenações, só filtros (decisão do dono do projeto,
    2026-11-09).
-   Padrão da Biblioteca: ordem alfabética, todos os jogos exceto os
    ocultos, que só aparecem com o filtro "Ocultos"; "Limpar filtros" fica
    ao lado da ordenação.
-   Busca, filtros e ordenação são mantidos ao navegar entre telas e
    voltam ao padrão quando o aplicativo é reiniciado.
-   Início: todos os jogos instalados e não ocultos, pela última sessão,
    do mais recente para o mais antigo. Com "Limitar quantidade de jogos
    na home" (Configurações › Aparência, D-31), só os 12 mais recentes;
    sem a opção, não há limite. No "Em cima", o limite é de 8, e a
    fileira termina com "Mostrar todos os jogos", no mesmo estilo do
    atalho de Configurações: o A mostra todos os jogos instalados, sem
    mudar a configuração, até fechar o Equon ou mudar o limite de novo.
    Com todos à mostra, a fileira termina com "Mostrar menos", que volta
    aos 8 com o foco em "Mostrar todos os jogos".
    Um jogo iniciado pelo botão Jogar ou por uma capa do Início vai para
    o começo da lista 5 s depois de abrir, com o foco nele, sem esperar a
    sessão terminar (decisão do dono do projeto). Só a tela muda: o banco
    continua gravando a última sessão quando ela termina.
    Quando a ordem muda, o foco segue o jogo em que estava; mas, se estava
    no primeiro lugar e outro jogo passa à frente (um jogo aberto fora do
    Equon, trazido pela sincronização da Steam ao abrir), o foco vai para
    o novo primeiro.
-   Com "Ignorar tela do jogo na home" (Configurações › Sistema, D-28), o
    A numa capa do Início inicia o jogo em vez de abrir a página dele; se
    o jogo não abrir, a página abre e explica o motivo. O X numa capa
    (ou, no "Em cima", nas conquistas do painel) abre a página do jogo, e o rodapé mostra "X Detalhes". A Biblioteca não muda.
-   Na posição "Em cima" das capas (D-29), um painel abaixo delas mostra
    o jogo em foco: logo, tempo de jogo e as 4
    últimas conquistas obtidas, navegáveis com o
    controle; A abre a página de conquistas do jogo. A fileira começa com
    um atalho para as Configurações, com cara de capa (D-32); o foco
    continua começando no primeiro jogo. Com o foco nele, abaixo aparecem
    as "Configurações rápidas" (D-33): atualizar a biblioteca, tela cheia,
    ignorar a tela do jogo na home e limitar os jogos na home, alteradas
    ali na hora.
-   Também só no "Em cima" (D-42, D-43), os jogos que o usuário pôs em
    pastas ficam nelas, do tamanho de uma capa, mas desenhadas como
    pastas (com uma aba em cima) com um mosaico das capas dos jogos
    delas, cada uma no lugar do seu jogo jogado mais recentemente. O A abre a
    pasta e leva o foco ao primeiro jogo dela; os jogos aparecem logo
    depois da pasta, 20 px mais baixos, com uma linha fina por cima deles.
    Com a pasta aberta, o foco não sai dos jogos dela (só desce para o
    painel do jogo); o B fecha a pasta e devolve o foco a ela. Com o mouse,
    clicar na pasta aberta a fecha, e abrir outra pasta fecha a primeira.
    Com o limite de jogos na home, cada pasta conta como um item dos 8,
    como um jogo; os jogos dentro dela não contam, e a pasta aberta mostra
    todos eles. O "Mostrar todos os jogos" leva o foco ao primeiro item que
    ficou de fora, jogo ou pasta. Os jogos fora de pastas aparecem como
    antes, de qualquer origem.
-   Pastas do Início (D-43, decisões do dono do projeto, 2026-12-20): só o
    menu de opções aberto de uma capa do Início tem "Adicionar à pasta"
    (depois de "Ocultar jogo") e, para um jogo que está numa pasta,
    "Remover da pasta"; o menu da Biblioteca e o da página do jogo não
    têm essas opções. "Adicionar à pasta" abre uma lista com "Criar nova
    pasta" (teclado na tela; o jogo já entra na pasta nova) e as outras
    pastas, em ordem alfabética. Um jogo fica em uma pasta só: escolher
    outra pasta, ou criar uma, move o jogo. "Remover da pasta" tira o jogo
    na hora. A pasta que perde o último jogo é apagada sozinha, inclusive
    quando o jogo vai para outra pasta ou é removido do Equon. Nomes de 1 a 40 caracteres, sem repetir
    (maiúsculas e minúsculas contam como iguais). As pastas só aparecem
    no "Em cima"; no "Centro", no "Embaixo" e na Biblioteca os jogos
    continuam soltos. As antigas pastas "Nintendo Switch" e "PlayStation
    2" viraram pastas comuns, com os jogos que tinham; não existem mais
    pastas automáticas.
-   Marcar como zerado e ocultar/mostrar ficam no menu de opções do
    jogo, para qualquer origem. O menu não tem "Conquistas", "Ver
    página do jogo" nem "Fechar", em nenhuma tela: fecha com B ou com um
    clique fora dele (decisão do dono do projeto, 2026-12-20).
-   Arquitetura preparada para filtros adicionais sem reconstruir a
    tela.

### 6.5 Sessões e tempo jogado

-   Registrar início e término das sessões iniciadas pelo launcher
    quando o estado do processo puder ser observado.
-   Tratar encerramento inesperado e desligamento do launcher sem
    corromper o histórico.
-   Para jogos Steam, a Steam é a fonte da verdade: a cada abertura do
    launcher, o tempo total e a última vez jogado são sincronizados com
    a conta Steam do usuário (inclui o tempo jogado em outros
    computadores) e sobrescrevem os valores locais. As sessões
    observadas somam sobre esse valor até a próxima abertura. Sem chave
    da Steam ou com falha na sincronização, nada é sobrescrito.
-   Jogos de outras origens usam o tempo medido pelo launcher somado ao
    tempo informado pelo usuário ao cadastrar ou editar o jogo.
-   Não prometer capturar perfeitamente todos os processos filhos ou
    jogos iniciados por launchers intermediários na primeira versão.
-   Para jogos Steam, o início e o fim da sessão são observados pelo
    estado do jogo nos arquivos da Steam; o resultado é de melhor
    esforço, com precisão limitada pela forma de observação.
-   Toda sessão observada soma tempo ao total do jogo, qualquer que seja
    a origem e mesmo que o jogo seja fechado à força. Se o próprio
    launcher for encerrado inesperadamente enquanto um jogo roda, a
    sessão é fechada no último registro periódico (heartbeat) e esse
    tempo também é somado.

### 6.6 Controle e navegação

-   Navegar entre regiões principais, listas, cards, diálogos e
    configurações.
-   Comunicar foco atual com indicação visual inequívoca.
-   Possuir um teclado virtual para digitação com o controle
-   Suportar confirmar, voltar, direções e rolagem.
-   Evitar que a navegação fique presa em regiões ou diálogos.
-   Disponibilizar alternativas de teclado e mouse.
-   Definir comportamento para controle desconectado e reconectado.
-   Usar uma estratégia de entrada que possa ser testada e ampliada.
-   Ao abrir, uma tela com o ícone e o nome do Equon (D-35) fica até as
    configurações, os jogos e a atualização da biblioteca da Steam
    estarem prontos, por pelo menos 1 s e no máximo 6 s; enquanto isso,
    os botões não fazem nada.

### 6.7 Configurações

-   Acesso pelo menu do sistema: botão Xbox do controle ou ícone no canto
    esquerdo do rodapé. O menu também alterna tela cheia e modo janela,
    desliga o computador e fecha o Equon; desligar e sair pedem confirmação.
-   Preferências visuais essenciais.
-   Configurações de navegação/entrada necessárias ao MVP.
-   Gerenciamento de caminhos e atualização das bibliotecas. A pasta da
    Steam é sempre detectada (registro do Windows e pasta padrão); todas as
    bibliotecas vêm do `libraryfolders.vdf`, sem caminho manual.
-   Conexões: SteamID64 e chaves da Steam Web API, do SteamGridDB e do
    TheGamesDB (guardadas criptografadas), "Atualizar biblioteca", que também traz os
    jogos comprados e não instalados da conta Steam.
-   Aba "Emuladores" para indicar o executável de cada emulador suportado.
-   Aba "Sistema" com as opções "Iniciar em tela cheia" e "Iniciar com o
    sistema", desmarcadas por padrão, e "Sons da interface", marcada por
    padrão.
-   Aba "Aparência" com "Mostrar arte do jogo como background", desmarcada
    por padrão: no Início, a imagem da home do jogo em foco (D-30; sem ela,
    a de abertura e, sem esta, a de fundo) fica atrás de tudo, desfocada e
    escurecida. O usuário escolhe o desfoque (0 a 10)
    e o escurecimento (0% a 90%).
-   Sons da interface: ao mover o foco, trocar de seção (LB/RB), confirmar,
    voltar, jogar ou instalar, abrir um modal e abrir o menu do sistema. Em silêncio
    enquanto um jogo está aberto ou com o Equon em segundo plano.
-   Aba "Armazenamento" com o espaço livre de cada disco e quanto cada jogo
    instalado ocupa nele (D-34), numa barra dividida por jogo com legenda.
    Jogos da Steam e ROMs com o tamanho exato; jogos manuais pela soma da
    pasta do executável ("aprox."); atalhos `.url` sem tamanho.
-   Aba "Sobre" com informações básicas do sistema.
-   Opções para adicionar, editar e remover jogos manuais.
-   Informações básicas de diagnóstico para facilitar suporte.

### 6.8 Conquistas e progresso

#### Visão geral de conquistas

-   Disponibilizar uma área própria de Conquistas na navegação
    principal.
-   Exibir estatísticas agregadas da conta: total (soma de platinas,
    ouro, prata e bronze) e quantidades por categoria de troféu,
    conforme os dados persistidos e as regras de contagem deste
    documento.
-   Exibir uma lista dos jogos que possuem suporte a conquistas,
    inclusive os ocultos, com arte, título, origem, percentual de conclusão e quantidade
    desbloqueada em relação ao total conhecido.
-   A ordenação padrão da lista deve ser pela última sessão, começando
    pelo jogo jogado mais recentemente.
-   Disponibilizar também as ordenações por percentual de conclusão, do
    maior para o menor, e alfabética.
-   Não usar quantidades fixas ou exemplos numéricos dos mockups como
    requisitos. Os totais exibidos devem ser calculados a partir dos
    dados reais disponíveis.

#### Detalhes das conquistas de um jogo

-   Exibir o título do jogo, a quantidade de conquistas desbloqueadas em
    relação ao total conhecido e o percentual de conclusão, quando
    calculável.
-   Exibir os totais de troféus por categoria para o jogo, conforme as
    conquistas conhecidas e desbloqueadas.
-   Separar visualmente as conquistas obtidas das conquistas não
    obtidas.
-   Nas conquistas obtidas, ordenar pela data de aquisição, começando
    pela mais recente. Conquistas sem data de aquisição disponível devem
    aparecer depois das que possuem data.
-   Nas conquistas não obtidas, ordenar pela raridade, começando pela
    menos rara e seguindo até a mais rara. Usar o percentual global de
    desbloqueio como referência: maior percentual primeiro e menor
    percentual depois. Conquistas sem percentual global conhecido devem
    aparecer após as que possuem esse dado.
-   Exibir nome, descrição, ícone, estado de desbloqueio e data de
    aquisição quando essas informações estiverem disponíveis.
-   Exibir o percentual global de desbloqueio quando fornecido pela
    plataforma.

#### Platina

-   Quando todas as conquistas conhecidas de um jogo estiverem
    desbloqueadas e houver pelo menos uma conquista conhecida,
    apresentar o estado de jogo platinado.
-   Dar destaque visual à platina na tela de detalhes do jogo.
-   Jogos sem conquistas conhecidas não devem ser considerados
    platinados.

#### Sincronização e disponibilidade

-   Sincronizar as conquistas de todos os jogos compatíveis somente
    quando o usuário solicitar explicitamente uma sincronização manual.
-   Sincronizar automaticamente as conquistas apenas do jogo que acabou
    de ser fechado, quando esse jogo oferecer suporte e o encerramento
    puder ser observado pelo launcher.
-   Não executar sincronização periódica ou sincronização automática de
    toda a biblioteca.
-   Executar sincronizações em segundo plano, sem bloquear a interface,
    e apresentar progresso/resultado quando viável.
-   Armazenar os dados localmente, preservando as últimas informações
    válidas quando uma fonte estiver temporariamente indisponível.
-   Diferenciar dados atualizados, dados desatualizados e informações
    indisponíveis.
-   Para um jogo que não ofereça suporte a conquistas, apresentar uma
    mensagem explícita informando que aquele jogo não possui conquistas.
    Não apresentar o caso como erro de sincronização.
-   Respeitar as permissões, configurações de privacidade e limitações
    de cada plataforma.
-   Isolar falhas na sincronização de conquistas para que não
    comprometam a biblioteca ou a inicialização dos jogos.

### 6.9 Artes e metadados

-   Cada jogo pode ter seis artes: **capa quadrada** (Biblioteca),
    **capa vertical 2:3** (Início, esticada para caber inteira), **logotipo**, **imagem dos detalhes**
    (de preferência 1920×1080; como a de abertura e a da home, aceita qualquer
    proporção e aparece inteira, com faixas pretas; D-41), **imagem de cabeçalho** (header) e **imagem de abertura**
    (mostrada enquanto o jogo abre; por padrão é a imagem dos detalhes, e o
    usuário pode escolher outra em "Editar artes").
-   Fontes: Steam (`header_image` e capturas de tela dos metadados),
    SteamGridDB (capas quadrada e vertical e logotipo, com chave de API
    pessoal gratuita), IGDB (capa vertical, logotipo e imagem de fundo, com
    um app próprio e gratuito da Twitch), TheGamesDB (fanart e prints para as
    imagens 16:9, com chave própria, só quando o usuário pede; D-40) e arquivos
    locais escolhidos pelo usuário. Não usar buscas de imagens da web.
-   Em jogos novos da Steam, com o IGDB configurado, o logotipo e a imagem
    de fundo vêm primeiro do IGDB, e o que ele não tiver vem da fonte
    anterior. A capa vertical vem do SteamGridDB e, se ele não tiver, do
    IGDB. Artes que o jogo já tem não são trocadas.
-   Para jogos manuais, a busca no SteamGridDB é feita por título e o
    usuário confirma qual resultado corresponde ao jogo.
-   O formulário de adicionar pede só título, executável, tempo de jogo e
    argumentos; a origem é Jogo Local. Ao salvar, o usuário sempre confirma
    o jogo nos resultados do IGDB, que preenche o resto. Metadados, origem
    e imagens só são informados à mão na edição. A descrição vem em inglês
    e pode ser editada; os gêneros são guardados em português.
-   Se o IGDB não puder responder, o jogo é salvo com o que foi digitado e
    um aviso explica o motivo. Sem resultados, o usuário pode buscar outro
    nome ou salvar sem dados do IGDB.
-   Ao editar um jogo, o IGDB só preenche campos vazios e nunca troca artes
    que o jogo já tem.
-   Jogos da Steam também têm "Editar jogo", com o nome, a descrição, o
    desenvolvedor, a data de lançamento e a classificação indicativa.
    Executável, tempo de jogo e origem vêm da Steam e não são editados; o
    nome do jogo aparece ao lado do título do formulário. O nome que o
    usuário der (D-38) é o mostrado, ordenado e buscado em todo o app, e a
    Steam nunca o substitui; deixar vazio volta ao nome da Steam.
-   A ordenação por título ignora ™, ® e © (D-38). Cada um desses campos tem
    o seu próprio "Preencher com IGDB", que preenche só aquele campo e troca
    o valor mesmo se ele já estiver preenchido (nada é gravado até salvar).
    O primeiro botão usado pede para confirmar o jogo no IGDB; os outros
    usam o mesmo jogo enquanto o formulário estiver aberto. Se o IGDB não
    tiver aquela informação, um aviso aparece embaixo do campo. Os gêneros
    continuam vindo da Steam, e as artes ficam com "Editar artes".
-   Jogos da Steam, instalados ou não, têm "Remover jogo" nas opções
    (D-26), indisponível enquanto o jogo roda. A confirmação tem
    "Cancelar" (foco inicial), "Remover" e "Remover e criar exceção" e
    explica que o jogo, o tempo registrado no Equon, as conquistas e as artes
    são apagados do Equon, sem mudar nada na conta Steam. Só "Remover": o
    jogo volta só quando o usuário usar "Atualizar biblioteca" nas
    Configurações (nem na próxima abertura, nem pela verificação de 10 s),
    se ainda estiver na conta ou instalado. Com a exceção, ele não será mais
    adicionado ao Equon. As exceções ficam em Configurações › Conexões ›
    "Jogos ignorados", onde cada uma pode ser desfeita depois de confirmar;
    o jogo volta do mesmo jeito, no próximo "Atualizar biblioteca".
-   O menu de opções de qualquer jogo tem "Editar artes", com a capa
    vertical, a capa quadrada, o logotipo e a imagem dos detalhes. Cada arte pode
    vir do IGDB (menos a capa quadrada), de uma galeria do SteamGridDB (menos
    a imagem dos detalhes) ou de um arquivo do PC, e pode ser removida. Em jogos da
    Steam, a imagem dos detalhes também pode vir de uma galeria com o fundo da
    loja e as prints. Em qualquer jogo, as imagens largas (dos detalhes,
    de abertura e da home) também podem vir de uma galeria do TheGamesDB,
    com as fanarts e até 3 prints: o usuário confirma o jogo, buscado pelo nome na plataforma
    da origem dele, e escolhe uma imagem. Nada muda até o usuário salvar,
    e uma arte removida não volta sozinha.
-   Os metadados da Steam (título, descrição, desenvolvedor, data,
    classificação indicativa e gêneros) e as artes são obtidos **apenas
    quando o jogo é descoberto ou adicionado**; não há atualização
    periódica. Se a obtenção falhar, ela é tentada novamente em uma
    atualização posterior da biblioteca.
-   As artes ficam em cache local; a interface nunca depende de imagens
    remotas em tempo de execução.
-   Arte escolhida pelo usuário nunca é substituída por um download
    automático.
-   Sem arte disponível, a interface mostra um placeholder; o
    aplicativo continua plenamente utilizável sem a chave do SteamGridDB.

## 7. Requisitos não funcionais

### Desempenho

-   Evitar carregar todas as imagens em alta resolução simultaneamente.
-   Usar carregamento progressivo, cache e dimensões adequadas para
    capas.
-   Evitar bloqueio da interface durante varreduras de bibliotecas ou
    leitura de metadados.
-   Definir orçamento de desempenho após medir um protótipo em hardware
    de referência; não estabelecer números arbitrários antes da medição.

### Segurança

-   Desativar Node integration no renderer.
-   Usar `contextIsolation` e uma API de preload explícita.
-   Validar argumentos e payloads IPC.
-   Expor apenas operações necessárias; nunca expor acesso arbitrário ao
    sistema de arquivos ou execução de comandos ao renderer.
-   Tratar caminhos e argumentos de executáveis como entradas não
    confiáveis.
-   Não armazenar logins nem senhas de lojas no MVP.
-   As chaves de API (Steam Web API, SteamGridDB e TheGamesDB) são armazenadas
    criptografadas com os recursos do sistema (Electron `safeStorage`),
    só são descriptografadas no processo principal e nunca vão para a
    interface, para logs ou para mensagens de erro.

### Confiabilidade

-   Uma loja indisponível não deve impedir a abertura do launcher.
-   Falhas de descoberta devem gerar diagnóstico por integração.
-   Atualizações de dados devem preservar registros válidos.
-   Operações de banco devem usar migrações versionadas.

### Compatibilidade

-   Windows como plataforma inicial.
-   Validar o layout em 1920×1080, 1280×720 e 2560×1440.
-   Não depender de monitor ultrawide ou segundo monitor.
-   Definir versões mínimas de Windows e hardware antes da distribuição
    pública.

### Acessibilidade e legibilidade

-   Contraste suficiente para textos e foco.
-   Estados não comunicados apenas por cor.
-   Tamanhos legíveis a distância.
-   Opção de reduzir ou desativar animações essenciais quando viável.

## 8. Requisitos de design

-   Direção híbrida e autoral: artes grandes, organização editorial e
    referências retrô discretas.
-   Navegação híbrida: estrutura principal compacta, com navegação
    contextual quando útil.
-   Densidade equilibrada: mostrar uma quantidade útil de jogos sem
    reduzir demais a legibilidade das capas.
-   Priorizar um layout 16:9 de monitor convencional.
-   Foco de controle visível e consistente.
-   Definir estados de carregamento, vazio, erro, indisponível e
    confirmação para cada fluxo relevante.

## 9. Critérios de aceitação do MVP

O MVP poderá ser considerado funcional quando:

1.  O aplicativo inicia sem exigir um servidor local separado.
2.  A biblioteca mostra jogos de fontes integradas e jogos manuais que
    tenham sido detectados/configurados.
3.  O usuário consegue selecionar e iniciar um jogo manual válido.
4.  Cada integração implementada pode falhar isoladamente sem derrubar a
    aplicação.
5.  A busca, os filtros e a ordenação produzem resultados coerentes.
6.  Os fluxos principais podem ser concluídos usando somente controle.
7.  As preferências e os registros de sessão persistem após reiniciar o
    aplicativo.
8.  Erros de inicialização são apresentados de forma compreensível.
9.  Os testes automatizados principais passam.
10. O aplicativo funciona nas resoluções-alvo sem exigir ultrawide.
11. A área de Conquistas apresenta a ordenação padrão e alternativa
    definidas; os detalhes de cada jogo ordenam conquistas obtidas e não
    obtidas conforme suas regras específicas.
12. A sincronização completa da biblioteca só ocorre por ação manual,
    enquanto o fechamento de um jogo compatível sincroniza somente as
    conquistas daquele jogo.
13. Jogos sem suporte a conquistas apresentam uma mensagem informativa,
    sem serem tratados como falha.
14. Cada jogo mostra suas artes em cache ou placeholders; falhas de
    download ou ausência de chave não impedem o uso do aplicativo.
15. Metadados e artes são obtidos apenas na descoberta ou adição do
    jogo, e uma falha de obtenção é tentada novamente depois.

## 10. Fora de escopo até decisão posterior

-   Atualização automática do launcher.
-   Inicialização automática com o Windows.
-   Modo kiosk ou substituição do shell do Windows.
-   Suporte a Linux/macOS.
-   Temas externos e extensões.
-   Controle remoto por celular.
-   Desinstalar jogos que não sejam da Steam pelo launcher.

## 11. Riscos e perguntas em aberto

-   Os métodos de descoberta e inicialização variam entre lojas e podem
    mudar.
-   Nem todos os jogos informam estado de instalação ou tempo jogado da
    mesma forma.
-   Jogos com launchers intermediários podem exigir estratégias
    específicas de monitoramento.
-   Metadados e imagens dependem de fontes externas (Steam, SteamGridDB,
    IGDB e TheGamesDB), chaves de API e limites de uso (o TheGamesDB tem uma
    cota mensal pequena, por isso só é consultado quando o usuário pede); as artes são
    contribuídas pela comunidade e devem ficar apenas em cache pessoal e
    local, sem redistribuição.
-   O seletor de arquivos nativo do Windows não é navegável com
    controle; o fluxo de adicionar jogo manual (executável e imagens)
    pode exigir um navegador de arquivos próprio.
-   Os flags de estado dos manifestos da Steam não são um contrato
    oficial e podem mudar; é preciso validar em instalações reais.
-   Alguns jogos de outros launchers (por exemplo, da Epic) podem só
    abrir pelo cliente oficial.
-   A estratégia de navegação por controle deve ser validada em hardware
    real.
-   O Electron foi adotado como base; seu consumo e responsividade
    ainda devem ser medidos em um protótipo em hardware real.

## 12. Estratégia de entrega

1.  Validar o PRD.
2.  Definir e prototipar o design system.
3.  Documentar decisões técnicas e contratos.
4.  Criar a fundação e testes.
5.  Implementar um fluxo vertical mínimo: abrir a biblioteca, selecionar
    um jogo manual e iniciá-lo.
6.  Adicionar integrações individualmente.
7.  Validar controles, desempenho, recuperação de erros e empacotamento.

## 13. Definição de pronto para cada tarefa

Uma tarefa só está concluída quando:

-   Atende aos critérios de aceitação documentados.
-   Respeita os limites entre módulos e as regras de segurança.
-   Inclui testes adequados ao risco da alteração.
-   Não introduz dependências sem justificativa.
-   Atualiza documentação afetada.
-   Informa limitações conhecidas e como validar manualmente o
    resultado.
