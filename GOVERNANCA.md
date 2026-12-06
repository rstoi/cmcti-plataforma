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
1. Só informação **pública**. Na dúvida, não publique, ou publique só o link para a fonte oficial.
2. Pessoas aparecem pelo **cargo ou instituição**. Nomes só quando constam de ato oficial público e na função pública.
3. Nenhum dado pessoal de contato, sensível ou de menores.
4. Nada proprietário, sigiloso, de uso interno, sob NDA ou de terceiros sem licença aberta.
5. Toda informação tem **fonte**.

## Decisões técnicas
- Mudanças entram por **pull request** com CI verde (testes, dados, acervo, segredos).
- Mudanças que afetam dados pessoais (novo campo, nova finalidade, novo compartilhamento) exigem atualizar o RIPD, o ROPA e o aviso de privacidade **no mesmo PR**.
- Versionamento semântico (`package.json`). Cada versão implantada fica identificada em `/saude`.

## Continuidade
O código, os dados, a documentação e os procedimentos de migração são públicos. A operação pode passar a qualquer momento para a PMC, para o CMCTI ou para outro operador indicado por eles (ver [docs/OPERACAO_E_MIGRACAO.md](docs/OPERACAO_E_MIGRACAO.md)).
