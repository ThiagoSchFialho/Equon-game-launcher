# Equon Game Launcher — Contexto do Banco de Dados

**Versão:** 0.5
**Status:** Rascunho — alinhado às decisões D-01 a D-17 do `ARCHITECTURE.md`
**Idioma:** português
**Finalidade:** descrever o modelo de dados, as regras de integridade e as decisões que a IA de programação e as pessoas devem respeitar ao criar migrações, repositórios e casos de uso.

Quando este documento e o código divergirem, atualize o documento no mesmo commit. Mudanças de schema exigem migração versionada.

---

## 1. Contexto e premissas

- Aplicativo desktop para Windows, com **um único usuário local** e **uma única conta Steam**.
- Banco: **SQLite embutido** (D-02). Não existe servidor de banco. O arquivo fica na pasta de dados do aplicativo.
- Driver: `better-sqlite3`. Acesso por **repositórios** com SQL escrito à mão; sem ORM (D-03). SQL existe apenas em `infrastructure/persistence`.
- Migrações: arquivos `.sql` versionados em `src/infrastructure/persistence/migrations/` (`0001_init.sql`, ...), embutidos no bundle e listados em `migrations/index.ts`. Um executor pequeno os aplica em ordem e registra a versão em `PRAGMA user_version`. Cada migração roda em transação junto com a atualização da versão; as chaves estrangeiras são desligadas fora da transação e `foreign_key_check` precisa passar antes do commit.
- **Obrigatório:** executar `PRAGMA foreign_keys = ON` em **toda** conexão. Sem isso o SQLite ignora as chaves estrangeiras e os `ON DELETE CASCADE` não funcionam.
- O estado de desbloqueio das conquistas fica em `ACHIEVEMENTS`. **Não** criar `USER_ACHIEVEMENTS` nem perfis múltiplos.
- Fontes Steam usadas: arquivos locais da Steam (instalação), `appdetails` (metadados), Steam Web API (conquistas) e SteamGridDB (artes). O IGDB preenche jogos manuais e é a primeira fonte do logo e da imagem de fundo de jogos da Steam, além de alternativa para a capa vertical (`ARCHITECTURE.md` §3.17). Epic Games e GOG **não** têm integração automática; esses jogos são adicionados manualmente (`origin = 'manual'`). Jogos de emuladores também são adicionados manualmente, cada um com a sua origem (ver 3.10); o único emulador suportado é o Yuzu (3.12).
- Segredos (chaves de API) nunca ficam em texto puro no banco (D-04).

---

## 2. Convenções de tipos (SQLite)

| Conceito | Tipo no SQLite | Observação |
| --- | --- | --- |
| Identificador interno | `INTEGER PRIMARY KEY` | `AUTOINCREMENT` só se for preciso impedir reuso de id |
| Texto | `TEXT` | Limites de tamanho, se necessários, com `CHECK` |
| Data e hora | `TEXT` em ISO-8601 UTC (`2026-11-01T12:34:56Z`) | Um único formato em todo o banco |
| Data | `TEXT` (`YYYY-MM-DD`) | |
| Booleano | `INTEGER` com `CHECK (col IN (0,1))` | `0` falso, `1` verdadeiro |
| Percentual / decimal | `REAL` | |
| Valor enumerado | `TEXT` + `CHECK (col IN (...))` | Espelhado por tipo união no TypeScript |
| Dado binário (segredo criptografado) | `BLOB` | |

Pontos de atenção:

- **SteamID64 não cabe com segurança em número JavaScript** (passa de 2^53). Por isso `USERS.steam_id` é `TEXT` (17 dígitos). Já o **App ID** de um jogo é pequeno e pode ser `INTEGER`.
- `UNIQUE` aceita vários `NULL` no SQLite, o que é o comportamento desejado para colunas opcionais como `GAMES.steam_id`.
- A ordem padrão de `NULL` difere entre bancos. Sempre especificar explicitamente quando a ordenação importar (por exemplo, "sem data por último").
- Todas as tabelas são `STRICT` (o SQLite empacotado, 3.53.4, suporta; o recurso existe desde o 3.37). O banco recusa, por exemplo, texto em coluna `INTEGER`.
- Colunas booleanas e enumeradas sempre têm `CHECK`, inclusive as que aceitam `NULL` (`installed IN (0,1)` ou `NULL`).
- Upserts usam `INSERT ... ON CONFLICT (...) DO UPDATE`. A cláusula de atualização **nunca** pode tocar em `hidden` nem em `beated`.

---

## 3. Tabelas

### 3.1 `GAMES`

Um registro por jogo, de qualquer origem.

| Coluna | Tipo | Regras |
| --- | --- | --- |
| `id` | `INTEGER PRIMARY KEY` | Identificador interno |
| `steam_id` | `INTEGER` | App ID da Steam. Opcional e `UNIQUE` quando presente |
| `title` | `TEXT NOT NULL` | |
| `display_title` | `TEXT` | Nome que o usuário deu ao jogo (D-38): quando existe, é o nome mostrado, ordenado e buscado em todo o app; `NULL` = o próprio `title`. A sincronização nunca grava nele, então o nome da Steam não o substitui; salvar vazio ou igual ao `title` grava `NULL`. `CHECK` de 1 a 200 caracteres. Migração `0024` |
| `description` | `TEXT` | |
| `developer` | `TEXT` | |
| `release_date` | `TEXT` | `YYYY-MM-DD` |
| `time_last_played` | `TEXT` | Data/hora UTC da última sessão; `NULL` se nunca jogado |
| `hidden` | `INTEGER NOT NULL DEFAULT 0` | Flag manual (`CHECK IN (0,1)`). Nunca sobrescrita por sincronização |
| `installed` | `INTEGER` | `1` instalado, `0` confirmado como não instalado, `NULL` desconhecido (D-06); `CHECK (installed IN (0,1))` |
| `playtime` | `INTEGER NOT NULL DEFAULT 0` | Minutos medidos pelo launcher; `CHECK (playtime >= 0)` |
| `beated` | `INTEGER NOT NULL DEFAULT 0` | Flag manual (`CHECK IN (0,1)`). Nunca sobrescrita por sincronização |
| `required_age` | `TEXT` | Classificação indicativa |
| `origin` | `TEXT NOT NULL` | FK para `ORIGINS(key)` com `ON DELETE RESTRICT` (D-05) |
| `metadata_fetched_at` | `TEXT` | Preenchido somente após salvar uma resposta válida de metadados (D-16) |
| `artwork_checked_at` | `TEXT` | UTC de quando a fila de artes obteve respostas para o jogo (Fase 8). Com data, não se tenta de novo ao abrir, mesmo sem arte disponível; "Atualizar biblioteca" e salvar uma chave do SteamGridDB tentam de novo. `NULL` = falta tentar; sem rede ou com chave inválida continua `NULL` |
| `achievements_synced_at` | `TEXT` | UTC da última sincronização de conquistas que deu certo (Fase 7). `NULL` = nunca sincronizado; data preenchida e nenhuma linha em `ACHIEVEMENTS` = o jogo não tem conquistas |
| `steam_playtime_baseline` | `INTEGER` | Minutos informados pela Steam na última sincronização de tempo de jogo (3.11); `CHECK (>= 0)`; `NULL` se nunca sincronizado |
| `steam_synced_at` | `TEXT` | UTC da última sincronização de tempo de jogo com a Steam; preenchido junto com `steam_playtime_baseline` (`CHECK`: os dois nulos ou os dois preenchidos) |
| `playtime_offset` | `INTEGER NOT NULL DEFAULT 0` | Minutos informados pelo usuário ao cadastrar/editar um jogo que não é da Steam (tempo jogado fora do launcher); `CHECK (>= 0)`. Migração `0002` |

