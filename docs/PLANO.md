# Plano de desenvolvimento em fases

Cada fase só termina quando seus **critérios de aceite** passam. A verificação automática roda no CI a cada commit (`npm test` + `npm run verificar`). A verificação manual fica registrada no pull request da fase.

## Fase 0: Levantamento (concluída, dez/2026)
**Objetivo:** reunir a informação institucional aberta do CMCTI, da CIW e da PMC.
- Fontes: grupos institucionais do CMCTI (conselheiros e GT Engajamento e Pertencimento), comunicações oficiais da secretaria executiva, portal da PMC, Diário Oficial, gov.br e imprensa. Ver [FONTES.md](FONTES.md).
- Regra LGPD do levantamento: só **informação institucional** (reuniões, pautas, deliberações, documentos oficiais, estrutura, eventos). Nenhum telefone, e-mail, opinião pessoal ou dado pessoal foi extraído para o repositório.
- **Aceite:** síntese institucional; catálogo de documentos com origem e situação de publicação; lacunas registradas (atas 84ª, 85ª e 90ª, PECTI 2026-2028 final, regimento interno, textos das leis).

## Fase 1: Fundação e LGPD estrutural (concluída)
- Esquemas de dados (6 coleções) + validação + JSON Schema + Data Package.
- Núcleo LGPD: detector de dados pessoais e sigilo, mascaramento, separação estrutural (contatos cifrados com AES-256-GCM em tabela própria, com expiração), trilha de auditoria encadeada, direitos do titular com prazo legal, expurgo automático.
- Sanitização de metadados de PDF e DOCX (achado real: CPF e nomes no campo "Author" das atas).
- **Aceite:** testes de LGPD, metadados e repositório; `scripts/acervo.js verificar` e `scripts/verificar-dados.js` sem falhas.

## Fase 2: Portal público e dados abertos (concluída)
- Páginas: início, o CMCTI, reuniões, documentos, PECTI/GTs, agenda, ecossistema, dados abertos, skills, privacidade, termos, transparência.
- API REST somente leitura, CSV, iCal, OpenAPI 3.1, CORS aberto.
- Aviso permanente de natureza pública em todas as páginas; sem cookies, sem rastreadores e sem recursos de terceiros; CSP rígida.
- **Aceite:** todas as rotas com 200 e o aviso; cabeçalhos de segurança; arquivos do acervo servidos só se catalogados, com SHA-256 conferido; path traversal bloqueado.

## Fase 3: Participação, curadoria, suporte (concluída)
- Contribuições com declaração de ciência (versão registrada), filtro LGPD, armadilha anti-robô, limitação de taxa sem guardar IP, protocolo.
- Curadoria com token (só o hash fica configurado), sessão assinada, CSRF, decisão auditada, exportação para versionamento no Git.
- Suporte e assistência: chamados com categoria e prioridade; pedidos de titulares com prazo de 15 dias e execução de acesso/eliminação.
- **Aceite:** testes de integração do fluxo completo (envio → bloqueio LGPD → aprovação → publicação → auditoria íntegra), CSRF, origem cruzada e adulteração de cookie.

## Fase 4: Biblioteca de skills (concluída)
- 11 skills (`skills/`): verificador LGPD, acervo, pauta/convite, ata, agenda, ecossistema, projeto estratégico, relatório, curadoria, suporte e operação.
- Cada skill funciona com assistentes de IA (formato aberto `SKILL.md`) e sem IA (scripts Node).
- **Aceite:** testes executam as skills numa cópia isolada e validam que tudo o que gravam continua válido e sem dados pessoais.

## Fase 5: Implantação segregada (concluída)
- Contêiner endurecido (usuário sem privilégios, sistema de arquivos somente leitura, `cap_drop ALL`, limites de recursos), projeto compose `cmcti` e rede `cmcti_rede` próprios, porta só local, nginx com TLS e log sem IP, backup diário com rotação.
- Hospedagem provisória na VM da Baita Aceleradora, **isolada** dos sistemas da Baita: diretório, usuário, rede, volume, certificado e backups próprios, sem acesso a `docker.sock`.
- **Aceite:** `/saude` ok em produção com `chave_dev: false`; smoke test de todas as rotas pelo domínio público; teste de backup e restauração.

## Fase 6: Operação assistida e evolução (em andamento)
- Designar curadores (secretaria executiva e GTs) e o encarregado de dados; atualizar o aviso de privacidade.
- Completar o acervo: atas 84ª e 85ª; Plano de Recomendações final do Programa ELI (10/12/2026); regimento interno; textos das Leis nº 14.739/2013, 16.420/2023 e 16.165/2021 (pedido à secretaria executiva ou via LAI).
- Agenda: convidar ICTs, universidades e hubs a cadastrar eventos (meta do GT Engajamento: MVP em jan/2027).
- Indicadores do PECTI: painel de acompanhamento dos projetos por GT, a partir de `data/projetos.json`.
- **Aceite contínuo:** CI verde; relatório mensal (`skills/cmcti-relatorio`); SLA de suporte e de titulares (`skills/cmcti-suporte`).

## Fase 7: Migração (sob decisão da PMC ou do CMCTI)
- Pronta para executar: roteiro em `docs/OPERACAO_E_MIGRACAO.md` e ensaio de exportação e restauração validado em 06/12/2026.
- Procedimento pronto em [OPERACAO_E_MIGRACAO.md](OPERACAO_E_MIGRACAO.md): exportar, transferir, importar e validar, depois desligar a origem.
- Domínio institucional (ex.: subdomínio de `campinas.sp.gov.br`) e mudança de controladora no aviso de privacidade.
- **Aceite:** checklist de migração completo, auditoria íntegra no destino, origem desligada e dados apagados com registro.
