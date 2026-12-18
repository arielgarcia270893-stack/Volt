# Volt Executivo — piloto privado

## Escopo acordado
- Agendamento exclusivamente, com uma categoria de veículos 100% elétricos.
- Operação inicial com um motorista; futura expansão com motoristas selecionados.
- Sem lista fechada de regiões: origem e destino livres, inclusive viagens interestaduais (como Santa Catarina), sujeitas à confirmação de disponibilidade, distância e orçamento pelo motorista.
- Viagens só ida, ida e volta, com espera e à disposição por hora.
- Orçamento misto: cálculo ajustável e confirmação pelo motorista.
- Deslocamento até o embarque e eventuais adicionais separados.
- Preferências do passageiro: bebidas, snacks, ambiente a bordo e observações.
- Pagamento antecipado após aprovação, reembolso se o serviço não ocorrer.
- Agenda com bloqueios e intervalo entre reservas.
- Navegação principal enxuta; sem propagandas ou conteúdo promocional.

## O que o piloto implementa
- Interface responsiva com identidade visual inspirada no site da Volt.
- Fluxo completo de reserva, preparação do orçamento, pagamento fictício e andamento da viagem.
- Configuração de tarifas em branco, distâncias inicialmente conferidas manualmente.
- Formulário de preferências, perfil e painel do motorista, no mesmo ambiente privado.
- Manifesto PWA e ícones para instalação a partir do navegador.
- Persistência privada por identidade de sessão, com revisão otimista e fallback local. O armazenamento atual é piloto; não é o modelo de dados de produção.
- Nenhum pagamento, notificação, GPS, cadastro comercial ou comprovante real.

## Etapas antes de operação comercial
1. Pesquisa comparativa e aprovação de tarifas, deslocamento, espera, pedágios, mínimos e margens.
2. Confirmar enquadramento MEI/CNAE e requisitos de transporte em cada área; dados empresariais somente com Ariel.
3. Definir provedor de mapas e geocodificação, obtenção de chaves e política de rastreamento.
4. Separar autenticação e autorização de passageiro, motorista e administrador; banco normalizado, agenda com bloqueios transacionais, proteção e auditoria.
5. Integrar provedor de pagamento com tokenização, webhooks assinados, idempotência, conciliação, cancelamento e reembolso.
6. Política de privacidade, retenção de dados, condições de reserva, cancelamento, emissão de documentos fiscais e monitoramento.
7. Testes em dispositivos, pilotagem controlada e eventual publicação em lojas oficiais.

Jamais usar dados de cartão, documentos ou passageiros reais neste piloto.

## Pagamentos — plano de homologação
A conta Inter PJ é o destino pretendido da operação empresarial; nenhuma conta foi conectada.
- Inter Empresas: Pix Cobrança, consulta de status e webhook; solicitar credenciais/certificado pela área oficial do banco e testar em homologação. Confirmar suporte seguro a autenticação mútua (mTLS) no ambiente de produção. Documentação: https://developers.inter.co/
- Cartões: confirmar com Inter Pag se checkout tokenizado com cartões salvos está disponível para a conta da Volt. Alternativa a avaliar: Mercado Pago Checkout API, cuja documentação oficial descreve cartões tokenizados/salvos; confirmar tarifas, liquidação e regras de autorização antes de contratar. https://www.mercadopago.com.br/developers/pt/docs/checkout-api-payments/how-tos/improve-payment-approval/saved-cards
- A interface privada implementa apenas registros de pagamentos fictícios: valor em centavos, método, referência, estado, tentativa, aprovação e reembolso. Nenhum dado bancário, chave Pix ou número real de cartão é solicitado.
- Produção: credenciais somente no backend e em cofre de segredos, autorização individual, eventos assinados/verificados, operações idempotentes e conciliação confirmada pelo provedor. O frontend não poderá confirmar sozinho um pagamento real. A política de cancelamento e reembolso será definida com Ariel; o piloto simula reembolso integral.


## Versão 6 — organização da agenda
- Agenda diária com visão semanal, datas navegáveis, bloqueios e acesso direto à reserva.
- Busca de reservas por nome, número e endereço; filtros por status.
- Horário de Brasília fixo para a área de atendimento. Verificação preliminar de ida e volta e espera; duração completa obrigatória para novos orçamentos; intervalo entre reservas aplicado. Orçamentos existentes preservam o cálculo conservador anterior.
- Não vincula a operação a um banco específico. Provedor e tarifas reais serão definidos posteriormente. Segue privado, sem dados ou transações reais.

## Versão 8 — acesso do motorista
- Painel separado em /motorista, acessível apenas à conta proprietária autorizada, com autorização no servidor e vínculo à identidade autenticada estável.
- VOLT_DRIVER_EMAIL é configurado pelo ambiente de hospedagem; seu valor nunca vai ao código cliente.
- O piloto permanece fechado inclusive na visão do passageiro. As APIs de teste exigem a autorização do proprietário. Não compartilhe dados reais. O cadastro individual e a API de produção, com operações e permissões por papel, continuam como próximos passos.
- Páginas autenticadas não são cacheadas pelo service worker; pagamento ainda é simulado, sem credenciais bancárias.
