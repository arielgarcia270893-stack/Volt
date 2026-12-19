# Volt Executivo • decisões pendentes para o lançamento
19 de dezembro de 2026

Este documento reúne o que depende de uma decisão da Volt antes do lançamento. Para cada item há a situação atual do código, as opções e o que acontece depois da escolha. Onde há uma recomendação, ela está marcada.

## 1. Login e publicação do site (bloqueia o app conectado e o webhook)

**Situação atual.** O site está hospedado no Sites da OpenAI em modo privado, com login pela conta ChatGPT. A documentação da hospedagem diz que um site privado exige que todo visitante faça login. Isso tem três efeitos:

- Todo passageiro precisa ter uma conta ChatGPT para reservar.
- O Asaas não consegue entregar os avisos de pagamento em `/api/asaas/webhook`, porque não faz login.
- O app nativo também dependeria do login ChatGPT dentro do aplicativo.

O código da Volt já faz o próprio controle: só o e-mail do motorista abre o painel, e só os e-mails em `VOLT_PILOT_EMAILS` abrem a área de passageiro. Por isso, tornar o site **público** na hospedagem não expõe os dados. Visitantes sem autorização continuam vendo apenas a tela "Área privada".

**Decisão A — imediata, para o piloto:** tornar o site público na hospedagem para o webhook funcionar.

**Decisão B — login dos passageiros para o lançamento:**

| Opção | Como funciona | Prós | Contras |
|---|---|---|---|
| 1. Manter login ChatGPT; o app só abre o site | O app nativo carrega o site da Volt e o login é o da OpenAI | Mais rápido; quase nada a programar | Passageiro precisa de conta ChatGPT. A Apple costuma recusar apps que só abrem um site (diretriz 4.2) e, com login de terceiros, exige uma opção equivalente como "Entrar com a Apple" (diretriz 4.8). O login dentro do app pode falhar com Google. |
| **2. Login próprio por código enviado ao e-mail (recomendado)** | O passageiro digita o e-mail e recebe um código de 6 dígitos | Funciona igual no site, no Android e no iPhone; não exige conta em outro serviço; não usa senha | Precisa de um serviço de envio de e-mails (por exemplo Resend, Amazon SES ou Postmark) e de um domínio da Volt para o remetente. |
| 3. Entrar com Apple e Google | Botões nativos de login | Experiência mais rápida no celular | Mais configuração (contas Apple Developer e Google Cloud); ainda precisa de alternativa para quem não usa nenhum dos dois. |

Depois da escolha, eu implemento:
- o login;
- sessões seguras para o app;
- a troca do armazenamento local do app pelo servidor;
- os testes.

Para a opção 2, preciso que a Volt crie a conta no serviço de e-mail e salve a chave como segredo na hospedagem.

**Decisão C — onde hospedar em produção:** dá para continuar no Sites da OpenAI ou migrar para uma conta Cloudflare própria (o projeto já roda em Cloudflare Workers + D1). Uma conta própria dá controle direto de domínio, backups e regras de acesso. Não é urgente, mas convém decidir antes de juntar dados reais.

## 2. Tarifas

**Situação atual.** O motorista preenche em *Configuração de tarifas*:

| Campo | Uso no cálculo |
|---|---|
| Tarifa mínima (R$) | Valor mínimo da viagem |
| Valor por km da viagem (R$) | km da viagem × valor, respeitando o mínimo |
| Valor por km de deslocamento (R$) | km até o embarque × valor |
| Valor por hora de espera (R$) | Só na modalidade "com espera" |
| Valor por hora à disposição (R$) | Só na modalidade "à disposição", respeitando o mínimo |
| Intervalo entre reservas (min) | Bloqueia a agenda depois de cada viagem |

O motorista informa a distância conferida manualmente. O cálculo é uma estimativa que ele pode ajustar antes de enviar o orçamento, com campos de adicionais e de ajuste.

**A definir pela Volt** (a pesquisa de preços e as margens são da Volt; nenhum valor foi preenchido):

- [ ] Valores de cada campo da tabela acima.
- [ ] Ida e volta: a volta é cobrada por km de novo ou por um percentual?
- [ ] Pedágios e estacionamento: repassados pelo valor real ou já incluídos?
- [ ] Viagens longas ou para outro estado: cobrar o retorno vazio do motorista?
- [ ] Adicional noturno, de fim de semana ou de feriado?
- [ ] Antecedência mínima para reservar (hoje não há limite).
- [ ] Validade do orçamento até o pagamento (hoje vale até o horário da viagem).

Com essas respostas, ajusto o cálculo, os campos e os testes. Se algum item não mudar o cálculo, basta registrar a regra nos termos de uso.

## 3. Cancelamento e reembolso

**Situação atual.**
- O passageiro cancela pelo app até o motorista chegar ao embarque e recebe reembolso integral **simulado**.
- Quando a reserva tem uma cobrança real vinculada, o passageiro não consegue cancelar pelo app. O motorista cancela e estorna no Financeiro, sempre pelo valor integral.
- Não há multa nem cobrança por não comparecimento.

**Modelo para preencher** (exemplo de estrutura; os números são da Volt):

| Quando o passageiro cancela | Reembolso |
|---|---|
| Até ___ horas antes do embarque | ___ % |
| Entre ___ e ___ horas antes | ___ % |
| Com menos de ___ horas, ou motorista já a caminho | ___ % |
| Não comparecimento (motorista esperou ___ min) | ___ % |
| A Volt cancela ou não realiza o serviço | 100 % (já previsto no escopo) |

Também é preciso decidir:
- [ ] Quem paga as taxas do Asaas num estorno: a Volt ou o passageiro?
- [ ] O passageiro pode cancelar sozinho uma reserva paga, ou só pelo atendimento?
- [ ] Remarcação: é permitida? Com que antecedência e quantas vezes?

Depois da decisão, implemento:
- o cálculo do valor do reembolso;
- o cancelamento pelo passageiro com aviso do valor antes de confirmar;
- o estorno parcial no Asaas (a confirmar na documentação oficial do Asaas no momento da implementação);
- os testes.

## 4. Dados da empresa para a Política de Privacidade

O rascunho está em `web/public/privacidade.html`. Faltam:
- razão social, CNPJ e endereço;
- e-mail de privacidade e nome do encarregado (DPO);
- prazos de guarda das viagens e das cópias de segurança;
- o serviço de login escolhido no item 1.

Depois disso, o texto precisa passar por revisão jurídica.

## 5. Contas e itens que só a Volt pode fazer

- [ ] Conta Apple Developer (99 dólares por ano) e conta Google Play Console (taxa única de 25 dólares).
- [ ] Identificador definitivo do app (hoje é o provisório `br.com.voltexecutivo.piloto`), nome nas lojas, ícone final e capturas de tela.
- [ ] Mac com Xcode para compilar e assinar o app do iPhone.
- [ ] Chave do sandbox do Asaas e `VOLT_ASAAS_ENV=sandbox` para os testes de pagamento (veja o README).
- [ ] Token do webhook (`VOLT_ASAAS_WEBHOOK_TOKEN`) e cadastro do webhook no Asaas.
- [ ] Aplicar a migração `web/drizzle/0005_*.sql` no banco D1 antes de publicar a nova versão.
