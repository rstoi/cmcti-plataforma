/* Menu recolhível no celular. Sem dependências; sem JS o menu continua visível. */
document.documentElement.classList.add('js');
document.addEventListener('DOMContentLoaded', () => {
  const botao = document.querySelector('.abre-menu');
  const menu = document.getElementById('menu-principal');
  if (!botao || !menu) return;
  botao.addEventListener('click', () => {
    const aberto = menu.classList.toggle('aberto');
    botao.setAttribute('aria-expanded', String(aberto));
  });
});
