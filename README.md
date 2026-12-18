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

Veja [PILOTO.md](PILOTO.md) para os detalhes e o roteiro de validação antes do lançamento.

## Configuração privada

O identificador da hospedagem em `web/.openai/hosting.json` é um marcador. Configure o projeto no ambiente de implantação. Defina `VOLT_ORIGIN` com a origem HTTPS exata da aplicação, sem barra final, e mantenha `VOLT_DRIVER_EMAIL`, `VOLT_PILOT_EMAILS` e `VOLT_VAULT_V1` exclusivamente no servidor. Mantenha `VOLT_LIVE_PAYMENTS` desativado no piloto.
