# Privacidade e LGPD

Versão 2026-12-05. Este aviso segue a Lei Geral de Proteção de Dados Pessoais (Lei nº 13.709/2018, a LGPD).

## 1. Natureza pública e aberta da plataforma

Esta é uma plataforma **pública e aberta** do ecossistema de inovação de Campinas, no âmbito do Conselho Municipal de Ciência, Tecnologia e Inovação (CMCTI).

- **Tudo o que é publicado aqui é público.** Pode ser lido, copiado, reutilizado e redistribuído por qualquer pessoa, sob licença aberta: CC BY 4.0 para dados e textos e MIT para o código. Atos oficiais são de domínio público.
- **É proibido enviar** dados pessoais de terceiros, dados pessoais sensíveis, informações proprietárias, segredos de negócio, documentos sigilosos ou de uso interno e qualquer material protegido por direito autoral sem autorização de publicação aberta.
- Os envios passam por **verificação automática** (CPF, RG, telefones, e-mails nominais, dados sensíveis, marcas como "confidencial" ou "uso interno", credenciais) e por **curadoria humana** antes de qualquer publicação.
- Os documentos do acervo têm os **metadados internos limpos** (autor, editor, título interno) e são verificados antes da publicação. Documentos oficiais que contêm dados pessoais de terceiros (por exemplo, edições completas do Diário Oficial com CPF) **não são republicados**: indicamos apenas o link para a fonte oficial.

## 2. Quem trata os dados

- **Controladora (operação atual):** Baita Aceleradora, que desenvolve e opera a plataforma como contribuição pública no âmbito do CMCTI.
- Se a Prefeitura Municipal de Campinas ou o CMCTI decidirem assumir a plataforma, a controladora passa a ser o órgão que assumir a operação. Este aviso será atualizado.
- **Encarregado (DPO):** o canal oficial para falar com o encarregado é o formulário [Seus direitos (LGPD)](/privacidade/titular). A identificação do encarregado é publicada nesta seção assim que for formalmente designado (LGPD, art. 41).

## 3. Quais dados pessoais tratamos

A plataforma foi desenhada para tratar o **mínimo possível** de dados pessoais (art. 6º, III).

| Situação | Dados | Finalidade | Base legal | Retenção |
|---|---|---|---|---|
| Visita às páginas | nenhum dado pessoal guardado (sem cookies, sem rastreadores, sem IP nos registros de acesso da aplicação) | — | — | — |
| Contribuição (evento, instituição, documento, correção) | e-mail e nome, **opcionais** | retorno sobre a contribuição | consentimento (art. 7º, I) | 90 dias |
| Chamado de suporte | e-mail (obrigatório) e nome (opcional) | responder ao chamado | consentimento e execução de procedimento a pedido do titular (art. 7º, I e V) | 180 dias |
| Pedido de titular (LGPD) | e-mail (obrigatório) e nome (opcional) | atender ao pedido e provar o atendimento | cumprimento de obrigação legal (art. 7º, II) | 5 anos |
| Curadores | apelido e papel (sem e-mail ou documento) | controle de acesso e trilha de auditoria | legítimo interesse e segurança (art. 7º, IX; art. 46) | enquanto durar a função |

O conteúdo publicado (eventos, instituições, atas, projetos) é **institucional**. Pessoas aparecem só pelo cargo ou papel institucional, ou quando constam de ato oficial já público (por exemplo, os signatários de uma ata).

## 4. Como protegemos

- **Separação estrutural:** os dados de contato ficam em uma tabela própria, nunca exportada pela API nem pelos dados abertos.
- **Criptografia em repouso:** os contatos são cifrados com AES-256-GCM. A busca por titular usa HMAC, sem decifrar.
- **Eliminação automática:** os contatos são apagados ao fim do prazo de retenção, com verificação a cada 6 horas.
- **Acesso mínimo:** só curadores autenticados veem contatos, e cada acesso fica registrado na **trilha de auditoria encadeada por SHA-256**, verificável em [Transparência](/transparencia).
- **Navegador:** sem cookies para visitantes, sem recursos de terceiros (fontes, scripts, análises) e com cabeçalhos de segurança rígidos (CSP, HSTS no proxy, sem referrer).
- **Infraestrutura:** contêiner isolado, sem privilégios, com sistema de arquivos somente leitura e rede própria, segregado de outros sistemas.

## 5. Compartilhamento

Não vendemos, alugamos nem compartilhamos dados pessoais. Os dados de contato **não** são enviados a terceiros. Não há transferência internacional de dados pessoais pela aplicação.

## 6. Seus direitos

Você pode pedir confirmação, acesso, correção, anonimização, bloqueio ou eliminação, portabilidade, informação sobre compartilhamento, revogação do consentimento e oposição (art. 18). Use [Seus direitos (LGPD)](/privacidade/titular). Respondemos em até **15 dias** (art. 19, II) e você recebe um protocolo para acompanhar. Você também pode peticionar à Autoridade Nacional de Proteção de Dados (ANPD).

## 7. Incidentes

Incidentes de segurança com risco ou dano relevante são comunicados à ANPD e aos titulares afetados, conforme o art. 48 da LGPD e a regulamentação da ANPD. Para relatar um incidente, abra um chamado na categoria "Incidente" em [Suporte](/suporte).

## 8. Documentação de conformidade

O repositório público traz o Relatório de Impacto (RIPD), o Registro das Operações de Tratamento (art. 37), a política de retenção e o plano de resposta a incidentes, na pasta `docs/lgpd/`.
