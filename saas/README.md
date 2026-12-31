# Base Flow | HML V0.3

Candidato isolado na branch `fitflow-saas`. A aplicação legada da consultoria permanece intacta; não usar o `wrangler.jsonc` da raiz ou o banco da consultoria para esta homologação.

## Arquitetura

Cloudflare Workers + D1 (SQLite), estáticos locais, Cloudflare Access para o piloto privado. **Não usa Supabase, Lovable, Apps Script, Telegram ou API paga nesta fase.** D1 compartilhado, isolamento lógico por `tenant_id`: todas as leituras restritas ao espaço validado pela identidade assinada; escrituras verificam autorização na própria instrução SQL. Acesso D1 exclusivamente pelo Worker; não exponha a chave/credencial da conta a clientes. FKs compostas evitam ciclo apontando para aluno de outra consultoria. Sem acesso global/superadmin no MVP. Membros adicionais podem ler/operar conforme papel, mas convites ainda não implementados. Novo espaço criado pelo próprio usuário admitido; perfil pertence ao subject autenticado.

## HML na Cloudflare (somente sem custo adicional confirmado)

1. Confirmar capacidade incluída na assinatura existente de Workers/D1 e Zero Trust Access. Não contratar plano pago adicional. As cotas são compartilhadas; estabelecer controle de consumo antes da liberação. Não conectar a infraestrutura EVO.
2. D1 **fitflow-saas-hml** dedicado já criado e esquema inicial conferido no painel. Identificadores reais ficam fora deste repositório público. Não reutilizar qualquer DB existente.
3. Copiar `wrangler.example.jsonc` para configuração local de deploy `wrangler.jsonc` (não enviar configuração real ao repositório público). Inserir ID D1 e issuer/AUD de uma aplicação Access dedicada, com política permitindo somente os e-mails autorizados para o piloto. Configurar a variável segura `HML_ALLOWED_EMAILS` com lista separada por vírgula. Não publicar e-mails no GitHub.
4. Usar acesso por e-mail/identidade verificada via Access. Configurar hostname HML **existente e autorizado** protegido antes de expor o Worker; URLs workers.dev e preview desativadas por padrão. Não alterar domínio/rotas da consultoria atual.
5. Com Wrangler autorizado na conta correta, aplicar a migration D1 somente no banco novo. Primeiro testes locais e depois validação remote, sem dados pessoais reais. Executar deploy só com Access configurado.
6. Verificar 401 sem JWT, 404 acesso cruzado, 403 perfil viewer em escrita, e configuração de capacidade gratuita. Registrar o resultado e a URL HML real.
7. Gabriel entra com e-mail admitido e cria seu espaço GP TEAM (cor laranja). Não importar alunos ou dados do GP TEAM atual até validar a identidade e o isolamento.

## Testes reproduzíveis (sem infraestrutura externa)

Node.js 24: `node --test test/*.test.mjs`. Os testes usam SQLite em memória e chaves RSA fictícias para validar fluxo funcional e isolamento do Worker; não equivalem a homologação real de D1, Access ou Cloudflare. `node --check worker.mjs` e `node --check public/app.mjs`.

## Escopo e pendências

- Cadastro de espaços independentes e alunos; papéis owner/coach/viewer no backend.
- Confirmação de entrega gera D7/15/21/30 em rascunho de forma atômica. Não há cron, envio real, nem baixa em produção.
- Sem assinatura comercial, autoinscrição pública, convite de equipe, migração da consultoria atual, fotos, feedback real, anamnese, integração WhatsApp/Telegram, recuperação de conta própria, paginação completa ou financeiro integrado. Implementar e testar antes da abertura comercial.
- Cloudflare Access é a solução para piloto privado e possui limites gratuitos; substituir/expandir identidade para SaaS comercial depois de analisar escala e custos.
- Configuração fail-closed: sem D1, AUD, issuer, allowlist ou com outbound ligado, nenhuma rota de dados funciona.
- Não coletar dados reais ou sensíveis antes de validação de retenção, exclusão, backups, auditoria, limites, segurança e obrigações de privacidade.

## Interface V0.2

Base Flow usa marca própria e a linguagem visual autorizada dos produtos do proprietário: sidebar escura, superfície clara, azul #315CFF, cartões compactos, navegação agrupada e entradas de tela suaves (550 ms, deslocamento de 10 px), com movimento reduzido respeitado. O layout é independente da base legada. Nome interno da branch e banco D1 preservados para evitar duplicação de infraestrutura. Os totais do painel representam os registros retornados pela API de homologação (até 100 por tipo), não totais globais.

## V0.3 — operação da consultoria

Implementação original inspirada nas funcionalidades do JV TEAM, sem copiar dados ou credenciais. Aplicar `db/002_operations.sql` **após** `001_workspace.sql`, somente no D1 dedicado de HML. A segunda migration é aditiva; aplicar uma única vez, com evidência da versão. Não reaplicar a 001 a um banco já inicializado manualmente.

- Perfil individual com edição de nome, e-mail e WhatsApp, contratos históricos, solicitações, entregas e acompanhamentos; sem dados de saúde.
- Planos por consultoria: duração em dias corridos, valor inteiro em centavos; contrato guarda snapshot de valor/nome, vencimento inclusivo (início + duração - 1), renovação explícita a partir do dia seguinte ao fim anterior. Não emite cobranças nem contrato assinado.
- Agenda por intervalo de até 93 dias, com no máximo 500 registros: entrega pendente, renovação na data D-7 e rascunhos de acompanhamento. O filtro inicial mostra os últimos 7 dias e próximos 30. Não é calendário Google.
- Solicitação manual de treino (proxy da anamnese nesta versão): três dias úteis a partir do recebimento, pulando sábados, domingos e feriados cadastrados daquela consultoria. Alterar feriados depois não recalcula solicitações existentes.
- Uma solicitação pendente por aluno; confirmação atômica gera ciclo D7/15/21/30 em rascunho. Mantida a entrega avulsa da versão anterior. Não há cron, WhatsApp, Telegram, Forms ou disparos.
- Todas as consultas e gravações se restringem à consultoria autenticada. Visualizador é somente leitura. Limites atuais: 100 registros por listagem (sem paginação completa); agenda 500. O dashboard contabiliza somente registros carregados.
- Testes locais utilizam SQLite em memória e identificadores fictícios. A migração real, deploy privado, testes de navegador e liberação de Gabriel são etapas separadas, ainda não concluídas.