Regras:

- `origin` identifica a **fonte do registro**, não o estado de instalação. Os valores possíveis estão na tabela `ORIGINS` (3.10), não fixos no schema.
- Jogos com `origin = 'steam'` devem ter `steam_id` (`CHECK (origin <> 'steam' OR steam_id IS NOT NULL)`).
- Jogos da Epic, GOG e de outros launchers são cadastrados como `manual`. Jogos do Yuzu usam a origem `yuzu`, e os do PCSX2 a origem `ps2` (3.12).
- Só jogos descobertos pelo adaptador da Steam usam `steam`; o usuário nunca escolhe `steam` ao adicionar um jogo.
- `hidden` e `beated` começam em `0` e só mudam por ação do usuário.
- `playtime` nunca é negativo. A regra de cálculo está em 3.8; para jogos Steam sincronizados, ver 3.11.
- `steam_playtime_baseline`, `steam_synced_at` e `playtime_offset` são internos: a interface mostra só `playtime` e `time_last_played`.
- Possíveis duplicidades entre um jogo manual e um jogo Steam **não** são mescladas automaticamente: vão para revisão do usuário.
- `metadata_fetched_at IS NULL` significa que os metadados ainda não foram obtidos (ou a tentativa falhou) e podem ser tentados de novo. Um jogo sem descrição de verdade, mas com `metadata_fetched_at` preenchido, **não** é buscado outra vez.
- A loja responder que o jogo **não tem página** (`success: false`, como uma beta encerrada ou um jogo retirado da loja) é uma resposta, não uma falha (decisão do dono do projeto, 2026-11-08): `metadata_fetched_at` é preenchido e nada mais é gravado, para o jogo não ser consultado de novo a cada abertura. Falhas de rede, limite de requisições e respostas inválidas continuam deixando `NULL`.
- Em jogos Steam, o usuário pode editar só `description`, `developer`, `release_date` e `required_age` (decisão do dono do projeto, 2026-11-07). `title`, `steam_id`, `origin`, o tempo de jogo e a configuração de execução continuam vindo só da Steam. Por isso os metadados da loja (`appdetails`) **só preenchem esses campos quando estão vazios** e nunca trocam um valor já salvo; uma edição feita antes de os metadados chegarem não se perde.

### 3.2 Estado de instalação de jogos Steam (D-06, D-12)

Fonte: arquivos locais da Steam. Localizar a Steam (registro do Windows, valor `SteamPath` em `HKCU\Software\Valve\Steam`, com fallback para a pasta padrão e sobrescrita do usuário), ler `steamapps/libraryfolders.vdf` e, em cada biblioteca, os arquivos `appmanifest_<appid>.acf`, interpretando o campo `StateFlags`.

Regras de gravação em `GAMES.installed`:

- Jogo encontrado na varredura → `1`.
- Jogo ausente da varredura → `0` **somente se** o `libraryfolders.vdf` e **todas** as bibliotecas listadas foram lidos com sucesso. Caso contrário → `NULL` (por exemplo, HD externo desconectado).
- Steam não encontrada, ou erro geral de leitura → **não alterar nada**.
- Uma leitura que falhou **nunca** pode gravar `0`.
- Estados transitórios (rodando, instalando, atualizando, pausado, atualização necessária, arquivos corrompidos) **não são gravados**; são lidos ao vivo e exibidos na interface.
- A varredura local só enxerga jogos com manifesto (instalados ou em instalação). Os jogos comprados e não instalados vêm do `GetOwnedGames` (precisa de chave; seção 3.11).
- **Checagem local (decisão do dono do projeto, Fase 8):** além da abertura e de "Atualizar biblioteca", a varredura local se repete a cada 10 s e quando a janela volta ao foco, para perceber jogos instalados ou removidos na Steam. Não usa a rede, grava só o que mudou, não atualiza títulos de jogos já conhecidos e segue as mesmas regras acima. Não roda enquanto houver jogo aberto. Um jogo novo entra na biblioteca e recebe metadados e artes pela fila normal.
- Não reutilizar o método da Steam para jogos manuais.

**Jogos de outras origens (decidido na Fase 4):** o estado vem da existência do executável da configuração de lançamento (3.7), conferida no processo principal sempre que a biblioteca ou o jogo é carregado:

- o arquivo existe → `1`;
- não existe (`ENOENT`) → `0`;
- erro de leitura (por exemplo, disco externo desconectado ou sem permissão) → `NULL`. Uma leitura que falhou nunca grava `0`.
- O botão Jogar só fica disponível com `1`.

### 3.3 `USERS`

Uma única linha, com a configuração do usuário local.

| Coluna | Tipo | Regras |
| --- | --- | --- |
| `id` | `INTEGER PRIMARY KEY` | `CHECK (id = 1)`; o repositório sempre usa `id = 1` (D-10) |
| `steam_id` | `TEXT UNIQUE` | SteamID64 (17 dígitos, validar com `^\d{17}$`); `NULL` enquanto não configurado. O banco também verifica: 17 caracteres, só dígitos |
| `steam_api_key_encrypted` | `BLOB` | Chave da Steam Web API criptografada com `safeStorage` (D-04) |
| `steamgriddb_api_key_encrypted` | `BLOB` | Chave do SteamGridDB criptografada com `safeStorage` (D-15) |
| `igdb_client_id_encrypted` | `BLOB` | Client ID do app da Twitch para o IGDB, criptografado com `safeStorage` (D-18) |
| `igdb_client_secret_encrypted` | `BLOB` | Client Secret do app da Twitch para o IGDB, criptografado com `safeStorage` (D-18). O token de acesso fica só na memória |
| `thegamesdb_api_key_encrypted` | `BLOB` | Chave do TheGamesDB criptografada com `safeStorage` (D-40, migração `0026`) |
| `platine` | `INTEGER NOT NULL DEFAULT 0` | Jogos com platina; `CHECK (>= 0)` |
| `gold` | `INTEGER NOT NULL DEFAULT 0` | Conquistas ouro desbloqueadas; `CHECK (>= 0)` |
| `silver` | `INTEGER NOT NULL DEFAULT 0` | Conquistas prata desbloqueadas; `CHECK (>= 0)` |
| `bronze` | `INTEGER NOT NULL DEFAULT 0` | Conquistas bronze desbloqueadas; `CHECK (>= 0)` |
| `start_fullscreen` | `INTEGER NOT NULL DEFAULT 0` | Abrir o launcher em tela cheia (D-20); `CHECK (IN (0, 1))` |
| `ui_sounds` | `INTEGER NOT NULL DEFAULT 1` | "Sons da interface" (D-24), ligados por padrão; `CHECK (IN (0, 1))`. Migração `0016` |
| `home_art_background` | `INTEGER NOT NULL DEFAULT 0` | "Mostrar arte do jogo como background" (D-25), desligado por padrão; `CHECK (IN (0, 1))`. Migração `0017` |
| `home_art_blur` | `INTEGER NOT NULL DEFAULT 4` | Nível de desfoque dessa arte; `CHECK (BETWEEN 0 AND 10)`. Migração `0017` |
| `home_art_dim` | `INTEGER NOT NULL DEFAULT 60` | Escurecimento dessa arte, em %; `CHECK (BETWEEN 0 AND 90 AND home_art_dim % 10 = 0)`. Migração `0017` |
| `home_cover_size` | `INTEGER NOT NULL DEFAULT 74` | "Capas da home" › Tamanho (D-27); `CHECK (BETWEEN 1 AND 100)`. O padrão é o tamanho de antes. Migração `0019` |
| `home_cover_gap` | `INTEGER NOT NULL DEFAULT 35` | "Capas da home" › Espaçamento (D-27); `CHECK (BETWEEN 1 AND 100)`. O padrão é o espaço de antes. Migração `0019` |
| `home_cover_position` | `TEXT NOT NULL DEFAULT 'center'` | "Capas da home" › Posição (D-27); `CHECK (IN ('top', 'center', 'bottom'))`. Migração `0019`; `'top'` ("Em cima") na `0020`, que recria `USERS` (o SQLite não muda um `CHECK` no lugar) copiando todas as colunas, chaves criptografadas incluídas |
| `home_direct_launch` | `INTEGER NOT NULL DEFAULT 0` | "Ignorar tela do jogo na home" (D-28): no Início, o A inicia o jogo; desligado por padrão; `CHECK (IN (0, 1))`. Migração `0021` |
| `home_limit_games` | `INTEGER NOT NULL DEFAULT 0` | "Limitar quantidade de jogos na home" (D-31): o Início mostra só os 12 jogados mais recentemente (8 no "Em cima"); desligado por padrão; `CHECK (IN (0, 1))`. Migração `0023` |

