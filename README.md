# Plataforma Aberta do CMCTI Campinas

Plataforma pública e aberta do **Conselho Municipal de Ciência, Tecnologia e Inovação de Campinas (CMCTI)**, para o conselho, a Prefeitura Municipal de Campinas (PMC), os conselheiros e as organizações parceiras do ecossistema de inovação.

> **Contribuição pública da Baita Aceleradora** no âmbito do CMCTI: desenvolvimento, implantação, operação, manutenção, suporte e assistência técnica. Tecnologia não proprietária: código **MIT**, dados **CC BY 4.0**. A plataforma pode ser migrada para qualquer ambiente quando a PMC ou o CMCTI decidirem.
>
> **Não é o portal oficial da Prefeitura.** Tudo o que está aqui é **público**. É proibido publicar dados pessoais e informações proprietárias, sigilosas ou protegidas (ver [Privacidade e LGPD](docs/lgpd/AVISO_DE_PRIVACIDADE.md)).

## O que a plataforma oferece

| Módulo | O que faz |
|---|---|
| **Reuniões** | Histórico das reuniões ordinárias (da 10ª à 91ª) com pauta, local, anfitriã, deliberações e ata |
| **Acervo** | Atas, planos e convites oficiais com **metadados limpos**, verificação LGPD e SHA-256. Documentos com dados de terceiros entram só como link para a fonte oficial |
| **PECTI 2026-2028 e GTs** | Os 6 Grupos de Trabalho e os 20 projetos estratégicos, com situação e marcos (alinhamento com o Programa ELI) |
| **Agenda do ecossistema** | Agenda central (MVP do GT Engajamento e Pertencimento), assinável em iCal |
| **Ecossistema** | Mapa institucional: ICTs, universidades, órgãos públicos, hubs e associações, por segmento do CMCTI |
| **Dados abertos** | API REST, JSON, CSV, iCal, JSON Schema, OpenAPI 3.1 e Frictionless Data Package |
| **Participar** | Contribuições públicas (evento, instituição, documento, correção) com filtro LGPD automático e curadoria humana |
| **Suporte** | Chamados com protocolo para conselheiros, Prefeitura e parceiros |
| **LGPD** | Direitos do titular (art. 18) com prazo de 15 dias, transparência em tempo real, trilha de auditoria encadeada |
| **Skills** | Biblioteca aberta de [skills](skills/) (`SKILL.md`) para pauta, ata, acervo, agenda, ecossistema, projetos, relatório, curadoria, suporte, verificação de fontes e operação |
| **Squad de agentes** | 26 agentes de IA que assessoram o conselho, montados sobre as skills, com autonomia limitada e responsável humano: ciclo da reunião, normas, comunicação, articulação com o ELI, briefings, onboarding e o assistente do cidadão em `/perguntar` ([proposta](docs/SQUAD-AGENTES.md), página `/agentes`) |

## Início rápido

Requer Node.js 22.13+ (recomendado 24). **Sem dependências externas.**

```bash
git clone https://github.com/rstoi/cmcti-plataforma.git && cd cmcti-plataforma
npm start              # http://localhost:8700 (chave de desenvolvimento)
npm test               # 44 testes: LGPD, metadados, API, segurança, curadoria, skills
npm run verificar      # dados, acervo e varredura de segredos
```

Produção: veja [docs/OPERACAO_E_MIGRACAO.md](docs/OPERACAO_E_MIGRACAO.md) (Docker endurecido, nginx/TLS, backup e migração).

## Estrutura

```
src/            servidor (node:http + node:sqlite), LGPD, metadados, formatos abertos
data/           dados abertos canônicos (JSON) + schemas/ + datapackage.json
acervo/         documentos oficiais verificados (atas, planos, convites)
skills/         biblioteca aberta de skills (SKILL.md + scripts)
docs/           plano em fases, arquitetura, operação/migração, LGPD (RIPD, ROPA, retenção, incidentes)
deploy/         Dockerfile/compose, nginx, instalação, backup, restauração e migração
scripts/        verificação de dados/acervo/segredos, esquemas, chaves, backup
test/           testes automatizados (node:test)
```

## Documentação

- [Plano de desenvolvimento em fases](docs/PLANO.md), com critérios de aceite e verificação
- [Arquitetura](docs/ARQUITETURA.md)
- [Operação e migração](docs/OPERACAO_E_MIGRACAO.md)
- [Governança e curadoria](GOVERNANCA.md) · [Como contribuir](CONTRIBUTING.md) · [Segurança](SECURITY.md)
- LGPD: [aviso de privacidade](docs/lgpd/AVISO_DE_PRIVACIDADE.md), [termos](docs/lgpd/TERMOS_DE_USO.md), [RIPD](docs/lgpd/RIPD.md), [registro das operações](docs/lgpd/ROPA.md), [retenção](docs/lgpd/RETENCAO.md), [incidentes](docs/lgpd/INCIDENTES.md)
- [Fontes e levantamento](docs/FONTES.md)

## Licenças

Código: [MIT](LICENSE). Dados e textos: [CC BY 4.0](LICENSE-DADOS.md). Atos oficiais do acervo: domínio público (Lei nº 9.610/1998, art. 8º, IV).
