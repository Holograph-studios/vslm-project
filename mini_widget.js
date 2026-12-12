/* ==========================================================================
   Mini1 ("Dots + Grok Bot") Widget & Theme/Mode Switcher (mini_widget.js)
   - Persistent Mini1 Dots Dock (presets + '+' add custom dot)
   - Click any dot -> Dot Customization & Grok-style Streaming Ollama Chat
   - Direct Ollama API: GET /api/tags & POST /api/chat (stream: true)
   - Graceful offline/CORS banner with OLLAMA_ORIGINS=* guidance + fallback
   - Exposes window.Mini1 & window.MiniMog1; hooks into window.Mog1Host
   ========================================================================== */
(function () {
  'use strict';

  var DIRECT_OLLAMA = 'http://localhost:11434';
  var OLLAMA_BASE = DIRECT_OLLAMA;
  var OLLAMA_URL_KEY = 'mog1_ollama_url';
  var THEME_KEY = 'mog1_theme';
  var MODE_KEY = 'mog1_mini_mode';
  var DOTS_KEY = 'mog1_mini1_dots_v1';
  var ACTIVE_DOT_KEY = 'mog1_mini1_active_dot';

  var MOG1_MODELS = [
    'mog1-chat',
    'mog1-smart',
    'mog1-exact',
    'mog1-free',
    'mog1-qwen-7b',
    'mog1-qwen-1.8b',
    'mog1-qwen-0.5b',
    'mog1-vslm'
  ];

  var PALETTE = [
    { name: 'Red', hex: '#dc2626' },
    { name: 'Vermillion', hex: '#ef4423' },
    { name: 'Orange', hex: '#f97316' },
    { name: 'Blue', hex: '#2563eb' },
    { name: 'Green', hex: '#16a34a' }
  ];

  var DEFAULT_DOTS = [
    {
      id: 'dot-chat',
      name: 'Mog1 Chat',
      model: 'mog1-chat',
      color: '#dc2626',
      avatar: 'sprite:spark-bot',
      systemPrompt: 'You are Mog1 Chat, a crisp, helpful Grok-style conversational assistant.'
    },
    {
      id: 'dot-smart',
      name: 'Smart Think',
      model: 'mog1-smart',
      color: '#ef4423',
      avatar: 'sprite:grok-orb',
      systemPrompt: 'You are Mog1 Smart, a fast analytical reasoning assistant. Be concise and structured.'
    },
    {
      id: 'dot-exact',
      name: 'Exact Facts',
      model: 'mog1-exact',
      color: '#2563eb',
      avatar: 'sprite:astro-bot',
      systemPrompt: 'You are Mog1 Exact. Give precise, factual, zero-fluff answers.'
    },
    {
      id: 'dot-free',
      name: 'Creative',
      model: 'mog1-free',
      color: '#f97316',
      avatar: 'sprite:flame-fox',
      systemPrompt: 'You are Mog1 Creative, an imaginative brainstorming and coding partner.'
    },
    {
      id: 'dot-7b',
      name: 'Qwen 7B',
      model: 'mog1-qwen-7b',
      color: '#16a34a',
      avatar: 'sprite:cat-dot',
      systemPrompt: 'You are Mog1 Qwen 7B, a deep technical and coding assistant.'
    }
  ];

  var state = {
    dots: [],
    activeDotId: null,
    activeTab: 'chat', // 'chat' | 'custom'
    ollamaOnline: false,
    detectedModels: [],
    histories: {}, // dotId -> [{role, content}]
    abortCtrl: null
  };

  function lsGet(k) {
    try { return localStorage.getItem(k); } catch (e) { return null; }
  }
  function lsSet(k, v) {
    try { localStorage.setItem(k, v); } catch (e) {}
  }

  function loadDots() {
    var raw = lsGet(DOTS_KEY);
    if (raw) {
      try {
        var parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          state.dots = parsed;
          state.activeDotId = lsGet(ACTIVE_DOT_KEY) || parsed[0].id;
          return;
        }
      } catch (e) {}
    }
    state.dots = DEFAULT_DOTS.map(function (d) { return Object.assign({}, d); });
    state.activeDotId = state.dots[0].id;
    saveDots();
  }

  function saveDots() {
    lsSet(DOTS_KEY, JSON.stringify(state.dots));
    if (state.activeDotId) lsSet(ACTIVE_DOT_KEY, state.activeDotId);
  }

  function getActiveDot() {
    for (var i = 0; i < state.dots.length; i++) {
      if (state.dots[i].id === state.activeDotId) return state.dots[i];
    }
    return state.dots[0];
  }

  function escapeHtml(text) {
    return String(text || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function renderAvatarHtml(avatar, size) {
    if (window.Mog1Sprites && typeof window.Mog1Sprites.render === 'function') {
      return window.Mog1Sprites.render(avatar || '⚡', size || 20);
    }
    return escapeHtml(avatar || '⚡');
  }

  function formatMarkdown(text) {
    var src = String(text || '');
    src = src.replace(/```(\w+)?\n([\s\S]*?)```/g, function (_, _l, code) {
      return '<pre><code>' + escapeHtml(code.trim()) + '</code></pre>';
    });
    src = src.replace(/^####\s+(.+)$/gm, '<strong>$1</strong>');
    src = src.replace(/^###\s+(.+)$/gm, '<strong>$1</strong>');
    src = src.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
    src = src.replace(/`([^`]+)`/g, '<code>$1</code>');
    src = src.replace(/\n/g, '<br>');
    return src;
  }

  /* ---- Theme & Mini-Mode ---- */
  function applyTheme(theme) {
    var next = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', next);
    lsSet(THEME_KEY, next);
    syncControls();
    document.dispatchEvent(new CustomEvent('mog1:themechange', { detail: { theme: next } }));
    return next;
  }

  function toggleTheme(forceTheme) {
    if (forceTheme === 'light' || forceTheme === 'dark') return applyTheme(forceTheme);
    var cur = document.documentElement.getAttribute('data-theme') || 'light';
    return applyTheme(cur === 'dark' ? 'light' : 'dark');
  }

  function applyMiniMode(enabled) {
    var active = Boolean(enabled);
    document.documentElement.classList.toggle('mini-mode', active);
    if (document.body) document.body.classList.toggle('mini-mode', active);
    lsSet(MODE_KEY, active ? 'true' : 'false');
    syncControls();
    document.dispatchEvent(new CustomEvent('mog1:modechange', { detail: { miniMode: active } }));
    return active;
  }

  function toggleMiniMode(forceState) {
    if (typeof forceState === 'boolean') return applyMiniMode(forceState);
    return applyMiniMode(!document.documentElement.classList.contains('mini-mode'));
  }

  /* ---- Ollama Connectivity & Streaming ---- */
  function getCustomOllamaUrl() {
    try {
      var params = new URLSearchParams(window.location.search || '');
      var qUrl = params.get('ollama');
      if (qUrl && qUrl.trim()) {
        var norm = qUrl.trim().replace(/\/+$/, '');
        lsSet(OLLAMA_URL_KEY, norm);
        return norm;
      }
      var saved = lsGet(OLLAMA_URL_KEY);
      return saved ? saved.trim().replace(/\/+$/, '') : '';
    } catch (e) {
      return '';
    }
  }

  function getOllamaCandidates() {
    var list = [];
    var custom = getCustomOllamaUrl();
    if (custom) list.push(custom);
    if (typeof window !== 'undefined' && window.location && window.location.protocol.indexOf('http') === 0) {
      var h = window.location.hostname;
      if (!/\.github\.io$/i.test(h) && window.location.port !== '11434') {
        list.push(window.location.origin + '/ollama');
      }
    }
    list.push(DIRECT_OLLAMA);
    return list;
  }

  async function fetchTunnelConfigUrl() {
    try {
      var res = await fetch('./tunnel_config.json?t=' + Date.now(), { cache: 'no-store' });
      if (!res.ok) return '';
      var data = await res.json();
      return data && data.ollamaUrl ? String(data.ollamaUrl).trim().replace(/\/+$/, '') : '';
    } catch (e) {
      return '';
    }
  }

  async function checkOllama() {
    var candidates = getOllamaCandidates().slice();
    var cfgUrl = await fetchTunnelConfigUrl();
    if (cfgUrl && candidates.indexOf(cfgUrl) === -1) {
      var localIdx = candidates.indexOf(DIRECT_OLLAMA);
      if (localIdx >= 0) candidates.splice(localIdx, 0, cfgUrl);
      else candidates.push(cfgUrl);
    }
    state.ollamaOnline = false;
    state.detectedModels = [];
    for (var i = 0; i < candidates.length; i++) {
      var base = candidates[i];
      try {
        var res = await fetch(base + '/api/tags', { method: 'GET' });
        if (!res.ok) continue;
        var data = await res.json();
        OLLAMA_BASE = base;
        state.ollamaOnline = true;
        state.detectedModels = Array.isArray(data.models)
          ? data.models.map(function (m) { return m.name; })
          : [];
        break;
      } catch (e) {}
    }
    renderStatusBar();
    populateModelSelect();
    return state.ollamaOnline;
  }

  async function localFallbackResponse(query, dot) {
    if (window.Mog1BrowserModels) {
      try {
        var bRes = await window.Mog1BrowserModels.generateStream({
          model: dot.model,
          prompt: query,
          systemPrompt: dot.systemPrompt
        });
        return bRes.content;
      } catch (e) {}
    }
    if (typeof window.fetchSmartResponse === 'function') {
      try { return await window.fetchSmartResponse(query); } catch (e) {}
    }
    var raw = String(query || '').trim();
    if (/^[0-9\s+\-*/^().]+\??$/.test(raw)) {
      try {
        var expr = raw.replace(/\?/g, '').replace(/\^/g, '**');
        var val = Function('"use strict"; return (' + expr + ')')();
        return '🧮 `' + raw.replace(/\?/g, '') + '` = **' + val + '**';
      } catch (e) {}
    }
    if (/\b(time|date|year)\b/i.test(raw)) {
      return '🕒 ' + new Date().toLocaleString();
    }
    return '**' + escapeHtml(dot.name) + '** (`' + escapeHtml(dot.model) + '`) ready in browser mode.';
  }

  /* ---- UI References ---- */
  var ui = {};

  function syncControls() {
    var theme = document.documentElement.getAttribute('data-theme') || 'light';
    var isMini = document.documentElement.classList.contains('mini-mode');

    document.querySelectorAll('#miniThemeToggle, [data-mini-theme-toggle]').forEach(function (el) {
      el.setAttribute('aria-pressed', theme === 'dark' ? 'true' : 'false');
      el.setAttribute('data-theme-state', theme);
    });
    document.querySelectorAll('#miniModeToggle, [data-mini-mode-toggle]').forEach(function (el) {
      el.setAttribute('aria-pressed', isMini ? 'true' : 'false');
      el.classList.toggle('is-active', isMini);
    });

    if (ui.themeBtn) {
      ui.themeBtn.textContent = theme === 'dark' ? '☀️' : '🌙';
      ui.themeBtn.title = theme === 'dark' ? 'Switch to Light theme' : 'Switch to Dark theme';
    }
    if (ui.modeBtn) {
      ui.modeBtn.classList.toggle('is-active', isMini);
      ui.modeBtn.title = isMini ? 'Exit Mini Mode' : 'Enable Mini Mode';
    }
  }

  function renderStatusBar() {
    if (!ui.statusBar) return;
    var custom = getCustomOllamaUrl();
    var btns = '<span style="display:inline-flex;gap:4px;flex-shrink:0;">' +
      '<button type="button" class="mini-host-btn" id="miniToggleServerBtn" title="Set Custom Ollama Server URL">🌐 URL</button>' +
      '<button type="button" class="mini-host-btn" id="miniRetryOllama">' + (state.ollamaOnline ? '↻' : 'Retry') + '</button></span>';
    if (state.ollamaOnline) {
      ui.statusBar.classList.remove('is-offline');
      ui.statusBar.innerHTML = '<span>🟢 Ollama' + (custom ? ' (Tunnel)' : '') + ' Connected (' + state.detectedModels.length + ')</span>' + btns;
    } else {
      ui.statusBar.classList.remove('is-offline');
      ui.statusBar.innerHTML = '<span>🟣 Browser AI Active (8 Models • No Ollama)</span>' + btns;
    }
    if (ui.serverUrlInput) ui.serverUrlInput.value = custom;
    var retryBtn = document.getElementById('miniRetryOllama');
    if (retryBtn) retryBtn.addEventListener('click', checkOllama);
    var srvToggle = document.getElementById('miniToggleServerBtn');
    if (srvToggle && ui.serverBar) {
      srvToggle.addEventListener('click', function () {
        if (ui.serverBar.hasAttribute('hidden')) ui.serverBar.removeAttribute('hidden');
        else ui.serverBar.setAttribute('hidden', '');
      });
    }
  }

  function populateModelSelect() {
    if (!ui.customModel) return;
    var dot = getActiveDot();
    var seen = {};
    var all = MOG1_MODELS.concat(state.detectedModels).filter(function (m) {
      if (!m || seen[m]) return false;
      seen[m] = true;
      return true;
    });
    ui.customModel.innerHTML = all.map(function (m) {
      return '<option value="' + escapeHtml(m) + '"' + (m === dot.model ? ' selected' : '') + '>' + escapeHtml(m) + '</option>';
    }).join('');
  }

  function renderDock() {
    if (!ui.dock) return;
    var html = '<span class="mini-dock-label">⚡ Mini1</span>';
    state.dots.forEach(function (dot) {
      var activeClass = dot.id === state.activeDotId ? ' is-active' : '';
      html += '<button type="button" class="mini-dot-btn' + activeClass + '" data-dot-id="' + escapeHtml(dot.id) + '" style="background:' + escapeHtml(dot.color) + ';" title="' + escapeHtml(dot.name + ' (' + dot.model + ')') + '">' + renderAvatarHtml(dot.avatar || '⚡', 20) + '</button>';
    });
    html += '<button type="button" class="mini-dot-add" id="miniAddDotBtn" title="Add custom Mini1 dot">+</button>';
    ui.dock.innerHTML = html;

    ui.dock.querySelectorAll('[data-dot-id]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        selectDot(btn.getAttribute('data-dot-id'), true);
      });
    });

    var addBtn = document.getElementById('miniAddDotBtn');
    if (addBtn) {
      addBtn.addEventListener('click', createNewDot);
    }
  }

  function renderActiveDotHeader() {
    var dot = getActiveDot();
    if (!dot || !ui.dotBadge) return;
    ui.dotBadge.style.background = dot.color;
    ui.dotBadge.innerHTML = renderAvatarHtml(dot.avatar || '⚡', 18);
    ui.dotName.textContent = dot.name;
    ui.dotModel.textContent = dot.model;

    if (ui.agentBar) {
      if (window.Mog1Agent && typeof window.Mog1Agent.getProfile === 'function') {
        var prof = window.Mog1Agent.getProfile(dot.model);
        ui.agentBar.innerHTML = '<span class="mini-agent-role">' + escapeHtml(prof.role) + ':</span>' +
          prof.tools.map(function (t) {
            return '<span class="mini-agent-badge" title="' + escapeHtml(t.description) + '">' + escapeHtml(t.icon + ' ' + t.name) + '</span>';
          }).join('');
        ui.agentBar.removeAttribute('hidden');
      } else {
        ui.agentBar.setAttribute('hidden', '');
      }
    }

    if (ui.customName) ui.customName.value = dot.name;
    if (ui.customAvatar) ui.customAvatar.value = dot.avatar || '⚡';
    if (ui.spriteGrid) {
      ui.spriteGrid.querySelectorAll('.mini-sprite-btn').forEach(function (sb) {
        sb.classList.toggle('is-selected', sb.getAttribute('data-sprite') === (dot.avatar || '⚡'));
        sb.style.background = dot.color;
      });
    }
    if (ui.customPrompt) ui.customPrompt.value = dot.systemPrompt || '';
    if (ui.customColors) {
      ui.customColors.querySelectorAll('.mini-color-swatch').forEach(function (sw) {
        sw.classList.toggle('is-selected', sw.getAttribute('data-color') === dot.color);
      });
    }
    populateModelSelect();
  }

  function renderToolStepsHtml(steps) {
    if (!Array.isArray(steps) || steps.length === 0) return '';
    return '<div class="mini-tool-steps">' + steps.map(function (s) {
      return '<details class="mini-tool-chip" data-status="' + escapeHtml(s.status || 'done') + '">' +
        '<summary><span>' + escapeHtml(s.icon || '⚙️') + '</span><strong>' + escapeHtml(s.tool) + '</strong><span>(' + escapeHtml(s.status || 'done') + ')</span></summary>' +
        '<div class="mini-tool-chip-body">In: ' + escapeHtml(s.input || '(none)') + '\nOut: ' + escapeHtml(s.output || '…') + '</div>' +
        '</details>';
    }).join('') + '</div>';
  }

  function renderMessages() {
    if (!ui.messages) return;
    var dot = getActiveDot();
    var hist = state.histories[dot.id] || [];
    if (hist.length === 0) {
      ui.messages.innerHTML = '<div class="mini-msg mini-msg-ai"><strong>' + escapeHtml(dot.name) + '</strong> (<code>' + escapeHtml(dot.model) + '</code>) is ready. Ask anything Grok-style!</div>';
      return;
    }
    ui.messages.innerHTML = hist.map(function (m) {
      if (m.role === 'user') {
        return '<div class="mini-msg mini-msg-user">' + escapeHtml(m.content) + '</div>';
      }
      return '<div class="mini-msg mini-msg-ai">' + renderToolStepsHtml(m.steps) + '<div class="mini-msg-body">' + formatMarkdown(m.content) + '</div></div>';
    }).join('');
    ui.messages.scrollTop = ui.messages.scrollHeight;
  }

  function switchTab(tab) {
    state.activeTab = tab === 'custom' ? 'custom' : 'chat';
    ui.tabChat.classList.toggle('is-active', state.activeTab === 'chat');
    ui.tabCustom.classList.toggle('is-active', state.activeTab === 'custom');
    if (state.activeTab === 'chat') {
      ui.chatView.removeAttribute('hidden');
      ui.customView.setAttribute('hidden', '');
    } else {
      ui.chatView.setAttribute('hidden', '');
      ui.customView.removeAttribute('hidden');
    }
  }

  function selectDot(dotId, openPanel) {
    state.activeDotId = dotId;
    saveDots();
    renderDock();
    renderActiveDotHeader();
    renderMessages();
    if (openPanel) toggleWidget(true);
  }

  function createNewDot() {
    var idx = state.dots.length;
    var colorObj = PALETTE[idx % PALETTE.length];
    var newDot = {
      id: 'dot-' + Date.now(),
      name: 'Mini ' + (idx + 1),
      model: MOG1_MODELS[idx % MOG1_MODELS.length],
      color: colorObj.hex,
      avatar: '●',
      systemPrompt: 'You are a helpful Mini1 assistant.'
    };
    state.dots.push(newDot);
    state.activeDotId = newDot.id;
    saveDots();
    renderDock();
    renderActiveDotHeader();
    renderMessages();
    switchTab('custom');
    toggleWidget(true);
  }

  function toggleWidget(forceOpen) {
    if (!ui.panel) return false;
    var isHidden = ui.panel.hasAttribute('hidden');
    var shouldOpen = typeof forceOpen === 'boolean' ? forceOpen : isHidden;
    if (shouldOpen) {
      ui.panel.removeAttribute('hidden');
      if (state.activeTab === 'chat' && ui.input) {
        setTimeout(function () { ui.input.focus(); }, 20);
      }
    } else {
      ui.panel.setAttribute('hidden', '');
    }
    return shouldOpen;
  }

  async function ask(promptText) {
    var text = String(promptText || '').trim();
    if (!text) return;

    var dot = getActiveDot();
    toggleWidget(true);
    switchTab('chat');

    if (!state.histories[dot.id]) state.histories[dot.id] = [];
    var hist = state.histories[dot.id];
    hist.push({ role: 'user', content: text });
    if (ui.input) ui.input.value = '';
    renderMessages();

    var aiEntry = { role: 'assistant', content: '…', steps: [] };
    hist.push(aiEntry);
    renderMessages();

    var bubbleList = ui.messages.querySelectorAll('.mini-msg-ai');
    var targetBubble = bubbleList[bubbleList.length - 1];

    if (state.abortCtrl) state.abortCtrl.abort();
    state.abortCtrl = new AbortController();

    function paintTarget() {
      if (!targetBubble) return;
      targetBubble.innerHTML = renderToolStepsHtml(aiEntry.steps) + '<div class="mini-msg-body">' + formatMarkdown(aiEntry.content) + '</div>';
      ui.messages.scrollTop = ui.messages.scrollHeight;
    }

    if (window.Mog1Agent && typeof window.Mog1Agent.runWithTools === 'function') {
      try {
        await window.Mog1Agent.runWithTools({
          model: dot.model,
          prompt: text,
          history: hist.slice(0, -2),
          systemPrompt: dot.systemPrompt,
          endpoint: OLLAMA_BASE,
          signal: state.abortCtrl.signal,
          onStep: function (step) {
            var idx = -1;
            for (var s = 0; s < aiEntry.steps.length; s++) {
              if (aiEntry.steps[s].id === step.id) { idx = s; break; }
            }
            if (idx >= 0) aiEntry.steps[idx] = step;
            else aiEntry.steps.push(step);
            paintTarget();
          },
          onToken: function (_delta, fullSoFar) {
            aiEntry.content = fullSoFar;
            paintTarget();
          }
        });
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
      return;
    }

    try {
      var messages = [];
      if (dot.systemPrompt) {
        messages.push({ role: 'system', content: dot.systemPrompt });
      }
      hist.slice(0, -1).forEach(function (m) {
        messages.push({ role: m.role, content: m.content });
      });

      var res = await fetch(OLLAMA_BASE + '/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: dot.model, messages: messages, stream: true }),
        signal: state.abortCtrl.signal
      });

      if (!res.ok || !res.body) throw new Error('Ollama HTTP ' + res.status);

      state.ollamaOnline = true;
      var reader = res.body.getReader();
      var decoder = new TextDecoder();
      var buffer = '';
      var fullText = '';

      while (true) {
        var chunk = await reader.read();
        if (chunk.done) break;
        buffer += decoder.decode(chunk.value, { stream: true });
        var lines = buffer.split('\n');
        buffer = lines.pop() || '';
        for (var i = 0; i < lines.length; i++) {
          var line = lines[i].trim();
          if (!line) continue;
          try {
            var json = JSON.parse(line);
            if (json.message && json.message.content) {
              fullText += json.message.content;
              aiEntry.content = fullText;
              if (targetBubble) {
                targetBubble.innerHTML = formatMarkdown(fullText);
                ui.messages.scrollTop = ui.messages.scrollHeight;
              }
            }
          } catch (err) {}
        }
      }
      if (!fullText) {
        aiEntry.content = '(No response returned by `' + dot.model + '`)';
        if (targetBubble) targetBubble.innerHTML = formatMarkdown(aiEntry.content);
      }
    } catch (err) {
      if (err && err.name === 'AbortError') return;
      state.ollamaOnline = false;
      renderStatusBar();
      aiEntry.content = await localFallbackResponse(text, dot);
      if (targetBubble) {
        targetBubble.innerHTML = formatMarkdown(aiEntry.content);
        ui.messages.scrollTop = ui.messages.scrollHeight;
      }
    }
  }

  function buildWidget() {
    var root = document.getElementById('mini-widget-root');
    if (!root) {
      root = document.createElement('div');
      root.id = 'mini-widget-root';
      document.body.appendChild(root);
    }
    if (root.dataset.miniMounted === 'true') return;
    root.dataset.miniMounted = 'true';

    var swatchesHtml = PALETTE.map(function (c) {
      return '<button type="button" class="mini-color-swatch" data-color="' + c.hex + '" style="background:' + c.hex + ';" title="' + c.name + '"></button>';
    }).join('');

    var spriteOpts = ['⚡'];
    if (window.Mog1Sprites && Array.isArray(window.Mog1Sprites.LIST)) {
      window.Mog1Sprites.LIST.forEach(function (sp) { spriteOpts.push('sprite:' + sp.id); });
    }
    var spriteGridHtml = spriteOpts.map(function (val) {
      return '<button type="button" class="mini-sprite-btn" data-sprite="' + escapeHtml(val) + '" title="' + escapeHtml(val) + '">' + renderAvatarHtml(val, 20) + '</button>';
    }).join('');

    root.innerHTML = [
      '<div class="mini-panel" id="miniWidgetPanel" hidden role="dialog" aria-label="Mini1 Grok Bot">',
      '  <div class="mini-panel-header">',
      '    <div class="mini-panel-title">',
      '      <span class="mini-dot-badge" id="miniHeaderBadge">⚡</span>',
      '      <div class="mini-panel-title-text">',
      '        <span class="mini-panel-name" id="miniHeaderName">Mog1 Chat</span>',
      '        <span class="mini-panel-model" id="miniHeaderModel">mog1-chat</span>',
      '      </div>',
      '    </div>',
      '    <div class="mini-panel-actions">',
      '      <button type="button" class="mini-icon-btn" id="miniWidgetThemeBtn" title="Toggle theme">🌙</button>',
      '      <button type="button" class="mini-icon-btn" id="miniWidgetModeBtn" title="Toggle Mini Mode">⊟</button>',
      '      <a class="mini-icon-btn" href="mini.html" title="Open standalone Mini1">↗</a>',
      '      <button type="button" class="mini-icon-btn" id="miniWidgetCloseBtn" title="Close (Esc)">✕</button>',
      '    </div>',
      '  </div>',
      '  <div class="mini-status-bar" id="miniStatusBar">Checking Ollama…</div>',
      '  <div class="mini-status-bar" id="miniServerBar" hidden style="gap:6px;">',
      '    <input type="url" id="miniServerUrlInput" placeholder="https://xxxx.trycloudflare.com" style="flex:1;min-width:0;padding:4px 7px;border-radius:6px;border:1px solid var(--mini-border);background:var(--mini-bg);color:var(--mini-text);font-size:0.74rem;">',
      '    <button type="button" class="mini-host-btn" id="miniSaveServerBtn">Save</button>',
      '    <button type="button" class="mini-host-btn" id="miniResetServerBtn">Reset</button>',
      '  </div>',
      '  <div class="mini-panel-tabs">',
      '    <button type="button" class="mini-tab-btn is-active" id="miniTabChat">Grok Chat</button>',
      '    <button type="button" class="mini-tab-btn" id="miniTabCustom">Customize Dot</button>',
      '    <span class="mini-tab-spacer"></span>',
      '    <button type="button" class="mini-host-btn" id="miniSendHostBtn" title="Load this dot into main chat">Use in Main ↗</button>',
      '  </div>',
      '  <div class="mini-agent-bar" id="miniAgentBar" hidden></div>',
      '  <div class="mini-chat-view" id="miniChatView">',
      '    <div class="mini-panel-messages" id="miniWidgetMessages"></div>',
      '    <form class="mini-panel-input" id="miniWidgetForm">',
      '      <input type="text" id="miniWidgetInput" placeholder="Ask this Mini1 dot…" autocomplete="off">',
      '      <button type="submit">Send</button>',
      '    </form>',
      '  </div>',
      '  <div class="mini-custom-view" id="miniCustomView" hidden>',
      '    <div class="mini-field"><label>Dot Name</label><input type="text" id="miniCustomName" maxlength="28"></div>',
      '    <div class="mini-field"><label>Cute Sprite</label><div class="mini-sprite-grid" id="miniSpriteGrid">' + spriteGridHtml + '</div></div>',
      '    <div class="mini-field"><label>Custom Emoji / Sprite ID</label><input type="text" id="miniCustomAvatar" maxlength="24"></div>',
      '    <div class="mini-field"><label>Color</label><div class="mini-color-row" id="miniCustomColors">' + swatchesHtml + '</div></div>',
      '    <div class="mini-field"><label>Ollama Model</label><select id="miniCustomModel"></select></div>',
      '    <div class="mini-field"><label>System Prompt / Persona</label><textarea id="miniCustomPrompt" rows="3"></textarea></div>',
      '    <div class="mini-custom-footer">',
      '      <button type="button" class="mini-btn mini-btn-primary" id="miniSaveDotBtn">Save Dot</button>',
      '      <button type="button" class="mini-btn" id="miniDeleteDotBtn">Delete</button>',
      '    </div>',
      '  </div>',
      '</div>',
      '<div class="mini-dots-dock" id="miniDotsDock" aria-label="Mini1 Dots Dock"></div>'
    ].join('\n');

    ui.root = root;
    ui.panel = document.getElementById('miniWidgetPanel');
    ui.dock = document.getElementById('miniDotsDock');
    if (ui.dock) ui.dock.setAttribute('title', 'Mini1 Dots Dock (Ctrl+M)');
    ui.dotBadge = document.getElementById('miniHeaderBadge');
    ui.dotName = document.getElementById('miniHeaderName');
    ui.dotModel = document.getElementById('miniHeaderModel');
    ui.statusBar = document.getElementById('miniStatusBar');
    ui.serverBar = document.getElementById('miniServerBar');
    ui.serverUrlInput = document.getElementById('miniServerUrlInput');
    ui.agentBar = document.getElementById('miniAgentBar');
    ui.themeBtn = document.getElementById('miniWidgetThemeBtn');
    ui.modeBtn = document.getElementById('miniWidgetModeBtn');
    ui.tabChat = document.getElementById('miniTabChat');
    ui.tabCustom = document.getElementById('miniTabCustom');
    ui.chatView = document.getElementById('miniChatView');
    ui.customView = document.getElementById('miniCustomView');
    ui.messages = document.getElementById('miniWidgetMessages');
    ui.input = document.getElementById('miniWidgetInput');
    ui.customName = document.getElementById('miniCustomName');
    ui.spriteGrid = document.getElementById('miniSpriteGrid');
    ui.customAvatar = document.getElementById('miniCustomAvatar');
    ui.customColors = document.getElementById('miniCustomColors');
    ui.customModel = document.getElementById('miniCustomModel');
    ui.customPrompt = document.getElementById('miniCustomPrompt');

    document.getElementById('miniWidgetCloseBtn').addEventListener('click', function () { toggleWidget(false); });
    document.getElementById('miniSaveServerBtn').addEventListener('click', function () {
      var val = (ui.serverUrlInput.value || '').trim().replace(/\/+$/, '');
      if (val) lsSet(OLLAMA_URL_KEY, val);
      else try { localStorage.removeItem(OLLAMA_URL_KEY); } catch (e) {}
      if (ui.serverBar) ui.serverBar.setAttribute('hidden', '');
      checkOllama();
    });
    document.getElementById('miniResetServerBtn').addEventListener('click', function () {
      try { localStorage.removeItem(OLLAMA_URL_KEY); } catch (e) {}
      if (ui.serverUrlInput) ui.serverUrlInput.value = '';
      if (ui.serverBar) ui.serverBar.setAttribute('hidden', '');
      checkOllama();
    });
    ui.themeBtn.addEventListener('click', function () { toggleTheme(); });
    ui.modeBtn.addEventListener('click', function () { toggleMiniMode(); });
    ui.tabChat.addEventListener('click', function () { switchTab('chat'); });
    ui.tabCustom.addEventListener('click', function () { switchTab('custom'); });

    document.getElementById('miniWidgetForm').addEventListener('submit', function (e) {
      e.preventDefault();
      ask(ui.input.value);
    });

    ui.input.addEventListener('keydown', function (e) {
      if (e.ctrlKey && !e.metaKey && e.key === 'Enter') {
        e.preventDefault();
        ask(ui.input.value);
      }
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && ui.panel && !ui.panel.hasAttribute('hidden')) {
        toggleWidget(false);
      }
    });

    document.getElementById('miniSendHostBtn').addEventListener('click', function () {
      var dot = getActiveDot();
      if (window.Mog1Host && typeof window.Mog1Host.selectModel === 'function') {
        window.Mog1Host.selectModel(dot.model, dot.systemPrompt, dot);
      }
      document.dispatchEvent(new CustomEvent('mog1:dotselected', { detail: { dot: dot } }));
    });

    ui.customColors.querySelectorAll('.mini-color-swatch').forEach(function (sw) {
      sw.addEventListener('click', function () {
        ui.customColors.querySelectorAll('.mini-color-swatch').forEach(function (x) { x.classList.remove('is-selected'); });
        sw.classList.add('is-selected');
      });
    });

    if (ui.spriteGrid) {
      ui.spriteGrid.querySelectorAll('.mini-sprite-btn').forEach(function (sb) {
        sb.addEventListener('click', function () {
          ui.spriteGrid.querySelectorAll('.mini-sprite-btn').forEach(function (x) { x.classList.remove('is-selected'); });
          sb.classList.add('is-selected');
          ui.customAvatar.value = sb.getAttribute('data-sprite');
        });
      });
    }

    document.getElementById('miniSaveDotBtn').addEventListener('click', function () {
      var dot = getActiveDot();
      dot.name = ui.customName.value.trim() || dot.name;
      dot.avatar = ui.customAvatar.value.trim() || '●';
      dot.model = ui.customModel.value || dot.model;
      dot.systemPrompt = ui.customPrompt.value.trim();
      var selectedSwatch = ui.customColors.querySelector('.mini-color-swatch.is-selected');
      if (selectedSwatch) dot.color = selectedSwatch.getAttribute('data-color');
      saveDots();
      renderDock();
      renderActiveDotHeader();
      renderMessages();
      switchTab('chat');
    });

    document.getElementById('miniDeleteDotBtn').addEventListener('click', function () {
      if (state.dots.length <= 1) return;
      state.dots = state.dots.filter(function (d) { return d.id !== state.activeDotId; });
      state.activeDotId = state.dots[0].id;
      saveDots();
      renderDock();
      renderActiveDotHeader();
      renderMessages();
      switchTab('chat');
    });
  }

  function bindExternalHooks() {
    document.addEventListener('click', function (e) {
      var target = e.target;
      if (!target || typeof target.closest !== 'function') return;
      if (target.closest('#miniThemeToggle, [data-mini-theme-toggle]')) { toggleTheme(); return; }
      if (target.closest('#miniModeToggle, [data-mini-mode-toggle]')) { toggleMiniMode(); return; }
      if (target.closest('[data-mini-widget-toggle]')) { toggleWidget(); }
    });
  }

  function init() {
    loadDots();
    var savedTheme = lsGet(THEME_KEY) || document.documentElement.getAttribute('data-theme') || 'light';
    applyTheme(savedTheme);
    applyMiniMode(lsGet(MODE_KEY) === 'true');
    buildWidget();
    renderDock();
    renderActiveDotHeader();
    renderMessages();
    bindExternalHooks();
    syncControls();
    checkOllama();
  }

  var api = {
    toggleWidget: toggleWidget,
    toggleTheme: toggleTheme,
    toggleMiniMode: toggleMiniMode,
    selectDot: selectDot,
    ask: ask,
    checkOllama: checkOllama
  };

  window.Mini1 = api;
  window.MiniMog1 = api;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
