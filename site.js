(function () {
  document.getElementById('year').textContent = new Date().getFullYear();
  window.EnigmaticaI18n.apply();

  /* clicar várias vezes não seleciona texto; arrastar continua selecionando */
  document.addEventListener('mousedown', function (e) {
    if (e.detail > 1 && !e.target.closest('input, textarea, [contenteditable]')) e.preventDefault();
  });

  var head = document.querySelector('[data-head]');
  var tick = function () { head.classList.toggle('is-scrolled', scrollY > 10); };
  tick();
  addEventListener('scroll', tick, { passive: true });

  /* trailer: mostra a capa real e só carrega o player ao clicar */
  document.querySelectorAll('[data-video]').forEach(function (box) {
    var btn = box.querySelector('.poster');
    btn.addEventListener('click', function () {
      var f = document.createElement('iframe');
      f.src = 'https://www.youtube-nocookie.com/embed/' + box.getAttribute('data-video') + '?autoplay=1&rel=0';
      f.dataset.i18nAttr = 'title:trailer.frame';
      f.title = window.EnigmaticaI18n.t('trailer.frame');
      f.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
      f.referrerPolicy = 'strict-origin-when-cross-origin';
      f.allowFullscreen = true;
      btn.replaceWith(f);
    });
  });
})();

(function(){
 const row=document.querySelector('.games-carousel .games');if(!row)return;
 const previous=document.querySelector('[data-games-move="-1"]'),next=document.querySelector('[data-games-move="1"]'),cards=[...row.children];
 function update(){const canBack=row.scrollLeft>2,canNext=row.scrollLeft<row.scrollWidth-row.clientWidth-2;previous.hidden=!canBack;next.hidden=!canNext;const viewport=row.getBoundingClientRect();cards.forEach(card=>{const rect=card.getBoundingClientRect(),outside=rect.right<=viewport.left+1||rect.left>=viewport.right-1;card.inert=outside;card.setAttribute('aria-hidden',String(outside))});if(document.activeElement===next&&!canNext&&canBack)previous.focus({preventScroll:true});else if(document.activeElement===previous&&!canBack&&canNext)next.focus({preventScroll:true})}
 for(const button of [previous,next])button.addEventListener('click',()=>{const step=cards[0].getBoundingClientRect().width+parseFloat(getComputedStyle(row).columnGap),max=row.scrollWidth-row.clientWidth,target=Math.max(0,Math.min(max,row.scrollLeft+Number(button.dataset.gamesMove)*step));row.scrollTo({left:target,behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth'})});
 row.addEventListener('scroll',update,{passive:true});new ResizeObserver(update).observe(row);requestAnimationFrame(update);
})();