Regras:

- A linha `id = 1` é criada pela migração inicial; o repositório nunca precisa tratar a ausência dela.
- Preferências do usuário ficam em colunas desta tabela (D-20). "Iniciar com o sistema" não é guardado aqui: quem sabe se está ativo é o Windows.
- As chaves só são descriptografadas no processo principal, na hora de uma requisição. Nunca vão para a interface, para logs ou para mensagens de erro.
- O total exibido na tela de Conquistas soma platinas, ouro, prata e bronze (decisão do dono do projeto, Fase 7). Os troféus de jogos ocultos contam, e esses jogos também aparecem na lista.
- Os contadores são **agregados derivados** de `ACHIEVEMENTS`. São recalculados a partir dos dados persistidos, na mesma transação da sincronização; nunca incrementados às cegas.

### 3.4 `ACHIEVEMENTS`

Definição e estado pessoal de cada conquista de um jogo.

| Coluna | Tipo | Regras |
| --- | --- | --- |
| `id` | `INTEGER PRIMARY KEY` | |
| `game_id` | `INTEGER NOT NULL` | FK para `GAMES(id)` com `ON DELETE CASCADE` |
| `api_name` | `TEXT NOT NULL` | Nome interno estável vindo da Steam |
| `display_name` | `TEXT NOT NULL` | |
| `description` | `TEXT` | Pode ser nula (conquistas ocultas) |
| `icon` | `TEXT` | URL do ícone da conquista obtida; segue a política de cache de artes |
| `icon_locked` | `TEXT` | URL do ícone da conquista bloqueada (`icongray` da Steam; nem sempre é uma cópia em cinza de `icon`). Preenchido pela sincronização |
| `unlocked` | `INTEGER NOT NULL DEFAULT 0` | `CHECK (unlocked IN (0,1))` |
| `unlocked_at` | `TEXT` | `NULL` se bloqueada ou desconhecida |
| `global_percent` | `REAL` | Percentual global; `NULL` se desconhecido (nunca `0` por falta de dado); `CHECK (global_percent BETWEEN 0 AND 100)` |
| `tier` | `TEXT NOT NULL` | `CHECK (tier IN ('bronze','silver','gold'))` |

Restrições: `UNIQUE (game_id, api_name)`.

Regras de tier (calculado na camada de aplicação, função pura — D-09):

- `global_percent <= 15` → `gold`
- `global_percent > 15` e `< 50` → `silver`
- `global_percent >= 50` → `bronze`
- `global_percent` nulo → `bronze`

Os valores são percentuais (`15.0` significa 15%).

Platina: o jogo tem ao menos uma conquista conhecida e **todas** as conquistas conhecidas estão desbloqueadas. Calculada a partir das linhas reais, nunca de um percentual arredondado.

Progresso pessoal: `desbloqueadas / total conhecido × 100`. Quando o total é zero, o progresso é "indisponível", sem divisão por zero.

Ordenação (regras de apresentação):

- Visão geral dos jogos: por `GAMES.time_last_played` decrescente (padrão), por percentual de conclusão decrescente ou por título em ordem alfabética; desconhecidos por último.
- Desbloqueadas: `unlocked_at` decrescente, `NULL` por último.
- Bloqueadas: `global_percent` decrescente (menos raras primeiro), `NULL` por último.
- Desempate estável: `display_name`, depois `api_name`.

### 3.5 `GENRES`

| Coluna | Tipo | Regras |
| --- | --- | --- |
| `id` | `INTEGER PRIMARY KEY` | |
| `name` | `TEXT NOT NULL UNIQUE COLLATE NOCASE` | Nomes normalizados para evitar duplicidade |

Normalização: remover espaços nas pontas e colapsar espaços repetidos. A unicidade não diferencia maiúsculas (`Action` e `action` são o mesmo gênero); o nome guardado é o da primeira vez que apareceu.

### 3.6 `GAME_GENRES`

Relação muitos-para-muitos entre jogos e gêneros.

| Coluna | Tipo | Regras |
| --- | --- | --- |
| `game_id` | `INTEGER NOT NULL` | FK para `GAMES(id)` com `ON DELETE CASCADE` |
| `genre_id` | `INTEGER NOT NULL` | FK para `GENRES(id)` com `ON DELETE CASCADE` |

Chave primária composta `(game_id, genre_id)`.

### 3.7 `GAME_LAUNCH_CONFIGS` (D-07)

Configuração de lançamento de jogos **manuais**.

| Coluna | Tipo | Regras |
| --- | --- | --- |
| `game_id` | `INTEGER PRIMARY KEY` | FK para `GAMES(id)` com `ON DELETE CASCADE` |
| `executable_path` | `TEXT` | Caminho do `.exe` ou do atalho `.url` do jogo; `NULL` em jogos de emulador |
| `rom_path` | `TEXT` | Caminho da ROM em jogos de emulador (Yuzu, PCSX2); `NULL` nos demais. Migração `0003` |
| `arguments` | `TEXT` | Lista JSON de argumentos (texto); `NULL` = sem argumentos; `CHECK (json_type(arguments) = 'array')` |
| `working_directory` | `TEXT` | Diretório de trabalho; `NULL` = padrão |

Regras:

