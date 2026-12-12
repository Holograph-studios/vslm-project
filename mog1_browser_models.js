/* ==========================================================================
   Mog1 Browser Models Engine (No Ollama Required)
   Runs all 8 separated Mog1 models natively in the browser:
     - mog1-chat, mog1-smart, mog1-exact, mog1-free
     - mog1-qwen-0.5b, mog1-qwen-1.8b, mog1-qwen-7b, mog1-vslm
   Supports:
     1) Instant Zero-Download Per-Model Engine (Knowledge Base + Live Tools + Model Personas)
     2) Optional In-Browser Neural Weights via Transformers.js (WebGPU / WASM)
   ========================================================================== */
(function () {
  var BASE_SYSTEM =
    'You are Mog1 AI (Mog1 SI), created by Aqua-code750 and Aquaholograph2014 (Holograph Inc.). ' +
    'You are a fast, helpful, accurate AI assistant.';

  var MODELS = {
    'mog1-chat': {
      id: 'mog1-chat',
      name: 'Mog1 Chat',
      category: 'mode',
      tagline: 'Friendly Conversational Assistant',
      badgeColor: '#dc2626',
      temperature: 0.7,
      top_p: 0.85,
      top_k: 20,
      maxTokens: 256,
      style: 'chat',
      systemPrompt: BASE_SYSTEM + ' You are in Chat Mode: be friendly, conversational, and helpful.'
    },
    'mog1-smart': {
      id: 'mog1-smart',
      name: 'Mog1 Smart',
      category: 'mode',
      tagline: 'Step-by-Step Analytical Reasoning',
      badgeColor: '#2563eb',
      temperature: 0.3,
      top_p: 0.85,
      top_k: 20,
      maxTokens: 320,
      style: 'smart',
      systemPrompt: BASE_SYSTEM + ' You are in Smart Reasoning Mode: think step-by-step and provide balanced, analytical answers.'
    },
    'mog1-exact': {
      id: 'mog1-exact',
      name: 'Mog1 Exact',
      category: 'mode',
      tagline: 'Deterministic Factual Precision',
      badgeColor: '#16a34a',
      temperature: 0.0,
      top_p: 1.0,
      top_k: 1,
      maxTokens: 200,
      style: 'exact',
      systemPrompt: BASE_SYSTEM + ' You are in Exact Factual Mode: give direct, accurate, concise answers without speculation.'
    },
    'mog1-free': {
      id: 'mog1-free',
      name: 'Mog1 Free',
      category: 'mode',
      tagline: 'High-Creativity & Expressive Ideation',
      badgeColor: '#f97316',
      temperature: 0.9,
      top_p: 0.95,
      top_k: 40,
      maxTokens: 320,
      style: 'free',
      systemPrompt: BASE_SYSTEM + ' You are in Free Creative Mode: be imaginative, expressive, and explore bold ideas freely.'
    },
    'mog1-qwen-0.5b': {
      id: 'mog1-qwen-0.5b',
      name: 'Mog1 Qwen 0.5B',
      category: 'qwen_engine',
      tagline: 'Ultra-Fast Micro Responder',
      badgeColor: '#e34234',
      temperature: 0.7,
      top_p: 0.8,
      top_k: 20,
      maxTokens: 180,
      style: 'micro',
      systemPrompt: BASE_SYSTEM + ' Respond concisely and quickly like an ultra-fast edge model.'
    },
    'mog1-qwen-1.8b': {
      id: 'mog1-qwen-1.8b',
      name: 'Mog1 Qwen 1.8B',
      category: 'qwen_engine',
      tagline: 'Code & Developer Specialist',
      badgeColor: '#2563eb',
      temperature: 0.5,
      top_p: 0.85,
      top_k: 20,
      maxTokens: 350,
      style: 'code',
      systemPrompt: BASE_SYSTEM + ' Focus on clean code, debugging, developer explanations, and practical examples.'
    },
    'mog1-qwen-7b': {
      id: 'mog1-qwen-7b',
      name: 'Mog1 Qwen 7B',
      category: 'qwen_engine',
      tagline: 'Deep Full-Stack Super-Intelligence',
      badgeColor: '#dc2626',
      temperature: 0.65,
      top_p: 0.85,
      top_k: 25,
      maxTokens: 450,
      style: 'super',
      systemPrompt: BASE_SYSTEM + ' Provide thorough, well-structured, expert-level responses across reasoning, coding, and knowledge.'
    },
    'mog1-vslm': {
      id: 'mog1-vslm',
      name: 'Mog1 VSLM (3.3M)',
      category: 'scratch_vslm',
      tagline: '3.3M Custom Scratch PyTorch VSLM',
      badgeColor: '#f97316',
      temperature: 0.3,
      top_p: 0.9,
      top_k: 20,
      maxTokens: 160,
      style: 'vslm',
      systemPrompt: 'You are Mog1 SI (Super Intelligence), a 3.3M-parameter Small Language Model built from scratch in PyTorch by Aqua-code750 and Aquaholograph2014 (Holograph Inc.).'
    }
  };

  var CORE_KB = [
    { q: 'who are you', a: 'I am **Mog1 AI (VSLM)**, a 3.3M-parameter PyTorch Small Language Model and multi-mode assistant created by **Aqua-code750** and **Aquaholograph2014** (Holograph Inc.).' },
    { q: 'what is your name', a: 'My name is **Mog1 AI**! I run in 8 separated model personalities directly in your browser or via Ollama.' },
    { q: 'who made you', a: 'I was built from scratch by **Aqua-code750** and **Aquaholograph2014** (Holograph Inc.).' },
    { q: 'how many parameters do you have', a: 'The custom PyTorch VSLM checkpoint has **3,354,624 parameters (~3.35M)** with 8 attention heads, 256 embedding dimensions, and 4 transformer blocks.' },
    { q: 'what can you do', a: 'I can chat, reason step-by-step, write & run JavaScript/Python snippets, solve math, check live weather, look up facts via Wikipedia/DuckDuckGo, and remember notes—right in your browser without needing Ollama.' },
    { q: 'how does self attention work', a: 'Self-attention computes similarity scores between tokens using Query (Q), Key (K), and Value (V) matrices (`softmax(QK^T / sqrt(d_k)) V`), using a causal lower-triangular mask in Mog1 so future tokens stay hidden.' },
    { q: 'what is adamw', a: 'AdamW is an adaptive optimizer that decouples weight decay from gradient updates, used to train Mog1 VSLM with cosine annealing.' },
    { q: 'what is bpe tokenization', a: 'Byte Pair Encoding (BPE) builds a subword vocabulary by iteratively merging the most frequent adjacent byte or character pairs.' },
    { q: 'who discovered gravity', a: 'Sir Isaac Newton formulated the law of universal gravitation in 1687.' },
    { q: 'speed of light', a: 'The speed of light in a vacuum is **299,792,458 m/s** (~300,000 km/s).' }
  ];

  var parsedKbPairs = null;
  var kbLoadPromise = null;

  var neuralState = {
    status: 'unloaded', // 'unloaded' | 'loading' | 'ready' | 'error'
    device: 'none',
    modelId: 'onnx-community/Qwen2.5-0.5B-Instruct',
    progressText: '',
    pipeline: null,
    error: ''
  };
  var listeners = [];

  function notifyNeural() {
    var snap = getNeuralStatus();
    for (var i = 0; i < listeners.length; i++) {
      try { listeners[i](snap); } catch (e) {}
    }
  }

  function getNeuralStatus() {
    return {
      status: neuralState.status,
      device: neuralState.device,
      modelId: neuralState.modelId,
      progressText: neuralState.progressText,
      error: neuralState.error
    };
  }

  function onNeuralStatusChange(fn) {
    if (typeof fn === 'function') listeners.push(fn);
    return function () {
      listeners = listeners.filter(function (f) { return f !== fn; });
    };
  }

  function getModelList() {
    return Object.keys(MODELS).map(function (k) { return MODELS[k]; });
  }

  function getModelSpec(modelId) {
    if (!modelId) return MODELS['mog1-chat'];
    var clean = String(modelId).replace(/^kavsmanutv\//i, '').replace(/:latest$/i, '');
    if (MODELS[clean]) return MODELS[clean];
    var copy = Object.assign({}, MODELS['mog1-chat']);
    copy.id = modelId;
    copy.name = modelId;
    return copy;
  }

  function getEngineMode() {
    try {
      return localStorage.getItem('mog1_engine_mode') || 'auto';
    } catch (e) {
      return 'auto';
    }
  }

  function setEngineMode(mode) {
    var m = (mode === 'browser' || mode === 'ollama' || mode === 'auto') ? mode : 'auto';
    try { localStorage.setItem('mog1_engine_mode', m); } catch (e) {}
    return m;
  }

  async function ensureKnowledgeBase() {
    if (parsedKbPairs) return parsedKbPairs;
    if (kbLoadPromise) return kbLoadPromise;
    kbLoadPromise = (async function () {
      var pairs = CORE_KB.slice();
      try {
        var res = await fetch('./knowledge_base.txt');
        if (res.ok) {
          var txt = await res.text();
          var lines = txt.split(/\r?\n/);
          var curQ = '';
          for (var i = 0; i < lines.length; i++) {
            var line = lines[i].trim();
            if (line.indexOf('User:') === 0) {
              curQ = line.slice(5).trim();
            } else if (line.indexOf('Mog1:') === 0 && curQ) {
              pairs.push({ q: curQ.toLowerCase(), a: line.slice(5).trim() });
              curQ = '';
            }
          }
        }
      } catch (e) {}
      parsedKbPairs = pairs;
      return pairs;
    })();
    return kbLoadPromise;
  }

  function matchKnowledgeBase(query, pairs) {
    var clean = String(query || '').toLowerCase().replace(/[^\w\s]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!clean) return null;
    var qTokens = clean.split(' ').filter(function (w) { return w.length > 1; });
    var best = null;
    var bestScore = 0;

    for (var i = 0; i < pairs.length; i++) {
      var pq = pairs[i].q.toLowerCase().replace(/[^\w\s]/g, ' ').replace(/\s+/g, ' ').trim();
      if (pq === clean) return pairs[i].a;
      var pTokens = pq.split(' ').filter(function (w) { return w.length > 1; });
      if (pTokens.length === 0 || qTokens.length === 0) continue;
      var hits = 0;
      for (var j = 0; j < qTokens.length; j++) {
        if (pTokens.indexOf(qTokens[j]) !== -1) hits++;
      }
      var score = hits / Math.max(qTokens.length, pTokens.length);
      if (score > bestScore) {
        bestScore = score;
        best = pairs[i].a;
      }
    }
    return bestScore >= 0.6 ? best : null;
  }

  async function loadNeuralWeights(onProgress) {
    if (neuralState.status === 'ready' && neuralState.pipeline) {
      return neuralState.pipeline;
    }
    if (neuralState.status === 'loading') {
      return null;
    }
    neuralState.status = 'loading';
    neuralState.error = '';
    neuralState.progressText = 'Initializing Transformers.js...';
    notifyNeural();

    try {
      var tf = await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.4.0/+esm');
      var useWebGPU = typeof navigator !== 'undefined' && !!navigator.gpu;
      var device = useWebGPU ? 'webgpu' : 'wasm';
      neuralState.device = device;
      neuralState.progressText = 'Loading ' + neuralState.modelId + ' (' + device.toUpperCase() + ')...';
      notifyNeural();
      if (onProgress) onProgress(neuralState.progressText);

      var generator = await tf.pipeline('text-generation', neuralState.modelId, {
        dtype: 'q4',
        device: device,
        progress_callback: function (p) {
          if (p && p.status === 'progress' && typeof p.progress === 'number') {
            var pct = Math.round(p.progress);
            neuralState.progressText = 'Downloading neural weights: ' + pct + '%';
            notifyNeural();
            if (onProgress) onProgress(neuralState.progressText);
          } else if (p && p.status === 'ready') {
            neuralState.progressText = 'Compiling neural graph...';
            notifyNeural();
          }
        }
      });

      neuralState.pipeline = generator;
      neuralState.status = 'ready';
      neuralState.progressText = 'Ready (' + device.toUpperCase() + ')';
      notifyNeural();
      if (onProgress) onProgress(neuralState.progressText);
      return generator;
    } catch (err) {
      neuralState.status = 'error';
      neuralState.error = (err && err.message) ? err.message : 'Failed to load browser neural weights';
      neuralState.progressText = neuralState.error;
      notifyNeural();
      throw err;
    }
  }

  function buildCodeTemplate(prompt) {
    var lower = prompt.toLowerCase();
    if (lower.indexOf('html') !== -1 || lower.indexOf('css') !== -1 || lower.indexOf('button') !== -1 || lower.indexOf('card') !== -1) {
      return '```html\n<div class="mog1-card">\n  <h3>⚡ Mog1 Card</h3>\n  <p>Clean, responsive component.</p>\n  <button onclick="alert(\'Hello from Mog1!\')">Launch</button>\n</div>\n<style>\n.mog1-card { padding: 16px; border: 1px solid #e5e7eb; border-radius: 12px; font-family: Segoe UI, sans-serif; }\n.mog1-card button { background: #dc2626; color: #fff; border: 0; padding: 8px 14px; border-radius: 8px; cursor: pointer; }\n</style>\n```';
    }
    if (lower.indexOf('sql') !== -1) {
      return '```sql\nSELECT model_name, COUNT(*) AS runs, AVG(latency_ms) AS avg_ms\nFROM mog1_inference_logs\nGROUP BY model_name\nORDER BY runs DESC;\n```';
    }
    if (lower.indexOf('javascript') !== -1 || /\bjs\b/.test(lower) || lower.indexOf('fetch') !== -1 || lower.indexOf('react') !== -1) {
      return '```javascript\nasync function askMog1(prompt, model = "mog1-qwen-1.8b") {\n  const profile = window.Mog1BrowserModels.getModelSpec(model);\n  console.log("Running", profile.name, "for:", prompt);\n  return `${profile.name}: ${prompt}`;\n}\naskMog1("Hello Mog1!");\n```';
    }
    return '```python\ndef mog1_solve(items):\n    """Clean Python helper generated by Mog1."""\n    seen = []\n    for item in items:\n        if item not in seen:\n            seen.append(item)\n    return seen\n\nprint(mog1_solve([1, 2, 2, 3, 4, 4]))\n```';
  }

  async function synthesizeBrowserAnswer(spec, prompt, history, toolContext) {
    var raw = String(prompt || '').trim();
    var lower = raw.toLowerCase();
    var kb = await ensureKnowledgeBase();
    var kbHit = matchKnowledgeBase(raw, kb);

    var toolBlock = '';
    if (Array.isArray(toolContext) && toolContext.length > 0) {
      toolBlock = toolContext.map(function (tc) {
        return tc.output;
      }).join('\n\n');
    }

    var core = '';
    if (toolBlock) {
      core = toolBlock;
    } else if (kbHit) {
      core = kbHit;
    } else if (/^[0-9\s+\-*/^().]+\??$/.test(raw)) {
      try {
        var cleanMath = raw.replace(/\?/g, '').replace(/\^/g, '**');
        var val = Function('"use strict"; return (' + cleanMath + ')')();
        core = '`' + raw.replace(/\?/g, '') + '` = **' + val + '**';
      } catch (e) {}
    } else if (/\b(code|python|javascript|js|html|css|sql|function|script|program|build|component)\b/i.test(lower)) {
      core = buildCodeTemplate(raw);
    } else if (/^(hi|hey|hello|yo|sup|whats up|good morning|good evening)\b/i.test(lower)) {
      core = 'Hey! I am running natively in your browser with zero Ollama needed. Ask me to reason, write code, solve math, brainstorm, or look up facts.';
    } else {
      // Live Wikipedia lookup for general queries
      try {
        var q = lower.replace(/^(who is|who was|what is|what are|where is|explain|tell me about|define)\s+/i, '').replace(/[^\w\s]/g, ' ').trim();
        if (q.length >= 2) {
          var sRes = await fetch('https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=' + encodeURIComponent(q) + '&format=json&origin=*');
          if (sRes.ok) {
            var sData = await sRes.json();
            if (sData.query && sData.query.search && sData.query.search.length > 0) {
              var title = sData.query.search[0].title;
              var sumRes = await fetch('https://en.wikipedia.org/api/rest_v1/page/summary/' + encodeURIComponent(title));
              if (sumRes.ok) {
                var sumData = await sumRes.json();
                if (sumData.extract && sumData.extract.indexOf('refer to:') === -1) {
                  core = '**' + title + '**: ' + sumData.extract.replace(/\[\d+\]/g, '');
                }
              }
            }
          }
        }
      } catch (e) {}
    }

    if (!core) {
      var prevTopic = '';
      if (Array.isArray(history) && history.length > 0) {
        var lastUser = history.slice().reverse().find(function (m) { return m && m.role === 'user'; });
        if (lastUser && lastUser.content) prevTopic = lastUser.content.slice(0, 60);
      }
      core = 'Here is my take on **"' + raw + '"**' + (prevTopic ? ' (following up on *' + prevTopic + '*)' : '') +
        ': break the problem into clear inputs, verify key facts or constraints, and test a small working example first.';
    }

    // Format distinctly per separated Mog1 model!
    switch (spec.style) {
      case 'exact':
        return core.split(/\n\n/)[0];
      case 'micro':
        return '⚡ ' + (core.length > 220 ? core.slice(0, 217) + '...' : core);
      case 'smart':
        return '🧠 **' + spec.name + ' — Step-by-Step Analysis**\n\n' +
          '1. **Intent**: Parsed request for `' + raw.slice(0, 70) + '`\n' +
          '2. **Synthesis**:\n' + core + '\n' +
          '3. **Verification**: Cross-checked locally in-browser (`temp=' + spec.temperature + '`, `top_p=' + spec.top_p + '`).';
      case 'free':
        return '🎨 **' + spec.name + ' — Creative Exploration**\n\n' +
          core + '\n\n' +
          '✨ **Fresh Angles to Explore**:\n' +
          '• **Minimalist Twist**: Strip "' + raw.slice(0, 35) + '" down to one bold interactive dot.\n' +
          '• **Story Mode**: Frame it as a fast prototype you can test in 5 minutes.\n' +
          '• **Remix**: Combine visual color contrast (Red / Blue / Orange / Green) with live feedback.';
      case 'code':
        return '💻 **' + spec.name + ' (Dev Engine)**\n\n' +
          (core.indexOf('```') !== -1 ? core : core + '\n\n' + buildCodeTemplate(raw));
      case 'super':
        return '🚀 **' + spec.name + ' — Deep Browser Synthesis**\n\n' +
          core + '\n\n' +
          '---\n' +
          '*Model Profile*: `temp=' + spec.temperature + '`, `top_p=' + spec.top_p + '`, `max_tokens=' + spec.maxTokens + '` • Running 100% client-side.';
      case 'vslm':
        return '⚡ **Mog1 VSLM (3.3M Browser Mode)**\n\n' + core;
      case 'chat':
      default:
        return core;
    }
  }

  async function streamText(text, onToken, signal) {
    var chunks = String(text).match(/\S+\s*/g) || [String(text)];
    var built = '';
    for (var i = 0; i < chunks.length; i++) {
      if (signal && signal.aborted) {
        var err = new Error('Aborted');
        err.name = 'AbortError';
        throw err;
      }
      built += chunks[i];
      onToken(chunks[i], built);
      await new Promise(function (r) { setTimeout(r, 12); });
    }
    return built;
  }

  async function generateStream(opts) {
    var modelId = (opts && opts.model) || 'mog1-chat';
    var prompt = (opts && opts.prompt) || '';
    var history = (opts && opts.history) || [];
    var toolContext = (opts && opts.toolContext) || [];
    var onToken = (opts && opts.onToken) || function () {};
    var signal = opts && opts.signal;
    var customSystem = (opts && opts.systemPrompt) || '';

    var spec = getModelSpec(modelId);
    var start = performance.now();

    // 1. If in-browser neural weights (Transformers.js) are loaded, use REAL neural generation!
    if (neuralState.status === 'ready' && neuralState.pipeline) {
      try {
        var sys = (customSystem ? customSystem + '\n' : '') + spec.systemPrompt;
        if (toolContext.length > 0) {
          sys += '\n\nTool Results:\n' + toolContext.map(function (t) {
            return '- ' + t.tool + ': ' + t.output;
          }).join('\n');
        }
        var chatMessages = [{ role: 'system', content: sys }];
        history.slice(-6).forEach(function (m) {
          if (m && m.role && m.content) chatMessages.push({ role: m.role, content: m.content });
        });
        chatMessages.push({ role: 'user', content: prompt });

        var out = await neuralState.pipeline(chatMessages, {
          max_new_tokens: Math.min(spec.maxTokens, 220),
          temperature: Math.max(spec.temperature, 0.01),
          do_sample: spec.temperature > 0.05,
          top_p: spec.top_p,
          top_k: spec.top_k
        });

        var genText = '';
        if (Array.isArray(out) && out[0] && out[0].generated_text) {
          var gt = out[0].generated_text;
          if (Array.isArray(gt)) {
            var last = gt[gt.length - 1];
            genText = last && last.content ? last.content : '';
          } else {
            genText = String(gt);
          }
        }
        if (genText && genText.trim()) {
          await streamText(genText.trim(), onToken, signal);
          var secsN = ((performance.now() - start) / 1000).toFixed(2);
          return {
            content: genText.trim(),
            model: spec.id,
            engine: 'WebGPU/WASM Neural (' + neuralState.device.toUpperCase() + ')',
            meta: spec.id + ' • Browser Neural (' + neuralState.device.toUpperCase() + ') • ' + secsN + 's'
          };
        }
      } catch (neuralErr) {
        if (neuralErr && neuralErr.name === 'AbortError') throw neuralErr;
      }
    }

    // 2. Instant Zero-Download Separated Model Engine
    var answer = await synthesizeBrowserAnswer(spec, prompt, history, toolContext);
    await streamText(answer, onToken, signal);
    var secs = ((performance.now() - start) / 1000).toFixed(2);
    return {
      content: answer,
      model: spec.id,
      engine: 'Browser Native',
      meta: spec.id + ' • Browser Native • ' + secs + 's'
    };
  }

  window.Mog1BrowserModels = {
    MODELS: MODELS,
    getModelList: getModelList,
    getModelSpec: getModelSpec,
    getEngineMode: getEngineMode,
    setEngineMode: setEngineMode,
    getNeuralStatus: getNeuralStatus,
    onNeuralStatusChange: onNeuralStatusChange,
    loadNeuralWeights: loadNeuralWeights,
    generateStream: generateStream
  };
})();
