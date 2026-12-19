# Volt Executivo

Agendamento de viagens em veículos elétricos. Piloto privado 15 com as cobranças reais bloqueadas.

## Para começar na nuvem

Use Node.js 24. O projeto web está em `web`. A interface do piloto móvel funciona localmente com dados fictícios e permite alternar entre os dois perfis. Para abri-la sem conectar uma conta bancária, rode na raiz e abra a prévia privada da porta 8080.

```sh
python3 -m http.server 8080 --directory mobile/www
```

Mantenha a porta privada. Para conferir a lógica e a integração web com respostas simuladas, rode os comandos abaixo.

```sh
cd web
npm ci
node --test tests/*.test.mjs
npx tsc --noEmit
```

O serviço web depende da identidade autenticada da hospedagem e do banco D1. Nenhum dado de produção ou credencial acompanha este repositório. Não use cabeçalhos de identidade enviados pelo visitante. A edição do repositório não publica o aplicativo automaticamente.

## Projetos móveis

Edite os arquivos compartilhados em `web/public`. Na pasta `mobile`, execute `npm ci`, `node prepare.mjs` e `npm run sync` para atualizar os projetos Android e iOS. O piloto local não envia notificações nem movimenta dinheiro.

Veja [PILOTO.md](PILOTO.md) para os detalhes e o roteiro de validação antes do lançamento, e [DECISOES.md](DECISOES.md) para as decisões pendentes.

## Configuração privada

O identificador da hospedagem em `web/.openai/hosting.json` é um marcador. Configure o projeto no ambiente de implantação. Defina `VOLT_ORIGIN` com a origem HTTPS exata da aplicação, sem barra final, e mantenha `VOLT_DRIVER_EMAIL`, `VOLT_PILOT_EMAILS`, `VOLT_VAULT_V1` e `VOLT_ASAAS_WEBHOOK_TOKEN` exclusivamente no servidor. Mantenha `VOLT_LIVE_PAYMENTS` desativado no piloto.

## Avisos do Asaas (webhook)

O endereço `/api/asaas/webhook` recebe os avisos de cobrança do Asaas e atualiza o Financeiro e a reserva sem depender do painel aberto.

1. Gere um token aleatório com pelo menos 32 caracteres, por exemplo com `openssl rand -hex 32`, e salve-o como segredo `VOLT_ASAAS_WEBHOOK_TOKEN` na hospedagem.
2. No Asaas, cadastre um webhook com a URL `https://<origem>/api/asaas/webhook`, o mesmo token como token de autenticação e os eventos de cobrança.
3. Esse endereço precisa aceitar chamadas do Asaas sem login. No Sites da OpenAI, um site privado exige login de todo visitante, então o site precisa estar público. O controle de acesso da Volt continua barrando quem não está autorizado. Veja [DECISOES.md](DECISOES.md).

O aviso serve só como gatilho: a cobrança é sempre consultada de novo no Asaas com a chave do motorista antes de qualquer mudança. Avisos repetidos ou de outras cobranças não alteram nada. Sem o token configurado, o endereço responde 503 e o painel continua funcionando como antes.

## Ambiente de testes do Asaas (sandbox)

Para testar cobranças, pagamentos e estornos sem dinheiro real, defina `VOLT_ASAAS_ENV=sandbox` na hospedagem e conecte em `/motorista/asaas` uma chave de API do sandbox do Asaas (começa com `$aact_hmlg_`).

- Nesse modo, a Volt usa somente `api-sandbox.asaas.com`, e o painel e o Financeiro mostram o aviso de ambiente de testes.
- A emissão de cobranças de teste fica liberada mesmo com `VOLT_LIVE_PAYMENTS` desligado.
- Chaves de produção (`$aact_prod_`) são recusadas no modo de testes, e chaves de teste são recusadas em produção.
- As cobranças ficam marcadas com o ambiente. Ao voltar para produção (removendo `VOLT_ASAAS_ENV`), o histórico de testes deixa de aparecer e não é alterado por avisos de produção.
- Cadastre o webhook também no sandbox, com o mesmo endereço `/api/asaas/webhook`.
- Aplique a migração `drizzle/0005_*.sql` no D1 antes de publicar esta versão.