- `CHECK ((executable_path IS NULL) <> (rom_path IS NULL))`: exatamente um dos dois é preenchido.
- Só existe para jogos com origem diferente de `steam` (verificado na camada de aplicação).
- **Jogos do Yuzu (origem `yuzu`):** guardam só `rom_path`; o emulador vem da tabela `EMULATORS` (3.12) e é resolvido na hora de abrir, então trocar o `yuzu.exe` vale para todos os jogos. `arguments` e `working_directory` não são usados.
- **Atalhos `.url` (decidido na Fase 4):** `executable_path` pode apontar para um atalho de internet do Windows. O processo principal lê o arquivo, extrai o endereço (`URL=`) e só aceita os protocolos `com.epicgames.launcher:` (Epic), `steam:`, `uplay:` (Ubisoft), `origin2:` e `link2ea:` (EA) e `battlenet:`, conferidos ao salvar e de novo ao abrir. O endereço é aberto pelo Windows (nunca por shell). Ao abrir o atalho com sucesso, `GAMES.time_last_played` passa a ser esse momento (decisão do dono do projeto, 2026-11-07), e ela também só avança. Desde a D-37 (decisão do dono do projeto, 2026-11-20), quando a janela do jogo aparece (as mesmas regras da imagem de abertura), uma sessão começa nesse momento e segue o processo dessa janela até ele fechar, contando para `playtime` como qualquer outra; sem janela do jogo em 3 minutos, não há sessão.
- **Jogo que passa a vez a outro processo (D-37, 2026-11-20):** num jogo manual aberto pelo executável (não num jogo de ROM), o launcher observa por 60 s a partir da abertura as janelas do jogo (as mesmas regras da imagem de abertura). Uma janela do próprio processo aberto não muda nada. Se o processo aberto fecha dentro da espera, a sessão continua aberta, e a próxima janela do jogo num outro processo (como os jogos do app Xbox, que se reabrem por ele) passa a ser seguida até esse processo fechar. Sem outra janela até o fim da espera, a sessão fecha no momento em que o último processo fechou. Um processo que fecha depois da espera fecha a sessão na hora, como antes. Jogos da Steam e de ROM não mudam.
- Todos os caminhos são **entrada não confiável**: validar se o arquivo existe e tem uma extensão permitida (`.exe`, `.url`, ROMs dos emuladores suportados); nunca montar uma linha de comando como texto; passar argumentos como lista, sem shell.
- Jogos da Steam são lançados por `steam://rungameid/<appid>` (D-17) e não usam esta tabela.
- Jogos da Epic que só abrem pelo cliente oficial podem exigir outra forma de lançamento; validar na Fase 4.

### 3.8 `PLAY_SESSIONS` (D-08)

Sessões de jogo observadas pelo launcher.

| Coluna | Tipo | Regras |
| --- | --- | --- |
| `id` | `INTEGER PRIMARY KEY` | |
| `game_id` | `INTEGER NOT NULL` | FK para `GAMES(id)` com `ON DELETE CASCADE` |
| `started_at` | `TEXT NOT NULL` | UTC |
| `last_seen_at` | `TEXT NOT NULL` | UTC; último heartbeat do launcher enquanto observava o jogo. Começa igual a `started_at` |
| `ended_at` | `TEXT` | UTC; `NULL` enquanto `running` |
| `duration_seconds` | `INTEGER` | `CHECK (duration_seconds IS NULL OR duration_seconds >= 0)` |
| `status` | `TEXT NOT NULL` | `CHECK (status IN ('running','completed','interrupted'))` |

Restrições:

- `CHECK (status = 'running' OR (ended_at IS NOT NULL AND duration_seconds IS NOT NULL))`: sessões `completed` e `interrupted` sempre têm fim e duração.
- Índice único parcial: no máximo **uma** sessão `running` por jogo (`UNIQUE (game_id) WHERE status = 'running'`).

Regras:

- Uma sessão `running` é criada quando o início do jogo é **observado** (para jogos Steam, o valor `RunningAppID` do registro do Windows, lido a cada 2 s; para jogos manuais, o processo iniciado). Abrir a URL da Steam não conta como início.
- Ao encerrar normalmente: preencher `ended_at`, `duration_seconds`, `status = 'completed'` e atualizar `GAMES.playtime` e `GAMES.time_last_played` **na mesma transação**.
- **Toda sessão observada soma tempo**, qualquer que seja a origem e mesmo que o jogo tenha sido fechado à força (o launcher observa o fim do processo, então a sessão termina como `completed`).
- **Heartbeat:** enquanto observa um jogo em execução, o launcher atualiza `last_seen_at` periodicamente (cerca de 30 s; o intervalo final é medido na Fase 4).
- Se o próprio launcher morrer (crash, queda de energia, desligamento do Windows), na inicialização seguinte cada sessão que ficou `running` vira `interrupted`, com `ended_at = last_seen_at` e `duration_seconds = last_seen_at − started_at`, na mesma transação que recalcula `playtime`. Perde-se no máximo um intervalo de heartbeat.
- **Cálculo de `GAMES.playtime`:** `floor(soma de duration_seconds das sessões 'completed' e 'interrupted' do jogo / 60)`. Assim os segundos que sobram de cada sessão se acumulam em vez de serem perdidos por arredondamento. O recálculo é idempotente.
- **Jogos de outras origens:** `playtime = playtime_offset + floor(soma de duration_seconds das sessões contadas / 60)`. O `playtime_offset` é o tempo informado pelo usuário no formulário (Fase 4).
- **Jogos Steam já sincronizados (3.11):** `playtime = steam_playtime_baseline + floor(soma de duration_seconds das sessões contadas iniciadas a partir de steam_synced_at / 60)`. As sessões anteriores já estão incluídas no valor da Steam.
- **`time_last_played`:** o recálculo só o avança (o maior entre o valor atual e o fim da sessão contada mais recente); nunca o volta para trás.
- Para jogos Steam, o início e o fim têm a precisão limitada pela forma de observar o manifesto; o resultado é "melhor esforço" e as limitações observadas devem ser documentadas.

### 3.9 `GAME_ARTWORK` (D-15)

Artes de cada jogo, guardadas em cache local.

| Coluna | Tipo | Regras |
| --- | --- | --- |
| `id` | `INTEGER PRIMARY KEY` | |
| `game_id` | `INTEGER NOT NULL` | FK para `GAMES(id)` com `ON DELETE CASCADE` |
| `kind` | `TEXT NOT NULL` | `CHECK (kind IN ('cover_square','cover_portrait','logo','background','header','launch','home'))` |
| `local_path` | `TEXT NOT NULL` | Caminho relativo à pasta de cache de artes |
| `source` | `TEXT NOT NULL` | `CHECK (source IN ('steam','steamgriddb','igdb','thegamesdb','user'))`. `thegamesdb` desde a migração `0026` (D-40): fanart escolhida pelo usuário em "Editar artes", sempre com `user_selected = 1` |
| `source_url` | `TEXT` | Origem remota, se houver |
| `width` | `INTEGER` | Dimensões reais da imagem baixada; `CHECK (width > 0)` |
| `height` | `INTEGER` | `CHECK (height > 0)` |
| `user_selected` | `INTEGER NOT NULL DEFAULT 0` | `CHECK (user_selected IN (0,1))` |
| `fetched_at` | `TEXT` | UTC |

Restrições: `UNIQUE (game_id, kind)`.

Tipos de arte:

