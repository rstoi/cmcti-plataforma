# Segurança da plataforma CMCTI

Este documento descreve o modelo de ameaças, as defesas em cada camada, como testar e os limites que ainda existem. Ele vale para a instância operada pela Baita Aceleradora e para qualquer instalação futura (por exemplo, na infraestrutura da Prefeitura).

## O que proteger
| Ativo | Por que importa |
|---|---|
| **Contatos de quem envia contribuições, chamados e pedidos LGPD** | Único dado pessoal da plataforma. Fica cifrado (AES-256-GCM) e é eliminado no prazo de retenção |
| **Integridade do conteúdo publicado** (atas, deliberações, documentos) | É registro público do conselho; uma adulteração seria falsificação |
| **Área de curadoria** | Quem entra nela aprova o que vira público |
| **Disponibilidade** | O site é a vitrine e o canal de participação do conselho |
| **Trilha de auditoria** | É a prova do que cada curador fez |

## Ameaças consideradas
1. **Negação de serviço (DDoS):**
   - inundação de requisições;
   - conexões lentas (slowloris);
   - corpos e cabeçalhos gigantes;
   - páginas caras repetidas em massa;
   - envios em massa para lotar o banco ou soterrar a curadoria.
2. **Invasão da curadoria:**
   - força bruta de token;
   - cookie forjado ou adulterado;
   - roubo de cookie (com reaproveitamento depois de sair);
   - fixação de sessão.
3. **Falsificação:**
   - CSRF (um site de terceiro dispara ações em nome do curador);
   - adulteração da trilha de auditoria por quem obtém o banco;
   - adulteração dos documentos do acervo.
4. **Injeção:**
   - XSS refletido e armazenado;
   - SQL;
   - travessia de diretório;
   - injeção de cabeçalho;
   - confusão de tipos e poluição de protótipo no JSON;
   - ReDoS no filtro de dados pessoais.
5. **Parser HTTP:**
   - URL malformada;
   - *request smuggling* (Content-Length e Transfer-Encoding juntos);
   - métodos inesperados.
6. **Cadeia de suprimentos:** dependências, imagens e actions do CI.
7. **Vazamento de informação:** pilhas de erro, versões, arquivos de configuração (`.env`, `.git`).

## Defesas por camada
### Borda (nginx, `deploy/nginx/cmcti.conf` e `cmcti-proxy.inc`)
- **TLS:** só 1.2 e 1.3, cifras modernas, sem *session tickets*. HSTS de 2 anos. A porta 80 só redireciona.
- **Limites por IP** (as chaves ficam só na memória):
  - páginas: 20 req/s com rajada de 80 (folga para redes compartilhadas, como o NAT da Prefeitura);
  - busca, `/perguntar` e API (consultam o banco a cada pedido): 3 req/s com rajada de 15, além do limite das páginas;
  - arquivos estáticos: zona própria, 50 req/s com rajada de 300;
  - envios: 6 por minuto;
  - login: 4 por minuto.
  - Envios e login só contam `POST`.
- **Conexões:**
  - 60 por IP e 600 no total;
  - tempos curtos para cabeçalho e corpo (10 s), envio (15 s) e keep-alive (15 s);
  - conexões vencidas são resetadas.
- **Tamanhos e métodos:**
  - corpo de até 128 KB;
  - cabeçalhos de até 16 KB;
  - só `GET`, `HEAD` e `POST`.
- **HTTP/2:** até 64 streams simultâneos por conexão e 200 requisições por conexão; com os limites por IP, isso mitiga o *Rapid Reset* (CVE-2023-44487), que o nginx 1.18 do Ubuntu não corrige no código.
- **Arquivos ocultos:** `.env`, `.git` e afins nunca são servidos.
- **IP real:** `X-Real-IP` e `X-Forwarded-For` são sempre sobrescritos pelo nginx. O cliente não consegue forjar o próprio IP.
- **Registros de acesso:** sem IP (minimização, LGPD).

### Contêiner e host (`deploy/compose.yml`, `Dockerfile`)
- **Isolamento do contêiner:**
  - sistema de arquivos somente leitura;
  - usuário sem privilégio (10001);
  - todas as *capabilities* removidas;
  - `no-new-privileges`.
- **Recursos limitados:** 256 MB de memória, 0,5 CPU, 100 processos, 4096 arquivos abertos.
- **Rede:** porta presa a `127.0.0.1`, rede Docker própria, sem `docker.sock`.
- **Imagem:**
  - Node.js sem dependências de terceiros;
  - pacotes do Alpine atualizados no build;
  - npm e yarn removidos da imagem final.
