# Governança

## Papéis
| Papel | Quem | Responsabilidades |
|---|---|---|
| **Titular institucional** | CMCTI (plenário e Diretoria Executiva) e PMC/SMDETI | decide o escopo, o destino e a eventual migração da plataforma |
| **Operadora técnica** | Baita Aceleradora (contribuição pública) | desenvolvimento, implantação, operação, manutenção, suporte e assistência técnica enquanto o CMCTI e a PMC mantiverem essa contribuição |
| **Curadores** | designados pela secretaria executiva e pelos GTs | moderam contribuições, mantêm o acervo, respondem chamados |
| **Encarregado (LGPD)** | a designar | atende titulares e é o ponto de contato com a ANPD |
| **Comunidade** | qualquer pessoa | contribui com dados públicos, código, skills e correções |

## Regras de conteúdo
A plataforma é um **protótipo de uso interno do CMCTI**, com acesso aberto. Por decisão do conselheiro responsável (06/12/2026), não há restrição editorial ao material de trabalho do conselho: documentos preliminares, apresentações, estudos e materiais compartilhados nos canais do CMCTI podem ser publicados. Cada um é sinalizado como preliminar quando for o caso.

Continua valendo o **piso legal da LGPD**, que não depende da finalidade:
1. Nenhum CPF, RG, dado sensível ou contato pessoal (telefone, e-mail ou endereço de pessoa física).
2. Contatos institucionais (PABX, e-mail genérico de órgão) podem ser liberados documento a documento (`lgpd_permitidos`, opção `--permitir` da skill de acervo).
3. Pessoas aparecem pelo cargo ou instituição, ou pelo nome quando atuam na função pública.
4. Metadados de arquivos são sempre limpos antes da publicação.
5. Toda informação tem **fonte**.

## Decisões técnicas
- Mudanças entram por **pull request** com CI verde (testes, dados, acervo, segredos).
- Mudanças que afetam dados pessoais (novo campo, nova finalidade, novo compartilhamento) exigem atualizar o RIPD, o ROPA e o aviso de privacidade **no mesmo PR**.
- Versionamento semântico (`package.json`). Cada versão implantada fica identificada em `/saude`.

## Continuidade
O código, os dados, a documentação e os procedimentos de migração são públicos. A operação pode passar a qualquer momento para a PMC, para o CMCTI ou para outro operador indicado por eles (ver [docs/OPERACAO_E_MIGRACAO.md](docs/OPERACAO_E_MIGRACAO.md)).