| `kind` | Conteúdo | Uso na interface |
| --- | --- | --- |
| `cover_square` | Capa quadrada | Biblioteca |
| `cover_portrait` | Capa vertical (exibida em 2:3) | Início |
| `logo` | Logotipo, preferencialmente com transparência | Página do jogo |
| `background` | Imagem dos detalhes, de preferência 1920×1080; aceita qualquer proporção (D-41) | Página do jogo |
| `header` | Imagem larga (`header_image` da Steam, ~460×215) | Lista de conquistas |
| `launch` | Imagem de abertura, de preferência 16:9; aceita qualquer proporção (D-41) | Sobre a tela enquanto o jogo abre (D-22); sem ela, usa-se o `background` |
| `home` | Imagem da home, de preferência 16:9; aceita qualquer proporção (D-41) | Fundo do Início (D-25, D-30); sem ela, usa-se o `launch` e, sem ele, o `background` |

Regras:

- Arte escolhida pelo usuário (`user_selected = 1`) **nunca** é sobrescrita por download automático.
- Falha de download mantém a arte já guardada. Validar tipo de conteúdo, tamanho máximo e dimensões decodificadas antes de salvar.
- Nunca carregar imagem remota em tempo de execução; a interface usa só o cache local.
- O cache é pessoal e local; imagens baixadas não são redistribuídas com o aplicativo.
- A tabela pode ficar sem linhas para um jogo: a interface usa placeholders.
- A capa vertical (`cover_portrait`) e a quadrada (`cover_square`) são artes **independentes**: uma não é recortada a partir da outra. A tela Início usa a vertical; a Biblioteca usa a quadrada.
- Validar as dimensões decodificadas de cada tipo: a vertical deve ter proporção de 2:3 a 3:4 (SteamGridDB e IGDB, respectivamente; o card do Início é 2:3 e estica a arte para caber inteira) e a quadrada proporção 1:1. A imagem dos detalhes, a de abertura e a da home aceitam qualquer proporção e aparecem inteiras, com faixas pretas (D-41); os downloads automáticos continuam preferindo 16:9.
- A imagem de abertura (`launch`) só é escolhida pelo usuário em "Editar artes"; nenhum download automático a preenche. Migração `0013` (recria `GAME_ARTWORK` e `GAME_ARTWORK_REMOVED` com o novo `CHECK`).
- A imagem da home (`home`, D-30) também só é escolhida pelo usuário em "Editar artes", com as mesmas fontes da imagem de abertura. Migração `0022` (recria as duas tabelas de novo, com `'home'` no `CHECK`).

### 3.9.1 `GAME_ARTWORK_REMOVED` (D-19)

Artes que o usuário removeu em "Editar artes". Enquanto a linha existir, downloads automáticos ignoram aquele tipo de arte do jogo; escolher outra imagem apaga a linha.

| Coluna | Tipo | Regras |
| --- | --- | --- |
| `game_id` | `INTEGER NOT NULL` | FK `games(id)`, `ON DELETE CASCADE` |
| `kind` | `TEXT NOT NULL` | Mesmo `CHECK` de `GAME_ARTWORK.kind` |
| `removed_at` | `TEXT NOT NULL` | ISO-8601 UTC |

Chave primária: `(game_id, kind)`. A remoção apaga a linha de `GAME_ARTWORK` e grava esta na mesma transação.

### 3.10 `ORIGINS` (D-05)

Origens possíveis de um jogo. É uma tabela, não uma lista fixa, para que o usuário possa criar origens novas (por exemplo, "Nintendo 64" para um emulador novo).

| Coluna | Tipo | Regras |
| --- | --- | --- |
| `key` | `TEXT PRIMARY KEY` | Identificador estável: só letras minúsculas, dígitos e hífen (`steam`, `manual`, `yuzu`, `ps2`, `nintendo-64`), verificado por `CHECK`. Nunca muda depois de criado |
| `name` | `TEXT NOT NULL UNIQUE COLLATE NOCASE` | Nome exibido; editável |
| `builtin` | `INTEGER NOT NULL DEFAULT 0` | `CHECK (builtin IN (0,1))`; origens de fábrica não podem ser excluídas |

Linhas criadas pela migração inicial:

| `key` | `name` | Observação |
| --- | --- | --- |
| `steam` | Steam | Única origem com adaptador automático (descoberta, metadados, conquistas) |
| `manual` | Jogo Local | Jogos de PC de qualquer launcher (Epic, GOG, ...). Nome alterado de "PC" para "Jogo Local" pela migração `0002` |
| `yuzu` | Yuzu | Jogos de Nintendo Switch pelo emulador Yuzu (3.12) |
| `ps2` | PlayStation 2 | Jogos de PlayStation 2 pelo emulador PCSX2 (D-39, 3.12) |

Regras:

- O usuário pode criar, renomear e excluir as próprias origens. A `key` de uma origem nova é gerada a partir do nome (minúsculas, hífens) e não muda se o nome mudar.
- Uma origem com jogos não pode ser excluída (`ON DELETE RESTRICT`); origens `builtin` nunca são excluídas.
- Toda origem diferente de `steam` funciona como jogo manual: o usuário cadastra o jogo e a configuração de lançamento (3.7).
- Emuladores não são configurados nas origens: ver `EMULATORS` (3.12).

### 3.12 `EMULATORS` (decidido na Fase 4)

Emuladores suportados pelo launcher e o executável que o usuário configurou para cada um. A lista de emuladores suportados fica no código e no `CHECK`: o **Yuzu** e, desde a D-39 (decisão do dono do projeto, 2026-12-05), o **PCSX2**.

| Coluna | Tipo | Regras |
| --- | --- | --- |
| `key` | `TEXT PRIMARY KEY` | `CHECK (key IN ('yuzu', 'pcsx2'))` (migração `0025`, que recria a tabela e mantém as linhas). A origem dos jogos de cada emulador fica no código: `yuzu` para o Yuzu, `ps2` para o PCSX2 |
| `executable_path` | `TEXT NOT NULL` | Caminho do executável do emulador (`.exe`), entrada não confiável |
| `rom_directory` | `TEXT` | Pasta das ROMs (opcional), entrada não confiável: caminho absoluto de uma pasta existente, validado no processo principal. Migração `0014` |

Regras:

- Configurado na aba "Emuladores" das Configurações; pode ser trocado ou removido.
- **Pasta das ROMs (decisão do dono do projeto, 2026-11-07):** só para um emulador já configurado. Trocar o executável mantém a pasta; remover o emulador ou a pasta não remove os jogos que vieram dela.
  - Lida ao escolher a pasta, ao abrir o launcher e em "Atualizar biblioteca" (nunca na verificação de 10 s). Só os **arquivos soltos** nela: sem subpastas e sem atalhos/links, até 5000 itens.
  - Viram jogos só os arquivos de jogos inteiros. No Yuzu, `.nsp` e `.xci`: atualizações (title ID entre colchetes terminando em `800`), conteúdo extra (title ID que não termina em `000`) e arquivos marcados `[UPD]`/`(DLC)` ficam de fora. No PCSX2, `.iso`, `.chd`, `.cso` e `.zso` (um `.bin` costuma ser uma faixa de um `.cue`, e `.gz` é raro: os dois entram só à mão). Os outros formatos continuam podendo ser adicionados à mão.
  - Cada ROM nova vira um jogo com a origem do emulador, `installed = 1` e o nome do arquivo sem a extensão, sem as etiquetas entre `[ ]` e `( )`, com `_` trocado por espaço e com o artigo de volta na frente quando o arquivo o põe no fim ("Legend of Zelda, The - Link's Awakening" vira "The Legend of Zelda - Link's Awakening"). Uma ROM que já é de algum jogo (comparando o caminho sem diferenciar maiúsculas) não é adicionada de novo. Uma pasta que não pode ser lida não adiciona nem muda nada.
  - Um jogo removido pelo usuário volta na próxima leitura enquanto a ROM estiver na pasta (as remoções não são guardadas, decisão do dono). Uma ROM que sumiu segue a regra de instalação de sempre (`installed = 0`).
  - Com o IGDB configurado, cada jogo novo é buscado pelo nome, um de cada vez. Só um resultado com **o mesmo nome** (sem diferenciar maiúsculas, acentos, ™/®/© e pontuação) preenche o jogo, sem confirmação do usuário (exceção à D-18): nome oficial, descrição, desenvolvedora, data, classificação, gêneros e artes. Nas artes, só a imagem de fundo vem primeiro do IGDB; logo, capa vertical, capa quadrada e cabeçalho vêm do SteamGridDB pelo mesmo nome, e o IGDB só cobre o logo e a capa vertical que faltarem (decisão do dono do projeto). Sem resultado igual, ou com falha, o jogo fica com o nome do arquivo, e o log do processo principal registra os nomes que o IGDB devolveu. Enquanto isso acontece, o rodapé mostra "Buscando dados das ROMs no IGDB…" com a contagem.
