# Política de segurança

## Reportar vulnerabilidade
Use o recurso **"Report a vulnerability"** (GitHub Security Advisories) deste repositório. **Não** abra issue pública.
Para dado pessoal exposto na plataforma, use também `/suporte` (categoria "Incidente"): a remoção é prioritária.

Resposta inicial em até 3 dias úteis. Correções críticas em até 7 dias.

## Escopo
Código deste repositório e a instância operada pela Baita Aceleradora. Testes não devem degradar o serviço, acessar dados de terceiros nem fazer engenharia social.

## Como a plataforma se defende e como testar
Veja [docs/SEGURANCA.md](docs/SEGURANCA.md): modelo de ameaças, defesas por camada (nginx, contêiner, servidor, aplicação, dados e CI), resultado das rodadas de teste e limites conhecidos.
Para testar uma instância que você opera: `node scripts/sondar-seguranca.js https://SEU-DOMINIO` (modo seguro, não cria registros). O canal de contato também está em `/.well-known/security.txt`.
