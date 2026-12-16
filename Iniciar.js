(function () {
  'use strict';

  // Evita abrir dois painéis se clicar no favorito mais de uma vez
  if (window.__meuContadorGenesysAtivo) {
    const existente = document.getElementById('gc-hud-root');
    if (existente) existente.style.display = existente.style.display === 'none' ? 'block' : 'block';
    return;
  }
  window.__meuContadorGenesysAtivo = true;

  // =========================================================================
  // ⚙️ CONFIGURAÇÕES FÁCEIS DE PERSONALIZAR NO GITHUB
  // =========================================================================
  const CONFIG = {
    metaPadrao: 45,            // Meta diária padrão
    tempoMinimoSegundos: 70,   // 70 segundos = 01:10 para validar o atendimento
    corPrimaria: '#6366f1',    // Indigo / Roxo moderno
    corSucesso: '#10b981',     // Verde esmeralda quando passa de 01:10
    corAlerta: '#f59e0b',      // Amarelo enquanto está contando (< 01:10)
    corFundo: 'rgba(15, 23, 42, 0.88)', // Fundo escuro translúcido
    seletoresGenesys: [
      '.interaction-card',
      '.roster-item',
      '[data-interaction-id]',
      '[class*="interaction-list"] > div',
      '[class*="conversation-item"]',
      '[class*="rosterItem"]'
    ]
  };

  const STORAGE_KEY = 'gc_contador_dados_v1';
  const SELECTOR_KEY = 'gc_seletor_custom_v1';

  // =========================================================================
  // 💾 GERENCIAMENTO DE DADOS (SALVA NO NAVEGADOR E ZERA A CADA NOVO DIA)
  // =========================================================================
  function hojeISO() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function carregarEstado() {
    try {
      const salvo = JSON.parse(localStorage.getItem(STORAGE_KEY));
      if (salvo && salvo.data === hojeISO()) return salvo;
    } catch (e) {}
    return {
      data: hojeISO(),
      total: 0,
      chat: 0,
      voz: 0,
      meta: CONFIG.metaPadrao
    };
  }

  function salvarEstado() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(estado));
    atualizarHUD();
  }

  let estado = carregarEstado();
  let seletorCustom = localStorage.getItem(SELECTOR_KEY) || '';
  const interacoesAtivas = new Map(); // Guarda os cards abertos no momento
  let contadorOrdem = 1;

  // =========================================================================
  // 🎨 ESTILOS VISUAIS (CSS INJETADO)
  // =========================================================================
  const style = document.createElement('style');
  style.id = 'gc-hud-styles';
  style.textContent = `
    #gc-hud-root {
      position: fixed;
      bottom: 18px;
      left: 18px;
      z-index: 999999;
      width: 250px;
      background: ${CONFIG.corFundo};
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
      border: 1px solid rgba(255, 255, 255, 0.12);
      border-radius: 16px;
      padding: 12px 14px;
      color: #f8fafc;
      font-family: 'Segoe UI', system-ui, -apple-system, sans-serif;
      box-shadow: 0 12px 30px rgba(0, 0, 0, 0.45);
      user-select: none;
      transition: transform 0.2s ease, box-shadow 0.2s ease;
    }
    #gc-hud-root.gc-pulse {
      transform: scale(1.04);
      box-shadow: 0 0 24px ${CONFIG.corSucesso};
    }
    .gc-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      cursor: grab;
      padding-bottom: 8px;
      border-bottom: 1px solid rgba(255, 255, 255, 0.08);
      margin-bottom: 10px;
    }
    .gc-clock-wrap {
      display: flex;
      align-items: center;
      gap: 7px;
      font-size: 12px;
      font-weight: 600;
      letter-spacing: 0.5px;
      color: #cbd5e1;
    }
    .gc-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: ${CONFIG.corSucesso};
      box-shadow: 0 0 8px ${CONFIG.corSucesso};
    }
    .gc-actions-top {
      display: flex;
      gap: 4px;
    }
    .gc-icon-btn {
      background: rgba(255, 255, 255, 0.07);
      border: none;
      color: #cbd5e1;
      border-radius: 6px;
      width: 24px;
      height: 24px;
      font-size: 12px;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      transition: background 0.15s, color 0.15s;
    }
    .gc-icon-btn:hover {
      background: rgba(255, 255, 255, 0.18);
      color: #fff;
    }
    .gc-main-row {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      margin-bottom: 8px;
    }
    .gc-score {
      font-size: 26px;
      font-weight: 800;
      line-height: 1;
      color: #ffffff;
    }
    .gc-score span {
      font-size: 14px;
      font-weight: 500;
      color: #94a3b8;
      cursor: pointer;
    }
    .gc-manual-btns {
      display: flex;
      gap: 5px;
    }
    .gc-btn-step {
      background: rgba(99, 102, 241, 0.2);
      border: 1px solid rgba(99, 102, 241, 0.45);
      color: #e0e7ff;
      border-radius: 8px;
      padding: 3px 9px;
      font-size: 13px;
      font-weight: 700;
      cursor: pointer;
      transition: all 0.15s;
    }
    .gc-btn-step:hover {
      background: ${CONFIG.corPrimaria};
      color: #fff;
    }
    .gc-progress-bg {
      width: 100%;
      height: 7px;
      background: rgba(255, 255, 255, 0.09);
      border-radius: 99px;
      overflow: hidden;
      margin-bottom: 10px;
    }
    .gc-progress-fill {
      height: 100%;
      width: 0%;
      background: linear-gradient(90deg, ${CONFIG.corPrimaria}, ${CONFIG.corSucesso});
      border-radius: 99px;
      transition: width 0.35s ease;
    }
    .gc-split-row {
      display: flex;
      justify-content: space-between;
      font-size: 11px;
      color: #94a3b8;
      background: rgba(255, 255, 255, 0.04);
      padding: 5px 9px;
      border-radius: 8px;
    }

    /* Etiquetas dentro de cada card da Genesys */
    .gc-card-badge {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      margin-top: 6px;
      padding: 3px 7px;
      border-radius: 7px;
      background: #1e293b;
      color: #f8fafc;
      font-family: 'Segoe UI', monospace, sans-serif;
      font-size: 11px;
      font-weight: 700;
      border: 1px solid rgba(255,255,255,0.12);
      z-index: 9999;
    }
    .gc-badge-timer {
      color: ${CONFIG.corAlerta};
      font-variant-numeric: tabular-nums;
    }
    .gc-card-badge.gc-valid .gc-badge-timer {
      color: ${CONFIG.corSucesso};
    }
    .gc-badge-check {
      padding: 1px 5px;
      border-radius: 4px;
      background: rgba(255,255,255,0.1);
      color: #94a3b8;
      transition: all 0.2s;
    }
    .gc-card-badge.gc-valid .gc-badge-check {
      background: ${CONFIG.corSucesso};
      color: #052e16;
    }

    /* Notificação rápida (Toast) */
    #gc-toast {
      position: fixed;
      bottom: 18px;
      right: 18px;
      z-index: 999999;
      background: ${CONFIG.corFundo};
      border-left: 4px solid ${CONFIG.corSucesso};
      color: #fff;
      padding: 10px 16px;
      border-radius: 10px;
      font-family: 'Segoe UI', sans-serif;
      font-size: 13px;
      box-shadow: 0 8px 20px rgba(0,0,0,0.35);
      opacity: 0;
      transform: translateY(12px);
      pointer-events: none;
      transition: all 0.25s ease;
    }
    #gc-toast.show {
      opacity: 1;
      transform: translateY(0);
    }
    .gc-calibrando-hover {
      outline: 2px dashed ${CONFIG.corPrimaria} !important;
      cursor: crosshair !important;
    }
  `;
  document.head.appendChild(style);

  // =========================================================================
  // 🖥️ CRIAÇÃO DO PAINEL FLUTUANTE (HUD)
  // =========================================================================
  const hud = document.createElement('div');
  hud.id = 'gc-hud-root';
  hud.innerHTML = `
    <div class="gc-header" id="gc-drag-handle" title="Arraste para mover">
      <div class="gc-clock-wrap">
        <span class="gc-dot"></span>
        <span id="gc-clock">00:00:00</span>
      </div>
      <div class="gc-actions-top">
        <button class="gc-icon-btn" id="gc-btn-map" title="Mapear card da Genesys (Calibrar)">🎯</button>
        <button class="gc-icon-btn" id="gc-btn-reset" title="Zerar contagem de hoje">↺</button>
      </div>
    </div>
    <div id="gc-body-content">
      <div class="gc-main-row">
        <div class="gc-score">
          <strong id="gc-count-val">0</strong>
          <span id="gc-goal-val" title="Clique para alterar a meta">/ 45</span>
        </div>
        <div class="gc-manual-btns">
          <button class="gc-btn-step" id="gc-btn-minus" title="Remover 1">−</button>
          <button class="gc-btn-step" id="gc-btn-plus" title="Adicionar 1">+</button>
        </div>
      </div>
      <div class="gc-progress-bg">
        <div class="gc-progress-fill" id="gc-progress"></div>
      </div>
      <div class="gc-split-row">
        <span>💬 Chats: <strong id="gc-chat-val">0</strong></span>
        <span>📞 Voz: <strong id="gc-voz-val">0</strong></span>
        <span>⏱️ Mín: <strong>01:10</strong></span>
      </div>
    </div>
  `;
  document.body.appendChild(hud);

  const toast = document.createElement('div');
  toast.id = 'gc-toast';
  document.body.appendChild(toast);

  function mostrarToast(msg) {
    toast.textContent = msg;
    toast.classList.add('show');
    setTimeout(() => toast.classList.remove('show'), 2800);
  }

  function atualizarHUD() {
    document.getElementById('gc-count-val').textContent = estado.total;
    document.getElementById('gc-goal-val').textContent = `/ ${estado.meta}`;
    document.getElementById('gc-chat-val').textContent = estado.chat;
    document.getElementById('gc-voz-val').textContent = estado.voz;
    const pct = Math.min(100, Math.round((estado.total / Math.max(1, estado.meta)) * 100));
    document.getElementById('gc-progress').style.width = `${pct}%`;
  }
  atualizarHUD();

  // =========================================================================
  // 🖱️ BOTÕES E ARRASTAR O PAINEL PELA TELA
  // =========================================================================
  document.getElementById('gc-btn-plus').onclick = () => {
    estado.total++;
    estado.chat++;
    salvarEstado();
  };

  document.getElementById('gc-btn-minus').onclick = () => {
    if (estado.total > 0) estado.total--;
    if (estado.chat > 0) estado.chat--;
    salvarEstado();
  };

  document.getElementById('gc-goal-val').onclick = () => {
    const nova = prompt('Qual a sua meta diária de atendimentos?', estado.meta);
    if (nova && !isNaN(Number(nova)) && Number(nova) > 0) {
      estado.meta = Number(nova);
      salvarEstado();
    }
  };

  document.getElementById('gc-btn-reset').onclick = () => {
    if (confirm('Deseja zerar o contador de hoje?')) {
      estado.total = 0;
      estado.chat = 0;
      estado.voz = 0;
      salvarEstado();
    }
  };

  // Lógica para arrastar o painel
  (function habilitarArraste() {
    const handle = document.getElementById('gc-drag-handle');
    let arrastando = false, offsetX = 0, offsetY = 0;

    handle.addEventListener('mousedown', (e) => {
      if (e.target.tagName === 'BUTTON') return;
      arrastando = true;
      const rect = hud.getBoundingClientRect();
      offsetX = e.clientX - rect.left;
      offsetY = e.clientY - rect.top;
      hud.style.bottom = 'auto';
      hud.style.right = 'auto';
    });

    document.addEventListener('mousemove', (e) => {
      if (!arrastando) return;
      hud.style.left = `${Math.max(0, e.clientX - offsetX)}px`;
      hud.style.top = `${Math.max(0, e.clientY - offsetY)}px`;
    });

    document.addEventListener('mouseup', () => { arrastando = false; });
  })();

  // =========================================================================
  // 🎯 MODO CALIBRAR (APRENDE O CARD DA GENESYS COM 1 CLIQUE)
  // =========================================================================
  document.getElementById('gc-btn-map').onclick = () => {
    mostrarToast('🎯 Clique em cima de um card de atendimento na fila à esquerda...');
    let ultimoAlvo = null;

    function aoMover(e) {
      if (hud.contains(e.target)) return;
      if (ultimoAlvo) ultimoAlvo.classList.remove('gc-calibrando-hover');
      ultimoAlvo = e.target;
      ultimoAlvo.classList.add('gc-calibrando-hover');
    }

    function aoClicar(e) {
      if (hud.contains(e.target)) return;
      e.preventDefault();
      e.stopPropagation();
      if (ultimoAlvo) ultimoAlvo.classList.remove('gc-calibrando-hover');

      document.removeEventListener('mousemove', aoMover, true);
      document.removeEventListener('click', aoClicar, true);

      // Sobe até achar o container do card com classe CSS útil
      let el = e.target;
      while (el && el !== document.body && (!el.className || typeof el.className !== 'string')) {
        el = el.parentElement;
      }
      if (el && el.className) {
        const classes = el.className.trim().split(/\s+/).filter(c => !c.startsWith('gc-'));
        if (classes.length > 0) {
          seletorCustom = '.' + classes.slice(0, 2).join('.');
          localStorage.setItem(SELECTOR_KEY, seletorCustom);
          mostrarToast(`✅ Card mapeado (${seletorCustom})!`);
          return;
        }
      }
      mostrarToast('⚠️ Não foi possível identificar classes nesse item. Tente clicar na borda do card.');
    }

    document.addEventListener('mousemove', aoMover, true);
    document.addEventListener('click', aoClicar, true);
  };

  // =========================================================================
  // ⏱️ MONITORAMENTO AUTOMÁTICO DOS CARDS E TEMPO (01:10)
  // =========================================================================
  function formatarTempo(seg) {
    const m = String(Math.floor(seg / 60)).padStart(2, '0');
    const s = String(seg % 60).padStart(2, '0');
    return `${m}:${s}`;
  }

  function detectarTipoInteracao(card) {
    const html = (card.innerHTML || '').toLowerCase();
    const texto = (card.innerText || '').toLowerCase();
    if (texto.includes('ddd') || html.includes('phone') || html.includes('call') || html.includes('voice')) {
      return 'voz';
    }
    return 'chat';
  }

  function obterCardsNaTela() {
    const lista = seletorCustom
      ? [seletorCustom, ...CONFIG.seletoresGenesys]
      : CONFIG.seletoresGenesys;

    const encontrados = new Set();
    lista.forEach((sel) => {
      try {
        document.querySelectorAll(sel).forEach((el) => {
          if (!hud.contains(el)) encontrados.add(el);
        });
      } catch (e) {}
    });
    return Array.from(encontrados);
  }

  // Loop principal de 1 segundo (Relógio + Cronômetros dos Cards + Contagem ao finalizar)
  setInterval(() => {
    // 1. Atualiza relógio e vira o dia se passar da meia-noite
    const agora = new Date();
    document.getElementById('gc-clock').textContent = agora.toLocaleTimeString('pt-BR');
    if (estado.data !== hojeISO()) {
      estado = carregarEstado();
      atualizarHUD();
    }

    // 2. Verifica cards abertos na Genesys
    const cardsAtuais = obterCardsNaTela();
    cardsAtuais.forEach((card) => {
      if (!card.dataset.gcTrackId) {
        const id = 'gc_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
        card.dataset.gcTrackId = id;
        const tipo = detectarTipoInteracao(card);
        const ordem = contadorOrdem++;

        const badge = document.createElement('div');
        badge.className = 'gc-card-badge';
        badge.innerHTML = `
          <span>#${ordem}</span>
          <span>${tipo === 'voz' ? '📞' : '💬'}</span>
          <span class="gc-badge-timer">00:00</span>
          <span class="gc-badge-check">✔</span>
        `;
        card.appendChild(badge);

        interacoesAtivas.set(id, {
          id,
          el: card,
          badge,
          tipo,
          inicio: Date.now(),
          validado: false,
          ausenteDesde: null
        });
      }
    });

    // 3. Atualiza cronômetros individuais e contabiliza os finalizados
    interacoesAtivas.forEach((item, id) => {
      const aindaNaTela = document.body.contains(item.el);

      if (aindaNaTela) {
        item.ausenteDesde = null;
        const decorrido = Math.floor((Date.now() - item.inicio) / 1000);
        const timerEl = item.badge.querySelector('.gc-badge-timer');
        if (timerEl) timerEl.textContent = formatarTempo(decorrido);

        if (decorrido >= CONFIG.tempoMinimoSegundos && !item.validado) {
          item.validado = true;
          item.badge.classList.add('gc-valid');
          mostrarToast(`✔ Interação validada (01:10 atingido)!`);
        }
      } else {
        // Espera 1.5s para confirmar que o atendimento realmente fechou (e não foi só atualização de tela)
        if (!item.ausenteDesde) {
          item.ausenteDesde = Date.now();
        } else if (Date.now() - item.ausenteDesde >= 1500) {
          if (item.validado) {
            estado.total++;
            if (item.tipo === 'voz') estado.voz++;
            else estado.chat++;
            salvarEstado();

            hud.classList.add('gc-pulse');
            setTimeout(() => hud.classList.remove('gc-pulse'), 600);
            mostrarToast(`🎉 +1 atendimento contabilizado (${estado.total}/${estado.meta})`);
          }
          interacoesAtivas.delete(id);
        }
      }
    });
  }, 1000);

  mostrarToast('🚀 Contador Genesys ativado!');
})();