- **Host (Baita VM):**
  - firewall do GCP abre só 80 e 443 ao público;
  - SSH só pelo IAP do Google, só com chave (sem senha);
  - fail2ban ativo;
  - atualizações automáticas de segurança.

### Servidor Node (`src/server.js`)
- **Nenhuma requisição derruba o processo:** toda falha é capturada e vira 400 ou 500. Uma exceção realmente inesperada encerra o processo e o Docker o reinicia limpo.
- **Contra conexões lentas:** cabeçalhos em até 10 s, requisição em até 20 s, verificação a cada 2 s, keep-alive de 5 s.
- **Limites de cabeçalho e conexão:** cabeçalhos até 16 KB e no máximo 60; `Host` obrigatório; até 400 conexões.

### Aplicação (`src/app.js`, `src/lib/web.js`)
- **Entrada:**
  - só alvos na forma `/caminho` (URL absoluta, `*` e `//` recebem 400);
  - corpo de até 64 KB;
  - todo corpo vira um objeto **sem protótipo** contendo só campos de texto: arrays, objetos, `null` e `__proto__` são descartados.
- **CSRF e origem:**
  - `Sec-Fetch-Site` (preenchido pelo navegador, impossível de forjar por uma página) só aceita `same-origin`;
  - sem ele, vale a comparação de `Origin`;
  - a curadoria exige ainda um token CSRF por sessão, e o cookie usa `SameSite=Strict`.
  - Atenção: com `Referrer-Policy: no-referrer`, o Chrome envia `Origin: null` até nos formulários da própria origem. Por isso `null` sozinho não é motivo de recusa.
- **Sessão da curadoria:**
  - cookie assinado com HMAC-SHA256, `HttpOnly`, `SameSite=Strict`;
  - com HTTPS, também `Secure` e o prefixo `__Host-`, que impede outro subdomínio de plantar ou sobrescrever a sessão;
  - formato validado antes de verificar a assinatura;
  - cookie duplicado é ignorado;
  - "Sair" **revoga** a sessão no servidor: um cookie copiado deixa de valer.
- **Login:**
  - token comparado em tempo constante com todos os curadores (o tempo de resposta não revela se o apelido existe);
  - 8 tentativas a cada 15 minutos por IP;
  - toda falha vai para a auditoria.
- **Limites contra abuso:**
  - 300 páginas por minuto por IP (arquivos estáticos não contam);
  - 10 envios a cada 10 minutos por IP;
  - teto global de envios por hora (`CMCTI_ENVIOS_HORA`, padrão 300);
  - teto de cada fila de curadoria (`CMCTI_FILA_MAX`, padrão 2000).
  - IPv6 é agrupado por /64.
  - Inundar o limitador com muitos IPs não libera quem já estava bloqueado (descarte gradual, nunca zera tudo).
- **Microcache:** páginas públicas vistas sem sessão ficam 30 s em memória (até 400 páginas e 32 MB).
  - Uma página cara custa cerca de 10 ms de CPU; servida do cache, quase nada.
  - Ficam fora do cache: curadoria, consulta de protocolo, transparência e quem tem sessão.
  - Só ações de curadoria esvaziam o cache; envios anônimos não, para que ninguém consiga esvaziá-lo de propósito.
- **Saída:**
  - todo texto é escapado pelo `h`;
  - links publicados só com `http(s)`;
  - o markdown só gera links `http(s)`, relativos ou `mailto`.
- **Cabeçalhos:**
  - CSP restrita (`script-src 'self'`, sem `inline`, `frame-ancestors 'none'`, `form-action 'self'`, `base-uri 'none'`, `object-src 'none'`);
  - `nosniff`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, COOP/CORP, `Origin-Agent-Cluster`;
  - `Cache-Control: no-store` em tudo que tenha sessão.
- **Protocolos:** 40 bits aleatórios, o que torna inviável enumerar os protocolos dos outros.
- **Divulgação de vulnerabilidades:** `/.well-known/security.txt` (RFC 9116) aponta para o canal privado do GitHub.

### Dados (`src/lib/repositorio.js`, `src/lib/db.js`)
- **Contatos:** cifrados com AES-256-GCM e localizáveis só por HMAC do e-mail.
- **Trilha de auditoria:** encadeada por SHA-256 e, a partir da versão 1.4, **selada com HMAC** do segredo do servidor.
  - Quem obtém só o banco não consegue reescrever a trilha e recalcular a cadeia sem ser detectado.
  - O marco da selagem é gravado uma vez, também com HMAC; apagá-lo é detectado.
  - O resultado aparece em `/transparencia` e no painel da curadoria.
- **Acervo:** documentos com hash SHA-256 no catálogo. O servidor só entrega arquivos catalogados como publicados.

