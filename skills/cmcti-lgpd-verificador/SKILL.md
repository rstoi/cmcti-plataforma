---
name: cmcti-lgpd-verificador
description: Verifica se um texto, arquivo ou registro pode ser publicado na plataforma aberta do CMCTI — detecta dados pessoais (CPF, RG, telefone, e-mail nominal, dados sensíveis), marcas de sigilo/conteúdo proprietário e metadados pessoais em PDF/DOCX. Use antes de publicar qualquer conteúdo, ata, documento ou contribuição.
---

# Verificador LGPD do CMCTI

Tudo o que entra na plataforma é **público e aberto**. Esta skill aplica o mesmo filtro do servidor
(`src/lib/lgpd.js`) e do CI, para checar conteúdo antes de publicar.

## Quando usar
- Antes de publicar uma ata, pauta, convite, apresentação ou qualquer documento no acervo.
- Ao revisar contribuições na curadoria.
- Ao redigir textos para a plataforma (descrições de eventos, instituições, projetos).

## Como usar
```bash
node skills/cmcti-lgpd-verificador/scripts/verificar.js arquivo.pdf
node skills/cmcti-lgpd-verificador/scripts/verificar.js ata.docx notas.md
echo "texto a verificar" | node skills/cmcti-lgpd-verificador/scripts/verificar.js -
```
Saída com código 0 = pode publicar; código 1 = há problemas (listados, já mascarados).

## O que é bloqueado
| Categoria | Exemplos |
|---|---|
| Identificadores | CPF (com dígito verificador), RG, cartão |
| Contato pessoal | telefone, e-mail nominal (e-mails genéricos institucionais como `contato@` são permitidos) |
| Dado sensível (art. 5º, II) | saúde/diagnóstico/licença médica, religião, filiação partidária, orientação sexual, biometria, origem racial |
| Sigilo | "confidencial", "sigiloso", "uso interno", "não divulgar", NDA, segredo industrial, credenciais/senhas, dados bancários |
| Metadados | autor/editor/título interno de PDF e DOCX, revisões com autor, comentários |

## Regras de decisão
1. Se o verificador acusar **dado pessoal**, remova-o do texto (prefira cargo/instituição ao nome da pessoa).
2. Se acusar **metadado**, use a skill `cmcti-acervo` (ela limpa e verifica).
3. Se acusar **sigilo**, não publique: confirme com a fonte se o documento é público. Na dúvida, publique só o link para a fonte oficial ou não publique.
4. Documentos oficiais que contêm dados pessoais de terceiros (ex.: edição completa do Diário Oficial) entram **apenas como link** (`situacao: somente_link`).
5. O filtro é conservador: falsos positivos são resolvidos reescrevendo o texto, nunca desligando o filtro.
