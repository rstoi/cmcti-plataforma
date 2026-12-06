# Fontes e método do levantamento (Fase 0)

Levantamento feito em 05/12/2026 pela operadora técnica (Baita Aceleradora), com regras LGPD:
- Foram usados **somente** os canais institucionais do CMCTI de que um conselheiro titular participa: o grupo dos conselheiros do biênio 2026-2028, o grupo do GT Engajamento e Pertencimento e as comunicações oficiais da secretaria executiva (convites, atas e documentos de trabalho). Também foram usadas fontes públicas na web.
- Desses canais saiu **apenas informação institucional**: datas, locais e pautas de reuniões, deliberações, estrutura do conselho e dos GTs, projetos estratégicos, eventos e documentos oficiais.
- **Não** foram extraídos nem publicados: mensagens, telefones, e-mails, identificadores, opiniões pessoais, informações de saúde ou da vida privada, links privados (salas de reunião, formulários internos, convites de grupos) nem documentos de terceiros sem licença aberta.

## Fontes públicas
| Fonte | Uso |
|---|---|
| Portal da Prefeitura de Campinas, atas publicadas do CMCTI (10ª, 17ª, 28ª, 29ª, 62ª e 64ª reuniões) | acervo e histórico |
| Diário Oficial do Município: Portaria nº 106075/2026 (27/02/2026) e Decreto nº 22.946/2023 (11/09/2023) | composição e marco legal (só link: contém CPF de terceiros) |
| Lei nº 14.739/2013, Lei nº 16.420/2023, Lei nº 16.165/2021 | marco legal (só link) |
| gov.br/CTI, notícia da posse do biênio 2026-2028 | composição (24 instituições, 49 integrantes) |
| Plano Diretor Estratégico da SMDETI (portal PMC) | acervo |
| Notícias da PMC (SNE 2026) e páginas públicas de eventos | agenda |
| Imprensa e site da Campinas Innovation Week (2025 e 2026) | agenda e CIW |

## Fontes institucionais do conselho (documentos oficiais republicados após verificação)
- Atas das 83ª, 86ª, 87ª, 88ª e 89ª reuniões ordinárias (2026).
- Material preparatório do Workshop do Plano Bienal (13/03/2026), um evento aberto ao ecossistema: Plano Estratégico Bienal 2023-2025, resumo da análise, apresentações.
- Convite da cerimônia de posse 2026-2028.

## Lacunas conhecidas (ver relatório da skill `cmcti-relatorio`)
- Atas das 84ª e 85ª reuniões; Plano de Recomendações final do Programa ELI (lançamento em 10/12/2026); regimento interno; textos integrais das leis. (A ata da 90ª e o PECTI 2026-2028 foram incorporados em 06/12/2026.)
- Alguns anexos dos grupos não puderam ser baixados (mídia indisponível no mensageiro e ausente do cache local). **Pedido formal enviado à secretaria executiva do CMCTI em 05/12/2026** (modelo em [PEDIDO_DE_DOCUMENTOS.md](PEDIDO_DE_DOCUMENTOS.md)). Os documentos serão publicados quando chegarem.

## Achado de LGPD durante o levantamento
Os arquivos oficiais das atas de 2026 traziam **CPF e nome de servidor nos metadados** (campo "Author" de PDF e "creator/lastModifiedBy" de DOCX). Por isso a plataforma limpa e verifica metadados automaticamente antes de publicar qualquer documento. Recomendação à secretaria executiva: limpar os metadados ao exportar documentos oficiais (no Word: Arquivo › Informações › Inspecionar documento).

## Busca ampliada (06/12/2026): Prefeitura, Diário Oficial, Sebrae e imprensa
- **Portal da PMC:** publica só as atas 10ª, 17ª, 28ª, 29ª, 62ª e 64ª, todas já no acervo.
- **Diário Oficial do Município:** publica as convocações das reuniões (ex.: 84ª, em 23/03/2026) e as portarias de nomeação. **Não publica as atas**. Edições integrais entram só como link (contêm dados pessoais de terceiros).
- **Sebrae-SP (Programa ELI):** lançamento em 06/05/2026; 1º Encontro do ELI de Campinas com o lançamento do Plano de Recomendações em 10/12/2026 (CNPEM). O plano em si ainda não foi publicado.
- **Imprensa:** lançamento do Plano Estratégico de CT&I 2026-2028 na SNE (01/06/2026), com 15 projetos estratégicos. Não há PDF público do plano.
- **Regimento interno e texto da Lei nº 14.739/2013:** não localizados em fontes abertas.

