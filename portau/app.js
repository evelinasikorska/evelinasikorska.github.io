(() => {
  'use strict';
  const R=['A','2','3','4','5','6','7','8','9','10','J','Q','K'],J=13,UNK=-1,NONE=-2;
  const $=id=>document.getElementById(id), label=c=>c===J?'🃏':c===UNK?'?':c===NONE?'—':R[c];
  let board=Array(13).fill(0),mine=[],opp=[],version=0;
  function points(b,i){if(b[i])return null;let l=i-1,r=i+1;while(l>=0&&!b[l])l--;while(r<13&&!b[r])r++;return l<0||r===13?2:i-l===r-i?7:4;}
  function actions(b,h){let a=[],seen=new Set();for(let k=0;k<h.length;k++){let c=h[k];if(c<0||seen.has(c))continue;seen.add(c);if(c===J){for(let i=0;i<13;i++)if(!b[i])a.push({type:'play',card:c,i,k,p:points(b,i)});}else if(!b[c])a.push({type:'play',card:c,i:c,k,p:points(b,c)});else if(b[c]===2)a.push({type:'capture',card:c,i:c,k,p:0});}return a;}
  function placed(b,a){let out=b.slice();out[a.i]=a.type==='capture'||a.card!==J?1:2;return out;}
  function maxReply(b,h){let best=0;for(let c of h){if(c===J){for(let i=0;i<13;i++)if(!b[i])best=Math.max(best,points(b,i));}else if(c>=0&&!b[c])best=Math.max(best,points(b,c));}return best;}
  function utility(b,h,other,a){let nb=placed(b,a);if(nb.every(Boolean))return a.p+0.01;let reply=maxReply(nb,other);let v=a.p-0.75*reply;if(a.type==='capture')v+=2.8;if(a.card===J){v-=0.9;if(other.includes(a.i))v-=1.8;}let remain=h.filter((_,i)=>i!==a.k);if(a.type==='capture')remain.push(J);v+=0.12*maxReply(nb,remain);return v;}
  function policy(b,h,other){let list=actions(b,h),best=null,val=-Infinity;for(let a of list){let v=utility(b,h,other,a);if(v>val){val=v;best=a;}}return best;}
  function rng(seed){return()=>{seed=(seed+0x6D2B79F5)|0;let t=Math.imul(seed^seed>>>15,1|seed);t^=t+Math.imul(t^t>>>7,61|t);return ((t^t>>>14)>>>0)/4294967296;};}
  function draw(rand,p){return rand()<p?J:Math.floor(rand()*13);}
  function fill(h,rand,p){return h.filter(c=>c!==NONE).map(c=>c===UNK?draw(rand,p):c);}
  function apply(s,t,a,rand,cfg){let h=s.h[t];if(a.type==='capture'){s.b[a.i]=1;h[a.k]=J;}else if(a.type==='play'){s.b[a.i]=a.card===J?2:1;s.score[t]+=a.p;h.splice(a.k,1);if(cfg.refill&&!s.b.every(Boolean))h.push(draw(rand,cfg.jp));}else if(a.type==='pass'){s.h[t]=Array.from({length:4},()=>draw(rand,cfg.jp));}}
  function trial(b,m,o,scores,root,cfg,seed){let rand=rng(seed),s={b:b.slice(),h:[fill(m,rand,cfg.jp),fill(o,rand,cfg.jp)],score:scores.slice()};if(root.type==='trade'){s.score[0]--;s.h[0][root.k]=draw(rand,cfg.jp);let next=policy(s.b,s.h[0],s.h[1]);apply(s,0,next||{type:'pass'},rand,cfg);}else apply(s,0,root,rand,cfg);for(let n=0;!s.b.every(Boolean)&&n<100;n++){let t=(n+1)%2,a=policy(s.b,s.h[t],s.h[1-t]);apply(s,t,a||{type:'pass'},rand,cfg);}return s.b.every(Boolean)?s.score[0]-s.score[1]:null;}
  function roots(b,h,score,trades){if(b.every(Boolean))return [];let a=actions(b,h);if(!a.length)a.push({type:'pass',p:0});if(score>=1&&trades>0){let seen=new Set();for(let k=0;k<h.length;k++){let c=h[k];if(c<0||seen.has(c))continue;seen.add(c);a.push({type:'trade',card:c,k,p:-1});}}return a;}

  let language = document.documentElement.lang;

  const t = (key, args) => SiteI18n.translate(language, key, args);
  let result = { message: 'ready' };

  function actionName(action) {
    const rank = R[action.i];
    if (action.type === 'trade') return t('trade', { card: label(action.card) });
    if (action.type === 'pass') return t('tradeHand');
    if (action.type === 'capture') return t('capture', { rank });
    return label(action.card) + ' → ' + rank;
  }

  function renderResult() {
    const output = $('result');
    $('board').querySelector('.best')?.classList.remove('best');
    if (result.message) {
      const message = document.createElement('p');
      message.className = result.message === 'finished' ? 'rec' : 'note';
      message.textContent = t(result.message, result.args);
      output.replaceChildren(message);
      return;
    }

    const { moves, samples } = result;
    const top = moves[0];
    if (top.i !== undefined) $('board').children[top.i].classList.add('best');
    const { locale } = SiteI18n.getLanguage(language);
    const pct = new Intl.NumberFormat(locale, {
      style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1,
    }).format;
    const margin = new Intl.NumberFormat(locale, {
      signDisplay: 'always', minimumFractionDigits: 1, maximumFractionDigits: 1,
    }).format;
    const headers = ['move', 'now', 'reply', 'win', 'tie', 'margin']
      .map((key) => '<th scope="col">' + t(key) + '</th>').join('');
    const rows = moves.map((move, index) => {
      const cells = [
        actionName(move), (move.p >= 0 ? '+' : '') + move.p, move.reply ?? '—',
        move.done ? pct(move.win) : '—', move.done ? pct(move.tie) : '—',
        move.done ? margin(move.diff) : '—',
      ];
      return '<tr class="' + (index === 0 ? 'top' : '') + (move.type === 'trade' ? ' trade' : '') + '">' +
        cells.map((cell) => '<td>' + cell + '</td>').join('') + '</tr>';
    }).join('');
    output.innerHTML = '<hr><div class="tag">' + t('recommendation') + '</div><div class="rec">' +
      actionName(top) + '</div><p>' + t('summary', { win: '<b>' + pct(top.win) + '</b>',
        tie: pct(top.tie), diff: '<b>' + margin(top.diff) + '</b>' }) +
      '</p><div class="tablewrap" role="region" aria-label="' + t('comparison') + '" tabindex="0">' +
      '<table><thead><tr>' + headers + '</tr></thead><tbody>' + rows + '</tbody></table></div>' +
      '<p class="note">' + t('resultNote', { total: samples, done: top.done }) + '</p>';
  }

  function showStatus(message, args) {
    result = { message, args };
    renderResult();
  }

  function renderPosition() {
    const field = $('board');
    field.replaceChildren();
    board.forEach((value, i) => {
      const slot = document.createElement('button');
      const caption = document.createElement('small');
      const score = points(board, i);
      const rank = R[i];
      slot.type = 'button';
      slot.className = 'slot ' + (value === 1 ? 'filled' : value === 2 ? 'joker' : score === 7 ? 'seven' : score === 4 ? 'four' : '');
      const state = value === 1 ? 'occupiedLabel' : value === 2 ? 'jokerLabel' : 'pointsLabel';
      slot.setAttribute('aria-label', t(state, { rank, points: score }));
      caption.textContent = value === 1 ? t('occupied') : value === 2 ? rank : '+' + score;
      slot.append(value === 2 ? label(J) : rank, caption);
      slot.onclick = () => {
        board[i] = (board[i] + 1) % 3;
        render();
        field.children[i].focus({ preventScroll: true });
      };
      field.append(slot);
    });
    for (const [id, hand, unknown] of [['opp', opp, true], ['mine', mine, false]]) {
      const host = $(id);
      host.replaceChildren();
      hand.forEach((card, index) => {
        const select = document.createElement('select');
        const ranks = [NONE, ...R.map((_, rank) => rank), J];
        if (unknown) ranks.unshift(UNK);
        select.setAttribute('aria-label', t(unknown ? 'opponentCard' : 'yourCard', { n: index + 1 }));
        for (const rank of ranks) select.append(new Option(label(rank), rank));
        select.value = card;
        if (card >= 0) select.className = card === J || board[card] !== 1 ? 'live' : 'dead';
        select.onchange = () => {
          hand[index] = Number(select.value);
          render();
          host.children[index].focus({ preventScroll: true });
        };
        host.append(select);
      });
    }
  }

  function render() {
    version++;
    $('solve').disabled = false;
    renderPosition();
    showStatus('ready');
  }

  function applyLanguage() {
    document.querySelector('meta[name=description]').content = SiteI18n.getLanguage(language).metadata.description;
    for (const el of document.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
    for (const el of document.querySelectorAll('[data-i18n-label]')) {
      el.setAttribute('aria-label', t(el.dataset.i18nLabel));
    }
    renderPosition();
    renderResult();
  }

  function setup(example) {
    board = Array(13).fill(0);
    if (example) board[3] = board[4] = 1;
    mine = example ? [1, J, 7, 8] : Array(4).fill(NONE);
    opp = example ? [10, 4, 5, 3] : Array(4).fill(UNK);
    $('myScore').value = 0;
    $('oppScore').value = example ? 2 : 0;
    $('trades').value = 4;
    render();
  }

  function calculate() {
    const request = ++version;
    const position = board.slice();
    const mineCards = mine.filter((card) => card !== NONE);
    const oppCards = opp.slice();
    const score = ['myScore', 'oppScore'].map((id) => Math.max(0, Number($(id).value) || 0));
    const config = {
      jp: Math.max(0, Math.min(1, Number($('jokerPct').value) / 100 || 0)),
      refill: $('refill').value === 'yes',
    };
    const samples = Number($('samples').value);
    const metric = $('objective').value === 'diff' ? 'diff' : 'win';
    if (position.every(Boolean)) {
      showStatus('finished', { you: score[0], opponent: score[1] });
      return;
    }
    if (!position.some(Boolean) || !mineCards.length) {
      showStatus('missing');
      return;
    }

    const choices = roots(position, mineCards, score[0], Number($('trades').value));
    const moves = [];
    $('solve').disabled = true;
    showStatus('running');

    function evaluateNextMove() {
      if (request !== version) return;
      const action = choices[moves.length];
      let sum = 0, win = 0, tie = 0, done = 0;
      for (let sample = 0; sample < samples; sample++) {
        const diff = trial(position, mineCards, oppCards, score, action, config, ((sample + 1) * 2654435761) >>> 0);
        if (diff === null) continue;
        done++;
        sum += diff;
        if (diff > 0) win++;
        if (diff === 0) tie++;
      }
      moves.push({
        ...action, done, win: done ? win / done : 0, tie: done ? tie / done : 0,
        diff: done ? sum / done : -Infinity,
        reply: action.i === undefined ? null : maxReply(placed(position, action), oppCards),
      });
      if (moves.length < choices.length) {
        setTimeout(evaluateNextMove, 0);
        return;
      }

      moves.sort((a, b) => (b.done > 0) - (a.done > 0) || b[metric] - a[metric] || b.diff - a.diff || b.p - a.p);
      $('solve').disabled = false;
      if (!moves[0].done) {
        showStatus('unfinished');
        return;
      }
      result = { moves, samples };
      renderResult();
    }

    setTimeout(evaluateNextMove, 0);
  }

  document.addEventListener('site-language-change', ({ detail }) => {
    language = detail;
    applyLanguage();
  });
  $('example').onclick = () => setup(true);
  $('clear').onclick = () => setup(false);
  $('unknown').onclick = () => {
    opp = Array(4).fill(UNK);
    render();
  };
  $('solve').onclick = calculate;
  for (const id of ['myScore', 'oppScore', 'trades', 'samples', 'objective', 'refill', 'jokerPct']) {
    $(id).onchange = render;
  }
  setup(true);
  applyLanguage();
})();