### Código e CI (`.github/`)
- **Actions:** fixadas por SHA de commit (não por etiqueta mutável). O checkout roda sem credenciais persistidas e com permissão só de leitura.
- **CodeQL:** consultas `security-extended` em todo push e semanalmente.
- **Dependabot:** atualiza as actions e a imagem base.
- **Verificação de segredos:** `npm run verificar` em todo push.

## Como testar
- **Testes automatizados:** `npm test` inclui `test/seguranca.test.js` (forja de sessão, CSRF, revogação, parser, limites, filas, cache e auditoria selada).
- **Sonda de ataque:** `scripts/sondar-seguranca.js`.
  - `node scripts/sondar-seguranca.js https://SEU-DOMINIO` (modo seguro).
    - Pode rodar contra produção: não cria registros e usa rajadas curtas.
    - Cobre: parser, CSRF, tipos, XSS, SQL, travessia, sessões forjadas, força bruta, cabeçalhos, TLS e redirecionamento, rajada e slowloris.
  - `node scripts/sondar-seguranca.js http://127.0.0.1:8700 --completo TOKEN APELIDO` (só em instância local ou de teste).
    - Acrescenta: ReDoS, 400 requisições, 200 conexões lentas, 300 corpos grandes, login real, adulteração de sessão e revogação.
- **Rotina:** rodar a sonda depois de cada implantação e sempre que mudar o nginx ou o servidor.

## Resultado das rodadas de teste (06/12/2026, versão 1.4.0)
| Rodada | Achados | Correção |
|---|---|---|
| 1 | **Crítico:** uma única requisição com URL malformada (`GET http://[::1`) derrubava o processo | Alvo validado dentro do `try`; o servidor captura toda falha |
| 2 | JSON com `null` ou objetos nos campos gerava erro 500; o cookie continuava valendo depois de sair; `Origin` malformado gerava 500 | Corpo normalizado sem protótipo; revogação de sessão; Origin tratado com segurança |
| 3 | Conexões lentas: a verificação do Node ocorria só a cada 30 s | `connectionsCheckingInterval` de 2 s; o nginx também corta em 10 s |
| 4 | Limitador zerava tudo ao passar de 50 mil chaves (bastava inundar com IPs para liberar a força bruta); IPv6 permitia trocar de IP à vontade | Descarte gradual; agrupamento por /64 |
| 5 | Páginas caras (~10 ms) permitiam esgotar a CPU com poucos IPs; nada limitava o total de envios de uma rede de robôs | Microcache; teto global de envios e das filas |
| 6 | **Regressão encontrada pelo teste no navegador:** recusar `Origin: null` quebrava todos os formulários no Chrome (efeito do `no-referrer`) | Decisão por `Sec-Fetch-Site`, com teste que reproduz o envio do Chrome |
| 7 (produção) | Rastreador a 17 req/s recebia 429 do nginx no meio da varredura (folga pequena para redes compartilhadas); nginx 1.18 sem correção do HTTP/2 Rapid Reset | Páginas a 20 req/s (rajada 80), estáticos em zona própria; `http2_max_concurrent_streams 64` |
| 8 (produção) | Nenhum | Sonda em modo seguro 66/66 duas vezes seguidas; navegação completa 710/710 |

Ao fim: 82 de 82 ataques da bateria local recusados sem erro, 69 de 69 na sonda em modo completo, 13 testes de segurança automatizados e a navegação completa no navegador com 749 de 749 verificações. A verificação da auditoria, chamada por `/saude` e `/transparencia`, passou a ser memorizada enquanto o banco não muda, para não servir de amplificador de CPU.

## Limites conhecidos (fora do alcance da aplicação)
- **DDoS volumétrico** (gigabits de tráfego) só é contido por um serviço de borda (Cloud Armor, Cloudflare ou equivalente) na frente da VM. A configuração atual resiste a abuso na camada de aplicação, mas não a saturação do link.
- **Ancoragem externa da auditoria:** quem tiver o banco **e** o segredo do servidor consegue reescrever a trilha. Para evidência independente, publique periodicamente o hash do último registro (por exemplo, num commit do repositório).
- **Outros serviços da mesma VM:** e-mail, ferramentas internas e o painel de terminal são de outros sistemas da Baita. A plataforma é isolada deles (usuário, rede, volume e porta próprios), mas a segurança do host depende de todos. A migração para o ambiente da Prefeitura (ver `OPERACAO_E_MIGRACAO.md`) elimina esse compartilhamento.
- **Segundo fator na curadoria:** os tokens são longos e aleatórios. Se a curadoria crescer, vale um segundo fator ou restringir `/admin` por rede.