- **Yuzu:** ROMs `.nsp`, `.xci`, `.nca`, `.nro` e `.nso`. O jogo abre com `yuzu.exe -f -g "<rom>"` (`-f` tela cheia, `-g` jogo), montado no processo principal como lista de argumentos, sem shell.
- **PCSX2 (D-39):** jogos da origem `ps2` (PlayStation 2). Arquivos `.iso`, `.chd`, `.cso`, `.zso`, `.gz` e `.bin`. O jogo abre com `pcsx2-qt.exe -fullscreen -batch -- "<jogo>"`: sempre em tela cheia (decisão do dono do projeto); `-batch` fecha o PCSX2 junto com o jogo, então a sessão segue o processo do próprio emulador, como no Yuzu; `--` encerra as opções (o caminho pode começar com `-`). Montado no processo principal como lista de argumentos, sem shell. Formato conferido na documentação oficial (pcsx2.net/docs/post/cli) e no PCSX2 2.6.3 do dono.
- Estado de instalação de um jogo de emulador: existência da ROM (mesmas regras de 3.2). Sem o emulador configurado (ou com o executável ausente), o jogo não pode ser iniciado e a interface explica o motivo.

### 3.13 `STEAM_IGNORED` (D-26)

Jogos da Steam que o usuário removeu do Equon, com "Remover" ou com "Remover e criar exceção" (decisão do dono do projeto, 2026-11-08). Migração `0018`.

| Coluna | Tipo | Regras |
| --- | --- | --- |
| `steam_id` | `INTEGER PRIMARY KEY` | App ID da Steam; `CHECK (steam_id > 0)` |
| `title` | `TEXT NOT NULL` | Nome do jogo quando foi removido, só para a lista em Configurações |
| `permanent` | `INTEGER NOT NULL` | `1` = exceção ("Remover e criar exceção"); `0` = só "Remover"; `CHECK (IN (0, 1))` |
| `ignored_at` | `TEXT NOT NULL` | Quando virou exceção, ISO-8601 UTC |

Regras:

- Sem chave estrangeira para `GAMES`: a linha do jogo já foi apagada.
- A varredura completa, a verificação de 10 s e a importação de `GetOwnedGames` (3.11) **nunca** criam um jogo com um App ID desta tabela, com qualquer valor de `permanent`. Uma varredura parcial ou que falhou segue as regras de sempre (3.2).
- Remover um jogo Steam (com ou sem exceção) apaga, em **uma transação**, o jogo e o que vem em cascata (sessões, conquistas, gêneros, artes), adiciona a exceção quando pedida e recalcula os contadores de `USERS` a partir de `ACHIEVEMENTS`. Os arquivos de arte são apagados depois, pela aplicação. Nada muda na conta Steam.
- Sem exceção (`permanent = 0`), o jogo volta **só quando o usuário usar "Atualizar biblioteca"** nas Configurações (decisão do dono do projeto): esse pedido apaga as linhas com `permanent = 0` antes de varrer. A leitura da abertura não apaga. O jogo volta, se ainda estiver na conta ou instalado, como um jogo novo (tempo da Steam, metadados e artes buscados de novo).
- A lista "Jogos ignorados" (Configurações › Conexões) mostra só as exceções. Tirar um jogo da lista muda `permanent` para `0`: ele volta do mesmo jeito, no próximo "Atualizar biblioteca".
- Adicionar uma linha que já existe mantém a primeira data; uma exceção vale mais que uma remoção simples.

### 3.14 `HOME_FOLDERS` (D-43)

Pastas que o usuário cria para o Início na posição "Em cima" (decisões do dono do projeto, 2026-12-20). Migração `0027`.

| Coluna | Tipo | Regras |
| --- | --- | --- |
| `id` | `INTEGER PRIMARY KEY AUTOINCREMENT` | Nunca reaproveitado: a tela guarda a pasta aberta pelo `id` |
| `name` | `TEXT NOT NULL UNIQUE COLLATE NOCASE` | Nome exibido, sem espaços nas pontas; `CHECK (length(name) BETWEEN 1 AND 40)`. A aplicação recusa também um nome igual a outro com letras acentuadas em outra caixa ("AÇÃO" e "ação") |

### 3.15 `HOME_FOLDER_GAMES` (D-43)

A pasta de cada jogo. Migração `0027`.

| Coluna | Tipo | Regras |
| --- | --- | --- |
| `game_id` | `INTEGER PRIMARY KEY` | FK → `GAMES.id`, `ON DELETE CASCADE`. Chave primária: um jogo fica em **uma pasta no máximo** |
| `folder_id` | `INTEGER NOT NULL` | FK → `HOME_FOLDERS.id`, `ON DELETE CASCADE`; índice próprio |

Regras (3.14 e 3.15):

- Um jogo fica em uma pasta no máximo (decisão do dono do projeto, que substituiu uma primeira versão em que podia ficar em várias). Pôr o jogo em outra pasta o **move**: a linha dele passa a apontar para a pasta nova. Pôr na pasta em que ele já está não muda nada.
- **Uma pasta nunca fica vazia:** dois gatilhos apagam a pasta quando sai o último jogo dela: `home_folder_games_last_out` quando a linha é apagada ("Remover da pasta" ou a exclusão do jogo, que dispara o gatilho pela cascata) e `home_folder_games_moved_out` quando o jogo vai para outra pasta.
- `create` cria a pasta e põe o jogo nela (tirando-o da pasta em que estava) na **mesma transação**.
- A sincronização (Steam, pastas de ROMs) nunca lê nem escreve estas tabelas, e upserts de `GAMES` não apagam linhas, então as pastas sobrevivem a qualquer sincronização.
- A migração `0027` transformou as pastas automáticas da D-42 em duas pastas destas: "Nintendo Switch", com todos os jogos de origem `yuzu`, e "PlayStation 2", com todos os de `ps2` (ocultos e não instalados também), cada uma só se houvesse jogo. Não existem mais pastas automáticas: um jogo dessas origens adicionado depois não entra em pasta nenhuma.
- Uma pasta só aparece no Início com um jogo instalado e não oculto; as outras continuam existindo.

---

## 4. Fontes de dados

### 4.1 Steam — arquivos locais

