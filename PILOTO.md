# Volt Executivo • piloto privado 15
18 de dezembro de 2026

## O que funciona hoje

O site privado usa dados sincronizados. As rotas de passageiro e motorista são / e /motorista. O financeiro fica em /motorista/financeiro. A lista de participantes segue fechada. O motorista tem acesso pelo cadastro autorizado. Para testes com outra pessoa são necessários tanto o acesso ao site quanto o e-mail na configuração VOLT_PILOT_EMAILS. Nenhum convite foi enviado. Não compartilhe credenciais.

A simulação móvel, identificada como Volt Piloto, serve para percorrer os dois papéis no mesmo aparelho. Os dados são fictícios e ficam no aparelho. Ela não acessa o servidor da Volt, não recebe notificações remotas e não movimenta dinheiro. O WhatsApp abre um serviço externo. Não use informações reais. Não distribuir este piloto como app final.

## Código e reprodução

- O projeto web em web corresponde ao commit 2651548252ea4e86bb3931164681f6c6f56664ff. Para instalar e verificar com Node 24, execute npm ci, node --test tests/*.test.mjs e npx tsc --noEmit. Use as migrações de drizzle no D1. Nunca publique .env, tokens ou o conteúdo do banco. A identidade exige cabeçalhos autenticados pelo servidor da plataforma. Não confie em cabeçalhos externos fornecidos pelo visitante.
- Em mobile, execute npm ci, node prepare.mjs e npm run sync. O pacote já contém www. Para Android, use JDK 21 e SDK Android 36. Em android, rode ./gradlew :app:assembleDebug. A assinatura de depuração é local. No Mac, abra ios/App/App.xcodeproj no Xcode, selecione a equipe e configure a assinatura antes de testar. O identificador br.com.voltexecutivo.piloto é provisório.
- O Asaas fica restrito à versão web. Novas cobranças estão desativadas. Não ative o modo de produção sem separar o histórico de simulações e validar o fluxo financeiro real. O financeiro consulta até oito movimentações em aberto por minuto enquanto está visível. Os avisos do Asaas chegam em /api/asaas/webhook e atualizam cobrança e reserva em segundo plano, depois de reconsultar o Asaas. Para ativar, configure VOLT_ASAAS_WEBHOOK_TOKEN e o webhook no Asaas conforme o README e confirme que a hospedagem libera esse caminho sem login. Para validar pagamento, cancelamento e estorno sem dinheiro real, use o modo de testes (VOLT_ASAAS_ENV=sandbox com chave do sandbox do Asaas), descrito no README. O histórico de testes fica separado do de produção.

## Conferência antes do lançamento

1. Finalizar a autenticação móvel, a conexão segura com o servidor e as notificações nativas. Separar dados de produção em armazenamento próprio e revisar limites, permissões, retenção, restauração de backups e auditoria.
2. Testar com duas contas em aparelhos diferentes. Uma solicitação precisa aparecer só no motorista e no passageiro correspondente. Tentar acesso cruzado, edição concorrente de tarifa e reserva, toques repetidos e perda de conexão no momento da confirmação.
3. Conferir ida, volta, espera, disposição, bloqueios, fuso de Brasília, preferências, bagagens, deslocamento e adicionais. Definir preços e política de cancelamento antes de cobrar.
4. Validar Pix e cartão, mensagens do provedor autenticadas no servidor, duplicidade, pagamento atrasado, conciliação, recusa, reembolso e falha de estorno. Não realizar cobrança real sem nova autorização específica.
5. Validar exclusão e retenção dos dados, publicar política de privacidade e canal externo de exclusão. Preparar suporte, declarações de dados das lojas e capturas da versão final.
6. Testar iPhones e Android físicos com o aplicativo aberto, fechado e o aparelho bloqueado. Confirmar notificações, acessibilidade, abertura do WhatsApp, reconexão e atualização de versão. Testar a versão assinada em distribuição interna. Só enviar às lojas depois da revisão e da aprovação do responsável.
