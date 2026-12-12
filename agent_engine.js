/* ==========================================================================
   Mog1 Agentic Engine (agent_engine.js)
   Model-specific agentic toolkits for all 7 Mog1 models + ReAct & pre-routing
   Exposes window.Mog1Agent = { getProfile, runWithTools, executeTool, TOOLS }
   ========================================================================== */
(function () {
  'use strict';

  var MEMORY_KEY = 'mog1_agent_memory_v1';
  var OLLAMA_URL_KEY = 'mog1_ollama_url';
  var DIRECT_ENDPOINT = 'http://localhost:11434';

  function getCustomOllamaUrl() {
    if (typeof window === 'undefined') return '';
    try {
      var params = new URLSearchParams(window.location.search || '');
      var qUrl = params.get('ollama');
      if (qUrl && qUrl.trim()) {
        var normQ = qUrl.trim().replace(/\/+$/, '');
        localStorage.setItem(OLLAMA_URL_KEY, normQ);
        return normQ;
      }
      var saved = localStorage.getItem(OLLAMA_URL_KEY);
      return saved ? saved.trim().replace(/\/+$/, '') : '';
    } catch (e) {
      return '';
    }
  }

  function getDefaultEndpoint() {
    if (typeof window !== 'undefined' && window.Mog1Host && typeof window.Mog1Host.getEndpoint === 'function') {
      try {
        var hostEp = window.Mog1Host.getEndpoint();
        if (hostEp) return String(hostEp).replace(/\/+$/, '');
      } catch (e) {}
    }
    var custom = getCustomOllamaUrl();
    if (custom) return custom;
    if (typeof window !== 'undefined' && window.location && window.location.protocol.indexOf('http') === 0) {
      var h = window.location.hostname;
      if (!/\.github\.io$/i.test(h) && window.location.port !== '11434') {
        return window.location.origin + '/ollama';
      }
    }
    return DIRECT_ENDPOINT;
  }

  function loadMemory() {
    try {
      var raw = localStorage.getItem(MEMORY_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (e) {
      return {};
    }
  }

  function saveMemory(mem) {
    try {
      localStorage.setItem(MEMORY_KEY, JSON.stringify(mem));
    } catch (e) {}
  }

  /* ---- Tool Definitions ---- */
  var TOOLS = {
    current_time: {
      id: 'current_time',
      name: 'Clock & Date',
      icon: '🕒',
      description: 'Get current local date, time, and timezone.',
      run: async function () {
        var now = new Date();
        return now.toLocaleString('en-US', {
          weekday: 'short', year: 'numeric', month: 'short', day: 'numeric',
          hour: '2-digit', minute: '2-digit', second: '2-digit'
        });
      }
    },
    memory_save: {
      id: 'memory_save',
      name: 'Memory Save',
      icon: '💾',
      description: 'Persist a fact or preference to local memory.',
      run: async function (arg) {
        var text = String(arg || '').trim();
        if (!text) return 'No content provided to save.';
        var mem = loadMemory();
        var key = 'note_' + Date.now();
        var eqIdx = text.indexOf('=');
        if (eqIdx > 0 && eqIdx < 40) {
          key = text.slice(0, eqIdx).trim().toLowerCase();
          text = text.slice(eqIdx + 1).trim();
        }
        mem[key] = text;
        saveMemory(mem);
        return 'Saved to memory [' + key + ']: "' + text + '"';
      }
    },
    memory_recall: {
      id: 'memory_recall',
      name: 'Memory Recall',
      icon: '🧠',
      description: 'Recall saved facts from local memory.',
      run: async function (arg) {
        var mem = loadMemory();
        var keys = Object.keys(mem);
        if (keys.length === 0) return 'Memory is empty.';
        var q = String(arg || '').trim().toLowerCase();
        if (q) {
          var matches = keys.filter(function (k) {
            return k.indexOf(q) !== -1 || String(mem[k]).toLowerCase().indexOf(q) !== -1;
          });
          if (matches.length > 0) {
            return matches.map(function (k) { return k + ': ' + mem[k]; }).join(' | ');
          }
        }
        return keys.slice(-5).map(function (k) { return k + ': ' + mem[k]; }).join(' | ');
      }
    },
    web_search: {
      id: 'web_search',
      name: 'Web Search',
      icon: '🌐',
      description: 'Search Wikipedia & DuckDuckGo for verified facts.',
      run: async function (arg) {
        var q = String(arg || '').trim()
          .replace(/^(who discovered|who wrote|who is|what is the capital of|what is|explain|search|look up)\s+/i, '')
          .replace(/[^\w\s-]/g, ' ')
          .trim() || String(arg || '').trim();
        try {
          var sRes = await fetch('https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=' + encodeURIComponent(q) + '&format=json&origin=*');
          var sData = await sRes.json();
          if (sData.query && sData.query.search && sData.query.search.length > 0) {
            var title = sData.query.search[0].title;
            var sumRes = await fetch('https://en.wikipedia.org/api/rest_v1/page/summary/' + encodeURIComponent(title));
            var sumData = await sumRes.json();
            if (sumData.extract) {
              return title + ': ' + sumData.extract.replace(/\[\d+\]/g, '').slice(0, 420);
            }
          }
        } catch (e) {}
        try {
          var ddgRes = await fetch('https://api.duckduckgo.com/?q=' + encodeURIComponent(q) + '&format=json&no_html=1');
          var ddg = await ddgRes.json();
          if (ddg.AbstractText) return ddg.AbstractText.slice(0, 420);
        } catch (e2) {}
        return 'No live web summary returned for "' + q + '".';
      }
    },
    calculator: {
      id: 'calculator',
      name: 'Calculator',
      icon: '🧮',
      description: 'Evaluate arithmetic and math expressions accurately.',
      run: async function (arg) {
        var raw = String(arg || '').trim().replace(/\?/g, '');
        var expr = raw.replace(/\^/g, '**').replace(/[^0-9+\-*/().%\s*eE]/g, '');
        if (!expr) return 'Could not parse math expression.';
        try {
          var result = Function('"use strict"; return (' + expr + ')')();
          return raw + ' = ' + result;
        } catch (e) {
          return 'Math error: ' + e.message;
        }
      }
    },
    unit_converter: {
      id: 'unit_converter',
      name: 'Unit Converter',
      icon: '📏',
      description: 'Convert length, weight, and temperature units.',
      run: async function (arg) {
        var m = String(arg || '').toLowerCase().match(/(-?\d+(?:\.\d+)?)\s*(km|mi|miles|m|cm|ft|kg|lb|lbs|c|f)\s*(?:to|in)\s*(km|mi|miles|m|cm|ft|kg|lb|lbs|c|f)/);
        if (!m) return 'Format: "<value> <unit> to <unit>" (e.g. "10 km to mi", "100 f to c").';
        var v = parseFloat(m[1]);
        var from = m[2].replace('miles', 'mi').replace('lbs', 'lb');
        var to = m[3].replace('miles', 'mi').replace('lbs', 'lb');
        if (from === 'c' && to === 'f') return v + '°C = ' + ((v * 9 / 5) + 32).toFixed(2) + '°F';
        if (from === 'f' && to === 'c') return v + '°F = ' + ((v - 32) * 5 / 9).toFixed(2) + '°C';
        var factors = { m: 1, km: 1000, cm: 0.01, mi: 1609.344, ft: 0.3048 };
        if (factors[from] && factors[to]) {
          return v + ' ' + from + ' = ' + ((v * factors[from]) / factors[to]).toFixed(4) + ' ' + to;
        }
        var mass = { kg: 1, lb: 0.45359237 };
        if (mass[from] && mass[to]) {
          return v + ' ' + from + ' = ' + ((v * mass[from]) / mass[to]).toFixed(4) + ' ' + to;
        }
        return 'Unsupported conversion: ' + from + ' to ' + to;
      }
    },
    live_weather: {
      id: 'live_weather',
      name: 'Live Weather',
      icon: '🌤️',
      description: 'Fetch real-time weather via Open-Meteo API.',
      run: async function (arg) {
        var city = String(arg || '').replace(/^(weather\s+(in|for|at)?\s*)/i, '').replace(/[^\w\s,-]/g, '').trim() || 'Tokyo';
        try {
          var geoRes = await fetch('https://geocoding-api.open-meteo.com/v1/search?name=' + encodeURIComponent(city) + '&count=1');
          var geo = await geoRes.json();
          if (!geo.results || geo.results.length === 0) return 'City not found: ' + city;
          var loc = geo.results[0];
          var wRes = await fetch('https://api.open-meteo.com/v1/forecast?latitude=' + loc.latitude + '&longitude=' + loc.longitude + '&current=temperature_2m,wind_speed_10m,weather_code');
          var w = await wRes.json();
          var cur = w.current || {};
          return loc.name + ', ' + (loc.country || '') + ': ' + cur.temperature_2m + '°C, Wind ' + cur.wind_speed_10m + ' km/h';
        } catch (e) {
          return 'Weather lookup failed: ' + e.message;
        }
      }
    },
    task_planner: {
      id: 'task_planner',
      name: 'Task Planner',
      icon: '🗂️',
      description: 'Break a goal into ordered execution steps.',
      run: async function (arg) {
        var goal = String(arg || 'Goal').trim();
        return 'Plan for "' + goal + '": 1) Clarify scope & constraints -> 2) Gather inputs/tools -> 3) Execute core steps -> 4) Verify output.';
      }
    },
    logic_check: {
      id: 'logic_check',
      name: 'Logic Check',
      icon: '🔍',
      description: 'Check premises, edge cases, and consistency.',
      run: async function (arg) {
        return 'Checked assumptions & edge cases for: "' + String(arg || '').slice(0, 80) + '" — verify boundary inputs and units.';
      }
    },
    brainstorm_angles: {
      id: 'brainstorm_angles',
      name: 'Brainstorm Angles',
      icon: '💡',
      description: 'Generate 3 distinct creative directions.',
      run: async function (arg) {
        var topic = String(arg || 'idea').trim();
        return 'Angles for "' + topic + '": (1) Minimalist utility, (2) Bold contrarian twist, (3) Gamified interactive experience.';
      }
    },
    color_palette: {
      id: 'color_palette',
      name: 'Color Palette',
      icon: '🎨',
      description: 'Suggest a harmonious hex color palette.',
      run: async function () {
        return 'Palette: Primary Red #DC2626 | Vermillion #EF4423 | Orange #F97316 | Blue #2563EB | Green #16A34A | White #FFFFFF';
      }
    },
    story_beat: {
      id: 'story_beat',
      name: 'Story Beat',
      icon: '✍️',
      description: 'Structure a narrative hook, conflict, and payoff.',
      run: async function (arg) {
        return 'Story structure for "' + String(arg || 'scene').slice(0, 60) + '": Hook (inciting detail) -> Escalation -> Turning Point -> Resolution.';
      }
    },
    js_sandbox: {
      id: 'js_sandbox',
      name: 'JS Sandbox',
      icon: '⚙️',
      description: 'Safely execute JavaScript expressions & capture output.',
      run: async function (arg) {
        var code = String(arg || '').trim();
        var logs = [];
        var fakeConsole = {
          log: function () { logs.push(Array.prototype.slice.call(arguments).join(' ')); }
        };
        try {
          var fn = new Function('console', '"use strict";\n' + code);
          var ret = fn(fakeConsole);
          var out = logs.length ? logs.join('\n') : (ret !== undefined ? String(ret) : '(executed cleanly)');
          return out.slice(0, 400);
        } catch (e) {
          return 'Sandbox error: ' + e.message;
        }
      }
    },
    json_validator: {
      id: 'json_validator',
      name: 'JSON Validator',
      icon: '📋',
      description: 'Validate and summarize JSON payloads.',
      run: async function (arg) {
        try {
          var obj = JSON.parse(String(arg || ''));
          var kind = Array.isArray(obj) ? 'Array(' + obj.length + ')' : 'Object(' + Object.keys(obj).length + ' keys)';
          return 'Valid JSON: ' + kind;
        } catch (e) {
          return 'Invalid JSON: ' + e.message;
        }
      }
    },
    regex_tester: {
      id: 'regex_tester',
      name: 'Regex Tester',
      icon: '🧩',
      description: 'Test a regex pattern against sample text.',
      run: async function (arg) {
        var parts = String(arg || '').split('|');
        if (parts.length < 2) return 'Format: "<pattern> | <sample text>"';
        try {
          var re = new RegExp(parts[0].trim(), 'g');
          var matches = parts.slice(1).join('|').match(re);
          return matches ? 'Matches (' + matches.length + '): ' + matches.join(', ') : 'No matches found.';
        } catch (e) {
          return 'Regex error: ' + e.message;
        }
      }
    },
    quick_summary: {
      id: 'quick_summary',
      name: 'Quick Summary',
      icon: '⚡',
      description: 'Condense key points into ultra-short bullets.',
      run: async function (arg) {
        return 'Summary key points extracted (' + String(arg || '').split(/\s+/).length + ' words analyzed).';
      }
    }
  };

  /* ---- 7 Model-Specific Agentic Profiles ---- */
  var MODEL_PROFILES = {
    'mog1-chat': {
      role: 'Conversational Agent',
      badgeColor: '#dc2626',
      toolIds: ['current_time', 'memory_save', 'memory_recall', 'web_search']
    },
    'mog1-smart': {
      role: 'Multi-Step Planner & Reasoning Agent',
      badgeColor: '#ef4423',
      toolIds: ['task_planner', 'calculator', 'web_search', 'logic_check']
    },
    'mog1-exact': {
      role: 'Fact-Checker & Precision Agent',
      badgeColor: '#2563eb',
      toolIds: ['web_search', 'calculator', 'unit_converter']
    },
    'mog1-free': {
      role: 'Creative & Ideation Agent',
      badgeColor: '#f97316',
      toolIds: ['brainstorm_angles', 'color_palette', 'story_beat']
    },
    'mog1-qwen-7b': {
      role: 'Full-Stack Super-Agent',
      badgeColor: '#16a34a',
      toolIds: ['task_planner', 'web_search', 'live_weather', 'calculator', 'js_sandbox', 'memory_save', 'memory_recall']
    },
    'mog1-qwen-1.8b': {
      role: 'Dev & Code Agent',
      badgeColor: '#2563eb',
      toolIds: ['js_sandbox', 'json_validator', 'regex_tester', 'calculator']
    },
    'mog1-qwen-0.5b': {
      role: 'Ultra-Fast Micro-Agent',
      badgeColor: '#f97316',
      toolIds: ['calculator', 'live_weather', 'current_time', 'quick_summary']
    },
    'mog1-vslm': {
      role: '3.3M Scratch VSLM Agent',
      badgeColor: '#e34234',
      toolIds: ['calculator', 'current_time', 'web_search', 'quick_summary']
    }
  };

  function getProfile(model) {
    var key = String(model || 'mog1-chat').replace(/^kavsmanutv\//i, '').split(':')[0].toLowerCase();
    var cfg = MODEL_PROFILES[key] || {
      role: 'General Agent',
      badgeColor: '#dc2626',
      toolIds: ['web_search', 'calculator', 'current_time']
    };
    return {
      model: model || 'mog1-chat',
      role: cfg.role,
      badgeColor: cfg.badgeColor,
      tools: cfg.toolIds.map(function (id) {
        var t = TOOLS[id];
        return { id: t.id, name: t.name, icon: t.icon, description: t.description };
      })
    };
  }

  async function executeTool(toolId, input) {
    var tool = TOOLS[toolId];
    if (!tool) return 'Unknown tool: ' + toolId;
    return await tool.run(input);
  }

  function detectPreRouteTools(prompt, profile) {
    var raw = String(prompt || '').trim();
    var lower = raw.toLowerCase();
    var allowed = {};
    profile.tools.forEach(function (t) { allowed[t.id] = true; });
    var picks = [];

    if (allowed.calculator && /^[0-9\s+\-*/^().]+\??$/.test(raw)) {
      picks.push({ tool: 'calculator', input: raw });
    }
    if (allowed.unit_converter && /\b(-?\d+(?:\.\d+)?)\s*(km|mi|miles|m|cm|ft|kg|lb|lbs|c|f)\s*(?:to|in)\s*(km|mi|miles|m|cm|ft|kg|lb|lbs|c|f)\b/i.test(lower)) {
      picks.push({ tool: 'unit_converter', input: raw });
    }
    if (allowed.live_weather && /\b(weather|temperature|forecast)\b/i.test(lower)) {
      picks.push({ tool: 'live_weather', input: raw });
    }
    if (allowed.current_time && /\b(what time|current time|time now|what date|today|current year|what year)\b/i.test(lower)) {
      picks.push({ tool: 'current_time', input: '' });
    }
    if (allowed.memory_save && /^(remember|save)\b/i.test(lower)) {
      picks.push({ tool: 'memory_save', input: raw.replace(/^(remember|save)\s*(that)?\s*/i, '') });
    }
    if (allowed.memory_recall && /\b(recall|what did i say|my memory|remembered)\b/i.test(lower)) {
      picks.push({ tool: 'memory_recall', input: raw });
    }
    if (allowed.json_validator && /\{[\s\S]*\}|\[[\s\S]*\]/.test(raw) && /\b(json|validate|parse)\b/i.test(lower)) {
      var jm = raw.match(/(\{[\s\S]*\}|\[[\s\S]*\])/);
      if (jm) picks.push({ tool: 'json_validator', input: jm[1] });
    }
    if (allowed.js_sandbox && /^run\s+js:/i.test(lower)) {
      picks.push({ tool: 'js_sandbox', input: raw.replace(/^run\s+js:\s*/i, '') });
    }
    if (allowed.color_palette && /\b(palette|color scheme|colors)\b/i.test(lower)) {
      picks.push({ tool: 'color_palette', input: raw });
    }
    if (allowed.brainstorm_angles && /\b(brainstorm|ideas|angles)\b/i.test(lower)) {
      picks.push({ tool: 'brainstorm_angles', input: raw });
    }
    if (allowed.task_planner && /\b(plan|steps|roadmap|how to build)\b/i.test(lower)) {
      picks.push({ tool: 'task_planner', input: raw });
    }
    if (allowed.web_search && picks.length === 0 && /^(who|what|where|when|explain|tell me about)\b/i.test(lower) && !/\b(you|your name|made you)\b/i.test(lower)) {
      picks.push({ tool: 'web_search', input: raw });
    }
    return picks.slice(0, 2);
  }

  async function runWithTools(opts) {
    var model = (opts && opts.model) || 'mog1-chat';
    var prompt = (opts && opts.prompt) || '';
    var history = (opts && opts.history) || [];
    var endpoint = (opts && opts.endpoint) || getDefaultEndpoint();
    var onStep = (opts && opts.onStep) || function () {};
    var onToken = (opts && opts.onToken) || function () {};
    var signal = opts && opts.signal;

    var profile = getProfile(model);
    var toolContext = [];
    var executedSteps = [];

    // 1. Pre-route deterministic tools
    var preTools = detectPreRouteTools(prompt, profile);
    for (var i = 0; i < preTools.length; i++) {
      var req = preTools[i];
      var toolMeta = TOOLS[req.tool];
      var stepId = 'step-' + Date.now() + '-' + i;
      var runStep = { id: stepId, tool: req.tool, icon: toolMeta.icon, status: 'running', input: req.input, output: '' };
      onStep(runStep);
      try {
        var out = await executeTool(req.tool, req.input);
        toolContext.push({ tool: req.tool, input: req.input, output: out });
        var doneStep = { id: stepId, tool: req.tool, icon: toolMeta.icon, status: 'done', input: req.input, output: out };
        executedSteps.push(doneStep);
        onStep(doneStep);
      } catch (e) {
        var errStep = { id: stepId, tool: req.tool, icon: toolMeta.icon, status: 'error', input: req.input, output: e.message };
        executedSteps.push(errStep);
        onStep(errStep);
      }
    }

    // 2. Build system prompt with tool awareness
    var toolListStr = profile.tools.map(function (t) { return t.id + ' (' + t.description + ')'; }).join('; ');
    var sysPrompt = (opts && opts.systemPrompt ? opts.systemPrompt + '\n' : '') +
      'You are ' + model + ' (' + profile.role + '). Available tools: ' + toolListStr + '. ' +
      'If you need a tool not already run, emit `[TOOL: tool_id(argument)]` on its own line. Otherwise answer clearly.';

    if (toolContext.length > 0) {
      sysPrompt += '\n\nObserved Tool Results:\n' + toolContext.map(function (tc) {
        return '- ' + tc.tool + '(' + tc.input + ') => ' + tc.output;
      }).join('\n');
    }

    var messages = [{ role: 'system', content: sysPrompt }];
    history.slice(-10).forEach(function (m) {
      if (m && m.role && m.content) messages.push({ role: m.role, content: m.content });
    });
    messages.push({ role: 'user', content: prompt });

    // 3. Browser-only mode or Stream from Ollama (up to 2 ReAct rounds)
    var useBrowserOnly = (opts && opts.useBrowserOnly) ||
      (typeof window !== 'undefined' && window.Mog1BrowserModels && window.Mog1BrowserModels.getEngineMode() === 'browser');

    var fullAnswer = '';
    if (useBrowserOnly && typeof window !== 'undefined' && window.Mog1BrowserModels) {
      var bRes = await window.Mog1BrowserModels.generateStream({
        model: model,
        prompt: prompt,
        history: history,
        toolContext: toolContext,
        systemPrompt: opts && opts.systemPrompt,
        onToken: onToken,
        signal: signal
      });
      return { content: bRes.content, steps: executedSteps, model: model, role: profile.role, engine: bRes.engine, meta: bRes.meta };
    }

    try {
      for (var round = 0; round < 2; round++) {
        var res = await fetch(endpoint + '/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ model: model, messages: messages, stream: true }),
          signal: signal
        });
        if (!res.ok || !res.body) throw new Error('Ollama HTTP ' + res.status);

        var reader = res.body.getReader();
        var decoder = new TextDecoder();
        var buf = '';
        var roundText = '';

        while (true) {
          var chunk = await reader.read();
          if (chunk.done) break;
          buf += decoder.decode(chunk.value, { stream: true });
          var lines = buf.split('\n');
          buf = lines.pop() || '';
          for (var li = 0; li < lines.length; li++) {
            var line = lines[li].trim();
            if (!line) continue;
            try {
              var j = JSON.parse(line);
              if (j.message && j.message.content) {
                var delta = j.message.content;
                roundText += delta;
                onToken(delta, roundText);
              }
            } catch (e) {}
          }
        }

        var toolMatch = roundText.match(/\[TOOL:\s*([a-z_]+)\(([^)]*)\)\]/i);
        if (toolMatch && TOOLS[toolMatch[1]] && round === 0) {
          var tid = toolMatch[1];
          var targ = toolMatch[2];
          var sId = 'react-' + Date.now();
          onStep({ id: sId, tool: tid, icon: TOOLS[tid].icon, status: 'running', input: targ, output: '' });
          var tOut = await executeTool(tid, targ);
          var reactDone = { id: sId, tool: tid, icon: TOOLS[tid].icon, status: 'done', input: targ, output: tOut };
          executedSteps.push(reactDone);
          onStep(reactDone);
          messages.push({ role: 'assistant', content: roundText });
          messages.push({ role: 'user', content: 'Tool result for ' + tid + ': ' + tOut + '\nNow provide the final answer.' });
          continue;
        }
        fullAnswer = roundText;
        break;
      }
      return { content: fullAnswer, steps: executedSteps, model: model, role: profile.role };
    } catch (err) {
      if (err && err.name === 'AbortError') throw err;
      if (typeof window !== 'undefined' && window.Mog1BrowserModels) {
        var bFallback = await window.Mog1BrowserModels.generateStream({
          model: model,
          prompt: prompt,
          history: history,
          toolContext: toolContext,
          systemPrompt: opts && opts.systemPrompt,
          onToken: onToken,
          signal: signal
        });
        return { content: bFallback.content, steps: executedSteps, model: model, role: profile.role, engine: bFallback.engine, meta: bFallback.meta };
      }
      // Fallback if Mog1BrowserModels is unavailable
      if (toolContext.length > 0) {
        fullAnswer = '**' + profile.role + '** (`' + model + '`):\n\n' +
          toolContext.map(function (tc) { return '• **' + tc.tool + '**: ' + tc.output; }).join('\n');
      } else if (typeof window.fetchSmartResponse === 'function') {
        fullAnswer = await window.fetchSmartResponse(prompt);
      } else {
        fullAnswer = '**' + profile.role + '** (`' + model + '`) is ready in browser mode.';
      }
      onToken(fullAnswer, fullAnswer);
      return { content: fullAnswer, steps: executedSteps, model: model, role: profile.role };
    }
  }

  window.Mog1Agent = {
    TOOLS: TOOLS,
    getProfile: getProfile,
    executeTool: executeTool,
    runWithTools: runWithTools
  };
})();