Instalação, estado e jogo em execução vêm de `libraryfolders.vdf` e `appmanifest_*.acf` (ver 3.2). Os valores de `StateFlags` são documentados pela comunidade, não por um contrato oficial da Valve: validar em instalações reais e fixar com fixtures de teste. Manifestos de ferramentas (por exemplo, Steamworks Common Redistributables) devem ser ignorados.

### 4.2 Steam — `appdetails` (metadados)

Decisão do dono do projeto (Fase 6b): consultado em português (`l=brazilian&cc=br`) e usado só para estes campos:

- Página do jogo: `genres` (gêneros), `developers` (primeiro valor → `developer`), `short_description` (→ `description`, texto simples), `release_date.date` (→ `release_date`; formato "20/fev./2024" convertido para `AAAA-MM-DD`; vazio, "Em breve" ou só ano/trimestre → `NULL`) e a classificação brasileira `ratings.dejus.rating` (→ `required_age`: `l` → `L`, `10`/`12`/`14`/`16`/`18` como estão; uma idade que a DEJUS não tem, como o `6` gerado pela Steam, vai para a faixa oficial mais próxima **para cima**, nunca para baixo (decisão do dono do projeto, 2026-11-07): `0` → `L`, `6` → `10`, `13` → `14`, acima de 18 → `18`; ausente ou outro valor → `NULL`, exibido como "pendente"). A migração `0015` marcou para uma nova busca, uma única vez, os jogos Steam que estavam sem classificação, para receberem essa regra; como os metadados só preenchem campos vazios, nada mais muda neles. O campo `required_age` da resposta não é usado. A migração `0004` limpou as classificações antigas dos jogos Steam e a `0005` (data de lançamento) marcou todos para nova busca.
- Tela de conquistas: `header_image` (arte `header`).
- Página do jogo: `background_raw` (arte `background`). Quando a loja só tem um fundo gerado e borrado (endereço `/images/storepagebackground/`), usa-se a primeira captura de tela (`screenshots[0].path_full`, 1920×1080); um fundo gerado salvo antes dessa regra é substituído.

`name` e `required_age` não são usados (o título vem do manifesto local). Verificar o indicador de sucesso (`success: false` para apps que não são jogos ou não existem), tratar todos os campos como opcionais e normalizar antes de salvar (entidades HTML decodificadas, espaços colapsados). Validado em uma resposta real em 2026-11-03. Fila de 1 requisição a cada 1,5 s (limite informado pela comunidade: ~200 a cada 5 minutos).

**Frequência (D-16):** consultado **apenas quando o jogo é descoberto ou adicionado**. Sem refresh periódico e sem refresh na abertura. Falha não conta como concluído (`metadata_fetched_at` continua `NULL`) e é tentada de novo em um refresh posterior da biblioteca, com tentativas limitadas. Nunca sobrescrever `hidden`/`beated` nem trocar valores válidos por vazios. Descrição, desenvolvedora, data de lançamento e classificação só são gravadas quando o campo está vazio, porque o usuário pode tê-las editado (seção 3.1).

### 3.11 Sincronização do tempo de jogo com a Steam

Decisão do dono do projeto (Fase 2). Para jogos Steam, a Steam é a fonte da verdade do tempo total e da última vez jogado, porque inclui o tempo jogado em outros computadores e antes do Equon.

- **Quando:** uma única vez **a cada abertura do launcher**, com uma chamada a `IPlayerService/GetOwnedGames/v1` (precisa da chave e do SteamID64; formato validado em 2026-11-03: `response.games[].appid`, `name` (com `include_appinfo=1`), `playtime_forever` em minutos, `rtime_last_played` em segundos Unix; perfil sem detalhes de jogos públicos responde `response` vazio, tratado como falha). Roda depois da varredura local. É a única sincronização automática na abertura; conquistas continuam seguindo a seção 5.
- **Ordem na abertura:** primeiro fechar as sessões interrompidas (3.8), depois sincronizar com a Steam.
- **O que faz:** para cada jogo com `origin = 'steam'` já existente no banco e presente na resposta, em **uma transação**: gravar `steam_playtime_baseline` (`playtime_forever`, em minutos) e `steam_synced_at`, **sobrescrever** `time_last_played` com `rtime_last_played` (quando a Steam informa uma data) e recalcular `playtime` pela regra de 3.8.
- **Enquanto o launcher está aberto:** cada sessão observada soma sobre a base da Steam. Na próxima abertura a Steam já contabilizou essas sessões e o valor é sobrescrito de novo, sem contagem dupla.
- **Falhas:** sem chave, sem internet, perfil privado ou resposta inválida → **não alterar nada**; as sessões continuam somando sobre a última sincronização boa.
- Jogos que a Steam ainda não contabilizou (por exemplo, jogados com a Steam em modo offline) podem ter o tempo reduzido temporariamente: o valor da Steam sempre sobrescreve. Aceito pelo dono do projeto.
- **Jogos que a biblioteca ainda não tem (decisão do dono do projeto, Fase 7):** a abertura e "Atualizar biblioteca" usam a mesma resposta para criá-los, sempre depois da varredura local. O jogo novo entra com `installed = 0` se a varredura foi completa; caso contrário, `NULL` (uma leitura que falhou nunca grava `0`). Um título igual ao de um jogo de outra origem vira candidato a duplicata, sem mesclar. Os metadados e as artes seguem depois, na fila normal (D-16).
- **"Atualizar biblioteca" não sobrescreve o tempo de jogo:** só os jogos ainda sem sincronização (`steam_synced_at` nulo) recebem a base da Steam. Os demais só mudam na próxima abertura.
- Não toca em `hidden`/`beated`, nem no `installed` de jogos já existentes. Jogos sem nome na resposta não são criados.
- Jogos de outras origens usam apenas o tempo medido pelo launcher.

### 4.3 Steam — Web API (conquistas e tempo de jogo)

Endpoints usados:

- Definições: `ISteamUserStats/GetSchemaForGame/v2` (precisa da chave; `l=brazilian`). Jogo sem conquistas responde sem `availableGameStats.achievements`.
- Estado pessoal: `ISteamUserStats/GetPlayerAchievements/v1` (precisa da chave e do SteamID64). Perfil privado responde com erro "Profile is not public".
- Percentuais globais: `ISteamUserStats/GetGlobalAchievementPercentagesForApp/v2` (sem chave; o percentual vem como texto, `"89.8"`).
- Ícones: `icon` guarda a URL remota (`steamcdn-a.akamaihd.net`). O arquivo é baixado só quando o usuário abre as conquistas daquele jogo, ou desce até o painel dele no Início em "Em cima" (D-29, decisão do dono do projeto) e fica em `<jogo>/achievements/<id>` no cache de artes. Conquistas bloqueadas usam o ícone próprio da Steam para esse estado (`icon_locked`, vindo de `icongray`), em `<jogo>/achievements/<id>-locked`; só a arte do estado atual é baixada.

Formatos validados em 2026-11-04 com uma conta real.

Perfis privados e dados ausentes podem limitar o resultado. Percentual global desconhecido é `NULL`, nunca `0`. A chave às vezes viaja na URL; **nunca** registrar URLs com a chave.

### 4.4 SteamGridDB (artes)

API REST v2 com chave pessoal gratuita. Fornece capa quadrada e logo (e, para jogos manuais, busca por nome, com confirmação do usuário). Busca feita sob demanda, em fila com limite de ritmo, e sempre guardada em cache. Detalhes e limites: `ARCHITECTURE.md` §3.13.

