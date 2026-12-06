# Arquitetura

## Princípios
1. **Tecnologia não proprietária e sem dependências externas.** Só Node.js (≥ 22.13) e seus módulos nativos: `node:http`, `node:sqlite`, `node:crypto`, `node:zlib`, `node:test`. Sem framework, sem pacote npm de terceiros, sem serviço de nuvem obrigatório. Isso reduz a superfície de ataque e o risco de cadeia de suprimentos e facilita a auditoria e a migração.
2. **Aberto por padrão, pessoal por exceção.** O que é público fica no Git (dados canônicos e acervo). O único dado pessoal (contato de quem envia algo) fica em tabela separada, cifrada e com validade.
3. **Portabilidade.** Um contêiner, um volume e um arquivo `.env`. Roda em qualquer Linux com Docker, ou direto com `node src/server.js`.

## Componentes
```
 navegador / API ──► nginx (TLS, HSTS, log sem IP) ──► contêiner cmcti (127.0.0.1:8700)
                                                          │
                                   ┌──────────────────────┼──────────────────────────┐
                              src/app.js            src/lib/repositorio.js       src/lib/lgpd.js
                     rotas: portal, API,        dados abertos, contribuições,   detector PII/sigilo,
                     participação, suporte,     chamados, titulares, retenção,  mascaramento
                     LGPD, curadoria            auditoria encadeada
                                   │                      │
                       data/*.json (Git, canônico) ──► SQLite /dados/cmcti.db
                       acervo/ (Git, verificado)        tabelas públicas | contatos (AES-256-GCM) | auditoria
```

## Fluxo dos dados
- **Dados canônicos** (`data/*.json`) são carregados no SQLite a cada inicialização (origem `acervo`). Contribuições aprovadas na curadoria ficam no SQLite (origem `contribuicao`) e são exportadas para entrar no Git por pull request (`skills/cmcti-curadoria`).
- **Acervo**: arquivos em `acervo/` só são servidos se catalogados como `publicado` em `data/documentos.json`, com SHA-256 conferido no CI.

## Segurança
| Camada | Medida |
|---|---|
| Rede | porta só em 127.0.0.1; rede docker própria; TLS 1.2+/HSTS no nginx |
| Contêiner | uid 10001; rootfs somente leitura; `cap_drop: ALL`; `no-new-privileges`; limites de memória, CPU e PIDs; sem `docker.sock` |
| HTTP | CSP `default-src 'self'`; `frame-ancestors 'none'`; `nosniff`; `no-referrer`; COOP/CORP; limite de corpo; timeouts |
| Formulários | verificação de Origin; CSRF (curadoria); armadilha anti-robô; limitação de taxa por HMAC efêmero do IP (nada em disco) |
| Autenticação | token de curador comparado por hash em tempo constante; cookie HttpOnly, Secure, SameSite=Strict, HMAC, 8 h |
| Dados pessoais | AES-256-GCM em repouso; HMAC para busca; expurgo por prazo; nunca na API nem nos dados abertos |
| Integridade | auditoria encadeada por SHA-256 (verificável em `/transparencia`); SHA-256 de cada documento |
| Cadeia de suprimentos | zero dependências npm; imagem base oficial `node:24-alpine` |
| CI | testes, validação de dados, verificação do acervo, varredura de segredos |

## Banco de dados
SQLite em modo WAL, com migrações versionadas em `src/lib/db.js`. Backup online por `node:sqlite.backup` (`scripts/backup.js`).
Tabelas: `registros` (públicos), `contribuicoes`, `chamados`, `solicitacoes_titular`, `contatos` (pessoal, cifrado), `auditoria`, `meta`.

## Skills
`skills/<nome>/SKILL.md` segue o formato aberto Agent Skills (frontmatter `name` + `description` e instruções em Markdown). Os scripts reutilizam `src/lib`, então a mesma regra LGPD vale no servidor, no CI e no uso pelas skills.
