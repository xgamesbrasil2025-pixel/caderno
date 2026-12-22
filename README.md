# Caderno PMBA — pronto para o Railway

Esta versão roda como um único serviço no Railway. O banco SQLite e as imagens dos resumos ficam no mesmo volume persistente, em `/app/data`.

## Como publicar

1. Crie um repositório vazio no GitHub.
2. Extraia o ZIP e envie **todos os arquivos e pastas extraídos** para esse repositório.
3. No Railway, escolha **New Project → Deploy from GitHub Repo** e selecione o repositório.
4. Dentro do serviço criado, abra **Volumes**, adicione um volume e use o caminho de montagem:

```text
/app/data
```

5. Em **Variables**, adicione:

```text
DATA_DIR=/app/data
ADMIN_EMAILS=seu-email@example.com
OPENAI_API_KEY=sua-chave-da-openai
OPENAI_MODEL=gpt-6-luna
OPENAI_MAX_OUTPUT_TOKENS=1200
```

6. Abra **Settings → Networking** e clique em **Generate Domain**.
7. Acesse o domínio, crie uma conta com o mesmo e-mail configurado em `ADMIN_EMAILS` e entre. Essa conta será aprovada automaticamente como administradora.

As tabelas do banco são criadas automaticamente na primeira inicialização. Não é necessário configurar PostgreSQL nem executar migrações manualmente.

## O que já está incluído

- matérias e 107 tópicos do edital;
- login, usuários e administração;
- vários resumos por tópico, com formatação e imagens;
- aprimoramento de revisão pela OpenAI;
- Caderno de Erros e flashcards automáticos;
- repetição espaçada;
- cronograma persistente;
- interface responsiva para computador e celular.

## Importante

- Nunca coloque a chave da OpenAI no GitHub. Configure-a somente em **Variables** no Railway.
- Não remova o volume depois de começar a usar. Ele contém contas, resumos, imagens, cronograma, erros e flashcards.
- Esta cópia começa com o banco de usuários vazio; as matérias e os tópicos já vêm no código.
- A cobrança da IA ocorre na conta da API vinculada à variável `OPENAI_API_KEY`, separadamente da assinatura do ChatGPT.

## Desenvolvimento local opcional

Requer Node.js 22 ou superior e pnpm.

```text
pnpm install
pnpm dev
```

Para validar a versão de produção:

```text
pnpm build
pnpm start
```

## Migração segura para Vercel (versão preparada para Turso)

O aplicativo mantém o login, esquema SQLite, interface e rotas existentes. Na
Vercel usa o Turso (libSQL remoto) e um Vercel Blob **privado** para as imagens e páginas de redações.
Não usa o sistema de arquivos temporário da Vercel como banco de dados.

1. Gere um backup consistente do SQLite e das pastas `summary-images` e `writing-manuscripts` no volume
   do Railway (`/app/data`). Não coloque esses arquivos no GitHub.
2. Crie um banco Turso vazio no plano gratuito e um Blob privado na Vercel.
3. Configure `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `BLOB_READ_WRITE_TOKEN`
   (apenas no ambiente local de importação) e `ADMIN_EMAILS`.
4. Valide o backup sem enviar dados:
   `node --env-file=.env.local scripts/import-railway.mjs /caminho/do/backup`.
5. Com as credenciais do destino vazio, execute o mesmo comando com `--apply`.
   O script compara as contagens e verifica o conteúdo das imagens. Não
   sobrescreve um banco ocupado. As sessões anteriores não são copiadas;
   os usuários entram novamente com suas senhas existentes.
6. Conecte os recursos ao projeto Vercel e configure o e-mail administrador.
   A versão na nuvem só aceita requisições após a importação validada.
7. Teste a nova plataforma antes de desativar a versão Railway.

Limite de novos uploads pela rota de servidor: 4 MB por imagem, para respeitar
o limite de 4,5 MB do corpo das requisições da Vercel. A importação mantém
as imagens já existentes. Funcionalidades de IA continuam dependendo de
uma chave da OpenAI e da cobrança separada da API.

### Iniciar uma nova plataforma sem dados

Crie um banco Turso vazio e um Blob privado, configure as variáveis para o novo projeto e execute `node --env-file=.env.local scripts/init-vercel.mjs` antes de publicar. Não execute esse script em um banco existente. Configure `ADMIN_EMAILS` e `ADMIN_RECOVERY_CODE` nas variáveis protegidas do projeto, com código aleatório longo. O administrador entra pela opção **Esqueci minha senha** e define a própria senha usando o código; as demais contas continuam dependendo de aprovação.

### Otimização automática das imagens de estudo

O navegador reduz fotos e capturas antes do envio, com WebP de alta qualidade, sem ampliar imagens nem desfazer animações. Fotos locais de até 32 MB podem ser otimizadas; o arquivo enviado precisa ficar abaixo de 4 MB. Imagens já pequenas e originais cuja conversão não traz economia relevante são preservados. Imagens copiadas por URL (até 12 MB) recebem otimização equivalente no servidor. O tamanho final varia conforme o conteúdo; imagens antigas não são modificadas.

### Aplicativo instalável (PWA)

O Caderno pode ser instalado gratuitamente no Chrome/Edge do computador, Chrome do Android e Safari do iPhone, usando o botão **Instalar aplicativo** na tela de login ou no menu. Compartilha o mesmo login e dados na nuvem. A instalação é leve e não utiliza uma loja de aplicativos. O service worker guarda somente a tela de aviso de conexão e seu ícone; nenhuma conta, foto ou resumo é gravado no cache do aplicativo. É necessária uma conexão à internet para acessar e sincronizar os estudos.