## WhatsApp Web (06/12/2026): grupos "Conselheiros CMCTI 2026-2028" e "GT Engajamento e Pertencimento"
Foram listados só os **documentos** dos dois grupos. O WhatsApp Web mostra apenas o histórico a partir de 05/09/2026; o anterior fica só no celular.
- **Publicados:** ata da 90ª reunião (enviada com o nome "ATA - 91ª Reunião CMCTI.docx") e convite oficial da abertura da CIW 2026.
- **Só como fonte de dados:** ofício do Centro Paula Souza (CONECTA CPS 2026), que entrou na agenda. O arquivo traz telefone e foi bloqueado pelo filtro LGPD.
- **Não publicado:** proposta preliminar do Plano de Ação do Programa ELI. A versão final sai em 10/12/2026.
- **Indisponível:** "Apresentação - Projetos Estratégicos PECTI 2026-2028 _ ELI.pdf" (o arquivo não está mais no celular).
- **Fora do escopo:** artigos e jornais de terceiros, documentos da Baita e o guia da Lei do Bem (link público do gov.br).
- **Ainda ausentes:** atas da 84ª e 85ª (não compartilhadas no grupo desde 12/05/2026) e o regimento interno.
- **Atualização (06/12/2026):** consegui carregar o histórico do grupo de conselheiros até 12/05/2026 pelo WhatsApp Web. Publiquei o **PECTI 2026-2028 (documento de lançamento, 01/06/2026)**. Os estudos de 24/05/2026 foram enviados pela própria Baita, não são documentos oficiais do CMCTI e não foram publicados. As atas da 84ª e 85ª não foram compartilhadas no grupo nesse período.

## Projeto Campinas CT&I Experience (Lovable), integrado em 06/12/2026
- Protótipo do GT Engajamento e Pertencimento, publicado em `cmcti.baitaos.com` (TanStack + Lovable Cloud). Experimental e sem endosso oficial.
- **Integrado a esta plataforma:**
  - as cinco frentes do Eixo I, no projeto `campinas-cti-experience` em `data/projetos.json`;
  - 31 eventos reais da agenda pública (ITAL e CIESP, conferidos nas fontes em 04/12/2026), importados pelo iCal público com `skills/cmcti-agenda importar-ics`;
  - a identidade visual: logotipo do CMCTI, paleta azul-tinta e tipografia.
- **Não integrado:** contas, tutor de IA, mentoria, credenciamento e dados de usuários. Esses módulos tratam dados pessoais (inclusive de menores) num backend proprietário e continuam no protótipo, sob o RIPD próprio que ainda está pendente.

## Identidade visual (06/12/2026)
Os elementos vêm da apresentação oficial de lançamento do PECTI 2026-2028 (`PECTI 2026-2028_LANÇAMENTO.pptx`, compartilhada no grupo de conselheiros em 01/06/2026):
- assinatura "Secretaria de Desenvolvimento Econômico, Tecnologia e Inovação · Prefeitura de Campinas";
- logotipo do CMCTI com fundo transparente;
- capa do PECTI e os infográficos dos 6 eixos e dos 15 projetos estratégicos;
- paleta azul-noite (#121424, #24253D, #D6DCE2) e as fontes Manrope e Space Grotesk.

Ficou de fora a foto de banco de imagens da apresentação, que pode ter licença restrita. As marcas seguem as regras de `LICENSE-DADOS.md` (fora da CC BY).

## Protótipo de uso interno (06/12/2026)
Por decisão do conselheiro responsável, a plataforma passou a ser tratada como protótipo de uso interno do CMCTI, com acesso aberto. Saíram as restrições editoriais e ficou só o piso legal da LGPD. Com isso, foram publicados:
- plano de ação preliminar do Programa ELI;
- avaliação detalhada dos projetos do PBCTI 2023-2025;
- ofício do Centro Paula Souza sobre o CONECTA CPS 2026 (o PABX institucional foi liberado como contato de órgão público).

Os projetos estratégicos foram alinhados aos **15 do lançamento do PECTI**:
- os quatro projetos de Integração em Rede viraram componentes da "Plataforma Integrada da Inteligência e Conexão";
- a Rede Neural passou a usar o nome oficial;
- Sandbox Regulatório e Distrito de Inovação ficaram como iniciativas acompanhadas, fora dos 15.

## Protótipo CMCTI-OS (Lovable), analisado em 06/12/2026
Painel PDCA, deliberações e encaminhamentos, propostas, memória institucional e documentação foram reimplementados a partir da análise do código. O conteúdo veio das atas oficiais da 83ª à 90ª reunião, não do protótipo: o banco dele estava inacessível e os dados de exemplo estão vazios. Detalhes em [CMCTI-OS.md](CMCTI-OS.md).

## Levantamento dos projetos nos grupos (06/12/2026)
Os dois grupos institucionais foram revistos pela busca de mensagens, que alcança o histórico local desde março de 2026. Cada informação sobre os projetos foi conferida com a plataforma. O resultado organizado, com o que foi incluído e o que ainda falta, está em [PROJETOS-LEVANTAMENTO.md](PROJETOS-LEVANTAMENTO.md).