---

## 5. Regras de sincronização

1. **Atualização da biblioteca:** cada fonte é varrida de forma independente; falhas parciais não derrubam o resto. Valores conhecidos só são substituídos por dados válidos.
2. **Metadados e artes:** buscados na descoberta ou adição do jogo (D-15, D-16).
3. **Conquistas — após fechar um jogo:** sincronizar **somente aquele jogo**, e só se o fechamento foi observado e o jogo suporta conquistas.
4. **Conquistas — sincronização completa:** apenas quando o usuário pedir explicitamente, em segundo plano, com progresso e resultado por jogo. **De um jogo:** "Sincronizar conquistas" na página de conquistas de um jogo da Steam sincroniza só aquele jogo, na hora, quando o usuário pede (decisão do dono do projeto, 2026-11-23).
5. **Nunca:** sincronização periódica de conquistas, ou de todas as conquistas da biblioteca automaticamente (inclusive na abertura). A única exceção automática na abertura é o tempo de jogo da Steam (3.11), feito com uma única requisição.
6. **Sincronização de um jogo:** buscar definições, estado pessoal e percentuais globais; validar e normalizar; então, em **uma transação**: upsert por `(game_id, api_name)`, recálculo de `tier` onde o percentual mudou e recálculo dos contadores de `USERS` a partir de `ACHIEVEMENTS`. Se qualquer busca for inválida ou incompleta, **não alterar nada**: manter os últimos dados bons, marcar como desatualizado na interface e registrar o erro.
7. Uma requisição que falhou **nunca** define `unlocked = 0` nem apaga linhas.
8. Repetir uma sincronização com os mesmos dados não deve alterar nada (idempotência).
9. Jogo confirmado como sem conquistas mostra uma mensagem informativa, não um erro de sincronização.

---

## 6. Integridade, exclusão e migrações

- Excluir um jogo remove, em cascata, conquistas, ligações de gênero, configuração de lançamento, sessões, artes e o lugar dele nas pastas do Início (uma pasta que fica vazia é apagada, 3.15). Os arquivos de arte no cache devem ser removidos pela aplicação. Jogos Steam também podem ser removidos, opcionalmente como exceção (3.13).
- Gêneros órfãos podem permanecer; limpeza é opcional e nunca urgente.
- Toda mudança de schema exige migração versionada. Alterações que o SQLite não faz no lugar usam o padrão criar-copiar-renomear, com chaves estrangeiras desligadas fora da transação.
- Fazer cópia do arquivo do banco antes de aplicar migrações: quando há migração pendente em um banco existente, o launcher grava `equon.sqlite.v<versão>.bak` com `VACUUM INTO`; se essa cópia falhar, nenhuma migração roda.
- **Recuperação (verificada na Fase 8, com teste automatizado):** um arquivo danificado ou de versão mais nova impede a abertura, com uma mensagem explicando o motivo, e nunca é alterado. Para restaurar: fechar o Equon; apagar `equon.sqlite`, `equon.sqlite-wal` e `equon.sqlite-shm`; copiar o `.bak` mais recente como `equon.sqlite`. Na abertura, as migrações levam a cópia até a versão atual. Perde-se o que mudou depois da cópia; os jogos da Steam, o tempo de jogo e as conquistas voltam nas próximas sincronizações.
- Testes de banco devem cobrir: migrações, restrições, upserts (preservando `hidden`/`beated`), cascatas, transações, chaves estrangeiras realmente ativas e ordenações com `NULL`.

---

## 7. Decisões

### 7.1 Resolvidas

| Assunto | Decisão | Referência |
| --- | --- | --- |
| Motor de banco | SQLite embutido | D-02 |
| Migrações e acesso a dados | SQL versionado + `better-sqlite3` + SQL nos repositórios | D-03 |
| Guarda das chaves de API | Criptografadas com `safeStorage` (`BLOB`) | D-04 |
| Origens | Tabela `ORIGINS` extensível; de fábrica: `steam`, `manual`, `yuzu`, `ps2` | D-05 |
| Estado de instalação desconhecido | `installed` nulo (`NULL` = desconhecido) | D-06 |
| Estado de instalação de jogos manuais | Existência do executável; erro de leitura → `NULL` | Fase 4 |
| Emuladores | Tabela `EMULATORS` (só Yuzu); jogos guardam a ROM e o emulador é resolvido ao abrir | Fase 4 |
| Atalhos `.url` | Aceitos com lista de protocolos permitidos; tempo de jogo não medido; última sessão = quando o launcher abriu o atalho | Fase 4 |
| Tempo de jogo informado pelo usuário | `games.playtime_offset`, somado às sessões | Fase 4 |
| Configuração de lançamento manual | Tabela `GAME_LAUNCH_CONFIGS` | D-07 |
| Sessões e arredondamento | Tabela `PLAY_SESSIONS`; `playtime` derivado dos segundos | D-08 |
| Sessões interrompidas | Somam tempo até o último heartbeat (`last_seen_at`) | D-08 |
| Tempo de jogo da Steam | Sincronizado a cada abertura; sobrescreve `playtime`/`time_last_played` dos jogos Steam e as sessões somam até a próxima abertura | D-08, 3.11 |
| Tabelas `STRICT` | Sim, em todas as tabelas | Fase 2 |
| Gêneros duplicados | Nome normalizado + `UNIQUE COLLATE NOCASE` | Fase 2 |
| Onde calcular tier e contadores | Camada de aplicação, em transação | D-09 |
| Linha única em `USERS` | `CHECK (id = 1)` | D-10 |
| Descoberta e estado na Steam | Manifestos locais e `StateFlags` | D-12 |
| Frequência dos metadados | Apenas na descoberta/adição | D-16 |
| Lançamento na Steam | `steam://rungameid/<appid>` | D-17 |
| Artes | SteamGridDB + `appdetails` + arquivo local; tabela `GAME_ARTWORK` | D-15 |
| Preferências do usuário | Colunas em `USERS`, sem tabela de configurações. O caminho da Steam não é preferência: é sempre detectado (Fase 6) | D-20 |
| Remover jogos Steam | Só do Equon; tabela `STEAM_IGNORED`: uma exceção nenhuma sincronização adiciona de volta, uma remoção simples volta só no "Atualizar biblioteca" do usuário | D-26, 3.13 |

### 7.2 Ainda em aberto

3. Política de limpeza do cache de artes e variantes de tamanho.
4. Se haverá uma ação manual de "atualizar metadados" de um jogo.

---

## 8. Instruções para a IA de programação

- Siga este documento e o `ARCHITECTURE.md`. Não invente tabelas, colunas ou valores que não estejam aqui; proponha a mudança e atualize o documento antes.
- Nunca copie tipos de PostgreSQL. Use as convenções da seção 2.
- Nunca grave `installed = 0` quando uma leitura falhou. Nunca zere dados válidos por causa de uma falha de rede.
- Nunca sobrescreva `hidden`, `beated` ou arte escolhida pelo usuário em uma sincronização.
- Nunca registre ou exponha chaves de API.
- Toda gravação relacionada (sessão, tempo de jogo, conquistas, contadores) acontece em **uma transação**.
- Escreva testes de repositório contra SQLite real em memória.
- Se algo estiver na lista "Ainda em aberto", pergunte em vez de decidir sozinho.
