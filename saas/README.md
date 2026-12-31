# FitFlow SaaS | HML V0.1

Candidato isolado na branch `fitflow-saas`. A aplicação legada da consultoria permanece intacta; não usar o `wrangler.jsonc` da raiz ou o banco da consultoria para esta homologação.

## Arquitetura

Cloudflare Workers + D1 (SQLite), estáticos locais, Cloudflare Access para o piloto privado. **Não usa Supabase, Lovable, Apps Script, Telegram ou API paga nesta fase.** D1 compartilhado, isolamento lógico por `tenant_id`: todas as leituras restritas ao espaço validado pela identidade assinada; escrituras verificam autorização na própria instrução SQL. Acesso D1 exclusivamente pelo Worker; não exponha a chave/credencial da conta a clientes. FKs compostas evitam ciclo apontando para aluno de outra consultoria. Sem acesso global/superadmin no MVP. Membros adicionais podem ler/operar conforme papel, mas convites ainda não implementados. Novo espaço criado pelo próprio usuário admitido; perfil pertence ao subject autenticado.

## HML na Cloudflare (somente conta e cotas gratuitas confirmadas)

1. Confirmar capacidade Free de Workers/D1 e Zero Trust Access. Nunca habilitar plano pago, faturamento ou domínio novo. Não conectar a infraestrutura EVO.
2. Criar D1 **fitflow-saas-hml** em conta escolhida e registrar o ID. Não reutilizar qualquer DB existente.
3. Copiar `wrangler.example.jsonc` para configuração local de deploy `wrangler.jsonc` (não enviar configuração real ao repositório público). Inserir ID D1 e issuer/AUD de uma aplicação Access dedicada, com política permitindo somente os e-mails autorizados para o piloto. Configurar a variável segura `HML_ALLOWED_EMAILS` com lista separada por vírgula. Não publicar e-mails no GitHub.
4. Usar acesso por e-mail/identidade verificada via Access. Configurar hostname HML **existente e autorizado** protegido antes de expor o Worker; URLs workers.dev e preview desativadas por padrão. Não alterar domínio/rotas da consultoria atual.
5. Com Wrangler autorizado na conta correta, aplicar a migration D1 somente no banco novo. Primeiro testes locais e depois validação remote, sem dados pessoais reais. Executar deploy só com Access configurado.
6. Verificar 401 sem JWT, 404 acesso cruzado, 403 perfil viewer em escrita, e configuração de capacidade gratuita. Registrar o resultado e a URL HML real.
7. Gabriel entra com e-mail admitido e cria seu espaço GP TEAM (cor laranja). Não importar alunos ou dados do GP TEAM atual até validar a identidade e o isolamento.

## Testes reproduzíveis (sem infraestrutura externa)

Node.js 24: `node --test test/isolation.test.mjs`. Os testes usam SQLite em memória e chaves RSA fictícias para validar fluxo funcional e isolamento do Worker; não equivalem a homologação real de D1, Access ou Cloudflare. `node --check worker.mjs` e `node --check public/app.mjs`.

## Escopo e pendências

- Cadastro de espaços independentes e alunos; papéis owner/coach/viewer no backend.
- Confirmação de entrega gera D7/15/21/30 em rascunho de forma atômica. Não há cron, envio real, nem baixa em produção.
- Sem assinatura comercial, autoinscrição pública, convite de equipe, migração da consultoria atual, fotos, feedback real, anamnese, integração WhatsApp/Telegram, recuperação de conta própria, paginação completa ou financeiro. Implementar e testar antes da abertura comercial.
- Cloudflare Access é a solução para piloto privado e possui limites gratuitos; substituir/expandir identidade para SaaS comercial depois de analisar escala e custos.
- Configuração fail-closed: sem D1, AUD, issuer, allowlist ou com outbound ligado, nenhuma rota de dados funciona.
- Não coletar dados reais ou sensíveis antes de validação de retenção, exclusão, backups, auditoria, limites, segurança e obrigações de privacidade.
