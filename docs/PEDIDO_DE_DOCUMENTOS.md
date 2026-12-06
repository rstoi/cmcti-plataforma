# Pedido de documentos à secretaria executiva do CMCTI

Modelo para completar o acervo público. Envie pelo canal oficial da secretaria executiva (SMDETI/PMC) ou pelo e-SIC da Prefeitura (Lei nº 12.527/2011).

> Prezada secretaria executiva do CMCTI,
>
> Para completar o acervo público da plataforma aberta do CMCTI (https://github.com/rstoi/cmcti-plataforma), solicitamos as versões aprovadas e públicas dos seguintes documentos:
>
> 1. Atas da 84ª (27/03/2026), 85ª e 90ª reuniões ordinárias;
> 2. Ata da 91ª reunião (04/12/2026), quando aprovada;
> 3. Plano Estratégico de CT&I (PECTI/PBCTI) 2026-2028, versão final aprovada na 86ª reunião;
> 4. Plano de ação do Programa ELI (Sebrae-SP) integrado ao planejamento do CMCTI;
> 5. Regimento interno vigente do CMCTI;
> 6. Textos consolidados das Leis Municipais nº 14.739/2013, nº 16.420/2023 e nº 16.165/2021.
>
> Pedimos, se possível, os arquivos sem metadados pessoais (no Word: Arquivo › Informações › Inspecionar documento). De qualquer forma, a plataforma limpa e verifica os metadados antes de publicar.

Ao receber um documento, use a skill `skills/cmcti-acervo`: `node skills/cmcti-acervo/scripts/publicar.js <arquivo> --id ata-084 ...`. Depois rode `npm test && npm run verificar` e abra um PR.
